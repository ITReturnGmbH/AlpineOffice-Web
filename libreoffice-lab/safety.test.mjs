import test from 'node:test';
import assert from 'node:assert/strict';
import {guardWorker,isSingleInsertion,removeEdge} from './safety.mjs';

test('insertion preserves every other character, including repeated boundaries',()=>{
 for(const old of ['','aaaa','aababb','Österreich','abc\nabc']){
  for(const value of ['a','aa','aba','\nä','🇦🇹']){
   for(let i=0;i<=old.length;i++)
    assert.ok(isSingleInsertion(old,old.slice(0,i)+value+old.slice(i),value));
  }
 }
 assert.ok(!isSingleInsertion('abc','axdc','x'));
 assert.ok(!isSingleInsertion('abc','abxc','X'));
 const long='a'.repeat(150000);
 assert.ok(isSingleInsertion(long,long+'ß','ß'));
});
test('cursor insertion must be adjacent to the native word hit',()=>{
 const old='AlpineOffice Test\nSchluss';
 for(const pos of [0,2,12])
  assert.ok(isSingleInsertion(old,old.slice(0,pos)+'Ö'+old.slice(pos),'Ö','AlpineOffice'));
 assert.ok(!isSingleInsertion(old,old+'Ö','Ö','AlpineOffice'));
 assert.ok(!isSingleInsertion(old,old+'Ö','Ö',''));
 assert.ok(isSingleInsertion('aab','aaab','a','b'));
 assert.ok(isSingleInsertion('rot rot','rot rÄot','Ä','rot'));
});
test('edge deletion respects grapheme clusters',()=>{
 assert.equal(removeEdge('Öl🇦🇹',true),'Öl');
 assert.equal(removeEdge('a\u0308pfel',false),'pfel');
 assert.throws(()=>removeEdge('👩‍💻',true));
});
for(const reason of ['timeout','error','messageerror']){
 test('worker '+reason+' settles all requests and prevents reuse',async()=>{
  let stops=0,terminated=0;
  const engine={
   worker:Object.assign(new EventTarget(),{terminate(){terminated++;}}),
   pendingRequests:new Map(),
   sendMessage(type){
    if(type==='ready')return Promise.resolve(42);
    return new Promise((resolve,reject)=>this.pendingRequests.set(type,{resolve,reject}));
   }
  };
  guardWorker(engine,()=>stops++,20);
  assert.equal(await engine.sendMessage('ready'),42);
  const pending=['load','render'].map(key=>assert.rejects(engine.sendMessage(key),/erneut starten/));
  if(reason!=='timeout')engine.worker.dispatchEvent(new Event(reason));
  await Promise.all(pending);
  assert.equal(engine.pendingRequests.size,0);
  assert.equal(terminated,1);assert.equal(stops,1);
  await assert.rejects(engine.sendMessage('ready'),/erneut starten/);
 });
}

import {sealDraft,verifyDraft} from './safety.mjs';
test('local snapshots are isolated and corruption is rejected before restore',async()=>{
 const source={bytes:Uint8Array.of(1,2),original:Uint8Array.of(3),name:'Ä.odt',format:'odt'};
 const draft=await sealDraft(source);
 source.bytes[0]=4;
 assert.equal(draft.bytes[0],1);
 await verifyDraft(draft);
 await verifyDraft(source);
 for(const field of ['original','bytes','format','name','digest','version']){
  const broken=structuredClone(draft);
  if(broken[field] instanceof Uint8Array)broken[field][0]++;
  else delete broken[field];
  await assert.rejects(verifyDraft(broken),/Prüfsumme/);
 }
});

import JSZip from 'jszip';
import {checkOfficeZipSizes} from './archive.mjs';
test('archive checks run before expansion and reject active parts',async()=>{
 const zip=new JSZip();
 zip.file('content.xml','<document/>');
 for(const compression of ['STORE','DEFLATE']){
  const bytes=await zip.generateAsync({type:'uint8array',compression});
  checkOfficeZipSizes(bytes,'content.xml');
  assert.throws(()=>checkOfficeZipSizes(bytes.slice(0,-1),'content.xml'));
  assert.throws(()=>checkOfficeZipSizes(bytes,'word/document.xml'));
  bytes[30]^=1;
  assert.throws(()=>checkOfficeZipSizes(bytes,'content.xml'),/Widersprüchliche/);
 }
 zip.file('Basic/Module1.xml','');
 const active=await zip.generateAsync({type:'uint8array'});
 assert.throws(()=>checkOfficeZipSizes(active,'content.xml'),/Aktive Office/);
});

test('idle worker failure after successful initialization disables the engine once',async()=>{
 let stops=0;
 const worker=Object.assign(new EventTarget(),{terminate(){this.stopped=true;}});
 const engine={worker,pendingRequests:new Map(),sendMessage:async()=>true};
 guardWorker(engine,()=>stops++);
 await engine.sendMessage('init');
 await engine.sendMessage('render');
 worker.dispatchEvent(new Event('messageerror'));
 worker.dispatchEvent(new Event('error'));
 assert.equal(stops,1);
 assert.ok(worker.stopped);
 assert.equal(engine.worker,null);
 await assert.rejects(engine.sendMessage('render'),/ausgefallen/);
});

import {verifiedOfficeZip} from './archive.mjs';
test('valid stored and deflated entries including stream descriptors',async()=>{
 for(const compression of ['STORE','DEFLATE']){
  for(const streamFiles of [true,false]){
   const bytes=await new JSZip().file('content.xml','<p>Grüße</p>').file('Bilder/Foto.png','abc')
    .generateAsync({type:'uint8array',compression,streamFiles});
   const zip=await verifiedOfficeZip(bytes,'content.xml',JSZip);
   assert.equal(await zip.file('content.xml').async('text'),'<p>Grüße</p>');
  }
 }
});
test('damage to an unrelated image stops the import before JSZip',async()=>{
 const bytes=await new JSZip().file('content.xml','<p/>').file('image.png','abc')
  .generateAsync({type:'uint8array',compression:'STORE'});
 const image=checkOfficeZipSizes(bytes,'content.xml').find(p=>p.name==='image.png');
 bytes[image.start]^=1;
 await assert.rejects(verifiedOfficeZip(bytes,'content.xml',null),/Prüfsumme/);
});
test('actual decompression is bounded even when both headers agree on an incorrect size',async()=>{
 const bytes=await new JSZip().file('content.xml','A'.repeat(65536))
  .generateAsync({type:'uint8array',compression:'DEFLATE'});
 const header=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
 const directory=header.getUint32(bytes.length-6,true);
 for(const size of [1,65537]){
  header.setUint32(22,size,true);
  header.setUint32(directory+24,size,true);
  await assert.rejects(verifiedOfficeZip(bytes,'content.xml',null),/Größenangabe|ZIP-Größe/);
 }
});
