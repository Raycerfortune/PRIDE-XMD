import fs from 'fs';
import path from 'path';
import {
  getDefaultCmsContent,
  getDefaultSettings,
  getDefaultWelcomeConfig,
} from '../config.js';
import type {
  AccessApprovalRequest,
  AdminAuditEntry,
  AiStatsRecord,
  AntiDeleteRecord,
  AudioTrack,
  BlacklistEntry,
  BotAdminRecord,
  BotLogEntry,
  BotSettings,
  BotStoreData,
  CmsContent,
  CommandStatRecord,
  ContactSubmissionRecord,
  CustomCommandRecord,
  DownloadLogEntry,
  EconomyAccount,
  MediaRegion,
  MediaSeason,
  OwnerAccountClaim,
  PairingSessionRecord,
  ScheduledTaskRecord,
  UnknownContactRecord,
  UserPrefRecord,
  VideoAsset,
  WelcomeConfig,
  WelcomeDeliveryRecord,
  WhitelistEntry,
} from '../types.js';
import { createId, isSamePhoneNumber, normalizePhoneNumber } from './utilities.js';

const ROOT_DIR = process.cwd();
const DATABASE_DIR = path.resolve(ROOT_DIR, 'database');
const BACKUPS_DIR = path.resolve(DATABASE_DIR, 'backups');
const SESSIONS_DIR = path.resolve(DATABASE_DIR, 'sessions');
const STORE_PATH = path.resolve(DATABASE_DIR, 'store.json');

function ensureDirs(): void {
  if (!fs.existsSync(DATABASE_DIR)) fs.mkdirSync(DATABASE_DIR, { recursive: true });
  if (!fs.existsSync(BACKUPS_DIR)) fs.mkdirSync(BACKUPS_DIR, { recursive: true });
  if (!fs.existsSync(SESSIONS_DIR)) fs.mkdirSync(SESSIONS_DIR, { recursive: true });
}

export function resolveSessionDir(phone: string): string {
  ensureDirs();
  const safePhone = phone.replace(/[^\d]/g, '');
  if (!safePhone || safePhone.length < 7 || safePhone.length > 15) {
    throw new Error('Invalid phone identifier for session directory.');
  }
  const target = path.resolve(SESSIONS_DIR, safePhone);
  if (!target.startsWith(SESSIONS_DIR + path.sep)) {
    throw new Error('Session directory path confinement violation.');
  }
  if (!fs.existsSync(target)) {
    fs.mkdirSync(target, { recursive: true });
  }
  return target;
}

export function deleteSessionDir(phone: string): void {
  const safePhone = phone.replace(/[^\d]/g, '');
  if (!safePhone) return;
  const target = path.resolve(SESSIONS_DIR, safePhone);
  if (!target.startsWith(SESSIONS_DIR + path.sep)) return;
  if (fs.existsSync(target)) {
    fs.rmSync(target, { recursive: true, force: true });
  }
}

export const ATTACHED_MENU_AUDIO_MANIFEST: Array<{
  id: string;
  title: string;
  category: AudioTrack['category'];
  region: MediaRegion;
  season: MediaSeason;
  sourceFile: string;
  filename: string;
  durationSec: number;
  bpm: number;
}> = [
  {
    id: 'trk_bwd_01',
    title: '21 Savage x Metro Boomin ft Drake - Mr. Right Now',
    category: 'rap',
    region: 'north_america',
    season: 'all',
    sourceFile: '21_Savage_x_Metro_Boomin_ft_Drake_-_Mr._Right_Now__Official_Audio__MP3_160K__9ce10074.mp3',
    filename: 'bwd_xmd_audio_01.mp3',
    durationSec: 194,
    bpm: 132,
  },
  {
    id: 'trk_bwd_02',
    title: 'Alan Walker & Ava Max - Alone, Pt. II',
    category: 'menu',
    region: 'europe',
    season: 'all',
    sourceFile: 'Alan_Walker___Ava_Max_-_Alone__Pt._II_MP3_160K__e4a1ccb5.mp3',
    filename: 'bwd_xmd_audio_02.mp3',
    durationSec: 179,
    bpm: 105,
  },
  {
    id: 'trk_bwd_03',
    title: 'Alan Walker - Faded',
    category: 'menu',
    region: 'europe',
    season: 'all',
    sourceFile: 'Alan_Walker_-_Faded_MP3_160K__ef21ef1c.mp3',
    filename: 'bwd_xmd_audio_03.mp3',
    durationSec: 212,
    bpm: 90,
  },
  {
    id: 'trk_bwd_04',
    title: 'Alan Walker - The Spectre',
    category: 'menu',
    region: 'europe',
    season: 'all',
    sourceFile: 'Alan_Walker_-_The_Spectre_MP3_160K__31c64afc.mp3',
    filename: 'bwd_xmd_audio_04.mp3',
    durationSec: 193,
    bpm: 128,
  },
  {
    id: 'trk_bwd_05',
    title: 'Alan Walker - Lost Control ft. Sorana',
    category: 'menu',
    region: 'europe',
    season: 'all',
    sourceFile: 'Alan_Walker___Lost_Control__Lyrics__ft._Sorana_MP3_160K__e401c500.mp3',
    filename: 'bwd_xmd_audio_05.mp3',
    durationSec: 222,
    bpm: 100,
  },
  {
    id: 'trk_bwd_06',
    title: 'Alan Walker, K-391, Tungevaag, Mangoo - PLAY',
    category: 'menu',
    region: 'europe',
    season: 'all',
    sourceFile: 'Alan_Walker__K-391__Tungevaag__Mangoo_-_PLAY__Lyrics__MP3_160K__ef7f8538.mp3',
    filename: 'bwd_xmd_audio_06.mp3',
    durationSec: 168,
    bpm: 126,
  },
  {
    id: 'trk_bwd_07',
    title: 'Kapitani x Toxic Lyrikali - SHING',
    category: 'african',
    region: 'east_africa',
    season: 'all',
    sourceFile: 'Kapitani_x_Toxic_Lyrikali_-_SHING__Official_Music_Video__MP3_160K__f7cf3cb3.mp3',
    filename: 'bwd_xmd_audio_07.mp3',
    durationSec: 185,
    bpm: 112,
  },
  {
    id: 'trk_bwd_08',
    title: 'Toxic Lyrikali - Mbebe',
    category: 'african',
    region: 'east_africa',
    season: 'all',
    sourceFile: 'Toxic_Lyrikali_-_Mbebe__Official_Music_Video__MP3_160K__34d0423b.mp3',
    filename: 'bwd_xmd_audio_08.mp3',
    durationSec: 176,
    bpm: 114,
  },
];

const DEFAULT_TRACKS: AudioTrack[] = ATTACHED_MENU_AUDIO_MANIFEST.map((item) => ({
  id: item.id,
  title: item.title,
  category: item.category,
  region: item.region,
  season: item.season,
  filename: item.filename,
  durationSec: item.durationSec,
  bpm: item.bpm,
  source: 'builtin' as const,
  enabled: true,
}));

