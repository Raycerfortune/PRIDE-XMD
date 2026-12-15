import { db } from '../lib/database.js';
import { menuMediaManager } from '../lib/menuMediaManager.js';
import type { BotCommand } from '../types.js';

function esc(value: string): string {
  return value.replace(/[<>&"']/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&#39;' }[c] || c));
}

function makeCyberSvg(title: string, subtitle: string, badge: string, accent = '#00E5FF', accent2 = '#A020F0'): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="440" viewBox="0 0 800 440">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#050510"/>
      <stop offset="55%" stop-color="#080B20"/>
      <stop offset="100%" stop-color="#140826"/>
    </linearGradient>
    <linearGradient id="bar" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="${accent}"/>
      <stop offset="100%" stop-color="${accent2}"/>
    </linearGradient>
  </defs>
  <rect width="800" height="440" fill="url(#bg)"/>
  <rect x="24" y="24" width="752" height="392" rx="18" fill="none" stroke="url(#bar)" stroke-width="3"/>
  <rect x="52" y="54" width="210" height="30" rx="6" fill="${accent}" fill-opacity="0.14" stroke="${accent}" stroke-opacity="0.7"/>
  <text x="68" y="74" font-family="monospace" font-size="14" font-weight="bold" fill="${accent}">${esc(badge)}</text>
  <text x="52" y="185" font-family="sans-serif" font-size="42" font-weight="bold" fill="#FFFFFF">${esc(title.slice(0, 28))}</text>
  <text x="52" y="238" font-family="sans-serif" font-size="22" fill="#C0C0C0">${esc(subtitle.slice(0, 56))}</text>
  <rect x="52" y="340" width="696" height="4" fill="url(#bar)"/>
  <text x="52" y="378" font-family="monospace" font-size="14" fill="#39FF14">BWD-XMD V4 · OWNER &amp; DEVELOPER: GEORGE BUSH</text>
</svg>`;
}

export const v3ImageAndAutomationCommands: BotCommand[] = [
  // ================= IMAGE, STICKER & EDITING TOOLS (20) =================
  {
    name: 'photo',
    aliases: ['menuphoto'],
    category: 'IMAGE',
    description: 'Pick a rotating cyberpunk visual banner photo from the 52-image pool.',
    usage: '.photo',
    execute() {
      const img = menuMediaManager.pickNextMenuImage();
      const fp = img ? menuMediaManager.getImageFilePath(img) || undefined : undefined;
      return {
        text: `◈ *ROTATING PHOTO PICK*\n▣ ${img?.title || 'Cyber Banner'}`,
        imageFilePath: fp,
        imageUrl: img?.url,
      };
    },
  },
  {
    name: 'banner',
    aliases: ['cyberbanner'],
    category: 'IMAGE',
    description: 'Render a custom cyberpunk SVG banner graphic.',
    usage: '.banner <title | subtitle>',
    execute(ctx) {
      const [title, subtitle] = (ctx.rawArgs || 'BWD-XMD V4 | Futuristic Automation').split('|').map((s) => s.trim());
      return {
        text: `◈ *BANNER RENDERED*\n▣ ${title}`,
        imageSvg: makeCyberSvg(title || 'BWD-XMD V4', subtitle || 'Cyberpunk Automation', 'CYBER BANNER'),
      };
    },
  },
  {
    name: 'avatar',
    aliases: ['avatarcard'],
    category: 'IMAGE',
    description: 'Generate a futuristic monogram SVG avatar card.',
    usage: '.avatar <name>',
    execute(ctx) {
      const name = ctx.rawArgs || ctx.senderName || 'BUSH';
      const initials = name.split(/\s+/).map((w) => w[0]?.toUpperCase() || '').join('').slice(0, 2) || 'BB';
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="420" height="420" viewBox="0 0 420 420">
        <rect width="420" height="420" fill="#050510"/>
        <circle cx="210" cy="210" r="160" fill="#080B20" stroke="#00E5FF" stroke-width="6"/>
        <circle cx="210" cy="210" r="138" fill="none" stroke="#FF00AA" stroke-width="2" stroke-dasharray="8 8"/>
        <text x="210" y="236" text-anchor="middle" font-family="sans-serif" font-size="108" font-weight="bold" fill="#FFFFFF">${esc(initials)}</text>
        <text x="210" y="395" text-anchor="middle" font-family="monospace" font-size="14" fill="#39FF14">${esc(name.slice(0, 26))}</text>
      </svg>`;
      return { text: `◈ *AVATAR GENERATED FOR ${name}*`, imageSvg: svg };
    },
  },
  {
    name: 'badge',
    aliases: ['rolebadge'],
    category: 'IMAGE',
    description: 'Create a neon verified role badge card.',
    usage: '.badge <label>',
    execute(ctx) {
      const label = ctx.rawArgs || 'VERIFIED ADMIN';
      return {
        text: `◈ *NEON BADGE RENDERED*`,
        imageSvg: makeCyberSvg(label.toUpperCase(), `Issued by ${db.getSettings().ownerName}`, 'OFFICIAL BADGE', '#39FF14', '#00E5FF'),
      };
    },
  },
  {
    name: 'card',
    aliases: ['profilecard'],
    category: 'IMAGE',
    description: 'Generate a sleek cyber profile card graphic.',
    usage: '.card <name | role>',
    execute(ctx) {
      const [name, role] = (ctx.rawArgs || `${ctx.senderName} | Bot Operator`).split('|').map((s) => s.trim());
      return {
        text: `◈ *PROFILE CARD READY*`,
        imageSvg: makeCyberSvg(name, role || 'BWD-XMD V4 Operator', 'IDENTITY CARD', '#A020F0', '#FF00AA'),
      };
    },
  },
  {
    name: 'poster',
    aliases: ['eventposter'],
    category: 'IMAGE',
    description: 'Create a futuristic event or launch poster SVG.',
    usage: '.poster <event title | date>',
    execute(ctx) {
      const [ev, date] = (ctx.rawArgs || 'AFRO CYBER NIGHT | THIS FRIDAY 9PM').split('|').map((s) => s.trim());
      return {
        text: `◈ *EVENT POSTER GENERATED*`,
        imageSvg: makeCyberSvg(ev, date || 'LIVE WORLDWIDE STREAM', 'LIVE EVENT', '#FF00AA', '#00E5FF'),
      };
    },
  },
  {
    name: 'palette',
    aliases: ['colors'],
    category: 'IMAGE',
    description: 'Generate a harmonious 5-color cyber palette preview.',
    usage: '.palette [theme]',
    execute(ctx) {
      const theme = ctx.rawArgs || 'Cyberpunk Neon';
      const colors = ['#050510', '#00E5FF', '#A020F0', '#FF00AA', '#39FF14'];
      const swatches = colors
        .map((c, i) => `<rect x="${40 + i * 145}" y="120" width="130" height="200" rx="10" fill="${c}" stroke="#FFFFFF33"/><text x="${105 + i * 145}" y="355" text-anchor="middle" font-family="monospace" font-size="16" fill="#FFFFFF">${c}</text>`)
        .join('');
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="400"><rect width="800" height="400" fill="#080B20"/><text x="40" y="70" font-family="sans-serif" font-size="28" font-weight="bold" fill="#FFFFFF">${esc(theme)} Palette</text>${swatches}</svg>`;
      return { text: `◈ *COLOR PALETTE (${theme})*\n${colors.join(' · ')}`, imageSvg: svg };
    },
  },
  {
    name: 'gradientimg',
    aliases: ['gradbanner'],
    category: 'IMAGE',
    description: 'Render a custom two-color gradient banner.',
    usage: '.gradientimg <#hex1> <#hex2> [title]',
    execute(ctx) {
      const c1 = /^#[0-9a-f]{6}$/i.test(ctx.args[0] || '') ? ctx.args[0] : '#00E5FF';
      const c2 = /^#[0-9a-f]{6}$/i.test(ctx.args[1] || '') ? ctx.args[1] : '#FF00AA';
      const title = ctx.args.slice(2).join(' ') || 'BWD-XMD V4';
      return {
        text: `◈ *GRADIENT RENDERED* (${c1} -> ${c2})`,
        imageSvg: makeCyberSvg(title, `${c1} → ${c2}`, 'CUSTOM GRADIENT', c1, c2),
      };
    },
  },
  {
    name: 'watermark',
    aliases: ['stamp'],
    category: 'IMAGE',
    description: 'Create a watermarked cyber preview graphic.',
    usage: '.watermark <brand text>',
    execute(ctx) {
      const mark = ctx.rawArgs || 'BWD-XMD V4';
      return {
        text: `◈ *WATERMARK PREVIEW*\n▣ Mark: ${mark}`,
        imageSvg: makeCyberSvg(mark, 'Protected Digital Stamp', 'WATERMARK'),
      };
    },
  },
  {
    name: 'frame',
    aliases: ['hudframe'],
    category: 'IMAGE',
    description: 'Render a tactical HUD border graphic with text.',
    usage: '.frame <text>',
    execute(ctx) {
      const text = ctx.rawArgs || 'SYSTEM ONLINE';
      return {
        text: `◈ *HUD FRAME RENDERED*`,
        imageSvg: makeCyberSvg(text, 'Telemetry Border HUD v4', 'HUD FRAME', '#39FF14', '#00E5FF'),
      };
    },
  },
  {
    name: 'thumbnail',
    aliases: ['thumb'],
    category: 'IMAGE',
    description: 'Generate a 16:9 video thumbnail title card.',
    usage: '.thumbnail <video title>',
    execute(ctx) {
      const title = ctx.rawArgs || 'TOP 10 AUTOMATION TRICKS';
      return {
        text: `◈ *THUMBNAIL CARD GENERATED*`,
        imageSvg: makeCyberSvg(title, 'HD 16:9 Visual Preview', 'THUMBNAIL', '#FF00AA', '#A020F0'),
      };
    },
  },
  {
    name: 'quoteimg',
    aliases: ['qcard'],
    category: 'IMAGE',
    description: 'Render any quote onto a sleek cyber graphic card.',
    usage: '.quoteimg <quote text>',
    execute(ctx) {
      const quote = ctx.rawArgs || ctx.quotedText || 'Build systems that run while you rest.';
      return {
        text: `◈ *QUOTE GRAPHIC RENDERED*`,
        imageSvg: makeCyberSvg(`"${quote.slice(0, 26)}"`, quote.slice(26, 80) || `— ${ctx.senderName}`, 'QUOTE CARD'),
      };
    },
  },
  {
    name: 'statcard',
    aliases: ['telemetrycard'],
    category: 'IMAGE',
    description: 'Render live bot statistics onto a visual telemetry card.',
    usage: '.statcard',
    execute() {
      const s = db.getSettings();
      const sessions = db.getSessions().length;
      return {
        text: `◈ *TELEMETRY CARD RENDERED*`,
        imageSvg: makeCyberSvg(s.botName, `Sessions: ${sessions} · Admins: ${db.getBotAdmins().length}/10`, 'LIVE STATS', '#00E5FF', '#39FF14'),
      };
    },
  },
  {
    name: 'certificate',
    aliases: ['cert'],
    category: 'IMAGE',
    description: 'Generate an achievement certificate card.',
    usage: '.certificate <recipient name | achievement>',
    execute(ctx) {
      const [name, ach] = (ctx.rawArgs || `${ctx.senderName} | Verified Automation Specialist`).split('|').map((s) => s.trim());
      return {
        text: `◈ *CERTIFICATE ISSUED*`,
        imageSvg: makeCyberSvg(name, ach || 'Verified Excellence', 'CERTIFICATE', '#39FF14', '#A020F0'),
      };
    },
  },
  {
    name: 'stickermeta',
    aliases: ['packmeta'],
    category: 'IMAGE',
    description: 'Set your preferred sticker pack name metadata.',
    usage: '.stickermeta <pack name>',
    execute(ctx) {
      const pack = ctx.rawArgs.trim();
      if (!pack) {
        return { text: `Current sticker pack name: *${db.getUserPrefs(ctx.sender).stickerPack || 'BWD-XMD V4'}*` };
      }
      db.setUserPref(ctx.sender, 'stickerPack', pack.slice(0, 40));
      return { text: `◈ *STICKER PACK UPDATED*\nPack name set to *${pack.slice(0, 40)}*.` };
    },
  },
  {
    name: 'ascii',
    aliases: ['asciibanner'],
    category: 'IMAGE',
    description: 'Format short text into clean cyber ASCII frame.',
    usage: '.ascii <text>',
    execute(ctx) {
      const t = (ctx.rawArgs || 'BWD-XMD V4').toUpperCase().slice(0, 24);
      const border = '═'.repeat(t.length + 4);
      return { text: `\`\`\`\n╔${border}╗\n║  ${t}  ║\n╚${border}╝\n\`\`\`` };
    },
  },
  {
    name: 'colorinfo',
    aliases: ['hexinfo'],
    category: 'IMAGE',
    description: 'Convert hex color into RGB components.',
    usage: '.colorinfo <#00E5FF>',
    execute(ctx) {
      const hex = (ctx.args[0] || '#00E5FF').replace('#', '');
      if (!/^[0-9a-f]{6}$/i.test(hex)) {
        return { text: `Usage: ${ctx.prefix}colorinfo #00E5FF`, isError: true };
      }
      const r = parseInt(hex.slice(0, 2), 16);
      const g = parseInt(hex.slice(2, 4), 16);
      const b = parseInt(hex.slice(4, 6), 16);
      return { text: `◈ *COLOR INSPECTOR (#${hex.toUpperCase()})*\n▣ RGB: rgb(${r}, ${g}, ${b})` };
    },
  },
  {
    name: 'svgicon',
    aliases: ['iconcard'],
    category: 'IMAGE',
    description: 'Render a crisp geometric cyber icon graphic.',
    usage: '.svgicon [label]',
    execute(ctx) {
      const label = ctx.rawArgs || 'NODE';
      return {
        text: `◈ *VECTOR ICON GENERATED*`,
        imageSvg: makeCyberSvg(label.toUpperCase(), 'Vector SVG Symbol', 'SVG ICON'),
      };
    },
  },
  {
    name: 'menuimg',
    aliases: ['nextbanner'],
    category: 'IMAGE',
    description: 'Rotate and display the next menu banner image without repeats.',
    usage: '.menuimg',
    execute() {
      const img = menuMediaManager.pickNextMenuImage();
      if (!img) return { text: 'No menu images found.', isError: true };
      return {
        text: `◈ *MENU BANNER ROTATION*\n▣ ${img.title} (${img.id})`,
        imageFilePath: menuMediaManager.getImageFilePath(img) || undefined,
        imageUrl: img.url,
      };
    },
  },
  {
    name: 'gallery',
    aliases: ['banners'],
    category: 'IMAGE',
    description: 'Inspect the 52-image banner pool inventory.',
    usage: '.gallery',
    execute() {
      const imgs = menuMediaManager.listImages();
      return {
        text: [
          `◈ *MENU BANNER GALLERY (${imgs.length} ASSETS)*`,
          ...imgs.slice(0, 15).map((i, idx) => `${idx + 1}. ${i.title} [${i.id}]`),
          imgs.length > 15 ? `...and ${imgs.length - 15} more rotating assets.` : '',
        ]
          .filter(Boolean)
          .join('\n'),
      };
    },
  },

  // ================= WHATSAPP AUTOMATION (25) =================
  {
    name: 'autoread',
    aliases: ['readreceipt'],
    category: 'PRIVACY',
    description: 'Toggle automatic read receipts on incoming WhatsApp messages.',
    usage: '.autoread <on|off|status>',
    ownerOnly: true,
    execute(ctx) {
      const flag = (ctx.args[0] || 'status').toLowerCase();
      if (flag === 'status') {
        return { text: `◈ *AUTO READ*\nStatus: *${db.getSettings().autoReadEnabled ? 'ON' : 'OFF'}*` };
      }
      const next = flag === 'on' ? true : flag === 'off' ? false : !db.getSettings().autoReadEnabled;
      db.updateSettings({ autoReadEnabled: next });
      return { text: `◈ *AUTO READ*\nAutomatic read receipts are now *${next ? 'ON' : 'OFF'}*.` };
    },
  },
  {
    name: 'autorecord',
    aliases: ['recording'],
    category: 'PRIVACY',
    description: 'Toggle automatic voice-recording presence indicator.',
    usage: '.autorecord <on|off|status>',
    ownerOnly: true,
    execute(ctx) {
      const flag = (ctx.args[0] || 'status').toLowerCase();
      if (flag === 'status') {
        return { text: `◈ *AUTO RECORD PRESENCE*\nStatus: *${db.getSettings().autoRecordEnabled ? 'ON' : 'OFF'}*` };
      }
      const next = flag === 'on' ? true : flag === 'off' ? false : !db.getSettings().autoRecordEnabled;
      db.updateSettings({ autoRecordEnabled: next });
      return { text: `◈ *AUTO RECORD PRESENCE*\nRecording indicator is now *${next ? 'ON' : 'OFF'}*.` };
    },
  },
  {
    name: 'unknown',
    aliases: ['unknowns'],
    category: 'CONTACTS',
    description: 'List detected unknown/first-time contacts.',
    usage: '.unknown',
    adminOnly: true,
    execute() {
      const list = db.getUnknownContacts();
      if (list.length === 0) {
        return { text: '◈ *UNKNOWN CONTACTS*\nNo first-time/unsaved DM contacts detected yet.' };
      }
      return {
        text: [
          `◈ *UNKNOWN CONTACTS DETECTED (${list.length})*`,
          ...list.slice(0, 15).map((c, i) => `${i + 1}. +${c.phone}${c.pushName ? ` (${c.pushName})` : ''} — ${c.messageCount} msg(s)`),
        ].join('\n'),
      };
    },
  },
  {
    name: 'unknownreply',
    aliases: ['autounknown'],
    category: 'SETTINGS',
    description: 'Toggle automatic welcome message for unknown DM numbers.',
    usage: '.unknownreply <on|off|status>',
    ownerOnly: true,
    execute(ctx) {
      const flag = (ctx.args[0] || 'status').toLowerCase();
      if (flag === 'status') {
        return { text: `◈ *UNKNOWN CONTACT AUTO-REPLY*\nStatus: *${db.getSettings().unknownAutoReply ? 'ON' : 'OFF'}*` };
      }
      const next = flag === 'on' ? true : flag === 'off' ? false : !db.getSettings().unknownAutoReply;
      db.updateSettings({ unknownAutoReply: next });
      return { text: `◈ *UNKNOWN CONTACT AUTO-REPLY*\nStatus updated to *${next ? 'ON' : 'OFF'}*.` };
    },
  },
  {
    name: 'welcomemsg',
    aliases: ['setunknownmsg'],
    category: 'SETTINGS',
    description: 'Set the custom greeting message sent to unknown contacts.',
    usage: '.welcomemsg <message text>',
    ownerOnly: true,
    execute(ctx) {
      if (!ctx.rawArgs) {
        return { text: `Current Unknown Welcome Message:\n"${db.getSettings().unknownWelcomeMessage}"` };
      }
      db.updateSettings({ unknownWelcomeMessage: ctx.rawArgs.slice(0, 260) });
      return { text: `◈ *UNKNOWN WELCOME MESSAGE UPDATED*\n"${ctx.rawArgs.slice(0, 260)}"` };
    },
  },
  {
    name: 'unknowndelay',
    aliases: ['welcomedelay'],
    category: 'SETTINGS',
    description: 'Configure delay (ms) before replying to first-time unknown contacts.',
    usage: '.unknowndelay <ms 400-5000>',
    ownerOnly: true,
    execute(ctx) {
      const ms = Number(ctx.args[0]);
      if (!Number.isFinite(ms) || ms < 400 || ms > 5000) {
        return { text: `Current delay: *${db.getSettings().unknownDelayMs} ms*\nUsage: ${ctx.prefix}unknowndelay 1200`, isError: true };
      }
      db.updateSettings({ unknownDelayMs: Math.round(ms) });
      return { text: `◈ *UNKNOWN REPLY DELAY*\nUpdated to *${Math.round(ms)} ms*.` };
    },
  },
  {
    name: 'unsaved',
    aliases: ['newcontacts'],
    category: 'CONTACTS',
    description: 'View unreviewed first-time DM numbers awaiting greeting or triage.',
    usage: '.unsaved',
    adminOnly: true,
    execute() {
      const list = db.getUnknownContacts().filter((c) => !c.reviewed);
      return {
        text: list.length
          ? [`◈ *UNREVIEWED CONTACTS (${list.length})*`, ...list.slice(0, 15).map((c) => `• +${c.phone} (${c.pushName || 'Unknown'})`)].join('\n')
          : '◈ *UNREVIEWED CONTACTS*\nAll detected contacts have been reviewed.',
      };
    },
  },
  {
    name: 'chatinfo',
    aliases: ['cinfo'],
    category: 'PRIVACY',
    description: 'Inspect metadata for the current chat session.',
    usage: '.chatinfo',
    execute(ctx) {
      return {
        text: [
          '◈ *ACTIVE CHAT INFO*',
          `▣ Chat JID: ${ctx.chatJid}`,
          `◇ Type: ${ctx.isGroup ? 'Group Chat' : 'Direct Message'}`,
          `◇ Source: ${ctx.source.toUpperCase()}`,
          `◇ Caller Role: ${ctx.isOwner ? 'Owner' : ctx.isVerifiedBotAdmin ? 'Verified Admin' : ctx.isAdmin ? 'Admin' : 'Member'}`,
        ].join('\n'),
      };
    },
  },
  {
    name: 'msginfo',
    aliases: ['mdata'],
    category: 'PRIVACY',
    description: 'Inspect metadata of the current or quoted message.',
    usage: '.msginfo [reply to message]',
    execute(ctx) {
      return {
        text: [
          '◈ *MESSAGE DIAGNOSTICS*',
          `▣ Sender: ${ctx.senderName} (${ctx.sender})`,
          `◇ Has Quoted Text: ${ctx.quotedText ? 'YES' : 'NO'}`,
          `◇ Media Attached: ${ctx.mediaType || 'None'}`,
        ].join('\n'),
      };
    },
  },
  {
    name: 'schedulemsg',
    aliases: ['schedmsg'],
    category: 'SETTINGS',
    description: 'Schedule a future WhatsApp or console announcement.',
    usage: '.schedulemsg <minutes_from_now> <message>',
    adminOnly: true,
    execute(ctx) {
      const mins = Number(ctx.args[0]);
      const msg = ctx.args.slice(1).join(' ');
      if (!Number.isFinite(mins) || mins < 1 || mins > 10080 || !msg) {
        return { text: `Usage: ${ctx.prefix}schedulemsg <minutes 1-10080> <message>`, isError: true };
      }
      const task = db.addScheduledTask({
        targetJid: ctx.chatJid,
        message: msg,
        runAt: Date.now() + Math.round(mins) * 60_000,
        sessionPhone: ctx.sessionPhone,
        createdBy: ctx.sender,
      });
      return {
        text: `◈ *MESSAGE SCHEDULED*\n▣ ID: ${task.id}\n◇ Deliver in: ${Math.round(mins)} min(s)\n◇ Text: ${msg}`,
      };
    },
  },
  {
    name: 'scheduled',
    aliases: ['tasks'],
    category: 'SETTINGS',
    description: 'List pending and recently completed scheduled tasks.',
    usage: '.scheduled',
    adminOnly: true,
    execute() {
      const tasks = db.getScheduledTasks();
      if (tasks.length === 0) return { text: '◈ *SCHEDULED TASKS*\nNo scheduled tasks found.' };
      return {
        text: [
          `◈ *SCHEDULED TASKS (${tasks.length})*`,
          ...tasks.slice(0, 12).map((t) => `• ${t.id} [${t.status.toUpperCase()}] — ${t.message.slice(0, 42)}`),
        ].join('\n'),
      };
    },
  },
  {
    name: 'cancelschedule',
    aliases: ['delschedule'],
    category: 'SETTINGS',
    description: 'Cancel a scheduled task by ID.',
    usage: '.cancelschedule <task_id>',
    adminOnly: true,
    execute(ctx) {
      const id = ctx.args[0];
      if (!id) return { text: `Usage: ${ctx.prefix}cancelschedule <task_id>`, isError: true };
      const ok = db.removeScheduledTask(id);
      return { text: ok ? `Cancelled scheduled task ${id}.` : `Task ${id} not found.`, isError: !ok };
    },
  },
  {
    name: 'quiethours',
    aliases: ['dnd'],
    category: 'SETTINGS',
    description: 'Configure quiet hours window when non-admin commands pause.',
    usage: '.quiethours <on|off|status|set HH:MM HH:MM>',
    ownerOnly: true,
    execute(ctx) {
      const sub = (ctx.args[0] || 'status').toLowerCase();
      const s = db.getSettings();
      if (sub === 'status') {
        return {
          text: `◈ *QUIET HOURS*\nEnabled: *${s.quietHoursEnabled ? 'ON' : 'OFF'}*\nWindow: ${s.quietHoursStart} - ${s.quietHoursEnd}`,
        };
      }
      if (sub === 'on' || sub === 'off') {
        const next = sub === 'on';
        db.updateSettings({ quietHoursEnabled: next });
        return { text: `◈ *QUIET HOURS*\nQuiet hours are now *${next ? 'ON' : 'OFF'}*.` };
      }
      if (sub === 'set' && /^\d{2}:\d{2}$/.test(ctx.args[1] || '') && /^\d{2}:\d{2}$/.test(ctx.args[2] || '')) {
        db.updateSettings({ quietHoursEnabled: true, quietHoursStart: ctx.args[1], quietHoursEnd: ctx.args[2] });
        return { text: `◈ *QUIET HOURS UPDATED*\nActive from *${ctx.args[1]}* to *${ctx.args[2]}*.` };
      }
      return { text: `Usage: ${ctx.prefix}quiethours <on|off|status|set 23:00 06:00>`, isError: true };
    },
  },
  {
    name: 'reactmode',
    aliases: ['reactstyle'],
    category: 'SETTINGS',
    description: 'Switch auto-react emoji mode between fixed and random.',
    usage: '.reactmode <fixed|random>',
    ownerOnly: true,
    execute(ctx) {
      const mode = (ctx.args[0] || '').toLowerCase();
      if (mode !== 'fixed' && mode !== 'random') {
        return { text: `Current mode: *${db.getSettings().autoReactMode}*\nUsage: ${ctx.prefix}reactmode <fixed|random>`, isError: true };
      }
      db.updateSettings({ autoReactMode: mode });
      return { text: `◈ *AUTO-REACT MODE*\nSet to *${mode.toUpperCase()}*.` };
    },
  },
  {
    name: 'setawaymsg',
    aliases: ['awaytext'],
    category: 'SETTINGS',
    description: 'Customize the Away GEORGE BUSH AI Brain banner note.',
    usage: '.setawaymsg <message>',
    ownerOnly: true,
    execute(ctx) {
      if (!ctx.rawArgs) return { text: `Usage: ${ctx.prefix}setawaymsg <away message>`, isError: true };
      db.updateSettings({ awayMessage: ctx.rawArgs.slice(0, 220) });
      return { text: `◈ *AWAY MESSAGE UPDATED*\n"${ctx.rawArgs.slice(0, 220)}"` };
    },
  },
  {
    name: 'autostatus',
    aliases: ['statusauto'],
    category: 'SETTINGS',
    description: 'Display combined WhatsApp status automation flags.',
    usage: '.autostatus',
    execute() {
      const s = db.getSettings();
      return {
        text: [
          '◈ *STATUS AUTOMATION SUITE*',
          `▣ Auto-View Status: *${s.autoViewStatusEnabled ? 'ON' : 'OFF'}*`,
          `◇ Auto-React Status: *${s.statusReactEnabled ? `ON (${s.statusReactEmoji})` : 'OFF'}*`,
          `◇ Status Log Save: *${s.statusSaveEnabled ? 'ON' : 'OFF'}*`,
        ].join('\n'),
      };
    },
  },
  {
    name: 'antiflood',
    aliases: ['floodshield'],
    category: 'GROUP',
    description: 'Toggle high-burst anti-flood protection in chats.',
    usage: '.antiflood <on|off|status>',
    adminOnly: true,
    execute(ctx) {
      const flag = (ctx.args[0] || 'status').toLowerCase();
      if (flag === 'status') {
        return { text: `◈ *ANTI-FLOOD SHIELD*\nStatus: *${db.getSettings().antiFloodEnabled ? 'ON' : 'OFF'}*` };
      }
      const next = flag === 'on' ? true : flag === 'off' ? false : !db.getSettings().antiFloodEnabled;
      db.updateSettings({ antiFloodEnabled: next });
      return { text: `◈ *ANTI-FLOOD SHIELD*\nSet to *${next ? 'ON' : 'OFF'}*.` };
    },
  },
  {
    name: 'floodlimit',
    aliases: ['setflood'],
    category: 'GROUP',
    description: 'Set burst message count threshold for anti-flood.',
    usage: '.floodlimit <4-30>',
    ownerOnly: true,
    execute(ctx) {
      const n = Number(ctx.args[0]);
      if (!Number.isFinite(n) || n < 4 || n > 30) {
        return { text: `Current limit: *${db.getSettings().antiFloodLimit}*\nUsage: ${ctx.prefix}floodlimit 10`, isError: true };
      }
      db.updateSettings({ antiFloodLimit: Math.round(n) });
      return { text: `◈ *ANTI-FLOOD LIMIT*\nSet to *${Math.round(n)} messages*.` };
    },
  },
  {
    name: 'botpresence',
    aliases: ['presence'],
    category: 'SETTINGS',
    description: 'Show typing, recording, and read-receipt automation status.',
    usage: '.botpresence',
    execute() {
      const s = db.getSettings();
      return {
        text: [
          '◈ *PRESENCE ENGINE*',
          `▣ Auto-Typing: ${s.autoTypingEnabled ? 'ON' : 'OFF'}`,
          `◇ Auto-Record: ${s.autoRecordEnabled ? 'ON' : 'OFF'}`,
          `◇ Auto-Read: ${s.autoReadEnabled ? 'ON' : 'OFF'}`,
        ].join('\n'),
      };
    },
  },
  {
    name: 'automation',
    aliases: ['autoflows'],
    category: 'SETTINGS',
    description: 'Overview of all 24/7 WhatsApp automation subsystems.',
    usage: '.automation',
    execute() {
      const s = db.getSettings();
      return {
        text: [
          '◈ *24/7 AUTOMATION OVERVIEW*',
          `▣ ${s.ownerName} AI Brain: ${s.aiBrainEnabled ? 'ON' : 'OFF'} (Away: ${s.awayModeEnabled ? 'ON' : 'OFF'})`,
          `◇ Unknown Contact Reply: ${s.unknownAutoReply ? 'ON' : 'OFF'} (${s.unknownDelayMs}ms)`,
          `◇ Anti-Call: ${s.antiCallEnabled ? 'ON' : 'OFF'} · Anti-Delete: ${s.antiDeleteEnabled ? 'ON' : 'OFF'}`,
          `◇ Anti-Link: ${s.antiLinkEnabled ? 'ON' : 'OFF'} · Anti-Flood: ${s.antiFloodEnabled ? 'ON' : 'OFF'}`,
          `◇ Quiet Hours: ${s.quietHoursEnabled ? `${s.quietHoursStart}-${s.quietHoursEnd}` : 'OFF'}`,
        ].join('\n'),
      };
    },
  },
  {
    name: 'autoaudit',
    aliases: ['autologs'],
    category: 'SETTINGS',
    description: 'View recent automated trigger logs.',
    usage: '.autoaudit',
    adminOnly: true,
    execute() {
      const logs = db.getLogs(40).filter((l) => l.source === 'automation' || l.source === 'security').slice(0, 10);
      return {
        text: logs.length
          ? ['◈ *RECENT AUTOMATION EVENTS*', ...logs.map((l) => `• [${l.level.toUpperCase()}] ${l.message}`)].join('\n')
          : '◈ *RECENT AUTOMATION EVENTS*\nNo automation triggers logged yet.',
      };
    },
  },
  {
    name: 'digest',
    aliases: ['dailyreport'],
    category: 'SETTINGS',
    description: 'Generate a live operational digest across sessions, users, and AI.',
    usage: '.digest',
    execute() {
      const analytics = db.getAnalyticsSummary();
      const sessions = db.getSessions();
      return {
        text: [
          '◈ *BWD-XMD V4 OPERATIONAL DIGEST*',
          `▣ Connected Sessions: ${sessions.filter((s) => s.status === 'connected').length}/${sessions.length}`,
          `◇ Tracked Contacts: ${analytics.totalUsers} · Unknowns: ${analytics.unknownContactCount}`,
          `◇ Commands Run: ${analytics.topCommands.reduce((a, b) => a + b.count, 0)}`,
          `◇ AI Queries: ${analytics.aiStats.totalRequests} · Warnings Active: ${db.getAllWarningsSummary().warnedUsers.length}`,
        ].join('\n'),
      };
    },
  },
  {
    name: 'reminder',
    aliases: ['remind'],
    category: 'TOOLS',
    description: 'Set a timed reminder inside the current chat.',
    usage: '.reminder <minutes> <note>',
    execute(ctx) {
      const mins = Number(ctx.args[0]);
      const note = ctx.args.slice(1).join(' ');
      if (!Number.isFinite(mins) || mins < 1 || mins > 1440 || !note) {
        return { text: `Usage: ${ctx.prefix}reminder <minutes 1-1440> <reminder note>`, isError: true };
      }
      const task = db.addScheduledTask({
        targetJid: ctx.chatJid,
        message: `⏰ *REMINDER FOR ${ctx.senderName}:* ${note}`,
        runAt: Date.now() + Math.round(mins) * 60_000,
        sessionPhone: ctx.sessionPhone,
        createdBy: ctx.sender,
      });
      return { text: `⏰ *REMINDER SET (${task.id})*\nWill remind in ${Math.round(mins)} minute(s): "${note}"` };
    },
  },
  {
    name: 'autostatusdelay',
    aliases: ['statuscooldown'],
    category: 'SETTINGS',
    description: 'Inspect status reaction throttling safeguards.',
    usage: '.autostatusdelay',
    execute() {
      return {
        text: '◈ *STATUS RATE GUARD*\nStatus reactions are rate-limited to max 10 status reactions per minute per linked WhatsApp number to protect account health.',
      };
    },
  },
  {
    name: 'resetauto',
    aliases: ['defaultauto'],
    category: 'SETTINGS',
    description: 'Reset automation flags to safe balanced defaults (owner only).',
    usage: '.resetauto',
    ownerOnly: true,
    execute() {
      db.updateSettings({
        autoTypingEnabled: true,
        autoReadEnabled: false,
        autoRecordEnabled: false,
        autoReactEnabled: false,
        quietHoursEnabled: false,
        unknownAutoReply: false,
      });
      return { text: '◈ *AUTOMATION RESET*\nAll presence & background automation flags restored to balanced defaults.' };
    },
  },
];
