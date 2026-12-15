import { antiDeleteService } from '../lib/antiDeleteService.js';
import { commandRegistry } from '../lib/commandRegistry.js';
import { db } from '../lib/database.js';
import {
  getDownloadJobs,
  listSourceAdaptersStatus,
  smartSearchAndDownload,
} from '../lib/smartDownloadEngine.js';
import { fetchWithTimeout, formatEatDateTime } from '../lib/utilities.js';
import { welcomeAudioEngine } from '../lib/welcomeAudioEngine.js';
import { welcomeService } from '../lib/welcomeService.js';
import type { BotCommand } from '../types.js';

export const bwdExtrasCommands: BotCommand[] = [
  // DOWNLOADS additions
  {
    name: 'dlstats',
    aliases: ['downloadstats'],
    category: 'DOWNLOADS',
    description: 'View 20-source download engine metrics, active jobs, success rate, and total bytes delivered.',
    usage: '.dlstats',
    execute() {
      const logs = db.getDownloadLogs(150);
      const ok = logs.filter((l) => l.status === 'success');
      const totalMb = (ok.reduce((s, l) => s + (l.sizeBytes || 0), 0) / (1024 * 1024)).toFixed(2);
      const sources = listSourceAdaptersStatus();
      const activeAdapters = sources.filter((s) => s.active).length;
      const running = getDownloadJobs().filter((j) => j.status === 'searching' || j.status === 'downloading').length;
      return {
        text: [
          '┏━━━━━━━━━━━━━━━━━━━━━━┓',
          '📥 *BWD-XMD 20-SOURCE ENGINE*',
          '┗━━━━━━━━━━━━━━━━━━━━━━┛',
          `◇ Registered Sources : ${sources.length} (${activeAdapters} ready now)`,
          `◇ Active Jobs        : ${running} / 6 max concurrent`,
          `◇ Logged Transfers   : ${logs.length}`,
          `◇ Successful         : ${ok.length}`,
          `◇ Failed             : ${logs.length - ok.length}`,
          `◇ Volume Delivered   : ${totalMb} MB (50 MB max/file)`,
          ok[0]
            ? `◇ Latest Asset       : ${ok[0].title} (${ok[0].sourceLabel}${ok[0].matchScore ? ` · ${Math.round(ok[0].matchScore * 100)}%` : ''})`
            : '◇ Latest Asset       : None recorded yet',
        ].join('\n'),
      };
    },
  },
  {
    name: 'dlhistory',
    aliases: ['downloads'],
    category: 'DOWNLOADS',
    description: 'List recent verified downloads processed by the 20-source engine.',
    usage: '.dlhistory',
    execute() {
      const logs = db.getDownloadLogs(10);
      if (logs.length === 0) {
        return { text: '◈ *DOWNLOAD HISTORY*\nNo media downloads recorded in this session yet.' };
      }
      return {
        text: [
          '◈ *RECENT VERIFIED DOWNLOADS*',
          ...logs.map(
            (l, i) =>
              `${i + 1}. [${l.mediaKind.toUpperCase()}] ${l.title} (${(l.sizeBytes / 1024 / 1024).toFixed(2)} MB${l.matchScore ? ` · ${Math.round(l.matchScore * 100)}%` : ''}${l.adapterId ? ` · ${l.adapterId}` : ''}) — ${l.status.toUpperCase()}`
          ),
        ].join('\n'),
      };
    },
  },
  {
    name: 'audius',
    aliases: ['audiusdl'],
    category: 'DOWNLOADS',
    description: 'Search and download exact matching open-stream audio directly from Audius.',
    usage: '.audius <song or artist>',
    async execute(ctx) {
      if (!ctx.rawArgs) {
        return { text: `Usage: ${ctx.prefix}audius <song or artist>`, isError: true };
      }
      const outcome = await smartSearchAndDownload({
        query: ctx.rawArgs,
        kind: 'audio',
        sender: ctx.sender,
        chatJid: ctx.chatJid,
        isPrivileged: Boolean(ctx.isOwner || ctx.isVerifiedBotAdmin),
      });
      if (outcome.status !== 'downloaded') {
        const msg =
          outcome.status === 'ambiguous'
            ? `Multiple close tracks matched "${ctx.rawArgs}": ${outcome.candidates.map((c) => c.title).join(', ')}. Be more specific.`
            : outcome.reason;
        return { text: `No exact Audius/open track matched "${ctx.rawArgs}".\n${msg}`, isError: true };
      }
      const r = outcome.result;
      return {
        text: `🎧 *AUDIUS VERIFIED AUDIO*\n◇ Title: ${r.title}\n◇ Artist: ${r.artist}\n◇ Match: ${Math.round(r.matchScore * 100)}%\n◇ Size: ${(r.buffer.byteLength / 1024 / 1024).toFixed(2)} MB`,
        audioBuffer: r.buffer,
        audioMime: r.mimeType,
        imageUrl: r.imageUrl,
        metadata: {
          title: r.title,
          fileName: r.fileName,
          jobId: r.jobId,
          adapterId: r.adapterId,
          matchScore: r.matchScore,
          sourceLabel: r.sourceLabel,
        },
      };
    },
  },
  {
    name: 'archive',
    aliases: ['ia'],
    category: 'DOWNLOADS',
    description: 'Search or download verified public-domain items from Internet Archive.',
    usage: '.archive <query> | .archive dl <query>',
    async execute(ctx) {
      if (!ctx.rawArgs) return { text: `Usage: ${ctx.prefix}archive <query>`, isError: true };
      const isDl = ctx.args[0]?.toLowerCase() === 'dl' || ctx.args[0]?.toLowerCase() === 'get';
      if (isDl) {
        const q = ctx.args.slice(1).join(' ').trim();
        if (!q) return { text: `Usage: ${ctx.prefix}archive dl <title>`, isError: true };
        const outcome = await smartSearchAndDownload({
          query: q,
          kind: 'audio',
          sender: ctx.sender,
          chatJid: ctx.chatJid,
          isPrivileged: Boolean(ctx.isOwner || ctx.isVerifiedBotAdmin),
        });
        if (outcome.status === 'downloaded') {
          const r = outcome.result;
          return {
            text: `◈ *ARCHIVE MEDIA DELIVERED*\n▣ ${r.title} (${Math.round(r.matchScore * 100)}% verified match)`,
            audioBuffer: r.buffer,
            audioMime: r.mimeType,
            metadata: { title: r.title, fileName: r.fileName, jobId: r.jobId, adapterId: r.adapterId, matchScore: r.matchScore },
          };
        }
        return { text: outcome.status === 'ambiguous' ? 'Be more specific to download directly.' : outcome.reason, isError: true };
      }

      try {
        const res = await fetchWithTimeout(
          `https://archive.org/advancedsearch.php?q=${encodeURIComponent(ctx.rawArgs)}&fl[]=identifier,title,mediatype,creator&rows=5&output=json`,
          7000
        );
        if (!res.ok) return { text: `Archive lookup returned HTTP ${res.status}.`, isError: true };
        const json = (await res.json()) as {
          response?: { docs?: Array<{ identifier?: string; title?: string; mediatype?: string; creator?: string }> };
        };
        const docs = json.response?.docs || [];
        if (docs.length === 0) return { text: `No Archive.org results found for "${ctx.rawArgs}".` };
        return {
          text: [
            `◈ *INTERNET ARCHIVE RESULTS: ${ctx.rawArgs}*`,
            ...docs.map(
              (d, i) =>
                `${i + 1}. *${d.title || d.identifier}* [${d.mediatype || 'item'}]\n   https://archive.org/details/${d.identifier}`
            ),
            '',
            `Tip: Use ${ctx.prefix}archive dl <exact title> to attach verified audio directly.`,
          ].join('\n'),
        };
      } catch (err) {
        return { text: `Archive lookup failed: ${err instanceof Error ? err.message : 'Timeout'}`, isError: true };
      }
    },
  },
  {
    name: 'podcastdl',
    aliases: ['podcastsearch'],
    category: 'DOWNLOADS',
    description: 'Search full podcast episodes via iTunes directory.',
    usage: '.podcastdl <topic or show>',
    async execute(ctx) {
      if (!ctx.rawArgs) return { text: `Usage: ${ctx.prefix}podcastdl <topic or show>`, isError: true };
      try {
        const res = await fetchWithTimeout(
          `https://itunes.apple.com/search?term=${encodeURIComponent(ctx.rawArgs)}&entity=podcast&limit=5`,
          7000
        );
        if (!res.ok) return { text: `Podcast directory returned HTTP ${res.status}.`, isError: true };
        const data = (await res.json()) as {
          results?: Array<{ collectionName?: string; artistName?: string; feedUrl?: string; trackCount?: number }>;
        };
        const list = data.results || [];
        if (list.length === 0) return { text: `No podcasts matched "${ctx.rawArgs}".` };
        return {
          text: [
            `🎙️ *PODCAST DIRECTORY: ${ctx.rawArgs}*`,
            ...list.map(
              (p, i) =>
                `${i + 1}. *${p.collectionName || 'Podcast'}* — ${p.artistName || 'Host'} (${p.trackCount || '?'} eps)${p.feedUrl ? `\n   RSS: ${p.feedUrl}` : ''}`
            ),
          ].join('\n'),
        };
      } catch {
        return { text: 'Podcast search failed or timed out.', isError: true };
      }
    },
  },

  // AUTOMATIONS — Welcome & Anti-Delete Direct Recovery + Vault
  {
    name: 'antidelete',
    aliases: ['antideletevault'],
    category: 'AUTOMATIONS',
    description: 'Configure anti-delete automatic chat/DM recovery & encrypted vault retention.',
    usage: '.antidelete <on | off | chat on | chat off | status | days <1-90>>',
    adminOnly: true,
    execute(ctx) {
      const sub = (ctx.args[0] || 'status').toLowerCase();
      if (sub === 'on') {
        const updated = db.updateSettings({ antiDeleteEnabled: true });
        return {
          text: `🛡️ *ANTI-DELETE ENABLED*\nDirect Chat/DM Recovery: ${updated.antiDeleteSendToChat !== false ? 'ON (Re-sends deleted text & media in chat)' : 'OFF (Vault only)'}\nEncryption: AES-256-GCM · Retention: ${updated.antiDeleteRetentionDays} day(s).`,
        };
      }
      if (sub === 'off') {
        db.updateSettings({ antiDeleteEnabled: false });
        return {
          text: `🛡️ *ANTI-DELETE PAUSED*\nNew messages will not be captured. Run ${ctx.prefix}antideletepurge to wipe retained vault records.`,
        };
      }
      if (sub === 'chat' && (ctx.args[1] === 'on' || ctx.args[1] === 'off')) {
        const nextChat = ctx.args[1].toLowerCase() === 'on';
        db.updateSettings({ antiDeleteSendToChat: nextChat });
        return {
          text: `🛡️ *ANTI-DELETE CHAT RECOVERY*\nDirect in-chat/DM deleted text & media display is now *${nextChat ? 'ON' : 'OFF (Vault-only)'}*.`,
        };
      }
      if (sub === 'days' && ctx.args[1]) {
        const days = Math.max(1, Math.min(90, Number(ctx.args[1]) || 7));
        db.updateSettings({ antiDeleteRetentionDays: days });
        return { text: `🛡️ Anti-delete retention updated to *${days} day(s)*.` };
      }
      const s = db.getSettings();
      const count = db.getAntiDeleteRecords().length;
      return {
        text: [
          '◈ *ANTI-DELETE RECOVERY STATUS*',
          `◇ Enabled          : ${s.antiDeleteEnabled ? 'YES' : 'NO'}`,
          `◇ Chat/DM Delivery : ${s.antiDeleteSendToChat !== false ? 'ON (Direct chat & media recovery)' : 'OFF (Vault-only)'}`,
          `◇ Encryption       : ${s.antiDeleteEncryptAtRest ? 'AES-256-GCM' : 'Disabled'}`,
          `◇ Retention Period : ${s.antiDeleteRetentionDays} day(s)`,
          `◇ Retained Records : ${count}`,
        ].join('\n'),
      };
    },
  },
  {
    name: 'antideleteinfo',
    aliases: ['deletedlogs'],
    category: 'AUTOMATIONS',
    description: 'Inspect recently deleted messages captured by Anti-Delete (admin audit-logged).',
    usage: '.antideleteinfo',
    adminOnly: true,
    execute(ctx) {
      const deleted = antiDeleteService.getDecryptedRecordsForAdmin(
        ctx.senderName,
        ctx.isOwner ? 'owner' : 'admin',
        true
      );
      if (deleted.length === 0) {
        return {
          text: '◈ *ANTI-DELETE VAULT*\nNo revoked message captures retained right now. (All access attempts are audit-logged.)',
        };
      }
      return {
        text: [
          `◈ *ANTI-DELETE CAPTURED REVOCATIONS (${deleted.length})*`,
          ...deleted.slice(0, 8).map(
            (r, i) =>
              `${i + 1}. +${r.sender} (${r.senderName}) · ${formatEatDateTime(new Date(r.deletedAt || r.storedAt)).fullStr}\n   "${r.content.slice(0, 140)}"`
          ),
        ].join('\n'),
      };
    },
  },
  {
    name: 'antideletepurge',
    aliases: ['purgevault'],
    category: 'AUTOMATIONS',
    description: 'Disable anti-delete and immediately purge all retained encrypted message records.',
    usage: '.antideletepurge',
    ownerOnly: true,
    execute(ctx) {
      const res = antiDeleteService.disableAndPurge(ctx.senderName, 'owner');
      return {
        text: `🧹 *ANTI-DELETE PURGED & DISABLED*\nRemoved ${res.purgedCount} encrypted record(s) and wrote security audit log.`,
      };
    },
  },
  {
    name: 'welcomeaudio',
    aliases: ['genwelcomeaudio'],
    category: 'AUTOMATIONS',
    description: 'Inspect or regenerate the ~30s BWD-XMD narrated welcome audio file.',
    usage: '.welcomeaudio [status | generate]',
    adminOnly: true,
    async execute(ctx) {
      const action = (ctx.args[0] || 'status').toLowerCase();
      if (action === 'generate') {
        const res = await welcomeAudioEngine.generateWelcomeAudio();
        if (!res.ok) {
          return {
            text: `❌ *WELCOME AUDIO GENERATION FAILED*\n${res.error || 'Could not generate welcome audio.'}`,
            isError: true,
          };
        }
        const asset = welcomeAudioEngine.getWelcomeAudioBuffer();
        return {
          text: `🔊 *WELCOME AUDIO GENERATED*\n◇ File: ${res.config.audioFilename}\n◇ Duration: ${res.config.audioDurationSec || 30}s\n◇ Voice Narration: YES (Mixed w/ Electronic Bed)`,
          audioBuffer: asset?.buffer,
          audioMime: asset?.mime,
          metadata: { title: 'BWD-XMD Welcome Audio', fileName: res.config.audioFilename || 'bwd_welcome.mp3' },
        };
      }
      const asset = welcomeAudioEngine.getWelcomeAudioBuffer();
      const cfg = db.getWelcomeConfig();
      return {
        text: [
          '◈ *WELCOME AUDIO STATUS*',
          `◇ Status    : ${cfg.audioStatus.toUpperCase()}`,
          `◇ File      : ${cfg.audioFilename || 'Not generated'}`,
          `◇ Duration  : ${cfg.audioDurationSec ? `${cfg.audioDurationSec}s` : 'N/A'}`,
          `◇ Narration : ${cfg.audioHasVoiceNarration ? 'Verified Voice + Synth' : 'None'}`,
          cfg.audioError ? `◇ Notice    : ${cfg.audioError}` : '',
        ]
          .filter(Boolean)
          .join('\n'),
        audioBuffer: asset?.buffer,
        audioMime: asset?.mime,
        metadata: asset ? { title: 'BWD-XMD Welcome Audio', fileName: asset.filename } : undefined,
      };
    },
  },
  {
    name: 'welcomepreview',
    aliases: ['previewwelcome'],
    category: 'AUTOMATIONS',
    description: 'Preview the automated first-pairing welcome message, audio status, and delivery count.',
    usage: '.welcomepreview',
    adminOnly: true,
    execute() {
      const prev = welcomeService.getPreview();
      const asset = welcomeAudioEngine.getWelcomeAudioBuffer();
      return {
        text: [
          '◈ *BWD-XMD WELCOME PREVIEW*',
          `◇ Status: ${prev.enabled ? 'ENABLED' : 'DISABLED'} · Deliveries Logged: ${prev.deliveries.length}`,
          `◇ Audio : ${prev.audioReady ? `${prev.audioFilename} (${prev.audioDurationSec}s)` : prev.audioStatus}`,
          '────────────────────────',
          prev.messageText,
        ].join('\n'),
        audioBuffer: asset?.buffer,
        audioMime: asset?.mime,
        metadata: asset ? { title: 'BWD-XMD Welcome Audio', fileName: asset.filename } : undefined,
      };
    },
  },

  // MESSAGING addition
  {
    name: 'say',
    aliases: ['echo'],
    category: 'MESSAGING',
    description: 'Format and broadcast a clean BWD-XMD announcement message in the current chat.',
    usage: '.say <message>',
    execute(ctx) {
      if (!ctx.rawArgs) return { text: `Usage: ${ctx.prefix}say <message>`, isError: true };
      const settings = db.getSettings();
      return {
        text: `⚡ *${settings.botName} RELAY*\n${ctx.rawArgs}`,
      };
    },
  },

  // PERSONALIZATION additions
  {
    name: 'setbio',
    aliases: ['mybio'],
    category: 'PERSONALIZATION',
    description: 'Save your personal WhatsApp bot profile bio.',
    usage: '.setbio <text>',
    execute(ctx) {
      if (!ctx.rawArgs) {
        const cur = db.getUserPrefs(ctx.sender);
        return { text: `◈ *YOUR BIO*\n${cur.bio || 'No bio set yet. Use .setbio <text>'}` };
      }
      const updated = db.updateUserPrefs(ctx.sender, { bio: ctx.rawArgs.slice(0, 180) });
      return { text: `✅ Bio saved: "${updated.bio}"` };
    },
  },
  {
    name: 'nickname',
    aliases: ['nick', 'setname'],
    category: 'PERSONALIZATION',
    description: 'Set your preferred Commander display name for replies and menus.',
    usage: '.nickname <name>',
    execute(ctx) {
      if (!ctx.rawArgs) {
        const cur = db.getUserPrefs(ctx.sender);
        return { text: `◈ *COMMANDER NICKNAME*: ${cur.nickname || ctx.senderName}` };
      }
      const updated = db.updateUserPrefs(ctx.sender, { nickname: ctx.rawArgs.slice(0, 40) });
      return { text: `✅ Commander display name updated to *${updated.nickname}*.` };
    },
  },
  {
    name: 'theme',
    aliases: ['ui'],
    category: 'PERSONALIZATION',
    description: 'Choose your personal menu theme accent.',
    usage: '.theme <cyber-cyan | neon-purple | emerald-pulse | obsidian>',
    execute(ctx) {
      const choice = (ctx.args[0] || '').toLowerCase();
      const allowed = ['cyber-cyan', 'neon-purple', 'emerald-pulse', 'obsidian'];
      if (!choice || !allowed.includes(choice)) {
        const cur = db.getUserPrefs(ctx.sender).theme || 'cyber-cyan';
        return { text: `◈ *PERSONAL THEME*: ${cur}\nOptions: ${allowed.join(', ')}` };
      }
      db.updateUserPrefs(ctx.sender, { theme: choice });
      return { text: `🎨 Menu accent theme set to *${choice}*.` };
    },
  },
];