const DEFAULT_VIDEOS: VideoAsset[] = [
  { id: 'vid_01', title: 'East Africa Nairobi Skyline Loop', region: 'east_africa', season: 'all', filename: 'bush_vid_01.mp4', durationSec: 8, source: 'builtin', enabled: true },
  { id: 'vid_02', title: 'West Africa Lagos Neon Stage', region: 'west_africa', season: 'regional', filename: 'bush_vid_02.mp4', durationSec: 9, source: 'builtin', enabled: true },
  { id: 'vid_03', title: 'Southern Africa Cape Town Sunset', region: 'southern_africa', season: 'summer', filename: 'bush_vid_03.mp4', durationSec: 10, source: 'builtin', enabled: true },
  { id: 'vid_04', title: 'Europe Cyber Grid Motion', region: 'europe', season: 'winter', filename: 'bush_vid_04.mp4', durationSec: 7, source: 'builtin', enabled: true },
  { id: 'vid_05', title: 'Asia Tokyo Hologram Matrix', region: 'asia', season: 'new_year', filename: 'bush_vid_05.mp4', durationSec: 8, source: 'builtin', enabled: true },
  { id: 'vid_06', title: 'North America 808 Visuals', region: 'north_america', season: 'all', filename: 'bush_vid_06.mp4', durationSec: 8, source: 'builtin', enabled: true },
  { id: 'vid_07', title: 'South America Carnival Pulse', region: 'south_america', season: 'regional', filename: 'bush_vid_07.mp4', durationSec: 9, source: 'builtin', enabled: true },
  { id: 'vid_08', title: 'Middle East Golden Dunes Loop', region: 'middle_east', season: 'all', filename: 'bush_vid_08.mp4', durationSec: 8, source: 'builtin', enabled: true },
  { id: 'vid_09', title: 'Caribbean Island Wave Reel', region: 'caribbean', season: 'summer', filename: 'bush_vid_09.mp4', durationSec: 8, source: 'builtin', enabled: true },
  { id: 'vid_10', title: 'International Festive Spark', region: 'international', season: 'christmas', filename: 'bush_vid_10.mp4', durationSec: 8, source: 'builtin', enabled: true },
  { id: 'vid_11', title: 'Valentine Crimson Neon Heart', region: 'cyber', season: 'valentine', filename: 'bush_vid_11.mp4', durationSec: 7, source: 'builtin', enabled: true },
  { id: 'vid_12', title: 'Birthday Celebration Confetti', region: 'international', season: 'birthday', filename: 'bush_vid_12.mp4', durationSec: 7, source: 'builtin', enabled: true },
];

const SEEDED_ADMINS: BotAdminRecord[] = [
  {
    id: 'adm_dismas_ke',
    phone: '0701171694',
    name: 'DISMAS KE',
    role: 'Admin',
    unlimitedUsage: true,
    addedAt: Date.now(),
  },
];

function createInitialStore(): BotStoreData {
  return {
    settings: getDefaultSettings(),
    accessRequests: [],
    sessions: [],
    botAdmins: [...SEEDED_ADMINS],
    customCommands: [],
    welcomeConfig: getDefaultWelcomeConfig(),
    welcomeDeliveries: {},
    antiDeleteRecords: [],
    downloadLogs: [],
    cmsContent: getDefaultCmsContent(),
    contactSubmissions: [],
    audioTracks: DEFAULT_TRACKS,
    videoAssets: DEFAULT_VIDEOS,
    economy: {},
    warnings: {},
    bannedUsers: [],
    blacklist: [],
    whitelist: [],
    groupRules: {},
    unknownContacts: {},
    scheduledTasks: [],
    userPrefs: {},
    commandStats: {},
    auditLogs: [],
    aiStats: { totalQueries: 0, totalFallbacks: 0, detectedLanguages: {} },
    logs: [],
  };
}

class BotDatabase {
  private data: BotStoreData;

  constructor() {
    ensureDirs();
    this.data = this.load();
  }

  reload(): void {
    this.data = this.load();
  }

  private load(): BotStoreData {
    try {
      if (fs.existsSync(STORE_PATH)) {
        const raw = fs.readFileSync(STORE_PATH, 'utf8');
        const parsed = JSON.parse(raw) as Partial<BotStoreData>;
        const defaults = createInitialStore();
        const existingTracks = Array.isArray(parsed.audioTracks) ? parsed.audioTracks : [];
        // Drop legacy pride_track_*.wav entries cleanly so only the 8 attached MP3 tracks (plus valid custom non-wav tracks) remain
        const customTracks = existingTracks.filter(
          (t) => t.source === 'custom' && !/^pride_track_\d+\.wav$/i.test(t.filename || '')
        );
        const mergedBuiltins = DEFAULT_TRACKS.map((d) => {
          const prev = existingTracks.find((e) => e.id === d.id);
          return prev ? { ...d, enabled: prev.enabled } : d;
        });
        const combinedTracks = [...mergedBuiltins, ...customTracks];

        const existingVideos = Array.isArray(parsed.videoAssets) ? parsed.videoAssets : [];
        const customVideos = existingVideos.filter((v) => v.source === 'custom');
        const mergedVideos = DEFAULT_VIDEOS.map((d) => {
          const prev = existingVideos.find((e) => e.id === d.id);
          return prev ? { ...d, enabled: prev.enabled } : d;
        });

        const mergedSettings: BotSettings = {
          ...defaults.settings,
          ...(parsed.settings || {}),
          disabledPlugins: Array.isArray(parsed.settings?.disabledPlugins)
            ? parsed.settings!.disabledPlugins
            : [],
          acceptedPrefixes:
            Array.isArray(parsed.settings?.acceptedPrefixes) && parsed.settings!.acceptedPrefixes.length > 0
              ? parsed.settings!.acceptedPrefixes
              : ['.', '!'],
          commandPermissionOverrides:
            parsed.settings?.commandPermissionOverrides && typeof parsed.settings.commandPermissionOverrides === 'object'
              ? parsed.settings.commandPermissionOverrides
              : {},
        };

        // Upgrade legacy bot identities cleanly to BWD-XMD V4
        if (
          !mergedSettings.botName ||
          mergedSettings.botName === 'PRIDE AI' ||
          mergedSettings.botName === 'BUSH BOT V3' ||
          mergedSettings.botName === 'BWD-XMD'
        ) {
          mergedSettings.botName = 'BWD-XMD V4';
        }
        if (mergedSettings.lastMenuImageId && mergedSettings.lastMenuImageId.startsWith('img_pride_menu_')) {
          mergedSettings.lastMenuImageId = null;
        }
        if (mergedSettings.lastMenuAudioId && mergedSettings.lastMenuAudioId.startsWith('trk_pride_')) {
          mergedSettings.lastMenuAudioId = null;
        }
        if (mergedSettings.lastTrackId && mergedSettings.lastTrackId.startsWith('trk_pride_')) {
          mergedSettings.lastTrackId = null;
        }
        if (!mergedSettings.slogan) {
          mergedSettings.slogan = 'INNOVATE • LEARN • BUILD • DEPLOY.';
        }
        if (!mergedSettings.ownerName || mergedSettings.ownerName === 'PRIDE ARCHITECT') {
          mergedSettings.ownerName = 'GEORGE BUSH';
        }
        if (!mergedSettings.ownerNumber) mergedSettings.ownerNumber = '0768832979';
        if (!mergedSettings.ownerEmail) mergedSettings.ownerEmail = 'bushgeorge477@gmail.com';
        if (!mergedSettings.secondaryAdminName) mergedSettings.secondaryAdminName = 'DISMAS KE';
        if (!mergedSettings.secondaryAdminNumber) mergedSettings.secondaryAdminNumber = '0701171694';
        if (!mergedSettings.createdDate) mergedSettings.createdDate = '2026/12/12';
        mergedSettings.maxBotAdmins = 10;
        mergedSettings.version = '4.0.0';

        // Ensure DISMAS KE is present if admins list was empty
        const existingAdmins = Array.isArray(parsed.botAdmins) ? parsed.botAdmins.slice(0, 10) : [];
        if (!existingAdmins.some((a) => isSamePhoneNumber(a.phone, '0701171694'))) {
          existingAdmins.unshift(SEEDED_ADMINS[0]);
        }

        const mergedWelcomeConfig: WelcomeConfig = {
          ...defaults.welcomeConfig,
          ...(parsed.welcomeConfig || {}),
        };
        if (
          mergedWelcomeConfig.messageText?.startsWith('WELCOME TO THE NEXT GENERATION OF TECHNOLOGY.') &&
          !mergedWelcomeConfig.messageText.includes('🚀 WELCOME TO BWD-XMD BOT!')
        ) {
          mergedWelcomeConfig.messageText = defaults.welcomeConfig.messageText;
        }
        if (
          /greetings,\s*and welcome to bwd-xmd/i.test(mergedWelcomeConfig.audioScript || '') &&
          !mergedWelcomeConfig.audioScript.startsWith('WELCOME TO BWD-XMD BOT, MADE BY BUSH AND DISMAS.')
        ) {
          mergedWelcomeConfig.audioScript = defaults.welcomeConfig.audioScript;
        }

        const mergedCms: CmsContent = {
          services:
            Array.isArray(parsed.cmsContent?.services) && parsed.cmsContent!.services.length > 0
              ? parsed.cmsContent!.services
              : defaults.cmsContent.services,
          lessons:
            Array.isArray(parsed.cmsContent?.lessons) && parsed.cmsContent!.lessons.length > 0
              ? parsed.cmsContent!.lessons
              : defaults.cmsContent.lessons,
          projects:
            Array.isArray(parsed.cmsContent?.projects) && parsed.cmsContent!.projects.length > 0
              ? parsed.cmsContent!.projects
              : defaults.cmsContent.projects,
          updates:
            Array.isArray(parsed.cmsContent?.updates) && parsed.cmsContent!.updates.length > 0
              ? parsed.cmsContent!.updates
              : defaults.cmsContent.updates,
        };

        // One-time migration for single-owner permanent registration model:
        // If upgrading from pre-ownerClaim schema without ADMIN_DASHBOARD_PASSCODE env var, allow the owner to claim their permanent lock once.
        const hasValidOwnerClaim = Boolean(parsed.ownerClaim?.claimed && parsed.dashboardAuthHash);
        const migratedAuthHash = hasValidOwnerClaim ? parsed.dashboardAuthHash : undefined;

        const loaded: BotStoreData = {
          settings: mergedSettings,
          dashboardAuthHash: migratedAuthHash,
          secondaryAdminAuthHash: hasValidOwnerClaim ? parsed.secondaryAdminAuthHash : undefined,
          ownerClaim: hasValidOwnerClaim ? parsed.ownerClaim : undefined,
          accessRequests: Array.isArray(parsed.accessRequests) ? parsed.accessRequests : [],
          sessions: Array.isArray(parsed.sessions) ? parsed.sessions : [],
          botAdmins: existingAdmins.slice(0, 10),
          customCommands: Array.isArray(parsed.customCommands) ? parsed.customCommands : [],
          welcomeConfig: mergedWelcomeConfig,
          welcomeDeliveries: parsed.welcomeDeliveries || {},
          antiDeleteRecords: Array.isArray(parsed.antiDeleteRecords) ? parsed.antiDeleteRecords : [],
          downloadLogs: Array.isArray(parsed.downloadLogs) ? parsed.downloadLogs.slice(0, 150) : [],
          cmsContent: mergedCms,
          contactSubmissions: Array.isArray(parsed.contactSubmissions) ? parsed.contactSubmissions.slice(0, 200) : [],
          audioTracks: combinedTracks.length > 0 ? combinedTracks : defaults.audioTracks,
          videoAssets: [...mergedVideos, ...customVideos],
          economy: parsed.economy || {},
          warnings: parsed.warnings || {},
          bannedUsers: Array.isArray(parsed.bannedUsers) ? parsed.bannedUsers : [],
          blacklist: Array.isArray(parsed.blacklist) ? parsed.blacklist : [],
          whitelist: Array.isArray(parsed.whitelist) ? parsed.whitelist : [],
          groupRules: parsed.groupRules || {},
          unknownContacts: parsed.unknownContacts || {},
          scheduledTasks: Array.isArray(parsed.scheduledTasks) ? parsed.scheduledTasks : [],
          userPrefs: parsed.userPrefs || {},
          commandStats: parsed.commandStats || {},
          auditLogs: Array.isArray(parsed.auditLogs) ? parsed.auditLogs.slice(0, 250) : [],
          aiStats: parsed.aiStats || { totalQueries: 0, totalFallbacks: 0, detectedLanguages: {} },
          logs: Array.isArray(parsed.logs) ? parsed.logs.slice(0, 300) : [],
        };
        return loaded;
      }
    } catch {
      // Fall back to fresh store if corrupted
    }
    const fresh = createInitialStore();
    this.saveSync(fresh);
    return fresh;
  }

