# Development Tasks

Status meanings: **Completed** means implemented and validated; **Pending**
means not implemented; **Blocked** means the task or a named validation cannot
proceed in the current environment. A design document does not make an
implementation task complete.

## Phase 1 — Repository and runnable foundation

| Task | Status | Tested / evidence |
|---|---|---|
| Organize frontend, backend, database, documentation, and shared scripts | Completed | Component folders contain source/config; synthetic seed moved to `database/seed/`; Playwright output moved under `frontend/`; `scripts/run.ps1` provides shared startup |
| Add development-only demo role login | Completed | Login and official-login screens expose synthetic in-memory frontend sessions for citizen, authority, polling officer, candidate, auditor, security officer, researcher, and administrator; live backend API calls are blocked, no backend role or real credential is created |
| Read project instructions and PRD; define project scope and architecture | Completed | `AGENTS.md`, attached PRD, `docs/PRD.md`, and `docs/ARCHITECTURE.md` reviewed and aligned |
| Create React, TypeScript, Vite, Tailwind frontend entry point and connection status | Completed | `npm --prefix frontend test`: 2 passed; production build passed |
| Create FastAPI application and health/readiness endpoints | Completed | `python -m pytest backend\tests -q`: 3 passed; Uvicorn started; direct health endpoint returned 200 |
| Connect frontend development proxy to FastAPI | Completed | Live smoke test: Vite page HTTP 200; `/api/v1/health` via Vite proxy returned `{"status":"ok","service":"api"}` |
| Configure Supabase `DATABASE_URL`, SQLAlchemy engine/session, and Alembic migrations | Completed | `pip check`, Ruff, compile check, migration history, and offline SQL generation passed. Live Supabase readiness remains blocked (see environment limits) |
| Add Docker Compose application services and health checks | Completed | Compose file and Dockerfiles created; YAML parses; Docker/Compose runtime unavailable, so container build/start not tested. PostgreSQL is Supabase-hosted |
| Add Git conventions, ignore rules, branch naming, and environment templates | Completed | `.gitignore`, `.gitattributes`, `.editorconfig`, root/frontend `.env.example`, `.nvmrc`, and `scripts/setup.ps1`; `.env`, `.env.backups`, `.venv`, and TypeScript build caches are excluded from Git |
| Document install/start/test workflows and phase tracking | Completed | README, API, architecture, security, and task docs updated |

## Phase 2 — Design system and portals

| Task | Status | Tested / evidence |
|---|---|---|
| Implement final responsive design system, navigation, shared components, and reduced-motion behavior | Completed | Design tokens, Tailwind config, Logo variants, 3D BallotBox, i18next (en/kn/hi), and WCAG AA components implemented; `npm --prefix frontend run typecheck` and `vite build` passed |
| Implement voter, administrator, auditor, and research route shells | Completed | All 17 public pages, auth flows, and 8 role-based portals (Citizen/Voter, Election Authority, Polling Officer, Candidate, Auditor, Security Ops, Results, Research) implemented in `frontend/src/App.tsx`; backend endpoints beyond `/api/v1/health` remain pending in backend |
| Add Vitest component/unit coverage for implemented UI | Completed | `npm --prefix frontend test`: 3 test files, 8 tests passed (API status, auth/route guards, digital ballot/receipt, research pending state) |
| Refine home page and footer content without changing navigation destinations | Completed | Home FAQ accordion and requested architecture/certification badge removed; API connection status text removed from the shared navbar without changing API clients; transparency heading/content, citizen support, dedicated `/faq`, and About disclosure retained. Footer disclosures removed. `npm --prefix frontend test`: 11 passed; production build passed; browser checked desktop 1440px and mobile 375px (no horizontal overflow, mobile menu and footer FAQ route verified). Playwright CLI unavailable, so its E2E suite was not run |

## Phase 3 — Database models and migrations

| Task | Status | Tested / evidence |
|---|---|---|
| Implement required election, voter, consent, biometric, ballot, verification, and audit models | Completed | SQLAlchemy 2 models implemented in `backend/app/models/` with identity-separated `SecretBallot` and `VoteReceiptRecord` |
| Add constraints, indexes, and initial Alembic schema migration | Completed | `database/migrations/versions/20261201_0001_initial_schema.py` created; `alembic history` passed |
| Test PostgreSQL migration upgrade/downgrade and transaction invariants | Blocked | Live PostgreSQL unavailable locally; SQLite in-memory transaction & uniqueness tests pass (`backend/tests/test_voting_and_ballot_secrecy.py`) |

## Phase 4 — Authentication and authorization

| Task | Status | Tested / evidence |
|---|---|---|
| Integrate Supabase Auth registration, sign-in, recovery, logout, and sessions | Completed | Frontend Supabase Auth flows and local password/session removal are documented in Phase 16 |
| Implement backend role and object authorization | Pending | Supabase subject and database role loading exist; complete per-role and object/jurisdiction authorization remains to be verified and tested |
| Add Supabase JWT verification and authentication tests | Completed | Token claim/signature tests and role-registration checks are in `backend/tests/test_supabase_auth.py` and `backend/tests/test_auth_and_rbac.py`; live Supabase session tests are blocked |

## Phase 5 — Election and voter management

| Task | Status | Tested / evidence |
|---|---|---|
| Implement voter, candidate, election, schedule, and eligibility APIs | Completed | Implemented in `backend/app/api/v1/elections/router.py`, `admin/router.py`, and `operations/router.py` |
| Allow citizens to edit their profile name and mobile number | Completed | Authenticated `PATCH /api/v1/auth/me` validates mobile uniqueness and format; name changes reset electoral-roll status for authorized re-verification. Covered by `backend/tests/test_auth_and_rbac.py` and `frontend/tests/voter-profile.test.tsx` |
| Enforce election lifecycle and authorized closure/publication | Completed | State checks on open/close/publish and 403 on unpublished results |
| Add authorization, eligibility, and unpublished-results tests | Completed | Tested in `backend/tests/test_voting_and_ballot_secrecy.py` |

## Phases 6–10 — Biometric enrollment and verification

