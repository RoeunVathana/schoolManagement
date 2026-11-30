import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Request } from 'express';
import { createHash } from 'crypto';
import { TelegramService } from '../telegram/telegram.service';
import { CacheService } from '../cache/cache.service';

type SecurityRequest = Pick<Request, 'ip' | 'path' | 'method' | 'originalUrl' | 'headers'> & { requestId?: string };
type IpState = { failures: number[]; blockedUntil: number; lastReason?: string };
type CachedBlock = { until: number; reason: string };
type LoginState = { attempts: number; lastFailedAt: number; blockedUntil: number };

@Injectable()
export class SecurityService {
  private readonly logger = new Logger(SecurityService.name);
  private readonly states = new Map<string, IpState>();
  private readonly strikeWindowMs: number;
  private readonly strikeThreshold: number;
  private readonly blockDurationMs: number;
  private readonly loginFailureThreshold: number;
  private readonly loginFailureDelaySeconds: number;
  private readonly loginStates = new Map<string, LoginState>();
  private readonly clearCache = new Map<string, number>();
  private lastCleanupAt = 0;

  constructor(
    private readonly config: ConfigService,
    private readonly telegram: TelegramService,
    private readonly cache: CacheService,
  ) {
    this.strikeWindowMs = this.positiveConfig('SECURITY_STRIKE_WINDOW_MS', 10 * 60 * 1000);
    this.strikeThreshold = this.positiveConfig('SECURITY_STRIKE_THRESHOLD', 8);
    this.blockDurationMs = this.positiveConfig('SECURITY_BLOCK_MINUTES', 30) * 60 * 1000;
    this.loginFailureThreshold = this.positiveConfig('LOGIN_FAILURE_THRESHOLD', 5);
    this.loginFailureDelaySeconds = this.positiveConfig('LOGIN_FAILURE_DELAY_SECONDS', 10);
  }

  clientIp(request: { ip?: string; socket?: { remoteAddress?: string | null } }) {
    return String(request.ip || request.socket?.remoteAddress || 'unknown').replace(/^::ffff:/, '');
  }

  async isBlocked(ip: string) {
    const state = this.states.get(ip);
    const now = Date.now();
    if (state?.blockedUntil && state.blockedUntil > now) {
      return { until: state.blockedUntil, reason: state.lastReason || 'repeated suspicious requests' };
    }
    if (state?.blockedUntil && state.blockedUntil <= now) {
      state.blockedUntil = 0;
      state.failures = [];
    }

    // Check the shared cache so a block created by another API replica is
    // enforced here too. A short negative cache avoids a Redis round-trip on
    // every request while still propagating a new block quickly.
    const cachedClearUntil = this.clearCache.get(ip) || 0;
    if (cachedClearUntil > now) return null;
    const cached = await this.cache.get<CachedBlock>(this.blockKey(ip));
    if (cached?.until && cached.until > now) {
      const sharedState = this.stateFor(ip, now);
      sharedState.blockedUntil = cached.until;
      sharedState.lastReason = cached.reason;
      return { until: cached.until, reason: cached.reason || 'repeated suspicious requests' };
    }
    this.clearCache.set(ip, now + 2_000);
    return null;
  }

  async loginCooldownSeconds(request: { ip?: string; socket?: { remoteAddress?: string | null } }) {
    const ip = this.clientIp(request);
    const state = await this.loginStateFor(ip, Date.now());
    if (!state?.blockedUntil || state.blockedUntil <= Date.now()) return 0;
    return Math.max(1, Math.ceil((state.blockedUntil - Date.now()) / 1000));
  }

  async recordLoginFailure(request: { ip?: string; socket?: { remoteAddress?: string | null } }) {
    const ip = this.clientIp(request);
    const now = Date.now();
    const current = await this.loginStateFor(ip, now);
    const attempts = current && current.lastFailedAt > now - this.strikeWindowMs ? current.attempts + 1 : 1;
    const delayMs = attempts >= this.loginFailureThreshold
      ? (attempts - this.loginFailureThreshold + 1) * this.loginFailureDelaySeconds * 1000
      : 0;
    const state: LoginState = { attempts, lastFailedAt: now, blockedUntil: delayMs ? now + delayMs : 0 };
    this.loginStates.set(ip, state);
    await this.cache.set(this.loginKey(ip), state, Math.max(1, Math.ceil(this.strikeWindowMs / 1000)));
  }

  async clearLoginFailures(request: { ip?: string; socket?: { remoteAddress?: string | null } }) {
    const ip = this.clientIp(request);
    this.loginStates.delete(ip);
    // Keep a short-lived shared tombstone so another API replica also clears
    // its in-memory copy after this IP successfully logs in.
    await this.cache.set(this.loginKey(ip), { attempts: 0, lastFailedAt: 0, blockedUntil: 0 }, Math.max(1, Math.ceil(this.strikeWindowMs / 1000)));
  }

