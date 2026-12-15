import type { BotCommand, CommandCategory } from '../types.js';

const CATEGORY_EMOJI: Record<CommandCategory, string> = {
  'AI & INTELLIGENCE': '🤖',
  DOWNLOADS: '📥',
  MEDIA: '🖼️',
  MUSIC: '🎵',
  TOOLS: '🛠️',
  SETTINGS: '⚙️',
  OWNER: '👑',
  ADMINISTRATION: '🛡️',
  AUTOMATIONS: '⚡',
  GROUPS: '👥',
  MESSAGING: '💬',
  PERSONALIZATION: '🎭',
  SEARCH: '🔎',
  WHATSAPP: '📱',
  SECURITY: '🔐',
  SYSTEM: '📡',
};

const EXACT_COMMAND_BRIEFS: Record<string, string> = {
  menu: '📋 Show BWD-XMD menu & music',
  help: '❓ Show help & usage',
  list: '📜 Brief command directory',
  categories: '🗂️ Browse 16 command categories',
  botinfo: '🤖 Show bot & bio telemetry',
  about: '👑 Creator bio & ecosystem',
  features: '⚡ Core bot capabilities',
  rules: '📏 Bot usage rules',
  owner: '👑 Show George Bush bio',
  verifyowner: '🪪 Verify owner identity',
  ai: '🧠 Ask GEORGE BUSH AI Brain',
  gpt: '💬 Ask AI assistant',
  gemini: '✨ Query AI brain directly',
  chat: '💭 Multi-turn AI conversation',
  aistats: '📊 AI brain telemetry',
  aihealth: '💚 Check AI key health',
  away: '🌙 Toggle away auto-replies',
  song: '🎧 Download full audio song',
  play: '▶️ Play full audio track',
  video: '🎬 Download full video MP4',
  ytmp3: '🎵 Download full MP3 audio',
  ytmp4: '🎥 Download full MP4 video',
  download: '📥 Download full audio/video',
  media: '📦 Fetch full media file',
  youtube: '📺 Inspect YouTube link',
  trailer: '🎞️ Download movie trailer',
  tiktok: '📱 Fetch TikTok media info',
  instagram: '📸 Verify Instagram link',
  facebook: '📘 Verify Facebook link',
  spotify: '🟢 Resolve Spotify track',
  lyrics: '🎤 Fetch song lyrics',
  searchmusic: '🎼 Search global songs',
  searchvideo: '🎬 Search music videos',
  dlstats: '📈 Download engine metrics',
  dlhistory: '🕘 Recent downloaded files',
  audius: '🎶 Full Audius audio stream',
  archive: '🏛️ Search Internet Archive',
  podcastdl: '🎙️ Search podcast episodes',
  afrobeat: '🥁 Play full Afrobeats track',
  rap: '🎤 Play full Rap/Hip-Hop track',
  randomsong: '🔀 Play full Afro/Rap song',
  audio: '🔊 Play rotating music track',
  nexttrack: '⏭️ Skip to next track',
  prevtrack: '⏮️ Previous music track',
  ringtone: '🔔 Create synth ringtone WAV',
  looper: '🎚️ Create BPM beat loop',
  ping: '⚡ Measure bot latency',
  alive: '💚 Check 24/7 online uptime',
  status: '📡 Full live system status',
  sysinfo: '🖥️ Host CPU & memory stats',
  pair: '🔗 Get 8-digit pairing code',
  pairlist: '📱 List linked WhatsApp slots',
  addadmin: '🛡️ Add verified bot admin',
  removeadmin: '🗑️ Remove bot admin',
  warn: '⚠️ Warn & auto-block user',
  setwarnings: '🔢 Set warning block limit',
  blocknumber: '🚫 Ban & block phone number',
  unblocknumber: '✅ Unblock & unban phone',
  callblock: '📵 Auto-reject incoming calls',
  lockdown: '🔒 Owner emergency lockdown',
  unlockbot: '🔓 Unlock bot public mode',
  antidelete: '🛡️ Encrypted anti-delete toggle',
  antideleteinfo: '🔍 Audit-logged deleted vault',
  antideletepurge: '🧹 Purge retained records',
  welcomeaudio: '🔊 Manage 30s welcome audio',
  welcomepreview: '👋 Preview welcome message',
  weather: '🌤️ Check live city weather',
  wiki: '📚 Search Wikipedia summary',
  google: '🔎 AI web knowledge lookup',
  translate: '🌍 Translate any text',
  qr: '📱 Generate QR code image',
  calc: '🧮 Solve math calculations',
  crypto: '💰 Live crypto prices',
  btc: '₿ Live Bitcoin price',
  forex: '💱 Live currency rates',
  bible: '📖 Fetch Bible verse',
  quran: '☪️ Fetch Quran ayah',
  football: '⚽ Live football team info',
  sticker: '🏷️ Create WhatsApp sticker',
};

