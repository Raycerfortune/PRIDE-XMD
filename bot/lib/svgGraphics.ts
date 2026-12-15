import { PRIDE_COLORS } from '../config.js';
import { escapeXml } from './utilities.js';

export type GraphicStyle =
  | 'neon'
  | 'glow'
  | '3d'
  | 'cyberpunk'
  | 'glitch'
  | 'gradient'
  | 'matrix'
  | 'logo'
  | 'neonlogo'
  | 'gaminglogo'
  | 'cyberlogo'
  | 'minimalogo';

export function renderCyberSvg(text: string, style: GraphicStyle): string {
  const safeText = escapeXml((text || 'PRIDE AI').slice(0, 28));
  const width = 900;
  const height = 420;

  let accentA: string = PRIDE_COLORS.electricBlue;
  let accentB: string = PRIDE_COLORS.neonPurple;
  let subtitle = 'PRIDE AI DIGITAL STUDIO';

  if (style === 'cyberpunk' || style === 'glitch' || style === 'cyberlogo') {
    accentA = PRIDE_COLORS.cyberPink;
    accentB = PRIDE_COLORS.electricBlue;
    subtitle = 'CYBERNETIC NEON PROTOCOL';
  } else if (style === 'matrix') {
    accentA = PRIDE_COLORS.neonGreen;
    accentB = PRIDE_COLORS.electricBlue;
    subtitle = 'NEURAL MATRIX RENDER';
  } else if (style === 'gradient' || style === '3d') {
    accentA = PRIDE_COLORS.neonPurple;
    accentB = PRIDE_COLORS.cyberPink;
    subtitle = 'VOLUMETRIC CHROME EDITION';
  } else if (style === 'minimalogo') {
    accentA = PRIDE_COLORS.metallicSilver;
    accentB = PRIDE_COLORS.electricBlue;
    subtitle = 'MONOLITH SERIES';
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">
  <defs>
    <linearGradient id="bgGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#050510" />
      <stop offset="55%" stop-color="#080B20" />
      <stop offset="100%" stop-color="#050510" />
    </linearGradient>
    <linearGradient id="textGrad" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="${accentA}" />
      <stop offset="50%" stop-color="#FFFFFF" />
      <stop offset="100%" stop-color="${accentB}" />
    </linearGradient>
    <filter id="neonGlow" x="-20%" y="-20%" width="140%" height="140%">
      <feGaussianBlur stdDeviation="8" result="blur" />
      <feMerge>
        <feMergeNode in="blur" />
        <feMergeNode in="SourceGraphic" />
      </feMerge>
    </filter>
    <pattern id="grid" width="40" height="40" patternUnits="userSpaceOnUse">
      <path d="M 40 0 L 0 0 0 40" fill="none" stroke="${accentA}" stroke-opacity="0.08" stroke-width="1" />
    </pattern>
  </defs>

  <rect width="${width}" height="${height}" rx="20" fill="url(#bgGrad)" />
  <rect width="${width}" height="${height}" rx="20" fill="url(#grid)" />

  <rect x="24" y="24" width="${width - 48}" height="${height - 48}" rx="14" fill="none" stroke="${accentA}" stroke-opacity="0.35" stroke-width="1.5" />
  <path d="M 24 72 L 24 24 L 72 24" fill="none" stroke="${accentA}" stroke-width="3" />
  <path d="M ${width - 72} 24 L ${width - 24} 24 L ${width - 24} 72" fill="none" stroke="${accentB}" stroke-width="3" />
  <path d="M 24 ${height - 72} L 24 ${height - 24} L 72 ${height - 24}" fill="none" stroke="${accentB}" stroke-width="3" />
  <path d="M ${width - 72} ${height - 24} L ${width - 24} ${height - 24} L ${width - 24} ${height - 72}" fill="none" stroke="${accentA}" stroke-width="3" />

  ${
    style === '3d'
      ? `<text x="456" y="218" text-anchor="middle" font-family="Outfit, sans-serif" font-size="68" font-weight="800" fill="${accentB}" opacity="0.45">${safeText}</text>`
      : ''
  }
  ${
    style === 'glitch'
      ? `<text x="444" y="212" text-anchor="middle" font-family="Outfit, sans-serif" font-size="68" font-weight="800" fill="${PRIDE_COLORS.electricBlue}" opacity="0.65">${safeText}</text>
         <text x="456" y="216" text-anchor="middle" font-family="Outfit, sans-serif" font-size="68" font-weight="800" fill="${PRIDE_COLORS.cyberPink}" opacity="0.65">${safeText}</text>`
      : ''
  }

  <text x="450" y="214" text-anchor="middle" font-family="Outfit, sans-serif" font-size="68" font-weight="800" letter-spacing="3" fill="url(#textGrad)" filter="url(#neonGlow)">${safeText}</text>
  <text x="450" y="274" text-anchor="middle" font-family="JetBrains Mono, monospace" font-size="16" letter-spacing="6" fill="#C0C0C0" opacity="0.85">${subtitle}</text>
</svg>`;
}
