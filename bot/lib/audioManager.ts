import fs from 'fs';
import path from 'path';
import type { AudioTrack, CommandCategory, MediaRegion, MediaSeason, VideoAsset } from '../types.js';
import { ATTACHED_MENU_AUDIO_MANIFEST, db } from './database.js';
import { searchAndDownloadFullAudio } from './mediaDownloader.js';

const AUDIO_DIR = path.resolve(process.cwd(), 'media', 'audio');
const ATTACHED_SEED_DIR = path.resolve(process.cwd(), 'public', 'assets', 'aistudio');
const VIDEO_DIR = path.resolve(process.cwd(), 'media', 'videos');
const SUPPORTED_AUDIO_EXTS = new Set(['.mp3', '.ogg', '.m4a', '.wav']);
const SUPPORTED_VIDEO_EXTS = new Set(['.mp4', '.mov', '.webm']);

// LRU-like in-memory buffer cache (max 16 items) to serve frequently used menu media fast
const mediaBufferCache = new Map<string, { buffer: Buffer; cachedAt: number }>();

function cacheMediaBuffer(key: string, buffer: Buffer): void {
  if (mediaBufferCache.size >= 16) {
    const oldestKey = mediaBufferCache.keys().next().value;
    if (oldestKey) mediaBufferCache.delete(oldestKey);
  }
  mediaBufferCache.set(key, { buffer, cachedAt: Date.now() });
}

export function getMediaCacheStats(): {
  entries: number;
  cachedEntries: number;
  maxEntries: number;
  approxBytes: number;
  totalBytes: number;
} {
  let totalBytes = 0;
  for (const v of mediaBufferCache.values()) totalBytes += v.buffer.byteLength;
  return {
    entries: mediaBufferCache.size,
    cachedEntries: mediaBufferCache.size,
    maxEntries: 16,
    approxBytes: totalBytes,
    totalBytes,
  };
}

export function clearMediaBufferCache(): void {
  mediaBufferCache.clear();
}

const AFRICAN_ARTIST_QUERIES = [
  'Burna Boy Afrobeat',
  'Wizkid Essence',
  'Rema Calm Down',
  'Asake Amapiano',
  'Sarkodie Rap',
  'Davido Afrobeats',
  'Black Sherif',
  'Tems Afrobeats',
  'Diamond Platnumz East Africa',
  'Uncle Waffles Amapiano',
];

const RAP_ARTIST_QUERIES = [
  'Kendrick Lamar rap',
  'J Cole hip hop',
  'Sarkodie Ghana rap',
  'Nas hip hop',
  'Central Cee drill',
  'M.I Abaga rap',
  'Nasty C rap',
  'Bad Bunny Latin',
  'BTS Asia pop',
  'Vybz Kartel dancehall',
];

const REGIONAL_VIDEO_QUERIES: Record<MediaRegion, string[]> = {
  east_africa: ['Sauti Sol', 'Diamond Platnumz', 'Harmonize'],
  west_africa: ['Burna Boy', 'Wizkid', 'Davido', 'Sarkodie'],
  southern_africa: ['Kabza De Small', 'Tyla', 'Nasty C'],
  europe: ['Central Cee', 'Stromae', 'Dua Lipa'],
  asia: ['BTS', 'BLACKPINK', 'Fujii Kaze'],
  north_america: ['Kendrick Lamar', 'The Weeknd', 'J Cole'],
  south_america: ['Anitta', 'Shakira', 'Karol G'],
  middle_east: ['Amr Diab', 'Nancy Ajram'],
  caribbean: ['Vybz Kartel', 'Popcaan', 'Rihanna'],
  international: ['Coldplay', 'Burna Boy', 'Ed Sheeran'],
  cyber: ['Daft Punk', 'M83', 'Kavinsky'],
};

export function ensureBuiltinAudioAssets(): void {
  if (!fs.existsSync(AUDIO_DIR)) {
    fs.mkdirSync(AUDIO_DIR, { recursive: true });
  }
  if (!fs.existsSync(VIDEO_DIR)) {
    fs.mkdirSync(VIDEO_DIR, { recursive: true });
  }

  // Remove any legacy synthesized pride_track_*.wav files
  try {
    for (const file of fs.readdirSync(AUDIO_DIR)) {
      if (/^pride_track_\d+\.wav$/i.test(file)) {
        fs.unlinkSync(path.resolve(AUDIO_DIR, file));
      }
    }
  } catch {
    // ignore cleanup error
  }

  // Sync the 8 attached MP3 tracks from public/assets/aistudio into media/audio/
  if (fs.existsSync(ATTACHED_SEED_DIR)) {
    for (const item of ATTACHED_MENU_AUDIO_MANIFEST) {
      const srcPath = path.resolve(ATTACHED_SEED_DIR, item.sourceFile);
      const dstPath = path.resolve(AUDIO_DIR, item.filename);
      if (fs.existsSync(srcPath) && !fs.existsSync(dstPath)) {
        try {
          fs.copyFileSync(srcPath, dstPath);
        } catch {
          // ignore copy failure
        }
      }
    }
  }
}