function pickContextualEmoji(cmd: Pick<BotCommand, 'name' | 'category' | 'description'>): string {
  const haystack = `${cmd.name} ${cmd.description}`.toLowerCase();
  if (/weather|forecast|climate/.test(haystack)) return '🌤️';
  if (/bitcoin|btc|crypto|currency|forex|stock|coin|wallet|bank/.test(haystack)) return '💰';
  if (/song|music|afrobeat|rap|audio|track|bpm|bass|nightcore|ringtone|looper/.test(haystack)) return '🎵';
  if (/video|mp4|trailer|reel|movie/.test(haystack)) return '🎬';
  if (/lyric/.test(haystack)) return '🎤';
  if (/anime|manga/.test(haystack)) return '🎌';
  if (/owner|generator|founder|bio/.test(haystack)) return '👑';
  if (/warn|strike/.test(haystack)) return '⚠️';
  if (/ban|block|blacklist|lockdown|reject/.test(haystack)) return '🚫';
  if (/unban|unblock|unlock|whitelist|welcome/.test(haystack)) return '🔓';
  if (/admin|role|perm/.test(haystack)) return '🛡️';
  if (/security|audit|hash|password|scan|ip|antidelete/.test(haystack)) return '🔐';
  if (/group|member|subject|invite|revoke|rules|flood/.test(haystack)) return '👥';
  if (/status|story/.test(haystack)) return '📣';
  if (/sticker|avatar|banner|poster|logo|watermark|photo|image|palette|thumbnail/.test(haystack)) return '🎨';
  if (/translate|lang/.test(haystack)) return '🌍';
  if (/code|debug|refactor|npm|github|json|base64|encode|decode/.test(haystack)) return '💻';
  if (/math|calc|bmi|unit|age|timer|timezone/.test(haystack)) return '🧮';
  if (/bible|quran/.test(haystack)) return '📖';
  if (/football|standing/.test(haystack)) return '⚽';
  if (/pair|session|reconnect|logout/.test(haystack)) return '🔗';
  if (/ai|gpt|brain|story|summarize|explain/.test(haystack)) return '🧠';
  return (CATEGORY_EMOJI as Record<string, string>)[cmd.category] || '✦';
}

export function getCommandEmoji(cmd: Pick<BotCommand, 'name' | 'category' | 'description'>): string {
  const exact = EXACT_COMMAND_BRIEFS[cmd.name.toLowerCase()];
  if (exact) {
    return exact.split(' ')[0] || (CATEGORY_EMOJI as Record<string, string>)[cmd.category] || '✦';
  }
  return pickContextualEmoji(cmd);
}

function condenseDescription(raw: string): string {
  let s = raw
    .replace(/\([^)]*\)/g, '')
    .replace(/\b(PRIDE AI|BUSH BOT V3|BWD-XMD|GEORGE BUSH AI Brain|the current chat|in detail|cleanly|safely)\b/gi, '')
    .replace(/^(Display|Fetch|Generate|Create|Inspect|Verify|View|Show|Check|Search|Calculate|Look up|Configure|Toggle|Set|List|Read|Run|Get)\s+(a|an|the|all|any|live|current|active|configured|every|full|server-side|persistent|personal|custom|clean)?\s*/i, (m, verb: string) => `${verb} `)
    .replace(/\s+/g, ' ')
    .replace(/[.;:,]+$/, '')
    .trim();

  if (!s) s = raw.trim().replace(/\.$/, '');
  s = s.charAt(0).toUpperCase() + s.slice(1);
  if (s.length <= 36) return s;

  const words = s.split(' ');
  let out = '';
  for (const w of words) {
    const candidate = out ? `${out} ${w}` : w;
    if (candidate.length > 36) break;
    out = candidate;
  }
  return out || s.slice(0, 36);
}

export function formatBriefCommand(
  cmd: Pick<BotCommand, 'name' | 'category' | 'description'>
): string {
  return getCommandEmoji(cmd);
}
