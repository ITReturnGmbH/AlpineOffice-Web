// The pinned 2.7.2 bridge has no response deadline after the worker loads.
// destroy() itself waits for a reply, so a stalled worker needs termination.
export function guardWorker(engine,onStop,operationMs=40000,startMs=150000,onWaiting,startLimitMs=startMs){
 const send=engine.sendMessage.bind(engine);
 // The converter removes a request before interpreting the response type.
 // An unrecognized response can therefore leave its promise unsettled and
 // absent from pendingRequests. Keep the guard independent of that map.
 const waiting=new Set();
 let failure,observed,finishWait;
 const fail=()=>stop(Error('LibreOffice-Worker ausgefallen. Bitte erneut starten.'));
 // The worker can fail between requests while the user is typing.
 function observe(worker){
  if(worker===observed)return;
  for(const name of ['error','messageerror']){
   observed?.removeEventListener(name,fail);
   worker?.addEventListener(name,fail);
  }
  observed=worker;
 }
 function stop(error){
  if(failure)return;
  failure=error;
  observe(null);
  engine.worker?.terminate();
  engine.worker=null;
  for(const reject of waiting)reject(error);
  for(const request of engine.pendingRequests.values())request.reject(error);
  engine.pendingRequests.clear();
  onStop(error);
 }
 engine.sendMessage=async(type,...args)=>{
  if(failure)throw failure;
  observe(engine.worker);
  const expire=()=>stop(new DOMException('Zeitlimit für LibreOffice ('+type+'). Bitte erneut starten.','TimeoutError'));
  const worker=engine.worker;
  let timer=setTimeout(expire,type==='init'?startMs:operationMs);
  // Only measured download progress for this init can renew the idle timer.
  // Never extend a document operation or the absolute startup deadline.
  let limit,requestId;
  const downloaded=new Map();
  function progress({data}){
   if(data?.type!=='progress'||data.id!==requestId||!engine.pendingRequests.has(requestId))return;
   const {phase,bytesLoaded,bytesTotal}=data.progress??{};
   if(!['download-data','download-wasm'].includes(phase)||
      !Number.isSafeInteger(bytesTotal)||!Number.isSafeInteger(bytesLoaded)||
      bytesLoaded>bytesTotal||bytesLoaded<=(downloaded.get(phase)??0))return;
   downloaded.set(phase,bytesLoaded);
   clearTimeout(timer);
   timer=setTimeout(expire,startMs);
  }
  let interrupt;
  const stopped=new Promise((_,reject)=>{interrupt=reject;});
  waiting.add(interrupt);
  try{
   if(waiting.size===1&&onWaiting){
    const cancel=()=>{
     if(finishWait?.cancel===cancel&&!failure)
      stop(new DOMException('LibreOffice-Vorgang abgebrochen. Bitte erneut starten.','AbortError'));
    };
    finishWait={cancel,hide:onWaiting(cancel)};
   }
   const sent=send(type,...args);
   if(type==='init'&&startLimitMs>startMs&&worker){
    requestId=engine.messageId;
    limit=setTimeout(expire,startLimitMs);
    worker.addEventListener('message',progress);
   }
   const result=await Promise.race([sent,stopped]);
   if(failure)throw failure;
   return result;
  }
  finally{
   clearTimeout(timer);
   clearTimeout(limit);
   if(limit!==undefined)worker.removeEventListener('message',progress);
   waiting.delete(interrupt);
   if(!waiting.size&&finishWait){
    const {hide}=finishWait;
    finishWait=undefined;
    hide?.();
   }
  }
 };
 return stop;
}

// Match the non-overlapping search used by split/join. Reject the entire
// operation if any hit cuts a grapheme, even across adjacent style runs.
// Native Writer moves in graphemes, while indexOf reports UTF-16 offsets.
export function searchSteps(text,find){
 if(!find||typeof Intl.Segmenter!=='function')throw Error('Zeichengrenzen nicht prüfbar.');
 let start=text.indexOf(find),first,steps=0;
 if(start<0)throw Error('Text nicht gefunden.');
 const segments=new Intl.Segmenter(undefined,{granularity:'grapheme'}).segment(text);
 for(const {index,segment} of segments){
  const next=index+segment.length,end=start+find.length;
  if(index===start)first??=steps;
  if(index<start&&next>start||index<end&&next>end)
   throw Error('Der Suchtext umfasst nur einen Teil eines Zeichens. Bitte das vollständige Zeichen suchen.');
  if(next===end){
   start=text.indexOf(find,end);
   if(start<0)return first;
  }
  steps++;
 }
 throw Error('Zeichengrenzen nicht prüfbar.');
}

