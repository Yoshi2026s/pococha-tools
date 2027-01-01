import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const read = path => readFileSync(new URL('../'+path,import.meta.url),'utf8');
const script = read('portrait.js');
test('portrait mode is restored when verified HTML replaces the launcher',()=>{
  for (const page of ["run/railway/index","run/wars/index"]) {
    assert.equal(read(page+'.html').split('portrait.js"').length,2,page);
  }
  for (const file of ["launch.js"]) {
    assert.match(read(file),/document\.close\(\);\s*window\.yoshiPortrait\?\.\(\);/);
  }
  assert.ok(script.includes('notice.showModal()'));
});

test('both delivery files pin the exact game portrait script', {skip:!process.env.DELIVERY_CHECKOUT}, async()=>{
  const {join} = await import('node:path');
  const digest = createHash('sha384').update(readFileSync(new URL('../portrait.js',import.meta.url))).digest('base64');
  for (const file of ['worker/index.js','dist/server/index.js']) {
    const source = readFileSync(join(process.env.DELIVERY_CHECKOUT,file),'utf8');
    const tag = 'src="https://yoshi2026s.github.io/pococha-tools/portrait.js" integrity="sha384-'+digest+'"';
    assert.equal(source.split(tag).length,2,file);
  }
});
