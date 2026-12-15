import { renderCyberSvg, type GraphicStyle } from '../lib/svgGraphics.js';
import type { BotCommand, CommandCategory, LegacyCommandCategory } from '../types.js';

function makeGraphicCommand(
  name: string,
  aliases: string[],
  category: CommandCategory | LegacyCommandCategory,
  style: GraphicStyle,
  description: string
): BotCommand {
  return {
    name,
    aliases,
    category,
    description,
    usage: `.${name} <text>`,
    execute(ctx) {
      const text = ctx.rawArgs || 'PRIDE AI';
      const svg = renderCyberSvg(text, style);
      const dataUrl = `data:image/svg+xml;base64,${Buffer.from(svg, 'utf8').toString('base64')}`;
      return {
        text: `◈ *${category} RENDER (${style.toUpperCase()})*\n▣ Text: ${text}`,
        imageSvg: svg,
        imageDataUrl: dataUrl,
      };
    },
  };
}

export const ephotoAndLogoCommands: BotCommand[] = [
  // EPHOTO360 MENU
  makeGraphicCommand('neon', ['neontext'], 'EPHOTO360', 'neon', 'Generate electric cyan & purple neon typography.'),
  makeGraphicCommand('glowtext', ['glow'], 'EPHOTO360', 'glow', 'Create luminous high-contrast glow text graphic.'),
  makeGraphicCommand('3dtext', ['text3d'], 'EPHOTO360', '3d', 'Render layered 3D volumetric cyberpunk typography.'),
  makeGraphicCommand('cyberpunk', ['cybertext'], 'EPHOTO360', 'cyberpunk', 'Render cyber pink and electric blue neon frame.'),
  makeGraphicCommand('glitch', ['glitchtext'], 'EPHOTO360', 'glitch', 'Generate RGB chromatic glitch typography banner.'),
  makeGraphicCommand('gradient', ['gradtext'], 'EPHOTO360', 'gradient', 'Generate violet-to-pink gradient display graphic.'),
  makeGraphicCommand('matrixtext', ['matrix'], 'EPHOTO360', 'matrix', 'Render neon green neural matrix graphic.'),

  // LOGO MENU
  makeGraphicCommand('logo', ['makelogo'], 'LOGO', 'logo', 'Design a sleek futuristic brand emblem.'),
  makeGraphicCommand('neonlogo', ['nlogo'], 'LOGO', 'neonlogo', 'Generate a glowing neon wordmark logo.'),
  makeGraphicCommand('gaminglogo', ['esportslogo'], 'LOGO', 'gaminglogo', 'Create an esports-ready cyberpunk crest.'),
  makeGraphicCommand('cyberlogo', ['clogo'], 'LOGO', 'cyberlogo', 'Generate a cyber-pink tech badge.'),
  makeGraphicCommand('minimalogo', ['mlogo'], 'LOGO', 'minimalogo', 'Design a metallic silver minimalist logo.'),
];
