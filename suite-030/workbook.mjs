import {download,officeArchive,parseXml} from './presentation.js';

// Keep the original file only for this open document and browser session.
// No source archive or extra hidden content is written to the project store.
const sources=new WeakMap();
const ns='http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const rel='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const mime='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const unsupported=()=>Error('Formatkopie nur für geänderte Zahlen in bestehenden Zahlenzellen bei unveränderter Blattstruktur. Für andere Änderungen die Datenkopie verwenden.');
export function rememberSource(data,file){
 sources.set(data,{file,sheets:structuredClone(data.sheets)});
}
export function attachLayoutExport(doc,view){
 const source=sources.get(doc.data);
 if(!source)return;
 view.output['XLSX mit Originallayout (Zahlen)']=async()=>{
  if(!confirm('Diese Kopie behält auch ausgeblendete Informationen des Originals. Formeln müssen beim Öffnen neu berechnet werden. Weiter?'))return;
  const copy=await numericCopy(source.file,source.sheets,structuredClone(doc.data.sheets));
  download(doc.title+'-Layout.xlsx',copy);
 };
}
export async function numericCopy(file,original,updated){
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
 for(const [index,before] of original.entries()){
  const after=updated[index],sheet=sheets[index];
  if(before.name!==after.name||before.name!==sheet.getAttribute('name'))throw unsupported();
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
   if(!cell||!['n',null].includes(cell.getAttribute('t'))||cell.getElementsByTagNameNS(ns,'f').length||
      typeof value!=='string'||! /^-?(?:0|[1-9]\d*)(?:[.,]\d+)?$/.test(value)||
      value.replace(/\D/g,'').length>15)throw unsupported();
   const v=cell.getElementsByTagNameNS(ns,'v')[0];
   if(!v||!Object.hasOwn(before.cells,key))throw unsupported();
   v.textContent=value.replace(',','.');
   changed=true;
  }
  if(changed)write(path,xml);
 }
 const calc=book.getElementsByTagNameNS(ns,'calcPr')[0];
 if(calc){
  calc.setAttribute('fullCalcOnLoad','1');calc.setAttribute('forceFullCalc','1');
  write('xl/workbook.xml',book);
 }
 return zip.generateAsync({type:'blob',mimeType:mime,compression:'DEFLATE'});
}
