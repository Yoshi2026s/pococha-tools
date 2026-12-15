// Run with DELIVERY_CHECKOUT pointing to the trusted yoshi1012-play source.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {addTool} from './add-tool.mjs';

const source = process.env.DELIVERY_CHECKOUT;
test('prepare a private entry and preserve both checkouts on rejection', {skip:!source}, async t=>{
  const dir = fs.mkdtempSync(join(tmpdir(),'private-tool-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  for(const part of ['.openai','app','hub/assets/thumbnails','worker','dist/server']){
    fs.mkdirSync(join(dir,part),{recursive:true});
  }
  const write = (name,value)=>fs.writeFileSync(join(dir,name),value);
  const read = name=>JSON.parse(fs.readFileSync(join(dir,name)));
  for(const f of ['.openai/hosting.json','register.mjs','worker/index.js','worker/registry.json','dist/server/index.js']){
    fs.copyFileSync(join(source,f),join(dir,f));
  }
  const registry=read('worker/registry.json');
  const root=fileURLToPath(new URL('../',import.meta.url));
  const photos=JSON.parse(fs.readFileSync(join(root,'tools.json'))).tools[0].previews;
  const previews=photos.map(({src,caption},i)=>{
    const file=i+'.webp';
    fs.copyFileSync(join(root,src),join(dir,file));
    return {file,caption};
  });
  const spec={id:'qa-sample-2',name:'動作確認',icon:'✨',category:'調べる',
    description:'登録テスト',public:true,ownerOnly:false,files:['index.html'],previews};
  write('tool.json',JSON.stringify(spec));
  write('hub/tools.json','{"tools":[]}');
  const run=()=>addTool(join(dir,'tool.json'),join(dir,'app'),dir,join(dir,'hub'));
  write('app/index.html','<a href="https://github.com/example">source</a>');
  await assert.rejects(run(),/GitHub/);
  assert.deepEqual(read('worker/registry.json'),registry);
  assert.deepEqual(read('hub/tools.json').tools,[]);
  assert.deepEqual(fs.readdirSync(join(dir,'hub/assets/thumbnails')),[]);
  write('app/index.html','<p>動作確認</p>');
  await run();
  const tool=read('hub/tools.json').tools[0];
  assert.equal(tool.public,false);
  assert.equal(tool.ownerOnly,true);
  assert.equal(tool.url,'https://yoshi1012-qa-sample-2.freefreelife2000.chatgpt.site/');
  assert.equal(read('worker/registry.json').at(-1).id,spec.id);
  assert.equal(fs.readdirSync(join(dir,'hub/assets/thumbnails')).length,photos.length);
  await assert.rejects(run(),/登録済み/);
  assert.equal(read('hub/tools.json').tools.length,1);
});
