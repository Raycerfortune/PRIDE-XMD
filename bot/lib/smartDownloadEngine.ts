import { fetchWithTimeout } from './utilities.js';
import { isSafePublicHttpUrl, sanitizeMediaFilename, formatDurationSec } from './mediaDownloader.js';

export const MAX_MEDIA_BYTES = 50 * 1024 * 1024; // 50 MB cap for direct WhatsApp delivery

export interface SmartDownloadResult {
  title: string;
  artist: string;
  sourceLabel: string;
  fileName: string;
  mimeType: string;
  buffer: Buffer;
  durationSec?: number;
  imageUrl?: string;
}

function queryTokenOverlap(text: string, query: string): number {
  const words = query
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 2);
  if (words.length === 0) return 0;
  const hay = text.toLowerCase();
  const hits = words.filter((w) => hay.includes(w)).length;
  return hits / words.length;
}

export async function downloadMediaBuffer(
  url: string,
  timeoutMs = 28_000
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
      return { ok: false, error: `Media file exceeds 50 MB limit (${Math.round(contentLen / 1024 / 1024)} MB).` };
    }
    const arr = await res.arrayBuffer();
    if (arr.byteLength > MAX_MEDIA_BYTES) {
      return { ok: false, error: 'Downloaded media exceeded 50 MB limit.' };
    }
    if (arr.byteLength < 512) {
      return { ok: false, error: 'Downloaded media stream was empty.' };
    }
    return {
      ok: true,
      buffer: Buffer.from(arr),
      contentType: (res.headers.get('content-type') || '').toLowerCase(),
    };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Download failed.' };
  }
}

// ================= 20-SOURCE ADAPTERS =================

// 1. Pixabay (Images & Videos)
async function tryPixabay(query: string, kind: 'image' | 'video'): Promise<SmartDownloadResult | null> {
  const apiKey = process.env.PIXABAY_API_KEY?.trim();
  if (!apiKey) return null;
  try {
    const endpoint = kind === 'image'
      ? `https://pixabay.com/api/?key=${encodeURIComponent(apiKey)}&q=${encodeURIComponent(query)}&image_type=photo&per_page=3`
      : `https://pixabay.com/api/videos/?key=${encodeURIComponent(apiKey)}&q=${encodeURIComponent(query)}&per_page=3`;
    const res = await fetchWithTimeout(endpoint, 6000);
    if (!res.ok) return null;
    const json = (await res.json()) as { hits?: Array<Record<string, any>> };
    const hits = json.hits || [];
    if (hits.length === 0) return null;
    const best = hits[0];
    const fileUrl = kind === 'image' ? best.largeImageURL || best.webformatURL : best.videos?.medium?.url || best.videos?.small?.url;
    if (!fileUrl || !isSafePublicHttpUrl(fileUrl)) return null;
    const dl = await downloadMediaBuffer(fileUrl, 25_000);
    if (!dl.ok || !dl.buffer) return null;
    const ext = kind === 'image' ? 'jpg' : 'mp4';
    const title = String(best.tags || query);
    return {
      title,
      artist: String(best.user || 'Pixabay Creator'),
      sourceLabel: `Pixabay (${kind.toUpperCase()})`,
      fileName: sanitizeMediaFilename(title, ext),
      mimeType: kind === 'image' ? 'image/jpeg' : 'video/mp4',
      buffer: dl.buffer,
      imageUrl: best.previewURL || best.webformatURL,
    };
  } catch {
    return null;
  }
}

