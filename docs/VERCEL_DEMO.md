# Vercel Portfolio Demo Deployment Guide

> **Academic Prototype Notice:** AI Smart Vote is a portfolio and academic mock-election prototype. It is **not** certified, authorized, or suitable for public, legal, or high-stakes elections. Do not use real citizen IDs, real voter records, or real biometric imagery in the hosted demo.

## 1. Architecture for the Free Vercel Demo

Deploy the **frontend** (`frontend/`) and **FastAPI backend** (`backend/`) together as Vercel Services connected to a **separate, demo-only Supabase project** (never reuse a project containing real user or database credentials). The root [vercel.json](../vercel.json) uses public `/api/*` routing for the backend and a catch-all route for the frontend; no Vercel service binding is required because the frontend calls the backend from the browser over the shared deployment origin.

- **Browser → Vercel Static SPA:** Serves the React/Vite bundle through the `frontend` Vercel Service.
- **Browser → Supabase Auth (Demo Project):** Uses only the public `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`.
- **Browser → FastAPI Backend:** Reaches same-origin `/api/*` routes on the shared deployment.

## 2. Vercel Project Settings

| Setting | Value |
|---|---|
| Repository Root Directory | `.` |
| Vercel Configuration | Root [vercel.json](../vercel.json) |
| Frontend Service | `frontend`, Vite, public catch-all |
| Backend Service | `backend`, FastAPI, public `/api/*` |
| Service Bindings | None |
| Node.js Version | `22.x` (matches `.nvmrc`) |

