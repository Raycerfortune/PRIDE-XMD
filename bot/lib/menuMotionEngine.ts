import { execFile } from 'child_process';
import fs from 'fs';
import path from 'path';
import { promisify } from 'util';
import { GoogleGenAI } from '@google/genai';
import type { MenuImageAsset } from '../types.js';
import { db } from './database.js';
import { menuMediaManager } from './menuMediaManager.js';

const execFileAsync = promisify(execFile);

const VIDEOS_DIR = path.resolve(process.cwd(), 'media', 'videos');
const CREST_OVERLAY_PATH = path.resolve(VIDEOS_DIR, '_xmd_crest_overlay.png');
const FONT_PATH = '/usr/share/fonts/truetype/noto/NotoSans-Regular.ttf';

const inFlightRenders = new Map<string, Promise<RenderedMenuMotion | null>>();

export interface RenderedMenuMotion {
  filename: string;
  filePath: string;
  url: string;
  mimeType: 'video/mp4';
  buffer: Buffer;
  engine: 'ffmpeg_flow' | 'google_veo';
}

function ensureVideosDir(): void {
  if (!fs.existsSync(VIDEOS_DIR)) {
    fs.mkdirSync(VIDEOS_DIR, { recursive: true });
  }
}

async function ensureCrestOverlayPng(): Promise<string | null> {
  ensureVideosDir();
  if (fs.existsSync(CREST_OVERLAY_PATH) && fs.statSync(CREST_OVERLAY_PATH).size > 1024) {
    return CREST_OVERLAY_PATH;
  }

  try {
    const fontArgs = fs.existsSync(FONT_PATH) ? ['-font', FONT_PATH] : [];
    await execFileAsync(
      'convert',
      [
        '-size',
        '380x132',
        'xc:none',
        // Outer luminous heaven-to-earth cyan & gold crest frame
        '-fill',
        'rgba(5,5,16,0.86)',
        '-stroke',
        '#00E5FF',
        '-strokewidth',
        '3',
        '-draw',
        'roundrectangle 10,12 370,120 22,22',
        // Top golden-cyan accent halo bar
        '-fill',
        '#FACC15',
        '-stroke',
        'none',
        '-draw',
        'roundrectangle 110,18 270,24 3,3',
        ...fontArgs,
        '-fill',
        '#FFFFFF',
        '-pointsize',
        '44',
        '-gravity',
        'North',
        '-annotate',
        '+0+30',
        'XMD',
        '-fill',
        '#00E5FF',
        '-pointsize',
        '15',
        '-gravity',
        'South',
        '-annotate',
        '+0+20',
        'BWD-XMD V4  ·  GEORGE BUSH',
        CREST_OVERLAY_PATH,
      ],
      { timeout: 10_000 }
    );
    return fs.existsSync(CREST_OVERLAY_PATH) ? CREST_OVERLAY_PATH : null;
  } catch {
    return null;
  }
}

function isValidMp4Buffer(buf: Buffer): boolean {
  return buf.byteLength >= 4096 && buf.subarray(4, 8).toString('ascii') === 'ftyp';
}

/**
 * Renders a 4-second 24fps looping MP4 animation for a specific attached display photo:
 * 1. Smoothly animates the attached photo itself with organic directional drift/zoom ("Google Flow" motion).
 * 2. Animates a luminous golden-cyan XMD crest falling from top-sky ("heaven") down to the ground horizon with gravity & settle bounce.
 */
