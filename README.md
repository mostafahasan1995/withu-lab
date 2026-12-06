# withu-lab

Private test lab for the company project **With U** (backend + frontend). It exists so design (Figma)
and code changes can be built and tested on GitHub Actions without waiting on the company staging server.

## Rules

- **GitLab is the source of truth.** Changes made here go back as GitLab merge requests into `dev`
  (front) / `develop` (back). Nothing here goes to production (only the temporary preview below).
- **Never copy real secrets here.** Only fake test values (see `back/.env.ci.example`). No `.env` files.

## Source

| Folder   | GitLab project (gitlab.diriw.com)    | Id | Branch    | Commit                                     |
| -------- | ------------------------------------ | -- | --------- | ------------------------------------------ |
| `back/`  | `withu-new/withunew-back` (NestJS)   | 70 | `feature/admin-settings-banners-footer` | `bb41268` (from `develop` 8fb8b6c3) |
| `front/` | `withu-new/withunew-front` (Next.js) | 71 | `feature/admin-settings-banners-footer` | `2ea8d9a` (from `dev` 6520fa72) |

The backend default branch (`main`) holds only a README; `develop` is the active branch.

## CI (GitHub Actions)

| Workflow    | Runs on changes to | What it does |
| ----------- | ------------------ | ------------ |
| `back.yml`  | `back/**`          | typecheck, lint, format check, unit tests, build (as `back/.gitlab-ci.yml`); smoke job: Postgres + Redis, `db:setup`, seed, boot the API, OTP login with code `0000`; e2e job: `npm run test:e2e` on Postgres |
| `front.yml` | `front/**`         | for `web` and `admin`: format, lint, typecheck, unit, build (as `front/ci/web.yml` and `front/ci/admin.yml`) |
| `e2e.yml`   | both               | backend + both Next.js apps (standalone) pointed at it; API smoke + page checks |
| `admin-settings-banners-footer-e2e.yml` | `back/**`, `front/**`, `e2e/admin-settings-banners-footer/**` | backend (seeded, admin `admin@withu.test`) and the admin app with `STORAGE_URL`; Playwright (`e2e/admin-settings-banners-footer/`, Arabic) signs in as admins, adds a banner with a dropped image (field checks), edits it with a new image, searches, deletes, drags the order (mouse and keyboard; `banners.sort` and the public `Banner/active` checked), saves the footer description, uploads / replaces / deletes the logo (SVG and PNG) and adds, edits and deletes social links (database, API and stored files checked); artifacts `admin-settings-banners-footer-screenshots`, `admin-settings-banners-footer-playwright-report` |
| `images.yml` | `back/**`, `front/**`, `deploy/preview/**` (main) | builds the preview images and pushes them to GHCR: `ghcr.io/mostafahasan1995/withu-lab-{back,web,admin}:preview` and `:<sha>` |

The first three also run on pull requests; all run by hand (`workflow_dispatch`).

`deploy/preview/` holds a temporary preview stack (compose + backend Dockerfile, fake values only):
Postgres, Redis, the three images and Cloudflare quick tunnels, no host ports.

## Backend facts

- PostgreSQL 16 through Prisma 7 (`@prisma/adapter-pg`). No migrations folder: schema is applied with
  `npm run db:setup` (`prisma/sql/sequences.sql`, then `prisma db push`). Seed: `npm run seed`
  (admin + reference data).
- Redis: BullMQ queue and realtime pub/sub. `QUEUE_DRIVER=memory` / `REALTIME_DRIVER=memory` run without it
  (default when `NODE_ENV=test`).
- Start: `npm run build && npm run start:prod` (`node dist/main`). Port `PORT` (3000). Prefix `api/v1`;
  `/health` has no prefix. Swagger at `/docs` (JSON `/docs-json`), off when `NODE_ENV=production`.
- Rate limit: 60 requests per minute per account (a valid bearer token) or, without one, per client IP.
  The web and admin servers send the visitor's IP as `X-Forwarded-For`; the API trusts that header only
  from `TRUST_PROXY_HOPS` proxies (the web/admin server, or the reverse proxy, in front of it count as one).
- OTP: `POST /api/v1/ordinaries/login` or `/api/v1/business/login` `{phone, type_message: "sms"}`, then
  `POST .../checkCode` `{phone, code}` returns `data.access_token`. `OTP_FIXED_CODE=0000` makes every code
  `0000`; startup refuses it when `NODE_ENV=production`. SMS and e-mail are only logged (no provider yet).

## Backend environment (`back/.env.ci.example`)

All values in the file are fake. Validated at startup by `back/src/config/env.validation.ts`.

| Variable | CI value | Real value needed for |
| -------- | -------- | --------------------- |
| `NODE_ENV` | `development` (`test` in the e2e job) | - |
| `PORT` | `3000` | - |
| `DATABASE_URL` | CI Postgres container | a real database |
| `CORS_ORIGIN`, `TRUST_PROXY_HOPS` | `*`, `0` | deployment behind a proxy |
| `JWT_SECRET_BUSINESS` / `_ORDINARY` / `_ADMIN` / `_EMPLOYEE` | fake, 32+ chars | any shared/real environment |
| `JWT_TTL`, `PRICE_SNAPSHOT_TTL_MINUTES`, `OTP_TTL_SECONDS`, `OTP_MAX_ATTEMPTS` | defaults | - |
| `OTP_FIXED_CODE` | `0000` | must be unset in production |
| `STORAGE_DRIVER`, `STORAGE_LOCAL_DIR`, `STORAGE_PUBLIC_URL`, `TRANSLATIONS_DIR` | `local` disk, served read-only under the path of `STORAGE_PUBLIC_URL` (`/uploads`) | - |
| `STORAGE_ENDPOINT` / `_REGION` / `_BUCKET` / `_KEY` / `_SECRET` | not set | **real** DigitalOcean Spaces (S3) storage, only with `STORAGE_DRIVER=s3` |
| `REDIS_URL`, `QUEUE_DRIVER`, `REALTIME_DRIVER` | CI Redis container, `bullmq`, `redis` | a real Redis |
| `EXCHANGE_RATE_API_KEY` | `demo` (public demo key) | **real** fastforex.io key for real exchange rates |
| `ZATCA_ENV`, `ZATCA_BASE_URL` | `sandbox`, unset | **real** ZATCA onboarding for simulation/production e-invoicing |
| `ZATCA_ENCRYPTION_KEY` | fake, 32+ bytes | any environment that stores real ZATCA keys |
| `PAYMENT_WEBHOOK_SECRET` | fake | **real** payment provider (the code has only a fake gateway today) |
| `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD` | `admin@withu.test` / fake | seed script only |

Not configurable yet in the backend code (adapters only log or fake): SMS/WhatsApp provider, e-mail sender,
payment gateway. Google Translate uses the public endpoint with no key.

## Frontend environment

Each app (`front/apps/web`, `front/apps/admin`) needs `API_URL` (backend origin, no `/api/v1`),
`APP_URL` and `SESSION_SECRET` (32+ chars, different per app); see each `.env.example`. CI uses fake values.
The web app shows unit photos through its own `/media/<stored path>` route (the CSP allows same-origin
images only); `STORAGE_URL` is where that route fetches them, as seen from the web server (the backend's
`STORAGE_PUBLIC_URL`; default `API_URL` + `/uploads`, the S3/Spaces URL in production).
