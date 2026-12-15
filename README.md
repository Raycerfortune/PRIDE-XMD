# BWD-XMD — WhatsApp Automation Ecosystem & BWD-XMD SERVICES

**Powered by GEORGE BUSH & DISMAS KE** · *INNOVATE • LEARN • BUILD • DEPLOY.*

BWD-XMD is a full-stack TypeScript WhatsApp automation platform, pairing portal, 18-section RBAC control center, and public technology/AI learning services website built on Node.js, Express, `@whiskeysockets/baileys`, React 19, Vite, and Tailwind CSS v4.

## Core Capabilities

1. **Automated First-Pairing Welcome System & Audio Engine**
   - Sends the official BWD-XMD welcome text and a ~30-second narrated audio attachment (`ffmpeg` mixed Gemini TTS narration + ambient synth bed, or admin-uploaded audio) upon first successful Baileys pairing authorization.
   - Enforces persistent delivery tracking and duplicate prevention across restarts and reconnections.
2. **Privacy-Conscious Anti-Delete Vault**
   - Encrypts captured incoming message bodies at rest using AES-256-GCM (`ANTI_DELETE_ENCRYPTION_KEY`) with configurable retention expiry.
   - Logs every admin inspection (`ANTIDELETE_ACCESSED`) and provides an owner-only disable-and-purge action.
   - Discloses clearly that WhatsApp end-to-end encryption prevents recovering messages deleted before reaching an active socket.
3. **260 Unique Commands Across 16 Categories**
   - Supports both `.` and `!` command prefixes (`acceptedPrefixes: ['.', '!']`).
   - `.menu` / `!menu` renders East Africa Time (`Africa/Nairobi`, `EAT`), requester identity, slogan, non-repeating rotating banners (`52+` built-in + custom uploads), and concise emoji-prefixed command descriptions.
4. **Public Services Website (`/`), Pairing Portal (`/pair`), & 18-Section Admin Console (`/admin`)**
   - **Owner**: GEORGE BUSH (`0768832979`, `bushgeorge477@gmail.com`)
   - **Co-Admin**: DISMAS KE (`0701171694`) — pre-seeded with strict non-owner RBAC separation.

## Project Structure

- `server.ts` — Express server, REST APIs, SSE real-time pairing stream, CSRF/rate-limit middleware, and Vite/static frontend serving.
- `bot/` — Modular command registry (`260` commands), Baileys session manager, welcome & audio engine, AES-256-GCM anti-delete vault, AI brain, and JSON store.
- `src/` — React 19 + Tailwind CSS v4 frontend (`PublicSiteView`, `PairingPortalView`, `AdminDashboardView`).
- `scripts/migrate.ts` — Idempotent database/directory migration and integrity check script.
- `tests/run_qa.ts` — Automated QA and security verification suite.

## Quick Start

```bash
npm install
cp .env.example .env
npx tsx scripts/migrate.ts
npm run dev
```

Open `http://localhost:3000/` for BWD-XMD SERVICES, `http://localhost:3000/pair` for the WhatsApp Pairing Portal, and `http://localhost:3000/admin` for the 18-section Control Center.

## Documentation Index

- [`INSTALLATION.md`](./INSTALLATION.md)
- [`CONFIGURATION.md`](./CONFIGURATION.md)
- [`DEPLOYMENT.md`](./DEPLOYMENT.md)
- [`API_DOCUMENTATION.md`](./API_DOCUMENTATION.md)
- [`COMMANDS.md`](./COMMANDS.md)
- [`ADMIN_GUIDE.md`](./ADMIN_GUIDE.md)
- [`SECURITY.md`](./SECURITY.md)
- [`TROUBLESHOOTING.md`](./TROUBLESHOOTING.md)
- [`CHANGELOG.md`](./CHANGELOG.md)
