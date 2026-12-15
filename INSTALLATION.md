# Installation Guide — BWD-XMD

## Prerequisites

- **Node.js**: v20.x or v22.x LTS
- **npm**: v10+
- **FFmpeg & FFprobe**: Required for mixing narrated welcome voiceovers with ambient synth audio (`audio/mpeg`) and inspecting media durations.
  - Debian / Ubuntu: `sudo apt-get update && sudo apt-get install -y ffmpeg`
  - macOS: `brew install ffmpeg`

## Local Setup Steps

1. **Install Node Dependencies**
   ```bash
   npm install
   ```

2. **Create Environment Configuration**
   ```bash
   cp .env.example .env
   ```
   Populate `ADMIN_DASHBOARD_PASSCODE`, `SECONDARY_ADMIN_PASSCODE`, `SESSION_SECRET`, `ANTI_DELETE_ENCRYPTION_KEY`, and `GEMINI_API_KEY` (required for AI commands and Gemini TTS welcome narration).

3. **Run Database & Media Migration**
   ```bash
   npx tsx scripts/migrate.ts
   ```
   This creates `database/`, `database/backups/`, `media/menu/`, `media/audio/`, `media/welcome/`, and `sessions/`, upgrades `database/store.json`, seeds Co-Admin `DISMAS KE` (`0701171694`), and verifies all 260 commands.

4. **Start the Development Server**
   ```bash
   npm run dev
   ```
   The server listens on `http://0.0.0.0:3000`.

5. **Run Automated QA & TypeScript Verification**
   ```bash
   npm run lint
   npm test
   ```
