// Preserve the 0.2.13 settings keys and record shape so rollback still works.
const MiB=1024*1024;
const failure='Sicherungsstand konnte nicht gespeichert werden. Bitte eine Projektdatei exportieren.';
const weight=(doc,pdf)=>pdf?doc.data.pdf.length:JSON.stringify(doc).length;

// Accidental corruption only, not authentication. CRC-32 over UTF-16LE
// JSON code units avoids a second large byte array for base64 PDF projects.
// Keep this synchronous so the read/write transaction stays active.
const crcTable=Uint32Array.from({length:256},(_,value)=>{
 for(let bit=0;bit<8;bit++)value=(value>>>1)^((value&1)?0xedb88320:0);
 return value;
});
// Accumulate two UTF-16 code units per iteration (slicing by four).
const advance=table=>table.map(n=>(n>>>8)^crcTable[n&255]);
const two=advance(crcTable),three=advance(two),four=advance(three);
function update(crc,text){
 let i=0;
 for(;i+1<text.length;i+=2){
  const n=crc^text.charCodeAt(i)^(text.charCodeAt(i+1)<<16);
  crc=four[n&255]^three[(n>>>8)&255]^two[(n>>>16)&255]^crcTable[n>>>24];
 }
 if(i<text.length){
  const n=crc^text.charCodeAt(i);
  crc=(n>>>16)^two[n&255]^crcTable[(n>>>8)&255];
 }
 return crc;
}
function checksum({version,saved,doc}){
 // PDF data is already a base64 string. Frame its length in the metadata
 // and append it directly instead of building another 84 MiB JSON string.
 if(doc.kind==='pdf'){
  const {pdf,...rest}=doc.data;
  if(typeof pdf!=='string')throw Error('Ungültiger PDF-Sicherungsstand.');
  const metadata=JSON.stringify([version,saved,{...doc,data:rest},pdf.length]);
  return (~update(update(-1,metadata),pdf))>>>0;
 }
 return (~update(-1,JSON.stringify([version,saved,doc])))>>>0;
}
function intact(entry){
 if(!Object.hasOwn(entry,'version')&&!Object.hasOwn(entry,'crc32'))
  return Object.keys(entry).length===2; // historical {saved,doc}
 return entry.version===1&&Number.isInteger(entry.crc32)&&entry.crc32===checksum(entry);
}

function usable(entry,prefix,key){
 try{
  const doc=entry?.doc;
  return Number.isSafeInteger(entry?.saved)&&Number.isFinite(new Date(entry.saved).getTime())&&
   typeof doc?.id==='string'&&prefix+doc.id===key&&!!doc.data&&typeof doc.data==='object'&&
   (doc.kind!=='pdf'||typeof doc.data.pdf==='string'&&doc.data.pdf.length>0)&&intact(entry);
 }catch{return false;}
}

function sameSnapshot(previous,current){
 if(previous.updated!==current.updated)return false;
 if(current.kind!=='pdf')return JSON.stringify(previous)===JSON.stringify(current);
 // Compare the large immutable strings directly, then the remaining fields.
 const {pdf:before,...oldData}=previous.data;
 const {pdf:after,...newData}=current.data;
 return before===after&&JSON.stringify({...previous,data:oldData})===JSON.stringify({...current,data:newData});
}

