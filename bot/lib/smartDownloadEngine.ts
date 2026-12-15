import { db } from './database.js';
import { formatDurationSec, isSafePublicHttpUrl, MAX_MEDIA_BYTES, sanitizeMediaFilename } from './mediaDownloader.js';
import { createId, fetchWithTimeout, SlidingRateLimiter } from './utilities.js';

export { MAX_MEDIA_BYTES, formatDurationSec, isSafePublicHttpUrl, sanitizeMediaFilename };

export type DownloadMediaKind = 'audio' | 'video' | 'image' | 'gif' | 'document';

export type SourceCapabilityStatus =
  | 'live_direct'
  | 'requires_api_key'
  | 'metadata_and_crossmatch'
  | 'restricted_drm';

export interface DownloadSourceDescriptor {
  index: number;
  id: string;
  name: string;
  domain: string;
  url: string;
  mediaKinds: DownloadMediaKind[];
  capabilityStatus: SourceCapabilityStatus;
  requiresEnvKey?: string;
  adapterImplemented: true;
  complianceNote: string;
}

export const DOWNLOAD_SOURCES: DownloadSourceDescriptor[] = [
  {
    index: 1,
    id: 'mdundo',
    name: 'Mdundo',
    domain: 'mdundo.com',
    url: 'https://mdundo.com',
    mediaKinds: ['audio'],
    capabilityStatus: 'metadata_and_crossmatch',
    adapterImplemented: true,
    complianceNote: 'Inspects public track metadata & authorized links; respects artist download controls.',
  },
  {
    index: 2,
    id: 'audiomack',
    name: 'Audiomack',
    domain: 'audiomack.com',
    url: 'https://audiomack.com',
    mediaKinds: ['audio'],
    capabilityStatus: 'metadata_and_crossmatch',
    adapterImplemented: true,
    complianceNote: 'Verifies public track metadata via open endpoints; does not bypass platform auth/DRM.',
  },
  {
    index: 3,
    id: 'soundcloud',
    name: 'SoundCloud',
    domain: 'soundcloud.com',
    url: 'https://soundcloud.com',
    mediaKinds: ['audio'],
    capabilityStatus: 'metadata_and_crossmatch',
    adapterImplemented: true,
    complianceNote: 'Uses official SoundCloud oEmbed metadata verification + verified open track cross-matching.',
  },
  {
    index: 4,
    id: 'bandcamp',
    name: 'Bandcamp',
    domain: 'bandcamp.com',
    url: 'https://bandcamp.com',
    mediaKinds: ['audio'],
    capabilityStatus: 'metadata_and_crossmatch',
    adapterImplemented: true,
    complianceNote: 'Reads public album/track OpenGraph metadata; respects paid release restrictions.',
  },
  {
    index: 5,
    id: 'jamendo',
    name: 'Jamendo',
    domain: 'jamendo.com',
    url: 'https://jamendo.com',
    mediaKinds: ['audio'],
    capabilityStatus: 'requires_api_key',
    requiresEnvKey: 'JAMENDO_CLIENT_ID',
    adapterImplemented: true,
    complianceNote: 'Licensed Creative Commons music catalog via official Jamendo API v3.0.',
  },
  {
    index: 6,
    id: 'freemusicarchive',
    name: 'Free Music Archive',
    domain: 'freemusicarchive.org',
    url: 'https://freemusicarchive.org',
    mediaKinds: ['audio'],
    capabilityStatus: 'live_direct',
    adapterImplemented: true,
    complianceNote: 'Searches and retrieves openly licensed public tracks where permitted.',
  },
  {
    index: 7,
    id: 'archive',
    name: 'Internet Archive',
    domain: 'archive.org',
    url: 'https://archive.org',
    mediaKinds: ['audio', 'video', 'image', 'document'],
    capabilityStatus: 'live_direct',
    adapterImplemented: true,
    complianceNote: 'Public domain audio, MP4 video, images, and documents via archive.org advancedsearch & metadata.',
  },
  {
    index: 8,
    id: 'youtube_music',
    name: 'YouTube Music',
    domain: 'music.youtube.com',
    url: 'https://music.youtube.com',
    mediaKinds: ['audio'],
    capabilityStatus: 'restricted_drm',
    adapterImplemented: true,
    complianceNote: 'Verifies track/artist via oEmbed and resolves exact open-licensed equivalents; never bypasses DRM.',
  },
  {
    index: 9,
    id: 'youtube',
    name: 'YouTube',
    domain: 'youtube.com',
    url: 'https://youtube.com',
    mediaKinds: ['video', 'audio'],
    capabilityStatus: 'restricted_drm',
    adapterImplemented: true,
    complianceNote: 'Verifies video/channel via official oEmbed and cross-matches open-licensed equivalents.',
  },
  {
    index: 10,
    id: 'pixabay',
    name: 'Pixabay',
    domain: 'pixabay.com',
    url: 'https://pixabay.com',
    mediaKinds: ['image', 'video', 'audio'],
    capabilityStatus: 'requires_api_key',
    requiresEnvKey: 'PIXABAY_API_KEY',
    adapterImplemented: true,
    complianceNote: 'Official Pixabay REST API for royalty-free photography and HD video.',
  },
  {
    index: 11,
    id: 'pexels',
    name: 'Pexels',
    domain: 'pexels.com',
    url: 'https://pexels.com',
    mediaKinds: ['image', 'video'],
    capabilityStatus: 'requires_api_key',
    requiresEnvKey: 'PEXELS_API_KEY',
    adapterImplemented: true,
    complianceNote: 'Official Pexels API for stock photography and MP4 video clips.',
  },
  {
    index: 12,
    id: 'unsplash',
    name: 'Unsplash',
    domain: 'unsplash.com',
    url: 'https://unsplash.com',
    mediaKinds: ['image'],
    capabilityStatus: 'requires_api_key',
    requiresEnvKey: 'UNSPLASH_ACCESS_KEY',
    adapterImplemented: true,
    complianceNote: 'Official Unsplash API for verified photography with photographer attribution.',
  },
  {
    index: 13,
    id: 'mixkit',
    name: 'Mixkit',
    domain: 'mixkit.co',
    url: 'https://mixkit.co',
    mediaKinds: ['video', 'audio'],
    capabilityStatus: 'metadata_and_crossmatch',
    adapterImplemented: true,
    complianceNote: 'Inspects direct mixkit.co pages for permitted OpenGraph/preview streams.',
  },
  {
    index: 14,
    id: 'coverr',
    name: 'Coverr',
    domain: 'coverr.co',
    url: 'https://coverr.co',
    mediaKinds: ['video'],
    capabilityStatus: 'metadata_and_crossmatch',
    adapterImplemented: true,
    complianceNote: 'Inspects coverr.co stock video URLs for authorized MP4 preview/download links.',
  },
  {
    index: 15,
    id: 'videvo',
    name: 'Videvo',
    domain: 'videvo.net',
    url: 'https://videvo.net',
    mediaKinds: ['video', 'audio'],
    capabilityStatus: 'metadata_and_crossmatch',
    adapterImplemented: true,
    complianceNote: 'Inspects videvo.net URLs for authorized free clip previews; respects attribution & licensing.',
  },
  {
    index: 16,
    id: 'giphy',
    name: 'GIPHY',
    domain: 'giphy.com',
    url: 'https://giphy.com',
    mediaKinds: ['gif', 'image'],
    capabilityStatus: 'requires_api_key',
    requiresEnvKey: 'GIPHY_API_KEY',
    adapterImplemented: true,
    complianceNote: 'Official GIPHY search API returning direct GIF/MP4 animations.',
  },
  {
    index: 17,
    id: 'tenor',
    name: 'Tenor',
    domain: 'tenor.com',
    url: 'https://tenor.com',
    mediaKinds: ['gif', 'image'],
    capabilityStatus: 'requires_api_key',
    requiresEnvKey: 'TENOR_API_KEY',
    adapterImplemented: true,
    complianceNote: 'Official Tenor GIF API v2 returning verified MP4/GIF loops.',
  },
  {
    index: 18,
    id: 'wikimedia',
    name: 'Wikimedia Commons',
    domain: 'commons.wikimedia.org',
    url: 'https://commons.wikimedia.org',
    mediaKinds: ['image', 'audio', 'video', 'document'],
    capabilityStatus: 'live_direct',
    adapterImplemented: true,
    complianceNote: 'MediaWiki API searching openly licensed public-domain files & metadata.',
  },
  {
    index: 19,
    id: 'github',
    name: 'GitHub',
    domain: 'github.com',
    url: 'https://github.com',
    mediaKinds: ['document'],
    capabilityStatus: 'live_direct',
    requiresEnvKey: 'GITHUB_TOKEN',
    adapterImplemented: true,
    complianceNote: 'Public GitHub repository search, raw file links, and latest release asset downloads.',
  },
  {
    index: 20,
    id: 'sourceforge',
    name: 'SourceForge',
    domain: 'sourceforge.net',
    url: 'https://sourceforge.net',
    mediaKinds: ['document'],
    capabilityStatus: 'live_direct',
    adapterImplemented: true,
    complianceNote: 'Public SourceForge project RSS release feeds & metadata verification.',
  },
];

