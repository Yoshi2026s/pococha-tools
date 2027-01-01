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
