import fs from 'node:fs';
import path from 'node:path';
import { initializeCommands } from '../bot/commands/index.js';
import { CATEGORY_ORDER, EXPECTED_CATEGORY_COUNTS } from '../bot/config.js';
import { commandRegistry } from '../bot/lib/commandRegistry.js';
import { db } from '../bot/lib/database.js';

function ensureDir(dirPath: string): void {
  if (!fs.existsSync(dirPath)) {
    fs.mkdirSync(dirPath, { recursive: true });
    console.log(`[migrate] Created directory: ${path.relative(process.cwd(), dirPath)}`);
  }
}

async function runMigration(): Promise<void> {
  const cwd = process.cwd();
  const dirs = [
    path.resolve(cwd, 'database'),
    path.resolve(cwd, 'database/backups'),
    path.resolve(cwd, 'media'),
    path.resolve(cwd, 'media/menus'),
    path.resolve(cwd, 'media/audio'),
    path.resolve(cwd, process.env.WELCOME_MEDIA_DIR || 'media/welcome'),
    path.resolve(cwd, 'sessions'),
  ];
  dirs.forEach(ensureDir);

  // Trigger schema upgrade & initial seeds inside BotDatabase constructor
  const settings = db.getSettings();
  const admins = db.getBotAdmins();
  const cms = db.getCmsContent();

  // Verify DISMAS KE secondary admin is seeded
  const hasDismas = admins.some((a) => a.phone.endsWith('701171694'));
  if (!hasDismas) {
    db.addBotAdmin('254701171694', 'DISMAS KE', 'Co-Admin & Systems Partner');
    console.log('[migrate] Seeded secondary admin DISMAS KE (0701171694).');
  }

  // Re-save store cleanly after migration
  db.updateSettings({});

  // Verify 260 command registry integrity across 16 categories
  initializeCommands();
  const commands = commandRegistry.getAll();
  const expectedTotal = Object.values(EXPECTED_CATEGORY_COUNTS).reduce((a, b) => a + b, 0);

  if (commands.length < expectedTotal) {
    throw new Error(`Command registry integrity failure: expected >= ${expectedTotal}, got ${commands.length}`);
  }

  const health = db.getDatabaseHealth();
  console.log('[migrate] BWD-XMD Migration & Integrity Check Passed:');
  console.log(`  - Bot Identity      : ${settings.botName} (Owner: ${settings.ownerName})`);
  console.log(`  - Admins Seeded     : ${db.getBotAdmins().length} / ${settings.maxBotAdmins}`);
  console.log(`  - Categories        : ${CATEGORY_ORDER.length}`);
  console.log(`  - Registered Cmds   : ${commands.length}`);
  console.log(`  - CMS Items         : ${cms.services.length} services, ${cms.lessons.length} lessons, ${cms.projects.length} projects`);
  console.log(`  - Store Size        : ${health.storeBytes} bytes`);

  if (process.argv.includes('--snapshot')) {
    const snap = db.createBackup();
    console.log(`[migrate] Created pre-deploy snapshot: ${snap.filename} (${snap.bytes} bytes)`);
  }
}

runMigration().catch((err) => {
  console.error('[migrate] Migration failed:', err);
  process.exit(1);
});
