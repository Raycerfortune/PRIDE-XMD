import {
  askGeminiBrain,
  generateAiResponse,
  getChatMemoryCount,
  synthesizeVoiceNote,
} from '../lib/aiProvider.js';
import {
  audioManager,
  clearMediaBufferCache,
  getMediaCacheStats,
} from '../lib/audioManager.js';
import { db } from '../lib/database.js';
import {
  MEDIA_REGIONS,
  MEDIA_SEASONS,
  type MediaRegion,
  type MediaSeason,
} from '../config.js';
import {
  downloadMediaBuffer,
  isSafePublicHttpUrl,
  sanitizeMediaFilename,
  searchAndDownloadFullVideo,
} from '../lib/mediaDownloader.js';
import { smartSearchAndDownload } from '../lib/smartDownloadEngine.js';
import { menuMediaManager } from '../lib/menuMediaManager.js';
import { fetchWithTimeout } from '../lib/utilities.js';
import type { BotCommand } from '../types.js';

function buildSynthToneWav(hz = 523.25, durationSec = 2, bpm = 128): Buffer {
  const sampleRate = 8000;
  const numSamples = sampleRate * durationSec;
  const dataSize = numSamples * 2;
  const buf = Buffer.alloc(44 + dataSize);

  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + dataSize, 4);
  buf.write('WAVE', 8);
  buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(sampleRate * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(dataSize, 40);

  const beatSamples = Math.max(1, Math.floor((60 / bpm) * sampleRate));
  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate;
    const env = Math.max(0.15, 1 - (i % beatSamples) / beatSamples);
    const step = Math.floor(i / beatSamples) % 4;
    const freq = hz * (step === 0 ? 1 : step === 1 ? 1.25 : step === 2 ? 1.5 : 1.125);
    const sample = Math.sin(2 * Math.PI * freq * t) * 0.45 * env;
    buf.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(sample * 32767))), 44 + i * 2);
  }
  return buf;
}

