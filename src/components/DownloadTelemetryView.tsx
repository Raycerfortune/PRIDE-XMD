import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  RefreshCw,
  Search,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import type { DownloadLogEntry } from '../types';

export interface SourceAdapterStatus {
  index: number;
  id: string;
  name: string;
  domain: string;
  url: string;
  mediaKinds: Array<'audio' | 'video' | 'image' | 'gif' | 'document'>;
  capabilityStatus: 'live_direct' | 'requires_api_key' | 'metadata_and_crossmatch' | 'restricted_drm';
  requiresEnvKey?: string;
  adapterImplemented: boolean;
  complianceNote: string;
  configured: boolean;
  active: boolean;
}

export interface DownloadJobSnapshot {
  jobId: string;
  query: string;
  mediaKind: 'audio' | 'video' | 'image' | 'gif' | 'document';
  status: 'searching' | 'matching' | 'downloading' | 'verifying' | 'completed' | 'ambiguous' | 'failed' | 'cancelled';
  progressPct: number;
  adapterId?: string;
  title?: string;
  matchScore?: number;
  error?: string;
  startedAt: number;
  updatedAt: number;
}

export interface DownloadTelemetryPayload {
  logs: DownloadLogEntry[];
  totalCount: number;
  successCount: number;
  failedCount: number;
  totalMb: number;
  cacheStats: { entries: number; maxEntries: number; approxBytes: number };
  sources?: SourceAdapterStatus[];
  activeJobs?: DownloadJobSnapshot[];
}

interface InspectCandidate {
  id: string;
  adapterId: string;
  sourceLabel: string;
  mediaKind: string;
  title: string;
  artist: string;
  album?: string;
  durationSec?: number;
  fileFormat: string;
  mimeType: string;
  matchScore: number;
}

interface InspectResult {
  query: string;
  mediaKind: string;
  minConfidence: number;
  candidates: InspectCandidate[];
  restrictionNotes: string[];
  sourcesChecked: string[];
}

interface Props {
  authToken: string;
  telemetry: DownloadTelemetryPayload | null;
  onRefresh: () => Promise<void>;
}

const CAPABILITY_LABELS: Record<SourceAdapterStatus['capabilityStatus'], string> = {
  live_direct: 'Direct Open Feed',
  requires_api_key: 'API Key Adapter',
  metadata_and_crossmatch: 'Metadata & Cross-Match',
  restricted_drm: 'DRM Respect (Cross-Match)',
};

