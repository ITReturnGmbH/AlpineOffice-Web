// Chromium enforces the limit for this disposable context. Observe real
// transaction errors, without injecting an exception or aborting a transaction.
import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const {chromium}=createRequire(new URL('../office-modules-lab/package.json',import.meta.url))('playwright-core');
const url=new URL(process.env.SUITE_URL||'http://127.0.0.1:4181/');
assert.ok(['localhost','127.0.0.1','[::1]'].includes(url.hostname));
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/usr/bin/chromium'});
try{
 const ctx=await browser.newContext({serviceWorkers:'block'});
 const page=await ctx.newPage();
 page.setDefaultTimeout(45000);
 const errors=[];
 page.on('pageerror',err=>errors.push(err.message));
 const cdp=await ctx.newCDPSession(page);
 const origin=url.origin;
 const quota=quotaSize=>cdp.send('Storage.overrideQuotaForOrigin',{origin,quotaSize});
 const usage=()=>cdp.send('Storage.getUsageAndQuota',{origin});
 await quota(256*1024);
 await page.addInitScript(()=>{
  window.aborts=[];
  const open=IDBFactory.prototype.open;
  IDBFactory.prototype.open=function(...args){
   const req=open.apply(this,args);
   req.addEventListener('success',()=>{
    req.result.addEventListener('abort',event=>{
     if(event.target.objectStoreNames.contains('documents'))window.aborts.push(event.target.error?.name);
    });
   });
   return req;
  };
 });
 await page.goto(url.href);
 await page.getByRole('button',{name:/^AlpineWriter/}).first().click();
 const editor=p=>p.locator('article.paper[contenteditable]').first();
 const status=hasText=>page.locator('#save-state').filter({hasText}).waitFor();
 const saved=()=>status('Lokal gespeichert');
 const failed=()=>status('Speichern fehlgeschlagen – Zu wenig Browser-Speicher');
 const retry=page.getByRole('button',{name:'Erneut speichern',exact:true});
 const check=async text=>{
  const other=await ctx.newPage();
  await other.goto(url.href);
  await other.locator('.file-open').first().click();
  assert.ok((await editor(other).innerText())===text);
  await other.close();
  await page.bringToFront();
 };
 const original='Gesicherte Fassung';
 await editor(page).click();
 await page.keyboard.insertText(original);
 await saved();
 await check(original);
 // Keep the same limit throughout the edit.
 const info=await usage();
 console.log('Quota',info.quota,'usage',info.usage,'override',info.overrideActive);
 assert.ok(info.overrideActive&&info.usage<info.quota&&info.quota===256*1024);
 await editor(page).click();
 await page.keyboard.press('Control+End');
 const suffix=' – Änderung Österreich '+'Großer Entwurf '.repeat(24000)+'Ende';
 await page.keyboard.insertText(suffix);
 await failed();
 assert.deepEqual(await page.evaluate(()=>window.aborts),['QuotaExceededError']);
 await page.getByText(/Tab geöffnet lassen und die Projektkopie herunterladen/).waitFor();
 assert.ok((await editor(page).innerText())===original+suffix);
 const rescue=page.getByRole('button',{name:'Projektkopie herunterladen (unverschlüsselt)',exact:true});
 await page.setViewportSize({width:390,height:844});
 for(const control of [rescue,retry]){
  const box=await control.boundingBox();
  assert.ok(box&&box.x>=0&&box.x+box.width<=390&&box.y>=0&&box.y+box.height<=844,JSON.stringify(box));
 }
 const download=page.waitForEvent('download');
 await rescue.click();
 const copy=await download;
 assert.match(copy.suggestedFilename(),/^Notkopie .*\.awriter$/);
 await failed();
 await check(original);
 // Open the file in another profile with no access to the original database.
 const clean=await browser.newPage({serviceWorkers:'block'});
 await clean.goto(url.href);
 const chooser=clean.waitForEvent('filechooser');
 await clean.getByRole('button',{name:/Öffnen/}).first().click();
 await (await chooser).setFiles({name:copy.suggestedFilename(),mimeType:'application/octet-stream',
  buffer:await readFile(await copy.path())});
 assert.ok((await editor(clean).innerText())===original+suffix);
 await clean.close();
 await quota(undefined);
 assert.equal((await usage()).overrideActive,false);
 await retry.click();
 await saved();
 assert.equal(await rescue.isVisible(),false);
 await check(original+suffix);
 assert.deepEqual(errors,[]);
 console.log('PASS Writer old project readable over quota, project copy reopened in clean profile, retry committed');
 // Restore a real, checksummed backup to another profile with limited space.
 const click=(tab,name)=>tab.getByRole('button',{name,exact:true}).first().click();
 const source=await ctx.newPage();
 await source.goto(url.href);
 await click(source,'Einstellungen');
 await click(source,'Sicherung exportieren');
 const pending=source.waitForEvent('download');
 await click(source,'Bestätigen');
 const buffer=await readFile(await (await pending).path());
 assert.ok(buffer.length>256*1024);
 const dest=await browser.newPage({serviceWorkers:'block'});
 dest.on('pageerror',err=>errors.push(err.message));
 const limited=await dest.context().newCDPSession(dest);
 await limited.send('Storage.overrideQuotaForOrigin',{origin,quotaSize:256*1024});
 await dest.goto(url.href);
 await dest.getByRole('button',{name:/^AlpineWriter/}).first().click();
 await editor(dest).click();
 await dest.keyboard.insertText('Original im Zielprofil');
 await dest.locator('#save-state').filter({hasText:'Lokal gespeichert'}).waitFor();
 const records=()=>dest.evaluate(async()=>{
  const db=await new Promise((ok,fail)=>{
   const open=indexedDB.open('alpineoffice');
   open.onsuccess=()=>ok(open.result);open.onerror=()=>fail(open.error);
  });
  try{
   return await new Promise((ok,fail)=>{
    const read=db.transaction('documents').objectStore('documents').getAll();
    read.onsuccess=()=>ok(read.result);read.onerror=()=>fail(read.error);
   });
  }finally{db.close();}
 });
 const before=await records();
 assert.equal(before.length,1);
 async function restore(){
  await dest.goto(url.href);
  await click(dest,'Einstellungen');
  const picker=dest.waitForEvent('filechooser');
  await click(dest,'Sicherung wiederherstellen');
  await (await picker).setFiles({name:'Writer.json',mimeType:'application/json',buffer});
  await dest.locator('#modal').getByText(/Prüfsumme bestätigt/).waitFor();
  await click(dest,'Bestätigen');
 }
 await restore();
 await dest.getByText(/Speicherplatz reicht nicht aus/).waitFor({timeout:8000});
 assert.deepEqual(await records(),before);
 await limited.send('Storage.overrideQuotaForOrigin',{origin});
 await restore();
 await dest.getByText(/1 Dokumente? wiederhergestellt/).waitFor({timeout:8000});
 await dest.reload();
 const after=await records();
 assert.equal(after.length,2);
 assert.deepEqual(after.find(d=>d.id===before[0].id),before[0]);
 assert.ok(after.find(d=>d.id!==before[0].id).data.html===JSON.parse(buffer).documents[0].data.html);
 assert.deepEqual(errors,[]);
 console.log('PASS real quota during backup restore, original unchanged, full copy after retry and reload');
}finally{await browser.close();}