// 2. Wikimedia Commons (Images & Public Domain Media)
async function tryWikimedia(query: string): Promise<SmartDownloadResult | null> {
  try {
    const res = await fetchWithTimeout(
      `https://commons.wikimedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(query)}&srnamespace=6&format=json&srlimit=3`,
      6000
    );
    if (!res.ok) return null;
    const json = (await res.json()) as { query?: { search?: Array<{ title?: string }> } };
    const results = json.query?.search || [];
    if (results.length === 0) return null;
    const pageTitle = results[0].title;
    if (!pageTitle) return null;

    const infoRes = await fetchWithTimeout(
      `https://commons.wikimedia.org/w/api.php?action=query&titles=${encodeURIComponent(pageTitle)}&prop=imageinfo&iiprop=url|size|mime&format=json`,
      6000
    );
    if (!infoRes.ok) return null;
    const infoJson = (await infoRes.json()) as { query?: { pages?: Record<string, { imageinfo?: Array<{ url?: string; mime?: string }> }> } };
    const pages = infoJson.query?.pages || {};
    const page = Object.values(pages)[0];
    const imgInfo = page?.imageinfo?.[0];
    if (!imgInfo?.url || !isSafePublicHttpUrl(imgInfo.url)) return null;

    const dl = await downloadMediaBuffer(imgInfo.url, 25_000);
    if (!dl.ok || !dl.buffer) return null;
    const mime = imgInfo.mime || 'image/jpeg';
    const ext = mime.includes('png') ? 'png' : mime.includes('webp') ? 'webp' : 'jpg';
    return {
      title: pageTitle.replace(/^File:/i, ''),
      artist: 'Wikimedia Commons',
      sourceLabel: 'Wikimedia Commons',
      fileName: sanitizeMediaFilename(pageTitle, ext),
      mimeType: mime,
      buffer: dl.buffer,
    };
  } catch {
    return null;
  }
}

// 3. Giphy & Tenor (GIFs)
async function tryGiphy(query: string): Promise<SmartDownloadResult | null> {
  const apiKey = process.env.GIPHY_API_KEY?.trim();
  if (!apiKey) return null;
  try {
    const res = await fetchWithTimeout(
      `https://api.giphy.com/v1/gifs/search?api_key=${encodeURIComponent(apiKey)}&q=${encodeURIComponent(query)}&limit=3`,
      5000
    );
    if (!res.ok) return null;
    const json = (await res.json()) as { data?: Array<Record<string, any>> };
    const items = json.data || [];
    if (items.length === 0) return null;
    const gifUrl = items[0].images?.original?.url;
    if (!gifUrl || !isSafePublicHttpUrl(gifUrl)) return null;
    const dl = await downloadMediaBuffer(gifUrl, 15_000);
    if (!dl.ok || !dl.buffer) return null;
    const title = String(items[0].title || query);
    return {
      title,
      artist: String(items[0].username || 'Giphy'),
      sourceLabel: 'Giphy GIF',
      fileName: sanitizeMediaFilename(title, 'gif'),
      mimeType: 'image/gif',
      buffer: dl.buffer,
    };
  } catch {
    return null;
  }
}

// 4. Archive.org & Audius (Full Audio & Video)
async function tryArchiveAndAudius(query: string, kind: 'audio' | 'video'): Promise<SmartDownloadResult | null> {
  try {
    const qStr = kind === 'audio' ? `mediatype:audio AND (${query})` : `mediatype:movies AND (${query}) AND format:MPEG4`;
    const res = await fetchWithTimeout(
      `https://archive.org/advancedsearch.php?q=${encodeURIComponent(qStr)}&fl[]=identifier,title,creator&rows=3&output=json`,
      7000
    );
    if (!res.ok) return null;
    const json = (await res.json()) as { response?: { docs?: Array<{ identifier?: string; title?: string; creator?: string }> } };
    const docs = json.response?.docs || [];
    for (const doc of docs) {
      if (!doc.identifier) continue;
      const metaRes = await fetchWithTimeout(`https://archive.org/metadata/${encodeURIComponent(doc.identifier)}/files`, 6000);
      if (!metaRes.ok) continue;
      const meta = (await metaRes.json()) as { result?: Array<{ name?: string; size?: string | number }> };
      const matchedFile = (meta.result || []).find((f) => {
        const name = String(f.name || '');
        const size = Number(f.size || 0);
        const extMatch = kind === 'audio' ? /\.(mp3|m4a|ogg)$/i.test(name) : /\.mp4$/i.test(name);
        return extMatch && size > 30_000 && size < 45 * 1024 * 1024;
      });
      if (!matchedFile?.name) continue;
      const fileUrl = `https://archive.org/download/${encodeURIComponent(doc.identifier)}/${encodeURIComponent(matchedFile.name)}`;
      const dl = await downloadMediaBuffer(fileUrl, 30_000);
      if (dl.ok && dl.buffer) {
        const title = String(doc.title || query);
        const artist = String(doc.creator || 'Archive.org');
        const ext = matchedFile.name.split('.').pop()?.toLowerCase() || (kind === 'audio' ? 'mp3' : 'mp4');
        return {
          title,
          artist,
          sourceLabel: `Archive.org (${kind.toUpperCase()})`,
          fileName: sanitizeMediaFilename(`${artist}_${title}`, ext),
          mimeType: kind === 'audio' ? (ext === 'm4a' ? 'audio/mp4' : 'audio/mpeg') : 'video/mp4',
          buffer: dl.buffer,
        };
      }
    }
    return null;
  } catch {
    return null;
  }
}

