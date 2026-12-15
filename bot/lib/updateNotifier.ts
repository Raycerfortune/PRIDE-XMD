import { EventEmitter } from 'events';
import type { WASocket } from '@whiskeysockets/baileys';
import { db } from './database.js';
import { createId, formatEatDateTime, withEliteDmFooter } from './utilities.js';

export interface PairedSessionTarget {
  phone: string;
  label: string;
  status: string;
  connectedJid: string | null;
  socket: WASocket | null;
}

export interface UpdateNotificationInput {
  id?: string;
  category: string;
  title: string;
  summary: string;
  actor?: string;
  source: 'cms' | 'settings' | 'command' | 'system';
  forceDm?: boolean;
}

export interface UpdateNotificationReceipt {
  phone: string;
  label: string;
  status: 'sent' | 'offline_skipped' | 'failed';
  error?: string;
}

export interface UpdateNotificationEvent {
  id: string;
  category: string;
  title: string;
  summary: string;
  actor: string;
  source: 'cms' | 'settings' | 'command' | 'system';
  timestamp: number;
  eatTime: string;
  dmEnabled: boolean;
  totalPaired: number;
  sentCount: number;
  offlineCount: number;
  failedCount: number;
  receipts: UpdateNotificationReceipt[];
}

type PairedSessionProvider = () => PairedSessionTarget[];

class UpdateNotifierService extends EventEmitter {
  private sessionProvider: PairedSessionProvider = () => [];
  private history: UpdateNotificationEvent[] = [];
  private recentDedupe = new Map<string, number>();

  registerPairedSessionProvider(provider: PairedSessionProvider): void {
    this.sessionProvider = provider;
  }

  getHistory(limit = 30): UpdateNotificationEvent[] {
    return this.history.slice(0, limit);
  }

  async notifyUpdate(input: UpdateNotificationInput): Promise<UpdateNotificationEvent> {
    const now = Date.now();
    const dedupeKey = `${input.category.toLowerCase()}::${input.title.trim().toLowerCase()}`;
    const lastSent = this.recentDedupe.get(dedupeKey) || 0;
    const isDuplicateBurst = !input.forceDm && now - lastSent < 4000;
    this.recentDedupe.set(dedupeKey, now);

    // Prune stale dedupe keys
    for (const [k, ts] of this.recentDedupe.entries()) {
      if (now - ts > 30_000) this.recentDedupe.delete(k);
    }

    const settings = db.getSettings();
    const eat = formatEatDateTime(new Date(now));
    const dmEnabled = settings.instantUpdateNotifyEnabled !== false;
    const targets = this.sessionProvider();
    const receipts: UpdateNotificationReceipt[] = [];

    const messageText = withEliteDmFooter(
      [
        '┏━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┓',
        `🔔 *${settings.botName} — LIVE UPDATE ALERT*`,
        '┗━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┛',
        `▣ *Category :* ${input.category.toUpperCase()}`,
        `▣ *Update   :* ${input.title}`,
        `◇ *Summary  :* ${input.summary}`,
        `◇ *Actor    :* ${input.actor || settings.ownerName}`,
        `◇ *EAT Time :* ${eat.fullStr}`,
      ].join('\n'),
      settings,
      'compact'
    );

    if (dmEnabled && !isDuplicateBurst) {
      const seenPhones = new Set<string>();
      for (const target of targets) {
        if (!target.phone || seenPhones.has(target.phone)) continue;
        seenPhones.add(target.phone);

        if (!target.socket) {
          receipts.push({
            phone: target.phone,
            label: target.label,
            status: 'offline_skipped',
          });
          continue;
        }

        const jid = target.connectedJid || `${target.phone}@s.whatsapp.net`;
        try {
          await target.socket.sendMessage(jid, { text: messageText });
          receipts.push({
            phone: target.phone,
            label: target.label,
            status: 'sent',
          });
        } catch (err) {
          receipts.push({
            phone: target.phone,
            label: target.label,
            status: 'failed',
            error: err instanceof Error ? err.message : 'DM send failed',
          });
        }
      }
    } else if (!dmEnabled) {
      for (const target of targets) {
        receipts.push({
          phone: target.phone,
          label: target.label,
          status: 'offline_skipped',
          error: 'Instant DM alerts paused in settings',
        });
      }
    }

    const sentCount = receipts.filter((r) => r.status === 'sent').length;
    const offlineCount = receipts.filter((r) => r.status === 'offline_skipped').length;
    const failedCount = receipts.filter((r) => r.status === 'failed').length;

    const event: UpdateNotificationEvent = {
      id: input.id || createId('upd_ntf'),
      category: input.category,
      title: input.title,
      summary: input.summary,
      actor: input.actor || settings.ownerName || 'GEORGE BUSH',
      source: input.source,
      timestamp: now,
      eatTime: eat.fullStr,
      dmEnabled,
      totalPaired: receipts.length || targets.length,
      sentCount,
      offlineCount,
      failedCount,
      receipts,
    };

    if (!isDuplicateBurst) {
      this.history.unshift(event);
      if (this.history.length > 60) {
        this.history = this.history.slice(0, 60);
      }

      db.addLog({
        level: failedCount > 0 ? 'warn' : 'info',
        source: 'automation',
        message: `Live update "${input.title}" broadcasted: ${sentCount} paired WhatsApp DM(s) delivered, ${offlineCount} offline.`,
      });

      this.emit('site_update', event);
    }

    return event;
  }
}

export const updateNotifier = new UpdateNotifierService();