class AudioRotationManager {
  private lastPlayedByPlaylist = new Map<string, string>();
  private lastExternalQuery = '';

  constructor() {
    ensureBuiltinAudioAssets();
  }

  private mapCategoryToPlaylist(category?: CommandCategory | string): AudioTrack['category'] {
    if (!category || category === 'MESSAGING' || category === 'SYSTEM') return 'menu';
    if (category === 'AI & INTELLIGENCE' || category === 'SEARCH' || category === 'TOOLS') return 'ai';
    if (category === 'MEDIA' || category === 'PERSONALIZATION') return 'anime';
    if (category === 'MUSIC') return 'african';
    if (category === 'DOWNLOADS') return 'rap';
    if (category === 'GROUPS' || category === 'AUTOMATIONS') return 'games';
    if (category === 'OWNER' || category === 'ADMINISTRATION' || category === 'SECURITY') return 'economy';
    return 'menu';
  }

  listAvailableTracks(): AudioTrack[] {
    ensureBuiltinAudioAssets();
    const dbTracks = db.getAudioTracks();
    const knownFiles = new Set(dbTracks.map((t) => path.basename(t.filename)));
    const extraFolderTracks: AudioTrack[] = [];

    try {
      for (const file of fs.readdirSync(AUDIO_DIR)) {
        const ext = path.extname(file).toLowerCase();
        if (!SUPPORTED_AUDIO_EXTS.has(ext)) continue;
        if (knownFiles.has(file)) continue;
        const lower = file.toLowerCase();
        const cat: AudioTrack['category'] =
          /afro|african|amapiano|highlife|zanku|shing|mbebe/.test(lower)
            ? 'african'
            : /rap|hiphop|drill|trap|808|savage|drake/.test(lower)
              ? 'rap'
              : 'menu';
        extraFolderTracks.push({
          id: `trk_file_${file}`,
          title: file.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' '),
          category: cat,
          region: 'international',
          season: 'all',
          filename: file,
          durationSec: 180,
          bpm: 118,
          source: 'custom',
          enabled: true,
        });
      }
    } catch {
      // ignore folder scan failure
    }