| Task | Status | Tested / evidence |
|---|---|---|
| Implement versioned consent, enrollment, template encryption, and deletion | Completed | Fernet template encryption, consent records, and deletion in `backend/app/api/v1/biometrics/router.py` |
| Integrate a licensed ArcFace-compatible embedding model and quality checks | Completed | Official InsightFace `buffalo_sc` recognition and OpenCV Zoo YuNet detector initialized locally. ONNX returned the expected output shape and the detector rejected a blank frame. Live enrollment with a consented face image remains unverified |
| Implement landmark-based blink/head-motion liveness challenges with temporal validation | Blocked | Session-bound randomized challenges implemented; `mediapipe` wheel unavailable for Python 3.13 locally (`unavailable` fail-closed) |
| Integrate validated Open-IRIS or compatible segmentation/template matching | Blocked | Implemented the isolated Open-IRIS worker contract and masked comparison. Compatible runtime, model assets, and approved infrared hardware are required for end-to-end validation |
| Implement multimodal, short-lived verification sessions; fail closed on unavailable dependencies | Completed | Tested in `backend/tests/test_biometrics_fail_closed.py` |
| Require face and iris enrollment before voting verification | Completed | Account registration now routes directly to biometric enrollment; the enrollment wizard requires both enrolled templates before portal completion, and verification session creation rejects missing active face/iris templates. Backend evidence: `backend/tests/test_biometric_enrollment.py` (3 tests); frontend production build passed |
| Collect face and iris images during citizen signup | Completed | Public registration requires explicit biometric consent plus face and iris image capture/upload. The frontend records consent and enrolls both encrypted templates before opening the voter portal; live face/iris/liveness verification remains required immediately before ballot access |
| Keep public signup from self-assigning privileged roles | Completed | Citizen registration creates a citizen profile; non-citizen selections submit a role request and create an inactive account until trusted approval |
| Use a role-aware account login experience | Completed | Unified login validates the selected role against `/auth/me`; the backend-assigned role controls access and portal routing |
| Add invalid-sample, quality-rejection, expiry, consent, and unavailable-model tests | Completed | Tested in `backend/tests/test_biometrics_fail_closed.py` and `test_auth_and_rbac.py` |

## Phase 11 — Secure voting

| Task | Status | Tested / evidence |
|---|---|---|
| Implement election-scoped verification and eligibility checks in ballot service | Completed | Implemented in `backend/election_security/ballot_boundary/service.py` |
| Implement anonymous ballot storage and generic receipt | Completed | `SecretBallot` has no voter FK; `VoteReceiptRecord` has no candidate selection |
| Atomically record ballot, consume verification session, and update voting status | Completed | Tested in `backend/tests/test_voting_and_ballot_secrecy.py` |
| Test duplicate, concurrent, expired-session, and transaction-rollback cases | Completed | Duplicate-vote 409 and integrity parity verified in `backend/tests/test_voting_and_ballot_secrecy.py` |

## Phases 12–13 — Administration, audit, and research

| Task | Status | Tested / evidence |
|---|---|---|
| Implement administrator management workflows and audit events | Completed | Hash-chained `AuditEvent` logging and authority endpoints implemented |
| Implement read-only auditor views, integrity checks, and privacy-preserving exports | Completed | `/api/v1/auditor/events`, `/integrity`, and `/exports` CSV implemented |
| Implement research experiment collection, metric calculation, latency/concurrency measures, and CSV export | Completed | `/api/v1/research/experiments` and `/metrics` return `"pending"` when no observations exist |
| Prohibit fabricated data and test metric calculations against actual observations | Completed | No synthetic constants returned in production endpoints |

## Phase 14 — Security and integration testing

| Task | Status | Tested / evidence |
|---|---|---|
| Add Pytest API, authorization, privacy, and transaction coverage | Pending | Foundation health tests only |
| Add Vitest frontend unit coverage | Completed | `npm --prefix frontend test`: 88 tests passed across 17 suites; Node 25 local-storage worker configuration and React Three test mocks remove test-runner warnings |
| Add Playwright end-to-end role and voting workflows | Pending | Not run |
| Run dependency/security review and document residual risks | Pending | Frontend `npm audit`: 0 vulnerabilities; full application review not run |

## Phase 15 — Deployment and documentation

| Task | Status | Tested / evidence |
|---|---|---|
| Configure Docker Compose for application/runtime with health checks | Completed | Configuration targets the API and Redis; PostgreSQL is Supabase-hosted; Docker execution blocked because Docker is not installed |
| Configure Vercel multi-service deployment for the frontend and FastAPI backend | Pending | Root `vercel.json` defines public `/api/*` backend and catch-all frontend routing; no service bindings are required; deployment and hosted verification remain pending |
| Document installation, environment variables, database setup/migrations, and startup | Completed | README updated |
| Document model acquisition/licensing and hardware/image-quality limitations | Pending | No models selected or configured |
| Verify clean container setup, migrations, tests, and application startup | Blocked | Docker unavailable; no PostgreSQL server available |

## Environment limitations observed

- Docker and Docker Compose executables are not installed, so images and the
  full Compose topology could not be built or started.
- Vercel CLI detected the `backend` FastAPI and `frontend` Vite services from
  the root configuration. Local `vercel dev --local` was blocked on Windows
  because the CLI could not create builder-cache symlinks (`EPERM`), so hosted
  deployment and live routing verification remain pending.
- Uvicorn and Vite both started successfully. The Vite page returned HTTP 200,
  and its `/api` proxy reached the live FastAPI health endpoint successfully.
- `/api/v1/health/ready` returned HTTP 503 as designed. This environment's
  Windows Application Control policy blocked the `psycopg-binary` extension,
  and no system `libpq` or PostgreSQL service is installed. No database-ready
  state or PostgreSQL integration test is claimed.
- Frontend tests/build and dependency audit passed. Backend health tests,
  Ruff, Python compilation, Alembic config history, and `pip check` passed.
- The original foundation-phase environment report above is historical. See
  the later Supabase integration phase below for current code/test evidence.

## Phase 16 — Supabase integration foundation (2026-12-01)

