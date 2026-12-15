# Administrator & Owner Guide — BWD-XMD

## Roles & Hierarchy

- **Owner (Generator)**: **GEORGE BUSH** (`0768832979`, `bushgeorge477@gmail.com`). Holds full unrestricted authority across all 18 dashboard sections, including adding/removing admins, configuring the secondary admin passcode, creating/deleting custom commands, restoring backups, editing security lists, and purging the Anti-Delete vault.
- **Secondary Co-Admin**: **DISMAS KE** (`0701171694`). Pre-seeded in the 10-Admin Area with operational admin access (connections, welcome configuration, audio generation/uploads, CMS updates, inbox review, live console) while strictly blocked (`403 Forbidden`) from Owner-only destructive or privilege-escalation endpoints.

## Navigating the 18-Section Control Center (`/admin`)

1. **Overview & System Stats**: Real-time command totals, device slot status, welcome delivery summary, and memory telemetry.
2. **WhatsApp Connections**: Request 8-digit pairing codes, manage up to 100+ active Baileys devices, inspect QR/pairing code expirations, and disconnect sessions.
3. **User Management**: Monitor tracked users, unknown DM contacts, 3-strike warning counters, and blocked accounts.
4. **Administrator Management**: Manage the 10-Admin Area roster and configure DISMAS KE's separate dashboard login passcode (Owner).
5. **Command Management**: Search all 260 commands, toggle plugins on/off, create custom dynamic commands (Owner), or execute commands directly in the Live Console.
6. **Menu Media Gallery**: Browse the 52+ menu banner pool, upload custom PNG/JPG/WebP banners, or switch regional/seasonal audio playlists.
7. **Welcome Message**: Customize the first-pairing welcome message, toggle delivery on/off, inspect persistent delivery records, or reset a test record (Owner).
8. **Welcome Audio**: Edit the ~30-second voiceover script, trigger Gemini TTS + ffmpeg synth mixing, or upload a custom audio track, and test playback inline.
9. **Download Telemetry**: Track download command throughput (up to 50 MB per asset), success/error counts, and LRU cache occupancy.
10. **Automation Settings**: Toggle Away AI Brain, Auto-Read, Auto-Typing, Auto-React, Status View, Anti-Link, Anti-Flood, Anti-Call, and Quiet Hours.
11. **Anti-Delete Vault**: Inspect AES-256-GCM decrypted records (each read creates an immutable audit log entry) or Disable & Purge all records (Owner).
12. **AI Configuration**: Switch active AI providers, verbosity modes, and monitor request/cache metrics.
13. **API & Integrations**: Inspect boolean environment readiness for external keys without exposing raw secrets.
14. **System Logs**: Filter runtime system/automation/socket logs by severity.
15. **Security & Audit Logs**: Manage blacklist/whitelist entries, per-command permission overrides, and security audit history.
16. **Backup & Restoration**: Create JSON snapshots or restore prior states (Owner).
17. **Database Monitoring**: Monitor `database/store.json` size, backup disk usage, and entity counts.
18. **System & Website CMS**: Update Owner identity/prefixes, publish public announcements to `BWD-XMD SERVICES`, and review Contact Form submissions.
