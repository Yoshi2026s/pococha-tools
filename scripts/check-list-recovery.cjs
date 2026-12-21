'use strict';
// Check the static site without using stored credentials or the network.
const assert = require('node:assert/strict');
const {join} = require('node:path');
const {existsSync, readFileSync} = require('node:fs');
const {chromium, webkit} = require('playwright');
const base = 'https://review.invalid/pococha-tools/';

async function check(browser, javaScriptEnabled) {
  const page = await browser.newPage({javaScriptEnabled});
  const requests = [];
  await page.route('**/*', route => {
    const request = route.request();
    if (!request.isNavigationRequest()) return route.abort();
    requests.push(request.url());
    const url = new URL(request.url());
    const path = url.pathname.slice('/pococha-tools/'.length) || 'index.html';
    if (!url.href.startsWith(base) || !/^(index|admin)\.html$/.test(path)) return route.abort();
    const file = join(__dirname, '..', path);
    return existsSync(file)
      ? route.fulfill({contentType:'text/html', body:readFileSync(file)})
      : route.fulfill({status:404, contentType:'text/html', body:'Not Found'});
  });
  for (const path of ['', 'index.html', 'admin.html']) {
    requests.length = 0;
    const url = base + path + '?from=old';
    const response = await page.goto(url + '#bookmark');
    assert.equal(response.status(), 404);
    assert.deepEqual(requests, [url]);
    assert.equal(await page.locator('a, script, meta[http-equiv=refresh]').count(), 0);
  }
  await page.close();
}

(async () => {
  const engine = process.argv[2] === 'webkit' ? webkit : chromium;
  const browser = await engine.launch();
  try {
    for (const enabled of [true, false]) await check(browser, enabled);
    console.log(engine.name(), '旧一覧と旧管理ページの削除を確認しました');
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
