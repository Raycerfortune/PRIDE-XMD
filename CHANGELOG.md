# Changelog — BWD-XMD Ecosystem

## v3.5.0 — BWD-XMD Continuation (Steps 8–14) — 2026-12-13

### Added
- **Step 8 (Welcome & Anti-Delete)**:
  - Automated one-time first-pairing Welcome Message & ~30s narrated Welcome Audio (`gemini-3.8-flash-lite-tts` + `ffmpeg` ambient electronic synth bed, plus custom audio upload).
  - Persistent delivery dedup tracking and retry handling across restarts/reconnections.
  - Privacy-conscious AES-256-GCM encrypted Anti-Delete Vault with automatic retention expiry, immutable `ANTIDELETE_ACCESSED` audit trail, and owner Disable & Purge action.
- **Step 9 (Menu & 260 Commands)**:
  - Upgraded `.menu` & `!menu` supporting both `.` and `!` prefixes, East Africa Time (`Africa/Nairobi`, `EAT`), requester identity, slogan `INNOVATE • LEARN • BUILD • DEPLOY.`, rotating non-repeating banners, and brief emoji command lines.
  - Normalized **260 unique commands across 16 categories** (matching 15 baseline categories + 10 `SYSTEM` health commands) plus owner-managed custom dynamic commands.
- **Step 10 (Pairing Portal `/pair`)**:
  - Futuristic dark glassmorphism Pairing Page (`WELCOME TO BWD-XMD PAIR PAGE`, `POWERED BY GEORGE BUSH AND DISMAS KE`) with country dial codes, real pairing code generation, expiry timer, status polling, and Cloud API vs Baileys compatibility matrix.
- **Step 11 (18-Section RBAC Admin Console `/admin`)**:
  - Full 18-section control panel with strict `owner` (`GEORGE BUSH`, `0768832979`) vs `admin` (`DISMAS KE`, `0701171694`) separation.
- **Step 12 (Public BWD-XMD SERVICES Website `/`)**:
  - 6-page responsive portal (`HOME`, `SERVICES` 13 offerings, `AI LEARNING` tracks/lessons/quizzes + progress persistence, `PROJECTS`, `UPDATES`, validated & rate-limited `CONTACT`).
- **Steps 13 & 14 (QA, Deployment & Documentation)**:
  - Added `Dockerfile`, `docker-compose.yml`, `scripts/migrate.ts`, complete `.env.example`, `tests/run_qa.ts`, and all 10 documentation guides.
