import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  Bell,
  Mic,
  Music,
  Pause,
  Play,
  Radio,
  Repeat,
  Square,
  Volume2,
  VolumeX,
  Waves,
} from 'lucide-react';
import type { AudioTrack, WelcomePreview } from '../types';

export type SoundboardFilter = 'all' | 'voice' | 'sfx' | 'tracks';

export type SynthSfxId =
  | 'dm_ping'
  | 'live_update'
  | 'pair_success'
  | 'anti_delete_alert'
  | 'security_warn'
  | 'boot_scanner';

interface SynthSfxPreset {
  id: SynthSfxId;
  title: string;
  subtitle: string;
  durationLabel: string;
}

const SYNTH_SFX_PRESETS: SynthSfxPreset[] = [
  {
    id: 'dm_ping',
    title: 'Incoming WhatsApp DM Ping',
    subtitle: 'Instant paired message notification tone',
    durationLabel: '0.4s',
  },
  {
    id: 'live_update',
    title: 'Live Update Broadcast Chime',
    subtitle: 'Sent when live CMS / DM alerts dispatch',
    durationLabel: '0.7s',
  },
  {
    id: 'pair_success',
    title: '8-Digit Pairing Connected',
    subtitle: 'Multi-device handshake confirmed chord',
    durationLabel: '0.8s',
  },
  {
    id: 'anti_delete_alert',
    title: 'Anti-Delete Recovery Alert',
    subtitle: 'In-chat deleted media restoration alert',
    durationLabel: '0.6s',
  },
  {
    id: 'security_warn',
    title: 'Anti-Spam Strike Warning',
    subtitle: '3-strike misuse / permission guard tone',
    durationLabel: '0.5s',
  },
  {
    id: 'boot_scanner',
    title: 'Boot Optical Scanner Sweep',
    subtitle: '10s startup telemetry radar pulse',
    durationLabel: '0.9s',
  },
];

const VOICE_SCRIPT_PRESETS: Array<{ label: string; text: string }> = [
  {
    label: 'Away Assistant',
    text: 'BWD-XMD V4 Away Assistant active. Owner George Bush is currently unavailable; your message has been logged safely.',
  },
  {
    label: 'Live Update Alert',
    text: 'BWD-XMD V4 live update broadcast complete. All paired WhatsApp DM channels have received the latest release alert.',
  },
  {
    label: 'Anti-Delete Active',
    text: 'Anti-delete protection verified. Deleted messages and media are recovered automatically in chat.',
  },
  {
    label: 'Download Verified',
    text: 'Twenty-source smart download match verified. Dispatching exact requested media attachment to WhatsApp.',
  },
];

interface Props {
  authToken: string;
  tracks: AudioTrack[];
  welcome: WelcomePreview | null;
  compact?: boolean;
  onClose?: () => void;
}

interface ActiveMediaItem {
  id: string;
  kind: 'voice' | 'sfx' | 'track';
  title: string;
  subtitle: string;
  src?: string;
}

function formatClock(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const whole = Math.floor(sec);
  const mins = Math.floor(whole / 60);
  const rem = whole % 60;
  return `${mins}:${String(rem).padStart(2, '0')}`;
}