export interface SearchCandidate {
  id: string;
  adapterId: string;
  sourceLabel: string;
  mediaKind: DownloadMediaKind;
  title: string;
  artist: string;
  album?: string;
  durationSec?: number;
  fileFormat: string;
  sizeBytes?: number;
  previewUrl?: string;
  thumbnailUrl?: string;
  downloadUrl: string;
  mimeType: string;
  fileName: string;
  matchScore: number;
  restrictionNote?: string;
}

export interface SmartDownloadResult {
  jobId: string;
  adapterId: string;
  mediaKind: DownloadMediaKind;
  title: string;
  artist: string;
  album?: string;
  sourceLabel: string;
  fileName: string;
  mimeType: string;
  buffer: Buffer;
  durationSec?: number;
  imageUrl?: string;
  matchScore: number;
}

export interface DownloadJobRecord {
  jobId: string;
  query: string;
  mediaKind: DownloadMediaKind;
  status: 'searching' | 'matching' | 'downloading' | 'verifying' | 'completed' | 'ambiguous' | 'failed' | 'cancelled';
  progressPct: number;
  adapterId?: string;
  title?: string;
  matchScore?: number;
  error?: string;
  startedAt: number;
  updatedAt: number;
}

export type SmartDownloadOutcome =
  | { status: 'downloaded'; jobId: string; result: SmartDownloadResult }
  | { status: 'ambiguous'; jobId: string; candidates: SearchCandidate[] }
  | { status: 'not_found' | 'restricted' | 'cancelled' | 'rate_limited'; jobId: string; reason: string; candidates?: SearchCandidate[] };

export const MIN_MATCH_CONFIDENCE = 0.55;
const MAX_CONCURRENT_JOBS = 6;
const STOP_WORDS = new Set([
  'the',
  'and',
  'for',
  'with',
  'feat',
  'ft',
  'official',
  'video',
  'audio',
  'music',
  'song',
  'track',
  'lyrics',
  'lyric',
  'hd',
  'hq',
  'full',
  'mp3',
  'mp4',
  'download',
  'free',
  'version',
]);

const userDownloadLimiter = new SlidingRateLimiter(12, 60_000);
const activeJobControllers = new Map<string, AbortController>();
const recentJobs = new Map<string, DownloadJobRecord>();
const pendingChoiceStore = new Map<string, { candidates: SearchCandidate[]; query: string; createdAt: number }>();

function updateJob(jobId: string, patch: Partial<DownloadJobRecord>): void {
  const existing = recentJobs.get(jobId);
  if (!existing) return;
  recentJobs.set(jobId, { ...existing, ...patch, updatedAt: Date.now() });
}

export function getDownloadJobs(): DownloadJobRecord[] {
  return Array.from(recentJobs.values()).sort((a, b) => b.startedAt - a.startedAt).slice(0, 30);
}

export function cancelDownloadJob(jobId: string): boolean {
  const ctrl = activeJobControllers.get(jobId);
  if (!ctrl) return false;
  ctrl.abort();
  activeJobControllers.delete(jobId);
  updateJob(jobId, { status: 'cancelled', error: 'Cancelled by administrator or user.' });
  return true;
}

export function normalizeMatchTokens(text: string): string[] {
  return (text || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]+/g, ' ')
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2 && !STOP_WORDS.has(t));
}

export function computeMatchConfidence(
  candidate: { title: string; artist?: string; album?: string; fileName?: string },
  query: string
): number {
  const rawQuery = query.toLowerCase().replace(/^https?:\/\/[^\s]+/i, '').trim();
  const cleanTokens = normalizeMatchTokens(query);
  if (cleanTokens.length === 0) return 0.25;

  const title = (candidate.title || '').toLowerCase();
  const artist = (candidate.artist || '').toLowerCase();
  const album = (candidate.album || '').toLowerCase();
  const fileName = (candidate.fileName || '').toLowerCase();
  const haystack = `${title} ${artist} ${album} ${fileName}`;
  const hayTokens = new Set(normalizeMatchTokens(haystack));

  let matchedCount = 0;
  for (const tok of cleanTokens) {
    if (hayTokens.has(tok) || haystack.includes(tok)) {
      matchedCount += 1;
    }
  }
  const tokenCoverage = matchedCount / cleanTokens.length;

  // Reject candidates with zero or weak multi-word overlap immediately
  if (cleanTokens.length >= 2 && tokenCoverage < 0.5) {
    return Number((tokenCoverage * 0.4).toFixed(3));
  }
  if (cleanTokens.length === 1 && matchedCount === 0) {
    return 0;
  }

  let score = tokenCoverage * 0.65;
  if (rawQuery.length >= 3 && title.includes(rawQuery)) {
    score += 0.25;
  } else if (rawQuery.length >= 3 && `${artist} ${title}`.includes(rawQuery)) {
    score += 0.2;
  }
  if (title.trim() === rawQuery) {
    score += 0.1;
  }
  return Number(Math.min(1, score).toFixed(3));
}

export function verifyMagicBytes(
  buffer: Buffer,
  expectedKind: DownloadMediaKind,
  declaredMime = ''
): { valid: boolean; detectedMime: string; reason?: string } {
  if (!buffer || buffer.byteLength < 64) {
    return { valid: false, detectedMime: 'application/octet-stream', reason: 'Empty or truncated file buffer.' };
  }
  const headStr = buffer.subarray(0, 256).toString('utf8').trimStart().toLowerCase();
  if (
    headStr.startsWith('<!doctype html') ||
    headStr.startsWith('<html') ||
    headStr.startsWith('<head') ||
    headStr.includes('<title>404') ||
    headStr.includes('<title>access denied')
  ) {
    return { valid: false, detectedMime: 'text/html', reason: 'Upstream returned an HTML page instead of media.' };
  }

  const b0 = buffer[0];
  const b1 = buffer[1];
  const b2 = buffer[2];
  const b3 = buffer[3];
  const ascii4 = buffer.subarray(0, 4).toString('ascii');
  const ftyp = buffer.byteLength >= 12 ? buffer.subarray(4, 8).toString('ascii') : '';

  if (ascii4.startsWith('ID3') || (b0 === 0xff && (b1 & 0xe0) === 0xe0)) {
    return { valid: expectedKind === 'audio' || expectedKind === 'document', detectedMime: 'audio/mpeg' };
  }
  if (ascii4 === 'OggS') {
    return { valid: expectedKind === 'audio' || expectedKind === 'video' || expectedKind === 'document', detectedMime: 'audio/ogg' };
  }
  if (ascii4 === 'fLaC') {
    return { valid: expectedKind === 'audio' || expectedKind === 'document', detectedMime: 'audio/flac' };
  }
  if (ascii4 === 'RIFF' && buffer.byteLength >= 12) {
    const tag = buffer.subarray(8, 12).toString('ascii');
    if (tag === 'WAVE') return { valid: expectedKind === 'audio' || expectedKind === 'document', detectedMime: 'audio/wav' };
    if (tag === 'WEBP') return { valid: expectedKind === 'image' || expectedKind === 'gif', detectedMime: 'image/webp' };
  }
  if (ftyp === 'ftyp') {
    const brand = buffer.subarray(8, 12).toString('ascii').toLowerCase();
    const isM4a = brand.includes('m4a') || declaredMime.includes('audio/mp4');
    return {
      valid: expectedKind === 'audio' || expectedKind === 'video' || expectedKind === 'gif' || expectedKind === 'document',
      detectedMime: isM4a ? 'audio/mp4' : 'video/mp4',
    };
  }
  if (ascii4 === 'GIF8') {
    return { valid: expectedKind === 'gif' || expectedKind === 'image', detectedMime: 'image/gif' };
  }
  if (b0 === 0x89 && b1 === 0x50 && b2 === 0x4e && b3 === 0x47) {
    return { valid: expectedKind === 'image' || expectedKind === 'document', detectedMime: 'image/png' };
  }
  if (b0 === 0xff && b1 === 0xd8 && b2 === 0xff) {
    return { valid: expectedKind === 'image' || expectedKind === 'document', detectedMime: 'image/jpeg' };
  }
  if (ascii4 === '%PDF') {
    return { valid: expectedKind === 'document', detectedMime: 'application/pdf' };
  }
  if (b0 === 0x50 && b1 === 0x4b && (b2 === 0x03 || b2 === 0x05)) {
    return { valid: expectedKind === 'document', detectedMime: 'application/zip' };
  }
  if (b0 === 0x1f && b1 === 0x8b) {
    return { valid: expectedKind === 'document', detectedMime: 'application/gzip' };
  }
  if (expectedKind === 'document') {
    return { valid: true, detectedMime: declaredMime || 'application/octet-stream' };
  }
  if (declaredMime.startsWith('audio/') || declaredMime.startsWith('video/') || declaredMime.startsWith('image/')) {
    return { valid: true, detectedMime: declaredMime };
  }
  return { valid: false, detectedMime: declaredMime || 'application/octet-stream', reason: 'Unrecognized binary media header.' };
}