export function removeEdge(word,last){
 const chars=Array.from(new Intl.Segmenter('de',{granularity:'grapheme'}).segment(word),part=>part.segment);
 if(chars.length<2)throw Error('Mindestens zwei Zeichen erforderlich.');
 return last?chars.slice(0,-1).join(''):chars.slice(1).join('');
}

// Repeated text can make several positions equivalent. Match the longest
// common prefix, then verify both the inserted span and the remaining suffix.
export function isSingleInsertion(before,after,addition,anchor=null){
 if(!addition||after.length!==before.length+addition.length)return false;
 let i=0;
 while(i<before.length&&before[i]===after[i])i++;
 // A repeated prefix may have absorbed part of the insertion.
 const first=Math.max(0,after.length-addition.length-commonSuffix(before,after));
 if(anchor===null){
  const pos=after.indexOf(addition,first);
  return pos>=0&&pos<=i;
 }
 // Only accept an insertion inside or at the boundary of the word hit by
 // LibreOffice. Repeated characters can admit several equivalent offsets.
 if(!anchor||!anchor.trim())return false;
 let pos=after.indexOf(addition,first);
 let word=before.indexOf(anchor,Math.max(0,first-anchor.length));
 while(pos>=0&&pos<=i&&word>=0&&word<=i){
  if(pos<word)pos=after.indexOf(addition,word);
  else if(pos>word+anchor.length)word=before.indexOf(anchor,pos-anchor.length);
  else return true;
 }
 return false;
}
function commonSuffix(a,b){
 let n=0;
 while(n<a.length&&a[a.length-1-n]===b[b.length-1-n])n++;
 return n;
}

// Integrity check for accidental corruption, not an authentication mechanism.
async function draftDigest(draft){
 const hash=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),
  byte=>byte.toString(16).padStart(2,'0')).join('');
 const metadata=new TextEncoder().encode(JSON.stringify([draft.name,draft.format]));
 return Promise.all([metadata,draft.original,draft.bytes].map(hash)).then(parts=>parts.join(':'));
}
export async function sealDraft({name,format,bytes,original}){
 const draft={name,format,bytes:bytes.slice(),original:original.slice(),version:1};
 draft.digest=await draftDigest(draft);
 return draft;
}
export async function verifyDraft(draft){
 // Legacy slots predate checksums. The caller still validates both packages.
 if(!Object.hasOwn(draft,'version')&&!Object.hasOwn(draft,'digest'))return;
 if(draft.version!==1||draft.digest!==await draftDigest(draft))
  throw Error('Prüfsumme der lokalen Sicherung stimmt nicht. Arbeitskopie bleibt unverändert.');
}

// A repeated sequence can admit multiple identical edits. Only continue
// automatically when there is one possible text offset or a verified prior one.
export function insertionEnd(before,after,addition,prior){
 if(!addition||after.length!==before.length+addition.length)return null;
 const matches=i=>after===before.slice(0,i)+addition+before.slice(i);
 if(prior!==undefined){
  if(!Number.isInteger(prior)||prior<0||prior>before.length||!matches(prior))return null;
  return prior+addition.length;
 }
 let last=0;
 while(last<before.length&&before[last]===after[last])last++;
 const first=before.length-commonSuffix(before,after);
 const position=after.indexOf(addition,first);
 if(position<0||position>last||!matches(position))return null;
 const second=after.indexOf(addition,position+1);
 return second>=0&&second<=last?null:position+addition.length;
}

const rect=text=>/^\s*\d+(?:\s*,\s*\d+){3}\s*$/.test(text)?text.split(',').map(Number):[];

