import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { initializeCommands } from '../bot/commands/index.js';
import { CATEGORY_ORDER, EXPECTED_CATEGORY_COUNTS } from '../bot/config.js';
import { executeCommandText } from '../bot/handlers/commandHandler.js';
import { antiDeleteService } from '../bot/lib/antiDeleteService.js';
import { audioManager } from '../bot/lib/audioManager.js';
import { commandRegistry } from '../bot/lib/commandRegistry.js';
import { db } from '../bot/lib/database.js';
import { isSafePublicHttpUrl } from '../bot/lib/mediaDownloader.js';
import { menuMediaManager } from '../bot/lib/menuMediaManager.js';
import { generateGoogleFlowVeoVideo, getOrRenderMenuMotionVideo } from '../bot/lib/menuMotionEngine.js';
import { menuStateManager } from '../bot/lib/menuStateManager.js';
import { sessionManager } from '../bot/lib/sessionManager.js';
import {
  DOWNLOAD_SOURCES,
  MIN_MATCH_CONFIDENCE,
  computeMatchConfidence,
  verifyMagicBytes,
} from '../bot/lib/smartDownloadEngine.js';
import { updateNotifier } from '../bot/lib/updateNotifier.js';
import {
  buildEliteDmFooter,
  formatEatDateTime,
  isSamePhoneNumber,
  withEliteDmFooter,
} from '../bot/lib/utilities.js';
import { welcomeAudioEngine } from '../bot/lib/welcomeAudioEngine.js';
import { welcomeService } from '../bot/lib/welcomeService.js';
import { hashPasscode, issueDashboardToken } from '../bot/security/dashboardAuth.js';
import { createBwdXmdApp } from '../server.js';

interface TestResult {
  name: string;
  passed: boolean;
  detail?: string;
}

const results: TestResult[] = [];

async function runTest(name: string, fn: () => Promise<void> | void): Promise<void> {
  try {
    await fn();
    results.push({ name, passed: true });
    console.log(`PASS  ${name}`);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    results.push({ name, passed: false, detail: msg });
    console.error(`FAIL  ${name}: ${msg}`);
  }
}

