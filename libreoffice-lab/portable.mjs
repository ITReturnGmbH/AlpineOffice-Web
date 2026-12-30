// The v1 reader ignores extra header fields. Keep its file layout and length
// limits so previous readers can open new backups as well.
const encoder=new TextEncoder();
const magic=encoder.encode('ALPINEWB1');
const limit=30*1024*1024;
export const maxBackupSize=13+8192+2*limit;
const formats=['docx','odt'];
const encode=value=>encoder.encode(JSON.stringify(value));
const safeName=name=>typeof name==='string'&&name.length>0&&name.length<=240&&
 !/[\/\\\u0000-\u001f]/.test(name);

export async function sha256Hex(bytes){
 const hash=new Uint8Array(await crypto.subtle.digest('SHA-256',bytes));
 return Array.from(hash,b=>b.toString(16).padStart(2,'0')).join('');
}

function headerFields({name,format,originalLength,workingLength,originalSha256,workingSha256}){
 return {type:'alpineoffice-writer-portable-backup',version:1,name,format,
  originalLength,workingLength,originalSha256,workingSha256};
}

export async function packBackup({name,format,original,bytes}){
 if(!formats.includes(format)||!original.length||!bytes.length||original.length>limit||bytes.length>limit)
  throw Error('Sicherung erfordert zwei Dokumente mit jeweils höchstens 30 MB.');
 // Store the exact bytes that we hash, even if the caller edits while hashing.
 const payload=new Uint8Array(original.length+bytes.length);
 payload.set(original);payload.set(bytes,original.length);
 const fields=headerFields({
  name:safeName(name)?name:'AlpineWriter.'+format,format,
  originalLength:original.length,workingLength:bytes.length,
  originalSha256:await sha256Hex(payload.subarray(0,original.length)),
  workingSha256:await sha256Hex(payload.subarray(original.length))
 });
 const header=encode({...fields,headerSha256:await sha256Hex(encode(fields))});
 if(header.length>8192)throw Error('Metadaten der Sicherung sind zu groß.');
 const prefix=new Uint8Array(13);
 prefix.set(magic);
 new DataView(prefix.buffer).setUint32(9,header.length,true);
 return {name:fields.name,file:new Blob([prefix,header,payload],{type:'application/octet-stream'})};
}

export async function unpackBackup(file){
 if(!file.size||file.size>maxBackupSize)throw Error('Sicherungsdatei ist zu groß oder leer.');
 const bytes=new Uint8Array(await file.arrayBuffer());
 if(bytes.length<15||!magic.every((value,i)=>value===bytes[i]))
  throw Error('Keine gültige AlpineOffice-Sicherungsdatei.');
 const length=new DataView(bytes.buffer).getUint32(9,true);
 const begin=13+length;
 if(!length||length>8192||begin>bytes.length)throw Error('Ungültiger Sicherungskopf.');
 const header=bytes.subarray(13,begin);
 const metadata=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(header));
 const validSize=n=>Number.isSafeInteger(n)&&n>0&&n<=limit;
 if(!metadata||!formats.includes(metadata.format)||!safeName(metadata.name)||
    !validSize(metadata.originalLength)||!validSize(metadata.workingLength)||
    begin+metadata.originalLength+metadata.workingLength!==bytes.length)
  throw Error('Ungültige Sicherungsmetadaten oder Dateilängen.');
 // Compare the entire original header, including the field names. A damaged
 // checksum key must never be treated as a legacy file with no header digest.
 const fields=headerFields(metadata);
 const legacy=!Object.hasOwn(metadata,'headerSha256');
 const expected=legacy?encode(fields):encode({...fields,headerSha256:await sha256Hex(encode(fields))});
 if(header.length!==expected.length||!expected.every((byte,i)=>header[i]===byte))
  throw Error('Prüfsumme oder Aufbau des Sicherungskopfs stimmt nicht.');
 const original=bytes.slice(begin,begin+metadata.originalLength);
 const working=bytes.slice(begin+metadata.originalLength);
 if(await sha256Hex(original)!==fields.originalSha256||await sha256Hex(working)!==fields.workingSha256)
  throw Error('Prüfsumme stimmt nicht überein. Sicherung wurde verändert oder beschädigt.');
 return {original,working,metadata:fields,legacy};
}