// The callback can contain several rectangles for wrapped or bidi text.
// Do not guess from the endpoints when the native geometry is unavailable.
export function selectionBoxes(cursor){
 if(typeof cursor?.selection!=='string'||cursor.selection.length>8192||
    typeof cursor.pageBox!=='string'||cursor.pageBox.length>128)return [];
 const [left,top,w,h]=rect(cursor.pageBox);
 if(![left,top,w,h,left+w,top+h].every(Number.isSafeInteger)||!w||!h)return [];
 const boxes=[];
 for(const raw of cursor.selection.split(';')){
  if(!raw.trim())continue;
  const [x,y,width,height]=rect(raw);
  if(boxes.length>=128||![x,y,width,height].every(Number.isSafeInteger)||
     !width||!height||x<left||y<top||x+width>left+w||y+height>top+h)return [];
  boxes.push({left:(x-left)/w,top:(y-top)/h,width:width/w,height:height/h});
 }
 return boxes;
}

// Kit reports the caret and page bounds in document twips. Hit-test halfway
// down the glyph, keeping the marker at its actual top edge.
export function cursorPosition(cursor,page){
 if(typeof cursor?.box!=='string'||typeof cursor?.pageBox!=='string')return null;
 const [x,y,width,height]=rect(cursor.box);
 const [left,top,w,h]=rect(cursor.pageBox);
 if(![x,y,width,height,left,top,w,h].every(Number.isSafeInteger)||
    width!==0||height<=0||w<=0||h<=0||x<left||x>left+w||y<top||y+height>top+h)return null;
 return {point:[page,(x-left)/w,(y-top+height/2)/h],height:height/h};
}

// A block can span several new pages. Never infer the destination from
// the number of pages added, since existing content may also reflow.
export function insertionPosition(cursor,page){
 const following=cursor?.following??[];
 if(!Array.isArray(following)||following.length>12)return null;
 let found=cursorPosition(cursor,page);
 for(const [index,pageBox] of following.entries()){
  const position=cursorPosition({box:cursor.box,pageBox},page+1+index);
  if(!position)continue;
  if(found)return null;
  found=position;
 }
 return found;
}

// Allow only a single page in the requested direction. A geometrically
// plausible hit still needs an independent text offset check by the caller.
export function stepPosition(cursor,page,count,direction){
 const here=cursorPosition(cursor,page);
 const next=page+direction;
 if(![-1,1].includes(direction)||next<0||next>=count||!cursor?.neighbor)return here;
 const there=cursorPosition({box:cursor.box,pageBox:cursor.neighbor},next);
 if(here&&there)return null;
 return here??there;
}

const styleNS='urn:oasis:names:tc:opendocument:xmlns:style:1.0';
const foNS='urn:oasis:names:tc:opendocument:xmlns:xsl-fo-compatible:1.0';
const wordNode=(node,name)=>node?.namespaceURI===wordNS&&node.localName===name;
function pageBefore(node){
 return wordNode(node,'pageBreakBefore')&&!node.children.length&&
  [null,'1','true','on'].includes(node.getAttributeNS(wordNS,'val'));
}

// LibreOffice serializes pageBreakBefore as a terminal page break in
// the previous paragraph. Only normalize that exact body boundary.
export function terminalPageBreak(node){
 if(!wordNode(node,'br')||node.getAttributeNS(wordNS,'type')!=='page'||node.nextElementSibling)return false;
 const run=node.parentElement,p=run?.parentElement;
 return wordNode(run,'r')&&!run.nextElementSibling&&wordNode(p,'p')&&
  wordNode(p.parentElement,'body')&&wordNode(p.nextElementSibling,'p');
}

export function manualStarts(body,paragraphs){
 const starts=[];
 if(wordNode(body,'body')){
  for(const [index,p] of paragraphs.entries()){
   if(p.parentElement!==body)continue;
   for(const node of p.children){
    if(wordNode(node,'pPr')&&Array.from(node.children).some(pageBefore))starts.push(index);
    if(wordNode(node,'r')&&terminalPageBreak(node.lastElementChild))starts.push(index+1);
   }
  }
 }else{
  const styles=new Set();
  for(const node of body.ownerDocument.getElementsByTagNameNS(styleNS,'style')){
   if(node.getAttributeNS(styleNS,'family')!=='paragraph')continue;
   const name=node.getAttributeNS(styleNS,'name');
   if(name&&Array.from(node.children).some(prop=>prop.namespaceURI===styleNS&&
      prop.localName==='paragraph-properties'&&prop.getAttributeNS(foNS,'break-before')==='page'))styles.add(name);
  }
  for(const [index,p] of paragraphs.entries())
   if(p.parentElement===body&&styles.has(p.getAttributeNS(textNS,'style-name')))starts.push(index);
 }
 return starts.join(',');
}

