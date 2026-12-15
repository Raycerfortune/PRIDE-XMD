import { CATEGORY_ICONS, CATEGORY_ORDER, CATEGORY_TITLES } from '../config.js';
import type { CommandCategory } from '../types.js';
import { SlidingRateLimiter } from './utilities.js';

export interface MenuNavigationState {
  view: 'main' | 'category';
  activeCategory?: CommandCategory;
  page: number;
  updatedAt: number;
  expiresAt: number;
}

const MENU_STATE_TTL_MS = 10 * 60_000;
const stateByChatUser = new Map<string, MenuNavigationState>();
const menuSpamLimiter = new SlidingRateLimiter(6, 15_000);

const CATEGORY_ALIASES: Record<CommandCategory, string[]> = {
  'AI & INTELLIGENCE': ['ai', 'intelligence', 'gpt', 'brain'],
  DOWNLOADS: ['downloads', 'download', 'dl', 'dlmanager'],
  MEDIA: ['media', 'images', 'stickers'],
  MUSIC: ['music', 'audio', 'songs'],
  TOOLS: ['tools', 'tool', 'utilities'],
  SETTINGS: ['settings', 'setting', 'config'],
  OWNER: ['owner', 'creator', 'adminroot'],
  ADMINISTRATION: ['administration', 'admin', 'admins', 'mod'],
  AUTOMATIONS: ['automations', 'automation', 'auto'],
  GROUPS: ['groups', 'group'],
  MESSAGING: ['messaging', 'messages', 'msg'],
  PERSONALIZATION: ['personalization', 'personal', 'profile'],
  SEARCH: ['search', 'lookup', 'find'],
  WHATSAPP: ['whatsapp', 'wa', 'pair'],
  SECURITY: ['security', 'sec', 'guard'],
  SYSTEM: ['system', 'sys', 'status'],
};

class MenuStateManager {
  private makeKey(chatJid: string, sender: string): string {
    const cleanSender = sender.replace(/[^\d]/g, '') || sender.toLowerCase();
    return `${chatJid.toLowerCase()}::${cleanSender}`;
  }

  private pruneExpired(): void {
    const now = Date.now();
    for (const [k, v] of stateByChatUser.entries()) {
      if (now > v.expiresAt) {
        stateByChatUser.delete(k);
      }
    }
  }

  checkMenuRateLimit(chatJid: string, sender: string, isPrivileged: boolean): {
    allowed: boolean;
    retryAfterSec: number;
  } {
    if (isPrivileged) {
      return { allowed: true, retryAfterSec: 0 };
    }
    return menuSpamLimiter.check(this.makeKey(chatJid, sender));
  }

  setMainMenuState(chatJid: string, sender: string): void {
    this.pruneExpired();
    const now = Date.now();
    stateByChatUser.set(this.makeKey(chatJid, sender), {
      view: 'main',
      page: 1,
      updatedAt: now,
      expiresAt: now + MENU_STATE_TTL_MS,
    });
  }

  setCategoryMenuState(chatJid: string, sender: string, category: CommandCategory, page = 1): void {
    this.pruneExpired();
    const now = Date.now();
    stateByChatUser.set(this.makeKey(chatJid, sender), {
      view: 'category',
      activeCategory: category,
      page,
      updatedAt: now,
      expiresAt: now + MENU_STATE_TTL_MS,
    });
  }

  getState(chatJid: string, sender: string): {
    state: MenuNavigationState | null;
    expired: boolean;
  } {
    const key = this.makeKey(chatJid, sender);
    const found = stateByChatUser.get(key);
    if (!found) {
      return { state: null, expired: false };
    }
    if (Date.now() > found.expiresAt) {
      stateByChatUser.delete(key);
      return { state: null, expired: true };
    }
    return { state: found, expired: false };
  }

  clearState(chatJid: string, sender: string): void {
    stateByChatUser.delete(this.makeKey(chatJid, sender));
  }

  resolveCategoryQuery(input?: string | null): CommandCategory | null {
    const raw = (input || '').trim().toLowerCase();
    if (!raw) return null;

    // 1. Numeric lookup: 1..16 or 01..16
    const numMatch = /^0?(\d{1,2})$/.exec(raw);
    if (numMatch) {
      const idx = Number(numMatch[1]) - 1;
      if (idx >= 0 && idx < CATEGORY_ORDER.length) {
        return CATEGORY_ORDER[idx];
      }
      return null;
    }

    // 2. Interactive row ID lookup: cat_01_ai or cat:AI & INTELLIGENCE
    if (raw.startsWith('cat:')) {
      const target = raw.slice(4).trim();
      const exact = CATEGORY_ORDER.find((c) => c.toLowerCase() === target);
      if (exact) return exact;
    }

    // 3. Exact match on category ID / title
    const exactMatch = CATEGORY_ORDER.find(
      (c) => c.toLowerCase() === raw || CATEGORY_TITLES[c].toLowerCase() === raw
    );
    if (exactMatch) return exactMatch;

    // 4. Keyword alias match
    for (const cat of CATEGORY_ORDER) {
      if (CATEGORY_ALIASES[cat].some((alias) => alias === raw || raw.startsWith(alias))) {
        return cat;
      }
    }

    // 5. Partial substring match
    const partial = CATEGORY_ORDER.find((c) => c.toLowerCase().includes(raw));
    return partial || null;
  }

  getCategoryMeta(cat: CommandCategory): { index: number; icon: string; title: string } {
    const idx = CATEGORY_ORDER.indexOf(cat);
    return {
      index: idx + 1,
      icon: CATEGORY_ICONS[cat] || '✦',
      title: CATEGORY_TITLES[cat] || cat,
    };
  }
}

export const menuStateManager = new MenuStateManager();
