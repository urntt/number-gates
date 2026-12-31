import puppeteer from 'puppeteer-core';

const out = '/opt/cursor/artifacts';
const browser = await puppeteer.launch({
  executablePath: '/usr/local/bin/google-chrome',
  headless: true,
  args: ['--no-sandbox', '--disable-gpu-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage();
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2 });
await page.goto('http://127.0.0.1:5173/', { waitUntil: 'domcontentloaded' });
await page.evaluate(() => localStorage.clear());
await page.reload({ waitUntil: 'domcontentloaded' });
await page.waitForSelector('button[data-act="campaign"]');
await page.screenshot({ path: `${out}/r13-menu.png` });

await page.click('button[data-act="daily"]');
await page.waitForSelector('button[data-act="start"]');
await page.screenshot({ path: `${out}/r13-daily.png` });
await page.click('button[data-act="back"]');

await page.click('button[data-act="awards"]');
await page.waitForSelector('h2');
await page.screenshot({ path: `${out}/r13-awards.png` });
await page.click('button[data-act="back"]');

await page.click('button[data-act="settings"]');
await page.waitForSelector('button[data-lang="en"]');
await page.click('button[data-lang="en"]');
await page.waitForSelector('button[data-lang="en"]');
await page.screenshot({ path: `${out}/r13-settings-en.png` });
await page.click('button[data-act="credits"]');
await page.waitForSelector('h2');
await page.screenshot({ path: `${out}/r13-credits-en.png` });
await page.click('button[data-act="back"]');
await page.click('button[data-act="back"]');
await page.waitForSelector('button[data-act="campaign"]');
await page.screenshot({ path: `${out}/r13-menu-en.png` });

await page.evaluate(() => {
  window.__NG__.setAutoplay(true);
  window.__NG__.startCampaign(2);
});
await page.waitForFunction(() => window.__NG__.getState().z > 20, { timeout: 40000 });
await page.screenshot({ path: `${out}/r13-gates-en.png` });

await page.setViewport({ width: 360, height: 640, deviceScaleFactor: 2 });
await page.evaluate(() => {
  window.__NG__.startCampaign(1);
  window.__NG__.grantPower(80);
});
await page.waitForFunction(() => window.__NG__.getState().bossHp !== null, { timeout: 80000 });
await page.screenshot({ path: `${out}/r13-boss-360.png` });

console.log('ui shots done');
await browser.close();
