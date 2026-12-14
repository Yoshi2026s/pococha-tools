import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';

const read = path => readFileSync(new URL('../' + path, import.meta.url));
const {tools} = JSON.parse(read('tools.json'));
for (const {id, previews = []} of tools) {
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
