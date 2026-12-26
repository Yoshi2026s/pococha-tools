import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {runInNewContext} from 'node:vm';

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const code = read('launch.js');
const names = {railway: 'ポコチャ電鉄', wars: 'スマホウォーズ'};

// Runs launch.js with a mocked gateway. The slow notice is fired by hand.
async function run(id, {status = 200, body = 'changed', approve = false} = {}) {
  const digest = createHash('sha256').update(body).digest('base64');
  const source = approve ? code.replace(/("railway": \{[\s\S]*?"index\.html": ")[^"]+/, (_, head) => head + digest) : code;
  const line = {textContent: ''}, again = {hidden: true}, timers = new Map(), written = [];
  let waiting = '';
  await runInNewContext(source, {
    URL, Blob, TextDecoder, AbortSignal, btoa, crypto: globalThis.crypto,
    location: new URL('https://yoshi2026s.github.io/pococha-tools/run/' + id + '/'),
    document: {body: {dataset: {tool: id}}, querySelector: q => q === '[role=status]' ? line : q === 'button[hidden]' ? again : null,
      open() {}, close() {}, write: html => written.push(html)},
    window: {addEventListener() {}},
    setTimeout: (call, ms) => { timers.set(1, {call, ms}); return 1; }, clearTimeout: key => timers.delete(key),
    async fetch() {
      const {call, ms} = timers.get(1);
      assert.equal(ms, 8000); call(); waiting = line.textContent;
      const bytes = new TextEncoder().encode(body);
      return {status, ok: status === 200, arrayBuffer: async () => bytes.buffer};
    }
  });
  assert.equal(timers.size, 0, 'the slow notice must never fire after the game or a refusal is shown');
  return {waiting, written, status: line.textContent, retry: !again.hidden};
}

test('a failed or changed game never runs and offers to open again', async () => {
  for (const id of Object.keys(names)) for (const status of [200, 503]) {
    const r = await run(id, {status});
    assert.match(r.waiting, /このままお待ちください/);
    assert.match(r.status, /配信状態を確認できません/);
    assert.deepEqual([r.written, r.retry], [[], true], id + ' ' + status);
  }
});

test('a hidden game is reported without the button, and an approved one starts', async () => {
  for (const id of Object.keys(names)) {
    const r = await run(id, {status: 404});
    assert.deepEqual([r.written, r.status, r.retry], [[], '現在非公開です。', false], id);
  }
  const started = await run('railway', {body: '<head></head><p>game</p>', approve: true});
  assert.deepEqual([started.written.length, started.retry], [1, false]);
});

test('the waiting pages name the game and carry the retry button', () => {
  for (const [id, name] of Object.entries(names)) {
    const html = read('run/' + id + '/index.html');
    assert.ok(html.includes('<title>' + name + '</title>'));
    assert.ok(html.includes('<p role="status">' + name + 'を開いています…</p>'));
    assert.match(html, /<button type="button" hidden onclick="location\.reload\(\)"[^>]*min-height:48px/);
  }
});
