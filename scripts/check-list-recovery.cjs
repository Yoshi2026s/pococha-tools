'use strict';
// Exercise old bookmarks without accessing live services.
const assert = require('node:assert/strict');
const {join} = require('node:path');
const {chromium, webkit} = require('playwright');

async function check(browser, javaScriptEnabled) {
  const page = await browser.newPage({javaScriptEnabled});
  const old = 'https://yoshi2026s.github.io/pococha-tools/';
  const hub = 'https://yoshi2027s.github.io/';
  const visits = [];
  await page.route('**/*', route => {
    const req = route.request();
    const url = new URL(req.url());
    if (url.href === 'https://example.org/') return route.fulfill({contentType:'text/html', body:'start'});
    visits.push([url.href, req.headers().referer]);
    const path = url.pathname.slice('/pococha-tools/'.length) || 'index.html';
    if (url.href.startsWith(old) && ['index.html','admin.html'].includes(path))
      return route.fulfill({path:join(__dirname, '..', path), contentType:'text/html'});
    if (url.href === hub || url.href === hub + 'admin.html')
      return route.fulfill({contentType:'text/html', body:'destination'});
    return route.abort();
  });
  for (const path of ['', 'index.html', 'admin.html']) {
    const target = hub + (path === 'admin.html' ? path : '');
    await page.goto('https://example.org/');
    visits.length = 0;
    await page.goto(old + path + '?from=old#bookmark', {waitUntil:'commit'});
    await page.waitForURL(target, {timeout:6000});
    assert.equal(page.url(), target);
    assert.deepEqual(visits, [[old + path + '?from=old', undefined], [target, undefined]]);
    await page.goBack();
    assert.equal(page.url(), 'https://example.org/');
  }
  await page.close();
}

(async () => {
  const engine = process.argv[2] === 'webkit' ? webkit : chromium;
  const browser = await engine.launch();
  try {
    for (const enabled of [true, false]) await check(browser, enabled);
    console.log(engine.name(), '旧入口の転送・引数の除外・戻る操作を確認しました');
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
