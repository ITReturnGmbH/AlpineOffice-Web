import {test} from 'node:test';
import assert from 'node:assert/strict';
import {queueRecovery,recoveryKey,recoveryList} from './recovery.mjs';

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
