// Check raw ZIP central-directory byte sizes BEFORE JSZip can decompress any
// entry. Do not rely on JSZip's private _data representation: freshly generated
// ZIPs and stored entries can legitimately have different internal metadata.
// This conservative parser rejects ZIP64, encryption and multi-volume files.
export function checkOfficeZipSizes(bytes,documentName){
 const len=bytes?.length||0;
 if(len<22||len>30*1024*1024)throw Error('Office-Datei überschreitet das Sicherheitslimit (30 MB).');
 const view=new DataView(bytes.buffer,bytes.byteOffset,len);
 const u16=i=>view.getUint16(i,true),u32=i=>view.getUint32(i,true);
 let eocd=-1;
 for(let i=len-22;i>=Math.max(0,len-65557);i--){
  if(u32(i)===0x06054b50&&i+22+u16(i+20)===len){eocd=i;break;}
 }
 if(eocd<0)throw Error('Office-Archiv hat kein gültiges ZIP-Endverzeichnis.');
 const entries=u16(eocd+10),offset=u32(eocd+16),size=u32(eocd+12);
 if(u16(eocd+4)!==0||u16(eocd+6)!==0||u16(eocd+8)!==entries||
    entries>2000||entries===65535||offset===0xffffffff||size===0xffffffff||
    offset+size!==eocd)
  throw Error('Office-Archiv hat ein unzulässiges ZIP-Verzeichnis.');
 let p=offset,total=0,documentSize=null;
 const names=new Set(),parts=[];
 const utf8=new TextDecoder('utf-8',{fatal:true});
 const latin1=new TextDecoder('iso-8859-1');
 for(let i=0;i<entries;i++){
  if(p+46>eocd||u32(p)!==0x02014b50)throw Error('Office-Archiv hat einen beschädigten ZIP-Eintrag.');
  const flags=u16(p+8),method=u16(p+10),compressed=u32(p+20),expanded=u32(p+24);
  const nameLength=u16(p+28),extraLength=u16(p+30),commentLength=u16(p+32);
  const local=u32(p+42),end=p+46+nameLength+extraLength+commentLength;
  if(end>eocd||!nameLength||nameLength>1024||
     [compressed,expanded,local].includes(0xffffffff)||
     flags&1||![0,8].includes(method))
   throw Error('Office-Archiv enthält einen ungültigen oder verschlüsselten ZIP-Eintrag.');
  let name;
  try{name=(flags&0x800?utf8:latin1).decode(bytes.subarray(p+46,p+46+nameLength));}
  catch{throw Error('Office-Archiv enthält einen ungültigen Dateinamen.');}
  if(!name||name.includes('\\')||name.includes('\0')||name.startsWith('/')||
     name.includes('//')||name.split('/').some(s=>s==='.'||s==='..')||/^[A-Za-z]:/.test(name)||names.has(name))
   throw Error('Office-Archiv enthält einen unsicheren oder doppelten Dateipfad.');
  if(/(?:^|\/)(?:Basic|Scripts|ActiveX|vbaProject(?:Signature)?\.bin|macrosheets)(?:\/|$)/i.test(name))
   throw Error('Aktive Office-Inhalte werden nicht unterstützt.');
  names.add(name);
  if(local+30>offset||u32(local)!==0x04034b50||
     local+30+u16(local+26)+u16(local+28)+compressed>offset)
   throw Error('Office-Archiv hat einen beschädigten lokalen ZIP-Eintrag.');
  const localName=bytes.subarray(local+30,local+30+nameLength);
  const centralName=bytes.subarray(p+46,p+46+nameLength);
  if(u16(local+26)!==nameLength||localName.some((byte,i)=>byte!==centralName[i])||
     u16(local+6)!==flags||u16(local+8)!==method||
     (!(flags&8)&&(u32(local+18)!==compressed||u32(local+22)!==expanded))||
     (method===0&&expanded!==compressed))
   throw Error('Widersprüchliche Einträge im Office-Archiv.');
  if(expanded>24*1024*1024||(total+=expanded)>96*1024*1024)
   throw Error('Office-Archiv überschreitet das Sicherheitslimit für entpackte Daten.');
  const start=local+30+nameLength+u16(local+28);
  const crc=u32(p+16);
  if(!(flags&8)&&u32(local+14)!==crc)throw Error('Widersprüchliche ZIP-Prüfsummen.');
  parts.push({name,method,local,start,end:start+compressed,expanded,crc});
  if(name===documentName)documentSize=expanded;
  p=end;
 }
 if(p!==eocd||documentSize===null)throw Error('Office-Datei enthält keinen gültigen Dokumenttext.');
 if(documentSize>10*1024*1024)throw Error('Dokument-XML überschreitet das Sicherheitslimit (10 MB).');
 parts.sort((a,b)=>a.local-b.local);
 for(let i=1;i<parts.length;i++){
  if(parts[i-1].end>parts[i].local)throw Error('Überlappende ZIP-Einträge.');
 }
 return parts;
}

