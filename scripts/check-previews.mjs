import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';

const read = path => readFileSync(new URL('../' + path, import.meta.url));
const {tools} = JSON.parse(read('tools.json'));
// Only the pre-existing integrations have their own start URL.
const existing = new Set(['meter','tagmaker','coin','railway','wars','library','challenge']);
const reserved = new Set(['status','control','settings','constructor','moe-photo-watch']);
const seenIds = new Set();
for (const {id, name, url, ownerOnly, public:published, previews = []} of tools) {
  assert(typeof id === 'string' && id.length <= 40 && /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/.test(id));
  assert(!seenIds.has(id) && !reserved.has(id), '使用できないIDまたは重複 ' + id);
  seenIds.add(id);
  assert(typeof name === 'string' && name.trim() && name.length <= 120);
  if (!existing.has(id)) {
    assert(ownerOnly === true && published === false, id + ' は本人限定で登録してください');
    assert.equal(url, 'https://yoshi1012-' + id + '.freefreelife2000.chatgpt.site/');
  }
  assert(previews.length >= 9 && previews.length <= 10, id + ' の参考写真は9〜10枚にしてください');
  const seen = new Set();
  for (const {src, caption} of previews) {
    assert.match(src, /^assets\/thumbnails\/[a-z0-9-]+\.webp$/);
    assert(caption?.trim(), src + ' の説明がありません');
    const image = read(src);
    assert.equal(image.toString('ascii', 0, 4), 'RIFF', src);
    assert.equal(image.toString('ascii', 8, 12), 'WEBP', src);
    const hash = createHash('sha256').update(image).digest('hex');
    assert(!seen.has(hash), src + ' は同じツール内の別の画像と重複しています');
    seen.add(hash);
  }
}
console.log(tools.length + '件の参考写真を確認しました');