[Root vercel.json](../vercel.json) configures:
- SPA rewrite (`/(.*)` → `/index.html`) so direct navigation and reloads on `/login`, `/register`, `/citizen`, `/authority`, etc. do not 404.
- Security headers (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`).
- `Permissions-Policy: camera=(), microphone=(), geolocation=()` — disables real camera/biometric and geolocation collection in the hosted portfolio demo.

## 3. Environment Variables

### Frontend (Vercel Project Settings — public browser values only)

| Variable | Required | Notes |
|---|---|---|
| `VITE_SUPABASE_URL` | Yes | Demo Supabase project HTTPS URL (`https://<demo-ref>.supabase.co`) |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Yes | Publishable key (or legacy `anon` key). **Never** put `sb_secret_` or `service_role` here. |
| `VITE_API_BASE_URL` | Optional | Public HTTPS URL of the hosted FastAPI backend. Leave blank if using same-origin `/api` proxy. |

> `frontend/src/services/supabase.ts` explicitly rejects `sb_secret_*` and `service_role` keys in the browser and requires `https://` outside `localhost` / `127.0.0.1`.

### Backend (Only on the backend host — never in Vercel frontend env)

| Variable | Required | Notes |
|---|---|---|
| `DATABASE_URL` | Yes | TLS-enabled `postgresql+psycopg://...sslmode=require` URI for the **demo** Supabase project |
| `SUPABASE_URL` | Yes | Same demo Supabase project URL |
| `SUPABASE_PUBLISHABLE_KEY` | Yes | Publishable key for `/auth/v1/user` verification |
| `ALLOWED_ORIGINS` | Yes | Exact Vercel origin(s), e.g. `https://your-demo.vercel.app` (no trailing slash) |
| `ENVIRONMENT` | Yes | `production` |
| `LOCATION_PROVIDER` | No | Keep `disabled` in the demo |
| `LOCATION_PROVIDER_APPROVED` | No | Keep `false` in the demo |
| `FACE_MODEL_PATH`, `FACE_DETECTOR_MODEL_PATH`, `IRIS_MODEL_PATH`, `IRIS_PYTHON_PATH` | No | Leave unset to disable biometric collection (fail-closed) |
| `TEMPLATE_ENCRYPTION_KEY` | No | Leave unset if biometric enrollment is disabled |

## 4. Separate Demo Supabase Project Setup

1. Create a new Supabase project dedicated to the portfolio demo (do **not** reuse local/shared credentials).
2. In **Authentication → Providers → Email**:
   - Enable Email/Password.
   - Set minimum password length to **10 characters**.
   - Keep **Phone** disabled.
   - For a frictionless portfolio demo, use a dedicated demo SMTP sender (or document email confirmation requirements for reviewers).
3. In **Authentication → URL Configuration**:
   - **Site URL:** `https://<your-demo>.vercel.app`
   - **Additional Redirect URLs:**
     - `https://<your-demo>.vercel.app/register`
     - `https://<your-demo>.vercel.app/reset-password`
     - `http://127.0.0.1:5173/register` (optional local testing)
     - `http://127.0.0.1:5173/reset-password` (optional local testing)
4. Enable asymmetric JWT signing (`ES256` or `RS256`) so FastAPI JWKS verification works without legacy shared secrets.
5. Apply Alembic migrations (`alembic -c backend/alembic.ini upgrade head`) against the **empty demo database** after taking a backup.
6. Seed **fictional data only** — never upload real EPIC numbers, phone numbers, addresses, or photos.

## 5. Localhost & Docker Dependency Audit

| File | Reference | Impact When Hosted |
|---|---|---|
| `frontend/vite.config.ts` | `API_PROXY_TARGET \|\| "http://127.0.0.1:8000"` | Dev-server proxy only; unused in Vercel production build. |
| `frontend/src/services/supabase.ts` | Allows `http://localhost` / `http://127.0.0.1` | Safe; enforces `https://` in production. |
| `frontend/src/pages/public/PublicElectionListings.tsx` | Localhost cross-host link helper | Runs only when hostname is `localhost` or `127.0.0.1`. |
| `frontend/src/components/webcam/WebcamPreview.tsx` | Error copy mentioning HTTPS / localhost | Text only; camera disabled via `Permissions-Policy` in Vercel. |
| `backend/app/core/config.py` | Default `allowed_origins` = localhost:5173, `redis_url` = localhost:6379 | Override `ALLOWED_ORIGINS` on backend host. |
| `backend/app/security/supabase_tokens.py` | Allows `http://localhost` / `http://127.0.0.1` | Safe; enforces `https://` in production. |
| `backend/app/workers/celery_app.py` | Uses `settings.redis_url` | Optional background worker; core FastAPI API does not require Redis. |
| `docker-compose.yml` | Local `api`, `frontend`, `redis` containers | Optional local workflow only; **not required** for Vercel. |

## 6. Demo-Mode Safety Guardrails

- **No real IDs or biometrics in the demo:** The `frontend` service configuration blocks `camera`, `microphone`, and `geolocation` via `Permissions-Policy`, and biometric model env vars remain unset on the backend so endpoints fail closed.
- **Demo Role Login visibility:** In the current code, `Demo Role Login` on `/login`, `/official-login`, and `/register` is gated behind `import.meta.env.DEV`. It works locally in Vite dev mode and is intentionally hidden in production builds (`npm run build`) to avoid exposing synthetic role shortcuts on real deployments. If you want one-click Demo Role Login enabled on the **separate Vercel portfolio demo only**, gate it behind an explicit opt-in flag (`VITE_PORTFOLIO_DEMO=true`) after review.

## 7. Required Independent Reviews Before Any Real Election Use

Before considering this system for any real institutional or public election:

- **Security:** Independent penetration testing, end-to-end cryptographic verifiability protocol review (beyond mock DB separation), least-privilege PostgreSQL runtime role with per-role/per-jurisdiction RLS policies and automated cross-account matrix tests, secret rotation & KMS/HSM key management, shared distributed rate limiting, MFA enforcement for officials, and tamper-evident external audit log anchoring.
- **Privacy & Legal:** Data Protection Impact Assessment (DPIA), legal basis and retention/deletion verification for any personal or biometric data, third-party processor agreements (Supabase, SMTP, hosting, any geocoder), and strict separation of voter identity from ballot content under threat modeling (including coerced/compromised admin scenarios).
- **Accessibility & Usability:** Independent WCAG 2.1/2.2 AA audit across screen readers, keyboard-only navigation, color contrast, mobile viewports, and multilingual (`en` / `hi` / `kn`) ballot comprehension testing.
- **Biometrics & Bias:** Demographic fairness, presentation-attack detection (PAD / ISO 30107-3), FAR/FRR/APCER/BPCER evaluation on consented datasets, licensed model compliance, and accessible non-biometric fallback verification.