// A replacement may move later page starts, but must never consume one.
function shiftedStarts(starts,index,removed,added){
 if(!starts)return starts;
 const pages=starts.split(',').map(Number);
 if(pages.some(i=>i>index&&i<=index+removed))return null;
 return pages.map(i=>i>index?i+added-removed:i).join(',');
}

// An embedded line break is not a paragraph.
export function insertionStarts(starts,prior,actual,end,value){
 if(!starts||!value.includes('\n'))return starts;
 if(!Number.isInteger(end)||end<value.length)return null;
 let offset=end-value.length,index=0;
 while(index<prior.length&&offset>prior[index].length)offset-=prior[index++].length+1;
 if(index===prior.length)return null;
 const lines=value.split('\n'),extra=lines.length-1;
 lines[0]=prior[index].slice(0,offset)+lines[0];
 lines[extra]+=prior[index].slice(offset);
 const expected=prior.slice();
 expected.splice(index,1,...lines);
 if(expected.length!==actual.length||expected.some((line,i)=>line!==actual[i]))return null;
 return shiftedStarts(starts,index,0,extra);
}

// A flattened LF can also be a line break or cell separator. Only accept
// boundaries between adjacent simple body paragraphs. Do not join lists,
// fields, nonstandard paragraph styles, tables or manual page breaks.
// These are direct character properties emitted by Kit. Selection may
// cross them, but replacementPlan still requires unstyled boundaries.
function directAttribute(a){
 if(a.namespaceURI===foNS)return a.localName==='font-weight'&&['normal','bold'].includes(a.value)||
  a.localName==='font-style'&&['normal','italic'].includes(a.value);
 if(a.namespaceURI!==styleNS)return false;
 return /^font-weight-(asian|complex)$/.test(a.localName)&&['normal','bold'].includes(a.value)||
  /^font-style-(asian|complex)$/.test(a.localName)&&['normal','italic'].includes(a.value)||
  a.localName==='text-underline-style'&&['solid','none'].includes(a.value)||
  a.localName==='text-underline-width'&&a.value==='auto'||
  a.localName==='text-underline-color'&&a.value==='font-color';
}
function directRunProperty(prop,selectionOnly){
 if(prop.namespaceURI!==wordNS||prop.children.length||!['b','i','u','bCs','iCs'].includes(prop.localName))return false;
 if(!selectionOnly)return true;
 const allowed=prop.localName==='u'?['single','none']:['1','0','true','false','on','off'];
 return Array.from(prop.attributes??[]).every(a=>a.namespaceURI===wordNS&&a.localName==='val'&&allowed.includes(a.value));
}
function simpleParagraphs(body,paragraphs,lines,navigationOnly=false,selectionOnly=false){
 if(!body||lines.length!==paragraphs.length)return [];
 // Writer can wrap Standard in an automatic style containing only
 // a revision identifier after a save. Reject actual style overrides.
 const standard=new Set([null,'Standard']),spans=new Set();
 const style=styleNS;
 if(paragraphs[0]?.namespaceURI===textNS){
  const seen=new Set(),seenSpans=new Set();
  for(const node of body.ownerDocument.getElementsByTagNameNS(style,'style')){
   if(selectionOnly&&node.getAttributeNS(style,'family')==='text'){
    const name=node.getAttributeNS(style,'name');
    if(!name||seenSpans.has(name)){spans.delete(name);continue;}
    seenSpans.add(name);
    if(node.attributes.length===2&&Array.from(node.children).every(prop=>
       prop.namespaceURI===style&&prop.localName==='text-properties'&&!prop.children.length&&
       Array.from(prop.attributes).every(directAttribute)))spans.add(name);
   }
   if(node.getAttributeNS(style,'family')!=='paragraph')continue;
   const name=node.getAttributeNS(style,'name');
   if(!name||name==='Standard'||seen.has(name)){standard.delete(name);continue;}
   seen.add(name);
   if(node.getAttributeNS(style,'parent-style-name')==='Standard'&&node.attributes.length===3&&
      Array.from(node.children).every(prop=>{
       if(prop.namespaceURI!==style||prop.children.length)return false;
       if(navigationOnly&&prop.localName==='paragraph-properties')
        return prop.attributes.length===1&&prop.getAttributeNS(foNS,'break-before')==='page';
       return prop.localName==='text-properties'&&Array.from(prop.attributes).every(a=>
        a.namespaceURI==='http://openoffice.org/2009/office'&&a.localName==='paragraph-rsid'||selectionOnly&&directAttribute(a));
      }))
    standard.add(name);
  }
 }
 function simple(p){
  if(p.parentElement!==body||p.localName!=='p')return false;
  if(p.namespaceURI===textNS){
   if(!standard.has(p.getAttributeNS(textNS,'style-name')))return false;
   // Navigation probes the destination offset in a disposable copy.
   // Formatting accepts only known direct styles. Joins still exclude spans.
   const space=n=>n.namespaceURI===textNS&&(n.localName==='s'||
    (navigationOnly||selectionOnly)&&n.localName==='soft-page-break'&&!n.hasChildNodes()&&!n.attributes.length);
   return Array.from(p.children).every(n=>space(n)||
    n.namespaceURI===textNS&&n.localName==='span'&&Array.from(n.children).every(space)&&
    (navigationOnly||selectionOnly&&spans.has(n.getAttributeNS(textNS,'style-name'))));
  }
  if(p.namespaceURI!==wordNS)return false;
  for(const node of p.children){
   if(node.namespaceURI!==wordNS||!['r','pPr'].includes(node.localName))return false;
   for(const prop of node.children){
    if(prop.namespaceURI!==wordNS)return false;
    if(prop.localName==='rPr'&&(!prop.children.length||
       (selectionOnly||navigationOnly&&node.localName==='r')&&Array.from(prop.children).every(attr=>directRunProperty(attr,selectionOnly))))continue;
    if(node.localName==='r'&&(prop.localName==='t'||terminalPageBreak(prop)))continue;
    if(node.localName==='pPr'&&(
       navigationOnly&&pageBefore(prop)||
       // Writer may emit explicit zero spacing after reflowing a page.
       navigationOnly&&prop.localName==='spacing'&&!prop.children.length&&
        Array.from(prop.attributes).every(a=>a.namespaceURI===wordNS&&['before','after'].includes(a.localName)&&a.value==='0')||
       prop.localName==='pStyle'&&prop.getAttributeNS(wordNS,'val')==='Normal'||
       prop.localName==='bidi'&&['0','false'].includes(prop.getAttributeNS(wordNS,'val'))||
       prop.localName==='jc'&&prop.getAttributeNS(wordNS,'val')==='left'))continue;
    return false;
   }
  }
  return true;
 }
 return paragraphs.map((p,index)=>!/[\r\n\t]/.test(lines[index])&&simple(p));
}

