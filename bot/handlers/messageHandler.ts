import fs from 'fs';
import path from 'path';
import type { proto, WAMessage, WAMessageUpdate, WASocket } from '@whiskeysockets/baileys';
import { evaluateAndRespondBrain } from '../lib/aiProvider.js';
import { antiDeleteService } from '../lib/antiDeleteService.js';
import { audioManager } from '../lib/audioManager.js';
import { db } from '../lib/database.js';
import { menuStateManager } from '../lib/menuStateManager.js';
import { isOwnerPhoneNumber, SlidingRateLimiter } from '../lib/utilities.js';
import { executeCommandText } from './commandHandler.js';

const RANDOM_REACT_EMOJIS = ['⚡', '💜', '💠', '🔥', '✨', '🤖'];
const autoReactLimiter = new SlidingRateLimiter(4, 60_000);
const statusReactLimiter = new SlidingRateLimiter(10, 60_000);
const antiSpamLimiter = new SlidingRateLimiter(6, 10_000);
const antiFloodLimiter = new SlidingRateLimiter(12, 12_000);
const antiSpamWarnCooldown = new SlidingRateLimiter(1, 30_000);
const brainReplyLimiter = new SlidingRateLimiter(8, 60_000);
const unknownWelcomeCooldown = new SlidingRateLimiter(1, 12 * 60 * 60_000);
const lastOwnerActivityByChat = new Map<string, number>();

export interface IncomingCallEvent {
  id: string;
  from: string;
  status?: string;
  isVideo?: boolean;
  isGroup?: boolean;
}

export async function handleIncomingCall(
  sock: WASocket,
  sessionPhone: string,
  calls: IncomingCallEvent[]
): Promise<void> {
  const settings = db.getSettings();
  if (!settings.antiCallEnabled) return;

  for (const call of calls) {
    try {
      if (call.status && call.status !== 'offer') continue;
      const callerDigits = (call.from || '').split('@')[0]?.split(':')[0] || '';
      if (callerDigits && (isOwnerPhoneNumber(callerDigits, settings.ownerNumber) || db.isBotAdmin(callerDigits) || db.isWhitelisted(callerDigits))) {
        continue;
      }

      if (typeof sock.rejectCall === 'function') {
        await sock.rejectCall(call.id, call.from);
      }
      db.addLog({
        level: 'warn',
        source: 'security',
        phone: sessionPhone,
        message: `Rejected incoming WhatsApp ${call.isVideo ? 'video' : 'voice'} call from +${callerDigits || call.from} (Anti-Call active).`,
      });
      if (call.from && !call.isGroup) {
        await sock.sendMessage(call.from, {
          text: `◈ *${settings.botName} — CALL GUARD*\nIncoming WhatsApp calls are automatically declined by ${settings.ownerName}'s security settings. Please send a text message instead.`,
        });
      }
    } catch {
      // ignore call rejection edge failures
    }
  }
}

function extractInteractiveSelection(msg?: proto.IMessage | null): string {
  if (!msg) return '';
  const listId =
    msg.listResponseMessage?.singleSelectReply?.selectedRowId ||
    msg.listResponseMessage?.title ||
    '';
  if (listId) return listId;

  const btnId =
    msg.buttonsResponseMessage?.selectedButtonId ||
    msg.buttonsResponseMessage?.selectedDisplayText ||
    '';
  if (btnId) return btnId;

  const tplId =
    msg.templateButtonReplyMessage?.selectedId ||
    msg.templateButtonReplyMessage?.selectedDisplayText ||
    '';
  if (tplId) return tplId;

  const nativeJson = msg.interactiveResponseMessage?.nativeFlowResponseMessage?.paramsJson;
  if (nativeJson) {
    try {
      const parsed = JSON.parse(nativeJson) as { id?: string; row_id?: string };
      if (parsed?.id) return parsed.id;
      if (parsed?.row_id) return parsed.row_id;
    } catch {
      // ignore malformed interactive JSON
    }
  }
  return '';
}

