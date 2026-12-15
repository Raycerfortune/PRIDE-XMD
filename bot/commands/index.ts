import { CATEGORY_ORDER, EXPECTED_CATEGORY_COUNTS } from '../config.js';
import { commandRegistry } from '../lib/commandRegistry.js';
import { db } from '../lib/database.js';
import type { BotCommand, CommandCategory } from '../types.js';
import { aiCommands } from './ai.js';
import { animeCommands } from './anime.js';
import { audioCommands } from './audio.js';
import { bwdExtrasCommands } from './bwdExtras.js';
import { downloadCommands } from './download.js';
import { economyCommands } from './economy.js';
import { ephotoAndLogoCommands } from './ephotoAndLogo.js';
import { financeCommands } from './finance.js';
import { funAndGamesCommands } from './funAndGames.js';
import { generalAndOthersCommands } from './generalAndOthers.js';
import { groupAndOwnerAndSettingsCommands } from './groupAndOwnerAndSettings.js';
import { imageCommands } from './image.js';
import { privacyAndStatusCommands } from './privacyAndStatus.js';
import { religionAndSportsAndSupportCommands } from './religionAndSportsAndSupport.js';
import { searchAndToolsCommands } from './searchAndTools.js';
import { v3AiAndMediaCommands } from './v3AiAndMedia.js';
import { v3ContactsAndGroupCommands } from './v3ContactsAndGroup.js';
import { v3DevAdminAndUtilsCommands } from './v3DevAdminAndUtils.js';
import { v3ImageAndAutomationCommands } from './v3ImageAndAutomation.js';
import { v3StatusAndSecurityCommands } from './v3StatusAndSecurity.js';

// Exact 260-command allocation across 16 BWD-XMD categories:
// 20 + 25 + 20 + 15 + 20 + 15 + 15 + 15 + 20 + 20 + 15 + 15 + 15 + 10 + 10 + 10 = 260
const CATEGORY_ASSIGNMENT: Record<CommandCategory, string[]> = {
  'AI & INTELLIGENCE': [
    'ai', 'gpt', 'gemini', 'deepseek', 'grok',
    'mistral', 'brain', 'chat', 'explain', 'grammar',
    'code', 'math', 'translate', 'summarize', 'analyze',
    'refactor', 'debug', 'story', 'aistats', 'aihealth',
  ],
  DOWNLOADS: [
    'song', 'play', 'video', 'ytmp3', 'ytmp4',
    'download', 'media', 'youtube', 'trailer', 'tiktok',
    'instagram', 'facebook', 'spotify', 'lyrics', 'searchvideo',
    'vidpool', 'document', 'mediainfo', 'apk', 'mediafire',
    'dlstats', 'audius', 'archive', 'podcastdl', 'dlhistory',
  ],
  MEDIA: [
    'sticker', 'toimg', 'tovideo', 'blur', 'grayscale',
    'invert', 'pixelate', 'resize', 'crop', 'watermark',
    'banner', 'logo', 'neonlogo', 'poster', 'avatar',
    'palette', 'menuimg', 'gallery', 'thumbnail', 'enhance',
  ],
  MUSIC: [
    'audio', 'afrobeat', 'rap', 'randomsong', 'searchmusic',
    'audiolist', 'nexttrack', 'prevtrack', 'bass', 'nightcore',
    'slow', 'tomp3', 'ringtone', 'looper', 'bpm',
  ],
  TOOLS: [
    'calc', 'qr', 'base64', 'encode', 'decode',
    'hash', 'password', 'uuid', 'json', 'shorturl',
    'unit', 'bmi', 'age', 'timer', 'timezone',
    'crypto', 'btc', 'forex', 'convert', 'textstats',
  ],
  SETTINGS: [
    'settings', 'setprefix', 'setmode', 'setlang', 'audioon',
    'audiooff', 'toggleaudio', 'aimode', 'ailang', 'aiconfig',
    'aimemory', 'quiethours', 'privacy', 'reactmode', 'setawaymsg',
  ],
  OWNER: [
    'owner', 'verifyowner', 'addadmin', 'removeadmin', 'botadmins',
    'maintenance', 'plugin', 'broadcast', 'backup', 'backups',
    'restore', 'logs', 'reconnect', 'restart', 'clearcache',
  ],
  ADMINISTRATION: [
    'admincheck', 'adminlogs', 'adminstats', 'adminsettings', 'bypasslimits',
    'ban', 'unban', 'warn', 'unwarn', 'warnings',
    'setwarnings', 'warningreset', 'cmdperm', 'permlist', 'auditlog',
  ],
  AUTOMATIONS: [
    'autoreply', 'away', 'autowarn', 'autotyping', 'autoread',
    'autorecord', 'autoreact', 'autoviewstatus', 'autoreactstatus', 'statussave',
    'antidelete', 'antideleteinfo', 'antideletepurge', 'welcomemsg', 'welcomeaudio',
    'welcomepreview', 'unknownreply', 'unknowndelay', 'schedulemsg', 'scheduled',
  ],
  GROUPS: [
    'kick', 'add', 'promote', 'demote', 'mute',
    'unmute', 'tagall', 'hidetag', 'welcome', 'goodbye',
    'antilink', 'antispam', 'antiflood', 'floodlimit', 'groupinfo',
    'setrules', 'getrules', 'link', 'revoke', 'poll',
  ],
  MESSAGING: [
    'menu', 'help', 'list', 'categories', 'say',
    'announcenow', 'cancelschedule', 'reminder', 'vcard', 'contactinfo',
    'unknown', 'unsaved', 'exportcontacts', 'support', 'feedback',
  ],
  PERSONALIZATION: [
    'setpref', 'myprefs', 'whoami', 'userstats', 'topusers',
    'seen', 'botinfo', 'about', 'features', 'rules',
    'persona', 'setbio', 'nickname', 'stickermeta', 'theme',
  ],
  SEARCH: [
    'google', 'wiki', 'weather', 'imdb', 'npm',
    'github', 'dictionary', 'book', 'anime', 'manga',
    'football', 'standings', 'bible', 'quran', 'quote',
  ],
  WHATSAPP: [
    'pair', 'pairlist', 'pairhelp', 'session', 'logout',
    'vv', 'chatinfo', 'msginfo', 'statusinfo', 'formatphone',
  ],
  SECURITY: [
    'callblock', 'blocknumber', 'unblocknumber', 'blacklist', 'whitelist',
    'security', 'lockdown', 'unlockbot', 'scanurl', 'checkip',
  ],
  SYSTEM: [
    'ping', 'alive', 'uptime', 'status', 'sysinfo',
    'runtime', 'health', 'version', 'speed', 'dbstatus',
  ],
};

