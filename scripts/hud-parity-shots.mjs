/**
 * Capture side-by-side Flutter demo vs web HUD states for CI artifacts.
 * Both sides use the same viewport and deviceScaleFactor so frames compare.
 * If https://fannyflows.dev/demo/ is unreachable, web-only shots are kept
 * and Flutter composites are skipped with a warning (job stays green).
 */
import { chromium, devices, webkit } from 'playwright';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { PNG } from 'pngjs';

const require = createRequire(import.meta.url);
const outDir =
  process.env.HUD_PARITY_OUT || path.resolve('artifacts/hud-parity');
const flutterUrl =
  process.env.FLUTTER_DEMO_URL || 'https://fannyflows.dev/demo/';
const webUrl =
  process.env.FANNY_WEB_DEMO_URL || 'http://127.0.0.1:4173/?fanny=1';
const shouldStartServer = !process.env.FANNY_WEB_DEMO_URL;
/** Bound every external wait so CI cannot hang on the Flutter demo. */
const GOTO_MS = Number(process.env.HUD_PARITY_GOTO_MS || 25_000);
const FLUTTER_PROBE_MS = Number(process.env.HUD_PARITY_PROBE_MS || 12_000);
const TOTAL_MS = Number(process.env.HUD_PARITY_TOTAL_MS || 180_000);

fs.mkdirSync(outDir, { recursive: true });

const desktop = { width: 1280, height: 800 };
const phone = { width: 390, height: 844 };
const SCALE = 1;

function compositeSideBySide(leftBuf, rightBuf, outPath) {
  const left = PNG.sync.read(leftBuf);
  const right = PNG.sync.read(rightBuf);
  const gap = 16;
  const labelH = 36;
  const width = left.width + gap + right.width;
  const height = Math.max(left.height, right.height) + labelH;
  const out = new PNG({ width, height });
  for (let y = 0; y < labelH; y++) {
    for (let x = 0; x < width; x++) {
      const i = (width * y + x) << 2;
      out.data[i] = 26;
      out.data[i + 1] = 26;
      out.data[i + 2] = 26;
      out.data[i + 3] = 255;
    }
  }
  const blit = (src, dx, dy) => {
    for (let y = 0; y < src.height; y++) {
      for (let x = 0; x < src.width; x++) {
        const si = (src.width * y + x) << 2;
        const di = (width * (y + dy) + (x + dx)) << 2;
        out.data[di] = src.data[si];
        out.data[di + 1] = src.data[si + 1];
        out.data[di + 2] = src.data[si + 2];
        out.data[di + 3] = src.data[si + 3];
      }
    }
  };
  blit(left, 0, labelH);
  blit(right, left.width + gap, labelH);
  fs.writeFileSync(outPath, PNG.sync.write(out));
}

async function waitForUrl(url, timeoutMs = 90_000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(3_000) });
      if (res.ok || res.status === 404) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 400));
  }
  throw new Error(`Timed out waiting for ${url}`);
}

async function flutterReachable() {
  try {
    const res = await fetch(flutterUrl, {
      signal: AbortSignal.timeout(FLUTTER_PROBE_MS),
      redirect: 'follow',
    });
    return res.ok;
  } catch (error) {
    console.warn(
      `Flutter demo unreachable (${flutterUrl}): ${error.message || error}`,
    );
    return false;
  }
}

function startExampleServer() {
  return spawn('npm', ['run', 'example:dev'], {
    stdio: 'pipe',
    shell: true,
    env: process.env,
  });
}

async function findAmberClick(page) {
  const buf = await page.screenshot();
  const png = PNG.sync.read(buf);
  const { width, height } = png;
  let best = null;
  for (let y = Math.floor(height * 0.45); y < height; y++) {
    for (let x = Math.floor(width * 0.15); x < Math.floor(width * 0.85); x++) {
      const i = (width * y + x) << 2;
      const r = png.data[i];
      const g = png.data[i + 1];
      const b = png.data[i + 2];
      if (r > 170 && g > 120 && g < 210 && b < 130) {
        const score = r - b;
        if (!best || score > best.score) best = { x, y, score };
      }
    }
  }
  return best;
}