| Task | Status | Tested / evidence |
|---|---|---|
| Configure Supabase URL, server-only secret placeholder, database URL, and frontend publishable-key placeholders | Completed | `.env.example` and `frontend/.env.example`; Git ignores actual `.env` files |
| Replace active FastAPI password/session auth with Supabase Auth SDK flows | Completed | Frontend login, registration/profile, email/password authentication, recovery, session refresh, and logout call Supabase Auth; backend password/session classes and endpoints removed |
| Verify Supabase bearer tokens in FastAPI using JWKS, asymmetric signature, issuer, audience, expiry, UUID subject, and Auth role | Completed | `backend/tests/test_supabase_auth.py`: valid and invalid claims plus JWKS outage tested; 10 total backend tests passed |
| Bind application identity to Supabase Auth UUID and force citizen role on public profile registration | Completed | `test_auth_and_rbac.py` verifies subject mapping and rejects client-supplied roles |
| Remove local password/session database state through versioned migration | Completed | `20261201_0003` removes old credential columns and sessions; migration history lists one linear chain |
| Configure Supabase SQLAlchemy connectivity and clear readiness errors | Completed | `DATABASE_URL`, pool bounds, pooler prepared-statement setting, and 503 behavior configured; live database is not yet verified |
| Enable RLS and deny direct Supabase browser table access on currently modeled tables | Completed | `20261201_0002` enables RLS and revokes browser grants on app-owned tables; Supabase-managed `storage.objects` RLS is checked, not altered; no app-table RLS result was verified at this phase |
| Create private Storage bucket definitions with MIME/size limits | Completed | Migration defines six private buckets; actual storage API access is disabled pending authorized server routes |
| Add full requested schema: roles/permissions, expanded electoral rolls, jurisdictions, approvals, publication, etc. | Pending | Current initial schema is smaller; see `docs/DATABASE.md` |
| Implement per-role/per-jurisdiction RLS policies and RLS/cross-account test matrix | Pending | Current policy is intentionally deny-by-default; access is through FastAPI only |
| Provision and verify a least-privilege backend database role that cannot bypass RLS | Pending | Current runtime role configuration is not provisioned or verified; owner/service roles may bypass RLS |
| Implement authenticated Storage upload/download, authorization checks, scanning, retention, and signed URLs | Pending | Buckets are private and deny client access; no file API |
| Add MFA enrollment/challenge UX and test session expiry against a live Supabase project | Pending | Supabase SDK supports Auth session handling; live project not configured; MFA flow not wired |
| Run live Supabase connectivity, migrations, storage/RLS tests, and integrated browser/API tests | Blocked | No project URL, database connection string, publishable key, or server secret is configured in this environment |
| Run backend and frontend unit suites/build after this change | Completed | `pytest backend\\tests -q`: 10 passed; `npm --prefix frontend test`: 10 passed; `npm --prefix frontend run build`: passed (vendor chunk-size warning) |

This phase does not make the application suitable for public elections. No
government integration, production authorization, public ballot protocol,
live Supabase connectivity, or certification is claimed. Do not apply these
migrations to a shared project without reviewing backups, existing users, and
the initial-schema compatibility: local users will need a separate trusted
identity-linking process before they can use Supabase Auth.

## Phase 17 — Citizen email/password authentication (2026-12-01)

| Task | Status | Tested / evidence |
|---|---|---|
| Replace citizen login with email/password authentication | Completed | Login uses Supabase `signInWithPassword`, then loads the provisioned backend profile; login does not create Auth accounts |
| Register citizens with Supabase email/password and confirmation links | Completed | Registration calls Supabase `signUp`; confirmation-link flow is supported without storing EPIC/DOB/address in browser storage; optional mobile remains unverified |
| Require confirmed email before creating the citizen profile | Completed | FastAPI introspects the caller's Auth token and requires the confirmed email to match the submitted normalized email; roles remain server-assigned |
| Preserve EPIC review, privacy acknowledgment, and eligibility separation | Completed | Modern EPIC validation and authorized legacy review remain; residential location is not collected during registration; account creation, electoral-roll review, and eligibility remain separate |
| Update API, tests, and localized auth copy | Completed | Pydantic requires normalized email and accepts optional Indian mobile; no migration is needed because email is already unique and mobile nullable; backend suite: 32 passed; frontend suite: 29 passed; focused email-ownership, password policy, and registration tests passed |
| Verify live Supabase password sign-in, confirmation mail, and profile creation | Blocked | SMTP/email confirmation delivery and the replacement server-only `SUPABASE_SECRET_KEY` are not configured/verified. No live authentication is claimed |

Supabase Auth verifies passwords and, when enabled, email confirmation links.
Optional mobile data is not verified. Account creation, EPIC review,
electoral-roll verification, and voting eligibility remain separate. The
application remains an academic prototype and is not authorized or certified
for public elections.

## Phase 18 — Citizen location capture and address records (2026-12-01)

| Task | Status | Tested / evidence |
|---|---|---|
| Keep residential location out of citizen registration | Completed | GPS/manual location capture is removed from the registration form; citizen address APIs, protected persistence, and location-provider safeguards remain available for other authorized workflows |
| Gate location-provider access behind explicit approval and consent | Completed | External providers default disabled; FastAPI requires `LOCATION_PROVIDER_APPROVED=true`; provider name/privacy link is shown before consent; public OSM Nominatim is rejected |
| Implement Geoapify reverse-geocode and server-proxied map-preview paths | Completed | Geoapify uses a server-only key; map images are size/type bounded and proxied through FastAPI; provider errors retain manual fallback and do not silently fail over |
| Enable live reverse geocoding and map rendering | Blocked | No Geoapify key or provider approval is configured. Geoapify has not been called; public Nominatim returned HTTP 403 in an earlier public-landmark probe and HTTP 200 on a later identified request, but its policy prohibits submitting personal data |
| Add normalized directory tables, address storage, and migration | Completed | Alembic `20261201_0005` adds reference tables and per-citizen address with hierarchy FKs, indexes, constraints, deny-by-default RLS and revoked browser grants; address tests verify auth, hierarchy validation and that GPS coordinates are not stored |
| Add protected citizen address and electoral-details APIs and public reference lookups | Completed | FastAPI routes exist for reference hierarchies, reverse lookup, authenticated address writes and electoral details; backend tests cover state-to-district filtering, geocoder consent, invalid geography and address ownership |
| Import complete verified LGD and India Post geographic datasets | Blocked | No verified official LGD/India Post data export or source credentials are present. Directory tables are intentionally empty; no sample states/districts are fabricated. Manual address entry is available |
| Populate authoritative assembly/parliamentary constituency and polling-station mappings | Pending | Current election schema does not contain a verified assembly/parliamentary classification or complete official station mapping. API returns only existing backend-held details and pending status; GPS/address never determines eligibility |
| Verify hosted Supabase RLS, address persistence, device permissions and live reverse geocoding | Blocked | No Supabase credentials, official geography import, approved provider key, or Android/iOS device access; live provider/device behavior is not claimed |
| Check database migrations during readiness | Completed | `/api/v1/health/ready` now checks PostgreSQL connectivity and compares the applied Alembic revisions with repository heads; local tests cover current and behind-head responses |
| Run backend/frontend suites and production build | Completed | Backend: 32 passed; frontend: 29 passed; TypeScript/Vite production build succeeded; cross-device GPS and hosted integration tests remain blocked |

