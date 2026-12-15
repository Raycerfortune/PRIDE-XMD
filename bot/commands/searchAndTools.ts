import crypto from 'crypto';
import QRCode from 'qrcode';
import { generateAiResponse } from '../lib/aiProvider.js';
import { fetchWithTimeout } from '../lib/utilities.js';
import type { BotCommand } from '../types.js';

function safeEvaluateMath(expr: string): number {
  const cleaned = expr.replace(/\s+/g, '');
  if (!/^[0-9+\-*/().%^]+$/.test(cleaned)) {
    throw new Error('Only numbers and +, -, *, /, %, ^, parentheses are allowed.');
  }
  const jsExpr = cleaned.replace(/\^/g, '**');
  const fn = new Function(`"use strict"; return (${jsExpr});`);
  const result = fn();
  if (typeof result !== 'number' || !Number.isFinite(result)) {
    throw new Error('Result is not a finite number.');
  }
  return result;
}

export const searchAndToolsCommands: BotCommand[] = [
  // SEARCH MENU
  {
    name: 'google',
    aliases: ['search', 'web'],
    category: 'SEARCH',
    description: 'AI-synthesized web knowledge lookup.',
    usage: '.google <query>',
    async execute(ctx) {
      if (!ctx.rawArgs) return { text: `Usage: ${ctx.prefix}google <search query>`, isError: true };
      const res = await generateAiResponse({
        prompt: `Provide a concise, factual summary answering this search query: ${ctx.rawArgs}`,
        fast: true,
      });
      return { text: `◈ *SEARCH RESULT*\n\n${res.text}` };
    },
  },
  {
    name: 'wiki',
    aliases: ['wikipedia'],
    category: 'SEARCH',
    description: 'Fetch encyclopedia summary directly from Wikipedia.',
    usage: '.wiki <topic>',
    async execute(ctx) {
      const topic = ctx.rawArgs;
      if (!topic) return { text: `Usage: ${ctx.prefix}wiki <topic>`, isError: true };
      const res = await fetchWithTimeout(
        `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(topic.replace(/\s+/g, '_'))}`
      );
      if (!res.ok) return { text: `No Wikipedia article found for "${topic}".`, isError: true };
      const data = (await res.json()) as { title: string; extract: string; content_urls?: { desktop?: { page?: string } }; thumbnail?: { source?: string } };
      return {
        text: [
          `◈ *WIKIPEDIA — ${data.title}*`,
          data.extract,
          data.content_urls?.desktop?.page ? `◇ Source: ${data.content_urls.desktop.page}` : '',
        ]
          .filter(Boolean)
          .join('\n\n'),
        imageUrl: data.thumbnail?.source,
      };
    },
  },
  {
    name: 'weather',
    aliases: ['forecast', 'temp'],
    category: 'SEARCH',
    description: 'Fetch live current weather for any city via Open-Meteo.',
    usage: '.weather <city>',
    async execute(ctx) {
      const city = ctx.rawArgs;
      if (!city) return { text: `Usage: ${ctx.prefix}weather <city name>`, isError: true };
      const geoRes = await fetchWithTimeout(
        `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1`
      );
      if (!geoRes.ok) throw new Error('Geocoding API error');
      const geo = (await geoRes.json()) as { results?: Array<{ name: string; country: string; latitude: number; longitude: number }> };
      const loc = geo.results?.[0];
      if (!loc) return { text: `City "${city}" not found.`, isError: true };
      const wxRes = await fetchWithTimeout(
        `https://api.open-meteo.com/v1/forecast?latitude=${loc.latitude}&longitude=${loc.longitude}&current=temperature_2m,relative_humidity_2m,wind_speed_10m`
      );
      const wx = (await wxRes.json()) as {
        current?: { temperature_2m: number; relative_humidity_2m: number; wind_speed_10m: number };
      };
      return {
        text: [
          `◈ *LIVE WEATHER — ${loc.name}, ${loc.country}*`,
          `▣ Temperature: ${wx.current?.temperature_2m}°C`,
          `◇ Humidity: ${wx.current?.relative_humidity_2m}%`,
          `◇ Wind Speed: ${wx.current?.wind_speed_10m} km/h`,
        ].join('\n'),
      };
    },
  },
  {
    name: 'imdb',
    aliases: ['movie', 'film'],
    category: 'SEARCH',
    description: 'Look up movie or series information.',
    usage: '.imdb <title>',
    async execute(ctx) {
      if (!ctx.rawArgs) return { text: `Usage: ${ctx.prefix}imdb <movie or series title>`, isError: true };
      const res = await fetchWithTimeout(
        `https://itunes.apple.com/search?term=${encodeURIComponent(ctx.rawArgs)}&entity=movie&limit=1`
      );
      if (!res.ok) throw new Error('Movie catalog unavailable');
      const data = (await res.json()) as { results?: Array<Record<string, any>> };
      const m = data.results?.[0];
      if (!m) return { text: `No film found matching "${ctx.rawArgs}".`, isError: true };
      return {
        text: [
          `◈ *FILM DOSSIER — ${m.trackName}*`,
          `◇ Director: ${m.artistName}`,
          `◇ Genre: ${m.primaryGenreName}`,
          `◇ Released: ${(m.releaseDate || '').slice(0, 10)}`,
          '',
          (m.longDescription || m.shortDescription || '').slice(0, 380),
        ].join('\n'),
        imageUrl: m.artworkUrl100?.replace('100x100', '600x600'),
      };
    },
  },
  {
    name: 'npm',
    aliases: ['npmjs'],
    category: 'SEARCH',
    description: 'Inspect an NPM package directly from registry.npmjs.org.',
    usage: '.npm <package_name>',
    async execute(ctx) {
      const pkg = ctx.args[0];
      if (!pkg) return { text: `Usage: ${ctx.prefix}npm <package>`, isError: true };
      const res = await fetchWithTimeout(`https://registry.npmjs.org/${encodeURIComponent(pkg)}/latest`);
      if (!res.ok) return { text: `Package "${pkg}" not found on NPM.`, isError: true };
      const data = (await res.json()) as { name: string; version: string; description?: string; license?: string };
      return {
        text: [
          `◈ *NPM REGISTRY — ${data.name}*`,
          `▣ Latest: v${data.version}`,
          `◇ License: ${data.license || 'N/A'}`,
          `◇ Description: ${data.description || 'N/A'}`,
        ].join('\n'),
      };
    },
  },
  {
    name: 'github',
    aliases: ['gh', 'ghuser'],
    category: 'SEARCH',
    description: 'Fetch GitHub profile or repository info via GitHub API.',
    usage: '.github <username or owner/repo>',
    async execute(ctx) {
      const target = ctx.args[0];
      if (!target) return { text: `Usage: ${ctx.prefix}github <username or owner/repo>`, isError: true };
      const url = target.includes('/')
        ? `https://api.github.com/repos/${target}`
        : `https://api.github.com/users/${encodeURIComponent(target)}`;
      const res = await fetchWithTimeout(url, 8000, { headers: { 'User-Agent': 'PRIDE-AI-Bot' } });
      if (!res.ok) return { text: `GitHub target "${target}" not found.`, isError: true };
      const d = (await res.json()) as Record<string, any>;
      if (target.includes('/')) {
        return {
          text: [
            `◈ *GITHUB REPO — ${d.full_name}*`,
            `▣ Stars: ${d.stargazers_count} · Forks: ${d.forks_count}`,
            `◇ Language: ${d.language || 'N/A'}`,
            `◇ Description: ${d.description || 'None'}`,
            `◇ URL: ${d.html_url}`,
          ].join('\n'),
        };
      }
      return {
        text: [
          `◈ *GITHUB PROFILE — ${d.login}*`,
          `▣ Name: ${d.name || d.login}`,
          `◇ Public Repos: ${d.public_repos} · Followers: ${d.followers}`,
          `◇ Bio: ${d.bio || 'None'}`,
          `◇ URL: ${d.html_url}`,
        ].join('\n'),
        imageUrl: d.avatar_url,
      };
    },
  },
  {
    name: 'dictionary',
    aliases: ['define', 'dict'],
    category: 'SEARCH',
    description: 'Look up English word definitions and phonetics.',
    usage: '.dictionary <word>',
    async execute(ctx) {
      const word = ctx.args[0];
      if (!word) return { text: `Usage: ${ctx.prefix}dictionary <word>`, isError: true };
      const res = await fetchWithTimeout(`https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(word)}`);
      if (!res.ok) return { text: `Definition not found for "${word}".`, isError: true };
      const json = (await res.json()) as Array<{
        word: string;
        phonetic?: string;
        meanings?: Array<{ partOfSpeech: string; definitions: Array<{ definition: string }> }>;
      }>;
      const entry = json[0];
      const meaning = entry?.meanings?.[0];
      return {
        text: [
          `◈ *DICTIONARY — ${entry.word}* ${entry.phonetic || ''}`,
          `◇ Part of Speech: ${meaning?.partOfSpeech || 'N/A'}`,
          `▣ Definition: ${meaning?.definitions?.[0]?.definition || 'N/A'}`,
        ].join('\n'),
      };
    },
  },
  {
    name: 'book',
    aliases: ['openlibrary', 'isbn'],
    category: 'SEARCH',
    description: 'Search book metadata via OpenLibrary.',
    usage: '.book <title>',
    async execute(ctx) {
      if (!ctx.rawArgs) return { text: `Usage: ${ctx.prefix}book <title>`, isError: true };
      const res = await fetchWithTimeout(`https://openlibrary.org/search.json?q=${encodeURIComponent(ctx.rawArgs)}&limit=1`);
      if (!res.ok) throw new Error('OpenLibrary error');
      const json = (await res.json()) as { docs?: Array<{ title: string; author_name?: string[]; first_publish_year?: number }> };
      const b = json.docs?.[0];
      if (!b) return { text: `No book found matching "${ctx.rawArgs}".`, isError: true };
      return {
        text: [
          `◈ *BOOK CATALOG — ${b.title}*`,
          `◇ Author: ${b.author_name?.join(', ') || 'Unknown'}`,
          `◇ First Published: ${b.first_publish_year || 'N/A'}`,
        ].join('\n'),
      };
    },
  },

  // TOOLS MENU
  {
    name: 'calc',
    aliases: ['calculate'],
    category: 'TOOLS',
    description: 'Evaluate arithmetic expressions safely.',
    usage: '.calc <expression>',
    execute(ctx) {
      if (!ctx.rawArgs) return { text: `Usage: ${ctx.prefix}calc (25 * 4) + 12`, isError: true };
      try {
        const result = safeEvaluateMath(ctx.rawArgs);
        return { text: `◈ *CALCULATOR*\n${ctx.rawArgs} = *${result}*` };
      } catch (err) {
        return { text: err instanceof Error ? err.message : 'Invalid math expression.', isError: true };
      }
    },
  },
  {
    name: 'qr',
    aliases: ['qrcode'],
    category: 'TOOLS',
    description: 'Generate a high-contrast QR code image for any text/URL or inspect pairing QR guidance.',
    usage: '.qr <text or url | pair>',
    async execute(ctx) {
      const payload = ctx.rawArgs;
      if (!payload) return { text: `Usage: ${ctx.prefix}qr <text or URL | pair>`, isError: true };
      if (payload.trim().toLowerCase() === 'pair') {
        const pairTip = `BUSH BOT V3 uses secure 8-character WhatsApp pairing codes via ${ctx.prefix}pair <countrycode_number> for zero-camera multi-device linking.`;
        const dataUrl = await QRCode.toDataURL(`https://web.whatsapp.com`, {
          width: 512,
          margin: 2,
          color: { dark: '#00E5FF', light: '#050510' },
        });
        return {
          text: `◈ *WHATSAPP PAIRING QR / CODE GUIDE*\n${pairTip}\n\nOpen WhatsApp > Linked Devices > Link with phone number instead after running ${ctx.prefix}pair <number>.`,
          imageDataUrl: dataUrl,
        };
      }
      const dataUrl = await QRCode.toDataURL(payload, {
        width: 512,
        margin: 2,
        color: { dark: '#00E5FF', light: '#050510' },
      });
      return {
        text: `◈ *QR CODE GENERATED*\n▣ Payload: ${payload}`,
        imageDataUrl: dataUrl,
      };
    },
  },
  {
    name: 'base64',
    aliases: ['b64'],
    category: 'TOOLS',
    description: 'Encode text into Base64.',
    usage: '.base64 <text>',
    execute(ctx) {
      if (!ctx.rawArgs) return { text: `Usage: ${ctx.prefix}base64 <text>`, isError: true };
      return { text: `◈ *BASE64 ENCODED*\n${Buffer.from(ctx.rawArgs, 'utf8').toString('base64')}` };
    },
  },
  {
    name: 'encode',
    aliases: ['urlencode'],
    category: 'TOOLS',
    description: 'URL-encode text cleanly.',
    usage: '.encode <text>',
    execute(ctx) {
      if (!ctx.rawArgs) return { text: `Usage: ${ctx.prefix}encode <text>`, isError: true };
      return { text: `◈ *URL ENCODED*\n${encodeURIComponent(ctx.rawArgs)}` };
    },
  },
  {
    name: 'decode',
    aliases: ['urldecode', 'b64decode'],
    category: 'TOOLS',
    description: 'Decode Base64 or URL-encoded text.',
    usage: '.decode <encoded_text>',
    execute(ctx) {
      if (!ctx.rawArgs) return { text: `Usage: ${ctx.prefix}decode <text>`, isError: true };
      const b64 = Buffer.from(ctx.rawArgs, 'base64').toString('utf8');
      let url = ctx.rawArgs;
      try {
        url = decodeURIComponent(ctx.rawArgs);
      } catch {
        // ignore invalid URI
      }
      return { text: `◈ *DECODED OUTPUT*\n◇ URL Decode: ${url}\n◇ Base64 Decode: ${b64}` };
    },
  },
  {
    name: 'hash',
    aliases: ['sha256'],
    category: 'TOOLS',
    description: 'Compute SHA-256 and MD5 cryptographic digests.',
    usage: '.hash <text>',
    execute(ctx) {
      if (!ctx.rawArgs) return { text: `Usage: ${ctx.prefix}hash <text>`, isError: true };
      const sha256 = crypto.createHash('sha256').update(ctx.rawArgs).digest('hex');
      const md5 = crypto.createHash('md5').update(ctx.rawArgs).digest('hex');
      return { text: `◈ *CRYPTOGRAPHIC DIGEST*\n◇ SHA-256: ${sha256}\n◇ MD5: ${md5}` };
    },
  },
  {
    name: 'shorturl',
    aliases: ['shorten'],
    category: 'TOOLS',
    description: 'Shorten a valid HTTPS URL using TinyURL API.',
    usage: '.shorturl <https_url>',
    async execute(ctx) {
      const url = ctx.args[0];
      if (!url || !/^https?:\/\//i.test(url)) {
        return { text: `Usage: ${ctx.prefix}shorturl <https://example.com>`, isError: true };
      }
      const res = await fetchWithTimeout(`https://tinyurl.com/api-create.php?url=${encodeURIComponent(url)}`);
      if (!res.ok) return { text: 'URL shortener unavailable.', isError: true };
      const short = (await res.text()).trim();
      return { text: `◈ *SHORTENED URL*\n▣ ${short}` };
    },
  },
  {
    name: 'password',
    aliases: ['genpass', 'passgen'],
    category: 'TOOLS',
    description: 'Generate a cryptographically strong random password.',
    usage: '.password [length]',
    execute(ctx) {
      const len = Math.min(48, Math.max(8, Number(ctx.args[0]) || 16));
      const charset = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%^&*';
      const bytes = crypto.randomBytes(len);
      const pw = Array.from(bytes, (b) => charset[b % charset.length]).join('');
      return { text: `◈ *GENERATED PASSWORD (${len} chars)*\n${pw}` };
    },
  },
  {
    name: 'uuid',
    aliases: ['guid'],
    category: 'TOOLS',
    description: 'Generate a standard v4 UUID.',
    usage: '.uuid',
    execute() {
      return { text: `◈ *UUID v4*\n${crypto.randomUUID()}` };
    },
  },
  {
    name: 'json',
    aliases: ['formatjson', 'prettyjson'],
    category: 'TOOLS',
    description: 'Validate and pretty-print JSON payloads.',
    usage: '.json <json_string>',
    execute(ctx) {
      const input = ctx.rawArgs || ctx.quotedText;
      if (!input) return { text: `Usage: ${ctx.prefix}json {"hello":"world"}`, isError: true };
      try {
        const parsed = JSON.parse(input);
        return { text: `◈ *VALID JSON*\n\`\`\`json\n${JSON.stringify(parsed, null, 2)}\n\`\`\`` };
      } catch (err) {
        return { text: `Invalid JSON: ${err instanceof Error ? err.message : 'Syntax error'}`, isError: true };
      }
    },
  },
];
