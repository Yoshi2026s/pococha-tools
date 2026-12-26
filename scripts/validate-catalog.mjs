import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';

// Tools are registered in the hub's own repository; only games belong here.
export function validateGameCategory(category) {
  assert(category === '遊ぶ', 'カテゴリは「遊ぶ」だけです。ツールは自作ツール置き場の開発元に登録してください');
}

export function validateCatalog(tools, read) {
  // Only these two games have their own start URL.
  const existing = new Set(['railway','wars']);
  // Keep the hub's tools, retired entries and gateway paths out of the game registry.
  const reserved = new Set(['status','control','settings','constructor','moe-photo-watch','profile','record','sun','play','admin',
    'meter','tagmaker','coin','library','challenge','log','daily-items']);
  const seenIds = new Set();
  for (const {id, name, category, url, ownerOnly, public:published, previews = []} of tools) {
    assert(typeof id === 'string' && id.length <= 40 && /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/.test(id));
    assert(!seenIds.has(id) && !reserved.has(id), '使用できないIDまたは重複 ' + id);
    seenIds.add(id);
    validateGameCategory(category);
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
}
