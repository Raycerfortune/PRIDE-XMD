# Configuration Reference — BWD-XMD

All sensitive secrets are configured strictly via server-side environment variables and are never transmitted to browser clients.

## Environment Variables

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `PORT` | No | `3000` | HTTP server port for Express & Vite/static dist. |
| `NODE_ENV` | No | `development` | Set to `production` to serve compiled `dist/` assets. |
| `APP_URL` | No | `""` | Public HTTPS URL used for keep-alive self-pings. |
| `BOT_PREFIX` | No | `.` | Primary prefix shown in help text (both `.` and `!` are accepted). |
| `ADMIN_DASHBOARD_PASSCODE` | Prod Yes | — | Owner dashboard login passcode for GEORGE BUSH. When omitted in dev, owner sets it via UI first-run setup. |
| `SECONDARY_ADMIN_PASSCODE` | Recommended | — | Separate passcode for Co-Admin DISMAS KE (`0701171694`) and designated `admin` operators. |
| `SESSION_SECRET` | Prod Yes | Ephemeral dev | HMAC signing key for dashboard bearer tokens and pairing monitor tokens. |
| `ANTI_DELETE_ENCRYPTION_KEY` | Recommended | Scoped fallback | Key material used with SHA-256 key derivation for AES-256-GCM encryption of Anti-Delete records at rest. |
| `WELCOME_MEDIA_DIR` | No | `media/welcome` | Filesystem directory storing generated or uploaded welcome audio files. |
| `GEMINI_API_KEY` | AI / TTS | — | Enables Gemini AI responses (`GEORGE BUSH AI Brain`) and Gemini TTS welcome audio generation (`gemini-3.8-flash-lite-tts`). |
| `OPENAI_API_KEY` | Optional | — | Optional OpenAI fallback provider. |
| `DEEPSEEK_API_KEY` | Optional | — | Optional DeepSeek fallback provider. |
| `GROK_API_KEY` | Optional | — | Optional Grok fallback provider. |
| `MISTRAL_API_KEY` | Optional | — | Optional Mistral fallback provider. |
| `PIXABAY_API_KEY` | Optional | — | Optional Pixabay API key for stock photo/video search. |
| `GIPHY_API_KEY` | Optional | — | Optional Giphy API key for animated GIF search. |
| `REDIS_URL` | Optional | — | Optional Redis URL when running with the `redis` Docker Compose profile. |
| `WHATSAPP_CLOUD_TOKEN` | Future | — | Placeholder for official Meta WhatsApp Business Cloud API integration. |
| `WHATSAPP_PHONE_NUMBER_ID` | Future | — | Placeholder for official Meta Cloud API phone number ID. |

## Runtime Settings (`database/store.json`)

Mutable runtime settings are managed in the Admin Console (Sections 10, 11, 12, 18) and WhatsApp owner commands:
- `acceptedPrefixes`: `['.', '!']`
- `antiDeleteRetentionDays`: Default `7` days
- `antiDeleteEncryptAtRest`: `true`
- `warningThreshold`: `3` strikes before auto-block
- `maxBotAdmins`: `10` admin roster slots
- `maxPairingSlots`: Configurable `50`–`250` concurrent Baileys device slots
