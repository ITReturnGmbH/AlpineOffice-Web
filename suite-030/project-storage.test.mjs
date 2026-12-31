import test from 'node:test';
import assert from 'node:assert/strict';
import {checkImportSize030,projectSnapshot030,writeProject030} from './project-storage.mjs';

function boundary(name,kind,mib){
 const size=mib*1024*1024;
 assert.doesNotThrow(()=>checkImportSize030({name,size},kind));
 assert.throws(()=>checkImportSize030({name,size:size+1},kind),new RegExp(mib+' MiB'));
}

test('generic and module-specific project containers accept exactly 85 MiB',()=>{
 boundary('Dokument.ALPINE',null,85);
 for(const kind of ['writer','calc','slides','draw','notes','pdf'])boundary('Dokument.a'+kind,kind,85);
});
test('Office files and misleading extensions retain the ordinary limit',()=>{
 for(const ext of ['docx','xlsx','pptx','odt','ods','csv','awriter.txt','alpine.json','pdf.zip']){
  boundary('Test.'+ext,null,25);
 }
});
test('PDF documents retain the separate 60 MiB limit',()=>{
 boundary('Test.PDF',null,60);
});

test('a project snapshot preserves UTF-8 bytes and the native or generic target',async()=>{
 const source=JSON.stringify({title:'Österreich – 峰'});
 const snapshot=projectSnapshot030(source);
 assert.equal(snapshot.size,Buffer.byteLength(source));
 for(const name of ['Kopie.AWRITER','Berge.alpine']){
  const events=[];
  await writeProject030({name,async createWritable(){
   return {async write(data){events.push(await data.text());},async close(){events.push('closed');}};
  }},'.awriter',snapshot);
  assert.deepEqual(events,[source,'closed']);
 }
});
test('a mismatched extension cannot open a writable stream',async()=>{
 for(const name of ['Original.docx','Berge.acalc','Kopie.awriter.pdf','Ohne Endung']){
  let opened=false;
  await assert.rejects(writeProject030({name,createWritable(){opened=true;}},'.awriter',projectSnapshot030('{}')),/Endung/);
  assert.equal(opened,false);
 }
});
test('a failed write or close aborts the stream and reports the initial error',async()=>{
 for(const fail of ['write','close']){
  const events=[];
  const step=name=>async()=>{
   events.push(name);
   if(name===fail||name==='abort')throw Error(name);
  };
  const handle={name:'Test.acalc',async createWritable(){
   return {write:step('write'),close:step('close'),abort:step('abort')};
  }};
  await assert.rejects(writeProject030(handle,'.acalc',projectSnapshot030('{}')),{message:fail});
  assert.deepEqual(events,fail==='write'?['write','abort']:['write','close','abort']);
 }
});