export function queueRecovery(db,clock,prefix,report,doc,force=false){
 const pdf=doc.kind==='pdf';
 if(pdf&&!doc.data?.pdf){
  if(force)report('Bitte zuerst eine PDF-Datei öffnen oder erstellen.');
  return;
 }
 const now=Date.now();
 if(!force&&now-(clock.get(doc.id)??0)<60000)return;
 let tx;
 const failed=()=>{
  if(clock.get(doc.id)===now)clock.delete(doc.id);
  report(failure);
 };
 try{
  if(weight(doc,pdf)>(pdf?84*MiB:4000000)){
   if(force)report('Projekt zu groß für einen Sicherungsstand. Bitte eine Projektdatei exportieren.');
   return;
  }
  // The PDF string is immutable. Copy all mutable data now, but let
  // IndexedDB take the only full copy of the large string when committing.
  let snapshot;
  if(pdf){
   const {pdf:content,...data}=doc.data;
   if(typeof content!=='string')throw Error('Ungültige PDF-Daten.');
   snapshot=structuredClone({...doc,data});
   snapshot.data.pdf=content;
  }else snapshot=structuredClone(doc);
  const key=prefix+doc.id;
  tx=db.transaction('settings','readwrite');
  tx.onabort=failed;
  tx.oncomplete=()=>{if(force)report('Sicherungsstand lokal gespeichert.');};
  const store=tx.objectStore('settings');
  clock.set(doc.id,now);
  function save(){
   const request=store.get(key);
   request.onsuccess=()=>{
    try{
     const record=request.result;
     const old=record===undefined?[]:record?.versions;
     if(!Array.isArray(old)||(record!==undefined&&record.key!==key)||
        old.some(v=>Number.isSafeInteger(v?.version)&&v.version>1))
      throw Error('Unbekannter Sicherungsverlauf');
     // A broken newest entry must neither suppress a fresh save nor evict
     // a readable older entry. Check only candidates for the remaining slots.
     const retained=[];
     for(const prior of old){
      if(prior?.doc?.kind!==snapshot.kind||!usable(prior,prefix,key))continue;
      if(!force&&prior===old[0]&&prior.version===1&&sameSnapshot(prior.doc,snapshot))return;
      retained.push(prior);
      if(retained.length===(pdf?1:2))break;
     }
     const entry={saved:now,doc:snapshot,version:1};
     entry.crc32=checksum(entry);
     const versions=[entry,...retained];
     const total=()=>pdf?versions.reduce((n,v)=>n+weight(v.doc,true),0):JSON.stringify(versions).length;
     while(versions.length>1&&total()>(pdf?100*MiB:8000000))versions.pop();
     store.put({key,versions},key);
    }catch{
     // Do not let a synchronous put error commit an empty transaction.
     tx.abort();
    }
   };
  }
  if(force)save();
  else{
   // Use one transaction so disabling snapshots in a second tab cannot
   // race a stale preference check followed by a later write.
   const pref=store.get(recoveryKey);
   pref.onsuccess=()=>{
    if(pref.result===false)return;
    try{save();}catch{tx.abort();}
   };
  }
 }catch{
  if(tx)tx.abort();
  else failed();
 }
}

// Keep the existing default. Store the preference alongside recovery points,
// separately from the active document and from the standalone Writer lab.
export const recoveryKey='alpineoffice-auto-recovery-enabled';

export async function recoveryPreference(db,transaction,clock){
 const row=document.createElement('label');
 row.className='alp-feature-row';
 const toggle=document.createElement('input');
 toggle.type='checkbox';
 toggle.checked=await transaction(db,'settings','readonly',store=>store.get(recoveryKey))!==false;
 const status=document.createElement('span');
 status.role='status';
 toggle.onchange=async()=>{
  toggle.disabled=true;
  const enabled=toggle.checked;
  status.textContent='Wird gespeichert …';
  try{
   await transaction(db,'settings','readwrite',store=>store.put(enabled,recoveryKey));
   clock.clear();
   status.textContent=enabled?'Eingeschaltet.':'Ausgeschaltet. Vorhandene Stände bleiben erhalten.';
  }catch{
   toggle.checked=!enabled;
   status.textContent='Einstellung konnte nicht gespeichert werden.';
  }finally{toggle.disabled=false;}
 };
 row.append(toggle,'Automatische Wiederherstellungspunkte für alle sechs Module');
 const group=document.createElement('div');
 group.append(row,status);
 return group;
}

// A malformed entry must not hide valid snapshots in this or another project.
// The normal project importer checks module data again when opening a copy.
export function recoveryList(settings,prefix,validate){
 const records=[],versions=[];
 let skipped=0;
 for(const item of settings){
  if(typeof item?.key!=='string'||!item.key.startsWith(prefix))continue;
  records.push(item);
  if(!Array.isArray(item.versions)){skipped++;continue;}
  for(const entry of item.versions){
   try{
    if(!usable(entry,prefix,item.key)){skipped++;continue;}
    validate(entry.doc);
    versions.push(entry);
   }catch{skipped++;}
  }
 }
 versions.sort((a,b)=>b.saved-a.saved);
 return {records,versions,skipped};
}

