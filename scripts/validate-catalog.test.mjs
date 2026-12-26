import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {validateCatalog} from './validate-catalog.mjs';

const root = new URL('../', import.meta.url);
// Fake WebP bytes, unique per path, so a new entry needs no real photos.
const fake = src => Buffer.concat([Buffer.from('RIFF\0\0\0\0WEBP'), Buffer.from(src)]);
const entry = {id:'qa-sample', name:'動作確認', category:'遊ぶ', public:false, ownerOnly:true,
  url:'https://yoshi1012-qa-sample.freefreelife2000.chatgpt.site/',
  previews:Array.from({length:9}, (_, i) => ({src:'assets/thumbnails/qa-sample-' + i + '.webp', caption:'説明'}))};

test('the current games pass', () => {
  const {tools} = JSON.parse(fs.readFileSync(new URL('tools.json', root)));
  validateCatalog(tools, src => fs.readFileSync(new URL(src, root)));
});

test('only games are accepted, including when editing the catalog directly', () => {
  validateCatalog([entry], fake);
  for (const category of ['配信・応援','調べる','遊ぶ ',undefined,null,'',false,['遊ぶ']])
    assert.throws(() => validateCatalog([{...entry, category}], fake), /カテゴリ/);
});

test('tool and reserved ids are refused, and new games start owner-only at their own URL', () => {
  for (const id of ['meter','tagmaker','coin','library','challenge','log','daily-items','record','sun','play','admin','status','profile'])
    assert.throws(() => validateCatalog([{...entry, id, public:true, ownerOnly:false, url:'https://example.com/'}], fake),
      /使用できないIDまたは重複/, id);
  for (const change of [{public:true},{ownerOnly:false},{ownerOnly:undefined},{url:'https://example.com/'}])
    assert.throws(() => validateCatalog([{...entry, ...change}], fake));
});
