import JSZip from 'jszip';
import {readdir,readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';

// Only paths whose source-map content matched the pinned upstream tree.
export async function writeSources(root,dest,sources,worker){
 const files=new Map();
 for(const entry of ['browser.js',worker]){
  const map=JSON.parse(await readFile(root+'/dist/'+entry+'.map','utf8'));
  if(map.sources.length!==map.sourcesContent.length)throw Error('Missing converter source');
  map.sources.forEach((source,index)=>{
   const path=source.slice(3);
   const content=map.sourcesContent[index];
   if(!source.startsWith('../src/')||!/^src\/(?:[\w-]+\/)*[\w.-]+\.ts$/.test(path)||
     typeof content!=='string'||!content||
     createHash('sha256').update(content).digest('hex')!==sources.typescriptSha256[path])
    throw Error('Review converter source '+source);
   files.set(path,content);
  });
 }
 if(files.size!==Object.keys(sources.typescriptSha256).length)throw Error('Incomplete converter sources');
 const inputs=['build/Dockerfile.build','build/autogen.input','build/build-wasm.sh',
  'build/docker-compose.yml','build/patches/wasm-build-fixes.patch'];
 if(Object.keys(sources.upstreamBuildSha256).length!==inputs.length)throw Error('Incomplete build sources');
 for(const path of inputs){
  const content=await readFile(new URL('upstream/'+path,import.meta.url));
  if(createHash('sha256').update(content).digest('hex')!==sources.upstreamBuildSha256[path])
   throw Error('Review build source '+path);
  files.set('upstream/'+path,content);
 }
 // Keep the upstream files byte-identical in the source download. The
 // same checked buffers feed the searchable plain-text product notices.
 const notices=[];
 const runtime=Object.entries(sources.runtimeNotices);
 const disk=await readdir(new URL('licenses/runtime/',import.meta.url));
 if(runtime.length!==40||disk.length!==runtime.length+1||!disk.includes('download.lst')||
    runtime.some(([name])=>!name.endsWith('.txt')||!disk.includes(name)))
  throw Error('Incomplete runtime notices');
 for(const [name,{source}] of runtime){
  if(typeof source!=='string'||!/^https:\/\/(?:github\.com|deb\.debian\.org)\/[^\s]+$/.test(source))
   throw Error('Review notice link '+name);
 }
 for(const [name,{source,sha256}] of [...runtime,['download.lst',{sha256:sources.coreDownloadsSha256}]]){
  if(!/^[a-zA-Z0-9._-]+$/.test(name))throw Error('Unexpected notice path');
  const path='licenses/runtime/'+name;
  const content=await readFile(new URL(path,import.meta.url));
  if(createHash('sha256').update(content).digest('hex')!==sha256)
   throw Error('Review runtime source '+name);
  files.set(path,content);
  if(name!=='download.lst')notices.push(name+'\n'+source+'\n\n'+content.toString('utf8'));
 }
 const archive=new JSZip();
 const add=(name,content)=>archive.file(name,content,{date:new Date('1980-01-01T00:00:00Z'),createFolders:false});
 for(const path of [...files.keys()].sort())add(path,files.get(path));
 for(const path of ['build.mjs','converter-sources.mjs','engine-sources.json','LICENSE-MPL-2.0.txt'])
  add(path,await readFile(path));
 add('README.txt',[
  sources.package+' '+sources.version+' (MPL-2.0)',sources.source,
  'src/ contains the original TypeScript files embedded in the npm browser and worker source maps.',
  'build.mjs contains the AlpineOffice startup, thread pool and editor changes.',
  'upstream/build/ contains the converter project build scripts, configuration and LibreOffice patch.',
  'licenses/runtime/ contains upstream notices and the Core download.lst dependency list.',
  'The list is not a record of what was actually linked into the WASM binary.',
  'Core revision identified by soffice.data: https://github.com/LibreOffice/core/tree/'+sources.coreBuildId,
  'These inputs alone do not establish that the exact binary can be reproduced.',
  'Use the upstream repository for its full project, dependencies and build instructions.',
  'This archive does not include the LibreOffice core or the WebAssembly toolchain.',''
 ].join('\n'));
 await writeFile(dest+'/converter-sources.zip',await archive.generateAsync({type:'nodebuffer',compression:'DEFLATE'}));
 return notices.join('\n\n');
}