// ZIP CRC-32 detects accidental damage. It does not authenticate a document.
const crcTable=Uint32Array.from({length:256},(_,value)=>{
 for(let bit=0;bit<8;bit++)value=(value>>>1)^((value&1)?0xedb88320:0);
 return value;
});
function updateCrc(crc,chunk){
 for(let i=0;i<chunk.length;i++)crc=(crc>>>8)^crcTable[(crc^chunk[i])&255];
 return crc;
}

// Do not trust declared sizes. Inspect one entry at a time without retaining
// its expanded data. Reject a mismatch before passing bytes to an importer.
export async function verifiedOfficeZip(bytes,documentName,JSZip){
 const parts=checkOfficeZipSizes(bytes,documentName);
 for(const part of parts){
  const payload=bytes.subarray(part.start,part.end);
  let crc=-1,count=0;
  if(part.method===0){
   count=payload.length;
   crc=updateCrc(crc,payload);
  }else{
   let inflate;
   try{inflate=new DecompressionStream('deflate-raw');}
   catch{throw Error('Für komprimierte Office-Dateien wird ein Browser mit Deflate-Raw-Unterstützung benötigt.');}
   const reader=new Blob([payload]).stream().pipeThrough(inflate).getReader();
   try{
    while(true){
     const {value,done}=await reader.read();
     if(done)break;
     count+=value.byteLength;
     if(count>part.expanded){
      await reader.cancel();
      throw Error('ZIP-Größenangabe überschritten.');
     }
     crc=updateCrc(crc,value);
    }
   }catch{throw Error('Ungültige komprimierte Office-Daten oder falsche ZIP-Größenangabe.');}
   finally{reader.releaseLock();}
  }
  if(count!==part.expanded||(~crc>>>0)!==part.crc)
   throw Error('Office-Datei beschädigt. ZIP-Größe oder Prüfsumme stimmt nicht.');
 }
 const zip=await JSZip.loadAsync(bytes);
 if(Object.keys(zip.files).length!==parts.length||parts.some(({name})=>!Object.hasOwn(zip.files,name)))
  throw Error('Office-Archiv enthält uneindeutige Dateinamen.');
 return zip;
}

export function parseXml(source){
 if(/<!DOCTYPE|<!ENTITY/i.test(source))throw Error('XML mit Dokumenttyp ist nicht zugelassen.');
 const xml=new DOMParser().parseFromString(source,'application/xml');
 if(xml.querySelector('parsererror'))throw Error('Ungültiges Office-XML.');
 return xml;
}

// Links and data sources can also occur in Word field instructions
// without an OPC relationship. Join instructions split across formatting
// runs. Visible document text is never interpreted as an instruction.
function checkWordContent(xml,word){
 const stack=[];
 const reject=()=>{throw Error('Aktive oder externe Word-Felder werden nicht unterstützt.');};
 function check(code){
  if(/^\s*(?:DDEAUTO|DDE|DATABASE|INCLUDETEXT|INCLUDEPICTURE|LINK|IMPORT|MACROBUTTON|RD)\b/i.test(code)||
     /^\s*HYPERLINK\b(?!\s+\\l\s)/i.test(code))reject();
 }
 for(const node of xml.getElementsByTagNameNS(word,'*')){
  if(node.localName==='altChunk')rejectActive();
  if(node.localName==='fldSimple')check(node.getAttributeNS(word,'instr')??'');
  else if(node.localName==='fldChar'){
   const type=node.getAttributeNS(word,'fldCharType');
   if(type==='begin')stack.push('');
   if(type==='separate'&&stack.length){check(stack.at(-1));stack[stack.length-1]='';}
   if(type==='end'&&stack.length)check(stack.pop());
  }else if(['instrText','delInstrText'].includes(node.localName)){
   if(stack.length)stack[stack.length-1]+=node.textContent;
   else check(node.textContent);
  }
 }
 for(const code of stack)check(code);
}