    return [...dbTracks, ...extraFolderTracks];
  }

  listAvailableVideos(): VideoAsset[] {
    ensureBuiltinAudioAssets();
    const dbVideos = db.getVideoAssets();
    const known = new Set(dbVideos.map((v) => path.basename(v.filename)));
    const custom: VideoAsset[] = [];
    try {
      for (const file of fs.readdirSync(VIDEO_DIR)) {
        const ext = path.extname(file).toLowerCase();
        if (!SUPPORTED_VIDEO_EXTS.has(ext) || known.has(file)) continue;
        custom.push({
          id: `vid_file_${file}`,
          title: file.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' '),
          region: 'international',
          season: 'all',
          filename: file,
          durationSec: 8,
          source: 'custom',
          enabled: true,
        });
      }
    } catch {
      // ignore folder scan failure
    }
    return [...dbVideos, ...custom];
  }

  pickNextTrack(
    playlistKey: 'menu' | 'african' | 'rap' | 'menu_mix' | CommandCategory | string,
    regionFilter?: MediaRegion | 'all',
    seasonFilter?: MediaSeason
  ): AudioTrack | null {
    const settings = db.getSettings();
    if (!settings.audioEnabled) return null;
    if (
      playlistKey !== 'menu' &&
      playlistKey !== 'african' &&
      playlistKey !== 'rap' &&
      playlistKey !== 'menu_mix' &&
      !settings.commandAudioEnabled
    ) {
      return null;
    }

    const allEnabled = this.listAvailableTracks().filter((t) => t.enabled);
    if (allEnabled.length === 0) return null;

    let pool: AudioTrack[] = [];
    let storageKey: string = playlistKey;

    if (playlistKey === 'menu' || playlistKey === 'menu_mix') {
      pool = allEnabled;
      storageKey = 'menu';
    } else if (playlistKey === 'african' || playlistKey === 'rap' || playlistKey === 'ai' || playlistKey === 'anime' || playlistKey === 'games' || playlistKey === 'economy' || playlistKey === 'general') {
      pool = allEnabled.filter((t) => t.category === playlistKey);
      storageKey = playlistKey;
    } else {
      const mapped = this.mapCategoryToPlaylist(playlistKey as CommandCategory);
      pool = allEnabled.filter((t) => t.category === mapped);
      storageKey = mapped;
    }

    const effRegion = regionFilter ?? (storageKey === 'menu' ? 'all' : settings.activeRegion);
    if (effRegion && effRegion !== 'all') {
      const regionalPool = pool.filter((t) => t.region === effRegion);
      if (regionalPool.length >= 2) pool = regionalPool;
    }

    const effSeason = seasonFilter ?? (storageKey === 'menu' ? 'all' : settings.activeSeason);
    if (effSeason && effSeason !== 'all') {
      const seasonalPool = pool.filter((t) => t.season === effSeason);
      if (seasonalPool.length >= 2) pool = seasonalPool;
    }

    if (pool.length === 0) pool = allEnabled;

    const lastId =
      storageKey === 'menu'
        ? settings.lastMenuAudioId || this.lastPlayedByPlaylist.get('menu')
        : this.lastPlayedByPlaylist.get(storageKey);

    const filtered = pool.length > 1 && lastId ? pool.filter((t) => t.id !== lastId) : pool;
    const chosen = filtered[Math.floor(Math.random() * filtered.length)] || pool[0];

    this.lastPlayedByPlaylist.set(storageKey, chosen.id);
    if (storageKey === 'menu') {
      db.updateSettings({ lastMenuAudioId: chosen.id });
    }
    return chosen;
  }

  pickNextVideo(regionFilter?: MediaRegion | 'all', seasonFilter?: MediaSeason): VideoAsset | null {
    const settings = db.getSettings();
    const allEnabled = this.listAvailableVideos().filter((v) => v.enabled);
    if (allEnabled.length === 0) return null;

    let pool = allEnabled;
    const effRegion = regionFilter ?? settings.activeRegion;
    if (effRegion && effRegion !== 'all') {
      const rp = pool.filter((v) => v.region === effRegion);
      if (rp.length > 0) pool = rp;
    }
    const effSeason = seasonFilter ?? settings.activeSeason;
    if (effSeason && effSeason !== 'all') {
      const sp = pool.filter((v) => v.season === effSeason);
      if (sp.length > 0) pool = sp;
    }

    const lastId = settings.lastMenuVideoId;
    const candidates = pool.length > 1 && lastId ? pool.filter((v) => v.id !== lastId) : pool;
    const chosen = candidates[Math.floor(Math.random() * candidates.length)] || pool[0];
    db.updateSettings({ lastMenuVideoId: chosen.id });
    return chosen;
  }

  async pickRandomAfricanOrRapSongBuffer(
    genre: 'african' | 'rap' | 'mix' = 'mix'
  ): Promise<{
    title: string;
    artist: string;
    genreLabel: string;
    fileName?: string;
    durationSec?: number;
    buffer: Buffer;
    mime: string;
  } | null> {
    const queries =
      genre === 'african'
        ? AFRICAN_ARTIST_QUERIES
        : genre === 'rap'
          ? RAP_ARTIST_QUERIES
          : [...AFRICAN_ARTIST_QUERIES, ...RAP_ARTIST_QUERIES];

    const candidates = queries.filter((q) => q !== this.lastExternalQuery);
    const chosenQuery = candidates[Math.floor(Math.random() * candidates.length)] || queries[0];
    this.lastExternalQuery = chosenQuery;

    try {
      const full = await searchAndDownloadFullAudio(chosenQuery);
      if (full?.audioBuffer) {
        const isAfrican = AFRICAN_ARTIST_QUERIES.includes(chosenQuery);
        return {
          title: full.title,
          artist: full.artist,
          genreLabel: isAfrican ? 'African Music' : 'Global / Rap',
          fileName: full.fileName,
          durationSec: full.durationSec,
          buffer: full.audioBuffer,
          mime: full.audioMime || 'audio/mpeg',
        };
      }
      return null;
    } catch {
      return null;
    }
  }

  async fetchRegionalMusicSample(region: MediaRegion): Promise<{
    title: string;
    artist: string;
    fileName?: string;
    durationSec?: number;
    buffer?: Buffer;
    mime?: string;
    url?: string;
  } | null> {
    const list = REGIONAL_VIDEO_QUERIES[region] || REGIONAL_VIDEO_QUERIES.international;
    const query = list[Math.floor(Math.random() * list.length)];
    try {
      const full = await searchAndDownloadFullAudio(query);
      if (full?.audioBuffer) {
        return {
          title: full.title,
          artist: full.artist,
          fileName: full.fileName,
          durationSec: full.durationSec,
          buffer: full.audioBuffer,
          mime: full.audioMime || 'audio/mpeg',
          url: full.previewUrl,
        };
      }
      return null;
    } catch {
      return null;
    }
  }

  getTrackFilePath(track: AudioTrack): string | null {
    if (!track.filename) return null;
    const safeName = path.basename(track.filename);
    const resolved = path.resolve(AUDIO_DIR, safeName);
    if (!resolved.startsWith(AUDIO_DIR + path.sep)) return null;
    return fs.existsSync(resolved) ? resolved : null;
  }

  getTrackBuffer(track: AudioTrack): Buffer | null {
    const cacheKey = `audio:${track.id}`;
    const cached = mediaBufferCache.get(cacheKey);
    if (cached) return cached.buffer;

    const filePath = this.getTrackFilePath(track);
    if (!filePath) return null;
    const buf = fs.readFileSync(filePath);
    cacheMediaBuffer(cacheKey, buf);
    return buf;
  }

  getTrackMime(track: AudioTrack): string {
    const ext = path.extname(track.filename || '').toLowerCase();
    if (ext === '.mp3') return 'audio/mpeg';
    if (ext === '.ogg') return 'audio/ogg; codecs=opus';
    if (ext === '.m4a') return 'audio/mp4';
    return 'audio/wav';
  }
}

export const audioManager = new AudioRotationManager();
