import type { BotCommand, BotSettings, CommandContext } from '../types.js';

// Middleware for duplicate event prevention, cooldown enforcement, and quiet-hours checks

const processedMessageIds = new Map<string, number>();
const cooldowns = new Map<string, number>();
const duplicateTextHistory = new Map<string, { text: string; at: number }>();

export function claimMessageEvent(messageId?: string): boolean {
  if (!messageId) return true;
  const now = Date.now();
  // Prune expired IDs occasionally
  if (processedMessageIds.size > 2000) {
    for (const [k, ts] of processedMessageIds.entries()) {
      if (now - ts > 5 * 60 * 1000) processedMessageIds.delete(k);
    }
  }
  if (processedMessageIds.has(messageId)) {
    return false;
  }
  processedMessageIds.set(messageId, now);
  return true;
}

export function checkCommandCooldown(
  senderOrCmd: string | BotCommand,
  commandOrCtx: string | CommandContext,
  cooldownSecArg?: number,
  bypassArg?: boolean
): { allowed: boolean; waitSec: number; retryAfterSec: number } {
  const isObjSig = typeof senderOrCmd === 'object';
  const senderKey = isObjSig ? (commandOrCtx as CommandContext).sender : senderOrCmd;
  const commandName = isObjSig ? senderOrCmd.name : (commandOrCtx as string);
  const cooldownSec = isObjSig ? (senderOrCmd.cooldownSec || 0) : (cooldownSecArg || 0);
  const bypass = isObjSig
    ? Boolean((commandOrCtx as CommandContext).isOwner || (commandOrCtx as CommandContext).isVerifiedBotAdmin)
    : Boolean(bypassArg);

  if (bypass || cooldownSec <= 0) {
    return { allowed: true, waitSec: 0, retryAfterSec: 0 };
  }
  const key = `${senderKey}:${commandName}`;
  const now = Date.now();
  const expiresAt = cooldowns.get(key) || 0;
  if (now < expiresAt) {
    const wait = Math.max(1, Math.ceil((expiresAt - now) / 1000));
    return { allowed: false, waitSec: wait, retryAfterSec: wait };
  }
  cooldowns.set(key, now + cooldownSec * 1000);
  return { allowed: true, waitSec: 0, retryAfterSec: 0 };
}

export function isDuplicateRapidMessage(senderKey: string, text: string, windowMs = 6000): boolean {
  const normalized = text.trim().toLowerCase();
  if (!normalized) return false;
  const now = Date.now();
  const prev = duplicateTextHistory.get(senderKey);
  duplicateTextHistory.set(senderKey, { text: normalized, at: now });
  if (prev && prev.text === normalized && now - prev.at < windowMs) {
    return true;
  }
  return false;
}

function parseHourValue(val: string | number | undefined, fallback: number): number {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val === 'string') {
    const num = Number(val.split(':')[0]);
    if (Number.isFinite(num)) return num;
  }
  return fallback;
}

export function isWithinQuietHours(
  enabledOrSettings: boolean | BotSettings,
  startHourArg?: number | string,
  endHourArg?: number | string
): boolean {
  const enabled = typeof enabledOrSettings === 'object' ? enabledOrSettings.quietHoursEnabled : enabledOrSettings;
  if (!enabled) return false;
  const startHour =
    typeof enabledOrSettings === 'object'
      ? parseHourValue(enabledOrSettings.quietHoursStart, 23)
      : parseHourValue(startHourArg, 23);
  const endHour =
    typeof enabledOrSettings === 'object'
      ? parseHourValue(enabledOrSettings.quietHoursEnd, 6)
      : parseHourValue(endHourArg, 6);

  const hour = new Date().getHours();
  if (startHour === endHour) return false;
  if (startHour < endHour) {
    return hour >= startHour && hour < endHour;
  }
  // Wraps past midnight (e.g. 23 -> 6)
  return hour >= startHour || hour < endHour;
}
