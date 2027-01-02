import {checkVisibility,hasHidden} from './references.js';
import {borderSides,borderValue,cellEdges,validTypography,validFormats,importedFormat,earlyExcelDate} from './number-format.js';
import {download,officeArchive,parseXml} from './presentation.js';

// Keep the original file only for this open document and browser session.
// The project stores parsed cells (including hidden rows and sheets), never the source archive.
const sources=new WeakMap();
const ns='http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const rel='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const mime='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const unsupported=()=>Error('Formatkopie nur für Zahlen und einfache Texte in bestehenden Zellen desselben Typs bei unveränderter Blattstruktur. Für andere Änderungen die Datenkopie verwenden.');
export function rememberSource(data,file){
 sources.set(data,{file,sheets:structuredClone(data.sheets)});
}
export function attachLayoutExport(doc,view,calculate){
 // Only the evaluator can tell whether a branch ran and whether a
 // calculated or cross-sheet lookup vector actually contained a gap.
 const checkLookups=()=>{
  const sheets=doc.data.sheets;
  for(const sheet of sheets){
   for(const [key,raw] of Object.entries(sheet.cells)){
    if(sheet.textCells?.[key]||!raw.startsWith('=')||!/XVERWEIS\s*\(/i.test(raw))continue;
    let address;
    calculate(sheet.cells,key,sheet.textCells,sheets,true,undefined,(name,cell)=>{address??=name+' · '+cell;});
    if(address)return confirm('XVERWEIS in '+address+' sucht näherungsweise in einem Bereich mit leeren Suchzellen. AlpineCalc überspringt diese Zellen. LibreOffice kann beim Neuberechnen ein anderes Ergebnis liefern. Formeln trotzdem exportieren?');
   }
  }
  return true;
 };
 const visibility=ods=>{
  const sheets=doc.data.sheets;
  if(!sheets.some(hasHidden))return true;
  const extra=ods&&sheets.some(s=>s.hiddenState==='veryHidden')?' In ODS werden besonders ausgeblendete Excel-Blätter nur einfach ausgeblendet.':'';
  return confirm('Ausgeblendete Daten bleiben in der Datei enthalten und können wieder eingeblendet werden.'+extra+' Trotzdem exportieren?');
 };
 const ods='OpenDocument-Tabelle (.ods)',saveOds=view.output[ods];
 view.output[ods]=()=>{if(visibility(true)&&checkLookups())return saveOds();};
 const checkDates=()=>{
  const address=earlyExcelDate(doc.data.sheets,calculate);
  return !address||confirm('Historisches Excel-Datum in '+address+'. LibreOffice kann Daten vor dem 1. März 1900 um einen Tag versetzt anzeigen. Der 29. Februar 1900 ist ein fiktiver Excel-Tag. XLSX mit unveränderten Excel-Zahlenwerten speichern?');
 };
 const key='Excel-Arbeitsmappe (.xlsx)',save=view.output[key];
 view.output[key]=()=>{if(visibility(false)&&checkDates()&&checkLookups())return save();};
 const source=sources.get(doc.data);
 if(!source)return;
 view.output['XLSX mit Originallayout (Zahlen und Text)']=async()=>{
  if(!checkDates()||!checkLookups()||!confirm('Diese Kopie behält auch ausgeblendete Informationen des Originals. Formeln müssen beim Öffnen neu berechnet werden. Weiter?'))return;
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
 const sheets=worksheetPaths(book,rels);
 if(sheets.length!==original.length)throw unsupported();
 const uses=new Map(),edits=new Map(),pending=[];

 for(const [index,before] of original.entries()){
  const after=updated[index],sheet=sheets[index];
  if(before.name!==after.name||before.name!==sheet.name)throw unsupported();
  if(['hiddenRows','hiddenColumns','hiddenState'].some(key=>JSON.stringify(before[key])!==JSON.stringify(after[key])))
   throw Error('Ausblendungen geändert. Bitte die Excel-Arbeitsmappe als Datenkopie exportieren.');
  if(JSON.stringify(before.typography)!==JSON.stringify(after.typography))throw Error('Zellgestaltung geändert. Bitte die Excel-Arbeitsmappe als Datenkopie exportieren.');
  const keys=new Set([...Object.keys(before.formats??{}),...Object.keys(after.formats??{})]);
  for(const key of keys){
   if(before.formats?.[key]!==after.formats?.[key])
    throw Error('Zahlenformat geändert. Bitte die Excel-Arbeitsmappe als Datenkopie exportieren.');
  }
  const {path}=sheet;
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

// Import only a small, allowlisted set of explicit cell properties. Keep
// package-level style inheritance and theme resolution out of the editor.
const first=(node,key)=>node?.getElementsByTagNameNS(ns,key)[0];
async function part(zip,path){
 const entry=zip.file(path);
 if(!entry)throw Error('Fehlender XLSX-Bestandteil: '+path);
 return parseXml(await entry.async('text'));
}
const styleIndex=s=>s&&/^\d{1,5}$/.test(s)?Number(s):0;
function rgb(node){
 const color=node?.getAttribute('rgb');
 if(/^(?:ff)?[0-9a-f]{6}$/i.test(color))return '#'+color.slice(-6).toLowerCase();
}
// Resolve sheet identities before the flat reader can merge duplicate names
// or silently fall back to a sheet with the same ordinal in the archive.
function worksheetPaths(book,rels){
 const properties=book.getElementsByTagNameNS(ns,'workbookPr');
 const epoch=properties[0]?.getAttribute('date1904')?.trim()??'0';
 if(properties.length>1||properties.length&&properties[0].parentElement!==book.documentElement||
    !['0','1','false','true'].includes(epoch))throw Error('Das XLSX-Datumssystem ist uneindeutig.');
 if(epoch==='1'||epoch==='true')throw Error('Das Datumssystem 1904 wird noch nicht unterstützt.');
 const links=new Map(),ids=new Set(),names=new Set(),paths=new Set();
 const invalid=()=>Error('Uneindeutige oder nicht unterstützte XLSX-Blattverknüpfung. Bitte die Arbeitsmappe prüfen.');
 const packageNS='http://schemas.openxmlformats.org/package/2006/relationships';
 for(const link of rels.getElementsByTagNameNS('*','Relationship')){
  const id=link.getAttribute('Id');
  if(!id||links.has(id)||link.namespaceURI!==packageNS||link.parentElement!==rels.documentElement)throw invalid();
  links.set(id,link);
 }
 return Array.from(book.getElementsByTagNameNS(ns,'sheet'),sheet=>{
  const id=sheet.getAttribute('sheetId'),name=sheet.getAttribute('name');
  const link=links.get(sheet.getAttributeNS(rel,'id'));
  if(!/^\d+$/.test(id)||!Number.isSafeInteger(Number(id))||Number(id)<1||ids.has(Number(id))||
     !name||names.has(name.toUpperCase())||link?.getAttribute('Type')!==rel+'/worksheet')throw invalid();
  const target=link.getAttribute('Target');
  if(!/^(?:\/xl\/)?worksheets\/[^/\\?#]+\.xml$/.test(target))throw invalid();
  const path=target.startsWith('/')?target.slice(1):'xl/'+target;
  if(paths.has(path.toLowerCase()))throw invalid();
  ids.add(Number(id));names.add(name.toUpperCase());paths.add(path.toLowerCase());
  return {name,path,state:sheet.getAttribute("state")};
 });
}

// SheetJS skips empty cells. Read their explicit number formats from cellXfs.
function numberCodes(styles){
 // Match openpyxl's spelling of the locale-dependent built-in 14.
 // Keep an explicit m/d/yy mask separate by assigning it a custom ID.
 const codes=new Map([[1,'0'],[2,'0.00'],[3,'#,##0'],[4,'#,##0.00'],[9,'0%'],[10,'0.00%'],[14,'mm-dd-yy']]);
 for(const node of first(styles,'numFmts')?.children??[]){
  const id=styleIndex(node.getAttribute('numFmtId'));
  if(id)codes.set(id,importedFormat(node.getAttribute('formatCode')));
 }
 return codes;
}

async function workbookStyles(zip){
 if(!zip.file('xl/styles.xml'))return [];
 const styles=await part(zip,'xl/styles.xml');
 const fonts=Array.from(first(styles,'fonts')?.children??[],font=>{
  const result={};
  function keep(key,value){
   if(value&&validTypography({A1:{[key]:value}}))result[key]=value;
  }
  for(const [tag,key,value] of [['b','weight','bold'],['i','slant','italic'],['u','underline','underline']]){
   const setting=first(font,tag);
   if(setting&&[null,'true','1','single'].includes(setting.getAttribute('val')))keep(key,value);
  }
  keep('color',rgb(first(font,'color')));
  keep('family',first(font,'name')?.getAttribute('val'));
  keep('size',Number(first(font,'sz')?.getAttribute('val'))+'pt');
  return result;
 });
 const fills=Array.from(first(styles,'fills')?.children??[],fill=>{
  const pattern=first(fill,'patternFill');
  if(pattern?.getAttribute('patternType')==='solid')return rgb(first(pattern,'fgColor'));
 });
 const borders=Array.from(first(styles,'borders')?.children??[],border=>borderValue(borderSides.filter(side=>{
  const edge=first(border,side);
  return edge?.getAttribute('style')==='thin'&&rgb(first(edge,'color'))==='#475569';
 })));
 const codes=numberCodes(styles);
 const formats=Array.from(first(styles,'cellXfs')?.children??[],xf=>{
  const id=styleIndex(xf.getAttribute('fontId'));
  const props=id&&xf.getAttribute('applyFont')!=='0'?{...fonts[id]}:{};
  const fill=fills[styleIndex(xf.getAttribute('fillId'))];
  if(fill&&validTypography({A1:{fill}})&&xf.getAttribute('applyFill')!=='0')props.fill=fill;
  const border=borders[styleIndex(xf.getAttribute('borderId'))];
  if(border&&xf.getAttribute('applyBorder')!=='0')props.border=border;
  if(xf.getAttribute('applyAlignment')!=='0'&&['1','true'].includes(first(xf,'alignment')?.getAttribute('wrapText')))props.wrap='pre-wrap';
  const align=first(xf,'alignment')?.getAttribute('horizontal');
  if(['left','center','right'].includes(align)&&xf.getAttribute('applyAlignment')!=='0')props.align=align;
  const code=['0','false'].includes(xf.getAttribute('applyNumberFormat'))?undefined:codes.get(styleIndex(xf.getAttribute('numFmtId')));
  return {props:Object.keys(props).length?props:undefined,code};
 });
 return formats;
}

// A cached value is not a substitute for an editable formula. SheetJS
// expands shared followers, but an orphan can look like an ordinary number.
function checkFormula(cell,sheet,address,groups){
 const formula=first(cell,'f');
 const fail=reason=>{throw Error('XLSX-Import gestoppt bei '+sheet.name+'!'+address+'. '+reason);};
 if(!formula){
  if(cell.getAttribute('t')==='e')fail('Excel-Fehlerwert ohne Formel. Bitte den Fehler in der Quelldatei korrigieren.');
  return;
 }
 const kind=formula.getAttribute('t')??'normal';
 if(kind==='array'||kind==='dataTable')
  fail('Matrixformeln und Excel-Datentabellen können noch nicht zuverlässig neu berechnet werden.');
 const invalid=()=>fail('Formel fehlt oder ist nicht eindeutig auflösbar. Bitte die Quelldatei prüfen.');
 if(kind==='shared'){
  const id=formula.getAttribute('si');
  if(!/^\d+$/.test(id))invalid();
  if(formula.textContent.trim()){
   const range=/^([A-Z])([1-9]\d{0,2})(?::([A-Z])([1-9]\d{0,2}))?$/.exec(formula.getAttribute('ref'));
   if(!range||groups.has(id))invalid();
   const [,left,top,right=left,bottom=top]=range;
   groups.set(id,{left,right,top:+top,bottom:+bottom});
  }
  const group=groups.get(id),row=Number(address.slice(1));
  if(!group||address[0]<group.left||address[0]>group.right||row<group.top||row>group.bottom)invalid();
 }else if(kind!=='normal'||!formula.textContent.trim())invalid();
 if(sheet.textCells?.[address]||!sheet.cells[address]?.startsWith('=')||sheet.cells[address].length<2)invalid();
}

// The bundled reader decodes numeric XML references as a single UTF-16
// unit. Expand supplementary characters before parsing, on the disposable
// import archive only. Keep the original File intact for layout copies.
async function readerBytes(zip,bytes,sheets){
 let changed=false;
 for(const path of ['xl/workbook.xml','xl/sharedStrings.xml',...sheets.map(sheet=>sheet.path)]){
  const entry=zip.file(path);
  if(!entry)continue;
  const source=await entry.async('text');
  if(!source.includes('&#'))continue;
  const fixed=source.replace(/<!\[CDATA\[[\s\S]*?\]\]>|<!--[\s\S]*?-->|<\?[\s\S]*?\?>|&#(x[\da-fA-F]+|\d+);/g,(raw,code)=>{
   if(!code)return raw;
   const point=Number(code.startsWith('x')?'0'+code:code);
   return point>=0x10000&&point<=0x10ffff?String.fromCodePoint(point):raw;
  });
  if(fixed===source)continue;
  parseXml(source);
  zip.file(path,fixed,{createFolders:false});
  changed=true;
 }
 return changed?zip.generateAsync({type:'arraybuffer'}):bytes;
}

// Validate even when no styles are present. SheetJS keeps only one of
// several cells at the same address, so checking the parsed map alone loses data.
function readVisibility(xml,sheet,state){
 if(state&&state!=='visible')sheet.hiddenState=state;
 const hidden=node=>['1','true'].includes(node.getAttribute('hidden'));
 const rows=new Set(),cols=new Set();
 for(const row of first(xml,'sheetData').children){
  if(!hidden(row))continue;
  const n=Number(row.getAttribute('r'));
  if(!Number.isInteger(n)||n<1)throw Error('Ungültige ausgeblendete XLSX-Zeile.');
  if(n<=200)rows.add(n);
 }
 for(const col of xml.getElementsByTagNameNS(ns,'col')){
  if(!hidden(col))continue;
  const start=Number(col.getAttribute('min')),end=Number(col.getAttribute('max'));
  if(!Number.isInteger(start)||!Number.isInteger(end)||start<1||start>end)throw Error('Ungültige ausgeblendete XLSX-Spalte.');
  for(let n=start;n<=Math.min(end,26);n++)cols.add(n);
 }
 if(rows.size)sheet.hiddenRows=[...rows].sort((a,b)=>a-b);
 if(cols.size)sheet.hiddenColumns=[...cols].sort((a,b)=>a-b);
}
export async function readWorkbook(zip,bytes,parse){
 const sheets=worksheetPaths(await part(zip,'xl/workbook.xml'),await part(zip,'xl/_rels/workbook.xml.rels'));
 const data=parse(await readerBytes(zip,bytes,sheets));
 if(!sheets.length||sheets.length!==data.sheets.length)throw Error('Abweichende XLSX-Blattanzahl.');
 const formats=await workbookStyles(zip);
 for(const [index,{name,path}] of sheets.entries()){
  const sheet=data.sheets[index],xml=await part(zip,path);
  if(sheet.name!==name||xml.documentElement.localName!=='worksheet'||xml.documentElement.namespaceURI!==ns||
     xml.getElementsByTagNameNS(ns,'sheetData').length!==1)throw Error('Ungültiges XLSX-Arbeitsblatt.');
  readVisibility(xml,sheet,sheets[index].state);
  const seen=new Set(),groups=new Map();
  for(const cell of xml.getElementsByTagNameNS(ns,'c')){
   const address=cell.getAttribute('r'),row=cell.parentElement;
   const invalid=()=>Error('Uneindeutige XLSX-Zelle in Blatt '+(index+1)+'. Bitte Zelladressen und Werte prüfen.');
   const match=/^[A-Z]{1,3}([1-9]\d{0,6})$/.exec(address);
   if(!match||seen.has(address)||row.localName!=='row'||row.parentElement?.localName!=='sheetData'||
      row.hasAttribute('r')&&row.getAttribute('r')!==match[1])throw invalid();
   seen.add(address);
   const fields=new Set();
   for(const node of cell.children){
    if(node.namespaceURI!==ns||!['v','f','is'].includes(node.localName))continue;
    if(fields.has(node.localName))throw invalid();
    fields.add(node.localName);
   }
   if(fields.has('is')&&(fields.has('v')||fields.has('f')))throw invalid();
   checkFormula(cell,sheet,address,groups);
   if((fields.has('f')||first(cell,'v')?.textContent||first(cell,'is')?.textContent)&&
      !Object.hasOwn(sheet.cells,address))throw invalid();
   const {props,code}=formats[styleIndex(cell.getAttribute('s'))]??{};
   if(code&&!Object.hasOwn(sheet.cells,address)&&validFormats({[address]:code}))(sheet.formats??={})[address]=code;
   if(props&&validTypography({[address]:props}))(sheet.typography??={})[address]={...props};
  }
 }
 checkVisibility(data.sheets);
 return data;
}

// Only modify fresh SheetJS output. Cell values, cached formula results,
// references and formats on populated cells stay under the existing exporter’s control.
function needsStyles(sheet){
 return hasHidden(sheet)||sheet.typography||Object.keys(sheet.formats??{}).some(key=>!sheet.cells[key]);
}

export async function styledXlsx(data,encode){
 checkVisibility(data.sheets);
 const bytes=encode(data);
 if(!data.sheets.some(needsStyles))return bytes;
 const zip=await officeArchive(new Uint8Array(bytes),'xl/workbook.xml');
 const styles=await part(zip,'xl/styles.xml');
 const fonts=first(styles,'fonts'),formats=first(styles,'cellXfs');
 const fills=first(styles,'fills'),borders=first(styles,'borders');
 const fontIds=new Map(),formatIds=new Map(),fillIds=new Map();
 const borderIds=new Map();
 const argb=color=>'FF'+color.slice(1).toUpperCase();
 function element(parent,tag,attributes={}){
  const node=parent.ownerDocument.createElementNS(ns,tag);
  for(const [key,value] of Object.entries(attributes))node.setAttribute(key,value);
  return node;
 }
 const codes=numberCodes(styles),ids=new Map();
 for(const [id,code] of codes)if(code)ids.set(code,id);
 let next=164;
 function numberId(code){
  if(ids.has(code))return ids.get(code);
  let group=first(styles,'numFmts');
  if(!group){
   group=element(styles.documentElement,'numFmts');
   styles.documentElement.prepend(group);
  }
  while(codes.has(next))next++;
  const id=next++;
  group.append(element(group,'numFmt',{numFmtId:id,formatCode:code}));
  group.setAttribute('count',group.childElementCount);
  ids.set(code,id);
  return id;
 }
 function styleId(base,props,code){
  const {weight,slant,underline,size,family,align,color,fill,border,wrap}=props;
  let fontId=0;
  if(weight||slant||underline||size||family||color){
   const key=JSON.stringify([weight,slant,underline,size,family,color]);
   if(!fontIds.has(key)){
    const font=element(fonts,'font');
    if(weight)font.append(element(font,'b'));
    if(slant)font.append(element(font,'i'));
    if(underline)font.append(element(font,'u',{val:'single'}));
    if(color)font.append(element(font,'color',{rgb:argb(color)}));
    if(size)font.append(element(font,'sz',{val:parseInt(size,10)}));
    if(family)font.append(element(font,'name',{val:family}));
    fontIds.set(key,fonts.childElementCount);
    fonts.append(font);
   }
   fontId=fontIds.get(key);
  }
  if(fill&&!fillIds.has(fill)){
   const node=element(fills,'fill'),pattern=element(node,'patternFill',{patternType:'solid'});
   pattern.append(element(pattern,'fgColor',{rgb:argb(fill)}),element(pattern,'bgColor',{indexed:64}));
   node.append(pattern);fillIds.set(fill,fills.childElementCount);fills.append(node);
  }
  if(border&&!borderIds.has(border)){
   const node=element(borders,'border');
   for(const side of cellEdges(border)){
    const edge=element(node,side,{style:'thin'});
    edge.append(element(edge,'color',{rgb:'FF475569'}));node.append(edge);
   }
   borderIds.set(border,borders.childElementCount);borders.append(node);
  }
  const key=JSON.stringify([base,fontId,align,fill,border,wrap,code]);
  if(!formatIds.has(key)){
   const xf=formats.children[base].cloneNode(true);
   if(code){xf.setAttribute('numFmtId',numberId(code));xf.setAttribute('applyNumberFormat','1');}
   if(fill){xf.setAttribute('fillId',fillIds.get(fill));xf.setAttribute('applyFill','1');}
   if(border){xf.setAttribute('borderId',borderIds.get(border));xf.setAttribute('applyBorder','1');}
   if(fontId){xf.setAttribute('fontId',fontId);xf.setAttribute('applyFont','1');}
   if(align||wrap){
    xf.setAttribute('applyAlignment','1');
    const alignment=first(xf,'alignment')??element(xf,'alignment');
    if(align)alignment.setAttribute('horizontal',align);
    if(wrap)alignment.setAttribute('wrapText','1');
    if(!alignment.parentNode)xf.append(alignment);
   }
   formatIds.set(key,formats.childElementCount);
   formats.append(xf);
  }
  return formatIds.get(key);
 }
 const write=(path,xml)=>zip.file(path,new XMLSerializer().serializeToString(xml));
 if(data.sheets.some(s=>s.hiddenState)){
  const book=await part(zip,'xl/workbook.xml');
  const tabs=book.getElementsByTagNameNS(ns,'sheet');
  for(const [index,sheet] of data.sheets.entries()){
   if(sheet.hiddenState)tabs[index].setAttribute('state',sheet.hiddenState);
  }
  if(data.sheets[0].hiddenState){
   const active=data.sheets.findIndex(s=>!s.hiddenState);
   if(!first(book,'bookViews'))book.documentElement.insertBefore(element(book.documentElement,'bookViews'),first(book,'sheets'));
   const views=first(book,'bookViews');
   if(!first(views,'workbookView'))views.append(element(views,'workbookView'));
   first(views,'workbookView').setAttribute('activeTab',active);
  }
  write('xl/workbook.xml',book);
 }
 for(const [index,sheet] of data.sheets.entries()){
  if(!needsStyles(sheet))continue;
  if(!validTypography(sheet.typography)||!validFormats(sheet.formats))throw Error('Ungültige Zellgestaltung.');
  const path='xl/worksheets/sheet'+(index+1)+'.xml',xml=await part(zip,path);
  const body=first(xml,'sheetData'),rows=new Map(),cells=new Map();
  for(const row of body.children){
   rows.set(Number(row.getAttribute('r')),row);
   for(const cell of row.children)cells.set(cell.getAttribute('r'),cell);
  }
  if(sheet.hiddenColumns?.length){
   const cols=element(body,'cols');
   for(const n of sheet.hiddenColumns)cols.append(element(cols,'col',{min:n,max:n,hidden:1}));
   body.before(cols);
  }
  function ensureRow(y){
   if(!rows.has(y)){
    const row=element(body,'row',{r:y});rows.set(y,row);
    body.insertBefore(row,Array.from(body.children).find(r=>Number(r.getAttribute('r'))>y)??null);
   }
   return rows.get(y);
  }
  for(const n of sheet.hiddenRows??[])ensureRow(n).setAttribute('hidden','1');
  const targets=new Set(Object.keys(sheet.typography??{}));
  for(const key of Object.keys(sheet.formats??{}))if(!cells.has(key))targets.add(key);
  for(const address of targets){
   const props=sheet.typography?.[address]??{};
   const code=cells.has(address)?undefined:sheet.formats?.[address];
   let cell=cells.get(address);
   if(!cell){
    const y=Number(address.slice(1));
    const row=ensureRow(y);
    cell=element(row,'c',{r:address});cells.set(address,cell);
    row.insertBefore(cell,Array.from(row.children).find(c=>c.getAttribute('r')[0]>address[0])??null);
   }
   cell.setAttribute('s',styleId(styleIndex(cell.getAttribute('s')),props,code));
  }
  let x=65,y=1;
  for(const key of cells.keys()){x=Math.max(x,key.charCodeAt(0));y=Math.max(y,Number(key.slice(1)));}
  first(xml,'dimension').setAttribute('ref','A1:'+String.fromCharCode(x)+y);
  write(path,xml);
 }
 for(const group of [fonts,fills,borders])group.setAttribute('count',group.childElementCount);
 formats.setAttribute('count',formats.childElementCount);
 write('xl/styles.xml',styles);
 return zip.generateAsync({type:'arraybuffer',compression:'DEFLATE'});
}

// Construct a fresh single-sheet workbook. Its only relationship on the
// worksheet is to the table. Do not copy parts from an imported workbook.
export async function exportTable(rows){
 const {utils,writeXLSX}=await import('./xlsx-CxqyHnLP.js');
 const book=utils.book_new(),sheet=utils.aoa_to_sheet(rows);
 utils.book_append_sheet(book,sheet,'Auswahl');
 const zip=await officeArchive(new Uint8Array(writeXLSX(book,{type:'array'})),'xl/workbook.xml');
 const page=await part(zip,'xl/worksheets/sheet1.xml');
 const types=await part(zip,'[Content_Types].xml');
 const path='xl/worksheets/_rels/sheet1.xml.rels';
 if(zip.file(path)||first(page,'tableParts'))throw Error('Unerwartete Blattstruktur.');
 const range=sheet['!ref'];
 const table=document.implementation.createDocument(ns,'table');
 const add=(parent,name,attrs)=>{
  const child=parent.ownerDocument.createElementNS(parent.namespaceURI,name);
  for(const [key,value] of Object.entries(attrs))child.setAttribute(key,value);
  parent.append(child);
  return child;
 };
 const root=table.documentElement;
 for(const [key,value] of Object.entries({id:1,name:'Daten',displayName:'Daten',ref:range,totalsRowShown:0}))
  root.setAttribute(key,value);
 add(root,'autoFilter',{ref:range});
 const columns=add(root,'tableColumns',{count:rows[0].length});
 rows[0].forEach((name,index)=>add(columns,'tableColumn',{id:index+1,name}));
 add(root,'tableStyleInfo',{name:'TableStyleMedium2',showFirstColumn:0,showLastColumn:0,showRowStripes:1,showColumnStripes:0});
 const parts=add(page.documentElement,'tableParts',{count:1});
 add(parts,'tablePart',{}).setAttributeNS(rel,'r:id','rId1');
 const links=document.implementation.createDocument('http://schemas.openxmlformats.org/package/2006/relationships','Relationships');
 add(links.documentElement,'Relationship',{Id:'rId1',Type:rel+'/table',Target:'../tables/table1.xml'});
 add(types.documentElement,'Override',{PartName:'/xl/tables/table1.xml',ContentType:'application/vnd.openxmlformats-officedocument.spreadsheetml.table+xml'});
 for(const [file,xml] of [['xl/tables/table1.xml',table],[path,links],['xl/worksheets/sheet1.xml',page],['[Content_Types].xml',types]])
  zip.file(file,new XMLSerializer().serializeToString(xml));
 return zip.generateAsync({type:'blob',mimeType:mime,compression:'DEFLATE'});
}
