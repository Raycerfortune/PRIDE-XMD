import { synthesizeVoiceNote } from '../lib/aiProvider.js';
import { audioManager } from '../lib/audioManager.js';
import { db } from '../lib/database.js';
import type { BotCommand } from '../types.js';

export const audioCommands: BotCommand[] = [
  {
    name: 'audiolist',
    aliases: ['playlist', 'tracks'],
    category: 'AUDIO',
    description: 'List all configured BWD-XMD V4 menu audio rotation tracks.',
    usage: '.audiolist',
    execute() {
      const settings = db.getSettings();
      const tracks = audioManager.listAvailableTracks();
      const lines = [
        '◈ *BWD-XMD V4 AUDIO ROTATION LIBRARY*',
        `◇ Menu Audio: ${settings.audioEnabled ? 'ENABLED' : 'DISABLED'}`,
        `◇ Command Audio: ${settings.commandAudioEnabled ? 'ENABLED' : 'DISABLED'}`,
        '',
        ...tracks.map(
          (t, idx) =>
            `${idx + 1}. ${t.title} [${t.category}] — ${t.enabled ? 'Active' : 'Muted'} (${t.durationSec}s · ${t.bpm} BPM)`
        ),
      ];
      return { text: lines.join('\n') };
    },
  },
  {
    name: 'toggleaudio',
    aliases: ['musictoggle'],
    category: 'AUDIO',
    description: 'Toggle menu audio rotation on or off.',
    usage: '.toggleaudio <on|off>',
    execute(ctx) {
      const arg = (ctx.args[0] || '').toLowerCase();
      const current = db.getSettings();
      const next = arg === 'on' ? true : arg === 'off' ? false : !current.audioEnabled;
      db.updateSettings({ audioEnabled: next });
      return {
        text: `◈ *AUDIO ENGINE*\nMenu audio rotation is now *${next ? 'ENABLED' : 'DISABLED'}*.`,
      };
    },
  },
  {
    name: 'bass',
    aliases: ['bassboost'],
    category: 'AUDIO',
    description: 'Select and play a high-energy bass-enhanced synth track.',
    usage: '.bass',
    execute() {
      const track = audioManager.pickNextTrack('GAMES') || db.getAudioTracks()[0];
      return {
        text: `◈ *BWD-XMD BASS ENGINE*\nPlaying bass-tuned track: *${track?.title || 'Obsidian Arcade'}*`,
        audioTrack: track,
      };
    },
  },
  {
    name: 'nightcore',
    aliases: ['speedup'],
    category: 'AUDIO',
    description: 'Play an up-tempo nightcore synth rotation clip.',
    usage: '.nightcore',
    execute() {
      const track = audioManager.pickNextTrack('AI') || db.getAudioTracks()[0];
      return {
        text: `◈ *BWD-XMD NIGHTCORE*\nPlaying accelerated synth clip: *${track?.title || 'Quantum Neural Drift'}*`,
        audioTrack: track,
      };
    },
  },
  {
    name: 'slow',
    aliases: ['slowed', 'reverb'],
    category: 'AUDIO',
    description: 'Play a chilled synthwave audio clip.',
    usage: '.slow',
    execute() {
      const track = audioManager.pickNextTrack('ECONOMY') || db.getAudioTracks()[0];
      return {
        text: `◈ *BWD-XMD SLOWED SYNTH*\nPlaying atmospheric track: *${track?.title || 'Chrome Vault'}*`,
        audioTrack: track,
      };
    },
  },
  {
    name: 'reverse',
    aliases: ['reversesfx'],
    category: 'AUDIO',
    description: 'Generate reversed text/audio metadata preview.',
    usage: '.reverse <text or reply>',
    execute(ctx) {
      const input = ctx.rawArgs || ctx.quotedText || 'BWD-XMD V4';
      const reversed = input.split('').reverse().join('');
      return {
        text: `◈ *AUDIO / TEXT REVERSE*\n${reversed}`,
      };
    },
  },
  {
    name: 'tomp3',
    aliases: ['toaudio'],
    category: 'AUDIO',
    description: 'Convert media reference or trigger MP3/WAV track delivery.',
    usage: '.tomp3',
    execute() {
      const track = audioManager.pickNextTrack('menu');
      return {
        text: `◈ *BWD-XMD AUDIO CONVERTER*\nDelivered clean WhatsApp-compatible audio track: *${track?.title || 'Neon Protocol'}*`,
        audioTrack: track,
      };
    },
  },
  {
    name: 'tts',
    aliases: ['say', 'speak'],
    category: 'AUDIO',
    description: 'Synthesize spoken WhatsApp voice note using Gemini TTS (no menu music fallback).',
    usage: '.tts <text>',
    async execute(ctx) {
      const text = ctx.rawArgs || ctx.quotedText;
      if (!text) return { text: `Usage: ${ctx.prefix}tts <text to speak>`, isError: true };
      const tts = await synthesizeVoiceNote(text);
      if (tts.ok && tts.buffer) {
        return {
          text: `◈ *BWD-XMD VOICE SYNTHESIS*\n"${text}"`,
          audioBuffer: tts.buffer,
          audioMime: tts.mime || 'audio/wav',
          ptt: true,
          metadata: { title: 'BWD-XMD TTS', fileName: 'bwd_tts.wav' },
        };
      }
      return {
        text: `◈ *BWD-XMD VOICE SCRIPT (${text.length} chars)*\n"${text}"\n\n◇ Notice: Voice audio output requires GEMINI_API_KEY configured in server environment.`,
      };
    },
  },
  {
    name: 'afrobeat',
    aliases: ['africanmusic', 'afro'],
    category: 'AUDIO',
    description: 'Play a random African music track (Afrobeats, Amapiano, Highlife).',
    usage: '.afrobeat',
    async execute() {
      const live = await audioManager.pickRandomAfricanOrRapSongBuffer('african');
      if (live) {
        return {
          text: `◈ *AFRICAN MUSIC ROTATION*\n▣ Track: ${live.title}\n◇ Artist: ${live.artist}\n◇ Genre: ${live.genreLabel}\n◇ Audio Size: ${(live.buffer.byteLength / 1024 / 1024).toFixed(2)} MB`,
          audioBuffer: live.buffer,
          audioMime: live.mime,
          audioTrack: null,
          metadata: { title: `${live.title} — ${live.artist}`, fileName: live.fileName },
        };
      }
      const fallbackTrack = audioManager.pickNextTrack('african');
      return {
        text: `◈ *AFRICAN MUSIC ROTATION*\n▣ Track: *${fallbackTrack?.title || 'Lagos Afrobeat Pulse'}* (${fallbackTrack?.bpm || 112} BPM)`,
        audioTrack: fallbackTrack,
        audioMime: fallbackTrack ? audioManager.getTrackMime(fallbackTrack) : undefined,
      };
    },
  },
  {
    name: 'rap',
    aliases: ['hiphop', 'rapmusic'],
    category: 'AUDIO',
    description: 'Play a random Rap / Hip-Hop or Afro-Drill track.',
    usage: '.rap',
    async execute() {
      const live = await audioManager.pickRandomAfricanOrRapSongBuffer('rap');
      if (live) {
        return {
          text: `◈ *RAP / HIP-HOP ROTATION*\n▣ Track: ${live.title}\n◇ Artist: ${live.artist}\n◇ Genre: ${live.genreLabel}\n◇ Audio Size: ${(live.buffer.byteLength / 1024 / 1024).toFixed(2)} MB`,
          audioBuffer: live.buffer,
          audioMime: live.mime,
          audioTrack: null,
          metadata: { title: `${live.title} — ${live.artist}`, fileName: live.fileName },
        };
      }
      const fallbackTrack = audioManager.pickNextTrack('rap');
      return {
        text: `◈ *RAP / HIP-HOP ROTATION*\n▣ Track: *${fallbackTrack?.title || '808 Cyber Rap'}* (${fallbackTrack?.bpm || 94} BPM)`,
        audioTrack: fallbackTrack,
        audioMime: fallbackTrack ? audioManager.getTrackMime(fallbackTrack) : undefined,
      };
    },
  },
  {
    name: 'randomsong',
    aliases: ['randmusic'],
    category: 'AUDIO',
    description: 'Play a random African music or Rap song from the BWD-XMD pool.',
    usage: '.randomsong',
    async execute() {
      const live = await audioManager.pickRandomAfricanOrRapSongBuffer('mix');
      if (live) {
        return {
          text: `◈ *RANDOM SONG DROP*\n▣ Track: ${live.title}\n◇ Artist: ${live.artist}\n◇ Genre: ${live.genreLabel}\n◇ Audio Size: ${(live.buffer.byteLength / 1024 / 1024).toFixed(2)} MB`,
          audioBuffer: live.buffer,
          audioMime: live.mime,
          audioTrack: null,
          metadata: { title: `${live.title} — ${live.artist}`, fileName: live.fileName },
        };
      }
      const fallbackTrack = audioManager.pickNextTrack('menu_mix');
      return {
        text: `◈ *RANDOM SONG DROP*\n▣ Track: *${fallbackTrack?.title || 'Lagos Afrobeat Pulse'}* [${fallbackTrack?.category?.toUpperCase() || 'AFRICAN'}]`,
        audioTrack: fallbackTrack,
        audioMime: fallbackTrack ? audioManager.getTrackMime(fallbackTrack) : undefined,
      };
    },
  },
];
