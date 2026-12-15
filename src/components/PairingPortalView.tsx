import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Clock,
  Copy,
  KeyRound,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import type { PairingStatus } from '../types';

interface PairSessionSnapshot {
  phone: string;
  status: PairingStatus;
  pairingCodeFormatted: string | null;
  pairingCodeIssuedAt: number | null;
  pairingCodeExpiresAt: number | null;
  connectedName: string | null;
  lastError: string | null;
}

interface MatrixRow {
  capability: string;
  whatsappCloudApi: string;
  baileysWeb: string;
}

interface CapabilitiesPayload {
  activeTransport: string;
  matrix: MatrixRow[];
  disclosure: string;
}

const COUNTRY_CODES = [
  { code: '254', label: 'Kenya (+254)' },
  { code: '255', label: 'Tanzania (+255)' },
  { code: '256', label: 'Uganda (+256)' },
  { code: '234', label: 'Nigeria (+234)' },
  { code: '233', label: 'Ghana (+233)' },
  { code: '27', label: 'South Africa (+27)' },
  { code: '1', label: 'USA / Canada (+1)' },
  { code: '44', label: 'United Kingdom (+44)' },
  { code: '91', label: 'India (+91)' },
  { code: '', label: 'Full International (Include Code)' },
];

export const PairingPortalView: React.FC = () => {
  const [dialCode, setDialCode] = useState('254');
  const [phoneInput, setPhoneInput] = useState('');
  const [label, setLabel] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [monitorToken, setMonitorToken] = useState<string | null>(null);
  const [session, setSession] = useState<PairSessionSnapshot | null>(null);
  const [copied, setCopied] = useState(false);
  const [nowMs, setNowMs] = useState(Date.now());
  const [capabilities, setCapabilities] = useState<CapabilitiesPayload | null>(null);

  useEffect(() => {
    void fetch('/api/public/pair/capabilities')
      .then((r) => (r.ok ? r.json() : null))
      .then((d: CapabilitiesPayload | null) => {
        if (d) setCapabilities(d);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    const t = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    if (!session?.phone || !monitorToken) return;
    if (session.status !== 'connecting' && session.status !== 'pairing_ready') return;

    const timer = setInterval(async () => {
      try {
        const res = await fetch(
          `/api/public/pair/status/${encodeURIComponent(session.phone)}?monitorToken=${encodeURIComponent(monitorToken)}`
        );
        if (!res.ok) return;
        const data = (await res.json()) as { session?: PairSessionSnapshot };
        if (data.session) {
          setSession(data.session);
        }
      } catch {
        // transient network poll error
      }
    }, 2500);

    return () => clearInterval(timer);
  }, [session?.phone, session?.status, monitorToken]);

  const fullPhonePreview = useMemo(() => {
    const digits = phoneInput.replace(/[^\d]/g, '');
    if (!digits) return '';
    if (!dialCode) return digits;
    if (digits.startsWith(dialCode) && digits.length >= 10) return digits;
    const stripped = digits.startsWith('0') ? digits.slice(1) : digits;
    return `${dialCode}${stripped}`;
  }, [dialCode, phoneInput]);

  async function handleRequestPairing(e: React.FormEvent) {
    e.preventDefault();
    if (!fullPhonePreview || fullPhonePreview.length < 8) {
      setErrorMsg('Enter a valid WhatsApp phone number including country code.');
      return;
    }
    setSubmitting(true);
    setErrorMsg(null);
    setCopied(false);

    try {
      const res = await fetch('/api/public/pair/request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone: fullPhonePreview,
          label: label.trim() || 'BWD-XMD Web Pair',
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Could not initiate pairing request.');
      } else {
        setMonitorToken(data.monitorToken || null);
        setSession(data.session || null);
      }
    } catch {
      setErrorMsg('Network error communicating with BWD-XMD pairing server.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCopyCode() {
    if (!session?.pairingCodeFormatted) return;
    try {
      await navigator.clipboard.writeText(session.pairingCodeFormatted);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // clipboard blocked
    }
  }

  const secondsLeft = useMemo(() => {
    if (!session?.pairingCodeExpiresAt) return null;
    return Math.max(0, Math.ceil((session.pairingCodeExpiresAt - nowMs) / 1000));
  }, [session?.pairingCodeExpiresAt, nowMs]);

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 space-y-10">
      {/* Header */}
      <section className="rounded-xl border border-[#00E5FF]/25 bg-[#080B20]/90 backdrop-blur p-7 sm:p-10 space-y-4">
        <div className="space-y-2">
          <p className="text-xs font-mono uppercase tracking-[0.2em] text-[#00E5FF]">
            WhatsApp Multi-Device Pairing Gateway
          </p>
          <h1 className="text-3xl sm:text-4xl font-display font-bold tracking-tight text-white">
            WELCOME TO BWD-XMD PAIR PAGE
          </h1>
          <p className="text-sm font-mono tracking-wider text-[#A020F0] font-semibold">
            OWNER &amp; DEVELOPER: GEORGE BUSH (BUSH) · CO-ADMIN: DISMAS KE
          </p>
        </div>
        <p className="text-sm text-[#C0C0C0] max-w-3xl leading-relaxed">
          Request an 8-digit WhatsApp Web pairing code directly from our active Baileys socket manager. Once
          authorized on your phone, BWD-XMD V4 enables 260 commands across 16 categories, a text-and-voice Away
          Assistant (.away / .back), direct chat anti-delete recovery, and the 20-source smart downloader.
        </p>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Pairing Request Form & Active Code Output */}
        <div className="lg:col-span-7 space-y-6">
          <form
            onSubmit={handleRequestPairing}
            className="rounded-xl border border-white/10 bg-[#080B20]/90 backdrop-blur p-6 sm:p-7 space-y-5"
          >
            <div className="flex items-center justify-between border-b border-white/10 pb-4">
              <div className="flex items-center gap-2.5">
                <KeyRound className="w-5 h-5 text-[#00E5FF]" />
                <h2 className="text-base font-display font-semibold text-white">Generate Pairing Code</h2>
              </div>
              <span className="text-xs font-mono text-[#C0C0C0]">Baileys Multi-Device</span>
            </div>

            {errorMsg && (
              <div className="rounded-lg border border-[#FF00AA]/40 bg-[#FF00AA]/10 px-4 py-3 text-xs text-[#FF88CC] flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
              <label className="sm:col-span-5 block space-y-1.5">
                <span className="text-xs text-[#C0C0C0]">Country Dial Code</span>
                <select
                  value={dialCode}
                  onChange={(e) => setDialCode(e.target.value)}
                  className="w-full h-11 px-3 rounded-lg bg-[#050510] border border-white/15 text-xs text-white focus:outline-none focus:border-[#00E5FF]"
                >
                  {COUNTRY_CODES.map((c) => (
                    <option key={c.label} value={c.code}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="sm:col-span-7 block space-y-1.5">
                <span className="text-xs text-[#C0C0C0]">WhatsApp Phone Number</span>
                <input
                  type="tel"
                  value={phoneInput}
                  onChange={(e) => setPhoneInput(e.target.value)}
                  placeholder={dialCode ? 'e.g. 768832979' : 'e.g. 254768832979'}
                  className="w-full h-11 px-3.5 rounded-lg bg-[#050510] border border-white/15 text-sm font-mono text-white placeholder:text-[#C0C0C0]/40 focus:outline-none focus:border-[#00E5FF]"
                />
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-end">
              <label className="sm:col-span-7 block space-y-1.5">
                <span className="text-xs text-[#C0C0C0]">Device / Workspace Label (Optional)</span>
                <input
                  type="text"
                  value={label}
                  onChange={(e) => setLabel(e.target.value)}
                  placeholder="e.g. Nairobi Automation Node"
                  maxLength={40}
                  className="w-full h-11 px-3.5 rounded-lg bg-[#050510] border border-white/15 text-xs text-white placeholder:text-[#C0C0C0]/40 focus:outline-none focus:border-[#00E5FF]"
                />
              </label>

              <div className="sm:col-span-5">
                <button
                  type="submit"
                  disabled={submitting || !fullPhonePreview}
                  className="w-full h-11 px-5 rounded-lg bg-[#00E5FF] text-[#050510] text-sm font-semibold hover:bg-[#33ECFF] disabled:opacity-45 inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Smartphone className="w-4 h-4" />}
                  <span>Request Pairing Code</span>
                </button>
              </div>
            </div>

            {fullPhonePreview && (
              <p className="text-xs font-mono text-[#C0C0C0]/80">
                Normalized E.164 target: <span className="text-[#00E5FF]">+{fullPhonePreview}</span>
              </p>
            )}
          </form>

          {/* Live Pairing Code / Status Monitor */}
          {session && (
            <div className="rounded-xl border border-[#00E5FF]/35 bg-[#080B20] p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
                <div>
                  <p className="text-xs font-mono text-[#C0C0C0]">Target Session</p>
                  <p className="text-base font-mono font-semibold text-white tabular-nums">+{session.phone}</p>
                </div>
                <div className="text-right">
                  <p className="text-xs font-mono text-[#C0C0C0]">Socket Status</p>
                  <p
                    className={`text-sm font-mono font-semibold uppercase ${
                      session.status === 'connected'
                        ? 'text-[#39FF14]'
                        : session.status === 'error'
                          ? 'text-[#FF00AA]'
                          : 'text-[#00E5FF]'
                    }`}
                  >
                    {session.status.replace('_', ' ')}
                  </p>
                </div>
              </div>

              {session.pairingCodeFormatted && session.status !== 'connected' && (
                <div className="rounded-xl border border-[#A020F0]/40 bg-[#050510] p-6 text-center space-y-4">
                  <p className="text-xs font-mono uppercase tracking-widest text-[#C0C0C0]">
                    Enter This Code In WhatsApp Linked Devices
                  </p>
                  <div className="text-3xl sm:text-4xl font-mono font-bold tracking-[0.22em] text-[#00E5FF] tabular-nums">
                    {session.pairingCodeFormatted}
                  </div>
                  <div className="flex flex-wrap items-center justify-center gap-4 text-xs">
                    <button
                      type="button"
                      onClick={handleCopyCode}
                      className="px-4 py-2 rounded-lg border border-white/15 bg-white/5 text-white hover:border-[#00E5FF] inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      {copied ? <Check className="w-3.5 h-3.5 text-[#39FF14]" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copied ? 'Copied Code' : 'Copy Pairing Code'}</span>
                    </button>
                    {secondsLeft !== null && (
                      <span className="font-mono text-[#C0C0C0] inline-flex items-center gap-1.5 tabular-nums">
                        <Clock className="w-3.5 h-3.5 text-[#00E5FF]" />
                        {secondsLeft > 0 ? `Expires in ${secondsLeft}s` : 'Code window elapsed — request a fresh code'}
                      </span>
                    )}
                  </div>
                </div>
              )}

              {session.status === 'connected' && (
                <div className="rounded-lg border border-[#39FF14]/40 bg-[#39FF14]/10 p-4 space-y-1 text-xs">
                  <div className="flex items-center gap-2 font-semibold text-[#39FF14]">
                    <ShieldCheck className="w-4 h-4" />
                    <span>WhatsApp Device Linked &amp; Authorized</span>
                  </div>
                  <p className="text-[#E6ECF5]">
                    Connected identity: <span className="font-mono">{session.connectedName || `+${session.phone}`}</span>.
                    First-pairing welcome delivery and audio attachment are queued automatically.
                  </p>
                </div>
              )}

              {session.lastError && (
                <div className="rounded-lg border border-[#FF00AA]/35 bg-[#FF00AA]/10 p-3.5 text-xs text-[#FF88CC]">
                  Last socket notice: {session.lastError}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right: Step-by-Step Instructions */}
        <div className="lg:col-span-5 rounded-xl border border-white/10 bg-[#080B20]/90 p-6 space-y-5">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-display font-semibold text-white">Linking Instructions</h2>
            <RefreshCw className="w-4 h-4 text-[#00E5FF]" />
          </div>
          <ol className="space-y-4 text-xs text-[#C0C0C0] leading-relaxed">
            <li className="p-3.5 rounded-lg bg-[#050510] border border-white/5">
              <span className="font-mono text-[#00E5FF] block mb-1">01. Select Country &amp; Number</span>
              Choose your country dial code and enter your active WhatsApp phone number without spaces.
            </li>
            <li className="p-3.5 rounded-lg bg-[#050510] border border-white/5">
              <span className="font-mono text-[#00E5FF] block mb-1">02. Open WhatsApp Linked Devices</span>
              On your phone, open WhatsApp → Settings (or Menu) → Linked Devices → Link a Device → Link with phone
              number instead.
            </li>
            <li className="p-3.5 rounded-lg bg-[#050510] border border-white/5">
              <span className="font-mono text-[#00E5FF] block mb-1">03. Enter 8-Digit Code Before Expiry</span>
              Type the live code generated on this screen before the timer reaches zero. Wait for Baileys handshake
              completion.
            </li>
            <li className="p-3.5 rounded-lg bg-[#050510] border border-white/5">
              <span className="font-mono text-[#00E5FF] block mb-1">04. Welcome Message &amp; Audio</span>
              On first authorization only, BWD-XMD sends your welcome text and audio guide directly to WhatsApp and
              logs delivery to prevent duplicate sends.
            </li>
          </ol>
        </div>
      </div>

      {/* Integration Compatibility Matrix */}
      <section className="rounded-xl border border-white/10 bg-[#080B20] overflow-hidden">
        <div className="px-6 py-5 border-b border-white/10 space-y-1">
          <h2 className="text-lg font-display font-semibold text-white">
            WhatsApp Integration Compatibility Matrix
          </h2>
          <p className="text-xs text-[#C0C0C0]/85">
            {capabilities?.disclosure ||
              'BWD-XMD uses Baileys WhatsApp Web multi-device pairing for rapid automation and warns users of unofficial protocol policies.'}
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-white/10 bg-[#050510]/65 text-xs text-[#C0C0C0]/80">
                <th className="py-3 px-6 font-medium">Capability / Risk Dimension</th>
                <th className="py-3 px-6 font-medium text-[#39FF14]">Official WhatsApp Business Cloud API</th>
                <th className="py-3 px-6 font-medium text-[#00E5FF]">Baileys WhatsApp Web (Active Transport)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5 text-xs">
              {(capabilities?.matrix || []).map((row) => (
                <tr key={row.capability} className="hover:bg-white/[0.02]">
                  <td className="py-3.5 px-6 font-medium text-white">{row.capability}</td>
                  <td className="py-3.5 px-6 text-[#C0C0C0] leading-relaxed">{row.whatsappCloudApi}</td>
                  <td className="py-3.5 px-6 text-[#E6ECF5] leading-relaxed">{row.baileysWeb}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
