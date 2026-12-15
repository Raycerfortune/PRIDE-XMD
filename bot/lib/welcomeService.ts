import type { WASocket } from '@whiskeysockets/baileys';
import type { WelcomeDeliveryRecord } from '../types.js';
import { db } from './database.js';
import { createId, isOwnerPhoneNumber, normalizePhoneNumber } from './utilities.js';
import { welcomeAudioEngine } from './welcomeAudioEngine.js';

const inFlightWelcomeLocks = new Set<string>();

function normalizeKey(phoneOrJid: string): string {
  const digits = (phoneOrJid || '').split('@')[0]?.split(':')[0]?.replace(/[^\d]/g, '') || '';
  return digits || phoneOrJid.toLowerCase();
}

export class WelcomeService {
  hasAlreadyDelivered(phoneOrJid: string): boolean {
    const existing = db.getWelcomeDelivery(normalizeKey(phoneOrJid));
    return Boolean(existing && existing.status === 'sent');
  }

  private isAuthorizedWelcomeTarget(phoneDigits: string): boolean {
    const settings = db.getSettings();
    return Boolean(
      db.isPairedPhone(phoneDigits) ||
        isOwnerPhoneNumber(phoneDigits, settings.ownerNumber) ||
        db.isBotAdmin(phoneDigits) ||
        db.isApprovedUserActive(phoneDigits)
    );
  }

  async deliverWelcomeOnFirstPairing(
    sock: WASocket,
    phone: string,
    targetJid: string
  ): Promise<{ sent: boolean; skippedReason?: string; record?: WelcomeDeliveryRecord }> {
    const key = normalizeKey(phone);
    const cfg = db.getWelcomeConfig();
    if (!cfg.enabled) {
      return { sent: false, skippedReason: 'Welcome system is disabled by admin.' };
    }

    if (!this.isAuthorizedWelcomeTarget(key)) {
      return { sent: false, skippedReason: 'Target number is not an authorized paired WhatsApp account.' };
    }

    if (this.hasAlreadyDelivered(key)) {
      return { sent: false, skippedReason: 'Welcome already delivered on initial pairing.' };
    }

    if (inFlightWelcomeLocks.has(key)) {
      return { sent: false, skippedReason: 'Welcome delivery already in progress.' };
    }

    inFlightWelcomeLocks.add(key);
    const existing = db.getWelcomeDelivery(key);
    let attempts = existing?.attempts || 0;

    try {
      const recipientJid = targetJid.includes('@')
        ? `${targetJid.split('@')[0].split(':')[0]}@s.whatsapp.net`
        : `${key}@s.whatsapp.net`;

      let lastErr: string | null = null;
      let textSent = Boolean(existing?.textSent);
      let audioAttached = false;

      // Safe retry loop (up to 3 attempts)
      for (let tryNum = 1; tryNum <= 3; tryNum += 1) {
        attempts += 1;
        try {
          if (!textSent) {
            await sock.sendMessage(recipientJid, { text: cfg.messageText });
            textSent = true;
          }

          const audioAsset = welcomeAudioEngine.getWelcomeAudioBuffer();
          if (audioAsset && !audioAttached) {
            await sock.sendMessage(recipientJid, {
              audio: audioAsset.buffer,
              mimetype: audioAsset.mime,
              ptt: false,
            });
            audioAttached = true;
          }

          const record: WelcomeDeliveryRecord = {
            id: existing?.id || createId('wlc'),
            phone: key,
            jid: recipientJid,
            status: 'sent',
            attempts,
            textSent,
            audioAttached,
            deliveredAt: Date.now(),
            lastAttemptAt: Date.now(),
            lastError: null,
          };
          db.saveWelcomeDelivery(record);
          db.addLog({
            level: 'success',
            source: 'welcome',
            phone: key,
            message: `First-pairing welcome delivered to +${key} (audio=${audioAttached ? 'attached' : 'unavailable'}).`,
          });
          return { sent: true, record };
        } catch (err) {
          lastErr = err instanceof Error ? err.message : 'WhatsApp send failed';
          await new Promise((r) => setTimeout(r, tryNum * 1200));
        }
      }

      const failedRec: WelcomeDeliveryRecord = {
        id: existing?.id || createId('wlc'),
        phone: key,
        jid: recipientJid,
        status: 'failed',
        attempts,
        textSent,
        audioAttached,
        deliveredAt: null,
        lastAttemptAt: Date.now(),
        lastError: lastErr,
      };
      db.saveWelcomeDelivery(failedRec);
      db.addLog({
        level: 'warn',
        source: 'welcome',
        phone: key,
        message: `First-pairing welcome failed after retries for +${key}: ${lastErr}`,
      });
      return { sent: false, skippedReason: lastErr || 'Delivery failed', record: failedRec };
    } finally {
      inFlightWelcomeLocks.delete(key);
    }
  }

