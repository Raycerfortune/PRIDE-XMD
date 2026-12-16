import { GoogleGenAI } from '@google/genai';
import { execFile } from 'child_process';
import fs from 'fs';
import path from 'path';
import { promisify } from 'util';
import { DEFAULT_WELCOME_AUDIO_SCRIPT } from '../config.js';
import type { WelcomeConfig } from '../types.js';
import { db } from './database.js';

const execFileAsync = promisify(execFile);

export function getWelcomeMediaDir(): string {
  const configured = process.env.WELCOME_MEDIA_DIR?.trim();
  const dir = configured
    ? path.resolve(process.cwd(), configured)
    : path.resolve(process.cwd(), 'media', 'welcome');
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  return dir;
}

function createWavHeader(pcmDataLength: number, sampleRate = 24000, channels = 1, bitsPerSample = 16): Buffer {
  const byteRate = (sampleRate * channels * bitsPerSample) / 8;
  const blockAlign = (channels * bitsPerSample) / 8;
  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + pcmDataLength, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(channels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write('data', 36);
  header.writeUInt32LE(pcmDataLength, 40);
  return header;
}

function synthesizeElectronicBedWav(filePath: string, durationSec = 31): void {
  const sampleRate = 24000;
  const totalSamples = Math.floor(sampleRate * durationSec);
  const pcm = Buffer.alloc(totalSamples * 2);

  // D-minor ambient electronic chord progression (Dm9 -> Bbmaj7 -> Csus4 -> Am7)
  const chords = [
    [146.83, 220.0, 261.63, 329.63],
    [116.54, 174.61, 220.0, 293.66],
    [130.81, 196.0, 261.63, 349.23],
    [110.0, 164.81, 220.0, 261.63],
  ];

  for (let i = 0; i < totalSamples; i += 1) {
    const t = i / sampleRate;
    const barIndex = Math.floor(t / 4) % chords.length;
    const notes = chords[barIndex];

    // Smooth ambient pad
    let pad = 0;
    for (let n = 0; n < notes.length; n += 1) {
      const freq = notes[n];
      pad += Math.sin(2 * Math.PI * freq * t + n * 0.4) * 0.16;
    }

    // Subtle arpeggio shimmer (16th-note pulse)
    const step = Math.floor(t * 4) % notes.length;
    const stepPos = (t * 4) % 1;
    const arpEnv = Math.exp(-stepPos * 5.2);
    const arp = Math.sin(2 * Math.PI * notes[step] * 2 * t) * arpEnv * 0.12;

    // Gentle deep electronic kick/sub pulse every beat (120 BPM = 2 Hz)
    const beatPos = (t * 2) % 1;
    const kickEnv = Math.exp(-beatPos * 14);
    const kick = Math.sin(2 * Math.PI * (55 + 45 * Math.exp(-beatPos * 20)) * t) * kickEnv * 0.22;

    // Fade in 1.5s, fade out 2.5s
    const fadeIn = Math.min(1, t / 1.5);
    const fadeOut = Math.min(1, Math.max(0, (durationSec - t) / 2.5));
    const sampleVal = (pad + arp + kick) * fadeIn * fadeOut * 0.55;
    const clamped = Math.max(-0.92, Math.min(0.92, sampleVal));
    pcm.writeInt16LE(Math.round(clamped * 32767), i * 2);
  }

  const header = createWavHeader(pcm.byteLength, sampleRate, 1, 16);
  fs.writeFileSync(filePath, Buffer.concat([header, pcm]));
}

async function probeAudioDuration(filePath: string): Promise<number | null> {
  try {
    const { stdout: streamOut } = await execFileAsync('/usr/bin/ffprobe', [
      '-v',
      'error',
      '-select_streams',
      'a:0',
      '-show_entries',
      'stream=codec_type',
      '-of',
      'default=noprint_wrappers=1:nokey=1',
      filePath,
    ]);
    if (!streamOut.trim().includes('audio')) {
      return null;
    }

    const { stdout } = await execFileAsync('/usr/bin/ffprobe', [
      '-v',
      'error',
      '-show_entries',
      'format=duration',
      '-of',
      'default=noprint_wrappers=1:nokey=1',
      filePath,
    ]);
    const parsed = Number.parseFloat(stdout.trim());
    return Number.isFinite(parsed) && parsed > 0.5 ? Number(parsed.toFixed(1)) : null;
  } catch {
    return null;
  }
}

export class WelcomeAudioEngine {
  getResolvedAudioPath(): string | null {
    const cfg = db.getWelcomeConfig();
    if (!cfg.audioFilename) return null;
    const dir = getWelcomeMediaDir();
    const safe = path.basename(cfg.audioFilename);
    const resolved = path.resolve(dir, safe);
    if (!resolved.startsWith(dir + path.sep) || !fs.existsSync(resolved)) {
      return null;
    }
    return resolved;
  }

  getWelcomeAudioBuffer(): { buffer: Buffer; mime: string; filename: string; config: WelcomeConfig } | null {
    const filePath = this.getResolvedAudioPath();
    const cfg = db.getWelcomeConfig();
    if (!filePath) return null;
    try {
      const buf = fs.readFileSync(filePath);
      if (buf.byteLength < 1024) return null;
      const ext = path.extname(filePath).toLowerCase();
      const mime =
        cfg.audioMime ||
        (ext === '.mp3' ? 'audio/mpeg' : ext === '.ogg' ? 'audio/ogg' : 'audio/wav');
      return {
        buffer: buf,
        mime,
        filename: path.basename(filePath),
        config: cfg,
      };
    } catch {
      return null;
    }
  }

  async generateWelcomeAudio(customScript?: string): Promise<{
    ok: boolean;
    config: WelcomeConfig;
    error?: string;
  }> {
    const current = db.getWelcomeConfig();
    const script = (customScript || current.audioScript || DEFAULT_WELCOME_AUDIO_SCRIPT).trim();
    const apiKey = process.env.GEMINI_API_KEY?.trim();

    if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
      const updated = db.updateWelcomeConfig({
        audioScript: script,
        audioHasVoiceNarration: false,
        audioStatus: 'missing_api_key',
        audioError:
          'GEMINI_API_KEY is not configured in the server environment. Configure GEMINI_API_KEY to synthesize real voice narration or upload a custom welcome audio file.',
      });
      return { ok: false, config: updated, error: updated.audioError || undefined };
    }

    const dir = getWelcomeMediaDir();
    const voiceRawPath = path.resolve(dir, '_tmp_voice.wav');
    const bgPath = path.resolve(dir, '_tmp_electronic_bg.wav');
    const outMp3Path = path.resolve(dir, 'bwd_welcome.mp3');
    const outWavPath = path.resolve(dir, 'bwd_welcome.wav');

    try {
      const ttsClient = new GoogleGenAI({
        apiKey,
        apiVersion: 'v1beta',
        httpOptions: {
          headers: { 'User-Agent': 'aistudio-build' },
        },
      });

      const response = await ttsClient.models.generateContent({
        model: 'gemini-3.8-flash-lite-tts',
        contents: `Speak clearly with a calm, authoritative, deep AI-studio voice at a steady broadcast pace:\n\n${script}`,
        config: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: 'Charon' },
            },
          },
        },
      });

      const parts = response.candidates?.[0]?.content?.parts || [];
      const audioPart = parts.find((p) => p.inlineData?.data);
      if (!audioPart?.inlineData?.data) {
        throw new Error('TTS model returned no audio stream.');
      }

      const rawBuf = Buffer.from(audioPart.inlineData.data, 'base64');
      const rawMime = (audioPart.inlineData.mimeType || '').toLowerCase();
      if (rawBuf.byteLength < 1024) {
        throw new Error('TTS audio output was unexpectedly short.');
      }

      if (rawMime.includes('l16') || rawMime.includes('pcm') || !rawBuf.subarray(0, 4).equals(Buffer.from('RIFF'))) {
        const rateMatch = /rate=(\d+)/.exec(rawMime);
        const sampleRate = rateMatch ? Number(rateMatch[1]) : 24000;
        const header = createWavHeader(rawBuf.byteLength, sampleRate, 1, 16);
        fs.writeFileSync(voiceRawPath, Buffer.concat([header, rawBuf]));
      } else {
        fs.writeFileSync(voiceRawPath, rawBuf);
      }

      const voiceDuration = (await probeAudioDuration(voiceRawPath)) || 22;
      const targetDuration = Math.max(28, Math.min(34, Math.ceil(voiceDuration + 2.5)));
      synthesizeElectronicBedWav(bgPath, targetDuration);

      // Mix TTS voice + low-volume electronic synth bed via ffmpeg
      let finalPath = outMp3Path;
      let finalMime = 'audio/mpeg';
      try {
        await execFileAsync('/usr/bin/ffmpeg', [
          '-y',
          '-i',
          voiceRawPath,
          '-i',
          bgPath,
          '-filter_complex',
          `[0:a]adelay=700|700,apad=whole_dur=${targetDuration}[v];[1:a]volume=0.12[bg];[v][bg]amix=inputs=2:duration=first:dropout_transition=2,loudnorm=I=-16:TP=-1.5:LRA=11[out]`,
          '-map',
          '[out]',
          '-t',
          String(targetDuration),
          '-codec:a',
          'libmp3lame',
          '-b:a',
          '128k',
          outMp3Path,
        ]);
      } catch {
        // Fallback to WAV output if MP3 encoder isn't compiled into ffmpeg
        finalPath = outWavPath;
        finalMime = 'audio/wav';
        await execFileAsync('/usr/bin/ffmpeg', [
          '-y',
          '-i',
          voiceRawPath,
          '-i',
          bgPath,
          '-filter_complex',
          `[0:a]adelay=700|700,apad=whole_dur=${targetDuration}[v];[1:a]volume=0.12[bg];[v][bg]amix=inputs=2:duration=first:dropout_transition=2[out]`,
          '-map',
          '[out]',
          '-t',
          String(targetDuration),
          finalPath,
        ]);
      }

      if (!fs.existsSync(finalPath)) {
        throw new Error('Mixed welcome audio file was not produced on disk.');
      }

      const stats = fs.statSync(finalPath);
      if (stats.size < 8192) {
        throw new Error('Generated welcome audio file failed validation (< 8 KB).');
      }

      const probedDuration = await probeAudioDuration(finalPath);
      if (!probedDuration) {
        throw new Error('Generated welcome audio file failed ffprobe playable stream check.');
      }
      const durationSec = probedDuration;
      const updated = db.updateWelcomeConfig({
        audioScript: script,
        audioFilename: path.basename(finalPath),
        audioMime: finalMime,
        audioDurationSec: durationSec,
        audioSizeBytes: stats.size,
        audioHasVoiceNarration: true,
        audioSource: 'gemini-tts-mixed',
        audioStatus: 'ready',
        audioError: null,
        audioUpdatedAt: Date.now(),
      });

      db.addLog({
        level: 'success',
        source: 'welcome',
        message: `Generated real welcome audio "${path.basename(finalPath)}" (${durationSec}s, ${Math.round(stats.size / 1024)} KB) with voice narration + background synth.`,
      });

      return { ok: true, config: updated };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Welcome audio generation failed.';
      const updated = db.updateWelcomeConfig({
        audioScript: script,
        audioStatus: 'failed',
        audioError: msg,
        audioHasVoiceNarration: false,
      });
      db.addLog({
        level: 'error',
        source: 'welcome',
        message: `Welcome audio generation failed: ${msg}`,
      });
      return { ok: false, config: updated, error: msg };
    } finally {
      for (const tmp of [voiceRawPath, bgPath]) {
        try {
          if (fs.existsSync(tmp)) fs.unlinkSync(tmp);
        } catch {
          // ignore cleanup failure
        }
      }
    }
  }

  async saveCustomWelcomeAudio(buffer: Buffer, originalName: string, mimeType: string): Promise<WelcomeConfig> {
    if (buffer.byteLength < 1024 || buffer.byteLength > 20 * 1024 * 1024) {
      throw new Error('Welcome audio upload must be between 1 KB and 20 MB.');
    }
    const ext = path.extname(originalName).toLowerCase();
    if (!['.mp3', '.wav', '.ogg', '.m4a'].includes(ext)) {
      throw new Error('Supported welcome audio formats: .mp3, .wav, .ogg, .m4a');
    }

    const dir = getWelcomeMediaDir();
    const safeFilename = `bwd_welcome_custom${ext}`;
    const targetPath = path.resolve(dir, safeFilename);
    if (!targetPath.startsWith(dir + path.sep)) {
      throw new Error('Invalid welcome audio path.');
    }

    fs.writeFileSync(targetPath, buffer);
    const durationSec = await probeAudioDuration(targetPath);
    const updated = db.updateWelcomeConfig({
      audioFilename: safeFilename,
      audioMime: mimeType || (ext === '.mp3' ? 'audio/mpeg' : ext === '.ogg' ? 'audio/ogg' : 'audio/wav'),
      audioDurationSec: durationSec,
      audioSizeBytes: buffer.byteLength,
      audioHasVoiceNarration: true,
      audioSource: 'custom-upload',
      audioStatus: 'ready',
      audioError: null,
      audioUpdatedAt: Date.now(),
    });

    db.addLog({
      level: 'success',
      source: 'welcome',
      message: `Saved custom welcome audio "${safeFilename}" (${Math.round(buffer.byteLength / 1024)} KB).`,
    });
    return updated;
  }

  async synthesizeVoiceClipWav(
    text: string,
    voiceName: 'Charon' | 'Kore' | 'Puck' | 'Fenrir' | 'Aoede' = 'Charon'
  ): Promise<{ ok: true; buffer: Buffer; mime: string } | { ok: false; missingApiKey: boolean; error: string }> {
    const cleanText = text.trim().slice(0, 800);
    if (!cleanText) {
      return { ok: false, missingApiKey: false, error: 'Voice script text is required.' };
    }
    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
      return {
        ok: false,
        missingApiKey: true,
        error:
          'GEMINI_API_KEY is not configured. Add GEMINI_API_KEY in server environment variables to synthesize server Gemini TTS voice clips, or use Browser Speech Preview and the Web Audio SFX pads.',
      };
    }

    try {
      const ttsClient = new GoogleGenAI({
        apiKey,
        apiVersion: 'v1beta',
        httpOptions: {
          headers: { 'User-Agent': 'aistudio-build' },
        },
      });
      const response = await ttsClient.models.generateContent({
        model: 'gemini-3.8-flash-lite-tts',
        contents: `Speak clearly with crisp broadcast diction:\n\n${cleanText}`,
        config: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName },
            },
          },
        },
      });
      const parts = response.candidates?.[0]?.content?.parts || [];
      const audioPart = parts.find((p) => p.inlineData?.data);
      if (!audioPart?.inlineData?.data) {
        return { ok: false, missingApiKey: false, error: 'TTS model returned no audio stream.' };
      }
      const rawBuf = Buffer.from(audioPart.inlineData.data, 'base64');
      const rawMime = (audioPart.inlineData.mimeType || '').toLowerCase();
      if (rawBuf.byteLength < 512) {
        return { ok: false, missingApiKey: false, error: 'TTS audio output was unexpectedly short.' };
      }
      if (rawMime.includes('l16') || rawMime.includes('pcm') || !rawBuf.subarray(0, 4).equals(Buffer.from('RIFF'))) {
        const rateMatch = /rate=(\d+)/.exec(rawMime);
        const sampleRate = rateMatch ? Number(rateMatch[1]) : 24000;
        const header = createWavHeader(rawBuf.byteLength, sampleRate, 1, 16);
        return { ok: true, buffer: Buffer.concat([header, rawBuf]), mime: 'audio/wav' };
      }
      return { ok: true, buffer: rawBuf, mime: 'audio/wav' };
    } catch (err) {
      return {
        ok: false,
        missingApiKey: false,
        error: err instanceof Error ? err.message : 'TTS voice synthesis failed.',
      };
    }
  }
}

export const welcomeAudioEngine = new WelcomeAudioEngine();
