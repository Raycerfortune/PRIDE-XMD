import 'dotenv/config';
import crypto from 'crypto';
import express from 'express';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import {
  BOT_STARTED_AT,
  CATEGORY_DESCRIPTIONS,
  CATEGORY_ORDER,
  CATEGORY_TITLES,
  MEDIA_REGIONS,
  MEDIA_SEASONS,
  type MediaRegion,
  type MediaSeason,
} from './bot/config.js';
import { initializeCommands } from './bot/commands/index.js';
import { executeCommandText } from './bot/handlers/commandHandler.js';
import { antiDeleteService } from './bot/lib/antiDeleteService.js';
import { audioManager, getMediaCacheStats } from './bot/lib/audioManager.js';
import { commandRegistry } from './bot/lib/commandRegistry.js';
import { formatBriefCommand } from './bot/lib/commandSummaries.js';
import { db } from './bot/lib/database.js';
import { menuMediaManager } from './bot/lib/menuMediaManager.js';
import {
  generateGoogleFlowVeoVideo,
  getVideoFileByName,
  prewarmMenuMotionVideos,
} from './bot/lib/menuMotionEngine.js';
import { SECURITY_CRITICAL_OWNER_COMMANDS } from './bot/lib/permissions.js';
import { sessionManager } from './bot/lib/sessionManager.js';
import {
  cancelDownloadJob,
  getDownloadJobs,
  inspectSmartDownload,
  listSourceAdaptersStatus,
  type DownloadMediaKind,
} from './bot/lib/smartDownloadEngine.js';
import { updateNotifier } from './bot/lib/updateNotifier.js';
import {
  formatEatDateTime,
  formatUptime,
  isOwnerPhoneNumber,
  normalizePhoneNumber,
  parseBulkPhoneNumbers,
  SlidingRateLimiter,
} from './bot/lib/utilities.js';
import { welcomeAudioEngine } from './bot/lib/welcomeAudioEngine.js';
import { welcomeService } from './bot/lib/welcomeService.js';
import {
  getAllowedOrigins,
  hashPasscode,
  isOwnerClaimed,
  isTrustedOrigin,
  issueDashboardToken,
  needsInitialDashboardSetup,
  requireDashboardAuth,
  requireSameOriginOrNoOrigin,
  verifyDashboardCredentials,
  verifyDashboardToken,
  type AuthenticatedRequest,
} from './bot/security/dashboardAuth.js';
import type { BotSettings, CmsContent, CommandCategory } from './bot/types.js';

const PORT = Number(process.env.PORT || 3000);
const AUDIO_DIR = path.resolve(process.cwd(), 'media', 'audio');
const MENUS_DIR = path.resolve(process.cwd(), 'media', 'menus');

// Ephemeral monitor tokens scoped strictly to a specific pairing phone on /pair
const pairingMonitorTokens = new Map<string, { phone: string; exp: number }>();

function createPairingMonitorToken(phone: string): string {
  const now = Date.now();
  for (const [k, v] of pairingMonitorTokens.entries()) {
    if (now > v.exp) pairingMonitorTokens.delete(k);
  }
  const token = crypto.randomBytes(20).toString('hex');
  pairingMonitorTokens.set(token, { phone, exp: now + 15 * 60_000 });
  return token;
}

interface EphemeralConsoleMedia {
  buffer: Buffer;
  mime: string;
  fileName: string;
  createdAt: number;
}

const consoleMediaStore = new Map<string, EphemeralConsoleMedia>();

function storeConsoleMedia(buffer: Buffer, mime: string, fileName: string): string {
  const now = Date.now();
  for (const [k, v] of consoleMediaStore.entries()) {
    if (now - v.createdAt > 15 * 60_000) consoleMediaStore.delete(k);
  }
  while (consoleMediaStore.size >= 10) {
    const oldest = consoleMediaStore.keys().next().value;
    if (!oldest) break;
    consoleMediaStore.delete(oldest);
  }
  const id = crypto.randomBytes(16).toString('hex');
  consoleMediaStore.set(id, { buffer, mime, fileName, createdAt: now });
  return `/api/console-media/${id}`;
}