  private saveSync(targetData?: BotStoreData): void {
    ensureDirs();
    const payload = JSON.stringify(targetData ?? this.data, null, 2);
    const tmpPath = `${STORE_PATH}.tmp`;
    fs.writeFileSync(tmpPath, payload, 'utf8');
    fs.renameSync(tmpPath, STORE_PATH);
  }

  // Dashboard Auth Hash & Permanent Single-Owner Lock + Approval Requests
  getDashboardAuthHash(): string | undefined {
    return this.data.dashboardAuthHash;
  }

  setDashboardAuthHash(hash: string): void {
    this.data.dashboardAuthHash = hash;
    this.saveSync();
  }

  getOwnerClaim(): OwnerAccountClaim | undefined {
    return this.data.ownerClaim ? { ...this.data.ownerClaim } : undefined;
  }

  claimPermanentOwner(hash: string): OwnerAccountClaim {
    const s = this.data.settings;
    const now = Date.now();
    const claim: OwnerAccountClaim = {
      claimed: true,
      ownerName: s.ownerName || 'GEORGE BUSH',
      ownerPhone: s.ownerNumber || '0768832979',
      ownerEmail: s.ownerEmail || 'bushgeorge477@gmail.com',
      claimedAt: now,
      lastLoginAt: now,
      permanentLock: true,
    };
    this.data.dashboardAuthHash = hash;
    this.data.ownerClaim = claim;
    this.saveSync();
    return { ...claim };
  }

  touchOwnerLogin(): void {
    if (this.data.ownerClaim) {
      this.data.ownerClaim.lastLoginAt = Date.now();
      this.saveSync();
    }
  }

  getAccessRequests(): AccessApprovalRequest[] {
    return (this.data.accessRequests || [])
      .map((r) => ({ ...r }))
      .sort((a, b) => b.requestedAt - a.requestedAt);
  }

  findAccessRequestByPhone(phone: string): AccessApprovalRequest | undefined {
    const found = (this.data.accessRequests || []).find((r) => isSamePhoneNumber(r.phone, phone));
    return found ? { ...found } : undefined;
  }

  findAccessRequestByName(name: string): AccessApprovalRequest | undefined {
    const clean = name.trim().toLowerCase();
    if (!clean) return undefined;
    const found = (this.data.accessRequests || []).find((r) => r.name.trim().toLowerCase() === clean);
    return found ? { ...found } : undefined;
  }

  submitAccessRequest(input: {
    name: string;
    phone: string;
    note?: string;
    passcodeHash: string;
  }): AccessApprovalRequest {
    const norm = normalizePhoneNumber(input.phone);
    if (!norm.valid) {
      throw new Error(norm.error || 'Provide a valid phone number.');
    }
    if (!this.data.accessRequests) this.data.accessRequests = [];
    const existingIdx = this.data.accessRequests.findIndex((r) => isSamePhoneNumber(r.phone, norm.phone));
    if (existingIdx >= 0) {
      const existing = this.data.accessRequests[existingIdx];
      if (existing.status === 'approved') {
        throw new Error('This phone number is already approved by the Owner. Switch to Approved User Login.');
      }
      const updated: AccessApprovalRequest = {
        ...existing,
        name: input.name.trim().slice(0, 60) || existing.name,
        note: input.note?.trim().slice(0, 200),
        passcodeHash: input.passcodeHash,
        status: 'pending',
        requestedAt: Date.now(),
        reviewedAt: undefined,
        reviewedBy: undefined,
      };
      this.data.accessRequests[existingIdx] = updated;
      this.saveSync();
      return { ...updated };
    }

    const record: AccessApprovalRequest = {
      id: createId('req'),
      name: input.name.trim().slice(0, 60),
      phone: norm.phone,
      note: input.note?.trim().slice(0, 200),
      passcodeHash: input.passcodeHash,
      status: 'pending',
      requestedAt: Date.now(),
    };
    this.data.accessRequests.unshift(record);
    this.saveSync();
    return { ...record };
  }