// Add an optional checksum to the existing v1 container. 0.2.13 can still
// read the documents. Hash one document at a time to bound scratch space.
const limit=250*MiB;
const tooLarge='Die Gesamtsicherung überschreitet 250 MiB. Bitte Projekte einzeln exportieren.';
const invalidBackup='Die Sicherung ist beschädigt. Es wurden keine Dokumente übernommen.';
async function sha256(bytes){
 if(!globalThis.crypto?.subtle)throw Error('Die Prüfsumme benötigt einen sicheren Browserkontext.');
 const hash=await crypto.subtle.digest('SHA-256',bytes);
 return Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('');
}
async function fingerprint(documents,parts){
 const enc=new TextEncoder(),digests=[];
 let size=0;
 for(const doc of documents){
  const bytes=enc.encode(JSON.stringify(doc));
  size+=bytes.length+1;
  if(size>limit)throw Error(tooLarge);
  if(parts){
   if(digests.length)parts.push(',');
   parts.push(new Blob([bytes]));
  }
  digests.push(await sha256(bytes));
 }
 return sha256(enc.encode(JSON.stringify(['alpine-backup',1,digests])));
}
export async function makeBackup(documents){
 const parts=['{"format":"alpine-backup","version":1,"documents":['];
 const digest=await fingerprint(documents,parts);
 parts.push('],"integrity":{"algorithm":"SHA-256","digest":"'+digest+'"}}');
 const blob=new Blob(parts,{type:'application/json'});
 if(blob.size>limit)throw Error(tooLarge);
 return blob;
}
export async function readBackup(file){
 if(file.size>limit)throw Error(tooLarge);
 let data;
 try{
  const text=new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer());
  data=JSON.parse(text);
 }catch{throw Error(invalidBackup);}
 if(data?.format!=='alpine-backup'||data.version!==1||!Array.isArray(data.documents))
  throw Error('Unbekanntes Sicherungsformat.');
 // The original v1 exporter wrote exactly these three required keys.
 // Never silently downgrade a damaged integrity field to a legacy import.
 if(Object.keys(data).some(key=>!['format','version','documents','integrity'].includes(key)))throw Error(invalidBackup);
 const verified=Object.hasOwn(data,'integrity');
 if(verified&&(data.integrity?.algorithm!=='SHA-256'||typeof data.integrity.digest!=='string'||
    data.integrity.digest!==await fingerprint(data.documents)))throw Error(invalidBackup);
 return {documents:data.documents,verified};
}

export async function restoreCopies(db,transaction,copies){
 try{
  await transaction(db,'documents','readwrite',store=>{
   try{
    for(const doc of copies)store.add(doc);
   }catch(error){
    // A synchronous add failure leaves earlier requests eligible to commit.
    store.transaction.abort();
    throw error;
   }
  });
 }catch(error){
  const reason=error.name==='QuotaExceededError'?'Der lokale Speicherplatz reicht nicht aus.':
   error.name==='ConstraintError'?'Schlüsselkonflikt beim Erstellen einer Kopie.':'Lokaler Schreibfehler.';
  throw Error(reason+' Keine Kopien gespeichert.',{cause:error});
 }
}

export async function exportBackup(db,transaction,pending,open,ask,download,report){
 try{
  if(!await ask('Alle lokal gespeicherten Dokumente als unverschlüsselte JSON-Datei sichern? Die Datei kann vertrauliche Inhalte enthalten.'))return;
  const drafts=[];
  for(const id of pending.keys()){
   const doc=open.get(id);
   if(!doc)continue;
   const suffix=' – Entwurf';
   const title=doc.title.slice(0,200-suffix.length).replace(/[\uD800-\uDBFF]$/,'')+suffix;
   drafts.push({...structuredClone(doc),id:crypto.randomUUID(),title});
  }
  if(drafts.length&&!await ask('Ungespeicherte Änderungen in diesem Tab. Zusätzlich zum gespeicherten Stand '+drafts.length+' Entwürfe als getrennte Kopien sichern?'))return;
  // A different tab may have committed data since this tab was opened.
  const documents=await transaction(db,'documents','readonly',store=>store.getAll());
  const file=await makeBackup(documents.concat(drafts));
  download('AlpineOffice-Sicherung.json',file,'application/json');
 }catch(error){report(error.message);}
}
