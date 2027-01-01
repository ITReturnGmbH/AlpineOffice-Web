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
 async function texts(kind='notes'){
  return page.evaluate(async kind=>{
   const db=await new Promise((ok,fail)=>{
    const req=indexedDB.open('alpineoffice');
    req.onsuccess=()=>ok(req.result);req.onerror=()=>fail(req.error);
   });
   try{
    const docs=await new Promise((ok,fail)=>{
     const req=db.transaction('documents').objectStore('documents').getAll();
     req.onsuccess=()=>ok(req.result);req.onerror=()=>fail(req.error);
    });
    return docs.filter(d=>d.kind===kind).map(d=>({id:d.id,text:kind==='slides'?d.data.pages[0].title:kind==='calc'?d.data.sheets[0].cells.B3:kind==='writer'?d.data.html:d.data.pages[0].text}));
   }finally{db.close();}
  },kind);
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
 async function restartAfterCrash(session){
  const closed=context.waitForEvent('close',{timeout:20000});
  const stopped=session.send('Browser.crash').catch(()=>{});
  await closed;await stopped;
  context=await launch();
  page=await context.newPage();
 }
 await restartAfterCrash(await context.newCDPSession(page));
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

 // Preserve a deliberate checkpoint independently of later live edits.
 await page.goto(root);await click(/^AlpineWriter/);
 const paper=()=>page.locator('article.paper[contenteditable]').first();
 await paper().click();await page.keyboard.insertText('Wien');
 await saved();
 const [checkpoint]=await texts('writer');
 await click('Überprüfen');await click('Sicherungsstand');
 await page.getByText('Sicherungsstand lokal gespeichert.',{exact:true}).waitFor();
 await paper().click();await page.keyboard.press('Control+End');
 const writer=await context.newCDPSession(page);
 const compose=text=>writer.send('Input.imeSetComposition',{text,selectionStart:text.length,selectionEnd:text.length});
 const pending=()=>page.locator('#save-state').filter({hasText:'Zeicheneingabe noch nicht bestätigt'}).waitFor();
 await compose('ゆき');await pending();
 assert.equal(await paper().innerText(),'Wienゆき');
 assert.deepEqual(await texts('writer'),[checkpoint]);
 await writer.send('Input.insertText',{text:'雪'});await saved();
 const [committed]=await texts('writer');
 assert.ok(committed.text.includes('Wien雪'));
 await compose('仮');await pending();
 assert.deepEqual(await texts('writer'),[committed]);
 await restartAfterCrash(writer);
 await page.goto(root);await page.locator('.file-open').first().click();
 await paper().waitFor();
 assert.equal(await paper().innerText(),'Wien雪');
 await click('Überprüfen');await click('Wiederherstellung');
 await page.locator('#modal').getByText(/Als Kopie öffnen/).first().click();
 await page.getByText('Wiederherstellung als separate Kopie geöffnet.',{exact:true}).waitFor();
 assert.equal(await paper().innerText(),'Wien');
 const copies=await texts('writer');
 assert.deepEqual(copies.find(doc=>doc.id===committed.id),committed);
 assert.ok(copies.some(doc=>doc.id!==committed.id&&doc.text===checkpoint.text));
 console.log('PASS Writer crash during composition preserves committed text and restores manual checkpoint separately');
 await page.goto(root);await click(/^AlpineCalc/);
 const cell=()=>page.getByLabel('B3',{exact:true}).first();
 const formula=()=>page.getByLabel('Formelleiste',{exact:true}).first();
 await cell().click();await page.keyboard.insertText('Wien');await saved();
 const calc=await context.newCDPSession(page);
 const candidate=text=>calc.send('Input.imeSetComposition',{text,selectionStart:text.length,selectionEnd:text.length});
 await candidate('ゆき');await pending();
 assert.equal(await formula().inputValue(),'Wien');
 assert.equal((await texts('calc'))[0].text,'Wien');
 await calc.send('Input.insertText',{text:'雪'});await saved();
 assert.equal(await formula().inputValue(),'Wien雪');
 await formula().focus();await page.keyboard.press('End');
 await candidate('あめ');await pending();
 await calc.send('Input.insertText',{text:'雨'});await saved();
 const confirmed=await texts('calc');
 assert.equal(confirmed[0].text,'Wien雪雨');
 await candidate('仮');await pending();
 assert.equal(await formula().inputValue(),'Wien雪雨仮');
 assert.deepEqual(await texts('calc'),confirmed);
 await restartAfterCrash(calc);
 await page.goto(root);await page.locator('.file-open').first().click();
 await cell().click();
 assert.equal(await cell().inputValue(),'Wien雪雨');
 assert.equal(await formula().inputValue(),'Wien雪雨');
 assert.deepEqual(await texts('calc'),confirmed);
 console.log('PASS Calc cell and formula bar retain confirmed input after crash during composition');
 await page.goto(root);await click(/^AlpineSlides/);
 const title=()=>page.getByLabel('Folientitel',{exact:true}).first();
 await title().fill('Wien');await title().press('End');await saved();
 const slides=await context.newCDPSession(page);
 const preview=text=>slides.send('Input.imeSetComposition',{text,selectionStart:text.length,selectionEnd:text.length});
 await preview('ゆき');await pending();
 assert.equal(await title().inputValue(),'Wienゆき');
 assert.equal((await texts('slides'))[0].text,'Wien');
 await slides.send('Input.insertText',{text:'雪'});await saved();
 const deck=await texts('slides');
 assert.equal(deck[0].text,'Wien雪');
 await preview('仮');await pending();
 await restartAfterCrash(slides);
 await page.goto(root);await page.locator('.file-open').first().click();
 assert.equal(await title().inputValue(),'Wien雪');
 assert.deepEqual(await texts('slides'),deck);
 console.log('PASS Slides crash retains confirmed title without provisional replacement');
}finally{
 await context?.close().catch(()=>{});
 await rm(profile,{recursive:true,force:true,maxRetries:3});
}
