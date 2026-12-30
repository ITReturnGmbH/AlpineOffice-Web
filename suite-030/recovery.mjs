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
     const old=request.result?.versions??[];
     if(!Array.isArray(old))throw Error('Ungültiger Sicherungsverlauf');
     if(!force&&old[0]?.doc?.updated===snapshot.updated)return;
     const entry={saved:now,doc:snapshot,version:1};
     entry.crc32=checksum(entry);
     const versions=[entry,...old].slice(0,pdf?2:3);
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
    if(!Number.isSafeInteger(entry?.saved)||!Number.isFinite(new Date(entry.saved).getTime())||
       typeof entry.doc?.id!=='string'||prefix+entry.doc.id!==item.key||!intact(entry)){
     skipped++;continue;
    }
    validate(entry.doc);
    versions.push(entry);
   }catch{skipped++;}
  }
 }
 versions.sort((a,b)=>b.saved-a.saved);
 return {records,versions,skipped};
}
