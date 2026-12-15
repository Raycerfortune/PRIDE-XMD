import { commandRegistry } from '../lib/commandRegistry.js';
import { db } from '../lib/database.js';
import { updateNotifier } from '../lib/updateNotifier.js';
import type { BotCommand } from '../types.js';

export const groupAndOwnerAndSettingsCommands: BotCommand[] = [
  // GROUP MENU
  {
    name: 'kick',
    aliases: ['remove'],
    category: 'GROUP',
    description: 'Remove a mentioned or quoted member from the group.',
    usage: '.kick <@user>',
    groupOnly: true,
    adminOnly: true,
    execute(ctx) {
      const target = ctx.args[0] || ctx.quotedText;
      if (!target) return { text: `Usage: ${ctx.prefix}kick <@user or phone>`, isError: true };
      return { text: `◈ *GROUP MODERATION*\nRemoval action queued for ${target}.`, metadata: { action: 'kick', target } };
    },
  },
  {
    name: 'add',
    aliases: [],
    category: 'GROUP',
    description: 'Add a phone number to the current WhatsApp group.',
    usage: '.add <phone>',
    groupOnly: true,
    adminOnly: true,
    execute(ctx) {
      const target = ctx.args[0];
      if (!target) return { text: `Usage: ${ctx.prefix}add <phone_number>`, isError: true };
      return { text: `◈ *GROUP MODERATION*\nInvite/add action queued for ${target}.`, metadata: { action: 'add', target } };
    },
  },
  {
    name: 'promote',
    aliases: ['makeadmin'],
    category: 'GROUP',
    description: 'Promote a group member to administrator.',
    usage: '.promote <@user>',
    groupOnly: true,
    adminOnly: true,
    execute(ctx) {
      const target = ctx.args[0] || ctx.quotedText;
      if (!target) return { text: `Usage: ${ctx.prefix}promote <@user>`, isError: true };
      return { text: `◈ *GROUP MODERATION*\nAdmin promotion queued for ${target}.`, metadata: { action: 'promote', target } };
    },
  },
  {
    name: 'demote',
    aliases: ['unadmin'],
    category: 'GROUP',
    description: 'Demote an administrator back to standard member.',
    usage: '.demote <@user>',
    groupOnly: true,
    adminOnly: true,
    execute(ctx) {
      const target = ctx.args[0] || ctx.quotedText;
      if (!target) return { text: `Usage: ${ctx.prefix}demote <@user>`, isError: true };
      return { text: `◈ *GROUP MODERATION*\nAdmin demotion queued for ${target}.`, metadata: { action: 'demote', target } };
    },
  },
  {
    name: 'mute',
    aliases: ['closegroup'],
    category: 'GROUP',
    description: 'Restrict group messages to admins only.',
    usage: '.mute',
    groupOnly: true,
    adminOnly: true,
    execute() {
      return { text: '◈ *GROUP LOCKED*\nOnly administrators can send messages.', metadata: { action: 'mute' } };
    },
  },
  {
    name: 'unmute',
    aliases: ['opengroup'],
    category: 'GROUP',
    description: 'Allow all members to send messages in the group.',
    usage: '.unmute',
    groupOnly: true,
    adminOnly: true,
    execute() {
      return { text: '◈ *GROUP UNLOCKED*\nAll members can send messages.', metadata: { action: 'unmute' } };
    },
  },
  {
    name: 'tagall',
    aliases: ['everyone'],
    category: 'GROUP',
    description: 'Announce a message tagging all group participants.',
    usage: '.tagall [message]',
    groupOnly: true,
    adminOnly: true,
    execute(ctx) {
      const msg = ctx.rawArgs || 'Attention all members!';
      return { text: `◈ *GROUP ANNOUNCEMENT*\n${msg}`, metadata: { action: 'tagall' } };
    },
  },
  {
    name: 'hidetag',
    aliases: ['htag'],
    category: 'GROUP',
    description: 'Send a silent mention notification to all members.',
    usage: '.hidetag <message>',
    groupOnly: true,
    adminOnly: true,
    execute(ctx) {
      const msg = ctx.rawArgs || 'BWD-XMD Group Notice';
      return { text: msg, metadata: { action: 'hidetag' } };
    },
  },
  {
    name: 'welcome',
    aliases: ['setwelcome'],
    category: 'GROUP',
    description: 'Toggle automatic welcome messages for new members.',
    usage: '.welcome <on|off|status>',
    adminOnly: true,
    execute(ctx) {
      const flag = (ctx.args[0] || '').toLowerCase();
      if (flag === 'status') {
        return { text: `◈ *GROUP WELCOME*\nStatus: *${db.getSettings().welcomeEnabled ? 'ON' : 'OFF'}*` };
      }
      const next = flag === 'on' ? true : flag === 'off' ? false : !db.getSettings().welcomeEnabled;
      db.updateSettings({ welcomeEnabled: next });
      return { text: `◈ *GROUP WELCOME*\nWelcome greetings are now *${next ? 'ON' : 'OFF'}*.` };
    },
  },
  {
    name: 'goodbye',
    aliases: ['setgoodbye'],
    category: 'GROUP',
    description: 'Toggle automatic goodbye messages when members leave.',
    usage: '.goodbye <on|off|status>',
    adminOnly: true,
    execute(ctx) {
      const flag = (ctx.args[0] || '').toLowerCase();
      if (flag === 'status') {
        return { text: `◈ *GROUP GOODBYE*\nStatus: *${db.getSettings().goodbyeEnabled ? 'ON' : 'OFF'}*` };
      }
      const next = flag === 'on' ? true : flag === 'off' ? false : !db.getSettings().goodbyeEnabled;
      db.updateSettings({ goodbyeEnabled: next });
      return { text: `◈ *GROUP GOODBYE*\nGoodbye notices are now *${next ? 'ON' : 'OFF'}*.` };
    },
  },
  {
    name: 'antilink',
    aliases: ['nolink'],
    category: 'GROUP',
    description: 'Toggle anti-link spam protection.',
    usage: '.antilink <on|off|status>',
    adminOnly: true,
    execute(ctx) {
      const flag = (ctx.args[0] || '').toLowerCase();
      if (flag === 'status') {
        return { text: `◈ *ANTI-LINK GUARD*\nStatus: *${db.getSettings().antiLinkEnabled ? 'ON' : 'OFF'}*` };
      }
      const next = flag === 'on' ? true : flag === 'off' ? false : !db.getSettings().antiLinkEnabled;
      db.updateSettings({ antiLinkEnabled: next });
      return { text: `◈ *ANTI-LINK GUARD*\nAnti-link protection is now *${next ? 'ENABLED' : 'DISABLED'}*.` };
    },
  },
  {
    name: 'antispam',
    aliases: ['nospam'],
    category: 'GROUP',
    description: 'Toggle anti-spam burst detection in groups.',
    usage: '.antispam <on|off|status>',
    adminOnly: true,
    execute(ctx) {
      const flag = (ctx.args[0] || '').toLowerCase();
      if (flag === 'status') {
        return { text: `◈ *ANTI-SPAM SHIELD*\nStatus: *${db.getSettings().antiSpamEnabled ? 'ON' : 'OFF'}*` };
      }
      const next = flag === 'on' ? true : flag === 'off' ? false : !db.getSettings().antiSpamEnabled;
      db.updateSettings({ antiSpamEnabled: next });
      return { text: `◈ *ANTI-SPAM SHIELD*\nAnti-spam protection is now *${next ? 'ENABLED' : 'DISABLED'}*.` };
    },
  },
  {
    name: 'admins',
    aliases: ['adminlist', 'staff'],
    category: 'GROUP',
    description: 'List administrators in the current WhatsApp group.',
    usage: '.admins',
    groupOnly: true,
    execute(ctx) {
      const admins = (ctx.groupParticipants || []).filter((p) => Boolean(p.admin));
      if (admins.length === 0) {
        return { text: '◈ *GROUP ADMINS*\nNo group admin metadata returned for this chat.' };
      }
      return {
        text: [
          `◈ *GROUP ADMINS (${admins.length})*`,
          ...admins.map((a, idx) => `${idx + 1}. @${a.id.split('@')[0]} (${a.admin})`),
        ].join('\n'),
        metadata: { mentions: admins.map((a) => a.id) },
      };
    },
  },
  {
    name: 'poll',
    aliases: ['vote', 'createpoll'],
    category: 'GROUP',
    description: 'Create an interactive WhatsApp poll in the chat.',
    usage: '.poll Question | Option 1 | Option 2 | Option 3',
    execute(ctx) {
      const segments = ctx.rawArgs
        .split('|')
        .map((s) => s.trim())
        .filter(Boolean);
      if (segments.length < 3) {
        return {
          text: `Usage: ${ctx.prefix}poll Question | Option 1 | Option 2\nExample: ${ctx.prefix}poll Next feature? | Music | AI | Games`,
          isError: true,
        };
      }
      const [name, ...options] = segments;
      const values = options.slice(0, 12);
      return {
        text: [
          `◈ *POLL CREATED: ${name}*`,
          ...values.map((v, i) => `${i + 1}. ${v}`),
        ].join('\n'),
        poll: { name, values, selectableCount: 1 },
      };
    },
  },
  {
    name: 'warn',
    aliases: ['strike'],
    category: 'GROUP',
    description: 'Warn a user; automatically blocks the phone from usage after 3 warnings.',
    usage: '.warn <user or phone>',
    adminOnly: true,
    execute(ctx) {
      const target = ctx.args[0] || ctx.quotedText;
      if (!target) return { text: `Usage: ${ctx.prefix}warn <@user or phone>`, isError: true };
      const count = db.addWarning(ctx.chatJid, target);
      if (count >= 3) {
        db.banUser(target);
        return {
          text: [
            '🚫 *WARNINGS DEPLETED (3/3) — USER BLOCKED*',
            `Target ${target} ignored 3 warnings and has been blocked from PRIDE AI.`,
          ].join('\n'),
          metadata: { action: 'warn_block', target, blockTarget: target },
        };
      }
      return {
        text: [
          `⚠️ *MODERATION WARNING (${count}/3)*`,
          `User ${target} now has *${count}/3* warning(s).`,
          count === 2 ? 'Final warning: 1 more strike will block this phone.' : 'Continued misuse will result in automatic block after 3 warnings.',
        ].join('\n'),
      };
    },
  },
  {
    name: 'unwarn',
    aliases: ['clearwarns', 'pardon'],
    category: 'GROUP',
    description: 'Clear all warnings and unblock a user or phone number.',
    usage: '.unwarn <user or phone>',
    adminOnly: true,
    execute(ctx) {
      const target = ctx.args[0] || ctx.quotedText;
      if (!target) return { text: `Usage: ${ctx.prefix}unwarn <user or phone>`, isError: true };
      db.clearWarnings(ctx.chatJid, target);
      db.clearWarnings('__global_misuse__', target);
      db.unbanUser(target);
      return {
        text: `◈ *WARNINGS CLEARED*\n${target} warnings reset to 0/3 and access restored.`,
        metadata: { action: 'unwarn', unblockTarget: target },
      };
    },
  },
  {
    name: 'warnings',
    aliases: ['warns', 'strikes'],
    category: 'GROUP',
    description: 'View warning count for a user or current chat.',
    usage: '.warnings [user]',
    execute(ctx) {
      const target = ctx.args[0];
      if (target) {
        const count = db.getWarnings(ctx.chatJid, target);
        return { text: `◈ *USER WARNINGS*\n${target}: *${count}/3* strike(s).` };
      }
      const map = db.getWarnings(ctx.chatJid) as Record<string, number>;
      const entries = Object.entries(map);
      if (entries.length === 0) {
        return { text: '◈ *CHAT WARNINGS*\nNo active moderation strikes in this chat.' };
      }
      return {
        text: [
          '◈ *CHAT WARNINGS*',
          ...entries.map(([user, count]) => `• ${user}: ${count}/3`),
        ].join('\n'),
      };
    },
  },
  {
    name: 'groupinfo',
    aliases: ['ginfo'],
    category: 'GROUP',
    description: 'Display current group moderation configuration.',
    usage: '.groupinfo',
    execute(ctx) {
      const s = db.getSettings();
      return {
        text: [
          '◈ *GROUP CONFIGURATION*',
          `◇ Chat ID: ${ctx.chatJid}`,
          `◇ Welcome: ${s.welcomeEnabled ? 'ON' : 'OFF'}`,
          `◇ Goodbye: ${s.goodbyeEnabled ? 'ON' : 'OFF'}`,
          `◇ Anti-Link: ${s.antiLinkEnabled ? 'ON' : 'OFF'}`,
          `◇ Anti-Spam: ${s.antiSpamEnabled ? 'ON' : 'OFF'}`,
        ].join('\n'),
      };
    },
  },

  // OWNER MENU
  {
    name: 'owner',
    aliases: ['creator', 'devinfo'],
    category: 'OWNER',
    description: 'Display BWD-XMD V4 Owner & Developer bio and governance status.',
    usage: '.owner',
    execute() {
      const s = db.getSettings();
      const admins = db.getBotAdmins();
      return {
        text: [
          '┏━━━━━━━━━━━━━━━━━━━━━━┓',
          `👑 *${s.botName} — OWNER & DEVELOPER*`,
          '┗━━━━━━━━━━━━━━━━━━━━━━┛',
          `▣ Owner & Dev   : ${s.ownerName} (BUSH)`,
          `◇ Phone Number  : ${s.ownerNumber || '0768832979'}`,
          `◇ Gmail         : ${s.ownerEmail || 'bushgeorge477@gmail.com'}`,
          `◇ Creation Date : ${s.createdDate || '2026/12/12'}`,
          `◇ Assistant Mode: Away=${s.awayModeEnabled ? 'ACTIVE' : 'OFF'} (${(s.awayReplyMode || 'both').toUpperCase()})`,
          `◇ 10-Admin Area : ${admins.length} / ${s.maxBotAdmins || 10} Active Admins`,
          `◇ Access Mode   : ${s.mode.toUpperCase()}`,
          `◇ Unpaired Guard: ${s.autoWarnUnpairedEnabled ? 'ACTIVE' : 'OFF'}`,
        ].join('\n'),
      };
    },
  },
  {
    name: 'addadmin',
    aliases: ['adminadd'],
    category: 'OWNER',
    description: 'Add a phone number to the 10-Admin Area (owner only).',
    usage: '.addadmin <phone> [name]',
    ownerOnly: true,
    execute(ctx) {
      const phone = ctx.args[0];
      const name = ctx.args.slice(1).join(' ');
      if (!phone) {
        return { text: `Usage: ${ctx.prefix}addadmin <phone_with_country_code> [name]`, isError: true };
      }
      const res = db.addBotAdmin(phone, name);
      if (!res.ok || !res.admin) {
        return { text: res.error || 'Could not add admin.', isError: true };
      }
      const total = db.getBotAdmins().length;
      return {
        text: [
          '◈ *10-ADMIN AREA UPDATED*',
          `▣ Added: +${res.admin.phone} (${res.admin.name})`,
          `◇ Capacity: ${total} / 10 Slots Used`,
        ].join('\n'),
      };
    },
  },
  {
    name: 'deladmin',
    aliases: ['remadmin'],
    category: 'OWNER',
    description: 'Remove a phone number from the 10-Admin Area (owner only).',
    usage: '.deladmin <phone>',
    ownerOnly: true,
    execute(ctx) {
      const target = ctx.args[0];
      if (!target) return { text: `Usage: ${ctx.prefix}deladmin <phone>`, isError: true };
      const ok = db.removeBotAdmin(target);
      return {
        text: ok
          ? `◈ *ADMIN REMOVED*\nRemoved ${target} from the 10-Admin Area.`
          : `Admin "${target}" not found.`,
        isError: !ok,
      };
    },
  },
  {
    name: 'botadmins',
    aliases: ['adminsarea', 'listadmins'],
    category: 'OWNER',
    description: 'View all administrators registered in the 10-Admin Area.',
    usage: '.botadmins',
    execute() {
      const s = db.getSettings();
      const admins = db.getBotAdmins();
      return {
        text: [
          `◈ *10-ADMIN AREA (${admins.length}/${s.maxBotAdmins || 10})*`,
          `▣ Generator: ${s.ownerName}`,
          ...(admins.length > 0
            ? admins.map((a, i) => `${i + 1}. ${a.name} — +${a.phone} (${a.role})`)
            : ['No additional admins added yet. Use .addadmin <phone> [name] or Console > Admins Area.']),
        ].join('\n'),
      };
    },
  },
  {
    name: 'autowarn',
    aliases: ['unpairedguard'],
    category: 'OWNER',
    description: 'Toggle 3-strike auto-warning & blocking for unpaired users.',
    usage: '.autowarn <on|off|status>',
    ownerOnly: true,
    execute(ctx) {
      const sub = (ctx.args[0] || 'status').toLowerCase();
      const current = db.getSettings().autoWarnUnpairedEnabled;
      if (sub === 'status') {
        return {
          text: `◈ *UNPAIRED 3-STRIKE GUARD*\nStatus: *${current ? 'ON' : 'OFF'}*\nWarns unpaired users 3 times then blocks their phone automatically.`,
        };
      }
      if (sub !== 'on' && sub !== 'off') {
        return { text: `Usage: ${ctx.prefix}autowarn <on|off|status>`, isError: true };
      }
      const next = sub === 'on';
      db.updateSettings({ autoWarnUnpairedEnabled: next });
      return { text: `◈ *UNPAIRED 3-STRIKE GUARD*\nAuto-warn & block is now *${next ? 'ON' : 'OFF'}*.` };
    },
  },
  {
    name: 'away',
    aliases: ['awaymode', 'awayai', 'back'],
    category: 'OWNER',
    description: 'Start or stop the personal Away Assistant (.away to enable, .back to disable; supports text & voice modes).',
    usage: '.away [on|off|text|voice|both|status|set <message>] | .back',
    ownerOnly: true,
    execute(ctx) {
      const s = db.getSettings();
      if (ctx.invokedAlias === 'back') {
        db.updateSettings({ awayModeEnabled: false });
        void updateNotifier.notifyUpdate({
          category: 'Away Assistant',
          title: 'Personal Away Assistant Stopped (.back)',
          summary: `${s.ownerName} is back online; auto-away replies paused.`,
          actor: ctx.senderName,
          source: 'command',
        });
        return {
          text: [
            `◈ *WELCOME BACK, ${s.ownerName} (BUSH)*`,
            '▣ Personal Away Assistant : *STOPPED (OFF)*',
            '◇ Auto-answering has paused now that Owner & Developer BUSH is back online.',
          ].join('\n'),
        };
      }

      const sub = (ctx.args[0] || '').toLowerCase();
      if (!sub || sub === 'on') {
        const updated = db.updateSettings({ awayModeEnabled: true, aiBrainEnabled: true });
        void updateNotifier.notifyUpdate({
          category: 'Away Assistant',
          title: 'Personal Away Assistant Activated (.away)',
          summary: `Away reply mode: ${(updated.awayReplyMode || 'both').toUpperCase()}`,
          actor: ctx.senderName,
          source: 'command',
        });
        return {
          text: [
            `◈ *PERSONAL ASSISTANT ACTIVE — OWNER: ${updated.ownerName} (BUSH)*`,
            `▣ Away Mode   : *ON*`,
            `◇ Reply Mode  : *${(updated.awayReplyMode || 'both').toUpperCase()}* (text + voice)`,
            `◇ Away Note   : ${updated.awayMessage}`,
            `◇ Stop anytime with *${ctx.prefix}back* or *${ctx.prefix}away off*.`,
          ].join('\n'),
        };
      }
      if (sub === 'off') {
        db.updateSettings({ awayModeEnabled: false });
        void updateNotifier.notifyUpdate({
          category: 'Away Assistant',
          title: 'Personal Away Assistant Disabled (.away off)',
          summary: 'Auto-away replies paused.',
          actor: ctx.senderName,
          source: 'command',
        });
        return {
          text: `◈ *PERSONAL AWAY ASSISTANT STOPPED*\nAuto-answering is now *OFF* until you run ${ctx.prefix}away again.`,
        };
      }
      if (sub === 'text' || sub === 'voice' || sub === 'both') {
        const updated = db.updateSettings({ awayModeEnabled: true, aiBrainEnabled: true, awayReplyMode: sub });
        void updateNotifier.notifyUpdate({
          category: 'Away Assistant',
          title: `Away Reply Mode Updated -> ${sub.toUpperCase()}`,
          summary: `Personal Away Assistant active in ${sub.toUpperCase()} mode.`,
          actor: ctx.senderName,
          source: 'command',
        });
        return {
          text: `◈ *AWAY ASSISTANT MODE UPDATED*\nReply mode set to *${sub.toUpperCase()}* (Away Mode: *${updated.awayModeEnabled ? 'ON' : 'OFF'}*).`,
        };
      }
      if (sub === 'status') {
        return {
          text: [
            `◈ *PERSONAL ASSISTANT — OWNER & DEV: ${s.ownerName} (BUSH)*`,
            `▣ Away Mode  : *${s.awayModeEnabled ? 'ON' : 'OFF'}*`,
            `◇ Reply Mode : *${(s.awayReplyMode || 'both').toUpperCase()}* (text | voice | both)`,
            `◇ AI Brain   : *${s.aiBrainEnabled ? 'ON' : 'OFF'}*`,
            `◇ Note       : ${s.awayMessage}`,
          ].join('\n'),
        };
      }
      if (sub === 'set') {
        const msg = ctx.args.slice(1).join(' ');
        if (!msg) return { text: `Usage: ${ctx.prefix}away set <your away note>`, isError: true };
        db.updateSettings({ awayModeEnabled: true, aiBrainEnabled: true, awayMessage: msg });
        return { text: `◈ *AWAY ASSISTANT ACTIVATED*\nAway note saved: "${msg}"` };
      }
      return {
        text: `Usage: ${ctx.prefix}away [on|off|text|voice|both|status|set <message>] or ${ctx.prefix}back`,
        isError: true,
      };
    },
  },
  {
    name: 'setprefix',
    aliases: ['prefix'],
    category: 'OWNER',
    description: 'Update the active bot command prefix (owner only).',
    usage: '.setprefix <symbol>',
    ownerOnly: true,
    execute(ctx) {
      const next = ctx.args[0];
      if (!next || next.length > 2) {
        return { text: `Usage: ${ctx.prefix}setprefix <1-2 char symbol>`, isError: true };
      }
      db.updateSettings({ prefix: next });
      void updateNotifier.notifyUpdate({
        category: 'Bot Configuration',
        title: `Command Prefix Updated -> "${next}"`,
        summary: `Active command prefix changed to "${next}".`,
        actor: ctx.senderName,
        source: 'command',
      });
      return { text: `◈ *PREFIX UPDATED*\nActive prefix is now "${next}".` };
    },
  },
  {
    name: 'setmode',
    aliases: ['mode'],
    category: 'OWNER',
    description: 'Switch bot mode between public and private.',
    usage: '.setmode <public|private>',
    ownerOnly: true,
    execute(ctx) {
      const next = (ctx.args[0] || '').toLowerCase();
      if (next !== 'public' && next !== 'private') {
        return { text: `Usage: ${ctx.prefix}setmode <public|private>`, isError: true };
      }
      db.updateSettings({ mode: next });
      void updateNotifier.notifyUpdate({
        category: 'Bot Configuration',
        title: `Bot Access Mode -> ${next.toUpperCase()}`,
        summary: `Bot runtime switched to ${next.toUpperCase()} access mode.`,
        actor: ctx.senderName,
        source: 'command',
      });
      return { text: `◈ *BOT MODE UPDATED*\nMode set to *${next.toUpperCase()}*.` };
    },
  },
  {
    name: 'maintenance',
    aliases: ['maint'],
    category: 'OWNER',
    description: 'Toggle owner-only maintenance mode.',
    usage: '.maintenance <on|off|status>',
    ownerOnly: true,
    execute(ctx) {
      const sub = (ctx.args[0] || 'status').toLowerCase();
      const current = db.getSettings().maintenanceMode;
      if (sub === 'status') {
        return { text: `◈ *MAINTENANCE MODE*\nStatus: *${current ? 'ON (Owner Only)' : 'OFF'}*` };
      }
      if (sub !== 'on' && sub !== 'off') {
        return { text: `Usage: ${ctx.prefix}maintenance <on|off|status>`, isError: true };
      }
      const next = sub === 'on';
      db.updateSettings({ maintenanceMode: next });
      return { text: `◈ *MAINTENANCE MODE UPDATED*\nMaintenance mode is now *${next ? 'ON' : 'OFF'}*.` };
    },
  },
  {
    name: 'plugin',
    aliases: ['plugins', 'mod'],
    category: 'OWNER',
    description: 'List, enable, or disable PRIDE AI command plugins dynamically.',
    usage: '.plugin <list|enable|disable> [command]',
    ownerOnly: true,
    execute(ctx) {
      const action = (ctx.args[0] || 'list').toLowerCase();
      const target = (ctx.args[1] || '').replace(/^\./, '').toLowerCase();
      const disabled = db.getSettings().disabledPlugins || [];

      if (action === 'list') {
        return {
          text: [
            '◈ *PLUGIN MANAGER*',
            `▣ Total Registered: ${commandRegistry.count}`,
            `◇ Disabled (${disabled.length}): ${disabled.length ? disabled.map((d) => `${ctx.prefix}${d}`).join(', ') : 'None'}`,
            `◇ Usage: ${ctx.prefix}plugin <enable|disable> <command>`,
          ].join('\n'),
        };
      }
      if (!target) {
        return { text: `Usage: ${ctx.prefix}plugin <enable|disable> <command>`, isError: true };
      }
      if (target === 'plugin' || target === 'menu' || target === 'help') {
        return { text: `Core command "${ctx.prefix}${target}" cannot be disabled.`, isError: true };
      }
      const cmd = commandRegistry.find(target);
      if (!cmd) {
        return { text: `Plugin "${ctx.prefix}${target}" does not exist.`, isError: true };
      }
      if (action === 'disable') {
        db.setPluginEnabled(cmd.name, false);
        return { text: `◈ *PLUGIN DISABLED*\n${ctx.prefix}${cmd.name} is now disabled.` };
      }
      if (action === 'enable') {
        db.setPluginEnabled(cmd.name, true);
        return { text: `◈ *PLUGIN ENABLED*\n${ctx.prefix}${cmd.name} is now enabled.` };
      }
      return { text: `Usage: ${ctx.prefix}plugin <list|enable|disable> [command]`, isError: true };
    },
  },
  {
    name: 'restart',
    aliases: ['reload'],
    category: 'OWNER',
    description: 'Reload configuration and flush temporary caches.',
    usage: '.restart',
    ownerOnly: true,
    execute() {
      db.addLog({ level: 'info', source: 'system', message: 'Owner triggered runtime refresh.' });
      return { text: '◈ *PRIDE AI REFRESHED*\nConfiguration and registries synchronized cleanly.' };
    },
  },
  {
    name: 'broadcast',
    aliases: ['bc'],
    category: 'OWNER',
    description: 'Prepare a broadcast announcement across connected sessions.',
    usage: '.broadcast <message>',
    ownerOnly: true,
    execute(ctx) {
      if (!ctx.rawArgs) return { text: `Usage: ${ctx.prefix}broadcast <announcement>`, isError: true };
      const connected = db.getSessions().filter((s) => s.status === 'connected').length;
      db.addLog({ level: 'info', source: 'system', message: `Broadcast prepared for ${connected} connected sessions.` });
      return {
        text: `◈ *BROADCAST QUEUED*\nMessage ready for ${connected} connected WhatsApp session(s):\n\n${ctx.rawArgs}`,
      };
    },
  },
  {
    name: 'ban',
    aliases: ['block', 'blockuser'],
    category: 'OWNER',
    description: 'Block or restrict a user from running bot commands.',
    usage: '.ban <userId>',
    ownerOnly: true,
    execute(ctx) {
      const target = ctx.args[0];
      if (!target) return { text: `Usage: ${ctx.prefix}ban <userId>`, isError: true };
      db.banUser(target);
      return { text: `◈ *ACCESS RESTRICTED*\nUser ${target} has been blocked from PRIDE AI.` };
    },
  },
  {
    name: 'unban',
    aliases: ['unblock', 'unblockuser'],
    category: 'OWNER',
    description: 'Unblock and restore bot command access for a restricted user.',
    usage: '.unban <userId>',
    ownerOnly: true,
    execute(ctx) {
      const target = ctx.args[0];
      if (!target) return { text: `Usage: ${ctx.prefix}unban <userId>`, isError: true };
      db.unbanUser(target);
      return { text: `◈ *ACCESS RESTORED*\nUser ${target} has been unblocked.` };
    },
  },
  {
    name: 'addaudio',
    aliases: ['newtrack'],
    category: 'OWNER',
    description: 'Register a new audio track title in the playlist.',
    usage: '.addaudio <category> <title>',
    ownerOnly: true,
    execute(ctx) {
      const cat = (ctx.args[0] || 'menu') as 'menu' | 'ai' | 'anime' | 'games' | 'economy' | 'general';
      const title = ctx.args.slice(1).join(' ');
      if (!title) return { text: `Usage: ${ctx.prefix}addaudio <menu|ai|games|economy> <title>`, isError: true };
      const track = db.addAudioTrack({
        title,
        category: ['menu', 'ai', 'anime', 'games', 'economy', 'general'].includes(cat) ? cat : 'menu',
        filename: 'pride_track_01.wav',
        durationSec: 4,
        bpm: 124,
        source: 'custom',
        enabled: true,
      });
      return { text: `◈ *TRACK ADDED*\n${track.title} [${track.category}] (ID: ${track.id})` };
    },
  },
  {
    name: 'remaudio',
    aliases: ['delaudio'],
    category: 'OWNER',
    description: 'Remove an audio track by ID.',
    usage: '.remaudio <track_id>',
    ownerOnly: true,
    execute(ctx) {
      const id = ctx.args[0];
      if (!id) return { text: `Usage: ${ctx.prefix}remaudio <track_id>`, isError: true };
      const ok = db.removeAudioTrack(id);
      return { text: ok ? `Removed audio track ${id}.` : `Track ${id} not found.`, isError: !ok };
    },
  },

  // SETTINGS MENU
  {
    name: 'settings',
    aliases: ['config'],
    category: 'SETTINGS',
    description: 'Display active BWD-XMD V4 bot preferences and flags.',
    usage: '.settings',
    execute() {
      const s = db.getSettings();
      return {
        text: [
          '◈ *BWD-XMD V4 SETTINGS*',
          `◇ Mode: ${s.mode.toUpperCase()} · Maintenance: ${s.maintenanceMode ? 'ON' : 'OFF'}`,
          `◇ Prefix: ${s.prefix}`,
          `◇ AI Provider: ${s.activeAiProvider.toUpperCase()} · Away Assistant: ${s.awayModeEnabled ? `ON (${(s.awayReplyMode || 'both').toUpperCase()})` : 'OFF'}`,
          `◇ Menu Audio: ${s.audioEnabled ? 'ON' : 'OFF'} · Command Audio: ${s.commandAudioEnabled ? 'ON' : 'OFF'}`,
          `◇ Auto Typing: ${s.autoTypingEnabled ? 'ON' : 'OFF'}`,
          `◇ Auto React: ${s.autoReactEnabled ? `ON (${s.autoReactMode === 'random' ? 'RANDOM' : s.autoReactEmoji})` : 'OFF'}`,
          `◇ Status React: ${s.statusReactEnabled ? `ON (${s.statusReactEmoji})` : 'OFF'} · Status Save: ${s.statusSaveEnabled ? 'ON' : 'OFF'}`,
          `◇ Anti-Link: ${s.antiLinkEnabled ? 'ON' : 'OFF'} · Anti-Spam: ${s.antiSpamEnabled ? 'ON' : 'OFF'}`,
          `◇ Anti-Delete: ${s.antiDeleteEnabled ? `ON (Chat Recovery: ${s.antiDeleteSendToChat !== false ? 'YES' : 'NO'})` : 'OFF'} · Anti-Call: ${s.antiCallEnabled ? 'ON' : 'OFF'}`,
        ].join('\n'),
      };
    },
  },
  {
    name: 'autoreply',
    aliases: ['autochat'],
    category: 'SETTINGS',
    description: 'Toggle automatic AI smart replies.',
    usage: '.autoreply <on|off|status>',
    ownerOnly: true,
    execute(ctx) {
      const flag = (ctx.args[0] || '').toLowerCase();
      if (flag === 'status') {
        return { text: `Auto-reply is currently *${db.getSettings().autoReplyEnabled ? 'ENABLED' : 'DISABLED'}*.` };
      }
      const next = flag === 'on' ? true : flag === 'off' ? false : !db.getSettings().autoReplyEnabled;
      db.updateSettings({ autoReplyEnabled: next });
      return { text: `Auto-reply is now *${next ? 'ENABLED' : 'DISABLED'}*.` };
    },
  },
  {
    name: 'antidelete',
    aliases: ['nodel'],
    category: 'SETTINGS',
    description: 'Configure privacy-conscious deleted-message notifications.',
    usage: '.antidelete <on|off|status>',
    ownerOnly: true,
    execute(ctx) {
      const flag = (ctx.args[0] || 'status').toLowerCase();
      if (flag === 'status') {
        const enabled = db.getSettings().antiDeleteEnabled;
        return {
          text: [
            '◈ *ANTI-DELETE GUARD*',
            `▣ Status: *${enabled ? 'ON' : 'OFF'}*`,
            '◇ Emits privacy-conscious deleted-message alerts without secretly archiving private chats.',
          ].join('\n'),
        };
      }
      if (flag !== 'on' && flag !== 'off') {
        return { text: `Usage: ${ctx.prefix}antidelete <on|off|status>`, isError: true };
      }
      const next = flag === 'on';
      db.updateSettings({ antiDeleteEnabled: next });
      void updateNotifier.notifyUpdate({
        category: 'Security & Recovery',
        title: `Anti-Delete Guard -> ${next ? 'ON' : 'OFF'}`,
        summary: `Anti-delete DM/chat recovery toggled ${next ? 'ON' : 'OFF'}.`,
        actor: ctx.senderName,
        source: 'command',
      });
      return { text: `◈ *ANTI-DELETE GUARD*\nAnti-delete alerts are now *${next ? 'ON' : 'OFF'}*.` };
    },
  },
  {
    name: 'anticall',
    aliases: ['nocall'],
    category: 'SETTINGS',
    description: 'Toggle automatic rejection of incoming WhatsApp calls.',
    usage: '.anticall <on|off|status>',
    ownerOnly: true,
    execute(ctx) {
      const flag = (ctx.args[0] || '').toLowerCase();
      if (flag === 'status') {
        return { text: `Anti-call guard is currently *${db.getSettings().antiCallEnabled ? 'ENABLED' : 'DISABLED'}*.` };
      }
      const next = flag === 'on' ? true : flag === 'off' ? false : !db.getSettings().antiCallEnabled;
      db.updateSettings({ antiCallEnabled: next });
      return { text: `Anti-call guard is now *${next ? 'ENABLED' : 'DISABLED'}*.` };
    },
  },
  {
    name: 'setlang',
    aliases: ['lang'],
    category: 'SETTINGS',
    description: 'Set preferred response language code.',
    usage: '.setlang <code>',
    ownerOnly: true,
    execute(ctx) {
      const lang = (ctx.args[0] || 'en').toLowerCase();
      db.updateSettings({ language: lang });
      return { text: `Preferred language set to *${lang}*.` };
    },
  },
  {
    name: 'audioon',
    aliases: ['enableaudio'],
    category: 'SETTINGS',
    description: 'Enable PRIDE AI randomized menu & command audio.',
    usage: '.audioon',
    execute() {
      db.updateSettings({ audioEnabled: true, commandAudioEnabled: true });
      return { text: '◈ *AUDIO ENABLED*\nMenu and dynamic command audio rotation is active.' };
    },
  },
  {
    name: 'audiooff',
    aliases: ['disableaudio'],
    category: 'SETTINGS',
    description: 'Mute PRIDE AI randomized audio delivery.',
    usage: '.audiooff',
    execute() {
      db.updateSettings({ audioEnabled: false });
      return { text: '◈ *AUDIO DISABLED*\nMenu and command audio delivery muted.' };
    },
  },
  {
    name: 'privacy',
    aliases: ['privacymode'],
    category: 'SETTINGS',
    description: 'Switch between public and private privacy mode.',
    usage: '.privacy <public|private>',
    ownerOnly: true,
    execute(ctx) {
      const next = (ctx.args[0] || '').toLowerCase();
      if (next !== 'public' && next !== 'private') {
        return { text: `Current privacy mode: *${db.getSettings().mode.toUpperCase()}*`, isError: false };
      }
      db.updateSettings({ mode: next });
      return { text: `Privacy mode updated to *${next.toUpperCase()}*.` };
    },
  },
];
