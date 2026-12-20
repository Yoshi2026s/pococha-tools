import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const code=readFileSync(new URL('../visitor-count.js',import.meta.url),'utf8');
const hub='https://yoshi2027s.github.io/';
const play='https://yoshi1012-play.freefreelife2000.chatgpt.site/';
const paths={coin:hub+'run/coin/',tagmaker:hub+'tag-maker/'};

async function open(id,opts={}) {
  const calls=[],events={},saved=opts.storage||new Map();
  let time=Date.parse('2026-12-15T14:59:59Z');
  const on=(name,fn)=>{events[name]=fn};
  const window={addEventListener:on};
  window.self=window.top=window;
  const env={URL,AbortSignal,window,Date:class extends Date{static now(){return time}},
    location:new URL(opts.url||paths[id]+'?private=value#secret'),
    document:{title:'private',referrer:'https://private.invalid/',visibilityState:'visible',addEventListener:on},
    navigator:{locks:{request:(key,options,cb)=>cb({})},...opts.navigator},
    localStorage:{getItem:k=>saved.get(k)??null,setItem:(k,v)=>saved.set(k,v)},
    clearTimeout(){},setTimeout:fn=>{events.midnight=fn},
    async fetch(url,options){
      if(url===play+'status')return {ok:!opts.error,json:async()=>({visible:opts.hidden?[]:[id]})};
      calls.push({url:new URL(url),options});
    }
  };
  runInNewContext(code,env);
  await new Promise(resolve=>setImmediate(resolve));
  return {calls,events,tomorrow:async()=>{time+=2000;await events.midnight()}};
}
for(const [id,path] of Object.entries(paths)){
  test(id+' public only, fixed page and one daily event across tabs at JST midnight',async()=>{
    const opts={storage:new Map()};
    const a=await open(id,opts);
    assert.equal(a.calls.length,2);
    for(const {url,options} of a.calls){
      assert.equal(url.origin+url.pathname,'https://yoshi1012-'+id+'.goatcounter.com/count');
      assert.equal(options.credentials,'omit');
      assert.equal(options.referrerPolicy,'no-referrer');
      assert.doesNotMatch(url.href,/private|secret/);
    }
    assert.equal(a.calls[0].url.searchParams.get('p'),new URL(path).pathname);
    assert.equal(a.calls[1].url.searchParams.get('p'),'site-visitor-daily');
    assert.equal(a.calls[1].url.searchParams.get('e'),'true');
    await a.events.pageshow();
    assert.equal(a.calls.length,2);
    const b=await open(id,{...opts,url:path+'index.html'});
    assert.equal(b.calls.length,1);
    await a.tomorrow();
    assert.equal(a.calls.length,3);
    await b.tomorrow();
    assert.equal(b.calls.length,1);
    for (const extra of [{url:path+'admin'},{url:'https://yoshi1012-'+id+'.freefreelife2000.chatgpt.site/'},
      {hidden:true},{error:true},{navigator:{webdriver:true}},{navigator:{globalPrivacyControl:true}},
      {storage:new Map([['skipgc','t']])}])assert.equal((await open(id,extra)).calls.length,0);
    const state={};
    const c=await open(id,state);state.hidden=true;
    await c.tomorrow();
    assert.equal(c.calls.length,2);
  });
}

test('retired profile gateway is not tracked',async()=>{
  assert.equal((await open('profile',{url:play+'profile/'})).calls.length,0);
});

test('games stay on the Yoshi2026s game hub and are not tracked here',async()=>{
  for (const [id,url] of [['wars',hub+'run/wars/'],['railway',hub+'run/railway/'],['quest',play+'sun/'],['town',play+'town/'],['log',play+'log/'],
    ['coin','https://yoshi2026s.github.io/pococha-tools/run/coin/']])
    assert.equal((await open(id,{url})).calls.length,0,id);
});
