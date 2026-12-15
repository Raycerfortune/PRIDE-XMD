export type CommandCategory =
  | 'AI & INTELLIGENCE'
  | 'DOWNLOADS'
  | 'MEDIA'
  | 'MUSIC'
  | 'TOOLS'
  | 'SETTINGS'
  | 'OWNER'
  | 'ADMINISTRATION'
  | 'AUTOMATIONS'
  | 'GROUPS'
  | 'MESSAGING'
  | 'PERSONALIZATION'
  | 'SEARCH'
  | 'WHATSAPP'
  | 'SECURITY'
  | 'SYSTEM';

export type LegacyCommandCategory =
  | 'AI'
  | 'ANIME'
  | 'AUDIO'
  | 'CONTACTS'
  | 'DOWNLOAD'
  | 'ECONOMY'
  | 'EPHOTO360'
  | 'FINANCE'
  | 'FUN'
  | 'GAMES'
  | 'GENERAL'
  | 'GROUP'
  | 'IMAGE'
  | 'LOGO'
  | 'OTHERS'
  | 'PRIVACY'
  | 'RELIGION'
  | 'SPORTS'
  | 'STATUS'
  | 'SUPPORT';

export type MediaRegion =
  | 'east_africa'
  | 'west_africa'
  | 'southern_africa'
  | 'europe'
  | 'asia'
  | 'north_america'
  | 'south_america'
  | 'middle_east'
  | 'caribbean'
  | 'international'
  | 'cyber';

export type MediaSeason =
  | 'all'
  | 'christmas'
  | 'new_year'
  | 'easter'
  | 'summer'
  | 'winter'
  | 'valentine'
  | 'regional'
  | 'birthday'
  | 'custom';

export interface CommandContext {
  commandName: string;
  invokedAlias?: string;
  sender: string;
  senderName: string;
  chatJid: string;
  isOwner: boolean;
  isAdmin: boolean;
  isVerifiedBotAdmin?: boolean;
  isGroup: boolean;
  args: string[];
  rawArgs: string;
  quotedText?: string;
  mediaType?: 'image' | 'video' | 'audio' | 'document' | null;
  prefix: string;
  source: 'whatsapp' | 'console';
  sessionPhone?: string;
  groupParticipants?: Array<{ id: string; admin?: string | null }>;
}

export interface AudioTrack {
  id: string;
  title: string;
  category: 'menu' | 'ai' | 'anime' | 'games' | 'economy' | 'general' | 'african' | 'rap';
  region?: MediaRegion;
  season?: MediaSeason;
  filename: string;
  durationSec: number;
  bpm: number;
  source: 'builtin' | 'custom';
  enabled: boolean;
  url?: string;
}

export interface VideoAsset {
  id: string;
  title: string;
  region: MediaRegion;
  season: MediaSeason;
  filename: string;
  durationSec: number;
  source: 'builtin' | 'custom';
  enabled: boolean;
  url?: string;
}

export interface MenuImageAsset {
  id: string;
  title: string;
  filename: string;
  url: string;
  source: 'builtin' | 'custom';
}

export interface CommandResponse {
  text: string;
  imageSvg?: string;
  imageDataUrl?: string;
  imageUrl?: string;
  imageFilePath?: string;
  audioTrack?: AudioTrack | null;
  audioBuffer?: Buffer;
  audioMime?: string;
  videoAsset?: VideoAsset | null;
  videoBuffer?: Buffer;
  videoMime?: string;
  gifPlayback?: boolean;
  ptt?: boolean;
  documentBuffer?: Buffer;
  documentMime?: string;
  documentFileName?: string;
  poll?: { name: string; values: string[]; selectableCount?: number };
  menuView?: {
    view: 'main' | 'category';
    activeCategory?: CommandCategory;
    categories: Array<{
      index: number;
      id: CommandCategory;
      icon: string;
      title: string;
      count: number;
    }>;
    commands?: Array<{
      name: string;
      emoji: string;
      usage: string;
      description: string;
    }>;
    prefix: string;
  };
  isError?: boolean;
  metadata?: Record<string, unknown>;
}

export interface BotCommand {
  name: string;
  aliases: string[];
  category: CommandCategory | LegacyCommandCategory;
  description: string;
  usage: string;
  cooldownSec?: number;
  ownerOnly?: boolean;
  adminOnly?: boolean;
  groupOnly?: boolean;
  mediaRequired?: boolean;
  execute: (ctx: CommandContext) => Promise<CommandResponse> | CommandResponse;
}

export interface CustomCommandRecord {
  name: string;
  category: CommandCategory;
  description: string;
  responseTemplate: string;
  adminOnly?: boolean;
  ownerOnly?: boolean;
  createdBy: string;
  createdAt: number;
}

export type PairingStatus =
  | 'idle'
  | 'connecting'
  | 'pairing_ready'
  | 'connected'
  | 'disconnected'
  | 'error';

