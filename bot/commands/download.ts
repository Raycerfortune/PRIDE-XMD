import {
  downloadMediaBuffer,
  formatDurationSec,
  isSafePublicHttpUrl,
  sanitizeMediaFilename,
} from '../lib/mediaDownloader.js';
import {
  smartSearchAndDownload,
  verifyMagicBytes,
  type DownloadMediaKind,
  type SmartDownloadOutcome,
} from '../lib/smartDownloadEngine.js';
import { fetchWithTimeout } from '../lib/utilities.js';
import type { BotCommand, CommandContext, CommandResponse } from '../types.js';

function inferRequestedKind(query: string, fallback: DownloadMediaKind): DownloadMediaKind {
  const q = query.toLowerCase();
  if (/\.gif\b|\bgif\b|giphy\.com|tenor\.com/.test(q)) return 'gif';
  if (/\b(video|mp4|clip|footage|trailer)\b|pexels\.com\/video|coverr\.co|videvo\.net|mixkit\.co/.test(q)) {
    return 'video';
  }
  if (/\b(image|photo|wallpaper|picture|jpg|png)\b|unsplash\.com/.test(q)) return 'image';
  if (/\.(pdf|zip|apk|tar\.gz|epub)\b|github\.com|sourceforge\.net/.test(q)) return 'document';
  return fallback;
}

function formatSmartOutcome(
  ctx: CommandContext,
  outcome: SmartDownloadOutcome,
  heading: string
): CommandResponse {
  if (outcome.status === 'ambiguous') {
    return {
      text: [
        `◈ *MULTIPLE EXACT CANDIDATES FOUND — SELECT 1–${outcome.candidates.length}*`,
        ...outcome.candidates.map(
          (c, i) =>
            `${i + 1}. *${c.title}* — ${c.artist} [${c.sourceLabel} · ${c.fileFormat}${c.durationSec ? ` · ${formatDurationSec(c.durationSec)}` : ''} · ${Math.round(c.matchScore * 100)}% match]`
        ),
        '',
        `Reply with *1*–*${outcome.candidates.length}* in this chat within 3 minutes to download the exact file.`,
      ].join('\n'),
    };
  }

  if (outcome.status !== 'downloaded') {
    return {
      text: [
        `◈ *${heading} — NO VERIFIED MATCH*`,
        `▣ Job ID: ${outcome.jobId}`,
        `◇ Reason: ${outcome.reason}`,
      ].join('\n'),
      isError: true,
    };
  }

  const r = outcome.result;
  const mb = (r.buffer.byteLength / 1024 / 1024).toFixed(2);
  const summaryLines = [
    `◈ *BWD-XMD V4 — ${heading}*`,
    `▣ Title    : ${r.title}`,
    `◇ Creator  : ${r.artist}`,
    r.album ? `◇ Album    : ${r.album}` : '',
    r.durationSec ? `◇ Duration : ${formatDurationSec(r.durationSec)}` : '',
    `◇ Source   : ${r.sourceLabel}`,
    `◇ Match    : ${Math.round(r.matchScore * 100)}% Verified (${r.mimeType} · ${mb} MB)`,
    `◇ Job ID   : ${r.jobId}`,
  ]
    .filter(Boolean)
    .join('\n');

  const metadata = {
    title: `${r.title} — ${r.artist}`,
    fileName: r.fileName,
    durationSec: r.durationSec,
    jobId: r.jobId,
    adapterId: r.adapterId,
    matchScore: r.matchScore,
    mimeType: r.mimeType,
    sourceLabel: r.sourceLabel,
  };

  if (r.mediaKind === 'audio') {
    return {
      text: summaryLines,
      imageUrl: r.imageUrl,
      audioBuffer: r.buffer,
      audioMime: r.mimeType,
      metadata,
    };
  }

  if (r.mediaKind === 'gif') {
    if (r.mimeType === 'video/mp4') {
      return {
        text: summaryLines,
        videoBuffer: r.buffer,
        videoMime: 'video/mp4',
        gifPlayback: true,
        metadata,
      };
    }
    return {
      text: summaryLines,
      documentBuffer: r.buffer,
      documentMime: r.mimeType,
      documentFileName: r.fileName,
      gifPlayback: true,
      metadata,
    };
  }

  if (r.mediaKind === 'video') {
    return {
      text: summaryLines,
      videoBuffer: r.buffer,
      videoMime: r.mimeType,
      metadata,
    };
  }

  if (r.mediaKind === 'image') {
    return {
      text: summaryLines,
      imageDataUrl: `data:${r.mimeType};base64,${r.buffer.toString('base64')}`,
      metadata,
    };
  }

  return {
    text: summaryLines,
    documentBuffer: r.buffer,
    documentMime: r.mimeType,
    documentFileName: r.fileName,
    metadata,
  };
}