  async retryFailedDelivery(
    phoneInput: string,
    sock: WASocket | null
  ): Promise<{ ok: boolean; error?: string; record?: WelcomeDeliveryRecord }> {
    const key = normalizeKey(phoneInput);
    const existing = db.getWelcomeDelivery(key);
    if (!existing) {
      return { ok: false, error: `No welcome delivery record found for +${key}.` };
    }
    if (existing.status === 'sent') {
      return {
        ok: false,
        error: `Welcome was already delivered to +${key}. Duplicate deliveries are blocked.`,
        record: existing,
      };
    }
    if (!sock) {
      return {
        ok: false,
        error: 'No active WhatsApp socket is connected right now. Pair or reconnect a session first.',
        record: existing,
      };
    }

    const cfg = db.getWelcomeConfig();
    if (!cfg.enabled) {
      return { ok: false, error: 'Welcome system is currently disabled.' };
    }

    if (inFlightWelcomeLocks.has(key)) {
      return { ok: false, error: 'Welcome delivery already in progress for this number.' };
    }

    inFlightWelcomeLocks.add(key);
    try {
      const recipientJid = existing.jid || `${key}@s.whatsapp.net`;
      let textSent = Boolean(existing.textSent);
      let audioAttached = Boolean(existing.audioAttached);
      const attempts = (existing.attempts || 0) + 1;

      try {
        if (!textSent) {
          await sock.sendMessage(recipientJid, { text: cfg.messageText });
          textSent = true;
        }
        const audioAsset = welcomeAudioEngine.getWelcomeAudioBuffer();
        if (audioAsset && !audioAttached) {
          await sock.sendMessage(recipientJid, {
            audio: audioAsset.buffer,
            mimetype: audioAsset.mime,
            ptt: false,
          });
          audioAttached = true;
        }

        const updated: WelcomeDeliveryRecord = {
          ...existing,
          status: 'sent',
          attempts,
          textSent,
          audioAttached,
          deliveredAt: Date.now(),
          lastAttemptAt: Date.now(),
          lastError: null,
        };
        db.saveWelcomeDelivery(updated);
        db.addLog({
          level: 'success',
          source: 'welcome',
          phone: key,
          message: `Retried failed welcome delivery for +${key} — succeeded (audio=${audioAttached ? 'attached' : 'unavailable'}).`,
        });
        return { ok: true, record: updated };
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'WhatsApp retry send failed';
        const updated: WelcomeDeliveryRecord = {
          ...existing,
          status: 'failed',
          attempts,
          textSent,
          audioAttached,
          lastAttemptAt: Date.now(),
          lastError: msg,
        };
        db.saveWelcomeDelivery(updated);
        db.addLog({
          level: 'warn',
          source: 'welcome',
          phone: key,
          message: `Manual welcome retry failed for +${key}: ${msg}`,
        });
        return { ok: false, error: msg, record: updated };
      }
    } finally {
      inFlightWelcomeLocks.delete(key);
    }
  }

  async sendTestWelcome(
    phoneInput: string,
    sock: WASocket | null
  ): Promise<{ ok: boolean; phone?: string; textSent?: boolean; audioAttached?: boolean; error?: string }> {
    const norm = normalizePhoneNumber(phoneInput);
    if (!norm.valid) {
      return { ok: false, error: norm.error || 'Enter a valid authorized phone number.' };
    }
    const key = norm.phone;
    if (!this.isAuthorizedWelcomeTarget(key)) {
      return {
        ok: false,
        error: `Test delivery restricted to authorized numbers (Owner, verified Admin, approved user, or paired device). +${key} is not authorized.`,
      };
    }
    if (!sock) {
      return {
        ok: false,
        error: 'No active WhatsApp socket is connected right now. Pair a WhatsApp device before sending a live test.',
      };
    }

    const cfg = db.getWelcomeConfig();
    const recipientJid = `${key}@s.whatsapp.net`;
    try {
      await sock.sendMessage(recipientJid, { text: cfg.messageText });
      let audioAttached = false;
      const audioAsset = welcomeAudioEngine.getWelcomeAudioBuffer();
      if (audioAsset) {
        await sock.sendMessage(recipientJid, {
          audio: audioAsset.buffer,
          mimetype: audioAsset.mime,
          ptt: false,
        });
        audioAttached = true;
      }
      db.addLog({
        level: 'info',
        source: 'welcome',
        phone: key,
        message: `Admin triggered test welcome delivery to authorized account +${key} (audio=${audioAttached ? 'attached' : 'unavailable'}).`,
      });
      return { ok: true, phone: key, textSent: true, audioAttached };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to transmit test welcome message.';
      return { ok: false, error: msg };
    }
  }

  getPreview(): {
    enabled: boolean;
    messageText: string;
    audioScript: string;
    audioReady: boolean;
    audioStatus: string;
    audioFilename: string | null;
    audioDurationSec: number | null;
    audioHasVoiceNarration: boolean;
    audioError: string | null;
    deliveries: WelcomeDeliveryRecord[];
  } {
    const cfg = db.getWelcomeConfig();
    const fileOk = Boolean(welcomeAudioEngine.getResolvedAudioPath());
    return {
      enabled: cfg.enabled,
      messageText: cfg.messageText,
      audioScript: cfg.audioScript,
      audioReady: fileOk,
      audioStatus: fileOk ? 'ready' : cfg.audioStatus,
      audioFilename: fileOk ? cfg.audioFilename : null,
      audioDurationSec: cfg.audioDurationSec,
      audioHasVoiceNarration: cfg.audioHasVoiceNarration,
      audioError: cfg.audioError,
      deliveries: db.getAllWelcomeDeliveries(),
    };
  }
}

export const welcomeService = new WelcomeService();