  reviewAccessRequest(
    idOrPhone: string,
    status: 'approved' | 'rejected' | 'revoked',
    reviewer: string
  ): AccessApprovalRequest | null {
    if (!this.data.accessRequests) this.data.accessRequests = [];
    const cleanPhone = idOrPhone.replace(/[^\d]/g, '');
    const rec = this.data.accessRequests.find(
      (r) => r.id === idOrPhone || (cleanPhone && isSamePhoneNumber(r.phone, cleanPhone))
    );
    if (!rec) return null;
    rec.status = status;
    rec.reviewedAt = Date.now();
    rec.reviewedBy = reviewer;
    this.saveSync();
    return { ...rec };
  }

  upsertApprovedAccess(input: {
    name: string;
    phone: string;
    passcodeHash: string;
    reviewer: string;
  }): AccessApprovalRequest {
    const norm = normalizePhoneNumber(input.phone);
    if (!norm.valid) {
      throw new Error(norm.error || 'Invalid phone number.');
    }
    if (!this.data.accessRequests) this.data.accessRequests = [];
    const idx = this.data.accessRequests.findIndex((r) => isSamePhoneNumber(r.phone, norm.phone));
    const now = Date.now();
    const record: AccessApprovalRequest = {
      id: idx >= 0 ? this.data.accessRequests[idx].id : createId('req'),
      name: input.name.trim().slice(0, 60) || `User +${norm.phone}`,
      phone: norm.phone,
      note: 'Pre-approved by Owner',
      passcodeHash: input.passcodeHash,
      status: 'approved',
      requestedAt: idx >= 0 ? this.data.accessRequests[idx].requestedAt : now,
      reviewedAt: now,
      reviewedBy: input.reviewer,
    };
    if (idx >= 0) {
      this.data.accessRequests[idx] = record;
    } else {
      this.data.accessRequests.unshift(record);
    }
    this.saveSync();
    return { ...record };
  }

  removeAccessRequest(id: string): boolean {
    const before = (this.data.accessRequests || []).length;
    this.data.accessRequests = (this.data.accessRequests || []).filter((r) => r.id !== id);
    if (this.data.accessRequests.length !== before) {
      this.saveSync();
      return true;
    }
    return false;
  }

  isApprovedUserActive(phone?: string): boolean {
    if (!phone) return false;
    const req = this.findAccessRequestByPhone(phone);
    return Boolean(req && req.status === 'approved');
  }

  getSecondaryAdminAuthHash(): string | undefined {
    return this.data.secondaryAdminAuthHash;
  }

  setSecondaryAdminAuthHash(hash: string): void {
    this.data.secondaryAdminAuthHash = hash;
    this.saveSync();
  }

  getSettings(): BotSettings {
    return {
      ...this.data.settings,
      acceptedPrefixes: [...(this.data.settings.acceptedPrefixes || ['.', '!'])],
      disabledPlugins: [...(this.data.settings.disabledPlugins || [])],
      commandPermissionOverrides: { ...(this.data.settings.commandPermissionOverrides || {}) },
    };
  }

  updateSettings(patch: Partial<BotSettings>): BotSettings {
    this.data.settings = { ...this.data.settings, ...patch };
    this.saveSync();
    return this.getSettings();
  }

  // ================= WELCOME SYSTEM & AUDIO =================
  getWelcomeConfig(): WelcomeConfig {
    return { ...this.data.welcomeConfig };
  }

  updateWelcomeConfig(patch: Partial<WelcomeConfig>): WelcomeConfig {
    this.data.welcomeConfig = { ...this.data.welcomeConfig, ...patch };
    this.saveSync();
    return this.getWelcomeConfig();
  }

  getWelcomeDelivery(phoneOrJid: string): WelcomeDeliveryRecord | undefined {
    const key = this.normalizeUserKey(phoneOrJid);
    const rec = this.data.welcomeDeliveries?.[key];
    return rec ? { ...rec } : undefined;
  }

  getAllWelcomeDeliveries(): WelcomeDeliveryRecord[] {
    return Object.values(this.data.welcomeDeliveries || {})
      .map((r) => ({ ...r }))
      .sort((a, b) => (b.lastAttemptAt || 0) - (a.lastAttemptAt || 0));
  }

  saveWelcomeDelivery(record: WelcomeDeliveryRecord): WelcomeDeliveryRecord {
    const key = this.normalizeUserKey(record.phone);
    if (!this.data.welcomeDeliveries) this.data.welcomeDeliveries = {};
    this.data.welcomeDeliveries[key] = { ...record };
    this.saveSync();
    return { ...record };
  }

  deleteWelcomeDelivery(phoneOrJid: string): boolean {
    const key = this.normalizeUserKey(phoneOrJid);
    if (this.data.welcomeDeliveries?.[key]) {
      delete this.data.welcomeDeliveries[key];
      this.saveSync();
      return true;
    }
    return false;
  }

  // ================= PRIVACY-CONSCIOUS ANTI-DELETE VAULT =================
  purgeExpiredAntiDelete(): number {
    const now = Date.now();
    const list = this.data.antiDeleteRecords || [];
    const kept = list.filter((r) => r.expiresAt > now);
    const removed = list.length - kept.length;
    if (removed > 0) {
      this.data.antiDeleteRecords = kept;
      this.saveSync();
    }
    return removed;
  }

  addAntiDeleteRecord(record: AntiDeleteRecord): void {
    this.purgeExpiredAntiDelete();
    if (!this.data.antiDeleteRecords) this.data.antiDeleteRecords = [];
    this.data.antiDeleteRecords.unshift(record);
    if (this.data.antiDeleteRecords.length > 500) {
      this.data.antiDeleteRecords = this.data.antiDeleteRecords.slice(0, 500);
    }
    this.saveSync();
  }

  markAntiDeleteRevoked(messageId: string, actor: string): AntiDeleteRecord | null {
    const rec = (this.data.antiDeleteRecords || []).find((r) => r.messageId === messageId);
    if (!rec) return null;
    rec.deletedAt = Date.now();
    rec.deletedBy = actor;
    this.saveSync();
    return { ...rec };
  }

  getAntiDeleteRecords(): AntiDeleteRecord[] {
    this.purgeExpiredAntiDelete();
    return (this.data.antiDeleteRecords || []).map((r) => ({ ...r }));
  }

  purgeAllAntiDeleteRecords(): number {
    const count = (this.data.antiDeleteRecords || []).length;
    this.data.antiDeleteRecords = [];
    this.saveSync();
    return count;
  }

  // ================= CUSTOM COMMANDS & DOWNLOAD LOGS =================
  getCustomCommands(): CustomCommandRecord[] {
    return (this.data.customCommands || []).map((c) => ({ ...c }));
  }

  upsertCustomCommand(cmd: CustomCommandRecord): CustomCommandRecord {
    if (!this.data.customCommands) this.data.customCommands = [];
    const name = cmd.name.toLowerCase().trim();
    this.data.customCommands = this.data.customCommands.filter((c) => c.name !== name);
    const clean = { ...cmd, name };
    this.data.customCommands.push(clean);
    this.saveSync();
    return { ...clean };
  }

  removeCustomCommand(name: string): boolean {
    const key = name.toLowerCase().trim();
    const before = (this.data.customCommands || []).length;
    this.data.customCommands = (this.data.customCommands || []).filter((c) => c.name !== key);
    if (this.data.customCommands.length !== before) {
      this.saveSync();
      return true;
    }
    return false;
  }

