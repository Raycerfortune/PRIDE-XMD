import { EventEmitter } from 'events';
import makeWASocket, {
  Browsers,
  DisconnectReason,
  fetchLatestBaileysVersion,
  makeCacheableSignalKeyStore,
  useMultiFileAuthState,
  type WASocket,
} from '@whiskeysockets/baileys';
import type { Boom } from '@hapi/boom';
import pino from 'pino';
import { registerPairingHook } from '../commands/generalAndOthers.js';
import { registerLogoutHook } from '../commands/privacyAndStatus.js';
import { registerSessionControlHooks } from '../commands/v3DevAdminAndUtils.js';
import {
  handleDeletedMessagesUpdate,
  handleGroupParticipantsUpdate,
  handleIncomingCall,
  handleIncomingWhatsAppMessage,
} from '../handlers/messageHandler.js';
import type { PairingSessionRecord } from '../types.js';
import { db, deleteSessionDir, resolveSessionDir } from './database.js';
import { createId, formatPairingCode, normalizePhoneNumber } from './utilities.js';
import { updateNotifier } from './updateNotifier.js';
import { welcomeService } from './welcomeService.js';

const silentLogger = pino({ level: 'silent' });

class WhatsAppSessionManager extends EventEmitter {
  private sockets = new Map<string, WASocket>();
  private pendingPairRequests = new Set<string>();
  private reconnectingPhones = new Set<string>();
  private reconnectTimers = new Map<string, ReturnType<typeof setTimeout>>();
  private reconnectAttempts = new Map<string, number>();
  private manuallyDisconnected = new Set<string>();
  private watchdogTimer: ReturnType<typeof setInterval> | null = null;
  private cachedWaVersion: [number, number, number] | null = null;
  private cachedWaVersionAt = 0;

  constructor() {
    super();
    registerPairingHook(async (phone) => {
      const res = await this.requestPairingCode(phone);
      return {
        ok: res.status === 'pairing_ready' || res.status === 'connected',
        code: res.pairingCodeFormatted || undefined,
        error: res.lastError || undefined,
      };
    });
    registerLogoutHook(async (phone) => this.logoutSession(phone));
    registerSessionControlHooks({
      reconnect: (phone) => this.reconnectAllOrSingle(phone),
      getActiveSocketCount: () => this.getActiveSocketCount(),
    });
    updateNotifier.registerPairedSessionProvider(() =>
      this.listSessions().map((s) => ({
        phone: s.phone,
        label: s.label,
        status: s.status,
        connectedJid: s.connectedJid,
        socket: this.getSocket(s.phone),
      }))
    );
    this.startKeepAliveWatchdog();
  }

  private startKeepAliveWatchdog(): void {
    if (this.watchdogTimer) return;
    this.watchdogTimer = setInterval(() => {
      void this.verifyConnectedSessions();
    }, 60_000);
    if (typeof this.watchdogTimer.unref === 'function') {
      this.watchdogTimer.unref();
    }
  }

  private isSocketClosed(sock: WASocket | undefined): boolean {
    if (!sock) return true;
    const ws = (sock as unknown as { ws?: { isClosed?: boolean; readyState?: number } }).ws;
    if (!ws) return false;
    if (ws.isClosed === true) return true;
    if (typeof ws.readyState === 'number' && ws.readyState > 1) return true;
    return false;
  }

  private async verifyConnectedSessions(): Promise<void> {
    const sessions = db.getSessions();
    for (const s of sessions) {
      if (this.manuallyDisconnected.has(s.phone)) continue;
      if (this.pendingPairRequests.has(s.phone)) continue;
      if (this.reconnectingPhones.has(s.phone)) continue;
      if (this.reconnectTimers.has(s.phone)) continue;

      const existing = this.sockets.get(s.phone);
      if (existing && this.isSocketClosed(existing)) {
        await this.closeSocketOnly(s.phone);
      }

      if ((s.status === 'connected' || s.status === 'error' || s.status === 'connecting') && !this.sockets.has(s.phone)) {
        try {
          const sessionDir = resolveSessionDir(s.phone);
          const { state } = await useMultiFileAuthState(sessionDir);
          if (state.creds.registered) {
            db.addLog({
              level: 'info',
              source: 'pairing',
              phone: s.phone,
              message: `24/7 Watchdog reviving WhatsApp session +${s.phone}...`,
            });
            await this.reconnectExistingSession(s.phone);
          } else if (s.status === 'connected') {
            db.upsertSession({
              ...s,
              status: 'disconnected',
              lastError: 'WhatsApp credentials unlinked. Generate a new 8-digit pairing code to reconnect.',
            });
          }
        } catch {
          // ignore invalid unregistered dir
        }
      }
    }
  }

