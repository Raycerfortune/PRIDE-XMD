import { initializeCommands } from '../commands/index.js';
import { audioManager } from '../lib/audioManager.js';
import { commandRegistry } from '../lib/commandRegistry.js';
import { db } from '../lib/database.js';
import { isVerifiedBotAdmin, validateCommandPermissions } from '../lib/permissions.js';
import { isOwnerPhoneNumber, SlidingRateLimiter } from '../lib/utilities.js';
import {
  checkCommandCooldown,
  claimMessageEvent,
  isWithinQuietHours,
} from '../middleware/dedupAndThrottle.js';
import type { CommandContext, CommandResponse } from '../types.js';

const commandRateLimiter = new SlidingRateLimiter(25, 60_000);

function withCommanderName(commanderName: string, response: CommandResponse): CommandResponse {
  if (response.text.startsWith('👤 *Commander:*')) {
    return response;
  }
  return {
    ...response,
    text: `👤 *Commander:* ${commanderName}\n${response.text}`,
  };
}

export interface ExecuteCommandInput {
  rawText: string;
  sender: string;
  senderName: string;
  chatJid: string;
  isOwner?: boolean;
  isAdmin?: boolean;
  isGroup?: boolean;
  quotedText?: string;
  mediaType?: 'image' | 'video' | 'audio' | 'document' | null;
  source: 'whatsapp' | 'console';
  sessionPhone?: string;
  messageId?: string;
  groupParticipants?: Array<{ id: string; admin?: string | null }>;
}

