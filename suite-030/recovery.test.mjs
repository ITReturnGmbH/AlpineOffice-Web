import {test} from 'node:test';
import assert from 'node:assert/strict';
import {queueRecovery,recoveryKey,recoveryList,makeBackup,readBackup,exportBackup} from './recovery.mjs';

// The browser test covers actual IndexedDB commit/abort behaviour. Here the
// transaction is stepped manually to check limits and synchronous failures.
function harness(){
 const messages=[],clock=new Map(),records=new Map();
 let request,tx;
 const db={transaction(name,mode){
  assert.equal(name,'settings');
  assert.equal(mode,'readwrite');
  return tx={
   abort(){this.onabort();},
   objectStore:()=>({
    get:key=>(request={result:records.get(key)}),
    put:(value,key)=>{records.set(key,value);}
   })
  };
 }};
 function queue(doc,force=true){
  request=undefined;
  queueRecovery(db,clock,'writer-recovery:',m=>messages.push(m),doc,force);
  if(!request)return;
  const first=request;
  request.onsuccess();
  if(first!==request)request.onsuccess();
  return tx;
 }
 return {messages,clock,records,db,queue};
}
const note=text=>({id:'1',kind:'notes',updated:1,data:{text}});
test('confirm only committed snapshots and retain at most three copies',()=>{
 const {messages,records,queue}=harness();
 const initial=note('vorher'),tx=queue(initial);
 initial.data.text='später';
 assert.deepEqual(messages,[]);
 tx.oncomplete();
 assert.match(messages[0],/lokal gespeichert/);
 const history=()=>records.get('writer-recovery:1').versions.map(v=>v.doc.data.text);
 assert.deepEqual(history(),['vorher']);
 assert.equal(queue(initial,false),undefined);
 for(const text of ['A','B','C'])queue(note(text)).oncomplete();
 assert.deepEqual(history(),['C','B','A']);
 queue(note('a'.repeat(4000000)));
 assert.match(messages.at(-1),/zu groß/);
 assert.deepEqual(history(),['C','B','A']);
});
test('storage errors preserve previous entries and allow another attempt',()=>{
 const {db,clock,records,messages,queue}=harness();
 const key='writer-recovery:1';
 records.set(key,{versions:'beschädigt'});
 queue(note('A'));
 assert.equal(records.get(key).versions,'beschädigt');
 assert.equal(clock.size,0);
 db.transaction=()=>{throw new DOMException('Full','QuotaExceededError');};
 queue(note('B'));
 assert.equal(messages.length,2);
 for(const m of messages)assert.match(m,/nicht gespeichert/);
});
test('empty PDFs have no snapshot and valid PDFs keep two versions',()=>{
 const {records,queue,messages}=harness();
 for(const pdf of ['','AA==','AQ==','Ag=='])queue({id:'2',kind:'pdf',data:{pdf}})?.oncomplete();
 assert.match(messages[0],/PDF-Datei/);
 assert.deepEqual(records.get('writer-recovery:2').versions.map(v=>v.doc.data.pdf),['Ag==','AQ==']);
});

test('automatic snapshots respect a shared opt-out while manual backups remain available',()=>{
 const {records,queue,clock}=harness();
 const key='writer-recovery:1';
 queue(note('A'),false).oncomplete();
 assert.equal(records.get(key).versions[0].doc.data.text,'A');
 records.set(recoveryKey,false);
 clock.clear();
 queue({...note('B'),updated:2},false).oncomplete();
 assert.deepEqual(records.get(key).versions.map(v=>v.doc.data.text),['A']);
 queue(note('C')).oncomplete();
 assert.deepEqual(records.get(key).versions.map(v=>v.doc.data.text),['C','A']);
 records.set(recoveryKey,true);
 clock.clear();
 queue({...note('D'),updated:3},false).oncomplete();
 assert.deepEqual(records.get(key).versions.map(v=>v.doc.data.text),['D','C','A']);
});

test('bad snapshots do not hide other versions or change stored data',()=>{
 const valid={doc:note('vorher'),saved:2};
 const newer={doc:note('später'),saved:3};
 const records=[false,{key:4},{key:'test:1',versions:[
  null,{saved:0,doc:{id:'2'}},valid,{doc:note('kaputt'),saved:4},newer,{...valid,saved:Infinity}
 ]},{key:'test:3',versions:'broken'}];
 const before=structuredClone(records);
 const result=recoveryList(records,'test:',doc=>{
  if(doc.data.text==='kaputt')throw Error('invalid project');
 });
 assert.equal(result.skipped,5);
 assert.equal(result.records.length,2);
 assert.deepEqual(result.versions,[newer,valid]);
 assert.deepEqual(records,before);
});

