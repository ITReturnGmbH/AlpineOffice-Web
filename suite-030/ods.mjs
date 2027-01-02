import {checkVisibility,compactScopes} from './references.js';
import {clockSerial,odsTimestamp,timestampFormat} from './number-format.js';
import {fo,number,style,readFormats,odsFormats} from './ods-numbers.js';
import {formula} from './ods-formula.js';
import {officeArchive,parseXml,download} from './presentation.js';

const mime='application/vnd.oasis.opendocument.spreadsheet';
const ns='urn:oasis:names:tc:opendocument:xmlns:';
const office=ns+'office:1.0', table=ns+'table:1.0', text=ns+'text:1.0';
const unsupported=()=>Error('Diese ODS-Funktion oder Zellart wird noch nicht unterstützt. Die Datei bleibt unverändert.');
const typedValues=['value','boolean-value','time-value','date-value','string-value'];
const address=(col,row)=>String.fromCharCode(65+col)+(row+1);

function repeat(node,space,key,max){
 const raw=node.getAttributeNS(space,key)??'1';
 if(!/^[1-9]\d{0,7}$/.test(raw)||Number(raw)>max)throw unsupported();
 return Number(raw);
}
function getText(cell){
 let result='';
 const walker=cell.ownerDocument.createTreeWalker(cell,NodeFilter.SHOW_ELEMENT|NodeFilter.SHOW_TEXT|NodeFilter.SHOW_CDATA_SECTION);
 let paragraphs=0;
 for(let node=walker.nextNode();node;node=walker.nextNode()){
  if(node.nodeType===Node.TEXT_NODE||node.nodeType===Node.CDATA_SECTION_NODE){
   if(node.parentNode!==cell)result+=node.data;
   else if(node.data.trim())throw unsupported();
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

function hiddenTables(documents){
 const definitions=new Map();
 for(const doc of documents)for(const item of doc.getElementsByTagNameNS(style,'style')){
  if(item.getAttributeNS(style,'family')!=='table')continue;
  const props=item.getElementsByTagNameNS(style,'table-properties')[0];
  definitions.set(item.getAttributeNS(style,'name'),{
   display:props?.getAttributeNS(table,'display'),parent:item.getAttributeNS(style,'parent-style-name')
  });
 }
 return sheet=>{
  let name=sheet.getAttributeNS(table,'style-name');
  const seen=new Set();
  while(name&&definitions.has(name)){
   if(seen.has(name)||seen.size>=64)throw unsupported();
   seen.add(name);
   const {display,parent}=definitions.get(name);
   if(display!=null)return ['false','0'].includes(display);
   name=parent;
  }
  return false;
 };
}
const collapsed=node=>['collapse','filter'].includes(node.getAttributeNS(table,'visibility'));
const hiddenStyle='<style:style style:name="AlpHidden" style:family="table"><style:table-properties table:display="false"/></style:style>';
export async function readOds(file){
 if(!file.size||file.size>25*1024*1024)throw unsupported();
 const zip=await officeArchive(new Uint8Array(await file.arrayBuffer()),'content.xml','ods');
 const xml=parseXml(await zip.file('content.xml').async('text'));
 // Numeric cells and formulas can depend on the origin even without date styles.
 const origins=xml.getElementsByTagNameNS(table,'null-date');
 if(origins.length){
  const origin=origins[0],settings=origin.parentElement,sheet=settings?.parentElement;
  if(origins.length!==1||origin.getAttributeNS(table,'date-value')!=='1899-12-30'||
     settings?.namespaceURI!==table||settings.localName!=='calculation-settings'||
     sheet?.namespaceURI!==office||sheet.localName!=='spreadsheet')
   throw Error('Das ODS-Bezugsdatum ist uneindeutig oder weicht vom 30.12.1899 ab. Der Import wurde zum Schutz der Datumswerte abgebrochen.');
 }
 const styles=zip.file('styles.xml');
 const documents=styles?[parseXml(await styles.async('text')),xml]:[xml];
 const {mask,texts}=readFormats(...documents),hidden=hiddenTables(documents);
 const tables=xml.getElementsByTagNameNS(table,'table');
 const sheets=[],names=new Set();
 let budget=2000000;
 if(!tables.length||tables.length>16)throw unsupported();
 for(const sheet of tables){
  const name=sheet.getAttributeNS(table,'name');
  if(!name||name.length>31||names.has(name.toUpperCase())||sheet.parentNode.localName!=='spreadsheet')throw unsupported();
  names.add(name.toUpperCase());
  const cells={},textCells={},formats={},typography={},columns=[];
  const hiddenRows=[],hiddenColumns=[];
  for(const column of sheet.getElementsByTagNameNS(table,'table-column')){
   const count=repeat(column,table,'number-columns-repeated',16384);
   const name=column.getAttributeNS(table,'default-cell-style-name');
   for(let i=0;i<count&&columns.length<26;i++){
    columns.push(name);
    if(collapsed(column))hiddenColumns.push(columns.length);
   }
   if(columns.length>=26)break;
  }
  let row=0;
  for(const tr of sheet.getElementsByTagNameNS(table,'table-row')){
   const height=repeat(tr,table,'number-rows-repeated',1048576);
   if(collapsed(tr))for(let i=row;i<Math.min(200,row+height);i++)hiddenRows.push(i+1);
   const rowStyle=tr.getAttributeNS(table,'default-cell-style-name');
   let col=0;
   for(const cell of tr.children){
    if(cell.namespaceURI!==table||!['covered-table-cell','table-cell'].includes(cell.localName))throw unsupported();
    const width=repeat(cell,table,'number-columns-repeated',16384);
    // A repeated cell can cross column defaults. A named cell or row
    // style overrides the entire column style, even for empty cells.
    const styleName=cell.getAttributeNS(table,'style-name')??rowStyle;
    const type=cell.getAttributeNS(office,'value-type'),expr=cell.getAttributeNS(table,'formula');
    // Never turn untyped data into a blank or substitute a formula's cached label.
    if(expr===''||type===''||(!type&&!expr&&typedValues.some(key=>cell.hasAttributeNS(office,key))))throw unsupported();
    if(!expr&&!type&&!cell.childElementCount){
     if(cell.textContent.trim())throw unsupported();
     for(let x=col;row<200&&x<Math.min(26,col+width);x++){
      const name=styleName??columns[x],properties=texts.get(name),code=mask(name);
      if(!properties&&!code)continue;
      for(let y=row;y<Math.min(200,row+height);y++){
       const key=address(x,y);
       if(properties)typography[key]={...properties};
       if(code)formats[key]=code;
      }
     }
     col+=width;
     continue;
    }
    if(col+width>26||row+height>200)throw Error('ODS-Daten überschreiten 200 Zeilen oder 26 Spalten.');
    let value,literal=false;
    if(expr){
     if(height>1||width>1)throw unsupported();
     value=formula(expr,false);
    }else if(type==='boolean'){
     const raw=cell.getAttributeNS(office,'boolean-value');
     if(!['true','false','1','0'].includes(raw))throw unsupported();
     value=raw==='true'||raw==='1'?'=WAHR()':'=FALSCH()';
    }else if(type==='time'){
     value=String(clockSerial(cell.getAttributeNS(office,'time-value')));
    }else if(type==='date'){
     value=String(odsTimestamp(cell.getAttributeNS(office,'date-value')));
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
     const name=styleName??columns[x];
     if(texts.get(name))typography[key]={...texts.get(name)};
     if(literal)textCells[key]=true;
     const code=type==='date'&&!expr&&!Number.isInteger(Number(value))?timestampFormat:mask(name,type??'string',cell.getAttributeNS(office,'currency'));
     if(code)formats[key]=code;
    }
    col+=width;
   }
   row+=height;
  }
  sheets.push({name,cells,textCells,...(hidden(sheet)?{hiddenState:'hidden'}:{}),
   ...(hiddenRows.length?{hiddenRows}:{}),...(hiddenColumns.length?{hiddenColumns}:{}),
   ...(Object.keys(typography).length?{typography}:{}),...(Object.keys(formats).length?{formats}:{})});
 }
 checkVisibility(sheets);
 return {sheets};
}

export async function openOds(file,name,open){
 if(!confirm('ODS als Datenkopie öffnen? Auch ausgeblendete Blätter, Zeilen und Spalten können sichtbar werden, lokal gespeichert und mit exportiert werden. Bitte vor der Weitergabe prüfen. Unterstützt werden Texte, Zahlen, Wahrheitswerte, Kalendertage mit sekundengenauer Uhrzeit, ausgewählte Formeln sowie ausgewählte Zahlenformate, Schriftstile, Farben und Rahmen. Andere Währungen als EUR und USD erscheinen als Zahlen. Weitere Stile und Objekte werden nicht übernommen.'))return;
 const data=await readOds(file);
 await open('calc',name,data);
}

function escape(value){
 if(!value.isWellFormed()||/[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]/.test(value))throw unsupported();
 return value.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
}
function tableXml(sheet,calculate,sheets,formats){
 const {name,cells,textCells}=sheet;
 const rows=new Set(sheet.hiddenRows),columns=new Set(sheet.hiddenColumns);
 let width=Math.max(1,...columns),height=Math.max(1,...rows);
 for(const key of new Set([...Object.keys(cells),...Object.keys(sheet.formats??{}),...Object.keys(sheet.typography??{})])){
  if(!/^[A-Z][1-9]\d{0,2}$/.test(key)||Number(key.slice(1))>200)throw unsupported();
  width=Math.max(width,key.charCodeAt(0)-64);
  height=Math.max(height,Number(key.slice(1)));
 }
 let xml='<table:table table:name="'+escape(name)+'"'+(sheet.hiddenState?' table:style-name="AlpHidden"':'')+'>';
 const visibility=(set,n)=>set.has(n)?' table:visibility="collapse"':'';
 if(columns.size){
  for(let i=1;i<=width;i++)xml+='<table:table-column'+visibility(columns,i)+'/>';
 }else xml+='<table:table-column table:number-columns-repeated="'+width+'"/>';
 for(let y=0;y<height;y++){
  xml+='<table:table-row'+visibility(rows,y+1)+'>';
  for(let x=0;x<width;x++){
   const key=address(x,y),raw=cells[key];
   if(raw===undefined){xml+='<table:table-cell '+formats.empty(sheet.typography?.[key],sheet.formats?.[key])+'/>';continue;}
   if(raw.length>32767)throw unsupported();
   const value=calculate(cells,key,textCells,sheets,true);
   const expr=!textCells?.[key]&&raw.startsWith('=');
   if(expr&&value===undefined)throw Error(name+' · '+key+' – Formel konnte nicht berechnet werden. Bitte vor dem ODS-Export korrigieren.');
   const {attributes,label}=formats.cell(sheet,key,value);
   const f=expr?' table:formula="'+escape(formula(compactScopes(raw),true))+'"':'';
   const body=escape(label).replace(/ +/g,s=>'<text:s text:c="'+s.length+'"/>').replaceAll('\t','<text:tab/>').replace(/\r\n?|\n/g,'<text:line-break/>');
   xml+='<table:table-cell '+attributes+f+'><text:p>'+body+'</text:p></table:table-cell>';
  }
  xml+='</table:table-row>';
 }
 return xml+'</table:table>';
}
export async function writeOds(doc,calculate){
 doc={title:doc.title,data:structuredClone(doc.data)};
 const {default:Zip}=await import('./jszip.min-Brn995oq.js');
 const zip=new Zip();
 checkVisibility(doc.data.sheets);
 const formats=odsFormats();
 const content=doc.data.sheets.map(s=>tableXml(s,calculate,doc.data.sheets,formats)).join('');
 zip.file('mimetype',mime,{compression:'STORE'});
 zip.file('content.xml','<office:document-content xmlns:office="'+office+'" xmlns:table="'+table+'" xmlns:text="'+text+'" xmlns:number="'+number+'" xmlns:style="'+style+'" xmlns:fo="'+fo+'" xmlns:of="'+ns+'of:1.2" office:version="1.2">'+formats.faces()+'<office:automatic-styles>'+formats.xml()+(doc.data.sheets.some(s=>s.hiddenState)?hiddenStyle:'')+'</office:automatic-styles><office:body><office:spreadsheet>'+content+'</office:spreadsheet></office:body></office:document-content>');
 zip.file('META-INF/manifest.xml','<manifest:manifest xmlns:manifest="'+ns+'manifest:1.0" manifest:version="1.2"><manifest:file-entry manifest:full-path="/" manifest:version="1.2" manifest:media-type="'+mime+'"/><manifest:file-entry manifest:full-path="content.xml" manifest:media-type="text/xml"/></manifest:manifest>');
 const file=await zip.generateAsync({type:'blob',mimeType:mime,compression:'DEFLATE'});
 const copy=await readOds(file);
 if(copy.sheets.length!==doc.data.sheets.length)throw unsupported();
 for(const [index,sheet] of doc.data.sheets.entries()){
  const saved=copy.sheets[index];
  if(!!saved.hiddenState!==!!sheet.hiddenState||['hiddenRows','hiddenColumns'].some(key=>
    JSON.stringify(saved[key]??[])!==JSON.stringify(sheet[key]??[])))
   throw Error('Ausblendungen beim ODS-Export verändert. Export abgebrochen.');
  if(saved.name!==sheet.name||Object.keys(saved.cells).length!==Object.keys(sheet.cells).length)throw unsupported();
  for(const [key,properties] of Object.entries(sheet.typography??{})){
   if(Object.entries(properties).some(([field,value])=>saved.typography?.[key]?.[field]!==value))
    throw Error(sheet.name+' · '+key+' – Schriftgestaltung beim ODS-Export verändert. Export abgebrochen.');
  }
  for(const key of new Set([...Object.keys(sheet.formats??{}),...Object.keys(saved.formats??{})])){
   if(saved.formats?.[key]!==sheet.formats?.[key])
    throw Error(sheet.name+' · '+key+' – Zahlenformat beim ODS-Export verändert. Export abgebrochen.');
  }
  for(const key of Object.keys(sheet.cells)){
   const original=calculate(sheet.cells,key,sheet.textCells,doc.data.sheets,true);
   const restored=calculate(saved.cells,key,saved.textCells,copy.sheets,true);
   const expected=typeof original==='string'?original.replace(/\r\n?/g,'\n'):original;
   if(expected!==restored)throw Error(sheet.name+' · '+key+' – Zellwert beim ODS-Export verändert. Export abgebrochen.');
  }
 }
 download(doc.title+'.ods',file);
}
