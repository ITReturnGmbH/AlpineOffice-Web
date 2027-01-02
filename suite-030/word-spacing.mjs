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

// A final paragraph containing just PAGE is distinct from inline counters,
// tabbed zones and literal digits in the preceding paragraph.
const alignments=['left','center','right'];
function bandParts(band,uri){
 const parts=[...band?.children||[]];
 if(parts.length<1||parts.length>2||parts.some(p=>p.namespaceURI!==uri||p.localName!=='p'))return [];
 return [parts.pop(),parts[0]];
}

export function wordFooterNumber(band){
 const [p,plain]=bandParts(band.documentElement,ns);
 if(!p)return;
 const all=(root,tag)=>[...root?.getElementsByTagNameNS(ns,tag)||[]];
 if([...plain?.children||[]].some(n=>n.namespaceURI!==ns||n.localName!=='pPr'&&
    (n.localName!=='r'||[...n.children].some(child=>!['rPr','t'].includes(child.localName)))))return;
 const raw=all(p,'jc')[0]?.getAttributeNS(ns,'val')||'left';
 const bidi=all(p,'bidi')[0];
 const rtl=bidi&&!['0','off','false'].includes(bidi.getAttributeNS(ns,'val'));
 const align=raw==='end'?(rtl?'left':'right'):raw==='start'?(rtl?'right':'left'):raw;
 if(!alignments.includes(align))return;
 const parts=[...p.children].filter(n=>n.localName!=='pPr');
 const page=value=>/^PAGE$/i.test(value?.trim());
 if(parts.length===1&&parts[0].localName==='fldSimple'){
  if(!page(parts[0].getAttributeNS(ns,'instr'))||!/^\d*$/.test(parts[0].textContent.trim()))return;
 }else{
  if(parts.some(n=>n.namespaceURI!==ns||n.localName!=='r'))return;
  const tokens=parts.flatMap(run=>[...run.children]).filter(n=>n.localName!=='rPr');
  const field=(node,type)=>node?.localName==='fldChar'&&node.getAttributeNS(ns,'fldCharType')===type;
  if(!field(tokens.shift(),'begin')||!field(tokens.pop(),'end'))return;
  const instruction=tokens.shift();
  if(instruction?.localName!=='instrText'||!page(instruction.textContent))return;
  if(tokens.length&&!field(tokens.shift(),'separate'))return;
  if(tokens.some(n=>n.localName!=='t'||!/^\d*$/.test(n.textContent.trim())))return;
 }
 return {number:align,text:all(plain,'t').map(n=>n.textContent).join('').slice(0,160),author:false};
}

const pageField='<text:page-number text:select-page="current">1</text:page-number>';
const odtAlignment=side=>side==='left'?'start':side==='right'?'end':'center';

function currentPage(node,NS){
 return node.namespaceURI===NS.text&&node.localName==='page-number'&&
  !node.hasAttributeNS(NS.text,'page-adjust')&&
  (node.getAttributeNS(NS.text,'select-page')||'current')==='current'&&
  !node.hasAttributeNS(NS.style,'num-format')&&/^\d*$/.test(node.textContent.trim());
}

function namedStyle(node,family,styles,NS){
 const name=node?.getAttributeNS(NS.text,'style-name');
 if(!name)return;
 return [...styles.getElementsByTagNameNS(NS.style,'style')].find(n=>
  n.getAttributeNS(NS.style,'family')===family&&n.getAttributeNS(NS.style,'name')===name);
}

function paragraphStyle(p,styles,NS){
 const style=namedStyle(p,'paragraph',styles,NS);
 const props=style?.getElementsByTagNameNS(NS.style,'paragraph-properties')[0];
 const align=props?.getAttributeNS(NS.fo,'text-align');
 return {style,props,side:align==='end'?'right':align==='start'||!align?'left':align};
}

