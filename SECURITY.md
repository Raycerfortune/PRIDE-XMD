# Security Architecture & Disclosures — BWD-XMD

## 1. Authentication & Strict RBAC

- Dashboard tokens are HMAC-SHA256 signed (`SESSION_SECRET`) with embedded role (`owner` or `admin`), actor name, phone, and expiration timestamp.
- **Role Separation**: `DISMAS KE` (`0701171694`) and any `botAdmins` sign in with `'admin'` privileges via a dedicated secondary passcode (`SECONDARY_ADMIN_PASSCODE` or owner-configured `secondaryAdminAuthHash`) and can never elevate to `'owner'`.
- Owner-only routes (`/api/admins` mutations, `/api/admins/secondary-passcode`, `/api/commands/custom`, `/api/security/*`, `/api/backup/restore`, `/api/anti-delete/purge`, `/api/welcome/deliveries/:phone` delete) enforce `requireDashboardAuth('owner')` and return `403` to `'admin'` sessions.

## 2. CSRF, Rate Limiting & Path Confinement

- **Origin CSRF Guard**: All mutating `/api/*` requests reject mismatched browser `Origin` or `Referer` headers against the request `Host`.
- **Rate Limits**: Sliding-window per-IP limiters guard `/api/auth/login` (`10 / 5 min`), `/api/public/pair/request` (`5 / 3 min`), and `/api/public/contact` (`5 / 5 min`).
- **Path Traversal Prevention**: `/media/*` static routes, custom banner uploads/deletes, welcome audio storage, and backup restores enforce `path.basename` sanitization and `path.resolve` prefix confinement.
- **SSRF Protection**: `isSafePublicHttpUrl()` blocks `localhost`, `.local`, `.internal`, link-local, loopback, and private RFC1918 IPv4/IPv6 ranges before outbound media fetches.
- **Command Injection Prevention**: Audio/media processing uses `execFile('/usr/bin/ffmpeg', [...args])` with zero shell string interpolation.

## 3. Privacy-Conscious Anti-Delete Vault

- Message text captured for Anti-Delete is encrypted at rest using **AES-256-GCM** with a random 12-byte IV and authentication tag per record (`ANTI_DELETE_ENCRYPTION_KEY`).
- Records carry a configurable retention expiry (`antiDeleteRetentionDays`, default 7 days) and are pruned automatically.
- Every admin view via `GET /api/anti-delete` or `.antideleteinfo` records an immutable `ANTIDELETE_ACCESSED` audit entry.
- **Limitation Disclosure**: Because WhatsApp enforces end-to-end encryption, messages deleted before reaching an active Baileys session socket—or while offline—cannot be recovered.

## 4. WhatsApp Transport & Account Risk Notice

BWD-XMD connects via Baileys WhatsApp Web multi-device protocol. Unofficial automation carries account lock/restriction risk if misused for spam or unsolicited bulk outreach.