// A terminal DOCX break protects the following boundary, not the
// ordinary separator preceding the paragraph that carries it.
const endsPage=p=>terminalPageBreak(p.lastElementChild?.lastElementChild);

export function simpleBodySelection(body,paragraphs,lines){
 const allowed=simpleParagraphs(body,paragraphs,lines,false,true);
 return allowed.length>0&&allowed.every(Boolean);
}

export function bodyBreaks(body,paragraphs,lines,{navigationOnly=false,selectionOnly=false}={}){
 const breaks=new Set(),allowed=simpleParagraphs(body,paragraphs,lines,navigationOnly,selectionOnly);
 if(!allowed.length)return breaks;
 let at=0,previous=false;
 for(const [index,p] of paragraphs.entries()){
  const eligible=allowed[index];
  if(previous&&eligible&&paragraphs[index-1].nextElementSibling===p)breaks.add(at-1);
  at+=lines[index].length+1;
  previous=eligible&&(navigationOnly||!endsPage(p));
 }
 return breaks;
}

// Keep physical paragraph boundaries distinct from embedded line breaks.
// A single-line edit can still occur in a table. New paragraphs from a
// replacement are restricted to ordinary adjacent body paragraphs.
export function replacementPlan({body,paragraphs,starts=''},lines,start,value,replacement){
 if(!Number.isInteger(start)||start<0||!value||lines.join('\n').slice(start,start+value.length)!==value)return null;
 let index=0,local=start;
 while(local>lines[index].length)local-=lines[index++].length+1;
 const crossed=value.split('\n').length-1,last=index+crossed;
 const parts=replacement.split('\n');
 if(parts.length>1||crossed){
  const allowed=simpleParagraphs(body,paragraphs,lines);
  for(let i=index;i<=last;i++){
   if(!allowed[i]||i>index&&(paragraphs[i-1].nextElementSibling!==paragraphs[i]||endsPage(paragraphs[i-1])))return null;
  }
 }
 const end=crossed?value.length-value.lastIndexOf('\n')-1:local+value.length;
 parts[0]=lines[index].slice(0,local)+parts[0];
 parts[parts.length-1]+=lines[last].slice(end);
 const expected=lines.slice();
 expected.splice(index,crossed+1,...parts);
 const nextStarts=shiftedStarts(starts,index,crossed,parts.length-1);
 return nextStarts===null?null:{lines:expected,starts:nextStarts};
}

