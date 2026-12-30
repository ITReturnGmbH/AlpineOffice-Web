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
 await body().fill('Sicherung vor Absturz – äöü');
 await saved();
 await click('Datei');await click('Sicherungsstand');
 await page.getByText('Sicherungsstand lokal gespeichert.',{exact:true}).waitFor();
 await body().fill('Letzte gespeicherte Änderung');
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
 assert.deepEqual((await texts()).find(d=>d.id===original[0].id),original[0]);
 await click('Datei');await click('Wiederherstellung');
 await page.locator('#modal').getByText(/Als Kopie öffnen/).first().click();
 await page.getByText('Wiederherstellung als separate Kopie geöffnet.',{exact:true}).waitFor();
 assert.equal(await body().inputValue(),'Sicherung vor Absturz – äöü');
 const after=await texts();
 assert.deepEqual(after.find(d=>d.id===original[0].id),original[0]);
 assert.ok(after.some(d=>d.id!==original[0].id&&d.text==='Sicherung vor Absturz – äöü'));
 console.log('PASS Chromium process crash, latest committed Notes draft and separate recovery copy');
}finally{
 await context?.close().catch(()=>{});
 await rm(profile,{recursive:true,force:true,maxRetries:3});
}
