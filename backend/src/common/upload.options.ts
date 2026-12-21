import { BadRequestException } from '@nestjs/common';
import { diskStorage } from 'multer';
import { extname, join } from 'path';
import { mkdirSync } from 'fs';
import { randomUUID } from 'crypto';
import { MediaFolder, uploadsRoot } from './upload-paths';

export const MAX_VIDEO_LESSON_SIZE_BYTES = 500 * 1024 * 1024;
export const MAX_VIDEO_PREVIEW_SIZE_BYTES = 100 * 1024 * 1024;

const destinationFor = (folder: MediaFolder) =>
  (_req: unknown, _file: Express.Multer.File, cb: (error: Error | null, destination: string) => void) => {
    const destination = join(uploadsRoot(), folder);
    try {
      mkdirSync(destination, { recursive: true });
    } catch (error) {
      cb(error as Error, destination);
      return;
    }
    cb(null, destination);
  };

const secureFilename = (_req: unknown, file: Express.Multer.File, cb: (error: Error | null, filename: string) => void) => {
  cb(null, `${randomUUID()}${extname(file.originalname).toLowerCase()}`);
};

export const homeworkUpload = {
  storage: diskStorage({
    destination: destinationFor('homework'),
    filename: secureFilename,
  }),
  // Multer uses the largest allowed size here; submissions apply the stricter 50 MB image limit in the controller.
  limits: { fileSize: 100 * 1024 * 1024 },
  fileFilter: (_req: unknown, file: Express.Multer.File, cb: (error: Error | null, acceptFile: boolean) => void) => {
    const allowed = ['.pdf', '.doc', '.docx', '.txt', '.xlsx', '.xls', '.ppt', '.pptx', '.png', '.jpg', '.jpeg', '.webp', '.zip'];
    if (!allowed.includes(extname(file.originalname).toLowerCase())) return cb(new BadRequestException('Only PDF, DOC, DOCX, TXT, Excel, PowerPoint, image and ZIP files are allowed'), false);
    cb(null, true);
  },
};

export const assignmentUpload = {
  storage: diskStorage({
    destination: destinationFor('assignments'),
    filename: secureFilename,
  }),
  // Multer uses the largest allowed size here; the controller applies the stricter 50 MB image limit.
  limits: { fileSize: 100 * 1024 * 1024 },
  fileFilter: (_req: unknown, file: Express.Multer.File, cb: (error: Error | null, acceptFile: boolean) => void) => {
    const allowed = ['.pdf', '.png', '.jpg', '.jpeg', '.webp'];
    if (!allowed.includes(extname(file.originalname).toLowerCase())) return cb(new BadRequestException('Only PDF, PNG, JPG, JPEG and WEBP files are allowed'), false);
    cb(null, true);
  },
};

export const examImageUpload = {
  storage: diskStorage({
    destination: destinationFor('exams'),
    filename: secureFilename,
  }),
  limits: { fileSize: 50 * 1024 * 1024 },
  fileFilter: (_req: unknown, file: Express.Multer.File, cb: (error: Error | null, acceptFile: boolean) => void) => {
    const allowed = ['.png', '.jpg', '.jpeg', '.webp'];
    if (!allowed.includes(extname(file.originalname).toLowerCase())) return cb(new BadRequestException('Only PNG, JPG, JPEG and WEBP exam images are allowed'), false);
    cb(null, true);
  },
};

export const examSubmissionUpload = {
  storage: diskStorage({
    destination: destinationFor('exam-submissions'),
    filename: secureFilename,
  }),
  limits: { fileSize: 100 * 1024 * 1024 },
  fileFilter: (_req: unknown, file: Express.Multer.File, cb: (error: Error | null, acceptFile: boolean) => void) => {
    const allowed = ['.pdf', '.doc', '.docx', '.txt', '.xlsx', '.xls', '.ppt', '.pptx', '.png', '.jpg', '.jpeg', '.webp', '.zip'];
    if (!allowed.includes(extname(file.originalname).toLowerCase())) return cb(new BadRequestException('Only PDF, DOC, DOCX, TXT, Excel, PowerPoint, image and ZIP files are allowed'), false);
    cb(null, true);
  },
};

export const courseImageUpload = {
  storage: diskStorage({
    destination: destinationFor('courses'),
    filename: secureFilename,
  }),
  limits: { fileSize: 50 * 1024 * 1024 },
  fileFilter: (_req: unknown, file: Express.Multer.File, cb: (error: Error | null, acceptFile: boolean) => void) => {
    const allowed = ['.png', '.jpg', '.jpeg', '.webp'];
    if (!allowed.includes(extname(file.originalname).toLowerCase())) return cb(new BadRequestException('Only PNG, JPG, JPEG and WEBP images are allowed'), false);
    cb(null, true);
  },
};

