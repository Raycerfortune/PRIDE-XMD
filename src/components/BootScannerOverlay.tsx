import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ShieldCheck, Volume2, VolumeX, ArrowRight } from 'lucide-react';

interface BootScannerOverlayProps {
  durationMs?: number;
  onComplete: () => void;
}

const BOOT_PHASES: Array<{ threshold: number; label: string; detail: string }> = [
  { threshold: 0, label: 'Kernel & AES-256 Vault', detail: 'Initializing cryptographic workspace and owner identity' },
  { threshold: 20, label: '260 Command Registry', detail: 'Mounting 16 automation modules and strict menu audio lock' },
  { threshold: 45, label: '20-Source Smart Engine', detail: 'Verifying media adapters, confidence scoring, and MIME guards' },
  { threshold: 70, label: 'Attached Media & Voice', detail: 'Preparing 16 display banners, audio deck, and away assistant' },
  { threshold: 90, label: 'BWD-XMD V4 Ready', detail: 'Finalizing optical security scan — George Bush (Owner & Dev)' },
];

function getPhaseForPct(pct: number) {
  let current = BOOT_PHASES[0];
  for (const phase of BOOT_PHASES) {
    if (pct >= phase.threshold) {
      current = phase;
    }
  }
  return current;
}

export const BootScannerOverlay: React.FC<BootScannerOverlayProps> = ({
  durationMs = 10_000,
  onComplete,
}) => {
  const [progress, setProgress] = useState(0);
  const [fadingOut, setFadingOut] = useState(false);
  const [muted, setMuted] = useState(false);
  const [audioBlocked, setAudioBlocked] = useState(false);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const mutedRef = useRef(false);
  const completedRef = useRef(false);
  const sweepTimerRef = useRef<number | null>(null);

  mutedRef.current = muted;

  const stopAudioEngine = useCallback(() => {
    if (sweepTimerRef.current !== null) {
      window.clearInterval(sweepTimerRef.current);
      sweepTimerRef.current = null;
    }
    const ctx = audioCtxRef.current;
    audioCtxRef.current = null;
    if (ctx && ctx.state !== 'closed') {
      void ctx.close().catch(() => {});
    }
  }, []);

  const playScannerSweep = useCallback((isFinalChime = false) => {
    const ctx = audioCtxRef.current;
    if (!ctx || ctx.state !== 'running' || mutedRef.current) return;

    const now = ctx.currentTime;
    if (isFinalChime) {
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + idx * 0.06);
        gain.gain.setValueAtTime(0.0001, now + idx * 0.06);
        gain.gain.exponentialRampToValueAtTime(0.075, now + idx * 0.06 + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.06 + 0.34);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + idx * 0.06);
        osc.stop(now + idx * 0.06 + 0.36);
      });
      return;
    }

    // Resonant biometric scanner frequency sweep
    const carrier = ctx.createOscillator();
    const subOsc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const masterGain = ctx.createGain();

    carrier.type = 'sawtooth';
    carrier.frequency.setValueAtTime(380, now);
    carrier.frequency.exponentialRampToValueAtTime(1420, now + 0.28);
    carrier.frequency.exponentialRampToValueAtTime(540, now + 0.56);

    subOsc.type = 'sine';
    subOsc.frequency.setValueAtTime(190, now);
    subOsc.frequency.exponentialRampToValueAtTime(710, now + 0.28);
    subOsc.frequency.exponentialRampToValueAtTime(270, now + 0.56);

    filter.type = 'bandpass';
    filter.Q.setValueAtTime(4.5, now);
    filter.frequency.setValueAtTime(420, now);
    filter.frequency.exponentialRampToValueAtTime(1900, now + 0.28);
    filter.frequency.exponentialRampToValueAtTime(620, now + 0.56);

    masterGain.gain.setValueAtTime(0.0001, now);
    masterGain.gain.exponentialRampToValueAtTime(0.055, now + 0.04);
    masterGain.gain.exponentialRampToValueAtTime(0.035, now + 0.34);
    masterGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.58);

    carrier.connect(filter);
    subOsc.connect(filter);
    filter.connect(masterGain);
    masterGain.connect(ctx.destination);

    carrier.start(now);
    subOsc.start(now);
    carrier.stop(now + 0.6);
    subOsc.stop(now + 0.6);

    // Subtle sonar telemetry ping
    const ping = ctx.createOscillator();
    const pingGain = ctx.createGain();
    ping.type = 'sine';
    ping.frequency.setValueAtTime(1760, now + 0.02);
    ping.frequency.exponentialRampToValueAtTime(1180, now + 0.09);
    pingGain.gain.setValueAtTime(0.0001, now + 0.02);
    pingGain.gain.exponentialRampToValueAtTime(0.032, now + 0.03);
    pingGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);
    ping.connect(pingGain);
    pingGain.connect(ctx.destination);
    ping.start(now + 0.02);
    ping.stop(now + 0.12);
  }, []);

  const ensureScannerAudioRunning = useCallback(async () => {
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      if (!audioCtxRef.current || audioCtxRef.current.state === 'closed') {
        audioCtxRef.current = new AudioCtx();
      }
      const ctx = audioCtxRef.current;
      if (ctx.state === 'suspended') {
        await ctx.resume();
      }
      if (ctx.state === 'running') {
        setAudioBlocked(false);
        playScannerSweep(false);
      } else {
        setAudioBlocked(true);
      }
    } catch {
      setAudioBlocked(true);
    }
  }, [playScannerSweep]);

  const finishBoot = useCallback(() => {
    if (completedRef.current) return;
    completedRef.current = true;
    playScannerSweep(true);
    setFadingOut(true);
    window.setTimeout(() => {
      stopAudioEngine();
      onComplete();
    }, 360);
  }, [onComplete, playScannerSweep, stopAudioEngine]);

  useEffect(() => {
    void ensureScannerAudioRunning();

    sweepTimerRef.current = window.setInterval(() => {
      if (!completedRef.current) {
        playScannerSweep(false);
      }
    }, 760);

    const handleUserUnlock = () => {
      if (audioCtxRef.current && audioCtxRef.current.state === 'suspended') {
        void audioCtxRef.current.resume().then(() => {
          setAudioBlocked(false);
          playScannerSweep(false);
        }).catch(() => {});
      }
    };

    window.addEventListener('pointerdown', handleUserUnlock, { passive: true });
    window.addEventListener('keydown', handleUserUnlock, { passive: true });
    window.addEventListener('touchstart', handleUserUnlock, { passive: true });

    const startTime = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const elapsed = now - startTime;
      const pct = Math.min(100, (elapsed / durationMs) * 100);
      setProgress(pct);
      if (pct >= 100) {
        finishBoot();
        return;
      }
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('pointerdown', handleUserUnlock);
      window.removeEventListener('keydown', handleUserUnlock);
      window.removeEventListener('touchstart', handleUserUnlock);
      stopAudioEngine();
    };
  }, [durationMs, ensureScannerAudioRunning, finishBoot, playScannerSweep, stopAudioEngine]);

  const roundedPct = Math.min(100, Math.floor(progress));
  const remainingSec = Math.max(0, ((durationMs - (progress / 100) * durationMs) / 1000)).toFixed(1);
  const phase = getPhaseForPct(roundedPct);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="BWD-XMD V4 System Initialization"
      className={`fixed inset-0 z-50 bg-[#050510] text-[#E6ECF5] flex items-center justify-center p-6 transition-opacity duration-300 ${
        fadingOut ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      <div className="w-full max-w-2xl rounded-2xl border border-white/15 bg-[#080B20] p-6 sm:p-10 space-y-8 relative overflow-hidden">
        {/* Moving optical laser scan beam */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 h-20 bg-gradient-to-b from-transparent via-[#00E5FF]/12 to-transparent animate-bwd-scan"
        />

        <div className="flex flex-wrap items-center justify-between gap-4 relative">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl border border-[#00E5FF]/40 bg-[#050510] flex items-center justify-center relative overflow-hidden">
              <ShieldCheck className="w-5 h-5 text-[#00E5FF]" />
            </div>
            <div>
              <h1 className="text-lg sm:text-xl font-display font-bold tracking-tight text-white">
                BWD-XMD V4
              </h1>
              <p className="text-xs font-mono text-[#C0C0C0]/80">
                Owner &amp; Developer: George Bush (BUSH)
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                const next = !muted;
                setMuted(next);
                if (!next) {
                  void ensureScannerAudioRunning();
                }
              }}
              className="h-9 px-3 rounded-lg border border-white/15 bg-[#050510] text-xs font-medium text-[#E6ECF5] hover:border-[#00E5FF] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {muted || audioBlocked ? (
                <>
                  <VolumeX className="w-3.5 h-3.5 text-[#C0C0C0]" />
                  <span>{audioBlocked && !muted ? 'Enable Sound' : 'Muted'}</span>
                </>
              ) : (
                <>
                  <Volume2 className="w-3.5 h-3.5 text-[#00E5FF]" />
                  <span>Scanner Sound</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={finishBoot}
              className="h-9 px-3 rounded-lg border border-white/15 text-xs font-medium text-[#C0C0C0] hover:text-white hover:border-white/30 inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>Enter Site</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Scanner Reticle Readout & Percentage Counter */}
        <div className="space-y-4 relative">
          <div className="flex items-end justify-between gap-4">
            <div className="space-y-1">
              <p className="text-xs font-mono uppercase tracking-[0.16em] text-[#00E5FF]">
                {phase.label}
              </p>
              <p className="text-sm text-[#C0C0C0]">{phase.detail}</p>
            </div>
            <div className="text-right shrink-0">
              <div className="text-4xl sm:text-5xl font-display font-bold text-white tabular-nums leading-none">
                {roundedPct}%
              </div>
              <div className="text-[11px] font-mono text-[#C0C0C0]/70 tabular-nums mt-1">
                {remainingSec}s remaining
              </div>
            </div>
          </div>

          <div className="h-2.5 w-full rounded-full bg-[#050510] border border-white/10 overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-[#00E5FF] via-[#38BDF8] to-[#A020F0] transition-[width] duration-75 ease-linear"
              style={{ width: `${progress}%` }}
            />
          </div>

          <div className="grid grid-cols-5 gap-2 pt-1">
            {BOOT_PHASES.map((step, i) => {
              const reached = roundedPct >= step.threshold;
              return (
                <div
                  key={step.label}
                  className={`rounded-lg border px-2.5 py-2 text-[11px] font-mono transition-colors ${
                    reached
                      ? 'border-[#00E5FF]/40 bg-[#00E5FF]/10 text-[#E6ECF5]'
                      : 'border-white/10 bg-[#050510] text-[#C0C0C0]/55'
                  }`}
                >
                  <div className="tabular-nums text-[10px] text-[#00E5FF]">
                    0{i + 1}
                  </div>
                  <div className="truncate mt-0.5">{step.label.split(' ')[0]}</div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="pt-4 border-t border-white/10 flex flex-wrap items-center justify-between gap-2 text-xs text-[#C0C0C0]/75">
          <span className="font-mono">INNOVATE • LEARN • BUILD • DEPLOY.</span>
          <span className="font-mono tabular-nums">
            {audioBlocked && !muted
              ? 'Click "Enable Sound" or tap anywhere to play scanner tone'
              : 'Optical Security Scan Active'}
          </span>
        </div>
      </div>
    </div>
  );
};
