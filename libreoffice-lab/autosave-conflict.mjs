// Two independent Writer tabs sharing only the browser profile and its IndexedDB.
import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/usr/bin/chromium'});
try{
 const context=await browser.newContext();
 context.setDefaultTimeout(150000);
 async function writer(file){
  const page=await context.newPage();
  await page.goto('http://127.0.0.1:4173/');
  await page.locator('#init').click();
  await page.locator('#file:enabled').setInputFiles('qa-output/'+file);
  await page.locator('#filename').filter({hasText:file}).waitFor();
  await page.locator('#reset:enabled').waitFor();
  return page;
 }
 const a=await writer('fixture.odt');
 const b=await writer('multipage.odt');
 const saved=page=>page.locator('#autosave-state').filter({hasText:'automatisch lokal gesichert'}).waitFor();
 const conflict=page=>page.locator('#autosave-state').filter({hasText:'Sicherungskonflikt'}).waitFor();
 const canLeave=page=>page.evaluate(()=>window.dispatchEvent(new Event('beforeunload',{cancelable:true})));
 async function checkSlot(file,key='autosave'){
  const bytes=await a.evaluate(slot=>new Promise((resolve,reject)=>{
   const open=indexedDB.open('alpineoffice-writer-lab');
   open.onerror=()=>reject(open.error);
   open.onsuccess=()=>{
    const db=open.result,req=db.transaction('drafts').objectStore('drafts').get(slot);
    req.onsuccess=()=>{db.close();resolve(req.result?Array.from(req.result.bytes):null);};
    req.onerror=()=>reject(req.error);
   };
  }),key);
  if(file)assert.deepEqual(Buffer.from(bytes),await readFile('qa-output/'+file));
  else assert.equal(bytes,null);
 }
 async function respond(page,button,accept,pattern,prefix='autosave'){
  const dialog=page.waitForEvent('dialog');
  const click=page.locator('#'+prefix+'-'+button).click();
  const prompt=await dialog;
  assert.match(prompt.message(),pattern);
  if(accept)await prompt.accept();else await prompt.dismiss();
  await click;
  await page.locator('#autosave-toggle:enabled').waitFor();
 }
 await a.locator('#autosave-toggle').check();
 await saved(a);
 // Manual and automatic slots keep separate tab-local revisions.
 const manual=(page,button,accept)=>respond(page,button,accept,
  button==='save'?/manuelle Sicherung.*ersetzen/:/manuelle Sicherung.*löschen/,'backup');
 const working=file=>checkSlot(file,'working');
 const status=(page,text)=>page.locator('#status').filter({hasText:text}).waitFor();
 await a.locator('#backup-save').click();
 await status(a,'Arbeitskopie lokal gesichert');
 await manual(b,'save',false);
 await working('fixture.odt');
 await manual(b,'delete',false);
 await working('fixture.odt');
 // Abort after a successful put request. The next attempt must still warn.
 await b.evaluate(()=>{
  const put=IDBObjectStore.prototype.put;
  IDBObjectStore.prototype.put=function(value,key){
   const req=put.call(this,value,key);
   if(this.name==='drafts'&&key==='working'){
    IDBObjectStore.prototype.put=put;
    req.onsuccess=()=>this.transaction.abort();
   }
   return req;
  };
 });
 await manual(b,'save',true);
 await status(b,'Lokale Speicherung abgebrochen');
 await working('fixture.odt');
 await manual(b,'save',true);
 await working('multipage.odt');
 await checkSlot('fixture.odt');
 // A confirmation for the old contents cannot authorize a subsequent change.
 const waiting=a.waitForEvent('dialog');
 const save=a.locator('#backup-save').click();
 const question=await waiting;
 assert.match(question.message(),/manuelle Sicherung.*ersetzen/);
 await b.locator('#backup-delete').click();
 await status(b,'Lokale Sicherung gelöscht');
 await question.accept();
 await save;
 await status(a,'manuelle Sicherung hat sich zwischenzeitlich geändert');
 await working(null);
 await checkSlot('fixture.odt');
 assert.equal(await canLeave(a),true);
 await b.locator('#backup-save').click();
 await status(b,'Arbeitskopie lokal gesichert');
 await manual(a,'delete',true);
 await working(null);
 await checkSlot('fixture.odt');
 console.log('PASS manual backup cancellation, transaction abort, stale confirmation and independent slots');
 await b.locator('#autosave-toggle').check();
 await conflict(b);
 await checkSlot('fixture.odt');
 assert.equal(await canLeave(b),false);
 await respond(b,'retry',false,/ersetzen/);
 await checkSlot('fixture.odt');
 await respond(b,'retry',true,/ersetzen/);
 await saved(b);
 await checkSlot('multipage.odt');
 assert.equal(await canLeave(b),true);
 await respond(a,'delete',false,/löschen/);
 await checkSlot('multipage.odt');
 console.log('PASS declined and confirmed replacement, unload warning and stale delete protection');
 // Change the slot from B after A has read it but before its write transaction.
 await a.locator('#autosave-toggle').uncheck();
 await a.locator('#autosave-toggle').check();
 await conflict(a);
 const dialog=a.waitForEvent('dialog');
 const retry=a.locator('#autosave-retry').click();
 const prompt=await dialog;
 assert.match(prompt.message(),/ersetzen/);
 await b.locator('#autosave-delete').click();
 await b.locator('#status').filter({hasText:'Automatische Sicherung gelöscht'}).waitFor();
 await prompt.accept();
 await retry;
 await a.locator('#autosave-toggle:enabled').waitFor();
 await conflict(a);
 await checkSlot(null);
 assert.equal(await canLeave(a),false);
 await respond(a,'retry',true,/gelöscht/);
 await saved(a);
 await checkSlot('fixture.odt');
 assert.equal(await canLeave(a),true);
 console.log('PASS intervening deletion wins over stale confirmation, confirmed recovery succeeds');
 // Old slots precede the digest field. A successful explicit restore can
 // adopt one, but a different old slot with the same name must be protected.
 await b.locator('#autosave-toggle').uncheck();
 async function legacy(file){
  await b.evaluate(bytes=>new Promise((resolve,reject)=>{
   const open=indexedDB.open('alpineoffice-writer-lab');
   open.onerror=()=>reject(open.error);
   open.onsuccess=()=>{
    const db=open.result,tx=db.transaction('drafts','readwrite');
    const data=new Uint8Array(bytes);
    tx.objectStore('drafts').put({name:'legacy.odt',format:'odt',bytes:data,original:data},'autosave');
    tx.oncomplete=()=>{db.close();resolve();};
    tx.onabort=()=>reject(tx.error);
   };
  }),Array.from(await readFile('qa-output/'+file)));
 }
 await legacy('fixture.odt');
 await b.locator('#autosave-restore').click();
 await b.locator('#filename').filter({hasText:'legacy.odt'}).waitFor();
 await legacy('multipage.odt');
 await b.locator('#autosave-toggle').check();
 await conflict(b);
 await checkSlot('multipage.odt');
 await b.locator('#autosave-toggle').uncheck();
 await b.locator('#autosave-retry:visible').waitFor();
 await respond(b,'retry',true,/ersetzen/);
 await checkSlot('fixture.odt');
 assert.equal(await canLeave(b),true);
 console.log('PASS legacy autosave detects changed bytes with identical file name');
}finally{await browser.close();}