// The suite and the native engine must agree about the document they open.
// Resolve only the standard main parts that the editors actually consume.
const mainTypes={
 'word/document.xml':'wordprocessingml.document',
 'xl/workbook.xml':'spreadsheetml.sheet',
 'ppt/presentation.xml':'presentationml.presentation'
};
function inconsistent(){
 throw Error('Dateityp und Dokumentinhalt stimmen nicht eindeutig überein. Bitte die Originaldatei prüfen.');
}
function checkMainPart(part,format,relationships,types,root){
 const rel='http://schemas.openxmlformats.org/package/2006/relationships';
 const ct='http://schemas.openxmlformats.org/package/2006/content-types';
 const documentTypes=new Set([
  'http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument',
  'http://purl.oclc.org/ooxml/officeDocument/relationships/officeDocument'
 ]);
 if(!Object.hasOwn(mainTypes,part)||relationships?.namespaceURI!==rel||relationships.localName!=='Relationships'||
    types?.namespaceURI!==ct||types.localName!=='Types')inconsistent();
 const ids=new Set();
 let found=false;
 for(const link of relationships.children){
  const id=link.getAttribute('Id');
  if(link.namespaceURI!==rel||link.localName!=='Relationship'||!id||ids.has(id))inconsistent();
  ids.add(id);
  if(!documentTypes.has(link.getAttribute('Type')))continue;
  if(found||![part,'/'+part].includes(link.getAttribute('Target')))inconsistent();
  found=true;
 }
 const family=mainTypes[part].split('.')[0];
 const tag=part.slice(part.lastIndexOf('/')+1,-4);
 const namespaces=['http://schemas.openxmlformats.org/'+family+'/2006/main'];
 if(part==='word/document.xml')namespaces.push('http://purl.oclc.org/ooxml/wordprocessingml/main');
 if(root?.localName!==tag||!namespaces.includes(root.namespaceURI))inconsistent();
 const main=format==='dotx'?'wordprocessingml.template':mainTypes[part];
 const expected='application/vnd.openxmlformats-officedocument.'+main+'.main+xml';
 const matches=Array.from(types.children).filter(node=>node.localName==='Override'&&
  node.getAttribute('PartName')?.toLowerCase()==='/'+part.toLowerCase());
 if(!found||matches.length!==1||matches[0].namespaceURI!==ct||matches[0].getAttribute('PartName')!=='/'+part||
    matches[0].getAttribute('ContentType')!==expected)inconsistent();
}
async function checkOpenDocument(zip,format,content,manifest){
 const office='urn:oasis:names:tc:opendocument:xmlns:office:1.0';
 const ns='urn:oasis:names:tc:opendocument:xmlns:manifest:1.0';
 const kind=format==='ods'?'spreadsheet':'text';
 const mime='application/vnd.oasis.opendocument.'+kind;
 if(await zip.file('mimetype')?.async('text')!==mime||
    content?.namespaceURI!==office||content.localName!=='document-content')inconsistent();
 const bodies=content.getElementsByTagNameNS(office,'body');
 const body=bodies[0],root=body?.firstElementChild;
 if(bodies.length!==1||body.parentElement!==content||body.childElementCount!==1||
    root.namespaceURI!==office||root.localName!==kind)inconsistent();
 // Older data-only imports can omit the manifest. When present it must
 // describe the same document, including its single content.xml entry.
 if(!manifest)return;
 if(manifest.namespaceURI!==ns||manifest.localName!=='manifest')inconsistent();
 const files=Array.from(manifest.getElementsByTagNameNS(ns,'file-entry'));
 // A nested document can be declared separately from its drawing element.
 // Only the package root may carry the OpenDocument media type.
 for(const node of files){
  if(node.getAttributeNS(ns,'full-path')==='/')continue;
  // Configurations2/ uses application/vnd.sun.xml.ui.configuration
  // even in ordinary Writer and Calc exports. Match legacy documents only.
  const type=(node.getAttributeNS(ns,'media-type')??'').split(';',1)[0].trim().toLowerCase();
  if(type.startsWith('application/vnd.oasis.opendocument.')||
     type==='application/vnd.sun.star.oleobject'||
     /^application\/vnd\.sun\.xml\.(?:writer(?:\.global)?|calc|impress|draw|chart|math)(?:\.template)?$/.test(type))rejectActive();
 }
 for(const [path,type] of [['/',mime],['content.xml','text/xml']]){
  const entries=files.filter(node=>node.getAttributeNS(ns,'full-path')===path);
  if(entries.length!==1||entries[0].parentElement!==manifest||
     entries[0].getAttributeNS(ns,'media-type')!==type)inconsistent();
 }
}

