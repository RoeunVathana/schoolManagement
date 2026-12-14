# CampusFlow serverless deployment

This directory documents the serverless target without changing the current VPS.

## Target topology

- Frontend: Vercel, using `frontend/` as the project root and `npm run build` as the build command.
- API: Google Cloud Run, built from `backend/Dockerfile`.
- Database: a managed PostgreSQL provider such as Neon or Supabase.
- Media: Firebase Storage (`MEDIA_STORAGE=firebase`).
- Email: Resend with a verified sender domain.
- Retention cleanup: an external scheduler/job; set `MEDIA_RETENTION_ENABLED=false` in Cloud Run.

The current RackNerd VPS stays online until the new API, database restore, media, authentication, OTP, attendance, and admin workflows have been tested.

## Required order

1. Create or select a cloud project and confirm billing/quotas.
2. Create managed PostgreSQL and restore a backup from the VPS database.
3. Create the Cloud Run service with the variables in `cloud-run.env.example`.
4. Deploy the Vercel frontend with `vercel.env.example` values.
5. Verify health, login, OTP email, media upload, attendance updates, and admin create/edit/delete flows.
6. Add custom domains and only then perform a DNS cutover.

## Secrets

Do not commit real values from `backend/.env`, service-account JSON, Firebase private keys, JWT secrets, Resend keys, or database URLs. Put backend secrets in Google Secret Manager/Cloud Run secret references and frontend public configuration in Vercel environment variables.

## Rollback

Keep the current VPS and DNS records unchanged during validation. Rollback is a DNS change back to the existing VPS/API endpoints.
