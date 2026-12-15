import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Database,
  HardDrive,
  Loader2,
  Plus,
  RotateCcw,
  Shield,
  Trash2,
} from 'lucide-react';
import type { AnalyticsPayload, BackupSnapshot, SecurityPayload } from '../types';

interface Props {
  authToken: string;
  authRole: 'owner' | 'admin';
  onRefresh: () => Promise<void>;
}

export const SystemAdminView: React.FC<Props> = ({ authToken, authRole, onRefresh }) => {
  const [analytics, setAnalytics] = useState<AnalyticsPayload | null>(null);
  const [security, setSecurity] = useState<SecurityPayload | null>(null);
  const [backups, setBackups] = useState<BackupSnapshot[]>([]);
  const [blacklistInput, setBlacklistInput] = useState('');
  const [whitelistInput, setWhitelistInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    const headers = { Authorization: `Bearer ${authToken}` };
    const [aRes, sRes, bRes] = await Promise.all([
      fetch('/api/analytics', { headers }),
      fetch('/api/security', { headers }),
      fetch('/api/backup', { headers }),
    ]);
    if (aRes.ok) setAnalytics(await aRes.json());
    if (sRes.ok) setSecurity(await sRes.json());
    if (bRes.ok) {
      const bd = await bRes.json();
      setBackups(bd.backups || []);
    }
  }, [authToken]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  async function handleSecurityList(kind: 'blacklist' | 'whitelist', action: 'add' | 'remove', phone: string) {
    if (!phone.trim()) return;
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/security/${kind}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ phone: phone.trim(), action }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback(data.error || 'Action failed.');
      } else {
        if (kind === 'blacklist') setBlacklistInput('');
        if (kind === 'whitelist') setWhitelistInput('');
        await loadData();
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateBackup() {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/backup', {
        method: 'POST',
        headers: { Authorization: `Bearer ${authToken}` },
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback(data.error || 'Backup failed.');
      } else {
        setFeedback(`Snapshot created: ${data.snapshot?.filename}`);
        await loadData();
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleRestoreBackup(filename: string) {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/backup/restore', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ filename }),
      });
      const data = await res.json();
      setFeedback(data.message || data.error || 'Restore completed.');
      await loadData();
      await onRefresh();
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteTask(id: string) {
    await fetch(`/api/scheduled-tasks/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${authToken}` },
    });
    await loadData();
  }

  return (
    <div className="space-y-6">
      {/* System Health KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-white/10 bg-[#080B20] p-4">
          <div className="flex items-center justify-between text-xs text-[#C0C0C0]/75">
            <span>Memory RSS / Heap</span>
            <Activity className="w-4 h-4 text-[#00E5FF]" />
          </div>
          <p className="mt-1 text-xl font-display font-bold text-white font-mono tabular-nums">
            {analytics ? `${analytics.system.rssMb} / ${analytics.system.heapUsedMb} MB` : '—'}
          </p>
        </div>

        <div className="rounded-xl border border-white/10 bg-[#080B20] p-4">
          <div className="flex items-center justify-between text-xs text-[#C0C0C0]/75">
            <span>DB Store &amp; Backups</span>
            <Database className="w-4 h-4 text-[#39FF14]" />
          </div>
          <p className="mt-1 text-xl font-display font-bold text-[#39FF14] font-mono tabular-nums">
            {analytics ? `${(analytics.dbHealth.storeBytes / 1024).toFixed(1)} KB` : '—'}
          </p>
        </div>

        <div className="rounded-xl border border-white/10 bg-[#080B20] p-4">
          <div className="flex items-center justify-between text-xs text-[#C0C0C0]/75">
            <span>AI Requests / Cache</span>
            <Shield className="w-4 h-4 text-[#A020F0]" />
          </div>
          <p className="mt-1 text-xl font-display font-bold text-white font-mono tabular-nums">
            {analytics
              ? `${analytics.analytics.aiStats.totalRequests} / ${analytics.analytics.aiStats.cacheHits}`
              : '—'}
          </p>
        </div>

        <div className="rounded-xl border border-white/10 bg-[#080B20] p-4">
          <div className="flex items-center justify-between text-xs text-[#C0C0C0]/75">
            <span>Media LRU Cache</span>
            <HardDrive className="w-4 h-4 text-[#FF00AA]" />
          </div>
          <p className="mt-1 text-xl font-display font-bold text-white font-mono tabular-nums">
            {analytics ? `${analytics.cacheStats.entries} / ${analytics.cacheStats.maxEntries}` : '—'}
          </p>
        </div>
      </div>

      {feedback && (
        <div className="rounded-lg border border-[#00E5FF]/40 bg-[#00E5FF]/10 px-4 py-2.5 text-xs text-[#E6ECF5]">
          {feedback}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Backups & Recovery */}
        <div className="lg:col-span-6 rounded-xl border border-white/10 bg-[#080B20] p-6 space-y-4">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h3 className="text-base font-display font-semibold text-white">Snapshots &amp; Recovery</h3>
              <p className="text-xs text-[#C0C0C0]/75">
                Create persistent JSON backups or restore prior state ({authRole === 'owner' ? 'Owner unlocked' : 'Owner required to restore'}).
              </p>
            </div>
            <button
              type="button"
              disabled={busy || authRole !== 'owner'}
              onClick={handleCreateBackup}
              className="px-3.5 py-2 rounded-lg bg-[#00E5FF] text-[#050510] text-xs font-semibold hover:bg-[#33ECFF] disabled:opacity-45 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
              <span>Create Backup</span>
            </button>
          </div>

          <div className="space-y-2 max-h-60 overflow-y-auto">
            {backups.length === 0 ? (
              <p className="text-xs text-[#C0C0C0]/60 p-3 rounded-lg bg-[#050510] border border-white/5">
                No snapshots created yet.
              </p>
            ) : (
              backups.map((b) => (
                <div
                  key={b.filename}
                  className="flex items-center justify-between p-3 rounded-lg bg-[#050510] border border-white/10 text-xs"
                >
                  <div>
                    <p className="font-mono text-white">{b.filename}</p>
                    <p className="text-[11px] text-[#C0C0C0]/65 font-mono tabular-nums">
                      {(b.sizeBytes / 1024).toFixed(1)} KB · {new Date(b.createdAt).toLocaleString()}
                    </p>
                  </div>
                  {authRole === 'owner' && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleRestoreBackup(b.filename)}
                      className="px-2.5 py-1 rounded bg-white/5 border border-white/15 text-[#00E5FF] hover:border-[#00E5FF] inline-flex items-center gap-1 cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>Restore</span>
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        </div>

        {/* Blacklist & Whitelist Security */}
        <div className="lg:col-span-6 rounded-xl border border-white/10 bg-[#080B20] p-6 space-y-4">
          <h3 className="text-base font-display font-semibold text-white">Blacklist &amp; Call Whitelist</h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <div className="flex gap-2">
                <input
                  type="text"
                  value={blacklistInput}
                  onChange={(e) => setBlacklistInput(e.target.value)}
                  placeholder="Blacklist phone..."
                  className="flex-1 h-9 px-3 rounded-lg bg-[#050510] border border-white/15 text-xs font-mono text-white focus:outline-none focus:border-[#FF00AA]"
                />
                <button
                  type="button"
                  disabled={busy || authRole !== 'owner' || !blacklistInput.trim()}
                  onClick={() => handleSecurityList('blacklist', 'add', blacklistInput)}
                  className="px-3 h-9 rounded-lg bg-[#FF00AA]/20 border border-[#FF00AA]/40 text-[#FF00AA] text-xs font-medium disabled:opacity-45 cursor-pointer"
                >
                  Block
                </button>
              </div>
              <div className="space-y-1 max-h-36 overflow-y-auto">
                {(security?.blacklist || []).map((n) => (
                  <div key={n} className="flex items-center justify-between px-2.5 py-1.5 rounded bg-[#050510] text-xs font-mono text-[#FF00AA]">
                    <span>{n}</span>
                    {authRole === 'owner' && (
                      <button
                        type="button"
                        onClick={() => handleSecurityList('blacklist', 'remove', n)}
                        className="text-[#C0C0C0] hover:text-white cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex gap-2">
                <input
                  type="text"
                  value={whitelistInput}
                  onChange={(e) => setWhitelistInput(e.target.value)}
                  placeholder="Whitelist phone..."
                  className="flex-1 h-9 px-3 rounded-lg bg-[#050510] border border-white/15 text-xs font-mono text-white focus:outline-none focus:border-[#39FF14]"
                />
                <button
                  type="button"
                  disabled={busy || authRole !== 'owner' || !whitelistInput.trim()}
                  onClick={() => handleSecurityList('whitelist', 'add', whitelistInput)}
                  className="px-3 h-9 rounded-lg bg-[#39FF14]/15 border border-[#39FF14]/40 text-[#39FF14] text-xs font-medium disabled:opacity-45 cursor-pointer"
                >
                  Trust
                </button>
              </div>
              <div className="space-y-1 max-h-36 overflow-y-auto">
                {(security?.whitelist || []).map((n) => (
                  <div key={n} className="flex items-center justify-between px-2.5 py-1.5 rounded bg-[#050510] text-xs font-mono text-[#39FF14]">
                    <span>{n}</span>
                    {authRole === 'owner' && (
                      <button
                        type="button"
                        onClick={() => handleSecurityList('whitelist', 'remove', n)}
                        className="text-[#C0C0C0] hover:text-white cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Top Commands Analytics & Security Audit Log */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-6 rounded-xl border border-white/10 bg-[#080B20] p-6 space-y-3">
          <h3 className="text-base font-display font-semibold text-white">Top Executed Commands</h3>
          <div className="space-y-2 max-h-64 overflow-y-auto">
            {(analytics?.analytics.topCommands || []).length === 0 ? (
              <p className="text-xs text-[#C0C0C0]/60">Run commands to populate latency &amp; execution analytics.</p>
            ) : (
              analytics?.analytics.topCommands.map((cmd) => (
                <div key={cmd.name} className="flex items-center justify-between p-2.5 rounded-lg bg-[#050510] border border-white/5 text-xs font-mono">
                  <span className="text-[#00E5FF]">.{cmd.name}</span>
                  <span className="text-[#C0C0C0] tabular-nums">
                    {cmd.count} runs · {cmd.avgMs}ms avg · {cmd.errors} err
                  </span>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="lg:col-span-6 rounded-xl border border-white/10 bg-[#080B20] p-6 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-display font-semibold text-white">Security Audit Trail &amp; Tasks</h3>
            <span className="text-xs font-mono text-[#C0C0C0]/70">
              Unknowns: {analytics?.analytics.unknownContactCount ?? 0}
            </span>
          </div>
          <div className="space-y-2 max-h-64 overflow-y-auto">
            {(analytics?.scheduledTasks || []).map((t) => (
              <div key={t.id} className="flex items-center justify-between p-2.5 rounded-lg bg-[#050510] border border-[#A020F0]/25 text-xs">
                <div>
                  <span className="font-mono text-[#A020F0]">TASK [{t.status}]</span>
                  <p className="text-white">{t.message}</p>
                </div>
                <button
                  type="button"
                  onClick={() => handleDeleteTask(t.id)}
                  className="text-[#C0C0C0] hover:text-[#FF00AA] cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
            {(analytics?.auditLogs || []).slice(0, 15).map((log) => (
              <div key={log.id} className="p-2.5 rounded-lg bg-[#050510] border border-white/5 text-xs space-y-0.5">
                <div className="flex items-center justify-between font-mono text-[11px] text-[#C0C0C0]/65">
                  <span className="text-[#00E5FF]">{log.action}</span>
                  <span>{new Date(log.timestamp).toLocaleTimeString()}</span>
                </div>
                <p className="text-[#E6ECF5]">
                  {log.actor} → {log.target} {log.detail ? `(${log.detail})` : ''}
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
