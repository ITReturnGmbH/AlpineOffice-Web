import {mkdir,cp,readdir,stat,writeFile,readFile} from 'node:fs/promises';
import {build} from 'esbuild';
import {resolve} from 'node:path';
const root=resolve('node_modules/@matbee/libreoffice-converter'),dest=resolve('dist');
await mkdir(dest+'/wasm',{recursive:true});await mkdir(dest+'/vendor',{recursive:true});
for(const f of ['soffice.js','soffice.wasm','soffice.data','soffice.worker.js']){const p=root+'/wasm/'+f;if((await stat(p)).size<100)throw Error('Missing engine asset '+f);await cp(p,dest+'/wasm/'+f);}
const worker=(await readdir(root+'/dist')).find(f=>/^browser\.worker(?:\.global)?\.js$/.test(f));
if(!worker)throw Error('Browser worker missing');
// Local MPL-covered worker extension for the pinned 2.7.2 package.
// Fail closed if its exact class accessor is no longer present. No arbitrary UNO
// commands are accepted from the UI; only the narrow operation below.
const vendor=await readFile(root+'/dist/'+worker,'utf8');
const anchor=/getDocPtr\(\)\s*\{\s*return this\.docPtr;?\s*\}/g;
if([...vendor.matchAll(anchor)].length!==1)throw Error('Pinned worker accessor changed; review native bridge');
const bridge=`alpineReplaceFirst(expected,replacement){
 try {
  if(this.getDocumentType()!=="writer" || typeof expected!=="string" || typeof replacement!=="string" || !expected || expected.length>500 || replacement.length>2000 || /[\\r\\n\\t]/.test(expected+replacement))return {success:false,error:"Unsupported native selection"};
  const l=this.lok,p=this.docPtr;
  l.setEditMode(p,1);
  l.postMouseEvent(p,0,1000,1000,1,1,0);l.postMouseEvent(p,1,1000,1000,1,1,0);
  l.resetSelection(p);l.postUnoCommand(p,".uno:GoToStartOfDoc");
  for(const _ of expected)l.postUnoCommand(p,".uno:CharRightSel");
  l.flushCallbacks(p);
  const selected=l.getTextSelection(p,"text/plain;charset=utf-8");
  if(selected!==expected)return {success:false,error:"Native selection mismatch",data:{length:selected?.length||0,editMode:l.getEditMode(p)}};
  if(!l.paste(p,"text/plain;charset=utf-8",replacement))return {success:false,error:"Native paste rejected"};
  l.flushCallbacks(p);
  return {success:true,data:{selectedLength:selected.length,editMode:l.getEditMode(p)}};
 }catch(e){return {success:false,error:"Native selection/paste: "+String(e)}}
}`;
await writeFile(dest+'/vendor/browser.worker.js',vendor.replace(anchor,m=>m+bridge));

for(const f of ['index.html','style.css'])await cp(f,dest+'/'+f);
await build({entryPoints:['app.mjs'],bundle:true,format:'esm',platform:'browser',outfile:dest+'/app.js'});
await writeFile(dest+'/ENGINE-NOTICE.txt','Experimental integration: LibreOffice technology, MPL-2.0 and third-party licenses; @matbee/libreoffice-converter 2.7.2 (MPL-2.0). Source: https://github.com/LibreOffice/core and https://github.com/matbeedotcom/libreoffice-document-converter. Not a distribution-ready build; full corresponding source and bundled dependency notices must be audited before release.\n');
console.log('Engine assets bundled for local test only.');