// Helpful legacy aliases mapped cleanly onto the 260 canonical commands
const LEGACY_ALIASES: Record<string, string[]> = {
  sysinfo: ['system', 'memory', 'cpu', 'disk'],
  btc: ['eth', 'stocks'],
  ai: ['blackbox', 'qwen', 'claude', 'imagine'],
  quote: ['joke', 'fact', 'motivate'],
  football: ['fixtures', 'scorers', 'sportsnews'],
  bible: ['prayertimes', 'hadith', 'dua'],
  removeadmin: ['deladmin'],
  support: ['report', 'contact'],
  pairlist: ['connection'],
  list: ['commands'],
  away: ['awaymode', 'awayai', 'back'],
};

let initialized = false;

export function initializeCommands(): void {
  if (initialized) return;

  const sourcePool = new Map<string, BotCommand>();
  const allLegacy: BotCommand[] = [
    ...aiCommands,
    ...animeCommands,
    ...audioCommands,
    ...downloadCommands,
    ...economyCommands,
    ...ephotoAndLogoCommands,
    ...financeCommands,
    ...funAndGamesCommands,
    ...generalAndOthersCommands,
    ...groupAndOwnerAndSettingsCommands,
    ...imageCommands,
    ...privacyAndStatusCommands,
    ...religionAndSportsAndSupportCommands,
    ...searchAndToolsCommands,
    ...v3AiAndMediaCommands,
    ...v3ImageAndAutomationCommands,
    ...v3StatusAndSecurityCommands,
    ...v3ContactsAndGroupCommands,
    ...v3DevAdminAndUtilsCommands,
    // BWD-XMD overrides / additions take precedence
    ...bwdExtrasCommands,
  ];

  for (const cmd of allLegacy) {
    sourcePool.set(cmd.name.toLowerCase(), cmd);
  }

  const curatedList: BotCommand[] = [];
  const usedNames = new Set<string>();

  for (const cat of CATEGORY_ORDER) {
    const targetNames = CATEGORY_ASSIGNMENT[cat];
    const expected = EXPECTED_CATEGORY_COUNTS[cat];
    if (targetNames.length !== expected) {
      throw new Error(`Category count mismatch for ${cat}: expected ${expected}, got ${targetNames.length}.`);
    }

    for (const cmdName of targetNames) {
      const lower = cmdName.toLowerCase();
      if (usedNames.has(lower)) {
        throw new Error(`Duplicate canonical command detected in 260-command map: ${lower}`);
      }
      const impl = sourcePool.get(lower);
      if (!impl) {
        throw new Error(`Missing implementation for canonical BWD-XMD command: ${lower}`);
      }
      usedNames.add(lower);
      const extraAliases = LEGACY_ALIASES[lower] || [];
      const mergedAliases = Array.from(new Set([...(impl.aliases || []), ...extraAliases])).filter(
        (a) => a.toLowerCase() !== lower
      );
      curatedList.push({
        ...impl,
        name: lower,
        category: cat,
        aliases: mergedAliases,
      });
    }
  }

  if (curatedList.length !== 260) {
    throw new Error(`BWD-XMD registry must contain exactly 260 core commands, got ${curatedList.length}.`);
  }

  commandRegistry.registerMany(curatedList);

  // Restore any admin-defined custom commands from persistent store
  for (const custom of db.getCustomCommands()) {
    try {
      commandRegistry.registerCustom(custom);
    } catch {
      // skip invalid or colliding custom command
    }
  }

  initialized = true;
}
