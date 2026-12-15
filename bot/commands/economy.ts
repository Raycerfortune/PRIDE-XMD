import { db } from '../lib/database.js';
import type { BotCommand } from '../types.js';

const SHOP_ITEMS = [
  { id: 'pickaxe', name: 'Quantum Pickaxe', price: 750, desc: 'Boosts .mine yields by 35%.' },
  { id: 'rod', name: 'Cyber Fishing Rod', price: 600, desc: 'Boosts .fish rare catch odds.' },
  { id: 'shield', name: 'Firewall Shield', price: 1200, desc: 'Protects wallet against .rob attempts.' },
  { id: 'vip', name: 'PRIDE VIP Core', price: 5000, desc: 'Prestigious collector badge in .balance.' },
];

export const economyCommands: BotCommand[] = [
  {
    name: 'balance',
    aliases: ['bal', 'wallet'],
    category: 'ECONOMY',
    description: 'Check your PRIDE Credits wallet, bank, level, and gear.',
    usage: '.balance',
    execute(ctx) {
      const acc = db.getEconomyAccount(ctx.sender, ctx.senderName);
      return {
        text: [
          '◈ *PRIDE ECONOMY VAULT*',
          `▣ Account: ${acc.name}`,
          `◇ Wallet: ${acc.wallet.toLocaleString()} PC`,
          `◇ Bank: ${acc.bank.toLocaleString()} PC`,
          `◇ Net Worth: ${(acc.wallet + acc.bank).toLocaleString()} PC`,
          `◇ Level: ${acc.level} (${acc.xp} XP)`,
          `◇ Inventory: ${acc.inventory.length > 0 ? acc.inventory.join(', ') : 'Empty'}`,
        ].join('\n'),
      };
    },
  },
  {
    name: 'daily',
    aliases: ['claim'],
    category: 'ECONOMY',
    description: 'Claim your daily 500 PRIDE Credits reward.',
    usage: '.daily',
    execute(ctx) {
      const acc = db.getEconomyAccount(ctx.sender, ctx.senderName);
      const now = Date.now();
      const cooldown = 24 * 60 * 60 * 1000;
      if (now - acc.lastDaily < cooldown) {
        const hrs = Math.ceil((cooldown - (now - acc.lastDaily)) / 3600000);
        return { text: `Daily reward already claimed. Come back in ~${hrs}h.` };
      }
      acc.wallet += 500;
      acc.xp += 25;
      acc.level = Math.floor(acc.xp / 100) + 1;
      acc.lastDaily = now;
      db.saveEconomyAccount(acc);
      return { text: `◈ *DAILY CREDIT CLAIMED*\n+500 PC added to wallet. New balance: ${acc.wallet.toLocaleString()} PC.` };
    },
  },
  {
    name: 'work',
    aliases: ['job'],
    category: 'ECONOMY',
    description: 'Complete a cyber-ops contract to earn PRIDE Credits.',
    usage: '.work',
    execute(ctx) {
      const acc = db.getEconomyAccount(ctx.sender, ctx.senderName);
      const now = Date.now();
      if (now - acc.lastWork < 60000) {
        const sec = Math.ceil((60000 - (now - acc.lastWork)) / 1000);
        return { text: `Cooldown active. Wait ${sec}s before taking another contract.` };
      }
      const reward = 120 + Math.floor(Math.random() * 180);
      acc.wallet += reward;
      acc.xp += 15;
      acc.level = Math.floor(acc.xp / 100) + 1;
      acc.lastWork = now;
      db.saveEconomyAccount(acc);
      return { text: `◈ *CONTRACT COMPLETE*\nEarned *${reward} PC*. Wallet: ${acc.wallet.toLocaleString()} PC.` };
    },
  },
  {
    name: 'mine',
    aliases: ['mining'],
    category: 'ECONOMY',
    description: 'Mine neon crystals for PRIDE Credits.',
    usage: '.mine',
    execute(ctx) {
      const acc = db.getEconomyAccount(ctx.sender, ctx.senderName);
      const now = Date.now();
      if (now - acc.lastMine < 45000) {
        const sec = Math.ceil((45000 - (now - acc.lastMine)) / 1000);
        return { text: `Mining rig recharging. Wait ${sec}s.` };
      }
      const hasPickaxe = acc.inventory.includes('pickaxe');
      const base = 80 + Math.floor(Math.random() * 160);
      const reward = hasPickaxe ? Math.round(base * 1.35) : base;
      acc.wallet += reward;
      acc.xp += 12;
      acc.lastMine = now;
      db.saveEconomyAccount(acc);
      return {
        text: `◈ *MINING RIG OUTPUT*\nExtracted Neon Shards worth *${reward} PC*${hasPickaxe ? ' (Quantum Pickaxe +35%)' : ''}.`,
      };
    },
  },
  {
    name: 'fish',
    aliases: ['fishing'],
    category: 'ECONOMY',
    description: 'Cast a cyber line for rare digital catches.',
    usage: '.fish',
    execute(ctx) {
      const acc = db.getEconomyAccount(ctx.sender, ctx.senderName);
      const now = Date.now();
      if (now - acc.lastFish < 45000) {
        const sec = Math.ceil((45000 - (now - acc.lastFish)) / 1000);
        return { text: `Wait ${sec}s before casting again.` };
      }
      const hasRod = acc.inventory.includes('rod');
      const catches = [
        { name: 'Chrome Koi', val: 95 },
        { name: 'Electric Eel', val: 145 },
        { name: 'Holo Marlin', val: 260 },
      ];
      const pick = catches[Math.floor(Math.random() * catches.length)];
      const reward = hasRod ? Math.round(pick.val * 1.25) : pick.val;
      acc.wallet += reward;
      acc.lastFish = now;
      db.saveEconomyAccount(acc);
      return { text: `◈ *CYBER CATCH*\nCaught a *${pick.name}* worth *${reward} PC*.` };
    },
  },
  {
    name: 'bank',
    aliases: ['vault'],
    category: 'ECONOMY',
    description: 'View your secured bank vault balance.',
    usage: '.bank',
    execute(ctx) {
      const acc = db.getEconomyAccount(ctx.sender, ctx.senderName);
      return {
        text: `◈ *BANK VAULT*\n◇ Secured Bank: ${acc.bank.toLocaleString()} PC\n◇ Wallet: ${acc.wallet.toLocaleString()} PC`,
      };
    },
  },
  {
    name: 'deposit',
    aliases: ['dep'],
    category: 'ECONOMY',
    description: 'Deposit wallet credits into your bank vault.',
    usage: '.deposit <amount|all>',
    execute(ctx) {
      const acc = db.getEconomyAccount(ctx.sender, ctx.senderName);
      const raw = (ctx.args[0] || '').toLowerCase();
      const amount = raw === 'all' ? acc.wallet : Math.floor(Number(raw));
      if (!Number.isFinite(amount) || amount <= 0 || amount > acc.wallet) {
        return { text: `Invalid amount. Wallet available: ${acc.wallet} PC.`, isError: true };
      }
      acc.wallet -= amount;
      acc.bank += amount;
      db.saveEconomyAccount(acc);
      return { text: `Deposited *${amount.toLocaleString()} PC* into Bank. Bank: ${acc.bank.toLocaleString()} PC.` };
    },
  },
  {
    name: 'withdraw',
    aliases: ['with'],
    category: 'ECONOMY',
    description: 'Withdraw credits from your bank vault.',
    usage: '.withdraw <amount|all>',
    execute(ctx) {
      const acc = db.getEconomyAccount(ctx.sender, ctx.senderName);
      const raw = (ctx.args[0] || '').toLowerCase();
      const amount = raw === 'all' ? acc.bank : Math.floor(Number(raw));
      if (!Number.isFinite(amount) || amount <= 0 || amount > acc.bank) {
        return { text: `Invalid amount. Bank available: ${acc.bank} PC.`, isError: true };
      }
      acc.bank -= amount;
      acc.wallet += amount;
      db.saveEconomyAccount(acc);
      return { text: `Withdrew *${amount.toLocaleString()} PC* to Wallet. Wallet: ${acc.wallet.toLocaleString()} PC.` };
    },
  },
  {
    name: 'transfer',
    aliases: ['pay', 'send'],
    category: 'ECONOMY',
    description: 'Transfer PRIDE Credits to another user ID.',
    usage: '.transfer <userId> <amount>',
    execute(ctx) {
      const targetId = ctx.args[0];
      const amount = Math.floor(Number(ctx.args[1]));
      if (!targetId || !Number.isFinite(amount) || amount <= 0) {
        return { text: `Usage: ${ctx.prefix}transfer <user_id_or_number> <amount>`, isError: true };
      }
      const sender = db.getEconomyAccount(ctx.sender, ctx.senderName);
      if (sender.wallet < amount) {
        return { text: `Insufficient wallet balance (${sender.wallet} PC).`, isError: true };
      }
      const recipient = db.getEconomyAccount(targetId, targetId);
      sender.wallet -= amount;
      recipient.wallet += amount;
      db.saveEconomyAccount(sender);
      db.saveEconomyAccount(recipient);
      return { text: `Transferred *${amount.toLocaleString()} PC* to ${targetId}.` };
    },
  },
  {
    name: 'shop',
    aliases: ['store', 'market'],
    category: 'ECONOMY',
    description: 'Browse PRIDE AI economy upgrades and items.',
    usage: '.shop',
    execute() {
      const lines = [
        '◈ *PRIDE CYBER MARKET*',
        ...SHOP_ITEMS.map((i) => `✦ *${i.id}* — ${i.name} (${i.price} PC)\n  ${i.desc}`),
        '',
        'Buy with: .buy <item_id>',
      ];
      return { text: lines.join('\n') };
    },
  },
  {
    name: 'buy',
    aliases: ['purchase'],
    category: 'ECONOMY',
    description: 'Purchase an upgrade from the cyber shop.',
    usage: '.buy <item_id>',
    execute(ctx) {
      const itemId = (ctx.args[0] || '').toLowerCase();
      const item = SHOP_ITEMS.find((i) => i.id === itemId);
      if (!item) return { text: `Item not found. Check .shop for valid IDs.`, isError: true };
      const acc = db.getEconomyAccount(ctx.sender, ctx.senderName);
      if (acc.inventory.includes(item.id)) {
        return { text: `You already own ${item.name}.` };
      }
      if (acc.wallet < item.price) {
        return { text: `Insufficient funds. Need ${item.price} PC, wallet has ${acc.wallet} PC.`, isError: true };
      }
      acc.wallet -= item.price;
      acc.inventory.push(item.id);
      db.saveEconomyAccount(acc);
      return { text: `Purchased *${item.name}* for ${item.price} PC.` };
    },
  },
  {
    name: 'rob',
    aliases: ['heist'],
    category: 'ECONOMY',
    description: 'Attempt a cyber heist on another user wallet.',
    usage: '.rob <target_user>',
    execute(ctx) {
      const targetId = ctx.args[0];
      if (!targetId) return { text: `Usage: ${ctx.prefix}rob <target_user>`, isError: true };
      const thief = db.getEconomyAccount(ctx.sender, ctx.senderName);
      const target = db.getEconomyAccount(targetId, targetId);
      if (target.inventory.includes('shield')) {
        const fine = Math.min(thief.wallet, 150);
        thief.wallet -= fine;
        db.saveEconomyAccount(thief);
        return { text: `Heist blocked by target's Firewall Shield! Lost ${fine} PC.` };
      }
      if (target.wallet < 100) {
        return { text: `Target wallet is too low to rob.` };
      }
      const stolen = Math.min(target.wallet, 50 + Math.floor(Math.random() * 120));
      target.wallet -= stolen;
      thief.wallet += stolen;
      db.saveEconomyAccount(target);
      db.saveEconomyAccount(thief);
      return { text: `Cyber heist succeeded! Extracted *${stolen} PC* from ${targetId}.` };
    },
  },
  {
    name: 'leaderboard',
    aliases: ['lb', 'rich'],
    category: 'ECONOMY',
    description: 'View top PRIDE Credit holders.',
    usage: '.leaderboard',
    execute() {
      const accounts = db
        .getAllEconomyAccounts()
        .sort((a, b) => b.wallet + b.bank - (a.wallet + a.bank))
        .slice(0, 10);
      if (accounts.length === 0) {
        return { text: 'No economy accounts recorded yet. Run .daily to initialize yours!' };
      }
      const lines = [
        '◈ *PRIDE ECONOMY LEADERBOARD*',
        ...accounts.map(
          (a, i) => `${i + 1}. ${a.name} — ${(a.wallet + a.bank).toLocaleString()} PC (Lv.${a.level})`
        ),
      ];
      return { text: lines.join('\n') };
    },
  },
];
