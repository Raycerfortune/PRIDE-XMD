# API Documentation — BWD-XMD

Base URL: `http://localhost:3000`

Protected dashboard routes require `Authorization: Bearer <token>` obtained from `/api/auth/login` or `/api/auth/setup`. Mutating routes enforce Origin/Referer CSRF checks when browser `Origin` headers are present.

## Public Routes

- `GET /api/health` — Returns live bot health, `eatTime` (`Africa/Nairobi`), uptime, `pluginCount` (`260`), `categoryCount` (`16`), and non-secret `geminiConfigured` boolean.
- `GET /api/public/site` — Returns public CMS payload (`services`, `lessons`, `projects`, `updates`), contact details, and runtime metrics for `BWD-XMD SERVICES`.
- `POST /api/public/contact` — Validates and stores contact form inquiries (`5 req / 5 min` per IP rate limit). Body: `{ name, email, phone?, subject, message }`.
- `GET /api/public/pair/capabilities` — Returns the WhatsApp Cloud API vs Baileys Multi-Device compatibility matrix.
- `POST /api/public/pair/request` — Rate-limited (`5 req / 3 min` per IP) Baileys pairing request. Body: `{ phone, label? }`. Returns `{ monitorToken, session }`.
- `GET /api/public/pair/status/:phone?monitorToken=<token>` — Polls pairing status and code expiry using the short-lived pairing monitor token (or dashboard auth token).

## Authentication & RBAC

- `GET /api/auth/status` — Returns `{ configured, ownerName, ownerNumber, secondaryAdminName, secondaryAdminNumber }`.
- `POST /api/auth/setup` — First-run owner passcode initialization (only when no owner passcode hash exists).
- `POST /api/auth/login` — Body: `{ passcode, phone? }`. Returns `{ token, role: 'owner' | 'admin', actor, phone }`.
- `POST /api/admins/secondary-passcode` (**Owner Only**) — Configures separate dashboard passcode for Co-Admin `DISMAS KE` (`0701171694`).

## Sessions, Commands & Console

- `GET /api/sessions` (Admin+), `POST /api/sessions/pair` (Admin+), `POST /api/sessions/bulk` (Admin+), `DELETE /api/sessions/:phone` (Admin+)
- `GET /api/events?token=<token>` — Server-Sent Events stream for real-time `session_update` and `session_removed` notifications.
- `GET /api/commands` — Lists all 260 built-in + custom commands and 16 categories.
- `POST /api/commands/custom` (**Owner Only**) — Adds a custom command (`{ name, category, description, responseTemplate, adminOnly }`).
- `DELETE /api/commands/custom/:name` (**Owner Only**) — Removes a custom command.
- `PATCH /api/commands/:name` (**Owner Only**) — Enables or disables a plugin command.
- `POST /api/commands/execute` (Admin+) — Executes any `.` or `!` prefixed command inside the console sandbox.

## Welcome, Audio & Anti-Delete

- `GET /api/welcome` (Admin+), `PATCH /api/welcome` (Admin+)
- `POST /api/welcome/audio/generate` (Admin+) — Generates Gemini TTS narration mixed with synth bed via `ffmpeg`. Returns `422` honestly if `GEMINI_API_KEY` is missing or synthesis fails.
- `POST /api/welcome/audio/upload` (Admin+) — Accepts base64 `.mp3`/`.wav`/`.ogg`/`.m4a` upload up to 12 MB.
- `GET /api/welcome/audio/file?token=<token>` — Streams verified welcome audio file.
- `DELETE /api/welcome/deliveries/:phone` (**Owner Only**) — Resets a phone's delivery record for re-testing.
- `GET /api/anti-delete` (Admin+) — Decrypts AES-256-GCM records on demand and writes an `ANTIDELETE_ACCESSED` audit log entry.
- `POST /api/anti-delete/purge` (**Owner Only**) — Disables Anti-Delete and permanently deletes all stored records.

## Security, CMS, Analytics & Backups

- `GET /api/admins` (Admin+), `POST /api/admins` (**Owner Only**), `DELETE /api/admins/:phone` (**Owner Only**)
- `GET /api/security` (Admin+), `POST /api/security/blacklist` (**Owner Only**), `POST /api/security/whitelist` (**Owner Only**), `PATCH /api/security/permissions` (**Owner Only**)
- `GET /api/downloads/telemetry` (Admin+)
- `GET /api/menu-media` (Admin+), `POST /api/menu-media/upload` (Admin+), `DELETE /api/menu-media/:filename` (**Owner Only**)
- `GET /api/integrations` (Admin+) — Safe boolean configuration flags only.
- `GET /api/cms` (Admin+), `PUT /api/cms` (Admin+)
- `GET /api/contact-submissions` (Admin+), `PATCH /api/contact-submissions/:id` (Admin+)
- `GET /api/analytics` (Admin+), `GET /api/backup` (Admin+), `POST /api/backup` (**Owner Only**), `POST /api/backup/restore` (**Owner Only**)
