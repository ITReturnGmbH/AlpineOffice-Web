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
  const request=store.get(key);
  clock.set(doc.id,now);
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
 }catch{
  if(tx)tx.abort();
  else failed();
 }
}
