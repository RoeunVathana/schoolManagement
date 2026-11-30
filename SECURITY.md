# Security baseline

## Production environment

Set these Railway backend variables before deploying:

- `NODE_ENV=production`
- `JWT_ACCESS_SECRET` and `JWT_REFRESH_SECRET`: two different random values, each at least 32 characters
- `PASSWORD_RESET_OTP_SECRET`: a separate random value of at least 32 characters for password-reset OTP hashing (required in production)
- `REDIS_URL`: a private Redis connection URL; keep it in Railway variables and never commit it
- `JWT_ISSUER` and `JWT_AUDIENCE`: keep stable per deployment, for example `campusflow-api` and `campusflow-web`
- `FRONTEND_URL`: the exact HTTPS website origin, for example `https://campusflowlms.xyz`
- `CORS_ORIGINS`: comma-separated exact HTTPS origins when more than one frontend is used
- `ENABLE_SWAGGER=false`
- `RATE_LIMIT_PER_MINUTE=240`
- `AUTH_RATE_LIMIT=30`
- `CONTACT_RATE_LIMIT=12` to limit anonymous contact-form submissions per IP
- `AI_RATE_LIMIT_PER_MINUTE=20` to limit anonymous AI support and speech generation per IP
- `LOGIN_FAILURE_THRESHOLD=5` and `LOGIN_FAILURE_DELAY_SECONDS=10` to add a progressive login delay after five failed attempts
- `HEALTH_DETAILS=false` in production so the public health endpoint does not expose cache, media, or SMTP diagnostics
- `SECURITY_BLOCK_MINUTES=30`, `SECURITY_STRIKE_THRESHOLD=8`, and `SECURITY_STRIKE_WINDOW_MS=600000` to block suspicious IPs and alert the configured Telegram chat
- `DATABASE_MIGRATION_MODE=migrate` after the existing database has a Prisma migration history

Generate secrets locally with:

```powershell
node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
```

Never commit `.env` files, passwords, card details, Firebase private keys, or JWT secrets.

## Protections enabled

- Helmet security headers on the API
- Content Security Policy, HSTS in production, safe static-media headers, and a production-only trusted proxy
- Strict allow-listed CORS with browser credentials disabled
- General request throttling and stricter authentication throttling
- Progressive login throttling: after five failed login attempts from an IP, the next attempt waits 10 seconds; each later failed attempt adds another 10 seconds
- Automatic IP blocking for common scanner, path-traversal, and injection signatures, plus repeated authentication/rate-limit failures; Redis shares active blocks across API replicas when configured
- Security block alerts sent to the configured Telegram notification chat without including passwords, tokens, cookies, or request bodies
- Whitelisted and forbidden unknown request fields
- Server-side upload signature checks reject files whose bytes do not match the allowed extension (including images, video, PDF and office archives)
- JSON and URL-encoded request bodies capped at 1 MB
- Hidden Express fingerprint and protected static-file defaults
- Production error responses no longer expose internal exception details
- Swagger is disabled by default in production
- New dashboard-created accounts require a strong password; known default passwords were removed
- Nginx security headers and a 260 MB upload ceiling for the frontend container
- Production JWTs are bound to a configured issuer and audience, and refresh tokens are checked against their owner and active account
- Authenticated request context never includes password hashes; administrator user updates use an explicit allow-list and enforce the strong-password policy
- Profile password changes require the current password and revoke existing refresh sessions
- Password-reset OTPs are HMAC-hashed with a dedicated secret, compared in constant time, limited to five attempts, single-use, and sent only over TLS
- Redis caches only public catalog/community responses with short TTLs; authenticated and sensitive responses remain uncached
- Public HTTP caching is limited to catalog/community GET responses; auth, payment, and checkout responses remain `no-store`
- Frontend production builds send a Content-Security-Policy and cross-domain policy headers
- Database seed passwords must be supplied through `SEED_ADMIN_PASSWORD`, `SEED_TEACHER_PASSWORD`, and `SEED_STUDENT_PASSWORD`; no demo passwords are embedded in the seed script
- Code execution requires an authenticated active account and is rate limited before requests reach the external sandbox

Keep Railway, PostgreSQL, Firebase Storage, and the domain provider protected with separate accounts and 2FA. HTTPS/SSL must remain enabled at the hosting layer.

## Deployment security checklist

- Rotate any credential that has ever been pasted into chat, screenshots, source files, or browser forms. This includes database passwords, SMTP passwords, Telegram bot tokens, Google OAuth client secrets, and JWT secrets.
- Use separate Railway, Firebase, Google, domain, and email accounts with 2FA.
- Keep `MEDIA_STORAGE` on Firebase/Google Cloud for production and restrict the storage bucket to the application’s intended access pattern.
- Do not run `prisma db seed` in production. If seeding a non-production environment, set all `SEED_*_PASSWORD` variables first.
- Prefer `DATABASE_MIGRATION_MODE=migrate` in production. The compatibility fallback uses `prisma db push` without `--accept-data-loss` and will fail rather than silently dropping data.
- Review Railway logs and database access regularly; never expose `.env`, private keys, or service-account JSON files.