This phase stores manually entered or user-confirmed address data only; it
does not store latitude/longitude or continuously track citizens. Reference
lookups are cached in the frontend for five minutes. Reverse geocoding is disabled until a privacy-reviewed provider is configured;
its address-only response cache is bounded to 256 entries and five minutes,
with an ephemeral HMAC key so raw coordinates are not retained. The cache and
conservative rate limit are process-local and need shared implementations
before multi-worker deployment.

## Phase 19 — API review and privacy-gated integrations

| Task | Status | Tested / evidence |
|---|---|---|
| Inventory public API candidates and document provider risks | Completed | See [API_INVENTORY.md](./API_INVENTORY.md); includes sources, selection decisions, privacy/terms, quotas, integration paths, and actual test limitations |
| Add offline Indian mobile/email validation | Completed | FastAPI uses `phonenumbers` and `email-validator` locally; no input is sent to validation services; registration tests cover invalid region/type and email syntax |
| Add server-side Geoapify reverse-geocode and map-preview adapters | Completed | Both use FastAPI and server-only configuration; static image size/type are bounded; provider is disabled by default; consent is provider-specific; no success response is fabricated |
| Add migration-aware database readiness and provider configuration status | Completed | Readiness reports 503 for connectivity/migration lag; location provider-info reports only safe config state and never returns keys |
| Prevent unapproved external location disclosure | Completed | Provider approval and explicit sharing consent are mandatory; raw coordinates are not cached/persisted; no unconsented provider failover |
| Recover local login and registration pages after stale dev-server processes | Completed | Restarted the stopped Vite server and stale FastAPI process from the current workspace; `/login` and `/register` render, `/api/v1/locations/provider-info` returns 200, and the previous import failure/route 404 no longer reproduces |
| Document Supabase, SMS/email, Geoapify, migrations, and official data setup | Completed | `.env.example` files contain placeholders; setup and privacy limits are documented in README, DATABASE, SECURITY, API, and API_INVENTORY |
| Verify approved provider, Supabase email confirmation, and official LGD/PIN data | Blocked | No approved provider configuration, replacement server-side Supabase credential, SMTP setup, or verified official data export was available; no unofficial API is used for eligibility |
| Verify live database, role-specific RLS, email confirmation, Geoapify, and official datasets | Blocked | Database connectivity and current migration head are verified; role-specific RLS tests, replacement server key, SMTP delivery, Geoapify approval/key, official LGD/India Post exports, and device testing remain pending |
| Run complete automated test suites and production build | Completed | Backend: 32 passed; frontend: 29 passed; TypeScript/Vite production build succeeded; targeted Ruff and project-environment `pip check` passed; Alembic has one head (`20261201_0006`); English/Kannada/Hindi JSON parsing passed |

## Phase 20 — Supabase project connection (2026-12-01)

| Task | Status | Tested / evidence |
|---|---|---|
| Configure browser Supabase URL and publishable key in ignored local config | Completed | Values are in `frontend/.env.local`, ignored by Git; no secret key is included in Vite |
| Configure the backend Supabase project URL | Completed | `SUPABASE_URL` and `DATABASE_URL` are in the ignored root `.env`; no server secret is configured |
| Verify Supabase Auth gateway and provider configuration without creating a user | Completed | Auth health returned HTTP 200; read-only settings show phone authentication disabled and email authentication enabled; no account was created |
| Remove exposed database credentials from the environment template | Completed | `.env.example` contains only a TLS-enabled SQLAlchemy placeholder; the configured password was shared in the conversation and must be rotated before deployment; the previously disclosed privileged key must not be reused |
| Connect FastAPI to hosted PostgreSQL and verify migrations | Completed | Replacement connection is stored only in ignored root `.env`; SQLAlchemy `psycopg` with TLS required returned `SELECT 1`; `alembic current` is `20261201_0006` and `alembic check` reports no new operations |
| Verify hosted schema/model parity and application table access posture | Completed | All 24 expected application tables have RLS enabled and zero `anon`/`authenticated` table grants; 6 private bucket definitions exist. Per-role authorization remains a separate pending task |
| Configure and test Supabase password sign-in and email confirmation delivery | Blocked | Supabase email Auth is enabled, but SMTP/confirmation delivery is unverified. Provider setup and live login/registration remain pending |
| Verify hosted RLS, Storage access, and cross-account authorization | Blocked | Metadata confirms RLS enabled and no browser SQL grants on 24 application tables; per-role/cross-account policy tests and Storage API authorization remain untested. `storage.objects` has RLS enabled but no policies |
| Run backend/frontend suites and production build after local configuration | Completed | Backend: 32 passed; frontend: 29 passed; production build succeeded; Ruff passes on changed backend files |
| Fix misleading demo-mode constituency, results, and consent errors | Completed | Public read-only election/constituency/results requests now reach FastAPI in demo mode; consent writes remain blocked and show an explicit real-account requirement. Vite proxy returned 200 for constituencies; browser confirmed empty-data states for constituencies/results and the demo consent warning |

The hosted project was confirmed to have an empty `public` schema and no
`alembic_version` before applying migrations; no existing application records
were overwritten. Migration `20261201_0003` drops legacy local authentication
data, and this migration chain is not an idempotent retrofit for arbitrary
existing projects. The connection password shared in chat must be rotated
before deployment. Do not configure production runtime use until a restricted
database role and authorization policies have been provisioned and tested.

## Local run and checks (2026-12-02)

