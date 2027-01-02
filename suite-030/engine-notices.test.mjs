import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,readdir,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {writeSources} from '../libreoffice-lab/converter-sources.mjs';

const lab=fileURLToPath(new URL('../libreoffice-lab/',import.meta.url));
const root=join(lab,'node_modules/@matbee/libreoffice-converter');
const worker=(await readdir(join(root,'dist'))).find(file=>/^browser\.worker(?:\.global)?\.js$/.test(file));
const manifest=JSON.parse(await readFile(join(lab,'engine-sources.json'),'utf8'));

test('Writer rejects incomplete or changed notices before creating the source download',async t=>{
 const dest=await mkdtemp(join(tmpdir(),'writer-notices-'));
 t.after(()=>rm(dest,{recursive:true,force:true}));
 const name='hunspell-license.myspell.txt';
 const invalid=async(change,reason)=>{
  const input=structuredClone(manifest);
  change(input.runtimeNotices);
  await assert.rejects(writeSources(root,dest,input,worker),reason);
  assert.deepEqual(await readdir(dest),[]);
 };
 await invalid(notices=>delete notices[name],/Incomplete runtime notices/);
 await invalid(notices=>delete notices['redland-NOTICE.txt'],/Incomplete runtime notices/);
 await invalid(notices=>notices[name].sha256='0'.repeat(64),/Review runtime source hunspell-license.myspell.txt/);
 await invalid(notices=>notices[name].source='http://example.org/',/Review notice link/);
 await invalid(notices=>notices[name].source='https://github.com.invalid/example',/Review notice link/);
});
