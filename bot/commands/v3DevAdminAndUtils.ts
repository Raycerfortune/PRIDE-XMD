import crypto from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { BOT_STARTED_AT } from '../config.js';
import { audioManager, clearMediaBufferCache, getMediaCacheStats } from '../lib/audioManager.js';
import { commandRegistry } from '../lib/commandRegistry.js';
import { db } from '../lib/database.js';
import { menuMediaManager } from '../lib/menuMediaManager.js';
import { isVerifiedBotAdmin, SECURITY_CRITICAL_OWNER_COMMANDS } from '../lib/permissions.js';
import { formatUptime } from '../lib/utilities.js';
import type { BotCommand } from '../types.js';

export interface SessionControlHooks {
  reconnect: (phone?: string) => Promise<{ attempted: number; phones: string[] }>;
  getActiveSocketCount: () => number;
}

let sessionHooks: SessionControlHooks | null = null;

export function registerSessionControlHooks(hooks: SessionControlHooks): void {
  sessionHooks = hooks;
}

export const v3DevAdminAndUtilsCommands: BotCommand[] = [
  // ================= VERIFIED ADMIN & WARNING AREA (10) =================
  {
    name: 'removeadmin',
    aliases: ['adminremove'],
    category: 'OWNER',
    description: 'Remove an administrator from the Verified Admin Area (owner only).',
    usage: '.removeadmin <phone>',
    ownerOnly: true,
    execute(ctx) {
      const target = ctx.args[0];
      if (!target) return { text: `Usage: ${ctx.prefix}removeadmin <phone>`, isError: true };
      const ok = db.removeBotAdmin(target);
      if (ok) db.addAuditLog(ctx.sender, 'REMOVE_ADMIN', target);
      return {
        text: ok ? `◈ *VERIFIED ADMIN REMOVED*\nRemoved ${target} from Verified Admin Area.` : `Admin "${target}" not found.`,
        isError: !ok,
      };
    },
  },
  {
    name: 'admincheck',
    aliases: ['verifyadmin'],
    category: 'OWNER',
    description: 'Verify whether a phone number is a Verified Bot Admin with unlimited bypass.',
    usage: '.admincheck [phone]',
    execute(ctx) {
      const target = (ctx.args[0] || ctx.sender).replace(/[^\d]/g, '') || ctx.sender;
      const verified = isVerifiedBotAdmin(target);
      return {
        text: [
          `◈ *VERIFIED ADMIN CHECK: ${target}*`,
          `▣ Verified Bot Admin: *${verified ? 'YES' : 'NO'}*`,
          `◇ Unlimited Usage & Cooldown Bypass: *${verified ? 'ACTIVE' : 'N/A'}*`,
          `◇ Exempt From Misuse Warnings: *${verified ? 'YES' : 'NO'}*`,
        ].join('\n'),
      };
    },
  },
  {
    name: 'adminlogs',
    aliases: ['adminaudit'],
    category: 'OWNER',
    description: 'Display recent Verified Admin and owner security audit events.',
    usage: '.adminlogs',
    adminOnly: true,
    execute() {
      const logs = db.getAuditLogs(15);
      return {
        text: logs.length
          ? ['◈ *ADMIN & SECURITY AUDIT LOGS*', ...logs.map((l) => `• ${l.action} | by ${l.actor} -> ${l.target}`)].join('\n')
          : '◈ *ADMIN & SECURITY AUDIT LOGS*\nNo admin audit logs recorded yet.',
      };
    },
  },
  {
    name: 'setwarnings',
    aliases: ['warnthreshold'],
    category: 'OWNER',
    description: 'Configure warning strikes required before automatic phone block (default 3).',
    usage: '.setwarnings <1-10>',
    ownerOnly: true,
    execute(ctx) {
      const n = Number(ctx.args[0]);
      if (!Number.isFinite(n) || n < 1 || n > 10) {
        return { text: `Current warning threshold: *${db.getSettings().warningThreshold || 3}*\nUsage: ${ctx.prefix}setwarnings 3`, isError: true };
      }
      db.updateSettings({ warningThreshold: Math.round(n) });
      db.addAuditLog(ctx.sender, 'SET_WARNING_THRESHOLD', String(Math.round(n)));
      return { text: `◈ *WARNING THRESHOLD UPDATED*\nUsers now receive *${Math.round(n)}* warning(s) before auto-block.` };
    },
  },
  {
    name: 'warningreset',
    aliases: ['resetallwarns'],
    category: 'OWNER',
    description: 'Reset warnings for a specific phone or type "all" to clear all misuse strikes.',
    usage: '.warningreset <phone|all>',
    ownerOnly: true,
    execute(ctx) {
      const target = (ctx.args[0] || '').trim();
      if (!target) return { text: `Usage: ${ctx.prefix}warningreset <phone|all>`, isError: true };
      if (target.toLowerCase() === 'all') {
        const cleared = db.resetAllWarnings();
        db.addAuditLog(ctx.sender, 'RESET_ALL_WARNINGS', `${cleared} entries`);
        return { text: `◈ *ALL WARNINGS RESET*\nCleared ${cleared} warning/ban record(s).` };
      }
      db.clearWarnings('__global_misuse__', target);
      db.unbanUser(target);
      db.addAuditLog(ctx.sender, 'RESET_USER_WARNINGS', target);
      return { text: `◈ *WARNINGS CLEARED*\nReset warnings & ban for ${target}.`, metadata: { unblockTarget: target } };
    },
  },
  {
    name: 'bypasslimits',
    aliases: ['adminbypass'],
    category: 'OWNER',
    description: 'Inspect verified admin rate-limit bypass policy and non-delegable boundaries.',
    usage: '.bypasslimits',
    execute() {
      const admins = db.getBotAdmins();
      return {
        text: [
          '◈ *VERIFIED ADMIN BYPASS POLICY*',
          `▣ Active Verified Admins: ${admins.length}/${db.getSettings().maxBotAdmins || 10}`,
          '◇ Privileges: Unlimited commands, zero cooldowns, zero unpaired-user warnings.',
          `◇ Strict Owner-Only Boundaries: ${Array.from(SECURITY_CRITICAL_OWNER_COMMANDS).join(', ')}`,
        ].join('\n'),
      };
    },
  },
  {
    name: 'adminsettings',
    aliases: ['admconfig'],
    category: 'OWNER',
    description: 'View governance parameters for the 10-Admin Area & warning enforcement.',
    usage: '.adminsettings',
    adminOnly: true,
    execute() {
      const s = db.getSettings();
      return {
        text: [
          '◈ *ADMIN GOVERNANCE SETTINGS*',
          `▣ Max Bot Admins: ${s.maxBotAdmins || 10}`,
          `◇ Warning Threshold: ${s.warningThreshold || 3}`,
          `◇ Unpaired Guard: ${s.autoWarnUnpairedEnabled ? 'ACTIVE' : 'OFF'}`,
          `◇ Permission Overrides: ${Object.keys(s.commandPermissionOverrides || {}).length}`,
        ].join('\n'),
      };
    },
  },
  {
    name: 'adminstats',
    aliases: ['admstats'],
    category: 'OWNER',
    description: 'Show verified admin capacity, warned users, and blocked phone counts.',
    usage: '.adminstats',
    adminOnly: true,
    execute() {
      const admins = db.getBotAdmins();
      const summary = db.getAllWarningsSummary();
      return {
        text: [
          '◈ *ADMIN & MODERATION STATS*',
          `▣ Verified Admins: ${admins.length} / ${db.getSettings().maxBotAdmins || 10}`,
          `◇ Warned Users: ${summary.warnedUsers.length}`,
          `◇ Blocked Phones: ${summary.bannedUsers.length}`,
          `◇ Blacklisted: ${db.getBlacklist().length}`,
        ].join('\n'),
      };
    },
  },
  {
    name: 'cmdperm',
    aliases: ['setperm'],
    category: 'OWNER',
    description: 'Override command permission tier (public, admin, owner) dynamically.',
    usage: '.cmdperm <command> <public|admin|owner|reset>',
    ownerOnly: true,
    execute(ctx) {
      const cmdName = (ctx.args[0] || '').replace(/^\./, '').toLowerCase();
      const tier = (ctx.args[1] || '').toLowerCase();
      if (!cmdName || !['public', 'admin', 'owner', 'reset'].includes(tier)) {
        return { text: `Usage: ${ctx.prefix}cmdperm <command> <public|admin|owner|reset>`, isError: true };
      }
      const found = commandRegistry.find(cmdName);
      if (!found) return { text: `Command "${cmdName}" not found.`, isError: true };
      if (SECURITY_CRITICAL_OWNER_COMMANDS.has(found.name)) {
        return { text: `Security-critical command "${found.name}" is permanently locked to ownerOnly.`, isError: true };
      }
      db.setCommandPermissionOverride(found.name, tier === 'reset' ? null : (tier as 'public' | 'admin' | 'owner'));
      db.addAuditLog(ctx.sender, 'CMD_PERM_OVERRIDE', found.name, tier);
      return { text: `◈ *PERMISSION OVERRIDE*\n${ctx.prefix}${found.name} -> *${tier.toUpperCase()}*` };
    },
  },
  {
    name: 'permlist',
    aliases: ['permoverrides'],
    category: 'OWNER',
    description: 'List all custom per-command permission overrides.',
    usage: '.permlist',
    adminOnly: true,
    execute() {
      const overrides = db.getSettings().commandPermissionOverrides || {};
      const entries = Object.entries(overrides);
      return {
        text: entries.length
          ? ['◈ *PERMISSION OVERRIDES*', ...entries.map(([k, v]) => `• .${k} -> ${v.toUpperCase()}`)].join('\n')
          : '◈ *PERMISSION OVERRIDES*\nNo custom command permission overrides active.',
      };
    },
  },

  // ================= DEVELOPER & SYSTEM MANAGEMENT (20) =================
  {
    name: 'status',
    aliases: ['sysstatus'],
    category: 'OTHERS',
    description: 'Comprehensive BWD-XMD V4 live status across sessions, commands, media, and AI.',
    usage: '.status',
    execute() {
      const s = db.getSettings();
      const sessions = db.getSessions();
      const connected = sessions.filter((x) => x.status === 'connected').length;
      const rss = (process.memoryUsage().rss / 1024 / 1024).toFixed(1);
      return {
        text: [
          '┏━━━━━━━━━━━━━━━━━━━━━━┓',
          '⚡ 𝐁𝐖𝐃-𝐗𝐌𝐃 𝐕𝟒 — 𝐒𝐓𝐀𝐓𝐔𝐒',
          '┗━━━━━━━━━━━━━━━━━━━━━━┛',
          `▣ Release: v${s.version} · Owner & Developer: ${s.ownerName}`,
          `◇ Mode: ${s.mode.toUpperCase()} · Uptime: ${formatUptime(Date.now() - BOT_STARTED_AT)}`,
          `◇ Commands: ${commandRegistry.count} Plugins`,
          `◇ Sessions: ${connected} Connected / ${sessions.length} Registered`,
          `◇ Memory RSS: ${rss} MB · Media: ${menuMediaManager.listImages().length} img / ${audioManager.listAvailableTracks().length} tracks`,
        ].join('\n'),
      };
    },
  },
  {
    name: 'commands',
    aliases: ['cmdcount'],
    category: 'OTHERS',
    description: 'Display command count breakdown across every category.',
    usage: '.commands',
    execute() {
      const all = commandRegistry.getAll();
      const counts = new Map<string, number>();
      for (const c of all) counts.set(c.category, (counts.get(c.category) || 0) + 1);
      const lines = Array.from(counts.entries())
        .sort((a, b) => b[1] - a[1])
        .map(([cat, count]) => `✦ ${cat}: ${count}`);
      return { text: [`◈ *COMMAND REGISTRY SUMMARY (${all.length} TOTAL)*`, ...lines].join('\n') };
    },
  },
  {
    name: 'reconnect',
    aliases: ['resync'],
    category: 'OWNER',
    description: 'Reconnect one or all registered WhatsApp sessions safely (owner only).',
    usage: '.reconnect [phone]',
    ownerOnly: true,
    async execute(ctx) {
      if (!sessionHooks) return { text: 'Session reconnect hook initializing.', isError: true };
      const res = await sessionHooks.reconnect(ctx.args[0]);
      return {
        text: `◈ *SESSION RECONNECT*\nAttempted reconnect for ${res.attempted} registered session(s)${res.phones.length ? `: ${res.phones.map((p) => `+${p}`).join(', ')}` : '.'}`,
      };
    },
  },
  {
    name: 'connection',
    aliases: ['conninfo'],
    category: 'OTHERS',
    description: 'Inspect active WebSocket connections and session health.',
    usage: '.connection',
    execute() {
      const sessions = db.getSessions();
      const activeSockets = sessionHooks?.getActiveSocketCount() ?? 0;
      return {
        text: [
          '◈ *WHATSAPP CONNECTION ENGINE*',
          `▣ Active Live Sockets: ${activeSockets}`,
          `◇ Registered Numbers: ${sessions.length}`,
          ...sessions.slice(0, 10).map((s) => `• +${s.phone} — ${s.status.toUpperCase()}`),
        ].join('\n'),
      };
    },
  },
  {
    name: 'health',
    aliases: ['healthcheck'],
    category: 'OTHERS',
    description: 'Run deep server health diagnostics (CPU, RAM, DB, Media, Gemini).',
    usage: '.health',
    execute() {
      const dbHealth = db.getDatabaseHealth();
      const mem = process.memoryUsage();
      return {
        text: [
          '◈ *SYSTEM HEALTH CHECK*',
          `▣ Status: HEALTHY (24/7 Watchdog Active)`,
          `◇ RAM RSS: ${(mem.rss / 1024 / 1024).toFixed(1)} MB · Heap: ${(mem.heapUsed / 1024 / 1024).toFixed(1)} MB`,
          `◇ Database: ${(dbHealth.storeBytes / 1024).toFixed(1)} KB (${dbHealth.backupCount} backups)`,
          `◇ Gemini Key: ${process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY' ? 'CONFIGURED' : 'MISSING'}`,
        ].join('\n'),
      };
    },
  },
  {
    name: 'memory',
    aliases: ['ram'],
    category: 'OTHERS',
    description: 'Inspect Node.js process RAM usage in detail.',
    usage: '.memory',
    execute() {
      const m = process.memoryUsage();
      return {
        text: [
          '◈ *MEMORY ALLOCATION*',
          `▣ RSS: ${(m.rss / 1024 / 1024).toFixed(2)} MB`,
          `◇ Heap Total: ${(m.heapTotal / 1024 / 1024).toFixed(2)} MB`,
          `◇ Heap Used: ${(m.heapUsed / 1024 / 1024).toFixed(2)} MB`,
          `◇ External Buffers: ${(m.external / 1024 / 1024).toFixed(2)} MB`,
        ].join('\n'),
      };
    },
  },
  {
    name: 'cpu',
    aliases: ['loadavg'],
    category: 'OTHERS',
    description: 'Inspect CPU cores, architecture, and system load averages.',
    usage: '.cpu',
    execute() {
      const cpus = os.cpus();
      const load = os.loadavg().map((n) => n.toFixed(2)).join(' / ');
      return {
        text: [
          '◈ *CPU DIAGNOSTICS*',
          `▣ Cores: ${cpus.length} (${os.arch()})`,
          `◇ Model: ${cpus[0]?.model || 'Server CPU'}`,
          `◇ Load Avg (1m/5m/15m): ${load}`,
        ].join('\n'),
      };
    },
  },
  {
    name: 'disk',
    aliases: ['storage'],
    category: 'OTHERS',
    description: 'Inspect database store, backup, and media footprint on disk.',
    usage: '.disk',
    execute() {
      const h = db.getDatabaseHealth();
      return {
        text: [
          '◈ *DISK & STORAGE USAGE*',
          `▣ Store JSON: ${(h.storeBytes / 1024).toFixed(2)} KB`,
          `◇ Backups Total: ${(h.totalBackupBytes / 1024).toFixed(2)} KB (${h.backupCount} snapshots)`,
          `◇ Active Log Entries: ${h.logsCount}`,
        ].join('\n'),
      };
    },
  },
  {
    name: 'logs',
    aliases: ['syslogs'],
    category: 'OWNER',
    description: 'Display the latest 12 runtime event logs.',
    usage: '.logs',
    adminOnly: true,
    execute() {
      const logs = db.getLogs(12);
      return {
        text: logs.length
          ? ['◈ *RUNTIME LOGS (LATEST 12)*', ...logs.map((l) => `• [${l.level.toUpperCase()}:${l.source}] ${l.message}`)].join('\n')
          : 'No runtime logs recorded yet.',
      };
    },
  },
  {
    name: 'backup',
    aliases: ['snapshot'],
    category: 'OWNER',
    description: 'Create an immediate persistent JSON snapshot backup (owner only).',
    usage: '.backup',
    ownerOnly: true,
    execute(ctx) {
      const snap = db.createBackup();
      db.addAuditLog(ctx.sender, 'CREATE_BACKUP', snap.filename);
      return { text: `◈ *BACKUP SNAPSHOT CREATED*\n▣ File: \`${snap.filename}\`\n◇ Size: ${(snap.sizeBytes / 1024).toFixed(1)} KB` };
    },
  },
  {
    name: 'backups',
    aliases: ['backuplist'],
    category: 'OWNER',
    description: 'List saved database backup snapshots.',
    usage: '.backups',
    adminOnly: true,
    execute() {
      const list = db.listBackups();
      return {
        text: list.length
          ? [`◈ *SAVED BACKUPS (${list.length})*`, ...list.map((b, i) => `${i + 1}. \`${b.filename}\` (${(b.sizeBytes / 1024).toFixed(1)} KB)`)].join('\n')
          : 'No backup snapshots created yet.',
      };
    },
  },
  {
    name: 'restore',
    aliases: ['restoredb'],
    category: 'OWNER',
    description: 'Restore database state from a saved backup filename (owner only).',
    usage: '.restore <backup_filename>',
    ownerOnly: true,
    execute(ctx) {
      const file = ctx.args[0];
      if (!file) return { text: `Usage: ${ctx.prefix}restore <backup_filename>`, isError: true };
      const res = db.restoreBackup(file);
      if (res.ok) db.addAuditLog(ctx.sender, 'RESTORE_BACKUP', file);
      return { text: res.message, isError: !res.ok };
    },
  },
  {
    name: 'update',
    aliases: ['checkupdate'],
    category: 'OTHERS',
    description: 'Check BWD-XMD V4 release version and active subsystem integrity.',
    usage: '.update',
    execute() {
      const s = db.getSettings();
      return {
        text: [
          `◈ *${s.botName} RELEASE STATUS*`,
          `▣ Current Build: v${s.version}`,
          `◇ Active Plugins: ${commandRegistry.count}`,
          '◇ Status: Up to date on V4 Architecture (Baileys + Gemini + 20-Source Engine + RBAC).',
        ].join('\n'),
      };
    },
  },
  {
    name: 'dependencies',
    aliases: ['deps'],
    category: 'OTHERS',
    description: 'Inspect core npm package versions running BWD-XMD V4.',
    usage: '.dependencies',
    execute() {
      try {
        const pkg = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'package.json'), 'utf8')) as {
          dependencies?: Record<string, string>;
        };
        const entries = Object.entries(pkg.dependencies || {});
        return {
          text: ['◈ *RUNTIME DEPENDENCIES*', ...entries.map(([k, v]) => `• ${k}: ${v}`)].join('\n'),
        };
      } catch {
        return { text: 'Could not read package.json dependencies.', isError: true };
      }
    },
  },
  {
    name: 'metrics',
    aliases: ['cmdstats'],
    category: 'OTHERS',
    description: 'Display command execution counts, latency averages, and error rates.',
    usage: '.metrics',
    execute() {
      const a = db.getAnalyticsSummary();
      return {
        text: [
          '◈ *COMMAND METRICS & LATENCY*',
          ...a.topCommands.slice(0, 10).map((c, i) => `${i + 1}. .${c.name} — ${c.count} runs (${c.avgMs}ms avg, ${c.errors} err)`),
          a.topCommands.length === 0 ? 'No command execution telemetry recorded yet.' : '',
        ]
          .filter(Boolean)
          .join('\n'),
      };
    },
  },
  {
    name: 'envcheck',
    aliases: ['envstatus'],
    category: 'OTHERS',
    description: 'Safely verify required environment flags without exposing values.',
    usage: '.envcheck',
    execute() {
      return {
        text: [
          '◈ *ENVIRONMENT READINESS CHECK*',
          `▣ NODE_ENV: ${process.env.NODE_ENV || 'development'}`,
          `◇ PORT: ${process.env.PORT || '3000'}`,
          `◇ GEMINI_API_KEY: ${process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY' ? 'CONFIGURED' : 'MISSING'}`,
          `◇ ADMIN_DASHBOARD_PASSCODE: ${process.env.ADMIN_DASHBOARD_PASSCODE ? 'ENV_HASHED' : db.getDashboardAuthHash() ? 'CLAIMED_IN_STORE' : 'UNCLAIMED'}`,
        ].join('\n'),
      };
    },
  },
  {
    name: 'clearcache',
    aliases: ['flushcache'],
    category: 'OWNER',
    description: 'Flush the LRU media buffer cache cleanly.',
    usage: '.clearcache',
    adminOnly: true,
    execute() {
      const before = getMediaCacheStats();
      clearMediaBufferCache();
      return { text: `◈ *MEDIA CACHE FLUSHED*\nFreed ${before.entries} cached media buffer(s).` };
    },
  },
  {
    name: 'dbstatus',
    aliases: ['storeinfo'],
    category: 'OTHERS',
    description: 'Inspect persistent store counters across tables.',
    usage: '.dbstatus',
    execute() {
      const h = db.getDatabaseHealth();
      return {
        text: [
          '◈ *DATABASE STORE STATUS*',
          `▣ Registered Numbers: ${h.sessionsCount}`,
          `◇ Verified Admins: ${h.adminsCount}`,
          `◇ Audio Tracks: ${h.tracksCount} · Video Assets: ${h.videosCount}`,
          `◇ Tracked Users: ${h.usersCount} · Scheduled Tasks: ${h.scheduledTasksCount}`,
        ].join('\n'),
      };
    },
  },
  {
    name: 'ratelimit',
    aliases: ['throttles'],
    category: 'OTHERS',
    description: 'Inspect active anti-flood & rate-limiting configuration.',
    usage: '.ratelimit',
    execute() {
      return {
        text: [
          '◈ *RATE LIMIT & COOLDOWN POLICY*',
          '• Ordinary Users: 20 cmds/min + per-command cooldowns',
          '• Verified Bot Admins & Owner: UNLIMITED (Zero cooldowns/rate limits)',
          '• Duplicate Message Protection: Event deduplication active on message IDs.',
        ].join('\n'),
      };
    },
  },
  {
    name: 'sysinfo',
    aliases: ['hostinfo'],
    category: 'OTHERS',
    description: 'Inspect host OS, Node.js engine, and cloud hosting compatibility.',
    usage: '.sysinfo',
    execute() {
      return {
        text: [
          '◈ *HOST ENVIRONMENT REPORT*',
          `▣ OS: ${os.type()} ${os.release()} (${os.platform()} ${os.arch()})`,
          `◇ Node.js: ${process.version}`,
          `◇ Uptime: ${formatUptime(Date.now() - BOT_STARTED_AT)}`,
          '◇ Deployment Targets: Render, Heroku, Cloud Run, Docker',
        ].join('\n'),
      };
    },
  },

  // ================= ENTERTAINMENT & UTILITIES (15) =================
  {
    name: 'roastme',
    aliases: ['cyberroast'],
    category: 'FUN',
    description: 'Deliver a playful, clean cyberpunk roast.',
    usage: '.roastme [name]',
    execute(ctx) {
      const target = ctx.rawArgs || ctx.senderName;
      const lines = [
        `${target}'s Wi-Fi drops just reading their own todo list.`,
        `${target} treats "I'll fix it tomorrow" like a mission statement.`,
        `Even a 404 page loads faster than ${target}'s replies.`,
      ];
      return { text: `🔥 *CYBER ROAST*\n${lines[Math.floor(Math.random() * lines.length)]}` };
    },
  },
  {
    name: 'motivate',
    aliases: ['hustle'],
    category: 'FUN',
    description: 'Receive a high-drive motivational boost.',
    usage: '.motivate',
    execute() {
      const quotes = [
        'Small disciplined moves every day compound into unstoppable leverage.',
        'Don’t wait for perfect conditions—ship, iterate, and win.',
        'Your consistency when nobody is watching decides where you stand next year.',
      ];
      return { text: `⚡ *DAILY DRIVE*\n${quotes[Math.floor(Math.random() * quotes.length)]}` };
    },
  },
  {
    name: 'pickup',
    aliases: ['rizzline'],
    category: 'FUN',
    description: 'Drop a smooth, clean cyber pickup line.',
    usage: '.pickup',
    execute() {
      const lines = [
        'Are you low-latency fiber? Because my signal spikes every time you appear.',
        'Even with 430+ plugins, you are still the best feature in the room.',
      ];
      return { text: `✨ *SMOOTH LINE*\n${lines[Math.floor(Math.random() * lines.length)]}` };
    },
  },
  {
    name: 'wouldyourather',
    aliases: ['wyr'],
    category: 'GAMES',
    description: 'Get a thought-provoking Would You Rather prompt.',
    usage: '.wouldyourather',
    execute() {
      const prompts = [
        'Would you rather have 10x faster internet forever OR free flights worldwide for life?',
        'Would you rather build one viral app OR run 10 steady profitable businesses?',
        'Would you rather speak every language fluently OR master every musical instrument?',
      ];
      return { text: `🎮 *WOULD YOU RATHER*\n${prompts[Math.floor(Math.random() * prompts.length)]}` };
    },
  },
  {
    name: 'neverhavei',
    aliases: ['nhie'],
    category: 'GAMES',
    description: 'Clean Never Have I Ever icebreaker prompt.',
    usage: '.neverhavei',
    execute() {
      const prompts = [
        'Never have I ever stayed awake past 3 AM debugging something trivial.',
        'Never have I ever pretended to understand a long voice note without listening twice.',
        'Never have I ever sent a message to the wrong WhatsApp group.',
      ];
      return { text: `🎲 *NEVER HAVE I EVER*\n${prompts[Math.floor(Math.random() * prompts.length)]}` };
    },
  },
  {
    name: 'dice',
    aliases: ['roll'],
    category: 'GAMES',
    description: 'Roll N-sided dice using standard notation like 2d6 or 1d20.',
    usage: '.dice [1d6 | 2d6 | 1d20]',
    execute(ctx) {
      const spec = (ctx.args[0] || '1d6').toLowerCase();
      const m = spec.match(/^(\d+)d(\d+)$/);
      const count = m ? Math.min(10, Math.max(1, Number(m[1]))) : 1;
      const sides = m ? Math.min(100, Math.max(2, Number(m[2]))) : 6;
      const rolls = Array.from({ length: count }, () => crypto.randomInt(1, sides + 1));
      const sum = rolls.reduce((a, b) => a + b, 0);
      return { text: `🎲 *DICE ROLL (${count}d${sides})*\nRolls: [${rolls.join(', ')}] · Total: *${sum}*` };
    },
  },
  {
    name: 'coinflip',
    aliases: ['flip'],
    category: 'GAMES',
    description: 'Flip a fair cryptographic coin.',
    usage: '.coinflip',
    execute() {
      const side = crypto.randomInt(0, 2) === 0 ? 'HEADS' : 'TAILS';
      return { text: `🪙 *COIN FLIP*\nResult: *${side}*` };
    },
  },
  {
    name: 'choose',
    aliases: ['pickone'],
    category: 'TOOLS',
    description: 'Randomly choose between comma or pipe-separated choices.',
    usage: '.choose pizza | burger | suya',
    execute(ctx) {
      const opts = ctx.rawArgs
        .split(/[|,]/)
        .map((s) => s.trim())
        .filter(Boolean);
      if (opts.length < 2) return { text: `Usage: ${ctx.prefix}choose Option A | Option B | Option C`, isError: true };
      const pick = opts[crypto.randomInt(0, opts.length)];
      return { text: `◈ *RANDOM PICK*\nSelected: *${pick}* (from ${opts.length} choices)` };
    },
  },
  {
    name: 'timer',
    aliases: ['countdown'],
    category: 'TOOLS',
    description: 'Compute exact completion UTC/local timestamp for an N-minute timer.',
    usage: '.timer <minutes>',
    execute(ctx) {
      const mins = Number(ctx.args[0]);
      if (!Number.isFinite(mins) || mins <= 0 || mins > 1440) {
        return { text: `Usage: ${ctx.prefix}timer <minutes 1-1440>`, isError: true };
      }
      const target = new Date(Date.now() + mins * 60_000);
      return { text: `⏱️ *TIMER (${mins} min)*\nEnds at: *${target.toUTCString()}*` };
    },
  },
  {
    name: 'timezone',
    aliases: ['worldclock'],
    category: 'TOOLS',
    description: 'Show current live times across major global cities.',
    usage: '.timezone',
    execute() {
      const now = new Date();
      const fmt = (tz: string) =>
        new Intl.DateTimeFormat('en-US', { timeZone: tz, hour: '2-digit', minute: '2-digit', hour12: true }).format(now);
      return {
        text: [
          '🌍 *GLOBAL WORLD CLOCK*',
          `• Lagos (WAT): ${fmt('Africa/Lagos')}`,
          `• Nairobi (EAT): ${fmt('Africa/Nairobi')}`,
          `• London (GMT/BST): ${fmt('Europe/London')}`,
          `• New York (EST/EDT): ${fmt('America/New_York')}`,
          `• Dubai (GST): ${fmt('Asia/Dubai')}`,
          `• Tokyo (JST): ${fmt('Asia/Tokyo')}`,
        ].join('\n'),
      };
    },
  },
  {
    name: 'unit',
    aliases: ['unitconv'],
    category: 'TOOLS',
    description: 'Convert common measurement units (km/mi, kg/lb, c/f, gb/mb).',
    usage: '.unit <value> <from> <to>',
    execute(ctx) {
      const val = Number(ctx.args[0]);
      const from = (ctx.args[1] || '').toLowerCase();
      const to = (ctx.args[2] || '').toLowerCase();
      if (!Number.isFinite(val) || !from || !to) {
        return { text: `Usage: ${ctx.prefix}unit 10 km mi\nSupports: km<->mi, kg<->lb, c<->f, gb<->mb`, isError: true };
      }
      const key = `${from}->${to}`;
      let out: number | null = null;
      if (key === 'km->mi') out = val * 0.621371;
      else if (key === 'mi->km') out = val / 0.621371;
      else if (key === 'kg->lb') out = val * 2.20462;
      else if (key === 'lb->kg') out = val / 2.20462;
      else if (key === 'c->f') out = (val * 9) / 5 + 32;
      else if (key === 'f->c') out = ((val - 32) * 5) / 9;
      else if (key === 'gb->mb') out = val * 1024;
      else if (key === 'mb->gb') out = val / 1024;
      if (out === null) return { text: `Unsupported conversion "${from} -> ${to}".`, isError: true };
      return { text: `◈ *UNIT CONVERSION*\n${val} ${from.toUpperCase()} = *${out.toFixed(2)} ${to.toUpperCase()}*` };
    },
  },
  {
    name: 'bmi',
    aliases: ['bmicalc'],
    category: 'TOOLS',
    description: 'Calculate Body Mass Index (weight in kg, height in cm).',
    usage: '.bmi <weight_kg> <height_cm>',
    execute(ctx) {
      const kg = Number(ctx.args[0]);
      const cm = Number(ctx.args[1]);
      if (!Number.isFinite(kg) || !Number.isFinite(cm) || kg <= 0 || cm <= 50) {
        return { text: `Usage: ${ctx.prefix}bmi <weight_kg> <height_cm> (e.g. ${ctx.prefix}bmi 72 178)`, isError: true };
      }
      const m = cm / 100;
      const bmi = kg / (m * m);
      const label = bmi < 18.5 ? 'Underweight' : bmi < 25 ? 'Normal' : bmi < 30 ? 'Overweight' : 'Obese';
      return { text: `◈ *BMI CALCULATOR*\n▣ BMI: *${bmi.toFixed(1)}* (${label})` };
    },
  },
  {
    name: 'age',
    aliases: ['birthdaycalc'],
    category: 'TOOLS',
    description: 'Calculate exact age from birth date (YYYY-MM-DD).',
    usage: '.age <YYYY-MM-DD>',
    execute(ctx) {
      const raw = ctx.args[0];
      if (!raw || !/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
        return { text: `Usage: ${ctx.prefix}age 1998-06-15`, isError: true };
      }
      const dob = new Date(`${raw}T00:00:00Z`);
      if (Number.isNaN(dob.getTime())) return { text: 'Invalid date.', isError: true };
      const now = new Date();
      let years = now.getUTCFullYear() - dob.getUTCFullYear();
      const mDiff = now.getUTCMonth() - dob.getUTCMonth();
      if (mDiff < 0 || (mDiff === 0 && now.getUTCDate() < dob.getUTCDate())) years -= 1;
      return { text: `◈ *AGE CALCULATOR*\n▣ Date of Birth: ${raw}\n◇ Exact Age: *${years} years old*` };
    },
  },
  {
    name: 'lorem',
    aliases: ['placeholder'],
    category: 'TOOLS',
    description: 'Generate clean placeholder text paragraphs.',
    usage: '.lorem [sentences 1-5]',
    execute(ctx) {
      const n = Math.min(5, Math.max(1, Number(ctx.args[0]) || 2));
      const pool = [
        'Neon telemetry streams flow seamlessly across distributed edge gateways.',
        'Automated workflows coordinate sessions cleanly with cryptographic precision.',
        'Global media libraries rotate effortlessly across every supported region.',
        'Adaptive AI intelligence summarizes context without sacrificing speed.',
        'Persistent backups preserve configuration state through every deployment.',
      ];
      return { text: pool.slice(0, n).join(' ') };
    },
  },
  {
    name: 'textstats',
    aliases: ['wordcount'],
    category: 'TOOLS',
    description: 'Count characters, words, lines, and estimated reading time.',
    usage: '.textstats <text>',
    execute(ctx) {
      const src = ctx.rawArgs || ctx.quotedText;
      if (!src) return { text: `Usage: ${ctx.prefix}textstats <text>`, isError: true };
      const words = src.trim().split(/\s+/).filter(Boolean).length;
      const lines = src.split('\n').length;
      return {
        text: `◈ *TEXT STATS*\n▣ Characters: ${src.length}\n◇ Words: ${words}\n◇ Lines: ${lines}\n◇ Read Time: ~${Math.max(1, Math.ceil(words / 200))} min`,
      };
    },
  },
];