export function odtHeaderNumber(data,txt,width,margins){
 const number=alignments.includes(data.alpHeaderNumber)?data.alpHeaderNumber:'';
 if(!data.header&&!number)return {style:'',xml:''};
 const format=data.alpHeaderFormat||{};
 const align=alignments.includes(format.align)?format.align:'left';
 const text=txt(data.header||'');
 let content=text+(number&&text?'<text:s/>':'')+(number?pageField:'');
 let tabs='',side=text?align:number;
 if(text&&number&&align!==number){
  const available=Math.max(1,width-margins.left-margins.right);
  tabs='<style:tab-stops>'+['center','right'].map((type,i)=>
   '<style:tab-stop style:type="'+type+'" style:position="'+Number((available*(i+1)/2).toFixed(4))+'cm"/>'
  ).join('')+'</style:tab-stops>';
  side='left';
  content=alignments.map(slot=>slot===align?text:slot===number?pageField:'').join('<text:tab/>');
 }
 const size=Number.isFinite(format.size)?Math.min(24,Math.max(8,format.size)):9;
 const color=typeof format.color==='string'&&/^#[a-f0-9]{6}$/i.test(format.color)?format.color:'#334155';
 const style='<style:style style:name="AlpHeader" style:family="paragraph">'+
  '<style:paragraph-properties fo:margin-bottom="0pt" fo:text-align="'+odtAlignment(side)+'">'+tabs+'</style:paragraph-properties>'+
  '<style:text-properties fo:font-size="'+size+'pt" fo:color="'+color+'" fo:font-weight="'+(format.bold===true?'bold':'normal')+
  '" fo:font-style="'+(format.italic===true?'italic':'normal')+'"/></style:style>';
 return {style,xml:'<style:header><text:p text:style-name="AlpHeader">'+content+'</text:p></style:header>'};
}