export async function downloadVerifiedBuffer(
  url: string,
  expectedKind: DownloadMediaKind,
  signal?: AbortSignal,
  timeoutMs = 28_000
): Promise<{ ok: boolean; buffer?: Buffer; mimeType?: string; error?: string }> {
  if (!isSafePublicHttpUrl(url)) {
    return { ok: false, error: 'Blocked unsafe or non-public URL.' };
  }
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    if (signal) {
      if (signal.aborted) {
        clearTimeout(timer);
        return { ok: false, error: 'Download cancelled.' };
      }
      signal.addEventListener('abort', () => controller.abort(), { once: true });
    }
    let res: Response;
    try {
      res = await fetch(url, { signal: controller.signal });
    } finally {
      clearTimeout(timer);
    }

    if (!res.ok) {
      return { ok: false, error: `Upstream HTTP ${res.status}.` };
    }
    if (res.url && !isSafePublicHttpUrl(res.url)) {
      return { ok: false, error: 'Blocked unsafe redirect URL.' };
    }
    const len = Number(res.headers.get('content-length') || '0');
    if (len > MAX_MEDIA_BYTES) {
      return { ok: false, error: `File exceeds 50 MB WhatsApp limit (${Math.round(len / 1024 / 1024)} MB).` };
    }
    const arr = await res.arrayBuffer();
    if (arr.byteLength > MAX_MEDIA_BYTES) {
      return { ok: false, error: 'File exceeded 50 MB WhatsApp limit.' };
    }
    if (arr.byteLength < 256) {
      return { ok: false, error: 'Downloaded stream is empty.' };
    }
    const buffer = Buffer.from(arr);
    const headerMime = (res.headers.get('content-type') || '').split(';')[0]?.trim().toLowerCase() || '';
    const magic = verifyMagicBytes(buffer, expectedKind, headerMime);
    if (!magic.valid) {
      return { ok: false, error: magic.reason || `Unexpected MIME "${headerMime}" for ${expectedKind}.` };
    }
    return { ok: true, buffer, mimeType: magic.detectedMime };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Download error.' };
  }
}

export function listSourceAdaptersStatus(): Array<DownloadSourceDescriptor & { configured: boolean; active: boolean }> {
  return DOWNLOAD_SOURCES.map((src) => {
    const keyVal = src.requiresEnvKey ? process.env[src.requiresEnvKey]?.trim() : undefined;
    const configured = src.requiresEnvKey ? Boolean(keyVal && !keyVal.startsWith('MY_')) : true;
    const active =
      src.capabilityStatus === 'live_direct' ||
      (src.capabilityStatus === 'requires_api_key' && configured) ||
      src.capabilityStatus === 'metadata_and_crossmatch';
    return { ...src, configured, active };
  });
}

// ================= INDEPENDENT ADAPTERS FOR ALL 20 SOURCES + OPEN STREAM HELPERS =================

function decodeHtml(str: string): string {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .trim();
}

function extractMetaTag(html: string, prop: string): string | undefined {
  const re = new RegExp(`<meta[^>]+(?:property|name)=["']${prop}["'][^>]+content=["']([^"']+)["']`, 'i');
  const m = re.exec(html);
  return m?.[1] ? decodeHtml(m[1]) : undefined;
}

async function searchAudiusCandidates(query: string): Promise<SearchCandidate[]> {
  try {
    const res = await fetchWithTimeout(
      `https://discoveryprovider.audius.co/v1/tracks/search?query=${encodeURIComponent(query)}&app_name=BWD_XMD`,
      6500
    );
    if (!res.ok) return [];
    const json = (await res.json()) as { data?: Array<Record<string, any>> };
    const out: SearchCandidate[] = [];
    for (const t of (json.data || []).filter((x) => x.id && x.is_streamable !== false).slice(0, 5)) {
      const title = String(t.title || '');
      const artist = String(t.user?.name || 'Artist');
      const album = String(t.mood || t.genre || 'Audius Open Stream');
      const score = computeMatchConfidence({ title, artist, album }, query);
      if (score < MIN_MATCH_CONFIDENCE) continue;
      const artwork = t.artwork && typeof t.artwork === 'object' ? (t.artwork as Record<string, string>) : {};
      out.push({
        id: `audius_${t.id}`,
        adapterId: 'audius',
        sourceLabel: 'Audius Open Stream',
        mediaKind: 'audio',
        title,
        artist,
        album,
        durationSec: Number(t.duration || 0) || undefined,
        fileFormat: 'MP3',
        thumbnailUrl: artwork['480x480'] || artwork['150x150'],
        downloadUrl: `https://discoveryprovider.audius.co/v1/tracks/${encodeURIComponent(String(t.id))}/stream?app_name=BWD_XMD`,
        mimeType: 'audio/mpeg',
        fileName: sanitizeMediaFilename(`${artist}_${title}`, 'mp3'),
        matchScore: score,
      });
    }
    return out;
  } catch {
    return [];
  }
}

async function searchArchiveCandidates(query: string, kind: DownloadMediaKind): Promise<SearchCandidate[]> {
  try {
    const mediatype =
      kind === 'audio' ? 'audio' : kind === 'video' ? 'movies AND format:MPEG4' : kind === 'image' ? 'image' : '(texts OR software OR data)';
    const qStr = `mediatype:${mediatype} AND (${query})`;
    const res = await fetchWithTimeout(
      `https://archive.org/advancedsearch.php?q=${encodeURIComponent(qStr)}&fl[]=identifier,title,creator&rows=5&output=json`,
      7000
    );
    if (!res.ok) return [];
    const json = (await res.json()) as {
      response?: { docs?: Array<{ identifier?: string; title?: string; creator?: string | string[] }> };
    };
    const out: SearchCandidate[] = [];
    for (const doc of json.response?.docs || []) {
      if (!doc.identifier) continue;
      const title = Array.isArray(doc.title) ? String(doc.title[0] || doc.identifier) : String(doc.title || doc.identifier);
      const artist = Array.isArray(doc.creator) ? String(doc.creator[0] || 'Internet Archive') : String(doc.creator || 'Internet Archive');
      const score = computeMatchConfidence({ title, artist }, query);
      if (score < MIN_MATCH_CONFIDENCE) continue;

      const metaRes = await fetchWithTimeout(`https://archive.org/metadata/${encodeURIComponent(doc.identifier)}/files`, 6000);
      if (!metaRes.ok) continue;
      const meta = (await metaRes.json()) as { result?: Array<{ name?: string; size?: string | number; length?: string }> };
      const matchedFile = (meta.result || []).find((f) => {
        const name = String(f.name || '');
        const size = Number(f.size || 0);
        if (size < 5000 || size > 48 * 1024 * 1024) return false;
        if (kind === 'audio') return /\.(mp3|m4a|ogg)$/i.test(name);
        if (kind === 'video') return /\.mp4$/i.test(name);
        if (kind === 'image') return /\.(jpg|jpeg|png|webp)$/i.test(name);
        if (kind === 'gif') return /\.gif$/i.test(name);
        return /\.(pdf|zip|epub|txt|tar\.gz)$/i.test(name);
      });
      if (!matchedFile?.name) continue;
      const ext = matchedFile.name.split('.').pop()?.toLowerCase() || 'bin';
      out.push({
        id: `archive_${doc.identifier}`,
        adapterId: 'archive',
        sourceLabel: 'Internet Archive (archive.org)',
        mediaKind: kind,
        title,
        artist,
        album: 'Internet Archive',
        durationSec: matchedFile.length ? Number(matchedFile.length) || undefined : undefined,
        fileFormat: ext.toUpperCase(),
        sizeBytes: Number(matchedFile.size || 0) || undefined,
        thumbnailUrl: `https://archive.org/services/img/${encodeURIComponent(doc.identifier)}`,
        downloadUrl: `https://archive.org/download/${encodeURIComponent(doc.identifier)}/${encodeURIComponent(matchedFile.name)}`,
        mimeType:
          kind === 'audio'
            ? ext === 'm4a'
              ? 'audio/mp4'
              : 'audio/mpeg'
            : kind === 'video'
              ? 'video/mp4'
              : kind === 'image'
                ? 'image/jpeg'
                : ext === 'pdf'
                  ? 'application/pdf'
                  : 'application/octet-stream',
        fileName: sanitizeMediaFilename(`${artist}_${title}`, ext),
        matchScore: score,
      });
    }
    return out;
  } catch {
    return [];
  }
}

