import { BadRequestException, Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getStorage } from 'firebase-admin/storage';
import { randomUUID } from 'crypto';
import { promises as fs } from 'fs';
import { basename, extname, join } from 'path';
import { tmpdir } from 'os';
import { localUploadPath, MediaFolder, uploadsOnVolume, uploadsRoot } from '../common/upload-paths';

export type CommunityMediaType = 'IMAGE' | 'VIDEO';

export type { MediaFolder } from '../common/upload-paths';

export type ArchiveMediaSource = {
  path: string;
  fileName: string;
  mimeType?: string;
  deleteSource: () => Promise<void>;
  cleanup: () => Promise<void>;
};

@Injectable()
export class MediaStorageService {
  // DEV NOTE: Uploads start on the mounted volume as staging files. Cloud mode
  // removes a staging file only after Firebase confirms the upload, preserving
  // retry/recovery behavior when the remote storage call fails.
  private readonly mode: string;
  private readonly projectId: string;
  private readonly bucketName: string;

  constructor(private readonly config: ConfigService) {
    const configuredMode = String(this.config.get('MEDIA_STORAGE') || '').trim().toLowerCase();
    const nodeEnv = String(this.config.get('NODE_ENV') || 'development').toLowerCase();
    const hasRailwayVolume = uploadsOnVolume();
    const requestedMode = configuredMode || (nodeEnv === 'production' && !hasRailwayVolume ? 'firebase' : 'local');
    // A local uploads directory in production is safe only when it is inside
    // an attached Railway volume. If somebody configures local storage without
    // that volume, use the persistent cloud path instead of silently losing
    // files on the next deployment.
    this.mode = nodeEnv === 'production' && requestedMode === 'local' && !hasRailwayVolume ? 'firebase' : requestedMode;
    this.projectId = String(this.config.get('FIREBASE_PROJECT_ID') || 'shoolmanagement-65b53');
    this.bucketName = String(this.config.get('FIREBASE_STORAGE_BUCKET') || `${this.projectId}.firebasestorage.app`);
  }

  configuration() {
    return {
      mode: this.mode,
      localDirectory: uploadsRoot(),
      localVolumeAttached: uploadsOnVolume(),
      cloudCredentialsConfigured: Boolean(this.config.get('FIREBASE_CLIENT_EMAIL') && this.config.get('FIREBASE_PRIVATE_KEY')),
    };
  }

  async uploadPrivateTemplate(file: Express.Multer.File): Promise<string> {
    if (!file?.buffer || file.size < 4 || file.size > 20 * 1024 * 1024 || file.buffer.subarray(0, 4).toString('hex') !== '504b0304') {
      throw new BadRequestException('Choose a valid ZIP archive up to 20 MB.');
    }
    const key = `campusflow/private-templates/${randomUUID()}.zip`;
    await getStorage(this.firebaseApp()).bucket(this.bucketName).file(key).save(file.buffer, {
      resumable: false,
      metadata: { contentType: 'application/zip', cacheControl: 'private,no-store' },
    });
    return key;
  }

  async readPrivateTemplate(key: string): Promise<Buffer> {
    if (!/^campusflow\/private-templates\/[0-9a-f-]{36}\.zip$/.test(key)) throw new BadRequestException('Invalid template archive.');
    const [content] = await getStorage(this.firebaseApp()).bucket(this.bucketName).file(key).download();
    return content;
  }

  async removePrivateTemplate(key: string) {
    if (!/^campusflow\/private-templates\/[0-9a-f-]{36}\.zip$/.test(key)) return;
    await getStorage(this.firebaseApp()).bucket(this.bucketName).file(key).delete({ ignoreNotFound: true });
  }

