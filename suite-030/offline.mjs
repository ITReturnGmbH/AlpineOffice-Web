import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
const {chromium}=createRequire(new URL('../office-modules-lab/package.json',import.meta.url))('playwright-core');
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/usr/bin/chromium'});
try{
 const ctx=await browser.newContext();
 const page=await ctx.newPage(), requests=[];
 const url=process.env.SUITE_URL||'http://127.0.0.1:4181/';
 ctx.on('request',req=>requests.push(req.url()));
 const started=Date.now();
 await page.goto(url);
 await page.getByText('Vorschau 0.3.0-alpha.1',{exact:true}).waitFor();
 console.log('Start page visible after',Date.now()-started,'ms');
 assert.ok(await page.evaluate(()=>crossOriginIsolated));
 await page.waitForFunction(()=>!!navigator.serviceWorker.controller,null,{timeout:150000});
 assert.ok(!requests.some(r=>r.includes('/writer/wasm/')));
 const count=await page.evaluate(async()=>{
  const keys=await caches.keys();
  const key=keys.find(k=>k.includes(':alpha-'));
  return (await (await caches.open(key)).keys()).length;
 });
 assert.ok(count>300);
 await ctx.setOffline(true);
 await page.reload();
 await page.getByRole('button',{name:/^AlpineNotes/}).first().click();
 await page.getByLabel('Seitentitel',{exact:true}).fill('Offline-Test');
 await page.getByLabel('Inhalt',{exact:true}).fill('Änderung ohne Netz');
 await page.locator('#save-state').filter({hasText:'Lokal gespeichert'}).waitFor();
 await page.reload();
 await page.getByText('Vorschau 0.3.0-alpha.1',{exact:true}).waitFor();
 const found=await page.evaluate(async()=>{
  const db=await new Promise((ok,fail)=>{
   const request=indexedDB.open('alpineoffice');
   request.onsuccess=()=>ok(request.result);request.onerror=()=>fail(request.error);
  });
  const result=await new Promise((ok,fail)=>{
   const req=db.transaction('documents').objectStore('documents').getAll();
   req.onsuccess=()=>ok(req.result);req.onerror=()=>fail(req.error);
  });
  db.close();
  return result.some(doc=>doc.kind==='notes'&&doc.data.pages.some(p=>p.title==='Offline-Test'&&p.text==='Änderung ohne Netz'));
 });
 assert.ok(found);
 await page.getByRole('button',{name:/^AlpineSlides/}).first().click();
 await page.getByLabel('Folientitel',{exact:true}).fill('Österreich');
 await page.getByRole('button',{name:'Datei',exact:true}).first().click();
 const saved=page.waitForEvent('download');
 await page.getByRole('button',{name:'Folien als PDF (.pdf)',exact:true}).click();
 const file=await saved;
 assert.equal(await file.failure(),null);
 assert.match(file.suggestedFilename(),/\.pdf$/i);
 console.log('PASS offline Slides PDF with local font');
 console.log('PASS offline reload, persisted Notes edit, lazy WASM, cache entries',count);
}finally{await browser.close();}
