import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, existsSync} from 'node:fs';

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const {tools} = JSON.parse(read('tools.json'));

test('the game registry contains only the four games', () => {
  assert.deepEqual(tools.map(t => t.id).sort(), ['quest', 'railway', 'town', 'wars']);
  for (const tool of tools) assert.equal(tool.category, '遊ぶ', tool.id);
});

test('pages do not link to GitHub repositories', () => {
  for (const file of ['index.html', 'admin.html', 'run/wars/index.html', 'run/railway/index.html',
    'run/coin/index.html', 'tag-maker/index.html']) {
    assert.doesNotMatch(read(file), /github\.com/i, file);
  }
});

test('old tool URLs only point to the new tool hub', () => {
  for (const file of ['run/coin/index.html', 'tag-maker/index.html']) {
    const html = read(file);
    assert.doesNotMatch(html, /launch\.js|<script|ゲーム置き場|href="\/pococha-tools\/"/i, file);
    assert.match(html, /https:\/\/yoshi2027s\.github\.io\//, file);
  }
  assert(!existsSync(new URL('../assets/thumbnails/coin-01.webp', import.meta.url)));
});

test('the gateway-injected counter keeps an integrity value the gateway already allows', async () => {
  const {createHash} = await import('node:crypto');
  // The gateway adds this file to log, quest and town with these SRI values.
  // Changing visitor-count.js needs a gateway update first.
  const allowed = ['jWzJpoBqi6Gr21jZJeM7hN+0ZPrW6Q/MYFG7bZO21EnD/L1JgHBuoRPahFmp7m7t',
    'U56dxOAGWlccMnwYxfvNw02iOSF3XRnDC9U9GwBkjir0wEfi8vxnl5Mu5oeeUih0'];
  const digest = createHash('sha384').update(readFileSync(new URL('../visitor-count.js', import.meta.url))).digest('base64');
  assert.ok(allowed.includes(digest), digest);
});

test('retired pages go directly to the corresponding hub pages without tracking', () => {
  for (const [file, path] of [['index.html', ''], ['admin.html', 'admin.html']]) {
    const html = read(file);
    const destination = 'https://yoshi2027s.github.io/' + path;
    assert.ok(html.includes('<meta http-equiv="refresh" content="0;url=' + destination + '">'));
    assert.ok(html.includes('<meta name="referrer" content="no-referrer">'));
    assert.ok(html.includes('<a href="' + destination + '">'));
    assert.doesNotMatch(html, /<script|goatcounter|ゲーム置き場|<form|<iframe/i);
  }
});
