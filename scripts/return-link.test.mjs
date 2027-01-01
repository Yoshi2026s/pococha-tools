import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import vm from 'node:vm';
const read=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8');
const js=read('launch.js'),hub='https://yoshi2027s.github.io/';
const old='https://yoshi2026s.github.io/pococha-tools/';
const page='<head></head><a class="tools-home" href="'+old+'">自作ツール置き場</a>';
const digest=s=>createHash('sha256').update(s).digest('base64');
async function run(id,html,delivered=html,status=200,previousId){
 const hashes=Object.fromEntries(['index.html','map-art.js','scene-art.js','map-worker.js','scene-worker.js'].map(k=>[k,digest(k==='index.html'?html:"new Worker('a.js')")]));
 const code=js.replace(/const previousHome = [^]*?\n};/, 'const previousHome = '+JSON.stringify(previousId?{[previousId]:digest(delivered)}:{})+';').replace(/^const files = [^]*?\n};/,'const files = '+JSON.stringify({[id]:hashes})+';');
 const message={};let output;
 const document={querySelectorAll:()=>Array.from(read('run/'+id+'/index.html').matchAll(/<link data-home[^>]+>/g),m=>({outerHTML:m[0]})),body:{dataset:{tool:id}},open(){},write(s){output=s},close(){},querySelector(){return message}};
 const fetch=async url=>new Response(url.endsWith('index.html')?delivered:"new Worker('a.js')",{status});
 await vm.runInNewContext(code,{document,fetch,crypto,TextDecoder,btoa,AbortSignal,URL,Blob,setTimeout,clearTimeout,window:{addEventListener(){}}});
 return {output,error:message.textContent};
}
for(const id of ['railway','wars']){
 test(id+' rejects an altered or private response before rendering',async()=>{
  assert.equal((await run(id,page,page+'!')).output,undefined);
  assert.equal((await run(id,page,page,404)).output,undefined);
  const current=page.replace(old,hub);
  assert.ok((await run(id,current,page,200,id)).output.includes('href="'+hub+'"'));
  assert.equal((await run(id,current,page,200,id==='wars'?'railway':'wars')).output,undefined);
 });
 test(id+' renders the unified return link after verifying the original bytes',async()=>{
  const shell=read('run/'+id+'/index.html');
  assert.ok(shell.includes('href="'+hub+'"')&&shell.includes('launch.js?v='+(id==='wars'?'portrait2':'portrait1')));
  const updated=page.replace(old,hub);
  for(const html of [page,updated]){
   const {output,error}=await run(id,html);
   assert.equal(error,undefined);
   assert.ok(output.includes('href="'+hub+'"'));
   assert.ok(!output.includes(old));
   assert.equal(output.includes('#title-screen .title-button'),id==='wars');
   assert.equal(output.includes('#new-match-dialog .level-choices button'),id==='wars');
   assert.ok(output.includes('<base href="https://yoshi1012-play.freefreelife2000.chatgpt.site/'+id+'/">'));
  }
 });
}

test('railway uses the Pages artwork despite a gateway base and a title in the body',async()=>{
 const {output}=await run('railway','<head><meta charset=utf8><link rel="manifest" href="old.webmanifest"></head><body><title>Train</title>');
 assert.ok(!output.includes('old.webmanifest'));
 assert.ok(output.includes('<base href="https://yoshi1012-play.'));
 assert.ok(output.includes('href="https://yoshi2026s.github.io/pococha-tools/run/railway/home-v2-180.png"'));
 assert.ok(output.includes('href="https://yoshi2026s.github.io/pococha-tools/run/railway/home-v2.webmanifest"'));
});
