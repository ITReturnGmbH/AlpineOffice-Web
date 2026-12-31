// DOCX comments on plain paragraphs. Keep a little context for point references,
// which have no quotation. Never emit that context in the comments part.
const ns='http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const tag=node=>node.namespaceURI===ns?node.localName:'';
const textOf=p=>Array.from(p.getElementsByTagNameNS(ns,'t'),n=>n.textContent).join('');

export function commentPoints(xml){
 const points=new Map();
 for(const paragraph of xml.getElementsByTagNameNS(ns,'p')){
  const refs=paragraph.getElementsByTagNameNS(ns,'commentReference');
  if(!refs.length)continue;
  const text=textOf(paragraph);
  let offset=0;
  for(const node of paragraph.getElementsByTagNameNS(ns,'*')){
   if(tag(node)==='t')offset+=node.textContent.length;
   if(tag(node)!=='commentReference'||points.size>=500)continue;
   const id=node.getAttributeNS(ns,'id');
   points.set(id,{left:text.slice(Math.max(0,offset-32),offset),right:text.slice(offset,offset+32)});
  }
 }
 return points;
}

// Split a simple run only. A hyperlink, drawing or field must not be cloned.
function boundary(p,offset){
 for(const run of p.children){
  if(tag(run)!=='r')continue;
  const text=Array.from(run.children).find(n=>tag(n)==='t');
  if(!text)continue;
  if(!offset)return run;
  const value=text.textContent;
  if(offset<value.length){
   const suffix=run.cloneNode(true);
   const tail=suffix.getElementsByTagNameNS(ns,'t')[0];
   for(const node of [text,tail])node.setAttributeNS('http://www.w3.org/XML/1998/namespace','xml:space','preserve');
   text.textContent=value.slice(0,offset);
   tail.textContent=value.slice(offset);
   run.after(suffix);
   return suffix;
  }
  offset-=value.length;
 }
 return null;
}

function simple(p){
 for(const run of p.children){
  if(['pPr','commentRangeStart','commentRangeEnd'].includes(tag(run)))continue;
  if(tag(run)!=='r')return false;
  const content=Array.from(run.children).filter(n=>tag(n)!=='rPr');
  if(content.length!==1||!['t','commentReference'].includes(tag(content[0])))return false;
 }
 return true;
}

export function locateComment(texts,quote,point){
 const {left,right}=point||{};
 if(!quote&&(typeof left!=='string'||typeof right!=='string'||left.length>32||right.length>32))return;
 const needle=quote||left+right;
 // The legacy importer truncates quotes at 500 UTF-16 units.
 if(!needle||needle.length>=500||!needle.isWellFormed()||(!quote&&!left.isWellFormed()))return;
 let found;
 for(const [index,text] of texts.entries()){
  const pos=text.indexOf(needle);
  if(pos===-1)continue;
  if(found||text.indexOf(needle,pos+1)!==-1)return;
  found={index,offset:pos+(quote?0:left.length)};
 }
 return found;
}

export function attachComment(paragraphs,texts,quote,point,start,end,reference){
 const match=locateComment(texts,quote,point);
 const target=paragraphs[match?.index??0];
 if(!match||!simple(target)){
  // Unresolved comments remain accessible as point notes, with an explicit
  // warning in their body rather than a fabricated paragraph selection.
  const first=Array.from(target.children).find(n=>tag(n)!=='pPr');
  target.insertBefore(reference,first||null);
  return false;
 }
 const at=match.offset;
 if(quote){
  const next=boundary(target,at+quote.length);
  target.insertBefore(end,next);
  target.insertBefore(reference,next);
  target.insertBefore(start,boundary(target,at));
 }else target.insertBefore(reference,boundary(target,at));
 return true;
}
