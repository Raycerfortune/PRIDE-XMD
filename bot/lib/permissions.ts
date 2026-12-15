import type { BotCommand, CommandContext } from '../types.js';
import { db } from './database.js';

export interface PermissionCheckResult {
  allowed: boolean;
  reason?: string;
}

export const SECURITY_CRITICAL_OWNER_COMMANDS = new Set([
  'pair',
  'logout',
  'sessionlock',
  'lockdown',
  'addadmin',
  'removeadmin',
  'deladmin',
  'restore',
  'antitakeover',
]);

export function isVerifiedBotAdmin(phoneOrSender: string): boolean {
  const digits = (phoneOrSender || '').replace(/[^\d]/g, '');
  if (!digits) return false;
  return db.isBotAdmin(digits);
}

export function validateCommandPermissions(
  command: BotCommand,
  ctx: CommandContext
): PermissionCheckResult {
  const settings = db.getSettings();
  const isVerifiedAdmin = Boolean(ctx.isVerifiedBotAdmin);
  const hasUnlimitedAdminPrivileges = ctx.isOwner || isVerifiedAdmin;

  // Blacklist / ordinary restriction checks never block owner or verified bot admins
  if (!hasUnlimitedAdminPrivileges && (db.isBanned(ctx.sender) || db.isBlacklisted(ctx.sender))) {
    return {
      allowed: false,
      reason: 'Access denied: this user identifier is currently restricted or blacklisted.',
    };
  }

  if (settings.maintenanceMode && !hasUnlimitedAdminPrivileges) {
    return {
      allowed: false,
      reason: `${settings.botName} is currently in MAINTENANCE mode. Only authorized administrators may execute commands.`,
    };
  }

  if (db.isPluginDisabled(command.name) && command.name !== 'plugin' && !ctx.isOwner) {
    return {
      allowed: false,
      reason: `Command ${ctx.prefix}${command.name} is currently disabled by the bot owner.`,
    };
  }

  if (settings.mode === 'private' && !hasUnlimitedAdminPrivileges && !db.isWhitelisted(ctx.sender)) {
    return {
      allowed: false,
      reason: `${settings.botName} is currently in PRIVATE mode. Only authorized administrators or whitelisted numbers may execute commands.`,
    };
  }

  // Dynamic permission editor override (except security-critical owner commands)
  const overrideLevel = settings.commandPermissionOverrides?.[command.name];
  const isOwnerOnly = SECURITY_CRITICAL_OWNER_COMMANDS.has(command.name)
    ? Boolean(command.ownerOnly)
    : overrideLevel === 'owner'
      ? true
      : overrideLevel === 'admin' || overrideLevel === 'public'
        ? false
        : Boolean(command.ownerOnly);

  const isAdminOnly =
    overrideLevel === 'admin'
      ? true
      : overrideLevel === 'public'
        ? false
        : Boolean(command.adminOnly);

  // Critical security exception: never allow non-owners to bypass account/session takeover commands
  if (isOwnerOnly && !ctx.isOwner) {
    return {
      allowed: false,
      reason: `Security restriction: ${ctx.prefix}${command.name} is strictly restricted to the verified bot owner (${settings.ownerName}).`,
    };
  }

  if (command.groupOnly && !ctx.isGroup && ctx.source === 'whatsapp') {
    return {
      allowed: false,
      reason: `Context error: ${ctx.prefix}${command.name} can only be executed inside a WhatsApp group chat.`,
    };
  }

  if (isAdminOnly && !ctx.isAdmin && !hasUnlimitedAdminPrivileges) {
    return {
      allowed: false,
      reason: `Permission denied: ${ctx.prefix}${command.name} requires administrator privileges.`,
    };
  }

  if (command.mediaRequired && !ctx.mediaType && !ctx.quotedText && ctx.source === 'whatsapp') {
    return {
      allowed: false,
      reason: `Media required: reply to an image, audio, or video message when running ${ctx.prefix}${command.name}.`,
    };
  }

  return { allowed: true };
}
