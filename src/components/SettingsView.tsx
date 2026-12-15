import React, { useEffect, useState } from 'react';
import { Loader2, Save } from 'lucide-react';
import type { BotLogEntry, BotSettings } from '../types';

interface Props {
  authToken: string;
  settings: BotSettings | null;
  logs: BotLogEntry[];
  onRefresh: () => Promise<void>;
}

export const SettingsView: React.FC<Props> = ({ authToken, settings, logs, onRefresh }) => {
  const [form, setForm] = useState<BotSettings | null>(settings);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    setForm(settings);
  }, [settings]);

  if (!form) {
    return (
      <div className="rounded-xl border border-white/10 bg-[#080B20] p-8 text-center text-sm text-[#C0C0C0]">
        Loading configuration...
      </div>
    );
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!form) return;
    setSaving(true);
    setSavedMsg(null);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/settings', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify(form),
      });
      if (res.ok) {
        setSavedMsg('BUSH BOT V3 configuration saved.');
        await onRefresh();
      } else {
        const data = await res.json().catch(() => ({}));
        setErrorMsg(data.error || 'Failed to save configuration.');
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <form onSubmit={handleSave} className="lg:col-span-7 rounded-xl border border-white/10 bg-[#080B20] p-6 space-y-5">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-display font-semibold text-white">BUSH BOT V3 &amp; Security Configuration</h2>
            <p className="text-xs text-[#C0C0C0]/80">
              AI &amp; dashboard secrets remain strictly server-side in environment variables.
            </p>
          </div>
          <button
            type="submit"
            disabled={saving}
            className="px-4 py-2 rounded-lg bg-[#00E5FF] text-[#050510] text-xs font-semibold hover:bg-[#33ECFF] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            <span>Save Changes</span>
          </button>
        </div>

        {savedMsg && <p className="text-xs text-[#39FF14]">{savedMsg}</p>}
        {errorMsg && <p className="text-xs text-[#FF00AA]">{errorMsg}</p>}

        {/* Core Identity & Provider */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <label className="block space-y-1.5">
            <span className="text-xs text-[#C0C0C0]">Owner Name (Generator)</span>
            <input
              type="text"
              value={form.ownerName}
              onChange={(e) => setForm({ ...form, ownerName: e.target.value })}
              className="w-full h-10 px-3 rounded-lg bg-[#050510] border border-white/15 text-xs text-white focus:outline-none focus:border-[#00E5FF]"
            />
          </label>
          <label className="block space-y-1.5">
            <span className="text-xs text-[#C0C0C0]">Owner WhatsApp Number</span>
            <input
              type="text"
              value={form.ownerNumber}
              onChange={(e) => setForm({ ...form, ownerNumber: e.target.value })}
              placeholder="e.g. 0768832979"
              className="w-full h-10 px-3 rounded-lg bg-[#050510] border border-white/15 text-xs font-mono text-white focus:outline-none focus:border-[#00E5FF]"
            />
          </label>
          <label className="block space-y-1.5">
            <span className="text-xs text-[#C0C0C0]">Owner Gmail</span>
            <input
              type="email"
              value={form.ownerEmail || ''}
              onChange={(e) => setForm({ ...form, ownerEmail: e.target.value })}
              placeholder="bushgeorge477@gmail.com"
              className="w-full h-10 px-3 rounded-lg bg-[#050510] border border-white/15 text-xs font-mono text-white focus:outline-none focus:border-[#00E5FF]"
            />
          </label>
          <label className="block space-y-1.5">
            <span className="text-xs text-[#C0C0C0]">Creation Date</span>
            <input
              type="text"
              value={form.createdDate || ''}
              onChange={(e) => setForm({ ...form, createdDate: e.target.value })}
              placeholder="2026/12/12"
              className="w-full h-10 px-3 rounded-lg bg-[#050510] border border-white/15 text-xs font-mono text-white focus:outline-none focus:border-[#00E5FF]"
            />
          </label>
          <label className="block space-y-1.5">
            <span className="text-xs text-[#C0C0C0]">Command Prefix</span>
            <input
              type="text"
              maxLength={2}
              value={form.prefix}
              onChange={(e) => setForm({ ...form, prefix: e.target.value })}
              className="w-full h-10 px-3 rounded-lg bg-[#050510] border border-white/15 text-xs font-mono text-white focus:outline-none focus:border-[#00E5FF]"
            />
          </label>
          <label className="block space-y-1.5">
            <span className="text-xs text-[#C0C0C0]">Access Mode</span>
            <select
              value={form.mode}
              onChange={(e) => setForm({ ...form, mode: e.target.value as 'public' | 'private' })}
              className="w-full h-10 px-3 rounded-lg bg-[#050510] border border-white/15 text-xs text-white focus:outline-none focus:border-[#00E5FF]"
            >
              <option value="public">Public (All Users)</option>
              <option value="private">Private (Owner &amp; Verified Admins Only)</option>
            </select>
          </label>
          <label className="block space-y-1.5">
            <span className="text-xs text-[#C0C0C0]">Default AI Provider</span>
            <select
              value={form.activeAiProvider}
              onChange={(e) => setForm({ ...form, activeAiProvider: e.target.value as BotSettings['activeAiProvider'] })}
              className="w-full h-10 px-3 rounded-lg bg-[#050510] border border-white/15 text-xs text-white focus:outline-none focus:border-[#00E5FF]"
            >
              <option value="gemini">{form.ownerName || 'GEORGE BUSH'} AI Brain</option>
              <option value="openai">OpenAI (with Gemini fallback)</option>
              <option value="deepseek">DeepSeek (with Gemini fallback)</option>
              <option value="grok">Grok (with Gemini fallback)</option>
              <option value="mistral">Mistral (with Gemini fallback)</option>
              <option value="qwen">Qwen (with Gemini fallback)</option>
              <option value="blackbox">Blackbox AI (with Gemini fallback)</option>
              <option value="meta">Meta AI (with Gemini fallback)</option>
            </select>
          </label>
          <label className="block space-y-1.5">
            <span className="text-xs text-[#C0C0C0]">Max Pairing Number Slots (50–250)</span>
            <input
              type="number"
              min={50}
              max={250}
              value={form.maxPairingSlots}
              onChange={(e) => setForm({ ...form, maxPairingSlots: Math.max(50, Number(e.target.value) || 100) })}
              className="w-full h-10 px-3 rounded-lg bg-[#050510] border border-white/15 text-xs font-mono text-white tabular-nums focus:outline-none focus:border-[#00E5FF]"
            />
          </label>
        </div>

        {/* AI Brain & Warning Controls */}
        <div className="pt-3 border-t border-white/10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <label className="block space-y-1.5">
            <span className="text-xs text-[#C0C0C0]">Warning Threshold (N)</span>
            <input
              type="number"
              min={1}
              max={10}
              value={form.warningThreshold ?? 3}
              onChange={(e) => setForm({ ...form, warningThreshold: Math.min(10, Math.max(1, Number(e.target.value) || 3)) })}
              className="w-full h-10 px-3 rounded-lg bg-[#050510] border border-white/15 text-xs font-mono text-white tabular-nums focus:outline-none focus:border-[#00E5FF]"
            />
          </label>
          <label className="block space-y-1.5">
            <span className="text-xs text-[#C0C0C0]">AI Confidence (0.1–1)</span>
            <input
              type="number"
              step={0.05}
              min={0.1}
              max={1}
              value={form.aiConfidenceThreshold ?? 0.65}
              onChange={(e) => setForm({ ...form, aiConfidenceThreshold: Math.min(1, Math.max(0.1, Number(e.target.value) || 0.65)) })}
              className="w-full h-10 px-3 rounded-lg bg-[#050510] border border-white/15 text-xs font-mono text-white tabular-nums focus:outline-none focus:border-[#00E5FF]"
            />
          </label>
          <label className="block space-y-1.5">
            <span className="text-xs text-[#C0C0C0]">AI Verbosity Mode</span>
            <select
              value={form.aiResponseMode || 'balanced'}
              onChange={(e) => setForm({ ...form, aiResponseMode: e.target.value as BotSettings['aiResponseMode'] })}
              className="w-full h-10 px-3 rounded-lg bg-[#050510] border border-white/15 text-xs text-white focus:outline-none focus:border-[#00E5FF]"
            >
              <option value="concise">Concise</option>
              <option value="balanced">Balanced</option>
              <option value="detailed">Detailed</option>
            </select>
          </label>
          <label className="block space-y-1.5">
            <span className="text-xs text-[#C0C0C0]">AI Memory TTL (min)</span>
            <input
              type="number"
              min={5}
              max={1440}
              value={form.aiMemoryTtlMinutes ?? 60}
              onChange={(e) => setForm({ ...form, aiMemoryTtlMinutes: Math.max(5, Number(e.target.value) || 60) })}
              className="w-full h-10 px-3 rounded-lg bg-[#050510] border border-white/15 text-xs font-mono text-white tabular-nums focus:outline-none focus:border-[#00E5FF]"
            />
          </label>
        </div>

        {/* Unknown DM, Quiet Hours & Anti-Flood */}
        <div className="pt-3 border-t border-white/10 grid grid-cols-1 sm:grid-cols-2 gap-4">
          <label className="block space-y-1.5">
            <span className="text-xs text-[#C0C0C0]">Auto-React Mode &amp; Emoji</span>
            <div className="flex gap-2">
              <select
                value={form.autoReactMode}
                onChange={(e) => setForm({ ...form, autoReactMode: e.target.value as 'fixed' | 'random' })}
                className="flex-1 h-10 px-3 rounded-lg bg-[#050510] border border-white/15 text-xs text-white focus:outline-none focus:border-[#00E5FF]"
              >
                <option value="fixed">Fixed Emoji</option>
                <option value="random">Curated Random Set</option>
              </select>
              <input
                type="text"
                maxLength={6}
                value={form.autoReactEmoji}
                onChange={(e) => setForm({ ...form, autoReactEmoji: e.target.value })}
                className="w-20 h-10 px-3 rounded-lg bg-[#050510] border border-white/15 text-center text-sm text-white focus:outline-none focus:border-[#00E5FF]"
              />
            </div>
          </label>
          <label className="block space-y-1.5">
            <span className="text-xs text-[#C0C0C0]">Status Reaction Emoji</span>
            <input
              type="text"
              maxLength={6}
              value={form.statusReactEmoji}
              onChange={(e) => setForm({ ...form, statusReactEmoji: e.target.value })}
              className="w-full h-10 px-3 rounded-lg bg-[#050510] border border-white/15 text-sm text-white focus:outline-none focus:border-[#00E5FF]"
            />
          </label>
          <label className="block space-y-1.5">
            <span className="text-xs text-[#C0C0C0]">Unknown DM Delay (ms)</span>
            <input
              type="number"
              min={0}
              max={60000}
              step={500}
              value={form.unknownDelayMs ?? 1500}
              onChange={(e) => setForm({ ...form, unknownDelayMs: Math.max(0, Number(e.target.value) || 0) })}
              className="w-full h-10 px-3 rounded-lg bg-[#050510] border border-white/15 text-xs font-mono text-white tabular-nums focus:outline-none focus:border-[#00E5FF]"
            />
          </label>
          <label className="block space-y-1.5">
            <span className="text-xs text-[#C0C0C0]">Anti-Flood Msg Limit / 15s</span>
            <input
              type="number"
              min={3}
              max={50}
              value={form.antiFloodLimit ?? 8}
              onChange={(e) => setForm({ ...form, antiFloodLimit: Math.max(3, Number(e.target.value) || 8) })}
              className="w-full h-10 px-3 rounded-lg bg-[#050510] border border-white/15 text-xs font-mono text-white tabular-nums focus:outline-none focus:border-[#00E5FF]"
            />
          </label>
          <label className="block space-y-1.5">
            <span className="text-xs text-[#C0C0C0]">Quiet Hours Start (HH:MM UTC)</span>
            <input
              type="text"
              value={form.quietHoursStart || '23:00'}
              onChange={(e) => setForm({ ...form, quietHoursStart: e.target.value })}
              placeholder="23:00"
              className="w-full h-10 px-3 rounded-lg bg-[#050510] border border-white/15 text-xs font-mono text-white focus:outline-none focus:border-[#00E5FF]"
            />
          </label>
          <label className="block space-y-1.5">
            <span className="text-xs text-[#C0C0C0]">Quiet Hours End (HH:MM UTC)</span>
            <input
              type="text"
              value={form.quietHoursEnd || '06:00'}
              onChange={(e) => setForm({ ...form, quietHoursEnd: e.target.value })}
              placeholder="06:00"
              className="w-full h-10 px-3 rounded-lg bg-[#050510] border border-white/15 text-xs font-mono text-white focus:outline-none focus:border-[#00E5FF]"
            />
          </label>
          <label className="sm:col-span-2 block space-y-1.5">
            <span className="text-xs text-[#C0C0C0]">Away {form.ownerName || 'GEORGE BUSH'} AI Brain Message (When Generator is Away)</span>
            <input
              type="text"
              value={form.awayMessage}
              onChange={(e) => setForm({ ...form, awayMessage: e.target.value })}
              placeholder="e.g. GEORGE BUSH is currently away. GEORGE BUSH AI Brain is handling your inquiry."
              className="w-full h-10 px-3 rounded-lg bg-[#050510] border border-white/15 text-xs text-white focus:outline-none focus:border-[#00E5FF]"
            />
          </label>
          <label className="sm:col-span-2 block space-y-1.5">
            <span className="text-xs text-[#C0C0C0]">First-Time Unknown Contact Welcome Message</span>
            <input
              type="text"
              value={form.unknownWelcomeMessage || ''}
              onChange={(e) => setForm({ ...form, unknownWelcomeMessage: e.target.value })}
              placeholder="Welcome to BUSH BOT V3..."
              className="w-full h-10 px-3 rounded-lg bg-[#050510] border border-white/15 text-xs text-white focus:outline-none focus:border-[#00E5FF]"
            />
          </label>
        </div>

        {/* Feature Toggles */}
        <div className="pt-3 border-t border-white/10 grid grid-cols-2 sm:grid-cols-3 gap-3">
          {(
            [
              { key: 'aiBrainEnabled', label: 'AI Brain' },
              { key: 'awayModeEnabled', label: 'Away AI Brain' },
              { key: 'autoWarnUnpairedEnabled', label: 'N-Strike Guard' },
              { key: 'unknownAutoReply', label: 'Unknown Auto-Reply' },
              { key: 'autoReadEnabled', label: 'Auto Read' },
              { key: 'autoTypingEnabled', label: 'Auto Typing' },
              { key: 'autoRecordEnabled', label: 'Auto Record' },
              { key: 'autoViewStatusEnabled', label: 'Auto View Status' },
              { key: 'autoReactEnabled', label: 'Auto React' },
              { key: 'statusReactEnabled', label: 'Status React' },
              { key: 'statusSaveEnabled', label: 'Status Save' },
              { key: 'antiDeleteEnabled', label: 'Anti-Delete' },
              { key: 'antiLinkEnabled', label: 'Anti-Link' },
              { key: 'antiSpamEnabled', label: 'Anti-Spam' },
              { key: 'antiFloodEnabled', label: 'Anti-Flood' },
              { key: 'antiCallEnabled', label: 'Anti-Call (VoIP)' },
              { key: 'instantUpdateNotifyEnabled', label: 'Instant DM Updates' },
              { key: 'quietHoursEnabled', label: 'Quiet Hours' },
              { key: 'welcomeEnabled', label: 'Group Welcome' },
              { key: 'goodbyeEnabled', label: 'Group Goodbye' },
              { key: 'maintenanceMode', label: 'Maintenance' },
            ] as const
          ).map((toggle) => {
            const isEnabled =
              toggle.key === 'instantUpdateNotifyEnabled'
                ? form.instantUpdateNotifyEnabled !== false
                : Boolean(form[toggle.key]);
            return (
              <button
                key={toggle.key}
                type="button"
                onClick={() => setForm({ ...form, [toggle.key]: !isEnabled })}
                className={`p-3 rounded-lg border text-left transition-colors cursor-pointer ${
                  isEnabled ? 'border-[#00E5FF]/50 bg-[#00E5FF]/10' : 'border-white/10 bg-[#050510]'
                }`}
              >
                <span className="block text-xs text-white font-medium">{toggle.label}</span>
                <span className={`text-[11px] ${isEnabled ? 'text-[#39FF14]' : 'text-[#C0C0C0]/60'}`}>
                  {isEnabled ? 'Enabled' : 'Disabled'}
                </span>
              </button>
            );
          })}
        </div>
      </form>

      {/* Activity Log */}
      <div className="lg:col-span-5 rounded-xl border border-white/10 bg-[#080B20] p-6 space-y-4">
        <h3 className="text-base font-display font-semibold text-white">Recent Activity Log</h3>
        <div className="space-y-2.5 max-h-[600px] overflow-y-auto pr-1">
          {logs.length === 0 ? (
            <p className="text-xs text-[#C0C0C0]/60">No events logged yet.</p>
          ) : (
            logs.map((log) => (
              <div key={log.id} className="p-3 rounded-lg bg-[#050510] border border-white/5 text-xs space-y-1">
                <div className="flex items-center justify-between text-[11px] text-[#C0C0C0]/65 font-mono">
                  <span
                    className={
                      log.level === 'error'
                        ? 'text-[#FF00AA]'
                        : log.level === 'success'
                          ? 'text-[#39FF14]'
                          : log.level === 'warn'
                            ? 'text-amber-400'
                            : 'text-[#00E5FF]'
                    }
                  >
                    {log.source.toUpperCase()} · {log.level.toUpperCase()}
                  </span>
                  <span className="tabular-nums">{new Date(log.timestamp).toLocaleTimeString()}</span>
                </div>
                <p className="text-[#E6ECF5] leading-relaxed">{log.message}</p>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
