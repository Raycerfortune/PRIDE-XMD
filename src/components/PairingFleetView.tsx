import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  KeyRound,
  Link2,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  Smartphone,
  Trash2,
  Unplug,
  Upload,
} from 'lucide-react';
import type { PairingSession, PairingStatus } from '../types';

interface Props {
  authToken: string;
  sessions: PairingSession[];
  capacity: number;
  onRefresh: () => Promise<void>;
  openBulkModal: boolean;
  setOpenBulkModal: (open: boolean) => void;
}

const STATUS_META: Record<PairingStatus, { label: string; colorClass: string }> = {
  connected: { label: 'Connected', colorClass: 'text-[#39FF14]' },
  pairing_ready: { label: 'Code Active', colorClass: 'text-[#00E5FF]' },
  connecting: { label: 'Connecting', colorClass: 'text-[#A020F0]' },
  idle: { label: 'Queued', colorClass: 'text-[#C0C0C0]' },
  disconnected: { label: 'Disconnected', colorClass: 'text-amber-400' },
  error: { label: 'Attention', colorClass: 'text-[#FF00AA]' },
};

export const PairingFleetView: React.FC<Props> = ({
  authToken,
  sessions,
  capacity,
  onRefresh,
  openBulkModal,
  setOpenBulkModal,
}) => {
  const [phoneInput, setPhoneInput] = useState('');
  const [labelInput, setLabelInput] = useState('');
  const [bulkText, setBulkText] = useState('');
  const [filter, setFilter] = useState<'all' | PairingStatus>('all');
  const [search, setSearch] = useState('');
  const [busyPhone, setBusyPhone] = useState<string | null>(null);
  const [isAddingSingle, setIsAddingSingle] = useState(false);
  const [isBulkSubmitting, setIsBulkSubmitting] = useState(false);
  const [isBatchPairing, setIsBatchPairing] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [nowTick, setNowTick] = useState(Date.now());
  const [activeShowcase, setActiveShowcase] = useState<PairingSession | null>(null);

  useEffect(() => {
    const timer = setInterval(() => setNowTick(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    const latestReady =
      sessions.find((s) => s.status === 'pairing_ready' && s.pairingCodeFormatted) ||
      sessions.find((s) => s.status === 'connected') ||
      sessions[0] ||
      null;
    if (!activeShowcase && latestReady) {
      setActiveShowcase(latestReady);
    } else if (activeShowcase) {
      const updated = sessions.find((s) => s.phone === activeShowcase.phone);
      if (updated) setActiveShowcase(updated);
    }
  }, [sessions, activeShowcase]);

  const filteredSessions = useMemo(() => {
    const q = search.trim().toLowerCase();
    return sessions.filter((s) => {
      if (filter !== 'all' && s.status !== filter) return false;
      if (!q) return true;
      return (
        s.phone.toLowerCase().includes(q) ||
        s.label.toLowerCase().includes(q) ||
        (s.pairingCodeFormatted || '').toLowerCase().includes(q)
      );
    });
  }, [sessions, filter, search]);

  async function handlePairSingle(e: React.FormEvent) {
    e.preventDefault();
    if (!phoneInput.trim()) return;
    setIsAddingSingle(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/sessions/pair', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
        body: JSON.stringify({ phone: phoneInput.trim(), label: labelInput.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: 'err', text: data.error || 'Unable to initiate pairing.' });
      } else {
        setActiveShowcase(data.session);
        setPhoneInput('');
        setLabelInput('');
        if (data.session?.pairingCodeFormatted) {
          setFeedback({
            type: 'ok',
            text: `Active WhatsApp pairing code issued for +${data.session.phone}: ${data.session.pairingCodeFormatted}`,
          });
        } else if (data.session?.lastError) {
          setFeedback({ type: 'err', text: data.session.lastError });
        }
        await onRefresh();
      }
    } catch {
      setFeedback({ type: 'err', text: 'Network error while requesting pairing code.' });
    } finally {
      setIsAddingSingle(false);
    }
  }

  async function handleBulkAdd(pairImmediately: boolean) {
    if (!bulkText.trim()) return;
    setIsBulkSubmitting(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/sessions/add', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
        body: JSON.stringify({ bulkText }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: 'err', text: data.error || 'Bulk import failed.' });
        return;
      }
      const addedList: PairingSession[] = data.added || [];
      const skippedCount = (data.skipped || []).length;
      if (pairImmediately && addedList.length > 0) {
        await fetch('/api/sessions/pair-batch', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
          body: JSON.stringify({ phones: addedList.map((s) => s.phone) }),
        });
      }
      setFeedback({
        type: 'ok',
        text: `Imported ${addedList.length} phone number(s)${skippedCount ? ` · ${skippedCount} skipped` : ''}${pairImmediately ? ' · Active code generation started' : ''}.`,
      });
      setBulkText('');
      setOpenBulkModal(false);
      await onRefresh();
    } catch {
      setFeedback({ type: 'err', text: 'Bulk import request failed.' });
    } finally {
      setIsBulkSubmitting(false);
    }
  }

  async function handleRequestCodeForRow(phone: string) {
    setBusyPhone(phone);
    setFeedback(null);
    try {
      const res = await fetch('/api/sessions/pair', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
        body: JSON.stringify({ phone }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: 'err', text: data.error || 'Failed to generate pairing code.' });
      } else {
        setActiveShowcase(data.session);
        await onRefresh();
      }
    } finally {
      setBusyPhone(null);
    }
  }

  async function handleBatchPairPending() {
    const targets = sessions
      .filter((s) => s.status !== 'connected' && s.status !== 'connecting')
      .map((s) => s.phone);
    if (targets.length === 0) return;
    setIsBatchPairing(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/sessions/pair-batch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
        body: JSON.stringify({ phones: targets }),
      });
      const data = await res.json();
      setFeedback({
        type: res.ok ? 'ok' : 'err',
        text: data.message || data.error || 'Batch pairing started.',
      });
    } finally {
      setIsBatchPairing(false);
    }
  }

  async function handleDisconnect(phone: string) {
    setBusyPhone(phone);
    try {
      await fetch('/api/sessions/disconnect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
        body: JSON.stringify({ phone }),
      });
      await onRefresh();
    } finally {
      setBusyPhone(null);
    }
  }

  async function handleRemove(phone: string) {
    setBusyPhone(phone);
    try {
      await fetch(`/api/sessions/${encodeURIComponent(phone)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${authToken}` },
      });
      await onRefresh();
    } finally {
      setBusyPhone(null);
    }
  }

  function handleCopyCode(code: string, id: string) {
    void navigator.clipboard?.writeText(code.replace(/-/g, ''));
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1800);
  }

  const remainingSlots = Math.max(0, capacity - sessions.length);
  const connectedCount = sessions.filter((s) => s.status === 'connected').length;
  const readyCount = sessions.filter((s) => s.status === 'pairing_ready').length;

  return (
    <div className="space-y-8">
      {/* Hero Banner & Active Pairing Spotlight */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-7 relative overflow-hidden rounded-xl border border-white/10 bg-[#080B20]">
          <img
            src="/src/assets/images/pride_menu_banner_1797099311635.jpg"
            alt="PRIDE AI cyberpunk circuit backdrop"
            referrerPolicy="no-referrer"
            className="absolute inset-0 h-full w-full object-cover opacity-35"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#050510] via-[#050510]/75 to-transparent" />
          <div className="relative p-6 sm:p-8 flex flex-col justify-between h-full min-h-[260px]">
            <div className="flex items-center gap-4">
              <img
                src="/src/assets/images/pride_bot_avatar_1797099310772.jpg"
                alt="PRIDE AI core emblem"
                referrerPolicy="no-referrer"
                className="w-12 h-12 rounded-lg object-cover border border-[#00E5FF]/40 shrink-0"
              />
              <div>
                <p className="text-xs font-mono text-[#00E5FF] tracking-wide">
                  Multi-Device Pairing Engine · {sessions.length} / {capacity} Numbers
                </p>
                <h1 className="text-2xl sm:text-3xl font-bold text-white tracking-tight" style={{ textWrap: 'balance' }}>
                  Pair 50+ WhatsApp Numbers with Active Codes
                </h1>
              </div>
            </div>

            <form onSubmit={handlePairSingle} className="mt-6 grid grid-cols-1 sm:grid-cols-12 gap-3">
              <div className="sm:col-span-5">
                <label htmlFor="wa-phone-input" className="sr-only">
                  Phone Number with Country Code
                </label>
                <input
                  id="wa-phone-input"
                  type="text"
                  value={phoneInput}
                  onChange={(e) => setPhoneInput(e.target.value)}
                  placeholder="Phone e.g. 14155552671"
                  className="w-full h-11 px-3.5 rounded-lg bg-[#050510]/90 border border-white/15 text-sm font-mono text-white placeholder:text-[#C0C0C0]/50 focus:outline-none focus:border-[#00E5FF]"
                />
              </div>
              <div className="sm:col-span-3">
                <label htmlFor="wa-label-input" className="sr-only">
                  Label
                </label>
                <input
                  id="wa-label-input"
                  type="text"
                  value={labelInput}
                  onChange={(e) => setLabelInput(e.target.value)}
                  placeholder="Label (optional)"
                  className="w-full h-11 px-3.5 rounded-lg bg-[#050510]/90 border border-white/15 text-sm text-white placeholder:text-[#C0C0C0]/50 focus:outline-none focus:border-[#00E5FF]"
                />
              </div>
              <div className="sm:col-span-4 flex gap-2">
                <button
                  type="submit"
                  disabled={isAddingSingle || !phoneInput.trim()}
                  className="flex-1 h-11 px-4 rounded-lg bg-[#00E5FF] text-[#050510] text-sm font-semibold hover:bg-[#33ECFF] disabled:opacity-50 transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {isAddingSingle ? <Loader2 className="w-4 h-4 animate-spin" /> : <KeyRound className="w-4 h-4" />}
                  <span>Get Pair Code</span>
                </button>
              </div>
            </form>
          </div>
        </div>

        {/* Active Pairing Code Spotlight */}
        <div className="lg:col-span-5 rounded-xl border border-white/10 bg-[#080B20] p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-4">
              <h2 className="text-base font-semibold text-white">Active Pairing Code</h2>
              <button
                type="button"
                onClick={() => setOpenBulkModal(true)}
                className="text-xs font-medium text-[#00E5FF] hover:underline inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Bulk Import 50+ Numbers</span>
              </button>
            </div>

            {activeShowcase ? (
              <div className="mt-5 space-y-4">
                <div className="flex items-center justify-between text-xs text-[#C0C0C0]">
                  <span className="font-mono tabular-nums">+{activeShowcase.phone} · {activeShowcase.label}</span>
                  <span className={`font-medium ${STATUS_META[activeShowcase.status].colorClass}`}>
                    {STATUS_META[activeShowcase.status].label}
                  </span>
                </div>

                {activeShowcase.pairingCodeFormatted ? (
                  <div className="p-4 rounded-lg bg-[#050510] border border-[#00E5FF]/35 flex items-center justify-between gap-4">
                    <div>
                      <p className="text-xs text-[#C0C0C0]/70">Enter this 8-character code on WhatsApp</p>
                      <p className="mt-1 text-2xl sm:text-3xl font-mono font-bold tracking-[0.2em] text-[#00E5FF] tabular-nums">
                        {activeShowcase.pairingCodeFormatted}
                      </p>
                      {activeShowcase.pairingCodeExpiresAt && (
                        <p className="mt-1 text-xs font-mono text-[#C0C0C0]/80 tabular-nums">
                          Expires in {Math.max(0, Math.ceil((activeShowcase.pairingCodeExpiresAt - nowTick) / 1000))}s
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => handleCopyCode(activeShowcase.pairingCodeFormatted!, activeShowcase.id)}
                      className="h-10 px-3 rounded-lg border border-white/15 bg-[#080B20] text-white hover:border-[#00E5FF] text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {copiedId === activeShowcase.id ? <Check className="w-3.5 h-3.5 text-[#39FF14]" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copiedId === activeShowcase.id ? 'Copied' : 'Copy'}</span>
                    </button>
                  </div>
                ) : activeShowcase.status === 'connected' ? (
                  <div className="p-4 rounded-lg bg-[#050510] border border-[#39FF14]/35">
                    <p className="text-sm font-medium text-[#39FF14]">Session Linked & Listening</p>
                    <p className="mt-1 text-xs text-[#C0C0C0] font-mono">
                      JID: {activeShowcase.connectedJid || `${activeShowcase.phone}@s.whatsapp.net`}
                    </p>
                  </div>
                ) : (
                  <div className="p-4 rounded-lg bg-[#050510] border border-white/10">
                    <p className="text-xs text-[#C0C0C0]">
                      {activeShowcase.lastError || 'Click Refresh Code to issue an active 8-digit WhatsApp pairing code.'}
                    </p>
                  </div>
                )}
              </div>
            ) : (
              <div className="mt-5 p-4 rounded-lg bg-[#050510] border border-white/10">
                <p className="text-sm text-[#C0C0C0]">
                  Enter a WhatsApp number with country code or bulk-import up to {capacity} numbers to generate live pairing codes.
                </p>
              </div>
            )}
          </div>

          <p className="mt-4 text-xs text-[#C0C0C0]/75 leading-relaxed">
            On your phone: Open WhatsApp → Linked Devices → Link a Device → Link with phone number instead.
          </p>
        </div>
      </div>

      {/* KPI Summary Row */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="rounded-xl border border-white/10 bg-[#080B20] p-4">
          <p className="text-xs text-[#C0C0C0]/75">Registered Numbers</p>
          <p className="mt-1 text-2xl font-display font-bold text-white tabular-nums">
            {sessions.length} <span className="text-sm font-normal text-[#C0C0C0]/60">/ {capacity}</span>
          </p>
        </div>
        <div className="rounded-xl border border-white/10 bg-[#080B20] p-4">
          <p className="text-xs text-[#C0C0C0]/75">Connected Sessions</p>
          <p className="mt-1 text-2xl font-display font-bold text-[#39FF14] tabular-nums">{connectedCount}</p>
        </div>
        <div className="rounded-xl border border-white/10 bg-[#080B20] p-4">
          <p className="text-xs text-[#C0C0C0]/75">Active Pair Codes</p>
          <p className="mt-1 text-2xl font-display font-bold text-[#00E5FF] tabular-nums">{readyCount}</p>
        </div>
        <div className="rounded-xl border border-white/10 bg-[#080B20] p-4">
          <p className="text-xs text-[#C0C0C0]/75">Available Slots</p>
          <p className="mt-1 text-2xl font-display font-bold text-white tabular-nums">{remainingSlots}</p>
        </div>
      </div>

      {feedback && (
        <div
          className={`rounded-lg border px-4 py-3 text-sm ${
            feedback.type === 'ok'
              ? 'border-[#00E5FF]/40 bg-[#00E5FF]/10 text-[#E6ECF5]'
              : 'border-[#FF00AA]/40 bg-[#FF00AA]/10 text-[#FFD6EC]'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Registry Toolbar + Data Table */}
      <div className="rounded-xl border border-white/10 bg-[#080B20] overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-white/10 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'connected', label: 'Connected' },
                { id: 'pairing_ready', label: 'Code Active' },
                { id: 'idle', label: 'Queued' },
                { id: 'error', label: 'Attention' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  filter === tab.id
                    ? 'bg-[#00E5FF] text-[#050510]'
                    : 'bg-[#050510] text-[#C0C0C0] hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="relative">
              <Search className="w-4 h-4 text-[#C0C0C0]/60 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search phone or code..."
                className="h-9 pl-9 pr-3 rounded-lg bg-[#050510] border border-white/10 text-xs text-white placeholder:text-[#C0C0C0]/50 focus:outline-none focus:border-[#00E5FF]"
              />
            </div>

            <button
              type="button"
              onClick={handleBatchPairPending}
              disabled={isBatchPairing || sessions.length === 0}
              className="h-9 px-3.5 rounded-lg border border-[#A020F0]/50 bg-[#A020F0]/15 text-xs font-medium text-white hover:bg-[#A020F0]/25 disabled:opacity-50 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isBatchPairing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Link2 className="w-3.5 h-3.5 text-[#00E5FF]" />}
              <span>Generate All Codes</span>
            </button>
          </div>
        </div>

        {filteredSessions.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <Smartphone className="w-8 h-8 text-[#00E5FF]/60 mx-auto" />
            <p className="text-sm font-medium text-white">No phone numbers in this view yet</p>
            <p className="text-xs text-[#C0C0C0]/75 max-w-md mx-auto">
              Add a single phone number above or bulk-paste 50+ phone numbers to generate active WhatsApp pairing codes.
            </p>
            <button
              type="button"
              onClick={() => setOpenBulkModal(true)}
              className="mt-2 px-4 py-2 rounded-lg bg-[#00E5FF] text-[#050510] text-xs font-semibold hover:bg-[#33ECFF] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Bulk Import Numbers</span>
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-white/10 text-xs text-[#C0C0C0]/75 bg-[#050510]/60">
                  <th className="py-3 px-4 font-medium">Phone Number</th>
                  <th className="py-3 px-4 font-medium">Label</th>
                  <th className="py-3 px-4 font-medium">Status</th>
                  <th className="py-3 px-4 font-medium">Active Pair Code</th>
                  <th className="py-3 px-4 font-medium text-right">Msgs</th>
                  <th className="py-3 px-4 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5 text-sm">
                {filteredSessions.map((s) => {
                  const meta = STATUS_META[s.status];
                  const isBusy = busyPhone === s.phone;
                  const secsLeft =
                    s.status === 'pairing_ready' && s.pairingCodeExpiresAt
                      ? Math.max(0, Math.ceil((s.pairingCodeExpiresAt - nowTick) / 1000))
                      : null;

                  return (
                    <tr
                      key={s.id}
                      onClick={() => setActiveShowcase(s)}
                      className="hover:bg-white/[0.03] transition-colors cursor-pointer"
                    >
                      <td className="py-2.5 px-4 font-mono text-xs text-white tabular-nums whitespace-nowrap">
                        +{s.phone}
                      </td>
                      <td className="py-2.5 px-4 text-xs text-[#C0C0C0] truncate max-w-[160px]">{s.label}</td>
                      <td className="py-2.5 px-4 text-xs whitespace-nowrap">
                        <span className={`font-medium ${meta.colorClass}`}>{meta.label}</span>
                        {s.lastError && s.status === 'error' && (
                          <span className="block text-[11px] text-[#C0C0C0]/70 truncate max-w-[200px]">
                            {s.lastError}
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-4 font-mono text-xs tabular-nums whitespace-nowrap">
                        {s.pairingCodeFormatted ? (
                          <div className="inline-flex items-center gap-2">
                            <span className="text-[#00E5FF] font-semibold tracking-wider">
                              {s.pairingCodeFormatted}
                            </span>
                            {secsLeft !== null && (
                              <span className="text-[11px] text-[#C0C0C0]/60">({secsLeft}s)</span>
                            )}
                            <button
                              type="button"
                              aria-label="Copy pairing code"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleCopyCode(s.pairingCodeFormatted!, s.id);
                              }}
                              className="p-1 text-[#C0C0C0] hover:text-[#00E5FF] cursor-pointer"
                            >
                              {copiedId === s.id ? <Check className="w-3.5 h-3.5 text-[#39FF14]" /> : <Copy className="w-3.5 h-3.5" />}
                            </button>
                          </div>
                        ) : s.status === 'connected' ? (
                          <span className="text-[#39FF14]">Linked</span>
                        ) : (
                          <span className="text-[#C0C0C0]/40">—</span>
                        )}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono text-xs text-[#C0C0C0] tabular-nums">
                        {s.messagesHandled}
                      </td>
                      <td className="py-2.5 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                          {s.status !== 'connected' ? (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleRequestCodeForRow(s.phone)}
                              className="px-2.5 py-1 rounded bg-[#00E5FF]/15 text-[#00E5FF] hover:bg-[#00E5FF]/25 text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
                            >
                              {isBusy ? <Loader2 className="w-3 h-3 animate-spin" /> : <RefreshCw className="w-3 h-3" />}
                              <span>Get Code</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleDisconnect(s.phone)}
                              className="px-2.5 py-1 rounded bg-white/5 text-[#C0C0C0] hover:text-white text-xs inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Unplug className="w-3 h-3" />
                              <span>Unlink</span>
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={isBusy}
                            aria-label={`Remove ${s.phone}`}
                            onClick={() => handleRemove(s.phone)}
                            className="p-1.5 rounded text-[#C0C0C0]/70 hover:text-[#FF00AA] cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Bulk 50+ Numbers Modal */}
      {openBulkModal && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="w-full max-w-xl rounded-xl border border-white/15 bg-[#080B20] p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-display font-semibold text-white">
                Bulk Import Phone Numbers (Up to {capacity} Slots)
              </h3>
              <button
                type="button"
                onClick={() => setOpenBulkModal(false)}
                className="text-xs text-[#C0C0C0] hover:text-white cursor-pointer"
              >
                Close
              </button>
            </div>
            <p className="text-xs text-[#C0C0C0] leading-relaxed">
              Paste 50+ phone numbers with country codes (one per line or comma-separated). Optionally append a label after a pipe, e.g. <span className="font-mono text-[#00E5FF]">14155552671 | Support Line 1</span>.
            </p>
            <textarea
              rows={9}
              value={bulkText}
              onChange={(e) => setBulkText(e.target.value)}
              placeholder={`14155550101 | Node 01\n14155550102 | Node 02\n447700900103 | UK Desk`}
              className="w-full p-3 rounded-lg bg-[#050510] border border-white/15 text-xs font-mono text-white placeholder:text-[#C0C0C0]/40 focus:outline-none focus:border-[#00E5FF]"
            />
            <div className="flex flex-wrap items-center justify-end gap-3">
              <button
                type="button"
                disabled={isBulkSubmitting || !bulkText.trim()}
                onClick={() => handleBulkAdd(false)}
                className="px-4 py-2 rounded-lg border border-white/15 text-xs font-medium text-white hover:bg-white/5 disabled:opacity-50 cursor-pointer"
              >
                Import to Queue
              </button>
              <button
                type="button"
                disabled={isBulkSubmitting || !bulkText.trim()}
                onClick={() => handleBulkAdd(true)}
                className="px-4 py-2 rounded-lg bg-[#00E5FF] text-[#050510] text-xs font-semibold hover:bg-[#33ECFF] disabled:opacity-50 inline-flex items-center gap-2 cursor-pointer"
              >
                {isBulkSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Import & Generate Active Codes</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
