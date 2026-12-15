# Troubleshooting Guide — BWD-XMD

## 1. Welcome Audio Reports `missing_api_key` or `failed`
- **Cause**: `GEMINI_API_KEY` is missing or set to placeholder `"MY_GEMINI_API_KEY"`, or `ffmpeg` is unavailable.
- **Fix**:
  1. Verify `ffmpeg -version` succeeds on the host.
  2. Set a valid server-side `GEMINI_API_KEY` in `.env` and restart the server.
  3. Re-run **Generate Voice + Synth Audio** in Admin Section 08, or upload a custom `.mp3`/`.wav`/`.ogg`/`.m4a` file directly.

## 2. Pairing Code Fails or Times Out on `/pair`
- **Cause**: WhatsApp Web handshake rejected due to stale auth credentials, malformed country code, or rate limiting (`5 req / 3 min`).
- **Fix**:
  - Ensure the phone number includes a valid country code (e.g., `254768832979` without `+` or spaces).
  - Wait for the rate limit window if you requested multiple codes rapidly.
  - Check outbound WebSocket connectivity (`wss://web.whatsapp.com`).

## 3. Co-Admin (`DISMAS KE`) Receives `403 Forbidden`
- **Behavior**: Expected for Owner-only actions (adding/removing admins, restoring backups, adding custom commands, modifying blacklist/whitelist, purging Anti-Delete records).
- **Fix**: Sign in with the Owner passcode (`GEORGE BUSH`) for Owner-privileged operations.

## 4. Duplicate Welcome Message Questions
- Welcome messages are keyed per normalized phone number in `database/store.json` (`welcomeDeliveries`). Once marked `sent`, restarts and reconnections will not re-send. To test again with the same phone, use Owner access in Admin Section 07 to reset that phone's delivery record.

## 5. TypeScript or QA Suite Failures
- Run `npm run lint` to verify strict TypeScript compilation (`tsc --noEmit`).
- Run `npm test` to execute the automated QA suite (`tests/run_qa.ts`).
