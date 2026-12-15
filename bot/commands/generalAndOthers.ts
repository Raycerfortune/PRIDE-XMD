import os from 'os';
import { BOT_STARTED_AT } from '../config.js';
import { audioManager } from '../lib/audioManager.js';
import { commandRegistry } from '../lib/commandRegistry.js';
import { getCommandEmoji } from '../lib/commandSummaries.js';
import { db } from '../lib/database.js';
import { buildMenuResponse, generateCategoryDirectory } from '../lib/menuGenerator.js';
import { menuMediaManager } from '../lib/menuMediaManager.js';
import { getOrRenderMenuMotionVideo } from '../lib/menuMotionEngine.js';
import { menuStateManager } from '../lib/menuStateManager.js';
import { formatUptime, normalizePhoneNumber } from '../lib/utilities.js';
import type { BotCommand } from '../types.js';

export type PairingHook = (phone: string) => Promise<{ ok: boolean; code?: string; error?: string }>;
let activePairingHook: PairingHook | null = null;

export function registerPairingHook(hook: PairingHook): void {
  activePairingHook = hook;
}

export const generalAndOthersCommands: BotCommand[] = [
  // GENERAL MENU
  {
    name: 'menu',
    aliases: ['m', 'allmenu'],
    category: 'MESSAGING',
    description: 'Display BWD-XMD 16-category interactive menu or inspect a single category + rotating media.',
    usage: '.menu [1-16 | category | 0]',
    async execute(ctx) {
      const rateCheck = menuStateManager.checkMenuRateLimit(
        ctx.chatJid,
        ctx.sender,
        Boolean(ctx.isOwner || ctx.isVerifiedBotAdmin)
      );
      if (!rateCheck.allowed) {
        return {
          text: `⏳ Menu rate limit reached. Please wait ${rateCheck.retryAfterSec}s before requesting the menu again.`,
          isError: true,
        };
      }

      let page = 1;
      let language: string | undefined;
      const filterTokens: string[] = [];

      for (let i = 0; i < ctx.args.length; i++) {
        const arg = ctx.args[i];
        const lower = arg.toLowerCase();
        if (lower === 'page' && ctx.args[i + 1]) {
          page = Math.max(1, Number(ctx.args[++i]) || 1);
        } else if (lower === 'lang' && ctx.args[i + 1]) {
          language = ctx.args[++i].toLowerCase();
        } else if (lower === '0' || lower === 'back' || lower === 'main' || lower === 'all') {
          filterTokens.length = 0;
          break;
        } else {
          filterTokens.push(arg);
        }
      }

      const filter = filterTokens.join(' ').trim() || undefined;
      const senderRole = ctx.isOwner
        ? 'OWNER / GENERATOR'
        : ctx.isVerifiedBotAdmin
          ? 'VERIFIED BOT ADMIN'
          : ctx.isAdmin
            ? 'GROUP ADMIN'
            : 'MEMBER';

      const built = buildMenuResponse({
        filter,
        page,
        language,
        senderName: ctx.senderName,
        senderId: ctx.sender,
        senderRole,
        prefix: ctx.prefix,
      });

      if (built.resolvedCategory) {
        menuStateManager.setCategoryMenuState(ctx.chatJid, ctx.sender, built.resolvedCategory, page);
      } else if (!built.isInvalidFilter) {
        menuStateManager.setMainMenuState(ctx.chatJid, ctx.sender);
      }

      const menuImg = menuMediaManager.pickNextMenuImage();
      const imageFilePath = menuImg ? menuMediaManager.getImageFilePath(menuImg) || undefined : undefined;
      const track = audioManager.pickNextTrack('menu_mix');
      const video = audioManager.pickNextVideo();
      const allMenuImgs = menuMediaManager.listImages();
      const imgIdx = menuImg ? Math.max(0, allMenuImgs.findIndex((i) => i.id === menuImg.id)) : 0;
      const renderedMotion =
        !built.isInvalidFilter && menuImg
          ? await getOrRenderMenuMotionVideo(menuImg, imgIdx).catch(() => null)
          : null;

      const mediaLines = [
        track ? `🎵 *Audio:* ${track.title} [${(track.region || track.category).toUpperCase()}]` : '',
        renderedMotion ? `🎞️ *Motion Crest:* XMD Sky-Drop Flow (${menuImg?.title || 'Banner'})` : video ? `🎬 *Visual Reel:* ${video.title}` : '',
      ].filter(Boolean);

      const footerMarker = '┏━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┓';
      let finalText = built.text;
      if (mediaLines.length > 0) {
        const mediaBlock = mediaLines.join('\n');
        if (built.text.includes(footerMarker)) {
          finalText = built.text.replace(footerMarker, `${mediaBlock}\n\n${footerMarker}`);
        } else {
          finalText = `${built.text}\n\n${mediaBlock}`;
        }
      }

      return {
        text: finalText,
        audioTrack: track,
        audioMime: track ? audioManager.getTrackMime(track) : undefined,
        imageFilePath,
        imageUrl: menuImg?.url,
        videoBuffer: renderedMotion?.buffer,
        videoMime: renderedMotion?.mimeType,
        gifPlayback: renderedMotion ? true : undefined,
        menuView: built.menuView,
        isError: Boolean(built.isInvalidFilter),
        metadata: {
          title: renderedMotion ? `${menuImg?.title || 'BWD-XMD V4'} — XMD Drop Motion` : track?.title,
          fileName: renderedMotion
            ? renderedMotion.filename
            : track
              ? `${track.title.replace(/[^a-zA-Z0-9._-]+/g, '_')}.mp3`
              : undefined,
          preferRecipientDp: false,
          videoAssetId: video?.id,
          motionVideoUrl: renderedMotion?.url,
          splitLongCaption: true,
          menuNavView: built.menuView.view,
        },
      };
    },
  },
  {
    name: 'help',
    aliases: ['h', 'cmd'],
    category: 'MESSAGING',
    description: 'Help',
    usage: '.help [command]',
    execute(ctx) {
      const settings = db.getSettings();
      const target = ctx.args[0]?.replace(/^[.!]/, '');
      if (target) {
        const cmd = commandRegistry.find(target);
        if (!cmd) return { text: `Command "${ctx.prefix}${target}" not found.`, isError: true };
        return {
          text: [
            `◈ *${ctx.prefix}${cmd.name}* ${getCommandEmoji(cmd)}`,
            `◇ Category: ${cmd.category}`,
            `◇ Aliases: ${cmd.aliases.length ? cmd.aliases.map((a) => `${ctx.prefix}${a}`).join(', ') : 'None'}`,
            `◇ Usage: ${cmd.usage}`,
          ].join('\n'),
        };
      }
      return {
        text: [
          '┏━━━━━━━━━━━━━━━━━━━━━━┓',
          `⚡ *${settings.botName} — HELP*`,
          '┗━━━━━━━━━━━━━━━━━━━━━━┛',
          `▣ Prefix: ${ctx.prefix} (. / !)`,
          `✦ ${ctx.prefix}menu 📋`,
          `✦ ${ctx.prefix}list 📜`,
          `✦ ${ctx.prefix}categories 🗂️`,
          `✦ ${ctx.prefix}song 🎧`,
          `✦ ${ctx.prefix}video 🎬`,
          `✦ ${ctx.prefix}help ❓`,
          `✦ ${ctx.prefix}pairhelp 🔗`,
        ].join('\n'),
      };
    },
  },
  {
    name: 'list',
    aliases: ['cmds'],
    category: 'MESSAGING',
    description: 'Command list',
    usage: '.list [filter | page]',
    execute(ctx) {
      const settings = db.getSettings();
      const arg = (ctx.rawArgs || '').trim().toLowerCase();
      let all = commandRegistry.getAll().sort((a, b) => a.name.localeCompare(b.name));
      if (arg && !/^\d+$/.test(arg)) {
        all = all.filter(
          (c) =>
            c.name.includes(arg) ||
            c.category.toLowerCase().includes(arg) ||
            c.description.toLowerCase().includes(arg)
        );
      }
      const PAGE_SIZE = 75;
      const pageNum = /^\d+$/.test(arg) ? Math.max(1, Number(arg)) : 1;
      const totalPages = Math.max(1, Math.ceil(all.length / PAGE_SIZE));
      const slice = /^\d+$/.test(arg)
        ? all.slice((pageNum - 1) * PAGE_SIZE, pageNum * PAGE_SIZE)
        : all;

      const lines = [
        `◈ *${settings.botName} COMMANDS (${all.length})*`,
        ...slice.map((c) => `${getCommandEmoji(c)} ${ctx.prefix}${c.name}`),
      ];
      if (/^\d+$/.test(arg)) {
        lines.push(`\n📄 ${Math.min(pageNum, totalPages)}/${totalPages} · ${ctx.prefix}list <1-${totalPages}>`);
      }
      return { text: lines.join('\n') };
    },
  },
  {
    name: 'categories',
    aliases: ['cat', 'cats'],
    category: 'GENERAL',
    description: 'Display all BWD-XMD V4 command categories and counts.',
    usage: '.categories',
    execute() {
      return { text: generateCategoryDirectory() };
    },
  },
  {
    name: 'botinfo',
    aliases: ['info'],
    category: 'GENERAL',
    description: 'View live BWD-XMD V4 runtime, plugin count, and session status.',
    usage: '.botinfo',
    execute() {
      const settings = db.getSettings();
      const sessions = db.getSessions();
      const connected = sessions.filter((s) => s.status === 'connected').length;
      return {
        text: [
          '┏━━━━━━━━━━━━━━━━━━━━━━┓',
          `⚡ *${settings.botName} — BOT INFO*`,
          '┗━━━━━━━━━━━━━━━━━━━━━━┛',
          `◇ Name: ${settings.botName}`,
          `◇ Version: ${settings.version}`,
          `◇ Owner & Developer: ${settings.ownerName} (BUSH)`,
          `◇ Phone Number: ${settings.ownerNumber}`,
          `◇ Gmail: ${settings.ownerEmail}`,
          `◇ Creation Date: ${settings.createdDate}`,
          `◇ AI Brain: ${settings.ownerName} AI Brain`,
          `◇ Mode: ${settings.mode.toUpperCase()}`,
          `◇ Plugins: ${commandRegistry.count}`,
          `◇ Runtime: ${formatUptime(Date.now() - BOT_STARTED_AT)} (24/7 Keepalive)`,
          `◇ Registered Numbers: ${sessions.length} / ${settings.maxPairingSlots}`,
          `◇ Active WA Sessions: ${connected}`,
        ].join('\n'),
      };
    },
  },
  {
    name: 'about',
    aliases: ['prideai'],
    category: 'GENERAL',
    description: 'Read about BWD-XMD V4 creator bio, architecture, and media rotation.',
    usage: '.about',
    execute() {
      const settings = db.getSettings();
      const imageCount = menuMediaManager.listImages().length;
      const trackCount = audioManager.listAvailableTracks().length;
      return {
        text: [
          '┏━━━━━━━━━━━━━━━━━━━━━━┓',
          `⚡ *ABOUT ${settings.botName}*`,
          '┗━━━━━━━━━━━━━━━━━━━━━━┛',
          `▣ Owner & Dev   : ${settings.ownerName} (BUSH)`,
          `▣ Phone Number  : ${settings.ownerNumber}`,
          `▣ Gmail         : ${settings.ownerEmail}`,
          `▣ Creation Date : ${settings.createdDate}`,
          `▣ AI Brain      : ${settings.ownerName} AI Brain`,
          `▣ Version       : v${settings.version}`,
          '▣ Identity      : Futuristic Cyberpunk WhatsApp Automation Engine',
          `▣ Media Pool    : ${imageCount} menu banners · ${trackCount} tracks (Cyber + African + Rap)`,
          `▣ Commands      : ${commandRegistry.count} active plugins`,
          '▣ Security      : 10-Admin Area + N-Strike Unpaired Auto-Block',
          '▣ Privacy       : View-once & encrypted session standards respected.',
        ].join('\n'),
      };
    },
  },
  {
    name: 'features',
    aliases: ['capabilities'],
    category: 'GENERAL',
    description: 'Overview of BWD-XMD V4 core automation capabilities.',
    usage: '.features',
    execute() {
      const s = db.getSettings();
      return {
        text: [
          `◈ *${s.botName} CORE CAPABILITIES*`,
          '✦ Multi-Number Pairing Engine (50+ WhatsApp Sessions)',
          `✦ Personal Away Assistant (Text + Voice) for ${s.ownerName}`,
          '✦ 20-Source Exact-Match Smart Download Engine',
          '✦ Direct Chat/DM Anti-Delete Recovery & Encrypted Vault',
          '✦ Group Security, Anti-Spam, Anti-Link & Privacy Controls',
        ].join('\n'),
      };
    },
  },
  {
    name: 'rules',
    aliases: ['tos'],
    category: 'GENERAL',
    description: 'View bot usage rules and acceptable use guidelines.',
    usage: '.rules',
    execute() {
      return {
        text: [
          '◈ *BWD-XMD V4 USAGE GUIDELINES*',
          '1. Do not spam automated commands rapidly.',
          '2. Respect group admins and moderation rules.',
          '3. Never share private API keys or session credentials.',
        ].join('\n'),
      };
    },
  },

  // OTHERS MENU
  {
    name: 'ping',
    aliases: ['p', 'latency'],
    category: 'SYSTEM',
    description: 'Measure server command response latency.',
    usage: '.ping',
    execute() {
      const start = performance.now();
      const memMb = (process.memoryUsage().rss / 1024 / 1024).toFixed(1);
      const elapsed = Math.max(0.1, performance.now() - start).toFixed(2);
      return {
        text: `⚡ *BWD-XMD PONG*\n◇ Processing: ${elapsed} ms\n◇ Memory RSS: ${memMb} MB\n◇ Uptime: ${formatUptime(Date.now() - BOT_STARTED_AT)}`,
      };
    },
  },
  {
    name: 'alive',
    aliases: ['online'],
    category: 'SYSTEM',
    description: 'Confirm BWD-XMD is active and view live uptime (text-only; menu audio plays only on .menu).',
    usage: '.alive',
    execute() {
      const settings = db.getSettings();
      return {
        text: [
          '┏━━━━━━━━━━━━━━━━━━━━━━┓',
          `⚡ *${settings.botName} IS ALIVE* ⚡`,
          '┗━━━━━━━━━━━━━━━━━━━━━━┛',
          `◇ Slogan: ${settings.slogan}`,
          `◇ Runtime: ${formatUptime(Date.now() - BOT_STARTED_AT)}`,
          `◇ Prefixes: ${(settings.acceptedPrefixes || ['.', '!']).join(' ')} (Primary: ${settings.prefix})`,
          `◇ Mode: ${settings.mode.toUpperCase()} · Away Assistant: ${settings.awayModeEnabled ? 'ON' : 'OFF'}`,
          `◇ AI Brain: ${settings.aiBrainEnabled ? 'ON' : 'OFF'}`,
          `◇ Commands: ${commandRegistry.count}`,
        ].join('\n'),
      };
    },
  },
  {
    name: 'uptime',
    aliases: [],
    category: 'OTHERS',
    description: 'Show exact continuous Node.js server uptime.',
    usage: '.uptime',
    execute() {
      return { text: `◈ *SYSTEM UPTIME*\n${formatUptime(Date.now() - BOT_STARTED_AT)}` };
    },
  },
  {
    name: 'runtime',
    aliases: ['up'],
    category: 'OTHERS',
    description: 'Display live runtime duration and Node.js engine version.',
    usage: '.runtime',
    execute() {
      return {
        text: [
          '◈ *BWD-XMD V4 RUNTIME*',
          `▣ Active Uptime: ${formatUptime(Date.now() - BOT_STARTED_AT)}`,
          `◇ Node Runtime: ${process.version}`,
          `◇ Platform: ${process.platform} (${process.arch})`,
        ].join('\n'),
      };
    },
  },
  {
    name: 'version',
    aliases: ['ver'],
    category: 'OTHERS',
    description: 'Display current BWD-XMD V4 release version and capabilities.',
    usage: '.version',
    execute() {
      const s = db.getSettings();
      return {
        text: `◈ *BWD-XMD V4 VERSION*\n▣ Release: v${s.version}\n▣ Engine: Baileys Multi-Device + Gemini 4 Hydrogen`,
      };
    },
  },
  {
    name: 'system',
    aliases: ['sys', 'specs'],
    category: 'OTHERS',
    description: 'Display server CPU, memory, and media capacity diagnostics.',
    usage: '.system',
    execute() {
      const mem = process.memoryUsage();
      const rssMb = (mem.rss / 1024 / 1024).toFixed(1);
      const heapMb = (mem.heapUsed / 1024 / 1024).toFixed(1);
      const totalMemGb = (os.totalmem() / 1024 / 1024 / 1024).toFixed(1);
      return {
        text: [
          '◈ *BWD-XMD V4 SYSTEM TELEMETRY*',
          `▣ Host: ${os.platform()} ${os.arch()} · ${os.cpus().length} CPU(s)`,
          `◇ Memory RSS / Heap: ${rssMb} MB / ${heapMb} MB (Host ${totalMemGb} GB)`,
          `◇ Uptime: ${formatUptime(Date.now() - BOT_STARTED_AT)}`,
          `◇ Media Pool: ${menuMediaManager.listImages().length} Images · ${audioManager.listAvailableTracks().length} Tracks`,
        ].join('\n'),
      };
    },
  },
  {
    name: 'speed',
    aliases: ['bench'],
    category: 'OTHERS',
    description: 'Measure event-loop execution speed.',
    usage: '.speed',
    async execute() {
      const t0 = performance.now();
      await new Promise((r) => setTimeout(r, 1));
      const delta = (performance.now() - t0).toFixed(2);
      return { text: `◈ *EVENT LOOP SPEED*\n◇ Async tick: ${delta} ms` };
    },
  },
  {
    name: 'repo',
    aliases: ['githubrepo', 'source'],
    category: 'OTHERS',
    description: 'Display BWD-XMD V4 architecture and deployment details.',
    usage: '.repo',
    execute() {
      return {
        text: [
          '◈ *BWD-XMD V4 ARCHITECTURE*',
          '▣ Runtime: Node.js + TypeScript + Express + Baileys',
          '▣ Owner & Developer: GEORGE BUSH (BUSH)',
          '▣ Hosting: Render / Heroku / Cloud Run / Docker Ready',
          `▣ Active Plugins: ${commandRegistry.count}`,
        ].join('\n'),
      };
    },
  },
  {
    name: 'pair',
    aliases: ['paircode'],
    category: 'OTHERS',
    description: 'Request a live 8-digit WhatsApp pairing code for the owner account.',
    usage: '.pair <countrycode_number>',
    ownerOnly: true,
    async execute(ctx) {
      const raw = ctx.args[0];
      if (!raw) return { text: `Usage: ${ctx.prefix}pair <phone_with_country_code>\nExample: ${ctx.prefix}pair 14155552671`, isError: true };
      const parsed = normalizePhoneNumber(raw);
      if (!parsed.valid) return { text: parsed.error || 'Invalid phone number.', isError: true };
      if (!activePairingHook) {
        return { text: 'Pairing engine is still initializing.', isError: true };
      }
      const result = await activePairingHook(parsed.phone);
      if (!result.ok) {
        return { text: `◈ *PAIRING STATUS (${parsed.phone})*\n${result.error || 'Could not obtain pairing code.'}`, isError: true };
      }
      return {
        text: [
          '┏━━━━━━━━━━━━━━━━━━━━━━┓',
          '⚡ 𝐖𝐇𝐀𝐓𝐒𝐀𝐏𝐏 𝐏𝐀𝐈𝐑𝐈𝐍𝐆 𝐂𝐎𝐃𝐄',
          '┗━━━━━━━━━━━━━━━━━━━━━━┛',
          `◇ Phone: +${parsed.phone}`,
          `▣ Code: *${result.code}*`,
          '◇ Open WhatsApp > Linked Devices > Link with phone number instead.',
        ].join('\n'),
      };
    },
  },
  {
    name: 'pairlist',
    aliases: ['sessions', 'numbers'],
    category: 'OTHERS',
    description: 'List registered WhatsApp numbers and their connection status.',
    usage: '.pairlist',
    execute() {
      const sessions = db.getSessions();
      const settings = db.getSettings();
      if (sessions.length === 0) {
        return { text: `No phone numbers registered yet. Capacity: ${settings.maxPairingSlots} slots.` };
      }
      const lines = [
        `◈ *PAIRING REGISTRY (${sessions.length}/${settings.maxPairingSlots})*`,
        ...sessions.slice(0, 30).map((s, i) => `${i + 1}. +${s.phone} — ${s.status.toUpperCase()}${s.pairingCodeFormatted ? ` [${s.pairingCodeFormatted}]` : ''}`),
      ];
      if (sessions.length > 30) {
        lines.push(`...and ${sessions.length - 30} more numbers in console.`);
      }
      return { text: lines.join('\n') };
    },
  },
];
