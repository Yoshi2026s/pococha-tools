'use strict';
// Browser check for the Yoshi2027s hub on a phone-sized screen. Every request is
// answered locally: the hub at https://yoshi2027s.github.io/, the gateway status
// and catalog with every tool public, and the gateway pages from files given on
// the command line (the exact bytes the gateway is to serve). Nothing is sent out.
// Usage: node scripts/check-launch-mobile.cjs <coin.html> <tagmaker.html> [webkit] [screenshot-dir]
const assert = require('node:assert/strict');
const {join} = require('node:path');
const {readFileSync, mkdirSync} = require('node:fs');
const {createHash} = require('node:crypto');
const {chromium, webkit} = require('playwright');

const [coinFile, tagFile, engineName = 'chromium', shots] = process.argv.slice(2);
const hub = 'https://yoshi2027s.github.io';
const gateway = 'https://yoshi1012-play.freefreelife2000.chatgpt.site';
const root = join(__dirname, '..');
const pages = {coin: readFileSync(coinFile), tagmaker: readFileSync(tagFile)};
const sha = bytes => createHash('sha256').update(bytes).digest('base64');
const launch = readFileSync(join(root, 'launch.js'), 'utf8');
for (const [id, bytes] of Object.entries(pages)) assert.ok(launch.includes('"' + sha(bytes) + '"'), id + ' digest is not pinned');
const ids = ['meter', 'challenge', 'library', 'log', 'tagmaker', 'coin', 'daily-items'];
const types = {html: 'text/html', js: 'text/javascript', css: 'text/css', json: 'application/json',
  png: 'image/png', webp: 'image/webp', svg: 'image/svg+xml', webmanifest: 'application/manifest+json'};