async function captureFlutter(browser, viewport, prefix) {
  const page = await browser.newPage({
    viewport,
    deviceScaleFactor: SCALE,
  });
  page.setDefaultTimeout(GOTO_MS);
  try {
    await page.goto(flutterUrl, {
      waitUntil: 'domcontentloaded',
      timeout: GOTO_MS,
    });
  } catch (error) {
    await page.close();
    throw error;
  }
  await page.waitForTimeout(1200);
  const idlePath = path.join(outDir, `${prefix}-flutter-idle.png`);
  await page.screenshot({ path: idlePath, fullPage: false });

  const hit = await findAmberClick(page);
  if (hit) {
    await page.mouse.click(hit.x, hit.y);
    await page.waitForTimeout(2000);
  }
  const runningPath = path.join(outDir, `${prefix}-flutter-running.png`);
  await page.screenshot({ path: runningPath, fullPage: false });
  await page.waitForTimeout(3500);
  const latePath = path.join(outDir, `${prefix}-flutter-late.png`);
  await page.screenshot({ path: latePath, fullPage: false });
  await page.close();
  return { idlePath, runningPath, latePath };
}

async function captureWeb(browser, viewport, prefix, useWebkitDevice) {
  const context = useWebkitDevice
    ? await browser.newContext({
        ...devices['iPhone 13'],
        viewport,
        deviceScaleFactor: SCALE,
        hasTouch: true,
        isMobile: true,
      })
    : await browser.newContext({ viewport, deviceScaleFactor: SCALE });
  const page = await context.newPage();
  page.setDefaultTimeout(GOTO_MS);
  await page.goto(webUrl, { waitUntil: 'domcontentloaded', timeout: GOTO_MS });
  await page.waitForFunction(() => Boolean(window.fannyExample), null, {
    timeout: 30_000,
  });

  const idlePath = path.join(outDir, `${prefix}-web-idle.png`);
  await page.screenshot({ path: idlePath, fullPage: false });

  await page.evaluate(() => {
    window.fannyExample.setPace('follow');
    window.fannyExample.pause();
  });
  const pending = page.evaluate(() => window.fannyExample.runAll());
  await page.waitForSelector('[data-fanny-hud]', { state: 'visible' });
  await page.waitForTimeout(300);
  const pausedPath = path.join(outDir, `${prefix}-web-paused.png`);
  await page.screenshot({ path: pausedPath, fullPage: false });

  await page.getByRole('button', { name: 'Tools' }).click();
  await page.waitForTimeout(200);
  const toolsPath = path.join(outDir, `${prefix}-web-tools.png`);
  await page.screenshot({ path: toolsPath, fullPage: false });

  await page.getByRole('button', { name: 'Follow' }).click();
  await page.waitForTimeout(200);
  // Still paused on the first step: highlight must cover the email input,
  // not the whole login form (that belongs to a later waitFor step).
  await page.waitForFunction(
    () => {
      const host = document.querySelector('[data-fanny-hud]');
      const root = host && host.shadowRoot;
      if (!root) return false;
      const box = root.querySelector('[data-hud-highlight]');
      const email = document.querySelector('[data-testid="email"]');
      if (!box || box.hasAttribute('hidden') || !email) return false;
      const text = root.textContent || '';
      if (!/Email/i.test(text)) return false;
      const br = box.getBoundingClientRect();
      const er = email.getBoundingClientRect();
      const form = document.querySelector('[data-testid="login-form"]');
      const fr = form ? form.getBoundingClientRect() : null;
      // Ring should track the input, not stretch to the form bounds.
      if (fr && br.height > fr.height * 0.7) return false;
      return (
        br.width > 0 &&
        br.height > 0 &&
        Math.abs(br.left + br.width / 2 - (er.left + er.width / 2)) < 24 &&
        Math.abs(br.top + br.height / 2 - (er.top + er.height / 2)) < 24
      );
    },
    null,
    { timeout: 20_000 },
  );
  await page.waitForTimeout(120);
  const runningPath = path.join(outDir, `${prefix}-web-running.png`);
  await page.screenshot({ path: runningPath, fullPage: false });

  await page.getByRole('button', { name: 'Resume' }).click();
  await pending;
  await page.waitForTimeout(250);
  const finishedPath = path.join(outDir, `${prefix}-web-finished.png`);
  await page.screenshot({ path: finishedPath, fullPage: false });
  await context.close();
  return { idlePath, pausedPath, toolsPath, runningPath, finishedPath };
}