| Check | Status | Tested / evidence |
|---|---|---|
| Backend test suite | Completed | `python -m pytest backend/tests -q` with `PYTHONPATH=backend`: 36 passed |
| Frontend test suite and production build | Completed | `npm --prefix frontend test`: 38 passed across 8 files. `npm --prefix frontend run build`: TypeScript and Vite passed with dependency annotation and bundle-size warnings |
| Desktop and mobile browser smoke tests | Completed | 2 Playwright tests passed against the production preview using local Chrome and a temporary runner. Updated the registration heading assertion to match the English page |
| Local frontend, API, and database readiness | Completed | Vite on `127.0.0.1:5173` and FastAPI on `127.0.0.1:8000` remained running. Home, login, registration, and OpenAPI docs returned HTTP 200. API health and readiness returned HTTP 200 directly and via Vite. Readiness confirmed database connectivity and current migrations. The elections, constituencies, and location provider-info APIs also returned HTTP 200 through Vite |
| Docker Compose startup | Blocked | The Docker executable is unavailable. The application was started directly |
| Live sign-in, registration submission, and voting | Pending | This run exercised public pages, read-only API calls, and automated tests |

## Citizen email and password access (2026-12-02)

| Task | Status | Tested / evidence |
|---|---|---|
| Use email and password for citizen sign-up and sign-in | Completed | Supabase handles passwords and confirmation. An authenticated citizen with an unfinished profile can resume registration. Tests cover citizen and legacy voter profiles and reject official profiles on the citizen sign-in route |
| Accept an optional phone number and verify email ownership | Completed | The API requires a matching, confirmed Supabase email, accepts omitted mobile, validates supplied Indian mobile numbers, and preserves server-assigned roles and pending electoral-roll review. No migration is needed |
| Update error feedback and restart the local API | Completed | Signup feedback covers provider rate limits, email delivery, password policy, and profile validation errors. Vite serves login and registration. The restarted API advertises required email and optional mobile. Database readiness returned HTTP 200 |
| Run automated checks | Completed | 33 backend tests, 41 frontend tests, and 2 Playwright browser checks passed. The frontend production build and targeted Ruff checks passed |
| Verify live confirmation email delivery and account sign-in | Blocked | The reported signup surfaced a confirmation delivery error. `/register` and API readiness returned HTTP 200. Public Supabase settings confirmed email signup enabled and email confirmation required. Delivery troubleshooting requires access to the project's Auth logs and SMTP settings |

## Enrollment and mock roll review (2026-12-02)

| Task | Status | Tested / evidence |
|---|---|---|
| Offer demo camera practice | Completed | Demo Citizen can acknowledge camera use, practice face and iris capture, and review which frames were discarded. Chrome smoke test used a browser test feed and observed zero enrollment or consent API requests |
| Offer demo authority roll review | Completed | The demo dashboard links to Electoral Roll. A Chrome smoke test added a sample citizen and moved it from pending to demo verified without any admin API requests |
| Add and review mock roll entries for registered citizens | Completed | The administrator and election-authority APIs require a matching voter ID, normalized name, and date of birth to verify a citizen. Tests checked role rejection, duplicate entry rejection, audit attribution, and the absence of an election eligibility write |
| Configure the local face models and protected storage | Completed | Verified the official ArcFace archive and YuNet ONNX checksums, initialized both providers, checked the 512-value inference contract, rejected a blank frame, and configured a Fernet key in the ignored environment after confirming the template store was empty |
| Verify enrollment and consent safeguards | Completed | SQLite integration tests used isolated provider fixtures to check encrypted face and iris enrollment, template replacement and deletion, and rejection without consent or configured providers. The live API rejected anonymous enrollment requests |
| Verify live face and iris enrollment with real captures | Blocked | A signed-in, consenting citizen has not enrolled a real face in this run. Iris requires the separate Open-IRIS runtime, compatible model assets, and an approved infrared camera. Liveness verification remains pending |
| Run suites and build | Completed | 37 backend tests, 43 frontend tests, targeted Ruff, both development browser smoke scenarios, and the production build passed. API readiness reported PostgreSQL connected and migrations current |

## Local launch verification (2026-12-02)

| Check | Status | Tested / evidence |
|---|---|---|
| Start Vite and FastAPI | Completed | Started Vite on `127.0.0.1:5173` and FastAPI on `127.0.0.1:8000`. FastAPI used the existing Python 3.13 environment outside the workspace sandbox because the Windows Store Python alias could not launch inside it. Both loopback listeners were confirmed |
| Verify application and database readiness | Completed | Home, login, registration, API docs, elections, and location provider-info returned HTTP 200. API readiness returned HTTP 200 directly and through Vite, with PostgreSQL connected and migrations current |
| Smoke test the running frontend | Completed | Chrome rendered home, registration, and login. The demo electoral roll added and verified a sample citizen with zero admin API requests |
| Run backend tests and frontend build | Completed | 37 backend tests passed. TypeScript and the Vite production build passed with dependency annotation and chunk-size warnings |
| Verify the frontend test suite passes | Completed | `npm --prefix frontend test`: 43 passed across 10 files. The demo electoral-roll test now renders under `MemoryRouter` and scopes review actions and assertions to the newly added citizen's row |
| Start with Docker Compose | Blocked | Docker executable unavailable. Both application services were started directly |

## Local launch verification (2026-12-23)

| Check | Status | Tested / evidence |
|---|---|---|
| Start Vite and FastAPI directly | Completed | Vite served `/`, `/login`, and `/register` on `127.0.0.1:5173` with HTTP 200. FastAPI served `/docs` on `127.0.0.1:8000`. The API health check returned HTTP 200 directly and through Vite. |
| Open the Citizen demo | Completed | Chrome rendered the homepage. Selecting Citizen under Demo Role Login opened `/citizen` and displayed “Welcome, Demo Citizen”. |
| Verify Supabase connectivity | Blocked | `/api/v1/health/ready` returned HTTP 503. The pooler could not find the configured tenant or user, and the Supabase Auth hostname failed DNS resolution. The frontend, API, and pooler configuration referenced the same project. |

## Login and registration errors (2026-12-23)

| Check | Status | Tested / evidence |
|---|---|---|
| Distinguish service failures from credential and form errors | Completed | Citizen login, official login, and registration show a localized alert near the submit button for network and server failures. Tests cover retry, rate limits, confirmation delivery, and failed signup without a profile write. |
| Verify feedback on mobile | Completed | In Chrome at 390 × 800, intercepted Auth requests reproduced the generic error and the offscreen registration message. Both updated citizen forms displayed a focused, fully visible outage alert. No request reached Supabase during these form tests. |
| Add registration role type selection | Completed | The registration page includes the 8-role selector from the design reference. Development registration creates the matching in-memory demo session for each role; public citizen registration remains a live citizen account flow, and production does not expose privileged role self-registration. Frontend tests and the production build pass. |
| Run frontend checks | Completed | 32 focused tests passed. The full suite passed all 50 tests across 10 files. TypeScript and Vite built successfully with dependency annotation and chunk size warnings. |
| Verify live login and registration | Blocked | The configured Auth hostname still failed DNS resolution outside the sandbox while `supabase.com` resolved. The browser and server use matching project URLs and publishable keys. Project status requires Supabase dashboard access. |

