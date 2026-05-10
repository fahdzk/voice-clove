# Architecture Decisions

## ADR-001: Client and Server Workspace Split

Date: 2026-05-05
Status: Accepted

Voice Clove now uses a `client` and `server` monorepo layout. The Vite app builds independently for Vercel, while the Express API builds independently for Railway.

## ADR-002: PostgreSQL on Railway

Date: 2026-05-05
Status: Accepted

The existing Drizzle/PostgreSQL data layer was kept because the app already stores voices and generation history as relational data. Railway PostgreSQL is the production target; local development uses `DATABASE_URL`.

## ADR-003: Explicit API Base URL

Date: 2026-05-05
Status: Accepted

The frontend reads `VITE_API_BASE_URL` and configures the generated API client at startup. This avoids hardcoded deployment URLs and keeps preview environments portable.
