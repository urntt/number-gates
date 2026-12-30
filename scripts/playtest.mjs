import { mkdir } from 'node:fs/promises';
import puppeteer from 'puppeteer-core';

const base = process.env.PLAYTEST_URL ?? 'http://127.0.0.1:4173/';
const outDir = process.env.PLAYTEST_OUT ?? '/opt/cursor/artifacts';

await mkdir(outDir, { recursive: true });

const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH ?? '/usr/local/bin/google-chrome',
  headless: true,
  args: [
    '--no-sandbox',
    '--disable-gpu-sandbox',
    '--use-gl=angle',
    '--use-angle=swiftshader',
    '--enable-webgl',
    '--ignore-gpu-blocklist',
  ],
});

const page = await browser.newPage();
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2 });
page.on('pageerror', (err) => {
  console.error('pageerror', err);
});

await page.goto(base, { waitUntil: 'domcontentloaded', timeout: 20000 });
await page.waitForSelector('button[data-act="campaign"]');
await page.screenshot({ path: `${outDir}/01-menu.png` });

await page.evaluate(() => window.__NG__.startCampaign(2));
await page.waitForFunction(() => window.__NG__.getState().z > 8);
await sleep(700);
await page.mouse.move(120, 500);
await page.mouse.down();
await page.mouse.move(250, 500, { steps: 8 });
await page.mouse.up();
await sleep(500);
await page.screenshot({ path: `${outDir}/02-gameplay-gates.png` });

await page.evaluate(() => window.__NG__.startCampaign(1));
await page.waitForFunction(() => {
  const s = window.__NG__.getState();
  return s.z > 26;
});
await page.screenshot({ path: `${outDir}/03-enemies.png` });

await page.evaluate(() => {
  window.__NG__.grantPower(36);
  window.__NG__.setArmyX(0);
});
await sleep(400);
await page.screenshot({ path: `${outDir}/04-merged-units.png` });

await page.evaluate(() => window.__NG__.startEndless(2026));
await page.waitForFunction(() => window.__NG__.getState().z > 10);
await sleep(1200);
await page.screenshot({ path: `${outDir}/05-endless.png` });

await page.evaluate(() => window.__NG__.forceLose());
await page.waitForSelector('button[data-act="primary"]');
await sleep(300);
await page.screenshot({ path: `${outDir}/06-result.png` });

await page.evaluate(() => window.__NG__.startCampaign(1));
await page.waitForFunction(() => window.__NG__.getState().army);
await page.evaluate(() => window.__NG__.forceWin());
await page.waitForSelector('button[data-act="primary"]');
await sleep(300);
await page.screenshot({ path: `${outDir}/07-victory.png` });

const state = await page.evaluate(() => window.__NG__.getState());
console.log(JSON.stringify({ ok: true, state }, null, 2));
await browser.close();

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