  recordDownloadLog(entry: Omit<DownloadLogEntry, 'id' | 'timestamp'>): DownloadLogEntry {
    const item: DownloadLogEntry = {
      ...entry,
      id: createId('dl'),
      timestamp: Date.now(),
    };
    if (!this.data.downloadLogs) this.data.downloadLogs = [];
    this.data.downloadLogs.unshift(item);
    if (this.data.downloadLogs.length > 150) {
      this.data.downloadLogs = this.data.downloadLogs.slice(0, 150);
    }
    this.saveSync();
    return item;
  }

  getDownloadLogs(limit = 50): DownloadLogEntry[] {
    return (this.data.downloadLogs || []).slice(0, limit);
  }

  // ================= CMS & PUBLIC CONTACT SUBMISSIONS =================
  getCmsContent(): CmsContent {
    const c = this.data.cmsContent || getDefaultCmsContent();
    return {
      services: c.services.map((x) => ({ ...x, deliverables: [...x.deliverables] })),
      lessons: c.lessons.map((x) => ({ ...x, quizOptions: [...x.quizOptions] })),
      projects: c.projects.map((x) => ({ ...x })),
      updates: c.updates.map((x) => ({ ...x })),
    };
  }

  updateCmsContent(patch: Partial<CmsContent>): CmsContent {
    const cur = this.getCmsContent();
    this.data.cmsContent = {
      services: patch.services ?? cur.services,
      lessons: patch.lessons ?? cur.lessons,
      projects: patch.projects ?? cur.projects,
      updates: patch.updates ?? cur.updates,
    };
    this.saveSync();
    return this.getCmsContent();
  }

  addContactSubmission(sub: Omit<ContactSubmissionRecord, 'id' | 'status' | 'createdAt'>): ContactSubmissionRecord {
    const record: ContactSubmissionRecord = {
      ...sub,
      id: createId('msg'),
      status: 'new',
      createdAt: Date.now(),
    };
    if (!this.data.contactSubmissions) this.data.contactSubmissions = [];
    this.data.contactSubmissions.unshift(record);
    if (this.data.contactSubmissions.length > 200) {
      this.data.contactSubmissions = this.data.contactSubmissions.slice(0, 200);
    }
    this.saveSync();
    return record;
  }

  getContactSubmissions(): ContactSubmissionRecord[] {
    return (this.data.contactSubmissions || []).map((c) => ({ ...c }));
  }

  markContactReviewed(id: string): boolean {
    const item = (this.data.contactSubmissions || []).find((c) => c.id === id);
    if (!item) return false;
    item.status = 'reviewed';
    this.saveSync();
    return true;
  }

  // ================= SESSIONS =================
  getSessions(): PairingSessionRecord[] {
    return this.data.sessions.map((s) => ({ ...s }));
  }

  getSessionByPhone(phone: string): PairingSessionRecord | undefined {
    const found = this.data.sessions.find((s) => isSamePhoneNumber(s.phone, phone));
    return found ? { ...found } : undefined;
  }

  isPairedPhone(phone: string): boolean {
    const clean = phone.replace(/[^\d]/g, '');
    if (!clean) return false;
    return this.data.sessions.some((s) => isSamePhoneNumber(s.phone, clean) && s.status === 'connected');
  }

  upsertSession(record: PairingSessionRecord): PairingSessionRecord {
    const idx = this.data.sessions.findIndex((s) => s.phone === record.phone);
    if (idx >= 0) {
      this.data.sessions[idx] = { ...record, updatedAt: Date.now() };
    } else {
      this.data.sessions.push({ ...record, updatedAt: Date.now() });
    }
    this.saveSync();
    return { ...record };
  }

  removeSession(phone: string): boolean {
    const before = this.data.sessions.length;
    this.data.sessions = this.data.sessions.filter((s) => s.phone !== phone);
    if (this.data.sessions.length !== before) {
      deleteSessionDir(phone);
      this.saveSync();
      return true;
    }
    return false;
  }

  // ================= 10-ADMIN AREA REGISTRY =================
  getBotAdmins(): BotAdminRecord[] {
    return (this.data.botAdmins || []).map((a) => ({ ...a }));
  }

  isBotAdmin(phoneOrId: string): boolean {
    const clean = phoneOrId.replace(/[^\d]/g, '');
    if (!clean) return false;
    return (this.data.botAdmins || []).some((a) => isSamePhoneNumber(a.phone, clean));
  }

  addBotAdmin(
    phoneInput: string,
    name = '',
    role = 'Bot Admin'
  ): { ok: boolean; admin?: BotAdminRecord; error?: string } {
    const norm = normalizePhoneNumber(phoneInput);
    if (!norm.valid) {
      return { ok: false, error: norm.error || 'Invalid phone number.' };
    }
    const existing = this.data.botAdmins.find((a) => isSamePhoneNumber(a.phone, norm.phone));
    if (existing) {
      return { ok: false, error: `Phone +${norm.phone} is already registered in the Admins Area.` };
    }
    const maxAdmins = this.data.settings.maxBotAdmins || 10;
    if (this.data.botAdmins.length >= maxAdmins) {
      return { ok: false, error: `Admins Area capacity (${maxAdmins}/${maxAdmins}) is full. Remove an admin first.` };
    }
    const record: BotAdminRecord = {
      id: createId('adm'),
      phone: norm.phone,
      name: name.trim().slice(0, 40) || `Admin ${this.data.botAdmins.length + 1}`,
      role: role.trim().slice(0, 30) || 'Bot Admin',
      unlimitedUsage: true,
      addedAt: Date.now(),
    };
    this.data.botAdmins.push(record);
    this.unbanUser(norm.phone);
    this.clearWarnings('__global_misuse__', norm.phone);
    this.saveSync();
    this.addAuditLog({
      actor: this.data.settings.ownerName,
      role: 'owner',
      action: 'admin_added',
      detail: `Added +${norm.phone} (${record.name}) to 10-Admin Area (${this.data.botAdmins.length}/${maxAdmins}).`,
    });
    this.addLog({
      level: 'info',
      source: 'security',
      phone: norm.phone,
      message: `Added +${norm.phone} (${record.name}) to 10-Admin Area (${this.data.botAdmins.length}/${maxAdmins}).`,
    });
    return { ok: true, admin: { ...record } };
  }

  removeBotAdmin(phoneOrId: string): boolean {
    const clean = phoneOrId.replace(/[^\d]/g, '');
    const before = this.data.botAdmins.length;
    this.data.botAdmins = this.data.botAdmins.filter(
      (a) => a.id !== phoneOrId && (!clean || !isSamePhoneNumber(a.phone, clean))
    );
    if (this.data.botAdmins.length !== before) {
      this.saveSync();
      this.addAuditLog({
        actor: this.data.settings.ownerName,
        role: 'owner',
        action: 'admin_removed',
        detail: `Removed admin "${phoneOrId}" from 10-Admin Area.`,
      });
      this.addLog({
        level: 'info',
        source: 'security',
        message: `Removed admin "${phoneOrId}" from Admins Area.`,
      });
      return true;
    }
    return false;
  }

  // Audio & Video Media Collections
  getAudioTracks(): AudioTrack[] {
    return this.data.audioTracks.map((t) => ({ ...t }));
  }

  addAudioTrack(track: Omit<AudioTrack, 'id'>): AudioTrack {
    const created: AudioTrack = { ...track, id: createId('trk') };
    this.data.audioTracks.push(created);
    this.saveSync();
    return created;
  }

  removeAudioTrack(id: string): boolean {
    const before = this.data.audioTracks.length;
    this.data.audioTracks = this.data.audioTracks.filter((t) => t.id !== id);
    if (this.data.audioTracks.length !== before) {
      this.saveSync();
      return true;
    }
    return false;
  }

  toggleAudioTrack(id: string, enabled: boolean): AudioTrack | null {
    const track = this.data.audioTracks.find((t) => t.id === id);
    if (!track) return null;
    track.enabled = enabled;
    this.saveSync();
    return { ...track };
  }