export function readOdtHeader(header,styles,NS){
 const fallback={header:header?.textContent.trim().slice(0,2000)||''};
 const [p,extra]=bandParts(header,NS.text);
 if(!p||extra)return fallback;
 const {style,props,side}=paragraphStyle(p,styles,NS);
 if(!alignments.includes(side))return fallback;
 const slots=['','',''];
 // Writer can wrap the field and the label in separate styled spans.
 // Flatten one level only and leave other field structures untouched.
 const nodes=[...p.childNodes].flatMap(n=>n.namespaceURI===NS.text&&n.localName==='span'?[...n.childNodes]:[n]);
 let slot=0,field=-1;
 for(const node of nodes){
  if(node.nodeType===3)slots[slot]+=node.data;
  else if(node.namespaceURI!==NS.text)return fallback;
  else if(node.localName==='tab'&&slot<2)slot++;
  else if(node.localName==='s')slots[slot]+=odtSpaces(node,NS);
  else if(field<0&&currentPage(node,NS))field=slot;
  else return fallback;
  if(slots[slot].length>2001||field===slot&&node.nodeType===3&&node.data.trim())return fallback;
 }
 let align=side,number=field<0?'':side;
 if(slot){
  const stops=[...props?.getElementsByTagNameNS(NS.style,'tab-stop')||[]];
  const occupied=slots.flatMap((value,i)=>value.trim()?[i]:[]);
  if(slot!==2||field<0||occupied.length!==1||occupied[0]===field||stops.length!==2||
     stops.some((stop,i)=>stop.getAttributeNS(NS.style,'type')!==alignments[i+1]))return fallback;
  align=alignments[occupied[0]];
  number=alignments[field];
 }
 const span=namedStyle(p.getElementsByTagNameNS(NS.text,'span')[0],'text',styles,NS);
 const properties=element=>element?.getElementsByTagNameNS(NS.style,'text-properties')[0];
 const attr=name=>properties(span)?.getAttributeNS(NS.fo,name)||properties(style)?.getAttributeNS(NS.fo,name);
 const format={align,bold:attr('font-weight')==='bold',italic:attr('font-style')==='italic'};
 if(/^#[a-f0-9]{6}$/i.test(attr('color')))format.color=attr('color');
 if(/^\d{1,2}(?:\.\d+)?pt$/.test(attr('font-size')))format.size=parseFloat(attr('font-size'));
 return {header:slots.join('').trim().slice(0,2000),alpHeaderNumber:number,alpHeaderFormat:format};
}

function odtSpaces(node,NS){
 return ' '.repeat(Math.min(2000,Math.max(1,Number(node.getAttributeNS(NS.text,'c'))||1)));
}

export function odtFooterNumber(data,txt){
 const align=data.alpPageNumber;
 const numbered=alignments.includes(align)&&!Array.isArray(data.alpFooterZones);
 const plainStyle=data.footer?'<style:style style:name="AlpFooterText" style:family="paragraph"><style:paragraph-properties fo:margin-bottom="0pt"/></style:style>':'';
 const style=numbered?'<style:style style:name="AlpFooterNumber" style:family="paragraph"><style:paragraph-properties fo:margin-bottom="0pt" fo:text-align="'+
  odtAlignment(align)+'"/></style:style>':'';
 const text=data.footer?'<text:p text:style-name="AlpFooterText">'+txt(data.footer)+'</text:p>':'';
 const field=numbered?'<text:p text:style-name="AlpFooterNumber">'+pageField+'</text:p>':'';
 return {style:plainStyle+style,xml:text||field?'<style:footer>'+text+field+'</style:footer>':''};
}

export function readOdtFooter(footer,styles,NS){
 const fallback={footer:footer?.textContent.trim().slice(0,2000)||''};
 const [p,plain]=bandParts(footer,NS.text);
 if(!p||p.children.length!==1)return fallback;
 const field=p.firstElementChild;
 if(!currentPage(field,NS)||p.textContent.trim()!==field.textContent.trim())return fallback;
 const {side:number}=paragraphStyle(p,styles,NS);
 if(!alignments.includes(number))return fallback;
 let text='';
 for(const node of plain?.childNodes||[]){
  if(node.nodeType===3)text+=node.data;
  else if(node.namespaceURI===NS.text&&node.localName==='s')text+=odtSpaces(node,NS);
  else if(node.namespaceURI===NS.text&&node.localName==='tab')text+='\t';
  else if(node.namespaceURI===NS.text&&node.localName==='line-break')text+='\n';
  else return fallback;
  if(text.length>=2000)break;
 }
 return {footer:text.slice(0,2000),alpPageNumber:number};
}

// Word measures the text area and the outer edge of each band from the
// page edge. ODF places the band inside the page area. Its minimum height
// (including the gap) accounts for the difference between those distances.
const bands=[['header','top','bottom'],['footer','bottom','top']];
const toTwips=cm=>Math.round(cm*1440/2.54);
export function odtPageBands(data,base,hasFooter){
 const margins={};
 for(const side of sides){
  const value=data.margins?.[side];
  margins[side]=Number.isFinite(value)&&value>=0&&value<=8?value:base;
 }
 let xml='';
 for(const [name,side,gap] of bands){
  if(!(name==='header'?data.header||alignments.includes(data.alpHeaderNumber):hasFooter))continue;
  const distance=data[name+'DistanceTwips'],total=toTwips(margins[side]);
  let properties='fo:min-height="0.5cm" fo:margin-'+gap+'="0.3cm"';
  if(Number.isInteger(distance)&&distance>=0&&distance<total){
   margins[side]=distance*2.54/1440;
   const height=(total-distance)/20;
   // LibreOffice reserves about 1 mm and lets the actual text shrink
   // the dynamic gap. This keeps the footer against the outer margin.
   const spacing=Math.max(0,total-distance-toTwips(.1))/20;
   properties='fo:min-height="'+height+'pt" style:dynamic-spacing="true" fo:margin-'+gap+'="'+spacing+'pt"';
  }
  xml+='<style:'+name+'-style><style:header-footer-properties '+properties+'/></style:'+name+'-style>';
 }
 return {xml,margins};
}

export function readOdtBands(layout,master,margins,child,attr,cm){
 const result={};
 if(!layout||!master)return result;
 for(const [name,side] of bands){
  if(!child(master,'style',name))continue;
  const band=child(layout.parentElement,'style',name+'-style');
  const props=child(band,'style','header-footer-properties');
  const height=cm(attr(props,'fo','min-height')||attr(props,'svg','height'));
  const outer=cm(attr(layout,'fo','margin-'+side)||attr(layout,'fo','margin'));
  if(!Number.isFinite(outer+height)||outer<0||height<=0||outer+height>8.001)continue;
  margins[side]=Number((outer+height).toFixed(4));
  result[name+'DistanceTwips']=toTwips(outer);
 }
 return result;
}