export const courseMaterialUpload = {
  storage: diskStorage({
    destination: destinationFor('course-materials'),
    filename: secureFilename,
  }),
  limits: { fileSize: 100 * 1024 * 1024 },
  fileFilter: (_req: unknown, file: Express.Multer.File, cb: (error: Error | null, acceptFile: boolean) => void) => {
    const allowed = ['.pdf', '.epub', '.mobi', '.doc', '.docx', '.txt', '.xlsx', '.xls', '.ppt', '.pptx', '.png', '.jpg', '.jpeg', '.webp', '.zip'];
    if (!allowed.includes(extname(file.originalname).toLowerCase())) return cb(new BadRequestException('Only PDF, EPUB, MOBI, DOC, DOCX, TXT, Excel, PowerPoint, image and ZIP files are allowed'), false);
    cb(null, true);
  },
};

export const videoLessonUpload = {
  storage: diskStorage({
    destination: destinationFor('video-lessons'),
    filename: secureFilename,
  }),
  limits: { fileSize: MAX_VIDEO_LESSON_SIZE_BYTES },
  fileFilter: (_req: unknown, file: Express.Multer.File, cb: (error: Error | null, acceptFile: boolean) => void) => {
    const allowed = ['.mp4', '.webm', '.mov', '.m4v'];
    const extension = extname(file.originalname).toLowerCase();
    if (!file.mimetype.startsWith('video/') || !allowed.includes(extension)) return cb(new BadRequestException('Only MP4, WEBM, MOV and M4V video lessons are allowed.'), false);
    cb(null, true);
  },
};

export const videoLessonPreviewUpload = {
  storage: diskStorage({
    destination: destinationFor('video-lessons'),
    filename: secureFilename,
  }),
  limits: { fileSize: MAX_VIDEO_PREVIEW_SIZE_BYTES },
  fileFilter: (_req: unknown, file: Express.Multer.File, cb: (error: Error | null, acceptFile: boolean) => void) => {
    const allowed = ['.mp4', '.webm', '.mov', '.m4v'];
    const extension = extname(file.originalname).toLowerCase();
    if (!file.mimetype.startsWith('video/') || !allowed.includes(extension)) return cb(new BadRequestException('Only MP4, WEBM, MOV and M4V preview videos are allowed.'), false);
    cb(null, true);
  },
};

export const videoLessonWithCoverUpload = {
  storage: diskStorage({
    destination: (req: unknown, file: Express.Multer.File, cb: (error: Error | null, destination: string) => void) => {
      destinationFor(file.fieldname === 'cover' ? 'covers' : 'video-lessons')(req, file, cb);
    },
    filename: secureFilename,
  }),
  limits: { fileSize: MAX_VIDEO_LESSON_SIZE_BYTES },
  fileFilter: (_req: unknown, file: Express.Multer.File, cb: (error: Error | null, acceptFile: boolean) => void) => {
    const extension = extname(file.originalname).toLowerCase();
    if (file.fieldname === 'cover') {
      const allowed = ['.png', '.jpg', '.jpeg', '.webp'];
      if (!file.mimetype.startsWith('image/') || !allowed.includes(extension)) return cb(new BadRequestException('Only PNG, JPG, JPEG and WEBP cover images are allowed.'), false);
    } else {
      const allowed = ['.mp4', '.webm', '.mov', '.m4v'];
      if (!file.mimetype.startsWith('video/') || !allowed.includes(extension)) return cb(new BadRequestException('Only MP4, WEBM, MOV and M4V video lessons are allowed.'), false);
    }
    cb(null, true);
  },
};

export const certificateUpload = {
  storage: diskStorage({
    destination: destinationFor('certificates'),
    filename: secureFilename,
  }),
  limits: { fileSize: 50 * 1024 * 1024 },
  fileFilter: (_req: unknown, file: Express.Multer.File, cb: (error: Error | null, acceptFile: boolean) => void) => {
    const allowed = ['.pdf', '.png', '.jpg', '.jpeg', '.webp'];
    if (!allowed.includes(extname(file.originalname).toLowerCase())) return cb(new BadRequestException('Only PDF, PNG, JPG, JPEG and WEBP certificate files are allowed'), false);
    cb(null, true);
  },
};

export const profileImageUpload = {
  storage: diskStorage({
    destination: destinationFor('profiles'),
    filename: secureFilename,
  }),
  limits: { fileSize: 50 * 1024 * 1024 },
  fileFilter: (_req: unknown, file: Express.Multer.File, cb: (error: Error | null, acceptFile: boolean) => void) => {
    const allowed = ['.png', '.jpg', '.jpeg', '.webp'];
    const extension = extname(file.originalname).toLowerCase();
    if (!file.mimetype.startsWith('image/') || !allowed.includes(extension)) return cb(new BadRequestException('Only PNG, JPG, JPEG and WEBP profile images are allowed'), false);
    cb(null, true);
  },
};