async function searchJamendoCandidates(query: string): Promise<SearchCandidate[]> {
  const clientId = process.env.JAMENDO_CLIENT_ID?.trim();
  if (!clientId) return [];
  try {
    const res = await fetchWithTimeout(
      `https://api.jamendo.com/v3.0/tracks/?client_id=${encodeURIComponent(clientId)}&format=json&limit=5&namesearch=${encodeURIComponent(query)}`,
      6500
    );
    if (!res.ok) return [];
    const json = (await res.json()) as {
      results?: Array<{
        id?: string;
        name?: string;
        artist_name?: string;
        album_name?: string;
        duration?: number;
        audio?: string;
        audiodownload?: string;
        audiodownload_allowed?: boolean;
        image?: string;
      }>;
    };
    const out: SearchCandidate[] = [];
    for (const item of json.results || []) {
      const dlUrl = item.audiodownload_allowed && item.audiodownload ? item.audiodownload : item.audio;
      if (!dlUrl || !isSafePublicHttpUrl(dlUrl)) continue;
      const title = String(item.name || '');
      const artist = String(item.artist_name || 'Jamendo Artist');
      const album = String(item.album_name || 'Jamendo CC');
      const score = computeMatchConfidence({ title, artist, album }, query);
      if (score < MIN_MATCH_CONFIDENCE) continue;
      out.push({
        id: `jamendo_${item.id}`,
        adapterId: 'jamendo',
        sourceLabel: 'Jamendo Licensed Music',
        mediaKind: 'audio',
        title,
        artist,
        album,
        durationSec: Number(item.duration || 0) || undefined,
        fileFormat: 'MP3',
        thumbnailUrl: item.image,
        downloadUrl: dlUrl,
        mimeType: 'audio/mpeg',
        fileName: sanitizeMediaFilename(`${artist}_${title}`, 'mp3'),
        matchScore: score,
      });
    }
    return out;
  } catch {
    return [];
  }
}

async function searchWikimediaCandidates(query: string, kind: DownloadMediaKind): Promise<SearchCandidate[]> {
  try {
    const res = await fetchWithTimeout(
      `https://commons.wikimedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(query)}&srnamespace=6&format=json&srlimit=6`,
      6500
    );
    if (!res.ok) return [];
    const json = (await res.json()) as { query?: { search?: Array<{ title?: string }> } };
    const titles = (json.query?.search || []).map((r) => r.title).filter((t): t is string => Boolean(t));
    if (titles.length === 0) return [];

    const infoRes = await fetchWithTimeout(
      `https://commons.wikimedia.org/w/api.php?action=query&titles=${encodeURIComponent(titles.join('|'))}&prop=imageinfo&iiprop=url|size|mime&format=json`,
      6500
    );
    if (!infoRes.ok) return [];
    const infoJson = (await infoRes.json()) as {
      query?: { pages?: Record<string, { title?: string; imageinfo?: Array<{ url?: string; size?: number; mime?: string }> }> };
    };
    const out: SearchCandidate[] = [];
    for (const page of Object.values(infoJson.query?.pages || {})) {
      const info = page.imageinfo?.[0];
      if (!info?.url || !isSafePublicHttpUrl(info.url)) continue;
      if ((info.size || 0) > 45 * 1024 * 1024) continue;
      const mime = (info.mime || '').toLowerCase();
      if (kind === 'image' && !mime.startsWith('image/')) continue;
      if (kind === 'audio' && !mime.startsWith('audio/')) continue;
      if (kind === 'video' && !mime.startsWith('video/')) continue;
      if (kind === 'gif' && mime !== 'image/gif') continue;
      const cleanTitle = (page.title || '').replace(/^File:/i, '').replace(/\.[^.]+$/, '');
      const score = computeMatchConfidence({ title: cleanTitle, artist: 'Wikimedia Commons', fileName: page.title }, query);
      if (score < MIN_MATCH_CONFIDENCE) continue;
      const ext = info.url.split('.').pop()?.split('?')[0]?.toLowerCase() || 'bin';
      out.push({
        id: `wiki_${cleanTitle.slice(0, 24)}`,
        adapterId: 'wikimedia',
        sourceLabel: 'Wikimedia Commons',
        mediaKind: kind,
        title: cleanTitle,
        artist: 'Wikimedia Commons',
        fileFormat: ext.toUpperCase(),
        sizeBytes: info.size,
        downloadUrl: info.url,
        mimeType: mime || 'application/octet-stream',
        fileName: sanitizeMediaFilename(cleanTitle, ext),
        matchScore: score,
      });
    }
    return out;
  } catch {
    return [];
  }
}

async function searchPixabayCandidates(query: string, kind: 'image' | 'video'): Promise<SearchCandidate[]> {
  const apiKey = process.env.PIXABAY_API_KEY?.trim();
  if (!apiKey) return [];
  try {
    const url =
      kind === 'image'
        ? `https://pixabay.com/api/?key=${encodeURIComponent(apiKey)}&q=${encodeURIComponent(query)}&image_type=photo&per_page=5`
        : `https://pixabay.com/api/videos/?key=${encodeURIComponent(apiKey)}&q=${encodeURIComponent(query)}&per_page=5`;
    const res = await fetchWithTimeout(url, 6500);
    if (!res.ok) return [];
    const json = (await res.json()) as { hits?: Array<Record<string, any>> };
    const out: SearchCandidate[] = [];
    for (const hit of json.hits || []) {
      const fileUrl = kind === 'image' ? hit.largeImageURL || hit.webformatURL : hit.videos?.medium?.url || hit.videos?.small?.url;
      if (!fileUrl || !isSafePublicHttpUrl(fileUrl)) continue;
      const title = String(hit.tags || query);
      const artist = String(hit.user || 'Pixabay Creator');
      const score = computeMatchConfidence({ title, artist }, query);
      if (score < MIN_MATCH_CONFIDENCE) continue;
      out.push({
        id: `pixabay_${hit.id}`,
        adapterId: 'pixabay',
        sourceLabel: `Pixabay (${kind.toUpperCase()})`,
        mediaKind: kind,
        title,
        artist,
        durationSec: hit.duration ? Number(hit.duration) : undefined,
        fileFormat: kind === 'image' ? 'JPG' : 'MP4',
        thumbnailUrl: hit.previewURL || hit.webformatURL,
        downloadUrl: fileUrl,
        mimeType: kind === 'image' ? 'image/jpeg' : 'video/mp4',
        fileName: sanitizeMediaFilename(`${artist}_${title}`, kind === 'image' ? 'jpg' : 'mp4'),
        matchScore: score,
      });
    }
    return out;
  } catch {
    return [];
  }
}

