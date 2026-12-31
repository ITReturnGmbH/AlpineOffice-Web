import {sha256Hex} from './portable.mjs';

async function checksum({version,id,format,bytes,text,note}){
 if(version!==1||typeof id!=='string'||id.length>64||!['odt','docx'].includes(format)||
    !(bytes instanceof Uint8Array)||bytes.length>30*1024*1024||
    typeof text!=='string'||text.length>1000000||typeof note!=='string'||note.length>1000000)
  throw Error('Ungültiger oder zu großer Entwurf.');
 const fields=[version,id,format,await sha256Hex(bytes),text,note];
 return sha256Hex(new TextEncoder().encode(JSON.stringify(fields)));
}

export function installRecovery({after,db,snapshot,download,validate,revision,restoreTarget}){
 const bar=document.createElement('div');
 bar.className='backup-tools';
 bar.innerHTML=`<h2>Letzter offener Entwurf</h2>
 <label><input id="pending-toggle" type="checkbox" autocomplete="off" disabled> Offene Eingaben für dieses Dokument lokal sichern</label>
 <p class="note">Ein gemeinsamer Platz für alle Writer-Tabs. Nach einer Schreibpause werden Text und Arbeitskopie unverschlüsselt in diesem Browser gespeichert. Auch nach Übernehmen, Verwerfen oder Ausschalten bleibt die letzte Sicherung bis zum Überschreiben oder Löschen erhalten. Browserdaten können verloren gehen.</p>
 <button id="pending-download">Entwurf als ZIP retten</button>
 <button id="pending-restore">Entwurf ins leere Eingabefeld laden</button>
 <button id="pending-delete">Gesicherten Entwurf löschen</button>
 <p id="pending-state" role="status"></p>`;
 after.after(bar);
 const toggle=bar.querySelector('input'),message=bar.querySelector('[role=status]');
 const get=()=>db('get',undefined,'pending');
 // Serialize hashing, transactions and explicit deletion. A new page never
 // adopts a saved revision merely by reading or downloading it.
 let queue=Promise.resolve(),timer,generation=0,expected=null;
 function enqueue(action){
  queue=queue.then(action).catch(error=>{
   message.textContent=error.name==='BackupConflict'?
    'Anderer Entwurf vorhanden. Zuerst herunterladen und bei Bedarf löschen.':
    'Entwurfssicherung fehlgeschlagen. '+error.message;
  });
 }
 function cancel(){clearTimeout(timer);generation++;}
 function changed(){
  cancel();
  if(!toggle.checked)return;
  const token=generation;
  message.textContent='Aktuelle Eingabe noch nicht gesichert.';
  timer=setTimeout(()=>enqueue(async()=>{
   if(token!==generation)return;
   const data=snapshot();
   if(!data){message.textContent='Keine neue Sicherung. Frühere Sicherungen bleiben erhalten.';return;}
   const record={...data,id:crypto.randomUUID(),version:1};
   record.digest=await checksum(record);
   if(token!==generation)return;
   await db('put',record,'pending',expected);
   expected=record.digest;
   if(token===generation)message.textContent='Letzter Entwurf lokal gesichert.';
  }),450);
 }
 toggle.onchange=()=>{
  if(toggle.checked)changed();
  else{cancel();message.textContent='Ausgeschaltet. Vorhandene Sicherungen bleiben erhalten.';}
 };
 async function verified(){
  const record=await get();
  if(record===undefined){message.textContent='Kein gesicherter Entwurf vorhanden.';return;}
  if(await checksum(record)!==record.digest)throw Error('Prüfsumme stimmt nicht überein.');
  await validate(record.bytes,record.format);
  return record;
 }
 bar.querySelector('#pending-download').onclick=()=>enqueue(async()=>{
  const record=await verified();
  if(!record)return;
  await download(record);
  message.textContent='ZIP angefordert. Vor manueller Übernahme den Dokumentstand prüfen.';
 });
 bar.querySelector('#pending-restore').onclick=()=>{
  // Capture the intended insertion point before waiting for a queued read.
  const restore=restoreTarget();
  if(!restore){
   message.textContent='Gesicherte Arbeitskopie öffnen und eine neue Einfügestelle ohne Auswahl wählen.';
   return;
  }
  enqueue(async()=>{
   const record=await verified();
   if(!record)return;
   // Version 1 stores the operation in the checksummed note. Never
   // turn a word or selection replacement into a plain insertion.
   if(!/^Seite [0-9]+ – Text einfügen$/u.test(record.note)||!record.text){
    message.textContent='Nur Einfügetext kann geladen werden. Bitte die ZIP-Datei verwenden.';
    return;
   }
   message.textContent=restore(record);
  });
 };
 bar.querySelector('#pending-delete').onclick=()=>enqueue(async()=>{
  const record=await get();
  if(record===undefined){message.textContent='Kein gesicherter Entwurf vorhanden.';return;}
  if(!confirm('Gesicherten Entwurf samt Arbeitskopie für alle Writer-Tabs löschen und Entwurfssicherung hier ausschalten?'))return;
  toggle.checked=false;cancel();
  await db('delete',undefined,'pending',revision(record));
  expected=null;
  message.textContent='Gesicherter Entwurf gelöscht.';
 });
 enqueue(async()=>{
  if(await get()!==undefined)message.textContent='Gesicherter Entwurf vorhanden. Vor manueller Übernahme den Dokumentstand prüfen.';
 });
 return {changed,opened(){
  cancel();toggle.disabled=false;toggle.checked=false;
  enqueue(async()=>{
   expected=null;
   message.textContent=await get()===undefined?'Entwurfssicherung ausgeschaltet.':'Gesicherter Entwurf vorhanden. Entwurfssicherung ausgeschaltet.';
  });
 }};
}
