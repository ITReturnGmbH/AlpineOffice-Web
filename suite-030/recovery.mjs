// Preserve the 0.2.13 settings keys and record shape so rollback still works.
const MiB=1024*1024;
const failure='Sicherungsstand konnte nicht gespeichert werden. Bitte eine Projektdatei exportieren.';
const weight=(doc,pdf)=>pdf?doc.data.pdf.length:JSON.stringify(doc).length;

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
  const snapshot=structuredClone(doc);
  if(weight(snapshot,pdf)>(pdf?84*MiB:4000000)){
   if(force)report('Projekt zu groß für einen Sicherungsstand. Bitte eine Projektdatei exportieren.');
   return;
  }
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
     const versions=[{saved:now,doc:snapshot},...old].slice(0,pdf?2:3);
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
       typeof entry.doc?.id!=='string'||prefix+entry.doc.id!==item.key){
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
