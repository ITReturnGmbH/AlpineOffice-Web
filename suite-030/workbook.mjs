import {download,officeArchive,parseXml} from './presentation.js';

// Keep the original file only for this open document and browser session.
// No source archive or extra hidden content is written to the project store.
const sources=new WeakMap();
const ns='http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const rel='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const mime='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const unsupported=()=>Error('Formatkopie nur für Zahlen und einfache Texte in bestehenden Zellen desselben Typs bei unveränderter Blattstruktur. Für andere Änderungen die Datenkopie verwenden.');
export function rememberSource(data,file){
 sources.set(data,{file,sheets:structuredClone(data.sheets)});
}
export function attachLayoutExport(doc,view,calculate){
 const source=sources.get(doc.data);
 if(!source)return;
 view.output['XLSX mit Originallayout (Zahlen und Text)']=async()=>{
  if(!confirm('Diese Kopie behält auch ausgeblendete Informationen des Originals. Formeln müssen beim Öffnen neu berechnet werden. Weiter?'))return;
  const copy=await layoutCopy(source.file,source.sheets,structuredClone(doc.data.sheets),calculate);
  download(doc.title+'-Layout.xlsx',copy);
 };
}
function child(parent,name){
 const item=parent?.firstElementChild;
 if(!item||item.nextElementSibling||item.namespaceURI!==ns||item.localName!==name)throw unsupported();
 return item;
}

function replaceText(container,old,value){
 const text=child(container,'t');
 // Rich text runs, phonetics and Excel escape sequences need their own
 // handling. Never flatten them or reinterpret literal input as a formula.
 if(text.childElementCount||text.textContent!==old)throw unsupported();
 text.setAttributeNS('http://www.w3.org/XML/1998/namespace','xml:space','preserve');
 text.textContent=value;
}

function sharedIndex(cell){
 const value=child(cell,'v').textContent;
 if(!/^(?:0|[1-9]\d{0,7})$/.test(value))throw unsupported();
 return Number(value);
}

