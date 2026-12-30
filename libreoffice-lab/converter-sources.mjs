import JSZip from 'jszip';
import {readFile,writeFile} from 'node:fs/promises';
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
 const archive=new JSZip();
 const add=(name,content)=>archive.file(name,content,{date:new Date('1980-01-01T00:00:00Z'),createFolders:false});
 for(const path of [...files.keys()].sort())add(path,files.get(path));
 for(const path of ['build.mjs','converter-sources.mjs','engine-sources.json','LICENSE-MPL-2.0.txt'])
  add(path,await readFile(path));
 add('README.txt',[
  sources.package+' '+sources.version+' (MPL-2.0)',sources.source,
  'src/ contains the original TypeScript files embedded in the npm browser and worker source maps.',
  'build.mjs contains the AlpineOffice startup, thread pool and editor changes.',
  'Use the upstream repository for its full project, dependencies and build instructions.',
  'This archive does not include the LibreOffice core or the WebAssembly toolchain.',''
 ].join('\n'));
 await writeFile(dest+'/converter-sources.zip',await archive.generateAsync({type:'nodebuffer',compression:'DEFLATE'}));
}