import {crc32} from 'node:zlib';
test('snapshots cover Unicode, time, identity and content while legacy copies stay readable',()=>{
 const {records,queue}=harness();
 const source=note('Grüße aus Wien 🇦🇹');
 queue(source).oncomplete();
 const entry=records.get('writer-recovery:1').versions[0];
 assert.equal(entry.version,1);
 const payload=Buffer.from(JSON.stringify([1,entry.saved,source]),'utf16le');
 assert.equal(entry.crc32,crc32(payload));
 const broken=[
  {...entry,saved:entry.saved+1},
  {...entry,doc:note('Grüße aus Bern 🇨🇭')},
  {...entry,version:2},
  {...entry,crc32:undefined},
  {...entry,crc32:entry.crc32+1},
  {...entry,version:undefined}
 ];
 const legacy={saved:entry.saved-1,doc:note('Altbestand')};
 const result=recoveryList([{key:'writer-recovery:1',versions:[...broken,legacy,entry]}],
  'writer-recovery:',()=>{});
 assert.equal(result.skipped,broken.length);
 assert.deepEqual(result.versions,[entry,legacy]);
});

test('PDF snapshot checks immutable payload and mutable metadata against zlib',()=>{
 for(const title of ['A','ÄB','🎬','']){
  const {records,queue}=harness();
  const pdf='JVBERi0xLjQK'.repeat(10000);
  const doc={id:'1',kind:'pdf',title,data:{pdf,settings:{zoom:90}}};
  const tx=queue(doc);
  doc.data.pdf='AAAA';
  doc.data.settings.zoom=10;
  tx.oncomplete();
  const entry=records.get('writer-recovery:1').versions[0];
  const metadata=JSON.stringify([1,entry.saved,{id:'1',kind:'pdf',title,data:{settings:{zoom:90}}},pdf.length]);
  assert.equal(entry.crc32,crc32(Buffer.from(metadata+pdf,'utf16le')));
  const list=()=>recoveryList([...records.values()],'writer-recovery:',()=>{});
  assert.equal(list().versions.length,1);
  entry.doc.data.pdf='B'+pdf.slice(1);
  assert.equal(list().skipped,1);
 }
});

test('portable backup checks order, content and count before import and recognizes legacy copies',async()=>{
 const docs=[{title:'Übung',kind:'notes',data:{text:'Österreich'}},{title:'Blatt',kind:'calc',data:{}}];
 const file=await makeBackup(docs);
 assert.deepEqual(await readBackup(file),{documents:docs,verified:true});
 const legacy={format:'alpine-backup',version:1,documents:docs};
 const blob=obj=>new Blob([JSON.stringify(obj)]);
 assert.deepEqual(await readBackup(blob(legacy)),{documents:docs,verified:false});
 for(const change of [b=>b.documents.reverse(),b=>b.documents.pop(),b=>b.documents[0].title='X',
   b=>{b.integritx=b.integrity;delete b.integrity;},
   b=>b.integrity=null,b=>b.integrity.algorithm='unknown',b=>b.integrity.digest='broken']){
  const b=JSON.parse(await file.text());
  change(b);
  await assert.rejects(readBackup(blob(b)),/beschädigt/);
 }
 const damaged=new Blob(['{"format":"alpine-backup","version":1,"documents":[{"title":"',new Uint8Array([255]),'"}]}']);
 await assert.rejects(readBackup(damaged),/beschädigt/);
 await assert.rejects(readBackup(new Blob(['{'])),/beschädigt/);
 await assert.rejects(readBackup({size:250*1024*1024+1}),/250 MiB/);
});
test('failed save exports a detached draft alongside the newer committed version only on consent',async()=>{
 const committed={id:'a',title:'Kopie',data:{text:'anderer Tab'}};
 const original={...committed,data:{text:'lokaler Entwurf'}};
 const open=new Map([['a',original]]);
 const files=[];
 const run=answers=>exportBackup({},async()=>[committed],new Map([['a',{}]]),open,
  async()=>answers.shift(),(_,file)=>files.push(file),assert.fail);
 await run([false]);await run([true,false]);
 assert.equal(files.length,0);
 await run([true,true]);
 const {documents}=await readBackup(files[0]);
 assert.equal(documents.length,2);
 assert.deepEqual(documents[0],committed);
 assert.equal(documents[1].title,'Kopie – Entwurf');
 assert.notEqual(documents[1].id,original.id);
 assert.deepEqual(documents[1].data,original.data);
 assert.equal(original.title,'Kopie');
});
