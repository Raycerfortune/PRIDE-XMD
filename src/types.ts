export type PairingStatus =
  | 'idle'
  | 'connecting'
  | 'pairing_ready'
  | 'connected'
  | 'disconnected'
  | 'error';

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

export interface PairingSession {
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
  filename?: string;
  durationSec: number;
  aspectRatio?: '16:9' | '9:16' | '1:1';
  url?: string;
  enabled: boolean;
}

export interface BotAdminRecord {
  id?: string;
  phone: string;
  name: string;
  role: string;
  addedBy?: string;
  addedAt: number;
}

export interface WarningsSummary {
  globalMisuse: Array<{ user: string; count: number }>;
  bannedUsers: string[];
}

export interface MenuImageAsset {
  id: string;
  title: string;
  filename: string;
  url: string;
  source: 'builtin' | 'custom';
}

export interface CommandSummary {
  name: string;
  aliases: string[];
  category: string;
  description: string;
  shortDescription?: string;
  usage: string;
  ownerOnly: boolean;
  adminOnly: boolean;
  groupOnly: boolean;
  disabled?: boolean;
  isCustom?: boolean;
  usageCount?: number;
}

export interface CategorySummary {
  id: string;
  title: string;
  description: string;
  count: number;
}

export interface BotSettings {
  botName: string;
  slogan?: string;
  ownerName: string;
  ownerNumber: string;
  ownerEmail: string;
  secondaryAdminName?: string;
  secondaryAdminNumber?: string;
  createdDate: string;
  prefix: string;
  acceptedPrefixes?: string[];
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
  aiConfidenceThreshold: number;
  aiResponseMode: 'concise' | 'balanced' | 'detailed' | 'bilingual' | 'technical';
  aiMemoryTtlMinutes: number;
  autoWarnUnpairedEnabled: boolean;
  warningThreshold: number;
  maxBotAdmins: number;
  unknownAutoReply: boolean;
  unknownWelcomeMessage: string;
  unknownDelayMs: number;
  autoTypingEnabled: boolean;
  autoReadEnabled: boolean;
  autoRecordEnabled: boolean;
  autoViewStatusEnabled: boolean;
  autoReactEnabled: boolean;
  autoReactMode: 'fixed' | 'random';
  autoReactEmoji: string;
  statusReactEnabled: boolean;
  statusReactEmoji: string;
  statusSaveEnabled: boolean;
  antiLinkEnabled: boolean;
  antiSpamEnabled: boolean;
  antiFloodEnabled: boolean;
  antiFloodLimit: number;
  antiDeleteEnabled: boolean;
  antiDeleteSendToChat?: boolean;
  antiDeleteRetentionDays?: number;
  antiDeleteEncryptAtRest?: boolean;
  antiCallEnabled: boolean;
  instantUpdateNotifyEnabled?: boolean;
  welcomeEnabled: boolean;
  goodbyeEnabled: boolean;
  quietHoursEnabled: boolean;
  quietHoursStart: string;
  quietHoursEnd: string;
  activeRegion: MediaRegion | 'all';
  activeSeason: MediaSeason;
  activeAiProvider: 'gemini' | 'openai' | 'deepseek' | 'grok' | 'meta' | 'mistral' | 'qwen' | 'blackbox';
  language: string;
  maxPairingSlots: number;
}

export interface HealthStats {
  botName: string;
  slogan?: string;
  version: string;
  prefix: string;
  acceptedPrefixes?: string[];
  mode: 'public' | 'private';
  eatTime?: string;
  uptime: string;
  pluginCount: number;
  categoryCount: number;
  totalSessions: number;
  connectedSessions: number;
  pairingReadySessions: number;
  maxPairingSlots: number;
  adminCount?: number;
  maxBotAdmins?: number;
  alwaysOn24x7?: boolean;
  menuImageCount?: number;
  audioTrackCount?: number;
  videoAssetCount?: number;
  geminiConfigured: boolean;
}

