// Prepare both checkouts without transmitting data, signing requests or toggling visibility.
import {readFileSync, writeFileSync, realpathSync, existsSync, unlinkSync} from 'node:fs';
import {dirname, join, resolve} from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
import {validateCatalog, validateGameCategory} from './validate-catalog.mjs';

const base = fileURLToPath(new URL('../', import.meta.url));
const json = file => JSON.parse(readFileSync(file,'utf8'));
const format = value => JSON.stringify(value, null, 2) + '\n';

export async function addTool(specFile, dist, gateway, hub=base) {
  const {id, name, category, description, icon, previews, files} = json(specFile);
  assert(/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/.test(id) && typeof id === 'string' && id.length <= 40);
  validateGameCategory(category);
  assert([icon,name,description].every(v => typeof v === 'string' && v.trim()));
  assert(Array.isArray(files) && files.includes('index.html'));
  assert(Array.isArray(previews) && previews.length >= 9 && previews.length <= 10);
  const listFile = join(hub,'tools.json');
  const catalog = json(listFile);
  const registryFile = join(gateway,'worker/registry.json');
  const output = join(gateway,'dist/server/index.js');
  const registry = json(registryFile);
  assert(![...catalog.tools,...registry].some(t => t.id === id), '登録済みIDです。上書きしません');
  const images = new Map();
  const photos = previews.map(({file,caption}, i) => {
    assert(/^[a-zA-Z0-9_-]+\.webp$/.test(file));
    const source = join(realpathSync(dirname(resolve(specFile))), file);
    assert.equal(realpathSync(source), source);
    const src = 'assets/thumbnails/'+id+'-'+String(i+1).padStart(2,'0')+'.webp';
    assert(!existsSync(join(hub,src)), '写真の保存先が使われています');
    images.set(src,readFileSync(source));
    return {src,caption};
  });
  const url = 'https://yoshi1012-'+id+'.freefreelife2000.chatgpt.site/';
  const tool = {id,icon,name,description,category,url,public:false,ownerOnly:true,
    thumbnail:photos[0].src,previews:photos};
  catalog.tools.push(tool);
  validateCatalog(catalog.tools, file => images.get(file) ?? readFileSync(join(hub,file)));

  // Use only the owner's trusted gateway checkout, never code from the new tool.
  const manifest = json(join(gateway,'.openai/hosting.json'));
  assert.equal(manifest.r2,'BUCKET');
  assert.equal(manifest.static,undefined);
  const {entry,render} = await import(pathToFileURL(join(gateway,'register.mjs')));
  const next = entry(catalog.tools,id,dist,files);
  for (const file of Object.keys(next.files)) {
    if (!/\.(?:html|js|mjs|svg)$/.test(file)) continue;
    const code = readFileSync(join(dist,file),'utf8');
    assert(!/(?:href\s*=|(?:window\.)?open\s*\()\s*["'\x60]?(?:https?:)?\/\/(?:[\w-]+\.)*github\.com(?:[/?#'"\x60]|$)/i.test(code),
      file+' にGitHubへのリンクがあります');
  }
  const template = readFileSync(join(gateway,'worker/index.js'),'utf8');
  const generated = render(template,[...registry,next]);
  const current = readFileSync(output,'utf8');
  const lf = text => text.replaceAll('\r\n','\n');
  assert.equal(lf(current) === lf(render(template,registry)),true,'窓口の生成物が登録簿と一致しません');

  // Check for concurrent updates, then undo only the bytes this command wrote on failure.
  const changes = [...images].map(([src,bytes])=>[join(hub,src),null,bytes]);
  for(const [path, before, after] of [
    [registryFile,registry,format([...registry,next])],
    [output,current,generated],
    [listFile,{...catalog,tools:catalog.tools.slice(0,-1)},format(catalog)]
  ]) {
    const old = readFileSync(path);
    if (path===output) assert(old.toString()===before);
    else assert.deepEqual(JSON.parse(old.toString()),before);
    changes.push([path,old,Buffer.from(after)]);
  }
  const done=[];
  try {
    for(const [path,old,data] of changes) {
      if(old) assert(readFileSync(path).equals(old),'処理中にファイルが更新されました');
      writeFileSync(path,data,{flag:old?'w':'wx'});
      done.push([path,old,data]);
    }
  } catch (error) {
    for (const [path,old,data] of done.reverse()) {
      if (existsSync(path) && readFileSync(path).equals(data)) {
        if(old) writeFileSync(path,old);
        else unlinkSync(path);
      }
    }
    throw error;
  }
  return {id,public:false,ownerOnly:true,photos:photos.length,assets:files.length};
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href===import.meta.url) {
  assert.equal(process.argv.length,5,'node scripts/add-tool.mjs <tool.json> <dist> <delivery>');
  console.log('本人限定での配信準備が完了しました。配信と本番確認は別途必要です。',await addTool(...process.argv.slice(2)));
}