export interface PairingSessionRecord {
  id: string;
  phone: string;
  label: string;
  status: PairingStatus;
  pairingCode: string | null;
  pairingCodeFormatted: string | null;
  pairingCodeIssuedAt: number | null;
  pairingCodeExpiresAt: number | null;
  connectedJid: string | null;
  connectedName: string | null;
  lastError: string | null;
  messagesHandled: number;
  createdAt: number;
  updatedAt: number;
}

export interface BotAdminRecord {
  id: string;
  phone: string;
  name: string;
  role: string;
  unlimitedUsage?: boolean;
  addedAt: number;
}

export interface OwnerAccountClaim {
  claimed: boolean;
  ownerName: string;
  ownerPhone: string;
  ownerEmail: string;
  claimedAt: number;
  lastLoginAt: number;
  permanentLock: true;
}

export interface AccessApprovalRequest {
  id: string;
  name: string;
  phone: string;
  note?: string;
  passcodeHash: string;
  status: 'pending' | 'approved' | 'rejected' | 'revoked';
  requestedAt: number;
  reviewedAt?: number;
  reviewedBy?: string;
}

export type AiProviderId =
  | 'gemini'
  | 'openai'
  | 'deepseek'
  | 'grok'
  | 'meta'
  | 'mistral'
  | 'qwen'
  | 'blackbox';

export interface WelcomeConfig {
  enabled: boolean;
  messageText: string;
  audioScript: string;
  audioFilename: string | null;
  audioMime: string | null;
  audioDurationSec: number | null;
  audioSizeBytes: number | null;
  audioHasVoiceNarration: boolean;
  audioSource: 'gemini-tts-mixed' | 'custom-upload' | 'none';
  audioStatus: 'ready' | 'missing_api_key' | 'failed' | 'not_generated';
  audioError: string | null;
  audioUpdatedAt: number | null;
}

export interface WelcomeDeliveryRecord {
  id: string;
  phone: string;
  jid: string;
  status: 'sent' | 'failed' | 'pending';
  attempts: number;
  textSent: boolean;
  audioAttached: boolean;
  deliveredAt: number | null;
  lastAttemptAt: number;
  lastError?: string | null;
}

export interface AntiDeleteRecord {
  id: string;
  messageId: string;
  sessionPhone: string;
  chatJid: string;
  sender: string;
  senderName: string;
  mediaType: string;
  encrypted: boolean;
  iv: string;
  authTag: string;
  ciphertext: string;
  storedAt: number;
  expiresAt: number;
  deletedAt: number | null;
  deletedBy: string | null;
}

export interface DownloadLogEntry {
  id: string;
  jobId?: string;
  command: string;
  queryOrUrl: string;
  mediaKind: 'audio' | 'video' | 'image' | 'gif' | 'document';
  title: string;
  sizeBytes: number;
  sourceLabel: string;
  adapterId?: string;
  matchScore?: number;
  mimeType?: string;
  status: 'success' | 'failed';
  error?: string;
  timestamp: number;
}

export interface CmsServiceItem {
  id: string;
  title: string;
  summary: string;
  deliverables: string[];
  category: string;
  featured: boolean;
}

export interface CmsLessonItem {
  id: string;
  track: 'AI Fundamentals' | 'Prompt & Automation' | 'Programming & APIs' | 'Bots & Deployment';
  level: 'Beginner' | 'Intermediate' | 'Practical Lab';
  title: string;
  durationMin: number;
  summary: string;
  content: string;
  codeExample: string;
  quizQuestion: string;
  quizOptions: string[];
  quizAnswerIndex: number;
}

export interface CmsProjectItem {
  id: string;
  title: string;
  status: 'Completed' | 'Ongoing' | 'Upcoming';
  stack: string;
  summary: string;
  imageKey: 'automation' | 'ailearning' | 'cloud';
  updatedAt: string;
}

export interface CmsUpdateItem {
  id: string;
  title: string;
  category: string;
  publishedAt: string;
  summary: string;
  body: string;
}

export interface ContactSubmissionRecord {
  id: string;
  name: string;
  email: string;
  phone?: string;
  subject: string;
  message: string;
  status: 'new' | 'reviewed';
  createdAt: number;
}

export interface CmsContent {
  services: CmsServiceItem[];
  lessons: CmsLessonItem[];
  projects: CmsProjectItem[];
  updates: CmsUpdateItem[];
}