export async function getOrRenderMenuMotionVideo(
  asset: MenuImageAsset,
  variantIndex = 0
): Promise<RenderedMenuMotion | null> {
  ensureVideosDir();
  const baseSafe = path
    .basename(asset.filename, path.extname(asset.filename))
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .slice(0, 48);
  const outFilename = `xmd_flow_${baseSafe}.mp4`;
  const outPath = path.resolve(VIDEOS_DIR, outFilename);
  if (!outPath.startsWith(VIDEOS_DIR + path.sep)) return null;

  if (fs.existsSync(outPath)) {
    try {
      const existing = fs.readFileSync(outPath);
      if (isValidMp4Buffer(existing)) {
        return {
          filename: outFilename,
          filePath: outPath,
          url: `/media/videos/${encodeURIComponent(outFilename)}`,
          mimeType: 'video/mp4',
          buffer: existing,
          engine: 'ffmpeg_flow',
        };
      }
    } catch {
      // Re-render below if cached file is unreadable
    }
  }

  const existingJob = inFlightRenders.get(outFilename);
  if (existingJob) return existingJob;

  const job = (async (): Promise<RenderedMenuMotion | null> => {
    const srcImagePath = menuMediaManager.getImageFilePath(asset);
    if (!srcImagePath || !fs.existsSync(srcImagePath)) return null;

    const crestPath = await ensureCrestOverlayPng();
    const tmpOut = `${outPath}.tmp_${Date.now()}.mp4`;

    // Give each photo index its own distinct Google-Flow camera drift vector
    const driftMode = Math.abs(variantIndex) % 3;
    const zoomExpr =
      driftMode === 0
        ? "z='min(zoom+0.0014,1.14)':x='iw/2-(iw/zoom/2)+sin(on/20)*16':y='ih/2-(ih/zoom/2)+cos(on/26)*10'"
        : driftMode === 1
          ? "z='if(lte(zoom,1.0),1.12,max(1.01,zoom-0.0011))':x='iw/2-(iw/zoom/2)-sin(on/22)*18':y='ih/2-(ih/zoom/2)+sin(on/28)*12'"
          : "z='min(zoom+0.0012,1.13)':x='iw/2-(iw/zoom/2)+cos(on/19)*15':y='ih/2-(ih/zoom/2)-sin(on/24)*12'";

    // Gravity fall from heaven (y=-140) to ground horizon (y=364) over 1.35s + crisp 2-step ground settle bounce
    const dropYExpr =
      "if(lt(t,1.35),-140+504*pow(t/1.35,2),if(lt(t,1.95),364-36*abs(sin((t-1.35)*PI/0.30))*(1-(t-1.35)/0.60),364))";

    try {
      const args: string[] = crestPath
        ? [
            '-y',
            '-loop',
            '1',
            '-i',
            srcImagePath,
            '-loop',
            '1',
            '-i',
            crestPath,
            '-filter_complex',
            `[0:v]scale=1280:720:force_original_aspect_ratio=increase,crop=1280:720,zoompan=${zoomExpr}:d=96:s=960x540:fps=24,format=rgba[bg];` +
              `[bg]drawbox=x=472:y=0:w=16:h='if(lt(t,1.45),ih*t/1.45,ih)':color=0x00E5FF@0.22:t=fill:enable='lt(t,1.85)'[beam];` +
              `[beam][1:v]overlay=x='(W-w)/2':y='${dropYExpr}':shortest=1,format=yuv420p[v]`,
            '-map',
            '[v]',
            '-t',
            '4',
            '-c:v',
            'libx264',
            '-preset',
            'ultrafast',
            '-crf',
            '24',
            '-movflags',
            '+faststart',
            tmpOut,
          ]
        : [
            '-y',
            '-loop',
            '1',
            '-i',
            srcImagePath,
            '-vf',
            `scale=1280:720:force_original_aspect_ratio=increase,crop=1280:720,zoompan=${zoomExpr}:d=96:s=960x540:fps=24,format=yuv420p`,
            '-t',
            '4',
            '-c:v',
            'libx264',
            '-preset',
            'ultrafast',
            '-crf',
            '24',
            '-movflags',
            '+faststart',
            tmpOut,
          ];

      await execFileAsync('ffmpeg', args, { timeout: 30_000 });
      if (!fs.existsSync(tmpOut)) return null;
      const rendered = fs.readFileSync(tmpOut);
      if (!isValidMp4Buffer(rendered)) {
        fs.unlinkSync(tmpOut);
        return null;
      }
      fs.renameSync(tmpOut, outPath);
      return {
        filename: outFilename,
        filePath: outPath,
        url: `/media/videos/${encodeURIComponent(outFilename)}`,
        mimeType: 'video/mp4',
        buffer: rendered,
        engine: 'ffmpeg_flow',
      };
    } catch (err) {
      if (fs.existsSync(tmpOut)) {
        try {
          fs.unlinkSync(tmpOut);
        } catch {
          // ignore cleanup failure
        }
      }
      db.addLog({
        level: 'warn',
        source: 'automation',
        message: `Menu motion render fallback for ${asset.filename}: ${err instanceof Error ? err.message : 'ffmpeg unavailable'}`,
      });
      return null;
    } finally {
      inFlightRenders.delete(outFilename);
    }
  })();

  inFlightRenders.set(outFilename, job);
  return job;
}

