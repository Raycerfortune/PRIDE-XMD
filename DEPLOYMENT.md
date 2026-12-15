# Deployment Guide — BWD-XMD

## Hosting Architecture Requirements

BWD-XMD runs an active **`@whiskeysockets/baileys` multi-device WebSocket client** alongside an Express HTTP server and local persistent storage (`database/`, `media/`, `sessions/`).

> **Important Hosting Limitation**: Baileys sockets **cannot** stay alive on purely stateless serverless functions (e.g., Vercel Serverless, AWS Lambda, Cloudflare Workers). Deploy BWD-XMD on a persistent stateful container/VPS runtime (Docker, Railway, Render Web Service with persistent disk, Fly.io Volumes, DigitalOcean Droplet, or Heroku Dyno with external session persistence).

## Docker Deployment (Recommended)

1. Configure `.env` from `.env.example` with strong production secrets.
2. Build and start the container with persistent volumes:
   ```bash
   docker compose up -d --build
   ```
3. Optional Redis profile:
   ```bash
   docker compose --profile redis up -d --build
   ```
4. Verify health:
   ```bash
   curl -fsS http://localhost:3000/api/health
   ```

The `Dockerfile` includes:
- Node.js 22 (`node:22-bookworm-slim`)
- `ffmpeg` and `curl`
- Production Vite bundle (`npm run build`)
- Non-root `node` runtime user
- Built-in container `HEALTHCHECK` against `/api/health`

## Bare-Metal / VPS Deployment (PM2 / systemd)

```bash
npm ci
npm run build
npx tsx scripts/migrate.ts --snapshot
NODE_ENV=production PORT=3000 npm start
```

## Official WhatsApp Business Cloud API Notice

BWD-XMD currently executes live WhatsApp messaging via Baileys WhatsApp Web multi-device pairing. Official WhatsApp Business Cloud API webhooks require an external Meta Developer App, HTTPS webhook verification, and Meta-approved message templates (`WHATSAPP_CLOUD_TOKEN` & `WHATSAPP_PHONE_NUMBER_ID`).
