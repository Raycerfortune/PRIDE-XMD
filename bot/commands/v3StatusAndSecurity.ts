import crypto from 'crypto';
import { generateAiResponse } from '../lib/aiProvider.js';
import { audioManager } from '../lib/audioManager.js';
import { db } from '../lib/database.js';
import type { BotCommand } from '../types.js';

function isPrivateOrReservedIp(host: string): boolean {
  if (
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '::1' ||
    host === '0.0.0.0' ||
    host.endsWith('.local') ||
    host.startsWith('10.') ||
    host.startsWith('192.168.') ||
    host.startsWith('169.254.') ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(host)
  ) {
    return true;
  }
  return false;
}

export const v3StatusAndSecurityCommands: BotCommand[] = [
  // ================= STATUS MANAGEMENT (15) =================
  {
    name: 'autoviewstatus',
    aliases: ['viewstatus'],
    category: 'STATUS',
    description: 'Toggle automatic viewing of visible WhatsApp statuses.',
    usage: '.autoviewstatus <on|off|status>',
    ownerOnly: true,
    execute(ctx) {
      const sub = (ctx.args[0] || 'status').toLowerCase();
      if (sub === 'status') {
        return { text: `◈ *AUTO VIEW STATUS*\nEnabled: *${db.getSettings().autoViewStatusEnabled ? 'ON' : 'OFF'}*` };
      }
      const next = sub === 'on' ? true : sub === 'off' ? false : !db.getSettings().autoViewStatusEnabled;
      db.updateSettings({ autoViewStatusEnabled: next });
      return { text: `◈ *AUTO VIEW STATUS*\nUpdated to *${next ? 'ON' : 'OFF'}*.` };
    },
  },
  {
    name: 'autoreactstatus',
    aliases: ['statusheart'],
    category: 'STATUS',
    description: 'Toggle automatic status reactions and customize emoji.',
    usage: '.autoreactstatus <on|off|emoji>',
    ownerOnly: true,
    execute(ctx) {
      const arg = ctx.args[0];
      if (!arg) {
        const s = db.getSettings();
        return { text: `◈ *AUTO REACT STATUS*\nStatus: *${s.statusReactEnabled ? 'ON' : 'OFF'}* (${s.statusReactEmoji})` };
      }
      if (arg.toLowerCase() === 'on' || arg.toLowerCase() === 'off') {
        const next = arg.toLowerCase() === 'on';
        db.updateSettings({ statusReactEnabled: next });
        return { text: `◈ *AUTO REACT STATUS*\nSet to *${next ? 'ON' : 'OFF'}*.` };
      }
      db.updateSettings({ statusReactEnabled: true, statusReactEmoji: arg.slice(0, 8) });
      return { text: `◈ *AUTO REACT STATUS*\nEmoji set to ${arg.slice(0, 8)} (enabled).` };
    },
  },
  {
    name: 'statusinfo',
    aliases: ['statuspolicy'],
    category: 'STATUS',
    description: 'View current WhatsApp status handling settings and privacy guarantees.',
    usage: '.statusinfo',
    execute() {
      const s = db.getSettings();
      return {
        text: [
          '◈ *STATUS MANAGEMENT INFO*',
          `▣ Auto-View: ${s.autoViewStatusEnabled ? 'ON' : 'OFF'}`,
          `◇ Auto-React: ${s.statusReactEnabled ? `ON (${s.statusReactEmoji})` : 'OFF'}`,
          `◇ Privacy Log: ${s.statusSaveEnabled ? 'ON' : 'OFF'}`,
          '◇ Privacy Rule: Only logs publicly visible status notices; never steals encrypted/view-once media.',
        ].join('\n'),
      };
    },
  },
  {
    name: 'statuslogs',
    aliases: ['statushistory'],
    category: 'STATUS',
    description: 'Show recent visible status activity notices.',
    usage: '.statuslogs',
    adminOnly: true,
    execute() {
      const logs = db.getLogs(60).filter((l) => l.message.toLowerCase().includes('status')).slice(0, 10);
      return {
        text: logs.length
          ? ['◈ *RECENT STATUS LOGS*', ...logs.map((l) => `• ${l.message}`)].join('\n')
          : '◈ *RECENT STATUS LOGS*\nNo status events logged recently.',
      };
    },
  },
  {
    name: 'statuscaption',
    aliases: ['scaption'],
    category: 'STATUS',
    description: 'Generate a fresh WhatsApp status caption using Gemini AI.',
    usage: '.statuscaption <mood or topic>',
    async execute(ctx) {
      const topic = ctx.rawArgs || 'hustle, technology, confidence';
      const res = await generateAiResponse({
        prompt: `Write 3 short, stylish WhatsApp status captions (1-2 lines max) about: ${topic}`,
        fast: true,
      });
      return { text: `◈ *WHATSAPP STATUS CAPTIONS*\n\n${res.text}` };
    },
  },
  {
    name: 'statusquote',
    aliases: ['squote'],
    category: 'STATUS',
    description: 'Pick a crisp motivational quote formatted for WhatsApp status.',
    usage: '.statusquote',
    execute() {
      const quotes = [
        'Silence the noise. Upgrade the system.',
        'Consistency beats intensity every single week.',
        'Build assets that work cleanly around the clock.',
        'Stay sharp, stay humble, stay lethal in execution.',
      ];
      const q = quotes[Math.floor(Math.random() * quotes.length)];
      return { text: `✦ *STATUS QUOTE*\n"${q}"` };
    },
  },
  {
    name: 'statusmusic',
    aliases: ['statusbeat'],
    category: 'STATUS',
    description: 'Pick a short regional/cyber clip ready for status stories.',
    usage: '.statusmusic [region]',
    execute(ctx) {
      const track = audioManager.pickNextTrack(ctx.args[0] || 'african');
      if (!track) return { text: 'No tracks available.', isError: true };
      return {
        text: `◈ *STATUS AUDIO CLIP*\n🎵 ${track.title} (${(track.region || 'cyber').toUpperCase()})`,
        audioTrack: track,
        audioMime: audioManager.getTrackMime(track),
      };
    },
  },
  {
    name: 'statusbanner',
    aliases: ['statuscard'],
    category: 'STATUS',
    description: 'Generate a vertical 9:16 WhatsApp Status graphic card.',
    usage: '.statusbanner <headline>',
    execute(ctx) {
      const text = (ctx.rawArgs || 'BUSH BOT V3 ONLINE').slice(0, 32);
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="540" height="960" viewBox="0 0 540 960">
        <rect width="540" height="960" fill="#050510"/>
        <rect x="28" y="28" width="484" height="904" rx="28" fill="#080B20" stroke="#00E5FF" stroke-width="4"/>
        <text x="270" y="120" text-anchor="middle" font-family="monospace" font-size="18" fill="#39FF14">WHATSAPP STATUS EDITION</text>
        <text x="270" y="470" text-anchor="middle" font-family="sans-serif" font-size="38" font-weight="bold" fill="#FFFFFF">${text.replace(/[<>&]/g, '')}</text>
        <text x="270" y="880" text-anchor="middle" font-family="monospace" font-size="14" fill="#A020F0">BUSH BOT V3 · GEORGE BUSH</text>
      </svg>`;
      return { text: '◈ *9:16 STATUS BANNER RENDERED*', imageSvg: svg };
    },
  },
  {
    name: 'statusemoji',
    aliases: ['setstatusemoji'],
    category: 'STATUS',
    description: 'Set the reaction emoji used for WhatsApp statuses.',
    usage: '.statusemoji <emoji>',
    ownerOnly: true,
    execute(ctx) {
      const emoji = ctx.args[0];
      if (!emoji) return { text: `Usage: ${ctx.prefix}statusemoji 🔥`, isError: true };
      db.updateSettings({ statusReactEmoji: emoji.slice(0, 8) });
      return { text: `◈ *STATUS EMOJI UPDATED*\nSet to ${emoji.slice(0, 8)}` };
    },
  },
  {
    name: 'statusprivacy',
    aliases: ['statusrules'],
    category: 'STATUS',
    description: 'Explain WhatsApp status & view-once privacy boundaries.',
    usage: '.statusprivacy',
    execute() {
      return {
        text: [
          '◈ *STATUS & VIEW-ONCE PRIVACY*',
          '• BUSH BOT V3 only interacts with statuses visible to your linked account.',
          '• View-once media protections are never bypassed or decrypted covertly.',
        ].join('\n'),
      };
    },
  },
  {
    name: 'statuspoll',
    aliases: ['spoll'],
    category: 'STATUS',
    description: 'Generate fun interactive poll ideas for your status followers.',
    usage: '.statuspoll [topic]',
    execute(ctx) {
      const topic = ctx.rawArgs || 'Weekend Plans';
      return {
        text: [
          `◈ *STATUS POLL IDEAS (${topic})*`,
          '1. Morning Grind ☀️ vs Night Owl 🌙?',
          '2. Afrobeats 🔥 vs Hip-Hop ⚡?',
          '3. Build Mode 💻 vs Chill Mode 🎧?',
        ].join('\n'),
      };
    },
  },
  {
    name: 'statuscountdown',
    aliases: ['scountdown'],
    category: 'STATUS',
    description: 'Format a countdown announcement text for your status.',
    usage: '.statuscountdown <event> | <days_or_time>',
    execute(ctx) {
      const [ev, time] = (ctx.rawArgs || 'Big Launch | 3 Days Left').split('|').map((s) => s.trim());
      return {
        text: `⏳ *COUNTDOWN STATUS*\n┏━━━━━━━━━━━━━━━━━━┓\n⚡ ${ev.toUpperCase()}\n🕒 ${time || 'COMING SOON'}\n┗━━━━━━━━━━━━━━━━━━┛`,
      };
    },
  },
  {
    name: 'statusbio',
    aliases: ['aboutbio'],
    category: 'STATUS',
    description: 'Craft clean WhatsApp About bio lines.',
    usage: '.statusbio <vibe or profession>',
    async execute(ctx) {
      const prompt = ctx.rawArgs || 'Tech Entrepreneur & Music Lover';
      const res = await generateAiResponse({
        prompt: `Write 4 short WhatsApp "About" bio lines (max 80 chars each) for: ${prompt}`,
        fast: true,
      });
      return { text: `◈ *WHATSAPP BIO IDEAS*\n\n${res.text}` };
    },
  },
  {
    name: 'statusschedule',
    aliases: ['remindstatus'],
    category: 'STATUS',
    description: 'Schedule a reminder to post an upcoming WhatsApp status.',
    usage: '.statusschedule <minutes> <caption idea>',
    adminOnly: true,
    execute(ctx) {
      const mins = Number(ctx.args[0]);
      const caption = ctx.args.slice(1).join(' ');
      if (!Number.isFinite(mins) || mins < 1 || !caption) {
        return { text: `Usage: ${ctx.prefix}statusschedule <minutes> <status text>`, isError: true };
      }
      db.addScheduledTask({
        targetJid: ctx.chatJid,
        message: `📲 *STATUS POST REMINDER:* ${caption}`,
        runAt: Date.now() + Math.round(mins) * 60_000,
        createdBy: ctx.sender,
      });
      return { text: `◈ *STATUS REMINDER SAVED*\nReminder scheduled in ${Math.round(mins)} min(s).` };
    },
  },
  {
    name: 'statustips',
    aliases: ['statusguide'],
    category: 'STATUS',
    description: 'Quick guide for high-engagement WhatsApp status updates.',
    usage: '.statustips',
    execute() {
      return {
        text: [
          '◈ *STATUS ENGAGEMENT GUIDE*',
          '1. Keep text status updates concise (under 2 lines).',
          '2. Pair music reels with clear 9:16 visuals.',
          '3. Use questions & polls to spark replies.',
        ].join('\n'),
      };
    },
  },

  // ================= SECURITY & PRIVACY (20) =================
  {
    name: 'callblock',
    aliases: ['rejectcalls'],
    category: 'SECURITY',
    description: 'Toggle automatic rejection of WhatsApp calls + view cellular call limitations.',
    usage: '.callblock <on|off|status>',
    ownerOnly: true,
    execute(ctx) {
      const sub = (ctx.args[0] || 'status').toLowerCase();
      if (sub === 'status') {
        return {
          text: [
            `◈ *WHATSAPP CALL GUARD*`,
            `▣ Anti-Call Rejection: *${db.getSettings().antiCallEnabled ? 'ON' : 'OFF'}*`,
            '◇ Scope: Automatically rejects incoming WhatsApp VoIP/video calls via Baileys (`sock.rejectCall`).',
            '◇ Platform Limit: Carrier/OS cellular phone calls outside WhatsApp cannot be intercepted by a Node.js WhatsApp client.',
          ].join('\n'),
        };
      }
      const next = sub === 'on' ? true : sub === 'off' ? false : !db.getSettings().antiCallEnabled;
      db.updateSettings({ antiCallEnabled: next });
      db.addAuditLog(ctx.sender, 'TOGGLE_CALLBLOCK', 'antiCallEnabled', String(next));
      return { text: `◈ *CALL GUARD*\nIncoming WhatsApp call rejection is now *${next ? 'ON' : 'OFF'}*.` };
    },
  },
  {
    name: 'blocknumber',
    aliases: ['hardblock'],
    category: 'SECURITY',
    description: 'Ban & blacklist a phone number from using the bot and queue WhatsApp block.',
    usage: '.blocknumber <phone>',
    ownerOnly: true,
    execute(ctx) {
      const phone = ctx.args[0];
      if (!phone) return { text: `Usage: ${ctx.prefix}blocknumber <phone>`, isError: true };
      db.banUser(phone);
      db.addToBlacklist(phone);
      db.addAuditLog(ctx.sender, 'BLOCK_NUMBER', phone, 'Blocked via .blocknumber');
      return {
        text: `🚫 *NUMBER BLOCKED*\n${phone} has been banned & blacklisted.`,
        metadata: { blockTarget: phone },
      };
    },
  },
  {
    name: 'unblocknumber',
    aliases: ['pardonnumber'],
    category: 'SECURITY',
    description: 'Remove ban, blacklist entry, and warnings for a phone number.',
    usage: '.unblocknumber <phone>',
    ownerOnly: true,
    execute(ctx) {
      const phone = ctx.args[0];
      if (!phone) return { text: `Usage: ${ctx.prefix}unblocknumber <phone>`, isError: true };
      db.unbanUser(phone);
      db.removeFromBlacklist(phone);
      db.clearWarnings('__global_misuse__', phone);
      db.addAuditLog(ctx.sender, 'UNBLOCK_NUMBER', phone, 'Unblocked via .unblocknumber');
      return {
        text: `◈ *NUMBER UNBLOCKED*\n${phone} restored and warnings reset to 0.`,
        metadata: { unblockTarget: phone },
      };
    },
  },
  {
    name: 'blacklist',
    aliases: ['blist'],
    category: 'SECURITY',
    description: 'View or manage permanently blacklisted numbers.',
    usage: '.blacklist [add|remove <phone>]',
    ownerOnly: true,
    execute(ctx) {
      const action = (ctx.args[0] || 'list').toLowerCase();
      const target = ctx.args[1];
      if (action === 'add' && target) {
        db.addToBlacklist(target);
        db.addAuditLog(ctx.sender, 'BLACKLIST_ADD', target);
        return { text: `🚫 Added ${target} to permanent blacklist.` };
      }
      if (action === 'remove' && target) {
        const ok = db.removeFromBlacklist(target);
        db.addAuditLog(ctx.sender, 'BLACKLIST_REMOVE', target);
        return { text: ok ? `Removed ${target} from blacklist.` : `${target} was not blacklisted.`, isError: !ok };
      }
      const list = db.getBlacklist();
      return {
        text: list.length
          ? [`◈ *BLACKLIST (${list.length})*`, ...list.map((n, i) => `${i + 1}. ${n}`)].join('\n')
          : '◈ *BLACKLIST*\nBlacklist is currently empty.',
      };
    },
  },
  {
    name: 'whitelist',
    aliases: ['wlist'],
    category: 'SECURITY',
    description: 'View or manage numbers exempt from anti-call/anti-spam blocks.',
    usage: '.whitelist [add|remove <phone>]',
    ownerOnly: true,
    execute(ctx) {
      const action = (ctx.args[0] || 'list').toLowerCase();
      const target = ctx.args[1];
      if (action === 'add' && target) {
        db.addToWhitelist(target);
        db.addAuditLog(ctx.sender, 'WHITELIST_ADD', target);
        return { text: `✅ Added ${target} to trusted whitelist.` };
      }
      if (action === 'remove' && target) {
        const ok = db.removeFromWhitelist(target);
        db.addAuditLog(ctx.sender, 'WHITELIST_REMOVE', target);
        return { text: ok ? `Removed ${target} from whitelist.` : `${target} not in whitelist.`, isError: !ok };
      }
      const list = db.getWhitelist();
      return {
        text: list.length
          ? [`◈ *TRUSTED WHITELIST (${list.length})*`, ...list.map((n, i) => `${i + 1}. ${n}`)].join('\n')
          : '◈ *TRUSTED WHITELIST*\nWhitelist is currently empty.',
      };
    },
  },
  {
    name: 'security',
    aliases: ['secstatus'],
    category: 'SECURITY',
    description: 'Display full BUSH BOT V3 cybersecurity & access posture.',
    usage: '.security',
    execute() {
      const s = db.getSettings();
      const summary = db.getAllWarningsSummary();
      return {
        text: [
          '◈ *BUSH BOT V3 SECURITY CENTER*',
          `▣ Mode: ${s.mode.toUpperCase()} · Maintenance: ${s.maintenanceMode ? 'ON' : 'OFF'}`,
          `◇ Unpaired Guard: ${s.autoWarnUnpairedEnabled ? `ON (${s.warningThreshold || 3} strikes)` : 'OFF'}`,
          `◇ Anti-Call: ${s.antiCallEnabled ? 'ON' : 'OFF'} · Anti-Link: ${s.antiLinkEnabled ? 'ON' : 'OFF'} · Anti-Flood: ${s.antiFloodEnabled ? 'ON' : 'OFF'}`,
          `◇ Blacklisted: ${db.getBlacklist().length} · Banned: ${summary.bannedUsers.length} · Whitelisted: ${db.getWhitelist().length}`,
          `◇ Dashboard Auth Configured: ${db.getDashboardAuthHash() || process.env.ADMIN_DASHBOARD_PASSCODE ? 'YES' : 'FIRST-RUN CLAIM PENDING'}`,
        ].join('\n'),
      };
    },
  },
  {
    name: 'auditlog',
    aliases: ['audit'],
    category: 'SECURITY',
    description: 'View persistent security & admin audit logs.',
    usage: '.auditlog',
    adminOnly: true,
    execute() {
      const logs = db.getAuditLogs(12);
      return {
        text: logs.length
          ? ['◈ *SECURITY AUDIT LOG*', ...logs.map((l) => `• [${l.action}] ${l.actor} -> ${l.target}${l.detail ? ` (${l.detail})` : ''}`)].join('\n')
          : '◈ *SECURITY AUDIT LOG*\nNo security audit entries recorded yet.',
      };
    },
  },
  {
    name: 'sessionlock',
    aliases: ['locksession'],
    category: 'SECURITY',
    description: 'Lock down bot mode to Private & protect sensitive session actions (owner only).',
    usage: '.sessionlock <on|off>',
    ownerOnly: true,
    execute(ctx) {
      const arg = (ctx.args[0] || '').toLowerCase();
      if (arg !== 'on' && arg !== 'off') {
        return { text: `Usage: ${ctx.prefix}sessionlock <on|off>`, isError: true };
      }
      const on = arg === 'on';
      db.updateSettings({ mode: on ? 'private' : 'public', autoWarnUnpairedEnabled: on ? true : db.getSettings().autoWarnUnpairedEnabled });
      db.addAuditLog(ctx.sender, 'SESSION_LOCK', 'bot_mode', arg);
      return { text: `🔐 *SESSION LOCK ${on ? 'ENGAGED' : 'RELEASED'}*\nAccess mode set to *${on ? 'PRIVATE' : 'PUBLIC'}*.` };
    },
  },
  {
    name: 'lockdown',
    aliases: ['emergency'],
    category: 'SECURITY',
    description: 'Activate full owner-only emergency lockdown (owner only).',
    usage: '.lockdown',
    ownerOnly: true,
    execute(ctx) {
      db.updateSettings({
        maintenanceMode: true,
        mode: 'private',
        autoWarnUnpairedEnabled: true,
        antiCallEnabled: true,
      });
      db.addAuditLog(ctx.sender, 'EMERGENCY_LOCKDOWN', 'system', 'Owner engaged full lockdown');
      return {
        text: '🚨 *EMERGENCY LOCKDOWN ACTIVE*\nMaintenance Mode ON · Mode PRIVATE · Anti-Call ON · Unpaired Guard ON.\nUse .unlockbot when ready to reopen.',
      };
    },
  },
  {
    name: 'antitakeover',
    aliases: ['ownerlock'],
    category: 'SECURITY',
    description: 'Inspect owner binding and non-delegable security boundaries (owner only).',
    usage: '.antitakeover',
    ownerOnly: true,
    execute() {
      const s = db.getSettings();
      return {
        text: [
          '🛡️ *ANTI-TAKEOVER GUARD*',
          `▣ Bound Generator: ${s.ownerName}`,
          `◇ Bound Owner Phone: ${s.ownerNumber || '0768832979'}`,
          `◇ Bound Owner Gmail: ${s.ownerEmail || 'bushgeorge477@gmail.com'}`,
          `◇ Creation Date: ${s.createdDate || '2026/12/12'}`,
          '◇ Strict Owner-Only Lock: pair, logout, addadmin, removeadmin, lockdown, sessionlock, restore',
          '◇ Verified Bot Admins never bypass ownership authentication.',
        ].join('\n'),
      };
    },
  },
  {
    name: 'scanurl',
    aliases: ['urlcheck'],
    category: 'SECURITY',
    description: 'Inspect URL scheme, punycode, and SSRF safety.',
    usage: '.scanurl <url>',
    execute(ctx) {
      const raw = ctx.args[0];
      if (!raw) return { text: `Usage: ${ctx.prefix}scanurl <https://example.com>`, isError: true };
      try {
        const u = new URL(raw);
        const privateHost = isPrivateOrReservedIp(u.hostname.toLowerCase());
        const hasPuny = u.hostname.includes('xn--');
        return {
          text: [
            `◈ *URL SAFETY SCAN*`,
            `▣ Protocol: ${u.protocol}`,
            `◇ Hostname: ${u.hostname}`,
            `◇ SSRF Private Range: ${privateHost ? 'BLOCKED (Private/Internal Host)' : 'SAFE (Public Host)'}`,
            `◇ Punycode Homograph Risk: ${hasPuny ? 'WARNING (IDN xn-- detected)' : 'NONE'}`,
          ].join('\n'),
        };
      } catch {
        return { text: 'Invalid URL format.', isError: true };
      }
    },
  },
  {
    name: 'checkip',
    aliases: ['iprange'],
    category: 'SECURITY',
    description: 'Verify whether an IP address is private/loopback or public.',
    usage: '.checkip <ip>',
    execute(ctx) {
      const ip = (ctx.args[0] || '').trim();
      if (!ip) return { text: `Usage: ${ctx.prefix}checkip <ip_address>`, isError: true };
      const priv = isPrivateOrReservedIp(ip.toLowerCase());
      return { text: `◈ *IP CLASSIFICATION*\n▣ ${ip} -> *${priv ? 'PRIVATE / RESERVED / LOOPBACK' : 'PUBLIC / ROUTABLE'}*` };
    },
  },
  {
    name: 'passstrength',
    aliases: ['pwcheck'],
    category: 'SECURITY',
    description: 'Score password complexity & entropy cleanly.',
    usage: '.passstrength <sample_password>',
    execute(ctx) {
      const pw = ctx.rawArgs;
      if (!pw) return { text: `Usage: ${ctx.prefix}passstrength <sample>`, isError: true };
      let score = 0;
      if (pw.length >= 8) score += 25;
      if (pw.length >= 14) score += 20;
      if (/[A-Z]/.test(pw)) score += 15;
      if (/[a-z]/.test(pw)) score += 15;
      if (/\d/.test(pw)) score += 12;
      if (/[^A-Za-z0-9]/.test(pw)) score += 13;
      const tier = score >= 85 ? 'STRONG' : score >= 55 ? 'MODERATE' : 'WEAK';
      return { text: `◈ *PASSWORD STRENGTH*\n▣ Score: ${score}/100 (*${tier}*)` };
    },
  },
  {
    name: 'redact',
    aliases: ['maskpii'],
    category: 'SECURITY',
    description: 'Redact phone numbers, emails, and long tokens from pasted text.',
    usage: '.redact <text>',
    execute(ctx) {
      const src = ctx.rawArgs || ctx.quotedText;
      if (!src) return { text: `Usage: ${ctx.prefix}redact <text>`, isError: true };
      const clean = src
        .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[REDACTED_EMAIL]')
        .replace(/\+?\d[\d\s-]{7,15}\d/g, '[REDACTED_PHONE]')
        .replace(/AIza[0-9A-Za-z_-]{20,}/g, '[REDACTED_KEY]');
      return { text: `◈ *REDACTED TEXT*\n${clean}` };
    },
  },
  {
    name: 'hmac',
    aliases: ['hmac256'],
    category: 'SECURITY',
    description: 'Compute a SHA-256 HMAC digest for webhook testing.',
    usage: '.hmac <secret> | <payload>',
    execute(ctx) {
      const [secret, payload] = ctx.rawArgs.split('|').map((s) => s.trim());
      if (!secret || !payload) return { text: `Usage: ${ctx.prefix}hmac <secret> | <payload>`, isError: true };
      const sig = crypto.createHmac('sha256', secret).update(payload).digest('hex');
      return { text: `◈ *HMAC-SHA256*\n\`${sig}\`` };
    },
  },
  {
    name: 'token',
    aliases: ['gentoken'],
    category: 'SECURITY',
    description: 'Generate a cryptographically random URL-safe API token.',
    usage: '.token [bytes 16-64]',
    execute(ctx) {
      const size = Math.min(64, Math.max(16, Number(ctx.args[0]) || 24));
      return { text: `◈ *RANDOM TOKEN (${size} bytes)*\n\`${crypto.randomBytes(size).toString('base64url')}\`` };
    },
  },
  {
    name: 'privacypolicy',
    aliases: ['datapolicy'],
    category: 'SECURITY',
    description: 'Review BUSH BOT V3 data & credential safety policy.',
    usage: '.privacypolicy',
    execute() {
      return {
        text: [
          '◈ *BUSH BOT V3 PRIVACY GUARANTEE*',
          '1. API keys & dashboard passcodes stay strictly server-side.',
          '2. WhatsApp view-once media is never bypassed or exported.',
          '3. Anti-delete notices avoid secretly archiving deleted user chats.',
        ].join('\n'),
      };
    },
  },
  {
    name: 'threatlog',
    aliases: ['warnlog'],
    category: 'SECURITY',
    description: 'View recent warning, block, and rejected-call alerts.',
    usage: '.threatlog',
    adminOnly: true,
    execute() {
      const alerts = db
        .getLogs(80)
        .filter((l) => l.level === 'warn' || l.level === 'error' || l.source === 'security')
        .slice(0, 10);
      return {
        text: alerts.length
          ? ['◈ *THREAT & WARNING LOG*', ...alerts.map((a) => `• [${a.level.toUpperCase()}] ${a.message}`)].join('\n')
          : '◈ *THREAT & WARNING LOG*\nNo active security warnings logged.',
      };
    },
  },
  {
    name: 'verifyowner',
    aliases: ['generator'],
    category: 'SECURITY',
    description: 'Verify bound bot Generator identity.',
    usage: '.verifyowner',
    execute() {
      const s = db.getSettings();
      return {
        text: [
          '👑 *BOUND GENERATOR VERIFIED*',
          `▣ Name: ${s.ownerName}`,
          `◇ Phone Number: ${s.ownerNumber || '0768832979'}`,
          `◇ Gmail: ${s.ownerEmail || 'bushgeorge477@gmail.com'}`,
          `◇ Creation Date: ${s.createdDate || '2026/12/12'}`,
          `◇ Bot: ${s.botName} v${s.version}`,
          `◇ Admin Area Slots: ${db.getBotAdmins().length}/${s.maxBotAdmins || 10}`,
        ].join('\n'),
      };
    },
  },
  {
    name: 'unlockbot',
    aliases: ['endlockdown'],
    category: 'SECURITY',
    description: 'Disable emergency lockdown and return bot to public active mode (owner only).',
    usage: '.unlockbot',
    ownerOnly: true,
    execute(ctx) {
      db.updateSettings({ maintenanceMode: false, mode: 'public' });
      db.addAuditLog(ctx.sender, 'UNLOCK_BOT', 'system', 'Owner restored normal public mode');
      return { text: '🔓 *LOCKDOWN CLEARED*\nMaintenance OFF · Mode PUBLIC · Automation Active.' };
    },
  },
];
