import Zip from './jszip.min-Brn995oq.js';
import {officeArchive,parseXml,download} from './presentation.js';

const mime='application/vnd.oasis.opendocument.spreadsheet';
const ns='urn:oasis:names:tc:opendocument:xmlns:';
const office=ns+'office:1.0', table=ns+'table:1.0', text=ns+'text:1.0';
const functions={SUM:'SUMME',AVERAGE:'MITTELWERT',MIN:'MIN',MAX:'MAX',COUNT:'ANZAHL',PRODUCT:'PRODUKT',ABS:'ABS',ROUND:'RUNDEN',IF:'WENN',AND:'UND',OR:'ODER'};
const english=Object.fromEntries(Object.entries(functions).map(([k,v])=>[v,k]));
const unsupported=()=>Error('Diese ODS-Funktion oder Zellart wird noch nicht unterstützt. Die Datei bleibt unverändert.');
const address=(col,row)=>String.fromCharCode(65+col)+(row+1);

function formula(value,writing){
 if(value.length>1024||!(writing?value.startsWith('='):value.startsWith('of:=')))throw unsupported();
 const parts=value.slice(writing?1:4).toUpperCase().match(/\[\.[A-Z]\d+(?::\.[A-Z]\d+)?\]|[A-ZÄ]+(?=\s*\()|[A-Z]\d+(?::[A-Z]\d+)?|\d+(?:[.,]\d+)?|[\s\S]/g);
 if(!parts)throw unsupported();
 return (writing?'of:=':'=')+parts.map(part=>{
  if(/^[A-ZÄ]+$/.test(part)){
   const fn=(writing?english:functions)[part];
   if(!fn)throw unsupported();
   return fn;
  }
  if(/^[0-9]+(?:[.,][0-9]+)?$/.test(part)){
   if(!writing&&part.includes(','))throw unsupported();
   return part.replace(',','.');
  }
  if(/^[\s()+*/;=<>-]$/.test(part))return part;
  if(writing?part.startsWith('['):!part.startsWith('['))throw unsupported();
  const refs=(writing?part:part.slice(2,-1)).split(writing?':':':.');
  if(!refs.every(ref=>/^[A-Z][1-9]\d{0,2}$/.test(ref)&&Number(ref.slice(1))<=200))throw unsupported();
  return writing?'[.'+refs.join(':.')+']':refs.join(':');
 }).join('');
}
function repeat(node,space,key,max){
 const raw=node.getAttributeNS(space,key)??'1';
 if(!/^[1-9]\d{0,7}$/.test(raw)||Number(raw)>max)throw unsupported();
 return Number(raw);
}
function getText(cell){
 let result='';
 const walker=cell.ownerDocument.createTreeWalker(cell,NodeFilter.SHOW_ELEMENT|NodeFilter.SHOW_TEXT);
 let paragraphs=0;
 for(let node=walker.nextNode();node;node=walker.nextNode()){
  if(node.nodeType===Node.TEXT_NODE){
   if(node.parentNode!==cell)result+=node.data;
  }else if(node.namespaceURI!==text)throw unsupported();
  else switch(node.localName){
   case 'p':if(paragraphs++)result+='\n';break;
   case 'span':break;
   case 's':result+=' '.repeat(repeat(node,text,'c',32767));break;
   case 'tab':result+='\t';break;
   case 'line-break':result+='\n';break;
   default:throw unsupported();
  }
  if(result.length>32767)throw unsupported();
 }
 return result;
}

export async function readOds(file){
 if(!file.size||file.size>25*1024*1024)throw unsupported();
 const zip=await officeArchive(new Uint8Array(await file.arrayBuffer()),'content.xml');
 if(await zip.file('mimetype')?.async('text')!==mime)throw unsupported();
 const xml=parseXml(await zip.file('content.xml').async('text'));
 const tables=xml.getElementsByTagNameNS(table,'table');
 const sheets=[],names=new Set();
 let budget=2000000;
 if(!tables.length||tables.length>16)throw unsupported();
 for(const sheet of tables){
  const name=sheet.getAttributeNS(table,'name');
  if(!name||name.length>31||names.has(name.toUpperCase())||sheet.parentNode.localName!=='spreadsheet')throw unsupported();
  names.add(name.toUpperCase());
  const cells={},textCells={};
  let row=0;
  for(const tr of sheet.getElementsByTagNameNS(table,'table-row')){
   const height=repeat(tr,table,'number-rows-repeated',1048576);
   let col=0;
   for(const cell of tr.children){
    if(cell.namespaceURI!==table||!['covered-table-cell','table-cell'].includes(cell.localName))throw unsupported();
    const width=repeat(cell,table,'number-columns-repeated',16384);
    const type=cell.getAttributeNS(office,'value-type'),expr=cell.getAttributeNS(table,'formula');
    if(!expr&&!type&&!cell.childElementCount){
     if(cell.textContent.trim()||cell.hasAttributeNS(office,'value')||cell.hasAttributeNS(office,'string-value'))throw unsupported();
     col+=width;
     continue;
    }
    if(col+width>26||row+height>200)throw Error('ODS-Daten überschreiten 200 Zeilen oder 26 Spalten.');
    let value,literal=false;
    if(expr){
     if(height>1||width>1)throw unsupported();
     value=formula(expr,false);
    }else if(type==='float'||type==='percentage'||type==='currency'){
     value=cell.getAttributeNS(office,'value');
     if(!value||!/^[-+]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(value)||!Number.isFinite(Number(value)))throw unsupported();
    }else if(type==='string'||!type){
     literal=true;
     value=cell.getAttributeNS(office,'string-value')??getText(cell);
    }else throw unsupported();
    budget-=(value.length+12)*width*height;
    if(budget<0||value.length>32767)throw unsupported();
    for(let y=row;y<row+height;y++)for(let x=col;x<col+width;x++){
     const key=address(x,y);
     cells[key]=value;
     if(literal)textCells[key]=true;
    }
    col+=width;
   }
   row+=height;
  }
  sheets.push({name,cells,textCells});
 }
 return {sheets};
}

export async function openOds(file,name,open){
 if(!confirm('ODS als Datenkopie öffnen? Unterstützt werden einfache Zahlen, Texte und ausgewählte Formeln. Formate, Objekte und ausgeblendete Zustände werden nicht übernommen. Prozent- und Währungswerte erscheinen als Zahlen.'))return;
 const data=await readOds(file);
 await open('calc',name,data);
}

function escape(value){
 if(!value.isWellFormed()||/[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]/.test(value))throw unsupported();
 return value.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
}
function tableXml(sheet,calculate){
 const {name,cells,textCells}=sheet;
 let width=1,height=1;
 for(const key of Object.keys(cells)){
  if(!/^[A-Z][1-9]\d{0,2}$/.test(key)||Number(key.slice(1))>200)throw unsupported();
  width=Math.max(width,key.charCodeAt(0)-64);
  height=Math.max(height,Number(key.slice(1)));
 }
 let xml='<table:table table:name="'+escape(name)+'"><table:table-column table:number-columns-repeated="'+width+'"/>';
 for(let y=0;y<height;y++){
  xml+='<table:table-row>';
  for(let x=0;x<width;x++){
   const key=address(x,y),raw=cells[key];
   if(raw===undefined){xml+='<table:table-cell/>';continue;}
   if(raw.length>32767)throw unsupported();
   const value=calculate(cells,key,textCells);
   const expr=!textCells?.[key]&&raw.startsWith('=');
   if(expr&&typeof value!=='number')throw Error(name+' · '+key+' – nur Formeln mit numerischem Ergebnis werden als ODS gespeichert.');
   const attributes=typeof value==='number'?'office:value-type="float" office:value="'+value+'"':'office:value-type="string"';
   const f=expr?' table:formula="'+escape(formula(raw,true))+'"':'';
   const body=escape(String(value)).replace(/ +/g,s=>'<text:s text:c="'+s.length+'"/>').replaceAll('\t','<text:tab/>').replace(/\r\n?|\n/g,'<text:line-break/>');
   xml+='<table:table-cell '+attributes+f+'><text:p>'+body+'</text:p></table:table-cell>';
  }
  xml+='</table:table-row>';
 }
 return xml+'</table:table>';
}
export async function writeOds(doc,calculate){
 doc={title:doc.title,data:structuredClone(doc.data)};
 const zip=new Zip();
 const content=doc.data.sheets.map(s=>tableXml(s,calculate)).join('');
 zip.file('mimetype',mime,{compression:'STORE'});
 zip.file('content.xml','<office:document-content xmlns:office="'+office+'" xmlns:table="'+table+'" xmlns:text="'+text+'" xmlns:of="'+ns+'of:1.2" office:version="1.2"><office:body><office:spreadsheet>'+content+'</office:spreadsheet></office:body></office:document-content>');
 zip.file('META-INF/manifest.xml','<manifest:manifest xmlns:manifest="'+ns+'manifest:1.0" manifest:version="1.2"><manifest:file-entry manifest:full-path="/" manifest:version="1.2" manifest:media-type="'+mime+'"/><manifest:file-entry manifest:full-path="content.xml" manifest:media-type="text/xml"/></manifest:manifest>');
 const file=await zip.generateAsync({type:'blob',mimeType:mime,compression:'DEFLATE'});
 const copy=await readOds(file);
 if(copy.sheets.length!==doc.data.sheets.length)throw unsupported();
 for(const [index,sheet] of doc.data.sheets.entries()){
  const saved=copy.sheets[index];
  if(saved.name!==sheet.name||Object.keys(saved.cells).length!==Object.keys(sheet.cells).length)throw unsupported();
  for(const key of Object.keys(sheet.cells)){
   const original=calculate(sheet.cells,key,sheet.textCells);
   const restored=calculate(saved.cells,key,saved.textCells);
   if(original!==restored)throw Error(sheet.name+' · '+key+' – Zellwert beim ODS-Export verändert. Export abgebrochen.');
  }
 }
 download(doc.title+'.ods',file);
}
