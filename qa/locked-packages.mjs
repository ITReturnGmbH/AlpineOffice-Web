// Check the download plan before npm ci, including optional packages for other platforms.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';

export function checkLock(manifest,lock){
 assert.equal(lock.lockfileVersion,3);
 const {packages}=lock;
 const root=packages[''];
 for(const group of ['dependencies','devDependencies','optionalDependencies','peerDependencies']){
  const direct=manifest[group]??{};
  assert.deepEqual(root[group]??{},direct,group);
  for(const [name,version] of Object.entries(direct)){
   assert.equal(packages['node_modules/'+name]?.version,version,name+' must be pinned');
  }
 }
 const entries=Object.entries(packages).filter(([path])=>path!=='');
 assert.ok(entries.length,'Empty package lock');
 for(const [path,entry] of entries){
  const parts=path.split('node_modules/');
  assert.equal(parts.shift(),'');
  const name=parts.pop();
  const validName=/^(?:@[\w-][\w.-]*\/)?[\w-][\w.-]*$/;
  assert.match(name,validName);
  for(const parent of parts){
   assert.ok(parent.endsWith('/'),path);
   assert.match(parent.slice(0,-1),validName);
  }
  assert.match(entry.version,/^\d+\.\d+\.\d+(?:-[\w.-]+)?$/);
  assert.equal(entry.resolved,'https://registry.npmjs.org/'+name+'/-/'+name.split('/').at(-1)+'-'+entry.version+'.tgz',path);
  assert.match(entry.integrity,/^sha512-[A-Za-z0-9+/]{86}==$/,path);
  assert.ok(!entry.link&&!entry.inBundle,path);
 }
 return entries.length;
}

if(import.meta.url===pathToFileURL(process.argv[1]).href){
 const dir=process.argv[2]||'.';
 const read=name=>JSON.parse(readFileSync(join(dir,name),'utf8'));
 console.log(dir,checkLock(read('package.json'),read('package-lock.json')),'registry entries with SHA-512');
}