export const downloadCommands: BotCommand[] = [
  {
    name: 'youtube',
    aliases: ['yt'],
    category: 'DOWNLOAD',
    description: 'Verify YouTube metadata and resolve an exact open-licensed match.',
    usage: '.youtube <url or search query>',
    async execute(ctx) {
      const query = ctx.rawArgs;
      if (!query) return { text: `Usage: ${ctx.prefix}youtube <youtube-url or title>`, isError: true };
      const outcome = await smartSearchAndDownload({
        query,
        kind: 'video',
        sender: ctx.sender,
        chatJid: ctx.chatJid,
        allowDisambiguation: ctx.source === 'whatsapp',
        isPrivileged: Boolean(ctx.isOwner || ctx.isVerifiedBotAdmin),
      });
      return formatSmartOutcome(ctx, outcome, 'YOUTUBE EXACT RESOLVER');
    },
  },
  {
    name: 'song',
    aliases: ['music'],
    category: 'DOWNLOAD',
    description: 'Search across audio adapters and attach exact verified audio.',
    usage: '.song <song name>',
    async execute(ctx) {
      const q = ctx.rawArgs;
      if (!q) return { text: `Usage: ${ctx.prefix}song <song title or artist>`, isError: true };
      const outcome = await smartSearchAndDownload({
        query: q,
        kind: 'audio',
        sender: ctx.sender,
        chatJid: ctx.chatJid,
        allowDisambiguation: ctx.source === 'whatsapp',
        isPrivileged: Boolean(ctx.isOwner || ctx.isVerifiedBotAdmin),
      });
      return formatSmartOutcome(ctx, outcome, 'FULL AUDIO DELIVERY');
    },
  },
  {
    name: 'play',
    aliases: ['playaudio'],
    category: 'DOWNLOAD',
    description: 'Search and attach verified playable audio track.',
    usage: '.play <song name>',
    async execute(ctx) {
      const q = ctx.rawArgs;
      if (!q) return { text: `Usage: ${ctx.prefix}play <song title or artist>`, isError: true };
      const outcome = await smartSearchAndDownload({
        query: q,
        kind: 'audio',
        sender: ctx.sender,
        chatJid: ctx.chatJid,
        allowDisambiguation: ctx.source === 'whatsapp',
        isPrivileged: Boolean(ctx.isOwner || ctx.isVerifiedBotAdmin),
      });
      return formatSmartOutcome(ctx, outcome, 'NOW PLAYING');
    },
  },
  {
    name: 'video',
    aliases: ['playvideo'],
    category: 'DOWNLOAD',
    description: 'Search across video adapters and attach verified playable MP4 video.',
    usage: '.video <video title>',
    async execute(ctx) {
      const q = ctx.rawArgs;
      if (!q) return { text: `Usage: ${ctx.prefix}video <title>`, isError: true };
      const outcome = await smartSearchAndDownload({
        query: q,
        kind: 'video',
        sender: ctx.sender,
        chatJid: ctx.chatJid,
        allowDisambiguation: ctx.source === 'whatsapp',
        isPrivileged: Boolean(ctx.isOwner || ctx.isVerifiedBotAdmin),
      });
      return formatSmartOutcome(ctx, outcome, 'FULL VIDEO DELIVERY');
    },
  },
  {
    name: 'ytmp3',
    aliases: ['mp3'],
    category: 'DOWNLOAD',
    description: 'Download exact verified MP3 audio from supported URL or song query.',
    usage: '.ytmp3 <song title or audio URL>',
    async execute(ctx) {
      const input = ctx.rawArgs;
      if (!input) {
        return { text: `Usage: ${ctx.prefix}ytmp3 <song title or direct audio URL>`, isError: true };
      }
      const outcome = await smartSearchAndDownload({
        query: input,
        kind: 'audio',
        sender: ctx.sender,
        chatJid: ctx.chatJid,
        allowDisambiguation: ctx.source === 'whatsapp',
        isPrivileged: Boolean(ctx.isOwner || ctx.isVerifiedBotAdmin),
      });
      return formatSmartOutcome(ctx, outcome, 'MP3 AUDIO DELIVERY');
    },
  },
  {
    name: 'ytmp4',
    aliases: ['mp4'],
    category: 'DOWNLOAD',
    description: 'Download exact verified MP4 video from supported URL or query.',
    usage: '.ytmp4 <video title or direct video URL>',
    async execute(ctx) {
      const input = ctx.rawArgs;
      if (!input) {
        return { text: `Usage: ${ctx.prefix}ytmp4 <video title or direct video URL>`, isError: true };
      }
      const outcome = await smartSearchAndDownload({
        query: input,
        kind: 'video',
        sender: ctx.sender,
        chatJid: ctx.chatJid,
        allowDisambiguation: ctx.source === 'whatsapp',
        isPrivileged: Boolean(ctx.isOwner || ctx.isVerifiedBotAdmin),
      });
      return formatSmartOutcome(ctx, outcome, 'MP4 VIDEO DELIVERY');
    },
  },
  {
    name: 'download',
    aliases: ['dl', 'fetchmedia'],
    category: 'DOWNLOAD',
    description: '20-source smart downloader: searches exact media or downloads verified direct URLs.',
    usage: '.download <title, query, or supported URL>',
    async execute(ctx) {
      const input = ctx.rawArgs;
      if (!input) {
        return {
          text: `Usage: ${ctx.prefix}download <title, query, or supported URL>`,
          isError: true,
        };
      }

      const kind = inferRequestedKind(input, 'audio');

      if (/^https?:\/\//i.test(input)) {
        if (!isSafePublicHttpUrl(input)) {
          return { text: 'Blocked unsafe or private network URL.', isError: true };
        }
        // Try 20-source adapters first for GitHub / SourceForge / Archive / Wikimedia / YouTube / SoundCloud etc.
        const smartRes = await smartSearchAndDownload({
          query: input,
          kind,
          sender: ctx.sender,
          chatJid: ctx.chatJid,
          allowDisambiguation: false,
          isPrivileged: Boolean(ctx.isOwner || ctx.isVerifiedBotAdmin),
        });
        if (smartRes.status === 'downloaded' || smartRes.status === 'restricted') {
          return formatSmartOutcome(ctx, smartRes, 'SMART URL DOWNLOAD');
        }

        const dl = await downloadMediaBuffer(input, 30_000);
        if (!dl.ok || !dl.buffer) {
          return { text: `◈ *DOWNLOAD ERROR*\n${dl.error || 'Download failed.'}`, isError: true };
        }
        const ct = dl.contentType || '';
        const rawName = input.split('/').pop()?.split('?')[0] || 'downloaded_media';
        if (ct.startsWith('audio/') || /\.(mp3|wav|ogg|m4a)(\?|$)/i.test(input)) {
          const v = verifyMagicBytes(dl.buffer, 'audio', ct);
          if (!v.valid) return { text: v.reason || 'Invalid audio header.', isError: true };
          return {
            text: `◈ *FULL MEDIA DOWNLOADED (AUDIO)*\n▣ Size: ${(dl.buffer.byteLength / 1024 / 1024).toFixed(2)} MB`,
            audioBuffer: dl.buffer,
            audioMime: v.detectedMime,
            metadata: { title: rawName, fileName: sanitizeMediaFilename(rawName.replace(/\.[^.]+$/, ''), 'mp3'), mimeType: v.detectedMime },
          };
        }
        if (ct.startsWith('video/') || /\.(mp4|mov|webm)(\?|$)/i.test(input)) {
          const v = verifyMagicBytes(dl.buffer, 'video', ct);
          if (!v.valid) return { text: v.reason || 'Invalid video header.', isError: true };
          return {
            text: `◈ *FULL MEDIA DOWNLOADED (VIDEO)*\n▣ Size: ${(dl.buffer.byteLength / 1024 / 1024).toFixed(2)} MB`,
            videoBuffer: dl.buffer,
            videoMime: v.detectedMime,
            metadata: { title: rawName, fileName: sanitizeMediaFilename(rawName.replace(/\.[^.]+$/, ''), 'mp4'), mimeType: v.detectedMime },
          };
        }
        if (ct.startsWith('image/')) {
          const v = verifyMagicBytes(dl.buffer, 'image', ct);
          if (!v.valid) return { text: v.reason || 'Invalid image header.', isError: true };
          return {
            text: `◈ *MEDIA DOWNLOADED (IMAGE)*\n▣ Type: ${v.detectedMime}`,
            imageDataUrl: `data:${v.detectedMime};base64,${dl.buffer.toString('base64')}`,
            metadata: { title: rawName, fileName: rawName, mimeType: v.detectedMime },
          };
        }
        if (/application\/(pdf|zip|octet-stream|gzip|x-zip)/.test(ct) || /\.(pdf|zip|apk|gz)(\?|$)/i.test(input)) {
          return {
            text: `◈ *DOCUMENT DOWNLOADED*\n▣ File: ${rawName} (${(dl.buffer.byteLength / 1024).toFixed(1)} KB)`,
            documentBuffer: dl.buffer,
            documentMime: ct || 'application/octet-stream',
            documentFileName: sanitizeMediaFilename(rawName.replace(/\.[^.]+$/, ''), rawName.split('.').pop() || 'bin'),
            metadata: { title: rawName, fileName: rawName, mimeType: ct || 'application/octet-stream' },
          };
        }
        return {
          text: `◈ *UNSUPPORTED MEDIA STREAM*\nURL returned "${ct || 'html/unknown'}". DRM-protected pages and HTML wrappers cannot be delivered directly as media.`,
          isError: true,
        };
      }

      const outcome = await smartSearchAndDownload({
        query: input,
        kind,
        sender: ctx.sender,
        chatJid: ctx.chatJid,
        allowDisambiguation: ctx.source === 'whatsapp',
        isPrivileged: Boolean(ctx.isOwner || ctx.isVerifiedBotAdmin),
      });
      return formatSmartOutcome(ctx, outcome, '20-SOURCE SMART ENGINE');
    },
  },
  {
    name: 'media',
    aliases: ['getmedia', 'mediadl'],
    category: 'DOWNLOAD',
    description: 'Search or fetch verified full supported media file.',
    usage: '.media <query or URL>',
    async execute(ctx) {
      return downloadCommands.find((c) => c.name === 'download')!.execute(ctx);
    },
  },
  {
    name: 'lyrics',
    aliases: ['lyric'],
    category: 'DOWNLOAD',
    description: 'Look up song lyrics for a track title or artist.',
    usage: '.lyrics <song name>',
    async execute(ctx) {
      const q = ctx.rawArgs;
      if (!q) return { text: `Usage: ${ctx.prefix}lyrics <song name>`, isError: true };
      const searchRes = await fetchWithTimeout(
        `https://itunes.apple.com/search?term=${encodeURIComponent(q)}&entity=song&limit=1`
      );
      if (!searchRes.ok) return { text: 'Unable to query song metadata.', isError: true };
      const searchJson = (await searchRes.json()) as { results?: Array<Record<string, any>> };
      const track = searchJson.results?.[0];
      if (!track) return { text: `No song found matching "${q}".`, isError: true };

      const artist = String(track.artistName || '');
      const title = String(track.trackName || '');
      const lyrRes = await fetchWithTimeout(
        `https://api.lyrics.ovh/v1/${encodeURIComponent(artist)}/${encodeURIComponent(title)}`
      );
      if (!lyrRes.ok) {
        return {
          text: `◈ *LYRICS LOOKUP*\n▣ ${title} — ${artist}\n◇ Lyrics are unavailable from public lyric index for this track.`,
        };
      }
      const lyrJson = (await lyrRes.json()) as { lyrics?: string };
      const lyricsText = (lyrJson.lyrics || '').trim();
      if (!lyricsText) {
        return { text: `No lyrics returned for "${title}" by ${artist}.`, isError: true };
      }
      return {
        text: [
          `◈ *LYRICS — ${title.toUpperCase()}*`,
          `◇ Artist: ${artist}`,
          '',
          lyricsText.slice(0, 3200),
        ].join('\n'),
      };
    },
  },
  {
    name: 'tiktok',
    aliases: ['tt', 'ttdl'],
    category: 'DOWNLOAD',
    description: 'Inspect TikTok video metadata & attach stream.',
    usage: '.tiktok <tiktok-url>',
    async execute(ctx) {
      const url = ctx.rawArgs;
      if (!url || !/^https?:\/\//i.test(url) || !isSafePublicHttpUrl(url)) {
        return { text: `Usage: ${ctx.prefix}tiktok <valid TikTok URL>`, isError: true };
      }
      const res = await fetchWithTimeout(`https://www.tiktok.com/oembed?url=${encodeURIComponent(url)}`);
      if (!res.ok) {
        return { text: `Unable to resolve TikTok metadata (HTTP ${res.status}). Verify the URL is public.`, isError: true };
      }
      const data = (await res.json()) as { title?: string; author_name?: string; thumbnail_url?: string };

      let videoBuffer: Buffer | undefined;
      try {
        const tikwm = await fetchWithTimeout(
          `https://www.tikwm.com/api/?url=${encodeURIComponent(url)}`,
          8000
        );
        if (tikwm.ok) {
          const json = (await tikwm.json()) as { code?: number; data?: { play?: string; hdplay?: string } };
          const playUrl = json.data?.hdplay || json.data?.play;
          if (playUrl && isSafePublicHttpUrl(playUrl)) {
            const dl = await downloadMediaBuffer(playUrl, 25_000);
            if (dl.ok && dl.buffer) {
              videoBuffer = dl.buffer;
            }
          }
        }
      } catch {
        // Fall back gracefully to oEmbed metadata + thumbnail
      }

      return {
        text: [
          '◈ *TIKTOK MEDIA RESOLVER*',
          `▣ Creator: ${data.author_name || 'Unknown'}`,
          `◇ Caption: ${(data.title || '').slice(0, 220)}`,
          `◇ Link: ${url}`,
          videoBuffer
            ? `◇ Full Video Attached (${(videoBuffer.byteLength / 1024 / 1024).toFixed(2)} MB)`
            : '◇ Preview Thumbnail Attached.',
        ].join('\n'),
        imageUrl: videoBuffer ? undefined : data.thumbnail_url,
        videoBuffer,
        videoMime: videoBuffer ? 'video/mp4' : undefined,
        metadata: videoBuffer
          ? { title: `${data.author_name || 'tiktok'}_video`, fileName: sanitizeMediaFilename(data.author_name || 'tiktok', 'mp4') }
          : undefined,
      };
    },
  },
  {
    name: 'instagram',
    aliases: ['ig', 'igdl'],
    category: 'DOWNLOAD',
    description: 'Validate and prepare Instagram reel/post download metadata.',
    usage: '.instagram <instagram-url>',
    execute(ctx) {
      const url = ctx.rawArgs;
      if (!url || !/instagram\.com/i.test(url)) {
        return { text: `Usage: ${ctx.prefix}instagram <Instagram post or reel URL>`, isError: true };
      }
      return {
        text: [
          '◈ *INSTAGRAM LINK VERIFIED*',
          `▣ Target: ${url}`,
          '◇ Note: Public Instagram media requires authenticated session cookies on your host to stream binary MP4 directly.',
        ].join('\n'),
      };
    },
  },
  {
    name: 'facebook',
    aliases: ['fb', 'fbdl'],
    category: 'DOWNLOAD',
    description: 'Validate and inspect Facebook video URL.',
    usage: '.facebook <fb-url>',
    execute(ctx) {
      const url = ctx.rawArgs;
      if (!url || !/(facebook\.com|fb\.watch)/i.test(url)) {
        return { text: `Usage: ${ctx.prefix}facebook <Facebook video URL>`, isError: true };
      }
      return {
        text: ['◈ *FACEBOOK MEDIA INSPECTOR*', `▣ Target: ${url}`, '◇ Status: Link format verified.'].join('\n'),
      };
    },
  },
  {
    name: 'spotify',
    aliases: ['sp', 'spotifydl'],
    category: 'DOWNLOAD',
    description: 'Resolve Spotify metadata and attach exact matching audio.',
    usage: '.spotify <spotify-url>',
    async execute(ctx) {
      const url = ctx.rawArgs;
      if (!url || !/open\.spotify\.com/i.test(url)) {
        return { text: `Usage: ${ctx.prefix}spotify <open.spotify.com track/album URL>`, isError: true };
      }
      const res = await fetchWithTimeout(`https://open.spotify.com/oembed?url=${encodeURIComponent(url)}`);
      if (!res.ok) {
        return { text: `Spotify oEmbed lookup failed (HTTP ${res.status}).`, isError: true };
      }
      const data = (await res.json()) as { title?: string; thumbnail_url?: string; provider_name?: string };
      const outcome = data.title
        ? await smartSearchAndDownload({ query: data.title, kind: 'audio', sender: ctx.sender, isPrivileged: true })
        : null;
      const matched = outcome && outcome.status === 'downloaded' ? outcome.result : null;
      return {
        text: [
          '◈ *SPOTIFY TRACK METADATA*',
          `▣ Title: ${data.title || 'Unknown'}`,
          `◇ Provider: ${data.provider_name || 'Spotify'}`,
          `◇ Link: ${url}`,
          matched
            ? `◇ Verified Match Attached (${(matched.buffer.byteLength / 1024 / 1024).toFixed(2)} MB · ${matched.sourceLabel} · ${Math.round(matched.matchScore * 100)}%)`
            : '◇ Notice: Direct Spotify DRM playback cannot be bypassed, and no identical open-licensed copy was found.',
        ].join('\n'),
        imageUrl: data.thumbnail_url,
        audioBuffer: matched?.buffer,
        audioMime: matched?.mimeType,
        metadata: matched
          ? { title: data.title || matched.title, fileName: matched.fileName, jobId: matched.jobId, adapterId: matched.adapterId, matchScore: matched.matchScore }
          : undefined,
      };
    },
  },
  {
    name: 'apk',
    aliases: ['appsearch'],
    category: 'DOWNLOAD',
    description: 'Search Android app package metadata on F-Droid open index.',
    usage: '.apk <app name>',
    async execute(ctx) {
      const q = ctx.rawArgs;
      if (!q) return { text: `Usage: ${ctx.prefix}apk <app name>`, isError: true };
      const res = await fetchWithTimeout(`https://search.f-droid.org/api/search_apps?q=${encodeURIComponent(q)}`);
      if (!res.ok) throw new Error(`F-Droid search returned ${res.status}`);
      const json = (await res.json()) as { apps?: Array<{ name: string; summary: string; url: string }> };
      const app = json.apps?.[0];
      if (!app) return { text: `No open-source APK matched "${q}" on F-Droid.`, isError: true };
      return {
        text: [
          '◈ *OPEN APK DIRECTORY (F-DROID)*',
          `▣ App: ${app.name}`,
          `◇ Summary: ${app.summary}`,
          `◇ Page: ${app.url}`,
        ].join('\n'),
      };
    },
  },
  {
    name: 'mediafire',
    aliases: ['mf'],
    category: 'DOWNLOAD',
    description: 'Verify MediaFire share link format.',
    usage: '.mediafire <url>',
    execute(ctx) {
      const url = ctx.rawArgs;
      if (!url || !/mediafire\.com/i.test(url)) {
        return { text: `Usage: ${ctx.prefix}mediafire <mediafire.com URL>`, isError: true };
      }
      return {
        text: `◈ *MEDIAFIRE LINK CHECK*\n▣ Verified URL: ${url}`,
      };
    },
  },
];
