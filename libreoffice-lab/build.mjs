import {mkdir,cp,readdir,writeFile,readFile} from 'node:fs/promises';
import {build} from 'esbuild';
import {createHash} from 'node:crypto';
import {createReadStream} from 'node:fs';
import {resolve} from 'node:path';
const root=resolve('node_modules/@matbee/libreoffice-converter'),dest=resolve('dist');
await mkdir(dest+'/wasm',{recursive:true});await mkdir(dest+'/vendor',{recursive:true});
const sources=JSON.parse(await readFile('engine-sources.json','utf8'));
const pkg=JSON.parse(await readFile(root+'/package.json','utf8'));
if(pkg.name!==sources.package||pkg.version!==sources.version||pkg.license!=='MPL-2.0')
 throw Error('Review converter version and licence before updating');
for(const f of ['soffice.js','soffice.wasm','soffice.data','soffice.worker.js']){
 const path=root+'/wasm/'+f;
 const hash=createHash('sha256');
 for await(const chunk of createReadStream(path))hash.update(chunk);
 if(hash.digest('hex')!==sources.inputSha256[f])throw Error('Unreviewed engine file '+f);
 await cp(path,dest+'/wasm/'+f);
}
for(const f of ['engine-sources.json','LICENSE-MPL-2.0.txt'])await cp(f,dest+'/'+f);
await cp('build.mjs',dest+'/engine-changes.mjs.txt');
await cp('font-sources.json',dest+'/font-sources.json');
const fontNotices=[];
for(const source of JSON.parse(await readFile('font-sources.json','utf8'))){
 for(const [member,hash] of Object.entries(source.notices)){
  const file=source.name+'-'+member.split('/').pop().replace(/\.txt$/,'')+'.txt';
  const notice=await readFile('licenses/'+file);
  if(createHash('sha256').update(notice).digest('hex')!==hash)throw Error('Font notice mismatch '+file);
  await writeFile(dest+'/'+file,notice);
  fontNotices.push(file);
 }
}
for(const f of ['LibreOffice-NOTICE.txt','LibreOffice-license.xml.txt'])
 await cp('licenses/'+f,dest+'/'+f);
