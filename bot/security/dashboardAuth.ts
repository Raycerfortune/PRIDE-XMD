import crypto from 'crypto';
import type { NextFunction, Request, Response } from 'express';
import { db } from '../lib/database.js';
import { isOwnerPhoneNumber, normalizePhoneNumber } from '../lib/utilities.js';

const EPHEMERAL_SIGNING_SECRET = crypto.randomBytes(32).toString('hex');

function getSigningSecret(): string {
  return process.env.SESSION_SECRET || EPHEMERAL_SIGNING_SECRET;
}

export interface DashboardTokenPayload {
  role: 'owner' | 'admin';
  actor: string;
  phone?: string;
  exp: number;
}

export function hashPasscode(passcode: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(passcode, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPasscodeHash(passcode: string, storedHash: string): boolean {
  const [salt, keyHex] = storedHash.split(':');
  if (!salt || !keyHex) return false;
  const expected = Buffer.from(keyHex, 'hex');
  const actual = crypto.scryptSync(passcode, salt, 64);
  if (expected.length !== actual.length) return false;
  return crypto.timingSafeEqual(expected, actual);
}

export function isEnvPasscodeConfigured(): boolean {
  const raw = process.env.ADMIN_DASHBOARD_PASSCODE;
  return Boolean(raw && raw.trim().length >= 4);
}

export function isOwnerClaimed(): boolean {
  return isEnvPasscodeConfigured() || Boolean(db.getOwnerClaim()?.claimed && db.getDashboardAuthHash());
}

export function needsInitialDashboardSetup(): boolean {
  return !isOwnerClaimed();
}

export function verifyDashboardCredentials(
  passcode: string,
  adminPhone?: string
): {
  valid: boolean;
  role?: 'owner' | 'admin';
  actor?: string;
  phone?: string;
  error?: string;
  approvalStatus?: 'pending' | 'rejected' | 'revoked' | 'unregistered';
} {
  const cleanPass = passcode.trim();
  if (!cleanPass) {
    return { valid: false, error: 'Passcode is required.' };
  }

  const settings = db.getSettings();
  const cleanPhone = (adminPhone || '').replace(/[^\d]/g, '');

  // Any non-owner phone MUST have explicit Owner approval BEFORE being permitted to log in
  if (cleanPhone && !isOwnerPhoneNumber(cleanPhone, settings.ownerNumber)) {
    const norm = normalizePhoneNumber(cleanPhone);
    const lookupPhone = norm.valid ? norm.phone : cleanPhone;
    const accessReq = db.findAccessRequestByPhone(lookupPhone);

    if (!accessReq) {
      return {
        valid: false,
        approvalStatus: 'unregistered',
        error: `Access requires Owner approval. Submit a login request first so ${settings.ownerName} can approve +${lookupPhone}.`,
      };
    }

    if (accessReq.status === 'pending') {
      return {
        valid: false,
        approvalStatus: 'pending',
        error: `Your access request (+${accessReq.phone}) is waiting for Owner ${settings.ownerName} approval.`,
      };
    }

    if (accessReq.status === 'rejected' || accessReq.status === 'revoked') {
      return {
        valid: false,
        approvalStatus: accessReq.status,
        error: `Access for +${accessReq.phone} was ${accessReq.status} by Owner ${settings.ownerName}.`,
      };
    }

    if (!verifyPasscodeHash(cleanPass, accessReq.passcodeHash)) {
      return { valid: false, error: 'Invalid passcode for approved user account.' };
    }

    return {
      valid: true,
      role: 'admin',
      actor: accessReq.name || `+${accessReq.phone}`,
      phone: accessReq.phone,
    };
  }

  // Single Permanent Owner authentication path (GEORGE BUSH)
  const envPass = process.env.ADMIN_DASHBOARD_PASSCODE?.trim();
  const storedHash = db.getDashboardAuthHash();
  let passcodeMatches = false;
  if (envPass && envPass.length >= 4) {
    const a = Buffer.from(cleanPass);
    const b = Buffer.from(envPass);
    passcodeMatches = a.length === b.length && crypto.timingSafeEqual(a, b);
  } else if (storedHash) {
    passcodeMatches = verifyPasscodeHash(cleanPass, storedHash);
  } else {
    return { valid: false, error: 'Owner access has not been registered yet. Complete Owner setup first.' };
  }

  if (!passcodeMatches) {
    return { valid: false, error: 'Invalid Owner passcode.' };
  }

  db.touchOwnerLogin();

  return {
    valid: true,
    role: 'owner',
    actor: settings.ownerName,
    phone: settings.ownerNumber,
  };
}

export function issueDashboardToken(role: 'owner' | 'admin', actor: string, phone?: string): string {
  const payload: DashboardTokenPayload = {
    role,
    actor,
    phone,
    exp: Date.now() + 12 * 60 * 60 * 1000,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', getSigningSecret()).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifyDashboardToken(token: string): DashboardTokenPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', getSigningSecret()).update(encoded).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as DashboardTokenPayload;
    if (!parsed.exp || Date.now() > parsed.exp) return null;
    if (parsed.role !== 'owner' && parsed.role !== 'admin') return null;
    return parsed;
  } catch {
    return null;
  }
}

export interface AuthenticatedRequest extends Request {
  dashboardAuth?: DashboardTokenPayload;
}

export function requireSameOriginOrNoOrigin(req: Request, res: Response, next: NextFunction): void {
  const origin = req.headers.origin;
  if (!origin) {
    next();
    return;
  }

  try {
    const originUrl = new URL(origin);
    const originHost = originUrl.host.toLowerCase();
    const originHostname = originUrl.hostname.toLowerCase();

    const candidateHosts = new Set<string>();
    const rawForwardedHost = req.headers['x-forwarded-host'];
    if (typeof rawForwardedHost === 'string') {
      for (const h of rawForwardedHost.split(',')) {
        const clean = h.trim().toLowerCase();
        if (clean) candidateHosts.add(clean);
      }
    }
    if (typeof req.headers.host === 'string' && req.headers.host.trim()) {
      candidateHosts.add(req.headers.host.trim().toLowerCase());
    }
    if (req.hostname) {
      candidateHosts.add(req.hostname.trim().toLowerCase());
    }

    if (candidateHosts.size === 0) {
      next();
      return;
    }

    const hostMatched =
      candidateHosts.has(originHost) ||
      candidateHosts.has(originHostname) ||
      Array.from(candidateHosts).some((h) => h.split(':')[0] === originHostname);

    if (!hostMatched) {
      res.status(403).json({ error: 'Cross-origin state mutation blocked (CSRF Origin validation).' });
      return;
    }
  } catch {
    res.status(403).json({ error: 'Malformed Origin header.' });
    return;
  }

  next();
}

export function requireDashboardAuth(requiredRole: 'owner' | 'admin' = 'admin') {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (!token) {
      res.status(401).json({ error: 'Authentication required. Sign in to the administrator console.' });
      return;
    }
    const payload = verifyDashboardToken(token);
    if (!payload) {
      res.status(401).json({ error: 'Session expired or invalid. Please sign in again.' });
      return;
    }
    if (payload.role === 'admin' && !db.isApprovedUserActive(payload.phone)) {
      res.status(403).json({
        error: 'Access revoked or unapproved. Owner GEORGE BUSH approval is required for secondary login.',
      });
      return;
    }
    if (requiredRole === 'owner' && payload.role !== 'owner') {
      res.status(403).json({ error: 'Owner role (GEORGE BUSH) required for this restricted operation.' });
      return;
    }
    req.dashboardAuth = payload;
    next();
  };
}
