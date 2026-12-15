import React, { useRef, useState } from 'react';
import { Film, Globe, Play, Plus, Shuffle, Sparkles, Trash2, Volume2 } from 'lucide-react';
import type { AudioTrack, MediaRegion, MediaSeason, MenuImageAsset, VideoAsset } from '../types';

interface Props {
  authToken: string;
  tracks: AudioTrack[];
  videos: VideoAsset[];
  regionsList: Array<{ id: MediaRegion; label: string }>;
  seasonsList: Array<{ id: MediaSeason; label: string }>;
  activeRegion: MediaRegion | 'all';
  activeSeason: MediaSeason;
  menuImages: MenuImageAsset[];
  audioEnabled: boolean;
  commandAudioEnabled: boolean;
  onRefresh: () => Promise<void>;
}

export const AudioStudioView: React.FC<Props> = ({
  authToken,
  tracks,
  videos,
  regionsList,
  seasonsList,
  activeRegion,
  activeSeason,
  menuImages,
  audioEnabled,
  commandAudioEnabled,
  onRefresh,
}) => {
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<'menu' | 'african' | 'rap' | 'ai' | 'anime' | 'games' | 'economy' | 'general'>('african');
  const [trackRegion, setTrackRegion] = useState<MediaRegion>('west_africa');
  const [trackSeason, setTrackSeason] = useState<MediaSeason>('all');
  const [nowPlaying, setNowPlaying] = useState<AudioTrack | null>(null);
  const [adding, setAdding] = useState(false);
  const [savingFilter, setSavingFilter] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const authHeaders = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${authToken}`,
  };

  function playTrack(track: AudioTrack) {
    setNowPlaying(track);
    if (!audioRef.current) return;
    audioRef.current.src = track.url || `/media/audio/${encodeURIComponent(track.filename)}`;
    void audioRef.current.play().catch(() => {});
  }

  async function handleToggleGlobal(field: 'audioEnabled' | 'commandAudioEnabled', value: boolean) {
    await fetch('/api/settings', {
      method: 'PATCH',
      headers: authHeaders,
      body: JSON.stringify({ [field]: value }),
    });
    await onRefresh();
  }

  async function handleFilterChange(nextRegion: MediaRegion | 'all', nextSeason: MediaSeason) {
    setSavingFilter(true);
    try {
      await fetch('/api/media/library', {
        method: 'PATCH',
        headers: authHeaders,
        body: JSON.stringify({ activeRegion: nextRegion, activeSeason: nextSeason }),
      });
      await onRefresh();
    } finally {
      setSavingFilter(false);
    }
  }

  async function handlePreviewRandom(playlist: 'menu' | 'menu_mix' | 'african' | 'rap' | 'AI' | 'GAMES' | 'ECONOMY') {
    const res = await fetch('/api/audio/preview', {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ playlist }),
    });
    const data = await res.json();
    if (data.track) {
      playTrack(data.track);
    }
  }

  async function handleAddTrack(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    setAdding(true);
    try {
      await fetch('/api/audio', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          title: title.trim(),
          category,
          region: trackRegion,
          season: trackSeason,
        }),
      });
      setTitle('');
      await onRefresh();
    } finally {
      setAdding(false);
    }
  }

  async function handleToggleTrack(track: AudioTrack) {
    await fetch(`/api/audio/${encodeURIComponent(track.id)}`, {
      method: 'PATCH',
      headers: authHeaders,
      body: JSON.stringify({ enabled: !track.enabled }),
    });
    await onRefresh();
  }

  async function handleRemoveTrack(id: string) {
    await fetch(`/api/audio/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${authToken}` },
    });
    await onRefresh();
  }

  const filteredTracks = tracks.filter((t) => {
    const regionOk = activeRegion === 'all' || !t.region || t.region === activeRegion;
    const seasonOk = activeSeason === 'all' || !t.season || t.season === activeSeason || t.season === 'all';
    return regionOk && seasonOk;
  });

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-7 rounded-xl border border-white/10 bg-[#080B20] p-6 flex flex-col justify-between gap-6">
          <div className="flex items-start gap-4">
            <div className="w-20 h-20 rounded-lg overflow-hidden border border-white/15 shrink-0 bg-[#050510]">
              <img
                src={menuImages[0]?.url || '/media/menus/bwd_xmd_v4_01.png'}
                alt="BWD-XMD V4 menu banner"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover animate-bwd-kenburns"
              />
            </div>
            <div className="space-y-1">
              <h2 className="text-lg font-display font-semibold text-white">
                Dynamic Menu Media, Attached Tracks &amp; Video Reels
              </h2>
              <p className="text-xs text-[#C0C0C0]/80 leading-relaxed">
                Pool loaded: <strong className="text-[#00E5FF] tabular-nums">{menuImages.length}</strong> menu banners,{' '}
                <strong className="text-[#39FF14] tabular-nums">{tracks.length}</strong> attached audio tracks, and{' '}
                <strong className="text-[#FF00AA] tabular-nums">{videos.length}</strong> rotating visual reels. Every{' '}
                <span className="font-mono text-[#00E5FF]">.menu</span> command auto-rotates non-repeating photo banners and MP3 audio tracks.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="p-3 rounded-lg border border-white/10 bg-[#050510] space-y-1.5">
              <span className="text-[11px] text-[#C0C0C0]/75 flex items-center gap-1.5">
                <Globe className="w-3.5 h-3.5 text-[#00E5FF]" />
                Active Global Region Filter
              </span>
              <select
                value={activeRegion}
                disabled={savingFilter}
                onChange={(e) => handleFilterChange(e.target.value as MediaRegion | 'all', activeSeason)}
                className="w-full h-9 px-2.5 rounded bg-[#080B20] border border-white/15 text-xs text-white focus:outline-none focus:border-[#00E5FF]"
              >
                <option value="all">All Global Regions (Mix)</option>
                {regionsList.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="p-3 rounded-lg border border-white/10 bg-[#050510] space-y-1.5">
              <span className="text-[11px] text-[#C0C0C0]/75 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-[#A020F0]" />
                Active Seasonal Playlist
              </span>
              <select
                value={activeSeason}
                disabled={savingFilter}
                onChange={(e) => handleFilterChange(activeRegion, e.target.value as MediaSeason)}
                className="w-full h-9 px-2.5 rounded bg-[#080B20] border border-white/15 text-xs text-white focus:outline-none focus:border-[#00E5FF]"
              >
                {seasonsList.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => handleToggleGlobal('audioEnabled', !audioEnabled)}
              className={`p-3.5 rounded-lg border text-left transition-colors cursor-pointer ${
                audioEnabled ? 'border-[#00E5FF]/50 bg-[#00E5FF]/10' : 'border-white/10 bg-[#050510]'
              }`}
            >
              <p className="text-xs font-medium text-white">Menu Audio Delivery</p>
              <p className="mt-1 text-xs text-[#C0C0C0]">
                Status: <strong className={audioEnabled ? 'text-[#39FF14]' : 'text-[#C0C0C0]'}>{audioEnabled ? 'Active' : 'Muted'}</strong>
              </p>
            </button>

            <button
              type="button"
              onClick={() => handleToggleGlobal('commandAudioEnabled', !commandAudioEnabled)}
              className={`p-3.5 rounded-lg border text-left transition-colors cursor-pointer ${
                commandAudioEnabled ? 'border-[#A020F0]/50 bg-[#A020F0]/10' : 'border-white/10 bg-[#050510]'
              }`}
            >
              <p className="text-xs font-medium text-white">Command Category Audio</p>
              <p className="mt-1 text-xs text-[#C0C0C0]">
                Status: <strong className={commandAudioEnabled ? 'text-[#39FF14]' : 'text-[#C0C0C0]'}>{commandAudioEnabled ? 'Active' : 'Muted'}</strong>
              </p>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-white/10">
            <button
              type="button"
              onClick={() => handlePreviewRandom('menu_mix')}
              className="px-3.5 py-2 rounded-lg bg-[#00E5FF] text-[#050510] text-xs font-semibold hover:bg-[#33ECFF] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Shuffle className="w-3.5 h-3.5" />
              <span>Test Next .menu Track</span>
            </button>
            <button
              type="button"
              onClick={() => handlePreviewRandom('african')}
              className="px-3.5 py-2 rounded-lg border border-white/15 text-xs text-white hover:border-[#39FF14] whitespace-nowrap shrink-0 cursor-pointer"
            >
              Test African Music
            </button>
            <button
              type="button"
              onClick={() => handlePreviewRandom('rap')}
              className="px-3.5 py-2 rounded-lg border border-white/15 text-xs text-white hover:border-[#A020F0] whitespace-nowrap shrink-0 cursor-pointer"
            >
              Test Rap Track
            </button>
            <button
              type="button"
              onClick={() => handlePreviewRandom('AI')}
              className="px-3.5 py-2 rounded-lg border border-white/15 text-xs text-white hover:border-[#00E5FF] whitespace-nowrap shrink-0 cursor-pointer"
            >
              Test AI Playlist
            </button>
          </div>
        </div>

        {/* Add Custom Track + Live Player */}
        <div className="lg:col-span-5 rounded-xl border border-white/10 bg-[#080B20] p-6 flex flex-col justify-between gap-4">
          <form onSubmit={handleAddTrack} className="space-y-3">
            <h3 className="text-sm font-semibold text-white">Add Track to Playlist</h3>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Track title (e.g. Accra Afrobeat Night)"
              className="w-full h-10 px-3 rounded-lg bg-[#050510] border border-white/15 text-xs text-white placeholder:text-[#C0C0C0]/45 focus:outline-none focus:border-[#00E5FF]"
            />
            <div className="grid grid-cols-2 gap-2">
              <select
                value={trackRegion}
                onChange={(e) => setTrackRegion(e.target.value as MediaRegion)}
                className="h-10 px-2.5 rounded-lg bg-[#050510] border border-white/15 text-xs text-white focus:outline-none focus:border-[#00E5FF]"
              >
                {regionsList.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.label}
                  </option>
                ))}
              </select>
              <select
                value={trackSeason}
                onChange={(e) => setTrackSeason(e.target.value as MediaSeason)}
                className="h-10 px-2.5 rounded-lg bg-[#050510] border border-white/15 text-xs text-white focus:outline-none focus:border-[#00E5FF]"
              >
                {seasonsList.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex gap-2">
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as typeof category)}
                className="h-10 px-3 rounded-lg bg-[#050510] border border-white/15 text-xs text-white focus:outline-none focus:border-[#00E5FF]"
              >
                <option value="african">African Music</option>
                <option value="rap">Rap / Hip-Hop</option>
                <option value="menu">Menu Playlist</option>
                <option value="ai">AI Playlist</option>
                <option value="games">Games Playlist</option>
                <option value="economy">Economy Playlist</option>
                <option value="anime">Anime Playlist</option>
              </select>
              <button
                type="submit"
                disabled={adding || !title.trim()}
                className="flex-1 h-10 px-4 rounded-lg bg-[#00E5FF]/15 border border-[#00E5FF]/40 text-[#00E5FF] hover:bg-[#00E5FF]/25 text-xs font-medium inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Track</span>
              </button>
            </div>
          </form>

          <div className="p-4 rounded-lg bg-[#050510] border border-white/10 space-y-2">
            <div className="flex items-center gap-2 text-xs text-[#C0C0C0]">
              <Volume2 className="w-4 h-4 text-[#00E5FF]" />
              <span>{nowPlaying ? `Now Previewing: ${nowPlaying.title}` : 'Select a track below to preview'}</span>
            </div>
            <audio ref={audioRef} controls className="w-full h-9" />
          </div>
        </div>
      </div>

      {/* Rotating Video Reels */}
      {videos.length > 0 && (
        <div className="rounded-xl border border-white/10 bg-[#080B20] p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-white flex items-center gap-2">
              <Film className="w-4 h-4 text-[#FF00AA]" />
              Rotating Visual Video Reels ({videos.length})
            </h3>
            <span className="text-xs text-[#C0C0C0]/70 font-mono">Non-repeating rotation on .menu &amp; .videos</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {videos.map((v) => (
              <div key={v.id} className="p-3 rounded-lg bg-[#050510] border border-white/10 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-xs font-medium text-white truncate">{v.title}</p>
                  <p className="text-[11px] font-mono text-[#C0C0C0]/65">
                    {v.region} · {v.season} · {v.durationSec}s ({v.aspectRatio})
                  </p>
                </div>
                <span className={`text-[11px] font-mono shrink-0 ${v.enabled ? 'text-[#39FF14]' : 'text-[#C0C0C0]/50'}`}>
                  {v.enabled ? 'ACTIVE' : 'OFF'}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Playlist Table */}
      <div className="rounded-xl border border-white/10 bg-[#080B20] overflow-hidden">
        <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between text-xs text-[#C0C0C0]">
          <span>
            Showing <strong className="text-white tabular-nums">{filteredTracks.length}</strong> of{' '}
            <strong className="text-white tabular-nums">{tracks.length}</strong> tracks
          </span>
          {(activeRegion !== 'all' || activeSeason !== 'all') && (
            <button
              type="button"
              onClick={() => handleFilterChange('all', 'all')}
              className="text-[#00E5FF] hover:underline cursor-pointer"
            >
              Reset Regional/Seasonal Filter
            </button>
          )}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-white/10 text-xs text-[#C0C0C0]/75 bg-[#050510]/60">
                <th className="py-3 px-4 font-medium">Track Title</th>
                <th className="py-3 px-4 font-medium">Playlist</th>
                <th className="py-3 px-4 font-medium">Region / Season</th>
                <th className="py-3 px-4 font-medium">Specs</th>
                <th className="py-3 px-4 font-medium">State</th>
                <th className="py-3 px-4 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5 text-sm">
              {filteredTracks.map((t) => (
                <tr key={t.id} className="hover:bg-white/[0.03] transition-colors">
                  <td className="py-3 px-4 text-xs font-medium text-white">{t.title}</td>
                  <td className="py-3 px-4 text-xs font-mono text-[#00E5FF]">{t.category}</td>
                  <td className="py-3 px-4 text-xs font-mono text-[#C0C0C0]/80">
                    {t.region || 'cyber'} / {t.season || 'all'}
                  </td>
                  <td className="py-3 px-4 text-xs font-mono text-[#C0C0C0] tabular-nums">
                    {t.durationSec}s · {t.bpm} BPM
                  </td>
                  <td className="py-3 px-4 text-xs">
                    <button
                      type="button"
                      onClick={() => handleToggleTrack(t)}
                      className={`text-xs font-medium cursor-pointer ${t.enabled ? 'text-[#39FF14]' : 'text-[#C0C0C0]/50'}`}
                    >
                      {t.enabled ? 'Enabled' : 'Muted'}
                    </button>
                  </td>
                  <td className="py-3 px-4 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => playTrack(t)}
                        className="px-2.5 py-1 rounded bg-[#00E5FF]/15 text-[#00E5FF] hover:bg-[#00E5FF]/25 text-xs inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Play className="w-3 h-3" />
                        <span>Play</span>
                      </button>
                      {t.source === 'custom' && (
                        <button
                          type="button"
                          onClick={() => handleRemoveTrack(t.id)}
                          aria-label={`Delete ${t.title}`}
                          className="p-1.5 text-[#C0C0C0]/70 hover:text-[#FF00AA] cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
