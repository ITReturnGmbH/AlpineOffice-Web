import {readFile,readdir} from 'node:fs/promises';
import {resolve,join} from 'node:path';
const root=resolve('node_modules/@matbee/libreoffice-converter');
const pkg=JSON.parse(await readFile(join(root,'package.json'),'utf8'));
console.log('Installed engine:',pkg.version,JSON.stringify(pkg.exports,null,2));
const pattern=/cursor|selection|postKeyEvent|postMouseEvent|postUnoCommand|openDocument|createSession|loadDocument|paintTile|saveDocument|editor|callback/i;
async function walk(dir){
 for(const e of await readdir(dir,{withFileTypes:true})){
  const p=join(dir,e.name);
  if(e.isDirectory()){if(!['node_modules','wasm'].includes(e.name))await walk(p);continue;}
  if(!/\.d\.(ts|mts|cts)$/.test(e.name))continue;
  const lines=(await readFile(p,'utf8')).split('\n');
  const hits=lines.flatMap((line,i)=>pattern.test(line)?[String(i+1)+': '+line]:[]);
  if(hits.length)console.log(p.slice(root.length),hits.join('\n'));
 }
}
await walk(root);
console.log('Discovery only: no native editing capability is certified by this report.');
