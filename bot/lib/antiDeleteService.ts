import crypto from 'crypto';
import type { AntiDeleteRecord } from '../types.js';
import { db } from './database.js';
import { createId } from './utilities.js';

const EPHEMERAL_FALLBACK_KEY = crypto.randomBytes(32).toString('hex');

function getAesKey(): Buffer {
  const secret =
    process.env.ANTI_DELETE_ENCRYPTION_KEY?.trim() ||
    process.env.SESSION_SECRET?.trim() ||
    EPHEMERAL_FALLBACK_KEY;
  return crypto.scryptSync(secret, 'bwd-xmd-anti-delete-v4', 32);
}

function encryptText(plaintext: string): { iv: string; authTag: string; ciphertext: string } {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', getAesKey(), iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return {
    iv: iv.toString('base64'),
    authTag: authTag.toString('base64'),
    ciphertext: encrypted.toString('base64'),
  };
}

function decryptText(ivB64: string, tagB64: string, cipherB64: string): string {
  try {
    const iv = Buffer.from(ivB64, 'base64');
    const authTag = Buffer.from(tagB64, 'base64');
    const ciphertext = Buffer.from(cipherB64, 'base64');
    const decipher = crypto.createDecipheriv('aes-256-gcm', getAesKey(), iv);
    decipher.setAuthTag(authTag);
    const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
    return decrypted.toString('utf8');
  } catch {
    return '[Encrypted record unavailable: encryption key changed since capture]';
  }
}

export interface DecryptedAntiDeleteView {
  id: string;
  messageId: string;
  sessionPhone: string;
  chatJid: string;
  sender: string;
  senderName: string;
  mediaType: string;
  content: string;
  storedAt: number;
  expiresAt: number;
  deletedAt: number | null;
  deletedBy: string | null;
}

export class AntiDeleteService {
  captureIncomingMessage(params: {
    messageId: string;
    sessionPhone: string;
    chatJid: string;
    sender: string;
    senderName: string;
    mediaType: string;
    text: string;
  }): void {
    const settings = db.getSettings();
    if (!settings.antiDeleteEnabled) return;
    const cleanText = (params.text || '').trim();
    if (!cleanText || !params.messageId) return;

    const retentionDays = Math.max(1, Math.min(90, settings.antiDeleteRetentionDays || 7));
    const now = Date.now();
    const expiresAt = now + retentionDays * 24 * 60 * 60 * 1000;

    let iv = '';
    let authTag = '';
    let ciphertext = cleanText.slice(0, 4000);
    let encrypted = false;

    if (settings.antiDeleteEncryptAtRest !== false) {
      const enc = encryptText(ciphertext);
      iv = enc.iv;
      authTag = enc.authTag;
      ciphertext = enc.ciphertext;
      encrypted = true;
    }

    const record: AntiDeleteRecord = {
      id: createId('ad'),
      messageId: params.messageId,
      sessionPhone: params.sessionPhone,
      chatJid: params.chatJid,
      sender: params.sender,
      senderName: params.senderName,
      mediaType: params.mediaType,
      encrypted,
      iv,
      authTag,
      ciphertext,
      storedAt: now,
      expiresAt,
      deletedAt: null,
      deletedBy: null,
    };
    db.addAntiDeleteRecord(record);
  }

  markMessageDeleted(messageId: string, actor: string): AntiDeleteRecord | null {
    const settings = db.getSettings();
    if (!settings.antiDeleteEnabled || !messageId) return null;
    return db.markAntiDeleteRevoked(messageId, actor);
  }

  getDecryptedRecordsForAdmin(
    actor: string,
    role: 'owner' | 'admin',
    onlyDeleted = false
  ): DecryptedAntiDeleteView[] {
    const records = db.getAntiDeleteRecords();
    const filtered = onlyDeleted ? records.filter((r) => Boolean(r.deletedAt)) : records;

    db.addAuditLog({
      actor,
      role,
      action: 'ANTIDELETE_ACCESSED',
      target: onlyDeleted ? 'deleted_records' : 'all_retained_records',
      detail: `Authorized ${role} inspected ${filtered.length} retained anti-delete record(s).`,
    });

    return filtered.map((r) => ({
      id: r.id,
      messageId: r.messageId,
      sessionPhone: r.sessionPhone,
      chatJid: r.chatJid,
      sender: r.sender,
      senderName: r.senderName,
      mediaType: r.mediaType,
      content: r.encrypted ? decryptText(r.iv, r.authTag, r.ciphertext) : r.ciphertext,
      storedAt: r.storedAt,
      expiresAt: r.expiresAt,
      deletedAt: r.deletedAt,
      deletedBy: r.deletedBy,
    }));
  }

  disableAndPurge(actor: string, role: 'owner' | 'admin'): { purgedCount: number } {
    const purgedCount = db.purgeAllAntiDeleteRecords();
    db.updateSettings({ antiDeleteEnabled: false });
    db.addAuditLog({
      actor,
      role,
      action: 'ANTIDELETE_DISABLE_AND_PURGE',
      target: 'antiDeleteRecords',
      detail: `Disabled anti-delete and purged ${purgedCount} retained record(s).`,
    });
    return { purgedCount };
  }
}

export const antiDeleteService = new AntiDeleteService();