export async function layoutCopy(file,original,updated,calculate){
 if(original.length!==updated.length)throw unsupported();
 const zip=await officeArchive(new Uint8Array(await file.arrayBuffer()),'xl/workbook.xml');
 async function read(path){
  const entry=zip.file(path);
  if(!entry)throw unsupported();
  return parseXml(await entry.async('text'));
 }
 const write=(path,xml)=>zip.file(path,new XMLSerializer().serializeToString(xml));
 const book=await read('xl/workbook.xml');
 const rels=await read('xl/_rels/workbook.xml.rels');
 const paths=new Map(Array.from(rels.getElementsByTagNameNS('*','Relationship'),
  node=>[node.getAttribute('Id'),node.getAttribute('Target')]));
 const sheets=book.getElementsByTagNameNS(ns,'sheet');
 if(sheets.length!==original.length)throw unsupported();
 const touched=new Set();
 const uses=new Map(),edits=new Map(),pending=[];

 for(const [index,before] of original.entries()){
  const after=updated[index],sheet=sheets[index];
  if(before.name!==after.name||before.name!==sheet.getAttribute('name'))throw unsupported();
  if(Object.keys(after.typography??{}).length)throw Error('Neue Schriftgestaltung nur im AlpineOffice-Projekt verfügbar.');
  const keys=new Set([...Object.keys(before.formats??{}),...Object.keys(after.formats??{})]);
  for(const key of keys){
   if(before.formats?.[key]!==after.formats?.[key])
    throw Error('Zahlenformat geändert. Bitte die Excel-Arbeitsmappe als Datenkopie exportieren.');
  }
  const target=paths.get(sheet.getAttributeNS(rel,'id'));
  if(!/^(?:\/xl\/)?worksheets\/sheet\d+\.xml$/.test(target))throw unsupported();
  const path=target.startsWith('/')?target.slice(1):'xl/'+target;
  if(touched.has(path))throw unsupported();
  touched.add(path);
  const xml=await read(path);
  if(xml.getElementsByTagNameNS(ns,'sheetProtection').length)throw unsupported();
  const cells=new Map();
  let changed=false;
  for(const node of xml.getElementsByTagNameNS(ns,'c')){
   const address=node.getAttribute('r');
   if(cells.has(address))throw unsupported();
   cells.set(address,node);
   if(node.getAttribute('t')==='s'){
    const id=sharedIndex(node);
    uses.set(id,(uses.get(id)??0)+1);
   }
   // Cached formula values may depend on edits on any sheet.
   if(node.getElementsByTagNameNS(ns,'f').length){
    node.getElementsByTagNameNS(ns,'v')[0]?.remove();
    changed=true;
   }
  }
  for(const key of new Set([...Object.keys(before.cells),...Object.keys(after.cells)])){
   const value=after.cells[key];
   if(before.cells[key]===value&&before.textCells?.[key]===after.textCells?.[key])continue;
   const cell=cells.get(key);
   if(!cell||!Object.hasOwn(before.cells,key)||cell.getElementsByTagNameNS(ns,'f').length||
      typeof value!=='string'||!value.length)throw unsupported();
   const type=cell.getAttribute('t');
   if(type==='inlineStr'||type==='s'){
    if(!before.textCells?.[key]||value.length>32767||!value.isWellFormed()||
       /[\x00-\x1f\ufffe\uffff]|_x[\da-f]{4}_/i.test(value)||value.startsWith('=')||
       calculate(after.cells,key,after.textCells,updated)!==value)throw unsupported();
    if(type==='inlineStr')replaceText(child(cell,'is'),before.cells[key],value);
    else{
     const id=sharedIndex(cell);
     if(!edits.has(id))edits.set(id,[]);
     edits.get(id).push({cell,old:before.cells[key],value});
    }
    changed=true;
    continue;
   }
   if(!['n',null].includes(type)||after.textCells?.[key]||
      !/^-?(?:0|[1-9]\d*)(?:[.,]\d+)?$/.test(value)||
      value.replace(/\D/g,'').length>15)throw unsupported();
   const v=cell.getElementsByTagNameNS(ns,'v')[0];
   if(!v)throw unsupported();
   v.textContent=value.replace(',','.');
   changed=true;
  }
  if(changed)pending.push([path,xml]);
 }
 if(edits.size){
  const path='xl/sharedStrings.xml',shared=await read(path),root=shared.documentElement;
  if(root.localName!=='sst'||root.namespaceURI!==ns)throw unsupported();
  const items=Array.from(root.children);
  for(const [id,changes] of edits){
   const item=items[id];
   if(item?.localName!=='si'||item.namespaceURI!==ns)throw unsupported();
   // Only reuse a shared slot if every reference is being edited. Otherwise
   // use inline text for the changed cells and retain the original value.
   const reuse=changes.length===uses.get(id);
   for(const [i,{cell,old,value}] of changes.entries()){
    if(reuse&&i===changes.length-1){replaceText(item,old,value);continue;}
    const inline=cell.ownerDocument.createElementNS(ns,'is');
    inline.append(child(item,'t').cloneNode(true));
    replaceText(inline,old,value);
    cell.setAttribute('t','inlineStr');
    cell.replaceChildren(inline);
   }
  }
  // Both counts are optional and may have changed due to inline conversion.
  root.removeAttribute('count');root.removeAttribute('uniqueCount');
  write(path,shared);
 }
 for(const [path,xml] of pending)write(path,xml);
 const calc=book.getElementsByTagNameNS(ns,'calcPr')[0];
 if(calc){
  calc.setAttribute('fullCalcOnLoad','1');calc.setAttribute('forceFullCalc','1');
  write('xl/workbook.xml',book);
 }
 return zip.generateAsync({type:'blob',mimeType:mime,compression:'DEFLATE'});
}