export const SoundEffectsPlayerWidget: React.FC<Props> = ({
  authToken,
  tracks,
  welcome,
  compact = false,
  onClose,
}) => {
  const [filter, setFilter] = useState<SoundboardFilter>('all');
  const [activeItem, setActiveItem] = useState<ActiveMediaItem | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [loop, setLoop] = useState(false);
  const [volume, setVolume] = useState(0.85);
  const [muted, setMuted] = useState(false);
  const [playbackRate, setPlaybackRate] = useState<0.85 | 1 | 1.25>(1);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);

  const [voicePrompt, setVoicePrompt] = useState(VOICE_SCRIPT_PRESETS[0].text);
  const [voiceActor, setVoiceActor] = useState<'Charon' | 'Kore' | 'Puck' | 'Fenrir' | 'Aoede'>('Charon');
  const [geminiTtsConfigured, setGeminiTtsConfigured] = useState<boolean | null>(null);
  const [ttsGenerating, setTtsGenerating] = useState(false);
  const [customVoiceClipUrl, setCustomVoiceClipUrl] = useState<string | null>(null);
  const [speechActive, setSpeechActive] = useState(false);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [errorNotice, setErrorNotice] = useState<string | null>(null);

  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const masterGainRef = useRef<GainNode | null>(null);
  const mediaSourceConnectedRef = useRef(false);
  const sfxTimerRef = useRef<number | null>(null);
  const speechPulseTimerRef = useRef<number | null>(null);

  // Load soundboard capabilities from backend
  useEffect(() => {
    let active = true;
    fetch('/api/soundboard/catalog', {
      headers: { Authorization: `Bearer ${authToken}` },
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { geminiTtsConfigured?: boolean } | null) => {
        if (active && data) {
          setGeminiTtsConfigured(Boolean(data.geminiTtsConfigured));
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [authToken]);

  const ensureAudioGraph = useCallback(async () => {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    if (!audioCtxRef.current || audioCtxRef.current.state === 'closed') {
      const ctx = new AudioCtx();
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 64;
      analyser.smoothingTimeConstant = 0.78;
      const gain = ctx.createGain();
      gain.gain.value = muted ? 0 : volume;
      analyser.connect(gain);
      gain.connect(ctx.destination);
      audioCtxRef.current = ctx;
      analyserRef.current = analyser;
      masterGainRef.current = gain;
      mediaSourceConnectedRef.current = false;
    }

    if (audioCtxRef.current.state === 'suspended') {
      await audioCtxRef.current.resume().catch(() => {});
    }

    if (audioElRef.current && !mediaSourceConnectedRef.current && analyserRef.current) {
      try {
        const srcNode = audioCtxRef.current.createMediaElementSource(audioElRef.current);
        srcNode.connect(analyserRef.current);
        mediaSourceConnectedRef.current = true;
      } catch {
        // Fallback if browser already bound the media element
      }
    }

    return {
      ctx: audioCtxRef.current,
      analyser: analyserRef.current,
      gain: masterGainRef.current,
    };
  }, [muted, volume]);

  // Keep master gain synced with volume / mute
  useEffect(() => {
    if (masterGainRef.current && audioCtxRef.current) {
      masterGainRef.current.gain.setTargetAtTime(
        muted ? 0 : volume,
        audioCtxRef.current.currentTime,
        0.02
      );
    }
    if (audioElRef.current) {
      audioElRef.current.volume = muted ? 0 : volume;
      audioElRef.current.muted = muted;
    }
  }, [muted, volume]);

  useEffect(() => {
    if (audioElRef.current) {
      audioElRef.current.playbackRate = playbackRate;
      audioElRef.current.loop = loop;
    }
  }, [loop, playbackRate]);

  // Real-time frequency bar spectrum visualizer
  useEffect(() => {
    let rafId = 0;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx2d = canvas.getContext('2d');
    if (!ctx2d) return;

    const bars = 32;
    const freqData = new Uint8Array(bars);

    const draw = () => {
      const width = canvas.width;
      const height = canvas.height;
      ctx2d.clearRect(0, 0, width, height);

      if (analyserRef.current) {
        analyserRef.current.getByteFrequencyData(freqData);
      } else {
        freqData.fill(0);
      }

      const barGap = 3;
      const barWidth = Math.max(3, (width - barGap * (bars - 1)) / bars);

      for (let i = 0; i < bars; i += 1) {
        let magnitude = freqData[i] / 255;
        if (speechActive && magnitude < 0.08) {
          // Visual modulation when Browser SpeechSynthesis outputs outside WebAudio graph
          magnitude = 0.24 + 0.45 * Math.abs(Math.sin(performance.now() * 0.012 + i * 0.65));
        }
        const barH = Math.max(3, Math.round(magnitude * (height - 6)));
        const x = i * (barWidth + barGap);
        const y = height - barH;

        ctx2d.fillStyle =
          i % 3 === 0 ? '#00E5FF' : i % 3 === 1 ? '#38BDF8' : '#A020F0';
        ctx2d.fillRect(x, y, barWidth, barH);
      }

      rafId = window.requestAnimationFrame(draw);
    };

    rafId = window.requestAnimationFrame(draw);
    return () => window.cancelAnimationFrame(rafId);
  }, [speechActive]);

  const stopAllPlayback = useCallback(() => {
    if (sfxTimerRef.current !== null) {
      window.clearTimeout(sfxTimerRef.current);
      sfxTimerRef.current = null;
    }
    if (speechPulseTimerRef.current !== null) {
      window.clearTimeout(speechPulseTimerRef.current);
      speechPulseTimerRef.current = null;
    }
    if (audioElRef.current) {
      audioElRef.current.pause();
      audioElRef.current.currentTime = 0;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setSpeechActive(false);
    setIsPlaying(false);
    setCurrentTime(0);
  }, []);

  useEffect(() => {
    return () => {
      stopAllPlayback();
      if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
        void audioCtxRef.current.close().catch(() => {});
      }
    };
  }, [stopAllPlayback]);

  // Real-time Web Audio Synthesizer for bot notification & system SFX
  const playSynthSfx = useCallback(
    async (preset: SynthSfxPreset) => {
      stopAllPlayback();
      setErrorNotice(null);
      setStatusNotice(null);
      const graph = await ensureAudioGraph();
      if (!graph || !graph.analyser) {
        setErrorNotice('Web Audio API is unavailable in this browser environment.');
        return;
      }
      const { ctx, analyser } = graph;
      const now = ctx.currentTime;

      const scheduleTone = (
        freqStart: number,
        freqEnd: number,
        startOffset: number,
        dur: number,
        type: OscillatorType = 'sine',
        peakGain = 0.25
      ) => {
        const osc = ctx.createOscillator();
        const env = ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freqStart, now + startOffset);
        if (freqEnd !== freqStart) {
          osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + startOffset + dur);
        }
        env.gain.setValueAtTime(0.0001, now + startOffset);
        env.gain.exponentialRampToValueAtTime(peakGain, now + startOffset + 0.015);
        env.gain.exponentialRampToValueAtTime(0.0001, now + startOffset + dur);
        osc.connect(env);
        env.connect(analyser);
        osc.start(now + startOffset);
        osc.stop(now + startOffset + dur + 0.02);
      };

      let totalMs = 600;
      if (preset.id === 'dm_ping') {
        scheduleTone(880, 880, 0, 0.14, 'sine', 0.26);
        scheduleTone(1318.5, 1318.5, 0.11, 0.26, 'sine', 0.28);
        totalMs = 420;
      } else if (preset.id === 'live_update') {
        scheduleTone(523.25, 523.25, 0, 0.22, 'triangle', 0.22);
        scheduleTone(659.25, 659.25, 0.09, 0.24, 'triangle', 0.22);
        scheduleTone(1046.5, 1046.5, 0.18, 0.42, 'sine', 0.26);
        totalMs = 680;
      } else if (preset.id === 'pair_success') {
        [440, 554.37, 659.25, 880].forEach((f, idx) => {
          scheduleTone(f, f, idx * 0.08, 0.28, 'sine', 0.22);
        });
        totalMs = 760;
      } else if (preset.id === 'anti_delete_alert') {
        scheduleTone(740, 987.77, 0, 0.18, 'triangle', 0.24);
        scheduleTone(987.77, 740, 0.2, 0.24, 'triangle', 0.22);
        scheduleTone(1174.66, 1174.66, 0.36, 0.22, 'sine', 0.2);
        totalMs = 620;
      } else if (preset.id === 'security_warn') {
        scheduleTone(310, 220, 0, 0.18, 'sawtooth', 0.14);
        scheduleTone(280, 190, 0.21, 0.24, 'sawtooth', 0.14);
        totalMs = 500;
      } else if (preset.id === 'boot_scanner') {
        scheduleTone(360, 1480, 0, 0.36, 'sawtooth', 0.12);
        scheduleTone(1480, 520, 0.36, 0.38, 'sawtooth', 0.1);
        scheduleTone(1760, 1180, 0.05, 0.12, 'sine', 0.16);
        totalMs = 820;
      }

      setActiveItem({
        id: preset.id,
        kind: 'sfx',
        title: preset.title,
        subtitle: preset.subtitle,
      });
      setIsPlaying(true);
      setDuration(totalMs / 1000);
      setCurrentTime(0);

      sfxTimerRef.current = window.setTimeout(() => {
        setIsPlaying(false);
        setCurrentTime(totalMs / 1000);
      }, totalMs);
    },
    [ensureAudioGraph, stopAllPlayback]
  );

  // Play HTMLAudioElement source (Welcome audio, Gemini TTS WAV, or Menu Audio MP3)
  const playAudioUrl = useCallback(
    async (item: ActiveMediaItem) => {
      if (!item.src || !audioElRef.current) return;
      stopAllPlayback();
      setErrorNotice(null);
      setStatusNotice(null);
      await ensureAudioGraph();

      const el = audioElRef.current;
      el.src = item.src;
      el.playbackRate = playbackRate;
      el.loop = loop;
      el.volume = muted ? 0 : volume;
      el.muted = muted;

      setActiveItem(item);
      try {
        await el.play();
        setIsPlaying(true);
      } catch (err) {
        setIsPlaying(false);
        setErrorNotice(
          err instanceof Error ? err.message : 'Unable to stream selected audio track.'
        );
      }
    },
    [ensureAudioGraph, loop, muted, playbackRate, stopAllPlayback, volume]
  );

  // Server Gemini TTS Voice Clip Generator
  const handleSynthesizeServerVoice = async () => {
    const cleanText = voicePrompt.trim();
    if (!cleanText) {
      setErrorNotice('Enter voice script text to audition.');
      return;
    }
    setTtsGenerating(true);
    setErrorNotice(null);
    setStatusNotice(null);
    try {
      const res = await fetch('/api/soundboard/tts', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ text: cleanText, voiceName: voiceActor }),
      });
      const data = (await res.json()) as {
        error?: string;
        missingApiKey?: boolean;
        url?: string;
        voiceName?: string;
        sizeBytes?: number;
      };
      if (!res.ok || !data.url) {
        if (data.missingApiKey) {
          setGeminiTtsConfigured(false);
        }
        setErrorNotice(data.error || 'Voice synthesis failed.');
        return;
      }
      setGeminiTtsConfigured(true);
      setCustomVoiceClipUrl(data.url);
      setStatusNotice(
        `Synthesized ${voiceActor} voice clip (${Math.round((data.sizeBytes || 0) / 1024)} KB WAV).`
      );
      await playAudioUrl({
        id: `tts-${Date.now()}`,
        kind: 'voice',
        title: `Bot Voice Clip (${data.voiceName || voiceActor})`,
        subtitle: cleanText.slice(0, 72),
        src: data.url,
      });
    } catch {
      setErrorNotice('Network error contacting /api/soundboard/tts.');
    } finally {
      setTtsGenerating(false);
    }
  };

  // Real-time local Web Speech API preview (clearly labeled as local browser speech preview)
  const handleBrowserSpeechPreview = () => {
    const cleanText = voicePrompt.trim();
    if (!cleanText) {
      setErrorNotice('Enter a bot voice script first.');
      return;
    }
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      setErrorNotice('Browser SpeechSynthesis is unavailable on this device.');
      return;
    }

    stopAllPlayback();
    setErrorNotice(null);
    setStatusNotice('Playing real-time Browser Speech Preview.');

    const utterance = new SpeechSynthesisUtterance(cleanText);
    utterance.rate = playbackRate;
    utterance.volume = muted ? 0 : volume;
    utterance.onstart = () => {
      setSpeechActive(true);
      setIsPlaying(true);
    };
    utterance.onend = () => {
      setSpeechActive(false);
      setIsPlaying(false);
    };
    utterance.onerror = () => {
      setSpeechActive(false);
      setIsPlaying(false);
    };

    setActiveItem({
      id: 'browser-speech',
      kind: 'voice',
      title: 'Local Browser Speech Preview',
      subtitle: cleanText.slice(0, 72),
    });
    window.speechSynthesis.speak(utterance);
  };

  const togglePlayPause = () => {
    const el = audioElRef.current;
    if (!activeItem) return;
    if (activeItem.kind === 'sfx') {
      const preset = SYNTH_SFX_PRESETS.find((p) => p.id === activeItem.id);
      if (preset) void playSynthSfx(preset);
      return;
    }
    if (activeItem.id === 'browser-speech') {
      if (isPlaying) {
        stopAllPlayback();
      } else {
        handleBrowserSpeechPreview();
      }
      return;
    }
    if (!el || !activeItem.src) return;
    if (el.paused) {
      void ensureAudioGraph().then(() => el.play()).then(() => setIsPlaying(true)).catch(() => {});
    } else {
      el.pause();
      setIsPlaying(false);
    }
  };

  const welcomeAudioItem: ActiveMediaItem | null = useMemo(() => {
    if (!welcome?.audioReady) return null;
    return {
      id: 'welcome-narration',
      kind: 'voice',
      title: 'First-Pairing Welcome Voice Clip',
      subtitle: `${welcome.audioFilename || 'welcome audio'} · ${welcome.audioDurationSec ?? '—'}s`,
      src: `/api/welcome/audio/file?token=${encodeURIComponent(authToken)}`,
    };
  }, [authToken, welcome?.audioDurationSec, welcome?.audioFilename, welcome?.audioReady]);

  const showVoiceSection = filter === 'all' || filter === 'voice';
  const showSfxSection = filter === 'all' || filter === 'sfx';
  const showTracksSection = filter === 'all' || filter === 'tracks';

  return (
    <section
      aria-label="Interactive Sound Effects and Voice Audition Player"
      className="rounded-xl border border-[#00E5FF]/35 bg-[#080B20] p-5 space-y-5"
    >
      {/* Hidden shared HTML5 audio element connected to AnalyserNode */}
      <audio
        ref={audioElRef}
        onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) => setDuration(e.currentTarget.duration || 0)}
        onEnded={() => {
          if (!loop) setIsPlaying(false);
        }}
        className="hidden"
      />

      {/* Top Header & Category Filters */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-4 border-b border-white/10">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-lg border border-[#00E5FF]/40 bg-[#050510] flex items-center justify-center shrink-0">
            <Waves className="w-5 h-5 text-[#00E5FF]" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base font-display font-semibold text-white">
                Sound Effects &amp; Voice Audition Studio
              </h2>
              <span className="px-2 py-0.5 rounded bg-[#00E5FF]/15 border border-[#00E5FF]/35 text-[10px] font-mono text-[#00E5FF] uppercase">
                Real-Time Deck
              </span>
            </div>
            <p className="text-xs text-[#C0C0C0]/80 mt-0.5">
              Audition bot voice clips, notification alerts, and all {tracks.length} attached menu MP3 tracks with live spectrum telemetry.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              { id: 'all', label: 'All Audio' },
              { id: 'voice', label: 'Voice Clips' },
              { id: 'sfx', label: 'Notifications & SFX' },
              { id: 'tracks', label: `Menu Tracks (${tracks.length})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap cursor-pointer ${
                filter === tab.id
                  ? 'bg-[#00E5FF] text-[#050510] font-semibold'
                  : 'bg-[#050510] border border-white/15 text-[#C0C0C0] hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 rounded-lg border border-white/15 text-xs text-[#C0C0C0] hover:text-white cursor-pointer"
            >
              Hide
            </button>
          )}
        </div>
      </div>

      {/* Live Master Transport & Spectrum Visualizer */}
      <div className="rounded-xl border border-white/10 bg-[#050510] p-4 space-y-3">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex items-center gap-2 text-[11px] font-mono text-[#00E5FF] uppercase">
              <Radio className="w-3.5 h-3.5 shrink-0" />
              <span>
                {activeItem
                  ? `${activeItem.kind.toUpperCase()} · ${isPlaying ? 'PLAYING' : 'PAUSED / READY'}`
                  : 'DECK STANDBY — SELECT A VOICE CLIP OR SFX PAD'}
              </span>
            </div>
            <p className="text-sm font-display font-semibold text-white truncate">
              {activeItem?.title || 'No audio clip loaded'}
            </p>
            <p className="text-xs text-[#C0C0C0]/75 truncate">
              {activeItem?.subtitle || 'Click any notification pad, voice trigger, or track below to audition immediately.'}
            </p>
          </div>

          <canvas
            ref={canvasRef}
            width={280}
            height={54}
            aria-label="Live audio spectrum frequency visualizer"
            className="w-full md:w-[280px] h-[54px] rounded-lg border border-white/10 bg-[#080B20] shrink-0"
          />
        </div>

        {/* Timeline Scrubber + Transport Controls */}
        <div className="flex flex-wrap items-center gap-3 pt-1">
          <button
            type="button"
            disabled={!activeItem}
            onClick={togglePlayPause}
            aria-label={isPlaying ? 'Pause audio' : 'Play audio'}
            className="w-9 h-9 rounded-lg bg-[#00E5FF] text-[#050510] flex items-center justify-center disabled:opacity-40 hover:bg-[#33ECFF] cursor-pointer shrink-0"
          >
            {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={stopAllPlayback}
            aria-label="Stop playback"
            className="w-9 h-9 rounded-lg border border-white/15 bg-[#080B20] text-[#E6ECF5] flex items-center justify-center hover:border-[#FF00AA] cursor-pointer shrink-0"
          >
            <Square className="w-3.5 h-3.5" />
          </button>

          <div className="flex-1 min-w-[160px] flex items-center gap-2.5">
            <span className="text-[11px] font-mono text-[#C0C0C0] tabular-nums w-10 text-right">
              {formatClock(currentTime)}
            </span>
            <input
              type="range"
              min={0}
              max={duration > 0 ? duration : 1}
              step={0.1}
              value={Math.min(currentTime, duration > 0 ? duration : 1)}
              disabled={!activeItem?.src || duration <= 0}
              onChange={(e) => {
                const next = Number(e.target.value);
                if (audioElRef.current) {
                  audioElRef.current.currentTime = next;
                  setCurrentTime(next);
                }
              }}
              aria-label="Seek timeline"
              className="flex-1 accent-[#00E5FF] cursor-pointer"
            />
            <span className="text-[11px] font-mono text-[#C0C0C0]/75 tabular-nums w-10">
              {formatClock(duration)}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setMuted((m) => !m)}
              aria-label={muted ? 'Unmute audio' : 'Mute audio'}
              className="p-2 rounded-lg border border-white/15 text-[#C0C0C0] hover:text-white cursor-pointer"
            >
              {muted ? <VolumeX className="w-3.5 h-3.5 text-[#FF00AA]" /> : <Volume2 className="w-3.5 h-3.5 text-[#00E5FF]" />}
            </button>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={muted ? 0 : volume}
              onChange={(e) => {
                const next = Number(e.target.value);
                setVolume(next);
                if (next > 0 && muted) setMuted(false);
              }}
              aria-label="Master volume"
              className="w-20 accent-[#00E5FF] cursor-pointer"
            />
          </div>

          <button
            type="button"
            onClick={() => setLoop((l) => !l)}
            title="Toggle Loop"
            className={`px-2.5 h-9 rounded-lg border text-xs font-mono inline-flex items-center gap-1 cursor-pointer shrink-0 ${
              loop
                ? 'border-[#39FF14]/50 bg-[#39FF14]/15 text-[#39FF14]'
                : 'border-white/15 text-[#C0C0C0] hover:text-white'
            }`}
          >
            <Repeat className="w-3.5 h-3.5" />
            <span>Loop</span>
          </button>

          <select
            value={playbackRate}
            onChange={(e) => setPlaybackRate(Number(e.target.value) as 0.85 | 1 | 1.25)}
            aria-label="Playback speed"
            className="h-9 px-2.5 rounded-lg bg-[#080B20] border border-white/15 text-xs font-mono text-white cursor-pointer"
          >
            <option value={0.85}>0.85x</option>
            <option value={1}>1.0x</option>
            <option value={1.25}>1.25x</option>
          </select>
        </div>
      </div>

      {(statusNotice || errorNotice) && (
        <div
          className={`rounded-lg border px-3.5 py-2.5 text-xs ${
            errorNotice
              ? 'border-[#FF00AA]/40 bg-[#FF00AA]/10 text-[#FF88CC]'
              : 'border-[#39FF14]/40 bg-[#39FF14]/10 text-[#B8FFB0]'
          }`}
        >
          {errorNotice || statusNotice}
        </div>
      )}

      {/* Section 1: Bot Voice Clips & Real-Time TTS Audition */}
      {showVoiceSection && (
        <div className="rounded-xl border border-white/10 bg-[#050510] p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Mic className="w-4 h-4 text-[#00E5FF]" />
              <h3 className="text-sm font-display font-semibold text-white">
                Bot Voice Clips &amp; AI Speech Audition
              </h3>
            </div>
            <span className="text-[11px] font-mono text-[#C0C0C0]/75">
              {geminiTtsConfigured === true
                ? 'Server Gemini TTS: READY'
                : geminiTtsConfigured === false
                  ? 'Server Gemini TTS: Key not set (Browser Speech active)'
                  : 'Checking TTS readiness...'}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="rounded-lg border border-white/10 bg-[#080B20] p-3 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-white">Welcome System Voice Narration</p>
                <p className="text-[11px] text-[#C0C0C0]/75 truncate">
                  {welcome?.audioReady
                    ? `${welcome.audioFilename} (${welcome.audioDurationSec ?? '—'}s)`
                    : 'Not yet generated — open WELCOME SYSTEM to upload or generate'}
                </p>
              </div>
              <button
                type="button"
                disabled={!welcomeAudioItem}
                onClick={() => welcomeAudioItem && void playAudioUrl(welcomeAudioItem)}
                className="px-3 py-1.5 rounded-lg bg-[#00E5FF] text-[#050510] text-xs font-semibold disabled:opacity-40 whitespace-nowrap shrink-0 cursor-pointer"
              >
                Audition
              </button>
            </div>

            <div className="rounded-lg border border-white/10 bg-[#080B20] p-3 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-white">Last Synthesized Voice Clip</p>
                <p className="text-[11px] text-[#C0C0C0]/75 truncate">
                  {customVoiceClipUrl
                    ? `Ready in session · Voice ${voiceActor}`
                    : 'Generate a custom voice clip below to audition'}
                </p>
              </div>
              <button
                type="button"
                disabled={!customVoiceClipUrl}
                onClick={() =>
                  customVoiceClipUrl &&
                  void playAudioUrl({
                    id: 'custom-voice-replay',
                    kind: 'voice',
                    title: `Custom Voice (${voiceActor})`,
                    subtitle: voicePrompt.slice(0, 72),
                    src: customVoiceClipUrl,
                  })
                }
                className="px-3 py-1.5 rounded-lg border border-[#00E5FF]/50 text-[#00E5FF] text-xs font-semibold disabled:opacity-40 whitespace-nowrap shrink-0 cursor-pointer"
              >
                Replay
              </button>
            </div>
          </div>

          {!compact && (
            <div className="space-y-2.5 pt-1">
              <div className="flex flex-wrap gap-1.5">
                {VOICE_SCRIPT_PRESETS.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => setVoicePrompt(preset.text)}
                    className="px-2.5 py-1 rounded bg-[#080B20] border border-white/10 hover:border-[#00E5FF]/50 text-[11px] text-[#E6ECF5] cursor-pointer"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
              <div className="flex flex-col sm:flex-row gap-2.5">
                <input
                  type="text"
                  value={voicePrompt}
                  onChange={(e) => setVoicePrompt(e.target.value)}
                  placeholder="Type bot voice line to audition..."
                  className="flex-1 h-9 px-3 rounded-lg bg-[#080B20] border border-white/15 text-xs text-white focus:outline-none focus:border-[#00E5FF]"
                />
                <select
                  value={voiceActor}
                  onChange={(e) => setVoiceActor(e.target.value as typeof voiceActor)}
                  aria-label="Gemini Voice Persona"
                  className="h-9 px-2.5 rounded-lg bg-[#080B20] border border-white/15 text-xs font-mono text-white cursor-pointer"
                >
                  <option value="Charon">Voice: Charon</option>
                  <option value="Kore">Voice: Kore</option>
                  <option value="Puck">Voice: Puck</option>
                  <option value="Fenrir">Voice: Fenrir</option>
                  <option value="Aoede">Voice: Aoede</option>
                </select>
                <button
                  type="button"
                  disabled={ttsGenerating}
                  onClick={() => void handleSynthesizeServerVoice()}
                  className="h-9 px-3 rounded-lg bg-[#A020F0] text-white text-xs font-semibold hover:bg-[#B238FF] disabled:opacity-45 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {ttsGenerating ? 'Synthesizing...' : 'Synthesize AI Voice'}
                </button>
                <button
                  type="button"
                  onClick={handleBrowserSpeechPreview}
                  className="h-9 px-3 rounded-lg border border-white/20 bg-[#080B20] text-xs font-medium text-[#E6ECF5] hover:border-[#00E5FF] whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Browser Speech Preview
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Section 2: Real-Time Notification & System SFX Pads */}
      {showSfxSection && (
        <div className="space-y-2.5">
          <div className="flex items-center gap-2">
            <Bell className="w-4 h-4 text-[#A020F0]" />
            <h3 className="text-sm font-display font-semibold text-white">
              Notification &amp; System Sound Effects
            </h3>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-2.5">
            {SYNTH_SFX_PRESETS.map((preset) => {
              const active = activeItem?.id === preset.id && isPlaying;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => void playSynthSfx(preset)}
                  className={`p-3 rounded-lg border text-left transition-colors flex items-center justify-between gap-2.5 cursor-pointer ${
                    active
                      ? 'border-[#00E5FF] bg-[#00E5FF]/15'
                      : 'border-white/10 bg-[#050510] hover:border-[#00E5FF]/45'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-white truncate">{preset.title}</p>
                    <p className="text-[11px] text-[#C0C0C0]/75 truncate">{preset.subtitle}</p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="text-[10px] font-mono text-[#C0C0C0]/70 tabular-nums">
                      {preset.durationLabel}
                    </span>
                    <span className="w-7 h-7 rounded-md bg-[#080B20] border border-white/15 flex items-center justify-center text-[#00E5FF]">
                      {active ? <Activity className="w-3.5 h-3.5" /> : <Play className="w-3 h-3" />}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Section 3: Attached Bot Menu Audio Tracks */}
      {showTracksSection && (
        <div className="space-y-2.5">
          <div className="flex items-center gap-2">
            <Music className="w-4 h-4 text-[#39FF14]" />
            <h3 className="text-sm font-display font-semibold text-white">
              Attached Menu Audio Tracks ({tracks.length})
            </h3>
          </div>
          {tracks.length === 0 ? (
            <p className="text-xs text-[#C0C0C0]/70">No audio tracks loaded yet.</p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {tracks.map((track) => {
                const trackUrl = `/media/audio/${encodeURIComponent(track.filename)}`;
                const active = activeItem?.id === track.id && isPlaying;
                return (
                  <div
                    key={track.id}
                    className={`p-3 rounded-lg border flex items-center justify-between gap-3 ${
                      active
                        ? 'border-[#39FF14]/60 bg-[#39FF14]/10'
                        : 'border-white/10 bg-[#050510]'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-white truncate">{track.title}</p>
                      <p className="text-[10px] font-mono text-[#C0C0C0]/70 uppercase truncate">
                        {(track.region || track.category).toUpperCase()} · {(track.season || 'all').toUpperCase()} · {formatClock(track.durationSec)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        void playAudioUrl({
                          id: track.id,
                          kind: 'track',
                          title: track.title,
                          subtitle: `${track.filename} · ${(track.region || track.category).toUpperCase()} (${formatClock(track.durationSec)})`,
                          src: trackUrl,
                        })
                      }
                      className="px-3 py-1.5 rounded-lg bg-[#080B20] border border-white/15 hover:border-[#00E5FF] text-xs font-medium text-[#00E5FF] whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {active ? 'Playing' : 'Play'}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </section>
  );
};