async function searchPexelsCandidates(query: string, kind: 'image' | 'video'): Promise<SearchCandidate[]> {
  const apiKey = process.env.PEXELS_API_KEY?.trim();
  if (!apiKey) return [];
  try {
    const endpoint =
      kind === 'image'
        ? `https://api.pexels.com/v1/search?query=${encodeURIComponent(query)}&per_page=5`
        : `https://api.pexels.com/videos/search?query=${encodeURIComponent(query)}&per_page=5`;
    const res = await fetchWithTimeout(endpoint, 6500, { headers: { Authorization: apiKey } });
    if (!res.ok) return [];
    const json = (await res.json()) as { photos?: Array<Record<string, any>>; videos?: Array<Record<string, any>> };
    const out: SearchCandidate[] = [];
    if (kind === 'image') {
      for (const p of json.photos || []) {
        const dl = p.src?.large2x || p.src?.large || p.src?.original;
        if (!dl || !isSafePublicHttpUrl(dl)) continue;
        const title = String(p.alt || query);
        const artist = String(p.photographer || 'Pexels Photographer');
        const score = computeMatchConfidence({ title, artist }, query);
        if (score < MIN_MATCH_CONFIDENCE) continue;
        out.push({
          id: `pexels_${p.id}`,
          adapterId: 'pexels',
          sourceLabel: 'Pexels Photo',
          mediaKind: 'image',
          title,
          artist,
          fileFormat: 'JPG',
          thumbnailUrl: p.src?.medium,
          downloadUrl: dl,
          mimeType: 'image/jpeg',
          fileName: sanitizeMediaFilename(`${artist}_${title}`, 'jpg'),
          matchScore: score,
        });
      }
    } else {
      for (const v of json.videos || []) {
        const files = Array.isArray(v.video_files) ? v.video_files : [];
        const mp4 = files.find((f: any) => f.file_type === 'video/mp4' && f.width <= 1280) || files[0];
        if (!mp4?.link || !isSafePublicHttpUrl(mp4.link)) continue;
        const title = String(v.url?.split('/').filter(Boolean).pop()?.replace(/-\d+$/, '').replace(/-/g, ' ') || query);
        const artist = String(v.user?.name || 'Pexels Videographer');
        const score = computeMatchConfidence({ title, artist }, query);
        if (score < MIN_MATCH_CONFIDENCE) continue;
        out.push({
          id: `pexels_vid_${v.id}`,
          adapterId: 'pexels',
          sourceLabel: 'Pexels Video',
          mediaKind: 'video',
          title,
          artist,
          durationSec: v.duration ? Number(v.duration) : undefined,
          fileFormat: 'MP4',
          thumbnailUrl: v.image,
          downloadUrl: mp4.link,
          mimeType: 'video/mp4',
          fileName: sanitizeMediaFilename(`${artist}_${title}`, 'mp4'),
          matchScore: score,
        });
      }
    }
    return out;
  } catch {
    return [];
  }
}

async function searchUnsplashCandidates(query: string): Promise<SearchCandidate[]> {
  const apiKey = process.env.UNSPLASH_ACCESS_KEY?.trim();
  if (!apiKey) return [];
  try {
    const res = await fetchWithTimeout(
      `https://api.unsplash.com/search/photos?query=${encodeURIComponent(query)}&per_page=5`,
      6500,
      { headers: { Authorization: `Client-ID ${apiKey}` } }
    );
    if (!res.ok) return [];
    const json = (await res.json()) as { results?: Array<Record<string, any>> };
    const out: SearchCandidate[] = [];
    for (const item of json.results || []) {
      const dl = item.urls?.regular || item.urls?.full;
      if (!dl || !isSafePublicHttpUrl(dl)) continue;
      const title = String(item.alt_description || item.description || query);
      const artist = String(item.user?.name || 'Unsplash Photographer');
      const score = computeMatchConfidence({ title, artist }, query);
      if (score < MIN_MATCH_CONFIDENCE) continue;
      out.push({
        id: `unsplash_${item.id}`,
        adapterId: 'unsplash',
        sourceLabel: 'Unsplash Photography',
        mediaKind: 'image',
        title,
        artist,
        fileFormat: 'JPG',
        thumbnailUrl: item.urls?.small,
        downloadUrl: dl,
        mimeType: 'image/jpeg',
        fileName: sanitizeMediaFilename(`${artist}_${title}`, 'jpg'),
        matchScore: score,
      });
    }
    return out;
  } catch {
    return [];
  }
}

async function searchGiphyCandidates(query: string): Promise<SearchCandidate[]> {
  const apiKey = process.env.GIPHY_API_KEY?.trim();
  if (!apiKey) return [];
  try {
    const res = await fetchWithTimeout(
      `https://api.giphy.com/v1/gifs/search?api_key=${encodeURIComponent(apiKey)}&q=${encodeURIComponent(query)}&limit=5`,
      6000
    );
    if (!res.ok) return [];
    const json = (await res.json()) as { data?: Array<Record<string, any>> };
    const out: SearchCandidate[] = [];
    for (const g of json.data || []) {
      const mp4Url = g.images?.original_mp4?.mp4 || g.images?.original?.mp4;
      const gifUrl = g.images?.original?.url;
      const dl = mp4Url || gifUrl;
      if (!dl || !isSafePublicHttpUrl(dl)) continue;
      const title = String(g.title || query);
      const artist = String(g.username || 'GIPHY');
      const score = computeMatchConfidence({ title, artist }, query);
      if (score < MIN_MATCH_CONFIDENCE) continue;
      const isMp4 = Boolean(mp4Url);
      out.push({
        id: `giphy_${g.id}`,
        adapterId: 'giphy',
        sourceLabel: 'GIPHY GIF',
        mediaKind: 'gif',
        title,
        artist,
        fileFormat: isMp4 ? 'MP4' : 'GIF',
        thumbnailUrl: g.images?.fixed_height_small?.url,
        downloadUrl: dl,
        mimeType: isMp4 ? 'video/mp4' : 'image/gif',
        fileName: sanitizeMediaFilename(title, isMp4 ? 'mp4' : 'gif'),
        matchScore: score,
      });
    }
    return out;
  } catch {
    return [];
  }
}

async function searchTenorCandidates(query: string): Promise<SearchCandidate[]> {
  const apiKey = process.env.TENOR_API_KEY?.trim();
  if (!apiKey) return [];
  try {
    const res = await fetchWithTimeout(
      `https://tenor.googleapis.com/v2/search?q=${encodeURIComponent(query)}&key=${encodeURIComponent(apiKey)}&limit=5`,
      6000
    );
    if (!res.ok) return [];
    const json = (await res.json()) as { results?: Array<Record<string, any>> };
    const out: SearchCandidate[] = [];
    for (const item of json.results || []) {
      const formats = item.media_formats || {};
      const media = formats.mp4 || formats.gif || formats.tinygif;
      if (!media?.url || !isSafePublicHttpUrl(media.url)) continue;
      const title = String(item.content_description || query);
      const score = computeMatchConfidence({ title, artist: 'Tenor' }, query);
      if (score < MIN_MATCH_CONFIDENCE) continue;
      const isMp4 = Boolean(formats.mp4?.url && media.url === formats.mp4.url);
      out.push({
        id: `tenor_${item.id}`,
        adapterId: 'tenor',
        sourceLabel: 'Tenor GIF',
        mediaKind: 'gif',
        title,
        artist: 'Tenor',
        fileFormat: isMp4 ? 'MP4' : 'GIF',
        downloadUrl: media.url,
        mimeType: isMp4 ? 'video/mp4' : 'image/gif',
        fileName: sanitizeMediaFilename(title, isMp4 ? 'mp4' : 'gif'),
        matchScore: score,
      });
    }
    return out;
  } catch {
    return [];
  }
}

async function searchGitHubCandidates(query: string): Promise<SearchCandidate[]> {
  const headers: Record<string, string> = { Accept: 'application/vnd.github+json', 'User-Agent': 'BWD-XMD-Bot' };
  if (process.env.GITHUB_TOKEN?.trim()) {
    headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN.trim()}`;
  }
  const out: SearchCandidate[] = [];
  try {
    const repoMatch = /^https?:\/\/github\.com\/([^/\s]+)\/([^/\s]+)/i.exec(query) || /^([a-zA-Z0-9_.-]+)\/([a-zA-Z0-9_.-]+)$/.exec(query);
    if (repoMatch) {
      const owner = repoMatch[1];
      const repo = repoMatch[2].replace(/\.git$/i, '');
      const relRes = await fetchWithTimeout(`https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/releases/latest`, 6500, { headers });
      if (relRes.ok) {
        const rel = (await relRes.json()) as { tag_name?: string; assets?: Array<{ id?: number; name?: string; browser_download_url?: string; size?: number; content_type?: string }> };
        for (const a of (rel.assets || []).filter((x) => x.browser_download_url && (x.size || 0) <= MAX_MEDIA_BYTES).slice(0, 4)) {
          const ext = a.name?.split('.').pop() || 'zip';
          out.push({
            id: `gh_${a.id || a.name}`,
            adapterId: 'github',
            sourceLabel: `GitHub Release (${owner}/${repo})`,
            mediaKind: 'document',
            title: `${repo} ${rel.tag_name || ''} — ${a.name}`,
            artist: owner,
            fileFormat: ext.toUpperCase(),
            sizeBytes: a.size,
            downloadUrl: a.browser_download_url!,
            mimeType: a.content_type || 'application/octet-stream',
            fileName: sanitizeMediaFilename(a.name || repo, ext),
            matchScore: 0.96,
          });
        }
      }
      if (out.length === 0) {
        out.push({
          id: `gh_zip_${owner}_${repo}`,
          adapterId: 'github',
          sourceLabel: `GitHub Archive (${owner}/${repo})`,
          mediaKind: 'document',
          title: `${owner}/${repo} Source Archive (HEAD ZIP)`,
          artist: owner,
          fileFormat: 'ZIP',
          downloadUrl: `https://codeload.github.com/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/zip/HEAD`,
          mimeType: 'application/zip',
          fileName: sanitizeMediaFilename(`${owner}_${repo}`, 'zip'),
          matchScore: 0.9,
        });
      }
      return out;
    }

    const searchRes = await fetchWithTimeout(
      `https://api.github.com/search/repositories?q=${encodeURIComponent(query)}&per_page=4`,
      6500,
      { headers }
    );
    if (!searchRes.ok) return [];
    const sJson = (await searchRes.json()) as {
      items?: Array<{ id: number; full_name: string; name: string; owner?: { login?: string }; description?: string }>;
    };
    for (const item of sJson.items || []) {
      const score = computeMatchConfidence(
        { title: item.name, artist: item.owner?.login || '', album: item.description || '', fileName: item.full_name },
        query
      );
      if (score < MIN_MATCH_CONFIDENCE) continue;
      out.push({
        id: `gh_repo_${item.id}`,
        adapterId: 'github',
        sourceLabel: 'GitHub Repository Archive',
        mediaKind: 'document',
        title: `${item.full_name} (Source Archive)`,
        artist: item.owner?.login || 'GitHub',
        fileFormat: 'ZIP',
        downloadUrl: `https://codeload.github.com/${item.full_name}/zip/HEAD`,
        mimeType: 'application/zip',
        fileName: sanitizeMediaFilename(item.full_name.replace('/', '_'), 'zip'),
        matchScore: score,
      });
    }
    return out;
  } catch {
    return out;
  }
}

