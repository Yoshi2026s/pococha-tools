'use strict';
// Browser regression check. Route all requests locally, including visibility and analytics.
const assert = require('node:assert/strict');
const {join} = require('node:path');
const {chromium, webkit} = require('playwright');
const {tools} = require('../tools.json');

async function check(browser) {
  const page = await browser.newPage({viewport: {width: 360, height: 740}, hasTouch: true});
  const base = 'https://hub.invalid/';
  const calls = {status: 0, catalog: 0, list: 0};
  let failList = true;
  let failStatus = true;
  let catalog = [{id: 'answers', enabled: true}];
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.pathname === '/status') {
      calls.status++;
      return failStatus ? route.fulfill({status: 503}) : route.fulfill({json: {visible: ['meter']}});
    }
    if (url.pathname === '/api/catalog') {
      calls.catalog++;
      return route.fulfill({json: {tools: catalog}});
    }
    if (url.origin !== new URL(base).origin) return route.abort();
    if (url.pathname === '/tools.json') {
      calls.list++;
      if (failList) return route.fulfill({status: 503});
    }
    const file = url.pathname.slice(1) || 'index.html';
    if (!/^(index\.html|app\.js|style\.css|tools\.json|assets\/thumbnails\/[a-z0-9-]+\.webp)$/.test(file)) return route.abort();
    return route.fulfill({path: join(__dirname, '..', file)});
  });
  const retry = page.locator('#retry');
  const idle = () => page.waitForFunction(() => !document.querySelector('#retry').hasAttribute('aria-disabled'));
  const focus = () => page.evaluate(() => document.activeElement.id);
  await page.goto(base);
  await retry.waitFor();
  await page.fill('#search', 'メーター');
  assert.equal(await page.isVisible('#empty-results'), false);
  await retry.press('Enter');
  await idle();
  assert.equal(await focus(), 'retry');
  failList = false;
  await retry.press('Enter');
  await idle();
  assert.equal(await page.locator('.card').count(), 1);
  assert.equal(await page.locator('#tool-meter a').count(), 0);
  assert.equal(await retry.innerText(), '配信状態を再確認');

  // A partial catalog becomes complete, revoking an earlier permission.
  catalog = [{id: 'answers', enabled: false}, {id: 'comments-library', enabled: true}];
  await page.fill('#search', '');
  assert.equal(await page.locator('#tool-challenge a.card-bottom').count(), 1);
  await retry.press('Enter');
  await idle();
  assert.equal(await page.locator('#tool-challenge a').count(), 0);
  assert.equal(await page.locator('#tool-library a.card-bottom').count(), 1);

  await page.fill('#search', 'めーたー');
  await page.locator('.gallery-arrow').last().click();
  const before = {...calls};
  failStatus = false;
  await retry.evaluate(button => { button.focus(); button.click(); button.click(); });
  await idle();
  assert.deepEqual(calls, {...before, status: before.status + 1});
  assert.equal(await focus(), 'tools-title');
  assert.equal(await retry.isHidden(), true);
  assert.equal(await page.inputValue('#search'), 'めーたー');
  assert.match(await page.innerText('.gallery-count'), /^2 /);
  assert.equal(await page.locator('#tool-meter a.card-bottom').count(), 1);
  assert.equal(await page.locator('[data-category="遊ぶ"]').count(), 0);
  await page.fill('#search', '該当なし');
  await page.tap('#clear-filters');
  assert.equal(await focus(), 'search');
  assert.equal(await page.locator('.card').count(), tools.length);
  assert.equal(await page.locator('a.card-bottom').count(), 2);
  assert.equal(await page.locator('.hub-move a').getAttribute('href'), 'https://yoshi2026s.github.io/pococha-tools/');
}

(async () => {
  const engine = process.argv[2] === 'webkit' ? webkit : chromium;
  const browser = await engine.launch();
  try {
    await check(browser);
    console.log(engine.name(), '一覧の再試行と絞り込みを確認しました');
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
