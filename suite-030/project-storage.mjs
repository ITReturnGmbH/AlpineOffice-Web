// Keep the v1 database and project format. Each tab remembers the last
// committed timestamp of its own in-memory document, including bulk restores.
const committed=new WeakMap();
export function remember030(doc){
 committed.set(doc,doc.updated);
 return doc;
}

export function change030(db,doc,remove=false){
 return new Promise((resolve,reject)=>{
  const tx=db.transaction('documents','readwrite');
  const store=tx.objectStore('documents');
  let error,stamp;
  tx.onabort=()=>reject(error||tx.error||Error('Datenbankvorgang abgebrochen.'));
  tx.oncomplete=()=>{
   if(remove)committed.set(doc,null);
   else committed.set(doc,stamp);
   resolve();
  };
  if(!committed.has(doc)&&!remove){
   stamp=doc.updated;
   store.add(doc);
   return;
  }
  // Serialize the comparison and write across tabs. Read the expected
  // timestamp here, after earlier transactions from this tab have committed.
  const read=store.get(doc.id);
  read.onsuccess=()=>{
   try{
    if(!read.result||read.result.updated!==committed.get(doc)){
     throw new DOMException('Projekt in einem anderen Tab geändert oder gelöscht.','VersionError');
    }
    if(remove)store.delete(doc.id);
    else{
     stamp=doc.updated;
     store.put(doc);
    }
   }catch(cause){
    error=cause;
    tx.abort();
   }
  };
 });
}

export function saveStatus030(state,translate){
 if(state?.conflict)return 'Speicherkonflikt'+(state.quota?' – '+translate('Zu wenig Browser-Speicher'):'');
 if(state?.quota)return translate('Speichern fehlgeschlagen')+' – '+translate('Zu wenig Browser-Speicher');
 return translate(state?.failed?'Speichern fehlgeschlagen':state?'Speichern ausstehend':'Lokal gespeichert');
}

// A conflict can prevent saving even when there is no space to fork.
// Keep the independent file download available throughout either failure.
export function canRescue030(state){
 return !!(state?.quota||state?.conflict);
}

export function retry030(button,state){
 if(!button)return;
 const download=button.ownerDocument.getElementById('quota-download');
 if(download)download.hidden=!canRescue030(state);
 button.hidden=!state?.failed;
 button.textContent=state?.conflict?'Als Kopie sichern':'Erneut speichern';
}

export async function fork030(db,doc,pending,docs,tabs,handles,refresh,onQuota){
 const state=pending.get(doc.id);
 if(!state?.conflict||state.copying)return;
 state.copying=true;
 try{
  const names=new Set(Array.from(docs.values(),d=>d.title));
  let title;
  for(let n=1;!title||names.has(title);n++){
   const suffix=' – Konfliktkopie'+(n===1?'':' '+n);
   title=doc.title.slice(0,200-suffix.length).replace(/[\uD800-\uDBFF]$/,'')+suffix;
  }
  const copy={...structuredClone(doc),id:crypto.randomUUID(),updated:Date.now(),title};
  try{await change030(db,copy);}
  catch(error){
   if(error.name!=='QuotaExceededError')throw error;
   if(pending.get(doc.id)===state){
    state.quota=true;
    onQuota(state);
   }
   return;
  }
  docs.set(copy.id,copy);
  // A new keystroke during the write must keep its own unsaved flag.
  if(pending.get(doc.id)!==state) return;
  pending.delete(doc.id);
  handles.delete(doc.id);
  docs.delete(doc.id);
  const index=tabs.indexOf(doc.id);
  if(index!==-1)tabs[index]=copy.id;
  refresh(copy.id);
 }finally{state.copying=false;}
}

// Both the generic .alpine container and each module's native extension
// carry the same project JSON. Embedded images grow when encoded as text.
export const projectLimit030=85*1024*1024;
export function checkImportSize030(file,nativeKind){
 if(nativeKind||/\.alpine$/i.test(file.name)){
  if(file.size>projectLimit030)throw Error('Projektdatei überschreitet 85 MiB.');
 }else if(/\.svg$/i.test(file.name)){
  if(file.size>4*1024*1024)throw Error('SVG überschreitet 4 MiB.');
 }else if(/\.pdf$/i.test(file.name)){
  if(file.size>60*1024*1024)throw Error('PDF überschreitet 60 MiB.');
 }else if(file.size>25*1024*1024)throw Error('Datei überschreitet 25 MiB.');
}

// Serialize once per save. The picker, stream and download must refer to
// the same snapshot, including UTF-8 bytes added by project metadata.
export function projectSnapshot030(json){
 const data=new Blob([json]);
 if(data.size>projectLimit030)throw Error('Das Projekt überschreitet 85 MiB. Bitte vor dem Speichern verkleinern. Die Zieldatei wurde nicht geändert.');
 return data;
}

// A revision belongs to the bytes actually opened or written. File timestamps
// alone can miss same-length edits and are not stable across all providers.
export async function fileRevision030(file){
 if(file.size>projectLimit030)throw Error('Zieldatei überschreitet 85 MiB. Bitte einen anderen Namen wählen.');
 const hash=await crypto.subtle.digest('SHA-256',await file.arrayBuffer());
 return Array.from(new Uint8Array(hash),byte=>byte.toString(16).padStart(2,'0')).join('');
}

async function unchanged030(handle,expected){
 if(await fileRevision030(await handle.getFile())!==expected)
  throw Error('Die verknüpfte Datei wurde geändert. Bitte mit „Speichern unter“ eine andere Datei wählen.');
}

export async function writeProject030(handle,extension,data,expected){
 if(!handle.name.toLowerCase().endsWith(extension)&&!/\.alpine$/i.test(handle.name))
  throw Error('Bitte eine Datei mit der Endung '+extension+' oder .alpine wählen. Die Zieldatei wurde nicht geändert.');
 // A newly selected target has no prior revision. Take a baseline before
 // staging the write, then check again before committing the temporary file.
 if(expected===undefined)expected=await fileRevision030(await handle.getFile());
 else await unchanged030(handle,expected);
 const revision=await fileRevision030(data);
 const stream=await handle.createWritable({mode:'exclusive'});
 try{
  await stream.write(data);
  await unchanged030(handle,expected);
  await stream.close();
  return revision;
 }catch(error){
  try{await stream.abort();}catch{}
  throw error;
 }
}
