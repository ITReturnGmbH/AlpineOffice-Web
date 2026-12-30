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
