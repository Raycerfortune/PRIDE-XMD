import React, { useState } from 'react';
import { Loader2, Plus, ShieldAlert, ShieldCheck, Trash2, Unlock } from 'lucide-react';
import type { BotAdminRecord, WarningsSummary } from '../types';

interface Props {
  authToken: string;
  admins: BotAdminRecord[];
  maxAdmins: number;
  ownerName: string;
  warnings: WarningsSummary;
  onRefresh: () => Promise<void>;
}

export const AdminsAreaView: React.FC<Props> = ({
  authToken,
  admins,
  maxAdmins,
  ownerName,
  warnings,
  onRefresh,
}) => {
  const [phone, setPhone] = useState('');
  const [name, setName] = useState('');
  const [role, setRole] = useState('Bot Admin');
  const [consolePasscode, setConsolePasscode] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [busyUser, setBusyUser] = useState<string | null>(null);

  const slotsRemaining = Math.max(0, maxAdmins - admins.length);
  const slotPercent = Math.min(100, Math.round((admins.length / Math.max(1, maxAdmins)) * 100));

  async function handleAddAdmin(e: React.FormEvent) {
    e.preventDefault();
    if (!phone.trim()) return;
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/admins', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
        body: JSON.stringify({
          phone: phone.trim(),
          name: name.trim() || undefined,
          role: role.trim() || 'Bot Admin',
          passcode: consolePasscode.trim().length >= 6 ? consolePasscode.trim() : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Could not add admin.');
      } else {
        setPhone('');
        setName('');
        setRole('Bot Admin');
        setConsolePasscode('');
        await onRefresh();
      }
    } catch {
      setErrorMsg('Network error saving admin.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDeleteAdmin(targetPhone: string) {
    setBusyUser(targetPhone);
    setErrorMsg(null);
    try {
      await fetch(`/api/admins/${encodeURIComponent(targetPhone)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${authToken}` },
      });
      await onRefresh();
    } finally {
      setBusyUser(null);
    }
  }

  async function handleUnblock(targetUser: string) {
    setBusyUser(targetUser);
    try {
      await fetch('/api/warnings/unblock', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
        body: JSON.stringify({ phone: targetUser }),
      });
      await onRefresh();
    } finally {
      setBusyUser(null);
    }
  }

  return (
    <div className="space-y-6">
      {/* Header & Capacity Bar */}
      <div className="rounded-xl border border-white/10 bg-[#080B20] p-6 flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 text-[#00E5FF]">
            <ShieldCheck className="w-5 h-5" />
            <h2 className="text-lg font-display font-semibold text-white">
              10-Admin Area &amp; Unpaired Security Guard
            </h2>
          </div>
          <p className="text-xs text-[#C0C0C0]/80 max-w-2xl leading-relaxed">
            Generator: <strong className="text-white">{ownerName}</strong>. Up to{' '}
            <strong className="text-[#00E5FF] tabular-nums">{maxAdmins}</strong> designated bot admins can use
            all PRIDE AI features without triggering unpaired misuse strikes. Anyone else who commands the bot
            while unpaired receives 3 warnings (1/3, 2/3, 3/3) and is automatically blocked.
          </p>
        </div>

        <div className="min-w-[220px] space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="text-[#C0C0C0]">Admin Slots Used</span>
            <span className="font-mono font-semibold text-[#00E5FF] tabular-nums">
              {admins.length} / {maxAdmins}
            </span>
          </div>
          <div className="h-2 rounded-full bg-[#050510] border border-white/10 overflow-hidden">
            <div
              className="h-full bg-[#00E5FF] transition-all duration-300"
              style={{ width: `${slotPercent}%` }}
            />
          </div>
          <p className="text-[11px] text-[#C0C0C0]/65 tabular-nums">
            {slotsRemaining} admin {slotsRemaining === 1 ? 'slot' : 'slots'} available
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Add Admin & Registered 10-Admin Roster */}
        <div className="lg:col-span-7 space-y-6">
          <form
            onSubmit={handleAddAdmin}
            className="rounded-xl border border-white/10 bg-[#080B20] p-6 space-y-4"
          >
            <h3 className="text-sm font-display font-semibold text-white">Add Admin to 10-Admin Area</h3>

            {errorMsg && <p className="text-xs text-[#FF00AA]">{errorMsg}</p>}

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="Phone (e.g. 0701171694)"
                className="h-10 px-3 rounded-lg bg-[#050510] border border-white/15 text-xs font-mono text-white placeholder:text-[#C0C0C0]/45 focus:outline-none focus:border-[#00E5FF]"
              />
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Display name"
                className="h-10 px-3 rounded-lg bg-[#050510] border border-white/15 text-xs text-white placeholder:text-[#C0C0C0]/45 focus:outline-none focus:border-[#00E5FF]"
              />
              <input
                type="text"
                value={role}
                onChange={(e) => setRole(e.target.value)}
                placeholder="Role (e.g. Moderator)"
                className="h-10 px-3 rounded-lg bg-[#050510] border border-white/15 text-xs text-white placeholder:text-[#C0C0C0]/45 focus:outline-none focus:border-[#00E5FF]"
              />
              <input
                type="password"
                value={consolePasscode}
                onChange={(e) => setConsolePasscode(e.target.value)}
                placeholder="Login passcode (opt, 6+)"
                className="h-10 px-3 rounded-lg bg-[#050510] border border-white/15 text-xs text-white placeholder:text-[#C0C0C0]/45 focus:outline-none focus:border-[#00E5FF]"
              />
            </div>

            <div className="flex items-center justify-between gap-4">
              <span className="text-[11px] text-[#C0C0C0]/70 font-mono">
                WhatsApp command: .addadmin &lt;phone&gt; [name]
              </span>
              <button
                type="submit"
                disabled={submitting || !phone.trim() || admins.length >= maxAdmins}
                className="px-4 py-2 rounded-lg bg-[#00E5FF] text-[#050510] text-xs font-semibold hover:bg-[#33ECFF] disabled:opacity-45 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                {submitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
                <span>Add Admin</span>
              </button>
            </div>
          </form>

          <div className="rounded-xl border border-white/10 bg-[#080B20] overflow-hidden">
            <div className="px-5 py-3.5 border-b border-white/10 flex items-center justify-between">
              <h3 className="text-sm font-display font-semibold text-white">Authorized Admins Roster</h3>
              <span className="text-xs font-mono text-[#00E5FF] tabular-nums">
                {admins.length} / {maxAdmins}
              </span>
            </div>

            {admins.length === 0 ? (
              <div className="p-6 text-center text-xs text-[#C0C0C0]/70">
                No admins added yet. Add up to {maxAdmins} trusted numbers above or via <span className="font-mono text-[#00E5FF]">.addadmin</span>.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-white/10 text-xs text-[#C0C0C0]/75 bg-[#050510]/60">
                      <th className="py-2.5 px-4 font-medium">#</th>
                      <th className="py-2.5 px-4 font-medium">Name</th>
                      <th className="py-2.5 px-4 font-medium">Phone</th>
                      <th className="py-2.5 px-4 font-medium">Role</th>
                      <th className="py-2.5 px-4 font-medium text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5 text-xs">
                    {admins.map((admin, index) => (
                      <tr key={admin.phone} className="hover:bg-white/[0.03]">
                        <td className="py-3 px-4 font-mono text-[#C0C0C0]/60 tabular-nums">{index + 1}</td>
                        <td className="py-3 px-4 font-medium text-white">{admin.name}</td>
                        <td className="py-3 px-4 font-mono text-[#00E5FF] tabular-nums">+{admin.phone}</td>
                        <td className="py-3 px-4 text-[#C0C0C0]">{admin.role}</td>
                        <td className="py-3 px-4 text-right">
                          <button
                            type="button"
                            disabled={busyUser === admin.phone}
                            onClick={() => handleDeleteAdmin(admin.phone)}
                            aria-label={`Remove admin ${admin.phone}`}
                            className="p-1.5 text-[#C0C0C0]/70 hover:text-[#FF00AA] cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        {/* Right: 3-Strike Warnings & Blocked Phones */}
        <div className="lg:col-span-5 rounded-xl border border-white/10 bg-[#080B20] p-6 space-y-5">
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-[#FF00AA]" />
            <h3 className="text-sm font-display font-semibold text-white">
              3-Strike Warnings &amp; Blocked Phones
            </h3>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-medium text-[#C0C0C0]">Active Strike Counts (Max 3)</p>
            {warnings.globalMisuse.length === 0 ? (
              <p className="text-xs text-[#C0C0C0]/60 p-3 rounded-lg bg-[#050510] border border-white/5">
                No unpaired misuse warnings recorded.
              </p>
            ) : (
              <div className="space-y-2">
                {warnings.globalMisuse.map((entry) => (
                  <div
                    key={entry.user}
                    className="flex items-center justify-between p-3 rounded-lg bg-[#050510] border border-white/10 text-xs"
                  >
                    <div className="space-y-0.5">
                      <p className="font-mono text-white">{entry.user}</p>
                      <p className="text-[11px] font-mono text-amber-400 tabular-nums">
                        Strikes: {entry.count} / 3
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={busyUser === entry.user}
                      onClick={() => handleUnblock(entry.user)}
                      className="px-2.5 py-1.5 rounded bg-white/5 border border-white/10 text-[#00E5FF] hover:border-[#00E5FF] text-[11px] inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Unlock className="w-3 h-3" />
                      <span>Reset</span>
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="pt-3 border-t border-white/10 space-y-2">
            <p className="text-xs font-medium text-[#C0C0C0]">
              Blocked Phones ({warnings.bannedUsers.length})
            </p>
            {warnings.bannedUsers.length === 0 ? (
              <p className="text-xs text-[#C0C0C0]/60 p-3 rounded-lg bg-[#050510] border border-white/5">
                No phones currently blocked.
              </p>
            ) : (
              <div className="space-y-2">
                {warnings.bannedUsers.map((user) => (
                  <div
                    key={user}
                    className="flex items-center justify-between p-3 rounded-lg bg-[#050510] border border-[#FF00AA]/30 text-xs"
                  >
                    <span className="font-mono text-[#FF00AA]">{user}</span>
                    <button
                      type="button"
                      disabled={busyUser === user}
                      onClick={() => handleUnblock(user)}
                      className="px-2.5 py-1.5 rounded bg-[#39FF14]/10 border border-[#39FF14]/40 text-[#39FF14] hover:bg-[#39FF14]/20 text-[11px] inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Unlock className="w-3 h-3" />
                      <span>Unblock</span>
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