  getVideoAssets(): VideoAsset[] {
    return (this.data.videoAssets || []).map((v) => ({ ...v }));
  }

  addVideoAsset(video: Omit<VideoAsset, 'id'>): VideoAsset {
    const created: VideoAsset = { ...video, id: createId('vid') };
    this.data.videoAssets.push(created);
    this.saveSync();
    return created;
  }

  removeVideoAsset(id: string): boolean {
    const before = this.data.videoAssets.length;
    this.data.videoAssets = this.data.videoAssets.filter((v) => v.id !== id);
    if (this.data.videoAssets.length !== before) {
      this.saveSync();
      return true;
    }
    return false;
  }

  // Economy
  getEconomyAccount(userId: string, name = 'User'): EconomyAccount {
    if (!this.data.economy[userId]) {
      this.data.economy[userId] = {
        userId,
        name,
        wallet: 500,
        bank: 0,
        xp: 0,
        level: 1,
        inventory: [],
        lastDaily: 0,
        lastWork: 0,
        lastMine: 0,
        lastFish: 0,
        lastRob: 0,
      };
      this.saveSync();
    } else if (name && this.data.economy[userId].name === 'User') {
      this.data.economy[userId].name = name;
    }
    return { ...this.data.economy[userId], inventory: [...this.data.economy[userId].inventory] };
  }

  saveEconomyAccount(account: EconomyAccount): void {
    this.data.economy[account.userId] = account;
    this.saveSync();
  }

  getAllEconomyAccounts(): EconomyAccount[] {
    return Object.values(this.data.economy).map((a) => ({ ...a, inventory: [...a.inventory] }));
  }

  private normalizeUserKey(userId: string): string {
    const stripped = userId.replace(/^@/, '').split('@')[0]?.split(':')[0] || userId;
    const digits = stripped.replace(/[^\d]/g, '');
    return digits.length >= 7 ? digits : stripped.toLowerCase();
  }

  // Three-Warning System
  addWarning(chatJid: string, userId: string): number {
    const key = this.normalizeUserKey(userId);
    if (!this.data.warnings[chatJid]) this.data.warnings[chatJid] = {};
    const next = (this.data.warnings[chatJid][key] || 0) + 1;
    this.data.warnings[chatJid][key] = next;
    this.saveSync();
    return next;
  }

  getWarnings(chatJid: string, userId?: string): Record<string, number> | number {
    const map = this.data.warnings[chatJid] || {};
    if (userId) return map[this.normalizeUserKey(userId)] || 0;
    return { ...map };
  }

  getAllWarningsSummary(): {
    globalMisuse: Array<{ user: string; count: number }>;
    warnedUsers: Array<{ user: string; count: number }>;
    bannedUsers: string[];
  } {
    const map = this.data.warnings['__global_misuse__'] || {};
    const list = Object.entries(map).map(([user, count]) => ({ user, count }));
    return {
      globalMisuse: list,
      warnedUsers: list,
      bannedUsers: [...this.data.bannedUsers],
    };
  }

  clearWarnings(chatJid: string, userId: string): void {
    const key = this.normalizeUserKey(userId);
    if (this.data.warnings[chatJid]) {
      delete this.data.warnings[chatJid][key];
      this.saveSync();
    }
  }

  resetAllWarnings(): number {
    const warnCount = Object.values(this.data.warnings).reduce(
      (acc, chatMap) => acc + Object.keys(chatMap).length,
      0
    );
    const total = warnCount + this.data.bannedUsers.length;
    this.data.warnings = {};
    this.data.bannedUsers = [];
    this.saveSync();
    return total;
  }

  isPluginDisabled(commandName: string): boolean {
    return (this.data.settings.disabledPlugins || []).includes(commandName.toLowerCase());
  }

  setPluginEnabled(commandName: string, enabled: boolean): string[] {
    const key = commandName.toLowerCase();
    const set = new Set(this.data.settings.disabledPlugins || []);
    if (enabled) {
      set.delete(key);
    } else {
      set.add(key);
    }
    this.data.settings.disabledPlugins = Array.from(set);
    this.saveSync();
    return [...this.data.settings.disabledPlugins];
  }

  setCommandPermissionOverride(
    commandName: string,
    level: 'public' | 'admin' | 'owner' | 'default' | null
  ): Record<string, 'public' | 'admin' | 'owner'> {
    const key = commandName.toLowerCase();
    const map = { ...(this.data.settings.commandPermissionOverrides || {}) };
    if (!level || level === 'default') {
      delete map[key];
    } else {
      map[key] = level;
    }
    this.data.settings.commandPermissionOverrides = map;
    this.saveSync();
    return { ...map };
  }

  isBanned(userId: string): boolean {
    const key = this.normalizeUserKey(userId);
    return this.data.bannedUsers.includes(userId) || this.data.bannedUsers.includes(key);
  }

  banUser(userId: string): void {
    const key = this.normalizeUserKey(userId);
    if (!this.data.bannedUsers.includes(key)) {
      this.data.bannedUsers.push(key);
      this.saveSync();
    }
  }

  unbanUser(userId: string): void {
    const key = this.normalizeUserKey(userId);
    this.data.bannedUsers = this.data.bannedUsers.filter((u) => u !== userId && u !== key);
    this.saveSync();
  }

  // Blacklist & Whitelist
  getBlacklist(): BlacklistEntry[] {
    return [...(this.data.blacklist || [])];
  }

  isBlacklisted(target: string): boolean {
    const key = this.normalizeUserKey(target);
    return this.data.blacklist.some((b) => b.target === key);
  }

  addBlacklist(target: string, reason = 'Manual security block', addedBy = 'Owner'): BlacklistEntry {
    const key = this.normalizeUserKey(target);
    this.data.blacklist = this.data.blacklist.filter((b) => b.target !== key);
    const entry: BlacklistEntry = { target: key, reason, addedAt: Date.now(), addedBy };
    this.data.blacklist.push(entry);
    this.banUser(key);
    this.saveSync();
    return entry;
  }

  addToBlacklist(target: string, reason = 'Manual security block', addedBy = 'Owner'): BlacklistEntry {
    return this.addBlacklist(target, reason, addedBy);
  }

  removeBlacklist(target: string): boolean {
    const key = this.normalizeUserKey(target);
    const before = this.data.blacklist.length;
    this.data.blacklist = this.data.blacklist.filter((b) => b.target !== key);
    this.unbanUser(key);
    if (this.data.blacklist.length !== before) {
      this.saveSync();
      return true;
    }
    return false;
  }

  removeFromBlacklist(target: string): boolean {
    return this.removeBlacklist(target);
  }

  getWhitelist(): WhitelistEntry[] {
    return [...(this.data.whitelist || [])];
  }

  isWhitelisted(target: string): boolean {
    const key = this.normalizeUserKey(target);
    return this.data.whitelist.some((w) => w.target === key);
  }

  addWhitelist(target: string, note = 'Trusted contact'): WhitelistEntry {
    const key = this.normalizeUserKey(target);
    this.data.whitelist = this.data.whitelist.filter((w) => w.target !== key);
    const entry: WhitelistEntry = { target: key, note, addedAt: Date.now() };
    this.data.whitelist.push(entry);
    this.saveSync();
    return entry;
  }

  addToWhitelist(target: string, note = 'Trusted contact'): WhitelistEntry {
    return this.addWhitelist(target, note);
  }

  removeWhitelist(target: string): boolean {
    const key = this.normalizeUserKey(target);
    const before = this.data.whitelist.length;
    this.data.whitelist = this.data.whitelist.filter((w) => w.target !== key);
    if (this.data.whitelist.length !== before) {
      this.saveSync();
      return true;
    }
    return false;
  }

  removeFromWhitelist(target: string): boolean {
    return this.removeWhitelist(target);
  }

