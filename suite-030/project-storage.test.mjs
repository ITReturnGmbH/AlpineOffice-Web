import test from 'node:test';
import assert from 'node:assert/strict';
import {canRescue030,saveStatus030,fork030,fileRevision030,checkImportSize030,projectSnapshot030,writeProject030} from './project-storage.mjs';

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
test('Draw SVG files have a separate limit before parsing',()=>{
 boundary('Zeichnung.SVG',null,4);
 boundary('Zeichnung.svg.txt',null,25);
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
  await writeProject030({name,getFile:()=>new Blob(),async createWritable(){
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
  const handle={name:'Test.acalc',getFile:()=>new Blob(),async createWritable(){
   return {write:step('write'),close:step('close'),abort:step('abort')};
  }};
  await assert.rejects(writeProject030(handle,'.acalc',projectSnapshot030('{}')),{message:fail});
  assert.deepEqual(events,fail==='write'?['write','abort']:['write','close','abort']);
 }
});

test('same-length change blocks a linked save before opening a stream',async()=>{
 const expected=await fileRevision030(new Blob(['alt']));
 let opened=false;
 const handle={name:'Ziel.awriter',getFile:()=>new Blob(['neu']),createWritable(){opened=true;}};
 await assert.rejects(writeProject030(handle,'.awriter',new Blob(['Text']),expected),/Datei wurde geändert/);
 assert.equal(opened,false);
});

test('a change during staging aborts before close and preserves the other file',async()=>{
 let file=new Blob(['alt']);
 const events=[];
 const handle={name:'Ziel.awriter',getFile:()=>file,createWritable:async options=>{
  assert.equal(options.mode,'exclusive');
  return {
   async write(){file=new Blob(['neu']);events.push('write');},
   async close(){events.push('close');},
   async abort(){events.push('abort');}
  };
 }};
 await assert.rejects(writeProject030(handle,'.awriter',new Blob(['Text'])),/Datei wurde geändert/);
 assert.deepEqual(events,['write','abort']);
 assert.equal(await file.text(),'neu');
});

test('rescue remains available for conflicts before and after a failed local fork',()=>{
 for(const state of [undefined,{}, {failed:true}])assert.equal(canRescue030(state),false);
 for(const state of [{conflict:true},{quota:true},{conflict:true,quota:true}])
  assert.equal(canRescue030(state),true);
 assert.equal(saveStatus030({conflict:true,quota:true},s=>s),'Speicherkonflikt – Zu wenig Browser-Speicher');
});

test('a late conflict copy failure cannot change the status of a newer edit',async()=>{
 const doc={id:'a',title:'Bericht'},state={conflict:true,failed:true};
 const pending=new Map([[doc.id,state]]),docs=new Map([[doc.id,doc]]);
 const tabs=[doc.id],handles=new Map([[doc.id,'linked']]);
 const tx={objectStore:()=>({add(){}}),error:new DOMException('Full','QuotaExceededError')};
 const db={transaction:()=>tx};
 const copy=()=>fork030(db,doc,pending,docs,tabs,handles,assert.fail,assert.fail);
 const saving=copy();
 assert.equal(state.copying,true);
 const next={failed:true,conflict:true};
 pending.set(doc.id,next);
 tx.onabort();
 await saving;
 assert.equal(state.copying,false);
 assert.equal(pending.get(doc.id),next);
 assert.deepEqual(next,{failed:true,conflict:true});
 assert.equal(docs.size,1);
 assert.deepEqual(tabs,['a']);
 assert.equal(handles.get(doc.id),'linked');
});
