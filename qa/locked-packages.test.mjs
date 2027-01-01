import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {checkLock} from './locked-packages.mjs';

const read=name=>JSON.parse(readFileSync(new URL('../libreoffice-lab/'+name,import.meta.url)));
const manifest=read('package.json');
const lock=read('package-lock.json');
test('Writer lock accepts scoped packages and platform-specific optional binaries',()=>{
 assert.ok(checkLock(manifest,lock)>0);
});
for(const [label,change] of [
 ['range in both files',(m,l)=>m.dependencies.jszip=l.packages[''].dependencies.jszip='^3.10.1'],
 ['missing integrity',(_m,l)=>delete l.packages['node_modules/jszip'].integrity],
 ['different registry',(_m,l)=>l.packages['node_modules/jszip'].resolved='https://example.org/jszip.tgz'],
 ['non-registry link',(_m,l)=>l.packages['node_modules/jszip'].link=true],
 ['unexpected directory',(_m,l)=>l.packages['node_modules/../node_modules/jszip']=l.packages['node_modules/jszip']]
]){
 test('reject '+label,()=>{
  const [m,l]=structuredClone([manifest,lock]);
  change(m,l);
  assert.throws(()=>checkLock(m,l),assert.AssertionError);
 });
}
