import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const {chromium}=createRequire(new URL('../office-modules-lab/package.json',import.meta.url))('playwright-core');
const root=process.env.SUITE_URL||'http://127.0.0.1:4181/';
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/usr/bin/chromium'});
try{
 const ctx=await browser.newContext({serviceWorkers:'block',acceptDownloads:true});
 const source=await ctx.newPage(),page=await ctx.newPage();
 const click=name=>page.getByRole('button',{name,exact:true}).first().click();
 await page.goto(root);
 await click('Einstellungen');
 await page.getByRole('button',{name:'Sicherung exportieren'}).waitFor();
 // Populate another tab after the exporter's in-memory list was loaded.
 for(const name of ['Writer','Calc','Slides','PDF','Draw','Notes']){
  await source.goto(root);
  await source.getByRole('button',{name:new RegExp('^Alpine'+name)}).first().click();
  await source.locator('.toolbar').waitFor();
  if(name==='Notes'){
   await source.getByLabel('Inhalt',{exact:true}).fill('März · Österreich');
   await source.locator('#save-state').filter({hasText:'Lokal gespeichert'}).waitFor();
  }
 }
 await source.close();
 const records=()=>page.evaluate(async()=>{
  const db=await new Promise((ok,fail)=>{
   const open=indexedDB.open('alpineoffice');
   open.onsuccess=()=>ok(open.result);open.onerror=()=>fail(open.error);
  });
  const result=await new Promise((ok,fail)=>{
   const read=db.transaction('documents').objectStore('documents').getAll();
   read.onsuccess=()=>ok(read.result);read.onerror=()=>fail(read.error);
  });
  db.close();return result;
 });
 const before=await records();
 assert.equal(before.length,6);
 await click('Sicherung exportieren');
 await page.locator('#modal').getByText(/unverschlüsselte JSON-Datei/).waitFor();
 await click('Abbrechen');
 await click('Sicherung exportieren');
 const pending=page.waitForEvent('download');
 await click('Bestätigen');
 const file=await pending;
 const raw=await readFile(await file.path());
 const data=JSON.parse(raw);
 assert.deepEqual(data.documents,before);
 const hash=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
 assert.deepEqual(data.integrity,{algorithm:'SHA-256',digest:hash(['alpine-backup',1,before.map(hash)])});
 console.log('PASS six committed documents from another tab, SHA-256 verified independently');
 async function restore(buffer){
  const picker=page.waitForEvent('filechooser');
  await click('Sicherung wiederherstellen');
  await (await picker).setFiles({name:'Probe.json',mimeType:'application/json',buffer});
 }
 const corrupt=structuredClone(data);
 corrupt.documents[0].title+='!';
 await restore(Buffer.from(JSON.stringify(corrupt)));
 await page.getByText(/Sicherung ist beschädigt/).waitFor();
 assert.deepEqual(await records(),before);
 await restore(Buffer.from(JSON.stringify({version:1,format:data.format,documents:before})));
 await page.locator('#modal').getByText(/ohne Prüfsumme/).waitFor();
 await click('Abbrechen');
 assert.deepEqual(await records(),before);
 const malformed=structuredClone(before);
 malformed.at(-1).data=null;
 await restore(Buffer.from(JSON.stringify({version:1,format:data.format,documents:malformed})));
 await page.getByText(/ungültige Dokumentdaten/).waitFor();
 assert.deepEqual(await records(),before);
 // A synchronous throw does not automatically roll back queued IndexedDB requests.
 for(const mode of ['throw','duplicate']){
  await page.evaluate(({mode,id})=>{
   const original=IDBObjectStore.prototype.add;
   let count=0;
   IDBObjectStore.prototype.add=function(value,...keys){
    if(this.name==='documents'&&++count===4){
     IDBObjectStore.prototype.add=original;
     if(mode==='throw')throw new DOMException('Speicherprobe','QuotaExceededError');
     value={...value,id};
    }
    return original.call(this,value,...keys);
   };
  },{mode,id:before[0].id});
  await restore(raw);
  await page.locator('#modal').getByText(/Prüfsumme bestätigt/).waitFor();
  await click('Bestätigen');
  await page.getByText(mode==='throw'?/Speicherplatz reicht/:/Schlüsselkonflikt/).waitFor({timeout:4000});
  assert.deepEqual(await records(),before);
 }
 await restore(raw);
 await page.locator('#modal').getByText(/Prüfsumme bestätigt/).waitFor();
 await click('Bestätigen');
 await page.getByText(/6 Dokumente wiederhergestellt/).waitFor();
 const after=await records(),ids=new Set(before.map(doc=>doc.id));
 assert.deepEqual(after.filter(doc=>ids.has(doc.id)),before);
 const shape=docs=>docs.map(({kind,title,data,favorite})=>({kind,title,data,favorite})).sort((a,b)=>a.kind.localeCompare(b.kind));
 assert.deepEqual(shape(after.filter(doc=>!ids.has(doc.id))),shape(before));
 console.log('PASS corrupt backup refused, legacy warning, atomic rollback on sync and async failure, six independent copies on retry, originals unchanged');
}finally{await browser.close();}