export const coverImageUpload = {
  storage: diskStorage({
    destination: destinationFor('covers'),
    filename: secureFilename,
  }),
  limits: { fileSize: 50 * 1024 * 1024 },
  fileFilter: (_req: unknown, file: Express.Multer.File, cb: (error: Error | null, acceptFile: boolean) => void) => {
    const allowed = ['.png', '.jpg', '.jpeg', '.webp'];
    const extension = extname(file.originalname).toLowerCase();
    if (!file.mimetype.startsWith('image/') || !allowed.includes(extension)) return cb(new BadRequestException('Only PNG, JPG, JPEG and WEBP cover images are allowed.'), false);
    cb(null, true);
  },
};

export const groupImageUpload = {
  storage: diskStorage({
    destination: destinationFor('groups'),
    filename: secureFilename,
  }),
  limits: { fileSize: 50 * 1024 * 1024 },
  fileFilter: (_req: unknown, file: Express.Multer.File, cb: (error: Error | null, acceptFile: boolean) => void) => {
    const allowed = ['.png', '.jpg', '.jpeg', '.webp'];
    const extension = extname(file.originalname).toLowerCase();
    if (!file.mimetype.startsWith('image/') || !allowed.includes(extension)) return cb(new BadRequestException('Only PNG, JPG, JPEG and WEBP group logos are allowed.'), false);
    cb(null, true);
  },
};

export const postMediaUpload = {
  storage: diskStorage({
    destination: destinationFor('posts'),
    filename: secureFilename,
  }),
  limits: { fileSize: 100 * 1024 * 1024 },
  fileFilter: (_req: unknown, file: Express.Multer.File, cb: (error: Error | null, acceptFile: boolean) => void) => {
    const allowedImages = ['.png', '.jpg', '.jpeg', '.jfif', '.webp', '.gif', '.bmp', '.avif', '.heic', '.heif', '.tif', '.tiff'];
    const allowedVideos = ['.mp4', '.webm', '.mov', '.m4v'];
    const extension = extname(file.originalname).toLowerCase();
    const validImage = file.mimetype.startsWith('image/') && allowedImages.includes(extension);
    const validVideo = file.mimetype.startsWith('video/') && allowedVideos.includes(extension);
    if (!validImage && !validVideo) return cb(new BadRequestException('Please upload a supported image or MP4, WEBM, MOV, or M4V video.'), false);
    cb(null, true);
  },
};

export const postImageUpload = postMediaUpload;

export const storyMediaUpload = {
  storage: diskStorage({
    destination: destinationFor('stories'),
    filename: secureFilename,
  }),
  limits: { fileSize: 250 * 1024 * 1024 },
  fileFilter: (_req: unknown, file: Express.Multer.File, cb: (error: Error | null, acceptFile: boolean) => void) => {
    const allowedImages = ['.png', '.jpg', '.jpeg', '.webp', '.gif'];
    const allowedVideos = ['.mp4', '.webm', '.mov', '.m4v'];
    const extension = extname(file.originalname).toLowerCase();
    const validImage = file.mimetype.startsWith('image/') && allowedImages.includes(extension);
    const validVideo = file.mimetype.startsWith('video/') && allowedVideos.includes(extension);
    if (!validImage && !validVideo) return cb(new BadRequestException('Only PNG/JPG/WEBP/GIF images or MP4/WEBM/MOV videos can be used in stories.'), false);
    cb(null, true);
  },
};

export const storyImageUpload = storyMediaUpload;

export const chatMediaUpload = {
  storage: diskStorage({
    destination: destinationFor('chat'),
    filename: secureFilename,
  }),
  limits: { fileSize: 250 * 1024 * 1024 },
  fileFilter: (_req: unknown, file: Express.Multer.File, cb: (error: Error | null, acceptFile: boolean) => void) => {
    const allowedImages = ['.png', '.jpg', '.jpeg', '.webp', '.gif'];
    const allowedVideos = ['.mp4', '.webm', '.mov', '.m4v'];
    const extension = extname(file.originalname).toLowerCase();
    const validImage = file.mimetype.startsWith('image/') && allowedImages.includes(extension);
    const validVideo = file.mimetype.startsWith('video/') && allowedVideos.includes(extension);
    if (!validImage && !validVideo) return cb(new BadRequestException('Only PNG/JPG/WEBP/GIF images or MP4/WEBM/MOV videos can be sent in chat.'), false);
    cb(null, true);
  },
};

// Keep the old export name for any existing imports.
export const chatImageUpload = chatMediaUpload;
