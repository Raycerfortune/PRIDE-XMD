import { fetchWithTimeout } from './utilities.js';

export const MAX_MEDIA_BYTES = 50 * 1024 * 1024; // 50 MB cap for full audio & video

export function isSafePublicHttpUrl(raw: string): boolean {
  try {
    const u = new URL(raw);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return false;
    const host = u.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '0.0.0.0' ||
      host === '::1' ||
      host.endsWith('.local') ||
      /^10\./.test(host) ||
      /^192\.168\./.test(host) ||
      /^169\.254\./.test(host) ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host)
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export function sanitizeMediaFilename(name: string, ext: string): string {
  const clean = name
    .replace(/[^a-zA-Z0-9._-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 72);
  return `${clean || 'bwd_xmd_media'}.${ext.replace(/^\./, '')}`;
}

export function formatDurationSec(sec?: number): string {
  if (!sec || !Number.isFinite(sec) || sec <= 0) return 'Unknown';
  const total = Math.round(sec);
  const mins = Math.floor(total / 60);
  const rem = total % 60;
  return `${mins}:${String(rem).padStart(2, '0')}`;
}

export async function downloadMediaBuffer(
  url: string,
  timeoutMs = 25_000
): Promise<{ ok: boolean; buffer?: Buffer; contentType?: string; error?: string }> {
  if (!isSafePublicHttpUrl(url)) {
    return { ok: false, error: 'Blocked unsafe or private network URL.' };
  }
  try {
    const res = await fetchWithTimeout(url, timeoutMs);
    if (!res.ok) {
      return { ok: false, error: `Upstream returned HTTP ${res.status}.` };
    }
    if (res.url && !isSafePublicHttpUrl(res.url)) {
      return { ok: false, error: 'Blocked unsafe redirect target.' };
    }
    const contentLen = Number(res.headers.get('content-length') || '0');
    if (contentLen > MAX_MEDIA_BYTES) {
      return {
        ok: false,
        error: `Media file exceeds the 50 MB limit (${Math.round(contentLen / 1024 / 1024)} MB).`,
      };
    }
    const arr = await res.arrayBuffer();
    if (arr.byteLength > MAX_MEDIA_BYTES) {
      return { ok: false, error: 'Downloaded media exceeded the 50 MB limit.' };
    }
    if (arr.byteLength < 512) {
      return { ok: false, error: 'Downloaded media stream was empty.' };
    }
    const buffer = Buffer.from(arr);
    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    const headStr = buffer.subarray(0, 160).toString('utf8').trimStart().toLowerCase();
    if (
      contentType.includes('text/html') ||
      headStr.startsWith('<!doctype html') ||
      headStr.startsWith('<html')
    ) {
      return { ok: false, error: 'Upstream returned HTML instead of a media binary.' };
    }
    return { ok: true, buffer, contentType };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Download timed out or failed.' };
  }
}

export interface DownloadedAudioResult {
  title: string;
  artist: string;
  album: string;
  genre: string;
  durationSec?: number;
  sourceLabel: string;
  fileName: string;
  imageUrl?: string;
  previewUrl?: string;
  audioBuffer?: Buffer;
  audioMime?: string;
}

export interface DownloadedVideoResult {
  title: string;
  artist: string;
  durationSec?: number;
  sourceLabel: string;
  fileName: string;
  imageUrl?: string;
  previewUrl?: string;
  videoBuffer?: Buffer;
  videoMime?: string;
}

const MATCH_STOP_WORDS = new Set([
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
  'full',
  'mp3',
  'mp4',
  'download',
  'hd',
  'hq',
]);

function queryTokenOverlap(text: string, query: string): number {
  const words = query
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 2 && !MATCH_STOP_WORDS.has(w));
  if (words.length === 0) return 0;
  const hay = text.toLowerCase();
  const hits = words.filter((w) => hay.includes(w)).length;
  return hits / words.length;
}

async function tryAudiusFullAudio(query: string): Promise<DownloadedAudioResult | null> {
  try {
    const res = await fetchWithTimeout(
      `https://discoveryprovider.audius.co/v1/tracks/search?query=${encodeURIComponent(query)}&app_name=BWD_XMD`,
      7000
    );
    if (!res.ok) return null;
    const json = (await res.json()) as { data?: Array<Record<string, any>> };
    const tracks = (json.data || []).filter((t) => t.id && t.is_streamable !== false);
    if (tracks.length === 0) return null;

    const scored = tracks
      .map((t) => {
        const title = String(t.title || '');
        const artist = String(t.user?.name || '');
        const duration = Number(t.duration || 0);
        const overlap = queryTokenOverlap(`${title} ${artist}`, query);
        const durationBonus = duration >= 60 ? 2 : duration >= 45 ? 1 : 0;
        const score = overlap * 5 + durationBonus + Math.min(1, Number(t.play_count || 0) / 50000);
        return { track: t, overlap, score };
      })
      .filter((x) => x.overlap >= 0.55)
      .sort((a, b) => b.score - a.score);

    for (const candidate of scored.slice(0, 3)) {
      const t = candidate.track;
      const streamUrl = `https://discoveryprovider.audius.co/v1/tracks/${encodeURIComponent(String(t.id))}/stream?app_name=BWD_XMD`;
      const dl = await downloadMediaBuffer(streamUrl, 25_000);
      if (dl.ok && dl.buffer && dl.buffer.byteLength >= 8192) {
        const title = String(t.title || query);
        const artist = String(t.user?.name || 'Artist');
        const artworkObj = t.artwork && typeof t.artwork === 'object' ? (t.artwork as Record<string, string>) : {};
        return {
          title,
          artist,
          album: String(t.mood || 'Audius Full Release'),
          genre: String(t.genre || 'Music'),
          durationSec: Number(t.duration || 0) || undefined,
          sourceLabel: 'Full Audio Stream (Audius)',
          fileName: sanitizeMediaFilename(`${artist}_${title}`, 'mp3'),
          imageUrl: artworkObj['480x480'] || artworkObj['150x150'],
          audioBuffer: dl.buffer,
          audioMime: dl.contentType?.includes('mp4') ? 'audio/mp4' : 'audio/mpeg',
        };
      }
    }
    return null;
  } catch {
    return null;
  }
}

async function tryArchiveFullAudio(query: string): Promise<DownloadedAudioResult | null> {
  try {
    const qStr = `mediatype:audio AND (${query})`;
    const res = await fetchWithTimeout(
      `https://archive.org/advancedsearch.php?q=${encodeURIComponent(qStr)}&fl[]=identifier,title,creator&rows=5&output=json`,
      7000
    );
    if (!res.ok) return null;
    const json = (await res.json()) as {
      response?: { docs?: Array<{ identifier?: string; title?: string; creator?: string }> };
    };
    const docs = json.response?.docs || [];
    for (const doc of docs) {
      if (!doc.identifier) continue;
      const title = String(doc.title || doc.identifier);
      const artist = String(doc.creator || 'Internet Archive');
      if (queryTokenOverlap(`${title} ${artist}`, query) < 0.55) continue;

      const metaRes = await fetchWithTimeout(
        `https://archive.org/metadata/${encodeURIComponent(doc.identifier)}/files`,
        7000
      );
      if (!metaRes.ok) continue;
      const meta = (await metaRes.json()) as {
        result?: Array<{ name?: string; size?: string | number; length?: string }>;
      };
      const audioFile = (meta.result || []).find((f) => {
        const name = String(f.name || '');
        const size = Number(f.size || 0);
        return /\.(mp3|m4a|ogg)$/i.test(name) && size > 30_000 && size < 45 * 1024 * 1024;
      });
      if (!audioFile?.name) continue;
      const fileUrl = `https://archive.org/download/${encodeURIComponent(doc.identifier)}/${encodeURIComponent(audioFile.name)}`;
      const dl = await downloadMediaBuffer(fileUrl, 28_000);
      if (dl.ok && dl.buffer) {
        const ext = audioFile.name.split('.').pop()?.toLowerCase() || 'mp3';
        return {
          title,
          artist,
          album: 'Archive Open Audio',
          genre: 'Full Audio',
          durationSec: audioFile.length ? Number(audioFile.length) || undefined : undefined,
          sourceLabel: 'Full Audio (Archive.org)',
          fileName: sanitizeMediaFilename(`${artist}_${title}`, ext),
          audioBuffer: dl.buffer,
          audioMime: ext === 'm4a' ? 'audio/mp4' : ext === 'ogg' ? 'audio/ogg' : 'audio/mpeg',
        };
      }
    }
    return null;
  } catch {
    return null;
  }
}

async function tryItunesAudio(query: string): Promise<DownloadedAudioResult | null> {
  try {
    const res = await fetchWithTimeout(
      `https://itunes.apple.com/search?term=${encodeURIComponent(query)}&entity=song&limit=3`,
      6000
    );
    if (!res.ok) return null;
    const json = (await res.json()) as { results?: Array<Record<string, any>> };
    const item = (json.results || []).find(
      (r) => queryTokenOverlap(`${r.trackName || ''} ${r.artistName || ''} ${r.collectionName || ''}`, query) >= 0.55
    );
    if (!item) return null;

    let audioBuffer: Buffer | undefined;
    let audioMime: string | undefined;
    if (item.previewUrl && isSafePublicHttpUrl(item.previewUrl)) {
      const dl = await downloadMediaBuffer(item.previewUrl, 15_000);
      if (dl.ok && dl.buffer) {
        audioBuffer = dl.buffer;
        audioMime = dl.contentType?.includes('mpeg') ? 'audio/mpeg' : 'audio/mp4';
      }
    }
    const title = String(item.trackName || query);
    const artist = String(item.artistName || 'Artist');
    return {
      title,
      artist,
      album: String(item.collectionName || 'Single'),
      genre: String(item.primaryGenreName || 'Music'),
      durationSec: item.trackTimeMillis ? Math.round(Number(item.trackTimeMillis) / 1000) : undefined,
      sourceLabel: 'iTunes Audio Stream',
      fileName: sanitizeMediaFilename(`${artist}_${title}`, audioMime === 'audio/mpeg' ? 'mp3' : 'm4a'),
      imageUrl: typeof item.artworkUrl100 === 'string' ? item.artworkUrl100.replace('100x100', '600x600') : undefined,
      previewUrl: item.previewUrl,
      audioBuffer,
      audioMime,
    };
  } catch {
    return null;
  }
}

export async function searchAndDownloadFullAudio(query: string): Promise<DownloadedAudioResult | null> {
  const audius = await tryAudiusFullAudio(query);
  if (audius?.audioBuffer) return audius;

  const archive = await tryArchiveFullAudio(query);
  if (archive?.audioBuffer) return archive;

  return tryItunesAudio(query);
}

async function tryArchiveFullVideo(query: string): Promise<DownloadedVideoResult | null> {
  try {
    const qStr = `mediatype:movies AND (${query}) AND format:MPEG4`;
    const res = await fetchWithTimeout(
      `https://archive.org/advancedsearch.php?q=${encodeURIComponent(qStr)}&fl[]=identifier,title,creator&rows=5&output=json`,
      8000
    );
    if (!res.ok) return null;
    const json = (await res.json()) as {
      response?: { docs?: Array<{ identifier?: string; title?: string; creator?: string }> };
    };
    const docs = json.response?.docs || [];
    for (const doc of docs) {
      if (!doc.identifier) continue;
      const title = String(doc.title || doc.identifier);
      const artist = String(doc.creator || 'Archive.org');
      if (queryTokenOverlap(`${title} ${artist}`, query) < 0.55) {
        continue;
      }
      const metaRes = await fetchWithTimeout(
        `https://archive.org/metadata/${encodeURIComponent(doc.identifier)}/files`,
        7000
      );
      if (!metaRes.ok) continue;
      const meta = (await metaRes.json()) as {
        result?: Array<{ name?: string; size?: string | number; length?: string }>;
      };
      const mp4Files = (meta.result || [])
        .filter((f) => {
          const name = String(f.name || '');
          const size = Number(f.size || 0);
          return /\.mp4$/i.test(name) && size > 60_000 && size <= 48 * 1024 * 1024;
        })
        .sort((a, b) => Number(a.size || 0) - Number(b.size || 0));

      const chosen = mp4Files.find((f) => Number(f.size || 0) >= 400_000) || mp4Files[0];
      if (!chosen?.name) continue;
      const fileUrl = `https://archive.org/download/${encodeURIComponent(doc.identifier)}/${encodeURIComponent(chosen.name)}`;
      const dl = await downloadMediaBuffer(fileUrl, 30_000);
      if (dl.ok && dl.buffer) {
        return {
          title,
          artist,
          durationSec: chosen.length ? Number(chosen.length) || undefined : undefined,
          sourceLabel: 'Full MP4 Video (Archive.org)',
          fileName: sanitizeMediaFilename(title, 'mp4'),
          imageUrl: `https://archive.org/services/img/${encodeURIComponent(doc.identifier)}`,
          videoBuffer: dl.buffer,
          videoMime: 'video/mp4',
        };
      }
    }
    return null;
  } catch {
    return null;
  }
}

async function tryItunesMusicVideo(query: string): Promise<DownloadedVideoResult | null> {
  try {
    const res = await fetchWithTimeout(
      `https://itunes.apple.com/search?term=${encodeURIComponent(query)}&entity=musicVideo&limit=3`,
      6000
    );
    if (!res.ok) return null;
    const json = (await res.json()) as { results?: Array<Record<string, any>> };
    const item = (json.results || []).find(
      (r) => queryTokenOverlap(`${r.trackName || ''} ${r.artistName || ''}`, query) >= 0.55
    );
    if (!item) return null;

    let videoBuffer: Buffer | undefined;
    if (item.previewUrl && isSafePublicHttpUrl(item.previewUrl)) {
      const dl = await downloadMediaBuffer(item.previewUrl, 20_000);
      if (dl.ok && dl.buffer) {
        videoBuffer = dl.buffer;
      }
    }
    const title = String(item.trackName || query);
    const artist = String(item.artistName || 'Artist');
    return {
      title,
      artist,
      durationSec: item.trackTimeMillis ? Math.round(Number(item.trackTimeMillis) / 1000) : undefined,
      sourceLabel: 'Music Video MP4',
      fileName: sanitizeMediaFilename(`${artist}_${title}`, 'mp4'),
      imageUrl: typeof item.artworkUrl100 === 'string' ? item.artworkUrl100.replace('100x100', '600x600') : undefined,
      previewUrl: item.previewUrl,
      videoBuffer,
      videoMime: videoBuffer ? 'video/mp4' : undefined,
    };
  } catch {
    return null;
  }
}

export async function searchAndDownloadFullVideo(query: string): Promise<DownloadedVideoResult | null> {
  const strongArchive = await tryArchiveFullVideo(query);
  if (strongArchive?.videoBuffer) return strongArchive;

  const mv = await tryItunesMusicVideo(query);
  if (mv?.videoBuffer) return mv;

  return null;
}
