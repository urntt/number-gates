import { mkdir } from 'node:fs/promises';
import puppeteer from 'puppeteer-core';

const base = process.env.PLAYTEST_URL ?? 'http://127.0.0.1:5173/';
const outDir = process.env.PLAYTEST_OUT ?? '/opt/cursor/artifacts';
await mkdir(outDir, { recursive: true });

const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH ?? '/usr/local/bin/google-chrome',
  headless: true,
  args: ['--no-sandbox', '--disable-gpu-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'],
});

const page = await browser.newPage();
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2 });
const errors = [];
page.on('pageerror', (err) => errors.push(String(err)));
page.on('console', (msg) => {
  if (msg.type() === 'error') errors.push(msg.text());
});

await page.goto(base, { waitUntil: 'domcontentloaded', timeout: 20000 });
await page.waitForSelector('button[data-act="campaign"]');
await page.screenshot({ path: `${outDir}/r1-01-menu.png` });

await page.click('button[data-act="shop"]');
await page.waitForSelector('h2');
await page.screenshot({ path: `${outDir}/r1-02-shop.png` });
await page.click('button[data-act="back"]');

await page.evaluate(() => {
  window.__NG__.setAutoplay(true);
  window.__NG__.startCampaign(2);
});
await page.waitForFunction(() => window.__NG__.getState().z > 12);
await sleep(600);
await page.mouse.move(80, 520);
await page.mouse.down();
await page.mouse.move(300, 520, { steps: 10 });
await page.mouse.up();
await sleep(400);
await page.screenshot({ path: `${outDir}/r1-03-gates.png` });

await page.evaluate(() => window.__NG__.grantPower(120));
await sleep(500);
await page.screenshot({ path: `${outDir}/r1-04-merged.png` });

await page.evaluate(() => {
  window.__NG__.setAutoplay(true);
  window.__NG__.startCampaign(1);
});
await page.waitForFunction(() => window.__NG__.getState().clashing === true, { timeout: 35000 });
await page.evaluate(() => {
  window.__NG__.pause();
  document.getElementById('pause-sheet')?.remove();
});
await sleep(200);
await page.screenshot({ path: `${outDir}/r1-05-clash.png` });
await page.evaluate(() => window.__NG__.resume());

const levelResults = [];
for (let id = 1; id <= 12; id += 1) {
  await page.evaluate((levelId) => {
    window.__NG__.setAutoplay(true);
    window.__NG__.startCampaign(levelId);
  }, id);
  const outcome = await waitOutcome(page, 110000);
  levelResults.push({ id, ...outcome });
  if (id === 1 || id === 10) {
    await page.screenshot({ path: `${outDir}/r1-level-${id}.png` });
  }
}

await page.evaluate(() => {
  window.__NG__.setAutoplay(true);
  window.__NG__.startEndless(2026);
});
await page.waitForFunction(() => window.__NG__.getState().z > 18);
await sleep(800);
await page.screenshot({ path: `${outDir}/r1-06-endless.png` });

await page.evaluate(() => window.__NG__.pause());
await sleep(200);
await page.screenshot({ path: `${outDir}/r1-07-pause.png` });
await page.evaluate(() => window.__NG__.resume());

await page.evaluate(() => window.__NG__.forceLose());
await page.waitForSelector('button[data-act="primary"]');
await sleep(250);
await page.screenshot({ path: `${outDir}/r1-08-lose.png` });

await page.evaluate(() => {
  window.__NG__.startCampaign(1);
  window.__NG__.forceWin();
});
await page.waitForSelector('button[data-act="primary"]');
await sleep(250);
await page.screenshot({ path: `${outDir}/r1-09-win.png` });

// boss screenshot on a fresh level 1 run near the end if autoplay gets there
await page.evaluate(() => {
  window.__NG__.setAutoplay(true);
  window.__NG__.startCampaign(1);
});
try {
  await page.waitForFunction(() => window.__NG__.getState().bossHp !== null, { timeout: 45000 });
  await page.screenshot({ path: `${outDir}/r1-10-boss.png` });
} catch {
  await page.screenshot({ path: `${outDir}/r1-10-boss-miss.png` });
}

console.log(JSON.stringify({ errors, levelResults }, null, 2));
await browser.close();
if (errors.length) process.exitCode = 1;

async function waitOutcome(page, timeout) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    const state = await page.evaluate(() => window.__NG__.getState());
    if (state.finished) return { result: 'win', z: state.z, count: state.army?.count, peak: state.peak };
    if (state.failed) return { result: 'lose', z: state.z, count: state.army?.count, peak: state.peak };
    if (!state.army && state.mode === 'campaign') {
      // result screen
      const title = await page.$eval('.title', (el) => el.textContent).catch(() => '');
      const lines = await page.$$eval('.result-lines p', (els) => els.map((el) => el.textContent)).catch(() => []);
      if (title?.includes('完成')) return { result: 'win', title, lines };
      if (title?.includes('失败')) return { result: 'lose', title, lines };
    }
    await sleep(250);
  }
  const state = await page.evaluate(() => window.__NG__.getState());
  return { result: 'timeout', z: state.z, count: state.army?.count, failed: state.failed, finished: state.finished };
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