async function main() {
  const started = Date.now();
  const deadline = () => {
    if (Date.now() - started > TOTAL_MS) {
      throw new Error(`HUD parity shots exceeded ${TOTAL_MS}ms budget`);
    }
  };

  try {
    require.resolve('pngjs');
  } catch {
    console.error('pngjs is required; install it as a devDependency');
    process.exit(1);
  }

  let server;
  if (shouldStartServer) {
    server = startExampleServer();
    await waitForUrl('http://127.0.0.1:4173/?fanny=0');
  }

  const chrome = await chromium.launch();
  const notes = [];
  try {
    deadline();
    const webDesktop = await captureWeb(chrome, desktop, 'desktop', false);
    fs.copyFileSync(
      webDesktop.toolsPath,
      path.join(outDir, 'desktop-web-tools.png'),
    );
    fs.copyFileSync(
      webDesktop.pausedPath,
      path.join(outDir, 'desktop-web-paused.png'),
    );

    if (await flutterReachable()) {
      try {
        deadline();
        const flutterDesktop = await captureFlutter(chrome, desktop, 'desktop');
        compositeSideBySide(
          fs.readFileSync(flutterDesktop.runningPath),
          fs.readFileSync(webDesktop.runningPath),
          path.join(outDir, 'desktop-running-side-by-side.png'),
        );
        compositeSideBySide(
          fs.readFileSync(flutterDesktop.latePath),
          fs.readFileSync(webDesktop.finishedPath),
          path.join(outDir, 'desktop-end-side-by-side.png'),
        );
        compositeSideBySide(
          fs.readFileSync(flutterDesktop.idlePath),
          fs.readFileSync(webDesktop.idlePath),
          path.join(outDir, 'desktop-idle-side-by-side.png'),
        );
      } catch (error) {
        notes.push(`Flutter desktop capture failed: ${error.message || error}`);
        console.warn(notes[notes.length - 1]);
      }
    } else {
      notes.push('Skipped Flutter side (demo unreachable)');
    }

    deadline();
    let webPhone;
    try {
      const wk = await webkit.launch();
      webPhone = await captureWeb(wk, phone, 'iphone', true);
      await wk.close();
    } catch (error) {
      notes.push(`WebKit iPhone capture failed: ${error.message || error}`);
      console.warn(notes[notes.length - 1]);
    }

    if (webPhone && (await flutterReachable())) {
      try {
        deadline();
        const flutterPhone = await captureFlutter(chrome, phone, 'iphone');
        compositeSideBySide(
          fs.readFileSync(flutterPhone.runningPath),
          fs.readFileSync(webPhone.runningPath),
          path.join(outDir, 'iphone-running-side-by-side.png'),
        );
        compositeSideBySide(
          fs.readFileSync(flutterPhone.latePath),
          fs.readFileSync(webPhone.finishedPath),
          path.join(outDir, 'iphone-end-side-by-side.png'),
        );
      } catch (error) {
        notes.push(`Flutter iPhone capture failed: ${error.message || error}`);
        console.warn(notes[notes.length - 1]);
      }
    }

    const manifest = {
      flutterUrl,
      webUrl,
      viewport: { desktop, phone, deviceScaleFactor: SCALE },
      outDir,
      notes,
      files: fs.readdirSync(outDir).sort(),
    };
    fs.writeFileSync(
      path.join(outDir, 'manifest.json'),
      JSON.stringify(manifest, null, 2),
    );
    console.log('HUD parity shots written to', outDir);
    console.log(manifest.files.join('\n'));
    if (notes.length) console.log('Notes:\n' + notes.join('\n'));
  } finally {
    await chrome.close().catch(() => {});
    if (server) server.kill('SIGTERM');
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
