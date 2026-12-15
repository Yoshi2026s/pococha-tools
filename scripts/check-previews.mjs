import {readFileSync} from 'node:fs';
import {validateCatalog} from './validate-catalog.mjs';

const read = path => readFileSync(new URL('../' + path, import.meta.url));
const {tools} = JSON.parse(read('tools.json'));
validateCatalog(tools, read);
console.log(tools.length + '件の参考写真を確認しました');
