import crypto from 'crypto';

export function normalizePhoneNumber(raw: string): { valid: boolean; phone: string; error?: string } {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { valid: false, phone: '', error: 'Phone number cannot be empty.' };
  }
  let digits = trimmed.replace(/[^\d]/g, '').replace(/^00/, '');
  if (/^2540[17]\d{8}$/.test(digits)) {
    digits = `254${digits.slice(4)}`;
  }
  if (digits.length < 7 || digits.length > 15) {
    return {
      valid: false,
      phone: digits,
      error: `Invalid phone length (${digits.length} digits). Provide 7–15 digits with country code (e.g. 14155552671).`,
    };
  }
  if (/^0+$/.test(digits)) {
    return { valid: false, phone: digits, error: 'Phone number cannot be all zeros.' };
  }
  return { valid: true, phone: digits };
}

function canonicalPhoneTail(raw: string): string {
  let digits = (raw || '').replace(/[^\d]/g, '').replace(/^00/, '');
  if (/^2540[17]\d{8}$/.test(digits)) {
    digits = `254${digits.slice(4)}`;
  }
  return digits.replace(/^0+/, '');
}

export function isSamePhoneNumber(a: string, b: string): boolean {
  const senderDigits = (a || '').replace(/[^\d]/g, '');
  const targetDigits = (b || '').replace(/[^\d]/g, '');
  if (!senderDigits || !targetDigits) return false;
  if (senderDigits === targetDigits) return true;
  const senderTail = canonicalPhoneTail(senderDigits);
  const targetTail = canonicalPhoneTail(targetDigits);
  return (
    senderTail.length >= 9 &&
    targetTail.length >= 9 &&
    (senderTail === targetTail || senderTail.endsWith(targetTail) || targetTail.endsWith(senderTail))
  );
}

export function isOwnerPhoneNumber(sender: string, ownerNumber: string): boolean {
  return isSamePhoneNumber(sender, ownerNumber);
}

export function formatEatDateTime(date: Date = new Date()): {
  dateStr: string;
  timeStr: string;
  fullStr: string;
} {
  const dateStr = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Africa/Nairobi',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
  const timeStr = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Africa/Nairobi',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).format(date);
  return {
    dateStr,
    timeStr,
    fullStr: `${dateStr} ${timeStr} EAT`,
  };
}

export function parseBulkPhoneNumbers(rawInput: string): Array<{ phone: string; label: string; valid: boolean; error?: string }> {
  const lines = rawInput
    .split(/[\n,;]+/)
    .map((line) => line.trim())
    .filter(Boolean);

  const seen = new Set<string>();
  const results: Array<{ phone: string; label: string; valid: boolean; error?: string }> = [];

  for (const entry of lines) {
    // Support optional "phone | label" or "label: phone"
    let rawPhone = entry;
    let label = '';
    if (entry.includes('|')) {
      const [p, l] = entry.split('|');
      rawPhone = p.trim();
      label = (l || '').trim();
    }
    const parsed = normalizePhoneNumber(rawPhone);
    if (!parsed.valid) {
      results.push({ phone: rawPhone, label, valid: false, error: parsed.error });
      continue;
    }
    if (seen.has(parsed.phone)) continue;
    seen.add(parsed.phone);
    results.push({
      phone: parsed.phone,
      label: label || `Node ${parsed.phone.slice(-4)}`,
      valid: true,
    });
  }
  return results;
}

export function formatPairingCode(code: string): string {
  const clean = code.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
  if (clean.length === 8) {
    return `${clean.slice(0, 4)}-${clean.slice(4)}`;
  }
  return clean;
}

export function formatUptime(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  const seconds = totalSec % 60;
  const parts: string[] = [];
  if (days > 0) parts.push(`${days}d`);
  if (hours > 0 || days > 0) parts.push(`${hours}h`);
  if (minutes > 0 || hours > 0 || days > 0) parts.push(`${minutes}m`);
  parts.push(`${seconds}s`);
  return parts.join(' ');
}

export function createId(prefix = 'id'): string {
  return `${prefix}_${crypto.randomBytes(6).toString('hex')}`;
}

export function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export class SlidingRateLimiter {
  private hits = new Map<string, number[]>();
  constructor(private readonly maxHits: number, private readonly windowMs: number) {}

  check(key: string): { allowed: boolean; retryAfterSec: number } {
    const now = Date.now();
    const cutoff = now - this.windowMs;
    const prev = (this.hits.get(key) || []).filter((t) => t > cutoff);
    if (prev.length >= this.maxHits) {
      const oldest = prev[0] || now;
      const retryAfterSec = Math.max(1, Math.ceil((oldest + this.windowMs - now) / 1000));
      this.hits.set(key, prev);
      return { allowed: false, retryAfterSec };
    }
    prev.push(now);
    this.hits.set(key, prev);
    return { allowed: true, retryAfterSec: 0 };
  }
}

export async function fetchWithTimeout(url: string, timeoutMs = 8000, init?: RequestInit): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

export function buildEliteDmFooter(opts?: {
  botName?: string;
  ownerName?: string;
  secondaryAdminName?: string;
  slogan?: string;
  variant?: 'full' | 'compact';
}): string {
  const botName = (opts?.botName || 'BWD-XMD V4').toUpperCase();
  const ownerName = (opts?.ownerName || 'GEORGE BUSH').toUpperCase();
  const coAdmin = (opts?.secondaryAdminName || 'DISMAS KE').toUpperCase();
  const slogan = opts?.slogan || 'INNOVATE • LEARN • BUILD • DEPLOY.';

  if (opts?.variant === 'compact') {
    return [
      '────────────────────────────',
      `◈ *${botName}* · \`Systems Architecture\``,
      `▸ *Lead Architect & Dev:* ${ownerName} (BUSH) · *Co-Admin:* ${coAdmin}`,
      `▸ _${slogan}_`,
    ].join('\n');
  }

  return [
    '┏━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┓',
    `◈ *${botName}* · \`SYSTEMS ARCHITECTURE\``,
    '┗━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┛',
    `▸ *Lead Architect & Owner:* ${ownerName} (BUSH)`,
    `▸ *Co-Administrator      :* ${coAdmin}`,
    `▸ *Core Engineering      :* TypeScript · Baileys MD · 20-Source Engine`,
    `▸ *Directive             :* _${slogan}_`,
  ].join('\n');
}

export function withEliteDmFooter(
  text: string,
  opts?: {
    botName?: string;
    ownerName?: string;
    secondaryAdminName?: string;
    slogan?: string;
  },
  variant: 'full' | 'compact' = 'compact'
): string {
  const clean = (text || '').trimEnd();
  if (!clean) return clean;
  if (/Lead Architect &|SYSTEMS ARCHITECTURE|`Systems Architecture`/i.test(clean)) {
    return clean;
  }
  return `${clean}\n\n${buildEliteDmFooter({ ...opts, variant })}`;
}

