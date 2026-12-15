import {
  BOT_STARTED_AT,
  CATEGORY_DESCRIPTIONS,
  CATEGORY_ICONS,
  CATEGORY_ORDER,
  CATEGORY_TITLES,
} from '../config.js';
import type { CommandCategory, CommandResponse } from '../types.js';
import { commandRegistry } from './commandRegistry.js';
import { getCommandEmoji } from './commandSummaries.js';
import { db } from './database.js';
import { menuStateManager } from './menuStateManager.js';
import { buildEliteDmFooter, formatEatDateTime } from './utilities.js';

export interface MenuOptions {
  filter?: string;
  filterCategory?: string;
  page?: number;
  lang?: string;
  language?: string;
  senderName?: string;
  senderId?: string;
  senderRole?: string;
  prefix?: string;
}

export interface BuiltMenuResult {
  text: string;
  menuView: NonNullable<CommandResponse['menuView']>;
  resolvedCategory?: CommandCategory;
  isInvalidFilter?: boolean;
}

export function buildMenuResponse(input?: string | MenuOptions): BuiltMenuResult {
  const opts: MenuOptions =
    typeof input === 'string' ? { filterCategory: input } : input || {};

  const settings = db.getSettings();
  const activePrefix = opts.prefix || settings.prefix || '.';
  const allCommands = commandRegistry.getAll();
  const enabledCommands = allCommands.filter((c) => !db.isPluginDisabled(c.name));
  const sessions = db.getSessions();
  const activeCount = sessions.filter((s) => s.status === 'connected').length;
  const eat = formatEatDateTime(new Date());
  const requester = opts.senderName || 'Commander';

  const categorySummaries = CATEGORY_ORDER.map((cat, idx) => {
    const enabledCount = commandRegistry
      .getByCategory(cat)
      .filter((c) => !db.isPluginDisabled(c.name)).length;
    return {
      index: idx + 1,
      id: cat,
      icon: CATEGORY_ICONS[cat] || '✦',
      title: CATEGORY_TITLES[cat] || cat,
      count: enabledCount,
    };
  });

  const rawFilter = (opts.filterCategory || opts.filter || '').trim();

  // Case 1: Category Filter / Drill-Down — show ONLY that single category's commands
  if (rawFilter) {
    const resolved = menuStateManager.resolveCategoryQuery(rawFilter);
    if (!resolved) {
      const errorText = [
        '┏━━━━━━━━━━━━━━━━━━━━━━┓',
        `⚡ *${settings.botName}* — CATEGORY NOT FOUND`,
        '┗━━━━━━━━━━━━━━━━━━━━━━┛',
        `No command category matched "${rawFilter}".`,
        `Type *${activePrefix}menu* to view all 16 categories, then reply *1-16* or use *${activePrefix}menu <category>*.`,
      ].join('\n');
      return {
        text: errorText,
        isInvalidFilter: true,
        menuView: {
          view: 'main',
          categories: categorySummaries,
          prefix: activePrefix,
        },
      };
    }

    const meta = menuStateManager.getCategoryMeta(resolved);
    const cmds = commandRegistry
      .getByCategory(resolved)
      .filter((c) => !db.isPluginDisabled(c.name));

    const commandLines = cmds.map(
      (c, index) => `${index + 1}. ${getCommandEmoji(c)} ${activePrefix}${c.name}`
    );

    const lines: string[] = [
      `${meta.icon} ${meta.title}`,
      '',
      '━━━━━━━━━━━━━━━━━━',
      '',
      ...commandLines,
      '',
      '━━━━━━━━━━━━━━━━━━',
      '',
      `TOTAL: ${cmds.length} COMMANDS`,
      '',
      'Type a command to use it.',
      '',
      `Type "${activePrefix}menu" to return to the main categories.`,
      '',
      buildEliteDmFooter({
        botName: settings.botName,
        ownerName: settings.ownerName,
        secondaryAdminName: settings.secondaryAdminName,
        slogan: settings.slogan,
        variant: 'compact',
      }),
    ];

    return {
      text: lines.join('\n'),
      resolvedCategory: resolved,
      menuView: {
        view: 'category',
        activeCategory: resolved,
        categories: categorySummaries,
        commands: cmds.map((c) => ({
          name: c.name,
          emoji: getCommandEmoji(c),
          usage: c.usage,
          description: c.description,
        })),
        prefix: activePrefix,
      },
    };
  }

  // Case 2: Main Menu — strictly ONLY the 16 categories (never list individual commands here)
  const categoryLines = categorySummaries.map(
    (c) => `${String(c.index).padStart(2, '0')}. ${c.icon} *${c.title}* (${c.count})`
  );

  const botStatusText =
    activeCount > 0
      ? `ONLINE (${activeCount} Linked)`
      : 'OFFLINE STANDBY (No Linked Phone)';

  const mainLines: string[] = [
    '┏━━━━━━━━━━━━━━━━━━━━━━┓',
    `⚡ *${settings.botName}* ⚡`,
    `💠 *COMMAND MENU*`,
    '┗━━━━━━━━━━━━━━━━━━━━━━┛',
    `📌 *SELECT A CATEGORY TO CONTINUE.*`,
    '',
    ...categoryLines,
    '',
    '━━━━━━━━━━━━━━━━━━━━━━',
    `◇ *Total Commands:* ${enabledCommands.length}`,
    `◇ *Bot Status:* ${botStatusText}`,
    `◇ *Time (EAT):* ${eat.fullStr}`,
    `◇ *Requester:* ${requester}`,
    `◇ *Navigate:* Reply *1-16* or *${activePrefix}menu <category>*`,
    '━━━━━━━━━━━━━━━━━━━━━━',
    buildEliteDmFooter({
      botName: settings.botName,
      ownerName: settings.ownerName,
      secondaryAdminName: settings.secondaryAdminName,
      slogan: settings.slogan,
      variant: 'full',
    }),
  ];

  return {
    text: mainLines.join('\n'),
    menuView: {
      view: 'main',
      categories: categorySummaries,
      prefix: activePrefix,
    },
  };
}

export function generateMainMenu(input?: string | MenuOptions): string {
  return buildMenuResponse(input).text;
}

export function generateCategoryDirectory(): string {
  const settings = db.getSettings();
  const lines = [
    '┏━━━━━━━━━━━━━━━━━━━━━━┓',
    `◈ *${settings.botName} — 16 CATEGORIES (${commandRegistry.count} COMMANDS)*`,
    '┗━━━━━━━━━━━━━━━━━━━━━━┛',
    `Tip: Run ${settings.prefix}menu <category> or reply 1-16 after ${settings.prefix}menu to open a category.`,
    '',
  ];

  CATEGORY_ORDER.forEach((cat, idx) => {
    const cmds = commandRegistry
      .getByCategory(cat)
      .filter((c) => !db.isPluginDisabled(c.name));
    lines.push(
      `${String(idx + 1).padStart(2, '0')}. ${CATEGORY_ICONS[cat] || '✦'} *${CATEGORY_TITLES[cat]}* (${cmds.length})\n  ${CATEGORY_DESCRIPTIONS[cat]}`
    );
  });
  return lines.join('\n');
}
