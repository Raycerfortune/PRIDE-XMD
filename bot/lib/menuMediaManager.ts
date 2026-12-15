import fs from 'fs';
import path from 'path';
import type { MenuImageAsset } from '../types.js';
import { db } from './database.js';

const MENUS_DIR = path.resolve(process.cwd(), 'media', 'menus');
const ATTACHED_SEED_DIR = path.resolve(process.cwd(), 'public', 'assets', 'aistudio');
const SUPPORTED_EXTS = new Set(['.png', '.jpg', '.jpeg', '.webp']);

export function ensureMenuImages(): void {
  if (!fs.existsSync(MENUS_DIR)) {
    fs.mkdirSync(MENUS_DIR, { recursive: true });
  }

  // Remove any legacy synthesized pride_menu_*.png banners
  try {
    for (const file of fs.readdirSync(MENUS_DIR)) {
      if (/^pride_menu_\d+\.png$/i.test(file)) {
        fs.unlinkSync(path.resolve(MENUS_DIR, file));
      }
    }
  } catch {
    // Ignore cleanup errors
  }

  // Sync the 16 attached BWD-XMD V4 banners from public/assets/aistudio
  if (fs.existsSync(ATTACHED_SEED_DIR)) {
    try {
      const attachedFiles = fs
        .readdirSync(ATTACHED_SEED_DIR)
        .filter((f) => SUPPORTED_EXTS.has(path.extname(f).toLowerCase()))
        .sort();

      attachedFiles.forEach((file, idx) => {
        const ext = path.extname(file).toLowerCase();
        const num = String(idx + 1).padStart(2, '0');
        const targetName = `bwd_xmd_v4_${num}${ext}`;
        const targetPath = path.resolve(MENUS_DIR, targetName);
        if (!fs.existsSync(targetPath)) {
          fs.copyFileSync(path.resolve(ATTACHED_SEED_DIR, file), targetPath);
        }
      });
    } catch {
      // Ignore sync errors if source directory unavailable
    }
  }
}

class MenuMediaRotationManager {
  constructor() {
    ensureMenuImages();
  }

  listImages(): MenuImageAsset[] {
    ensureMenuImages();
    const assets: MenuImageAsset[] = [];
    try {
      const files = fs.readdirSync(MENUS_DIR).sort();
      for (const file of files) {
        const ext = path.extname(file).toLowerCase();
        if (!SUPPORTED_EXTS.has(ext)) continue;
        const isBuiltin = /^bwd_xmd_v4_\d+\.(png|jpe?g|webp)$/i.test(file);
        assets.push({
          id: `img_${file}`,
          title: file.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').toUpperCase(),
          filename: file,
          url: `/media/menus/${encodeURIComponent(file)}`,
          source: isBuiltin ? 'builtin' : 'custom',
        });
      }
    } catch {
      // Fallback safely if directory unreadable
    }
    return assets;
  }

  pickNextMenuImage(): MenuImageAsset | null {
    const pool = this.listImages();
    if (pool.length === 0) return null;

    const settings = db.getSettings();
    const lastId = settings.lastMenuImageId;
    const candidates = pool.length > 1 && lastId ? pool.filter((img) => img.id !== lastId) : pool;
    const chosen = candidates[Math.floor(Math.random() * candidates.length)] || pool[0];

    db.updateSettings({ lastMenuImageId: chosen.id });
    return chosen;
  }

  getImageFilePath(asset: MenuImageAsset): string | null {
    const safeName = path.basename(asset.filename);
    const resolved = path.resolve(MENUS_DIR, safeName);
    if (!resolved.startsWith(MENUS_DIR + path.sep)) return null;
    return fs.existsSync(resolved) ? resolved : null;
  }

  getImageBuffer(asset: MenuImageAsset): Buffer | null {
    const filePath = this.getImageFilePath(asset);
    if (!filePath) return null;
    return fs.readFileSync(filePath);
  }

  saveCustomMenuImage(buffer: Buffer, originalName: string): MenuImageAsset {
    ensureMenuImages();
    if (buffer.byteLength < 256 || buffer.byteLength > 8 * 1024 * 1024) {
      throw new Error('Menu banner upload must be between 256 bytes and 8 MB.');
    }
    const ext = path.extname(originalName).toLowerCase();
    if (!SUPPORTED_EXTS.has(ext)) {
      throw new Error('Supported banner image formats: .png, .jpg, .jpeg, .webp');
    }
    const base = originalName
      .replace(/\.[^.]+$/, '')
      .replace(/[^a-zA-Z0-9_-]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 48);
    const filename = `custom_${base || 'banner'}_${Date.now()}${ext}`;
    const target = path.resolve(MENUS_DIR, filename);
    if (!target.startsWith(MENUS_DIR + path.sep)) {
      throw new Error('Path confinement violation.');
    }
    fs.writeFileSync(target, buffer);
    return {
      id: `img_${filename}`,
      title: base.replace(/[_-]+/g, ' ') || 'Custom Banner',
      filename,
      url: `/media/menus/${encodeURIComponent(filename)}`,
      source: 'custom',
    };
  }

  deleteCustomMenuImage(filename: string): boolean {
    const safeName = path.basename(filename);
    if (/^bwd_xmd_v4_\d+\.(png|jpe?g|webp)$/i.test(safeName)) {
      throw new Error('Built-in BWD-XMD V4 banners cannot be deleted.');
    }
    const target = path.resolve(MENUS_DIR, safeName);
    if (!target.startsWith(MENUS_DIR + path.sep) || !fs.existsSync(target)) {
      return false;
    }
    fs.unlinkSync(target);
    return true;
  }
}

export const menuMediaManager = new MenuMediaRotationManager();
