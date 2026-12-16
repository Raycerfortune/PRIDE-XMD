import React, { useCallback, useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { AuthPanel } from './components/AuthPanel';
import { AdminDashboardView } from './components/AdminDashboardView';
import { BootScannerOverlay } from './components/BootScannerOverlay';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PairingPortalView } from './components/PairingPortalView';
import { PublicSiteView, type PublicPageId } from './components/PublicSiteView';
import { PWAInstallButton } from './components/PWAInstallButton';
import type {
  AudioTrack,
  AuthSession,
  BotAdminRecord,
  BotLogEntry,
  BotSettings,
  CategorySummary,
  CommandSummary,
  HealthStats,
  MediaRegion,
  MediaSeason,
  MenuImageAsset,
  PairingSession,
  PublicSitePayload,
  UpdateNotificationEventView,
  VideoAsset,
  WarningsSummary,
} from './types';

type ActivePortal = 'public' | 'pair' | 'admin';

function resolvePortalFromPath(pathname: string): ActivePortal {
  const clean = pathname.toLowerCase().replace(/\/+$/, '') || '/';
  if (clean === '/pair') return 'pair';
  if (clean === '/admin') return 'admin';
  return 'public';
}

export default function App() {
  const [portal, setPortal] = useState<ActivePortal>(() =>
    typeof window !== 'undefined' ? resolvePortalFromPath(window.location.pathname) : 'public'
  );
  const [publicPage, setPublicPage] = useState<PublicPageId>('home');
  const [auth, setAuth] = useState<AuthSession | null>(null);
  const [showBootLoader, setShowBootLoader] = useState(true);

  const [siteData, setSiteData] = useState<PublicSitePayload | null>(null);
  const [health, setHealth] = useState<HealthStats | null>(null);
  const [sessions, setSessions] = useState<PairingSession[]>([]);
  const [capacity, setCapacity] = useState<number>(100);
  const [admins, setAdmins] = useState<BotAdminRecord[]>([]);
  const [maxAdmins, setMaxAdmins] = useState<number>(10);
  const [warnings, setWarnings] = useState<WarningsSummary>({ globalMisuse: [], bannedUsers: [] });
  const [categories, setCategories] = useState<CategorySummary[]>([]);
  const [commands, setCommands] = useState<CommandSummary[]>([]);
  const [tracks, setTracks] = useState<AudioTrack[]>([]);
  const [videos, setVideos] = useState<VideoAsset[]>([]);
  const [regionsList, setRegionsList] = useState<Array<{ id: MediaRegion; label: string }>>([]);
  const [seasonsList, setSeasonsList] = useState<Array<{ id: MediaSeason; label: string }>>([]);
  const [activeRegion, setActiveRegion] = useState<MediaRegion | 'all'>('all');
  const [activeSeason, setActiveSeason] = useState<MediaSeason>('all');
  const [menuImages, setMenuImages] = useState<MenuImageAsset[]>([]);
  const [audioEnabled, setAudioEnabled] = useState(true);
  const [commandAudioEnabled, setCommandAudioEnabled] = useState(true);
  const [settings, setSettings] = useState<BotSettings | null>(null);
  const [logs, setLogs] = useState<BotLogEntry[]>([]);
  const [liveToast, setLiveToast] = useState<UpdateNotificationEventView | null>(null);

  const navigatePortal = useCallback((next: ActivePortal, subPage?: PublicPageId) => {
    setPortal(next);
    if (subPage) setPublicPage(subPage);
    if (typeof window !== 'undefined') {
      const targetPath = next === 'pair' ? '/pair' : next === 'admin' ? '/admin' : '/';
      if (window.location.pathname !== targetPath) {
        window.history.pushState({}, '', targetPath);
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, []);

  useEffect(() => {
    const onPopState = () => {
      setPortal(resolvePortalFromPath(window.location.pathname));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const loadAll = useCallback(async () => {
    try {
      const [pubRes, hRes, cRes] = await Promise.all([
        fetch('/api/public/site'),
        fetch('/api/health'),
        fetch('/api/commands'),
      ]);
      if (pubRes.ok) setSiteData(await pubRes.json());
      if (hRes.ok) setHealth(await hRes.json());
      if (cRes.ok) {
        const cData = await cRes.json();
        setCategories(cData.categories || []);
        setCommands(cData.commands || []);
      }

      if (!auth?.token) return;
      const headers = { Authorization: `Bearer ${auth.token}` };
      const [sRes, admRes, warnRes, aRes, mRes, cfgRes, lRes] = await Promise.all([
        fetch('/api/sessions', { headers }),
        fetch('/api/admins', { headers }),
        fetch('/api/warnings', { headers }),
        fetch('/api/audio', { headers }),
        fetch('/api/menu-media', { headers }),
        fetch('/api/settings', { headers }),
        fetch('/api/logs', { headers }),
      ]);

      if (sRes.status === 401) {
        setAuth(null);
        return;
      }
      if (sRes.ok) {
        const sData = await sRes.json();
        setSessions(sData.sessions || []);
        setCapacity(sData.capacity || 100);
      }
      if (admRes.ok) {
        const admData = await admRes.json();
        setAdmins(admData.admins || []);
        setMaxAdmins(admData.maxAdmins || 10);
      }
      if (warnRes.ok) setWarnings(await warnRes.json());
      if (aRes.ok) {
        const aData = await aRes.json();
        setTracks(aData.tracks || []);
        setVideos(aData.videos || []);
        setRegionsList(aData.regions || []);
        setSeasonsList(aData.seasons || []);
        setActiveRegion(aData.activeRegion || 'all');
        setActiveSeason(aData.activeSeason || 'all');
        setAudioEnabled(Boolean(aData.audioEnabled));
        setCommandAudioEnabled(Boolean(aData.commandAudioEnabled));
      }
      if (mRes.ok) {
        const mData = await mRes.json();
        setMenuImages(mData.images || []);
      }
      if (cfgRes.ok) {
        const cfgData = await cfgRes.json();
        setSettings(cfgData.settings || null);
      }
      if (lRes.ok) {
        const lData = await lRes.json();
        setLogs(lData.logs || []);
      }
    } catch {
      // keep existing UI state on transient fetch error
    }
  }, [auth?.token]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  // Real-time SSE stream for instant pairing code & connection status updates in admin console
  useEffect(() => {
    if (!auth?.token) return;
    const evtSource = new EventSource(`/api/events?token=${encodeURIComponent(auth.token)}`);
    evtSource.addEventListener('session_update', (event) => {
      try {
        const updated = JSON.parse(event.data) as PairingSession;
        setSessions((prev) => {
          const idx = prev.findIndex((s) => s.phone === updated.phone);
          if (idx >= 0) {
            const copy = [...prev];
            copy[idx] = updated;
            return copy;
          }
          return [...prev, updated];
        });
      } catch {
        // ignore parse error
      }
    });
    evtSource.addEventListener('session_removed', (event) => {
      try {
        const payload = JSON.parse(event.data) as { phone: string };
        setSessions((prev) => prev.filter((s) => s.phone !== payload.phone));
      } catch {
        // ignore parse error
      }
    });
    return () => evtSource.close();
  }, [auth?.token]);

  // Public real-time SSE stream for instant platform updates across web preview & site
  useEffect(() => {
    const pubSource = new EventSource('/api/public/events');
    let hideTimer: number | undefined;
    pubSource.addEventListener('site_update', (event) => {
      try {
        const update = JSON.parse(event.data) as UpdateNotificationEventView;
        setLiveToast(update);
        void loadAll();
        if (hideTimer) window.clearTimeout(hideTimer);
        hideTimer = window.setTimeout(() => setLiveToast(null), 9000);
      } catch {
        // ignore parse error
      }
    });
    return () => {
      if (hideTimer) window.clearTimeout(hideTimer);
      pubSource.close();
    };
  }, [loadAll]);

  const publicTabs: Array<{ id: PublicPageId; label: string }> = [
    { id: 'home', label: 'Home' },
    { id: 'services', label: 'Services' },
    { id: 'learning', label: 'AI Learning' },
    { id: 'projects', label: 'Projects' },
    { id: 'updates', label: 'Updates' },
    { id: 'contact', label: 'Contact' },
  ];

  return (
    <div className="min-h-screen bg-[#050510] text-[#E6ECF5] flex flex-col">
      {showBootLoader && (
        <BootScannerOverlay durationMs={10_000} onComplete={() => setShowBootLoader(false)} />
      )}
      {/* Strict Single-Row Top Bar */}
      <header className="border-b border-white/10 bg-[#050510]/95 backdrop-blur sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => navigatePortal('public', 'home')}
            className="text-base sm:text-lg font-display font-bold tracking-tight text-white whitespace-nowrap shrink-0 cursor-pointer"
          >
            BWD-XMD SERVICES
          </button>

          <nav className="hidden lg:flex items-center gap-5 text-sm font-medium">
            {publicTabs.map((tab) => {
              const active = portal === 'public' && publicPage === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => navigatePortal('public', tab.id)}
                  className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'border-[#00E5FF] text-[#00E5FF]'
                      : 'border-transparent text-[#C0C0C0] hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </nav>

          <div className="shrink-0 flex items-center gap-2.5">
            <PWAInstallButton />
            <button
              type="button"
              onClick={() => navigatePortal('pair')}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                portal === 'pair'
                  ? 'bg-[#00E5FF] text-[#050510]'
                  : 'border border-[#00E5FF]/45 text-[#00E5FF] hover:bg-[#00E5FF]/10'
              }`}
            >
              Pair Bot
            </button>
            <button
              type="button"
              onClick={() => navigatePortal('admin')}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                portal === 'admin'
                  ? 'bg-[#A020F0] text-white'
                  : 'border border-white/15 text-[#E6ECF5] hover:border-[#A020F0]'
              }`}
            >
              {auth ? 'Admin Console' : 'Admin Login'}
            </button>
          </div>
        </div>

        {/* Mobile navigation row */}
        <div className="lg:hidden border-t border-white/10 px-4 py-2 flex items-center gap-4 overflow-x-auto">
          {publicTabs.map((tab) => {
            const active = portal === 'public' && publicPage === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => navigatePortal('public', tab.id)}
                className={`text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
                  active ? 'text-[#00E5FF]' : 'text-[#C0C0C0]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </header>

      <OfflineIndicator />

      {/* Main Content */}
      {liveToast && (
        <div
          role="status"
          aria-live="polite"
          className="bg-[#080B20] border-b border-[#00E5FF]/40 px-4 sm:px-6 py-2.5"
        >
          <div className="max-w-7xl mx-auto flex items-center justify-between gap-3 text-xs">
            <div className="min-w-0 flex flex-wrap items-center gap-x-2.5 gap-y-1">
              <span className="font-mono font-semibold text-[#00E5FF] uppercase">
                LIVE UPDATE · {liveToast.category}
              </span>
              <span className="font-semibold text-white truncate">{liveToast.title}</span>
              <span className="text-[#C0C0C0] truncate">{liveToast.summary}</span>
              <span className="font-mono text-[#39FF14] tabular-nums">
                ({liveToast.sentCount} paired WhatsApp DM delivered)
              </span>
            </div>
            <button
              type="button"
              onClick={() => setLiveToast(null)}
              aria-label="Dismiss update alert"
              className="p-1 text-[#C0C0C0] hover:text-white cursor-pointer shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}
      <main className="flex-1 w-full">
        {portal === 'public' && (
          <PublicSiteView
            activePage={publicPage}
            onNavigatePage={(page) => navigatePortal('public', page)}
            onNavigatePortal={(p) => navigatePortal(p)}
            siteData={siteData}
          />
        )}

        {portal === 'pair' && <PairingPortalView />}

        {portal === 'admin' && (
          <div className="py-6">
            {!auth ? (
              <div className="max-w-7xl mx-auto px-4 sm:px-6">
                <AuthPanel onAuthenticated={(session) => setAuth(session)} />
              </div>
            ) : (
              <AdminDashboardView
                auth={auth}
                onLogout={() => setAuth(null)}
                health={health}
                sessions={sessions}
                capacity={capacity}
                admins={admins}
                maxAdmins={maxAdmins}
                warnings={warnings}
                categories={categories}
                commands={commands}
                tracks={tracks}
                videos={videos}
                regionsList={regionsList}
                seasonsList={seasonsList}
                activeRegion={activeRegion}
                activeSeason={activeSeason}
                menuImages={menuImages}
                audioEnabled={audioEnabled}
                commandAudioEnabled={commandAudioEnabled}
                settings={settings}
                logs={logs}
                onRefresh={loadAll}
              />
            )}
          </div>
        )}
      </main>

      {/* Global BWD-XMD Footer */}
      <footer className="border-t border-white/10 bg-[#050510] py-6 px-4 sm:px-6">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row items-center justify-between gap-3 text-xs text-[#C0C0C0]/80 text-center md:text-left">
          <div className="space-y-1">
            <p className="font-display font-semibold text-white">BWD-XMD SERVICES</p>
            <p className="font-mono text-[#00E5FF]">OWNER &amp; DEVELOPER: GEORGE BUSH (BUSH) · CO-ADMIN: DISMAS KE</p>
          </div>
          <div className="space-y-1 md:text-right font-mono">
            <p className="text-[#E6ECF5] tabular-nums">
              {siteData?.eatTime ? `LIVE EAT: ${siteData.eatTime}` : 'AFRICA/NAIROBI (EAT) · 24/7 RUNTIME'}
            </p>
            <p className="text-[#A020F0] tracking-wider">INNOVATE • LEARN • BUILD • DEPLOY.</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
