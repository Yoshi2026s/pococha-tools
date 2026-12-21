import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const paths = [
  [
    "run/railway/",
    "home-v2.webmanifest"
  ],
  [
    "run/wars/",
    "home-v2.webmanifest"
  ]
];
const read = path => readFileSync(new URL('../' + path, import.meta.url));
test('home screen icons are local, distinct and usable with a launcher mask', () => {
  const seen = new Set();
  for (const [dir, file] of paths) {
    const html = read(dir + 'index.html').toString();
    const base = new URL(dir, 'https://yoshi2026s.github.io/pococha-tools/');
    const href = rel => {
      const tags = html.match(new RegExp('<link[^>]+rel="' + rel + '"[^>]*>', 'g'));
      assert.equal(tags?.length, 1, dir + rel);
      return new URL(tags[0].match(/href="([^"]+)"/)[1], base).href;
    };
    assert.equal(href('manifest').split('?')[0], base + file);
    assert.equal(href('apple-touch-icon'), base + 'home-v2-180.png');
    assert.equal(href('icon'), base + 'home-v2-32.png');
    const manifest = JSON.parse(read(dir + file));
    assert.equal(new URL(manifest.start_url, base).href, base.href);
    assert.equal(new URL(manifest.scope, base).href, base.href);
    for (const size of [32, 180, 192, 512, 'maskable']) {
      const name = 'home-v2-' + size + '.png';
      const n = Number(size) || 512;
      const png = read(dir + name);
      assert.equal(png.toString('ascii', 1, 4), 'PNG');
      assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [n, n]);
      if (n >= 192) assert.ok(manifest.icons.some(icon =>
        new URL(icon.src, base).href === base + name && icon.sizes === n + 'x' + n &&
        icon.type === 'image/png' && icon.purpose === (size === 'maskable' ? 'maskable' : 'any')));
      if (n === 180) seen.add(png.toString('base64'));
    }
  }
  assert.equal(seen.size, paths.length);
});