export const v3AiAndMediaCommands: BotCommand[] = [
  // ================= AI & INTELLIGENT CONVERSATION (25) =================
  {
    name: 'chat',
    aliases: ['chatbrain'],
    category: 'AI',
    description: 'Chat conversationally with persistent BWD-XMD V4 Gemini memory.',
    usage: '.chat <message>',
    async execute(ctx) {
      const prompt = ctx.rawArgs || ctx.quotedText;
      if (!prompt) return { text: `Usage: ${ctx.prefix}chat <your message>`, isError: true };
      const prefs = db.getUserPrefs(ctx.sender);
      const langHint = prefs.language ? ` Respond in language "${prefs.language}".` : '';
      const personaHint = prefs.persona ? ` Persona: ${prefs.persona}.` : '';
      const res = await askGeminiBrain(ctx.chatJid, `${prompt}${langHint}${personaHint}`, db.getSettings().ownerName);
      return { text: `◈ *BWD-XMD V4 CHAT*\n\n${res.text}` };
    },
  },
  {
    name: 'story',
    aliases: ['shortstory'],
    category: 'AI',
    description: 'Generate a captivating short story from a prompt.',
    usage: '.story <theme or characters>',
    async execute(ctx) {
      if (!ctx.rawArgs) return { text: `Usage: ${ctx.prefix}story <theme>`, isError: true };
      const res = await generateAiResponse({
        prompt: `Write an engaging, vivid short story (3-4 paragraphs) about: ${ctx.rawArgs}`,
        systemInstruction: 'You are an acclaimed fiction writer.',
      });
      return { text: `◈ *AI STORYTELLER*\n\n${res.text}` };
    },
  },
  {
    name: 'poem',
    aliases: ['poetry'],
    category: 'AI',
    description: 'Compose an original poem on any topic or style.',
    usage: '.poem <topic>',
    async execute(ctx) {
      if (!ctx.rawArgs) return { text: `Usage: ${ctx.prefix}poem <topic>`, isError: true };
      const res = await generateAiResponse({
        prompt: `Compose a rhythmic, memorable poem about: ${ctx.rawArgs}`,
        fast: true,
      });
      return { text: `◈ *AI POETRY*\n\n${res.text}` };
    },
  },
  {
    name: 'email',
    aliases: ['draftemail'],
    category: 'AI',
    description: 'Draft a polished professional email from brief notes.',
    usage: '.email <recipient & purpose>',
    async execute(ctx) {
      const prompt = ctx.rawArgs || ctx.quotedText;
      if (!prompt) return { text: `Usage: ${ctx.prefix}email <recipient and goal>`, isError: true };
      const res = await generateAiResponse({
        prompt: `Draft a crisp, professional email with Subject line and clear call to action for: ${prompt}`,
        fast: true,
      });
      return { text: `◈ *EMAIL DRAFTER*\n\n${res.text}` };
    },
  },
  {
    name: 'resume',
    aliases: ['cvboost'],
    category: 'AI',
    description: 'Generate strong impact-driven CV / resume bullet points.',
    usage: '.resume <role or experience>',
    async execute(ctx) {
      const prompt = ctx.rawArgs || ctx.quotedText;
      if (!prompt) return { text: `Usage: ${ctx.prefix}resume <role or experience>`, isError: true };
      const res = await generateAiResponse({
        prompt: `Create 5 measurable, high-impact resume bullet points using strong action verbs for: ${prompt}`,
        fast: true,
      });
      return { text: `◈ *RESUME OPTIMIZER*\n\n${res.text}` };
    },
  },
  {
    name: 'interview',
    aliases: ['mockinterview'],
    category: 'AI',
    description: 'Generate interview prep questions and strong sample answers.',
    usage: '.interview <job role>',
    async execute(ctx) {
      if (!ctx.rawArgs) return { text: `Usage: ${ctx.prefix}interview <job role>`, isError: true };
      const res = await generateAiResponse({
        prompt: `Provide 4 realistic technical/behavioral interview questions and concise model answers for a ${ctx.rawArgs} role.`,
        fast: true,
      });
      return { text: `◈ *INTERVIEW COACH — ${ctx.rawArgs.toUpperCase()}*\n\n${res.text}` };
    },
  },
  {
    name: 'refactor',
    aliases: ['cleancode'],
    category: 'AI',
    description: 'Refactor pasted or quoted code for clarity and safety.',
    usage: '.refactor <code>',
    async execute(ctx) {
      const src = ctx.rawArgs || ctx.quotedText;
      if (!src) return { text: `Usage: ${ctx.prefix}refactor <code or reply to code>`, isError: true };
      const res = await generateAiResponse({
        prompt: `Refactor this code for readability, modularity, and edge-case safety. Keep output concise:\n\n${src}`,
        fast: true,
      });
      return { text: `◈ *AI CODE REFACTOR*\n\n${res.text}` };
    },
  },
  {
    name: 'debug',
    aliases: ['fixbug'],
    category: 'AI',
    description: 'Analyze stack traces or buggy code and propose fixes.',
    usage: '.debug <error or code>',
    async execute(ctx) {
      const src = ctx.rawArgs || ctx.quotedText;
      if (!src) return { text: `Usage: ${ctx.prefix}debug <error message or code>`, isError: true };
      const res = await generateAiResponse({
        prompt: `Identify the root cause and provide the exact fix for this error/code:\n\n${src}`,
        fast: true,
      });
      return { text: `◈ *AI DEBUGGER*\n\n${res.text}` };
    },
  },
  {
    name: 'sqlgen',
    aliases: ['sqlquery'],
    category: 'AI',
    description: 'Generate safe parameterized SQL queries from natural language.',
    usage: '.sqlgen <description>',
    async execute(ctx) {
      if (!ctx.rawArgs) return { text: `Usage: ${ctx.prefix}sqlgen <query goal>`, isError: true };
      const res = await generateAiResponse({
        prompt: `Write a safe parameterized PostgreSQL query (using $1, $2 placeholders) for: ${ctx.rawArgs}`,
        fast: true,
      });
      return { text: `◈ *SQL GENERATOR*\n\n${res.text}` };
    },
  },
  {
    name: 'regex',
    aliases: ['regextest'],
    category: 'AI',
    description: 'Generate and explain regular expressions.',
    usage: '.regex <pattern description>',
    async execute(ctx) {
      if (!ctx.rawArgs) return { text: `Usage: ${ctx.prefix}regex <what to match>`, isError: true };
      const res = await generateAiResponse({
        prompt: `Provide a clean JavaScript regular expression with brief token breakdown and 2 test cases for: ${ctx.rawArgs}`,
        fast: true,
      });
      return { text: `◈ *REGEX ARCHITECT*\n\n${res.text}` };
    },
  },
  {
    name: 'flashcards',
    aliases: ['studycards'],
    category: 'AI',
    description: 'Create Q&A study flashcards for rapid memorization.',
    usage: '.flashcards <subject>',
    async execute(ctx) {
      if (!ctx.rawArgs) return { text: `Usage: ${ctx.prefix}flashcards <subject>`, isError: true };
      const res = await generateAiResponse({
        prompt: `Create 5 crisp Question -> Answer flashcards to study: ${ctx.rawArgs}`,
        fast: true,
      });
      return { text: `◈ *STUDY FLASHCARDS*\n\n${res.text}` };
    },
  },
  {
    name: 'studyplan',
    aliases: ['roadmap'],
    category: 'AI',
    description: 'Build a structured learning plan for any skill.',
    usage: '.studyplan <skill or topic>',
    async execute(ctx) {
      if (!ctx.rawArgs) return { text: `Usage: ${ctx.prefix}studyplan <skill>`, isError: true };
      const res = await generateAiResponse({
        prompt: `Create a practical 4-week study roadmap with daily milestones for: ${ctx.rawArgs}`,
        fast: true,
      });
      return { text: `◈ *LEARNING ROADMAP*\n\n${res.text}` };
    },
  },
  {
    name: 'debate',
    aliases: ['proscons'],
    category: 'AI',
    description: 'Examine balanced arguments for and against a topic.',
    usage: '.debate <topic>',
    async execute(ctx) {
      if (!ctx.rawArgs) return { text: `Usage: ${ctx.prefix}debate <statement>`, isError: true };
      const res = await generateAiResponse({
        prompt: `Give 3 strong arguments FOR and 3 strong arguments AGAINST: ${ctx.rawArgs}`,
        fast: true,
      });
      return { text: `◈ *DEBATE MATRIX*\n\n${res.text}` };
    },
  },
  {
    name: 'brainstorm',
    aliases: ['ideas'],
    category: 'AI',
    description: 'Brainstorm 8 actionable ideas for any project or business.',
    usage: '.brainstorm <topic>',
    async execute(ctx) {
      if (!ctx.rawArgs) return { text: `Usage: ${ctx.prefix}brainstorm <topic>`, isError: true };
      const res = await generateAiResponse({
        prompt: `Brainstorm 8 concrete, high-value ideas for: ${ctx.rawArgs}`,
        fast: true,
      });
      return { text: `◈ *IDEA LAB*\n\n${res.text}` };
    },
  },
  {
    name: 'slogan',
    aliases: ['tagline'],
    category: 'AI',
    description: 'Generate memorable brand taglines and slogans.',
    usage: '.slogan <brand or product>',
    async execute(ctx) {
      if (!ctx.rawArgs) return { text: `Usage: ${ctx.prefix}slogan <brand description>`, isError: true };
      const res = await generateAiResponse({
        prompt: `Generate 6 punchy, modern brand slogans for: ${ctx.rawArgs}`,
        fast: true,
      });
      return { text: `◈ *BRAND SLOGANS*\n\n${res.text}` };
    },
  },
  {
    name: 'script',
    aliases: ['videoscript'],
    category: 'AI',
    description: 'Write a short-form reel or YouTube video script.',
    usage: '.script <topic>',
    async execute(ctx) {
      if (!ctx.rawArgs) return { text: `Usage: ${ctx.prefix}script <topic>`, isError: true };
      const res = await generateAiResponse({
        prompt: `Write a 60-second video script with Hook, Body, and Call-To-Action about: ${ctx.rawArgs}`,
        fast: true,
      });
      return { text: `◈ *VIDEO SCRIPT*\n\n${res.text}` };
    },
  },
  {
    name: 'caption',
    aliases: ['hashtags'],
    category: 'AI',
    description: 'Create social media captions with targeted hashtags.',
    usage: '.caption <photo or post context>',
    async execute(ctx) {
      if (!ctx.rawArgs) return { text: `Usage: ${ctx.prefix}caption <context>`, isError: true };
      const res = await generateAiResponse({
        prompt: `Write 3 social media captions (bold, minimal, storytelling) with relevant hashtags for: ${ctx.rawArgs}`,
        fast: true,
      });
      return { text: `◈ *CAPTION STUDIO*\n\n${res.text}` };
    },
  },
  {
    name: 'tweet',
    aliases: ['thread'],
    category: 'AI',
    description: 'Craft a concise 3-part social thread.',
    usage: '.tweet <topic>',
    async execute(ctx) {
      if (!ctx.rawArgs) return { text: `Usage: ${ctx.prefix}tweet <topic>`, isError: true };
      const res = await generateAiResponse({
        prompt: `Write a crisp 3-post social thread (under 240 chars each) about: ${ctx.rawArgs}`,
        fast: true,
      });
      return { text: `◈ *THREAD BUILDER*\n\n${res.text}` };
    },
  },
  {
    name: 'persona',
    aliases: ['setpersona'],
    category: 'AI',
    description: 'Set or view your personal AI conversation persona.',
    usage: '.persona <mentor|cyberpunk|concise|teacher|clear>',
    execute(ctx) {
      const val = ctx.rawArgs.trim();
      if (!val) {
        const current = db.getUserPrefs(ctx.sender).persona || 'Default Intelligent Assistant';
        return { text: `◈ *AI PERSONA*\nCurrent persona: *${current}*` };
      }
      if (val.toLowerCase() === 'clear') {
        db.setUserPref(ctx.sender, 'persona', undefined);
        return { text: '◈ *AI PERSONA*\nReset to default assistant persona.' };
      }
      db.setUserPref(ctx.sender, 'persona', val.slice(0, 60));
      return { text: `◈ *AI PERSONA UPDATED*\nActive persona: *${val.slice(0, 60)}*` };
    },
  },
  {
    name: 'aistats',
    aliases: ['brainstats'],
    category: 'AI',
    description: 'Inspect live GEORGE BUSH AI Brain metrics, cache hits, and confidence tuning.',
    usage: '.aistats',
    execute() {
      const s = db.getSettings();
      const analytics = db.getAnalyticsSummary();
      return {
        text: [
          `◈ *${s.ownerName} AI BRAIN TELEMETRY*`,
          `▣ Brain: ${s.ownerName} AI Brain (${s.activeAiProvider.toUpperCase()})`,
          `◇ AI Brain: ${s.aiBrainEnabled ? 'ON' : 'OFF'} · Away Mode: ${s.awayModeEnabled ? 'ON' : 'OFF'}`,
          `◇ Mode: ${(s.aiResponseMode || 'balanced').toUpperCase()} · Confidence >= ${s.aiConfidenceThreshold ?? 0.55}`,
          `◇ Memory TTL: ${s.aiMemoryTtlMinutes ?? 120} min (${getChatMemoryCount()} active chats)`,
          `◇ Total AI Requests: ${analytics.aiStats.totalRequests} · Cache Hits: ${analytics.aiStats.cacheHits}`,
          `◇ Languages Observed: ${Object.entries(analytics.aiStats.languagesDetected).map(([k, v]) => `${k}:${v}`).join(', ') || 'en'}`,
        ].join('\n'),
      };
    },
  },
  {
    name: 'aiconfig',
    aliases: ['brainconfig'],
    category: 'AI',
    description: 'Configure AI confidence threshold and memory TTL (owner only).',
    usage: '.aiconfig <threshold 0.1-1.0 | ttl <minutes>>',
    ownerOnly: true,
    execute(ctx) {
      const key = (ctx.args[0] || '').toLowerCase();
      const val = Number(ctx.args[1]);
      if (key === 'threshold' && Number.isFinite(val) && val >= 0.1 && val <= 1) {
        db.updateSettings({ aiConfidenceThreshold: Number(val.toFixed(2)) });
        return { text: `◈ *AI CONFIG*\nConfidence threshold updated to *${val.toFixed(2)}*.` };
      }
      if (key === 'ttl' && Number.isFinite(val) && val >= 5 && val <= 1440) {
        db.updateSettings({ aiMemoryTtlMinutes: Math.floor(val) });
        return { text: `◈ *AI CONFIG*\nConversation memory TTL updated to *${Math.floor(val)} minutes*.` };
      }
      return {
        text: `Usage:\n${ctx.prefix}aiconfig threshold 0.65\n${ctx.prefix}aiconfig ttl 180`,
        isError: true,
      };
    },
  },
  {
    name: 'aimode',
    aliases: ['responselevel'],
    category: 'AI',
    description: 'Set AI brain verbosity mode (concise, balanced, detailed).',
    usage: '.aimode <concise|balanced|detailed>',
    ownerOnly: true,
    execute(ctx) {
      const mode = (ctx.args[0] || '').toLowerCase();
      if (mode !== 'concise' && mode !== 'balanced' && mode !== 'detailed') {
        return { text: `Current mode: *${db.getSettings().aiResponseMode}*\nUsage: ${ctx.prefix}aimode <concise|balanced|detailed>`, isError: true };
      }
      db.updateSettings({ aiResponseMode: mode });
      return { text: `◈ *AI RESPONSE MODE*\nSet to *${mode.toUpperCase()}*.` };
    },
  },
  {
    name: 'ailang',
    aliases: ['mylang'],
    category: 'AI',
    description: 'Set your preferred language for AI replies.',
    usage: '.ailang <en|fr|es|sw|auto>',
    execute(ctx) {
      const lang = (ctx.args[0] || '').toLowerCase();
      if (!lang) {
        return { text: `Current AI language: *${db.getUserPrefs(ctx.sender).language || 'auto'}*` };
      }
      db.setUserPref(ctx.sender, 'language', lang === 'auto' ? undefined : lang.slice(0, 12));
      return { text: `◈ *AI LANGUAGE PREFERENCE*\nSet to *${lang.toUpperCase()}*.` };
    },
  },
  {
    name: 'aimemory',
    aliases: ['contextcount'],
    category: 'AI',
    description: 'Check active multi-turn AI memory contexts and TTL.',
    usage: '.aimemory',
    execute() {
      const s = db.getSettings();
      return {
        text: [
          '◈ *AI CONVERSATION MEMORY*',
          `▣ Active Chat Contexts: ${getChatMemoryCount()}`,
          `◇ Memory Retention TTL: ${s.aiMemoryTtlMinutes ?? 120} minutes`,
          `◇ Reset anytime with ${s.prefix}resetai`,
        ].join('\n'),
      };
    },
  },
  {
    name: 'aihealth',
    aliases: ['geminicheck'],
    category: 'AI',
    description: 'Verify server-side GEORGE BUSH AI Brain key presence and model health.',
    usage: '.aihealth',
    execute() {
      const s = db.getSettings();
      const key = process.env.GEMINI_API_KEY;
      const ready = Boolean(key && key !== 'MY_GEMINI_API_KEY');
      return {
        text: [
          `◈ *${s.ownerName} AI BRAIN HEALTH*`,
          `▣ Key Configured: ${ready ? 'YES (Ready)' : 'NO (Configure GEMINI_API_KEY)'}`,
          `◇ Primary Brain: ${s.ownerName} AI Brain`,
          '◇ Audio Model: gemini-3.5-transcribe',
        ].join('\n'),
      };
    },
  },

  // ================= MUSIC, VIDEO & MEDIA DOWNLOADING (30) =================
  {
    name: 'searchmusic',
    aliases: ['musicsearch', 'findsong'],
    category: 'AUDIO',
    description: 'Search global & African songs from live catalog and return top 5 playable matches.',
    usage: '.searchmusic <artist or song>',
    async execute(ctx) {
      if (!ctx.rawArgs) return { text: `Usage: ${ctx.prefix}searchmusic <song or artist>`, isError: true };
      const res = await fetchWithTimeout(
        `https://itunes.apple.com/search?term=${encodeURIComponent(ctx.rawArgs)}&entity=song&limit=5`
      );
      if (!res.ok) return { text: 'Music catalog search failed.', isError: true };
      const data = (await res.json()) as {
        results?: Array<{ trackName?: string; artistName?: string; collectionName?: string; previewUrl?: string }>;
      };
      const items = data.results || [];
      if (items.length === 0) return { text: `No songs found for "${ctx.rawArgs}".`, isError: true };
      return {
        text: [
          `◈ *MUSIC SEARCH RESULTS: "${ctx.rawArgs}"*`,
          ...items.map((t, i) => `${i + 1}. *${t.trackName}* — ${t.artistName} (${t.collectionName || 'Single'})`),
          '',
          `Tip: Run ${ctx.prefix}song ${items[0].trackName} to stream the audio preview.`,
        ].join('\n'),
      };
    },
  },
  {
    name: 'searchvideo',
    aliases: ['videosearch', 'findvideo'],
    category: 'DOWNLOAD',
    description: 'Search music videos & film clips cleanly.',
    usage: '.searchvideo <query>',
    async execute(ctx) {
      if (!ctx.rawArgs) return { text: `Usage: ${ctx.prefix}searchvideo <title or artist>`, isError: true };
      const res = await fetchWithTimeout(
        `https://itunes.apple.com/search?term=${encodeURIComponent(ctx.rawArgs)}&entity=musicVideo&limit=5`
      );
      if (!res.ok) return { text: 'Video search catalog unavailable.', isError: true };
      const data = (await res.json()) as {
        results?: Array<{ trackName?: string; artistName?: string; primaryGenreName?: string }>;
      };
      const items = data.results || [];
      if (items.length === 0) return { text: `No video matches found for "${ctx.rawArgs}".`, isError: true };
      return {
        text: [
          `◈ *VIDEO SEARCH: "${ctx.rawArgs}"*`,
          ...items.map((v, i) => `${i + 1}. *${v.trackName}* — ${v.artistName} [${v.primaryGenreName || 'Video'}]`),
          '',
          `Use ${ctx.prefix}video ${items[0].trackName} to stream the preview MP4.`,
        ].join('\n'),
      };
    },
  },
  {
    name: 'audio',
    aliases: ['getaudio'],
    category: 'AUDIO',
    description: 'Play a non-repeating audio track from the active global/seasonal pool.',
    usage: '.audio [region|season]',
    execute(ctx) {
      const hint = (ctx.args[0] || 'menu_mix').toLowerCase();
      const track = audioManager.pickNextTrack(hint);
      if (!track) return { text: 'No enabled tracks found for that filter.', isError: true };
      return {
        text: `◈ *NOW PLAYING*\n🎵 ${track.title}\n◇ Region: ${(track.region || 'cyber').toUpperCase()} · BPM: ${track.bpm}`,
        audioTrack: track,
        audioMime: audioManager.getTrackMime(track),
      };
    },
  },
  {
    name: 'regionalmusic',
    aliases: ['regionmix'],
    category: 'AUDIO',
    description: 'Set active global music region (10 regions) or stream a live regional track.',
    usage: '.regionalmusic <west_africa|east_africa|southern_africa|north_africa|north_america|latin_america|europe|south_asia|east_asia|caribbean|cyber>',
    async execute(ctx) {
      const chosen = (ctx.args[0] || '').toLowerCase() as MediaRegion | 'all';
      if (!chosen) {
        return {
          text: [
            `◈ *ACTIVE REGION: ${(db.getSettings().activeRegion || 'all').toUpperCase()}*`,
            'Available regions:',
            ...MEDIA_REGIONS.map((r) => `• \`${r.id}\` — ${r.label}`),
          ].join('\n'),
        };
      }
      if (chosen !== 'all' && !MEDIA_REGIONS.some((r) => r.id === chosen)) {
        return { text: `Unknown region "${chosen}". Run ${ctx.prefix}regions to view valid IDs.`, isError: true };
      }
      db.updateSettings({ activeRegion: chosen });
      const live = await audioManager.fetchRegionalMusicSample(chosen === 'all' ? 'west_africa' : chosen);
      if (live?.buffer) {
        return {
          text: `◈ *REGIONAL AUDIO (${chosen.toUpperCase()})*\n🎵 ${live.title} — ${live.artist}\n◇ Size: ${(live.buffer.byteLength / 1024 / 1024).toFixed(2)} MB`,
          audioBuffer: live.buffer,
          audioTrack: null,
          audioMime: live.mime || 'audio/mpeg',
          metadata: { title: `${live.title} — ${live.artist}`, fileName: live.fileName },
        };
      }
      const fallback = audioManager.pickNextTrack(chosen);
      return {
        text: `◈ *ACTIVE MUSIC REGION UPDATED*\nRegion set to *${chosen.toUpperCase()}*${fallback ? ` · Playing ${fallback.title}` : ''}.`,
        audioTrack: fallback,
        audioMime: fallback ? audioManager.getTrackMime(fallback) : undefined,
      };
    },
  },
  {
    name: 'seasonalmix',
    aliases: ['seasonmix'],
    category: 'AUDIO',
    description: 'Set active seasonal playlist across 9 seasonal moods.',
    usage: '.seasonalmix <afro_summer|rainy_chill|holiday_vibes|new_year_hype|workout_boost|night_drive|focus_lofi|weekend_party|festival_hits|all>',
    execute(ctx) {
      const chosen = (ctx.args[0] || '').toLowerCase() as MediaSeason;
      if (!chosen) {
        return {
          text: [
            `◈ *ACTIVE SEASONAL PLAYLIST: ${(db.getSettings().activeSeason || 'all').toUpperCase()}*`,
            ...MEDIA_SEASONS.map((s) => `• \`${s.id}\` — ${s.label}`),
          ].join('\n'),
        };
      }
      if (!MEDIA_SEASONS.some((s) => s.id === chosen)) {
        return { text: `Unknown season "${chosen}". Run ${ctx.prefix}seasons to view options.`, isError: true };
      }
      db.updateSettings({ activeSeason: chosen });
      const track = audioManager.pickNextTrack(chosen);
      return {
        text: `◈ *SEASONAL PLAYLIST SET: ${chosen.toUpperCase()}*${track ? `\n🎵 ${track.title}` : ''}`,
        audioTrack: track,
        audioMime: track ? audioManager.getTrackMime(track) : undefined,
      };
    },
  },
  {
    name: 'regions',
    aliases: ['regionlist'],
    category: 'AUDIO',
    description: 'List all 10 global music regions and cyber collection.',
    usage: '.regions',
    execute() {
      const tracks = audioManager.listAvailableTracks();
      return {
        text: [
          `◈ *GLOBAL MUSIC REGIONS (${MEDIA_REGIONS.length})*`,
          ...MEDIA_REGIONS.map((r) => {
            const count = tracks.filter((t) => t.region === r.id).length;
            return `✦ *${r.label}* (\`${r.id}\`) — ${count} track(s)`;
          }),
        ].join('\n'),
      };
    },
  },
  {
    name: 'seasons',
    aliases: ['seasonlist'],
    category: 'AUDIO',
    description: 'List all 9 seasonal playlist filters.',
    usage: '.seasons',
    execute() {
      const tracks = audioManager.listAvailableTracks();
      return {
        text: [
          `◈ *SEASONAL PLAYLISTS (${MEDIA_SEASONS.length - 1} Seasons + All)*`,
          ...MEDIA_SEASONS.map((s) => {
            const count = s.id === 'all' ? tracks.length : tracks.filter((t) => t.season === s.id).length;
            return `✦ *${s.label}* (\`${s.id}\`) — ${count} track(s)`;
          }),
        ].join('\n'),
      };
    },
  },
  {
    name: 'vidpool',
    aliases: ['videopool'],
    category: 'DOWNLOAD',
    description: 'List rotating menu visual video reels.',
    usage: '.vidpool',
    execute() {
      const vids = audioManager.listAvailableVideos();
      return {
        text: [
          `◈ *VISUAL VIDEO POOL (${vids.length} Assets)*`,
          ...vids.map((v, i) => `${i + 1}. ${v.title} [${v.region.toUpperCase()} · ${v.season}] (${v.durationSec}s)`),
        ].join('\n'),
      };
    },
  },
  {
    name: 'toptracks',
    aliases: ['hitlist'],
    category: 'AUDIO',
    description: 'Show top featured Afro, Rap, and Global tracks.',
    usage: '.toptracks',
    execute() {
      const tracks = audioManager.listAvailableTracks().slice(0, 15);
      return {
        text: [
          '◈ *FEATURED TRACKS (TOP 15)*',
          ...tracks.map((t, i) => `${i + 1}. ${t.title} — [${(t.region || t.category).toUpperCase()}] ${t.bpm} BPM`),
        ].join('\n'),
      };
    },
  },
  {
    name: 'podcast',
    aliases: ['podsearch'],
    category: 'AUDIO',
    description: 'Search real podcasts via iTunes directory.',
    usage: '.podcast <topic>',
    async execute(ctx) {
      if (!ctx.rawArgs) return { text: `Usage: ${ctx.prefix}podcast <topic>`, isError: true };
      const res = await fetchWithTimeout(
        `https://itunes.apple.com/search?term=${encodeURIComponent(ctx.rawArgs)}&entity=podcast&limit=4`
      );
      if (!res.ok) return { text: 'Podcast directory unreachable.', isError: true };
      const d = (await res.json()) as { results?: Array<{ collectionName?: string; artistName?: string; primaryGenreName?: string }> };
      const items = d.results || [];
      if (!items.length) return { text: `No podcasts found for "${ctx.rawArgs}".`, isError: true };
      return {
        text: [
          `◈ *PODCAST DIRECTORY: "${ctx.rawArgs}"*`,
          ...items.map((p, i) => `${i + 1}. *${p.collectionName}* — ${p.artistName} [${p.primaryGenreName || 'Podcast'}]`),
        ].join('\n'),
      };
    },
  },
  {
    name: 'audiobook',
    aliases: ['abook'],
    category: 'AUDIO',
    description: 'Search audiobooks via iTunes catalog.',
    usage: '.audiobook <title>',
    async execute(ctx) {
      if (!ctx.rawArgs) return { text: `Usage: ${ctx.prefix}audiobook <title>`, isError: true };
      const res = await fetchWithTimeout(
        `https://itunes.apple.com/search?term=${encodeURIComponent(ctx.rawArgs)}&entity=audiobook&limit=3`
      );
      if (!res.ok) return { text: 'Audiobook catalog unavailable.', isError: true };
      const d = (await res.json()) as { results?: Array<{ collectionName?: string; artistName?: string }> };
      const items = d.results || [];
      if (!items.length) return { text: `No audiobooks found for "${ctx.rawArgs}".`, isError: true };
      return {
        text: [
          `◈ *AUDIOBOOKS: "${ctx.rawArgs}"*`,
          ...items.map((a, i) => `${i + 1}. *${a.collectionName}* — ${a.artistName}`),
        ].join('\n'),
      };
    },
  },
  {
    name: 'artist',
    aliases: ['musician'],
    category: 'AUDIO',
    description: 'Look up musician genre & top releases.',
    usage: '.artist <name>',
    async execute(ctx) {
      if (!ctx.rawArgs) return { text: `Usage: ${ctx.prefix}artist <artist name>`, isError: true };
      const res = await fetchWithTimeout(
        `https://itunes.apple.com/search?term=${encodeURIComponent(ctx.rawArgs)}&entity=song&limit=5`
      );
      if (!res.ok) return { text: 'Artist lookup unavailable.', isError: true };
      const d = (await res.json()) as { results?: Array<{ artistName?: string; trackName?: string; primaryGenreName?: string; artworkUrl100?: string }> };
      const items = d.results || [];
      if (!items.length) return { text: `Artist "${ctx.rawArgs}" not found.`, isError: true };
      return {
        text: [
          `◈ *ARTIST PROFILE: ${items[0].artistName}*`,
          `◇ Primary Genre: ${items[0].primaryGenreName || 'Music'}`,
          '◇ Top Tracks:',
          ...items.map((t, i) => `  ${i + 1}. ${t.trackName}`),
        ].join('\n'),
        imageUrl: items[0].artworkUrl100?.replace('100x100', '512x512'),
      };
    },
  },
  {
    name: 'album',
    aliases: ['record'],
    category: 'AUDIO',
    description: 'Search albums with release year & artwork.',
    usage: '.album <album name>',
    async execute(ctx) {
      if (!ctx.rawArgs) return { text: `Usage: ${ctx.prefix}album <album name>`, isError: true };
      const res = await fetchWithTimeout(
        `https://itunes.apple.com/search?term=${encodeURIComponent(ctx.rawArgs)}&entity=album&limit=3`
      );
      if (!res.ok) return { text: 'Album catalog unavailable.', isError: true };
      const d = (await res.json()) as { results?: Array<{ collectionName?: string; artistName?: string; trackCount?: number; releaseDate?: string; artworkUrl100?: string }> };
      const a = d.results?.[0];
      if (!a) return { text: `Album "${ctx.rawArgs}" not found.`, isError: true };
      return {
        text: [
          `◈ *ALBUM DOSSIER: ${a.collectionName}*`,
          `◇ Artist: ${a.artistName}`,
          `◇ Tracks: ${a.trackCount || 'N/A'} · Released: ${(a.releaseDate || '').slice(0, 10)}`,
        ].join('\n'),
        imageUrl: a.artworkUrl100?.replace('100x100', '512x512'),
      };
    },
  },
  {
    name: 'chart',
    aliases: ['trendingmusic'],
    category: 'AUDIO',
    description: 'Fetch top trending songs from Apple Music RSS chart.',
    usage: '.chart [country_code e.g. us, ng, ke, gb]',
    async execute(ctx) {
      const cc = (ctx.args[0] || 'us').toLowerCase().replace(/[^a-z]/g, '').slice(0, 2) || 'us';
      const res = await fetchWithTimeout(`https://rss.applemarketingtools.com/api/v2/${cc}/music/most-played/10/songs.json`);
      if (!res.ok) return { text: `Chart unavailable for region "${cc}".`, isError: true };
      const d = (await res.json()) as { feed?: { title?: string; results?: Array<{ name: string; artistName: string }> } };
      const items = d.feed?.results || [];
      if (!items.length) return { text: 'No chart entries returned.', isError: true };
      return {
        text: [
          `◈ *${(d.feed?.title || 'TOP MUSIC CHART').toUpperCase()} (${cc.toUpperCase()})*`,
          ...items.map((t, i) => `${i + 1}. ${t.name} — ${t.artistName}`),
        ].join('\n'),
      };
    },
  },
  {
    name: 'soundtrack',
    aliases: ['ost'],
    category: 'AUDIO',
    description: 'Search movie or game soundtracks.',
    usage: '.soundtrack <title>',
    async execute(ctx) {
      if (!ctx.rawArgs) return { text: `Usage: ${ctx.prefix}soundtrack <film or game>`, isError: true };
      const res = await fetchWithTimeout(
        `https://itunes.apple.com/search?term=${encodeURIComponent(`${ctx.rawArgs} soundtrack`)}&entity=song&limit=4`
      );
      if (!res.ok) return { text: 'Soundtrack lookup failed.', isError: true };
      const d = (await res.json()) as { results?: Array<{ trackName?: string; artistName?: string }> };
      const items = d.results || [];
      if (!items.length) return { text: `No soundtracks found for "${ctx.rawArgs}".`, isError: true };
      return {
        text: [`◈ *SOUNDTRACK MATCHES*`, ...items.map((s, i) => `${i + 1}. ${s.trackName} — ${s.artistName}`)].join('\n'),
      };
    },
  },
  {
    name: 'ringtone',
    aliases: ['makeringtone'],
    category: 'AUDIO',
    description: 'Synthesize a clean cyber ringtone WAV clip on the fly.',
    usage: '.ringtone [frequency_hz]',
    execute(ctx) {
      const hz = Math.min(1200, Math.max(220, Number(ctx.args[0]) || 587.33));
      const buffer = buildSynthToneWav(hz, 3, 140);
      return {
        text: `◈ *CUSTOM RINGTONE GENERATED*\n▣ Base Tone: ${hz} Hz · 3s Cyber Synth WAV`,
        audioBuffer: buffer,
        audioMime: 'audio/wav',
      };
    },
  },
  {
    name: 'looper',
    aliases: ['synthbeat'],
    category: 'AUDIO',
    description: 'Generate a rhythmic synth loop WAV clip at custom BPM.',
    usage: '.looper [bpm]',
    execute(ctx) {
      const bpm = Math.min(180, Math.max(70, Number(ctx.args[0]) || 124));
      const buffer = buildSynthToneWav(440, 3, bpm);
      return {
        text: `◈ *SYNTH LOOP GENERATED*\n▣ Tempo: ${bpm} BPM · 3s WAV`,
        audioBuffer: buffer,
        audioMime: 'audio/wav',
      };
    },
  },
  {
    name: 'voice',
    aliases: ['voicenote'],
    category: 'AUDIO',
    description: 'Generate natural spoken-word voice note via Gemini TTS.',
    usage: '.voice <announcement text>',
    async execute(ctx) {
      if (!ctx.rawArgs) return { text: `Usage: ${ctx.prefix}voice <text>`, isError: true };
      let spokenText = ctx.rawArgs;
      try {
        const res = await generateAiResponse({
          prompt: `Rewrite this announcement cleanly so it sounds natural when spoken aloud (max 320 chars): ${ctx.rawArgs}`,
          fast: true,
        });
        if (res.text) spokenText = res.text;
      } catch {
        // Proceed directly with rawArgs if LLM rewriting is unavailable
      }
      const tts = await synthesizeVoiceNote(spokenText);
      if (tts.ok && tts.buffer) {
        return {
          text: `◈ *VOICE NOTE GENERATED*\n${spokenText}`,
          audioBuffer: tts.buffer,
          audioMime: tts.mime || 'audio/wav',
          ptt: true,
          metadata: { title: 'BWD-XMD Voice Note', fileName: 'bwd_voice_note.wav' },
        };
      }
      return {
        text: `◈ *VOICE SCRIPT READY (TEXT-ONLY)*\n${spokenText}\n\n◇ Notice: Configure GEMINI_API_KEY in server environment to attach spoken WAV voice notes.`,
      };
    },
  },
  {
    name: 'transcribe',
    aliases: ['stt'],
    category: 'AUDIO',
    description: 'Inspect voice-note transcription workflow powered by gemini-3.5-transcribe.',
    usage: '.transcribe [reply to audio]',
    execute(ctx) {
      return {
        text: [
          '◈ *AUDIO TRANSCRIPTION ENGINE*',
          '▣ Model: gemini-3.5-transcribe',
          ctx.mediaType === 'audio'
            ? '◇ Audio attachment detected cleanly. Server transcription pipeline is active.'
            : '◇ Reply to a WhatsApp voice note or audio clip to inspect transcription readiness.',
        ].join('\n'),
      };
    },
  },
  {
    name: 'document',
    aliases: ['fetchdoc'],
    category: 'DOWNLOAD',
    description: 'Search or fetch verified documents/releases (PDF, ZIP, GitHub, SourceForge, Archive.org).',
    usage: '.document <query or https_url>',
    async execute(ctx) {
      const target = ctx.rawArgs.trim();
      if (!target) {
        return { text: `Usage: ${ctx.prefix}document <search query, owner/repo, or https URL>`, isError: true };
      }

      const smart = await smartSearchAndDownload({
        query: target,
        kind: 'document',
        sender: ctx.sender,
        chatJid: ctx.chatJid,
        isPrivileged: Boolean(ctx.isOwner || ctx.isVerifiedBotAdmin),
      });
      if (smart.status === 'downloaded') {
        const r = smart.result;
        return {
          text: [
            '◈ *VERIFIED DOCUMENT DELIVERY*',
            `▣ Title  : ${r.title}`,
            `◇ Source : ${r.sourceLabel}`,
            `◇ Match  : ${Math.round(r.matchScore * 100)}% Verified (${(r.buffer.byteLength / 1024).toFixed(1)} KB)`,
          ].join('\n'),
          documentBuffer: r.buffer,
          documentMime: r.mimeType,
          documentFileName: r.fileName,
          metadata: {
            title: r.title,
            fileName: r.fileName,
            jobId: r.jobId,
            adapterId: r.adapterId,
            matchScore: r.matchScore,
            mimeType: r.mimeType,
          },
        };
      }

      if (/^https?:\/\//i.test(target) && isSafePublicHttpUrl(target)) {
        const res = await fetchWithTimeout(target, 8000, { method: 'HEAD' });
        const contentType = res.headers.get('content-type') || 'unknown';
        const contentLen = Number(res.headers.get('content-length') || 0);
        return {
          text: [
            '◈ *DOCUMENT LINK INSPECTOR*',
            `▣ Status: HTTP ${res.status}`,
            `◇ Content-Type: ${contentType}`,
            `◇ Size: ${contentLen ? `${(contentLen / 1024).toFixed(1)} KB` : 'Unknown'}`,
          ].join('\n'),
        };
      }

      return {
        text: smart.status === 'ambiguous' ? 'Multiple documents matched — refine your query.' : smart.reason,
        isError: true,
      };
    },
  },
  {
    name: 'tourl',
    aliases: ['linkcheck'],
    category: 'TOOLS',
    description: 'Validate a public HTTPS URL and format a clean shareable card.',
    usage: '.tourl <https_url>',
    execute(ctx) {
      const url = ctx.args[0];
      if (!url || !isSafePublicHttpUrl(url)) {
        return { text: `Usage: ${ctx.prefix}tourl <valid public https URL>`, isError: true };
      }
      return {
        text: `◈ *VERIFIED SHARE LINK*\n▣ ${url}\n◇ Passed SSRF & public hostname safety validation.`,
      };
    },
  },
  {
    name: 'compress',
    aliases: ['minify'],
    category: 'TOOLS',
    description: 'Minify whitespace/text payloads or estimate media compression ratio.',
    usage: '.compress <text or payload>',
    execute(ctx) {
      const input = ctx.rawArgs || ctx.quotedText;
      if (!input) return { text: `Usage: ${ctx.prefix}compress <text or JSON>`, isError: true };
      const compact = input.replace(/\s+/g, ' ').trim();
      const saved = Math.max(0, input.length - compact.length);
      return {
        text: `◈ *PAYLOAD COMPRESSED*\n◇ Saved ${saved} char(s) (${input.length} -> ${compact.length})\n\n${compact}`,
      };
    },
  },
  {
    name: 'rename',
    aliases: ['safename'],
    category: 'TOOLS',
    description: 'Sanitize and normalize a filename safely across OSes.',
    usage: '.rename <filename>',
    execute(ctx) {
      if (!ctx.rawArgs) return { text: `Usage: ${ctx.prefix}rename <filename>`, isError: true };
      const safe = ctx.rawArgs
        .trim()
        .replace(/[^a-zA-Z0-9._-]+/g, '_')
        .replace(/^_+/, '')
        .slice(0, 90);
      return { text: `◈ *SAFE FILENAME*\n▣ \`${safe || 'file_output'}\`` };
    },
  },
  {
    name: 'mediainfo',
    aliases: ['probeurl'],
    category: 'DOWNLOAD',
    description: 'Probe public media headers, MIME type, and file size limit compatibility.',
    usage: '.mediainfo <https_url>',
    async execute(ctx) {
      const url = ctx.args[0];
      if (!url || !isSafePublicHttpUrl(url)) {
        return { text: `Usage: ${ctx.prefix}mediainfo <public https media URL>`, isError: true };
      }
      const res = await fetchWithTimeout(url, 8000, { method: 'HEAD' });
      const mime = res.headers.get('content-type') || 'unknown';
      const bytes = Number(res.headers.get('content-length') || 0);
      const mb = bytes ? (bytes / (1024 * 1024)).toFixed(2) : 'Unknown';
      return {
        text: [
          '◈ *MEDIA HEADER PROBE*',
          `▣ Status: HTTP ${res.status}`,
          `◇ MIME: ${mime}`,
          `◇ Size: ${mb} MB (Bot Safe Limit: 25 MB)`,
        ].join('\n'),
      };
    },
  },
  {
    name: 'trailer',
    aliases: ['previewclip'],
    category: 'DOWNLOAD',
    description: 'Search and attach official movie trailer MP4 video.',
    usage: '.trailer <movie title>',
    async execute(ctx) {
      if (!ctx.rawArgs) return { text: `Usage: ${ctx.prefix}trailer <movie title>`, isError: true };
      const res = await fetchWithTimeout(
        `https://itunes.apple.com/search?term=${encodeURIComponent(ctx.rawArgs)}&entity=movie&limit=1`
      );
      const d = res.ok
        ? ((await res.json()) as {
            results?: Array<{ trackName?: string; artistName?: string; previewUrl?: string; artworkUrl100?: string }>;
          })
        : { results: [] };
      const m = d.results?.[0];

      let videoBuffer: Buffer | undefined;
      let title = String(m?.trackName || ctx.rawArgs);
      let artist = String(m?.artistName || 'Studio / Archive');
      let fileName = sanitizeMediaFilename(title, 'mp4');

      if (m?.previewUrl && isSafePublicHttpUrl(m.previewUrl)) {
        const dl = await downloadMediaBuffer(m.previewUrl, 25_000);
        if (dl.ok && dl.buffer) videoBuffer = dl.buffer;
      }

      if (!videoBuffer) {
        const fallbackVideo = await searchAndDownloadFullVideo(ctx.rawArgs);
        if (fallbackVideo?.videoBuffer) {
          videoBuffer = fallbackVideo.videoBuffer;
          title = fallbackVideo.title || title;
          artist = fallbackVideo.artist || artist;
          fileName = fallbackVideo.fileName || fileName;
        }
      }

      if (!m && !videoBuffer) {
        return { text: `No exact trailer match found for "${ctx.rawArgs}".`, isError: true };
      }

      return {
        text: [
          `◈ *TRAILER DELIVERY: ${title}*`,
          `◇ Director / Source: ${artist}`,
          videoBuffer
            ? `◇ Full Trailer Attached (${(videoBuffer.byteLength / 1024 / 1024).toFixed(2)} MB MP4)`
            : m?.previewUrl
              ? `◇ Preview Stream: ${m.previewUrl}`
              : '◇ Preview URL unavailable',
        ].join('\n'),
        imageUrl: videoBuffer ? undefined : m?.artworkUrl100?.replace('100x100', '512x512'),
        videoBuffer,
        videoMime: videoBuffer ? 'video/mp4' : undefined,
        metadata: videoBuffer ? { title, fileName } : undefined,
      };
    },
  },
  {
    name: 'radiolist',
    aliases: ['stations'],
    category: 'AUDIO',
    description: 'View global music genres covered by BWD-XMD V4.',
    usage: '.radiolist',
    execute() {
      return {
        text: [
          '◈ *GLOBAL GENRE CHANNELS*',
          '✦ West Africa: Afrobeats, Amapiano, Highlife',
          '✦ East Africa: Bongo Flava, Gengetone, Afropop',
          '✦ Southern Africa: Amapiano, Gqom, Kwaito',
          '✦ North Africa: Rai, Chaabi, Arabic Pop',
          '✦ North America: Hip-Hop, Rap, R&B, Synthwave',
          '✦ Latin America: Reggaeton, Salsa, Bossa Nova',
          '✦ Europe: Electronic, House, Synthpop',
          '✦ South Asia: Bollywood, Punjabi Beats',
          '✦ East Asia: J-Pop, K-Pop, Lo-Fi',
          '✦ Caribbean: Dancehall, Soca, Reggae',
        ].join('\n'),
      };
    },
  },
  {
    name: 'bpm',
    aliases: ['tempo'],
    category: 'AUDIO',
    description: 'Inspect BPM tempo distribution across the track library.',
    usage: '.bpm',
    execute() {
      const tracks = audioManager.listAvailableTracks();
      const bpms = tracks.map((t) => t.bpm);
      const min = Math.min(...bpms);
      const max = Math.max(...bpms);
      const avg = Math.round(bpms.reduce((a, b) => a + b, 0) / Math.max(1, bpms.length));
      return {
        text: [
          '◈ *LIBRARY BPM ANALYTICS*',
          `▣ Tracks Analyzed: ${tracks.length}`,
          `◇ Tempo Range: ${min} - ${max} BPM (Avg ${avg} BPM)`,
        ].join('\n'),
      };
    },
  },
  {
    name: 'nexttrack',
    aliases: ['skip'],
    category: 'AUDIO',
    description: 'Skip to the next non-repeating track immediately.',
    usage: '.nexttrack',
    execute() {
      const track = audioManager.pickNextTrack('menu_mix');
      if (!track) return { text: 'No audio tracks available.', isError: true };
      return {
        text: `⏭️ *NEXT TRACK*\n🎵 ${track.title} [${(track.region || track.category).toUpperCase()}]`,
        audioTrack: track,
        audioMime: audioManager.getTrackMime(track),
      };
    },
  },
  {
    name: 'prevtrack',
    aliases: ['lastplayed'],
    category: 'AUDIO',
    description: 'Check the most recently rotated track, menu image, and video IDs.',
    usage: '.prevtrack',
    execute() {
      const s = db.getSettings();
      const imgs = menuMediaManager.listImages().length;
      return {
        text: [
          '◈ *MEDIA ROTATION STATE*',
          `▣ Last Track ID: ${s.lastTrackId || 'None yet'}`,
          `◇ Last Menu Image ID: ${s.lastMenuImageId || 'None yet'} (${imgs} pool)`,
          `◇ Last Video Reel ID: ${s.lastMenuVideoId || 'None yet'}`,
          `◇ Active Region: ${(s.activeRegion || 'all').toUpperCase()} · Season: ${(s.activeSeason || 'all').toUpperCase()}`,
        ].join('\n'),
      };
    },
  },
  {
    name: 'mediacache',
    aliases: ['cachestats'],
    category: 'AUDIO',
    description: 'Inspect LRU media buffer cache telemetry.',
    usage: '.mediacache',
    execute() {
      const stats = getMediaCacheStats();
      return {
        text: [
          '◈ *MEDIA LRU CACHE*',
          `▣ Cached Buffers: ${stats.entries} / ${stats.maxEntries}`,
          `◇ Memory Footprint: ${(stats.approxBytes / 1024).toFixed(1)} KB`,
        ].join('\n'),
      };
    },
  },
];

export { clearMediaBufferCache };