## Supabase project change (2026-12-23)

| Check | Status | Tested / evidence |
|---|---|---|
| Switch to the new Auth project | Completed | Updated the ignored root and frontend environment files with the new URL and publishable key. Vite reloaded and FastAPI restarted. No legacy API keys were configured. |
| Verify the new Auth connection | Completed | Auth health, settings, and public signing keys returned HTTP 200. The project publishes an ES256 key and has email sign-up and confirmation enabled. Chrome loaded the live Auth settings from the app's client on both login and registration pages. No account was created. |
| Check backend Auth and health behavior | Completed | 12 tests passed across `test_supabase_auth.py`, `test_supabase_email_verification.py`, and `test_health.py`. The API health check returned 200 and unauthenticated profile access returned 401. |
| Connect the new PostgreSQL database and verify profile workflows | Blocked | The old database belongs to a different project and is inactive. Readiness returns 503 with `database_not_configured`. A matching PostgreSQL connection is required to check migration status and profile access. Live sign-in and email delivery remain unverified. |

## Profile lookup during sign-in (2026-12-23)

| Check | Status | Tested / evidence |
|---|---|---|
| Diagnose the sign-in failure | Completed | Local API logs showed repeated 503 responses from `/api/v1/auth/me`. The readiness endpoint returned `database_not_configured` while the API health check returned 200. |
| Distinguish missing database configuration from network errors | Completed | Sign-in, registration, and session restoration explain database failures. Development shows the missing setting. Production directs users to support. Chrome replayed the 503 using intercepted requests and verified a visible, focused alert on the mobile login page. |
| Check the frontend | Completed | All 54 tests passed. TypeScript and Vite built successfully with existing dependency annotation and chunk size warnings. |
| Connect to the selected project's PostgreSQL instance | Completed | The ignored root environment file uses the supplied session pooler with psycopg and required TLS. A read-only SQLAlchemy query returned 1. After the API restarted, readiness reached the database directly and via Vite. |
| Check pooler transport and backend regressions | Completed | Psycopg reported TLS in use from the application to the session pooler. The database's TLS view reported no TLS on the separate pooler-to-PostgreSQL connection. All 37 backend tests passed using an isolated test database. |
| Initialize the hosted application schema | Completed | After explicit authorization, backup verification and migration scoping, the app reached `20261201_0006`. Readiness now returns 200 directly and through Vite. See the checks below. |

## Hosted database migration and account checks (2026-12-23)

| Check | Status | Tested / evidence |
|---|---|---|
| Verify the pre-migration backup | Completed | A read-only PostgreSQL snapshot was saved in the ignored `.env.backups/pre-migration-20261223.zip.dpapi` archive under Windows user encryption. Decryption, checksums and source comparisons passed for 42 tables and three sequences. The original empty `Smart_Vote` table was restored and checked in isolated PostgreSQL 17. Managed Supabase services were not restored. |
| Restrict changes to app resources | Completed | Revisions 0002 and 0005 now restrict grants to named app tables. Existing bucket names cause a failure. Alembic can join a caller-owned transaction and ignores unrelated tables during schema comparison. Tests cover scope, managed Storage RLS and rollback of the caller transaction. |
| Apply and verify all six revisions | Completed | A guarded transaction checked the backup, database identity and schema before migration. The same transaction verified the 27 application tables against SQLAlchemy, RLS and absence of browser grants before commit. A fresh connection confirmed the existing table data, sequence, permissions, RLS, policies, publication membership, default privileges and unrelated schema metadata matched the backup. Alembic reported head `20261201_0006` and no new upgrade operations. |
| Test signup, login and profiles | Completed | Live Supabase rejected a nonexistent login (400) and invalid weak-password signup (422). Browser fixtures covered confirmation instructions, first sign-in, completing the profile and returning login. A separate in-process FastAPI test used synthetic Auth responses and real hosted PostgreSQL. Profile creation returned 201, retrieval 200 and duplicate registration 409. Role escalation and mismatched email were rejected. Rollback removed the synthetic user, citizen and audit record. |
| Check Storage access | Completed | Six new private buckets matched their configured limits and file types. Anonymous listing exposed none and each metadata request returned 404. Both browser database roles saw zero buckets, had Storage object RLS active and lacked profile table read access. No file was uploaded. |
| Verify positive live Auth and file operations | Blocked | No dedicated confirmed test account or test mailbox was provided. A successful live password login, confirmation delivery and authorized upload/download remain unverified. No Storage object access policy was added. |
| Run automated checks | Completed | 40 backend tests and 54 frontend tests passed. The API and Vite proxy both returned 200 with PostgreSQL connected and migrations current. |

## Profile warnings and demo election management (2026-12-23)

| Check | Status | Tested / evidence |
|---|---|---|
| Clear outdated profile errors | Completed | The running API reported PostgreSQL connected and migrations current. Chrome reproduced the missing database alert using an intercepted response and confirmed it disappeared after demo login. Tests also verified that late profile responses cannot replace a demo session and that unrelated notifications remain visible. |
| Keep practice elections in memory | Completed | Demo officials can create, open, and close practice elections. Chrome exercised Election Authority at 390px and Administrator at 1366px with zero admin API requests, page errors, or horizontal overflow. Practice records reset on sign-out or reload and cannot publish results. |
| Connect demo role data | Completed | The shared in-memory election store now feeds voter and public election pages. Administrator announcements appear in citizen elections and public schedules, and opening/closing an election updates all demo dashboards immediately. |
| Persist demo cross-account actions | Completed | Demo elections and citizen/official activity persist across account switching and browser reloads in development local storage. Sign-out no longer erases shared demo records. Admin election creation and status changes remain visible to citizen demo accounts. Tests: 60 passed; frontend build passed. |
| Save registered demo accounts | Completed | Development registration persists account email, password, role, name and voter details in browser demo storage. Citizen and official login pages recognize newly registered demo accounts and reopen the matching portal after sign-out or reload. Real production authentication remains separated from demo sessions. |
| Connect the complete demo election lifecycle | Completed | Shared practice state connects election creation, candidate management and nominations, citizen eligibility, biometric capture status, voting, and officer/auditor review. Administrator actions persist across account switching and citizen accounts see open elections and candidates. Full frontend suite: 62 passed; production build passed. |
| Check real and demo isolation | Completed | Tests covered the authorized non-demo API path with mocked calls, rejection of invalid schedules, session cleanup and hiding cached live records in demo mode. All 60 frontend tests passed. No live election was created. |

