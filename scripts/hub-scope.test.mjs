import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, existsSync} from 'node:fs';

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const {tools} = JSON.parse(read('tools.json'));

test('the tool hub lists only the seven tools', () => {
  assert.deepEqual(tools.map(t => t.id).sort(),
    ['challenge', 'coin', 'daily-items', 'library', 'log', 'meter', 'tagmaker']);
  for (const tool of tools) {
    assert.notEqual(tool.category, '遊ぶ', tool.id);
    assert.doesNotMatch(tool.url, /yoshi2026s\.github\.io/, tool.id);
  }
});

test('pages use root paths and do not link to GitHub repositories', () => {
  for (const file of ['index.html', 'admin.html', 'run/coin/index.html', 'tag-maker/index.html']) {
    const html = read(file);
    assert.doesNotMatch(html, /github\.com/i, file);
    // Only the pointer to the game hub may mention its old path.
    assert.doesNotMatch(html.replace('https://yoshi2026s.github.io/pococha-tools/', ''), /\/pococha-tools\//, file);
  }
  assert(!existsSync(new URL('../run/wars/index.html', import.meta.url)));
  assert(!existsSync(new URL('../assets/thumbnails/railway-01.webp', import.meta.url)));
});
