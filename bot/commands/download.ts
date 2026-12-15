import {
  downloadMediaBuffer,
  formatDurationSec,
  isSafePublicHttpUrl,
  sanitizeMediaFilename,
  searchAndDownloadFullAudio,
  searchAndDownloadFullVideo,
} from '../lib/mediaDownloader.js';
import { fetchWithTimeout } from '../lib/utilities.js';
import type { BotCommand } from '../types.js';

async function resolveYoutubeMetadata(url: string): Promise<{
  title?: string;
  author?: string;
  thumbnail?: string;
} | null> {
  try {
    const res = await fetchWithTimeout(
      `https://www.youtube.com/oembed?url=${encodeURIComponent(url)}&format=json`,
      6000
    );
    if (!res.ok) return null;
    const data = (await res.json()) as { title?: string; author_name?: string; thumbnail_url?: string };
    return {
      title: data.title,
      author: data.author_name,
      thumbnail: data.thumbnail_url,
    };
  } catch {
    return null;
  }
}

export const downloadCommands: BotCommand[] = [
  {
    name: 'youtube',
    aliases: ['yt'],
    category: 'DOWNLOAD',
    description: 'Search or inspect YouTube media and attach full video.',
    usage: '.youtube <url or search query>',
    async execute(ctx) {
      const query = ctx.rawArgs;
      if (!query) return { text: `Usage: ${ctx.prefix}youtube <youtube-url or title>`, isError: true };
      if (/^https?:\/\/(www\.)?(youtube\.com|youtu\.be)\//i.test(query)) {
        const meta = await resolveYoutubeMetadata(query);
        if (meta) {
          const searchTitle = [meta.title, meta.author].filter(Boolean).join(' ');
          const matchedVideo = searchTitle ? await searchAndDownloadFullVideo(searchTitle) : null;
          return {
            text: [
              '◈ *YOUTUBE MEDIA RESOLVER*',
              `▣ Title: ${meta.title || 'Unknown'}`,
              `◇ Channel: ${meta.author || 'Unknown'}`,
              `◇ Source: ${query}`,
              matchedVideo?.videoBuffer
                ? `◇ Full Video Attached (${(matchedVideo.videoBuffer.byteLength / 1024 / 1024).toFixed(2)} MB)`
                : `◇ Tip: Use ${ctx.prefix}song <title> or ${ctx.prefix}video <title> for direct stream download.`,
            ].join('\n'),
            imageUrl: matchedVideo?.videoBuffer ? undefined : meta.thumbnail,
            videoBuffer: matchedVideo?.videoBuffer,
            videoMime: matchedVideo?.videoMime,
            metadata: matchedVideo?.videoBuffer
              ? { fileName: matchedVideo.fileName, title: meta.title || matchedVideo.title }
              : undefined,
          };
        }
      }

      const video = await searchAndDownloadFullVideo(query);
      if (video?.videoBuffer) {
        return {
          text: [
            '◈ *YOUTUBE VIDEO DELIVERY*',
            `▣ Title: ${video.title}`,
            `◇ Creator: ${video.artist}`,
            `◇ Duration: ${formatDurationSec(video.durationSec)}`,
            `◇ Source: ${video.sourceLabel}`,
            `◇ Size: ${(video.videoBuffer.byteLength / 1024 / 1024).toFixed(2)} MB (Full Video Attached)`,
          ].join('\n'),
          videoBuffer: video.videoBuffer,
          videoMime: video.videoMime || 'video/mp4',
          metadata: { fileName: video.fileName, title: video.title },
        };
      }

      return {
        text: [
          '◈ *YOUTUBE SEARCH LINK*',
          `▣ Query: ${query}`,
          `◇ Direct Search: https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`,
        ].join('\n'),
      };
    },
  },
  {
    name: 'song',
    aliases: ['music'],
    category: 'DOWNLOAD',
    description: 'Search a song and attach full playable audio.',
    usage: '.song <song name>',
    async execute(ctx) {
      const q = ctx.rawArgs;
      if (!q) return { text: `Usage: ${ctx.prefix}song <song title or artist>`, isError: true };
      const found = await searchAndDownloadFullAudio(q);
      if (!found) return { text: `No song matched "${q}".`, isError: true };
      return {
        text: [
          '◈ *BUSH BOT V3 — FULL AUDIO DELIVERY*',
          `▣ Track: ${found.title}`,
          `◇ Artist: ${found.artist}`,
          `◇ Album: ${found.album}`,
          `◇ Genre: ${found.genre}`,
          `◇ Duration: ${formatDurationSec(found.durationSec)}`,
          found.audioBuffer
            ? `◇ Full Audio Attached (${(found.audioBuffer.byteLength / 1024 / 1024).toFixed(2)} MB · ${found.sourceLabel})`
            : `◇ Preview URL: ${found.previewUrl}`,
        ].join('\n'),
        imageUrl: found.imageUrl,
        audioBuffer: found.audioBuffer,
        audioMime: found.audioMime,
        metadata: {
          title: `${found.title} — ${found.artist}`,
          fileName: found.fileName,
          durationSec: found.durationSec,
        },
      };
    },
  },
  {
    name: 'play',
    aliases: ['playaudio'],
    category: 'DOWNLOAD',
    description: 'Search and attach full playable audio track.',
    usage: '.play <song name>',
    async execute(ctx) {
      const q = ctx.rawArgs;
      if (!q) return { text: `Usage: ${ctx.prefix}play <song title or artist>`, isError: true };
      const found = await searchAndDownloadFullAudio(q);
      if (!found) return { text: `No playable track matched "${q}".`, isError: true };
      return {
        text: [
          '◈ *NOW PLAYING — BUSH BOT V3*',
          `▣ ${found.title} — ${found.artist}`,
          `◇ Duration: ${formatDurationSec(found.durationSec)} · ${found.sourceLabel}`,
          found.audioBuffer
            ? `◇ Full Audio Stream Attached (${(found.audioBuffer.byteLength / 1024 / 1024).toFixed(2)} MB)`
            : `◇ Stream: ${found.previewUrl}`,
        ].join('\n'),
        imageUrl: found.imageUrl,
        audioBuffer: found.audioBuffer,
        audioMime: found.audioMime,
        metadata: {
          title: `${found.title} — ${found.artist}`,
          fileName: found.fileName,
          durationSec: found.durationSec,
        },
      };
    },
  },
  {
    name: 'video',
    aliases: ['playvideo'],
    category: 'DOWNLOAD',
    description: 'Search and attach full playable MP4 video.',
    usage: '.video <video title>',
    async execute(ctx) {
      const q = ctx.rawArgs;
      if (!q) return { text: `Usage: ${ctx.prefix}video <title>`, isError: true };
      const found = await searchAndDownloadFullVideo(q);
      if (!found) return { text: `No video found for "${q}".`, isError: true };

      return {
        text: [
          '◈ *BUSH BOT V3 — FULL VIDEO DELIVERY*',
          `▣ Title: ${found.title}`,
          `◇ Creator: ${found.artist}`,
          `◇ Duration: ${formatDurationSec(found.durationSec)}`,
          found.videoBuffer
            ? `◇ Full Video Attached (${(found.videoBuffer.byteLength / 1024 / 1024).toFixed(2)} MB · ${found.sourceLabel})`
            : `◇ Preview URL: ${found.previewUrl}`,
        ].join('\n'),
        imageUrl: found.videoBuffer ? undefined : found.imageUrl,
        videoBuffer: found.videoBuffer,
        videoMime: found.videoMime,
        metadata: {
          title: `${found.title} — ${found.artist}`,
          fileName: found.fileName,
          durationSec: found.durationSec,
        },
      };
    },
  },
  {
    name: 'ytmp3',
    aliases: ['mp3'],
    category: 'DOWNLOAD',
    description: 'Download full MP3 audio from URL or song query.',
    usage: '.ytmp3 <song title or audio URL>',
    async execute(ctx) {
      const input = ctx.rawArgs;
      if (!input) {
        return { text: `Usage: ${ctx.prefix}ytmp3 <song title or direct audio URL>`, isError: true };
      }

      // If user supplied a search query (not a URL), resolve & attach full audio directly
      if (!/^https?:\/\//i.test(input)) {
        const found = await searchAndDownloadFullAudio(input);
        if (!found || !found.audioBuffer) {
          return { text: `No full audio stream found for "${input}".`, isError: true };
        }
        return {
          text: [
            '◈ *BUSH BOT V3 — FULL MP3 DELIVERY*',
            `▣ Track: ${found.title} — ${found.artist}`,
            `◇ Duration: ${formatDurationSec(found.durationSec)}`,
            `◇ Size: ${(found.audioBuffer.byteLength / 1024 / 1024).toFixed(2)} MB (Full Audio)`,
          ].join('\n'),
          imageUrl: found.imageUrl,
          audioBuffer: found.audioBuffer,
          audioMime: found.audioMime || 'audio/mpeg',
          metadata: { title: `${found.title} — ${found.artist}`, fileName: found.fileName },
        };
      }

      if (/youtube\.com|youtu\.be/i.test(input)) {
        const meta = await resolveYoutubeMetadata(input);
        if (meta) {
          const query = [meta.title, meta.author].filter(Boolean).join(' ');
          const matchedAudio = query ? await searchAndDownloadFullAudio(query) : null;
          return {
            text: [
              '◈ *YTMP3 AUDIO DELIVERY*',
              `▣ Title: ${meta.title || 'Unknown'}`,
              `◇ Channel: ${meta.author || 'Unknown'}`,
              matchedAudio?.audioBuffer
                ? `◇ Full Audio Attached (${(matchedAudio.audioBuffer.byteLength / 1024 / 1024).toFixed(2)} MB · ${matchedAudio.sourceLabel})`
                : `◇ Notice: Direct YouTube binary extraction requires authorized stream access. Use ${ctx.prefix}song <title> or a direct public .mp3/.m4a URL.`,
            ].join('\n'),
            imageUrl: meta.thumbnail,
            audioBuffer: matchedAudio?.audioBuffer,
            audioMime: matchedAudio?.audioMime,
            metadata: matchedAudio?.audioBuffer
              ? { title: meta.title || matchedAudio.title, fileName: matchedAudio.fileName }
              : undefined,
          };
        }
      }

      const dl = await downloadMediaBuffer(input, 30_000);
      if (!dl.ok || !dl.buffer) {
        return { text: `◈ *AUDIO DOWNLOAD FAILED*\n${dl.error || 'Unable to download audio.'}`, isError: true };
      }
      if (!dl.contentType?.startsWith('audio/') && !/\.(mp3|wav|ogg|m4a)(\?|$)/i.test(input)) {
        return {
          text: `The URL returned "${dl.contentType || 'unknown'}", not a direct playable audio stream.`,
          isError: true,
        };
      }
      const urlName = input.split('/').pop()?.split('?')[0] || 'track.mp3';
      return {
        text: `◈ *BUSH BOT V3 FULL MP3*\n▣ Size: ${(dl.buffer.byteLength / 1024 / 1024).toFixed(2)} MB (Full Audio Attached)`,
        audioBuffer: dl.buffer,
        audioMime: dl.contentType?.includes('mpeg') ? 'audio/mpeg' : dl.contentType || 'audio/mpeg',
        metadata: { title: urlName, fileName: sanitizeMediaFilename(urlName.replace(/\.[^.]+$/, ''), 'mp3') },
      };
    },
  },
  {
    name: 'ytmp4',
    aliases: ['mp4'],
    category: 'DOWNLOAD',
    description: 'Download full MP4 video from URL or video query.',
    usage: '.ytmp4 <video title or direct video URL>',
    async execute(ctx) {
      const input = ctx.rawArgs;
      if (!input) {
        return { text: `Usage: ${ctx.prefix}ytmp4 <video title or direct video URL>`, isError: true };
      }

      if (!/^https?:\/\//i.test(input)) {
        const found = await searchAndDownloadFullVideo(input);
        if (!found || !found.videoBuffer) {
          return { text: `No playable video stream found for "${input}".`, isError: true };
        }
        return {
          text: [
            '◈ *BUSH BOT V3 — FULL MP4 DELIVERY*',
            `▣ Title: ${found.title}`,
            `◇ Creator: ${found.artist}`,
            `◇ Duration: ${formatDurationSec(found.durationSec)}`,
            `◇ Size: ${(found.videoBuffer.byteLength / 1024 / 1024).toFixed(2)} MB (Full Video)`,
          ].join('\n'),
          videoBuffer: found.videoBuffer,
          videoMime: 'video/mp4',
          metadata: { title: found.title, fileName: found.fileName },
        };
      }

      if (/youtube\.com|youtu\.be/i.test(input)) {
        const meta = await resolveYoutubeMetadata(input);
        if (meta) {
          const query = [meta.title, meta.author].filter(Boolean).join(' ');
          const matchedVideo = query ? await searchAndDownloadFullVideo(query) : null;
          return {
            text: [
              '◈ *YTMP4 VIDEO DELIVERY*',
              `▣ Title: ${meta.title || 'Unknown'}`,
              `◇ Channel: ${meta.author || 'Unknown'}`,
              matchedVideo?.videoBuffer
                ? `◇ Full Video Attached (${(matchedVideo.videoBuffer.byteLength / 1024 / 1024).toFixed(2)} MB · ${matchedVideo.sourceLabel})`
                : `◇ Notice: Direct YouTube watch-page extraction requires authorized stream access. Use ${ctx.prefix}video <title> or provide a direct public .mp4 URL.`,
            ].join('\n'),
            imageUrl: matchedVideo?.videoBuffer ? undefined : meta.thumbnail,
            videoBuffer: matchedVideo?.videoBuffer,
            videoMime: matchedVideo?.videoMime,
            metadata: matchedVideo?.videoBuffer
              ? { title: meta.title || matchedVideo.title, fileName: matchedVideo.fileName }
              : undefined,
          };
        }
      }

      const dl = await downloadMediaBuffer(input, 30_000);
      if (!dl.ok || !dl.buffer) {
        return { text: `◈ *VIDEO DOWNLOAD FAILED*\n${dl.error || 'Unable to download video.'}`, isError: true };
      }
      if (!dl.contentType?.startsWith('video/') && !/\.(mp4|mov|webm)(\?|$)/i.test(input)) {
        return {
          text: `The URL returned "${dl.contentType || 'unknown'}", not a direct playable video stream.`,
          isError: true,
        };
      }
      const urlName = input.split('/').pop()?.split('?')[0] || 'video.mp4';
      return {
        text: `◈ *BUSH BOT V3 FULL MP4*\n▣ Size: ${(dl.buffer.byteLength / 1024 / 1024).toFixed(2)} MB (Full Video Attached)`,
        videoBuffer: dl.buffer,
        videoMime: dl.contentType?.startsWith('video/') ? dl.contentType : 'video/mp4',
        metadata: { title: urlName, fileName: sanitizeMediaFilename(urlName.replace(/\.[^.]+$/, ''), 'mp4') },
      };
    },
  },
  {
    name: 'download',
    aliases: ['dl', 'fetchmedia'],
    category: 'DOWNLOAD',
    description: 'Download full public audio, video, or image URL.',
    usage: '.download <supported URL>',
    async execute(ctx) {
      const url = ctx.rawArgs;
      if (!url || !/^https?:\/\//i.test(url)) {
        return { text: `Usage: ${ctx.prefix}download <public direct media URL>`, isError: true };
      }
      const dl = await downloadMediaBuffer(url, 30_000);
      if (!dl.ok || !dl.buffer) {
        return { text: `◈ *DOWNLOAD ERROR*\n${dl.error || 'Download failed.'}`, isError: true };
      }
      const ct = dl.contentType || '';
      const rawName = url.split('/').pop()?.split('?')[0] || 'downloaded_media';
      if (ct.startsWith('audio/') || /\.(mp3|wav|ogg|m4a)(\?|$)/i.test(url)) {
        return {
          text: `◈ *FULL MEDIA DOWNLOADED (AUDIO)*\n▣ Size: ${(dl.buffer.byteLength / 1024 / 1024).toFixed(2)} MB`,
          audioBuffer: dl.buffer,
          audioMime: ct.startsWith('audio/') ? ct : 'audio/mpeg',
          metadata: { title: rawName, fileName: sanitizeMediaFilename(rawName.replace(/\.[^.]+$/, ''), 'mp3') },
        };
      }
      if (ct.startsWith('video/') || /\.(mp4|mov|webm)(\?|$)/i.test(url)) {
        return {
          text: `◈ *FULL MEDIA DOWNLOADED (VIDEO)*\n▣ Size: ${(dl.buffer.byteLength / 1024 / 1024).toFixed(2)} MB`,
          videoBuffer: dl.buffer,
          videoMime: ct.startsWith('video/') ? ct : 'video/mp4',
          metadata: { title: rawName, fileName: sanitizeMediaFilename(rawName.replace(/\.[^.]+$/, ''), 'mp4') },
        };
      }
      if (ct.startsWith('image/')) {
        return {
          text: `◈ *MEDIA DOWNLOADED (IMAGE)*\n▣ Type: ${ct}`,
          imageDataUrl: `data:${ct};base64,${dl.buffer.toString('base64')}`,
        };
      }
      return {
        text: `◈ *UNSUPPORTED MEDIA STREAM*\nURL returned "${ct || 'html/unknown'}". DRM-protected pages and HTML wrappers cannot be delivered directly as media.`,
        isError: true,
      };
    },
  },
  {
    name: 'media',
    aliases: ['getmedia', 'mediadl'],
    category: 'DOWNLOAD',
    description: 'Fetch and deliver full supported media file.',
    usage: '.media <URL>',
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

      // Check TikWM public resolver for direct non-watermarked MP4 stream if available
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
    description: 'Resolve Spotify metadata and attach matching full audio.',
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
      const matched = data.title ? await searchAndDownloadFullAudio(data.title) : null;
      return {
        text: [
          '◈ *SPOTIFY TRACK METADATA*',
          `▣ Title: ${data.title || 'Unknown'}`,
          `◇ Provider: ${data.provider_name || 'Spotify'}`,
          `◇ Link: ${url}`,
          matched?.audioBuffer
            ? `◇ Full Audio Attached (${(matched.audioBuffer.byteLength / 1024 / 1024).toFixed(2)} MB · ${matched.sourceLabel})`
            : '',
        ]
          .filter(Boolean)
          .join('\n'),
        imageUrl: data.thumbnail_url,
        audioBuffer: matched?.audioBuffer,
        audioMime: matched?.audioMime,
        metadata: matched?.audioBuffer
          ? { title: data.title || matched.title, fileName: matched.fileName }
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
