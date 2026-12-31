import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import JSZip from 'jszip';

const profile=await mkdtemp(join(tmpdir(),'writer-recovery-'));
const launch=()=>chromium.launchPersistentContext(profile,{
 executablePath:process.env.CHROME_PATH||'/usr/bin/chromium',acceptDownloads:true
});
const url='http://127.0.0.1:4173/';
let context,page;
const el=id=>page.locator('#'+id);
const wait=text=>el('pending-state').filter({hasText:text}).waitFor();
const read=()=>page.evaluate(async()=>{
 const db=await new Promise(resolve=>{
  const request=indexedDB.open('alpineoffice-writer-lab');
  request.onsuccess=()=>resolve(request.result);
 });
 const store=db.transaction('drafts').objectStore('drafts');
 const keys=store.getAllKeys(),req=store.get('pending');
 return new Promise(resolve=>{req.onsuccess=()=>{
  db.close();resolve([keys.result,req.result?.text]);
 };});
});
async function open(){
 await el('init').click();
 await page.waitForFunction(()=>!document.querySelector('#file').disabled,null,{timeout:180000});
 await el('file').setInputFiles('qa-output/fixture.odt');
 await page.waitForFunction(()=>!document.querySelector('#reset').disabled,null,{timeout:150000});
 await el('canvas').click({position:{x:110,y:100}});
 await el('caret-text').waitFor();
}
try{
 context=await launch();page=await context.newPage();await page.goto(url);
 await open();
 await el('caret-text').fill('Entwurf');
 await page.waitForTimeout(800);
 assert.deepEqual(await read(),[[],undefined]);
 await el('pending-toggle').check();
 await wait('lokal gesichert');
 const session=await context.newCDPSession(page);
 await el('caret-text').focus();
 await session.send('Input.imeSetComposition',{text:'仮',selectionStart:1,selectionEnd:1});
 await page.waitForTimeout(800);
 assert.deepEqual(await read(),[['pending'],'Entwurf']);
 await session.send('Input.insertText',{text:' geprüft'});
 await wait('lokal gesichert');
 const expected='Entwurf geprüft';
 assert.deepEqual(await read(),[['pending'],expected]);
 await page.evaluate(()=>{
  const put=IDBObjectStore.prototype.put;
  IDBObjectStore.prototype.put=function(value,key){
   const req=put.call(this,value,key);
   if(key==='pending')req.addEventListener('success',()=>this.transaction.abort());
   return req;
  };
 });
 await el('caret-text').fill('noch offen');
 await wait('fehlgeschlagen');
 assert.deepEqual(await read(),[['pending'],expected]);
 assert.equal(await el('caret-text').inputValue(),'noch offen');
 const closed=context.waitForEvent('close',{timeout:20000});
 const stopped=session.send('Browser.crash').catch(()=>{});
 await closed;await stopped;
 context=await launch();page=await context.newPage();await page.goto(url);
 await wait('vorhanden');
 assert.equal(await el('pending-toggle').isChecked(),false);
 const download=page.waitForEvent('download');
 await el('pending-download').click();
 const zip=await JSZip.loadAsync(await readFile(await (await download).path()),{checkCRC32:true});
 assert.equal(await zip.file('Entwurf.txt').async('string'),expected);
 assert.deepEqual(await zip.file('Arbeitskopie.odt').async('nodebuffer'),await readFile('qa-output/fixture.odt'));
 await el('pending-restore').click();
 await wait('Einfügestelle');
 await open();
 // Type before the asynchronous database read can complete.
 await page.evaluate(()=>{
  document.querySelector('#pending-restore').click();
  const field=document.querySelector('#caret-text');
  field.value='Zeitgleiche Eingabe';
  field.dispatchEvent(new Event('input',{bubbles:true}));
 });
 await wait('Eingabe hat sich geändert');
 assert.equal(await el('caret-text').inputValue(),'Zeitgleiche Eingabe');
 page.once('dialog',d=>d.accept());
 await el('caret-cancel').click();
 await el('canvas').click({position:{x:110,y:100}});
 await el('caret-text').waitFor();
 await el('pending-restore').click();
 await wait('Laden abgebrochen');
 assert.equal(await el('caret-text').inputValue(),'');
 page.once('dialog',d=>d.accept());
 await el('pending-restore').click();
 await wait('Entwurf geladen');
 assert.equal(await el('caret-text').inputValue(),expected);
 assert.equal(await el('pending-toggle').isChecked(),false);
 await el('pending-restore').click();
 await wait('Einfügestelle');
 assert.equal(await el('caret-text').inputValue(),expected);
 await el('caret-text').press('Control+Enter');
 await page.waitForFunction(()=>!document.querySelector('#reset').disabled&&
  document.querySelector('#caret-text').value==='',null,{timeout:120000});
 const saved=page.waitForEvent('download');
 await page.locator('[data-format="odt"]').click();
 const odt=await JSZip.loadAsync(await readFile(await (await saved).path()));
 const xml=await odt.file('content.xml').async('string');
 assert.equal(xml.split(expected).length,2);
 await el('canvas').click({position:{x:110,y:100}});
 await el('caret-text').waitFor();
 await el('pending-restore').click();
 await wait('Andere Arbeitskopie');
 assert.equal(await el('caret-text').inputValue(),'');
 assert.deepEqual(await read(),[['pending'],expected]);
 console.log('PASS confirmed draft restored once after crash, wrong working copy rejected');
 await el('caret-text').fill('anderer Text');
 await el('pending-toggle').check();
 await wait('Anderer Entwurf');
 assert.deepEqual(await read(),[['pending'],expected]);
 page.once('dialog',d=>d.dismiss());
 await el('pending-delete').click();
 assert.deepEqual(await read(),[['pending'],expected]);
 page.once('dialog',d=>d.accept());
 await el('pending-delete').click();
 await wait('gelöscht');
 assert.deepEqual(await read(),[[],undefined]);
 assert.equal(await el('caret-text').inputValue(),'anderer Text');
 await el('pending-toggle').check();
 await wait('lokal gesichert');
 assert.deepEqual(await read(),[['pending'],'anderer Text']);
 await page.evaluate(()=>new Promise((resolve,reject)=>{
  const request=indexedDB.open('alpineoffice-writer-lab');
  request.onsuccess=()=>{
   const db=request.result,tx=db.transaction('drafts','readwrite');
   const store=tx.objectStore('drafts'),get=store.get('pending');
   get.onsuccess=()=>store.put({...get.result,note:'beschädigt'},'pending');
   tx.oncomplete=()=>{db.close();resolve();};
   tx.onabort=()=>reject(tx.error);
  };
 }));
 let unexpected=false;
 page.on('download',()=>{unexpected=true;});
 await el('pending-download').click();
 await wait('Prüfsumme');
 assert.equal(unexpected,false);
 assert.equal(await el('caret-text').inputValue(),'anderer Text');
 console.log('PASS Writer optional recovery, IME, transaction abort, Chromium crash, ZIP before WASM, conflict, deletion, retry and corrupt metadata');
}finally{
 await context?.close();
 await rm(profile,{recursive:true,force:true});
}
