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
 const names=new Set();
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
     name.split('/').includes('..')||/^[A-Za-z]:/.test(name)||names.has(name))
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
  if(name===documentName)documentSize=expanded;
  p=end;
 }
 if(p!==eocd||documentSize===null)throw Error('Office-Datei enthält keinen gültigen Dokumenttext.');
 if(documentSize>10*1024*1024)throw Error('Dokument-XML überschreitet das Sicherheitslimit (10 MB).');
}
