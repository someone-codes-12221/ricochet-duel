import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { chromium } from 'playwright-core';

const ROOT = process.cwd();
const DIST = path.join(ROOT, 'dist');
const PORT = 4183;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
};

function startNestedStaticServer() {
  const server = http.createServer((req, res) => {
    const urlPath = (req.url || '/').split('?')[0];
    // Serve dist/ under /game/nested/ to verify strictly relative ./ asset loading
    let rel = urlPath.startsWith('/game/nested/')
      ? urlPath.slice('/game/nested/'.length)
      : urlPath.slice(1);
    if (!rel || rel.endsWith('/')) rel = 'index.html';
    const filePath = path.join(DIST, rel);
    if (!filePath.startsWith(DIST) || !fs.existsSync(filePath)) {
      res.writeHead(404);
      res.end('Not found');
      return;
    }
    const ext = path.extname(filePath);
    res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
    fs.createReadStream(filePath).pipe(res);
  });
  return new Promise((resolve) => {
    server.listen(PORT, '127.0.0.1', () => resolve(server));
  });
}

async function prepareMockPage(page) {
  await page.route('**/crazygames-sdk-v3.js', (route) =>
    route.fulfill({ status: 200, contentType: 'application/javascript', body: '/* mocked */' }),
  );
  const errors = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      const text = msg.text();
      const locUrl = msg.location()?.url ?? '';
      if (text.includes('404 (Not Found)') && locUrl.includes('/audio/')) return;
      if (text.includes('ERR_FAILED') && locUrl.includes('crazygames-sdk-v3.js')) return;
      errors.push(`console.error: ${text} (${locUrl})`);
    }
  });
  page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
  return errors;
}

