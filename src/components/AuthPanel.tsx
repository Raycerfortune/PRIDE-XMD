import React, { useEffect, useState } from 'react';
import { CheckCircle2, Eye, EyeOff, KeyRound, Loader2, Lock, ShieldCheck, UserPlus } from 'lucide-react';
import type { AuthSession } from '../types';

interface Props {
  onAuthenticated: (session: AuthSession) => void;
}

type AuthTab = 'owner' | 'user' | 'request';

export const AuthPanel: React.FC<Props> = ({ onAuthenticated }) => {
  const [loadingStatus, setLoadingStatus] = useState(true);
  const [needsSetup, setNeedsSetup] = useState(false);
  const [ownerName, setOwnerName] = useState('GEORGE BUSH');
  const [pendingApprovalCount, setPendingApprovalCount] = useState(0);
  const [activeTab, setActiveTab] = useState<AuthTab>('owner');

  // Setup & Login form state
  const [passcode, setPasscode] = useState('');
  const [confirmPasscode, setConfirmPasscode] = useState('');
  const [adminPhone, setAdminPhone] = useState('');
  const [showPasscode, setShowPasscode] = useState(false);
  const [approvalStatus, setApprovalStatus] = useState<string | null>(null);

  // Access request form state
  const [reqName, setReqName] = useState('');
  const [reqPhone, setReqPhone] = useState('');
  const [reqNote, setReqNote] = useState('');
  const [reqPasscode, setReqPasscode] = useState('');
  const [reqConfirmPasscode, setReqConfirmPasscode] = useState('');
  const [reqStatusMsg, setReqStatusMsg] = useState<string | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch('/api/auth/status')
      .then((r) => r.json())
      .then((d: { needsInitialSetup?: boolean; ownerName?: string; pendingApprovalCount?: number }) => {
        if (!active) return;
        setNeedsSetup(Boolean(d.needsInitialSetup));
        if (d.ownerName) setOwnerName(d.ownerName);
        if (typeof d.pendingApprovalCount === 'number') setPendingApprovalCount(d.pendingApprovalCount);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoadingStatus(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function handleSetup(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setApprovalStatus(null);
    if (passcode.trim().length < 6) {
      setError('Owner passcode must be at least 6 characters.');
      return;
    }
    if (passcode !== confirmPasscode) {
      setError('Owner passcodes do not match.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch('/api/auth/setup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passcode: passcode.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Owner registration failed.');
        return;
      }
      onAuthenticated({ token: data.token, role: data.role, actor: data.actor, phone: data.phone });
    } catch {
      setError('Network error during permanent Owner registration.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setApprovalStatus(null);
    if (activeTab === 'user' && !adminPhone.trim()) {
      setError('Enter your registered phone number or full name to sign in.');
      return;
    }
    if (!passcode.trim()) {
      setError('Enter your passcode.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          passcode: passcode.trim(),
          loginMode: activeTab === 'user' ? 'user' : 'owner',
          adminPhone: activeTab === 'user' ? adminPhone.trim() : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Invalid credentials.');
        if (data.approvalStatus) setApprovalStatus(data.approvalStatus);
        return;
      }
      onAuthenticated({ token: data.token, role: data.role, actor: data.actor, phone: data.phone });
    } catch {
      setError('Network error signing in.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRequestAccess(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setReqStatusMsg(null);
    setApprovalStatus(null);
    if (reqName.trim().length < 2) {
      setError('Enter your full name (at least 2 characters).');
      return;
    }
    if (!reqPhone.trim()) {
      setError('Enter your WhatsApp phone number with country code.');
      return;
    }
    if (reqPasscode.trim().length < 6) {
      setError('Choose a personal passcode with at least 6 characters.');
      return;
    }
    if (reqPasscode !== reqConfirmPasscode) {
      setError('Personal passcodes do not match.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/auth/request-access', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: reqName.trim(),
          phone: reqPhone.trim(),
          note: reqNote.trim() || undefined,
          passcode: reqPasscode.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Could not submit approval request.');
        return;
      }
      setReqStatusMsg(data.message || `Request submitted. ${ownerName} must approve your login before access is granted.`);
      setReqPasscode('');
      setReqConfirmPasscode('');
    } catch {
      setError('Network error submitting approval request.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCheckRequestStatus() {
    setError(null);
    setReqStatusMsg(null);
    if (!reqPhone.trim()) {
      setError('Enter the phone number you requested access with.');
      return;
    }
    try {
      const res = await fetch(`/api/auth/request-status/${encodeURIComponent(reqPhone.trim())}`);
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Unable to look up request status.');
        return;
      }
      if (data.status === 'none') {
        setReqStatusMsg('No access request found for this phone number.');
      } else if (data.status === 'approved') {
        setReqStatusMsg(`Approved for ${data.name}. Switch to "Approved User" to sign in.`);
      } else if (data.status === 'pending') {
        setReqStatusMsg(`Pending approval by ${ownerName} for ${data.name}.`);
      } else {
        setReqStatusMsg(`Access status for ${data.name}: ${String(data.status).toUpperCase()}.`);
      }
    } catch {
      setError('Network error checking approval status.');
    }
  }

  if (loadingStatus) {
    return (
      <div className="max-w-md mx-auto my-12 rounded-xl border border-white/10 bg-[#080B20] p-8 text-center">
        <Loader2 className="w-6 h-6 text-[#00E5FF] animate-spin mx-auto" />
        <p className="mt-3 text-xs text-[#C0C0C0]">Verifying BWD-XMD V4 Owner Lock...</p>
      </div>
    );
  }

  return (
    <div className="max-w-md mx-auto my-10 rounded-xl border border-white/15 bg-[#080B20] p-6 sm:p-8 space-y-6">
      <div className="flex items-start gap-3">
        <div className="w-10 h-10 rounded-lg bg-[#00E5FF]/15 border border-[#00E5FF]/40 flex items-center justify-center shrink-0">
          {needsSetup ? (
            <ShieldCheck className="w-5 h-5 text-[#00E5FF]" />
          ) : (
            <Lock className="w-5 h-5 text-[#00E5FF]" />
          )}
        </div>
        <div className="space-y-1">
          <h1 className="text-lg font-display font-bold text-white">
            {needsSetup ? 'Register Permanent Owner Access' : 'BWD-XMD V4 Secure Console'}
          </h1>
          <p className="text-xs text-[#C0C0C0]/80 leading-relaxed">
            {needsSetup
              ? `Single-user permanent Owner lock for ${ownerName} (0768832979). Once claimed, additional users can request and be approved for console access.`
              : `Owner access is permanently locked to ${ownerName}. Additional users can sign in under "Approved User" once approved.`}
          </p>
        </div>
      </div>

      {!needsSetup && (
        <div className="grid grid-cols-3 gap-1.5 p-1 rounded-lg bg-[#050510] border border-white/10">
          <button
            type="button"
            onClick={() => {
              setActiveTab('owner');
              setError(null);
              setReqStatusMsg(null);
              setApprovalStatus(null);
            }}
            className={`py-2 px-2 rounded-md text-[11px] font-semibold transition-colors cursor-pointer ${
              activeTab === 'owner'
                ? 'bg-[#00E5FF] text-[#050510]'
                : 'text-[#C0C0C0] hover:text-white'
            }`}
          >
            Owner Login
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab('user');
              setError(null);
              setReqStatusMsg(null);
              setApprovalStatus(null);
            }}
            className={`py-2 px-2 rounded-md text-[11px] font-semibold transition-colors cursor-pointer ${
              activeTab === 'user'
                ? 'bg-[#A020F0] text-white'
                : 'text-[#C0C0C0] hover:text-white'
            }`}
          >
            Approved User
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab('request');
              setError(null);
              setReqStatusMsg(null);
              setApprovalStatus(null);
            }}
            className={`py-2 px-2 rounded-md text-[11px] font-semibold transition-colors cursor-pointer ${
              activeTab === 'request'
                ? 'bg-[#39FF14]/20 text-[#39FF14] border border-[#39FF14]/40'
                : 'text-[#C0C0C0] hover:text-white'
            }`}
          >
            Request Access
          </button>
        </div>
      )}

      {error && (
        <div className="p-3 rounded-lg border border-[#FF00AA]/40 bg-[#FF00AA]/10 text-xs text-[#FFD6EC] space-y-2">
          <p>{error}</p>
          {approvalStatus === 'unregistered' && activeTab === 'user' && (
            <button
              type="button"
              onClick={() => {
                if (/^\+?\d{7,15}$/.test(adminPhone.replace(/[\s-]/g, ''))) {
                  setReqPhone(adminPhone.trim());
                } else if (adminPhone.trim().length >= 2) {
                  setReqName(adminPhone.trim());
                }
                setActiveTab('request');
                setError(null);
                setApprovalStatus(null);
              }}
              className="px-2.5 py-1 rounded bg-[#00E5FF] text-[#050510] font-semibold text-[11px] cursor-pointer"
            >
              Submit Access Request Now
            </button>
          )}
        </div>
      )}

      {reqStatusMsg && (
        <div className="p-3 rounded-lg border border-[#39FF14]/40 bg-[#39FF14]/10 text-xs text-[#C6FFBD] flex items-start gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-[#39FF14]" />
          <span>{reqStatusMsg}</span>
        </div>
      )}

      {needsSetup ? (
        <form onSubmit={handleSetup} className="space-y-4">
          <div className="p-3 rounded-lg bg-[#050510] border border-[#00E5FF]/25 text-xs text-[#C0C0C0] space-y-1">
            <p className="text-white font-semibold">Single-User Permanent Registration</p>
            <p className="text-[11px] text-[#C0C0C0]/80">
              Account: <span className="font-mono text-[#00E5FF]">{ownerName} · 0768832979</span>
            </p>
          </div>

          <label className="block space-y-1.5">
            <span className="text-xs text-[#C0C0C0]">Owner Passcode (min 6 chars)</span>
            <input
              type={showPasscode ? 'text' : 'password'}
              value={passcode}
              onChange={(e) => setPasscode(e.target.value)}
              placeholder="Create your permanent Owner passcode..."
              className="w-full h-10 px-3 rounded-lg bg-[#050510] border border-white/15 text-xs text-white placeholder:text-[#C0C0C0]/40 focus:outline-none focus:border-[#00E5FF]"
            />
          </label>

          <label className="block space-y-1.5">
            <span className="text-xs text-[#C0C0C0]">Confirm Owner Passcode</span>
            <input
              type={showPasscode ? 'text' : 'password'}
              value={confirmPasscode}
              onChange={(e) => setConfirmPasscode(e.target.value)}
              placeholder="Re-enter Owner passcode..."
              className="w-full h-10 px-3 rounded-lg bg-[#050510] border border-white/15 text-xs text-white placeholder:text-[#C0C0C0]/40 focus:outline-none focus:border-[#00E5FF]"
            />
          </label>

          <button
            type="submit"
            disabled={submitting}
            className="w-full h-10 px-4 rounded-lg bg-[#00E5FF] text-[#050510] text-xs font-semibold hover:bg-[#33ECFF] disabled:opacity-50 inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <KeyRound className="w-4 h-4" />}
            <span>Claim Permanent Owner Access</span>
          </button>
        </form>
      ) : activeTab === 'request' ? (
        <form onSubmit={handleRequestAccess} className="space-y-3.5">
          <label className="block space-y-1">
            <span className="text-xs text-[#C0C0C0]">Your Full Name</span>
            <input
              type="text"
              value={reqName}
              onChange={(e) => setReqName(e.target.value)}
              placeholder="e.g. DISMAS KE"
              className="w-full h-10 px-3 rounded-lg bg-[#050510] border border-white/15 text-xs text-white placeholder:text-[#C0C0C0]/40 focus:outline-none focus:border-[#00E5FF]"
            />
          </label>

          <label className="block space-y-1">
            <span className="text-xs text-[#C0C0C0]">Phone Number</span>
            <input
              type="text"
              value={reqPhone}
              onChange={(e) => setReqPhone(e.target.value)}
              placeholder="e.g. 0701171694 or 2547..."
              className="w-full h-10 px-3 rounded-lg bg-[#050510] border border-white/15 text-xs font-mono text-white placeholder:text-[#C0C0C0]/40 focus:outline-none focus:border-[#00E5FF]"
            />
          </label>

          <label className="block space-y-1">
            <span className="text-xs text-[#C0C0C0]">Reason / Role Note (Optional)</span>
            <input
              type="text"
              value={reqNote}
              onChange={(e) => setReqNote(e.target.value)}
              placeholder="e.g. Fleet operator / Co-admin"
              className="w-full h-10 px-3 rounded-lg bg-[#050510] border border-white/15 text-xs text-white placeholder:text-[#C0C0C0]/40 focus:outline-none focus:border-[#00E5FF]"
            />
          </label>

          <div className="grid grid-cols-2 gap-2">
            <label className="block space-y-1">
              <span className="text-xs text-[#C0C0C0]">Personal Passcode</span>
              <input
                type={showPasscode ? 'text' : 'password'}
                value={reqPasscode}
                onChange={(e) => setReqPasscode(e.target.value)}
                placeholder="Min 6 chars"
                className="w-full h-10 px-3 rounded-lg bg-[#050510] border border-white/15 text-xs text-white placeholder:text-[#C0C0C0]/40 focus:outline-none focus:border-[#00E5FF]"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs text-[#C0C0C0]">Confirm</span>
              <input
                type={showPasscode ? 'text' : 'password'}
                value={reqConfirmPasscode}
                onChange={(e) => setReqConfirmPasscode(e.target.value)}
                placeholder="Repeat passcode"
                className="w-full h-10 px-3 rounded-lg bg-[#050510] border border-white/15 text-xs text-white placeholder:text-[#C0C0C0]/40 focus:outline-none focus:border-[#00E5FF]"
              />
            </label>
          </div>

          <div className="flex gap-2 pt-1">
            <button
              type="submit"
              disabled={submitting}
              className="flex-1 h-10 px-4 rounded-lg bg-[#00E5FF] text-[#050510] text-xs font-semibold hover:bg-[#33ECFF] disabled:opacity-50 inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <UserPlus className="w-4 h-4" />}
              <span>Submit for Owner Approval</span>
            </button>
            <button
              type="button"
              onClick={handleCheckRequestStatus}
              className="h-10 px-3 rounded-lg border border-white/15 text-xs text-[#C0C0C0] hover:text-white hover:border-[#00E5FF] cursor-pointer whitespace-nowrap"
            >
              Check Status
            </button>
          </div>
        </form>
      ) : (
        <form onSubmit={handleLogin} className="space-y-4">
          {activeTab === 'owner' ? (
            <div className="p-3 rounded-lg bg-[#050510] border border-[#00E5FF]/20 flex items-center justify-between text-xs">
              <span className="text-[#C0C0C0]">
                Locked Owner: <strong className="text-white">{ownerName}</strong>
              </span>
              {pendingApprovalCount > 0 && (
                <span className="font-mono text-[11px] text-[#39FF14]">
                  {pendingApprovalCount} pending
                </span>
              )}
            </div>
          ) : (
            <label className="block space-y-1.5">
              <span className="text-xs text-[#C0C0C0]">Approved Phone Number or Registered Name</span>
              <input
                type="text"
                value={adminPhone}
                onChange={(e) => setAdminPhone(e.target.value)}
                placeholder="e.g. 0701171694 or DISMAS KE"
                className="w-full h-10 px-3 rounded-lg bg-[#050510] border border-white/15 text-xs font-mono text-white placeholder:text-[#C0C0C0]/40 focus:outline-none focus:border-[#00E5FF]"
              />
            </label>
          )}

          <label className="block space-y-1.5">
            <span className="text-xs text-[#C0C0C0]">
              {activeTab === 'owner' ? 'Owner Passcode' : 'Your Approved Passcode'}
            </span>
            <div className="relative">
              <input
                type={showPasscode ? 'text' : 'password'}
                value={passcode}
                onChange={(e) => setPasscode(e.target.value)}
                placeholder="Enter passcode..."
                className="w-full h-10 pl-3 pr-10 rounded-lg bg-[#050510] border border-white/15 text-xs text-white placeholder:text-[#C0C0C0]/40 focus:outline-none focus:border-[#00E5FF]"
              />
              <button
                type="button"
                onClick={() => setShowPasscode((prev) => !prev)}
                aria-label={showPasscode ? 'Hide passcode' : 'Show passcode'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#C0C0C0]/70 hover:text-white cursor-pointer"
              >
                {showPasscode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </label>

          <button
            type="submit"
            disabled={submitting}
            className="w-full h-10 px-4 rounded-lg bg-[#00E5FF] text-[#050510] text-xs font-semibold hover:bg-[#33ECFF] disabled:opacity-50 inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <KeyRound className="w-4 h-4" />}
            <span>{activeTab === 'owner' ? 'Unlock Owner Console' : 'Sign In as Approved User'}</span>
          </button>
        </form>
      )}
    </div>
  );
};
