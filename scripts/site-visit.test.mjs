import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const code = readFileSync(new URL('../goatcounter-site-visit.js', import.meta.url), 'utf8');

function open(url) {
  const appended = [];
  const window = {addEventListener() {}};
  window.self = window.top = window;
  const document = {
    head: {append: el => appended.push(el)},
    createElement: () => ({dataset: {}, addEventListener() {}}),
    querySelector: () => null, addEventListener() {}, visibilityState: 'visible'
  };
  runInNewContext(code, {URL, window, document, location: new URL(url), setTimeout() {}, clearTimeout() {},
    localStorage: {getItem: () => null, setItem() {}, removeItem() {}},
    navigator: {userAgent: 'Mozilla/5.0 (iPhone)'}});
  return appended;
}

test('game list counter stays paused until yoshi1012-games is confirmed', () => {
  for (const url of ['https://yoshi2026s.github.io/pococha-tools/', 'https://yoshi2026s.github.io/pococha-tools/index.html',
    'https://yoshi2026s.github.io/', 'https://yoshi2026s.github.io/pococha-tools/admin.html', 'http://localhost:8080/pococha-tools/'])
    assert.equal(open(url).length, 0, url);
  assert.match(code, /endpoint: null\}/);
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.doesNotMatch(html, /data-goatcounter|gc\.zgo\.at/);
});

test('when resumed, it loads only on the official list page', () => {
  const resumed = code.replace('endpoint: null}', "endpoint: 'https://yoshi1012-games.goatcounter.com/count'}");
  assert.notEqual(resumed, code);
  const run = url => {
    const appended = [];
    const window = {addEventListener() {}};
    window.self = window.top = window;
    runInNewContext(resumed, {URL, window, location: new URL(url), setTimeout() {}, clearTimeout() {},
      document: {head: {append: el => appended.push(el)}, createElement: () => ({dataset: {}, addEventListener() {}}),
        querySelector: () => null, addEventListener() {}, visibilityState: 'visible'},
      localStorage: {getItem: () => null, setItem() {}, removeItem() {}}, navigator: {userAgent: 'Mozilla/5.0'}});
    return appended;
  };
  assert.equal(run('https://yoshi2026s.github.io/pococha-tools/').length, 1);
  for (const url of ['https://yoshi2026s.github.io/', 'https://yoshi2026s.github.io/pococha-tools/run/wars/',
    'https://yoshi2027s.github.io/pococha-tools/']) assert.equal(run(url).length, 0, url);
});
