// Isolated Chromium process and disposable profile only. No existing browser,
// account, user files, or remote site participates in this test.
import {createRequire} from 'node:module';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import assert from 'node:assert/strict';

const {chromium}=createRequire(new URL('../office-modules-lab/package.json',import.meta.url))('playwright-core');
const root='http://127.0.0.1:4181/';
const profile=await mkdtemp(join(tmpdir(),'alpineoffice-crash-'));
const launch=()=>chromium.launchPersistentContext(profile,{
 executablePath:process.env.CHROME_PATH||'/usr/bin/chromium',
 serviceWorkers:'block',headless:true
});
let context;
try{
 context=await launch();
 let page=await context.newPage();
 const click=name=>page.getByRole('button',{name,exact:typeof name==='string'}).first().click();
 const body=()=>page.getByLabel('Inhalt',{exact:true}).first();
 const saved=()=>page.locator('#save-state').filter({hasText:'Lokal gespeichert'}).waitFor();
 async function notes(){
  await page.goto(root);
  await click(/^AlpineNotes/);
  await body().waitFor();
 }
 async function texts(){
  return page.evaluate(async()=>{
   const db=await new Promise((ok,fail)=>{
    const req=indexedDB.open('alpineoffice');
    req.onsuccess=()=>ok(req.result);req.onerror=()=>fail(req.error);
   });
   try{
    const docs=await new Promise((ok,fail)=>{
     const req=db.transaction('documents').objectStore('documents').getAll();
     req.onsuccess=()=>ok(req.result);req.onerror=()=>fail(req.error);
    });
    return docs.filter(d=>d.kind==='notes').map(d=>({id:d.id,text:d.data.pages[0].text}));
   }finally{db.close();}
  });
 }
 await notes();
 assert.equal(await page.locator("#retry-save").isVisible(),false);
 await body().fill('Sicherung vor Absturz – äöü');
 await saved();
 await click('Datei');await click('Sicherungsstand');
 await page.getByText('Sicherungsstand lokal gespeichert.',{exact:true}).waitFor();
 // Abort only this profile's next primary write. A completed request alone
 // must never mark the change saved if its transaction subsequently aborts.
 await page.evaluate(()=>{
  const put=IDBObjectStore.prototype.put;
  IDBObjectStore.prototype.put=function(...args){
   const req=put.apply(this,args);
   if(this.name==='documents'){
    IDBObjectStore.prototype.put=put;
    req.addEventListener('success',()=>this.transaction.abort());
   }
   return req;
  };
 });
 await body().fill('Letzte gespeicherte Änderung');
 const retry=page.getByRole('button',{name:'Erneut speichern'});
 await retry.waitFor({timeout:5000});
 assert.equal(await page.locator('#save-state').innerText(),'Speichern fehlgeschlagen');
 assert.equal((await texts())[0].text,'Sicherung vor Absturz – äöü');
 assert.equal(await body().inputValue(),'Letzte gespeicherte Änderung');
 await retry.click({timeout:3000});
 await retry.waitFor({state:'hidden',timeout:5000});
 await saved();
 const original=await texts();
 assert.equal(original.length,1);
 assert.equal(original[0].text,'Letzte gespeicherte Änderung');
 const session=await context.newCDPSession(page);
 const closed=context.waitForEvent('close',{timeout:20000});
 // Force an abnormal termination after both IndexedDB commits, without
 // invoking beforeunload or a graceful Playwright shutdown.
 const stopped=session.send('Browser.crash').catch(()=>{});
 await closed;await stopped;
 context=await launch();
 page=await context.newPage();
 await notes();
 assert.equal(await page.locator("#retry-save").isVisible(),false);
 assert.deepEqual((await texts()).find(d=>d.id===original[0].id),original[0]);
 await click('Datei');await click('Wiederherstellung');
 await page.locator('#modal').getByText(/Als Kopie öffnen/).first().click();
 await page.getByText('Wiederherstellung als separate Kopie geöffnet.',{exact:true}).waitFor();
 assert.equal(await body().inputValue(),'Sicherung vor Absturz – äöü');
 const after=await texts();
 assert.deepEqual(after.find(d=>d.id===original[0].id),original[0]);
 assert.ok(after.some(d=>d.id!==original[0].id&&d.text==='Sicherung vor Absturz – äöü'));
 console.log('PASS IndexedDB abort and retry, Chromium process crash, latest committed Notes draft and separate recovery copy');
}finally{
 await context?.close().catch(()=>{});
 await rm(profile,{recursive:true,force:true,maxRetries:3});
}