  private emitUpdate(record: PairingSessionRecord): void {
    this.emit('session_update', record);
  }

  private async getWaVersion(): Promise<[number, number, number]> {
    const now = Date.now();
    if (this.cachedWaVersion && now - this.cachedWaVersionAt < 30 * 60 * 1000) {
      return this.cachedWaVersion;
    }
    try {
      const { version } = await fetchLatestBaileysVersion();
      this.cachedWaVersion = version;
      this.cachedWaVersionAt = now;
      return version;
    } catch {
      return [2, 3000, 1023223821];
    }
  }

  listSessions(): PairingSessionRecord[] {
    const now = Date.now();
    return db.getSessions().map((s) => {
      if (s.status === 'pairing_ready' && s.pairingCodeExpiresAt && now > s.pairingCodeExpiresAt) {
        return { ...s, status: 'disconnected', lastError: 'Pairing code expired. Click Refresh Code to generate a new active code.' };
      }
      return s;
    });
  }

  addPhoneNumbers(entries: Array<{ phone: string; label?: string }>): {
    added: PairingSessionRecord[];
    skipped: Array<{ phone: string; reason: string }>;
  } {
    const settings = db.getSettings();
    const existing = db.getSessions();
    let currentTotal = existing.length;
    const added: PairingSessionRecord[] = [];
    const skipped: Array<{ phone: string; reason: string }> = [];

    for (const item of entries) {
      const norm = normalizePhoneNumber(item.phone);
      if (!norm.valid) {
        skipped.push({ phone: item.phone, reason: norm.error || 'Invalid phone number' });
        continue;
      }

      const found = db.getSessionByPhone(norm.phone);
      if (found) {
        skipped.push({ phone: norm.phone, reason: 'Already registered' });
        continue;
      }

      if (currentTotal >= settings.maxPairingSlots) {
        skipped.push({
          phone: norm.phone,
          reason: `Maximum pairing registry capacity (${settings.maxPairingSlots}) reached.`,
        });
        continue;
      }

      const rec: PairingSessionRecord = {
        id: createId('wa'),
        phone: norm.phone,
        label: (item.label || '').trim() || `Number ${currentTotal + 1}`,
        status: 'idle',
        pairingCode: null,
        pairingCodeFormatted: null,
        pairingCodeIssuedAt: null,
        pairingCodeExpiresAt: null,
        connectedJid: null,
        connectedName: null,
        lastError: null,
        messagesHandled: 0,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
      db.upsertSession(rec);
      currentTotal += 1;
      added.push(rec);
      this.emitUpdate(rec);
    }

    if (added.length > 0) {
      db.addLog({
        level: 'info',
        source: 'pairing',
        message: `Registered ${added.length} phone number(s) into pairing fleet (Total: ${currentTotal}/${settings.maxPairingSlots}).`,
      });
    }

    return { added, skipped };
  }

  private async closeSocketOnly(phone: string): Promise<void> {
    const timer = this.reconnectTimers.get(phone);
    if (timer) {
      clearTimeout(timer);
      this.reconnectTimers.delete(phone);
    }
    const existingSock = this.sockets.get(phone);
    if (existingSock) {
      try {
        existingSock.end(undefined);
      } catch {
        // ignore close error
      }
      this.sockets.delete(phone);
    }
  }

  async requestPairingCode(phoneInput: string, label?: string): Promise<PairingSessionRecord> {
    const norm = normalizePhoneNumber(phoneInput);
    if (!norm.valid) {
      throw new Error(norm.error || 'Invalid phone number.');
    }
    const phone = norm.phone;

    let record = db.getSessionByPhone(phone);
    if (!record) {
      const added = this.addPhoneNumbers([{ phone, label }]);
      record = added.added[0] || db.getSessionByPhone(phone);
      if (!record) {
        throw new Error(added.skipped[0]?.reason || 'Could not add phone number.');
      }
    }

    if (this.pendingPairRequests.has(phone)) {
      return record;
    }

    this.pendingPairRequests.add(phone);
    await this.closeSocketOnly(phone);

    // Clear old unregistered creds before starting a fresh pairing code handshake
    const sessionDir = resolveSessionDir(phone);
    const initialAuth = await useMultiFileAuthState(sessionDir);
    if (!initialAuth.state.creds.registered) {
      deleteSessionDir(phone);
    }

    const freshSessionDir = resolveSessionDir(phone);
    const { state, saveCreds } = await useMultiFileAuthState(freshSessionDir);
    const version = await this.getWaVersion();

    record = db.upsertSession({
      ...record,
      label: label?.trim() || record.label,
      status: 'connecting',
      pairingCode: null,
      pairingCodeFormatted: null,
      lastError: null,
    });
    this.emitUpdate(record);

    return new Promise<PairingSessionRecord>((resolve) => {
      let settled = false;
      let pairingRequested = false;

      const finish = (finalRec: PairingSessionRecord) => {
        if (!settled) {
          settled = true;
          this.pendingPairRequests.delete(phone);
          resolve(finalRec);
        }
      };

      const timeoutTimer = setTimeout(() => {
        if (!settled) {
          const latest = db.getSessionByPhone(phone) || record!;
          const errRec = db.upsertSession({
            ...latest,
            status: 'error',
            lastError: 'Timed out waiting for WhatsApp WebSocket handshake. Click Refresh Code to retry.',
          });
          this.emitUpdate(errRec);
          db.addLog({
            level: 'warn',
            source: 'pairing',
            phone,
            message: `Pairing request timed out for +${phone}.`,
          });
          finish(errRec);
        }
      }, 28_000);

      this.manuallyDisconnected.delete(phone);
      const sock = makeWASocket({
        version,
        auth: {
          creds: state.creds,
          keys: makeCacheableSignalKeyStore(state.keys, silentLogger),
        },
        logger: silentLogger,
        browser: Browsers.macOS('Chrome'),
        markOnlineOnConnect: true,
        syncFullHistory: false,
        keepAliveIntervalMs: 25_000,
        retryRequestDelayMs: 2000,
        connectTimeoutMs: 25_000,
        defaultQueryTimeoutMs: 25_000,
      });

      this.sockets.set(phone, sock);

      sock.ev.on('creds.update', saveCreds);

      sock.ev.on('messages.upsert', (upsert) => {
        void handleIncomingWhatsAppMessage(sock, phone, upsert);
      });

      sock.ev.on('messages.update', (updates) => {
        void handleDeletedMessagesUpdate(sock, phone, updates);
      });

      sock.ev.on('group-participants.update', (event) => {
        void handleGroupParticipantsUpdate(sock, phone, event);
      });

      sock.ev.on('call', (calls) => {
        void handleIncomingCall(sock, phone, calls);
      });

      sock.ev.on('connection.update', async (update) => {
        const current = db.getSessionByPhone(phone);
        if (!current) return;

        // Request active 8-char WhatsApp pairing code once Noise handshake emits QR / connects
        if ((update.qr || update.connection === 'connecting') && !pairingRequested && !state.creds.registered) {
          pairingRequested = true;
          try {
            if (!update.qr) {
              await new Promise((r) => setTimeout(r, 900));
            }
            const rawCode = await sock.requestPairingCode(phone);
            const formatted = formatPairingCode(rawCode);
            const now = Date.now();
            const updated = db.upsertSession({
              ...current,
              status: 'pairing_ready',
              pairingCode: rawCode,
              pairingCodeFormatted: formatted,
              pairingCodeIssuedAt: now,
              pairingCodeExpiresAt: now + 160_000,
              lastError: null,
            });
            clearTimeout(timeoutTimer);
            this.emitUpdate(updated);
            db.addLog({
              level: 'success',
              source: 'pairing',
              phone,
              message: `Active pairing code generated for +${phone}: ${formatted}`,
            });
            finish(updated);
          } catch (err) {
            const errMsg = err instanceof Error ? err.message : 'Failed to request pairing code from WhatsApp.';
            const updated = db.upsertSession({
              ...current,
              status: 'error',
              lastError: errMsg,
            });
            clearTimeout(timeoutTimer);
            this.emitUpdate(updated);
            db.addLog({
              level: 'error',
              source: 'pairing',
              phone,
              message: `Pairing code error for +${phone}: ${errMsg}`,
            });
            finish(updated);
          }
        }

        if (update.connection === 'open') {
          clearTimeout(timeoutTimer);
          const jid = sock.user?.id || `${phone}@s.whatsapp.net`;
          const name = sock.user?.name || current.label;
          const updated = db.upsertSession({
            ...current,
            status: 'connected',
            connectedJid: jid,
            connectedName: name,
            pairingCode: null,
            pairingCodeFormatted: null,
            lastError: null,
          });
          this.emitUpdate(updated);
          db.addLog({
            level: 'success',
            source: 'pairing',
            phone,
            message: `WhatsApp session linked and active for +${phone} (${name}).`,
          });
          void welcomeService.deliverWelcomeOnFirstPairing(sock, phone, jid);
          finish(updated);
        }

        if (update.connection === 'close') {
          const statusCode = (update.lastDisconnect?.error as Boom | undefined)?.output?.statusCode;
          const errMsg = (update.lastDisconnect?.error as Error | undefined)?.message || 'Connection closed';
          const isLoggedOut = statusCode === DisconnectReason.loggedOut || statusCode === 401;

          // WhatsApp sends 515 Restart Required immediately after pairing succeeds on mobile
          if (!isLoggedOut && (state.creds.registered || statusCode === DisconnectReason.restartRequired || statusCode === 515)) {
            db.addLog({
              level: 'info',
              source: 'pairing',
              phone,
              message: `Reconnecting session +${phone} (code ${statusCode ?? 'transient'})...`,
            });
            const timer = setTimeout(() => {
              void this.reconnectExistingSession(phone);
            }, 1500);
            this.reconnectTimers.set(phone, timer);
            return;
          }

          clearTimeout(timeoutTimer);
          const updated = db.upsertSession({
            ...current,
            status: isLoggedOut ? 'disconnected' : 'error',
            lastError: isLoggedOut
              ? 'Session logged out from WhatsApp mobile app. Request a new pairing code to relink.'
              : errMsg,
          });
          if (isLoggedOut) {
            deleteSessionDir(phone);
          }
          this.sockets.delete(phone);
          this.emitUpdate(updated);
          finish(updated);
        }
      });
    });
  }

  async reconnectExistingSession(phone: string): Promise<void> {
    if (this.reconnectingPhones.has(phone) || this.pendingPairRequests.has(phone)) return;
    const record = db.getSessionByPhone(phone);
    if (!record) return;
    this.reconnectingPhones.add(phone);
    try {
      await this.closeSocketOnly(phone);
      const sessionDir = resolveSessionDir(phone);
      const { state, saveCreds } = await useMultiFileAuthState(sessionDir);
      if (!state.creds.registered) return;

      this.manuallyDisconnected.delete(phone);
      const version = await this.getWaVersion();
      const sock = makeWASocket({
        version,
        auth: {
          creds: state.creds,
          keys: makeCacheableSignalKeyStore(state.keys, silentLogger),
        },
        logger: silentLogger,
        browser: Browsers.macOS('Chrome'),
        markOnlineOnConnect: true,
        syncFullHistory: false,
        keepAliveIntervalMs: 20_000,
        retryRequestDelayMs: 2000,
        connectTimeoutMs: 25_000,
        defaultQueryTimeoutMs: 25_000,
      });

      this.sockets.set(phone, sock);
    sock.ev.on('creds.update', saveCreds);
    sock.ev.on('messages.upsert', (upsert) => {
      void handleIncomingWhatsAppMessage(sock, phone, upsert);
    });
    sock.ev.on('messages.update', (updates) => {
      void handleDeletedMessagesUpdate(sock, phone, updates);
    });
    sock.ev.on('group-participants.update', (event) => {
      void handleGroupParticipantsUpdate(sock, phone, event);
    });
    sock.ev.on('call', (calls) => {
      void handleIncomingCall(sock, phone, calls);
    });
    sock.ev.on('connection.update', (update) => {
      const current = db.getSessionByPhone(phone);
      if (!current) return;
      if (update.connection === 'open') {
        this.reconnectAttempts.set(phone, 0);
        const updated = db.upsertSession({
          ...current,
          status: 'connected',
          connectedJid: sock.user?.id || `${phone}@s.whatsapp.net`,
          connectedName: sock.user?.name || current.label,
          pairingCode: null,
          pairingCodeFormatted: null,
          lastError: null,
        });
        this.emitUpdate(updated);
        // Only fires if initial pairing 515 restart happened before welcome could be sent
        void welcomeService.deliverWelcomeOnFirstPairing(
          sock,
          phone,
          sock.user?.id || `${phone}@s.whatsapp.net`
        );
      } else if (update.connection === 'close') {
        this.sockets.delete(phone);
        const statusCode = (update.lastDisconnect?.error as Boom | undefined)?.output?.statusCode;
        const isLoggedOut = statusCode === DisconnectReason.loggedOut || statusCode === 401;
        if (!isLoggedOut && !this.manuallyDisconnected.has(phone) && state.creds.registered) {
          const attempt = (this.reconnectAttempts.get(phone) || 0) + 1;
          this.reconnectAttempts.set(phone, attempt);
          const delayMs = Math.min(30_000, 3_000 * Math.pow(2, Math.min(attempt - 1, 3)));
          const timer = setTimeout(() => {
            void this.reconnectExistingSession(phone);
          }, delayMs);
          this.reconnectTimers.set(phone, timer);
          return;
        }
        const updated = db.upsertSession({
          ...current,
          status: isLoggedOut ? 'disconnected' : 'error',
          lastError: isLoggedOut ? 'Logged out from WhatsApp.' : 'Session closed.',
        });
        if (isLoggedOut) {
          deleteSessionDir(phone);
        }
        this.emitUpdate(updated);
      }
    });
    } finally {
      this.reconnectingPhones.delete(phone);
    }
  }

  async batchRequestPairingCodes(phones: string[]): Promise<PairingSessionRecord[]> {
    const results: PairingSessionRecord[] = [];
    const queue = [...phones];
    const concurrency = 3;

    const worker = async () => {
      while (queue.length > 0) {
        const next = queue.shift();
        if (!next) break;
        try {
          const rec = await this.requestPairingCode(next);
          results.push(rec);
        } catch (err) {
          db.addLog({
            level: 'error',
            source: 'pairing',
            phone: next,
            message: `Batch pairing failed for +${next}: ${err instanceof Error ? err.message : 'Error'}`,
          });
        }
        await new Promise((r) => setTimeout(r, 450));
      }
    };

    await Promise.all(Array.from({ length: Math.min(concurrency, Math.max(1, phones.length)) }, () => worker()));
    return results;
  }

  async disconnectSession(phoneInput: string): Promise<PairingSessionRecord | null> {
    const norm = normalizePhoneNumber(phoneInput);
    const phone = norm.phone;
    this.manuallyDisconnected.add(phone);
    await this.closeSocketOnly(phone);
    const current = db.getSessionByPhone(phone);
    if (!current) return null;
    const updated = db.upsertSession({
      ...current,
      status: 'disconnected',
      pairingCode: null,
      pairingCodeFormatted: null,
    });
    this.emitUpdate(updated);
    return updated;
  }

  async logoutSession(phoneInput?: string): Promise<{ ok: boolean; message: string }> {
    const sessions = db.getSessions();
    const targetPhone =
      (phoneInput && normalizePhoneNumber(phoneInput).phone) ||
      sessions.find((s) => s.status === 'connected')?.phone ||
      db.getSettings().ownerNumber.replace(/[^\d]/g, '');

    if (!targetPhone) {
      return { ok: false, message: 'No active connected WhatsApp session found to log out.' };
    }

    this.manuallyDisconnected.add(targetPhone);
    const sock = this.sockets.get(targetPhone);
    if (sock) {
      try {
        await sock.logout();
      } catch {
        // ignore socket logout rejection if already closed
      }
    }
    await this.closeSocketOnly(targetPhone);
    deleteSessionDir(targetPhone);
    const current = db.getSessionByPhone(targetPhone);
    if (current) {
      const updated = db.upsertSession({
        ...current,
        status: 'disconnected',
        connectedJid: null,
        connectedName: null,
        pairingCode: null,
        pairingCodeFormatted: null,
        lastError: 'Logged out securely by owner.',
      });
      this.emitUpdate(updated);
    }
    db.addLog({ level: 'info', source: 'pairing', phone: targetPhone, message: `Owner securely logged out +${targetPhone}.` });
    return { ok: true, message: `Session +${targetPhone} has been securely disconnected and logged out.` };
  }

  async removeSession(phoneInput: string): Promise<boolean> {
    const norm = normalizePhoneNumber(phoneInput);
    const phone = norm.phone || phoneInput.replace(/[^\d]/g, '');
    await this.closeSocketOnly(phone);
    const removed = db.removeSession(phone);
    if (removed) {
      this.emit('session_removed', { phone });
      db.addLog({ level: 'info', source: 'pairing', phone, message: `Removed phone number +${phone} from registry.` });
    }
    return removed;
  }

  getActiveSocketCount(): number {
    return this.sockets.size;
  }

  getSocket(phone?: string): WASocket | null {
    if (phone) {
      const clean = phone.replace(/[^\d]/g, '');
      return this.sockets.get(clean) || null;
    }
    const first = this.sockets.values().next();
    return first.done ? null : first.value;
  }

  async reconnectAllOrSingle(phoneInput?: string): Promise<{ attempted: number; phones: string[] }> {
    const target = phoneInput ? normalizePhoneNumber(phoneInput).phone : '';
    const sessions = db.getSessions();
    const candidates = target
      ? sessions.filter((s) => s.phone === target)
      : sessions.filter((s) => s.status === 'connected' || s.status === 'error');

    const reconnected: string[] = [];
    for (const rec of candidates) {
      try {
        const sessionDir = resolveSessionDir(rec.phone);
        const { state } = await useMultiFileAuthState(sessionDir);
        if (state.creds.registered) {
          await this.reconnectExistingSession(rec.phone);
          reconnected.push(rec.phone);
        }
      } catch {
        // skip unregistered/broken session
      }
    }
    return { attempted: reconnected.length, phones: reconnected };
  }

  async sendTextMessage(jid: string, text: string, phoneInput?: string): Promise<boolean> {
    const sock = this.getSocket(phoneInput);
    if (!sock) return false;
    try {
      await sock.sendMessage(jid, { text });
      return true;
    } catch {
      return false;
    }
  }

  async restoreRegisteredSessions(): Promise<void> {
    const sessions = db.getSessions();
    for (const s of sessions) {
      if (this.manuallyDisconnected.has(s.phone)) continue;
      try {
        const sessionDir = resolveSessionDir(s.phone);
        const { state } = await useMultiFileAuthState(sessionDir);
        if (state.creds.registered) {
          void this.reconnectExistingSession(s.phone);
        } else if (s.status === 'connected' || s.status === 'connecting') {
          db.upsertSession({
            ...s,
            status: 'disconnected',
            lastError: 'WhatsApp credentials not linked. Generate a new 8-digit pairing code to activate.',
          });
        }
      } catch {
        // ignore invalid session on boot
      }
    }
  }
}

export const sessionManager = new WhatsAppSessionManager();
