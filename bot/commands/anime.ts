import { fetchWithTimeout } from '../lib/utilities.js';
import type { BotCommand } from '../types.js';

const ANIME_QUOTES = [
  { quote: 'Hard work is worthless for those that don’t believe in themselves.', character: 'Naruto Uzumaki', anime: 'Naruto' },
  { quote: 'Power comes in response to a need, not a desire.', character: 'Goku', anime: 'Dragon Ball Z' },
  { quote: 'If you don’t take risks, you can’t create a future.', character: 'Monkey D. Luffy', anime: 'One Piece' },
  { quote: 'Whatever you lose, you’ll find it again. But what you throw away you’ll never get back.', character: 'Kenshin Himura', anime: 'Rurouni Kenshin' },
  { quote: 'A lesson without pain is meaningless.', character: 'Edward Elric', anime: 'Fullmetal Alchemist: Brotherhood' },
];

export const animeCommands: BotCommand[] = [
  {
    name: 'anime',
    aliases: ['animesearch', 'mal'],
    category: 'ANIME',
    description: 'Look up anime details, score, episodes, and synopsis via MyAnimeList.',
    usage: '.anime <title>',
    async execute(ctx) {
      const q = ctx.rawArgs;
      if (!q) return { text: `Usage: ${ctx.prefix}anime <title>\nExample: ${ctx.prefix}anime Cyberpunk Edgerunners`, isError: true };
      const res = await fetchWithTimeout(`https://api.jikan.moe/v4/anime?q=${encodeURIComponent(q)}&limit=1`);
      if (!res.ok) throw new Error(`Jikan API returned ${res.status}`);
      const json = (await res.json()) as { data?: Array<Record<string, any>> };
      const item = json.data?.[0];
      if (!item) return { text: `No anime found matching "${q}".`, isError: true };

      return {
        text: [
          `◈ *ANIME DOSSIER*`,
          `▣ Title: ${item.title}`,
          `◇ Japanese: ${item.title_japanese || 'N/A'}`,
          `◇ Type: ${item.type || 'TV'} · Episodes: ${item.episodes ?? 'Ongoing'}`,
          `◇ Score: ${item.score ?? 'N/A'} / 10 · Rank: #${item.rank ?? 'N/A'}`,
          `◇ Status: ${item.status || 'N/A'}`,
          '',
          (item.synopsis || 'No synopsis available.').slice(0, 480),
        ].join('\n'),
        imageUrl: item.images?.jpg?.large_image_url,
      };
    },
  },
  {
    name: 'character',
    aliases: ['animechar', 'char'],
    category: 'ANIME',
    description: 'Search anime character profile and biography.',
    usage: '.character <name>',
    async execute(ctx) {
      const q = ctx.rawArgs;
      if (!q) return { text: `Usage: ${ctx.prefix}character <name>`, isError: true };
      const res = await fetchWithTimeout(`https://api.jikan.moe/v4/characters?q=${encodeURIComponent(q)}&limit=1`);
      if (!res.ok) throw new Error(`Jikan API returned ${res.status}`);
      const json = (await res.json()) as { data?: Array<Record<string, any>> };
      const char = json.data?.[0];
      if (!char) return { text: `No character found matching "${q}".`, isError: true };
      return {
        text: [
          `◈ *CHARACTER PROFILE*`,
          `▣ Name: ${char.name}`,
          `◇ Kanji: ${char.name_kanji || 'N/A'}`,
          `◇ Favorites: ${char.favorites ?? 0}`,
          '',
          (char.about || 'No biography available.').slice(0, 450),
        ].join('\n'),
        imageUrl: char.images?.jpg?.image_url,
      };
    },
  },
  {
    name: 'manga',
    aliases: ['mangasearch'],
    category: 'ANIME',
    description: 'Search manga details, chapters, and score.',
    usage: '.manga <title>',
    async execute(ctx) {
      const q = ctx.rawArgs;
      if (!q) return { text: `Usage: ${ctx.prefix}manga <title>`, isError: true };
      const res = await fetchWithTimeout(`https://api.jikan.moe/v4/manga?q=${encodeURIComponent(q)}&limit=1`);
      if (!res.ok) throw new Error(`Jikan API returned ${res.status}`);
      const json = (await res.json()) as { data?: Array<Record<string, any>> };
      const item = json.data?.[0];
      if (!item) return { text: `No manga found matching "${q}".`, isError: true };
      return {
        text: [
          `◈ *MANGA ARCHIVE*`,
          `▣ Title: ${item.title}`,
          `◇ Chapters: ${item.chapters ?? 'Ongoing'} · Volumes: ${item.volumes ?? 'N/A'}`,
          `◇ Score: ${item.score ?? 'N/A'} / 10`,
          `◇ Status: ${item.status || 'N/A'}`,
          '',
          (item.synopsis || 'No synopsis available.').slice(0, 450),
        ].join('\n'),
        imageUrl: item.images?.jpg?.large_image_url,
      };
    },
  },
  {
    name: 'waifu',
    aliases: ['animeimg'],
    category: 'ANIME',
    description: 'Fetch a clean SFW anime artwork image.',
    usage: '.waifu',
    async execute() {
      const res = await fetchWithTimeout('https://api.waifu.pics/sfw/waifu');
      if (!res.ok) throw new Error(`Waifu API returned ${res.status}`);
      const json = (await res.json()) as { url?: string };
      return {
        text: '◈ *PRIDE AI ANIME ARTWORK*',
        imageUrl: json.url,
      };
    },
  },
  {
    name: 'neko',
    aliases: ['animeneko'],
    category: 'ANIME',
    description: 'Fetch a clean SFW neko anime illustration.',
    usage: '.neko',
    async execute() {
      const res = await fetchWithTimeout('https://api.waifu.pics/sfw/neko');
      if (!res.ok) throw new Error(`Waifu API returned ${res.status}`);
      const json = (await res.json()) as { url?: string };
      return {
        text: '◈ *PRIDE AI NEKO ILLUSTRATION*',
        imageUrl: json.url,
      };
    },
  },
  {
    name: 'quoteanime',
    aliases: ['animequote'],
    category: 'ANIME',
    description: 'Get a memorable anime quote.',
    usage: '.quoteanime',
    execute() {
      const pick = ANIME_QUOTES[Math.floor(Math.random() * ANIME_QUOTES.length)];
      return {
        text: [`◈ *ANIME QUOTE*`, `"${pick.quote}"`, `— ${pick.character} (${pick.anime})`].join('\n'),
      };
    },
  },
];