// Arrow keys operate on complete graphemes, never part of a surrogate pair
// or a combining sequence. A paragraph boundary needs separate layout logic.
export function adjacentText(text,offset,direction,breaks){
 if(!Number.isInteger(offset)||offset<0||offset>text.length||![-1,1].includes(direction)||
    typeof Intl.Segmenter!=='function')return null;
 const segments=new Intl.Segmenter(undefined,{granularity:'grapheme'}).segment(text);
 const hit=segments.containing(offset+(direction<0?-1:0));
 if(!hit||hit.segment.length>32)return null;
 if(/[\r\n\t]/.test(hit.segment)&&!(hit.segment==='\n'&&breaks?.has(hit.index)))return null;
 if(direction<0?hit.index+hit.segment.length!==offset:hit.index!==offset)return null;
 return {value:hit.segment,offset:offset+direction*hit.segment.length};
}

// Only navigation receives verified paragraph boundaries. Implicit word
// deletion must stay within the current paragraph, even on an empty line.
export function wordTarget(text,offset,direction,breaks){
 const adjacent=adjacentText(text,offset,direction,breaks);
 if(!adjacent)return null;
 const crossing=adjacent.value==='\n';
 const from=crossing?adjacent.offset:offset;
 const start=from===0?0:Math.max(text.lastIndexOf('\n',from-1),text.lastIndexOf('\t',from-1),text.lastIndexOf('\r',from-1))+1;
 const stop=text.slice(from).search(/[\r\n\t]/);
 const end=stop<0?text.length:from+stop;
 const words=new Intl.Segmenter(undefined,{granularity:'word'}).segment(text.slice(start,end));
 let target=crossing?from:direction<0?start:end;
 for(const word of words){
  if(!word.isWordLike)continue;
  const index=start+word.index;
  if(direction<0){
   if(index>=from)break;
   target=index;
  }else if(index>offset){target=index;break;}
 }
 return movement(text,offset,target,64);
}

// Limit explicit selections and paragraph jumps to one input field.
// Keep implicit word deletion capped independently to avoid large deletions.
export const selectionLimit=500;

// Move to the current edge first. Only a verified boundary between
// ordinary body paragraphs permits a further jump to the next outer edge.
export function paragraphTarget(text,offset,direction,breaks){
 const adjacent=adjacentText(text,offset,direction,breaks);
 if(!adjacent)return null;
 const from=adjacent.value==='\n'?adjacent.offset:offset;
 const start=direction<0?(from===0?0:text.lastIndexOf('\n',from-1)+1):offset;
 const next=direction>0?text.indexOf('\n',from):offset;
 const end=next===-1?text.length:next;
 if(end-start>selectionLimit||/[\t\r]/.test(text.slice(start,end)))return null;
 return movement(text,offset,direction<0?start:end);
}

function movement(text,offset,target,limit=selectionLimit){
 const value=text.slice(Math.min(offset,target),Math.max(offset,target));
 if(!value||value.length>limit)return null;
 const steps=Array.from(new Intl.Segmenter(undefined,{granularity:'grapheme'}).segment(value)).length;
 return {value,offset:target,steps};
}