/**
 * Optional Google Veo (Flow) AI video generation using official @google/genai when GEMINI_API_KEY is configured.
 * Honestly refuses when API key is missing instead of simulating AI video generation.
 */
export async function generateGoogleFlowVeoVideo(
  asset: MenuImageAsset,
  customPrompt?: string
): Promise<{ ok: boolean; motion?: RenderedMenuMotion; error?: string; status: 'generated' | 'missing_api_key' | 'error' }> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return {
      ok: false,
      status: 'missing_api_key',
      error: 'GEMINI_API_KEY is not configured for Google Veo Flow rendering; using local FFmpeg Flow XMD drop animation.',
    };
  }

  const srcPath = menuMediaManager.getImageFilePath(asset);
  if (!srcPath || !fs.existsSync(srcPath)) {
    return { ok: false, status: 'error', error: 'Attached display photo not found.' };
  }

  try {
    ensureVideosDir();
    const imgBytes = fs.readFileSync(srcPath).toString('base64');
    const ext = path.extname(srcPath).toLowerCase();
    const mimeType = ext === '.jpg' || ext === '.jpeg' ? 'image/jpeg' : ext === '.webp' ? 'image/webp' : 'image/png';

    const ai = new GoogleGenAI({ apiKey });
    let operation = await ai.models.generateVideos({
      model: 'veo-2.0-generate-001',
      prompt:
        customPrompt ||
        'Cinematic futuristic motion: the attached cyber artwork subtly breathes with flowing neon particles as a radiant golden-cyan XMD emblem descends cleanly from the sky to the ground with a light shockwave.',
      image: {
        imageBytes: imgBytes,
        mimeType,
      },
      config: {
        aspectRatio: '16:9',
        numberOfVideos: 1,
      },
    });

    const maxPolls = 18;
    for (let i = 0; i < maxPolls && !operation.done; i++) {
      await new Promise((r) => setTimeout(r, 5000));
      operation = await ai.operations.getVideosOperation({ operation });
    }

    const generated = operation.response?.generatedVideos?.[0]?.video;
    if (!generated?.uri) {
      return { ok: false, status: 'error', error: 'Google Veo operation completed without a video URI.' };
    }

    const dlUrl = `${generated.uri}${generated.uri.includes('?') ? '&' : '?'}key=${encodeURIComponent(apiKey)}`;
    const dlRes = await fetch(dlUrl);
    if (!dlRes.ok) {
      return { ok: false, status: 'error', error: `Failed to download Veo video (${dlRes.status}).` };
    }
    const buf = Buffer.from(await dlRes.arrayBuffer());
    if (!isValidMp4Buffer(buf)) {
      return { ok: false, status: 'error', error: 'Downloaded Veo file failed MP4 binary validation.' };
    }

    const baseSafe = path.basename(asset.filename, path.extname(asset.filename)).replace(/[^a-zA-Z0-9_-]+/g, '_');
    const filename = `xmd_veo_${baseSafe}.mp4`;
    const outPath = path.resolve(VIDEOS_DIR, filename);
    fs.writeFileSync(outPath, buf);

    return {
      ok: true,
      status: 'generated',
      motion: {
        filename,
        filePath: outPath,
        url: `/media/videos/${encodeURIComponent(filename)}`,
        mimeType: 'video/mp4',
        buffer: buf,
        engine: 'google_veo',
      },
    };
  } catch (err) {
    return {
      ok: false,
      status: 'error',
      error: err instanceof Error ? err.message : 'Google Veo generation failed.',
    };
  }
}

export function getVideoFileByName(filename: string): string | null {
  ensureVideosDir();
  const safeName = path.basename(filename || '');
  const resolved = path.resolve(VIDEOS_DIR, safeName);
  if (!resolved.startsWith(VIDEOS_DIR + path.sep) || !fs.existsSync(resolved)) {
    return null;
  }
  return resolved;
}

export function prewarmMenuMotionVideos(maxCount = 4): void {
  const images = menuMediaManager.listImages().slice(0, maxCount);
  void (async () => {
    for (let i = 0; i < images.length; i++) {
      try {
        await getOrRenderMenuMotionVideo(images[i], i);
      } catch {
        // ignore background prewarm failure
      }
    }
  })();
}