  // Group rules
  getGroupRules(chatJid: string): string {
    return (
      this.data.groupRules[chatJid] ||
      '1. Respect all members and admins.\n2. No spam or unauthorized invite links.\n3. Keep discussions constructive.'
    );
  }

  setGroupRules(chatJid: string, rules: string): void {
    this.data.groupRules[chatJid] = rules.slice(0, 1500);
    this.saveSync();
  }

  // Unknown contact tracking
  trackUnknownContact(phone: string, name?: string): { isNew: boolean; record: UnknownContactRecord } {
    const key = this.normalizeUserKey(phone);
    const existing = this.data.unknownContacts[key];
    if (!existing) {
      const rec: UnknownContactRecord = {
        phone: key,
        name: name || key,
        pushName: name || undefined,
        firstSeenAt: Date.now(),
        lastSeenAt: Date.now(),
        messageCount: 1,
        greeted: false,
        reviewed: false,
      };
      this.data.unknownContacts[key] = rec;
      this.saveSync();
      return { isNew: true, record: { ...rec } };
    }
    existing.lastSeenAt = Date.now();
    existing.messageCount += 1;
    if (name) {
      existing.pushName = name;
      if (existing.name === key) existing.name = name;
    }
    this.saveSync();
    return { isNew: false, record: { ...existing } };
  }

  markUnknownGreeted(phone: string): void {
    const key = this.normalizeUserKey(phone);
    if (this.data.unknownContacts[key]) {
      this.data.unknownContacts[key].greeted = true;
      this.saveSync();
    }
  }

  markUnknownContactsReviewed(): number {
    let count = 0;
    for (const rec of Object.values(this.data.unknownContacts || {})) {
      if (!rec.reviewed) {
        rec.reviewed = true;
        rec.greeted = true;
        count += 1;
      }
    }
    if (count > 0) this.saveSync();
    return count;
  }

  getUnknownContacts(): UnknownContactRecord[] {
    return Object.values(this.data.unknownContacts || {}).sort((a, b) => b.lastSeenAt - a.lastSeenAt);
  }

  // Scheduled tasks
  addScheduledTask(
    task: Omit<ScheduledTaskRecord, 'id' | 'status' | 'chatJid' | 'triggerAt'> & {
      chatJid?: string;
      triggerAt?: number;
    }
  ): ScheduledTaskRecord {
    const chatJid = task.chatJid || task.targetJid || '';
    const triggerAt = task.triggerAt ?? task.runAt ?? Date.now();
    const item: ScheduledTaskRecord = {
      ...task,
      chatJid,
      targetJid: task.targetJid || chatJid,
      triggerAt,
      runAt: task.runAt ?? triggerAt,
      id: createId('tsk'),
      status: 'pending',
    };
    this.data.scheduledTasks.push(item);
    this.saveSync();
    return item;
  }

  getScheduledTasks(): ScheduledTaskRecord[] {
    return [...(this.data.scheduledTasks || [])];
  }

  updateScheduledTaskStatus(id: string, status: ScheduledTaskRecord['status']): void {
    const t = this.data.scheduledTasks.find((x) => x.id === id);
    if (t) {
      t.status = status;
      this.saveSync();
    }
  }

  removeScheduledTask(id: string): boolean {
    const before = this.data.scheduledTasks.length;
    this.data.scheduledTasks = this.data.scheduledTasks.filter((x) => x.id !== id);
    if (this.data.scheduledTasks.length !== before) {
      this.saveSync();
      return true;
    }
    return false;
  }

  // User stats & preferences
  recordUserActivity(userId: string, pushName?: string): void {
    const key = this.normalizeUserKey(userId);
    const cur = this.data.userPrefs[key] || { userId: key, totalCommands: 0, lastActiveAt: 0 };
    cur.totalCommands += 1;
    cur.lastActiveAt = Date.now();
    if (pushName && !cur.nickname) {
      cur.nickname = pushName;
    }
    this.data.userPrefs[key] = cur;
    this.saveSync();
  }

  getUserPrefs(userId: string): UserPrefRecord {
    const key = this.normalizeUserKey(userId);
    return { ...(this.data.userPrefs[key] || { userId: key, totalCommands: 0, lastActiveAt: 0 }) };
  }

  updateUserPrefs(userId: string, patch: Partial<UserPrefRecord>): UserPrefRecord {
    const key = this.normalizeUserKey(userId);
    const cur = this.data.userPrefs[key] || { userId: key, totalCommands: 0, lastActiveAt: Date.now() };
    this.data.userPrefs[key] = { ...cur, ...patch, userId: key };
    this.saveSync();
    return { ...this.data.userPrefs[key] };
  }

  setUserPref(
    userId: string,
    patchOrKey: Partial<UserPrefRecord> | keyof UserPrefRecord,
    valueOpt?: unknown
  ): UserPrefRecord {
    const patch =
      typeof patchOrKey === 'string'
        ? ({ [patchOrKey]: valueOpt } as Partial<UserPrefRecord>)
        : patchOrKey;
    return this.updateUserPrefs(userId, patch);
  }

  getAllUserPrefs(): UserPrefRecord[] {
    return Object.values(this.data.userPrefs || {});
  }

  getUserStats(userId: string): {
    userId: string;
    name: string;
    totalCommands: number;
    messageCount: number;
    lastActiveAt: number;
    lastSeen: number;
    warnings: number;
    isBanned: boolean;
    isAdmin: boolean;
    prefs: UserPrefRecord;
  } {
    const key = this.normalizeUserKey(userId);
    const prefs = this.getUserPrefs(key);
    const warnings = Number(this.getWarnings('__global_misuse__', key)) || 0;
    return {
      userId: key,
      name: prefs.nickname || key,
      totalCommands: prefs.totalCommands,
      messageCount: prefs.totalCommands,
      lastActiveAt: prefs.lastActiveAt,
      lastSeen: prefs.lastActiveAt,
      warnings,
      isBanned: this.isBanned(key),
      isAdmin: this.isBotAdmin(key),
      prefs,
    };
  }

  getTopUsers(limit = 10): Array<{
    id: string;
    userId: string;
    name: string;
    totalCommands: number;
    messageCount: number;
    lastActiveAt: number;
    lastSeen: number;
    nickname?: string;
  }> {
    return Object.values(this.data.userPrefs || {})
      .sort((a, b) => b.totalCommands - a.totalCommands)
      .slice(0, limit)
      .map((u) => ({
        id: u.userId,
        userId: u.userId,
        name: u.nickname || u.userId,
        totalCommands: u.totalCommands,
        messageCount: u.totalCommands,
        lastActiveAt: u.lastActiveAt,
        lastSeen: u.lastActiveAt,
        nickname: u.nickname,
      }));
  }

  // Command analytics
  recordCommandExecution(commandName: string, durationMsOrIsError: number | boolean, isErrorArg?: boolean): void {
    const durationMs = typeof durationMsOrIsError === 'number' ? durationMsOrIsError : 0;
    const isError = typeof durationMsOrIsError === 'boolean' ? durationMsOrIsError : Boolean(isErrorArg);
    const cur = this.data.commandStats[commandName] || {
      count: 0,
      errors: 0,
      totalDurationMs: 0,
      lastUsedAt: 0,
    };
    cur.count += 1;
    cur.totalDurationMs = (cur.totalDurationMs || 0) + durationMs;
    if (isError) cur.errors += 1;
    cur.lastUsedAt = Date.now();
    this.data.commandStats[commandName] = cur;
    this.saveSync();
  }

  getCommandStats(): Record<string, CommandStatRecord> {
    return { ...this.data.commandStats };
  }

