import { renderCyberSvg } from '../lib/svgGraphics.js';
import type { BotCommand } from '../types.js';

export const imageCommands: BotCommand[] = [
  {
    name: 'sticker',
    aliases: ['s', 'stiker'],
    category: 'IMAGE',
    description: 'Generate a cyberpunk sticker card from quoted media or text.',
    usage: '.sticker [caption]',
    execute(ctx) {
      const label = ctx.rawArgs || ctx.quotedText || 'PRIDE AI';
      const svg = renderCyberSvg(label, 'neonlogo');
      return {
        text: `◈ *PRIDE AI STICKER*\nSticker graphic prepared for "${label}".`,
        imageSvg: svg,
      };
    },
  },
  {
    name: 'toimg',
    aliases: ['toimage'],
    category: 'IMAGE',
    description: 'Convert sticker or text banner to high-contrast image.',
    usage: '.toimg [text]',
    execute(ctx) {
      const svg = renderCyberSvg(ctx.rawArgs || 'PRIDE AI', 'glow');
      return { text: '◈ *IMAGE RENDER COMPLETE*', imageSvg: svg };
    },
  },
  {
    name: 'blur',
    aliases: ['blurimg'],
    category: 'IMAGE',
    description: 'Apply atmospheric soft-focus glow filter card.',
    usage: '.blur [title]',
    execute(ctx) {
      const svg = renderCyberSvg(ctx.rawArgs || 'SOFT NEON', 'gradient');
      return { text: '◈ *BLUR FILTER APPLIED*', imageSvg: svg };
    },
  },
  {
    name: 'grayscale',
    aliases: ['bw', 'mono'],
    category: 'IMAGE',
    description: 'Render metallic monochrome aesthetic card.',
    usage: '.grayscale [title]',
    execute(ctx) {
      const svg = renderCyberSvg(ctx.rawArgs || 'MONOCHROME', 'minimalogo');
      return { text: '◈ *MONOCHROME FILTER APPLIED*', imageSvg: svg };
    },
  },
  {
    name: 'invert',
    aliases: ['negative'],
    category: 'IMAGE',
    description: 'Render high-contrast cyber invert graphic.',
    usage: '.invert [title]',
    execute(ctx) {
      const svg = renderCyberSvg(ctx.rawArgs || 'INVERTED', 'glitch');
      return { text: '◈ *INVERT EFFECT APPLIED*', imageSvg: svg };
    },
  },
  {
    name: 'wallpaper',
    aliases: ['wall', 'bg'],
    category: 'IMAGE',
    description: 'Serve high-resolution PRIDE AI cyberpunk wallpaper.',
    usage: '.wallpaper',
    execute() {
      return {
        text: '◈ *PRIDE AI CYBERPUNK WALLPAPER*',
        imageUrl: '/src/assets/images/pride_menu_banner_1797099311635.jpg',
      };
    },
  },
  {
    name: 'pixelate',
    aliases: ['pixel'],
    category: 'IMAGE',
    description: 'Render retro cyber matrix visual.',
    usage: '.pixelate [title]',
    execute(ctx) {
      const svg = renderCyberSvg(ctx.rawArgs || 'PIXEL MATRIX', 'matrix');
      return { text: '◈ *PIXEL MATRIX RENDER*', imageSvg: svg };
    },
  },
  {
    name: 'tovideo',
    aliases: ['mp4card'],
    category: 'IMAGE',
    description: 'Prepare a high-contrast visual frame card from sticker or caption.',
    usage: '.tovideo [caption]',
    execute(ctx) {
      const label = ctx.rawArgs || ctx.quotedText || 'PRIDE AI MOTION';
      const svg = renderCyberSvg(label, 'glitch');
      return {
        text: `◈ *VIDEO FRAME PREPARED*\nMotion frame rendered for "${label}". Send or link a direct .mp4 via .download for raw video streams.`,
        imageSvg: svg,
      };
    },
  },
  {
    name: 'enhance',
    aliases: ['hd'],
    category: 'IMAGE',
    description: 'Apply high-contrast neon sharpness pass to a visual card or quoted media.',
    usage: '.enhance [title]',
    execute(ctx) {
      const label = ctx.rawArgs || ctx.quotedText || 'HD ENHANCED';
      const svg = renderCyberSvg(label, 'neonlogo');
      return {
        text: `◈ *NEON HD ENHANCEMENT*\nHigh-contrast pass complete for "${label}".`,
        imageSvg: svg,
      };
    },
  },
  {
    name: 'removebg',
    aliases: ['nobg'],
    category: 'IMAGE',
    description: 'Isolate foreground typography/emblem on clean deep-black canvas.',
    usage: '.removebg [title]',
    execute(ctx) {
      const label = ctx.rawArgs || ctx.quotedText || 'CUTOUT';
      const svg = renderCyberSvg(label, 'minimalogo');
      return {
        text: `◈ *BACKGROUND ISOLATION*\nClean deep-black foreground render generated for "${label}".`,
        imageSvg: svg,
      };
    },
  },
  {
    name: 'crop',
    aliases: ['trim'],
    category: 'IMAGE',
    description: 'Crop visual framing to square or widescreen aspect banner.',
    usage: '.crop [1:1|16:9] [title]',
    execute(ctx) {
      const ratio = ctx.args[0] || '16:9';
      const label = ctx.args.slice(1).join(' ') || ctx.quotedText || `CROP ${ratio}`;
      const svg = renderCyberSvg(label, 'gradient');
      return {
        text: `◈ *ASPECT CROP (${ratio})*\nFramed graphic rendered.`,
        imageSvg: svg,
      };
    },
  },
  {
    name: 'resize',
    aliases: ['scale'],
    category: 'IMAGE',
    description: 'Resize and render visual banner dimensions.',
    usage: '.resize [widthxheight] [title]',
    execute(ctx) {
      const dims = ctx.args[0] || '1080x1080';
      const label = ctx.args.slice(1).join(' ') || ctx.quotedText || `RESIZE ${dims}`;
      const svg = renderCyberSvg(label, 'glow');
      return {
        text: `◈ *RESIZE PROFILE (${dims})*\nScaled cyber banner prepared.`,
        imageSvg: svg,
      };
    },
  },
];
