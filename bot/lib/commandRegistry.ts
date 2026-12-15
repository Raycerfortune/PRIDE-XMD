import { CATEGORY_ORDER } from '../config.js';
import type { BotCommand, CommandCategory, CustomCommandRecord } from '../types.js';

class CommandRegistry {
  private commands = new Map<string, BotCommand>();
  private aliasMap = new Map<string, string>();
  private customNames = new Set<string>();

  register(command: BotCommand): void {
    const key = command.name.toLowerCase();
    if (this.commands.has(key)) {
      throw new Error(`Command conflict detected: .${key} is already registered.`);
    }
    this.commands.set(key, command);
    for (const alias of command.aliases) {
      const a = alias.toLowerCase();
      if (!this.commands.has(a) && !this.aliasMap.has(a)) {
        this.aliasMap.set(a, key);
      }
    }
  }

  registerMany(list: BotCommand[]): void {
    for (const cmd of list) {
      this.register(cmd);
    }
  }

  registerCustom(record: CustomCommandRecord): BotCommand {
    const key = record.name.toLowerCase().trim();
    if (!key || !/^[a-z0-9_-]{2,28}$/.test(key)) {
      throw new Error('Custom command name must be 2–28 lowercase alphanumeric characters.');
    }
    if (this.commands.has(key) && !this.customNames.has(key)) {
      throw new Error(`Cannot overwrite built-in command "${key}".`);
    }
    const built: BotCommand = {
      name: key,
      aliases: [],
      category: record.category,
      description: record.description || 'Custom admin command',
      usage: `.${key}`,
      adminOnly: Boolean(record.adminOnly),
      ownerOnly: Boolean(record.ownerOnly),
      execute(ctx) {
        const rendered = record.responseTemplate
          .replace(/\{\{user\}\}/gi, ctx.senderName)
          .replace(/\{\{args\}\}/gi, ctx.rawArgs || '')
          .replace(/\{\{prefix\}\}/gi, ctx.prefix);
        return { text: rendered };
      },
    };
    this.commands.set(key, built);
    this.customNames.add(key);
    return built;
  }

  unregisterCustom(name: string): boolean {
    const key = name.toLowerCase().trim();
    if (!this.customNames.has(key)) return false;
    this.customNames.delete(key);
    return this.commands.delete(key);
  }

  isCustom(name: string): boolean {
    return this.customNames.has(name.toLowerCase().trim());
  }

  find(inputName: string): BotCommand | undefined {
    const key = inputName.toLowerCase();
    if (this.commands.has(key)) return this.commands.get(key);
    const target = this.aliasMap.get(key);
    if (target) return this.commands.get(target);
    return undefined;
  }

  suggest(query: string, limit = 5): BotCommand[] {
    const clean = query.toLowerCase().replace(/^[.!]/, '');
    if (!clean) return [];
    const scored: Array<{ cmd: BotCommand; score: number }> = [];

    for (const cmd of this.commands.values()) {
      let score = 0;
      if (cmd.name === clean) score += 100;
      else if (cmd.name.startsWith(clean)) score += 60;
      else if (cmd.name.includes(clean)) score += 35;
      else if (cmd.aliases.some((a) => a.includes(clean))) score += 30;
      else if (cmd.description.toLowerCase().includes(clean)) score += 15;
      else if (clean.length >= 3 && cmd.name.slice(0, 3) === clean.slice(0, 3)) score += 12;

      if (score > 0) scored.push({ cmd, score });
    }

    return scored
      .sort((a, b) => b.score - a.score)
      .slice(0, limit)
      .map((s) => s.cmd);
  }

  getAll(): BotCommand[] {
    return Array.from(this.commands.values());
  }

  getByCategory(category: CommandCategory): BotCommand[] {
    return this.getAll().filter((c) => c.category === category);
  }

  getCategoriesSummary(): Array<{ category: CommandCategory; count: number; commands: string[] }> {
    return CATEGORY_ORDER.map((cat) => {
      const cmds = this.getByCategory(cat);
      return {
        category: cat,
        count: cmds.length,
        commands: cmds.map((c) => c.name),
      };
    });
  }

  get count(): number {
    return this.commands.size;
  }
}

export const commandRegistry = new CommandRegistry();