  getAnalyticsSummary(): {
    topCommands: Array<{ name: string; count: number; avgMs: number; errors: number; lastRun: number }>;
    totalUsers: number;
    unknownContactCount: number;
    aiStats: {
      totalRequests: number;
      cacheHits: number;
      languagesDetected: Record<string, number>;
    };
  } {
    const topCommands = Object.entries(this.data.commandStats || {})
      .map(([name, stat]) => ({
        name,
        count: stat.count,
        avgMs: stat.count > 0 ? Math.round((stat.totalDurationMs || 0) / stat.count) : 0,
        errors: stat.errors,
        lastRun: stat.lastUsedAt,
      }))
      .sort((a, b) => b.count - a.count);

    return {
      topCommands,
      totalUsers: Object.keys(this.data.userPrefs || {}).length,
      unknownContactCount: Object.keys(this.data.unknownContacts || {}).length,
      aiStats: {
        totalRequests: this.data.aiStats?.totalQueries || 0,
        cacheHits: this.data.aiStats?.totalFallbacks || 0,
        languagesDetected: { ...(this.data.aiStats?.detectedLanguages || {}) },
      },
    };
  }

  // AI stats
  recordAiUsage(language: string, fallbackUsed: boolean, error?: string): void {
    if (!this.data.aiStats) {
      this.data.aiStats = { totalQueries: 0, totalFallbacks: 0, detectedLanguages: {} };
    }
    this.data.aiStats.totalQueries += 1;
    if (fallbackUsed) this.data.aiStats.totalFallbacks += 1;
    const langKey = (language || 'en').toLowerCase();
    this.data.aiStats.detectedLanguages[langKey] = (this.data.aiStats.detectedLanguages[langKey] || 0) + 1;
    if (error) this.data.aiStats.lastError = error;
    this.saveSync();
  }

  getAiStats(): AiStatsRecord {
    return {
      ...this.data.aiStats,
      detectedLanguages: { ...(this.data.aiStats?.detectedLanguages || {}) },
    };
  }

  // Audit & Event Logs
  addAuditLog(
    entryOrActor: Omit<AdminAuditEntry, 'id' | 'timestamp'> | string,
    actionArg?: string,
    targetArg?: string,
    detailArg?: string
  ): AdminAuditEntry {
    const item: AdminAuditEntry =
      typeof entryOrActor === 'string'
        ? {
            id: createId('aud'),
            timestamp: Date.now(),
            actor: entryOrActor,
            role: 'admin',
            action: actionArg || 'AUDIT_EVENT',
            target: targetArg || '-',
            detail: detailArg || targetArg || actionArg || '',
          }
        : {
            ...entryOrActor,
            target: entryOrActor.target || '-',
            id: createId('aud'),
            timestamp: Date.now(),
          };
    this.data.auditLogs.unshift(item);
    if (this.data.auditLogs.length > 250) this.data.auditLogs = this.data.auditLogs.slice(0, 250);
    this.saveSync();
    return item;
  }

  getAuditLogs(limit = 100): AdminAuditEntry[] {
    return (this.data.auditLogs || []).slice(0, limit);
  }

  addLog(entry: Omit<BotLogEntry, 'id' | 'timestamp'>): BotLogEntry {
    const item: BotLogEntry = {
      ...entry,
      id: createId('log'),
      timestamp: Date.now(),
    };
    this.data.logs.unshift(item);
    if (this.data.logs.length > 300) {
      this.data.logs = this.data.logs.slice(0, 300);
    }
    this.saveSync();
    return item;
  }

  getLogs(limit = 120): BotLogEntry[] {
    return this.data.logs.slice(0, limit);
  }

  // Automated Backups & Restore
  createBackup(): { filename: string; bytes: number; sizeBytes: number; createdAt: number } {
    ensureDirs();
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const filename = `bwd-xmd-backup-${stamp}.json`;
    const filePath = path.resolve(BACKUPS_DIR, filename);
    if (!filePath.startsWith(BACKUPS_DIR + path.sep)) {
      throw new Error('Backup path violation.');
    }
    const exportData = {
      ...this.data,
      dashboardAuthHash: undefined,
      secondaryAdminAuthHash: undefined,
    };
    const raw = JSON.stringify(exportData, null, 2);
    fs.writeFileSync(filePath, raw, 'utf8');
    const size = Buffer.byteLength(raw, 'utf8');
    return { filename, bytes: size, sizeBytes: size, createdAt: Date.now() };
  }

  listBackups(): Array<{ filename: string; bytes: number; sizeBytes: number; mtimeMs: number; createdAt: number }> {
    ensureDirs();
    try {
      return fs
        .readdirSync(BACKUPS_DIR)
        .filter((f) => f.endsWith('.json'))
        .sort()
        .reverse()
        .map((f) => {
          const st = fs.statSync(path.resolve(BACKUPS_DIR, f));
          return {
            filename: f,
            bytes: st.size,
            sizeBytes: st.size,
            mtimeMs: st.mtimeMs,
            createdAt: st.mtimeMs,
          };
        });
    } catch {
      return [];
    }
  }

  restoreBackup(filename: string): { ok: boolean; message: string; error?: string } {
    const safeName = path.basename(filename);
    const filePath = path.resolve(BACKUPS_DIR, safeName);
    if (!filePath.startsWith(BACKUPS_DIR + path.sep) || !fs.existsSync(filePath)) {
      return { ok: false, message: 'Backup file not found.', error: 'Backup file not found.' };
    }
    try {
      const raw = fs.readFileSync(filePath, 'utf8');
      const parsed = JSON.parse(raw) as Partial<BotStoreData>;
      const preservedHash = this.data.dashboardAuthHash;
      const preservedAdminHash = this.data.secondaryAdminAuthHash;
      const defaults = createInitialStore();
      this.data = {
        ...defaults,
        ...parsed,
        settings: { ...defaults.settings, ...(parsed.settings || {}) },
        dashboardAuthHash: preservedHash,
        secondaryAdminAuthHash: preservedAdminHash,
      };
      this.saveSync();
      this.addAuditLog({
        actor: this.data.settings.ownerName,
        role: 'owner',
        action: 'backup_restored',
        target: safeName,
        detail: `Restored state from ${safeName}.`,
      });
      return { ok: true, message: `Restored database snapshot "${safeName}" successfully.` };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Invalid backup file.';
      return { ok: false, message: msg, error: msg };
    }
  }

  getDatabaseHealth(): {
    storeBytes: number;
    storeSizeBytes: number;
    backupCount: number;
    backupsCount: number;
    totalBackupBytes: number;
    sessionsCount: number;
    totalAdmins: number;
    adminsCount: number;
    tracksCount: number;
    videosCount: number;
    usersCount: number;
    scheduledTasksCount: number;
    logsCount: number;
    welcomeDeliveriesCount: number;
    antiDeleteRecordsCount: number;
    customCommandsCount: number;
    contactSubmissionsCount: number;
  } {
    const storeBytes = fs.existsSync(STORE_PATH) ? fs.statSync(STORE_PATH).size : 0;
    const backups = this.listBackups();
    const totalBackupBytes = backups.reduce((sum, b) => sum + b.bytes, 0);
    return {
      storeBytes,
      storeSizeBytes: storeBytes,
      backupCount: backups.length,
      backupsCount: backups.length,
      totalBackupBytes,
      sessionsCount: this.data.sessions.length,
      totalAdmins: this.data.botAdmins.length,
      adminsCount: this.data.botAdmins.length,
      tracksCount: this.data.audioTracks.length,
      videosCount: (this.data.videoAssets || []).length,
      usersCount: Object.keys(this.data.userPrefs || {}).length,
      scheduledTasksCount: (this.data.scheduledTasks || []).length,
      logsCount: this.data.logs.length,
      welcomeDeliveriesCount: Object.keys(this.data.welcomeDeliveries || {}).length,
      antiDeleteRecordsCount: (this.data.antiDeleteRecords || []).length,
      customCommandsCount: (this.data.customCommands || []).length,
      contactSubmissionsCount: (this.data.contactSubmissions || []).length,
    };
  }
}

export const db = new BotDatabase();
