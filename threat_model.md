# Threat Model

## Project Overview

Voice Clove Studio is a local-first text-to-speech and voice cloning application. The production web deployment is a React/Vite single-page app served by an Express 5 API server from `artifacts/api-server`; the API stores voice profiles and generation history in PostgreSQL via Drizzle (`lib/db`) and stores generated audio under an `audio/` directory. The app can proxy OpenVoice generation requests to a separately run Flask OpenVoice server (`openvoice-server/server.py`) whose URL is configured through the Settings API.

The current codebase does not implement user authentication or authorization. Treat the deployed API as a single shared public surface unless a deployment places it behind a separate access control layer.

## Assets

- **Generation text and metadata** -- user-entered TTS text, engine settings, voice selections, timestamps, and generated audio URLs in the `generations` table. These may include private scripts or other sensitive content.
- **Voice profiles and reference voice metadata** -- custom voice names, descriptions, language settings, cloned flags, and reference audio identifiers in the `voices` table.
- **Generated audio files** -- WAV files written by the API server and served from `/audio`.
- **Application configuration** -- `config.json` includes the OpenVoice server URL and default generation settings. Modifying it changes where the backend sends generation and health-check requests.
- **Database and runtime secrets** -- `DATABASE_URL` and any other environment-provided credentials used by production services.
- **OpenVoice inference server resources** -- CPU/GPU and model resources exposed by `openvoice-server/server.py` and by the API proxy when the `openvoice` engine is selected.

## Trust Boundaries

- **Browser/mobile client to Express API** -- all `/api/*` requests come from untrusted clients. The API must validate request bodies and query parameters, enforce any required authentication/authorization server-side, and avoid trusting UI-only limits.
- **Express API to PostgreSQL** -- API route handlers read and modify persistent data. Queries should remain parameterized and must not expose data beyond the intended user or tenant boundary.
- **Express API to filesystem** -- the server reads/writes `config.json`, writes generated audio files, and serves static audio/frontend files. User input must not influence filesystem paths outside intended directories.
- **Express API to OpenVoice server** -- `/api/tts/generate` and `/api/settings/ping-openvoice` cause server-side HTTP requests to a configured or request-provided URL. This boundary is high risk for SSRF and resource exhaustion.
- **Public to local inference service** -- the Flask OpenVoice server listens on `0.0.0.0` when run directly. If exposed beyond a trusted local network, unauthenticated users can consume expensive inference resources and submit arbitrary text/reference audio.
- **Production vs development surfaces** -- build scripts and generated client code are development or generated support surfaces and should be ignored unless proven reachable in production. Assume `NODE_ENV=production` in deployed production and platform TLS is handled by the hosting provider.

## Scan Anchors

- Production API entry points: `artifacts/api-server/src/app.ts`, `artifacts/api-server/src/routes/*.ts`.
- Data layer: `lib/db/src/index.ts`, `lib/db/src/schema/*.ts`, `lib/api-zod/src/generated/api.ts`, and `lib/api-spec/openapi.yaml`.
- Frontend callers: `artifacts/voice-clove/src/pages/studio.tsx`, `history.tsx`, `voices.tsx`, and `settings.tsx`; mobile callers under `artifacts/voice-clove-mobile/app/(tabs)/` if the mobile artifact is deployed.
- Inference service: `openvoice-server/server.py` is intended as a local or GPU-side service but is security-relevant if reachable from the API server or exposed on a network.
- Highest-risk checks: missing auth around shared data APIs, SSRF via `openvoiceUrl` and ping endpoints, request/body size DoS, OpenVoice unauthenticated resource use, broad CORS, and data leakage through history/stats/audio responses.
- Dev-only areas normally out of scope: `artifacts/mockup-sandbox/`, `artifacts/voice-clove-mobile/scripts/`, generated `dist/` bundles, generated API clients, and `scripts/` utilities.

## Threat Categories

### Spoofing

No first-party authentication is currently implemented. If the application is deployed publicly, any network user can act as the sole application user and call all API endpoints. If future deployments require private studio data, every API route that reads or changes voices, generations, settings, or generated audio must require a valid authenticated session.

### Tampering

Untrusted clients can create and delete voices, create generation records, delete history records, and update backend OpenVoice configuration. These operations must be authorized server-side and validated against strict schemas and business rules; UI restrictions such as text length or file type are not security controls.

### Information Disclosure

Generation history, recent stats, custom voice metadata, configuration, and generated audio URLs can disclose private user content. API responses and static audio serving must be scoped to the authorized user or protected by deployment-level access control. Error responses should not expose stack traces, environment secrets, or internal network details.

### Denial of Service

The API accepts large request bodies and may proxy expensive generation requests to an inference server. Public endpoints must enforce server-side text/reference-audio size limits, rate limits, request timeouts, and bounded storage/cleanup for generated audio. The OpenVoice Flask service must not be exposed to untrusted networks without authentication and rate limiting.

### Elevation of Privilege

Server-side URL fetching and filesystem access are the primary privilege escalation risks. Client-controlled URLs must not let an attacker make the server connect to internal services or cloud metadata endpoints. Filesystem writes must remain constrained to intended config and audio directories, and database access must continue to use parameterized Drizzle query builders.