// Validate both endpoints, including selections that reverse across the anchor.
export function selectionRange(text,anchor,offset,breaks){
 if(!Number.isInteger(anchor)||!Number.isInteger(offset)||anchor===offset||
    Math.abs(offset-anchor)>selectionLimit||typeof Intl.Segmenter!=='function')return null;
 const start=Math.min(anchor,offset),end=Math.max(anchor,offset);
 if(start<0||end>text.length||!adjacentText(text,start,1,breaks)||!adjacentText(text,end,-1,breaks))return null;
 const value=text.slice(start,end);
 if(/[\r\t]/.test(value))return null;
 for(let i=0;i<value.length;i++)if(value[i]==='\n'&&!breaks?.has(start+i))return null;
 return {...movement(text,anchor,offset),direction:Math.sign(offset-anchor),start};
}

// Flat text alone loses row, cell and paragraph boundaries. Preserve their
// order and nesting, including merged cells, without expanding repeated rows.
const wordNS='http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const tableNS='urn:oasis:names:tc:opendocument:xmlns:table:1.0';
const textNS='urn:oasis:names:tc:opendocument:xmlns:text:1.0';
const wordContainers=new Set(['tbl','tr','tc']);
const odfContainers=new Set(['table','table-row','table-cell','covered-table-cell']);
export function tableStructure(body){
 const tokens=[],stack=[body];
 let depth=0;
 while(stack.length){
  const node=stack.pop();
  if(node===null){tokens.push('/');depth--;continue;}
  const {namespaceURI:ns,localName:name}=node;
  if(ns===wordNS&&wordContainers.has(name)||ns===tableNS&&odfContainers.has(name)){
   depth++;stack.push(null);
   tokens.push(name);
   if(ns===tableNS){
    for(const attr of ['number-rows-repeated','number-columns-repeated','number-rows-spanned','number-columns-spanned'])
     tokens.push(node.getAttributeNS(ns,attr)??'1');
   }
  }else if(depth){
   if(ns===wordNS&&['gridSpan','gridBefore','gridAfter','vMerge','hMerge'].includes(name)){
    tokens.push(name,node.getAttributeNS(ns,'val')??'continue');
   }else if(ns===wordNS&&name==='p'||ns===textNS&&(name==='p'||name==='h'))tokens.push('p');
  }
  for(let i=node.children.length-1;i>=0;i--)stack.push(node.children[i]);
 }
 return JSON.stringify(tokens);
}

// One byte per UTF-16 code unit. Only the requested bit in the selected
// interval may change, even when the same literal occurs elsewhere.
export function toggledFlags(before,start,length,kind,value){
 const bit=kind==='bold'?1:kind==='italic'?2:kind==='underline'?4:0;
 if(!bit||!Number.isInteger(start)||start<0||!Number.isInteger(length)||length<1||
    length>selectionLimit||start+length>before.length)return null;
 // Paragraph separators occupy an offset but have no character attributes.
 if(value!==undefined&&(typeof value!=='string'||value.length!==length||!/[^\n]/.test(value)))return null;
 const result=before.slice();
 const clear=before.subarray(start,start+length).every((flags,i)=>value?.[i]==='\n'||(flags&bit));
 for(let i=start;i<start+length;i++){
  if(value?.[i-start]==='\n')continue;
  result[i]=clear?before[i]&~bit:before[i]|bit;
 }
 return result;
}

// A drag must resolve to one interval even if the same string overlaps
// itself. Do not recover text offsets from glyph widths or mouse pixels.
export function dragRange(text,page,hit,verifiedAnchor,breaks){
 const value=hit?.text;
 if(typeof value!=='string'||!value||value.length>selectionLimit)return null;

 const anchor=cursorPosition(hit.anchor,page),focus=cursorPosition(hit.cursor,page);
 const boxes=selectionBoxes(hit.cursor);
 if(!anchor||!focus||!boxes.length||hit.anchor.pageBox!==hit.cursor.pageBox)return null;
 const [,x,y]=anchor.point,[,u,v]=focus.point;
 const sameLine=Math.abs(y-v)<Math.min(anchor.height,focus.height)/2;
 const direction=Math.sign(sameLine?u-x:v-y);
 if(!direction)return null;
 let start=text.indexOf(value);
 if(start<0)return null;
 if(verifiedAnchor!==undefined){
  if(!Number.isInteger(verifiedAnchor))return null;
  start=direction>0?verifiedAnchor:verifiedAnchor-value.length;
  if(start<0||!text.startsWith(value,start))return null;
 }else if(start!==text.lastIndexOf(value))return null;
 const end=start+value.length;
 const range=selectionRange(text,direction>0?start:end,direction>0?end:start,breaks);
 if(!range)return null;
 return {anchor:{...anchor,offset:direction>0?start:end},range,focus,boxes};
}