export const DownloadTelemetryView: React.FC<Props> = ({ authToken, telemetry, onRefresh }) => {
  const [sources, setSources] = useState<SourceAdapterStatus[]>(telemetry?.sources || []);
  const [jobs, setJobs] = useState<DownloadJobSnapshot[]>(telemetry?.activeJobs || []);
  const [statusFilter, setStatusFilter] = useState<'all' | SourceAdapterStatus['capabilityStatus']>('all');
  const [sourceSearch, setSourceSearch] = useState('');

  const [inspectQuery, setInspectQuery] = useState('');
  const [inspectKind, setInspectKind] = useState<'audio' | 'video' | 'image' | 'gif' | 'document'>('audio');
  const [inspecting, setInspecting] = useState(false);
  const [inspectResult, setInspectResult] = useState<InspectResult | null>(null);
  const [inspectError, setInspectError] = useState<string | null>(null);
  const [cancellingId, setCancellingId] = useState<string | null>(null);

  const loadSourcesAndJobs = useCallback(async () => {
    try {
      const res = await fetch('/api/downloads/sources', {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (!res.ok) return;
      const data = (await res.json()) as {
        sources?: SourceAdapterStatus[];
        activeJobs?: DownloadJobSnapshot[];
      };
      if (data.sources) setSources(data.sources);
      if (data.activeJobs) setJobs(data.activeJobs);
    } catch {
      // keep existing state on transient error
    }
  }, [authToken]);

  useEffect(() => {
    if (telemetry?.sources) setSources(telemetry.sources);
    if (telemetry?.activeJobs) setJobs(telemetry.activeJobs);
  }, [telemetry]);

  useEffect(() => {
    if (!telemetry?.sources?.length) {
      void loadSourcesAndJobs();
    }
  }, [telemetry?.sources?.length, loadSourcesAndJobs]);

  const filteredSources = useMemo(() => {
    const q = sourceSearch.trim().toLowerCase();
    return sources.filter((s) => {
      if (statusFilter !== 'all' && s.capabilityStatus !== statusFilter) return false;
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        s.domain.toLowerCase().includes(q) ||
        s.mediaKinds.some((k) => k.includes(q))
      );
    });
  }, [sources, statusFilter, sourceSearch]);

  async function handleInspect(e: React.FormEvent) {
    e.preventDefault();
    if (!inspectQuery.trim()) return;
    setInspecting(true);
    setInspectError(null);
    try {
      const res = await fetch('/api/downloads/inspect', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ query: inspectQuery.trim(), kind: inspectKind }),
      });
      const data = await res.json();
      if (!res.ok) {
        setInspectError(data.error || 'Could not inspect sources.');
      } else {
        setInspectResult(data as InspectResult);
      }
    } catch {
      setInspectError('Network error running 20-source exact-match inspection.');
    } finally {
      setInspecting(false);
    }
  }

  async function handleCancelJob(jobId: string) {
    setCancellingId(jobId);
    try {
      const res = await fetch(`/api/downloads/jobs/${encodeURIComponent(jobId)}/cancel`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (res.ok) {
        const data = (await res.json()) as { activeJobs?: DownloadJobSnapshot[] };
        if (data.activeJobs) setJobs(data.activeJobs);
        await onRefresh();
      }
    } finally {
      setCancellingId(null);
    }
  }

  const readyCount = sources.filter((s) => s.active).length;

  return (
    <div className="space-y-6">
      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-white/10 bg-[#080B20] p-4 space-y-1">
          <span className="text-xs text-[#C0C0C0]/75 block">Configured Sources</span>
          <span className="text-2xl font-display font-bold text-white font-mono tabular-nums block">
            {readyCount} / {sources.length || 20}
          </span>
          <span className="text-[11px] font-mono text-[#00E5FF] block">Active &amp; cross-match ready</span>
        </div>
        <div className="rounded-xl border border-white/10 bg-[#080B20] p-4 space-y-1">
          <span className="text-xs text-[#C0C0C0]/75 block">Total Transfers</span>
          <span className="text-2xl font-display font-bold text-white font-mono tabular-nums block">
            {telemetry?.totalCount ?? 0}
          </span>
          <span className="text-[11px] font-mono text-[#C0C0C0]/70 tabular-nums block">
            {telemetry?.successCount ?? 0} verified · {telemetry?.failedCount ?? 0} rejected
          </span>
        </div>
        <div className="rounded-xl border border-white/10 bg-[#080B20] p-4 space-y-1">
          <span className="text-xs text-[#C0C0C0]/75 block">Verified Volume</span>
          <span className="text-2xl font-display font-bold text-[#00E5FF] font-mono tabular-nums block">
            {telemetry?.totalMb ?? 0} MB
          </span>
          <span className="text-[11px] font-mono text-[#C0C0C0]/70 block">Magic-byte checked</span>
        </div>
        <div className="rounded-xl border border-white/10 bg-[#080B20] p-4 space-y-1">
          <span className="text-xs text-[#C0C0C0]/75 block">Buffer Cache</span>
          <span className="text-2xl font-display font-bold text-white font-mono tabular-nums block">
            {telemetry?.cacheStats.entries ?? 0} / {telemetry?.cacheStats.maxEntries ?? 0}
          </span>
          <span className="text-[11px] font-mono text-[#C0C0C0]/70 tabular-nums block">
            {((telemetry?.cacheStats.approxBytes ?? 0) / (1024 * 1024)).toFixed(1)} MB resident
          </span>
        </div>
      </div>

      {/* Live Exact-Match Source Inspector */}
      <div className="rounded-xl border border-white/10 bg-[#080B20] p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-display font-semibold text-white">
              20-Source Exact-Match Inspector
            </h2>
            <p className="text-xs text-[#C0C0C0]/80 mt-0.5">
              Test automatic source selection, confidence scoring (minimum 55%), and licensing checks without dispatching to WhatsApp.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              void loadSourcesAndJobs();
              void onRefresh();
            }}
            className="px-3 py-1.5 rounded-lg border border-white/15 text-xs text-white hover:border-[#00E5FF] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Sync Telemetry</span>
          </button>
        </div>

        <form onSubmit={handleInspect} className="grid grid-cols-1 sm:grid-cols-12 gap-3">
          <input
            type="text"
            value={inspectQuery}
            onChange={(e) => setInspectQuery(e.target.value)}
            placeholder="Enter exact title, artist, repo, or public URL (e.g. NASA Apollo 11, Burna Boy)"
            className="sm:col-span-7 h-10 px-3.5 rounded-lg bg-[#050510] border border-white/15 text-xs font-mono text-white placeholder:text-[#C0C0C0]/45 focus:outline-none focus:border-[#00E5FF]"
          />
          <select
            value={inspectKind}
            onChange={(e) => setInspectKind(e.target.value as typeof inspectKind)}
            className="sm:col-span-3 h-10 px-3 rounded-lg bg-[#050510] border border-white/15 text-xs text-white focus:outline-none focus:border-[#00E5FF]"
          >
            <option value="audio">Audio</option>
            <option value="video">Video</option>
            <option value="image">Image</option>
            <option value="gif">GIF / Loop</option>
            <option value="document">Document / Archive</option>
          </select>
          <button
            type="submit"
            disabled={inspecting || !inspectQuery.trim()}
            className="sm:col-span-2 h-10 px-4 rounded-lg bg-[#00E5FF] text-[#050510] text-xs font-semibold hover:bg-[#33ECFF] disabled:opacity-45 inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {inspecting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Search className="w-3.5 h-3.5" />}
            <span>Inspect</span>
          </button>
        </form>

        {inspectError && (
          <div className="rounded-lg border border-[#FF00AA]/40 bg-[#FF00AA]/10 px-3.5 py-2.5 text-xs text-[#FF88CC]">
            {inspectError}
          </div>
        )}

        {inspectResult && (
          <div className="space-y-3 pt-2 border-t border-white/10">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono text-[#C0C0C0]">
              <span>
                Query: <strong className="text-white">{inspectResult.query}</strong> · Kind:{' '}
                <strong className="text-[#00E5FF]">{inspectResult.mediaKind.toUpperCase()}</strong>
              </span>
              <span className="tabular-nums">
                {inspectResult.candidates.length} verified candidate(s) above{' '}
                {Math.round(inspectResult.minConfidence * 100)}% confidence
              </span>
            </div>

            {inspectResult.restrictionNotes.length > 0 && (
              <div className="rounded-lg border border-amber-400/35 bg-amber-400/10 p-3 text-xs text-amber-200 space-y-1">
                {inspectResult.restrictionNotes.map((note, idx) => (
                  <p key={idx} className="flex items-start gap-2">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                    <span>{note}</span>
                  </p>
                ))}
              </div>
            )}

            {inspectResult.candidates.length === 0 ? (
              <p className="text-xs text-[#C0C0C0]/75 py-2">
                No verified match exceeded the exact-matching threshold. BWD-XMD refuses to substitute unrelated media.
              </p>
            ) : (
              <div className="overflow-x-auto rounded-lg border border-white/10">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-white/10 bg-[#050510] text-[#C0C0C0]/75">
                      <th className="py-2 px-3.5 font-medium">Title / Creator</th>
                      <th className="py-2 px-3.5 font-medium">Source Adapter</th>
                      <th className="py-2 px-3.5 font-medium">Format</th>
                      <th className="py-2 px-3.5 font-medium text-right">Match</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5 bg-[#050510]/50">
                    {inspectResult.candidates.map((c) => (
                      <tr key={c.id}>
                        <td className="py-2 px-3.5">
                          <span className="text-white font-medium block">{c.title}</span>
                          <span className="text-[#C0C0C0]/75 text-[11px]">{c.artist}</span>
                        </td>
                        <td className="py-2 px-3.5 font-mono text-[#00E5FF]">{c.sourceLabel}</td>
                        <td className="py-2 px-3.5 font-mono text-[#C0C0C0]">{c.fileFormat}</td>
                        <td className="py-2 px-3.5 font-mono text-right text-[#39FF14] tabular-nums">
                          {Math.round(c.matchScore * 100)}%
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>

      {/* 20-Source Adapter Matrix */}
      <div className="rounded-xl border border-white/10 bg-[#080B20] overflow-hidden">
        <div className="px-5 py-4 border-b border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-display font-semibold text-white">
              20 Configured Download Source Adapters
            </h2>
            <p className="text-xs text-[#C0C0C0]/75 mt-0.5">
              Independent adapters enforcing platform licensing, DRM boundaries, and SSRF protection.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={sourceSearch}
              onChange={(e) => setSourceSearch(e.target.value)}
              placeholder="Filter source..."
              className="h-8 px-3 rounded-lg bg-[#050510] border border-white/15 text-xs text-white placeholder:text-[#C0C0C0]/45 focus:outline-none focus:border-[#00E5FF]"
            />
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
              className="h-8 px-2.5 rounded-lg bg-[#050510] border border-white/15 text-xs text-white focus:outline-none focus:border-[#00E5FF]"
            >
              <option value="all">All Capabilities</option>
              <option value="live_direct">Direct Open Feeds</option>
              <option value="requires_api_key">API Key Adapters</option>
              <option value="metadata_and_crossmatch">Metadata &amp; Cross-Match</option>
              <option value="restricted_drm">DRM Respect</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-white/10 text-[#C0C0C0]/75 bg-[#050510]/60">
                <th className="py-2.5 px-4 font-medium">#</th>
                <th className="py-2.5 px-4 font-medium">Source &amp; Domain</th>
                <th className="py-2.5 px-4 font-medium">Media Types</th>
                <th className="py-2.5 px-4 font-medium">Adapter Mode</th>
                <th className="py-2.5 px-4 font-medium">Readiness</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {filteredSources.map((src) => (
                <tr key={src.id} className="hover:bg-white/[0.02]">
                  <td className="py-2.5 px-4 font-mono text-[#C0C0C0]/60 tabular-nums">
                    {String(src.index).padStart(2, '0')}
                  </td>
                  <td className="py-2.5 px-4">
                    <span className="font-medium text-white">{src.name}</span>
                    <span className="ml-2 font-mono text-[11px] text-[#00E5FF]">{src.domain}</span>
                    <p className="text-[11px] text-[#C0C0C0]/70 mt-0.5 max-w-md">{src.complianceNote}</p>
                  </td>
                  <td className="py-2.5 px-4 font-mono text-[#C0C0C0] whitespace-nowrap">
                    {src.mediaKinds.join(' · ')}
                  </td>
                  <td className="py-2.5 px-4 text-[#E6ECF5] whitespace-nowrap">
                    {CAPABILITY_LABELS[src.capabilityStatus]}
                    {src.requiresEnvKey ? (
                      <span className="block font-mono text-[10px] text-[#C0C0C0]/70">{src.requiresEnvKey}</span>
                    ) : null}
                  </td>
                  <td className="py-2.5 px-4 font-mono whitespace-nowrap">
                    {src.capabilityStatus === 'restricted_drm' ? (
                      <span className="inline-flex items-center gap-1.5 text-amber-300">
                        <ShieldCheck className="w-3.5 h-3.5" />
                        <span>METADATA / CROSS-MATCH</span>
                      </span>
                    ) : src.active ? (
                      <span className="inline-flex items-center gap-1.5 text-[#39FF14]">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>READY</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 text-[#FF00AA]">
                        <XCircle className="w-3.5 h-3.5" />
                        <span>NEEDS ENV KEY</span>
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Active & Recent Jobs */}
      {jobs.length > 0 && (
        <div className="rounded-xl border border-white/10 bg-[#080B20] overflow-hidden">
          <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between">
            <h2 className="text-sm font-display font-semibold text-white">Download Job Queue</h2>
            <span className="text-xs font-mono text-[#C0C0C0] tabular-nums">{jobs.length} tracked job(s)</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-white/10 text-[#C0C0C0]/75 bg-[#050510]/60">
                  <th className="py-2.5 px-4 font-medium">Job ID</th>
                  <th className="py-2.5 px-4 font-medium">Query</th>
                  <th className="py-2.5 px-4 font-medium">Kind</th>
                  <th className="py-2.5 px-4 font-medium">Status</th>
                  <th className="py-2.5 px-4 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {jobs.slice(0, 12).map((job) => {
                  const canCancel = job.status === 'searching' || job.status === 'downloading';
                  return (
                    <tr key={job.jobId}>
                      <td className="py-2.5 px-4 font-mono text-[#00E5FF]">{job.jobId}</td>
                      <td className="py-2.5 px-4 text-white max-w-xs truncate">{job.title || job.query}</td>
                      <td className="py-2.5 px-4 font-mono uppercase">{job.mediaKind}</td>
                      <td className="py-2.5 px-4 font-mono tabular-nums">
                        {job.status.toUpperCase()} · {job.progressPct}%
                      </td>
                      <td className="py-2.5 px-4 text-right">
                        {canCancel ? (
                          <button
                            type="button"
                            disabled={cancellingId === job.jobId}
                            onClick={() => handleCancelJob(job.jobId)}
                            className="text-[#FF00AA] hover:underline cursor-pointer"
                          >
                            {cancellingId === job.jobId ? 'Cancelling...' : 'Cancel Job'}
                          </button>
                        ) : (
                          <span className="text-[#C0C0C0]/60 font-mono">Settled</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Verified Download Transfer Log */}
      <div className="rounded-xl border border-white/10 bg-[#080B20] overflow-hidden">
        <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between">
          <h2 className="text-sm font-display font-semibold text-white">Recent Media Download Telemetry</h2>
          <span className="text-xs font-mono text-[#C0C0C0] tabular-nums">
            LRU Cache: {telemetry?.cacheStats.entries ?? 0} / {telemetry?.cacheStats.maxEntries ?? 0}
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-white/10 text-[#C0C0C0]/75 bg-[#050510]/60">
                <th className="py-2.5 px-4 font-medium">Command</th>
                <th className="py-2.5 px-4 font-medium">Title / Query</th>
                <th className="py-2.5 px-4 font-medium">Source &amp; Match</th>
                <th className="py-2.5 px-4 font-medium">Type</th>
                <th className="py-2.5 px-4 font-medium">Size</th>
                <th className="py-2.5 px-4 font-medium">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {(telemetry?.logs || []).length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-6 px-4 text-center text-[#C0C0C0]/60">
                    No media download executions logged yet. Run a download command or test the inspector above.
                  </td>
                </tr>
              ) : (
                telemetry?.logs.map((l) => (
                  <tr key={l.id}>
                    <td className="py-2.5 px-4 font-mono text-[#00E5FF]">.{l.command}</td>
                    <td className="py-2.5 px-4 text-white max-w-xs truncate">{l.title || l.queryOrUrl}</td>
                    <td className="py-2.5 px-4 text-[#C0C0C0] font-mono tabular-nums">
                      {l.sourceLabel}
                      {typeof l.matchScore === 'number' ? ` · ${Math.round(l.matchScore * 100)}%` : ''}
                    </td>
                    <td className="py-2.5 px-4 font-mono uppercase">{l.mediaKind}</td>
                    <td className="py-2.5 px-4 font-mono tabular-nums">
                      {(l.sizeBytes / (1024 * 1024)).toFixed(2)} MB
                    </td>
                    <td className={`py-2.5 px-4 font-mono ${l.status === 'success' ? 'text-[#39FF14]' : 'text-[#FF00AA]'}`}>
                      {l.status.toUpperCase()}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