async function main(): Promise<void> {
  console.log('=== BWD-XMD AUTOMATED QA & SECURITY TEST SUITE ===\n');

  // Snapshot database/store.json before running destructive/auth QA tests so we never lock out the real user
  const storePath = path.resolve(process.cwd(), 'database', 'store.json');
  const rawStoreSnapshot = fs.existsSync(storePath) ? fs.readFileSync(storePath, 'utf-8') : null;
  const initialAntiDeleteState = db.getSettings().antiDeleteEnabled;

  // 1. Registry & 260-Command / 16-Category Integrity
  await runTest('1. 260 unique commands across 16 exact categories', () => {
    initializeCommands();
    const all = commandRegistry.getAll();
    const uniqueNames = new Set(all.map((c) => c.name));
    assert.equal(CATEGORY_ORDER.length, 16, 'Expected 16 categories');
    assert.equal(all.length, 260, `Expected 260 commands, got ${all.length}`);
    assert.equal(uniqueNames.size, 260, 'Expected zero duplicate command names');

    for (const cat of CATEGORY_ORDER) {
      const actual = all.filter((c) => c.category === cat).length;
      const expected = EXPECTED_CATEGORY_COUNTS[cat];
      assert.equal(actual, expected, `Category ${cat} mismatch: expected ${expected}, got ${actual}`);
    }
  });

  // 2. Prefix "." & "!" + Main Menu 16-category-only isolation + Drill-down + State + Media Rotation
  await runTest('2. Dual prefixes (. and !), 16-category-only main menu, drill-down, & rotating attached media', async () => {
    const builtinTracks = audioManager.listAvailableTracks().filter((t) => t.source === 'builtin');
    assert.equal(builtinTracks.length, 8, `Expected strictly 8 built-in attached audio tracks, got ${builtinTracks.length}`);
    assert.ok(
      builtinTracks.every((t) => /^bwd_xmd_audio_0[1-8]\.mp3$/i.test(t.filename)),
      'All built-in menu audio tracks must be attached MP3 files'
    );

    const resDot = await executeCommandText({
      rawText: '.menu',
      sender: '254768832979',
      senderName: 'GEORGE BUSH',
      chatJid: '254768832979@s.whatsapp.net',
      isOwner: true,
      isAdmin: true,
      isGroup: false,
      source: 'console',
    });
    assert.ok(resDot, 'Expected .menu response');
    assert.match(resDot.text, /BWD-XMD/);
    assert.match(resDot.text, /SELECT A CATEGORY TO CONTINUE\./);
    assert.match(resDot.text, /01\. 🧠 \*AI & INTELLIGENCE\* \(20\)/);
    assert.match(resDot.text, /16\. 💻 \*SYSTEM\* \(10\)/);
    assert.match(resDot.text, /Total Commands:\* 260/);
    assert.match(resDot.text, /INNOVATE • LEARN • BUILD • DEPLOY\./);
    assert.match(resDot.text, /EAT/);
    assert.match(resDot.text, /GEORGE BUSH/);
    // Critical: Main menu must NEVER dump individual commands underneath categories
    assert.equal(resDot.text.includes('.ytmp3'), false, 'Main menu must not list individual commands like .ytmp3');
    assert.equal(resDot.text.includes('.sticker'), false, 'Main menu must not list individual commands like .sticker');
    assert.equal(resDot.text.includes('.ping'), false, 'Main menu must not list individual commands like .ping');
    assert.equal(resDot.menuView?.view, 'main', 'Main menu must emit structured main menuView');
    assert.equal(resDot.menuView?.categories.length, 16, 'Main menu must contain 16 category buttons');
    assert.ok(resDot.imageUrl && resDot.imageUrl.includes('bwd_xmd_v4_'), 'Expected attached BWD-XMD V4 menu banner');
    assert.ok(resDot.audioTrack && /^bwd_xmd_audio_0[1-8]\.mp3$/i.test(resDot.audioTrack.filename), 'Expected attached MP3 audio on .menu');

    const resBang = await executeCommandText({
      rawText: '!menu',
      sender: '254701171694',
      senderName: 'DISMAS KE',
      chatJid: '254701171694@s.whatsapp.net',
      isOwner: false,
      isAdmin: true,
      isGroup: false,
      source: 'console',
    });
    assert.ok(resBang, 'Expected !menu response');
    assert.match(resBang.text, /DISMAS KE/);
    assert.equal(resBang.menuView?.view, 'main');
    assert.ok(resBang.imageUrl && resBang.imageUrl.includes('bwd_xmd_v4_'), 'Expected attached BWD-XMD V4 menu banner');
    assert.ok(resBang.audioTrack && /^bwd_xmd_audio_0[1-8]\.mp3$/i.test(resBang.audioTrack.filename), 'Expected attached MP3 audio on !menu');

    if (resDot.imageUrl && resBang.imageUrl) {
      assert.notEqual(resDot.imageUrl, resBang.imageUrl, 'Consecutive menu banner should not repeat');
    }
    if (resDot.audioTrack && resBang.audioTrack) {
      assert.notEqual(resDot.audioTrack.id, resBang.audioTrack.id, 'Consecutive menu audio should not repeat');
    }

    // Drill-down via numeric index (.menu 2 -> DOWNLOADS)
    const resCatNum = await executeCommandText({
      rawText: '.menu 2',
      sender: '254768832979',
      senderName: 'GEORGE BUSH',
      chatJid: '254768832979@s.whatsapp.net',
      isOwner: true,
      isAdmin: true,
      isGroup: false,
      source: 'console',
    });
    assert.ok(resCatNum, 'Expected .menu 2 response');
    assert.equal(resCatNum.menuView?.view, 'category');
    assert.equal(resCatNum.menuView?.activeCategory, 'DOWNLOADS');
    assert.match(resCatNum.text, /DOWNLOADS/);
    assert.match(resCatNum.text, /TOTAL: 25 COMMANDS/);
    assert.match(resCatNum.text, /\.ytmp3/);
    assert.equal(resCatNum.text.includes('.ping'), false, 'DOWNLOADS drill-down must not include SYSTEM commands');
    assert.match(resCatNum.text, /Type a command to use it/);

    // State manager should track category & transition cleanly back to main on .menu 0
    const stateCat = menuStateManager.getState('254768832979@s.whatsapp.net', '254768832979');
    assert.equal(stateCat.state?.view, 'category');
    assert.equal(stateCat.state?.activeCategory, 'DOWNLOADS');

    const resBack = await executeCommandText({
      rawText: '.menu 0',
      sender: '254768832979',
      senderName: 'GEORGE BUSH',
      chatJid: '254768832979@s.whatsapp.net',
      isOwner: true,
      isAdmin: true,
      isGroup: false,
      source: 'console',
    });
    assert.equal(resBack?.menuView?.view, 'main');
    const stateMain = menuStateManager.getState('254768832979@s.whatsapp.net', '254768832979');
    assert.equal(stateMain.state?.view, 'main');

    // Invalid category returns graceful error
    const resInvalid = await executeCommandText({
      rawText: '.menu nonexistent_cat',
      sender: '254768832979',
      senderName: 'GEORGE BUSH',
      chatJid: '254768832979@s.whatsapp.net',
      isOwner: true,
      isAdmin: true,
      isGroup: false,
      source: 'console',
    });
    assert.equal(resInvalid?.isError, true, 'Invalid category filter must return isError=true');

    // Non-privileged anti-menu-spam rate limiting triggers after 6 rapid calls (ensure public non-maintenance mode during check)
    const prevSettings = db.getSettings();
    const prevMode = prevSettings.mode;
    const prevMaint = prevSettings.maintenanceMode;
    db.updateSettings({ mode: 'public', maintenanceMode: false });
    let limitedHit = false;
    try {
      for (let i = 0; i < 8; i++) {
        const spamRes = await executeCommandText({
          rawText: '.menu',
          sender: '254799887766',
          senderName: 'Spam Tester',
          chatJid: '254799887766@s.whatsapp.net',
          isOwner: false,
          isAdmin: false,
          isGroup: false,
          source: 'console',
        });
        if (spamRes?.isError && /rate limit/i.test(spamRes.text)) {
          limitedHit = true;
          break;
        }
      }
    } finally {
      db.updateSettings({ mode: prevMode, maintenanceMode: prevMaint });
    }
    assert.equal(limitedHit, true, 'Expected anti-menu-spam rate limiter for rapid public .menu bursts');

    const resList = await executeCommandText({
      rawText: '.list 1',
      sender: '254768832979',
      senderName: 'GEORGE BUSH',
      chatJid: '254768832979@s.whatsapp.net',
      isOwner: true,
      isAdmin: true,
      isGroup: false,
      source: 'console',
    });
    assert.ok(resList, 'Expected .list response');
    assert.equal(resList.text.includes('Show BWD-XMD'), false, 'Command list must not contain explanation text');
  });

  // 3. Phone normalization, EAT formatter & SSRF URL validator
  await runTest('3. Phone matching, EAT formatter, and SSRF protection', () => {
    assert.equal(isSamePhoneNumber('0768832979', '254768832979'), true);
    assert.equal(isSamePhoneNumber('0701171694', '+254701171694'), true);
    assert.equal(isSamePhoneNumber('0701171694', '254768832979'), false);

    const eat = formatEatDateTime();
    assert.ok(eat.dateStr && eat.timeStr);
    assert.match(eat.fullStr, /EAT/);

    assert.equal(isSafePublicHttpUrl('http://127.0.0.1:3000/api/health'), false);
    assert.equal(isSafePublicHttpUrl('http://169.254.169.254/latest/meta-data'), false);
    assert.equal(isSafePublicHttpUrl('http://localhost/admin'), false);
    assert.equal(isSafePublicHttpUrl('http://10.0.0.12/internal'), false);
    assert.equal(isSafePublicHttpUrl('https://example.com/audio.mp3'), true);
  });

  // 4. Welcome Service & Honest Audio Engine / Delivery Safety Gates
  await runTest('4. Welcome copy, audio script, TTS missing-key check & duplicate/unauthorized delivery guards', async () => {
    const preview = welcomeService.getPreview();
    assert.match(preview.messageText, /🚀 WELCOME TO BWD-XMD BOT!/);
    assert.match(preview.messageText, /GEORGE BUSH/);
    assert.match(preview.messageText, /DISMAS KE/);
    assert.match(preview.audioScript, /WELCOME TO BWD-XMD BOT, MADE BY BUSH AND DISMAS/i);

    // Unauthorized test delivery phone must be refused
    const unauthTest = await welcomeService.sendTestWelcome('254799000111', null);
    assert.equal(unauthTest.ok, false);
    assert.match(unauthTest.error || '', /authorized/i);

    // Authorized test delivery with no active WhatsApp socket must fail honestly
    const disconnectedTest = await welcomeService.sendTestWelcome('254768832979', null);
    assert.equal(disconnectedTest.ok, false);
    assert.match(disconnectedTest.error || '', /No active WhatsApp socket/i);

    // Duplicate retry against an already-'sent' record must be blocked
    db.saveWelcomeDelivery({
      id: 'wlc_qa_sent',
      phone: '254700112233',
      jid: '254700112233@s.whatsapp.net',
      status: 'sent',
      attempts: 1,
      textSent: true,
      audioAttached: false,
      deliveredAt: Date.now(),
      lastAttemptAt: Date.now(),
      lastError: null,
    });
    const dupRetry = await welcomeService.retryFailedDelivery('254700112233', null);
    assert.equal(dupRetry.ok, false);
    assert.match(dupRetry.error || '', /already delivered/i);
    db.deleteWelcomeDelivery('254700112233');

    const key = process.env.GEMINI_API_KEY;
    if (!key || key === 'MY_GEMINI_API_KEY') {
      const gen = await welcomeAudioEngine.generateWelcomeAudio();
      assert.equal(gen.ok, false, 'Must honestly fail TTS generation without valid GEMINI_API_KEY');
      assert.equal(gen.config.audioStatus, 'missing_api_key');
    }
  });

  // 5. Privacy-Conscious Anti-Delete AES-256-GCM Encryption & Audit Trail
  await runTest('5. Anti-Delete AES-256-GCM encryption at rest, decryption, and audit log', () => {
    db.updateSettings({ antiDeleteEnabled: true, antiDeleteEncryptAtRest: true });
    const msgId = `qa_msg_${Date.now()}`;
    const secretBody = 'QA confidential deleted payload 9942';

    antiDeleteService.captureIncomingMessage({
      messageId: msgId,
      sessionPhone: '254768832979',
      chatJid: '254700000001@s.whatsapp.net',
      sender: '254700000001',
      senderName: 'QA Sender',
      mediaType: 'text',
      text: secretBody,
    });

    const rawRecords = db.getAntiDeleteRecords();
    const rawRec = rawRecords.find((r) => r.messageId === msgId);
    assert.ok(rawRec, 'Expected captured record in store');
    assert.equal(rawRec.encrypted, true, 'Record must be marked encrypted');
    assert.notEqual(rawRec.ciphertext, secretBody, 'Ciphertext must not store plaintext');

    antiDeleteService.markMessageDeleted(msgId, '254700000001');
    const decrypted = antiDeleteService.getDecryptedRecordsForAdmin('QA_ADMIN', 'admin', true);
    const match = decrypted.find((r) => r.messageId === msgId);
    assert.ok(match, 'Expected deleted record in decrypted admin view');
    assert.equal(match.content, secretBody, 'Decrypted content must match original text');
    assert.ok(match.deletedAt, 'Deleted timestamp must be populated');

    const audit = db.getAuditLogs(10);
    assert.ok(
      audit.some((a) => a.action === 'ANTIDELETE_ACCESSED' && a.actor === 'QA_ADMIN'),
      'Expected ANTIDELETE_ACCESSED audit entry'
    );

    antiDeleteService.disableAndPurge('GEORGE BUSH', 'owner');
    db.updateSettings({ antiDeleteEnabled: initialAntiDeleteState });
  });

  // 6. Live Express HTTP API + Single Permanent Owner + Approval Gate + RBAC + Rate Limiting
  const app = await createBwdXmdApp();
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  const port = typeof address === 'object' && address ? address.port : 3000;
  const baseUrl = `http://127.0.0.1:${port}`;

  // Temporarily seed approved DISMAS KE access so Test #7 verifies RBAC on an approved secondary admin
  db.upsertApprovedAccess({
    name: 'DISMAS KE',
    phone: '254701171694',
    passcodeHash: hashPasscode('qa-dismas-pass'),
    reviewer: 'GEORGE BUSH',
  });

  const ownerToken = issueDashboardToken('owner', 'GEORGE BUSH', '254768832979');
  const adminToken = issueDashboardToken('admin', 'DISMAS KE', '254701171694');

  try {
    await runTest('6. Public APIs (/health, /public/site, /public/pair/capabilities, /commands)', async () => {
      const [hRes, sRes, capRes, cRes] = await Promise.all([
        fetch(`${baseUrl}/api/health`),
        fetch(`${baseUrl}/api/public/site`),
        fetch(`${baseUrl}/api/public/pair/capabilities`),
        fetch(`${baseUrl}/api/commands`),
      ]);
      assert.equal(hRes.status, 200);
      assert.equal(sRes.status, 200);
      assert.equal(capRes.status, 200);
      assert.equal(cRes.status, 200);

      const healthData = (await hRes.json()) as { audioTrackCount: number; menuImageCount: number };
      assert.equal(healthData.audioTrackCount, 8, 'Expected strictly 8 audio tracks in /api/health');
      assert.equal(healthData.menuImageCount, 16, 'Expected 16 attached menu banners in /api/health');

      const site = (await sRes.json()) as {
        menuImages?: unknown[];
        cms: { services: unknown[]; lessons: unknown[]; projects: unknown[]; updates: unknown[] };
      };
      assert.equal(site.cms.services.length, 13, 'Expected 13 CMS services');
      assert.ok(site.cms.lessons.length >= 4, 'Expected AI learning lessons');
      assert.ok(site.cms.projects.length >= 3, 'Expected showcased projects');
      assert.equal(site.menuImages?.length, 16, 'Expected 16 attached display photos in /api/public/site');

      const cmds = (await cRes.json()) as { total: number };
      assert.equal(cmds.total, 260, 'Expected 260 total commands via HTTP');
    });

    await runTest('7. Strict RBAC: Approved Admin blocked from Owner-only routes (403)', async () => {
      const headers = {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      };
      const checks = await Promise.all([
        fetch(`${baseUrl}/api/admins`, { method: 'POST', headers, body: JSON.stringify({ phone: '254711111111' }) }),
        fetch(`${baseUrl}/api/commands/custom`, {
          method: 'POST',
          headers,
          body: JSON.stringify({ name: 'testforbidden', responseTemplate: 'hi' }),
        }),
        fetch(`${baseUrl}/api/security/blacklist`, {
          method: 'POST',
          headers,
          body: JSON.stringify({ phone: '254799999999', action: 'add' }),
        }),
        fetch(`${baseUrl}/api/backup/restore`, {
          method: 'POST',
          headers,
          body: JSON.stringify({ filename: 'nonexistent.json' }),
        }),
        fetch(`${baseUrl}/api/anti-delete/purge`, { method: 'POST', headers }),
        fetch(`${baseUrl}/api/access-requests`, { headers: { Authorization: `Bearer ${adminToken}` } }),
      ]);

      for (const r of checks) {
        assert.equal(r.status, 403, `Expected 403 Forbidden for admin on owner route, got ${r.status}`);
      }

      // Approved Admin CAN read welcome, integrations (no secret leakage)
      const [wRes, iRes] = await Promise.all([
        fetch(`${baseUrl}/api/welcome`, { headers: { Authorization: `Bearer ${adminToken}` } }),
        fetch(`${baseUrl}/api/integrations`, { headers: { Authorization: `Bearer ${adminToken}` } }),
      ]);
      assert.equal(wRes.status, 200);
      assert.equal(iRes.status, 200);
      const intBody = await iRes.text();
      assert.equal(intBody.includes('MY_GEMINI_API_KEY'), false, 'Secrets must never appear in API payload');
    });

    await runTest('8. Owner custom command CRUD & reverse-proxy CSRF Origin check', async () => {
      const ownerHeaders = {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${ownerToken}`,
      };

      const addRes = await fetch(`${baseUrl}/api/commands/custom`, {
        method: 'POST',
        headers: ownerHeaders,
        body: JSON.stringify({
          name: 'qahello',
          category: 'MESSAGING',
          description: 'QA custom greeting',
          responseTemplate: 'Hello {sender} from BWD-XMD QA!',
        }),
      });
      assert.equal(addRes.status, 200);

      // Reverse proxy Origin matching X-Forwarded-Host must pass
      const proxyRes = await fetch(`${baseUrl}/api/commands/custom/qahello`, {
        method: 'DELETE',
        headers: {
          Authorization: `Bearer ${ownerToken}`,
          Origin: 'https://bwd-xmd.example.com',
          'X-Forwarded-Host': 'bwd-xmd.example.com',
        },
      });
      assert.equal(proxyRes.status, 200);

      // Cross-origin CSRF attempt must return 403
      const csrfRes = await fetch(`${baseUrl}/api/welcome`, {
        method: 'PATCH',
        headers: {
          ...ownerHeaders,
          Origin: 'https://evil-attacker.example',
        },
        body: JSON.stringify({ enabled: true }),
      });
      assert.equal(csrfRes.status, 403, 'Expected 403 on mismatched Origin CSRF check');
    });

    await runTest('9. Contact form validation, path traversal rejection, and rate limiting', async () => {
      // Invalid email -> 400
      const badRes = await fetch(`${baseUrl}/api/public/contact`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'QA User',
          email: 'not-an-email',
          subject: 'Testing',
          message: 'Valid length message body for QA test.',
        }),
      });
      assert.equal(badRes.status, 400);

      // Path traversal attempt -> must not return package.json
      const travRes = await fetch(`${baseUrl}/media/menus/..%2F..%2Fpackage.json`);
      assert.equal(travRes.status, 404);

      // Rate limit check on /api/public/contact
      let hit429 = false;
      for (let i = 0; i < 6; i++) {
        const r = await fetch(`${baseUrl}/api/public/contact`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name: 'A', email: 'bad', subject: 'x', message: 'short' }),
        });
        if (r.status === 429) {
          hit429 = true;
          break;
        }
      }
      assert.equal(hit429, true, 'Expected 429 Too Many Requests after rapid contact submissions');
    });

    await runTest('10. Single permanent Owner lock & mandatory Owner approval gate for other users', async () => {
      // Simulate clean unclaimed Owner state in QA
      db.updateSettings({});
      const storeRaw = JSON.parse(fs.readFileSync(storePath, 'utf-8')) as Record<string, unknown>;
      delete storeRaw.ownerClaim;
      delete storeRaw.dashboardAuthHash;
      fs.writeFileSync(storePath, JSON.stringify(storeRaw, null, 2), 'utf-8');
      db.reload();

      // 1. First claim succeeds
      const firstClaimRes = await fetch(`${baseUrl}/api/auth/setup`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passcode: 'owner-secret-123' }),
      });
      assert.equal(firstClaimRes.status, 200);
      const claimData = (await firstClaimRes.json()) as { token: string; ownerClaimed: boolean };
      assert.equal(claimData.ownerClaimed, true);

      // 2. Second claim attempt by anyone else MUST fail 403 permanently
      const secondClaimRes = await fetch(`${baseUrl}/api/auth/setup`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passcode: 'hijack-attempt-999' }),
      });
      assert.equal(secondClaimRes.status, 403, 'Second owner setup claim must be permanently blocked');

      // 3. Unapproved user cannot sign in (403)
      const unapprovedRes = await fetch(`${baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ adminPhone: '254722334455', passcode: 'guest-pass-123' }),
      });
      assert.equal(unapprovedRes.status, 403);

      // 4. User submits request -> pending; still cannot log in (403)
      const reqRes = await fetch(`${baseUrl}/api/auth/request-access`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'QA Operator',
          phone: '254722334455',
          note: 'QA verification',
          passcode: 'guest-pass-123',
        }),
      });
      assert.equal(reqRes.status, 202);

      const pendingLoginRes = await fetch(`${baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ adminPhone: '254722334455', passcode: 'guest-pass-123' }),
      });
      assert.equal(pendingLoginRes.status, 403);

      // 5. Owner lists and approves request
      const listRes = await fetch(`${baseUrl}/api/access-requests`, {
        headers: { Authorization: `Bearer ${claimData.token}` },
      });
      assert.equal(listRes.status, 200);
      const listBody = (await listRes.json()) as { requests: Array<{ id: string; phone: string }> };
      const targetReq = listBody.requests.find((r) => r.phone === '254722334455');
      assert.ok(targetReq, 'Expected pending request in Owner queue');

      const appRes = await fetch(`${baseUrl}/api/access-requests/${encodeURIComponent(targetReq.id)}/approve`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${claimData.token}` },
      });
      assert.equal(appRes.status, 200);

      // 6. Now user logs in successfully
      const approvedLoginRes = await fetch(`${baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ adminPhone: '254722334455', passcode: 'guest-pass-123' }),
      });
      assert.equal(approvedLoginRes.status, 200);
      const userSession = (await approvedLoginRes.json()) as { token: string; role: string };
      assert.equal(userSession.role, 'admin');

      // 7. Owner revokes user -> active token is immediately invalidated (403)
      const revRes = await fetch(`${baseUrl}/api/access-requests/${encodeURIComponent(targetReq.id)}/reject`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${claimData.token}` },
      });
      assert.equal(revRes.status, 200);

      const revokedTokenCheck = await fetch(`${baseUrl}/api/welcome`, {
        headers: { Authorization: `Bearer ${userSession.token}` },
      });
      assert.equal(revokedTokenCheck.status, 403, 'Revoked user token must immediately lose access');
    });

    await runTest('11. Live Console menuView payload & Welcome test/retry HTTP API endpoints', async () => {
      const unauthExec = await fetch(`${baseUrl}/api/commands/execute`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ command: '.menu' }),
      });
      assert.equal(unauthExec.status, 401);

      const execMain = await fetch(`${baseUrl}/api/commands/execute`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${ownerToken}`,
        },
        body: JSON.stringify({ command: '.menu' }),
      });
      assert.equal(execMain.status, 200);
      const execMainBody = (await execMain.json()) as {
        menuView?: { view: string; categories: unknown[] } | null;
      };
      assert.equal(execMainBody.menuView?.view, 'main');
      assert.equal(execMainBody.menuView?.categories.length, 16);

      const execCat = await fetch(`${baseUrl}/api/commands/execute`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${ownerToken}`,
        },
        body: JSON.stringify({ command: '.menu 1' }),
      });
      assert.equal(execCat.status, 200);
      const execCatBody = (await execCat.json()) as {
        menuView?: { view: string; activeCategory?: string; commands?: unknown[] } | null;
      };
      assert.equal(execCatBody.menuView?.view, 'category');
      assert.equal(execCatBody.menuView?.activeCategory, 'AI & INTELLIGENCE');
      assert.equal(execCatBody.menuView?.commands?.length, 20);

      // Welcome test & retry routes enforce auth (401)
      const unauthWelcomeTest = await fetch(`${baseUrl}/api/welcome/test`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: '254768832979' }),
      });
      assert.equal(unauthWelcomeTest.status, 401);

      // Authorized admin receives honest 422 when WhatsApp socket is not connected
      const testRes = await fetch(`${baseUrl}/api/welcome/test`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({ phone: '254768832979' }),
      });
      assert.equal(testRes.status, 422);

      // Failed delivery retry endpoint refuses nonexistent/unconnected honestly with 422
      const retryRes = await fetch(`${baseUrl}/api/welcome/deliveries/254768832979/retry`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      assert.equal(retryRes.status, 422);
    });

    await runTest('12. Personal Assistant (.away/.back), Strict Menu Audio Lock, & In-Chat Anti-Delete Media Recovery', async () => {
      const ownerExec = (rawText: string) =>
        executeCommandText({
          rawText,
          sender: '254768832979',
          senderName: 'GEORGE BUSH',
          chatJid: '254768832979@s.whatsapp.net',
          isOwner: true,
          isAdmin: true,
          isGroup: false,
          source: 'console',
        });

      const awayStart = await ownerExec('.away');
      assert.ok(awayStart);
      assert.equal(db.getSettings().awayModeEnabled, true, '.away must enable awayModeEnabled');

      await ownerExec('.away voice');
      assert.equal(db.getSettings().awayReplyMode, 'voice');
      await ownerExec('.away text');
      assert.equal(db.getSettings().awayReplyMode, 'text');
      await ownerExec('.away both');
      assert.equal(db.getSettings().awayReplyMode, 'both');

      const backRes = await ownerExec('.back');
      assert.ok(backRes);
      assert.equal(db.getSettings().awayModeEnabled, false, '.back must turn awayModeEnabled off');

      // Strict Menu Audio Lock: attached menu track ONLY on .menu, never on .alive/.ping/.tts/.status/.owner/.help
      for (const cmd of ['.alive', '.ping', '.status', '.owner', '.help']) {
        const res = await ownerExec(cmd);
        assert.ok(res, `Expected response for ${cmd}`);
        assert.equal(res.audioTrack ?? null, null, `${cmd} must NOT attach a menu audio track`);
        assert.equal(res.audioBuffer, undefined, `${cmd} must NOT attach an audio buffer`);
      }

      const ttsRes = await ownerExec('.tts hello world');
      assert.ok(ttsRes, 'Expected response for .tts');
      assert.equal(ttsRes.audioTrack ?? null, null, '.tts must NOT attach a menu audio track');

      const menuRes = await ownerExec('.menu');
      assert.ok(menuRes?.audioTrack && /^bwd_xmd_audio_0[1-8]\.mp3$/i.test(menuRes.audioTrack.filename));

      // In-chat / DM Anti-Delete media capture + ephemeral recovery verification
      db.updateSettings({ antiDeleteEnabled: true, antiDeleteEncryptAtRest: true, antiDeleteSendToChat: true });
      const msgId = `qa_media_${Date.now()}`;
      const pngPayload = Buffer.concat([
        Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
        Buffer.alloc(96, 1),
      ]);

      antiDeleteService.captureIncomingMessage({
        messageId: msgId,
        sessionPhone: '254768832979',
        chatJid: '254700000001@s.whatsapp.net',
        sender: '254700000001',
        senderName: 'QA DM User',
        mediaType: 'image',
        text: 'Deleted DM photo caption',
      });
      antiDeleteService.captureIncomingMediaBuffer(msgId, {
        mediaType: 'image',
        buffer: pngPayload,
        mimeType: 'image/png',
        fileName: 'qa.png',
        caption: 'Deleted DM photo caption',
      });

      const firstRecovery = antiDeleteService.recoverDeletedMessage(msgId, '254700000001');
      assert.equal(firstRecovery.decryptedContent, 'Deleted DM photo caption');
      assert.ok(firstRecovery.media, 'Expected recovered ephemeral media item on first revocation');
      assert.equal(firstRecovery.media?.mimeType, 'image/png');
      assert.equal(firstRecovery.media?.buffer.byteLength, pngPayload.byteLength);

      const secondRecovery = antiDeleteService.recoverDeletedMessage(msgId, '254700000001');
      assert.equal(secondRecovery.media, null, 'Ephemeral media buffer must be cleared after first recovery');
    });

    await runTest('13. 20-Source Smart Download Engine, Exact Match Confidence, Magic Bytes & HTTP APIs', async () => {
      const requiredDomains = [
        'mdundo.com',
        'audiomack.com',
        'soundcloud.com',
        'bandcamp.com',
        'jamendo.com',
        'freemusicarchive.org',
        'archive.org',
        'music.youtube.com',
        'youtube.com',
        'pixabay.com',
        'pexels.com',
        'unsplash.com',
        'mixkit.co',
        'coverr.co',
        'videvo.net',
        'giphy.com',
        'tenor.com',
        'commons.wikimedia.org',
        'github.com',
        'sourceforge.net',
      ];
      assert.equal(DOWNLOAD_SOURCES.length, 20, `Expected 20 download sources, got ${DOWNLOAD_SOURCES.length}`);
      for (const domain of requiredDomains) {
        const found = DOWNLOAD_SOURCES.find((s) => s.domain === domain);
        assert.ok(found, `Missing configured download source: ${domain}`);
        assert.equal(found.adapterImplemented, true, `Source ${domain} must mark adapterImplemented=true`);
      }

      const strongScore = computeMatchConfidence(
        { title: 'Sauti Sol Midnight Train', artist: 'Sauti Sol' },
        'Midnight Train Sauti Sol'
      );
      assert.ok(strongScore >= MIN_MATCH_CONFIDENCE, `Expected >= ${MIN_MATCH_CONFIDENCE}, got ${strongScore}`);

      const weakScore = computeMatchConfidence(
        { title: 'Random Unrelated Track', artist: 'Nobody' },
        'Midnight Train Burna Boy'
      );
      assert.ok(weakScore < MIN_MATCH_CONFIDENCE, `Expected < ${MIN_MATCH_CONFIDENCE}, got ${weakScore}`);

      const htmlCheck = verifyMagicBytes(
        Buffer.from('<!doctype html><html><head><title>404 Not Found</title></head><body>Not found</body></html>'),
        'audio'
      );
      assert.equal(htmlCheck.valid, false, 'HTML 404 body must fail media magic-byte verification');

      const pdfCheck = verifyMagicBytes(Buffer.concat([Buffer.from('%PDF-1.7 '), Buffer.alloc(80, 0x20)]), 'document');
      assert.equal(pdfCheck.valid, true);
      assert.equal(pdfCheck.detectedMime, 'application/pdf');

      const mp3Check = verifyMagicBytes(Buffer.concat([Buffer.from('ID3\x03\x00'), Buffer.alloc(80, 0x00)]), 'audio');
      assert.equal(mp3Check.valid, true);
      assert.equal(mp3Check.detectedMime, 'audio/mpeg');

      const pngCheck = verifyMagicBytes(
        Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(80, 1)]),
        'image'
      );
      assert.equal(pngCheck.valid, true);
      assert.equal(pngCheck.detectedMime, 'image/png');

      // HTTP API RBAC & payload verification
      const unauthSources = await fetch(`${baseUrl}/api/downloads/sources`);
      assert.equal(unauthSources.status, 401);

      const authSources = await fetch(`${baseUrl}/api/downloads/sources`, {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      assert.equal(authSources.status, 200);
      const sourcesBody = (await authSources.json()) as { sources: unknown[] };
      assert.equal(sourcesBody.sources.length, 20);

      const badInspect = await fetch(`${baseUrl}/api/downloads/inspect`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({ query: '   ', kind: 'audio' }),
      });
      assert.equal(badInspect.status, 400);

      const intRes = await fetch(`${baseUrl}/api/integrations`, {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      assert.equal(intRes.status, 200);
      const intJson = (await intRes.json()) as Record<string, unknown>;
      assert.equal(typeof intJson.pixabayConfigured, 'boolean');
      assert.equal(typeof intJson.pexelsConfigured, 'boolean');
      assert.equal(typeof intJson.unsplashConfigured, 'boolean');
      assert.equal(typeof intJson.tenorConfigured, 'boolean');
      assert.equal(typeof intJson.jamendoConfigured, 'boolean');
      assert.equal(typeof intJson.githubTokenConfigured, 'boolean');
    });

    await runTest('14. Elite DM Footer Signature & Idempotent Deduplication', () => {
      const fullFooter = buildEliteDmFooter({
        botName: 'BWD-XMD V4',
        ownerName: 'GEORGE BUSH',
        secondaryAdminName: 'DISMAS KE',
        variant: 'full',
      });
      assert.match(fullFooter, /SYSTEMS ARCHITECTURE/);
      assert.match(fullFooter, /Lead Architect & Owner:/);
      assert.match(fullFooter, /GEORGE BUSH \(BUSH\)/);
      assert.match(fullFooter, /DISMAS KE/);

      const once = withEliteDmFooter('Hello from BWD-XMD DM reply', { ownerName: 'GEORGE BUSH' }, 'compact');
      assert.match(once, /Lead Architect & Dev:/);
      const twice = withEliteDmFooter(once, { ownerName: 'GEORGE BUSH' }, 'compact');
      assert.equal(once, twice, 'withEliteDmFooter must not duplicate an existing architectural footer');
    });

    await runTest('15. Falling-XMD Menu Motion Engine (.mp4), /media/videos Security, & Instant Paired DM Update Notifier', async () => {
      const firstBanner = menuMediaManager.listImages()[0];
      assert.ok(firstBanner, 'Expected at least 1 attached display banner');

      const rendered = await getOrRenderMenuMotionVideo(firstBanner, 0);
      assert.ok(rendered, 'Expected FFmpeg Flow motion renderer to produce MP4');
      assert.equal(rendered.mimeType, 'video/mp4');
      assert.ok(rendered.buffer.byteLength > 4096, 'Rendered MP4 must exceed 4096 bytes');
      assert.equal(rendered.buffer.subarray(4, 8).toString('ascii'), 'ftyp', 'Rendered MP4 must start with ISO ftyp box');

      // .menu must attach rendered motion MP4 (gifPlayback) alongside banner & audio track
      const menuResult = await executeCommandText({
        rawText: '.menu',
        sender: '254768832979',
        senderName: 'GEORGE BUSH',
        chatJid: '254768832979@s.whatsapp.net',
        isOwner: true,
        isAdmin: true,
        isGroup: false,
        source: 'console',
      });
      assert.ok(menuResult?.videoBuffer && menuResult.videoBuffer.byteLength > 4096, '.menu must return animated motion MP4 buffer');
      assert.equal(menuResult.videoMime, 'video/mp4');
      assert.equal(menuResult.gifPlayback, true);
      assert.ok(typeof menuResult.metadata?.motionVideoUrl === 'string' && menuResult.metadata.motionVideoUrl.includes('/media/videos/'));

      // Verify /media/videos HTTP serving and traversal rejection
      const videoRes = await fetch(`${baseUrl}${rendered.url}`);
      assert.equal(videoRes.status, 200);
      const travVideoRes = await fetch(`${baseUrl}/media/videos/..%2F..%2Fpackage.json`);
      assert.equal(travVideoRes.status, 404);

      // Verify Google Veo missing-API-key honesty when GEMINI_API_KEY is absent
      const key = process.env.GEMINI_API_KEY;
      if (!key || key === 'MY_GEMINI_API_KEY') {
        const veoRes = await generateGoogleFlowVeoVideo(firstBanner);
        assert.equal(veoRes.ok, false);
        assert.equal(veoRes.status, 'missing_api_key');
      }

      // Verify RBAC and real paired DM dispatch via updateNotifier
      const unauthNotify = await fetch(`${baseUrl}/api/updates/notify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: 'Test', summary: 'Should block unauthenticated' }),
      });
      assert.equal(unauthNotify.status, 401);

      const deliveredMessages: Array<{ jid: string; text: string }> = [];
      updateNotifier.registerPairedSessionProvider(() => [
        {
          phone: '254768832979',
          label: 'QA Paired Phone',
          status: 'connected',
          connectedJid: '254768832979@s.whatsapp.net',
          socket: {
            sendMessage: async (jid: string, payload: { text?: string }) => {
              deliveredMessages.push({ jid, text: payload.text || '' });
              return undefined as never;
            },
          } as never,
        },
      ]);

      try {
        const notifyRes = await fetch(`${baseUrl}/api/updates/notify`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${adminToken}`,
          },
          body: JSON.stringify({
            category: 'QA Live Update',
            title: 'BWD-XMD Flow Animation Live',
            summary: 'Every display photo animates independently with falling XMD crest.',
          }),
        });
        assert.equal(notifyRes.status, 200);
        const notifyData = (await notifyRes.json()) as {
          notification: { sentCount: number; totalPaired: number };
        };
        assert.equal(notifyData.notification.sentCount, 1);
        assert.equal(deliveredMessages.length, 1);
        assert.equal(deliveredMessages[0].jid, '254768832979@s.whatsapp.net');
        assert.match(deliveredMessages[0].text, /LIVE UPDATE ALERT/);
        assert.match(deliveredMessages[0].text, /BWD-XMD Flow Animation Live/);

        const historyRes = await fetch(`${baseUrl}/api/updates/notifications`, {
          headers: { Authorization: `Bearer ${adminToken}` },
        });
        assert.equal(historyRes.status, 200);
        const histBody = (await historyRes.json()) as { notifications: Array<{ title: string }> };
        assert.ok(histBody.notifications.some((n) => n.title === 'BWD-XMD Flow Animation Live'));
      } finally {
        updateNotifier.registerPairedSessionProvider(() =>
          sessionManager.listSessions().map((s) => ({
            phone: s.phone,
            label: s.label,
            status: s.status,
            connectedJid: s.connectedJid,
            socket: sessionManager.getSocket(s.phone),
          }))
        );
      }
    });

    await runTest('16. Admin Soundboard API, PWA Assets, and Capacitor Android APK Project', async () => {
      const unauthCat = await fetch(`${baseUrl}/api/soundboard/catalog`);
      assert.equal(unauthCat.status, 401);

      const catRes = await fetch(`${baseUrl}/api/soundboard/catalog`, {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      assert.equal(catRes.status, 200);
      const catBody = (await catRes.json()) as {
        tracks: unknown[];
        geminiTtsConfigured: boolean;
      };
      assert.equal(catBody.tracks.length, 8, 'Expected 8 audio tracks in soundboard catalog');

      const emptyTts = await fetch(`${baseUrl}/api/soundboard/tts`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({ text: '   ' }),
      });
      assert.equal(emptyTts.status, 400);

      const key = process.env.GEMINI_API_KEY;
      if (!key || key === 'MY_GEMINI_API_KEY') {
        const ttsRes = await fetch(`${baseUrl}/api/soundboard/tts`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${adminToken}`,
          },
          body: JSON.stringify({ text: 'BWD-XMD soundboard test', voiceName: 'Charon' }),
        });
        assert.equal(ttsRes.status, 422);
        const ttsErr = (await ttsRes.json()) as { missingApiKey?: boolean };
        assert.equal(ttsErr.missingApiKey, true);
      }

      const requiredPaths = [
        'capacitor.config.json',
        'android/app/build.gradle',
        'android/app/src/main/AndroidManifest.xml',
        '.github/workflows/android-apk.yml',
        'public/icon.svg',
        'public/pwa-192x192.png',
        'public/pwa-512x512.png',
        'public/pwa-maskable-512x512.png',
        'public/apple-touch-icon.png',
      ];
      for (const relPath of requiredPaths) {
        const full = path.resolve(process.cwd(), relPath);
        assert.ok(fs.existsSync(full), `Expected mobile/PWA asset to exist: ${relPath}`);
      }
    });

    await runTest('17. Vercel App Bridge (pridexmd.vercel.app CORS/Origin) & Multi-User Login Fixes', async () => {
      // 1. vercel.json exists with API/media rewrites to backend
      const vercelPath = path.resolve(process.cwd(), 'vercel.json');
      assert.ok(fs.existsSync(vercelPath), 'Expected vercel.json at project root');
      const vercelCfg = JSON.parse(fs.readFileSync(vercelPath, 'utf-8')) as {
        rewrites?: Array<{ source: string; destination: string }>;
      };
      assert.ok(
        vercelCfg.rewrites?.some((r) => r.source.includes('/api/')),
        'Expected /api rewrite rule in vercel.json'
      );

      // 2. Trusted Vercel origin receives strict CORS preflight headers
      const corsPre = await fetch(`${baseUrl}/api/auth/login`, {
        method: 'OPTIONS',
        headers: {
          Origin: 'https://pridexmd.vercel.app',
          'Access-Control-Request-Method': 'POST',
        },
      });
      assert.equal(corsPre.status, 204);
      assert.equal(corsPre.headers.get('access-control-allow-origin'), 'https://pridexmd.vercel.app');
      assert.equal(corsPre.headers.get('access-control-allow-credentials'), 'true');

      // 3. Untrusted origin receives NO ACAO header and fails CSRF check with 403
      const untrustedPre = await fetch(`${baseUrl}/api/auth/login`, {
        method: 'OPTIONS',
        headers: { Origin: 'https://untrusted-attacker.example' },
      });
      assert.equal(untrustedPre.status, 204);
      assert.equal(untrustedPre.headers.get('access-control-allow-origin'), null);

      const untrustedPost = await fetch(`${baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'https://untrusted-attacker.example',
        },
        body: JSON.stringify({ passcode: 'wrong', loginMode: 'user', adminPhone: '254701171694' }),
      });
      assert.equal(untrustedPost.status, 403);

      // 4. Owner adding an admin via 10-Admin Area with console passcode grants immediate login
      const newUserPhone = '0799887766';
      const addAdminRes = await fetch(`${baseUrl}/api/admins`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'https://pridexmd.vercel.app',
          Authorization: `Bearer ${ownerToken}`,
        },
        body: JSON.stringify({
          name: 'Dismas QA Partner',
          phone: newUserPhone,
          role: 'admin',
          passcode: 'partner-pass-999',
        }),
      });
      assert.equal(addAdminRes.status, 200);
      assert.equal(addAdminRes.headers.get('access-control-allow-origin'), 'https://pridexmd.vercel.app');

      // 5. Approved user can sign in with local 07..., +254 07... trunk-zero, AND full name
      for (const identifier of ['0799887766', '+254 0799 887 766', 'Dismas QA Partner']) {
        const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Origin: 'https://pridexmd.vercel.app',
          },
          body: JSON.stringify({
            loginMode: 'user',
            adminPhone: identifier,
            passcode: 'partner-pass-999',
          }),
        });
        assert.equal(loginRes.status, 200, `Expected 200 login for identifier "${identifier}"`);
        const loginBody = (await loginRes.json()) as { role: string; token: string; actor: string };
        assert.equal(loginBody.role, 'admin');
        assert.equal(loginBody.actor, 'Dismas QA Partner');
      }

      // 6. Owner phone on Approved User tab returns clear guidance (401, not generic invalid owner passcode)
      const ownerOnUserTab = await fetch(`${baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          loginMode: 'user',
          adminPhone: '254768832979',
          passcode: 'some-passcode',
        }),
      });
      assert.equal(ownerOnUserTab.status, 401);
      const ownerOnUserErr = (await ownerOnUserTab.json()) as { error: string };
      assert.match(ownerOnUserErr.error, /Owner Login/i);

      // 7. SECONDARY_ADMIN_PASSCODE env login works and passes post-login requireDashboardAuth('admin')
      const prevSecPass = process.env.SECONDARY_ADMIN_PASSCODE;
      process.env.SECONDARY_ADMIN_PASSCODE = 'env-secondary-777';
      try {
        const secLogin = await fetch(`${baseUrl}/api/auth/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            loginMode: 'user',
            adminPhone: '+254 0701 171 694',
            passcode: 'env-secondary-777',
          }),
        });
        assert.equal(secLogin.status, 200);
        const secBody = (await secLogin.json()) as { token: string; role: string };
        assert.equal(secBody.role, 'admin');

        const authCheck = await fetch(`${baseUrl}/api/welcome`, {
          headers: { Authorization: `Bearer ${secBody.token}` },
        });
        assert.equal(authCheck.status, 200, 'Secondary admin token must pass requireDashboardAuth');
      } finally {
        if (prevSecPass === undefined) delete process.env.SECONDARY_ADMIN_PASSCODE;
        else process.env.SECONDARY_ADMIN_PASSCODE = prevSecPass;
      }
    });
  } finally {
    if (typeof server.closeAllConnections === 'function') {
      server.closeAllConnections();
    }
    await new Promise<void>((resolve) => server.close(() => resolve()));

    // Restore original database/store.json snapshot so QA never consumes the live Owner claim
    if (rawStoreSnapshot !== null) {
      fs.writeFileSync(storePath, rawStoreSnapshot, 'utf-8');
      db.reload();
    }
  }

  const passed = results.filter((r) => r.passed).length;
  const failed = results.length - passed;
  console.log(`\n=== QA SUMMARY: ${passed}/${results.length} PASSED, ${failed} FAILED ===`);
  process.exit(failed > 0 ? 1 : 0);
}

main().catch((err) => {
  console.error('Fatal QA harness failure:', err);
  process.exit(1);
});
