import {test} from 'node:test';
import assert from 'node:assert/strict';
import {queueRecovery} from './recovery.mjs';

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
  request.onsuccess();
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
