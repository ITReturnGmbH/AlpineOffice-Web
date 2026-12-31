// The pinned 2.7.2 bridge has no response deadline after the worker loads.
// destroy() itself waits for a reply, so a stalled worker needs termination.
export function guardWorker(engine,onStop,operationMs=40000,startMs=150000){
 const send=engine.sendMessage.bind(engine);
 let failure,observed;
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
  for(const request of engine.pendingRequests.values())request.reject(error);
  engine.pendingRequests.clear();
  onStop(error);
 }
 engine.sendMessage=async(type,...args)=>{
  if(failure)throw failure;
  observe(engine.worker);
  const timer=setTimeout(()=>stop(new DOMException('Zeitlimit für LibreOffice ('+type+'). Bitte erneut starten.','TimeoutError')),type==='init'?startMs:operationMs);
  try{return await send(type,...args);}
  finally{
   clearTimeout(timer);
  }
 };
 return stop;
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

// Arrow keys operate on complete graphemes, never part of a surrogate pair
// or a combining sequence. A paragraph boundary needs separate layout logic.
export function adjacentText(text,offset,direction){
 if(!Number.isInteger(offset)||offset<0||offset>text.length||![-1,1].includes(direction)||
    typeof Intl.Segmenter!=='function')return null;
 const segments=new Intl.Segmenter(undefined,{granularity:'grapheme'}).segment(text);
 const hit=segments.containing(offset+(direction<0?-1:0));
 if(!hit||hit.segment.length>32||/[\r\n\t]/.test(hit.segment))return null;
 if(direction<0?hit.index+hit.segment.length!==offset:hit.index!==offset)return null;
 return {value:hit.segment,offset:offset+direction*hit.segment.length};
}

// Work within a single paragraph. The worker must select the exact same
// text before accepting its new cursor rectangle or issuing a delete command.
export function wordTarget(text,offset,direction){
 if(!adjacentText(text,offset,direction))return null;
 const start=Math.max(text.lastIndexOf('\n',offset-1),text.lastIndexOf('\t',offset-1),text.lastIndexOf('\r',offset-1))+1;
 const stop=text.slice(offset).search(/[\r\n\t]/);
 const end=stop<0?text.length:offset+stop;
 const words=new Intl.Segmenter(undefined,{granularity:'word'}).segment(text.slice(start,end));
 let target=direction<0?start:end;
 for(const word of words){
  if(!word.isWordLike)continue;
  const index=start+word.index;
  if(direction<0){
   if(index>=offset)break;
   target=index;
  }else if(index>offset){target=index;break;}
 }
 return movement(text,offset,target,64);
}

// Limit explicit selections and paragraph jumps to one input field.
// Keep implicit word deletion capped independently to avoid large deletions.
export const selectionLimit=500;

// Never cross a paragraph, field separator or tab. A tab is not an
// end-of-paragraph, so decline rather than stop at an unexpected place.
export function paragraphTarget(text,offset,direction){
 if(!adjacentText(text,offset,direction))return null;
 const start=direction<0?text.lastIndexOf('\n',offset-1)+1:offset;
 const next=direction>0?text.indexOf('\n',offset):offset;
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
export function selectionRange(text,anchor,offset){
 if(!Number.isInteger(anchor)||!Number.isInteger(offset)||anchor===offset||
    Math.abs(offset-anchor)>selectionLimit||typeof Intl.Segmenter!=='function')return null;
 const start=Math.min(anchor,offset),end=Math.max(anchor,offset);
 if(start<0||end>text.length||!adjacentText(text,start,1)||!adjacentText(text,end,-1))return null;
 const value=text.slice(start,end);
 if(/[\r\n\t]/.test(value))return null;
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
export function toggledFlags(before,start,length,kind){
 const bit=kind==='bold'?1:kind==='italic'?2:kind==='underline'?4:0;
 if(!bit||!Number.isInteger(start)||start<0||!Number.isInteger(length)||length<1||
    length>selectionLimit||start+length>before.length)return null;
 const result=before.slice();
 // Clear only if the entire selection already carries the attribute.
 const clear=before.subarray(start,start+length).every(flags=>flags&bit);
 for(let i=start;i<start+length;i++)result[i]=clear?before[i]&~bit:before[i]|bit;
 return result;
}

// A drag must resolve to one interval even if the same string overlaps
// itself. Do not recover text offsets from glyph widths or mouse pixels.
export function dragRange(text,page,hit,verifiedAnchor){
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
 const range=selectionRange(text,direction>0?start:end,direction>0?end:start);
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