// Internal OPC targets can describe controls, embedded files or refreshable
// data sources. Check their declared roles independently of the part path.
const blockedRoles=new Set([
 'oleobject','package','afchunk','control','activexcontrolbinary','vbaproject','vbadata',
 'xlmacrosheet','xlintlmacrosheet','webextension','attachedtemplate',
 'connections','querytable','externallink','externallinkpath'
]);
const activePart=/macroEnabled|vbaProject|activeX|oleObject|\.(?:connections|queryTable|externalLink|macroSheet|intlMacroSheet|webExtension)\+xml(?:$|;)/i;
const odfDrawing='urn:oasis:names:tc:opendocument:xmlns:drawing:1.0';
const odfTable='urn:oasis:names:tc:opendocument:xmlns:table:1.0';
const odfSources=new Set(['database-source-sql','database-source-table','database-source-query','source-service']);
function rejectActive(){
 throw Error('Aktive Office-Inhalte, eingebettete Objekte oder Datenverbindungen werden nicht unterstützt.');
}

// PowerPoint actions are stored inline, independently of external
// relationships. Only allow navigation understood by the copy editor.
const showJump=/^ppaction:\/\/hlinkshowjump\?jump=(?:firstslide|lastslide|nextslide|previousslide|lastslideviewed|endshow)$/i;
const drawingNamespaces=new Set(['http://schemas.openxmlformats.org/drawingml/2006/main',
 'http://purl.oclc.org/ooxml/drawingml/main']);