function extractTextFromMessage(msg?: proto.IMessage | null): string {
  if (!msg) return '';
  return (
    msg.conversation ||
    msg.extendedTextMessage?.text ||
    msg.imageMessage?.caption ||
    msg.videoMessage?.caption ||
    msg.documentMessage?.caption ||
    extractInteractiveSelection(msg) ||
    ''
  );
}

function detectMediaType(msg?: proto.IMessage | null): 'image' | 'video' | 'audio' | 'document' | null {
  if (!msg) return null;
  if (msg.imageMessage) return 'image';
  if (msg.videoMessage) return 'video';
  if (msg.audioMessage) return 'audio';
  if (msg.documentMessage) return 'document';
  return null;
}

function toUserJid(target: string): string | null {
  const digits = target.replace(/[^\d]/g, '');
  if (digits.length < 7 || digits.length > 15) return null;
  return `${digits}@s.whatsapp.net`;
}

export async function handleIncomingWhatsAppMessage(
  sock: WASocket,
  sessionPhone: string,
  upsert: { messages: WAMessage[]; type: string }
): Promise<void> {
  if (upsert.type !== 'notify') return;

  for (const m of upsert.messages) {
    try {
      if (!m.message || !m.key) continue;
      const remoteJid = m.key.remoteJid;
      if (!remoteJid) continue;

      const settings = db.getSettings();
      const isFromSelf = Boolean(m.key.fromMe);

      if (isFromSelf && remoteJid !== 'status@broadcast') {
        lastOwnerActivityByChat.set(remoteJid, Date.now());
      }

      // Handle WhatsApp Status updates safely & privacy-respectfully
      if (remoteJid === 'status@broadcast') {
        const participant = m.key.participant || '';
        if (!isFromSelf && settings.autoViewStatusEnabled && typeof sock.readMessages === 'function') {
          try {
            await sock.readMessages([m.key]);
          } catch {
            // ignore read status restrictions
          }
        }
        if (!isFromSelf && settings.statusReactEnabled && participant && statusReactLimiter.check(sessionPhone).allowed) {
          try {
            await sock.sendMessage(
              'status@broadcast',
              { react: { text: settings.statusReactEmoji || '❤️', key: m.key } },
              { statusJidList: [participant] }
            );
          } catch {
            // ignore status react restrictions
          }
        }
        if (!isFromSelf && settings.statusSaveEnabled && participant) {
          db.addLog({
            level: 'info',
            source: 'automation',
            phone: sessionPhone,
            message: `Visible status noticed from +${participant.split('@')[0]} (privacy-preserving log).`,
          });
        }
        continue;
      }

      const text = extractTextFromMessage(m.message).trim();
      const isGroup = remoteJid.endsWith('@g.us');
      const sender = m.key.participant || remoteJid;
      const senderDigits = sender.split('@')[0]?.split(':')[0] || sender;
      const isSenderOwner = Boolean(isFromSelf || isOwnerPhoneNumber(senderDigits, settings.ownerNumber));
      const isSenderAdmin = isSenderOwner || db.isBotAdmin(senderDigits);

      // Record contact activity and auto-read when enabled
      db.recordUserActivity(senderDigits, m.pushName || undefined);
      if (!isFromSelf && settings.autoReadEnabled && typeof sock.readMessages === 'function') {
        try {
          await sock.readMessages([m.key]);
        } catch {
          // ignore read receipt error
        }
      }

      // If blacklisted or already blocked due to depleted warnings, enforce WhatsApp block
      if (!isSenderOwner && !isSenderAdmin && (db.isBanned(senderDigits) || db.isBlacklisted(senderDigits))) {
        if (!isGroup && remoteJid.endsWith('@s.whatsapp.net')) {
          try {
            await sock.updateBlockStatus(remoteJid, 'block');
          } catch {
            // ignore WhatsApp block error
          }
        }
        continue;
      }

      const acceptedPrefixes = settings.acceptedPrefixes?.length ? settings.acceptedPrefixes : ['.', '!'];
      const matchesPrefix = acceptedPrefixes.some((p) => p && text.startsWith(p));

      // Privacy-conscious Anti-Delete preservation (AES-256-GCM encrypted at rest, retention-bounded)
      if (!isFromSelf && settings.antiDeleteEnabled && text && m.key.id) {
        antiDeleteService.captureIncomingMessage({
          messageId: m.key.id,
          sessionPhone,
          chatJid: remoteJid,
          sender: senderDigits,
          senderName: m.pushName || senderDigits,
          mediaType: detectMediaType(m.message) || 'text',
          text,
        });
      }

      // Unknown / first-time DM contact detection + configurable welcome reply
      if (!isFromSelf && !isGroup && remoteJid.endsWith('@s.whatsapp.net') && !isSenderOwner && !isSenderAdmin) {
        const { isNew } = db.trackUnknownContact(senderDigits, m.pushName || undefined);
        if (
          isNew &&
          settings.unknownAutoReply &&
          !matchesPrefix &&
          unknownWelcomeCooldown.check(senderDigits).allowed
        ) {
          const delayMs = Math.min(5000, Math.max(400, settings.unknownDelayMs || 1200));
          setTimeout(() => {
            void sock.sendMessage(remoteJid, {
              text: settings.unknownWelcomeMessage,
            }).catch(() => {});
          }, delayMs);
        }
      }

      // Rate-limited automatic emoji reaction on incoming messages
      if (!isFromSelf && settings.autoReactEnabled && autoReactLimiter.check(remoteJid).allowed) {
        const emoji =
          settings.autoReactMode === 'random'
            ? RANDOM_REACT_EMOJIS[Math.floor(Math.random() * RANDOM_REACT_EMOJIS.length)]
            : settings.autoReactEmoji || '⚡';
        try {
          await sock.sendMessage(remoteJid, { react: { text: emoji, key: m.key } });
        } catch {
          // ignore reaction failure
        }
      }

      const interactiveToken = extractInteractiveSelection(m.message).trim();
      const lowerText = text.toLowerCase();
      const primaryPrefix = settings.prefix || '.';
      let effectiveCommandText = text;
      let isMenuNavigationReply = false;

      if (!matchesPrefix) {
        const navToken = (interactiveToken || lowerText).trim();
        const looksLikeBack = navToken === '0' || navToken === 'back' || navToken === 'main' || navToken === 'cat:main';
        const looksLikeCategorySelection = /^0?\d{1,2}$/.test(navToken) || navToken.startsWith('cat:');
        const navState = menuStateManager.getState(remoteJid, senderDigits);

        if (navState.expired && (looksLikeBack || looksLikeCategorySelection)) {
          await sock.sendMessage(
            remoteJid,
            {
              text: `⌛ *MENU SESSION EXPIRED*\nYour previous category menu timed out. Type *${primaryPrefix}menu* to open a fresh 16-category menu.`,
            },
            { quoted: m }
          );
          continue;
        }

        if ((navState.state || interactiveToken) && (looksLikeBack || looksLikeCategorySelection)) {
          if (looksLikeBack) {
            effectiveCommandText = `${primaryPrefix}menu`;
            isMenuNavigationReply = true;
          } else {
            const resolvedCat = menuStateManager.resolveCategoryQuery(navToken);
            if (resolvedCat) {
              effectiveCommandText = `${primaryPrefix}menu ${resolvedCat}`;
              isMenuNavigationReply = true;
            }
          }
        }
      }

      if (!text && !isMenuNavigationReply) continue;

      // Handle non-command messages (Moderation + Smart Away AI Brain)
      if (!matchesPrefix && !isMenuNavigationReply) {
        if (isGroup && !isFromSelf) {
          if (settings.antiLinkEnabled && /https?:\/\/chat\.whatsapp\.com\//i.test(text)) {
            await sock.sendMessage(
              remoteJid,
              { text: '◈ *ANTI-LINK GUARD*\nWhatsApp group invite links are restricted in this chat.' },
              { quoted: m }
            );
            continue;
          }

          if (settings.antiSpamEnabled || settings.antiFloodEnabled) {
            const spamCheck = settings.antiFloodEnabled
              ? antiFloodLimiter.check(`${remoteJid}:${senderDigits}`)
              : antiSpamLimiter.check(`${remoteJid}:${senderDigits}`);
            if (!spamCheck.allowed && antiSpamWarnCooldown.check(`${remoteJid}:${senderDigits}`).allowed) {
              await sock.sendMessage(
                remoteJid,
                { text: `◈ *ANTI-SPAM / FLOOD SHIELD*\n@${senderDigits}, please slow down message bursts.`, mentions: [sender] },
                { quoted: m }
              );
              continue;
            }
          }
        }

        // Smart Away AI Brain: answers questions when GEORGE BUSH is away or directly asked
        const lastActive = lastOwnerActivityByChat.get(remoteJid) || 0;
        const ownerRecentlyActiveInChat = Date.now() - lastActive < 60_000;
        const shouldInvokeAwayBrain =
          settings.aiBrainEnabled &&
          !isFromSelf &&
          text.length >= 3 &&
          (!ownerRecentlyActiveInChat || settings.awayModeEnabled) &&
          brainReplyLimiter.check(remoteJid).allowed;

        if (shouldInvokeAwayBrain) {
          const contextInfo = m.message.extendedTextMessage?.contextInfo;
          const botDigits = sock.user?.id?.split('@')[0]?.split(':')[0] || sessionPhone;
          const isMentioned = Boolean(contextInfo?.mentionedJid?.some((j) => j.includes(botDigits)));
          const isReplyToBot = Boolean(contextInfo?.participant && contextInfo.participant.includes(botDigits));
          const mentionsPride = /\bpride\b/i.test(text);
          const isDirectMentionOrReply = !isGroup || isMentioned || isReplyToBot || mentionsPride;
          const looksLikeQuestion =
            isDirectMentionOrReply ||
            /\?$/.test(text) ||
            /^(what|why|how|when|where|who|explain|can you|could you|hi|hello|hey)\b/i.test(text);

          if (looksLikeQuestion) {
            const quotedMsg = contextInfo?.quotedMessage;
            const quotedText = extractTextFromMessage(quotedMsg) || undefined;
            const decision = await evaluateAndRespondBrain({
              chatJid: remoteJid,
              message: text,
              isGroup,
              isDirectMentionOrReply,
              quotedText,
              ownerName: settings.ownerName,
              awayModeEnabled: settings.awayModeEnabled,
              awayMessage: settings.awayMessage,
            });
            if (decision.shouldRespond && decision.answer) {
              if (settings.autoTypingEnabled) {
                try {
                  await sock.sendPresenceUpdate('composing', remoteJid);
                } catch {
                  // ignore presence error
                }
              }
              await sock.sendMessage(remoteJid, { text: decision.answer }, { quoted: m });
              if (settings.autoTypingEnabled) {
                try {
                  await sock.sendPresenceUpdate('paused', remoteJid);
                } catch {
                  // ignore presence error
                }
              }
            }
          }
        }
        continue;
      }

      const quotedMsg = m.message.extendedTextMessage?.contextInfo?.quotedMessage;
      const quotedText = extractTextFromMessage(quotedMsg) || undefined;
      const mediaType = detectMediaType(m.message) || detectMediaType(quotedMsg);

      let isAdmin = isSenderAdmin;
      let groupParticipants: Array<{ id: string; admin?: string | null }> | undefined;
      if (isGroup) {
        try {
          const meta = await sock.groupMetadata(remoteJid);
          groupParticipants = meta.participants.map((p) => ({ id: p.id, admin: p.admin }));
          if (!isAdmin) {
            const participant = meta.participants.find((p) => p.id === sender);
            isAdmin = Boolean(participant?.admin);
          }
        } catch {
          // ignore group metadata failure
        }
      }

      if (settings.autoRecordEnabled) {
        try {
          await sock.sendPresenceUpdate('recording', remoteJid);
        } catch {
          // ignore presence error
        }
      } else if (settings.autoTypingEnabled) {
        try {
          await sock.sendPresenceUpdate('composing', remoteJid);
        } catch {
          // ignore presence error
        }
      }

      const result = await executeCommandText({
        rawText: effectiveCommandText,
        sender: senderDigits,
        senderName: m.pushName || senderDigits,
        chatJid: remoteJid,
        isOwner: isSenderOwner,
        isAdmin,
        isGroup,
        quotedText,
        mediaType,
        source: 'whatsapp',
        sessionPhone,
        messageId: m.key.id || undefined,
        groupParticipants,
      });

      if (!result) {
        if (settings.autoTypingEnabled) {
          try {
            await sock.sendPresenceUpdate('paused', remoteJid);
          } catch {
            // ignore
          }
        }
        continue;
      }

      // Increment handled message counter
      const sessionRec = db.getSessionByPhone(sessionPhone);
      if (sessionRec) {
        db.upsertSession({
          ...sessionRec,
          messagesHandled: (sessionRec.messagesHandled || 0) + 1,
        });
      }

      // Extract DM contact's WhatsApp profile picture (DP) when commanding .menu in someone's DM
      let dmRecipientDpUrl: string | undefined;
      if (result.metadata?.preferRecipientDp && !isGroup && remoteJid.endsWith('@s.whatsapp.net')) {
        try {
          const dp = await sock.profilePictureUrl(remoteJid, 'image');
          if (dp && /^https?:\/\//i.test(dp)) {
            dmRecipientDpUrl = dp;
          }
        } catch {
          // Contact DP may be private/unset; fall back cleanly to neon banner
        }
      }

      // Deliver native WhatsApp poll if returned
      if (result.poll) {
        await sock.sendMessage(
          remoteJid,
          {
            poll: {
              name: result.poll.name,
              values: result.poll.values,
              selectableCount: result.poll.selectableCount || 1,
            },
          },
          { quoted: m }
        );
      } else if (result.videoBuffer) {
        const videoName =
          typeof result.metadata?.fileName === 'string' ? result.metadata.fileName : 'bushbot_video.mp4';
        const videoMime = result.videoMime || 'video/mp4';
        if (result.videoBuffer.byteLength > 16 * 1024 * 1024) {
          await sock.sendMessage(
            remoteJid,
            {
              document: result.videoBuffer,
              mimetype: videoMime,
              fileName: videoName,
              caption: result.text,
            },
            { quoted: m }
          );
        } else {
          try {
            await sock.sendMessage(
              remoteJid,
              {
                video: result.videoBuffer,
                mimetype: videoMime,
                caption: result.text,
              },
              { quoted: m }
            );
          } catch {
            await sock.sendMessage(
              remoteJid,
              {
                document: result.videoBuffer,
                mimetype: videoMime,
                fileName: videoName,
                caption: result.text,
              },
              { quoted: m }
            );
          }
        }
      } else if (dmRecipientDpUrl) {
        if (result.text.length > 980) {
          await sock.sendMessage(
            remoteJid,
            { image: { url: dmRecipientDpUrl }, caption: `⚡ *${settings.botName}* · ${settings.slogan}` },
            { quoted: m }
          );
          await sock.sendMessage(remoteJid, { text: result.text }, { quoted: m });
        } else {
          await sock.sendMessage(
            remoteJid,
            { image: { url: dmRecipientDpUrl }, caption: result.text },
            { quoted: m }
          );
        }
      } else if (result.imageFilePath && fs.existsSync(result.imageFilePath)) {
        const imgBuf = fs.readFileSync(result.imageFilePath);
        if (result.text.length > 980) {
          await sock.sendMessage(
            remoteJid,
            { image: imgBuf, caption: `⚡ *${settings.botName}* · ${settings.slogan}` },
            { quoted: m }
          );
          await sock.sendMessage(remoteJid, { text: result.text }, { quoted: m });
        } else {
          await sock.sendMessage(
            remoteJid,
            { image: imgBuf, caption: result.text },
            { quoted: m }
          );
        }
      } else if (result.imageUrl && result.imageUrl.startsWith('/src/assets/')) {
        const localImgPath = path.resolve(process.cwd(), result.imageUrl.replace(/^\//, ''));
        if (fs.existsSync(localImgPath)) {
          const imgBuf = fs.readFileSync(localImgPath);
          if (result.text.length > 980) {
            await sock.sendMessage(
              remoteJid,
              { image: imgBuf, caption: `⚡ *${settings.botName}* · ${settings.slogan}` },
              { quoted: m }
            );
            await sock.sendMessage(remoteJid, { text: result.text }, { quoted: m });
          } else {
            await sock.sendMessage(
              remoteJid,
              { image: imgBuf, caption: result.text },
              { quoted: m }
            );
          }
        } else {
          await sock.sendMessage(remoteJid, { text: result.text }, { quoted: m });
        }
      } else if (result.imageUrl && /^https?:\/\//i.test(result.imageUrl)) {
        await sock.sendMessage(
          remoteJid,
          { image: { url: result.imageUrl }, caption: result.text },
          { quoted: m }
        );
      } else if (result.imageDataUrl && /^data:image\/[a-z+]+;base64,/i.test(result.imageDataUrl)) {
        const base64Part = result.imageDataUrl.split(',')[1] || '';
        const buf = Buffer.from(base64Part, 'base64');
        await sock.sendMessage(remoteJid, { image: buf, caption: result.text }, { quoted: m });
      } else {
        const mentions = Array.isArray(result.metadata?.mentions)
          ? (result.metadata!.mentions as string[])
          : undefined;
        await sock.sendMessage(remoteJid, { text: result.text, ...(mentions ? { mentions } : {}) }, { quoted: m });
      }

      // Deliver full downloaded song/audio buffer directly
      if (result.audioBuffer) {
        const audioName =
          typeof result.metadata?.fileName === 'string' ? result.metadata.fileName : 'bushbot_audio.mp3';
        const audioMime = result.audioMime || 'audio/mpeg';
        if (result.audioBuffer.byteLength > 16 * 1024 * 1024) {
          await sock.sendMessage(
            remoteJid,
            {
              document: result.audioBuffer,
              mimetype: audioMime,
              fileName: audioName,
            },
            { quoted: m }
          );
        } else {
          try {
            await sock.sendMessage(
              remoteJid,
              {
                audio: result.audioBuffer,
                mimetype: audioMime,
                ptt: false,
              },
              { quoted: m }
            );
          } catch {
            await sock.sendMessage(
              remoteJid,
              {
                document: result.audioBuffer,
                mimetype: audioMime,
                fileName: audioName,
              },
              { quoted: m }
            );
          }
        }
      } else if (result.audioTrack) {
        const audioBuf = audioManager.getTrackBuffer(result.audioTrack);
        if (audioBuf) {
          const trackMime = result.audioMime || audioManager.getTrackMime(result.audioTrack);
          const trackFileName = `${result.audioTrack.title.replace(/[^a-zA-Z0-9._-]+/g, '_')}.mp3`;
          try {
            await sock.sendMessage(
              remoteJid,
              {
                audio: audioBuf,
                mimetype: trackMime,
                ptt: false,
                fileName: trackFileName,
              },
              { quoted: m }
            );
          } catch {
            await sock.sendMessage(
              remoteJid,
              {
                document: audioBuf,
                mimetype: trackMime,
                fileName: trackFileName,
              },
              { quoted: m }
            );
          }
        }
      }

      // Execute WhatsApp-level block/unblock if triggered by depleted 3-strike warnings or .unwarn
      if (result.metadata?.blockSenderJid && !isGroup && remoteJid.endsWith('@s.whatsapp.net')) {
        try {
          await sock.updateBlockStatus(remoteJid, 'block');
        } catch {
          // ignore if block not supported in current chat context
        }
      } else if (typeof result.metadata?.blockTarget === 'string') {
        const targetJid = toUserJid(result.metadata.blockTarget);
        if (targetJid) {
          try {
            await sock.updateBlockStatus(targetJid, 'block');
          } catch {
            // ignore
          }
        }
      } else if (typeof result.metadata?.unblockTarget === 'string') {
        const targetJid = toUserJid(result.metadata.unblockTarget);
        if (targetJid) {
          try {
            await sock.updateBlockStatus(targetJid, 'unblock');
          } catch {
            // ignore
          }
        }
      }

      if (settings.autoTypingEnabled) {
        try {
          await sock.sendPresenceUpdate('paused', remoteJid);
        } catch {
          // ignore
        }
      }
    } catch (err) {
      db.addLog({
        level: 'error',
        source: 'command',
        phone: sessionPhone,
        message: `WhatsApp reply error: ${err instanceof Error ? err.message : 'Unknown error'}`,
      });
    }
  }
}

export async function handleDeletedMessagesUpdate(
  sock: WASocket,
  sessionPhone: string,
  updates: WAMessageUpdate[]
): Promise<void> {
  const settings = db.getSettings();
  if (!settings.antiDeleteEnabled) return;

  for (const item of updates) {
    try {
      const remoteJid = item.key?.remoteJid;
      if (!remoteJid || remoteJid === 'status@broadcast') continue;
      const protoMsg = item.update?.message?.protocolMessage;
      const isRevoke = protoMsg?.type === 0 || item.update?.message === null;
      if (!isRevoke) continue;

      const revokedId = protoMsg?.key?.id || item.key?.id || '';
      const participant = item.key?.participant || remoteJid;
      const actor = participant.split('@')[0]?.split(':')[0] || participant;
      const matched = revokedId ? antiDeleteService.markMessageDeleted(revokedId, actor) : null;

      db.addLog({
        level: 'info',
        source: 'automation',
        phone: sessionPhone,
        message: matched
          ? `Anti-delete captured revocation by +${actor} in ${remoteJid} (encrypted record retained for audit-logged admin review).`
          : `Anti-delete noticed revocation by +${actor} in ${remoteJid} (message not previously received by live socket).`,
      });
      await sock.sendMessage(remoteJid, {
        text: `◈ *BWD-XMD ANTI-DELETE NOTICE*\nA message from +${actor} was revoked. Authorized administrators may inspect retained encrypted logs inside the Admin Vault.`,
      });
    } catch {
      // ignore anti-delete notification errors
    }
  }
}

export async function handleGroupParticipantsUpdate(
  sock: WASocket,
  _sessionPhone: string,
  event: { id: string; participants: Array<string | { id: string }>; action: string }
): Promise<void> {
  const settings = db.getSettings();
  if (!event.id || !event.participants?.length) return;
  const participantJids = event.participants
    .map((p) => (typeof p === 'string' ? p : p.id))
    .filter(Boolean);
  if (participantJids.length === 0) return;

  try {
    if (event.action === 'add' && settings.welcomeEnabled) {
      const tags = participantJids.map((p) => `@${p.split('@')[0]}`).join(' ');
      await sock.sendMessage(event.id, {
        text: `⚡ *WELCOME TO THE GROUP*\nHello ${tags}! Type ${settings.prefix}menu to explore ${settings.botName}.`,
        mentions: participantJids,
      });
    } else if (event.action === 'remove' && settings.goodbyeEnabled) {
      const tags = participantJids.map((p) => `@${p.split('@')[0]}`).join(' ');
      await sock.sendMessage(event.id, {
        text: `◈ *GOODBYE*\n${tags} has left the group.`,
        mentions: participantJids,
      });
    }
  } catch {
    // ignore group greeting errors
  }
}
