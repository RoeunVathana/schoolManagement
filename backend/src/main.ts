// Deployment marker: keep this harmless comment when a remote service restart is requested.
import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import compression from 'compression';
import { uploadsRoot } from './common/upload-paths';
import { NextFunction, Request, Response } from 'express';
import { randomUUID } from 'crypto';
import { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module';
import { GlobalExceptionFilter } from './common/filters/global-exception.filter';
import { GlobalResponseInterceptor } from './common/interceptors/global-response.interceptor';
import { SecurityService } from './security/security.service';

function getAllowedOrigins(config: ConfigService, nodeEnv: string): string[] {
  const configuredOrigins = [
    config.get<string>('CORS_ORIGINS'),
    config.get<string>('FRONTEND_URL'),
    config.get<string>('PUBLIC_APP_URL'),
    'https://campusflowlms.xyz',
    'https://www.campusflowlms.xyz',
    // Free Vercel frontend deployment. Keep this exact origin rather than
    // allowing every *.vercel.app preview domain.
    'https://school-management-rho-amber.vercel.app',
    nodeEnv === 'production' ? 'https://campusflowlms.xyz' : 'http://localhost:5173',
    // Vite may bind to the IPv4 loopback address during local responsive
    // testing. Keep the browser origin equivalent to localhost so API calls
    // do not fail only because the test uses 127.0.0.1.
    nodeEnv === 'production' ? '' : 'http://127.0.0.1:5173',
  ]
    .filter((value): value is string => typeof value === 'string')
    .flatMap((value) => value.split(','))
    .map((origin) => origin.trim().replace(/\/$/, ''))
    .filter(Boolean);

  return [...new Set(configuredOrigins)];
}

function getPositiveLimit(config: ConfigService, key: string, fallback: number): number {
  const value = Number(config.get<string | number>(key, fallback));
  return Number.isInteger(value) && value > 0 ? value : fallback;
}

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  const config = app.get(ConfigService);
  const nodeEnv = String(config.get<string>('NODE_ENV', 'development')).toLowerCase();
  const allowedOrigins = getAllowedOrigins(config, nodeEnv);

  // Railway terminates TLS in front of the app. Trust its first proxy in
  // production, but do not trust client-supplied forwarded headers locally.
  app.set('trust proxy', nodeEnv === 'production' ? 1 : false);
  app.getHttpAdapter().getInstance().disable('x-powered-by');

  // Attach a safe correlation ID before body parsing so even malformed or
  // oversized requests can be matched to the server logs.
  app.use((request: Request, response: Response, next: NextFunction) => {
    const incomingRequestId = request.header('x-request-id');
    const requestId = incomingRequestId && /^[A-Za-z0-9._:-]{1,100}$/.test(incomingRequestId)
      ? incomingRequestId
      : randomUUID();
    (request as Request & { requestId?: string }).requestId = requestId;
    response.setHeader('X-Request-ID', requestId);
    next();
  });
  const security = app.get(SecurityService);
  app.use(async (request: Request & { requestId?: string }, response: Response, next: NextFunction) => {
    const blocked = await security.isBlocked(security.clientIp(request));
    if (blocked) return security.writeBlockedResponse(request, response);

    const threat = security.inspectRequest(request);
    if (threat && security.recordThreat(request, threat)) return security.writeBlockedResponse(request, response);

    response.once('finish', () => security.observeResponse(request, response.statusCode));
    next();
  });
  app.useBodyParser('json', { limit: '1mb' });
  app.useBodyParser('urlencoded', { extended: false, limit: '1mb', parameterLimit: 100 });
  app.use((error: unknown, request: Request & { requestId?: string }, response: Response, next: NextFunction) => {
    if (response.headersSent) return next(error);
    const errorCode = typeof error === 'object' && error !== null && 'type' in error
      ? String((error as { type?: unknown }).type || '')
      : '';
    const isPayloadTooLarge = errorCode === 'entity.too.large' || (error instanceof Error && error.name === 'PayloadTooLargeError');
    const isMalformedJson = errorCode === 'entity.parse.failed' || (error instanceof SyntaxError && 'body' in error);
    if (!isPayloadTooLarge && !isMalformedJson) return next(error);

    const statusCode = isPayloadTooLarge ? 413 : 400;
    const message = isPayloadTooLarge ? 'Request body is too large.' : 'The request body contains invalid JSON.';
    response.status(statusCode).json({ success: false, message, statusCode, requestId: request.requestId });
  });
  app.use(compression({ threshold: 1024, level: 6 }));
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'none'"],
          baseUri: ["'none'"],
          formAction: ["'none'"],
          frameAncestors: ["'none'"],
          objectSrc: ["'none'"],
          imgSrc: ["'self'", 'data:', 'https:'],
          mediaSrc: ["'self'", 'https:'],
        },
      },
      strictTransportSecurity: nodeEnv === 'production' ? undefined : false,
      crossOriginResourcePolicy: { policy: 'cross-origin' },
      referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
      frameguard: { action: 'deny' },
    }),
  );
  app.use((request: Request, response: Response, next: NextFunction) => {
    response.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    response.setHeader('X-Permitted-Cross-Domain-Policies', 'none');
    response.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive');
    if (/^\/health(?:\/|$)/.test(request.path) || /^\/(?:auth|api\/auth|payments|storefront\/courses\/[^/]+\/checkout)(?:\/|$)/.test(request.path)) {
      response.setHeader('Cache-Control', 'no-store');
      response.setHeader('Pragma', 'no-cache');
    } else if (request.method === 'GET' && (/^\/storefront\/courses(?:\/[^/]+)?$/.test(request.path) || request.path === '/api/community')) {
      response.setHeader('Cache-Control', 'public, max-age=15, stale-while-revalidate=30');
    }
    next();
  });

  app.enableCors({
    origin: (origin, callback) => callback(null, !origin || allowedOrigins.includes(origin)),
    credentials: false,
    methods: ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With'],
    maxAge: 86400,
  });

  const generalLimiter = rateLimit({
    windowMs: 60 * 1000,
    limit: getPositiveLimit(config, 'RATE_LIMIT_PER_MINUTE', 240),
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    // Static media and health probes should not consume API request budget.
    // This keeps monitoring reliable and prevents image-heavy pages from
    // exhausting the limiter before their API calls are made.
    skip: (request) => request.method === 'OPTIONS'
      || request.path.startsWith('/uploads/')
      || request.path === '/health/live',
    message: { success: false, message: 'Too many requests. Please try again shortly.' },
  });
  const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: getPositiveLimit(config, 'AUTH_RATE_LIMIT', 30),
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { success: false, message: 'Too many authentication attempts. Please try again later.' },
  });
  const contactLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: getPositiveLimit(config, 'CONTACT_RATE_LIMIT', 12),
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    skip: (request) => request.method !== 'POST',
    message: { success: false, message: 'Too many contact messages. Please try again later.' },
  });
  const codeRunLimiter = rateLimit({
    windowMs: 60 * 1000,
    limit: getPositiveLimit(config, 'CODE_RUN_RATE_LIMIT', 12),
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { success: false, message: 'Too many code runs. Please wait a moment before trying again.' },
  });
  const aiSupportLimiter = rateLimit({
    windowMs: 60 * 1000,
    limit: getPositiveLimit(config, 'AI_RATE_LIMIT_PER_MINUTE', 20),
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { success: false, message: 'Too many AI support requests. Please wait a moment before trying again.' },
  });
  const paymentLimiter = rateLimit({
    windowMs: 60 * 1000,
    limit: getPositiveLimit(config, 'PAYMENT_RATE_LIMIT', 30),
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { success: false, message: 'Too many payment checks. Please wait a moment before trying again.' },
  });
  const checkoutLimiter = rateLimit({
    windowMs: 60 * 1000,
    limit: getPositiveLimit(config, 'PAYMENT_RATE_LIMIT', 30),
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    // Course browsing is public and should not consume payment attempts.
    skip: (request) => request.method !== 'POST' || !request.path.endsWith('/checkout'),
    message: { success: false, message: 'Too many checkout attempts. Please wait a moment before trying again.' },
  });
  app.use(generalLimiter);
  app.use('/contact', contactLimiter);
  app.use('/code/run', codeRunLimiter);
  app.use('/api/community-support', aiSupportLimiter);
  app.use('/payments', paymentLimiter);
  app.use('/storefront/courses', checkoutLimiter);
  app.use(
    [
      '/auth/login',
      '/auth/register',
      '/auth/google',
      '/auth/refresh',
      '/auth/forgot-password',
      '/auth/reset-password',
      '/auth/admin/forgot-password',
      '/auth/admin/reset-password',
      '/api/auth/login',
      '/api/auth/register',
      '/api/auth/refresh',
      '/api/auth/forgot-password',
      '/api/auth/reset-password',
    ],
    authLimiter,
  );

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: { enableImplicitConversion: true },
    }),
  );
  app.useGlobalFilters(new GlobalExceptionFilter());
  app.useGlobalInterceptors(new GlobalResponseInterceptor());
  app.useStaticAssets(uploadsRoot(), {
    prefix: '/uploads/',
    index: false,
    dotfiles: 'deny',
    setHeaders: (response) => {
      response.setHeader('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'; object-src 'none'");
      response.setHeader('X-Content-Type-Options', 'nosniff');
      response.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
      // Upload filenames are generated with a timestamp/random suffix and
      // never change in place, so media can be cached safely for repeat views.
      response.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    },
  });

  const enableSwagger =
    String(config.get<string>('ENABLE_SWAGGER', nodeEnv !== 'production' ? 'true' : 'false')).toLowerCase() === 'true';
  if (enableSwagger) {
    const swaggerConfig = new DocumentBuilder()
      .setTitle('Student Management System API')
      .setDescription('REST API for the student and learning management system')
      .setVersion('1.0')
      .addBearerAuth()
      .build();
    SwaggerModule.setup('api/docs', app, SwaggerModule.createDocument(app, swaggerConfig));
  }

  app.enableShutdownHooks();
  await app.listen(config.get<number>('PORT', 3001), '0.0.0.0');
  const server = app.getHttpServer();
  server.requestTimeout = 120_000;
  server.keepAliveTimeout = 65_000;
  server.headersTimeout = 66_000;
  server.maxHeadersCount = 100;
  server.maxRequestsPerSocket = 1000;
}

void bootstrap();
