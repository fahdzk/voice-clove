# Voice Clove

Voice Clove is a dark-themed TTS and voice cloning studio with a Vite React frontend and an Express API backend.

## Structure

```text
client/   React + Vite frontend for Vercel
server/   Express API for Railway
lib/      Shared generated API, validation, database, and integration packages
scripts/  Setup and validation helpers
docs/     API and architecture notes
```

## Local Setup

Prerequisites: Node.js 20+, pnpm 9+.

```powershell
pnpm install
Copy-Item server/.env.example server/.env
Copy-Item client/.env.local.example client/.env.local
```

Edit `server/.env` with `DATABASE_URL`, `SESSION_SECRET`, `APP_PASSWORD`, and optional `OPENAI_API_KEY`.

Run both apps:

```powershell
pnpm run dev
```

Frontend: `http://localhost:5173`
Backend: `http://localhost:3001`
Health: `http://localhost:3001/api/healthz`

## Deployment

### Vercel Frontend

Set root directory to `client`.

Environment variables:

```text
VITE_API_BASE_URL=https://your-railway-api.up.railway.app
```

### Railway Backend

Set root directory to `server` or use the included `server/railway.toml`.

Environment variables:

```text
NODE_ENV=production
FRONTEND_URL=https://your-vercel-app.vercel.app
SESSION_SECRET=<long random secret>
APP_PASSWORD=<private access password>
DATABASE_URL=<Railway PostgreSQL URL>
OPENAI_API_KEY=<optional OpenAI key>
```

## Validation

```powershell
pnpm run validate
```

The validation script scans for legacy platform references, verifies the retired engine option is gone, runs typecheck, and builds both apps.