export interface BotSettings {
  botName: string;
  slogan: string;
  ownerName: string;
  ownerNumber: string;
  ownerEmail: string;
  secondaryAdminName: string;
  secondaryAdminNumber: string;
  createdDate: string;
  prefix: string;
  acceptedPrefixes: string[];
  version: string;
  mode: 'public' | 'private';
  maintenanceMode: boolean;
  audioEnabled: boolean;
  commandAudioEnabled: boolean;
  autoReplyEnabled: boolean;
  aiBrainEnabled: boolean;
  awayModeEnabled: boolean;
  awayReplyMode?: 'text' | 'voice' | 'both';
  awayMessage: string;
  autoWarnUnpairedEnabled: boolean;
  warningThreshold: number;
  unknownAutoReply: boolean;
  unknownWelcomeMessage: string;
  unknownDelayMs: number;
  autoTypingEnabled: boolean;
  autoRecordEnabled: boolean;
  autoReadEnabled: boolean;
  autoReactEnabled: boolean;
  autoReactMode: 'fixed' | 'random';
  autoReactEmoji: string;
  autoViewStatusEnabled: boolean;
  statusReactEnabled: boolean;
  statusReactEmoji: string;
  statusSaveEnabled: boolean;
  antiLinkEnabled: boolean;
  antiSpamEnabled: boolean;
  antiFloodEnabled: boolean;
  antiFloodLimit: number;
  antiDeleteEnabled: boolean;
  antiDeleteSendToChat?: boolean;
  antiDeleteRetentionDays: number;
  antiDeleteEncryptAtRest: boolean;
  antiCallEnabled: boolean;
  instantUpdateNotifyEnabled?: boolean;
  welcomeEnabled: boolean;
  goodbyeEnabled: boolean;
  quietHoursEnabled: boolean;
  quietHoursStart: string | number;
  quietHoursEnd: string | number;
  activeAiProvider: AiProviderId;
  aiConfidenceThreshold: number;
  aiResponseMode: 'concise' | 'balanced' | 'detailed' | 'bilingual' | 'technical';
  aiMemoryTtlMinutes: number;
  activeRegion: MediaRegion | 'all';
  activeSeason: MediaSeason;
  language: string;
  maxPairingSlots: number;
  maxBotAdmins: number;
  disabledPlugins: string[];
  commandPermissionOverrides: Record<string, 'public' | 'admin' | 'owner'>;
  lastMenuImageId: string | null;
  lastMenuAudioId: string | null;
  lastTrackId?: string | null;
  lastMenuVideoId: string | null;
}

export interface EconomyAccount {
  userId: string;
  name: string;
  wallet: number;
  bank: number;
  xp: number;
  level: number;
  inventory: string[];
  lastDaily: number;
  lastWork: number;
  lastMine: number;
  lastFish: number;
  lastRob: number;
}

export interface BotLogEntry {
  id: string;
  timestamp: number;
  level: 'info' | 'success' | 'warn' | 'error';
  source: 'pairing' | 'command' | 'ai' | 'audio' | 'system' | 'automation' | 'security' | 'welcome' | 'cms';
  message: string;
  phone?: string;
}

export interface AdminAuditEntry {
  id: string;
  timestamp: number;
  actor: string;
  role: 'owner' | 'admin' | 'system';
  action: string;
  target?: string;
  detail: string;
}

export interface BlacklistEntry {
  target: string;
  reason: string;
  addedAt: number;
  addedBy: string;
}

export interface WhitelistEntry {
  target: string;
  note: string;
  addedAt: number;
}

export interface UnknownContactRecord {
  phone: string;
  name: string;
  pushName?: string;
  firstSeenAt: number;
  lastSeenAt: number;
  messageCount: number;
  greeted: boolean;
  reviewed?: boolean;
}

export interface ScheduledTaskRecord {
  id: string;
  chatJid: string;
  targetJid?: string;
  sessionPhone?: string;
  message: string;
  triggerAt: number;
  runAt?: number;
  createdBy: string;
  status: 'pending' | 'sent' | 'cancelled' | 'failed';
}

export interface UserPrefRecord {
  userId: string;
  language?: string;
  birthday?: string;
  bio?: string;
  persona?: string;
  nickname?: string;
  timezone?: string;
  stickerPack?: string;
  theme?: string;
  totalCommands: number;
  lastActiveAt: number;
}

export interface CommandStatRecord {
  count: number;
  errors: number;
  totalDurationMs?: number;
  lastUsedAt: number;
}

export interface AiStatsRecord {
  totalQueries: number;
  totalFallbacks: number;
  detectedLanguages: Record<string, number>;
  lastError?: string;
}

export interface BotStoreData {
  settings: BotSettings;
  dashboardAuthHash?: string;
  secondaryAdminAuthHash?: string;
  ownerClaim?: OwnerAccountClaim;
  accessRequests?: AccessApprovalRequest[];
  sessions: PairingSessionRecord[];
  botAdmins: BotAdminRecord[];
  customCommands: CustomCommandRecord[];
  welcomeConfig: WelcomeConfig;
  welcomeDeliveries: Record<string, WelcomeDeliveryRecord>;
  antiDeleteRecords: AntiDeleteRecord[];
  downloadLogs: DownloadLogEntry[];
  cmsContent: CmsContent;
  contactSubmissions: ContactSubmissionRecord[];
  audioTracks: AudioTrack[];
  videoAssets: VideoAsset[];
  economy: Record<string, EconomyAccount>;
  warnings: Record<string, Record<string, number>>;
  bannedUsers: string[];
  blacklist: BlacklistEntry[];
  whitelist: WhitelistEntry[];
  groupRules: Record<string, string>;
  unknownContacts: Record<string, UnknownContactRecord>;
  scheduledTasks: ScheduledTaskRecord[];
  userPrefs: Record<string, UserPrefRecord>;
  commandStats: Record<string, CommandStatRecord>;
  auditLogs: AdminAuditEntry[];
  aiStats: AiStatsRecord;
  logs: BotLogEntry[];
}
