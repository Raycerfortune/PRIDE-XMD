import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Download, FileArchive, Film, Loader2, Play, Send, Volume2 } from 'lucide-react';
import type { ConsoleOutput } from '../types';

interface Props {
  authToken: string;
  initialCommand?: string;
}

const QUICK_COMMANDS = [
  '.menu',
  '.away status',
  '.dlstats',
  '.song Burna Boy',
  '.video space',
  '.archive',
  '.tts Welcome to BWD-XMD V4',
  '.status',
  '.antidelete status',
  '.ai Explain how TLS certificates work',
];

export const LiveConsoleView: React.FC<Props> = ({ authToken, initialCommand }) => {
  const [input, setInput] = useState(initialCommand || '.menu');
  const [running, setRunning] = useState(false);
  const [history, setHistory] = useState<ConsoleOutput[]>([]);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    if (initialCommand) {
      setInput(initialCommand);
      void runCommand(initialCommand);
    } else if (history.length === 0) {
      void runCommand('.menu');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialCommand]);

  async function runCommand(cmdText: string) {
    const trimmed = cmdText.trim();
    if (!trimmed) return;
    setRunning(true);
    try {
      const res = await fetch('/api/commands/execute', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ command: trimmed }),
      });
      const data = await res.json();
      const entry: ConsoleOutput = {
        id: `${Date.now()}_${Math.random()}`,
        command: trimmed,
        text: data.text || data.error || 'No output.',
        imageSvg: data.imageSvg,
        imageDataUrl: data.imageDataUrl,
        imageUrl: data.imageUrl,
        audioTrack: data.audioTrack || null,
        audioUrl: data.audioUrl,
        audioMime: data.audioMime,
        audioTitle: data.audioTitle,
        audioSizeBytes: data.audioSizeBytes,
        videoUrl: data.videoUrl,
        videoMime: data.videoMime,
        videoTitle: data.videoTitle,
        videoSizeBytes: data.videoSizeBytes,
        gifPlayback: Boolean(data.gifPlayback),
        documentUrl: data.documentUrl,
        documentMime: data.documentMime,
        documentFileName: data.documentFileName,
        documentSizeBytes: data.documentSizeBytes,
        hasAudioBuffer: Boolean(data.hasAudioBuffer),
        hasVideoBuffer: Boolean(data.hasVideoBuffer),
        menuView: data.menuView || null,
        isError: !res.ok || data.isError,
        timestamp: Date.now(),
      };
      setHistory((prev) => [entry, ...prev].slice(0, 20));
    } catch {
      setHistory((prev) => [
        {
          id: `${Date.now()}`,
          command: trimmed,
          text: 'Network error communicating with BWD-XMD V4 engine.',
          isError: true,
          timestamp: Date.now(),
        },
        ...prev,
      ]);
    } finally {
      setRunning(false);
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    void runCommand(input);
  }

  function playAudioUrl(url: string) {
    if (!audioRef.current) return;
    audioRef.current.src = url;
    void audioRef.current.play().catch(() => {});
  }

  return (
    <div className="space-y-6">
      <audio ref={audioRef} className="hidden" controls />

      <div className="rounded-xl border border-white/10 bg-[#080B20] p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-display font-semibold text-white">Live BWD-XMD V4 Command Console</h2>
            <p className="text-xs text-[#C0C0C0]/80">
              Execute any command directly against the live Node.js plugin engine and stream full attached audio, video, and WhatsApp replies.
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-3">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Enter a command e.g. .menu, .song Burna Boy, .video space"
            className="flex-1 h-11 px-4 rounded-lg bg-[#050510] border border-white/15 text-sm font-mono text-white placeholder:text-[#C0C0C0]/45 focus:outline-none focus:border-[#00E5FF]"
          />
          <button
            type="submit"
            disabled={running || !input.trim()}
            className="h-11 px-5 rounded-lg bg-[#00E5FF] text-[#050510] text-sm font-semibold hover:bg-[#33ECFF] disabled:opacity-50 inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {running ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            <span>Execute</span>
          </button>
        </form>

        <div className="flex flex-wrap gap-2">
          {QUICK_COMMANDS.map((q) => (
            <button
              key={q}
              type="button"
              onClick={() => {
                setInput(q);
                void runCommand(q);
              }}
              className="px-2.5 py-1 rounded-md bg-[#050510] border border-white/10 text-xs font-mono text-[#C0C0C0] hover:text-[#00E5FF] hover:border-[#00E5FF]/40 transition-colors truncate max-w-[240px] cursor-pointer"
            >
              {q}
            </button>
          ))}
        </div>
      </div>

      {/* Output Stream */}
      <div className="space-y-4">
        {history.map((item) => {
          const resolvedAudioUrl =
            item.audioUrl || (item.audioTrack ? `/media/audio/${encodeURIComponent(item.audioTrack.filename)}` : undefined);
          return (
            <div key={item.id} className="rounded-xl border border-white/10 bg-[#080B20] p-5 space-y-4">
              <div className="flex items-center justify-between text-xs text-[#C0C0C0]/75 border-b border-white/10 pb-3">
                <span className="font-mono text-[#00E5FF]">{item.command}</span>
                <span className="font-mono tabular-nums">
                  {new Date(item.timestamp).toLocaleTimeString()}
                </span>
              </div>

              {item.videoUrl && (
                <div className="rounded-lg overflow-hidden border border-[#00E5FF]/30 max-w-xl bg-[#050510] p-3 space-y-2.5">
                  <div className="flex items-center justify-between gap-2 text-xs text-[#C0C0C0]">
                    <span className="inline-flex items-center gap-1.5 text-white font-medium">
                      <Film className="w-4 h-4 text-[#00E5FF]" />
                      {item.videoTitle ||
                        (item.gifPlayback
                          ? item.menuView
                            ? 'XMD Sky-Drop Flow Animation (.mp4)'
                            : 'Animated GIF / Loop'
                          : 'Full Video Attachment')}
                    </span>
                    <div className="flex items-center gap-3">
                      {item.videoSizeBytes ? (
                        <span className="font-mono text-[11px] text-[#39FF14] tabular-nums">
                          {(item.videoSizeBytes / 1024 / 1024).toFixed(2)} MB
                        </span>
                      ) : null}
                      <a
                        href={item.videoUrl}
                        download
                        className="inline-flex items-center gap-1 text-[#00E5FF] hover:underline"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Download</span>
                      </a>
                    </div>
                  </div>
                  <video
                    src={item.videoUrl}
                    controls={!item.gifPlayback}
                    autoPlay={Boolean(item.gifPlayback)}
                    loop={Boolean(item.gifPlayback)}
                    muted={Boolean(item.gifPlayback)}
                    playsInline
                    preload="metadata"
                    className="w-full max-h-80 rounded bg-black"
                  />
                </div>
              )}

              {item.documentUrl && (
                <div className="rounded-lg border border-white/15 bg-[#050510] px-4 py-3 flex flex-wrap items-center justify-between gap-3 max-w-xl">
                  <div className="flex items-center gap-2.5 text-xs min-w-0">
                    <FileArchive className="w-4 h-4 text-[#00E5FF] shrink-0" />
                    <div className="min-w-0">
                      <p className="font-medium text-white truncate">
                        {item.documentFileName || 'Verified Document Attachment'}
                      </p>
                      <p className="font-mono text-[11px] text-[#C0C0C0]/75 tabular-nums">
                        {item.documentMime || 'application/octet-stream'}
                        {item.documentSizeBytes
                          ? ` · ${(item.documentSizeBytes / 1024 / 1024).toFixed(2)} MB`
                          : ''}
                      </p>
                    </div>
                  </div>
                  <a
                    href={item.documentUrl}
                    download={item.documentFileName || true}
                    className="px-3 py-1.5 rounded-md bg-[#00E5FF] text-[#050510] text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download File</span>
                  </a>
                </div>
              )}

              {item.imageUrl && (
                <div className="relative rounded-lg overflow-hidden border border-white/10 max-w-lg bg-[#050510]">
                  <img
                    src={item.imageUrl}
                    alt="BWD-XMD V4 command attachment"
                    referrerPolicy="no-referrer"
                    className="w-full max-h-72 object-cover animate-bwd-flow-a"
                  />
                  {item.menuView && (
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 flex flex-col items-center justify-end pb-5 overflow-hidden"
                    >
                      <div className="absolute top-0 bottom-5 w-4 bg-gradient-to-b from-[#00E5FF]/40 via-amber-300/20 to-transparent blur-sm animate-bwd-heaven-ray" />
                      <div className="px-3.5 py-1 rounded-md border border-[#00E5FF]/70 bg-[#050510]/85 text-center animate-bwd-heaven-drop">
                        <div className="mx-auto mb-0.5 h-0.5 w-8 bg-amber-300" />
                        <span className="block font-display font-bold text-sm tracking-[0.22em] text-white leading-none">
                          XMD
                        </span>
                      </div>
                      <div className="w-28 h-0.5 bg-gradient-to-r from-transparent via-[#00E5FF] to-transparent animate-bwd-ground-ripple" />
                    </div>
                  )}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-0 h-14 bg-gradient-to-b from-transparent via-[#00E5FF]/15 to-transparent animate-bwd-scan"
                  />
                </div>
              )}

              {item.imageDataUrl && (
                <div className="rounded-lg overflow-hidden border border-white/10 max-w-xs bg-[#050510] p-2">
                  <img src={item.imageDataUrl} alt="Generated graphic" referrerPolicy="no-referrer" className="w-full rounded" />
                </div>
              )}

              {item.imageSvg && !item.imageDataUrl && (
                <div className="rounded-lg overflow-hidden border border-white/10 max-w-xl bg-[#050510]">
                  <img
                    src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(item.imageSvg)}`}
                    alt="BWD-XMD generated graphic"
                    className="w-full h-auto"
                  />
                </div>
              )}

              <pre
                className={`whitespace-pre-wrap font-mono text-xs sm:text-sm leading-relaxed overflow-x-auto ${
                  item.isError ? 'text-[#FF00AA]' : 'text-[#E6ECF5]'
                }`}
              >
                {item.text}
              </pre>

              {item.menuView?.view === 'main' && item.menuView.categories?.length > 0 && (
                <div className="pt-3 border-t border-white/10 space-y-2.5">
                  <p className="text-xs font-medium text-[#C0C0C0]">
                    Select a category to inspect its commands
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                    {item.menuView.categories.map((cat) => (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => {
                          const nextCmd = `${item.menuView?.prefix || '.'}menu ${cat.index}`;
                          setInput(nextCmd);
                          void runCommand(nextCmd);
                        }}
                        className="px-3 py-2 rounded-lg bg-[#050510] border border-white/10 hover:border-[#00E5FF] text-left flex items-center justify-between gap-2 transition-colors cursor-pointer"
                      >
                        <span className="text-xs font-medium text-white truncate">
                          {String(cat.index).padStart(2, '0')}. {cat.icon} {cat.title}
                        </span>
                        <span className="font-mono text-[11px] text-[#00E5FF] tabular-nums shrink-0">
                          {cat.count}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {item.menuView?.view === 'category' && (
                <div className="pt-3 border-t border-white/10 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-medium text-[#C0C0C0]">
                      Tap a command to prefill or run in console
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        const backCmd = `${item.menuView?.prefix || '.'}menu`;
                        setInput(backCmd);
                        void runCommand(backCmd);
                      }}
                      className="px-3 py-1.5 rounded-lg border border-white/15 bg-[#050510] text-xs font-medium text-[#00E5FF] hover:border-[#00E5FF] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      <span>Back to Main Menu</span>
                    </button>
                  </div>
                  {item.menuView.commands && item.menuView.commands.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {item.menuView.commands.map((cmd) => (
                        <button
                          key={cmd.name}
                          type="button"
                          title={cmd.usage || `${item.menuView?.prefix || '.'}${cmd.name}`}
                          onClick={() => setInput(`${item.menuView?.prefix || '.'}${cmd.name}`)}
                          className="px-2.5 py-1.5 rounded-md bg-[#050510] border border-white/10 hover:border-[#00E5FF]/50 text-xs font-mono text-white whitespace-nowrap cursor-pointer"
                        >
                          {cmd.emoji} {item.menuView?.prefix || '.'}{cmd.name}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {resolvedAudioUrl && (
                <div className="pt-3 border-t border-white/10 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 text-xs text-[#C0C0C0]">
                      <Volume2 className="w-4 h-4 text-[#00E5FF]" />
                      <span>
                        Audio Attachment:{' '}
                        <strong className="text-white">
                          {item.audioTitle || item.audioTrack?.title || 'Full Audio Track'}
                        </strong>
                        {item.audioSizeBytes
                          ? ` · ${(item.audioSizeBytes / 1024 / 1024).toFixed(2)} MB`
                          : item.audioTrack
                            ? ` · ${item.audioTrack.category} · ${item.audioTrack.bpm} BPM`
                            : ''}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <a
                        href={resolvedAudioUrl}
                        download
                        className="px-3 py-1.5 rounded-md bg-white/5 text-[#C0C0C0] hover:text-white text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Download</span>
                      </a>
                      <button
                        type="button"
                        onClick={() => playAudioUrl(resolvedAudioUrl)}
                        className="px-3 py-1.5 rounded-md bg-[#00E5FF]/15 text-[#00E5FF] hover:bg-[#00E5FF]/25 text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <Play className="w-3.5 h-3.5" />
                        <span>Play</span>
                      </button>
                    </div>
                  </div>
                  <audio src={resolvedAudioUrl} controls preload="metadata" className="w-full h-9" />
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