  inspectRequest(request: SecurityRequest) {
    const target = this.normalizedTarget(request);
    if (/(?:^|[/_.])(?:\.env|\.git)(?:[/_.]|$)|(?:wp-admin|wp-login\.php|phpmyadmin|phpinfo\.php|cgi-bin|vendor\/phpunit|actuator|server-status)(?:[/?.]|$)/i.test(target)) {
      return 'automated probe for a private or administrative path';
    }
    if (/(?:\.\.[/\\]|%2e%2e|<script|javascript:|union\s+select|(?:%27|')\s*(?:or|and)\s+\d+\s*=\s*\d+)/i.test(target)) {
      return 'path traversal or injection signature';
    }
    return null;
  }

  recordThreat(request: SecurityRequest, reason: string) {
    const ip = this.clientIp(request);
    const now = Date.now();
    const state = this.stateFor(ip, now);
    state.failures.push(now);
    state.lastReason = reason;
    return this.maybeBlock(ip, request, reason, true, now, state);
  }

  observeResponse(request: SecurityRequest, statusCode: number) {
    const path = String(request.path || '').toLowerCase();
    const isAuthFailure = statusCode === 401 && (path.startsWith('/auth') || path.startsWith('/api/auth'));
    const isRateLimit = statusCode === 429;
    if (!isAuthFailure && !isRateLimit) return false;

    const reason = isRateLimit ? 'repeated rate-limit responses' : 'repeated failed authentication attempts';
    const ip = this.clientIp(request);
    const now = Date.now();
    const state = this.stateFor(ip, now);
    state.failures.push(now);
    state.lastReason = reason;
    return this.maybeBlock(ip, request, reason, false, now, state);
  }

  writeBlockedResponse(request: SecurityRequest, response: { status: (code: number) => { json: (body: unknown) => void } }) {
    response.status(403).json({
      success: false,
      message: 'Request blocked for security reasons.',
      statusCode: 403,
      ...(request.requestId ? { requestId: request.requestId } : {}),
    });
  }

  private maybeBlock(ip: string, request: SecurityRequest, reason: string, immediate: boolean, now: number, state: IpState) {
    const shouldBlock = immediate || state.failures.length >= this.strikeThreshold;
    if (!shouldBlock || state.blockedUntil > now) return state.blockedUntil > now;

    state.blockedUntil = now + this.blockDurationMs;
    state.lastReason = reason;
    this.clearCache.delete(ip);
    void this.cache.set<CachedBlock>(this.blockKey(ip), { until: state.blockedUntil, reason }, Math.ceil(this.blockDurationMs / 1000));
    this.logger.warn(`Blocked suspicious IP ${ip} for ${Math.round(this.blockDurationMs / 60_000)} minutes: ${reason}`);
    void this.telegram.sendSecurityAlert({
      ip,
      reason,
      method: String(request.method || 'UNKNOWN'),
      path: this.safePath(request.originalUrl || request.path || '/'),
      requestId: request.requestId,
      userAgent: this.safeUserAgent(request.headers?.['user-agent']),
      blockedUntil: new Date(state.blockedUntil),
    }).catch((error) => this.logger.warn(`Security Telegram alert failed: ${error instanceof Error ? error.message : String(error)}`));
    return true;
  }

  private stateFor(ip: string, now: number) {
    this.cleanup(now);
    const existing = this.states.get(ip);
    if (existing) {
      existing.failures = existing.failures.filter((timestamp) => timestamp > now - this.strikeWindowMs);
      return existing;
    }
    const state: IpState = { failures: [], blockedUntil: 0 };
    this.states.set(ip, state);
    return state;
  }

  private cleanup(now: number) {
    if (now - this.lastCleanupAt < 60_000) return;
    this.lastCleanupAt = now;
    for (const [ip, state] of this.states) {
      state.failures = state.failures.filter((timestamp) => timestamp > now - this.strikeWindowMs);
      if (!state.blockedUntil && state.failures.length === 0) this.states.delete(ip);
    }
  }

  private normalizedTarget(request: SecurityRequest) {
    const raw = String(request.originalUrl || request.path || '/').slice(0, 4096);
    try { return decodeURIComponent(raw).toLowerCase(); } catch { return raw.toLowerCase(); }
  }

  private safePath(value: string) {
    return value.replace(/[\r\n]/gu, '').slice(0, 180);
  }

  private safeUserAgent(value: string | string[] | undefined) {
    return this.safePath(Array.isArray(value) ? value[0] || '' : value || 'unknown');
  }

  private positiveConfig(key: string, fallback: number) {
    const value = Number(this.config.get<string | number>(key, fallback));
    return Number.isFinite(value) && value > 0 ? Math.floor(value) : fallback;
  }

  private blockKey(ip: string) {
    return `security:block:${createHash('sha256').update(ip).digest('hex')}`;
  }

  private loginKey(ip: string) {
    return `security:login:${createHash('sha256').update(ip).digest('hex')}`;
  }

  private async loginStateFor(ip: string, now: number) {
    const cached = await this.cache.get<LoginState>(this.loginKey(ip));
    if (cached && cached.lastFailedAt > now - this.strikeWindowMs) {
      this.loginStates.set(ip, cached);
      return cached;
    }
    if (cached) this.loginStates.delete(ip);
    const local = this.loginStates.get(ip);
    if (!local || local.lastFailedAt <= now - this.strikeWindowMs) {
      this.loginStates.delete(ip);
      return null;
    }
    return local;
  }
}