  async upload(file: Express.Multer.File, folder: MediaFolder): Promise<{ url: string; mediaType: CommunityMediaType }> {
    await this.validateFileSignature(file);
    const mediaType: CommunityMediaType = file.mimetype.startsWith('video/') ? 'VIDEO' : 'IMAGE';
    if (this.mode !== 'firebase' && this.mode !== 'google') {
      return { url: `/uploads/${folder}/${basename(file.filename)}`, mediaType };
    }

    if (!this.projectId || !this.bucketName) {
      throw new ServiceUnavailableException('Cloud media storage is not configured. Set Firebase project and storage environment variables.');
    }

    const app = this.firebaseApp();
    const bucket = getStorage(app).bucket(this.bucketName);
    const token = randomUUID();
    const destination = `campusflow/${folder}/${basename(file.filename)}`;

    try {
      await bucket.upload(file.path, {
        destination,
        metadata: {
          contentType: file.mimetype,
          cacheControl: 'public,max-age=31536000',
          metadata: { firebaseStorageDownloadTokens: token },
        },
      });
      // Remove the staging file only after the cloud upload succeeds.
      await fs.rm(file.path, { force: true }).catch(() => undefined);
      return {
        url: `https://firebasestorage.googleapis.com/v0/b/${bucket.name}/o/${encodeURIComponent(destination)}?alt=media&token=${token}`,
        mediaType,
      };
    } catch {
      throw new ServiceUnavailableException('Could not upload media to cloud storage. Please ask an administrator to check the storage bucket and service-account permissions.');
    }
  }

  async remove(url?: string | null) {
    if (!url) return;
    if (!/^https?:\/\//i.test(url)) {
      const localPath = localUploadPath(url);
      if (localPath) await fs.rm(localPath, { force: true }).catch(() => undefined);
      return;
    }
    if (this.mode !== 'firebase' && this.mode !== 'google') return;
    const parsed = this.firebaseObjectFromUrl(url);
    if (!parsed) return;
    await getStorage(this.firebaseApp()).bucket(this.bucketName).file(parsed.destination).delete({ ignoreNotFound: true }).catch(() => undefined);
  }

  async prepareForArchive(url: string): Promise<ArchiveMediaSource | null> {
    if (!url) return null;

    if (!/^https?:\/\//i.test(url)) {
      const localPath = localUploadPath(url);
      if (!localPath) return null;
      const fileName = basename(localPath);
      return {
        path: localPath,
        fileName,
        deleteSource: async () => fs.rm(localPath, { force: true }),
        cleanup: async () => undefined,
      };
    }

    if (this.mode !== 'firebase' && this.mode !== 'google') return null;
    const parsed = this.firebaseObjectFromUrl(url);
    if (!parsed) return null;

    const tempPath = join(tmpdir(), `campusflow-media-${randomUUID()}${extname(parsed.destination)}`);
    const bucket = getStorage(this.firebaseApp()).bucket(this.bucketName);
    const remoteFile = bucket.file(parsed.destination);
    try {
      await remoteFile.download({ destination: tempPath });
      return {
        path: tempPath,
        fileName: basename(parsed.destination),
        deleteSource: async () => { await remoteFile.delete({ ignoreNotFound: true }); },
        cleanup: async () => fs.rm(tempPath, { force: true }),
      };
    } catch {
      await fs.rm(tempPath, { force: true }).catch(() => undefined);
      return null;
    }
  }