async function context(browser) {
  const ctx = await browser.newContext({viewport: {width: 390, height: 844}, hasTouch: true, isMobile: engineName !== 'webkit' ? true : undefined,
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1'});
  const blocked = [];
  await ctx.route('**/*', route => {
    const url = new URL(route.request().url());
    const allow = {'Access-Control-Allow-Origin': hub};
    if (url.origin === gateway) {
      if (url.pathname === '/status') return route.fulfill({json: {visible: ids}, headers: allow});
      const m = /^\/(coin|tagmaker)\/index\.html$/.exec(url.pathname);
      if (m) return route.fulfill({body: pages[m[1]], contentType: 'text/html', headers: allow});
      return route.fulfill({status: 404, headers: allow});
    }
    if (url.hostname === 'pococha-comment-access.freefreelife2000.chatgpt.site' && url.pathname === '/api/catalog')
      return route.fulfill({json: {tools: [{id: 'answers', enabled: true}, {id: 'comments-library', enabled: true}]}, headers: allow});
    if (url.origin !== hub) { blocked.push(url.origin); return route.abort(); }
    let file = decodeURIComponent(url.pathname).slice(1);
    if (file === '' || file.endsWith('/')) file += 'index.html';
    if (file.includes('..')) return route.abort();
    try {
      return route.fulfill({body: readFileSync(join(root, file)), contentType: types[file.split('.').pop()] || 'application/octet-stream'});
    } catch { return route.fulfill({status: 404}); }
  });
  return {ctx, blocked};
}

async function noOverflow(page, label) {
  const wide = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  assert.ok(wide <= 1, label + ' overflows by ' + wide + 'px');
}

(async () => {
  const browser = await (engineName === 'webkit' ? webkit : chromium).launch();
  try {
    const {ctx, blocked} = await context(browser);
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(String(e)));
    await page.goto(hub + '/');
    await page.waitForFunction(() => document.querySelectorAll('.card').length === 7 && !document.querySelector('#status').textContent);
    assert.deepEqual(await page.$$eval('.card', cards => cards.map(c => c.dataset.id)).then(x => x.sort()), [...ids].sort());
    assert.equal(await page.locator('a.card-bottom').count(), 7);
    assert.equal(await page.locator('[data-category="遊ぶ"]').count(), 0);
    const links = Object.fromEntries(await page.$$eval('.card', cards => cards.map(c => [c.dataset.id, c.querySelector('a.card-bottom')?.href])));
    assert.equal(links.coin, hub + '/run/coin/');
    assert.equal(links.tagmaker, hub + '/tag-maker/');
    assert.equal(links.meter, hub + '/poco-meter/');
    assert.equal(links.log, gateway + '/log/');
    assert.equal(links['daily-items'], gateway + '/daily-items/');
    assert.equal(links.challenge, 'https://pococha-challenge.freefreelife2000.chatgpt.site/');
    assert.equal(links.library, 'https://pococha-comment-library.freefreelife2000.chatgpt.site/');
    assert.equal(await page.getAttribute('.hub-move a', 'href'), 'https://yoshi2026s.github.io/');
    assert.equal(await page.getAttribute('.admin-link', 'href'), 'admin.html');
    assert.equal(await page.locator('a[href*="github.com"]').count(), 0);
    // Main actions are at least 44px (48px for the new links).
    for (const selector of ['a.card-bottom', '.filter', 'label.search', '.hub-move a']) {
      const heights = await page.$$eval(selector, els => els.map(e => e.getBoundingClientRect().height));
      assert.ok(heights.length && heights.every(h => h >= 44), selector + ' ' + heights);
    }
    assert.ok((await page.locator('.hub-move a').boundingBox()).height >= 48);
    await noOverflow(page, 'hub');
    if (shots) { mkdirSync(shots, {recursive: true}); await page.screenshot({path: join(shots, engineName + '-hub.png'), fullPage: false}); }
    // Zoom view opens on tap and keeps the position.
    await page.locator('#tool-coin .preview-open').first().click();
    await page.waitForSelector('#preview-dialog[open]');
    await page.click('#viewer-zoom-in');
    assert.equal(await page.textContent('#viewer-zoom-level'), '150%');
    await page.click('#viewer-close');

    // Coin calculator: launched from the gateway copy, official host, saving survives a reload.
    await page.goto(hub + '/run/coin/');
    await page.waitForFunction(() => !document.querySelector('[role=status]') || document.title !== '自作ツール置き場');
    await page.waitForTimeout(800);
    assert.equal(await page.locator('.unofficial-banner').count(), 0, 'coin shows the unofficial copy banner');
    const coinHtml = await page.content();
    assert.ok(coinHtml.includes('https://yoshi2027s.github.io/run/coin/'));
    assert.ok(await page.locator('a.tools-home[href="https://yoshi2027s.github.io/"]').count() === 1);
    await noOverflow(page, 'coin');
    if (shots) await page.screenshot({path: join(shots, engineName + '-coin.png')});
    await page.evaluate(() => localStorage.setItem('pococha-check-probe', 'kept'));
    const before = await page.evaluate(() => Object.keys(localStorage).sort());
    await page.reload();
    await page.waitForTimeout(800);
    assert.equal(await page.evaluate(() => localStorage.getItem('pococha-check-probe')), 'kept');
    const after = await page.evaluate(() => Object.keys(localStorage).sort());
    for (const key of before) assert.ok(after.includes(key), 'lost ' + key);
    assert.equal(await page.locator('.unofficial-banner').count(), 0);

    // Tag maker: launched, icons from this hub, no old hub address.
    await page.goto(hub + '/tag-maker/');
    await page.waitForTimeout(800);
    const tagHtml = await page.content();
    assert.ok(!tagHtml.includes('yoshi2026s.github.io'));
    for (const icon of ['/assets/icons/yoshi-tools-32.png', '/assets/icons/yoshi-tools-apple-180.png']) {
      assert.ok(tagHtml.includes(hub + icon), icon);
      assert.equal(await page.evaluate(u => fetch(u).then(r => r.status), hub + icon), 200, icon);
    }
    await noOverflow(page, 'tag maker');
    if (shots) await page.screenshot({path: join(shots, engineName + '-tagmaker.png')});

    assert.deepEqual(errors, []);
    console.log(engineName, 'launch check passed; blocked origins:', [...new Set(blocked)].join(' ') || 'none');
    await ctx.close();
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
