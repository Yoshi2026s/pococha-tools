import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, existsSync} from 'node:fs';

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const {tools} = JSON.parse(read('tools.json'));

test('the game hub lists only the four games', () => {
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
    assert.doesNotMatch(html, /launch\.js|<script/i, file);
    assert.match(html, /https:\/\/yoshi2027s\.github\.io\//, file);
  }
  assert(!existsSync(new URL('../assets/thumbnails/coin-01.webp', import.meta.url)));
});
