import { fetchWithTimeout } from '../lib/utilities.js';
import type { BotCommand } from '../types.js';

export const financeCommands: BotCommand[] = [
  {
    name: 'crypto',
    aliases: ['coin', 'cryptoprice'],
    category: 'FINANCE',
    description: 'Fetch live cryptocurrency market price via CoinGecko.',
    usage: '.crypto <coin_id>',
    async execute(ctx) {
      const coin = (ctx.args[0] || 'bitcoin').toLowerCase();
      const res = await fetchWithTimeout(
        `https://api.coingecko.com/api/v3/simple/price?ids=${encodeURIComponent(coin)}&vs_currencies=usd,eur&include_24hr_change=true`
      );
      if (!res.ok) throw new Error(`CoinGecko HTTP ${res.status}`);
      const json = (await res.json()) as Record<string, { usd?: number; eur?: number; usd_24h_change?: number }>;
      const info = json[coin];
      if (!info || info.usd === undefined) {
        return { text: `Coin "${coin}" not found on CoinGecko. Try: bitcoin, ethereum, solana, dogecoin.`, isError: true };
      }
      const change = info.usd_24h_change ?? 0;
      return {
        text: [
          `◈ *CRYPTO MARKET FEED — ${coin.toUpperCase()}*`,
          `▣ USD: $${info.usd.toLocaleString()}`,
          `◇ EUR: €${(info.eur ?? 0).toLocaleString()}`,
          `◇ 24h Change: ${change >= 0 ? '+' : ''}${change.toFixed(2)}%`,
        ].join('\n'),
      };
    },
  },
  {
    name: 'btc',
    aliases: ['bitcoin'],
    category: 'FINANCE',
    description: 'Live Bitcoin (BTC) market price.',
    usage: '.btc',
    async execute(ctx) {
      const cmd = financeCommands[0];
      return cmd.execute({ ...ctx, args: ['bitcoin'], rawArgs: 'bitcoin' });
    },
  },
  {
    name: 'eth',
    aliases: ['ethereum'],
    category: 'FINANCE',
    description: 'Live Ethereum (ETH) market price.',
    usage: '.eth',
    async execute(ctx) {
      const cmd = financeCommands[0];
      return cmd.execute({ ...ctx, args: ['ethereum'], rawArgs: 'ethereum' });
    },
  },
  {
    name: 'forex',
    aliases: ['fx', 'rates'],
    category: 'FINANCE',
    description: 'Live foreign exchange rates via Frankfurter ECB feed.',
    usage: '.forex <base_currency>',
    async execute(ctx) {
      const base = (ctx.args[0] || 'USD').toUpperCase();
      const res = await fetchWithTimeout(`https://api.frankfurter.app/latest?from=${encodeURIComponent(base)}`);
      if (!res.ok) return { text: `Invalid currency code "${base}" or feed unavailable.`, isError: true };
      const data = (await res.json()) as { base: string; date: string; rates: Record<string, number> };
      const majors = ['EUR', 'GBP', 'JPY', 'CAD', 'AUD', 'CHF'].filter((c) => data.rates[c] !== undefined);
      return {
        text: [
          `◈ *FOREX RATES (BASE: ${data.base})*`,
          `◇ Date: ${data.date}`,
          ...majors.map((c) => `▣ ${c}: ${data.rates[c]}`),
        ].join('\n'),
      };
    },
  },
  {
    name: 'convert',
    aliases: ['fxconvert'],
    category: 'FINANCE',
    description: 'Convert currency amounts using live ECB exchange rates.',
    usage: '.convert <amount> <from> <to>',
    async execute(ctx) {
      const amount = Number(ctx.args[0]);
      const from = (ctx.args[1] || '').toUpperCase();
      const to = (ctx.args[2] || '').toUpperCase();
      if (!Number.isFinite(amount) || amount <= 0 || !from || !to) {
        return { text: `Usage: ${ctx.prefix}convert <amount> <FROM> <TO>\nExample: ${ctx.prefix}convert 100 USD EUR`, isError: true };
      }
      const res = await fetchWithTimeout(
        `https://api.frankfurter.app/latest?amount=${amount}&from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`
      );
      if (!res.ok) return { text: `Conversion failed. Verify ISO currency codes (${from} -> ${to}).`, isError: true };
      const data = (await res.json()) as { rates: Record<string, number> };
      return {
        text: `◈ *CURRENCY CONVERSION*\n▣ ${amount} ${from} = *${data.rates[to]} ${to}*`,
      };
    },
  },
  {
    name: 'stocks',
    aliases: ['stock', 'indices', 'equity'],
    category: 'FINANCE',
    description: 'Get AI-assisted market briefing and ticker guidance.',
    usage: '.stocks <ticker>',
    async execute(ctx) {
      const ticker = (ctx.args[0] || 'NVDA').toUpperCase();
      return {
        text: [
          `◈ *MARKET LOOKUP — ${ticker}*`,
          `▣ Ticker Symbol: ${ticker}`,
          `◇ Reference Chart: https://finance.yahoo.com/quote/${encodeURIComponent(ticker)}`,
        ].join('\n'),
      };
    },
  },
];