export async function executeCommandText(input: ExecuteCommandInput): Promise<CommandResponse | null> {
  initializeCommands();
  const startedAt = Date.now();
  const settings = db.getSettings();
  const acceptedPrefixes =
    Array.isArray(settings.acceptedPrefixes) && settings.acceptedPrefixes.length > 0
      ? settings.acceptedPrefixes
      : ['.', '!'];
  const primaryPrefix = settings.prefix || '.';
  const trimmed = input.rawText.trim();

  const matchedPrefix = acceptedPrefixes.find((p) => p && trimmed.startsWith(p));
  if (!matchedPrefix) {
    return null;
  }

  // Prevent duplicate Baileys retries from double-warning or double-executing
  if (input.messageId && !claimMessageEvent(input.messageId)) {
    return null;
  }

  const normalizedSender = input.sender.replace(/[^\d]/g, '');
  const userPrefName = db.getUserPrefs(normalizedSender || input.sender).nickname;
  const rawPush = (input.senderName || '').trim();
  const commanderName = (
    rawPush && rawPush !== normalizedSender && rawPush !== 'User'
      ? rawPush
      : userPrefName || rawPush || normalizedSender || 'Commander'
  ).trim();

  const withoutPrefix = trimmed.slice(matchedPrefix.length).trim();
  if (!withoutPrefix) {
    return withCommanderName(commanderName, {
      text: `Enter a command after "${matchedPrefix}". Try ${matchedPrefix}menu or ${matchedPrefix}help.`,
      isError: true,
    });
  }

  const parts = withoutPrefix.split(/\s+/);
  const cmdToken = (parts[0] || '').toLowerCase();
  const args = parts.slice(1);
  const rawArgs = withoutPrefix.slice(cmdToken.length).trim();

  const command = commandRegistry.find(cmdToken);
  if (!command) {
    const suggestions = commandRegistry.suggest(cmdToken, 4).map((c) => `${matchedPrefix}${c.name}`);

    return withCommanderName(commanderName, {
      text: [
        `Unknown command "${matchedPrefix}${cmdToken}".`,
        suggestions.length > 0
          ? `Did you mean: ${suggestions.join(', ')}?`
          : `Type ${matchedPrefix}menu to see all ${commandRegistry.count} commands.`,
      ].join('\n'),
      isError: true,
    });
  }

  const isOwner = Boolean(input.isOwner || isOwnerPhoneNumber(normalizedSender || input.sender, settings.ownerNumber));
  const isVerifiedAdmin = isVerifiedBotAdmin(normalizedSender || input.sender);
  const isPairedPhone = Boolean(normalizedSender && db.isPairedPhone(normalizedSender));

  db.recordUserActivity(normalizedSender || input.sender, commanderName);

  // If caller is blacklisted or already blocked, reject (owner & verified bot admins are exempt)
  if (!isOwner && !isVerifiedAdmin && (db.isBanned(input.sender) || db.isBlacklisted(input.sender))) {
    return withCommanderName(commanderName, {
      text: `🚫 *BLOCKED FROM ${settings.botName}*\nYour number is restricted or blocked due to depleted warnings. Contact ${settings.ownerName} (${settings.ownerNumber}) to appeal.`,
      isError: true,
      metadata: { blockSenderJid: true },
    });
  }

  // Quiet hours guard for non-owner, non-verified-admin callers
  if (
    !isOwner &&
    !isVerifiedAdmin &&
    input.source === 'whatsapp' &&
    isWithinQuietHours(settings) &&
    !['menu', 'help', 'ping', 'alive'].includes(command.name)
  ) {
    return withCommanderName(commanderName, {
      text: `🌙 *QUIET HOURS ACTIVE (${settings.quietHoursStart} - ${settings.quietHoursEnd})*\nAutomated responses are paused right now. Use ${matchedPrefix}menu or ${matchedPrefix}help for navigation.`,
      isError: false,
    });
  }

  // Configurable N-strike warning & auto-block guard for non-owner/non-verified-admin/unpaired users
  const threshold = Math.max(1, Math.min(10, settings.warningThreshold || 3));
  const shouldApplyUnpairedGuard =
    settings.autoWarnUnpairedEnabled &&
    !isOwner &&
    !isVerifiedAdmin &&
    !isPairedPhone &&
    (input.source === 'whatsapp' || input.sender === 'console_guest');

  if (shouldApplyUnpairedGuard) {
    const strikes = db.addWarning('__global_misuse__', input.sender);
    if (strikes >= threshold) {
      db.banUser(input.sender);
      db.addAuditLog(
        input.sender,
        'AUTO_BLOCK_WARNINGS',
        input.sessionPhone || 'whatsapp',
        `Unpaired user reached ${strikes}/${threshold} warnings.`
      );
      db.addLog({
        level: 'warn',
        source: 'automation',
        phone: input.sessionPhone,
        message: `Unpaired user ${input.sender} reached ${strikes}/${threshold} misuse warnings and was automatically blocked.`,
      });
      return withCommanderName(commanderName, {
        text: [
          `🚫 *WARNINGS DEPLETED (${strikes}/${threshold}) — PHONE BLOCKED*`,
          `You are not paired to ${settings.botName} (Generator: ${settings.ownerName}) and ignored ${threshold} warnings.`,
          'Your number has been blocked from using this bot.',
        ].join('\n'),
        isError: true,
        metadata: { blockSenderJid: true },
      });
    }

    db.addLog({
      level: 'warn',
      source: 'automation',
      phone: input.sessionPhone,
      message: `Issued unpaired command warning ${strikes}/${threshold} to ${input.sender} for ${matchedPrefix}${command.name}.`,
    });
    return withCommanderName(commanderName, {
      text: [
        `⚠️ *UNAUTHORIZED USAGE WARNING (${strikes}/${threshold})*`,
        `You are not paired to ${settings.botName} (Generator: ${settings.ownerName}).`,
        strikes >= threshold - 1
          ? 'Final warning! One more unauthorized command will block your phone automatically.'
          : `Stop commanding this bot without pairing/admin authorization (${threshold - strikes} warning(s) remaining before block).`,
      ].join('\n'),
      isError: true,
    });
  }

  const ctx: CommandContext = {
    commandName: command.name,
    invokedAlias: cmdToken,
    sender: input.sender,
    senderName: commanderName,
    chatJid: input.chatJid,
    isOwner,
    isAdmin: Boolean(input.isAdmin || isOwner || isVerifiedAdmin),
    isVerifiedBotAdmin: isVerifiedAdmin,
    isGroup: Boolean(input.isGroup),
    args,
    rawArgs,
    quotedText: input.quotedText,
    mediaType: input.mediaType,
    prefix: matchedPrefix || primaryPrefix,
    source: input.source,
    sessionPhone: input.sessionPhone,
    groupParticipants: input.groupParticipants,
  };

  // Verified bot admins and owner bypass global rate limits and command cooldowns
  const rate = commandRateLimiter.check(ctx.sender);
  if (!rate.allowed && !ctx.isOwner && !isVerifiedAdmin) {
    return withCommanderName(commanderName, {
      text: `Rate limit reached. Please wait ${rate.retryAfterSec}s before sending another command.`,
      isError: true,
    });
  }

  const cooldown = checkCommandCooldown(command, ctx);
  if (!cooldown.allowed) {
    return withCommanderName(commanderName, {
      text: `Cooldown active for ${ctx.prefix}${command.name}. Wait ${cooldown.retryAfterSec}s (Verified admins bypass limits).`,
      isError: true,
    });
  }

  const perm = validateCommandPermissions(command, ctx);
  if (!perm.allowed) {
    return withCommanderName(commanderName, {
      text: perm.reason || 'Permission denied.',
      isError: true,
    });
  }

  try {
    const response = await command.execute(ctx);
    const durationMs = Math.max(1, Date.now() - startedAt);
    db.recordCommandExecution(command.name, durationMs, Boolean(response.isError));

    // Record download engine log when a DOWNLOAD/DOWNLOADS command returns verified media not already logged by jobId
    const hasDownloadPayload = Boolean(
      response.audioBuffer || response.videoBuffer || response.documentBuffer || response.imageDataUrl
    );
    if (
      !response.isError &&
      hasDownloadPayload &&
      (command.category === 'DOWNLOAD' || command.category === 'DOWNLOADS') &&
      !response.metadata?.jobId
    ) {
      db.recordDownloadLog({
        command: command.name,
        queryOrUrl: ctx.rawArgs || command.name,
        mediaKind: response.gifPlayback
          ? 'gif'
          : response.videoBuffer
            ? 'video'
            : response.documentBuffer
              ? 'document'
              : response.imageDataUrl
                ? 'image'
                : 'audio',
        title:
          typeof response.metadata?.title === 'string'
            ? response.metadata.title
            : ctx.rawArgs || command.name,
        sizeBytes: (response.videoBuffer || response.audioBuffer || response.documentBuffer)?.byteLength || 0,
        sourceLabel:
          typeof response.metadata?.sourceLabel === 'string'
            ? response.metadata.sourceLabel
            : 'BWD-XMD Media Downloader',
        status: 'success',
      });
    }

    // Strict Audio Lock: built-in menu audio tracks only play on .menu (and explicit audio deck commands), never on general/status/utility commands.
    const ALLOWED_TRACK_AUDIO_COMMANDS = new Set([
      'menu',
      'audio',
      'afrobeat',
      'rap',
      'randomsong',
      'nexttrack',
      'bass',
      'nightcore',
      'slow',
      'tomp3',
      'regionalmusic',
      'seasonalmix',
    ]);
    const ALLOWED_BUFFER_AUDIO_COMMANDS = new Set([
      ...ALLOWED_TRACK_AUDIO_COMMANDS,
      'song',
      'play',
      'ytmp3',
      'youtube',
      'spotify',
      'download',
      'media',
      'audius',
      'archive',
      'tts',
      'voice',
      'ringtone',
      'looper',
      'welcomeaudio',
      'welcomepreview',
    ]);
    if (!ALLOWED_TRACK_AUDIO_COMMANDS.has(command.name)) {
      response.audioTrack = null;
    }
    if (!ALLOWED_BUFFER_AUDIO_COMMANDS.has(command.name)) {
      response.audioBuffer = undefined;
      response.audioMime = undefined;
      response.ptt = undefined;
    }

    db.addLog({
      level: response.isError ? 'warn' : 'info',
      source: 'command',
      phone: input.sessionPhone,
      message: `${ctx.prefix}${command.name} executed by ${ctx.senderName} (${input.source}) [${durationMs}ms]`,
    });

    return withCommanderName(commanderName, response);
  } catch (err) {
    const durationMs = Math.max(1, Date.now() - startedAt);
    db.recordCommandExecution(command.name, durationMs, true);
    const msg = err instanceof Error ? err.message : 'Unexpected command execution error.';
    db.addLog({
      level: 'error',
      source: 'command',
      phone: input.sessionPhone,
      message: `Command ${ctx.prefix}${command.name} failed: ${msg}`,
    });
    return withCommanderName(commanderName, {
      text: `Command ${ctx.prefix}${command.name} encountered an error: ${msg}`,
      isError: true,
    });
  }
}
