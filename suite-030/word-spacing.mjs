const ns='http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const sides=['top','right','bottom','left'];

// Project data may come from a backup. Only pass known numeric properties
// to the document writers, never arbitrary XML or style attributes.
export function wordPadding(value){
 if(!value||!sides.every(k=>Number.isInteger(value[k])&&value[k]>=0&&value[k]<=31680))return;
 return Object.fromEntries(sides.map(k=>[k,value[k]]));
}

export function odtPadding(value){
 const margins=wordPadding(value);
 return margins?sides.map(k=>['fo:padding-'+k,(margins[k]/20)+'pt']):[['fo:padding','0.1cm']];
}

function readMargins(element){
 const result={};
 if(!element||element.children.length!==4)return;
 for(const node of element.children){
  if(node.namespaceURI!==ns||!sides.includes(node.localName)||node.getAttributeNS(ns,'type')!=='dxa')return;
  const raw=node.getAttributeNS(ns,'w');
  if(!/^\d{1,5}$/.test(raw))return;
  result[node.localName]=Number(raw);
 }
 return wordPadding(result);
}

// The editor can retain one common default. Do not assign a per-table
// setting to another table, or flatten cell exceptions into this default.
export async function commonWordPadding(xml,zip,parse){
 const all=(node,tag)=>node.getElementsByTagNameNS(ns,tag);
 const tables=all(xml,'tbl');
 if(!tables.length||all(xml,'tcMar').length||all(xml,'tblPrEx').length)return;
 let defaults;
 if(!all(xml,'tblStyle').length&&all(xml,'tblCellMar').length<tables.length){
  const file=zip.file('word/styles.xml');
  if(!file)return;
  const styles=parse(await file.async('text'));
  const standard=Array.from(all(styles,'style')).filter(s=>s.getAttributeNS(ns,'type')==='table'&&
   ['1','true','on'].includes(s.getAttributeNS(ns,'default')));
  if(standard.length!==1||all(standard[0],'tblCellMar').length!==1)return;
  defaults=readMargins(all(standard[0],'tblCellMar')[0]);
 }
 let common;
 for(const table of tables){
  const props=Array.from(table.children).find(n=>n.namespaceURI===ns&&n.localName==='tblPr');
  const margins=props&&all(props,'tblCellMar');
  if(margins?.length>1)return;
  const value=margins?.length?readMargins(margins[0]):defaults;
  if(!value||common&&sides.some(k=>common[k]!==value[k]))return;
  common=value;
 }
 return common;
}

// Read the explicit point-based styles emitted by the ODT exporter.
// Inherited styles and other units require separate resolution.
export function commonOdtPadding(xml){
 const table='urn:oasis:names:tc:opendocument:xmlns:table:1.0';
 const style='urn:oasis:names:tc:opendocument:xmlns:style:1.0';
 const fo='urn:oasis:names:tc:opendocument:xmlns:xsl-fo-compatible:1.0';
 const values=new Map();
 for(const node of xml.getElementsByTagNameNS(style,'style')){
  if(node.getAttributeNS(style,'family')!=='table-cell')continue;
  const name=node.getAttributeNS(style,'name');
  if(!name||values.has(name))return;
  const props=node.getElementsByTagNameNS(style,'table-cell-properties')[0];
  const margins={};
  for(const key of sides){
   const text=props?.getAttributeNS(fo,'padding-'+key);
   if(!/^\d{1,4}(?:\.\d{1,2})?pt$/.test(text))break;
   margins[key]=Math.round(parseFloat(text)*20);
  }
  values.set(name,wordPadding(margins));
 }
 let common;
 for(const cell of xml.getElementsByTagNameNS(table,'table-cell')){
  const value=values.get(cell.getAttributeNS(table,'style-name'));
  if(!value||common&&sides.some(k=>common[k]!==value[k]))return;
  common=value;
 }
 return common;
}

// Word's automatic line spacing is a multiple of the font's normal
// single line, whereas unitless CSS line-height multiplies font-size.
// Keep the original factor in the editable style and all Office exports.
const measured=new Map();
export function layoutOfficeText(paper,data){
 const padding=wordPadding(data.tablePaddingTwips);
 if(padding)paper.style.setProperty('--alp-cell-insets',sides.map(k=>padding[k]/20+'pt').join(' '));
 else paper.style.removeProperty('--alp-cell-insets');
 if(data.officeLineSpacing!==true)return;
 if(measured.size>512)measured.clear();
 const targets=[],probes=new Map();
 for(const paragraph of paper.querySelectorAll('p[style]')){
  const style=paragraph.style;
  const factor=Number(style.lineHeight);
  if(!style.fontFamily||!/^\d+(?:\.\d+)?pt$/.test(style.fontSize)||factor<1||factor>5||!Number.isFinite(factor)){
   style.removeProperty('--alp-natural-leading');
   continue;
  }
  const key=JSON.stringify([style.fontFamily,style.fontSize,style.fontWeight,style.fontStyle]);
  targets.push({style,key,factor});
  if(measured.has(key)||probes.has(key)||probes.size>=128)continue;
  const sample=document.createElement('span');
  sample.textContent='Ágj';
  Object.assign(sample.style,{fontFamily:style.fontFamily,fontSize:style.fontSize,fontWeight:style.fontWeight,
   fontStyle:style.fontStyle,lineHeight:'normal',position:'absolute',visibility:'hidden',whiteSpace:'nowrap'});
  probes.set(key,sample);
 }
 if(probes.size){
  const holder=document.createElement('div');
  holder.setAttribute('aria-hidden','true');
  Object.assign(holder.style,{position:'fixed',visibility:'hidden',contain:'strict'});
  holder.append(...probes.values());document.body.append(holder);
  for(const [key,sample] of probes)measured.set(key,sample.offsetHeight);
  holder.remove();
 }
 for(const {style,key,factor} of targets){
  const height=measured.get(key);
  if(!height){style.removeProperty('--alp-natural-leading');continue;}
  const value=Number((height*factor).toFixed(4))+'px';
  if(style.getPropertyValue('--alp-natural-leading')!==value)style.setProperty('--alp-natural-leading',value);
 }
}
if(typeof document!=='undefined')document.fonts?.addEventListener('loadingdone',()=>measured.clear());