async function checkPresentationActions(zip,types){
 // Include XML parts with unconventional names, regardless of ZIP order.
 const extensions=new Set(['xml']),paths=new Set();
 for(const node of types.children){
  if(!/[+/]xml$/i.test(node.getAttribute('ContentType')?.split(';')[0].trim()))continue;
  if(node.localName==='Override')paths.add(node.getAttribute('PartName')?.slice(1));
  if(node.localName==='Default')extensions.add(node.getAttribute('Extension')?.toLowerCase());
 }
 for(const entry of Object.values(zip.files)){
  const path=entry.name;
  if(entry.dir||(!paths.has(path)&&!extensions.has(path.split('.').pop().toLowerCase())))continue;
  const source=await entry.async('text');
  if(!source.includes('action'))continue;
  const xml=parseXml(source);
  let targets;
  for(const node of xml.querySelectorAll('[action]')){
   if(!drawingNamespaces.has(node.namespaceURI)||
      !['hlinkClick','hlinkHover','hlinkMouseOver'].includes(node.localName))continue;
   const action=node.getAttribute('action');
   if(!action)continue;
   const id=node.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships','id')??
    node.getAttributeNS('http://purl.oclc.org/ooxml/officeDocument/relationships','id');
   if(showJump.test(action)&&!id)continue;
   if(action.toLowerCase()!=='ppaction://hlinksldjump'||!id)rejectActive();
   if(!targets){
    const base=path.lastIndexOf('/')+1;
    const rels=zip.file(path.slice(0,base)+'_rels/'+path.slice(base)+'.rels');
    if(!rels)rejectActive();
    const root=parseXml(await rels.async('text')).documentElement;
    if(root.namespaceURI!=='http://schemas.openxmlformats.org/package/2006/relationships'||
       root.localName!=='Relationships')rejectActive();
    targets=new Map();
    for(const link of root.children){
     const key=link.getAttribute('Id');
     if(link.namespaceURI!==root.namespaceURI||link.localName!=='Relationship'||
        !key||targets.has(key))rejectActive();
     targets.set(key,link);
    }
   }
   const link=targets.get(id);
   if(!link||!['http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide',
     'http://purl.oclc.org/ooxml/officeDocument/relationships/slide'].includes(link.getAttribute('Type')))rejectActive();
   const target=link.getAttribute('Target');
   if(!target||/[?#%:\\]/.test(target)||target.trim()!==target)rejectActive();
   const resolved=new URL(target,'https://office.invalid/'+path);
   if(resolved.origin!=='https://office.invalid'||!/^\/ppt\/slides\/[^/]+\.xml$/i.test(resolved.pathname)||!zip.file(resolved.pathname.slice(1)))rejectActive();
  }
 }
}

export async function readOfficePackage(bytes,part,JSZip,format){
 let relationships,types,content,manifest;
 const zip=await verifiedOfficeZip(bytes,part,JSZip);
 for(const entry of Object.values(zip.files)){
  if(entry.dir)continue;
  if(entry.unsafeOriginalName!==entry.name||/vbaProject|activeX|embeddings|_xmlsignatures|externalLinks|macrosheets/i.test(entry.name))
   throw Error('Aktive, eingebettete oder signierte Inhalte werden nicht unterstützt.');
  if(part!=='content.xml'&&/^xl\/(?:connections\.xml$|queryTables\/)/i.test(entry.name))rejectActive();
  if(entry.name.toLowerCase().endsWith('.rels')){
   const xml=parseXml(await entry.async('text'));
   if(entry.name==='_rels/.rels')relationships=xml.documentElement;
   for(const link of xml.getElementsByTagNameNS('*','Relationship')){
    const target=(link.getAttribute('Target')||'').trim();
    if((link.getAttribute('TargetMode')||'Internal').trim()!=='Internal'||/^(?:[a-z][a-z0-9+.\-]*:|[/\\]{2})/i.test(target))
     throw Error('Datei mit externen Verknüpfungen abgelehnt.');
    const type=link.getAttribute('Type')?.trim().toLowerCase();
    if(type&&blockedRoles.has(type.slice(type.lastIndexOf('/')+1)))rejectActive();
   }
  }else if(entry.name==='[Content_Types].xml'){
   const xml=parseXml(await entry.async('text'));
   types=xml.documentElement;
   // SheetJS declares a default binary type even in XLSX files without
   // binary parts. A default is relevant only when that extension exists.
   const extensions=new Set(Object.keys(zip.files).map(name=>name.split('.').pop().toLowerCase()));
   for(const node of xml.documentElement.children){
    if(node.localName==='Default'&&!extensions.has(node.getAttribute('Extension')?.toLowerCase()))continue;
    if(activePart.test(node.getAttribute('ContentType')?.trim()||''))rejectActive();
   }
  }else if((entry.name===part&&part!=='content.xml')||
           (part==='word/document.xml'&&/^word\/.*\.xml$/i.test(entry.name))){
   const source=await entry.async('text');
   const checkWord=part==='word/document.xml'&&/fldSimple|instrText|delInstrText|altChunk/.test(source);
   if(entry.name===part||checkWord){
    const xml=parseXml(source);
    if(entry.name===part)content=xml.documentElement;
    if(checkWord){
     checkWordContent(xml,'http://schemas.openxmlformats.org/wordprocessingml/2006/main');
     checkWordContent(xml,'http://purl.oclc.org/ooxml/wordprocessingml/main');
    }
   }
  }else if(part==='content.xml'&&/\.xml$/i.test(entry.name)){
   const xml=parseXml(await entry.async('text'));
   // An embedded chart can occur before the main file and its manifest.
   // Classify its document root before inspecting its parent reference.
   if(entry.name==='content.xml')content=xml.documentElement;
   else if(xml.documentElement.namespaceURI==='urn:oasis:names:tc:opendocument:xmlns:office:1.0'&&
           xml.documentElement.localName==='document-content')rejectActive();
   if(entry.name==='META-INF/manifest.xml')manifest=xml.documentElement;
   for(const node of xml.getElementsByTagName('*')){
    // A subdocument target names a directory, not an external file.
    if(node.namespaceURI===odfDrawing&&(node.localName==='object'||node.localName==='floating-frame'))rejectActive();
    const link=node.getAttributeNS('http://www.w3.org/1999/xlink','href')?.trim();
    if(link&&!link.startsWith('#')&&!Object.hasOwn(zip.files,link.replace(/^\.\//,'')))
     throw Error('Datei mit externen Verknüpfungen abgelehnt.');
    if(node.namespaceURI===odfTable&&odfSources.has(node.localName))rejectActive();
    if(['event-listener','script','applet','plugin','encryption-data','dde-link','dde-source','dde-connection','dde-connection-decl','object-ole'].includes(node.localName))
     throw Error('Aktive oder verschlüsselte ODT-Inhalte werden nicht unterstützt.');
   }
  }
 }
 if(part==='content.xml')await checkOpenDocument(zip,format,content,manifest);
 else checkMainPart(part,format,relationships,types,content);
 if(part==='ppt/presentation.xml')await checkPresentationActions(zip,types);
 return zip;
}
