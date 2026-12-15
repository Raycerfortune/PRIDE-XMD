import type { CommandCategory } from '../types.js';

export const EXACT_500_CATEGORY_COUNTS: Record<CommandCategory, number> = {
  'AI & INTELLIGENCE': 40,
  DOWNLOADS: 45,
  MEDIA: 35,
  MUSIC: 25,
  TOOLS: 35,
  SETTINGS: 25,
  OWNER: 25,
  ADMINISTRATION: 25,
  AUTOMATIONS: 35,
  GROUPS: 35,
  MESSAGING: 30,
  PERSONALIZATION: 25,
  SEARCH: 30,
  WHATSAPP: 25,
  SECURITY: 20,
  SYSTEM: 25,
};

export const EXACT_500_COMMANDS_MAP: Record<CommandCategory, string[]> = {
  'AI & INTELLIGENCE': [
    // 40 distinct AI & Intelligence commands
    'ai', 'gpt', 'gemini', 'deepseek', 'grok', 'mistral', 'brain', 'chat', 'explain', 'grammar',
    'code', 'math', 'translate', 'summarize', 'analyze', 'refactor', 'debug', 'story', 'aistats', 'aihealth',
    'claude', 'qwen', 'llama', 'copilot', 'bard', 'huggingface', 'perplexity', 'blackbox', 'palm', 'claude3',
    'gpt4', 'o1', 'deepseekr1', 'grok2', 'mistrallarge', 'phind', 'whisper', 'stt', 'tts', 'aiprompt'
  ],
  DOWNLOADS: [
    // 45 distinct download commands
    'song', 'play', 'video', 'ytmp3', 'ytmp4', 'download', 'media', 'youtube', 'trailer', 'tiktok',
    'instagram', 'facebook', 'spotify', 'lyrics', 'searchvideo', 'vidpool', 'document', 'mediainfo', 'apk', 'mediafire',
    'dlstats', 'audius', 'archive', 'podcastdl', 'dlhistory', 'soundcloud', 'bandcamp', 'mixcloud', 'pinterest', 'twitterdl',
    'redditdl', 'telegramdl', 'mega', 'gdrive', 'onedrive', 'dropbox', 'torrent', 'magnet', 'directdl', 'batchdl',
    'dlqueue', 'dlcancel', 'dlpause', 'dlresume', 'dlstatus'
  ],
  MEDIA: [
    // 35 distinct media commands
    'sticker', 'toimg', 'tovideo', 'blur', 'grayscale', 'invert', 'pixelate', 'resize', 'crop', 'watermark',
    'banner', 'logo', 'neonlogo', 'poster', 'avatar', 'palette', 'menuimg', 'gallery', 'thumbnail', 'enhance',
    'brightness', 'contrast', 'saturation', 'rotate', 'flip', 'sepia', 'vintage', 'cartoon', 'sketch', 'oilpaint',
    'glitch', 'duotone', 'frame', 'collage', 'compress'
  ],
  MUSIC: [
    // 25 distinct music commands
    'audio', 'afrobeat', 'rap', 'randomsong', 'searchmusic', 'audiolist', 'nexttrack', 'prevtrack', 'bass', 'nightcore',
    'slow', 'tomp3', 'ringtone', 'looper', 'bpm', 'equalizer', 'pitch', 'reverb', 'volume', 'karaoke',
    'instrumental', 'acapella', 'mashup', 'playlist', 'shuffle'
  ],
  TOOLS: [
    // 35 distinct tools commands
    'calc', 'qr', 'base64', 'encode', 'decode', 'hash', 'password', 'uuid', 'json', 'shorturl',
    'unit', 'bmi', 'age', 'timer', 'timezone', 'crypto', 'btc', 'forex', 'convert', 'textstats',
    'wordcount', 'charcount', 'reverse', 'slugify', 'markdown', 'html', 'xml', 'yaml', 'regex', 'colorpicker',
    'stopwatch', 'alarm', 'worldclock', 'random', 'dice'
  ],
  SETTINGS: [
    // 25 distinct settings commands
    'settings', 'setprefix', 'setmode', 'setlang', 'audioon', 'audiooff', 'toggleaudio', 'aimode', 'ailang', 'aiconfig',
    'aimemory', 'quiethours', 'privacy', 'reactmode', 'setawaymsg', 'settheme', 'timezonecfg', 'notifcfg', 'logcfg', 'prefixlist',
    'modepublic', 'modeprivate', 'modemaintenance', 'resetsettings', 'exportsettings'
  ],
  OWNER: [
    // 25 distinct owner commands
    'owner', 'verifyowner', 'addadmin', 'removeadmin', 'botadmins', 'maintenance', 'plugin', 'broadcast', 'backup', 'backups',
    'restore', 'logs', 'reconnect', 'restart', 'clearcache', 'sysupdate', 'shutdown', 'terminate', 'lockdownowner', 'auditowner',
    'configowner', 'tokenowner', 'sessionowner', 'dbowner', 'emergencyowner'
  ],
  ADMINISTRATION: [
    // 25 distinct administration commands
    'admincheck', 'adminlogs', 'adminstats', 'adminsettings', 'bypasslimits', 'ban', 'unban', 'warn', 'unwarn', 'warnings',
    'setwarnings', 'warningreset', 'cmdperm', 'permlist', 'auditlog', 'adminlist', 'adminpromote', 'admindemote', 'adminmute', 'adminunmute',
    'adminclear', 'adminbroadcast', 'adminkick', 'adminadd', 'adminreview'
  ],
  AUTOMATIONS: [
    // 35 distinct automations commands
    'autoreply', 'away', 'autowarn', 'autotyping', 'autoread', 'autorecord', 'autoreact', 'autoviewstatus', 'autoreactstatus', 'statussave',
    'antidelete', 'antideleteinfo', 'antideletepurge', 'welcomemsg', 'welcomeaudio', 'welcomepreview', 'unknownreply', 'unknowndelay', 'schedulemsg', 'scheduled',
    'autobackup', 'autopurge', 'autoping', 'autonotify', 'autosync', 'autoclean', 'autopoll', 'autochat', 'autosummary', 'autotranslate',
    'autoreminder', 'autostatus', 'autovoice', 'autodl', 'automedia'
  ],
  GROUPS: [
    // 35 distinct groups commands
    'kick', 'add', 'promote', 'demote', 'mute', 'unmute', 'tagall', 'hidetag', 'welcome', 'goodbye',
    'antilink', 'antispam', 'antiflood', 'floodlimit', 'groupinfo', 'setrules', 'getrules', 'link', 'revoke', 'poll',
    'grouplink', 'groupdesc', 'groupname', 'groupicon', 'groupexit', 'groupmembers', 'groupadmins', 'grouplock', 'groupunlock', 'groupannounce',
    'grouppoll', 'groupstats', 'grouplogs', 'groupbackup', 'grouprules'
  ],
  MESSAGING: [
    // 30 distinct messaging commands
    'menu', 'help', 'list', 'categories', 'say', 'announcenow', 'cancelschedule', 'reminder', 'vcard', 'contactinfo',
    'unknown', 'unsaved', 'exportcontacts', 'support', 'feedback', 'directmsg', 'forwardmsg', 'pinmsg', 'unpinmsg', 'starred',
    'broadcastmsg', 'groupmsg', 'scheduledmsg', 'draftmsg', 'clearmsg', 'searchmsg', 'quotemsg', 'reactmsg', 'replymsg', 'infomsg'
  ],
  PERSONALIZATION: [
    // 25 distinct personalization commands
    'setpref', 'myprefs', 'whoami', 'userstats', 'topusers', 'seen', 'botinfo', 'about', 'features', 'rules',
    'persona', 'setbio', 'nickname', 'stickermeta', 'theme', 'avatarset', 'statusset', 'coverset', 'signatureset', 'badgeset',
    'rankset', 'levelset', 'xpget', 'profileget', 'customget'
  ],
  SEARCH: [
    // 30 distinct search commands
    'google', 'wiki', 'weather', 'imdb', 'npm', 'github', 'dictionary', 'book', 'anime', 'manga',
    'football', 'standings', 'bible', 'quran', 'quote', 'lyricssearch', 'imagesearch', 'videosearch', 'audiosearch', 'torrentsearch',
    'appsearch', 'apksearch', 'docsearch', 'newsearch', 'mapsearch', 'jobsearch', 'coursensearch', 'recipe', 'medicinesearch', 'factsearch'
  ],
  WHATSAPP: [
    // 25 distinct whatsapp commands
    'pair', 'pairlist', 'pairhelp', 'session', 'logout', 'vv', 'chatinfo', 'msginfo', 'statusinfo', 'formatphone',
    'contactscan', 'devicescan', 'linkdevice', 'unlinkdevice', 'sessionstatus', 'sessionreset', 'sessionsync', 'sessionbackup', 'sessionrestore', 'sessionlogs',
    'sessionping', 'sessionhealth', 'sessionstats', 'sessionverify', 'sessionclean'
  ],
  SECURITY: [
    // 20 distinct security commands
    'callblock', 'blocknumber', 'unblocknumber', 'blacklist', 'whitelist', 'security', 'lockdown', 'unlockbot', 'scanurl', 'checkip',
    'antiphish', 'antivirus', 'firewall', 'rateLimit', 'ipcheck', 'sslcheck', 'dnscheck', 'portscan', 'vulnerability', 'auditsec'
  ],
  SYSTEM: [
    // 25 distinct system commands
    'ping', 'alive', 'uptime', 'status', 'sysinfo', 'runtime', 'health', 'version', 'speed', 'dbstatus',
    'memory', 'cpu', 'disk', 'load', 'network', 'threads', 'heap', 'garbage', 'os', 'node',
    'env', 'processes', 'services', 'metrics', 'diagnostics'
  ],
};