// A single grapheme must have an unambiguous leading and trailing edge.
// The offset comes from the marker probe, never from estimated font widths.
export function clickOrigin(point,cursor,direction){
 if(![-1,1].includes(direction)||!Array.isArray(point)||point.length!==3||
    !point.every(Number.isFinite))return null;
 const [page,x,y]=point;
 const focus=cursorPosition(cursor,page),boxes=selectionBoxes(cursor);
 if(!focus||boxes.length!==1)return null;
 const {left,top,width,height}=boxes[0];
 const right=left+width,start=direction>0?left:right,end=direction>0?right:left;
 if(Math.abs(focus.point[1]-end)>1e-8||Math.abs(focus.point[2]-top-height/2)>height*0.05||
    Math.abs(x-start)>Math.min(width*0.75,height*0.8)||y<top||y>top+height)return null;
 return {point:[page,start,focus.point[2]],height:focus.height};
}

// Writer may append an empty paragraph after the final table on ODT save.
// The caller separately verifies the table and embedded object signatures.
export function comparableParagraphs(before,after,format,expectedCount){
 const {paragraphs}=after;
 if(paragraphs.length===expectedCount)return paragraphs;
 if(format!=='odt'||paragraphs.length!==expectedCount+1)return null;
 const table=node=>node?.namespaceURI===tableNS&&node.localName==='table';
 const end=after.body.lastElementChild;
 if(!table(before.body.lastElementChild)||end?.namespaceURI!==textNS||end.localName!=='p'||
    end.firstChild||end!==paragraphs.at(-1)||!table(end.previousElementSibling))return null;
 return paragraphs.slice(0,-1);
}

export function matchesReplacement(before,after,format,expected,actual){
 const paragraphs=comparableParagraphs(before,after,format,before.paragraphs.length);
 return !!paragraphs&&actual===(paragraphs.length===after.paragraphs.length?expected:expected+'\n');
}

// LibreOffice exports a blank page with paragraph settings and an empty
// run. A missing text node alone does not rule out fields or drawings.
export function blankDocxBody(body,p){
 const is=(node,name)=>node?.namespaceURI===wordNS&&node.localName===name;
 if(!is(body,'body')||!is(p,'p')||body.children[0]!==p||body.children.length>2||
    (body.children.length===2&&!is(body.children[1],'sectPr'))||p.textContent.trim())return false;
 const empty=node=>is(node,'rPr')&&!node.children.length;
 return Array.from(p.children).every(child=>{
  if(is(child,'r'))return Array.from(child.children).every(n=>empty(n)||
   (is(n,'t')&&!n.children.length&&!n.textContent));
  if(!is(child,'pPr'))return false;
  return Array.from(child.children).every(n=>!n.children.length&&
   (empty(n)||is(n,'jc')||is(n,'bidi')||is(n,'pStyle')&&n.getAttributeNS(wordNS,'val')==='Normal'));
 });
}

// A blank line has no selectable word. Accept only a direct hit on a
// normal body paragraph at the offset found by a disposable marker.
export function emptyParagraphOrigin({body,paragraphs},lines,offset,point,cursor){
 if(!Number.isInteger(offset)||offset<0||!Array.isArray(point)||point.length!==3||
    !point.every(Number.isFinite)||!Number.isInteger(point[0])||point[0]<0)return null;
 const [page,x,y]=point;
 const origin=cursorPosition(cursor,page);
 if(!origin||Math.abs(origin.point[2]-y)>origin.height/2)return null;
 const [,,width,height]=rect(cursor.pageBox);
 if(Math.abs(origin.point[1]-x)*width>origin.height*height)return null;
 let start=0;
 for(const [index,line] of lines.entries()){
  if(start>offset)return null;
  if(start===offset){
   if(line!==''||!simpleParagraphs(body,paragraphs,lines)[index]||endsPage(paragraphs[index]))return null;
   return {...origin,offset};
  }
  start+=line.length+1;
 }
 return null;
}