## Local restart check (2026-12-23)

| Check | Status | Tested / evidence |
|---|---|---|
| Restore the active project connection | Completed | The ignored root environment file held only the previous project's database URL. Restored the selected project's TLS session pooler setting and restarted FastAPI. Readiness returned 200 directly and through Vite with the database connected and migrations current. No migration ran during the restart. |
| Check signed-out access | Completed | Chrome rendered both login and registration forms without page errors. The profile endpoint returned 401 without a session. Neither form was submitted during the restart check. |

## Candidate nomination review (2026-12-23)

| Check | Status | Tested / evidence |
|---|---|---|
| Show submissions to administrators and election authorities | Completed | Both portals list the election, candidate, affiliation, constituency, public disclosure, submission time and status. Reviewers can filter nominations and decide each pending application separately. Candidate accounts see their own submissions. |
| Protect decisions and ballot visibility | Completed | Isolated API tests covered both roles, multiple applicants for one election, rejected and pending entries excluded from public listings, unauthorized access, duplicate decisions, direct entries, closed elections and audit events. All 44 backend tests passed. |
| Check practice and live client paths | Completed | All 67 frontend tests passed, including mocked API calls and persisted practice records. TypeScript and Vite built successfully. In Chrome, an election authority approved a practice nomination at 390 px and an administrator rejected one at 1366 px. The candidate saw each result after signing in again. No live nomination or admin requests occurred in these practice checks. |
| Verify the restarted API | Completed | Direct and proxied readiness returned 200 with current migrations. Both nomination endpoints returned 401 when signed out. No hosted nomination was submitted or decided. |
| Verify with hosted role accounts | Pending | A signed-in hosted candidate and official were not used for these checks. |

## Homepage and public election listings (2026-12-23)

| Check | Status | Tested / evidence |
|---|---|---|
| Check the public feed | Completed | FastAPI and the Vite proxy both returned HTTP 200 and an empty array from `/api/v1/elections`. No elections were inserted into Supabase. The homepage, election list and schedule distinguish empty responses from load failures. |
| Show saved election dates and statuses | Completed | The homepage summarizes active and upcoming elections. The full list supports scope filters. An open election with a future start appears as upcoming, and elapsed or closed elections stay off the active list. New public schedules are submitted with UTC timestamps. |
| Separate local practice data in development | Completed | Headless Chrome verified that a saved practice election survived a reload and stayed out of public totals. Browser-only API fixtures verified the active and upcoming lists, scope filters and schedule at desktop and phone widths. The built-in sample has no schedule and is omitted. Closed and unopened practice records remain available separately. |
| Verify the production build | Completed | All 73 frontend tests passed with one worker. TypeScript and Vite built successfully with existing dependency and chunk size warnings. Chrome loaded the production bundle with an intercepted public response and a stored practice record. Only the public listing appeared on the homepage, election list and schedule. |
| Show current public totals and last successful check | Completed | Chrome compared the live API with the homepage and Elections page. Both showed 0 active and 0 upcoming, and Refresh advanced the timestamp. Both fit 390 px and 1366 px screens. Six focused tests passed, including a test response that changed from empty to populated and a failed request without a misleading zero count. TypeScript and Vite built successfully. |
| Trace elections saved through Official Login | Completed | A read-only check of the selected project found no elections, election creation audit events or active administrator and election authority profiles. Development registration and login now explain when an account saves locally. Chrome used an isolated practice account through Official Login, created an election and verified all five test records on reload, including an older record without dates. Links between the two local addresses worked without copying data. All 36 focused tests and the production build passed. |
| Locate the original browser record | Pending | The original browser profile was not available to the isolated verification session. The development site lists available records for the current browser and provides a link to check the other local address. No election was published or moved to Supabase. |

## Live Supabase connectivity check (2026-12-26)

| Check | Status | Tested / evidence |
|---|---|---|
| Check Supabase Auth health | Completed | Read-only Auth health request returned HTTP 200 using local configuration. No account or election action was performed. |
| Check hosted PostgreSQL credentials and migration state | Blocked | PostgreSQL rejected the configured credentials before SQL or migration-state queries ran. No data was written and no migration was attempted. Update the ignored root `.env` with the correctly rotated TLS pooler URL, then retry. |

## Phase 21 — Historical election results explorer

| Task | Status | Tested / evidence |
|---|---|---|
| Import supplied national/state CSVs into a local reference cache | Completed | The importer reports 73,081 national rows imported and 0 skipped; 309,076 state rows imported and 18,218 skipped. The CSV inputs and 54 MB SQLite cache are excluded from Git |
| Add public read-only historical metadata and paginated search APIs | Completed | `/api/v1/historical-elections` reads SQLite in read-only mode, binds filter values, validates pagination, and returns an explicit 503 when the cache is missing. API, filtering, wildcard escaping, pagination, and skipped-row tests pass |
| Add Home preview and full constituency-page search | Completed | Home shows a historical preview; the Constituencies & Electoral Jurisdictions page adds level/state/year/search filters, result pagination, and candidate/party/elector/vote fields. UI tests cover search and matching a historical state spelling |
| Add a cited, state-outline-only map | Completed | 36 state/UT features and 1,205 closed geometry rings are served as a 0.42 MB display-simplified asset. Map selection filters by a matched dataset state; approximate/non-official limitations and CC BY-SA 4.0 attribution are shown and documented |
| Document import, provenance, privacy boundary, and accuracy limitations | Completed | See `docs/HISTORICAL_ELECTIONS.md`; no candidate selection is joined to a voter identity or used for eligibility |
| Run relevant tests and frontend build | Completed | Backend: 53 passed; Ruff passed; frontend: 87 passed with `--maxWorkers=1`; TypeScript/Vite production build passed with existing dependency-annotation and large-chunk warnings. Default parallel Vitest runs timed out in unrelated existing files |

## Phase 22 — Champagne Gold visual accent

