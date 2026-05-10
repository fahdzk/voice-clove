# Voice Clove API Reference

Base URL, local: `http://localhost:3001`

## Health

`GET /api/healthz`

Returns `{ "status": "ok" }` when the API is running.

## Auth

`GET /api/auth/session`

Checks whether the current session is authenticated.

`POST /api/auth/login`

Authenticates with the configured `APP_PASSWORD`.

`POST /api/auth/logout`

Clears the current session.

## Voices

`GET /api/voices`

Lists cloned voices.

`POST /api/voices`

Creates a voice from metadata and reference audio.

`DELETE /api/voices/:id`

Deletes a voice.

## Speech

`POST /api/tts/generate`

Generates speech. Supported engines are `kokoro` and `openai-tts`.

`GET /api/tts/history`

Lists recent generation history.

`DELETE /api/tts/history`

Clears generation history and associated audio files.

`GET /api/tts/stats`

Returns generation counts, duration totals, and recent generations.

## Settings

`GET /api/settings`

Returns persisted default engine and language settings.

`POST /api/settings`

Updates persisted default engine and language settings.