// Word measures the outside of each line from its page edge. Canvas
// needs a baseline instead. Keep a single line inside the available margin.
export function bandInset(twips,margin,size,header){
 if(!Number.isInteger(twips)||twips<0||twips>31680)
  return header?Math.max(15,margin*.65):Math.max(12,margin*.35);
 const ascent=size,descent=size/3;
 const offset=Math.min(twips/15,Math.max(0,margin-ascent-descent));
 return offset+(header?ascent:descent);
}

// DOCX uses explicit w:br nodes. HTML textContent alone would join both
// sides of a break, and collapsing all whitespace would mix "A B" with
// "A<br>B" when looking up paragraph styles.
export function paragraphKey(value){
 return value.split('\n').map(line=>line.replace(/\s+/g,' ').trim()).join('\n');
}
export function paragraphText(element){
 if(!element.querySelector('br'))return element.textContent;
 const walker=element.ownerDocument.createTreeWalker(element,NodeFilter.SHOW_ELEMENT|NodeFilter.SHOW_TEXT);
 let value='';
 for(let node=walker.nextNode();node;node=walker.nextNode()){
  if(node.nodeType===3)value+=node.data;
  else if(node.tagName==='BR')value+='\n';
 }
 return value;
}
export function simpleWordRun(run){
 return Array.from(run.children).every(node=>{
  if(node.namespaceURI!==ns)return false;
  if(node.localName==='rPr')return true;
  if(node.localName==='t')return !/[\r\n]/.test(node.textContent);
  if(node.localName!=='br')return false;
  const type=node.getAttributeNS(ns,'type'),clear=node.getAttributeNS(ns,'clear');
  return (!type||type==='textWrapping')&&(!clear||clear==='none');
 });
}
export function appendWordRun(span,run){
 for(const node of run.children){
  if(node.localName==='t')span.append(node.textContent);
  if(node.localName==='br')span.append(span.ownerDocument.createElement('br'));
 }
}

// Give an empty paragraph a caret target without inventing a Word line
// break. Unmarked BRs in existing projects can be intentional and stay.
export function emptyCaret(){
 const br=document.createElement('br');
 br.dataset.alpCaretOnly='';
 return br;
}

const blockTags='p,div,h1,h2,h3,h4,h5,h6';
function selectedBlock(paper){
 const node=paper.ownerDocument.getSelection()?.anchorNode;
 const block=(node?.nodeType===1?node:node?.parentElement)?.closest(blockTags);
 if(block&&block!==paper&&paper.contains(block))return block;
}
function simpleBlock(block){
 return !block.querySelector('img,table,hr,ul,ol,[contenteditable],'+blockTags);
}

// Some browsers append a second BR so that the caret can sit on the
// last line. Count only a pair at the end, even through nested spans.
function trailingPair(block,breaks){
 if(breaks.length<2||!simpleBlock(block))return false;
 const tail=block.ownerDocument.createRange();
 tail.selectNodeContents(block);
 tail.setStartAfter(breaks[breaks.length-2]);
 return tail.toString()==='';
}

export function watchEmptyParagraphs(paper){
 let split;
 paper.addEventListener('beforeinput',event=>{
  split=null;
  if(!['insertParagraph','insertLineBreak'].includes(event.inputType)||event.isComposing||event.defaultPrevented)return;
  const block=selectedBlock(paper);
  if(block&&paper.ownerDocument.getSelection().isCollapsed)
   split={type:event.inputType,block,parent:block.parentNode,existing:new Set(block.querySelectorAll('br')),previous:block.previousElementSibling};
 },true);
 paper.addEventListener('input',event=>{
  const before=split;
  split=null;
  if(!before||before.type!==event.inputType||event.isComposing)return;
  const block=selectedBlock(paper);
  if(!block||block.parentNode!==before.parent)return;
  if(event.inputType==='insertLineBreak'){
   if(block!==before.block)return;
   const breaks=block.querySelectorAll('br');
   if(breaks.length!==before.existing.size+2||!trailingPair(block,breaks))return;
   const last=breaks[breaks.length-1];
   if(!before.existing.has(last)&&!before.existing.has(breaks[breaks.length-2]))
    last.dataset.alpCaretOnly='';
   return;
  }
  for(const candidate of [block,block.previousElementSibling]){
   if(!candidate||candidate===before.previous||!candidate.matches(blockTags)||candidate.textContent||!simpleBlock(candidate))continue;
   const breaks=candidate.querySelectorAll('br');
   if(breaks.length===1&&!before.existing.has(breaks[0]))breaks[0].dataset.alpCaretOnly='';
  }
 },true);
}

// Never modify the live editor or discard a marker inside normal text.
export function stripEmptyCarets(snapshot){
 for(const br of snapshot.querySelectorAll('br[data-alp-caret-only]')){
  const block=br.closest(blockTags);
  if(!block||block===snapshot)continue;
  const breaks=block.querySelectorAll('br');
  if(breaks[breaks.length-1]!==br)continue;
  const empty=breaks.length===1&&!block.textContent&&simpleBlock(block);
  if(empty||trailingPair(block,breaks))br.remove();
 }
}
