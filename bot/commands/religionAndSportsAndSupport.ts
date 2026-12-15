import { fetchWithTimeout } from '../lib/utilities.js';
import type { BotCommand } from '../types.js';

const DUAS = [
  'Rabbana atina fid-dunya hasanatan wa fil-akhirati hasanatan wa qina adhaban-nar.',
  'Allahumma inni as-aluka ilman nafi-an, wa rizqan tayyiban, wa amalan mutaqabbalan.',
];

const HADITHS = [
  'The best among you are those who have the best manners and character. — Sahih al-Bukhari',
  'Make things easy for the people, and do not make them difficult. — Sahih al-Bukhari',
];

export const religionAndSportsAndSupportCommands: BotCommand[] = [
  // RELIGION MENU
  {
    name: 'bible',
    aliases: ['verse'],
    category: 'RELIGION',
    description: 'Fetch a Bible passage via Bible-API.',
    usage: '.bible <book chapter:verse>',
    async execute(ctx) {
      const ref = ctx.rawArgs || 'John 3:16';
      const res = await fetchWithTimeout(`https://bible-api.com/${encodeURIComponent(ref)}`);
      if (!res.ok) return { text: `Could not locate passage "${ref}". Example: .bible Psalm 23:1`, isError: true };
      const data = (await res.json()) as { reference: string; text: string; translation_name?: string };
      return {
        text: [`◈ *BIBLE VERSE — ${data.reference}*`, data.text.trim(), `◇ Translation: ${data.translation_name || 'WEB'}`].join('\n\n'),
      };
    },
  },
  {
    name: 'quran',
    aliases: ['surah', 'ayah'],
    category: 'RELIGION',
    description: 'Fetch a Quran ayah via AlQuran Cloud API.',
    usage: '.quran <surah:ayah>',
    async execute(ctx) {
      const ref = ctx.rawArgs || '1:1';
      const res = await fetchWithTimeout(`https://api.alquran.cloud/v1/ayah/${encodeURIComponent(ref)}/en.asad`);
      if (!res.ok) return { text: `Usage: ${ctx.prefix}quran <surah:ayah> (e.g. 2:255)`, isError: true };
      const json = (await res.json()) as { data?: { text: string; surah?: { englishName: string; number: number }; numberInSurah?: number } };
      if (!json.data) return { text: 'Ayah not found.', isError: true };
      return {
        text: [
          `◈ *QURAN — ${json.data.surah?.englishName || 'Surah'} (${json.data.surah?.number}:${json.data.numberInSurah})*`,
          json.data.text,
        ].join('\n\n'),
      };
    },
  },
  {
    name: 'prayertimes',
    aliases: ['salat', 'adhan'],
    category: 'RELIGION',
    description: 'Fetch daily Islamic prayer timings for any city via Aladhan.',
    usage: '.prayertimes <city> [country]',
    async execute(ctx) {
      const city = ctx.args[0] || 'London';
      const country = ctx.args[1] || 'UK';
      const res = await fetchWithTimeout(
        `https://api.aladhan.com/v1/timingsByCity?city=${encodeURIComponent(city)}&country=${encodeURIComponent(country)}&method=2`
      );
      if (!res.ok) throw new Error(`Aladhan returned ${res.status}`);
      const json = (await res.json()) as { data?: { timings: Record<string, string>; date?: { readable: string } } };
      const t = json.data?.timings;
      if (!t) return { text: `No prayer timings found for ${city}.`, isError: true };
      return {
        text: [
          `◈ *PRAYER TIMES — ${city.toUpperCase()}*`,
          `◇ Date: ${json.data?.date?.readable || 'Today'}`,
          `▣ Fajr: ${t.Fajr}`,
          `▣ Dhuhr: ${t.Dhuhr}`,
          `▣ Asr: ${t.Asr}`,
          `▣ Maghrib: ${t.Maghrib}`,
          `▣ Isha: ${t.Isha}`,
        ].join('\n'),
      };
    },
  },
  {
    name: 'hadith',
    aliases: ['hadis'],
    category: 'RELIGION',
    description: 'Read a verified daily Hadith narration.',
    usage: '.hadith',
    execute() {
      const item = HADITHS[Math.floor(Math.random() * HADITHS.length)];
      return { text: `◈ *HADITH*\n${item}` };
    },
  },
  {
    name: 'dua',
    aliases: ['prayer'],
    category: 'RELIGION',
    description: 'Receive a daily Dua transliteration.',
    usage: '.dua',
    execute() {
      const item = DUAS[Math.floor(Math.random() * DUAS.length)];
      return { text: `◈ *DAILY DUA*\n${item}` };
    },
  },

  // SPORTS MENU
  {
    name: 'football',
    aliases: ['soccer', 'epl'],
    category: 'SPORTS',
    description: 'Fetch live Premier League / football teams & info via TheSportsDB.',
    usage: '.football [team]',
    async execute(ctx) {
      const team = ctx.rawArgs || 'Arsenal';
      const res = await fetchWithTimeout(`https://www.thesportsdb.com/api/v1/json/3/searchteams.php?t=${encodeURIComponent(team)}`);
      if (!res.ok) throw new Error(`SportsDB HTTP ${res.status}`);
      const json = (await res.json()) as { teams?: Array<Record<string, string>> };
      const t = json.teams?.[0];
      if (!t) return { text: `No club found matching "${team}".`, isError: true };
      return {
        text: [
          `◈ *FOOTBALL CLUB DOSSIER*`,
          `▣ Club: ${t.strTeam}`,
          `◇ League: ${t.strLeague || 'N/A'}`,
          `◇ Stadium: ${t.strStadium || 'N/A'} (${t.intStadiumCapacity || 'N/A'})`,
          `◇ Founded: ${t.intFormedYear || 'N/A'}`,
        ].join('\n'),
        imageUrl: t.strBadge,
      };
    },
  },
  {
    name: 'standings',
    aliases: ['table', 'leaguetable'],
    category: 'SPORTS',
    description: 'View current Premier League standings via TheSportsDB.',
    usage: '.standings',
    async execute() {
      const res = await fetchWithTimeout('https://www.thesportsdb.com/api/v1/json/3/lookuptable.php?l=4328&s=2024-2025');
      if (!res.ok) throw new Error(`Standings HTTP ${res.status}`);
      const json = (await res.json()) as { table?: Array<Record<string, string>> };
      const rows = (json.table || []).slice(0, 10);
      if (rows.length === 0) return { text: 'Standings data temporarily unavailable.', isError: true };
      return {
        text: [
          '◈ *PREMIER LEAGUE TOP 10*',
          ...rows.map((r) => `${r.intRank}. ${r.strTeam} — ${r.intPoints} pts (${r.intPlayed} GP)`),
        ].join('\n'),
      };
    },
  },
  {
    name: 'scorers',
    aliases: ['topscorers'],
    category: 'SPORTS',
    description: 'Look up football player profile and stats.',
    usage: '.scorers <player_name>',
    async execute(ctx) {
      const q = ctx.rawArgs || 'Mbappe';
      const res = await fetchWithTimeout(`https://www.thesportsdb.com/api/v1/json/3/searchplayers.php?p=${encodeURIComponent(q)}`);
      if (!res.ok) throw new Error(`SportsDB HTTP ${res.status}`);
      const json = (await res.json()) as { player?: Array<Record<string, string>> };
      const p = json.player?.[0];
      if (!p) return { text: `Player "${q}" not found.`, isError: true };
      return {
        text: [
          `◈ *PLAYER PROFILE*`,
          `▣ Name: ${p.strPlayer}`,
          `◇ Team: ${p.strTeam || 'N/A'}`,
          `◇ Position: ${p.strPosition || 'N/A'}`,
          `◇ Nationality: ${p.strNationality || 'N/A'}`,
        ].join('\n'),
        imageUrl: p.strThumb,
      };
    },
  },
  {
    name: 'fixtures',
    aliases: ['matches', 'schedule'],
    category: 'SPORTS',
    description: 'Check recent & upcoming fixtures for a league.',
    usage: '.fixtures',
    async execute() {
      const res = await fetchWithTimeout('https://www.thesportsdb.com/api/v1/json/3/eventspastleague.php?id=4328');
      if (!res.ok) throw new Error(`Fixtures HTTP ${res.status}`);
      const json = (await res.json()) as { events?: Array<Record<string, string>> };
      const events = (json.events || []).slice(0, 6);
      if (events.length === 0) return { text: 'No recent fixtures returned.', isError: true };
      return {
        text: [
          '◈ *RECENT FOOTBALL RESULTS*',
          ...events.map((e) => `▣ ${e.strHomeTeam} ${e.intHomeScore ?? '-'} : ${e.intAwayScore ?? '-'} ${e.strAwayTeam} (${e.dateEvent})`),
        ].join('\n'),
      };
    },
  },
  {
    name: 'sportsnews',
    aliases: ['sport'],
    category: 'SPORTS',
    description: 'Get recent international sports highlights.',
    usage: '.sportsnews',
    async execute(ctx) {
      return religionAndSportsAndSupportCommands.find((c) => c.name === 'fixtures')!.execute(ctx);
    },
  },

  // SUPPORT MENU
  {
    name: 'support',
    aliases: ['helpdesk'],
    category: 'SUPPORT',
    description: 'View PRIDE AI support channels and documentation.',
    usage: '.support',
    execute() {
      return {
        text: [
          '◈ *PRIDE AI SUPPORT CENTER*',
          '▣ Submit feedback: .feedback <message>',
          '▣ Report an issue: .report <details>',
          '▣ Direct contact: .contact',
        ].join('\n'),
      };
    },
  },
  {
    name: 'feedback',
    aliases: ['suggest'],
    category: 'SUPPORT',
    description: 'Send feedback directly to the PRIDE AI console activity log.',
    usage: '.feedback <message>',
    execute(ctx) {
      if (!ctx.rawArgs) return { text: `Usage: ${ctx.prefix}feedback <your suggestion>`, isError: true };
      return {
        text: `◈ *FEEDBACK LOGGED*\nThank you, ${ctx.senderName}. Your feedback was recorded in PRIDE AI.`,
        metadata: { feedback: ctx.rawArgs },
      };
    },
  },
  {
    name: 'report',
    aliases: ['bug'],
    category: 'SUPPORT',
    description: 'Log a bug report for the bot administrator.',
    usage: '.report <issue>',
    execute(ctx) {
      if (!ctx.rawArgs) return { text: `Usage: ${ctx.prefix}report <issue description>`, isError: true };
      return {
        text: `◈ *BUG REPORT FILED*\nAdministrator notified: "${ctx.rawArgs}"`,
        metadata: { bugReport: ctx.rawArgs },
      };
    },
  },
  {
    name: 'donate',
    aliases: ['sponsor'],
    category: 'SUPPORT',
    description: 'View PRIDE AI project sponsorship details.',
    usage: '.donate',
    execute() {
      return {
        text: '◈ *SUPPORT PRIDE AI*\nThank you for supporting open modular WhatsApp automation!',
      };
    },
  },
  {
    name: 'contact',
    aliases: ['admincontact'],
    category: 'SUPPORT',
    description: 'View administrator contact details.',
    usage: '.contact',
    execute(ctx) {
      return {
        text: `◈ *ADMINISTRATOR CONTACT*\nUse ${ctx.prefix}owner or message through the PRIDE AI Control Console.`,
      };
    },
  },
];