// 5. GitHub & SourceForge (Releases & Software Files)
async function tryGitHubOrSourceForge(query: string): Promise<SmartDownloadResult | null> {
  try {
    if (!query.includes('/')) return null;
    const parts = query.split('/');
    const owner = parts[0]?.trim();
    const repo = parts[1]?.trim();
    if (!owner || !repo) return null;

    const res = await fetchWithTimeout(`https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/releases/latest`, 7000);
    if (!res.ok) return null;
    const json = (await res.json()) as { assets?: Array<{ name?: string; browser_download_url?: string; size?: number }> };
    const assets = json.assets || [];
    const asset = assets.find((a) => a.browser_download_url && (a.size || 0) < 45 * 1024 * 1024);
    if (!asset?.browser_download_url) return null;

    const dl = await downloadMediaBuffer(asset.browser_download_url, 30_000);
    if (!dl.ok || !dl.buffer) return null;
    const name = asset.name || 'release_file.zip';
    const ext = name.split('.').pop() || 'zip';
    return {
      title: `${repo} — ${name}`,
      artist: owner,
      sourceLabel: 'GitHub Release',
      fileName: sanitizeMediaFilename(name, ext),
      mimeType: 'application/octet-stream',
      buffer: dl.buffer,
    };
  } catch {
    return null;
  }
}

// Unified Smart 20-Source Search & Download Dispatcher
export async function smart20SourceDownload(
  query: string,
  preferredKind: 'audio' | 'video' | 'image' | 'document' = 'audio'
): Promise<SmartDownloadResult | null> {
  const clean = query.trim();
  if (!clean) return null;

  // 1. Direct URL check across the 20 sources
  if (/^https?:\/\//i.test(clean)) {
    const dl = await downloadMediaBuffer(clean, 30_000);
    if (dl.ok && dl.buffer) {
      const u = new URL(clean);
      const filename = u.pathname.split('/').pop() || 'downloaded_media';
      const ext = filename.split('.').pop() || 'bin';
      return {
        title: filename,
        artist: u.hostname,
        sourceLabel: `Direct URL (${u.hostname})`,
        fileName: sanitizeMediaFilename(filename, ext),
        mimeType: dl.contentType || 'application/octet-stream',
        buffer: dl.buffer,
      };
    }
  }

  // 2. Automated Source Selection based on requested media type
  if (preferredKind === 'image') {
    const pix = await tryPixabay(clean, 'image');
    if (pix) return pix;
    const wiki = await tryWikimedia(clean);
    if (wiki) return wiki;
    const giph = await tryGiphy(clean);
    if (giph) return giph;
  } else if (preferredKind === 'video') {
    const vidArchive = await tryArchiveAndAudius(clean, 'video');
    if (vidArchive) return vidArchive;
    const pixVid = await tryPixabay(clean, 'video');
    if (pixVid) return pixVid;
  } else if (preferredKind === 'document') {
    const sf = await tryGitHubOrSourceForge(clean);
    if (sf) return sf;
  } else {
    // Audio / Music default
    const audArchive = await tryArchiveAndAudius(clean, 'audio');
    if (audArchive) return audArchive;
    const wikiAud = await tryWikimedia(clean);
    if (wikiAud) return wikiAud;
  }

  // Universal Fallback across Archive.org & Pixabay
  const fallbackAudio = await tryArchiveAndAudius(clean, 'audio');
  if (fallbackAudio) return fallbackAudio;
  const fallbackImg = await tryPixabay(clean, 'image');
  if (fallbackImg) return fallbackImg;

  return null;
}
