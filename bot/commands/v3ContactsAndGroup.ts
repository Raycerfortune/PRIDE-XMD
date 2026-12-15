import { db } from '../lib/database.js';
import { isVerifiedBotAdmin } from '../lib/permissions.js';
import { normalizePhoneNumber } from '../lib/utilities.js';
import type { BotCommand } from '../types.js';

const COUNTRY_CODES: Record<string, string> = {
  '1': 'USA / Canada',
  '20': 'Egypt',
  '27': 'South Africa',
  '33': 'France',
  '44': 'United Kingdom',
  '49': 'Germany',
  '55': 'Brazil',
  '81': 'Japan',
  '91': 'India',
  '233': 'Ghana',
  '234': 'Nigeria',
  '254': 'Kenya',
  '255': 'Tanzania',
  '256': 'Uganda',
  '971': 'UAE',
};

export const v3ContactsAndGroupCommands: BotCommand[] = [
  // ================= CONTACT & USER MANAGEMENT (15) =================
  {
    name: 'contactinfo',
    aliases: ['whois'],
    category: 'CONTACTS',
    description: 'Inspect contact activity, admin privileges, warnings, and restriction status.',
    usage: '.contactinfo <phone>',
    adminOnly: true,
    execute(ctx) {
      const raw = ctx.args[0] || ctx.sender;
      const clean = raw.replace(/[^\d]/g, '') || raw;
      const stats = db.getUserStats(clean);
      const isBotAdm = isVerifiedBotAdmin(clean);
      const warns = db.getWarnings('__global_misuse__', clean);
      return {
        text: [
          `◈ *CONTACT DOSSIER: ${clean}*`,
          `◇ Name: ${stats?.name || 'Unknown'}`,
          `◇ Verified Bot Admin: ${isBotAdm ? 'YES (Unlimited Bypass)' : 'NO'}`,
          `◇ Paired Number: ${db.isPairedPhone(clean) ? 'YES' : 'NO'}`,
          `◇ Warnings: ${warns}/${db.getSettings().warningThreshold || 3} · Banned: ${db.isBanned(clean) ? 'YES' : 'NO'}`,
          `◇ Blacklisted: ${db.isBlacklisted(clean) ? 'YES' : 'NO'} · Whitelisted: ${db.isWhitelisted(clean) ? 'YES' : 'NO'}`,
          `◇ Total Interactions: ${stats?.messageCount || 0}`,
        ].join('\n'),
      };
    },
  },
  {
    name: 'users',
    aliases: ['userlist'],
    category: 'CONTACTS',
    description: 'List active users tracked by BUSH BOT V3.',
    usage: '.users',
    adminOnly: true,
    execute() {
      const list = db.getTopUsers(15);
      return {
        text: list.length
          ? ['◈ *ACTIVE CONTACTS (TOP 15)*', ...list.map((u, i) => `${i + 1}. ${u.name} (${u.id}) — ${u.messageCount} events`)].join('\n')
          : '◈ *ACTIVE CONTACTS*\nNo user interactions recorded yet.',
      };
    },
  },
  {
    name: 'userstats',
    aliases: ['ustats'],
    category: 'CONTACTS',
    description: 'View aggregate user, unknown contact, and warning totals.',
    usage: '.userstats',
    execute() {
      const a = db.getAnalyticsSummary();
      const w = db.getAllWarningsSummary();
      return {
        text: [
          '◈ *USER & CONTACT METRICS*',
          `▣ Tracked Contacts: ${a.totalUsers}`,
          `◇ Unknown DM Contacts: ${a.unknownContactCount}`,
          `◇ Active Warned Numbers: ${w.warnedUsers.length}`,
          `◇ Blocked Numbers: ${w.bannedUsers.length}`,
        ].join('\n'),
      };
    },
  },
  {
    name: 'setpref',
    aliases: ['pref'],
    category: 'CONTACTS',
    description: 'Save a personal preference (nickname, timezone, language).',
    usage: '.setpref <nickname|timezone|language> <value>',
    execute(ctx) {
      const key = (ctx.args[0] || '').toLowerCase();
      const val = ctx.args.slice(1).join(' ').trim();
      if (!val || (key !== 'nickname' && key !== 'timezone' && key !== 'language')) {
        return { text: `Usage: ${ctx.prefix}setpref <nickname|timezone|language> <value>`, isError: true };
      }
      db.setUserPref(ctx.sender, key, val.slice(0, 40));
      return { text: `◈ *PREFERENCE SAVED*\n${key} -> *${val.slice(0, 40)}*` };
    },
  },
  {
    name: 'myprefs',
    aliases: ['prefs'],
    category: 'CONTACTS',
    description: 'View your saved personal bot preferences.',
    usage: '.myprefs',
    execute(ctx) {
      const p = db.getUserPrefs(ctx.sender);
      return {
        text: [
          '◈ *YOUR PERSONAL PREFERENCES*',
          `◇ Nickname: ${p.nickname || ctx.senderName}`,
          `◇ Language: ${p.language || 'auto'}`,
          `◇ Timezone: ${p.timezone || 'UTC'}`,
          `◇ AI Persona: ${p.persona || 'Default'}`,
          `◇ Sticker Pack: ${p.stickerPack || 'BUSH BOT V3'}`,
        ].join('\n'),
      };
    },
  },
  {
    name: 'vcard',
    aliases: ['contactcard'],
    category: 'CONTACTS',
    description: 'Generate a standard vCard (.vcf) contact block.',
    usage: '.vcard <Full Name> | <phone>',
    execute(ctx) {
      const [name, phoneRaw] = ctx.rawArgs.split('|').map((s) => s.trim());
      if (!name || !phoneRaw) return { text: `Usage: ${ctx.prefix}vcard George Bush | +14155552671`, isError: true };
      const norm = normalizePhoneNumber(phoneRaw);
      const tel = norm.valid ? `+${norm.phone}` : phoneRaw;
      const vcf = ['BEGIN:VCARD', 'VERSION:3.0', `FN:${name}`, `TEL;TYPE=CELL:${tel}`, 'END:VCARD'].join('\n');
      return { text: `◈ *VCARD GENERATED*\n\`\`\`\n${vcf}\n\`\`\`` };
    },
  },
  {
    name: 'formatphone',
    aliases: ['e164'],
    category: 'CONTACTS',
    description: 'Validate and normalize a phone number into E.164 format.',
    usage: '.formatphone <phone>',
    execute(ctx) {
      const raw = ctx.args[0];
      if (!raw) return { text: `Usage: ${ctx.prefix}formatphone <phone_number>`, isError: true };
      const res = normalizePhoneNumber(raw);
      return res.valid
        ? { text: `◈ *E.164 PHONE VALIDATOR*\n▣ Valid: YES\n◇ Formatted: +${res.phone}` }
        : { text: `Invalid phone number: ${res.error}`, isError: true };
    },
  },
  {
    name: 'countrycode',
    aliases: ['dialcode'],
    category: 'CONTACTS',
    description: 'Identify country dialing prefix from a phone number.',
    usage: '.countrycode <phone>',
    execute(ctx) {
      const digits = (ctx.args[0] || '').replace(/[^\d]/g, '');
      if (!digits) return { text: `Usage: ${ctx.prefix}countrycode <phone>`, isError: true };
      const match = [3, 2, 1]
        .map((len) => digits.slice(0, len))
        .find((prefix) => Boolean(COUNTRY_CODES[prefix]));
      return {
        text: match
          ? `◈ *COUNTRY DIAL CODE*\n▣ +${match} -> ${COUNTRY_CODES[match]}`
          : `◈ *COUNTRY DIAL CODE*\nPrefix for +${digits.slice(0, 3)} is international (not in quick lookup table).`,
      };
    },
  },
  {
    name: 'checkban',
    aliases: ['banstatus'],
    category: 'CONTACTS',
    description: 'Check if a user or phone number is banned or blacklisted.',
    usage: '.checkban [phone]',
    execute(ctx) {
      const target = (ctx.args[0] || ctx.sender).replace(/[^\d]/g, '') || ctx.sender;
      return {
        text: [
          `◈ *RESTRICTION CHECK: ${target}*`,
          `▣ Banned: ${db.isBanned(target) ? 'YES' : 'NO'}`,
          `◇ Blacklisted: ${db.isBlacklisted(target) ? 'YES' : 'NO'}`,
        ].join('\n'),
      };
    },
  },
  {
    name: 'checkwarn',
    aliases: ['warnstatus'],
    category: 'CONTACTS',
    description: 'Check warning strikes for any phone number.',
    usage: '.checkwarn [phone]',
    execute(ctx) {
      const target = (ctx.args[0] || ctx.sender).replace(/[^\d]/g, '') || ctx.sender;
      const g = db.getWarnings('__global_misuse__', target);
      const c = db.getWarnings(ctx.chatJid, target);
      const max = db.getSettings().warningThreshold || 3;
      return {
        text: `◈ *WARNING STATUS (${target})*\n▣ Global Misuse Strikes: ${g}/${max}\n◇ Current Chat Strikes: ${c}/${max}`,
      };
    },
  },
  {
    name: 'topusers',
    aliases: ['activeusers'],
    category: 'CONTACTS',
    description: 'Rank the most active users interacting with BUSH BOT V3.',
    usage: '.topusers',
    execute() {
      const top = db.getTopUsers(10);
      return {
        text: top.length
          ? ['◈ *TOP INTERACTIVE USERS*', ...top.map((u, i) => `${i + 1}. ${u.name} — ${u.messageCount} msgs`)].join('\n')
          : '◈ *TOP INTERACTIVE USERS*\nNo user activity recorded yet.',
      };
    },
  },
  {
    name: 'seen',
    aliases: ['lastseen'],
    category: 'CONTACTS',
    description: 'Inspect when a user last interacted with the bot.',
    usage: '.seen <phone>',
    execute(ctx) {
      const target = (ctx.args[0] || ctx.sender).replace(/[^\d]/g, '') || ctx.sender;
      const stats = db.getUserStats(target);
      if (!stats) return { text: `No activity record found for ${target}.` };
      return {
        text: `◈ *LAST SEEN (${stats.name})*\n▣ Timestamp: ${new Date(stats.lastSeen).toISOString()}\n◇ Total Events: ${stats.messageCount}`,
      };
    },
  },
  {
    name: 'clearunknown',
    aliases: ['reviewunknowns'],
    category: 'CONTACTS',
    description: 'Mark all detected unknown contacts as reviewed.',
    usage: '.clearunknown',
    adminOnly: true,
    execute() {
      const count = db.markUnknownContactsReviewed();
      return { text: `◈ *UNKNOWN CONTACTS REVIEWED*\nMarked ${count} unknown contact record(s) as reviewed.` };
    },
  },
  {
    name: 'exportcontacts',
    aliases: ['contactscsv'],
    category: 'CONTACTS',
    description: 'Export tracked contacts summary in CSV format (owner only).',
    usage: '.exportcontacts',
    ownerOnly: true,
    execute() {
      const top = db.getTopUsers(25);
      const csv = ['id,name,messages,last_seen', ...top.map((u) => `${u.id},"${u.name.replace(/"/g, '""')}",${u.messageCount},${new Date(u.lastSeen).toISOString()}`)].join('\n');
      return { text: `◈ *CONTACTS CSV EXPORT (${top.length})*\n\`\`\`csv\n${csv}\n\`\`\`` };
    },
  },
  {
    name: 'whoami',
    aliases: ['myrole'],
    category: 'CONTACTS',
    description: 'Display your verified role, pairing status, and bypass privileges.',
    usage: '.whoami',
    execute(ctx) {
      const role = ctx.isOwner
        ? 'OWNER / GENERATOR'
        : ctx.isVerifiedBotAdmin
          ? 'VERIFIED BOT ADMIN (Unlimited Bypass)'
          : ctx.isAdmin
            ? 'GROUP ADMIN'
            : 'STANDARD USER';
      return {
        text: [
          '◈ *YOUR IDENTITY PROFILE*',
          `▣ Name: ${ctx.senderName}`,
          `◇ ID / Phone: ${ctx.sender}`,
          `◇ Access Role: *${role}*`,
          `◇ Paired Phone: ${db.isPairedPhone(ctx.sender) ? 'YES' : 'NO'}`,
        ].join('\n'),
      };
    },
  },

  // ================= GROUP ADMINISTRATION (20) =================
  {
    name: 'lock',
    aliases: ['lockchat'],
    category: 'GROUP',
    description: 'Lock group chat so only admins can send messages.',
    usage: '.lock',
    groupOnly: true,
    adminOnly: true,
    execute() {
      return { text: '🔒 *GROUP LOCKED*\nOnly administrators can send messages.', metadata: { action: 'mute' } };
    },
  },
  {
    name: 'unlock',
    aliases: ['unlockchat'],
    category: 'GROUP',
    description: 'Unlock group chat so all members can send messages.',
    usage: '.unlock',
    groupOnly: true,
    adminOnly: true,
    execute() {
      return { text: '🔓 *GROUP UNLOCKED*\nAll members can send messages.', metadata: { action: 'unmute' } };
    },
  },
  {
    name: 'link',
    aliases: ['grouplink'],
    category: 'GROUP',
    description: 'Prepare/request group invite link reference (admin only).',
    usage: '.link',
    groupOnly: true,
    adminOnly: true,
    execute(ctx) {
      return {
        text: `🔗 *GROUP INVITE LINK REQUEST*\nChat: ${ctx.chatJid}\nGroup link action queued for connected WhatsApp session.`,
        metadata: { action: 'group_link' },
      };
    },
  },
  {
    name: 'invite',
    aliases: ['invitemember'],
    category: 'GROUP',
    description: 'Generate a clean group invitation card.',
    usage: '.invite [target_phone]',
    groupOnly: true,
    execute(ctx) {
      const target = ctx.args[0] || 'New Member';
      return {
        text: `◈ *GROUP INVITATION*\nYou have been invited to join this WhatsApp group by ${ctx.senderName}.\nTarget: ${target}`,
      };
    },
  },
  {
    name: 'revoke',
    aliases: ['resetlink'],
    category: 'GROUP',
    description: 'Revoke and regenerate the current WhatsApp group invite link.',
    usage: '.revoke',
    groupOnly: true,
    adminOnly: true,
    execute(ctx) {
      db.addAuditLog(ctx.sender, 'GROUP_LINK_REVOKE', ctx.chatJid);
      return {
        text: '◈ *INVITE LINK REVOKED*\nPrevious group invite URL invalidated; fresh link requested.',
        metadata: { action: 'revoke_link' },
      };
    },
  },
  {
    name: 'setrules',
    aliases: ['addgrouprules'],
    category: 'GROUP',
    description: 'Save custom moderation rules for the current group.',
    usage: '.setrules <rule lines>',
    adminOnly: true,
    execute(ctx) {
      const text = ctx.rawArgs || ctx.quotedText;
      if (!text) return { text: `Usage: ${ctx.prefix}setrules 1. No spam  2. Respect everyone`, isError: true };
      db.setGroupRules(ctx.chatJid, text);
      return { text: `◈ *GROUP RULES UPDATED*\nSaved rules for ${ctx.chatJid}:\n\n${text}` };
    },
  },
  {
    name: 'getrules',
    aliases: ['grouprules'],
    category: 'GROUP',
    description: 'Display saved moderation rules for the current group.',
    usage: '.getrules',
    execute(ctx) {
      const rules = db.getGroupRules(ctx.chatJid);
      return {
        text: rules
          ? `◈ *GROUP RULES*\n${rules}`
          : `No custom group rules set yet. Admins can configure them with ${ctx.prefix}setrules <rules>.`,
      };
    },
  },
  {
    name: 'tagadmins',
    aliases: ['mentionadmins'],
    category: 'GROUP',
    description: 'Mention all group administrators in one alert.',
    usage: '.tagadmins [note]',
    groupOnly: true,
    execute(ctx) {
      const admins = (ctx.groupParticipants || []).filter((p) => Boolean(p.admin));
      if (!admins.length) return { text: '◈ *ADMIN ALERT*\nNo group admin metadata returned for this chat.' };
      return {
        text: [`📢 *CALLING GROUP ADMINS*`, ctx.rawArgs || 'Admin attention requested.', ...admins.map((a) => `• @${a.id.split('@')[0]}`)].join('\n'),
        metadata: { mentions: admins.map((a) => a.id) },
      };
    },
  },
  {
    name: 'members',
    aliases: ['membercount'],
    category: 'GROUP',
    description: 'Show total participant and admin count in the current group.',
    usage: '.members',
    groupOnly: true,
    execute(ctx) {
      const all = ctx.groupParticipants || [];
      const adm = all.filter((p) => Boolean(p.admin)).length;
      return {
        text: `◈ *GROUP ROSTER*\n▣ Total Participants: ${all.length}\n◇ Admins: ${adm}\n◇ Regular Members: ${Math.max(0, all.length - adm)}`,
      };
    },
  },
  {
    name: 'setsubject',
    aliases: ['groupsubject'],
    category: 'GROUP',
    description: 'Update the group title/subject.',
    usage: '.setsubject <new group title>',
    groupOnly: true,
    adminOnly: true,
    execute(ctx) {
      if (!ctx.rawArgs) return { text: `Usage: ${ctx.prefix}setsubject <new title>`, isError: true };
      return {
        text: `◈ *GROUP SUBJECT QUEUED*\nTitle update prepared: "${ctx.rawArgs.slice(0, 80)}"`,
        metadata: { action: 'set_subject', subject: ctx.rawArgs.slice(0, 80) },
      };
    },
  },
  {
    name: 'setdesc',
    aliases: ['groupdesc'],
    category: 'GROUP',
    description: 'Update the group description.',
    usage: '.setdesc <description>',
    groupOnly: true,
    adminOnly: true,
    execute(ctx) {
      if (!ctx.rawArgs) return { text: `Usage: ${ctx.prefix}setdesc <description>`, isError: true };
      return {
        text: `◈ *GROUP DESCRIPTION QUEUED*\n"${ctx.rawArgs.slice(0, 240)}"`,
        metadata: { action: 'set_desc', description: ctx.rawArgs.slice(0, 240) },
      };
    },
  },
  {
    name: 'slowmode',
    aliases: ['coolchat'],
    category: 'GROUP',
    description: 'Enable anti-flood burst pacing in the group.',
    usage: '.slowmode <on|off>',
    adminOnly: true,
    execute(ctx) {
      const flag = (ctx.args[0] || '').toLowerCase();
      const next = flag === 'on' ? true : flag === 'off' ? false : !db.getSettings().antiFloodEnabled;
      db.updateSettings({ antiFloodEnabled: next });
      return { text: `◈ *GROUP SLOWMODE / ANTI-FLOOD*\nSet to *${next ? 'ON' : 'OFF'}*.` };
    },
  },
  {
    name: 'kickinactive',
    aliases: ['inactiveaudit'],
    category: 'GROUP',
    description: 'Inspect inactive member audit checklist safely before taking action.',
    usage: '.kickinactive',
    groupOnly: true,
    adminOnly: true,
    execute(ctx) {
      const count = (ctx.groupParticipants || []).length;
      return {
        text: `◈ *INACTIVE MEMBER AUDIT*\nParticipants scanned: ${count}. Use ${ctx.prefix}kick <@user> explicitly to remove specific confirmed inactive accounts safely.`,
      };
    },
  },
  {
    name: 'groupstats',
    aliases: ['gstats'],
    category: 'GROUP',
    description: 'Inspect active warning strikes and shields in this group.',
    usage: '.groupstats',
    execute(ctx) {
      const warns = db.getWarnings(ctx.chatJid) as Record<string, number>;
      const s = db.getSettings();
      return {
        text: [
          '◈ *GROUP MODERATION TELEMETRY*',
          `▣ Active Warned Members: ${Object.keys(warns).length}`,
          `◇ Anti-Link: ${s.antiLinkEnabled ? 'ON' : 'OFF'} · Anti-Spam: ${s.antiSpamEnabled ? 'ON' : 'OFF'} · Anti-Flood: ${s.antiFloodEnabled ? 'ON' : 'OFF'}`,
          `◇ Welcome: ${s.welcomeEnabled ? 'ON' : 'OFF'} · Goodbye: ${s.goodbyeEnabled ? 'ON' : 'OFF'}`,
        ].join('\n'),
      };
    },
  },
  {
    name: 'announcenow',
    aliases: ['announce'],
    category: 'GROUP',
    description: 'Post a formatted official announcement banner to the group.',
    usage: '.announcenow <message>',
    adminOnly: true,
    execute(ctx) {
      if (!ctx.rawArgs) return { text: `Usage: ${ctx.prefix}announcenow <message>`, isError: true };
      return {
        text: [
          '┏━━━━━━━━━━━━━━━━━━━━━━┓',
          '📢 𝐎𝐅𝐅𝐈𝐂𝐈𝐀𝐋 𝐀𝐍𝐍𝐎𝐔𝐍𝐂𝐄𝐌𝐄𝐍𝐓',
          '┗━━━━━━━━━━━━━━━━━━━━━━┛',
          ctx.rawArgs,
          `\n— Issued by ${ctx.senderName}`,
        ].join('\n'),
      };
    },
  },
  {
    name: 'clearwarnschat',
    aliases: ['resetgroupwarns'],
    category: 'GROUP',
    description: 'Clear every moderation warning in the current chat.',
    usage: '.clearwarnschat',
    adminOnly: true,
    execute(ctx) {
      const map = db.getWarnings(ctx.chatJid) as Record<string, number>;
      const users = Object.keys(map);
      for (const u of users) db.clearWarnings(ctx.chatJid, u);
      return { text: `◈ *CHAT WARNINGS RESET*\nCleared warnings for ${users.length} member(s) in this chat.` };
    },
  },
  {
    name: 'checkadmin',
    aliases: ['isadmin'],
    category: 'GROUP',
    description: 'Verify group and bot admin status cleanly.',
    usage: '.checkadmin',
    execute(ctx) {
      return {
        text: `◈ *ADMIN CHECK*\n▣ Group/Console Admin: ${ctx.isAdmin ? 'YES' : 'NO'}\n◇ Verified Bot Admin: ${ctx.isVerifiedBotAdmin ? 'YES' : 'NO'}\n◇ Owner: ${ctx.isOwner ? 'YES' : 'NO'}`,
      };
    },
  },
  {
    name: 'welcomeoff',
    aliases: ['disablewelcome'],
    category: 'GROUP',
    description: 'Disable group welcome messages in one command.',
    usage: '.welcomeoff',
    adminOnly: true,
    execute() {
      db.updateSettings({ welcomeEnabled: false });
      return { text: '◈ *GROUP WELCOME DISABLED*' };
    },
  },
  {
    name: 'welcomeon',
    aliases: ['enablewelcome'],
    category: 'GROUP',
    description: 'Enable group welcome messages in one command.',
    usage: '.welcomeon',
    adminOnly: true,
    execute() {
      db.updateSettings({ welcomeEnabled: true });
      return { text: '◈ *GROUP WELCOME ENABLED*' };
    },
  },
  {
    name: 'modlog',
    aliases: ['modlogs'],
    category: 'GROUP',
    description: 'View recent moderation actions from logs.',
    usage: '.modlog',
    adminOnly: true,
    execute() {
      const logs = db
        .getLogs(60)
        .filter((l) => /warn|block|spam|link|admin/i.test(l.message))
        .slice(0, 10);
      return {
        text: logs.length
          ? ['◈ *MODERATION LOGS*', ...logs.map((l) => `• ${l.message}`)].join('\n')
          : '◈ *MODERATION LOGS*\nNo recent moderation events.',
      };
    },
  },
];
