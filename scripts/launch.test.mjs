import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {runInNewContext} from 'node:vm';

const code = readFileSync(new URL('../launch.js', import.meta.url), 'utf8');
const gateway = 'https://yoshi1012-play.freefreelife2000.chatgpt.site/';
const sha = text => createHash('sha256').update(text).digest('base64');
const pins = JSON.parse(code.match(/const files = (\{[\s\S]*?\n\});/)[1]);
// Digests of the gateway copies that Codex staged for this hub (candidate first, current second).
const expected = {
  coin: ['iQ+1U1ws3Ywj1XvROVRLkuSzW9RTGDfWzhdBITMfZSA=', 'zGeB37SoMl04CFKpRjyha4b1lKRCoNC14J3DJRN9Vxk='],
  tagmaker: ['2h1yTnwF4xuT9S399dWONMuMQIXHUY5yNBY/pKU/IXM=', 'mTOwixIgHRWb/9fuTJMCFbFulJM//LD42ayM57wEhnM=']
};

// Runs launch.js with a mocked gateway. `pin` replaces one pinned digest so that
// small fixture bodies can stand in for the real pages.
async function run(id, {body = '', status = 200, path = '/run/' + id + '/', pin} = {}) {
  const source = pin ? code.replace(pin, sha(body)) : code;
  const requests = [], written = [];
  const line = {textContent: ''};
  runInNewContext(source, {
    URL, TextDecoder, AbortSignal, btoa, crypto: globalThis.crypto,
    location: new URL('https://yoshi2027s.github.io' + path),
    document: {body: {dataset: {tool: id}}, querySelector: () => line, open() {}, close() {}, write: html => written.push(html)},
    window: {addEventListener() {}},
    async fetch(url, options) {
      requests.push({url, options});
      const bytes = new TextEncoder().encode(body);
      return {status, ok: status === 200, arrayBuffer: async () => bytes.buffer};
    }
  });
  for (let i = 0; i < 20; i++) await new Promise(resolve => setImmediate(resolve));
  return {requests, written, status: line.textContent};
}

test('only the coin calculator and the tag maker are pinned, with the staged digests', () => {
  assert.deepEqual(Object.keys(pins).sort(), ['coin', 'tagmaker']);
  for (const id of Object.keys(expected)) assert.deepEqual(pins[id], {'index.html': expected[id]}, id);
});

test('a pinned page is read from the gateway without credentials or redirects', async () => {
  const body = '<p>tag</p>';
  const r = await run('tagmaker', {body, pin: expected.tagmaker[0]});
  assert.deepEqual(r.requests.map(x => x.url), [gateway + 'tagmaker/index.html']);
  assert.equal(r.requests[0].options.credentials, 'omit');
  assert.equal(r.requests[0].options.redirect, 'error');
  assert.equal(r.requests[0].options.cache, 'no-store');
  assert.deepEqual(r.written, [body]);
});

test('the copy served before the gateway switch is still accepted', async () => {
  for (const id of ['coin', 'tagmaker']) {
    const body = "<script>k='pococha-rights-v13:'+location.pathname</script>";
    assert.equal((await run(id, {body, pin: expected[id][1]})).written.length, 1, id);
  }
});

test('changed bytes, hidden tools, failures and unknown ids never run', async () => {
  const changed = await run('coin', {body: 'changed'});
  assert.deepEqual(changed.written, []);
  assert.match(changed.status, /配信状態を確認できません/);
  assert.equal((await run('tagmaker', {status: 404})).status, '現在非公開です。');
  assert.deepEqual((await run('tagmaker', {status: 503})).written, []);
  for (const id of ['wars', 'railway', 'meter', '__proto__', 'constructor', 'hasOwnProperty'])
    assert.deepEqual((await run(id, {body: 'x'})).written, [], id);
});

test('the coin page keeps the storage key it has always used', async () => {
  const body = "<script>k='pococha-rights-v13:'+location.pathname</script>";
  const plain = await run('coin', {body, pin: expected.coin[0]});
  assert.match(plain.written[0], /'pococha-rights-v13:\/pococha-coin-calculator\/'/);
  const explicit = await run('coin', {body, pin: expected.coin[0], path: '/run/coin/index.html'});
  assert.match(explicit.written[0], /'pococha-rights-v13:\/pococha-coin-calculator\/index\.html'/);
  // A build without the key is refused rather than sharing storage with another page.
  assert.deepEqual((await run('coin', {body: '<p>no key</p>', pin: expected.coin[0]})).written, []);
});
