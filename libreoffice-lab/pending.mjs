import {sha256Hex} from './portable.mjs';

async function checksum({version,id,format,bytes,text,note}){
 if(version!==1||typeof id!=='string'||id.length>64||!['odt','docx'].includes(format)||
    !(bytes instanceof Uint8Array)||bytes.length>30*1024*1024||
    typeof text!=='string'||text.length>1000000||typeof note!=='string'||note.length>1000000)
  throw Error('Ungültiger oder zu großer Entwurf.');
 const fields=[version,id,format,await sha256Hex(bytes),text,note];
 return sha256Hex(new TextEncoder().encode(JSON.stringify(fields)));
}

// Version 1 binds the operation and original word to the checksummed note.
// Never convert a selection replacement into an insertion or word edit.
export const unconfirmedPosition='Zielposition noch nicht bestätigt. Bitte den Text aus der ZIP-Datei manuell zuordnen.';
export const wordNote=(page,word)=>'Seite '+page+' – Wort ersetzen\nBisheriges Wort: '+word;
// Include the verified UTF-16 range, independent of drag direction. Older
// selection notes lack positions and remain available through ZIP only.
export function selectionPages(page,point){
 const origin=point.selection.anchor.point;
 const other=origin?origin[0]+1:page;
 if(!Number.isSafeInteger(page)||page<1||!Number.isSafeInteger(other)||other<1||
    point.point&&point.point[0]+1!==page)throw Error('Auswahlseite unklar.');
 return page===other?'Seite '+page:'Seiten '+Math.min(page,other)+' und '+Math.max(page,other);
}
function rangeNote(pages,point){
 const {anchor,value}=point.selection;
 const start=Math.min(anchor.offset,point.offset),end=Math.max(anchor.offset,point.offset);
 if(!Number.isSafeInteger(start)||start<0||!Number.isSafeInteger(end)||!value||end-start!==value.length)
  throw Error('Auswahlposition unklar.');
 return pages+' – Auswahl ersetzen (UTF-16, '+start+' bis vor '+end+')\nAuswahl: '+value;
}
export function selectionNote(page,point){
 return rangeNote(selectionPages(page,point),point);
}
export function matchesDraft(record,target){
 if(!record.text)return false;
 if(target.kind==='selection'){
  const {point,page}=target;
  if(!point?.selection||/[\r\t]/.test(record.text)||record.text===point.selection.value)return false;
  // Older range notes stored only the active page. Keep their original
  // matching rule without relaxing either offset or the selected text.
  return record.note===selectionNote(page,point)||record.note===rangeNote('Seite '+page,point);
 }
 if(target.kind==='insert')return /^Seite [1-9][0-9]* – Text einfügen$/u.test(record.note);
 return target.kind==='word'&&!!target.word&&record.text!==target.word&&
  !/[\r\n\t]/.test(record.text+target.word)&&record.note===wordNote(target.page,target.word);
}

export function installRecovery({after,db,snapshot,download,validate,revision,restoreTarget}){
 const bar=document.createElement('div');
 bar.className='backup-tools';
 bar.innerHTML=`<h2>Letzter offener Entwurf</h2>
 <label><input id="pending-toggle" type="checkbox" autocomplete="off" disabled> Offene Eingaben für dieses Dokument lokal sichern</label>
 <p class="note">Ein gemeinsamer Platz für alle Writer-Tabs. Nach einer Schreibpause werden Text und Arbeitskopie unverschlüsselt in diesem Browser gespeichert. Auch nach Übernehmen, Verwerfen oder Ausschalten bleibt die letzte Sicherung bis zum Überschreiben oder Löschen erhalten. Browserdaten können verloren gehen.</p>
 <button id="pending-download">Entwurf als ZIP retten</button>
 <button id="pending-restore">Entwurf ins Eingabefeld laden</button>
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
   if(token===generation)message.textContent=record.note===unconfirmedPosition?
    'Letzter Entwurf lokal gesichert. '+unconfirmedPosition:'Letzter Entwurf lokal gesichert.';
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
   message.textContent='Gesicherte Arbeitskopie öffnen und eine neue Einfügestelle wählen, die ursprüngliche Auswahl markieren oder das ursprüngliche Wort doppelt anklicken.';
   return;
  }
  enqueue(async()=>{
   const record=await verified();
   if(!record)return;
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
