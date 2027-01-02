import {writeSources} from './converter-sources.mjs';
import {mkdir,cp,readdir,writeFile,readFile,stat} from 'node:fs/promises';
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
await cp('core-fonts.json',dest+'/core-fonts.json');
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
for(const f of ['LibreOffice-NOTICE.txt','LibreOffice-license.xml.txt','Embedded-fonts.txt'])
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
const runtimeNotices=await writeSources(root,dest,sources,worker);
const vendor=await readFile(root+'/dist/'+worker,'utf8');
const anchor=/getDocPtr\(\)\s*\{\s*return this\.docPtr;?\s*\}/g;
if([...vendor.matchAll(anchor)].length!==1)throw Error('Pinned worker accessor changed; review native bridge');
const bridge=`alpineSelectAt(page,fx,fy,checkLine=false){
 try{
  if(this.getDocumentType()!=="writer"||!Number.isInteger(page)||page<0||![fx,fy].every(n=>Number.isFinite(n)&&n>=0&&n<=1))return {success:false,error:"Invalid page position"};
  const l=this.lok,p=this.docPtr;
  l.setEditMode(p,1);l.resetSelection(p);
  const rect=l.getPartPageRectangles(p)?.split(";")[page]?.trim().split(",").map(Number);
  if(!rect||rect.length!==4||!rect.every(Number.isFinite)||rect[2]<=0||rect[3]<=0)return {success:false,error:"Page rectangle unavailable"};
  const x=Math.round(rect[0]+fx*rect[2]),y=Math.round(rect[1]+fy*rect[3]);
  // Resolve the anchor at the same synchronous position as insertion.
  // A queued double click can still report the last word of the document.
  if(checkLine){l.flushCallbacks(p);l.clearCallbackQueue();}
  l.setTextSelection(p,2,x,y);
  let origin;
  if(checkLine){l.flushCallbacks(p);origin=this.alpineCursor(page);}
  l.postUnoCommand(p,".uno:SelectWord");l.flushCallbacks(p);
  const selected=l.getTextSelection(p,"text/plain;charset=utf-8");
  // At the initial cursor position Kit may emit no movement. Move
  // away, discard the callbacks, then measure the same click again.
  if(checkLine&&page===0&&!origin&&!selected){
   l.resetSelection(p);l.postUnoCommand(p,".uno:GoToEndOfDoc");
   l.flushCallbacks(p);l.clearCallbackQueue();
   l.setTextSelection(p,2,x,y);l.flushCallbacks(p);
   origin=this.alpineCursor(page);
  }
  if(origin&&!selected)return {success:true,data:{text:"",origin}};
  if(!selected||selected.length>500||/[\\r\\n\\t]/.test(selected))return {success:false,error:"No single text selection at position"};
  return {success:true,data:{text:selected,origin}};
 }catch(e){return {success:false,error:"Native point selection: "+String(e)}}
}
alpineDrag(page,fx,fy,tx,ty){
 try{
  if(this.getDocumentType()!=="writer"||!Number.isInteger(page)||page<0||
     ![fx,fy,tx,ty].every(n=>Number.isFinite(n)&&n>=0&&n<=1))return {success:false};
  const l=this.lok,p=this.docPtr;
  const rect=l.getPartPageRectangles(p)?.split(";")[page]?.trim().split(",").map(Number);
  if(!rect||rect.length!==4||!rect.every(Number.isFinite)||rect[2]<=0||rect[3]<=0)return {success:false};
  const place=(type,x,y)=>l.setTextSelection(p,type,Math.round(rect[0]+x*rect[2]),Math.round(rect[1]+y*rect[3]));
  l.setEditMode(p,1);
  const select=(a,b,c,d)=>{
   l.resetSelection(p);place(2,a,b);l.flushCallbacks(p);l.clearCallbackQueue();
   place(1,c,d);l.flushCallbacks(p);
   return {text:l.getTextSelection(p,"text/plain;charset=utf-8"),cursor:this.alpineCursor(page)};
  };
  const {text,cursor}=select(fx,fy,tx,ty);
  if(!cursor||!text||text.length>500||/[\\r\\t]/.test(text))return {success:false};
  // A reset at the initial insertion point may emit no cursor event.
  // Read the other endpoint as the active cursor of the reverse selection.
  const reverse=select(tx,ty,fx,fy);
  if(!reverse.cursor||reverse.text!==text)return {success:false};
  return {success:true,data:{text,anchor:reverse.cursor,cursor}};
 }catch(e){return {success:false,error:"Native selection: "+String(e)}}
}
alpineCursor(page,direction=0,insertion=false){
 try{
  const events=this.lok.pollAllCallbacks();
  const box=events.filter(event=>event.type===1).at(-1)?.payload;
  const selection=events.filter(event=>event.type===2).at(-1)?.payload;
  const pages=this.lok.getPartPageRectangles(this.docPtr)?.split(";");
  const pageBox=pages?.[page],neighbor=direction?pages?.[page+direction]:undefined;
  const following=insertion?pages?.slice(page+1,page+13):undefined;
  return box&&pageBox?{box,pageBox,selection,neighbor,following}:null;
 }catch{return null;}
}
alpineDocumentEdge(page,direction){
 try{
  if(this.getDocumentType()!=="writer"||!Number.isInteger(page)||page<0||![-1,1].includes(direction))
   return {success:false,error:"Invalid document boundary"};
  const l=this.lok,p=this.docPtr;
  l.setEditMode(p,1);l.resetSelection(p);
  // A fresh editor can start at the requested edge. Force a new cursor
  // event and discard all callbacks from the opposite end.
  l.postUnoCommand(p,direction<0?".uno:GoToEndOfDoc":".uno:GoToStartOfDoc");
  l.flushCallbacks(p);l.clearCallbackQueue();
  l.postUnoCommand(p,direction<0?".uno:GoToStartOfDoc":".uno:GoToEndOfDoc");
  l.flushCallbacks(p);
  const cursor=this.alpineCursor(page);
  return {success:!!cursor,data:{cursor}};
 }catch(e){return {success:false,error:"Native document boundary: "+String(e)}}
}
// When several glyphs share a horizontal coordinate, replay a short
// suffix from the end without converting the text offset to a mouse hit.
alpineTail(page,steps,expected,marker){
 try{
  if(this.getDocumentType()!=="writer"||!Number.isInteger(page)||page<0||
     !Number.isInteger(steps)||steps<1||steps>500||typeof expected!=="string"||
     typeof marker!=="string"||!!expected===!!marker||expected.length>32||
     (marker&&!/^[a-f0-9-]{36}$/.test(marker)))return {success:false};
  const l=this.lok,p=this.docPtr;
  l.setEditMode(p,1);l.resetSelection(p);
  l.postUnoCommand(p,".uno:GoToEndOfDoc");
  l.flushCallbacks(p);l.clearCallbackQueue();
  for(let i=0;i<steps;i++)l.postUnoCommand(p,".uno:GoLeft");
  l.flushCallbacks(p);
  const cursor=this.alpineCursor(page);
  if(!cursor)return {success:false};
  if(marker){
   if(!l.paste(p,"text/plain;charset=utf-8",marker))return {success:false};
  }else{
   l.postUnoCommand(p,".uno:CharLeftSel");l.flushCallbacks(p);
   if(l.getTextSelection(p,"text/plain;charset=utf-8")!==expected)return {success:false};
   l.postUnoCommand(p,".uno:Delete");
  }
  l.flushCallbacks(p);
  return {success:true,data:{cursor}};
 }catch{return {success:false};}
}
alpineCaretStep(page,fx,fy,direction,expected,erase,steps=1,replacement="",format="",firstPage=page,documentEdge=false){
 try{
  if(this.getDocumentType()!=="writer"||!Number.isInteger(page)||page<0||
     ![fx,fy].every(n=>Number.isFinite(n)&&n>=0&&n<=1)||![-1,1].includes(direction)||
     !Number.isInteger(firstPage)||firstPage<0||!(firstPage===page||direction<0&&firstPage===page-1)||
     typeof expected!=="string"||!expected||expected.length>500||
     !Number.isInteger(steps)||steps<1||steps>expected.length||typeof erase!=="boolean"||
     typeof replacement!=="string"||replacement.length>1800||(!erase&&replacement)||/[\\r\\t]/.test(replacement))
   return {success:false,error:"Invalid cursor movement"};
  const lines=replacement.split(String.fromCharCode(10));
  if(lines.length>12||lines.some(line=>line.length>500))return {success:false,error:"Invalid replacement size"};
  const l=this.lok,p=this.docPtr;
  const rect=l.getPartPageRectangles(p)?.split(";")[page]?.trim().split(",").map(Number);
  if(!rect||rect.length!==4||!rect.every(Number.isFinite)||rect[2]<=0||rect[3]<=0)return {success:false,error:"Page rectangle unavailable"};
  const x=Math.round(rect[0]+fx*rect[2]),y=Math.round(rect[1]+fy*rect[3]);
  l.setEditMode(p,1);l.resetSelection(p);l.setTextSelection(p,2,x,y);
  l.flushCallbacks(p);l.clearCallbackQueue();
  if(documentEdge===true&&!erase&&!format&&!replacement)
   l.postUnoCommand(p,direction<0?".uno:StartOfDocumentSel":".uno:EndOfDocumentSel");
  else for(let i=0;i<steps;i++)l.postUnoCommand(p,direction<0?".uno:CharLeftSel":".uno:CharRightSel");
  l.flushCallbacks(p);
  const selected=l.getTextSelection(p,"text/plain;charset=utf-8");
  if(selected!==expected)return {success:false,error:"Character mismatch"};
  if(format!==""){
   if(erase||!["bold","italic","underline"].includes(format))return {success:false,error:"Unsupported selection format"};
   const command={bold:".uno:Bold",italic:".uno:Italic",underline:".uno:Underline"}[format];
   l.postUnoCommand(p,command);l.flushCallbacks(p);
   return {success:true};
  }
  if(replacement){
   l.clearCallbackQueue();
   // If the first line is empty, collapse the selection before inserting
   // the paragraph break. Never send literal newlines as a single paste.
   if(!lines[0])l.postUnoCommand(p,".uno:Delete");
   for(let i=0;i<lines.length;i++){
    if(i)l.postUnoCommand(p,".uno:InsertPara");
    if(lines[i]&&!l.paste(p,"text/plain;charset=utf-8",lines[i]))return {success:false,error:"Native paste rejected"};
   }
   l.flushCallbacks(p);
  }else if(erase===true){
   // A left selection already ends at the deletion point. Kit emits no
   // new cursor event when deleting leaves the caret at that same point.
   // A right selection ends beyond the deleted character, never reuse it.
   if(direction>0)l.clearCallbackQueue();
   l.postUnoCommand(p,".uno:Delete");
   l.flushCallbacks(p);
  }
  const cursor=replacement?this.alpineCursor(firstPage,0,true):this.alpineCursor(page,direction);
  return {success:!!cursor,data:{cursor,selectionVerified:true}};
 }catch(e){return {success:false,error:"Native cursor movement: "+String(e)}}
}
alpineCaretTypeBlock(page,fx,fy,lines,resume=false,checkLine=false){
 try{
  if(this.getDocumentType()!=="writer"||!Array.isArray(lines)||lines.length<2||lines.length>12||
     lines.some(line=>typeof line!=="string"||line.length>500||
        [9,10,13].some(code=>line.includes(String.fromCharCode(code))))||
     lines.reduce((n,line)=>n+line.length,0)>1800)
    return {success:false,error:"Unsupported multiline keyboard input"};
  if(!Number.isInteger(page)||page<0||![fx,fy].every(n=>Number.isFinite(n)&&n>=0&&n<=1))return {success:false,error:"Invalid position"};
  const hit=resume===true?{success:true,data:{text:""}}:this.alpineSelectAt(page,fx,fy,checkLine);
  if(!hit.success)return {success:false,error:"No editable text near cursor"};
  const l=this.lok,p=this.docPtr;
  const rect=l.getPartPageRectangles(p)?.split(";")[page]?.trim().split(",").map(Number);
  if(!rect||rect.length!==4||!rect.every(Number.isFinite)||rect[2]<=0||rect[3]<=0)
   return {success:false,error:"Page rectangle unavailable"};
  const x=Math.round(rect[0]+fx*rect[2]),y=Math.round(rect[1]+fy*rect[3]);
  // LOK_SETTEXTSELECTION_RESET places the caret synchronously in twips.
  // A queued mouse click can otherwise paste at the old document cursor.
  if(resume===true){l.setEditMode(p,1);l.resetSelection(p);}
  l.setTextSelection(p,2,x,y);
  l.flushCallbacks(p);l.clearCallbackQueue();
  for(let i=0;i<lines.length;i++){
   if(i>0)l.postUnoCommand(p,".uno:InsertPara");
   if(lines[i]&&!l.paste(p,"text/plain;charset=utf-8",lines[i]))
     return {success:false,error:"Native keyboard paste rejected"};
  }
  l.flushCallbacks(p);
  return {success:true,data:{paragraphs:lines.length,anchor:hit.data.text,origin:hit.data.origin,cursor:this.alpineCursor(page,0,true)}};
 }catch(e){return {success:false,error:"Native multiline keyboard insertion: "+String(e)}}
}
alpineCaretInsert(page,fx,fy,inserted,resume=false,checkLine=false){
 try{
  if(this.getDocumentType()!=="writer"||typeof inserted!=="string"||!inserted||inserted.length>500||
     [9,10,13].some(code=>inserted.includes(String.fromCharCode(code))))
     return {success:false,error:"Unsupported caret insertion"};
  if(!Number.isInteger(page)||page<0||![fx,fy].every(n=>Number.isFinite(n)&&n>=0&&n<=1))return {success:false,error:"Invalid position"};
  const hit=resume===true?{success:true,data:{text:""}}:this.alpineSelectAt(page,fx,fy,checkLine);
  if(!hit.success)return {success:false,error:"No editable word at cursor position"};
  const l=this.lok,p=this.docPtr;
  const rect=l.getPartPageRectangles(p)?.split(";")[page]?.trim().split(",").map(Number);
  if(!rect||rect.length!==4||!rect.every(Number.isFinite)||rect[2]<=0||rect[3]<=0)
   return {success:false,error:"Page rectangle unavailable"};
  const x=Math.round(rect[0]+fx*rect[2]),y=Math.round(rect[1]+fy*rect[3]);
  // LOK_SETTEXTSELECTION_RESET places the caret synchronously in twips.
  // A queued mouse click can otherwise paste at the old document cursor.
  if(resume===true){l.setEditMode(p,1);l.resetSelection(p);}
  l.setTextSelection(p,2,x,y);
  l.flushCallbacks(p);l.clearCallbackQueue();
  if(!l.paste(p,"text/plain;charset=utf-8",inserted))
   return {success:false,error:"Native insertion rejected"};
  l.flushCallbacks(p);
  return {success:true,data:{anchor:hit.data.text,origin:hit.data.origin,cursor:this.alpineCursor(page,0,true)}};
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
  l.resetSelection(p);l.postUnoCommand(p,".uno:GoToEndOfDoc");l.flushCallbacks(p);l.clearCallbackQueue();
  for(let i=0;i<lines.length;i++){
   if(!empty||i>0)l.postUnoCommand(p,".uno:InsertPara");
   if(lines[i]&&!l.paste(p,"text/plain;charset=utf-8",lines[i]))return {success:false,error:"Native paragraph paste rejected"};
  }
  l.flushCallbacks(p);return {success:true,data:{paragraphs:lines.length,cursor:this.alpineCursor(0,0,true)}};
 }catch(e){return {success:false,error:"Native paragraph insertion: "+String(e)}}
}
alpineAppendText(text,empty){
 try{
  if(this.getDocumentType()!=="writer"||typeof text!=="string"||!text||text.length>2000||/[\\r\\n\\t]/.test(text))return {success:false,error:"Unsupported append text"};
  const l=this.lok,p=this.docPtr;l.setEditMode(p,1);
  l.postMouseEvent(p,0,1000,1000,1,1,0);l.postMouseEvent(p,1,1000,1000,1,1,0);
  l.resetSelection(p);l.postUnoCommand(p,".uno:GoToEndOfDoc");l.flushCallbacks(p);l.clearCallbackQueue();
  if(!empty)l.postUnoCommand(p,".uno:InsertPara");
  if(!l.paste(p,"text/plain;charset=utf-8",text))return {success:false,error:"Native paste rejected"};
  l.flushCallbacks(p);return {success:true,data:{cursor:this.alpineCursor(0,0,true)}};
 }catch(e){return {success:false,error:"Native append: "+String(e)}}
}
alpineFormatText(expected,offset,format){
 try{
  if(this.getDocumentType()!=="writer"||!expected||expected.length>500||!Number.isInteger(offset)||offset<0||offset>3000||/[\\r\\n\\t]/.test(expected))return {success:false,error:"Unsupported format selection"};
  const command={bold:".uno:Bold",italic:".uno:Italic",underline:".uno:Underline"}[format];
  if(!command)return {success:false,error:"Unsupported formatting"};
  const l=this.lok,p=this.docPtr;l.setEditMode(p,1);
  l.postMouseEvent(p,0,1000,1000,1,1,0);l.postMouseEvent(p,1,1000,1000,1,1,0);
  // The first jump can stop inside a footnote. Keep the exact selection check below.
  l.resetSelection(p);
  l.postUnoCommand(p,".uno:GoToStartOfDoc");
  l.postUnoCommand(p,".uno:GoToStartOfDoc");
  for(let i=0;i<offset;i++)l.postUnoCommand(p,".uno:GoRight");
  for(const _ of new Intl.Segmenter(undefined,{granularity:"grapheme"}).segment(expected))l.postUnoCommand(p,".uno:CharRightSel");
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
  // The first jump can stop inside a footnote. Keep the exact selection check below.
  l.resetSelection(p);
  l.postUnoCommand(p,".uno:GoToStartOfDoc");
  l.postUnoCommand(p,".uno:GoToStartOfDoc");
  for(let i=0;i<offset;i++)l.postUnoCommand(p,".uno:GoRight");
  for(const _ of new Intl.Segmenter(undefined,{granularity:"grapheme"}).segment(expected))l.postUnoCommand(p,".uno:CharRightSel");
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
// The pinned fetch interceptor reports decoded bytes for soffice.data.
// Content-Length may be missing or reflect HTTP compression. Use the exact
// size of the hash-checked resource. Keep streaming WASM compilation intact.
const lengthProbe='let a=s.headers.get("Content-Length"),d=a?parseInt(a,10):0;if(!d||!s.body)';
if(kitOnly.split(lengthProbe).length!==2)throw Error('Review converter download progress on engine upgrade');
const dataSize=(await stat(dest+'/wasm/soffice.data')).size;
const measured=kitOnly.replace(lengthProbe,'let d='+dataSize+';if(!d||!s.body)');
await writeFile(dest+'/vendor/browser.worker.js',measured.replace(anchor,m=>m+bridge));

for(const f of ['index.html','style.css'])await cp(f,dest+'/'+f);
await build({entryPoints:['app.mjs'],bundle:true,format:'esm',platform:'browser',outfile:dest+'/app.js'});
await writeFile(dest+'/ENGINE-NOTICE.txt',`Experimental AlpineWriter integration
${pkg.name} ${pkg.version} • Mozilla Public License 2.0
License text: LICENSE-MPL-2.0.txt
Converter source: ${sources.source}
Browser and worker TypeScript, local changes and upstream/build/ (including the Core patch): converter-sources.zip
Local modifications: engine-changes.mjs.txt (Kit-only startup, thread pool and editor bridge)
Original engine file hashes: engine-sources.json
Core build ID from program/versionrc: https://github.com/LibreOffice/core/tree/${sources.coreBuildId}
Core notices and full unfiltered licence catalogue: LibreOffice-NOTICE.txt and LibreOffice-license.xml.txt
Font sources and checksums: font-sources.json and core-fonts.json
Embedded font copyright and licence metadata: Embedded-fonts.txt
Font notices: ${fontNotices.join(', ')}
Caladea: see LibreOffice-license.xml.txt (Apache License 2.0)
This software is based in part on the work of the Independent JPEG Group.
Portions of this software are copyright © 1996-2024 The FreeType Project (www.freetype.org). All rights reserved.
Additional reference notices cover Cairo 1.17.6, OpenSSL 3.0.16, FreeType 2.13.3,
Expat 2.7.1, HarfBuzz 8.5.0, libxml2 2.13.8, libtiff 4.7.0 and zlib 1.3.1.
Core source archives also supply notices for Pixman 0.42.2, libwebp 1.5.0,
Little CMS 2.16, Graphite2 1.3.14, librevenge 0.0.5, libodfgen 0.1.8
and libmwaw 0.3.22. The WebP notices include the additional patent grant.
Reference archives for libwps 0.4.14, Hunspell 1.7.2 (including MySpell),
MyThes 1.2.5 and Hyphen 2.8.8 supply additional notices. These cover
library code. Dictionary data and hyphenation patterns require separate review.
Reference archives for Raptor 2.0.15, Rasqal 0.9.33 and Redland 1.0.17
include their NOTICE files and alternative license texts. The libxslt
1.1.43 Copyright file includes separate terms for libexslt.
The libxml2 notices include the separate headers from dict.c and list.c.
Cairo and libtiff notices come from mirrors of the respective release tags.
The included alternative license texts are provided for review.
libjpeg-turbo 2.1.5.1 is identified by its version string in soffice.wasm.
The notices below also cover libpng 1.6.47, ICU 74.2 and Emscripten 3.1.74
(including musl). These reference versions match Core download.lst or the
converter build settings and available binary markers. They are not a
complete or verified list of linked components.
Fontconfig 2.15.0 and liblangtag 0.6.7 supply configuration and language
data in soffice.data. The archive links below identify members after #.
The 13 XML files under liblangtag/common match Unicode CLDR 41.
See cldr-unicode-license.txt below. Terms for the separate IANA language
subtag registry remain under review. Data matches do not establish linked code versions.
Additional patches, build inputs and third-party notices still require review.
This experimental build is not cleared for distribution.

${runtimeNotices}
`);
console.log('Engine assets bundled for local test only.');