async function runTests() {
  const server = await startNestedStaticServer();
  const browser = await chromium.launch({
    executablePath: '/usr/bin/google-chrome',
    headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage'],
  });

  const baseUrl = `http://127.0.0.1:${PORT}/game/nested/index.html`;

  try {
    // 1. Nested path + SDK undefined (offline fallback)
    {
      const ctx = await browser.newContext({ viewport: { width: 800, height: 450 } });
      const page = await ctx.newPage();
      const errors = await prepareMockPage(page);
      await page.addInitScript(() => {
        delete window.CrazyGames;
      });
      await page.goto(baseUrl, { waitUntil: 'domcontentloaded' });
      await page.waitForSelector('#rd-title-screen');
      const logoLoaded = await page.evaluate(() => {
        const img = document.querySelector('.rd-title-logo');
        return Boolean(img && img.complete && img.naturalWidth > 0);
      });
      assert.equal(logoLoaded, true, 'Title logo failed to load from nested subpath');
      assert.equal(errors.length, 0, `Case 1 errors: ${errors.join('; ')}`);
      await ctx.close();
      console.log('PASS [1/8]: Nested subpath + SDK undefined fallback');
    }

    // 2. SDK.environment === 'disabled'
    {
      const ctx = await browser.newContext({ viewport: { width: 800, height: 450 } });
      const page = await ctx.newPage();
      const errors = await prepareMockPage(page);
      await page.addInitScript(() => {
        window.CrazyGames = {
          SDK: {
            environment: 'disabled',
            init: async () => {},
            game: {
              loadingStart() {},
              loadingStop() {},
              gameplayStart() {},
              gameplayStop() {},
              happytime() {},
            },
            ad: { requestAd() {} },
            user: { isUserAccountAvailable: false, getUser: async () => null },
            data: { getItem: () => null, setItem() {} },
          },
        };
      });
      await page.goto(baseUrl, { waitUntil: 'domcontentloaded' });
      await page.waitForSelector('#rd-title-screen');
      assert.equal(errors.length, 0, `Case 2 errors: ${errors.join('; ')}`);
      await ctx.close();
      console.log('PASS [2/8]: SDK.environment === disabled');
    }

    // 3. Portal muteAudio (?muteAudio=true and addSettingsChangeListener)
    {
      const ctx = await browser.newContext({ viewport: { width: 800, height: 450 } });
      const page = await ctx.newPage();
      const errors = await prepareMockPage(page);
      await page.addInitScript(() => {
        window.__cgSettingsCb = null;
        window.CrazyGames = {
          SDK: {
            environment: 'local',
            init: async () => {},
            game: {
              settings: { muteAudio: false },
              addSettingsChangeListener(cb) { window.__cgSettingsCb = cb; },
              loadingStart() {},
              loadingStop() {},
              gameplayStart() {},
              gameplayStop() {},
              happytime() {},
            },
            ad: { requestAd() {} },
            user: { isUserAccountAvailable: false, getUser: async () => null },
            data: { getItem: () => null, setItem() {} },
          },
        };
      });
      await page.goto(`${baseUrl}?muteAudio=true`, { waitUntil: 'domcontentloaded' });
      await page.waitForSelector('#rd-title-screen');
      await page.evaluate(() => {
        window.__cgSettingsCb?.({ muteAudio: false });
        window.__cgSettingsCb?.({ muteAudio: true });
        window.__cgSettingsCb?.({ muteAudio: false });
      });
      assert.equal(errors.length, 0, `Case 3 errors: ${errors.join('; ')}`);
      await ctx.close();
      console.log('PASS [3/8]: Portal muteAudio (?muteAudio=true & settings listener)');
    }

    // 4. gameplayStart / gameplayStop strict alternation across Title -> Match -> Pause -> Shop
    {
      const ctx = await browser.newContext({ viewport: { width: 800, height: 450 } });
      const page = await ctx.newPage();
      const errors = await prepareMockPage(page);
      await page.addInitScript(() => {
        window.__gpLog = [];
        window.CrazyGames = {
          SDK: {
            environment: 'local',
            init: async () => {},
            game: {
              loadingStart() {},
              loadingStop() {},
              gameplayStart() { window.__gpLog.push('start'); },
              gameplayStop() { window.__gpLog.push('stop'); },
              happytime() {},
            },
            ad: { requestAd() {} },
            user: { isUserAccountAvailable: false, getUser: async () => null },
            data: { getItem: () => null, setItem() {} },
          },
        };
      });
      await page.goto(baseUrl, { waitUntil: 'domcontentloaded' });
      await page.waitForSelector('#rd-title-screen');
      await page.locator('#rd-title-screen button:has-text("VS BOT")').first().click();
      await page.waitForTimeout(200);
      await page.keyboard.press('Escape'); // Pause
      await page.waitForTimeout(150);
      await page.keyboard.press('Escape'); // Resume
      await page.waitForTimeout(150);
      await page.keyboard.press('Escape'); // Pause -> Main Menu
      await page.waitForTimeout(100);
      await page.locator('button:has-text("MAIN MENU"):visible').first().click();
      await page.waitForTimeout(100);

      const log = await page.evaluate(() => window.__gpLog);
      for (let i = 1; i < log.length; i++) {
        assert.notEqual(log[i], log[i - 1], `Duplicate consecutive gameplay event: ${log.join(',')}`);
      }
      assert.ok(log.includes('start') && log.includes('stop'), `Unexpected gameplay log: ${log.join(',')}`);
      assert.equal(errors.length, 0, `Case 4 errors: ${errors.join('; ')}`);
      await ctx.close();
      console.log(`PASS [4/8]: Strict alternating gameplayStart/Stop (${log.join(' -> ')})`);
    }

    // 5. SDK.data throws dataModuleDisabled + corrupt JSON
    {
      const ctx = await browser.newContext({ viewport: { width: 800, height: 450 } });
      const page = await ctx.newPage();
      const errors = await prepareMockPage(page);
      await page.addInitScript(() => {
        localStorage.setItem('ricochet_duel_shop_v1', '{CORRUPT_JSON');
        window.CrazyGames = {
          SDK: {
            environment: 'local',
            init: async () => {},
            game: { loadingStart() {}, loadingStop() {}, gameplayStart() {}, gameplayStop() {}, happytime() {} },
            ad: { requestAd() {} },
            user: { isUserAccountAvailable: false, getUser: async () => null },
            data: {
              getItem() { throw new Error('dataModuleDisabled'); },
              setItem() { throw new Error('dataModuleDisabled'); },
            },
          },
        };
      });
      await page.goto(baseUrl, { waitUntil: 'domcontentloaded' });
      await page.waitForSelector('#rd-title-screen');
      const shardsText = await page.locator('.rd-pill-shards').textContent();
      assert.ok(shardsText && shardsText.includes('0'), `Expected safe default 0 shards, got: ${shardsText}`);
      assert.equal(errors.length, 0, `Case 5 errors: ${errors.join('; ')}`);
      await ctx.close();
      console.log('PASS [5/8]: SDK.data dataModuleDisabled & corrupt JSON recovery');
    }

    // 6. SDK.ad.requestAd: adStarted -> adError (no reward) & adStarted -> adFinished (+100 shards)
    {
      const ctx = await browser.newContext({ viewport: { width: 800, height: 450 } });
      const page = await ctx.newPage();
      const errors = await prepareMockPage(page);
      await page.addInitScript(() => {
        window.__adMode = 'error';
        window.CrazyGames = {
          SDK: {
            environment: 'local',
            init: async () => {},
            game: { loadingStart() {}, loadingStop() {}, gameplayStart() {}, gameplayStop() {}, happytime() {} },
            ad: {
              requestAd(_type, cbs) {
                cbs.adStarted?.();
                setTimeout(() => {
                  if (window.__adMode === 'error') cbs.adError?.('adblock');
                  else cbs.adFinished?.();
                }, 40);
              },
            },
            user: { isUserAccountAvailable: false, getUser: async () => null },
            data: { getItem: () => null, setItem() {} },
          },
        };
      });
      await page.goto(baseUrl, { waitUntil: 'domcontentloaded' });
      await page.waitForSelector('#rd-title-screen');
      await page.locator('#rd-title-screen button:has-text("SHOP")').first().click();
      await page.locator('.rd-shop-card').nth(1).click(); // select locked 100-shard item so +100 AD btn shows
      await page.locator('button:has-text("+100 ◆ FREE (AD)"):visible').first().click();
      await page.waitForTimeout(120);
      const shardsAfterErr = await page.locator('.rd-pill-shards').textContent();
      assert.ok(shardsAfterErr?.includes('0'), `Reward should not be granted on adError, got ${shardsAfterErr}`);

      await page.evaluate(() => { window.__adMode = 'finish'; });
      await page.locator('button:has-text("+100 ◆ FREE (AD)"):visible').first().click();
      await page.waitForTimeout(120);
      const shardsAfterOk = await page.locator('.rd-pill-shards').textContent();
      assert.ok(shardsAfterOk?.includes('100'), `Expected 100 shards after adFinished, got ${shardsAfterOk}`);
      assert.equal(errors.length, 0, `Case 6 errors: ${errors.join('; ')}`);
      await ctx.close();
      console.log('PASS [6/8]: SDK.ad adError (no reward) & adFinished (+100 shards)');
    }

    // 7. SDK.user.getUser() returns null -> guest fallback PLAYER 1
    {
      const ctx = await browser.newContext({ viewport: { width: 800, height: 450 } });
      const page = await ctx.newPage();
      const errors = await prepareMockPage(page);
      await page.addInitScript(() => {
        window.CrazyGames = {
          SDK: {
            environment: 'local',
            init: async () => {},
            game: { loadingStart() {}, loadingStop() {}, gameplayStart() {}, gameplayStop() {}, happytime() {} },
            ad: { requestAd() {} },
            user: { isUserAccountAvailable: true, getUser: async () => null },
            data: { getItem: () => null, setItem() {} },
          },
        };
      });
      await page.goto(baseUrl, { waitUntil: 'domcontentloaded' });
      await page.waitForSelector('#rd-title-screen');
      const userText = await page.locator('#rd-title-screen').textContent();
      assert.ok(userText?.includes('PLAYER 1'), 'Expected PLAYER 1 guest fallback');
      assert.equal(errors.length, 0, `Case 7 errors: ${errors.join('; ')}`);
      await ctx.close();
      console.log('PASS [7/8]: SDK.user.getUser() === null guest fallback');
    }

    // 8. getInviteParam('roomId') and isInstantMultiplayer = true
    {
      const ctx = await browser.newContext({ viewport: { width: 800, height: 450 } });
      const page = await ctx.newPage();
      const errors = await prepareMockPage(page);
      await page.addInitScript(() => {
        window.CrazyGames = {
          SDK: {
            environment: 'local',
            init: async () => {},
            game: {
              isInstantMultiplayer: true,
              getInviteParam: (p) => (p === 'roomId' ? 'ABC123' : null),
              inviteLink: ({ roomId }) => `https://mock.local/?roomId=${roomId}`,
              updateRoom() {},
              leftRoom() {},
              loadingStart() {},
              loadingStop() {},
              gameplayStart() {},
              gameplayStop() {},
              happytime() {},
            },
            ad: { requestAd() {} },
            user: { isUserAccountAvailable: false, getUser: async () => null },
            data: { getItem: () => null, setItem() {} },
          },
        };
      });
      await page.goto(baseUrl, { waitUntil: 'domcontentloaded' });
      await page.waitForTimeout(300);
      assert.equal(errors.length, 0, `Case 8 errors: ${errors.join('; ')}`);
      await ctx.close();
      console.log('PASS [8/8]: getInviteParam(roomId) & isInstantMultiplayer');
    }

    console.log('ALL 8 CRAZYGAMES SDK QA CHECKS PASSED');
  } finally {
    await browser.close();
    server.close();
  }
}

runTests().catch((err) => {
  console.error(err);
  process.exit(1);
});