export async function createBwdXmdApp() {
  initializeCommands();
  audioManager.listAvailableTracks();
  menuMediaManager.listImages();

  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '25mb' }));

  // Rate limiters for public & authentication endpoints (per app instance)
  const authRateLimiter = new SlidingRateLimiter(25, 5 * 60_000);
  const publicPairRateLimiter = new SlidingRateLimiter(10, 10 * 60_000);
  const contactRateLimiter = new SlidingRateLimiter(5, 15 * 60_000);

  // Strict CORS middleware for trusted web portals (e.g. https://pridexmd.vercel.app) & native WebView
  app.use(['/api', '/media'], (req, res, next) => {
    const origin = req.headers.origin;
    if (origin && isTrustedOrigin(origin, req)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Requested-With');
    }
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  // CSRF Origin protection on all state-changing API routes
  app.use('/api', (req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD' && req.method !== 'OPTIONS') {
      requireSameOriginOrNoOrigin(req, res, next);
      return;
    }
    next();
  });

  // Serve generated/built-in audio assets with strict path confinement
  app.get('/media/audio/:filename', (req, res) => {
    const safeName = path.basename(req.params.filename || '');
    const resolved = path.resolve(AUDIO_DIR, safeName);
    if (!resolved.startsWith(AUDIO_DIR + path.sep) || !fs.existsSync(resolved)) {
      res.status(404).json({ error: 'Audio track not found.' });
      return;
    }
    res.sendFile(resolved);
  });

  // Serve rotating menu banner images with strict path confinement
  app.get('/media/menus/:filename', (req, res) => {
    const safeName = path.basename(req.params.filename || '');
    const resolved = path.resolve(MENUS_DIR, safeName);
    if (!resolved.startsWith(MENUS_DIR + path.sep) || !fs.existsSync(resolved)) {
      res.status(404).json({ error: 'Menu banner image not found.' });
      return;
    }
    res.sendFile(resolved);
  });

  // Serve Flow-animated menu MP4 clips with strict path confinement
  app.get('/media/videos/:filename', (req, res) => {
    const resolved = getVideoFileByName(req.params.filename || '');
    if (!resolved) {
      res.status(404).json({ error: 'Animated motion video not found.' });
      return;
    }
    res.setHeader('Content-Type', 'video/mp4');
    res.sendFile(resolved);
  });

  // ================= PUBLIC WEBSITE & PAIRING PORTAL ROUTES =================
  app.get('/api/public/events', (req, res) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders();

    const onSiteUpdate = (payload: unknown) => {
      res.write(`event: site_update\ndata: ${JSON.stringify(payload)}\n\n`);
    };

    updateNotifier.on('site_update', onSiteUpdate);

    const heartbeat = setInterval(() => {
      res.write(': keepalive\n\n');
    }, 20_000);

    req.on('close', () => {
      clearInterval(heartbeat);
      updateNotifier.off('site_update', onSiteUpdate);
    });
  });

  app.get('/api/public/site', (_req, res) => {
    const settings = db.getSettings();
    const cms = db.getCmsContent();
    const eat = formatEatDateTime(new Date());
    const sessions = sessionManager.listSessions();
    res.json({
      botName: settings.botName,
      slogan: settings.slogan,
      version: settings.version,
      eatTime: eat.fullStr,
      uptime: formatUptime(Date.now() - BOT_STARTED_AT),
      pluginCount: commandRegistry.count,
      categoryCount: CATEGORY_ORDER.length,
      connectedSessions: sessions.filter((s) => s.status === 'connected').length,
      contactInfo: {
        ownerName: settings.ownerName,
        ownerNumber: settings.ownerNumber,
        ownerEmail: settings.ownerEmail,
        secondaryAdminName: settings.secondaryAdminName || 'DISMAS KE',
        secondaryAdminNumber: settings.secondaryAdminNumber || '0701171694',
      },
      menuImages: menuMediaManager.listImages().map((img) => ({
        id: img.id,
        title: img.title,
        filename: img.filename,
        url: img.url,
        source: img.source,
      })),
      cms,
    });
  });

  app.post('/api/public/contact', (req, res) => {
    const ip = req.ip || 'unknown';
    const rate = contactRateLimiter.check(ip);
    if (!rate.allowed) {
      res.status(429).json({
        error: `Too many inquiries submitted. Please wait ${rate.retryAfterSec}s before trying again.`,
      });
      return;
    }

    const body = req.body as {
      name?: string;
      email?: string;
      phone?: string;
      subject?: string;
      message?: string;
    };

    const name = (body.name || '').trim().slice(0, 80);
    const email = (body.email || '').trim().slice(0, 120);
    const phone = (body.phone || '').trim().slice(0, 30);
    const subject = (body.subject || '').trim().slice(0, 120);
    const message = (body.message || '').trim().slice(0, 2000);

    if (name.length < 2) {
      res.status(400).json({ error: 'Please enter your name (at least 2 characters).' });
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({ error: 'Please provide a valid email address.' });
      return;
    }
    if (subject.length < 3 || message.length < 10) {
      res.status(400).json({ error: 'Please provide a subject and message (at least 10 characters).' });
      return;
    }

    const record = db.addContactSubmission({ name, email, phone: phone || undefined, subject, message });
    db.addLog({
      level: 'info',
      source: 'cms',
      message: `Public inquiry received from ${name} (${email}): ${subject}`,
    });
    res.status(201).json({
      ok: true,
      id: record.id,
      message: 'Your inquiry has been received by BWD-XMD SERVICES.',
    });
  });

  app.get('/api/public/pair/capabilities', (_req, res) => {
    res.json({
      activeTransport: 'baileys-multidevice',
      matrix: [
        {
          capability: 'Authorization & Account Compliance',
          whatsappCloudApi: 'Official Meta Business Cloud API with verified app tokens & approved templates.',
          baileysWeb: 'Unofficial WhatsApp Web multi-device socket protocol via 8-digit pairing code.',
        },
        {
          capability: 'Ban / Restriction Risk',
          whatsappCloudApi: 'Compliant with Meta policies when messaging opted-in users.',
          baileysWeb: 'Risk of temporary lock or account restriction if abused for unsolicited bulk messaging.',
        },
        {
          capability: 'Session Persistence',
          whatsappCloudApi: 'Stateless HTTPS webhooks; ideal for serverless deployments.',
          baileysWeb: 'Requires persistent stateful Node.js runtime & filesystem/volume (not serverless).',
        },
        {
          capability: 'Welcome & Media Delivery',
          whatsappCloudApi: '24-hour customer service window + approved media templates.',
          baileysWeb: 'Direct first-pairing welcome text + real audio attachment supported upon open.',
        },
      ],
      disclosure:
        'BWD-XMD currently runs Baileys multi-device pairing. Official WhatsApp Business Cloud API support requires an external Meta developer app and webhook domain.',
    });
  });

  app.post('/api/public/pair/request', async (req, res) => {
    const ip = req.ip || 'unknown';
    const rate = publicPairRateLimiter.check(ip);
    if (!rate.allowed) {
      res.status(429).json({
        error: `Pairing rate limit exceeded. Wait ${rate.retryAfterSec}s before requesting another pairing code.`,
      });
      return;
    }

    const body = req.body as { phone?: string; label?: string };
    const norm = normalizePhoneNumber(body.phone || '');
    if (!norm.valid) {
      res.status(400).json({ error: norm.error || 'Provide a valid phone number with country code.' });
      return;
    }

    try {
      const session = await sessionManager.requestPairingCode(norm.phone, body.label || 'Pair Portal');
      const monitorToken = createPairingMonitorToken(session.phone);
      res.json({
        monitorToken,
        session: {
          phone: session.phone,
          status: session.status,
          pairingCodeFormatted: session.pairingCodeFormatted,
          pairingCodeIssuedAt: session.pairingCodeIssuedAt,
          pairingCodeExpiresAt: session.pairingCodeExpiresAt,
          connectedName: session.connectedName,
          lastError: session.lastError,
        },
      });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Unable to obtain pairing code from WhatsApp.',
      });
    }
  });

  app.get('/api/public/pair/status/:phone', (req, res) => {
    const monitorToken = typeof req.query.monitorToken === 'string' ? req.query.monitorToken : '';
    const authHeader = req.headers.authorization || '';
    const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const norm = normalizePhoneNumber(req.params.phone || '');
    if (!norm.valid) {
      res.status(400).json({ error: 'Invalid phone identifier.' });
      return;
    }

    const tokenData = monitorToken ? pairingMonitorTokens.get(monitorToken) : undefined;
    const validMonitor = tokenData && Date.now() <= tokenData.exp && tokenData.phone === norm.phone;
    const validDashboard = bearer ? Boolean(verifyDashboardToken(bearer)) : false;
    if (!validMonitor && !validDashboard) {
      res.status(401).json({ error: 'Valid pairing monitor token required to inspect session status.' });
      return;
    }

    const found = sessionManager.listSessions().find((s) => s.phone === norm.phone);
    if (!found) {
      res.status(404).json({ error: 'Pairing session not found or expired.' });
      return;
    }
    res.json({
      session: {
        phone: found.phone,
        status: found.status,
        pairingCodeFormatted: found.pairingCodeFormatted,
        pairingCodeIssuedAt: found.pairingCodeIssuedAt,
        pairingCodeExpiresAt: found.pairingCodeExpiresAt,
        connectedName: found.connectedName,
        lastError: found.lastError,
      },
    });
  });

  // ================= AUTHENTICATION (SINGLE PERMANENT OWNER + OWNER-APPROVED USERS) =================
  app.get('/api/auth/status', (_req, res) => {
    const settings = db.getSettings();
    const claim = db.getOwnerClaim();
    const pendingCount = db.getAccessRequests().filter((r) => r.status === 'pending').length;
    res.json({
      needsInitialSetup: needsInitialDashboardSetup(),
      ownerClaimed: isOwnerClaimed(),
      permanentLock: Boolean(claim?.permanentLock || isOwnerClaimed()),
      ownerName: claim?.ownerName || settings.ownerName,
      envPasscodeConfigured: Boolean(process.env.ADMIN_DASHBOARD_PASSCODE?.trim()),
      pendingApprovalCount: pendingCount,
    });
  });

  app.post('/api/auth/setup', (req, res) => {
    const rate = authRateLimiter.check(req.ip || 'unknown');
    if (!rate.allowed) {
      res.status(429).json({ error: `Too many attempts. Wait ${rate.retryAfterSec}s.` });
      return;
    }
    if (!needsInitialDashboardSetup()) {
      res.status(403).json({
        error: `Owner access is already permanently locked to ${db.getSettings().ownerName}. No other user can register or claim it.`,
      });
      return;
    }
    const body = req.body as { passcode?: string };
    const passcode = (body.passcode || '').trim();
    if (passcode.length < 6) {
      res.status(400).json({ error: 'Choose an Owner passcode with at least 6 characters.' });
      return;
    }
    const hash = hashPasscode(passcode);
    const claim = db.claimPermanentOwner(hash);
    const settings = db.getSettings();
    const token = issueDashboardToken('owner', settings.ownerName, settings.ownerNumber);
    db.addAuditLog({
      actor: settings.ownerName,
      role: 'owner',
      action: 'AUTH_PERMANENT_OWNER_CLAIM',
      target: settings.ownerNumber,
      detail: 'Owner claimed permanent single-user registration lock.',
    });
    res.json({
      token,
      role: 'owner',
      actor: settings.ownerName,
      phone: settings.ownerNumber,
      ownerClaimed: claim.claimed,
    });
  });

  app.post('/api/auth/request-access', (req, res) => {
    const rate = authRateLimiter.check(req.ip || 'unknown');
    if (!rate.allowed) {
      res.status(429).json({ error: `Too many requests. Wait ${rate.retryAfterSec}s.` });
      return;
    }
    if (!isOwnerClaimed()) {
      res.status(409).json({
        error: 'Owner GEORGE BUSH must complete initial Owner registration before other users can request access.',
      });
      return;
    }
    const body = req.body as { name?: string; phone?: string; passcode?: string; note?: string };
    const name = (body.name || '').trim();
    const phoneInput = (body.phone || '').trim();
    const passcode = (body.passcode || '').trim();
    const settings = db.getSettings();

    if (name.length < 2) {
      res.status(400).json({ error: 'Enter your full name (at least 2 characters).' });
      return;
    }
    const norm = normalizePhoneNumber(phoneInput);
    if (!norm.valid) {
      res.status(400).json({ error: norm.error || 'Enter a valid phone number with country code.' });
      return;
    }
    if (isOwnerPhoneNumber(norm.phone, settings.ownerNumber)) {
      res.status(400).json({ error: 'Owner phone is already permanently registered. Use Owner Login.' });
      return;
    }
    if (passcode.length < 6) {
      res.status(400).json({ error: 'Choose a personal passcode with at least 6 characters.' });
      return;
    }

    try {
      const record = db.submitAccessRequest({
        name,
        phone: norm.phone,
        note: body.note,
        passcodeHash: hashPasscode(passcode),
      });
      db.addLog({
        level: 'info',
        source: 'security',
        phone: record.phone,
        message: `New admin login request from ${record.name} (+${record.phone}) awaiting Owner approval.`,
      });
      db.addAuditLog({
        actor: record.name,
        role: 'system',
        action: 'ACCESS_REQUEST_SUBMITTED',
        target: record.phone,
        detail: `Submitted login request awaiting ${settings.ownerName} approval.`,
      });
      res.status(202).json({
        ok: true,
        status: record.status,
        phone: record.phone,
        message: `Access request submitted. ${settings.ownerName} must approve your login before you can sign in.`,
      });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to submit access request.' });
    }
  });

  app.get('/api/auth/request-status/:phone', (req, res) => {
    const norm = normalizePhoneNumber(req.params.phone || '');
    if (!norm.valid) {
      res.status(400).json({ error: 'Invalid phone number.' });
      return;
    }
    const found = db.findAccessRequestByPhone(norm.phone);
    if (!found) {
      res.json({ status: 'none' });
      return;
    }
    res.json({
      status: found.status,
      name: found.name,
      requestedAt: found.requestedAt,
      reviewedAt: found.reviewedAt,
    });
  });

  app.post('/api/auth/login', (req, res) => {
    const rate = authRateLimiter.check(req.ip || 'unknown');
    if (!rate.allowed) {
      res.status(429).json({ error: `Too many sign-in attempts. Wait ${rate.retryAfterSec}s.` });
      return;
    }
    const body = req.body as { passcode?: string; adminPhone?: string; loginMode?: 'owner' | 'user' };
    const check = verifyDashboardCredentials(body.passcode || '', body.adminPhone, body.loginMode);
    if (!check.valid || !check.role || !check.actor) {
      db.addLog({
        level: 'warn',
        source: 'security',
        message: `Blocked portal login attempt (${body.adminPhone || 'owner'}): ${check.error || 'failed'}`,
      });
      const statusCode = check.approvalStatus ? 403 : 401;
      res.status(statusCode).json({
        error: check.error || 'Authentication failed.',
        approvalStatus: check.approvalStatus,
      });
      return;
    }
    const token = issueDashboardToken(check.role, check.actor, check.phone);
    db.addAuditLog({
      actor: check.actor,
      role: check.role,
      action: 'AUTH_LOGIN',
      target: check.phone || check.role,
      detail: `Signed in via /admin (${check.role}).`,
    });
    res.json({ token, role: check.role, actor: check.actor, phone: check.phone });
  });

  // Owner-only Login Approval Queue Management
  app.get('/api/access-requests', requireDashboardAuth('owner'), (_req, res) => {
    const requests = db.getAccessRequests().map((r) => ({
      id: r.id,
      name: r.name,
      phone: r.phone,
      note: r.note,
      status: r.status,
      requestedAt: r.requestedAt,
      reviewedAt: r.reviewedAt,
      reviewedBy: r.reviewedBy,
    }));
    res.json({ requests, ownerClaim: db.getOwnerClaim() || null });
  });

  app.post('/api/access-requests/preapprove', requireDashboardAuth('owner'), (req: AuthenticatedRequest, res) => {
    const body = req.body as { name?: string; phone?: string; passcode?: string };
    const name = (body.name || '').trim();
    const phoneInput = (body.phone || '').trim();
    const passcode = (body.passcode || '').trim();
    const settings = db.getSettings();

    if (name.length < 2) {
      res.status(400).json({ error: 'Provide user display name (min 2 chars).' });
      return;
    }
    const norm = normalizePhoneNumber(phoneInput);
    if (!norm.valid) {
      res.status(400).json({ error: norm.error || 'Invalid phone number.' });
      return;
    }
    if (isOwnerPhoneNumber(norm.phone, settings.ownerNumber)) {
      res.status(400).json({ error: 'Owner account is already permanently registered.' });
      return;
    }
    if (passcode.length < 6) {
      res.status(400).json({ error: 'Passcode must be at least 6 characters.' });
      return;
    }

    const record = db.upsertApprovedAccess({
      name,
      phone: norm.phone,
      passcodeHash: hashPasscode(passcode),
      reviewer: req.dashboardAuth?.actor || settings.ownerName,
    });
    if (!db.isBotAdmin(norm.phone) && db.getBotAdmins().length < (settings.maxBotAdmins || 10)) {
      db.addBotAdmin(norm.phone, name, 'Approved Admin');
    }
    db.addAuditLog({
      actor: req.dashboardAuth?.actor || settings.ownerName,
      role: 'owner',
      action: 'ACCESS_PREAPPROVED',
      target: norm.phone,
      detail: `Owner pre-approved console login for ${name} (+${norm.phone}).`,
    });
    res.json({
      ok: true,
      request: {
        id: record.id,
        name: record.name,
        phone: record.phone,
        status: record.status,
        requestedAt: record.requestedAt,
        reviewedAt: record.reviewedAt,
        reviewedBy: record.reviewedBy,
      },
    });
  });

  app.post('/api/access-requests/:id/approve', requireDashboardAuth('owner'), (req: AuthenticatedRequest, res) => {
    const reviewer = req.dashboardAuth?.actor || db.getSettings().ownerName;
    const updated = db.reviewAccessRequest(req.params.id || '', 'approved', reviewer);
    if (!updated) {
      res.status(404).json({ error: 'Access request not found.' });
      return;
    }
    const settings = db.getSettings();
    if (!db.isBotAdmin(updated.phone) && db.getBotAdmins().length < (settings.maxBotAdmins || 10)) {
      db.addBotAdmin(updated.phone, updated.name, 'Approved Admin');
    }
    db.addAuditLog({
      actor: reviewer,
      role: 'owner',
      action: 'ACCESS_APPROVED',
      target: updated.phone,
      detail: `Owner approved dashboard login for ${updated.name} (+${updated.phone}).`,
    });
    res.json({ ok: true, status: updated.status });
  });

  app.post('/api/access-requests/:id/reject', requireDashboardAuth('owner'), (req: AuthenticatedRequest, res) => {
    const reviewer = req.dashboardAuth?.actor || db.getSettings().ownerName;
    const updated = db.reviewAccessRequest(req.params.id || '', 'revoked', reviewer);
    if (!updated) {
      res.status(404).json({ error: 'Access request not found.' });
      return;
    }
    db.addAuditLog({
      actor: reviewer,
      role: 'owner',
      action: 'ACCESS_REVOKED',
      target: updated.phone,
      detail: `Owner rejected/revoked login access for ${updated.name} (+${updated.phone}).`,
    });
    res.json({ ok: true, status: updated.status });
  });

  app.delete('/api/access-requests/:id', requireDashboardAuth('owner'), (req: AuthenticatedRequest, res) => {
    const removed = db.removeAccessRequest(req.params.id || '');
    if (removed) {
      db.addAuditLog({
        actor: req.dashboardAuth?.actor || 'owner',
        role: 'owner',
        action: 'ACCESS_REQUEST_DELETED',
        target: req.params.id || '',
        detail: 'Owner deleted access approval entry.',
      });
    }
    res.json({ removed });
  });

  app.post('/api/admins/secondary-passcode', requireDashboardAuth('owner'), (req: AuthenticatedRequest, res) => {
    const body = req.body as { passcode?: string };
    const clean = (body.passcode || '').trim();
    if (clean.length < 6) {
      res.status(400).json({ error: 'Secondary admin passcode must be at least 6 characters.' });
      return;
    }
    const settings = db.getSettings();
    const record = db.upsertApprovedAccess({
      name: settings.secondaryAdminName || 'DISMAS KE',
      phone: settings.secondaryAdminNumber || '0701171694',
      passcodeHash: hashPasscode(clean),
      reviewer: req.dashboardAuth?.actor || settings.ownerName,
    });
    db.addAuditLog({
      actor: req.dashboardAuth?.actor || 'owner',
      role: 'owner',
      action: 'SECONDARY_ADMIN_APPROVED',
      target: record.phone,
      detail: 'Owner set approved dashboard passcode for DISMAS KE.',
    });
    res.json({ ok: true });
  });

  // ================= PUBLIC HEALTH & COMMAND CATALOG =================
  app.get('/api/health', (_req, res) => {
    const settings = db.getSettings();
    const sessions = sessionManager.listSessions();
    const eat = formatEatDateTime(new Date());
    res.json({
      ok: true,
      botName: settings.botName,
      slogan: settings.slogan,
      version: settings.version,
      prefix: settings.prefix,
      acceptedPrefixes: settings.acceptedPrefixes,
      mode: settings.mode,
      eatTime: eat.fullStr,
      uptime: formatUptime(Date.now() - BOT_STARTED_AT),
      uptimeMs: Date.now() - BOT_STARTED_AT,
      pluginCount: commandRegistry.count,
      categoryCount: CATEGORY_ORDER.length,
      totalSessions: sessions.length,
      connectedSessions: sessions.filter((s) => s.status === 'connected').length,
      pairingReadySessions: sessions.filter((s) => s.status === 'pairing_ready').length,
      maxPairingSlots: settings.maxPairingSlots,
      maxBotAdmins: settings.maxBotAdmins || 10,
      adminCount: db.getBotAdmins().length,
      menuImageCount: menuMediaManager.listImages().length,
      audioTrackCount: audioManager.listAvailableTracks().length,
      videoAssetCount: audioManager.listAvailableVideos().length,
      alwaysOn24x7: true,
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'),
    });
  });

  // SSE stream for real-time pairing code & session updates (authenticated)
  app.get('/api/events', (req, res) => {
    const qToken = typeof req.query.token === 'string' ? req.query.token : '';
    const authHeader = req.headers.authorization || '';
    const hToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (!verifyDashboardToken(hToken || qToken)) {
      res.status(401).json({ error: 'Authentication required for live telemetry stream.' });
      return;
    }

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders();

    const onUpdate = (record: unknown) => {
      res.write(`event: session_update\ndata: ${JSON.stringify(record)}\n\n`);
    };
    const onRemoved = (payload: unknown) => {
      res.write(`event: session_removed\ndata: ${JSON.stringify(payload)}\n\n`);
    };
    const onSiteUpdate = (payload: unknown) => {
      res.write(`event: site_update\ndata: ${JSON.stringify(payload)}\n\n`);
    };

    sessionManager.on('session_update', onUpdate);
    sessionManager.on('session_removed', onRemoved);
    updateNotifier.on('site_update', onSiteUpdate);

    const heartbeat = setInterval(() => {
      res.write(': keepalive\n\n');
    }, 20_000);

    req.on('close', () => {
      clearInterval(heartbeat);
      sessionManager.off('session_update', onUpdate);
      sessionManager.off('session_removed', onRemoved);
      updateNotifier.off('site_update', onSiteUpdate);
    });
  });

  // ================= MULTI-NUMBER PAIRING REGISTRY (RBAC PROTECTED) =================
  app.get('/api/sessions', requireDashboardAuth('admin'), (_req, res) => {
    const sessions = sessionManager.listSessions();
    const settings = db.getSettings();
    res.json({
      sessions,
      capacity: settings.maxPairingSlots,
    });
  });

  app.post('/api/sessions/add', requireDashboardAuth('admin'), (req: AuthenticatedRequest, res) => {
    const body = req.body as {
      phone?: string;
      label?: string;
      bulkText?: string;
      numbers?: Array<{ phone: string; label?: string }>;
    };

    let entries: Array<{ phone: string; label?: string }> = [];
    const invalidEntries: Array<{ phone: string; reason: string }> = [];

    if (typeof body.bulkText === 'string' && body.bulkText.trim()) {
      const parsed = parseBulkPhoneNumbers(body.bulkText);
      for (const item of parsed) {
        if (!item.valid) {
          invalidEntries.push({ phone: item.phone, reason: item.error || 'Invalid format' });
        } else {
          entries.push({ phone: item.phone, label: item.label });
        }
      }
    } else if (Array.isArray(body.numbers)) {
      entries = body.numbers.slice(0, 120);
    } else if (typeof body.phone === 'string') {
      entries = [{ phone: body.phone, label: body.label }];
    }

    if (entries.length === 0 && invalidEntries.length === 0) {
      res.status(400).json({ error: 'Provide a phone number or bulk list of phone numbers.' });
      return;
    }

    const result = sessionManager.addPhoneNumbers(entries);
    db.addAuditLog(req.dashboardAuth?.actor || 'admin', 'SESSIONS_ADD', `${result.added.length} added`);
    res.json({
      added: result.added,
      skipped: [...invalidEntries, ...result.skipped],
      sessions: sessionManager.listSessions(),
    });
  });

  app.post('/api/sessions/pair', requireDashboardAuth('owner'), async (req: AuthenticatedRequest, res) => {
    const body = req.body as { phone?: string; label?: string };
    if (!body.phone) {
      res.status(400).json({ error: 'Phone number is required.' });
      return;
    }
    try {
      const session = await sessionManager.requestPairingCode(body.phone, body.label);
      db.addAuditLog(req.dashboardAuth?.actor || 'owner', 'SESSION_PAIR', body.phone);
      res.json({ session, sessions: sessionManager.listSessions() });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Pairing error.' });
    }
  });

  app.post('/api/sessions/pair-batch', requireDashboardAuth('owner'), async (req: AuthenticatedRequest, res) => {
    const body = req.body as { phones?: string[] };
    const list = Array.isArray(body.phones) ? body.phones : [];
    const validPhones = list
      .map((p) => normalizePhoneNumber(p))
      .filter((n) => n.valid)
      .map((n) => n.phone);

    if (validPhones.length === 0) {
      res.status(400).json({ error: 'Provide at least one valid phone number for batch pairing.' });
      return;
    }

    db.addAuditLog(req.dashboardAuth?.actor || 'owner', 'SESSION_PAIR_BATCH', `${validPhones.length} numbers`);
    void sessionManager.batchRequestPairingCodes(validPhones);
    res.json({
      queued: validPhones.length,
      message: `Queued ${validPhones.length} phone numbers for active WhatsApp pairing code generation.`,
    });
  });

  app.post('/api/sessions/disconnect', requireDashboardAuth('owner'), async (req: AuthenticatedRequest, res) => {
    const body = req.body as { phone?: string };
    if (!body.phone) {
      res.status(400).json({ error: 'Phone number is required.' });
      return;
    }
    const session = await sessionManager.disconnectSession(body.phone);
    db.addAuditLog(req.dashboardAuth?.actor || 'owner', 'SESSION_DISCONNECT', body.phone);
    res.json({ session, sessions: sessionManager.listSessions() });
  });

  app.delete('/api/sessions/:phone', requireDashboardAuth('owner'), async (req: AuthenticatedRequest, res) => {
    const removed = await sessionManager.removeSession(req.params.phone || '');
    if (removed) {
      db.addAuditLog(req.dashboardAuth?.actor || 'owner', 'SESSION_REMOVE', req.params.phone || '');
    }
    res.json({ removed, sessions: sessionManager.listSessions() });
  });

  // ================= 10-ADMIN AREA (OWNER-ONLY WRITE) =================
  app.get('/api/admins', requireDashboardAuth('admin'), (_req, res) => {
    const settings = db.getSettings();
    res.json({
      admins: db.getBotAdmins(),
      maxAdmins: settings.maxBotAdmins || 10,
      ownerName: settings.ownerName,
      ownerNumber: settings.ownerNumber,
      ownerEmail: settings.ownerEmail,
      secondaryAdminName: settings.secondaryAdminName || 'DISMAS KE',
      secondaryAdminNumber: settings.secondaryAdminNumber || '0701171694',
    });
  });

  app.post('/api/admins', requireDashboardAuth('owner'), (req: AuthenticatedRequest, res) => {
    const body = req.body as { phone?: string; name?: string; role?: string; passcode?: string };
    if (!body.phone) {
      res.status(400).json({ error: 'Phone number is required.' });
      return;
    }
    const result = db.addBotAdmin(body.phone, body.name || '', body.role || 'Bot Admin');
    if (!result.ok) {
      res.status(400).json({ error: result.error || 'Could not add admin.' });
      return;
    }
    const cleanPass = (body.passcode || '').trim();
    if (cleanPass.length >= 6 && result.admin) {
      db.upsertApprovedAccess({
        name: result.admin.name,
        phone: result.admin.phone,
        passcodeHash: hashPasscode(cleanPass),
        reviewer: req.dashboardAuth?.actor || 'owner',
      });
    }
    db.addAuditLog(req.dashboardAuth?.actor || 'owner', 'ADMIN_ADD', result.admin?.phone || body.phone, result.admin?.name);
    res.json({
      admin: result.admin,
      admins: db.getBotAdmins(),
      maxAdmins: db.getSettings().maxBotAdmins || 10,
      consoleLoginApproved: cleanPass.length >= 6,
    });
  });

  app.delete('/api/admins/:phone', requireDashboardAuth('owner'), (req: AuthenticatedRequest, res) => {
    const removed = db.removeBotAdmin(req.params.phone || '');
    if (removed) {
      db.addAuditLog(req.dashboardAuth?.actor || 'owner', 'ADMIN_REMOVE', req.params.phone || '');
    }
    res.json({ removed, admins: db.getBotAdmins(), maxAdmins: db.getSettings().maxBotAdmins || 10 });
  });

  // ================= WELCOME SYSTEM & AUDIO (SECTIONS 7 & 8) =================
  app.get('/api/welcome', requireDashboardAuth('admin'), (_req, res) => {
    res.json(welcomeService.getPreview());
  });

  app.patch('/api/welcome', requireDashboardAuth('admin'), (req: AuthenticatedRequest, res) => {
    const body = req.body as { enabled?: boolean; messageText?: string; audioScript?: string };
    const patch: Record<string, unknown> = {};
    if (typeof body.enabled === 'boolean') patch.enabled = body.enabled;
    if (typeof body.messageText === 'string' && body.messageText.trim()) {
      patch.messageText = body.messageText.trim().slice(0, 2000);
    }
    if (typeof body.audioScript === 'string' && body.audioScript.trim()) {
      patch.audioScript = body.audioScript.trim().slice(0, 1500);
    }
    db.updateWelcomeConfig(patch);
    db.addAuditLog(req.dashboardAuth?.actor || 'admin', 'WELCOME_UPDATED', Object.keys(patch).join(',') || 'none');
    res.json(welcomeService.getPreview());
  });

  app.post('/api/welcome/audio/generate', requireDashboardAuth('admin'), async (req: AuthenticatedRequest, res) => {
    const body = req.body as { script?: string };
    const result = await welcomeAudioEngine.generateWelcomeAudio(body.script);
    db.addAuditLog(
      req.dashboardAuth?.actor || 'admin',
      'WELCOME_AUDIO_GENERATE',
      result.ok ? result.config.audioFilename || 'ok' : 'failed',
      result.error || 'Synthesized welcome narration'
    );
    if (!result.ok) {
      res.status(422).json({ error: result.error, preview: welcomeService.getPreview() });
      return;
    }
    res.json({ ok: true, preview: welcomeService.getPreview() });
  });

  app.post('/api/welcome/audio/upload', requireDashboardAuth('admin'), async (req: AuthenticatedRequest, res) => {
    const body = req.body as { filename?: string; mime?: string; dataBase64?: string };
    if (!body.filename || !body.dataBase64) {
      res.status(400).json({ error: 'Provide audio filename and base64 content.' });
      return;
    }
    try {
      const cleanB64 = body.dataBase64.replace(/^data:[^;]+;base64,/, '');
      const buf = Buffer.from(cleanB64, 'base64');
      await welcomeAudioEngine.saveCustomWelcomeAudio(buf, body.filename, body.mime || 'audio/mpeg');
      db.addAuditLog(req.dashboardAuth?.actor || 'admin', 'WELCOME_AUDIO_UPLOAD', body.filename);
      res.json({ ok: true, preview: welcomeService.getPreview() });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Upload failed.' });
    }
  });

  app.get('/api/welcome/audio/file', (req, res) => {
    const qToken = typeof req.query.token === 'string' ? req.query.token : '';
    const authHeader = req.headers.authorization || '';
    const hToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (!verifyDashboardToken(hToken || qToken)) {
      res.status(401).json({ error: 'Authentication required to stream welcome audio.' });
      return;
    }
    const asset = welcomeAudioEngine.getWelcomeAudioBuffer();
    if (!asset) {
      res.status(404).json({ error: 'Welcome audio has not been generated or uploaded yet.' });
      return;
    }
    res.setHeader('Content-Type', asset.mime);
    res.setHeader('Content-Length', String(asset.buffer.byteLength));
    res.setHeader('Content-Disposition', `inline; filename="${asset.filename}"`);
    res.end(asset.buffer);
  });

  app.post('/api/welcome/deliveries/:phone/retry', requireDashboardAuth('admin'), async (req: AuthenticatedRequest, res) => {
    const targetPhone = (req.params.phone || '').trim();
    const sock = sessionManager.getSocket(targetPhone) || sessionManager.getSocket();
    const result = await welcomeService.retryFailedDelivery(targetPhone, sock);
    db.addAuditLog(
      req.dashboardAuth?.actor || 'admin',
      'WELCOME_DELIVERY_RETRY',
      targetPhone,
      result.ok ? 'Succeeded' : result.error || 'Failed'
    );
    if (!result.ok) {
      res.status(422).json({ error: result.error || 'Retry failed.', preview: welcomeService.getPreview(), record: result.record });
      return;
    }
    res.json({ ok: true, record: result.record, preview: welcomeService.getPreview() });
  });

  app.post('/api/welcome/test', requireDashboardAuth('admin'), async (req: AuthenticatedRequest, res) => {
    const body = req.body as { phone?: string };
    const targetPhone = (body.phone || '').trim();
    if (!targetPhone) {
      res.status(400).json({ error: 'Authorized target phone number is required for test welcome delivery.' });
      return;
    }
    const sock = sessionManager.getSocket(targetPhone) || sessionManager.getSocket();
    const result = await welcomeService.sendTestWelcome(targetPhone, sock);
    db.addAuditLog(
      req.dashboardAuth?.actor || 'admin',
      'WELCOME_TEST_DELIVERY',
      targetPhone,
      result.ok ? `Sent (audio=${Boolean(result.audioAttached)})` : result.error || 'Failed'
    );
    if (!result.ok) {
      res.status(422).json({ error: result.error || 'Test welcome delivery failed.' });
      return;
    }
    res.json(result);
  });

  app.delete('/api/welcome/deliveries/:phone', requireDashboardAuth('owner'), (req: AuthenticatedRequest, res) => {
    const removed = db.deleteWelcomeDelivery(req.params.phone || '');
    if (removed) {
      db.addAuditLog(req.dashboardAuth?.actor || 'owner', 'WELCOME_DELIVERY_RESET', req.params.phone || '');
    }
    res.json({ removed, preview: welcomeService.getPreview() });
  });

  // ================= PRIVACY-CONSCIOUS ANTI-DELETE VAULT (SECTION 11) =================
  app.get('/api/anti-delete', requireDashboardAuth('admin'), (req: AuthenticatedRequest, res) => {
    const onlyDeleted = req.query.deleted === 'true';
    const settings = db.getSettings();
    const records = antiDeleteService.getDecryptedRecordsForAdmin(
      req.dashboardAuth?.actor || 'admin',
      req.dashboardAuth?.role || 'admin',
      onlyDeleted
    );
    res.json({
      enabled: settings.antiDeleteEnabled,
      sendToChat: settings.antiDeleteSendToChat !== false,
      encryptAtRest: settings.antiDeleteEncryptAtRest,
      retentionDays: settings.antiDeleteRetentionDays,
      records,
      privacyDisclosure:
        'Only messages delivered while the WhatsApp socket is active are retained with AES-256-GCM encryption and automatic expiry. When in-chat recovery is active, deleted text and media are re-sent directly to the originating chat/DM.',
    });
  });

  app.post('/api/anti-delete/purge', requireDashboardAuth('owner'), (req: AuthenticatedRequest, res) => {
    const result = antiDeleteService.disableAndPurge(
      req.dashboardAuth?.actor || 'owner',
      req.dashboardAuth?.role || 'owner'
    );
    res.json({ ok: true, purgedCount: result.purgedCount, antiDeleteEnabled: false });
  });

  // ================= WARNINGS & SECURITY RBAC ROUTES =================
  app.get('/api/warnings', requireDashboardAuth('admin'), (_req, res) => {
    res.json(db.getAllWarningsSummary());
  });

  app.post('/api/warnings/unblock', requireDashboardAuth('admin'), (req: AuthenticatedRequest, res) => {
    const body = req.body as { phone?: string };
    const target = (body.phone || '').trim();
    if (!target) {
      res.status(400).json({ error: 'Target phone or user ID is required.' });
      return;
    }
    db.unbanUser(target);
    db.clearWarnings('__global_misuse__', target);
    db.addAuditLog(req.dashboardAuth?.actor || 'admin', 'WARNINGS_UNBLOCK', target);
    res.json(db.getAllWarningsSummary());
  });

  app.get('/api/security', requireDashboardAuth('admin'), (_req, res) => {
    const settings = db.getSettings();
    const warnings = db.getAllWarningsSummary();
    res.json({
      blacklist: db.getBlacklist(),
      whitelist: db.getWhitelist(),
      bannedUsers: warnings.bannedUsers,
      unknownContacts: db.getUnknownContacts(),
      commandPermissionOverrides: settings.commandPermissionOverrides || {},
      securityCriticalCommands: Array.from(SECURITY_CRITICAL_OWNER_COMMANDS),
      auditLogs: db.getAuditLogs(100),
    });
  });

  app.post('/api/security/blacklist', requireDashboardAuth('owner'), (req: AuthenticatedRequest, res) => {
    const body = req.body as { phone?: string; action?: 'add' | 'remove' };
    const target = (body.phone || '').trim();
    if (!target) {
      res.status(400).json({ error: 'Phone number required.' });
      return;
    }
    if (body.action === 'remove') {
      db.removeFromBlacklist(target);
      db.addAuditLog(req.dashboardAuth?.actor || 'owner', 'BLACKLIST_REMOVE', target);
    } else {
      db.addToBlacklist(target);
      db.addAuditLog(req.dashboardAuth?.actor || 'owner', 'BLACKLIST_ADD', target);
    }
    res.json({ blacklist: db.getBlacklist() });
  });

  app.post('/api/security/whitelist', requireDashboardAuth('owner'), (req: AuthenticatedRequest, res) => {
    const body = req.body as { phone?: string; action?: 'add' | 'remove' };
    const target = (body.phone || '').trim();
    if (!target) {
      res.status(400).json({ error: 'Phone number required.' });
      return;
    }
    if (body.action === 'remove') {
      db.removeFromWhitelist(target);
      db.addAuditLog(req.dashboardAuth?.actor || 'owner', 'WHITELIST_REMOVE', target);
    } else {
      db.addToWhitelist(target);
      db.addAuditLog(req.dashboardAuth?.actor || 'owner', 'WHITELIST_ADD', target);
    }
    res.json({ whitelist: db.getWhitelist() });
  });

  app.patch('/api/security/permissions', requireDashboardAuth('owner'), (req: AuthenticatedRequest, res) => {
    const body = req.body as { command?: string; tier?: 'public' | 'admin' | 'owner' | null };
    const cmdName = (body.command || '').toLowerCase().trim();
    const cmd = commandRegistry.find(cmdName);
    if (!cmd) {
      res.status(404).json({ error: 'Command not found.' });
      return;
    }
    if (SECURITY_CRITICAL_OWNER_COMMANDS.has(cmd.name)) {
      res.status(403).json({ error: `Command "${cmd.name}" is security-critical and locked to Owner.` });
      return;
    }
    const overrides = db.setCommandPermissionOverride(cmd.name, body.tier || null);
    db.addAuditLog(req.dashboardAuth?.actor || 'owner', 'PERMISSION_OVERRIDE', cmd.name, body.tier || 'reset');
    res.json({ commandPermissionOverrides: overrides });
  });

  // ================= COMMANDS & CUSTOM COMMAND MANAGEMENT (SECTION 5) =================
  app.get('/api/commands', (_req, res) => {
    const stats = db.getCommandStats();
    const commands = commandRegistry.getAll().map((c) => ({
      name: c.name,
      aliases: c.aliases,
      category: c.category,
      description: c.description,
      shortDescription: formatBriefCommand(c),
      usage: c.usage,
      ownerOnly: Boolean(c.ownerOnly),
      adminOnly: Boolean(c.adminOnly),
      groupOnly: Boolean(c.groupOnly),
      disabled: db.isPluginDisabled(c.name),
      isCustom: commandRegistry.isCustom(c.name),
      usageCount: stats[c.name]?.count || 0,
    }));
    const categories = CATEGORY_ORDER.map((cat) => ({
      id: cat,
      title: CATEGORY_TITLES[cat],
      description: CATEGORY_DESCRIPTIONS[cat],
      count: commands.filter((c) => c.category === cat).length,
    }));
    res.json({ categories, commands, total: commands.length, customCommands: db.getCustomCommands() });
  });

  app.post('/api/commands/custom', requireDashboardAuth('owner'), (req: AuthenticatedRequest, res) => {
    const body = req.body as {
      name?: string;
      category?: CommandCategory;
      description?: string;
      responseTemplate?: string;
      adminOnly?: boolean;
    };
    const name = (body.name || '').toLowerCase().trim();
    const category =
      body.category && CATEGORY_ORDER.includes(body.category) ? body.category : 'MESSAGING';
    const responseTemplate = (body.responseTemplate || '').trim();
    if (!name || !responseTemplate) {
      res.status(400).json({ error: 'Command name and response template are required.' });
      return;
    }
    try {
      const rec = {
        name,
        category,
        description: (body.description || 'Custom BWD-XMD command').trim().slice(0, 120),
        responseTemplate: responseTemplate.slice(0, 1500),
        adminOnly: Boolean(body.adminOnly),
        createdBy: req.dashboardAuth?.actor || 'owner',
        createdAt: Date.now(),
      };
      commandRegistry.registerCustom(rec);
      db.upsertCustomCommand(rec);
      db.addAuditLog(req.dashboardAuth?.actor || 'owner', 'CUSTOM_CMD_ADD', name);
      void updateNotifier.notifyUpdate({
        category: 'Command Registry',
        title: `New custom command .${name}`,
        summary: rec.description,
        actor: req.dashboardAuth?.actor || 'owner',
        source: 'command',
      });
      res.json({ ok: true, command: rec });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid custom command.' });
    }
  });

  app.delete('/api/commands/custom/:name', requireDashboardAuth('owner'), (req: AuthenticatedRequest, res) => {
    const key = (req.params.name || '').toLowerCase().trim();
    const removedReg = commandRegistry.unregisterCustom(key);
    const removedDb = db.removeCustomCommand(key);
    if (removedReg || removedDb) {
      db.addAuditLog(req.dashboardAuth?.actor || 'owner', 'CUSTOM_CMD_DELETE', key);
      void updateNotifier.notifyUpdate({
        category: 'Command Registry',
        title: `Removed custom command .${key}`,
        summary: 'Custom command registry synchronized across active sessions.',
        actor: req.dashboardAuth?.actor || 'owner',
        source: 'command',
      });
    }
    res.json({ removed: removedReg || removedDb });
  });

  app.patch('/api/commands/:name', requireDashboardAuth('owner'), (req: AuthenticatedRequest, res) => {
    const target = (req.params.name || '').toLowerCase();
    const cmd = commandRegistry.find(target);
    if (!cmd) {
      res.status(404).json({ error: 'Command not found.' });
      return;
    }
    if (cmd.name === 'menu' || cmd.name === 'help' || cmd.name === 'plugin') {
      res.status(400).json({ error: 'Core commands cannot be disabled.' });
      return;
    }
    const body = req.body as { enabled?: boolean };
    const disabledPlugins = db.setPluginEnabled(cmd.name, Boolean(body.enabled));
    db.addAuditLog(req.dashboardAuth?.actor || 'owner', body.enabled ? 'PLUGIN_ENABLE' : 'PLUGIN_DISABLE', cmd.name);
    res.json({ name: cmd.name, disabled: !body.enabled, disabledPlugins });
  });

  app.post('/api/commands/execute', requireDashboardAuth('admin'), async (req: AuthenticatedRequest, res) => {
    const body = req.body as { command?: string; quotedText?: string };
    const rawText = (body.command || '').trim();
    if (!rawText) {
      res.status(400).json({ error: 'Command input cannot be empty.' });
      return;
    }

    const tokenPayload = req.dashboardAuth!;
    const isAuthenticatedOwner = tokenPayload.role === 'owner';
    const isAuthenticatedAdmin = tokenPayload.role === 'owner' || tokenPayload.role === 'admin';

    const settings = db.getSettings();
    const acceptedPrefixes = settings.acceptedPrefixes?.length ? settings.acceptedPrefixes : ['.', '!'];
    const hasPrefix = acceptedPrefixes.some((p) => rawText.startsWith(p));
    const prefixed = hasPrefix ? rawText : `${settings.prefix}${rawText}`;
    const result = await executeCommandText({
      rawText: prefixed,
      sender: isAuthenticatedOwner
        ? settings.ownerNumber || 'console_architect'
        : tokenPayload.phone || tokenPayload.actor,
      senderName: tokenPayload.actor,
      chatJid: 'console@bwd-xmd',
      isOwner: isAuthenticatedOwner,
      isAdmin: isAuthenticatedAdmin,
      isGroup: false,
      quotedText: body.quotedText,
      source: 'console',
    });

    if (!result) {
      res.status(400).json({ error: `Commands must start with prefix "${acceptedPrefixes.join('" or "')}".` });
      return;
    }

    const audioTitle =
      typeof result.metadata?.title === 'string'
        ? result.metadata.title
        : result.audioTrack?.title || undefined;
    const audioFileName =
      typeof result.metadata?.fileName === 'string' ? result.metadata.fileName : 'bwd_xmd_audio.mp3';
    const videoFileName =
      typeof result.metadata?.fileName === 'string' ? result.metadata.fileName : 'bwd_xmd_video.mp4';
    const documentFileName =
      result.documentFileName ||
      (typeof result.metadata?.fileName === 'string' ? result.metadata.fileName : 'bwd_xmd_document.bin');

    const audioUrl = result.audioBuffer
      ? storeConsoleMedia(result.audioBuffer, result.audioMime || 'audio/mpeg', audioFileName)
      : result.audioTrack && audioManager.getTrackFilePath(result.audioTrack)
        ? `/media/audio/${encodeURIComponent(result.audioTrack.filename)}`
        : undefined;

    const videoUrl =
      typeof result.metadata?.motionVideoUrl === 'string'
        ? result.metadata.motionVideoUrl
        : result.videoBuffer
          ? storeConsoleMedia(result.videoBuffer, result.videoMime || 'video/mp4', videoFileName)
          : undefined;

    const documentUrl = result.documentBuffer
      ? storeConsoleMedia(result.documentBuffer, result.documentMime || 'application/octet-stream', documentFileName)
      : undefined;

    res.json({
      text: result.text,
      imageSvg: result.imageSvg,
      imageDataUrl: result.imageDataUrl,
      imageUrl: result.imageUrl,
      audioTrack: result.audioTrack || null,
      audioUrl,
      audioMime: result.audioMime || (result.audioTrack ? audioManager.getTrackMime(result.audioTrack) : undefined),
      audioTitle,
      audioSizeBytes: result.audioBuffer?.byteLength,
      videoUrl,
      videoMime: result.videoMime,
      videoTitle: typeof result.metadata?.title === 'string' ? result.metadata.title : undefined,
      videoSizeBytes: result.videoBuffer?.byteLength,
      gifPlayback: Boolean(result.gifPlayback),
      documentUrl,
      documentMime: result.documentMime,
      documentFileName: result.documentBuffer ? documentFileName : undefined,
      documentSizeBytes: result.documentBuffer?.byteLength,
      hasAudioBuffer: Boolean(result.audioBuffer),
      hasVideoBuffer: Boolean(result.videoBuffer),
      poll: result.poll || null,
      menuView: result.menuView || null,
      isError: Boolean(result.isError),
    });
  });

  app.get('/api/console-media/:mediaId', (req, res) => {
    const item = consoleMediaStore.get(req.params.mediaId);
    if (!item || Date.now() - item.createdAt > 15 * 60_000) {
      consoleMediaStore.delete(req.params.mediaId);
      res.status(404).json({ error: 'Media item expired or not found.' });
      return;
    }
    const total = item.buffer.byteLength;
    const safeFileName = item.fileName.replace(/["\r\n]/g, '');
    res.setHeader('Content-Type', item.mime);
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Content-Disposition', `inline; filename="${safeFileName}"`);

    const range = req.headers.range;
    if (range) {
      const m = /^bytes=(\d*)-(\d*)$/.exec(range);
      if (m) {
        const start = m[1] ? Math.min(total - 1, Number(m[1])) : 0;
        const end = m[2] ? Math.min(total - 1, Number(m[2])) : total - 1;
        if (start <= end) {
          const chunk = item.buffer.subarray(start, end + 1);
          res.status(206);
          res.setHeader('Content-Range', `bytes ${start}-${end}/${total}`);
          res.setHeader('Content-Length', String(chunk.byteLength));
          res.end(chunk);
          return;
        }
      }
    }
    res.setHeader('Content-Length', String(total));
    res.end(item.buffer);
  });

  // ================= MENU MEDIA, DOWNLOAD ENGINE & AUDIO (SECTIONS 6, 9) =================
  app.get('/api/menu-media', requireDashboardAuth('admin'), (_req, res) => {
    const images = menuMediaManager.listImages();
    res.json({
      total: images.length,
      lastMenuImageId: db.getSettings().lastMenuImageId,
      images,
    });
  });

  app.post('/api/menu-media/upload', requireDashboardAuth('admin'), (req: AuthenticatedRequest, res) => {
    const body = req.body as { filename?: string; dataBase64?: string };
    if (!body.filename || !body.dataBase64) {
      res.status(400).json({ error: 'Image filename and base64 payload are required.' });
      return;
    }
    try {
      const cleanB64 = body.dataBase64.replace(/^data:[^;]+;base64,/, '');
      const buf = Buffer.from(cleanB64, 'base64');
      const asset = menuMediaManager.saveCustomMenuImage(buf, body.filename);
      db.addAuditLog(req.dashboardAuth?.actor || 'admin', 'MENU_MEDIA_UPLOAD', asset.filename);
      res.json({ asset, images: menuMediaManager.listImages() });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Banner upload failed.' });
    }
  });

  app.delete('/api/menu-media/:filename', requireDashboardAuth('owner'), (req: AuthenticatedRequest, res) => {
    try {
      const removed = menuMediaManager.deleteCustomMenuImage(req.params.filename || '');
      if (removed) {
        db.addAuditLog(req.dashboardAuth?.actor || 'owner', 'MENU_MEDIA_DELETE', req.params.filename || '');
      }
      res.json({ removed, images: menuMediaManager.listImages() });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Delete failed.' });
    }
  });

  app.post('/api/menu-media/veo', requireDashboardAuth('owner'), async (req: AuthenticatedRequest, res) => {
    const body = req.body as { filename?: string; prompt?: string };
    const asset = menuMediaManager.listImages().find((img) => img.filename === (body.filename || '').trim());
    if (!asset) {
      res.status(404).json({ error: 'Attached display photo not found.' });
      return;
    }
    const result = await generateGoogleFlowVeoVideo(asset, body.prompt);
    if (!result.ok) {
      res.status(result.status === 'missing_api_key' ? 422 : 500).json({ error: result.error, status: result.status });
      return;
    }
    res.json({
      ok: true,
      url: result.motion?.url,
      filename: result.motion?.filename,
      engine: result.motion?.engine,
    });
  });

  app.get('/api/downloads/telemetry', requireDashboardAuth('admin'), (_req, res) => {
    const logs = db.getDownloadLogs(100);
    const totalBytes = logs
      .filter((l) => l.status === 'success')
      .reduce((sum, l) => sum + (l.sizeBytes || 0), 0);
    res.json({
      logs,
      totalCount: logs.length,
      successCount: logs.filter((l) => l.status === 'success').length,
      failedCount: logs.filter((l) => l.status === 'failed').length,
      totalMb: Number((totalBytes / (1024 * 1024)).toFixed(2)),
      cacheStats: getMediaCacheStats(),
      sources: listSourceAdaptersStatus(),
      activeJobs: getDownloadJobs(),
    });
  });

  app.get('/api/downloads/sources', requireDashboardAuth('admin'), (_req, res) => {
    res.json({
      sources: listSourceAdaptersStatus(),
      activeJobs: getDownloadJobs(),
    });
  });

  app.post('/api/downloads/inspect', requireDashboardAuth('admin'), async (req, res) => {
    const body = req.body as { query?: string; kind?: string };
    const query = (body.query || '').trim().slice(0, 260);
    if (!query) {
      res.status(400).json({ error: 'Provide a search query or URL to inspect across the 20 sources.' });
      return;
    }
    const allowedKinds: DownloadMediaKind[] = ['audio', 'video', 'image', 'gif', 'document'];
    const kind: DownloadMediaKind = allowedKinds.includes(body.kind as DownloadMediaKind)
      ? (body.kind as DownloadMediaKind)
      : 'audio';
    const inspection = await inspectSmartDownload(query, kind);
    res.json(inspection);
  });

  app.post('/api/downloads/jobs/:id/cancel', requireDashboardAuth('admin'), (req: AuthenticatedRequest, res) => {
    const jobId = (req.params.id || '').trim();
    const cancelled = cancelDownloadJob(jobId);
    if (cancelled) {
      db.addAuditLog(req.dashboardAuth?.actor || 'admin', 'DOWNLOAD_JOB_CANCEL', jobId);
    }
    res.json({ cancelled, activeJobs: getDownloadJobs() });
  });

  app.get('/api/media/library', requireDashboardAuth('admin'), (_req, res) => {
    const settings = db.getSettings();
    res.json({
      regions: MEDIA_REGIONS,
      seasons: MEDIA_SEASONS,
      activeRegion: settings.activeRegion || 'all',
      activeSeason: settings.activeSeason || 'all',
      videos: audioManager.listAvailableVideos(),
      tracks: audioManager.listAvailableTracks(),
      cacheStats: getMediaCacheStats(),
    });
  });

  app.get('/api/soundboard/catalog', requireDashboardAuth('admin'), (_req, res) => {
    const apiKey = process.env.GEMINI_API_KEY?.trim();
    const geminiTtsConfigured = Boolean(apiKey && apiKey !== 'MY_GEMINI_API_KEY');
    const preview = welcomeService.getPreview();
    res.json({
      geminiTtsConfigured,
      welcomeAudioReady: preview.audioReady,
      welcomeAudioFilename: preview.audioFilename,
      welcomeDurationSec: preview.audioDurationSec,
      tracks: audioManager.listAvailableTracks(),
    });
  });

  app.post('/api/soundboard/tts', requireDashboardAuth('admin'), async (req: AuthenticatedRequest, res) => {
    const body = req.body as { text?: string; voiceName?: string };
    const text = (body.text || '').trim();
    if (!text) {
      res.status(400).json({ error: 'Voice script text is required.' });
      return;
    }
    const allowedVoices = ['Charon', 'Kore', 'Puck', 'Fenrir', 'Aoede'] as const;
    const voiceName = allowedVoices.includes(body.voiceName as (typeof allowedVoices)[number])
      ? (body.voiceName as (typeof allowedVoices)[number])
      : 'Charon';

    const result = await welcomeAudioEngine.synthesizeVoiceClipWav(text, voiceName);
    if (!result.ok) {
      res.status(result.missingApiKey ? 422 : 500).json({
        error: result.error,
        missingApiKey: result.missingApiKey,
      });
      return;
    }
    const url = storeConsoleMedia(result.buffer, result.mime, `bwd_voice_${voiceName.toLowerCase()}.wav`);
    db.addAuditLog(req.dashboardAuth?.actor || 'admin', 'SOUNDBOARD_TTS', `${voiceName} (${result.buffer.byteLength} B)`);
    res.json({
      ok: true,
      url,
      mime: result.mime,
      voiceName,
      sizeBytes: result.buffer.byteLength,
    });
  });

  app.patch('/api/media/library', requireDashboardAuth('admin'), (req: AuthenticatedRequest, res) => {
    const body = req.body as { activeRegion?: MediaRegion | 'all'; activeSeason?: MediaSeason };
    const patch: Partial<BotSettings> = {};
    if (body.activeRegion && (body.activeRegion === 'all' || MEDIA_REGIONS.some((r) => r.id === body.activeRegion))) {
      patch.activeRegion = body.activeRegion;
    }
    if (body.activeSeason && MEDIA_SEASONS.some((s) => s.id === body.activeSeason)) {
      patch.activeSeason = body.activeSeason;
    }
    const updated = db.updateSettings(patch);
    db.addAuditLog(req.dashboardAuth?.actor || 'admin', 'MEDIA_FILTER_UPDATE', `${updated.activeRegion}/${updated.activeSeason}`);
    res.json({ activeRegion: updated.activeRegion, activeSeason: updated.activeSeason });
  });

  app.get('/api/audio', requireDashboardAuth('admin'), (_req, res) => {
    const settings = db.getSettings();
    res.json({
      audioEnabled: settings.audioEnabled,
      commandAudioEnabled: settings.commandAudioEnabled,
      activeRegion: settings.activeRegion || 'all',
      activeSeason: settings.activeSeason || 'all',
      regions: MEDIA_REGIONS,
      seasons: MEDIA_SEASONS,
      videos: audioManager.listAvailableVideos(),
      tracks: audioManager.listAvailableTracks(),
    });
  });

  app.post('/api/audio', requireDashboardAuth('admin'), (req, res) => {
    const body = req.body as {
      title?: string;
      category?: 'menu' | 'ai' | 'anime' | 'games' | 'economy' | 'general' | 'african' | 'rap';
      region?: MediaRegion;
      season?: MediaSeason;
      url?: string;
    };
    const title = (body.title || '').trim();
    if (!title) {
      res.status(400).json({ error: 'Track title is required.' });
      return;
    }
    if (body.url && !/^https?:\/\//i.test(body.url)) {
      res.status(400).json({ error: 'Custom track URL must use http:// or https://.' });
      return;
    }
    const validCategories = ['menu', 'ai', 'anime', 'games', 'economy', 'general', 'african', 'rap'];
    const category = body.category && validCategories.includes(body.category) ? body.category : 'african';
    const track = db.addAudioTrack({
      title,
      category,
      region: body.region || 'west_africa',
      season: body.season || 'all',
      filename: 'bwd_xmd_audio_01.mp3',
      durationSec: 180,
      bpm: 124,
      source: 'custom',
      enabled: true,
      url: body.url?.trim() || undefined,
    });
    res.json({ track, tracks: audioManager.listAvailableTracks() });
  });

  app.post('/api/audio/preview', requireDashboardAuth('admin'), (req, res) => {
    const body = req.body as { playlist?: string };
    const track = audioManager.pickNextTrack(body.playlist || 'menu');
    res.json({ track });
  });

  app.patch('/api/audio/:id', requireDashboardAuth('admin'), (req, res) => {
    const body = req.body as { enabled?: boolean };
    const updated = db.toggleAudioTrack(req.params.id, Boolean(body.enabled));
    if (!updated) {
      res.status(404).json({ error: 'Track not found.' });
      return;
    }
    res.json({ track: updated, tracks: audioManager.listAvailableTracks() });
  });

  app.delete('/api/audio/:id', requireDashboardAuth('admin'), (req, res) => {
    const removed = db.removeAudioTrack(req.params.id);
    res.json({ removed, tracks: audioManager.listAvailableTracks() });
  });

  // ================= INTEGRATIONS, CMS & CONTACT INBOX (SECTIONS 13, 18) =================
  app.get('/api/integrations', requireDashboardAuth('admin'), (_req, res) => {
    res.json({
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'),
      openaiConfigured: Boolean(process.env.OPENAI_API_KEY),
      deepseekConfigured: Boolean(process.env.DEEPSEEK_API_KEY),
      grokConfigured: Boolean(process.env.GROK_API_KEY),
      mistralConfigured: Boolean(process.env.MISTRAL_API_KEY),
      pixabayConfigured: Boolean(process.env.PIXABAY_API_KEY),
      pexelsConfigured: Boolean(process.env.PEXELS_API_KEY),
      unsplashConfigured: Boolean(process.env.UNSPLASH_ACCESS_KEY),
      giphyConfigured: Boolean(process.env.GIPHY_API_KEY),
      tenorConfigured: Boolean(process.env.TENOR_API_KEY),
      jamendoConfigured: Boolean(process.env.JAMENDO_CLIENT_ID),
      githubTokenConfigured: Boolean(process.env.GITHUB_TOKEN),
      antiDeleteKeyConfigured: Boolean(process.env.ANTI_DELETE_ENCRYPTION_KEY),
      welcomeMediaDir: process.env.WELCOME_MEDIA_DIR || 'media/welcome',
      whatsappCloudApiConfigured: Boolean(process.env.WHATSAPP_CLOUD_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID),
      redisConfigured: Boolean(process.env.REDIS_URL),
      vercelPortalUrl: 'https://pridexmd.vercel.app',
      trustedOriginsCount: getAllowedOrigins().length,
    });
  });

  app.get('/api/cms', requireDashboardAuth('admin'), (_req, res) => {
    res.json({ cms: db.getCmsContent(), contactSubmissions: db.getContactSubmissions() });
  });

  app.put('/api/cms', requireDashboardAuth('admin'), async (req: AuthenticatedRequest, res) => {
    const body = req.body as Partial<CmsContent>;
    const updated = db.updateCmsContent({
      services: Array.isArray(body.services) ? body.services : undefined,
      lessons: Array.isArray(body.lessons) ? body.lessons : undefined,
      projects: Array.isArray(body.projects) ? body.projects : undefined,
      updates: Array.isArray(body.updates) ? body.updates : undefined,
    });
    db.addAuditLog(req.dashboardAuth?.actor || 'admin', 'CMS_UPDATED', 'website_content');
    const latest = Array.isArray(body.updates) && body.updates.length > 0 ? body.updates[0] : undefined;
    const notification = await updateNotifier.notifyUpdate({
      category: latest?.category || 'Platform Update',
      title: latest?.title || 'BWD-XMD Website Content Updated',
      summary: latest?.summary || 'Public services, lessons, or platform changelog updated.',
      actor: req.dashboardAuth?.actor || 'admin',
      source: 'cms',
      forceDm: true,
    });
    res.json({ cms: updated, notification });
  });

  app.get('/api/updates/notifications', requireDashboardAuth('admin'), (_req, res) => {
    res.json({
      dmEnabled: db.getSettings().instantUpdateNotifyEnabled !== false,
      notifications: updateNotifier.getHistory(30),
    });
  });

  app.post('/api/updates/notify', requireDashboardAuth('admin'), async (req: AuthenticatedRequest, res) => {
    const body = req.body as { title?: string; summary?: string; category?: string };
    const title = (body.title || '').trim().slice(0, 120);
    const summary = (body.summary || '').trim().slice(0, 400);
    const category = (body.category || 'Platform Alert').trim().slice(0, 60);
    if (!title || !summary) {
      res.status(400).json({ error: 'Provide both an update title and summary.' });
      return;
    }
    const notification = await updateNotifier.notifyUpdate({
      category,
      title,
      summary,
      actor: req.dashboardAuth?.actor || 'admin',
      source: 'system',
      forceDm: true,
    });
    db.addAuditLog({
      actor: req.dashboardAuth?.actor || 'admin',
      role: req.dashboardAuth?.role || 'admin',
      action: 'LIVE_DM_UPDATE_BROADCAST',
      target: title,
      detail: `Sent=${notification.sentCount}, Offline=${notification.offlineCount}, Failed=${notification.failedCount}`,
    });
    res.json({ ok: true, notification });
  });

  app.get('/api/contact-submissions', requireDashboardAuth('admin'), (_req, res) => {
    res.json({ submissions: db.getContactSubmissions() });
  });

  app.patch('/api/contact-submissions/:id', requireDashboardAuth('admin'), (req: AuthenticatedRequest, res) => {
    const ok = db.markContactReviewed(req.params.id);
    if (ok) {
      db.addAuditLog(req.dashboardAuth?.actor || 'admin', 'CONTACT_REVIEWED', req.params.id);
    }
    res.json({ ok, submissions: db.getContactSubmissions() });
  });

  // ================= ANALYTICS, BACKUPS & SCHEDULED TASKS =================
  app.get('/api/analytics', requireDashboardAuth('admin'), (_req, res) => {
    const mem = process.memoryUsage();
    res.json({
      analytics: db.getAnalyticsSummary(),
      dbHealth: db.getDatabaseHealth(),
      cacheStats: getMediaCacheStats(),
      system: {
        platform: os.platform(),
        arch: os.arch(),
        cpus: os.cpus().length,
        loadAvg: os.loadavg(),
        rssMb: Number((mem.rss / 1024 / 1024).toFixed(2)),
        heapUsedMb: Number((mem.heapUsed / 1024 / 1024).toFixed(2)),
        uptime: formatUptime(Date.now() - BOT_STARTED_AT),
        activeSockets: sessionManager.getActiveSocketCount(),
      },
      auditLogs: db.getAuditLogs(100),
      scheduledTasks: db.getScheduledTasks(),
    });
  });

  app.get('/api/backup', requireDashboardAuth('admin'), (_req, res) => {
    res.json({ backups: db.listBackups(), dbHealth: db.getDatabaseHealth() });
  });

  app.post('/api/backup', requireDashboardAuth('owner'), (req: AuthenticatedRequest, res) => {
    const snap = db.createBackup();
    db.addAuditLog(req.dashboardAuth?.actor || 'owner', 'BACKUP_CREATE', snap.filename);
    res.json({ snapshot: snap, backups: db.listBackups() });
  });

  app.post('/api/backup/restore', requireDashboardAuth('owner'), (req: AuthenticatedRequest, res) => {
    const body = req.body as { filename?: string };
    if (!body.filename) {
      res.status(400).json({ error: 'Backup filename is required.' });
      return;
    }
    const result = db.restoreBackup(body.filename);
    if (!result.ok) {
      res.status(400).json({ error: result.message });
      return;
    }
    db.addAuditLog(req.dashboardAuth?.actor || 'owner', 'BACKUP_RESTORE', body.filename);
    res.json({ ok: true, message: result.message, backups: db.listBackups() });
  });

  app.get('/api/scheduled-tasks', requireDashboardAuth('admin'), (_req, res) => {
    res.json({ tasks: db.getScheduledTasks() });
  });

  app.delete('/api/scheduled-tasks/:id', requireDashboardAuth('admin'), (req, res) => {
    const removed = db.removeScheduledTask(req.params.id);
    res.json({ removed, tasks: db.getScheduledTasks() });
  });

  // ================= SETTINGS & LOGS =================
  app.get('/api/settings', requireDashboardAuth('admin'), (_req, res) => {
    res.json({ settings: db.getSettings() });
  });

  app.patch('/api/settings', requireDashboardAuth('admin'), (req: AuthenticatedRequest, res) => {
    const body = req.body as Partial<BotSettings>;
    const safePatch: Partial<BotSettings> = {};
    const isOwner = req.dashboardAuth?.role === 'owner';

    // Security-sensitive configuration restricted strictly to Owner (GEORGE BUSH)
    if (isOwner) {
      if (typeof body.botName === 'string' && body.botName.trim()) safePatch.botName = body.botName.trim().slice(0, 40);
      if (typeof body.slogan === 'string' && body.slogan.trim()) safePatch.slogan = body.slogan.trim().slice(0, 90);
      if (typeof body.ownerName === 'string' && body.ownerName.trim()) safePatch.ownerName = body.ownerName.trim().slice(0, 40);
      if (typeof body.ownerNumber === 'string') safePatch.ownerNumber = body.ownerNumber.replace(/[^\d]/g, '').slice(0, 15);
      if (typeof body.ownerEmail === 'string' && body.ownerEmail.trim()) safePatch.ownerEmail = body.ownerEmail.trim().slice(0, 80);
      if (typeof body.createdDate === 'string' && body.createdDate.trim()) safePatch.createdDate = body.createdDate.trim().slice(0, 32);
      if (typeof body.prefix === 'string' && ['.', '!'].includes(body.prefix.trim())) {
        safePatch.prefix = body.prefix.trim();
      }
      if (Array.isArray(body.acceptedPrefixes)) {
        const cleanPrefixes = body.acceptedPrefixes.filter((p) => p === '.' || p === '!');
        if (cleanPrefixes.length > 0) safePatch.acceptedPrefixes = Array.from(new Set(cleanPrefixes));
      }
      if (body.mode === 'public' || body.mode === 'private') safePatch.mode = body.mode;
      if (typeof body.maintenanceMode === 'boolean') safePatch.maintenanceMode = body.maintenanceMode;
      if (typeof body.autoWarnUnpairedEnabled === 'boolean') safePatch.autoWarnUnpairedEnabled = body.autoWarnUnpairedEnabled;
      if (typeof body.warningThreshold === 'number' && body.warningThreshold >= 1 && body.warningThreshold <= 10) {
        safePatch.warningThreshold = Math.round(body.warningThreshold);
      }
      if (typeof body.maxPairingSlots === 'number' && body.maxPairingSlots >= 50 && body.maxPairingSlots <= 250) {
        safePatch.maxPairingSlots = Math.floor(body.maxPairingSlots);
      }
      if (typeof body.antiDeleteEncryptAtRest === 'boolean') {
        safePatch.antiDeleteEncryptAtRest = body.antiDeleteEncryptAtRest;
      }
    }

    if (typeof body.audioEnabled === 'boolean') safePatch.audioEnabled = body.audioEnabled;
    if (typeof body.commandAudioEnabled === 'boolean') safePatch.commandAudioEnabled = body.commandAudioEnabled;
    if (typeof body.autoReplyEnabled === 'boolean') safePatch.autoReplyEnabled = body.autoReplyEnabled;
    if (typeof body.aiBrainEnabled === 'boolean') safePatch.aiBrainEnabled = body.aiBrainEnabled;
    if (typeof body.awayModeEnabled === 'boolean') safePatch.awayModeEnabled = body.awayModeEnabled;
    if (body.awayReplyMode === 'text' || body.awayReplyMode === 'voice' || body.awayReplyMode === 'both') {
      safePatch.awayReplyMode = body.awayReplyMode;
    }
    if (typeof body.awayMessage === 'string' && body.awayMessage.trim()) {
      safePatch.awayMessage = body.awayMessage.trim().slice(0, 220);
    }
    if (typeof body.aiConfidenceThreshold === 'number' && body.aiConfidenceThreshold >= 0.1 && body.aiConfidenceThreshold <= 1) {
      safePatch.aiConfidenceThreshold = Number(body.aiConfidenceThreshold.toFixed(2));
    }
    if (
      body.aiResponseMode === 'concise' ||
      body.aiResponseMode === 'balanced' ||
      body.aiResponseMode === 'detailed' ||
      body.aiResponseMode === 'bilingual' ||
      body.aiResponseMode === 'technical'
    ) {
      safePatch.aiResponseMode = body.aiResponseMode;
    }
    if (typeof body.aiMemoryTtlMinutes === 'number' && body.aiMemoryTtlMinutes >= 5 && body.aiMemoryTtlMinutes <= 1440) {
      safePatch.aiMemoryTtlMinutes = Math.round(body.aiMemoryTtlMinutes);
    }
    if (typeof body.unknownAutoReply === 'boolean') safePatch.unknownAutoReply = body.unknownAutoReply;
    if (typeof body.unknownWelcomeMessage === 'string' && body.unknownWelcomeMessage.trim()) {
      safePatch.unknownWelcomeMessage = body.unknownWelcomeMessage.trim().slice(0, 260);
    }
    if (typeof body.unknownDelayMs === 'number' && body.unknownDelayMs >= 400 && body.unknownDelayMs <= 5000) {
      safePatch.unknownDelayMs = Math.round(body.unknownDelayMs);
    }
    if (typeof body.autoTypingEnabled === 'boolean') safePatch.autoTypingEnabled = body.autoTypingEnabled;
    if (typeof body.autoReadEnabled === 'boolean') safePatch.autoReadEnabled = body.autoReadEnabled;
    if (typeof body.autoRecordEnabled === 'boolean') safePatch.autoRecordEnabled = body.autoRecordEnabled;
    if (typeof body.autoViewStatusEnabled === 'boolean') safePatch.autoViewStatusEnabled = body.autoViewStatusEnabled;
    if (typeof body.autoReactEnabled === 'boolean') safePatch.autoReactEnabled = body.autoReactEnabled;
    if (body.autoReactMode === 'fixed' || body.autoReactMode === 'random') safePatch.autoReactMode = body.autoReactMode;
    if (typeof body.autoReactEmoji === 'string' && body.autoReactEmoji.trim()) {
      safePatch.autoReactEmoji = body.autoReactEmoji.trim().slice(0, 8);
    }
    if (typeof body.statusReactEnabled === 'boolean') safePatch.statusReactEnabled = body.statusReactEnabled;
    if (typeof body.statusReactEmoji === 'string' && body.statusReactEmoji.trim()) {
      safePatch.statusReactEmoji = body.statusReactEmoji.trim().slice(0, 8);
    }
    if (typeof body.statusSaveEnabled === 'boolean') safePatch.statusSaveEnabled = body.statusSaveEnabled;
    if (typeof body.antiLinkEnabled === 'boolean') safePatch.antiLinkEnabled = body.antiLinkEnabled;
    if (typeof body.antiSpamEnabled === 'boolean') safePatch.antiSpamEnabled = body.antiSpamEnabled;
    if (typeof body.antiFloodEnabled === 'boolean') safePatch.antiFloodEnabled = body.antiFloodEnabled;
    if (typeof body.antiFloodLimit === 'number' && body.antiFloodLimit >= 4 && body.antiFloodLimit <= 30) {
      safePatch.antiFloodLimit = Math.round(body.antiFloodLimit);
    }
    if (typeof body.antiDeleteEnabled === 'boolean') safePatch.antiDeleteEnabled = body.antiDeleteEnabled;
    if (typeof body.antiDeleteSendToChat === 'boolean') safePatch.antiDeleteSendToChat = body.antiDeleteSendToChat;
    if (typeof body.antiDeleteRetentionDays === 'number' && body.antiDeleteRetentionDays >= 1 && body.antiDeleteRetentionDays <= 90) {
      safePatch.antiDeleteRetentionDays = Math.round(body.antiDeleteRetentionDays);
    }
    if (typeof body.antiCallEnabled === 'boolean') safePatch.antiCallEnabled = body.antiCallEnabled;
    if (typeof body.instantUpdateNotifyEnabled === 'boolean') {
      safePatch.instantUpdateNotifyEnabled = body.instantUpdateNotifyEnabled;
    }
    if (typeof body.welcomeEnabled === 'boolean') safePatch.welcomeEnabled = body.welcomeEnabled;
    if (typeof body.goodbyeEnabled === 'boolean') safePatch.goodbyeEnabled = body.goodbyeEnabled;
    if (typeof body.quietHoursEnabled === 'boolean') safePatch.quietHoursEnabled = body.quietHoursEnabled;
    if (typeof body.quietHoursStart === 'string' && /^\d{2}:\d{2}$/.test(body.quietHoursStart)) {
      safePatch.quietHoursStart = body.quietHoursStart;
    }
    if (typeof body.quietHoursEnd === 'string' && /^\d{2}:\d{2}$/.test(body.quietHoursEnd)) {
      safePatch.quietHoursEnd = body.quietHoursEnd;
    }
    if (body.activeRegion && (body.activeRegion === 'all' || MEDIA_REGIONS.some((r) => r.id === body.activeRegion))) {
      safePatch.activeRegion = body.activeRegion;
    }
    if (body.activeSeason && MEDIA_SEASONS.some((s) => s.id === body.activeSeason)) {
      safePatch.activeSeason = body.activeSeason;
    }
    if (
      body.activeAiProvider &&
      ['gemini', 'openai', 'deepseek', 'grok', 'meta', 'mistral', 'qwen', 'blackbox'].includes(body.activeAiProvider)
    ) {
      safePatch.activeAiProvider = body.activeAiProvider;
    }

    const updated = db.updateSettings(safePatch);
    const changedKeys = Object.keys(safePatch);
    db.addAuditLog({
      actor: req.dashboardAuth?.actor || 'admin',
      role: req.dashboardAuth?.role || 'admin',
      action: 'SETTINGS_PATCH',
      target: changedKeys.join(',') || 'none',
      detail: `Updated settings keys: ${changedKeys.join(', ') || 'none'}`,
    });
    if (changedKeys.length > 0) {
      void updateNotifier.notifyUpdate({
        category: 'Bot Configuration',
        title: `Settings updated (${changedKeys.slice(0, 4).join(', ')})`,
        summary: `Applied live configuration update across BWD-XMD (${changedKeys.length} flag${changedKeys.length > 1 ? 's' : ''}).`,
        actor: req.dashboardAuth?.actor || 'admin',
        source: 'settings',
      });
    }
    res.json({ settings: updated });
  });

  app.get('/api/logs', requireDashboardAuth('admin'), (_req, res) => {
    res.json({ logs: db.getLogs(120) });
  });

  return app;
}

async function startServer(): Promise<void> {
  const app = await createBwdXmdApp();
  void sessionManager.restoreRegisteredSessions();
  prewarmMenuMotionVideos(4);

  // Scheduled message & task dispatcher (checks every 30s)
  const taskInterval = setInterval(() => {
    const now = Date.now();
    const pending = db.getScheduledTasks().filter((t) => t.status === 'pending' && (t.runAt ?? t.triggerAt) <= now);
    for (const task of pending) {
      const destination = task.targetJid || task.chatJid;
      if (!destination) {
        db.updateScheduledTaskStatus(task.id, 'failed');
        continue;
      }
      void sessionManager
        .sendTextMessage(destination, task.message, task.sessionPhone)
        .then((sent) => {
          db.updateScheduledTaskStatus(task.id, sent ? 'sent' : 'failed');
          db.addLog({
            level: sent ? 'info' : 'warn',
            source: 'automation',
            phone: task.sessionPhone,
            message: `Scheduled task ${task.id} ${sent ? 'delivered' : 'skipped (no live socket)'}: ${task.message.slice(0, 60)}`,
          });
        })
        .catch(() => {
          db.updateScheduledTaskStatus(task.id, 'failed');
        });
    }
  }, 30_000);
  if (typeof taskInterval.unref === 'function') taskInterval.unref();

  process.on('unhandledRejection', (reason) => {
    db.addLog({
      level: 'warn',
      source: 'system',
      message: `Recovered unhandled rejection (24/7 guard): ${reason instanceof Error ? reason.message : String(reason)}`,
    });
  });

  process.on('uncaughtException', (err) => {
    db.addLog({
      level: 'error',
      source: 'system',
      message: `Recovered uncaught exception (24/7 guard): ${err.message}`,
    });
  });

  // Vite middleware in development, static dist in production
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    db.addLog({
      level: 'success',
      source: 'system',
      message: `${db.getSettings().botName} (Powered by ${db.getSettings().ownerName} & ${db.getSettings().secondaryAdminName}) online 24/7 on port ${PORT} (${commandRegistry.count} plugins).`,
    });
    console.log(`${db.getSettings().botName} running 24/7 at http://0.0.0.0:${PORT}`);

    const appUrl = process.env.APP_URL;
    if (appUrl && /^https?:\/\//i.test(appUrl) && !appUrl.includes('MY_APP_URL')) {
      const keepAliveTimer = setInterval(() => {
        fetch(`${appUrl.replace(/\/$/, '')}/api/health`).catch(() => {});
      }, 4 * 60 * 1000);
      if (typeof keepAliveTimer.unref === 'function') keepAliveTimer.unref();
    }
  });
}

// Start server when executed directly (allows QA tests to import createBwdXmdApp cleanly)
const isDirectRun =
  typeof process.argv[1] === 'string' &&
  (process.argv[1].endsWith('server.ts') || process.argv[1].endsWith('server.js'));

if (isDirectRun) {
  void startServer();
}