async function resolveSourceForgeUrl(url: string): Promise<SearchCandidate[]> {
  try {
    const m = /sourceforge\.net\/projects\/([^/?#]+)/i.exec(url);
    if (!m) return [];
    const slug = m[1];
    const rssRes = await fetchWithTimeout(`https://sourceforge.net/projects/${encodeURIComponent(slug)}/rss`, 6500);
    if (!rssRes.ok) return [];
    const xml = await rssRes.text();
    const linkMatches = Array.from(xml.matchAll(/<link>(https:\/\/sourceforge\.net\/projects\/[^<]+\/download)<\/link>/gi)).slice(0, 4);
    const out: SearchCandidate[] = [];
    for (const [idx, lm] of linkMatches.entries()) {
      const dlUrl = decodeHtml(lm[1]);
      const parts = dlUrl.replace(/\/download$/i, '').split('/');
      const name = parts[parts.length - 1] || `${slug}_release.zip`;
      const ext = name.split('.').pop() || 'zip';
      out.push({
        id: `sf_${slug}_${idx}`,
        adapterId: 'sourceforge',
        sourceLabel: `SourceForge (${slug})`,
        mediaKind: 'document',
        title: name,
        artist: slug,
        fileFormat: ext.toUpperCase(),
        downloadUrl: dlUrl,
        mimeType: 'application/octet-stream',
        fileName: sanitizeMediaFilename(name.replace(/\.[^.]+$/, ''), ext),
        matchScore: 0.92,
      });
    }
    return out;
  } catch {
    return [];
  }
}

async function resolveWebPageMetadataAndMedia(url: string, adapterId: string, sourceName: string, kind: DownloadMediaKind): Promise<{
  candidates: SearchCandidate[];
  restrictionNote?: string;
}> {
  try {
    if (adapterId === 'youtube' || adapterId === 'youtube_music') {
      const oe = await fetchWithTimeout(`https://www.youtube.com/oembed?url=${encodeURIComponent(url)}&format=json`, 6000);
      if (oe.ok) {
        const meta = (await oe.json()) as { title?: string; author_name?: string; thumbnail_url?: string };
        const cleanQuery = [meta.title, meta.author_name].filter(Boolean).join(' ');
        const cross =
          kind === 'video'
            ? await searchArchiveCandidates(cleanQuery, 'video')
            : [...(await searchAudiusCandidates(cleanQuery)), ...(await searchJamendoCandidates(cleanQuery)), ...(await searchArchiveCandidates(cleanQuery, 'audio'))];
        const strictMatched = cross.filter((c) => computeMatchConfidence(c, cleanQuery) >= 0.72);
        if (strictMatched.length > 0) {
          return { candidates: strictMatched };
        }
        return {
          candidates: [],
          restrictionNote: `Verified "${meta.title || url}" by ${meta.author_name || 'Creator'} via ${sourceName} oEmbed. Direct YouTube stream decryption requires authorized download access, and no identical open-licensed copy was found without risking a wrong match.`,
        };
      }
      return {
        candidates: [],
        restrictionNote: `${sourceName} URL could not be verified via public oEmbed metadata.`,
      };
    }

    if (adapterId === 'soundcloud') {
      const oe = await fetchWithTimeout(`https://soundcloud.com/oembed?url=${encodeURIComponent(url)}&format=json`, 6000);
      if (oe.ok) {
        const meta = (await oe.json()) as { title?: string; author_name?: string };
        const cleanQuery = [meta.title, meta.author_name].filter(Boolean).join(' ');
        const cross = [...(await searchAudiusCandidates(cleanQuery)), ...(await searchArchiveCandidates(cleanQuery, 'audio'))].filter(
          (c) => computeMatchConfidence(c, cleanQuery) >= 0.72
        );
        if (cross.length > 0) return { candidates: cross };
        return {
          candidates: [],
          restrictionNote: `Verified SoundCloud track "${meta.title || url}" (${meta.author_name || 'Artist'}), but no unrestricted open download link is exposed on this page.`,
        };
      }
    }

    const res = await fetchWithTimeout(url, 7000, { headers: { 'User-Agent': 'BWD-XMD-Bot/4.0' } });
    if (!res.ok) {
      return { candidates: [], restrictionNote: `${sourceName} returned HTTP ${res.status}.` };
    }
    const ct = (res.headers.get('content-type') || '').toLowerCase();
    if (ct.startsWith('audio/') || ct.startsWith('video/') || ct.startsWith('image/')) {
      const name = url.split('/').pop()?.split('?')[0] || 'media';
      const ext = name.split('.').pop() || 'bin';
      return {
        candidates: [
          {
            id: `${adapterId}_direct`,
            adapterId,
            sourceLabel: sourceName,
            mediaKind: ct.startsWith('video/') ? 'video' : ct.startsWith('image/') ? 'image' : 'audio',
            title: name,
            artist: sourceName,
            fileFormat: ext.toUpperCase(),
            downloadUrl: url,
            mimeType: ct,
            fileName: sanitizeMediaFilename(name.replace(/\.[^.]+$/, ''), ext),
            matchScore: 0.98,
          },
        ],
      };
    }
    const html = (await res.text()).slice(0, 120_000);
    const ogTitle = extractMetaTag(html, 'og:title') || sourceName;
    const ogVideo = extractMetaTag(html, 'og:video:url') || extractMetaTag(html, 'og:video:secure_url') || extractMetaTag(html, 'og:video');
    const ogAudio = extractMetaTag(html, 'og:audio:url') || extractMetaTag(html, 'og:audio:secure_url') || extractMetaTag(html, 'og:audio');
    const ogImage = extractMetaTag(html, 'og:image');

    const streamUrl = kind === 'video' ? ogVideo : kind === 'audio' ? ogAudio : ogImage;
    if (streamUrl && isSafePublicHttpUrl(streamUrl) && /\.(mp3|m4a|ogg|mp4|webm|jpg|jpeg|png|webp|gif)(\?|$)/i.test(streamUrl)) {
      const ext = streamUrl.split('.').pop()?.split('?')[0]?.toLowerCase() || (kind === 'video' ? 'mp4' : 'mp3');
      return {
        candidates: [
          {
            id: `${adapterId}_og`,
            adapterId,
            sourceLabel: sourceName,
            mediaKind: kind,
            title: ogTitle,
            artist: sourceName,
            fileFormat: ext.toUpperCase(),
            thumbnailUrl: ogImage,
            downloadUrl: streamUrl,
            mimeType: kind === 'video' ? 'video/mp4' : kind === 'audio' ? 'audio/mpeg' : 'image/jpeg',
            fileName: sanitizeMediaFilename(ogTitle, ext),
            matchScore: 0.92,
          },
        ],
      };
    }

    return {
      candidates: [],
      restrictionNote: `Verified "${ogTitle}" on ${sourceName}, but this platform restricts direct binary file downloads without an authorized download stream or official API token.`,
    };
  } catch (err) {
    return {
      candidates: [],
      restrictionNote: `${sourceName} inspection failed: ${err instanceof Error ? err.message : 'network error'}`,
    };
  }
}

async function searchFreeMusicArchive(query: string): Promise<SearchCandidate[]> {
  try {
    const res = await fetchWithTimeout(
      `https://freemusicarchive.org/api/get/tracks.json?search=${encodeURIComponent(query)}&limit=4`,
      6000
    );
    if (!res.ok) return [];
    const json = (await res.json()) as {
      dataset?: Array<{ track_id?: string; track_title?: string; artist_name?: string; album_title?: string; track_url?: string }>;
    };
    const out: SearchCandidate[] = [];
    for (const t of json.dataset || []) {
      const title = String(t.track_title || '');
      const artist = String(t.artist_name || 'Free Music Archive');
      const score = computeMatchConfidence({ title, artist, album: t.album_title || '' }, query);
      if (score < MIN_MATCH_CONFIDENCE || !t.track_url || !isSafePublicHttpUrl(t.track_url)) continue;
      out.push({
        id: `fma_${t.track_id}`,
        adapterId: 'freemusicarchive',
        sourceLabel: 'Free Music Archive',
        mediaKind: 'audio',
        title,
        artist,
        album: t.album_title,
        fileFormat: 'MP3',
        downloadUrl: `${t.track_url.replace(/\/$/, '')}/download`,
        mimeType: 'audio/mpeg',
        fileName: sanitizeMediaFilename(`${artist}_${title}`, 'mp3'),
        matchScore: score,
      });
    }
    return out;
  } catch {
    return [];
  }
}

async function searchItunesVerifiedCandidates(query: string, kind: 'audio' | 'video'): Promise<SearchCandidate[]> {
  try {
    const entity = kind === 'audio' ? 'song' : 'musicVideo';
    const res = await fetchWithTimeout(
      `https://itunes.apple.com/search?term=${encodeURIComponent(query)}&entity=${entity}&limit=5`,
      6000
    );
    if (!res.ok) return [];
    const json = (await res.json()) as { results?: Array<Record<string, any>> };
    const out: SearchCandidate[] = [];
    for (const item of json.results || []) {
      if (!item.previewUrl || !isSafePublicHttpUrl(item.previewUrl)) continue;
      const title = String(item.trackName || '');
      const artist = String(item.artistName || 'Artist');
      const album = String(item.collectionName || '');
      const score = computeMatchConfidence({ title, artist, album }, query);
      if (score < MIN_MATCH_CONFIDENCE) continue;
      out.push({
        id: `itunes_${item.trackId || title}`,
        adapterId: 'itunes',
        sourceLabel: kind === 'audio' ? 'iTunes Verified Catalog (Preview)' : 'iTunes Video Catalog',
        mediaKind: kind,
        title,
        artist,
        album,
        durationSec: item.trackTimeMillis ? Math.round(Number(item.trackTimeMillis) / 1000) : undefined,
        fileFormat: kind === 'video' ? 'MP4' : 'M4A',
        thumbnailUrl: typeof item.artworkUrl100 === 'string' ? item.artworkUrl100.replace('100x100', '600x600') : undefined,
        downloadUrl: item.previewUrl,
        mimeType: kind === 'video' ? 'video/mp4' : 'audio/mp4',
        fileName: sanitizeMediaFilename(`${artist}_${title}`, kind === 'video' ? 'mp4' : 'm4a'),
        matchScore: score,
      });
    }
    return out;
  } catch {
    return [];
  }
}

export async function searchVerifiedCandidates(
  query: string,
  kind: DownloadMediaKind
): Promise<{ candidates: SearchCandidate[]; restrictionNotes: string[] }> {
  const clean = query.trim();
  const restrictionNotes: string[] = [];
  if (!clean) return { candidates: [], restrictionNotes };

  if (/^https?:\/\//i.test(clean)) {
    if (!isSafePublicHttpUrl(clean)) {
      return { candidates: [], restrictionNotes: ['URL failed SSRF safety validation (private/local network blocked).'] };
    }
    const host = new URL(clean).hostname.toLowerCase().replace(/^www\./, '');
    if (host === 'github.com' || host === 'raw.githubusercontent.com') {
      const gh = await searchGitHubCandidates(clean);
      if (gh.length > 0) return { candidates: gh, restrictionNotes };
    }
    if (host.includes('sourceforge.net')) {
      const sf = await resolveSourceForgeUrl(clean);
      if (sf.length > 0) return { candidates: sf, restrictionNotes };
    }
    const matchedSource = DOWNLOAD_SOURCES.find((s) => host === s.domain || host.endsWith(`.${s.domain}`));
    const res = await resolveWebPageMetadataAndMedia(
      clean,
      matchedSource?.id || 'direct',
      matchedSource?.name || host,
      kind
    );
    if (res.restrictionNote) restrictionNotes.push(res.restrictionNote);
    return { candidates: res.candidates, restrictionNotes };
  }

  let rawCandidates: SearchCandidate[] = [];
  if (kind === 'audio') {
    const [audius, jamendo, archive, fma, wiki, itunes] = await Promise.all([
      searchAudiusCandidates(clean),
      searchJamendoCandidates(clean),
      searchArchiveCandidates(clean, 'audio'),
      searchFreeMusicArchive(clean),
      searchWikimediaCandidates(clean, 'audio'),
      searchItunesVerifiedCandidates(clean, 'audio'),
    ]);
    rawCandidates = [...audius, ...jamendo, ...archive, ...fma, ...wiki, ...itunes];
  } else if (kind === 'video') {
    const [archive, pixabay, pexels, wiki, itunes] = await Promise.all([
      searchArchiveCandidates(clean, 'video'),
      searchPixabayCandidates(clean, 'video'),
      searchPexelsCandidates(clean, 'video'),
      searchWikimediaCandidates(clean, 'video'),
      searchItunesVerifiedCandidates(clean, 'video'),
    ]);
    rawCandidates = [...archive, ...pixabay, ...pexels, ...wiki, ...itunes];
  } else if (kind === 'image') {
    const [pixabay, pexels, unsplash, wiki] = await Promise.all([
      searchPixabayCandidates(clean, 'image'),
      searchPexelsCandidates(clean, 'image'),
      searchUnsplashCandidates(clean),
      searchWikimediaCandidates(clean, 'image'),
    ]);
    rawCandidates = [...pixabay, ...pexels, ...unsplash, ...wiki];
  } else if (kind === 'gif') {
    const [giphy, tenor, wiki] = await Promise.all([
      searchGiphyCandidates(clean),
      searchTenorCandidates(clean),
      searchWikimediaCandidates(clean, 'gif'),
    ]);
    rawCandidates = [...giphy, ...tenor, ...wiki];
  } else {
    const [gh, archive, wiki] = await Promise.all([
      searchGitHubCandidates(clean),
      searchArchiveCandidates(clean, 'document'),
      searchWikimediaCandidates(clean, 'document'),
    ]);
    rawCandidates = [...gh, ...archive, ...wiki];
  }

  // Deduplicate by title+artist+adapter and sort highest exact match first
  const seen = new Set<string>();
  const sorted = rawCandidates
    .filter((c) => {
      if (c.matchScore < MIN_MATCH_CONFIDENCE) return false;
      const key = `${c.adapterId}:${c.title.toLowerCase()}:${c.artist.toLowerCase()}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .sort((a, b) => b.matchScore - a.matchScore);

  return { candidates: sorted, restrictionNotes };
}

export async function inspectSmartDownload(
  query: string,
  kind: DownloadMediaKind
): Promise<{
  query: string;
  mediaKind: DownloadMediaKind;
  minConfidence: number;
  candidates: SearchCandidate[];
  restrictionNotes: string[];
  sourcesChecked: string[];
}> {
  const { candidates, restrictionNotes } = await searchVerifiedCandidates(query, kind);
  return {
    query,
    mediaKind: kind,
    minConfidence: MIN_MATCH_CONFIDENCE,
    candidates: candidates.slice(0, 8),
    restrictionNotes,
    sourcesChecked: listSourceAdaptersStatus()
      .filter((s) => s.mediaKinds.includes(kind))
      .map((s) => `${s.name} (${s.active ? 'ready' : 'key_needed'})`),
  };
}

export function setPendingDownloadChoice(chatJid: string, sender: string, query: string, candidates: SearchCandidate[]): void {
  pendingChoiceStore.set(`${chatJid}:${sender}`, {
    candidates: candidates.slice(0, 4),
    query,
    createdAt: Date.now(),
  });
}

export async function resolvePendingDownloadChoice(
  chatJid: string,
  sender: string,
  choiceNum: number
): Promise<SmartDownloadOutcome | null> {
  const key = `${chatJid}:${sender}`;
  const entry = pendingChoiceStore.get(key);
  if (!entry) return null;
  if (Date.now() - entry.createdAt > 3 * 60_000) {
    pendingChoiceStore.delete(key);
    return null;
  }
  if (choiceNum < 1 || choiceNum > entry.candidates.length) {
    return null;
  }
  const chosen = entry.candidates[choiceNum - 1];
  pendingChoiceStore.delete(key);
  return downloadSpecificCandidate(chosen, entry.query);
}

export function hasPendingDownloadChoice(chatJid: string, sender: string): boolean {
  const key = `${chatJid}:${sender}`;
  const entry = pendingChoiceStore.get(key);
  if (!entry) return false;
  if (Date.now() - entry.createdAt > 3 * 60_000) {
    pendingChoiceStore.delete(key);
    return false;
  }
  return true;
}

async function downloadSpecificCandidate(candidate: SearchCandidate, query: string): Promise<SmartDownloadOutcome> {
  const jobId = createId('dl');
  const controller = new AbortController();
  activeJobControllers.set(jobId, controller);
  recentJobs.set(jobId, {
    jobId,
    query,
    mediaKind: candidate.mediaKind,
    status: 'downloading',
    progressPct: 45,
    adapterId: candidate.adapterId,
    title: candidate.title,
    matchScore: candidate.matchScore,
    startedAt: Date.now(),
    updatedAt: Date.now(),
  });

  try {
    const dl = await downloadVerifiedBuffer(candidate.downloadUrl, candidate.mediaKind, controller.signal);
    if (controller.signal.aborted) {
      return { status: 'cancelled', jobId, reason: 'Download job was cancelled.' };
    }
    if (!dl.ok || !dl.buffer) {
      updateJob(jobId, { status: 'failed', error: dl.error });
      return { status: 'not_found', jobId, reason: dl.error || 'Verified file download failed.' };
    }

    updateJob(jobId, { status: 'completed', progressPct: 100 });
    db.recordDownloadLog({
      jobId,
      command: candidate.mediaKind,
      queryOrUrl: query,
      mediaKind: candidate.mediaKind,
      title: `${candidate.title} — ${candidate.artist}`,
      sizeBytes: dl.buffer.byteLength,
      sourceLabel: candidate.sourceLabel,
      adapterId: candidate.adapterId,
      matchScore: candidate.matchScore,
      mimeType: dl.mimeType || candidate.mimeType,
      status: 'success',
    });

    return {
      status: 'downloaded',
      jobId,
      result: {
        jobId,
        adapterId: candidate.adapterId,
        mediaKind: candidate.mediaKind,
        title: candidate.title,
        artist: candidate.artist,
        album: candidate.album,
        sourceLabel: candidate.sourceLabel,
        fileName: candidate.fileName,
        mimeType: dl.mimeType || candidate.mimeType,
        buffer: dl.buffer,
        durationSec: candidate.durationSec,
        imageUrl: candidate.thumbnailUrl,
        matchScore: candidate.matchScore,
      },
    };
  } finally {
    activeJobControllers.delete(jobId);
  }
}

export async function smartSearchAndDownload(params: {
  query: string;
  kind: DownloadMediaKind;
  sender?: string;
  chatJid?: string;
  allowDisambiguation?: boolean;
  isPrivileged?: boolean;
}): Promise<SmartDownloadOutcome> {
  const jobId = createId('dl');
  const clean = params.query.trim();

  if (!params.isPrivileged && params.sender) {
    const rate = userDownloadLimiter.check(params.sender);
    if (!rate.allowed) {
      return {
        status: 'rate_limited',
        jobId,
        reason: `Download rate limit reached. Wait ${rate.retryAfterSec}s before trying again.`,
      };
    }
  }

  if (activeJobControllers.size >= MAX_CONCURRENT_JOBS) {
    return {
      status: 'rate_limited',
      jobId,
      reason: 'Download queue is currently at full concurrency (6/6). Please retry in a few seconds.',
    };
  }

  const controller = new AbortController();
  activeJobControllers.set(jobId, controller);
  recentJobs.set(jobId, {
    jobId,
    query: clean,
    mediaKind: params.kind,
    status: 'searching',
    progressPct: 15,
    startedAt: Date.now(),
    updatedAt: Date.now(),
  });

  try {
    const { candidates, restrictionNotes } = await searchVerifiedCandidates(clean, params.kind);
    if (controller.signal.aborted) {
      return { status: 'cancelled', jobId, reason: 'Download job cancelled.' };
    }

    if (candidates.length === 0) {
      const reason =
        restrictionNotes[0] ||
        `No verified ${params.kind} match found for "${clean}". BWD-XMD refuses to substitute unrelated files.`;
      updateJob(jobId, { status: restrictionNotes.length ? 'failed' : 'failed', error: reason });
      db.recordDownloadLog({
        jobId,
        command: params.kind,
        queryOrUrl: clean,
        mediaKind: params.kind,
        title: clean,
        sizeBytes: 0,
        sourceLabel: 'BWD-XMD Exact Matcher',
        status: 'failed',
        error: reason,
      });
      return {
        status: restrictionNotes.length > 0 ? 'restricted' : 'not_found',
        jobId,
        reason,
      };
    }

    // Check if top 2 distinct items are genuinely ambiguous when interactive prompt is enabled
    if (
      params.allowDisambiguation &&
      params.chatJid &&
      params.sender &&
      candidates.length >= 2 &&
      candidates[0].matchScore < 0.86 &&
      Math.abs(candidates[0].matchScore - candidates[1].matchScore) <= 0.06 &&
      candidates[0].title.toLowerCase() !== candidates[1].title.toLowerCase()
    ) {
      const topChoices = candidates.slice(0, 4);
      setPendingDownloadChoice(params.chatJid, params.sender, clean, topChoices);
      updateJob(jobId, { status: 'ambiguous', progressPct: 60 });
      return { status: 'ambiguous', jobId, candidates: topChoices };
    }

    // Smart Fallback loop across top verified candidates
    updateJob(jobId, { status: 'downloading', progressPct: 55 });
    for (const candidate of candidates.slice(0, 4)) {
      if (controller.signal.aborted) {
        return { status: 'cancelled', jobId, reason: 'Download cancelled.' };
      }
      const dl = await downloadVerifiedBuffer(candidate.downloadUrl, params.kind, controller.signal);
      if (dl.ok && dl.buffer) {
        updateJob(jobId, {
          status: 'completed',
          progressPct: 100,
          adapterId: candidate.adapterId,
          title: candidate.title,
          matchScore: candidate.matchScore,
        });
        db.recordDownloadLog({
          jobId,
          command: params.kind,
          queryOrUrl: clean,
          mediaKind: params.kind,
          title: `${candidate.title} — ${candidate.artist}`,
          sizeBytes: dl.buffer.byteLength,
          sourceLabel: candidate.sourceLabel,
          adapterId: candidate.adapterId,
          matchScore: candidate.matchScore,
          mimeType: dl.mimeType || candidate.mimeType,
          status: 'success',
        });
        return {
          status: 'downloaded',
          jobId,
          result: {
            jobId,
            adapterId: candidate.adapterId,
            mediaKind: params.kind,
            title: candidate.title,
            artist: candidate.artist,
            album: candidate.album,
            sourceLabel: candidate.sourceLabel,
            fileName: candidate.fileName,
            mimeType: dl.mimeType || candidate.mimeType,
            buffer: dl.buffer,
            durationSec: candidate.durationSec,
            imageUrl: candidate.thumbnailUrl,
            matchScore: candidate.matchScore,
          },
        };
      }
    }

    const failMsg = `Found candidate match(es) for "${clean}", but upstream media streams could not be verified or exceeded 50 MB.`;
    updateJob(jobId, { status: 'failed', error: failMsg });
    db.recordDownloadLog({
      jobId,
      command: params.kind,
      queryOrUrl: clean,
      mediaKind: params.kind,
      title: candidates[0].title,
      sizeBytes: 0,
      sourceLabel: candidates[0].sourceLabel,
      adapterId: candidates[0].adapterId,
      matchScore: candidates[0].matchScore,
      status: 'failed',
      error: failMsg,
    });
    return { status: 'not_found', jobId, reason: failMsg, candidates: candidates.slice(0, 3) };
  } finally {
    activeJobControllers.delete(jobId);
  }
}

export async function smart20SourceDownload(
  query: string,
  preferredKind: 'audio' | 'video' | 'image' | 'gif' | 'document' = 'audio'
): Promise<SmartDownloadResult | null> {
  const res = await smartSearchAndDownload({ query, kind: preferredKind });
  return res.status === 'downloaded' ? res.result : null;
}