export interface ConsoleMenuView {
  view: 'main' | 'category';
  activeCategory?: string;
  categories: Array<{
    index: number;
    id: string;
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
}

export interface ConsoleOutput {
  id: string;
  command: string;
  text: string;
  imageSvg?: string;
  imageDataUrl?: string;
  imageUrl?: string;
  audioTrack?: AudioTrack | null;
  audioUrl?: string;
  audioMime?: string;
  audioTitle?: string;
  audioSizeBytes?: number;
  videoUrl?: string;
  videoMime?: string;
  videoTitle?: string;
  videoSizeBytes?: number;
  gifPlayback?: boolean;
  documentUrl?: string;
  documentMime?: string;
  documentFileName?: string;
  documentSizeBytes?: number;
  hasAudioBuffer?: boolean;
  hasVideoBuffer?: boolean;
  menuView?: ConsoleMenuView | null;
  isError?: boolean;
  timestamp: number;
}

export interface BotLogEntry {
  id: string;
  timestamp: number;
  level: 'info' | 'success' | 'warn' | 'error';
  source: string;
  message: string;
  phone?: string;
}

export interface AuthSession {
  token: string;
  role: 'owner' | 'admin';
  actor: string;
  phone?: string;
}

export interface OwnerClaimView {
  claimed: boolean;
  ownerName: string;
  ownerPhone: string;
  claimedAt: number;
  lastLoginAt: number;
  permanentLock: boolean;
}

export interface AccessApprovalRequestView {
  id: string;
  name: string;
  phone: string;
  note?: string;
  status: 'pending' | 'approved' | 'rejected' | 'revoked';
  requestedAt: number;
  reviewedAt?: number;
  reviewedBy?: string;
}

export interface AuditLogEntry {
  id: string;
  timestamp: number;
  actor: string;
  role?: 'owner' | 'admin' | 'system';
  action: string;
  target: string;
  detail?: string;
}

export interface UnknownContactRecord {
  phone: string;
  name?: string;
  pushName?: string;
  firstSeen?: number;
  firstSeenAt?: number;
  lastSeen?: number;
  lastSeenAt?: number;
  messageCount: number;
  welcomed?: boolean;
  greeted?: boolean;
  reviewed?: boolean;
}

export interface ScheduledTaskRecord {
  id: string;
  targetJid: string;
  message: string;
  runAt: number;
  status: 'pending' | 'sent' | 'failed';
  createdBy: string;
}

export interface BackupSnapshot {
  filename: string;
  sizeBytes: number;
  createdAt: number;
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

export interface WelcomePreview {
  enabled: boolean;
  messageText: string;
  audioScript: string;
  audioReady: boolean;
  audioStatus: string;
  audioFilename: string | null;
  audioDurationSec: number | null;
  audioHasVoiceNarration: boolean;
  audioError: string | null;
  deliveries: WelcomeDeliveryRecord[];
}

export interface AntiDeleteRecordView {
  id: string;
  messageId: string;
  sessionPhone: string;
  chatJid: string;
  sender: string;
  senderName: string;
  mediaType: string;
  content: string;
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

export interface CmsContent {
  services: CmsServiceItem[];
  lessons: CmsLessonItem[];
  projects: CmsProjectItem[];
  updates: CmsUpdateItem[];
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

export interface PublicSitePayload {
  botName: string;
  slogan: string;
  version: string;
  eatTime: string;
  uptime: string;
  pluginCount: number;
  categoryCount: number;
  connectedSessions: number;
  contactInfo: {
    ownerName: string;
    ownerNumber: string;
    ownerEmail: string;
    secondaryAdminName: string;
    secondaryAdminNumber: string;
  };
  menuImages?: MenuImageAsset[];
  cms: CmsContent;
}

export interface AnalyticsPayload {
  analytics: {
    topCommands: Array<{ name: string; count: number; avgMs: number; errors: number; lastRun: number }>;
    totalUsers: number;
    unknownContactCount: number;
    aiStats: {
      totalRequests: number;
      cacheHits: number;
      languagesDetected: Record<string, number>;
    };
  };
  dbHealth: {
    storeBytes: number;
    backupCount: number;
    totalBackupBytes: number;
    sessionsCount: number;
    adminsCount: number;
    tracksCount: number;
    videosCount: number;
    usersCount: number;
    scheduledTasksCount: number;
    logsCount?: number;
    welcomeDeliveriesCount?: number;
    antiDeleteRecordsCount?: number;
    customCommandsCount?: number;
    contactSubmissionsCount?: number;
  };
  cacheStats: {
    entries: number;
    maxEntries: number;
    approxBytes: number;
  };
  system: {
    platform: string;
    arch: string;
    cpus: number;
    loadAvg: number[];
    rssMb: number;
    heapUsedMb: number;
    uptime: string;
    activeSockets: number;
  };
  auditLogs: AuditLogEntry[];
  scheduledTasks: ScheduledTaskRecord[];
}

export interface SecurityPayload {
  blacklist: string[];
  whitelist: string[];
  bannedUsers: string[];
  unknownContacts: UnknownContactRecord[];
  commandPermissionOverrides: Record<string, 'public' | 'admin' | 'owner'>;
  securityCriticalCommands: string[];
  auditLogs: AuditLogEntry[];
}

export interface UpdateNotificationEventView {
  id: string;
  category: string;
  title: string;
  summary: string;
  actor: string;
  source: 'cms' | 'settings' | 'command' | 'system';
  timestamp: number;
  eatTime: string;
  dmEnabled: boolean;
  totalPaired: number;
  sentCount: number;
  offlineCount: number;
  failedCount: number;
}

