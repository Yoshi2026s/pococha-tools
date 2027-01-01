import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync, readFileSync, readdirSync} from 'node:fs';

const root = new URL('../', import.meta.url);
const pages = ['run/wars/index.html', 'run/railway/index.html', 'tag-maker/index.html', 'run/coin/index.html'];
test('the former listing cannot be served or generated from a root document', () => {
  assert.ok(existsSync(new URL('.nojekyll', root)));
  for (const file of readdirSync(root)) {
    assert.doesNotMatch(file, /^(?:index|admin|readme|404)(?:\.|$)/i);
  }
});

test('no list tracker or PWA files remain on the game delivery host', () => {
  for (const file of ['app.js', 'style.css', 'goatcounter-site-visit.js', 'site.webmanifest',
    'favicon.svg', 'sw.js', 'service-worker.js', 'assets/icons']) {
    assert.ok(!existsSync(new URL(file, root)), file);
  }
});

test('all remaining pages link directly to the unified hub without loading removed assets', () => {
  for (const file of pages) {
    const html = readFileSync(new URL(file, root), 'utf8');
    assert.match(html, /href="https:\/\/yoshi2027s\.github\.io\/"/, file);
    assert.doesNotMatch(html, /ゲーム置き場|goatcounter-site-visit|github\.com/i, file);
    for (const [, value] of html.matchAll(/\b(?:href|src)=["']([^"']+)["']/gi)) {
      const url = new URL(value, 'https://yoshi2026s.github.io/pococha-tools/' + file);
      if (url.origin === 'https://yoshi2026s.github.io') {
        assert.match(url.pathname, /^\/pococha-tools\/(?:run\/(?:railway|wars)\/|(?:launch|portrait)\.js$)/, value);
        const asset = url.pathname.slice('/pococha-tools/'.length);
        assert.ok(existsSync(new URL(asset, root)), asset);
      }
    }
  }
});