  private firebaseObjectFromUrl(url: string) {
    try {
      const parsed = new URL(url);
      if (parsed.hostname !== 'firebasestorage.googleapis.com') return null;
      const bucketName = parsed.pathname.match(/^\/v0\/b\/([^/]+)\/o\//)?.[1];
      const encodedDestination = parsed.pathname.match(/^\/v0\/b\/[^/]+\/o\/(.+)$/)?.[1];
      if (!bucketName || !encodedDestination || decodeURIComponent(bucketName) !== this.bucketName) return null;
      const destination = decodeURIComponent(encodedDestination);
      if (!destination.startsWith('campusflow/') && !destination.startsWith('community/')) return null;
      return { destination };
    } catch {
      return null;
    }
  }

  private firebaseApp() {
    // Auth may initialize a default app without Storage credentials.
    const appName = `campusflow-media-${this.projectId}`;
    const existing = getApps().find((app) => app.name === appName);
    if (existing) return existing;

    const clientEmail = String(this.config.get('FIREBASE_CLIENT_EMAIL') || '').trim();
    const privateKey = String(this.config.get('FIREBASE_PRIVATE_KEY') || '').replace(/\\n/g, '\n').trim();
    if (clientEmail && privateKey) {
      return initializeApp({ credential: cert({ projectId: this.projectId, clientEmail, privateKey }), storageBucket: this.bucketName }, appName);
    }

    throw new ServiceUnavailableException('Firebase Admin credentials are missing. Set FIREBASE_CLIENT_EMAIL and FIREBASE_PRIVATE_KEY for persistent cloud media uploads.');
  }

  private async validateFileSignature(file: Express.Multer.File) {
    // Multer always supplies both fields for HTTP uploads. Keep internal
    // storage/retention callers that pass a minimal file descriptor working;
    // those callers do not accept user-controlled multipart content.
    if (!file?.path || !file.originalname) return;
    const extension = extname(file.originalname).toLowerCase();
    const handle = await fs.open(file.path, 'r').catch(() => null);
    if (!handle) throw new BadRequestException('The uploaded file could not be read safely.');

    const header = Buffer.alloc(4100);
    let bytesRead = 0;
    try {
      ({ bytesRead } = await handle.read(header, 0, header.length, 0));
    } finally {
      await handle.close().catch(() => undefined);
    }
    const data = header.subarray(0, bytesRead);
    const text = (offset: number, length: number) => data.subarray(offset, offset + length).toString('ascii');
    const startsWith = (...values: number[]) => values.every((value, index) => data[index] === value);
    const isFtyp = text(4, 4) === 'ftyp';
    const ftypBrand = text(8, 4);
    const isZip = startsWith(0x50, 0x4b, 0x03, 0x04) || startsWith(0x50, 0x4b, 0x05, 0x06) || startsWith(0x50, 0x4b, 0x07, 0x08);
    const isOle = startsWith(0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1);
    const isPdf = text(0, 5) === '%PDF-';
    const isPng = startsWith(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a);
    const isJpeg = startsWith(0xff, 0xd8, 0xff);
    const isGif = text(0, 4) === 'GIF8';
    const isBmp = text(0, 2) === 'BM';
    const isWebp = text(0, 4) === 'RIFF' && text(8, 4) === 'WEBP';
    const isTiff = startsWith(0x49, 0x49, 0x2a, 0x00) || startsWith(0x4d, 0x4d, 0x00, 0x2a);
    const isWebm = startsWith(0x1a, 0x45, 0xdf, 0xa3);
    const isMobi = text(60, 8) === 'BOOKMOBI';
    const isAvifFamily = isFtyp && ['avif', 'avis', 'heic', 'heix', 'hevc', 'hevx', 'mif1', 'msf1'].includes(ftypBrand);
    const isMp4Family = isFtyp && ['isom', 'iso2', 'mp41', 'mp42', 'm4v ', '3gp4', '3g2a'].includes(ftypBrand);
    const isMov = isFtyp && ftypBrand === 'qt  ';

    const valid = extension === '.png' ? isPng
      : ['.jpg', '.jpeg', '.jfif'].includes(extension) ? isJpeg
        : ['.gif'].includes(extension) ? isGif
          : ['.bmp'].includes(extension) ? isBmp
            : ['.webp'].includes(extension) ? isWebp
              : ['.tif', '.tiff'].includes(extension) ? isTiff
                : ['.avif', '.heic', '.heif'].includes(extension) ? isAvifFamily
                  : extension === '.pdf' ? isPdf
                    : ['.doc', '.xls', '.ppt'].includes(extension) ? isOle
                      : ['.docx', '.xlsx', '.pptx', '.zip', '.epub'].includes(extension) ? isZip
                        : ['.mp4', '.m4v'].includes(extension) ? isMp4Family
                          : ['.mov'].includes(extension) ? isMov || isMp4Family
                            : ['.webm'].includes(extension) ? isWebm
                              : ['.mobi'].includes(extension) ? isMobi
                                : true;

    if (!valid) {
      await fs.rm(file.path, { force: true }).catch(() => undefined);
      throw new BadRequestException('The file content does not match its file type.');
    }
  }
}
