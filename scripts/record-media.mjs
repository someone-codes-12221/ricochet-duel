import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';

const ROOT = process.cwd();
const MEDIA_DIR = path.join(ROOT, 'release', 'media');
const TMP_VIDEO_DIR = path.join(ROOT, 'release', '.tmp-videos');
const PREVIEW_PORT = 4179;
const PREVIEW_URL = `http://localhost:${PREVIEW_PORT}`;

fs.mkdirSync(MEDIA_DIR, { recursive: true });
fs.mkdirSync(TMP_VIDEO_DIR, { recursive: true });

function findChrome() {
  const candidates = ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'];
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  return undefined;
}

function hasFfmpeg() {
  try {
    execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

async function waitForServer(url) {
  for (let i = 0; i < 30; i++) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`Preview server did not start at ${url}`);
}

async function seedMythicLoadout(page) {
  await page.addInitScript(() => {
    localStorage.setItem(
      'ricochet_duel_shop_v1',
      JSON.stringify({
        shards: 9999,
        currentStreak: 3,
        bestStreak: 5,
        unlocked: [
          'skin_default',
          'skin_seraph',
          'trail_clean',
          'trail_ink',
          'kill_shard',
          'kill_eclipse',
          'parry_white',
          'parry_chrono',
        ],
        equipped: {
          skin: 'skin_seraph',
          trail: 'trail_ink',
          killFx: 'kill_eclipse',
          parryFx: 'parry_chrono',
        },
        bounties: [],
        bountySeed: 1,
      }),
    );
  });
}

async function captureCover(browser, filename, width, height, scaleArena = 1) {
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  await seedMythicLoadout(page);
  await page.goto(PREVIEW_URL, { waitUntil: 'networkidle' });
  await page.waitForSelector('#rd-title-screen');

  // Let attract-mode Bot-vs-Bot duel warm up so bullets & trails are mid-flight
  await page.waitForTimeout(2600);

  // Replace Title Screen UI with ONLY the centered wrought-iron logo over the live arena
  await page.evaluate((zoom) => {
    const title = document.getElementById('rd-title-screen');
    if (title) title.style.display = 'none';

    const canvas = document.getElementById('game-canvas');
    if (canvas && zoom > 1) {
      canvas.style.transform = `scale(${zoom})`;
      canvas.style.transformOrigin = 'center center';
    }

    const wrap = document.createElement('div');
    wrap.style.cssText =
      'position:fixed;inset:0;display:flex;align-items:center;justify-content:center;pointer-events:none;background:radial-gradient(circle, rgba(9,10,14,0.18) 0%, rgba(9,10,14,0.58) 100%);z-index:99;';
    const img = document.createElement('img');
    img.src = './assets/title/ricochet-duel-title.png';
    img.style.cssText =
      'max-width:min(82vw, 760px);max-height:42vh;object-fit:contain;filter:drop-shadow(0 8px 24px rgba(0,0,0,0.95));';
    wrap.appendChild(img);
    document.body.appendChild(wrap);
  }, scaleArena);

  await page.waitForTimeout(150);
  const outPath = path.join(MEDIA_DIR, filename);
  await page.screenshot({ path: outPath });
  await context.close();
  console.log(`Saved cover: ${outPath}`);
}

async function captureVideo(browser, outName, width, height, durationMs = 16000) {
  const videoSubDir = path.join(TMP_VIDEO_DIR, `${width}x${height}`);
  fs.mkdirSync(videoSubDir, { recursive: true });

  const context = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: 1,
    recordVideo: { dir: videoSubDir, size: { width, height } },
  });
  const page = await context.newPage();
  await seedMythicLoadout(page);
  await page.goto(PREVIEW_URL, { waitUntil: 'networkidle' });
  await page.waitForSelector('#rd-title-screen');

  // Start a TRICKSHOT Bot match immediately so we capture live HUD, combat, bank shots, & draft
  await page.locator('#rd-title-screen button:has-text("TRICKSHOT")').first().click();
  await page.locator('#rd-title-screen button:has-text("VS BOT")').first().click();

  // Scripted showcase inputs (move, aim, shoot, dash) over durationMs
  const start = Date.now();
  let step = 0;
  while (Date.now() - start < durationMs) {
    step += 1;
    const keys = ['KeyW', 'KeyD', 'KeyS', 'KeyA'];
    const moveKey = keys[step % keys.length];
    await page.keyboard.down(moveKey);
    await page.mouse.move(width * (0.55 + 0.2 * Math.sin(step)), height * (0.45 + 0.2 * Math.cos(step)));
    await page.mouse.down();
    await page.waitForTimeout(120);
    await page.mouse.up();
    if (step % 4 === 0) {
      await page.keyboard.press('Space');
    }
    // If CRT draft appears, pick card 1 or 2 after a brief showcase beat
    const draftVisible = await page.locator('.rd-draft-card').first().isVisible().catch(() => false);
    if (draftVisible) {
      await page.waitForTimeout(600);
      await page.keyboard.press('Digit1');
    }
    await page.waitForTimeout(280);
    await page.keyboard.up(moveKey);
  }

  const videoPath = await page.video()?.path();
  await context.close();

  if (!videoPath || !fs.existsSync(videoPath)) {
    throw new Error(`Failed to record video for ${outName}`);
  }

  const mp4Path = path.join(MEDIA_DIR, outName);
  if (hasFfmpeg()) {
    execFileSync(
      'ffmpeg',
      [
        '-y',
        '-i',
        videoPath,
        '-c:v',
        'libx264',
        '-pix_fmt',
        'yuv420p',
        '-r',
        '30',
        '-preset',
        'fast',
        '-crf',
        '22',
        '-an',
        '-movflags',
        '+faststart',
        mp4Path,
      ],
      { stdio: 'inherit' },
    );
    console.log(`Saved MP4: ${mp4Path}`);
  } else {
    const webmOut = mp4Path.replace(/\.mp4$/, '.webm');
    fs.copyFileSync(videoPath, webmOut);
    console.log(`ffmpeg not found; saved WebM: ${webmOut}`);
  }
}

async function main() {
  const previewProc = spawn(
    'npx',
    ['vite', 'preview', '--port', String(PREVIEW_PORT), '--strictPort'],
    { cwd: ROOT, stdio: 'ignore' },
  );

  try {
    await waitForServer(PREVIEW_URL);
    const executablePath = findChrome();
    const browser = await chromium.launch({
      ...(executablePath ? { executablePath } : {}),
      headless: true,
      args: ['--no-sandbox', '--disable-dev-shm-usage'],
    });

    await captureCover(browser, 'cover-landscape-1920x1080.png', 1920, 1080, 1);
    await captureCover(browser, 'cover-portrait-800x1200.png', 800, 1200, 1.45);
    await captureCover(browser, 'cover-square-800x800.png', 800, 800, 1.42);

    await captureVideo(browser, 'preview-landscape-16x9.mp4', 1280, 720, 16000);
    await captureVideo(browser, 'preview-portrait-2x3.mp4', 800, 1200, 16000);

    await browser.close();
  } finally {
    previewProc.kill('SIGTERM');
    fs.rmSync(TMP_VIDEO_DIR, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