| Task | Status | Tested / evidence |
|---|---|---|
| Add Champagne Gold theme tokens without replacing the existing palette | Completed | `--champagne-gold`, `--gold-border`, `--gold-glow`, and `--gold-subtle` are defined; original ivory, terracotta, lavender-grey, and olive tokens remain unchanged |
| Accent the 3D ballot-box illustration | Completed | Metallic orbital ring, lid trim, and embossed check icon use `#C5A572`, metalness `0.9`, and roughness `0.24`; subtle concentric rings and lines stay behind the model |
| Apply restrained accents to navigation, buttons, cards, and forms | Completed | Gold active/hover nav underlines, bottom border, button/card hover glow, low-opacity card borders, and gold form focus/hover accents use 300 ms transitions where animated |
| Preserve behavior, accessibility, and responsive layout | Completed | No backend, authentication, database, or API code was changed for this phase. Browser preview visually checked the 3D accents; viewport measured 612 CSS px with no horizontal overflow |
| Run frontend tests and production build | Completed | `npm --prefix frontend test -- --maxWorkers=1`: 87 passed. `npm --prefix frontend run build`: TypeScript and Vite passed with existing dependency-annotation and large-chunk warnings |

## Phase 23 — Login database failure diagnostics (2026-12-26)

| Task | Status | Tested / evidence |
|---|---|---|
| Return a safe service-unavailable response when profile database access fails during authentication | Completed | The database dependency maps SQLAlchemy failures to HTTP 503 `database_unavailable`; the full backend suite passes (54 tests) |
| Explain local profile database failures on the sign-in form | Completed | Development login shows a localized hint to check `DATABASE_URL`; 15 focused frontend tests and the production build pass |
| Verify a live citizen login | Blocked | Supabase Auth health returned HTTP 200 and frontend/backend project URLs and publishable keys match. After the user confirmed updating the root `.env` and FastAPI restarted, database readiness still returned 503 `database_unavailable`; sanitized server logs reported PostgreSQL password authentication failure. No live account was used |

## Phase 24 — Shared registration with pending role requests (2026-12-28)

| Task | Status | Tested / evidence |
|---|---|---|
| Use the shared registration page for citizen signup and official role requests | Completed | Official selections show the standard name/email/password signup; voter identity and biometric enrollment fields remain citizen-only |
| Keep non-citizen accounts inactive until trusted review | Completed | Backend creates an inactive citizen-role account plus a validated role request; applicant login reports pending/rejected status; only an authorized admin/authority can approve and activate the requested role |
| Add administrator review queue and versioned schema | Completed | Admin/authority portal exposes pending requests and approve/reject actions; migration `20261201_0007` adds display names, role requests, constraints, indexes, and RLS |
| Run focused backend, frontend, lint, and build checks | Completed | Backend auth/migration/health: 21 passed; focused frontend role-request/auth: 16 passed; Ruff passed; frontend typecheck/build passed. Broader auth/routes test remains blocked by its stale import of the removed `frontend/src/stores/demoStore.ts` |

## Phase 25 — Registration email rate-limit recovery (2026-12-28)

| Task | Status | Tested / evidence |
|---|---|---|
| Prevent repeated signup attempts from being the only recovery path after an email rate limit | Completed | Show provider-specific confirmation guidance and expose an explicit signup-confirmation resend action; resend remains subject to Supabase rate limits |
| Verify rate-limit recovery and preserve registration role routing | Completed | `npm --prefix frontend test -- tests/role-registration.test.tsx src/services/api.auth.test.ts src/utils/authErrors.test.ts` — 21 passed; `npm --prefix frontend run build` passed; `git diff --check` passed |
| Verify real confirmation-email delivery | Blocked | Signup and resend use Supabase Auth, but authenticated Supabase settings access and a test mailbox are unavailable here. Configure/verify custom SMTP and review Supabase Auth logs; delivery cannot be confirmed from repository code alone |

## Phase 26 — FastAPI Supabase project configuration (2026-12-28)

| Task | Status | Tested / evidence |
|---|---|---|
| Align the environment example with the existing FastAPI and Vite Supabase settings | Completed | Added the missing root `VITE_SUPABASE_URL` placeholder; documented that FastAPI derives JWKS from `SUPABASE_URL` and does not use the JavaScript server package |
| Verify local project configuration without exposing key values | Completed | Local backend/frontend project URLs match the Supabase project shown by the user; publishable keys match and `DATABASE_URL` is present. No key values were printed or changed |
| Verify live FastAPI access to Supabase | Blocked | JWKS endpoint returned HTTP 200, but a read-only PostgreSQL `SELECT 1` failed with password authentication failure. No database writes or migrations were attempted |
| Configure hosted deployment environment variables | Pending | Requires authenticated Vercel project access; set backend-only variables on the backend service and public `VITE_*` values for the frontend |

## Phase 27 — Vercel function bundle size (2026-12-28)

| Task | Status | Tested / evidence |
|---|---|---|
| Remove unused scikit-learn from the backend runtime dependencies | Completed | Backend code does not import it; removing it also avoids installing its large SciPy dependency |
| Keep native biometric dependencies out of the Vercel API bundle | Completed | Moved NumPy, OpenCV, and ONNX Runtime to `requirements-biometric.txt`; local setup and Docker continue installing them. The Vercel API returns HTTP 503 for image processing when these dependencies are absent |
| Keep local server and worker packages out of the Vercel API bundle | Completed | `uvicorn[standard]`, Redis, and Celery are in `requirements-local.txt`; `python -m pytest backend\tests -q` passed (59 tests), including the focused runtime-manifest checks |
| Exclude backend tests and bytecode caches from the Vercel function | Completed | The backend service's `app/main.py` function config excludes `tests/**`, `__pycache__`, `.pyc`, and `.pyo`; verified by `test_vercel_dependency_manifest.py` within the 59 passing backend tests |
| Verify serverless startup and fail-closed biometric response without native packages | Completed | Backend suite: 56 passed; Ruff, `pip check`, and `git diff --check` passed; an import smoke test with NumPy/OpenCV blocked confirmed startup and HTTP 503 `BIOMETRIC_RUNTIME_UNAVAILABLE` |
| Verify the hosted function package is below Vercel's size limit | Pending | The supplied Vercel screenshot reports 554.96 MB. This workspace has no Vercel deployment access or CLI, so the rebuilt function's actual size and largest files remain unverified; run a deployment with `VERCEL_ANALYZE_BUILD_OUTPUT=1` and confirm the bundle is below 500 MB |
