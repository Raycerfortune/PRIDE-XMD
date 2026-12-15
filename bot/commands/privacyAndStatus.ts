import { db } from '../lib/database.js';
import { normalizePhoneNumber } from '../lib/utilities.js';
import type { BotCommand } from '../types.js';

export type LogoutHook = (phone?: string) => Promise<{ ok: boolean; message: string }>;
let activeLogoutHook: LogoutHook | null = null;

export function registerLogoutHook(hook: LogoutHook): void {
  activeLogoutHook = hook;
}

export const privacyAndStatusCommands: BotCommand[] = [
  // PRIVACY & AUTOMATION MENU
  {
    name: 'vv',
    aliases: ['viewonce'],
    category: 'PRIVACY',
    description: 'Display instructions for viewing view-once messages through WhatsApp safely.',
    usage: '.vv',
    execute() {
      return {
        text: [
          '◈ *VIEW-ONCE PRIVACY ASSISTANT*',
          '1. Open the WhatsApp chat containing the view-once photo, video, or voice note.',
          '2. Tap the rounded "1" media bubble once to view it directly inside WhatsApp.',
          '3. After closing it, WhatsApp permanently locks the message per sender privacy controls.',
          '',
          '◇ Privacy Notice: PRIDE AI respects WhatsApp end-to-end view-once protections and never bypasses or secretly copies protected media.',
        ].join('\n'),
      };
    },
  },
  {
    name: 'vvhelp',
    aliases: ['viewoncehelp'],
    category: 'PRIVACY',
    description: 'Explain how WhatsApp view-once privacy and restrictions work.',
    usage: '.vvhelp',
    execute(ctx) {
      return {
        text: [
          '┏━━━━━━━━━━━━━━━━━━━━━━┓',
          '⚡ 𝐕𝐈𝐄𝐖-𝐎𝐍𝐂𝐄 𝐈𝐍𝐅𝐎 & 𝐇𝐄𝐋𝐏',
          '┗━━━━━━━━━━━━━━━━━━━━━━┛',
          '▣ What is View-Once?',
          'Media sent with WhatsApp View-Once can only be opened a single time and cannot be forwarded, saved, starred, or exported.',
          '',
          '▣ Why PRIDE AI Does Not Bypass It:',
          'Bypassing view-once privacy violates sender consent and WhatsApp security design.',
          `Use ${ctx.prefix}vv anytime for standard viewing steps.`,
        ].join('\n'),
      };
    },
  },
  {
    name: 'pairhelp',
    aliases: ['linkhelp'],
    category: 'PRIVACY',
    description: 'Display step-by-step WhatsApp Linked Devices pairing instructions.',
    usage: '.pairhelp',
    execute(ctx) {
      return {
        text: [
          '┏━━━━━━━━━━━━━━━━━━━━━━┓',
          '⚡ 𝐏𝐑𝐈𝐃𝐄 𝐀𝐈 — 𝐏𝐀𝐈𝐑𝐈𝐍𝐆 𝐆𝐔𝐈𝐃𝐄',
          '┗━━━━━━━━━━━━━━━━━━━━━━┛',
          `1. Owner runs: ${ctx.prefix}pair <countrycode_number> (e.g. ${ctx.prefix}pair 14155552671)`,
          '2. PRIDE AI connects to WhatsApp multi-device servers and generates a real 8-character pairing code.',
          '3. On your phone, open WhatsApp > Settings > Linked Devices > Link a Device.',
          '4. Tap "Link with phone number instead" and enter the 8-character code before it expires.',
          '',
          `▣ Useful commands: ${ctx.prefix}session · ${ctx.prefix}pairlist · ${ctx.prefix}logout`,
        ].join('\n'),
      };
    },
  },
  {
    name: 'session',
    aliases: ['sessionstatus', 'connstatus'],
    category: 'PRIVACY',
    description: 'Display active WhatsApp session connection status.',
    usage: '.session [phone]',
    execute(ctx) {
      const sessions = db.getSessions();
      const targetPhone = ctx.args[0] ? normalizePhoneNumber(ctx.args[0]).phone : ctx.sessionPhone;
      if (targetPhone) {
        const s = sessions.find((rec) => rec.phone === targetPhone);
        if (!s) {
          return { text: `No session record found for +${targetPhone}.`, isError: true };
        }
        return {
          text: [
            '◈ *WHATSAPP SESSION STATUS*',
            `▣ Phone: +${s.phone}`,
            `◇ Label: ${s.label}`,
            `◇ State: ${s.status.toUpperCase()}`,
            `◇ Connected Name: ${s.connectedName || 'Not Linked'}`,
            `◇ Messages Handled: ${s.messagesHandled}`,
            s.lastError ? `◇ Note: ${s.lastError}` : '',
          ]
            .filter(Boolean)
            .join('\n'),
        };
      }

      const connected = sessions.filter((s) => s.status === 'connected');
      const ready = sessions.filter((s) => s.status === 'pairing_ready');
      return {
        text: [
          '◈ *PRIDE AI SESSION OVERVIEW*',
          `▣ Total Registered: ${sessions.length}`,
          `▣ Connected Active: ${connected.length}`,
          `▣ Awaiting Link: ${ready.length}`,
          ...(connected.slice(0, 10).map((s) => `✦ +${s.phone} (${s.connectedName || s.label}) — CONNECTED`)),
        ].join('\n'),
      };
    },
  },
  {
    name: 'logout',
    aliases: ['disconnect', 'unpair'],
    category: 'PRIVACY',
    description: 'Securely disconnect the owner linked WhatsApp session.',
    usage: '.logout [phone]',
    ownerOnly: true,
    async execute(ctx) {
      const targetPhone = ctx.args[0] ? normalizePhoneNumber(ctx.args[0]).phone : ctx.sessionPhone;
      if (!activeLogoutHook) {
        return { text: 'Session manager is not initialized yet.', isError: true };
      }
      const res = await activeLogoutHook(targetPhone);
      return {
        text: `◈ *SESSION LOGOUT*\n${res.message}`,
        isError: !res.ok,
      };
    },
  },
  {
    name: 'autotyping',
    aliases: ['typing'],
    category: 'PRIVACY',
    description: 'Configure automatic typing presence indicator before replies.',
    usage: '.autotyping <on|off|status>',
    ownerOnly: true,
    execute(ctx) {
      const arg = (ctx.args[0] || 'status').toLowerCase();
      const current = db.getSettings().autoTypingEnabled;
      if (arg === 'status') {
        return { text: `◈ *AUTO TYPING*\nStatus: *${current ? 'ON' : 'OFF'}*` };
      }
      if (arg !== 'on' && arg !== 'off') {
        return { text: `Usage: ${ctx.prefix}autotyping <on|off|status>`, isError: true };
      }
      const next = arg === 'on';
      db.updateSettings({ autoTypingEnabled: next });
      return { text: `◈ *AUTO TYPING UPDATED*\nTyping indicator is now *${next ? 'ON' : 'OFF'}*.` };
    },
  },
  {
    name: 'autoreact',
    aliases: ['reactauto'],
    category: 'PRIVACY',
    description: 'Configure automatic rate-limited emoji reactions on incoming messages.',
    usage: '.autoreact <on|off|set ❤️|random|status>',
    ownerOnly: true,
    execute(ctx) {
      const sub = (ctx.args[0] || 'status').toLowerCase();
      const s = db.getSettings();
      if (sub === 'status') {
        return {
          text: [
            '◈ *AUTO REACTIONS*',
            `▣ Enabled: *${s.autoReactEnabled ? 'ON' : 'OFF'}*`,
            `◇ Mode: ${s.autoReactMode.toUpperCase()}`,
            `◇ Emoji: ${s.autoReactEmoji}`,
          ].join('\n'),
        };
      }
      if (sub === 'on' || sub === 'off') {
        const next = sub === 'on';
        db.updateSettings({ autoReactEnabled: next });
        return { text: `◈ *AUTO REACTIONS*\nAuto-react is now *${next ? 'ON' : 'OFF'}*.` };
      }
      if (sub === 'random') {
        db.updateSettings({ autoReactEnabled: true, autoReactMode: 'random' });
        return { text: '◈ *AUTO REACTIONS*\nMode set to *RANDOM* (rate-limited).' };
      }
      if (sub === 'set') {
        const emoji = ctx.args[1];
        if (!emoji) return { text: `Usage: ${ctx.prefix}autoreact set ❤️`, isError: true };
        db.updateSettings({ autoReactEnabled: true, autoReactMode: 'fixed', autoReactEmoji: emoji });
        return { text: `◈ *AUTO REACTIONS*\nReaction emoji set to ${emoji} (enabled).` };
      }
      return { text: `Usage: ${ctx.prefix}autoreact <on|off|set ❤️|random|status>`, isError: true };
    },
  },

  // STATUS TOOLS MENU
  {
    name: 'statusreact',
    aliases: ['reactstatus'],
    category: 'STATUS',
    description: 'Configure automatic reactions on visible WhatsApp statuses.',
    usage: '.statusreact <on|off|set ❤️|status>',
    ownerOnly: true,
    execute(ctx) {
      const sub = (ctx.args[0] || 'status').toLowerCase();
      const s = db.getSettings();
      if (sub === 'status') {
        return {
          text: [
            '◈ *STATUS REACTIONS*',
            `▣ Enabled: *${s.statusReactEnabled ? 'ON' : 'OFF'}*`,
            `◇ Emoji: ${s.statusReactEmoji}`,
          ].join('\n'),
        };
      }
      if (sub === 'on' || sub === 'off') {
        const next = sub === 'on';
        db.updateSettings({ statusReactEnabled: next });
        return { text: `◈ *STATUS REACTIONS*\nStatus reactions are now *${next ? 'ON' : 'OFF'}*.` };
      }
      if (sub === 'set') {
        const emoji = ctx.args[1];
        if (!emoji) return { text: `Usage: ${ctx.prefix}statusreact set ❤️`, isError: true };
        db.updateSettings({ statusReactEnabled: true, statusReactEmoji: emoji });
        return { text: `◈ *STATUS REACTIONS*\nStatus reaction emoji set to ${emoji} (enabled).` };
      }
      return { text: `Usage: ${ctx.prefix}statusreact <on|off|set ❤️|status>`, isError: true };
    },
  },
  {
    name: 'statussave',
    aliases: ['savestatus'],
    category: 'STATUS',
    description: 'Configure privacy-respecting status logging for visible statuses.',
    usage: '.statussave <on|off|status>',
    ownerOnly: true,
    execute(ctx) {
      const sub = (ctx.args[0] || 'status').toLowerCase();
      const current = db.getSettings().statusSaveEnabled;
      if (sub === 'status') {
        return {
          text: [
            '◈ *STATUS SAVE LOGGING*',
            `▣ Enabled: *${current ? 'ON' : 'OFF'}*`,
            '◇ Respects WhatsApp privacy & only logs publicly visible status notifications.',
          ].join('\n'),
        };
      }
      if (sub !== 'on' && sub !== 'off') {
        return { text: `Usage: ${ctx.prefix}statussave <on|off|status>`, isError: true };
      }
      const next = sub === 'on';
      db.updateSettings({ statusSaveEnabled: next });
      return { text: `◈ *STATUS SAVE LOGGING*\nStatus save logging is now *${next ? 'ON' : 'OFF'}*.` };
    },
  },
];