// The pinned Emscripten runtime creates four threads before startup. In
// Chromium the first ODT load can synchronously wait for another thread
// before its new worker has loaded. Keep the extra workers ready up front.
const runtimePath=dest+'/wasm/soffice.js';
const runtime=await readFile(runtimePath,'utf8');
const pool='var pthreadPoolSize=4;';
if(runtime.split(pool).length!==2)throw Error('Review Emscripten thread pool on engine upgrade');
await writeFile(runtimePath,runtime.replace(pool,'var pthreadPoolSize=8;'));
const worker=(await readdir(root+'/dist')).find(f=>/^browser\.worker(?:\.global)?\.js$/.test(f));
if(!worker)throw Error('Browser worker missing');
// Local MPL-covered worker extension for the pinned 2.7.2 package.
// Fail closed if its exact class accessor is no longer present. No arbitrary UNO
// commands are accepted from the UI; only the narrow operation below.
const vendor=await readFile(root+'/dist/'+worker,'utf8');
const anchor=/getDocPtr\(\)\s*\{\s*return this\.docPtr;?\s*\}/g;
if([...vendor.matchAll(anchor)].length!==1)throw Error('Pinned worker accessor changed; review native bridge');
const bridge=`alpineSelectAt(page,fx,fy){
 try{
  if(this.getDocumentType()!=="writer"||!Number.isInteger(page)||page<0||![fx,fy].every(n=>Number.isFinite(n)&&n>=0&&n<=1))return {success:false,error:"Invalid page position"};
  const l=this.lok,p=this.docPtr;
  l.setEditMode(p,1);l.resetSelection(p);
  const rect=l.getPartPageRectangles(p)?.split(";")[page]?.trim().split(",").map(Number);
  if(!rect||rect.length!==4||!rect.every(Number.isFinite)||rect[2]<=0||rect[3]<=0)return {success:false,error:"Page rectangle unavailable"};
  const x=Math.round(rect[0]+fx*rect[2]),y=Math.round(rect[1]+fy*rect[3]);
  // Resolve the anchor at the same synchronous position as insertion.
  // A queued double click can still report the last word of the document.
  l.setTextSelection(p,2,x,y);
  l.postUnoCommand(p,".uno:SelectWord");l.flushCallbacks(p);
  const selected=l.getTextSelection(p,"text/plain;charset=utf-8");
  if(!selected||selected.length>500||/[\\r\\n\\t]/.test(selected))return {success:false,error:"No single text selection at position"};
  return {success:true,data:{text:selected}};
 }catch(e){return {success:false,error:"Native point selection: "+String(e)}}
}
alpineCaretTypeBlock(page,fx,fy,lines){
 try{
  if(this.getDocumentType()!=="writer"||!Array.isArray(lines)||lines.length<2||lines.length>12||
     lines.some(line=>typeof line!=="string"||line.length>500||
        [9,10,13].some(code=>line.includes(String.fromCharCode(code))))||
     lines.reduce((n,line)=>n+line.length,0)>1800)
    return {success:false,error:"Unsupported multiline keyboard input"};
  const hit=this.alpineSelectAt(page,fx,fy);
  if(!hit.success||!hit.data?.text)return {success:false,error:"No editable text near cursor"};
  const l=this.lok,p=this.docPtr;
  const rect=l.getPartPageRectangles(p)?.split(";")[page]?.trim().split(",").map(Number);
  if(!rect||rect.length!==4||!rect.every(Number.isFinite)||rect[2]<=0||rect[3]<=0)
   return {success:false,error:"Page rectangle unavailable"};
  const x=Math.round(rect[0]+fx*rect[2]),y=Math.round(rect[1]+fy*rect[3]);
  // LOK_SETTEXTSELECTION_RESET places the caret synchronously in twips.
  // A queued mouse click can otherwise paste at the old document cursor.
  l.setTextSelection(p,2,x,y);
  l.flushCallbacks(p);
  for(let i=0;i<lines.length;i++){
   if(i>0)l.postUnoCommand(p,".uno:InsertPara");
   if(lines[i]&&!l.paste(p,"text/plain;charset=utf-8",lines[i]))
     return {success:false,error:"Native keyboard paste rejected"};
  }
  l.flushCallbacks(p);
  return {success:true,data:{paragraphs:lines.length,anchor:hit.data.text}};
 }catch(e){return {success:false,error:"Native multiline keyboard insertion: "+String(e)}}
}
alpineCaretInsert(page,fx,fy,inserted){
 try{
  if(this.getDocumentType()!=="writer"||typeof inserted!=="string"||!inserted||inserted.length>500||
     [9,10,13].some(code=>inserted.includes(String.fromCharCode(code))))
     return {success:false,error:"Unsupported caret insertion"};
  const hit=this.alpineSelectAt(page,fx,fy);
  if(!hit.success||!hit.data?.text)return {success:false,error:"No editable word at cursor position"};
  const l=this.lok,p=this.docPtr;
  const rect=l.getPartPageRectangles(p)?.split(";")[page]?.trim().split(",").map(Number);
  if(!rect||rect.length!==4||!rect.every(Number.isFinite)||rect[2]<=0||rect[3]<=0)
   return {success:false,error:"Page rectangle unavailable"};
  const x=Math.round(rect[0]+fx*rect[2]),y=Math.round(rect[1]+fy*rect[3]);
  // LOK_SETTEXTSELECTION_RESET places the caret synchronously in twips.
  // A queued mouse click can otherwise paste at the old document cursor.
  l.setTextSelection(p,2,x,y);
  l.flushCallbacks(p);
  if(!l.paste(p,"text/plain;charset=utf-8",inserted))
   return {success:false,error:"Native insertion rejected"};
  l.flushCallbacks(p);
  return {success:true,data:{anchor:hit.data.text}};
 }catch(e){return {success:false,error:"Native caret insertion: "+String(e)}}
}
alpineReplaceAt(page,fx,fy,expected,replacement){
 const r=this.alpineSelectAt(page,fx,fy);
 if(!r.success||r.data.text!==expected)return {success:false,error:"Native point selection no longer matches"};
 if(!replacement||replacement.length>2000||/[\\r\\n\\t]/.test(replacement))return {success:false,error:"Unsupported replacement"};
 try{const l=this.lok,p=this.docPtr;
  if(!l.paste(p,"text/plain;charset=utf-8",replacement))return {success:false,error:"Native paste rejected"};
  l.flushCallbacks(p);return {success:true};
 }catch(e){return {success:false,error:"Native point paste: "+String(e)}}
}
alpineInsertImage(bytes,mime){
 try{
  if(this.getDocumentType()!=="writer"||!(bytes instanceof Uint8Array)||!bytes.length||bytes.length>5*1024*1024||!["image/png","image/jpeg"].includes(mime))return {success:false,error:"Unsupported image"};
  const l=this.lok,p=this.docPtr;l.setEditMode(p,1);
  l.postMouseEvent(p,0,1000,1000,1,1,0);l.postMouseEvent(p,1,1000,1000,1,1,0);
  l.resetSelection(p);l.postUnoCommand(p,".uno:GoToEndOfDoc");
  if(!l.paste(p,mime,bytes))return {success:false,error:"Native image paste rejected"};
  l.flushCallbacks(p);return {success:true};
 }catch(e){return {success:false,error:"Native image insertion: "+String(e)}}
}
alpineAppendParagraphs(lines,empty){
 try{
  if(this.getDocumentType()!=="writer"||!Array.isArray(lines)||lines.length<2||lines.length>15||typeof empty!=="boolean"||
     lines.some(line=>typeof line!=="string"||line.length>500||
       [9,10,13].some(code=>line.includes(String.fromCharCode(code))))||
     lines.reduce((total,line)=>total+line.length,0)>3000)return {success:false,error:"Unsupported paragraph input"};
  const l=this.lok,p=this.docPtr;l.setEditMode(p,1);
  l.postMouseEvent(p,0,1000,1000,1,1,0);l.postMouseEvent(p,1,1000,1000,1,1,0);
  l.resetSelection(p);l.postUnoCommand(p,".uno:GoToEndOfDoc");
  for(let i=0;i<lines.length;i++){
   if(!empty||i>0)l.postUnoCommand(p,".uno:InsertPara");
   if(lines[i]&&!l.paste(p,"text/plain;charset=utf-8",lines[i]))return {success:false,error:"Native paragraph paste rejected"};
  }
  l.flushCallbacks(p);return {success:true,data:{paragraphs:lines.length}};
 }catch(e){return {success:false,error:"Native paragraph insertion: "+String(e)}}
}
alpineAppendText(text,empty){
 try{
  if(this.getDocumentType()!=="writer"||typeof text!=="string"||!text||text.length>2000||/[\\r\\n\\t]/.test(text))return {success:false,error:"Unsupported append text"};
  const l=this.lok,p=this.docPtr;l.setEditMode(p,1);
  l.postMouseEvent(p,0,1000,1000,1,1,0);l.postMouseEvent(p,1,1000,1000,1,1,0);
  l.resetSelection(p);l.postUnoCommand(p,".uno:GoToEndOfDoc");
  if(!empty)l.postUnoCommand(p,".uno:InsertPara");
  if(!l.paste(p,"text/plain;charset=utf-8",text))return {success:false,error:"Native paste rejected"};
  l.flushCallbacks(p);return {success:true};
 }catch(e){return {success:false,error:"Native append: "+String(e)}}
}
alpineFormatText(expected,offset,format){
 try{
  if(this.getDocumentType()!=="writer"||!expected||expected.length>500||!Number.isInteger(offset)||offset<0||offset>3000||/[\\r\\n\\t]/.test(expected))return {success:false,error:"Unsupported format selection"};
  const command={bold:".uno:Bold",italic:".uno:Italic",underline:".uno:Underline"}[format];
  if(!command)return {success:false,error:"Unsupported formatting"};
  const l=this.lok,p=this.docPtr;l.setEditMode(p,1);
  l.postMouseEvent(p,0,1000,1000,1,1,0);l.postMouseEvent(p,1,1000,1000,1,1,0);
  l.resetSelection(p);l.postUnoCommand(p,".uno:GoToStartOfDoc");
  for(let i=0;i<offset;i++)l.postUnoCommand(p,".uno:GoRight");
  for(const _ of expected)l.postUnoCommand(p,".uno:CharRightSel");
  l.flushCallbacks(p);
  if(l.getTextSelection(p,"text/plain;charset=utf-8")!==expected)return {success:false,error:"Native formatting selection mismatch"};
  l.postUnoCommand(p,command);l.flushCallbacks(p);return {success:true};
 }catch(e){return {success:false,error:"Native formatting: "+String(e)}}
}
alpineReplaceFirst(expected,replacement,offset=0){
 try {
  if(this.getDocumentType()!=="writer" || typeof expected!=="string" || typeof replacement!=="string" || !expected || expected.length>500 || replacement.length>2000 || /[\\r\\n\\t]/.test(expected+replacement))return {success:false,error:"Unsupported native selection"};
  if(!Number.isInteger(offset)||offset<0||offset>3000)return {success:false,error:"Native cursor offset exceeds preview limit"};
  const l=this.lok,p=this.docPtr;
  l.setEditMode(p,1);
  l.postMouseEvent(p,0,1000,1000,1,1,0);l.postMouseEvent(p,1,1000,1000,1,1,0);
  l.resetSelection(p);l.postUnoCommand(p,".uno:GoToStartOfDoc");
  for(let i=0;i<offset;i++)l.postUnoCommand(p,".uno:GoRight");
  for(const _ of expected)l.postUnoCommand(p,".uno:CharRightSel");
  l.flushCallbacks(p);
  const selected=l.getTextSelection(p,"text/plain;charset=utf-8");
  if(selected!==expected)return {success:false,error:"Native selection mismatch",data:{length:selected?.length||0,editMode:l.getEditMode(p)}};
  if(!l.paste(p,"text/plain;charset=utf-8",replacement))return {success:false,error:"Native paste rejected"};
  l.flushCallbacks(p);
  return {success:true,data:{selectedLength:selected.length,editMode:l.getEditMode(p)}};
 }catch(e){return {success:false,error:"Native selection/paste: "+String(e)}}
}`;
// Only start the embedded Kit. Running Emscripten's application main as
// well can race the converter's initializeWithModule() on a fresh profile.
const moduleStart='self.Module={mainScriptUrlOrBlob:';
if(vendor.split(moduleStart).length!==2)throw Error('Review LibreOfficeKit startup on engine upgrade');
const kitOnly=vendor.replace(moduleStart,'self.Module={noInitialRun:true,mainScriptUrlOrBlob:');
await writeFile(dest+'/vendor/browser.worker.js',kitOnly.replace(anchor,m=>m+bridge));

for(const f of ['index.html','style.css'])await cp(f,dest+'/'+f);
await build({entryPoints:['app.mjs'],bundle:true,format:'esm',platform:'browser',outfile:dest+'/app.js'});
await writeFile(dest+'/ENGINE-NOTICE.txt',`Experimental AlpineWriter integration
${pkg.name} ${pkg.version} • Mozilla Public License 2.0
License text: LICENSE-MPL-2.0.txt
Converter source: ${sources.source}
Local modifications: engine-changes.mjs.txt (Kit-only startup, thread pool and editor bridge)
Original engine file hashes: engine-sources.json
Core build ID from program/versionrc: https://github.com/LibreOffice/core/tree/${sources.coreBuildId}
Core notices and full unfiltered licence catalogue: LibreOffice-NOTICE.txt and LibreOffice-license.xml.txt
Font sources and checksums: font-sources.json
Font notices: ${fontNotices.join(', ')}
Caladea: see LibreOffice-license.xml.txt (Apache License 2.0)
Additional patches, build inputs and third-party notices still require review.
This experimental build is not cleared for distribution.
`);
console.log('Engine assets bundled for local test only.');
