import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import {copyFile,readFile,stat,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
const {chromium}=createRequire(new URL('../office-modules-lab/package.json',import.meta.url))('playwright-core');
const root=process.argv[2];
const url=new URL(process.env.SUITE_URL||'http://127.0.0.1:4181/');
assert.ok(['localhost','127.0.0.1','[::1]'].includes(url.hostname));
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/usr/bin/chromium'});
try{
 let page=await browser.newPage({serviceWorkers:'block',acceptDownloads:true});
 const errors=[];
 page.on('pageerror',err=>errors.push(err.message));
 page.on('dialog',async dialog=>{console.log(dialog.message());errors.push(dialog.message());await dialog.accept();});
 page.setDefaultTimeout(90000);
 const lab=process.argv.includes('--lab'),interrupt=process.argv.includes('--interrupt');
 const warnsOnLeave=()=>page.evaluate(()=>!window.dispatchEvent(new Event('beforeunload',{cancelable:true})));
 // Abort after request success, before commit. Compare the stored project
 // or lab working bytes without moving the document through Playwright.
 const snapshot=()=>page.evaluate(async lab=>{
  const request=req=>new Promise((resolve,reject)=>{
   req.onsuccess=()=>resolve(req.result);
   req.onerror=()=>reject(req.error);
  });
  const db=await request(indexedDB.open(lab?'alpineoffice-writer-lab':'alpineoffice'));
  try{
   const name=lab?'drafts':'documents';
   const store=db.transaction(name).objectStore(name);
   const record=lab?await request(store.get('autosave')):await request(store.getAll());
   if(lab?!record?.bytes?.length:record.length!==1)throw Error('Missing initial save');
   const data=lab?record.bytes:new TextEncoder().encode(JSON.stringify(record));
   return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',data)));
  }finally{db.close();}
 },lab);
 async function interruptNext(){
  const initial=await snapshot();
  await page.evaluate(lab=>{
   const put=IDBObjectStore.prototype.put;
   IDBObjectStore.prototype.put=function(...args){
    const req=put.apply(this,args);
    if(lab?this.name==='drafts'&&args[1]==='autosave':this.name==='documents'){
     IDBObjectStore.prototype.put=put;
     req.addEventListener('success',()=>{this.transaction.abort();window.didAbort=true;});
    }
    return req;
   };
  },lab);
  return initial;
 }
 async function retry(initial,selector){
  const button=page.locator(selector);
  await button.waitFor();
  assert.equal(await page.evaluate(()=>window.didAbort),true);
  assert.equal(await warnsOnLeave(),true);
  assert.deepEqual(await snapshot(),initial);
  await button.click();
  await button.waitFor({state:'hidden'});
 }
 if(lab){
  const start=Date.now();
  await page.goto(process.env.SUITE_URL?new URL('writer/index.html',url).href:'http://127.0.0.1:4173/');
  async function until(token){
   await page.waitForFunction(t=>{
    const msg=document.querySelector('#status').textContent;
    return msg.includes(t)||msg.startsWith('Fehler:');
   },token,{timeout:200000});
   const msg=await page.locator('#status').innerText();
   assert.ok(msg.includes(token),msg);
   console.log(token,Date.now()-start,'ms');
  }
  await page.locator('#init').click();
  await until('bereit.');
  await page.locator('#file').setInputFiles(join(root,'media.docx'));
  await until('Dokument geöffnet.');
  let initial;
  if(interrupt){
   await page.locator('#autosave-toggle').check();
   await until('Automatische Sicherung eingeschaltet.');
   initial=await interruptNext();
  }
  await page.locator('#find').fill('Schluss');
  await page.locator('#replacement').fill('Schluss – geprüft');
  await page.locator('#replace').click();
  if(interrupt){
   await until('Automatische Sicherung fehlgeschlagen');
   await retry(initial,'#autosave-retry');
   await until('Automatische Sicherung aktualisiert.');
   assert.equal(await warnsOnLeave(),false);
   assert.notDeepEqual(await snapshot(),initial);
   await page.reload();
   await page.locator('#init').click();
   await until('bereit.');
   await page.locator('#autosave-restore').click();
   await until('Automatische Sicherung geöffnet.');
   const download=async selector=>{
    const pending=page.waitForEvent('download');
    await page.locator(selector).click();
    return (await pending).path();
   };
   const portable=await download('#backup-download');
   const damaged=await readFile(portable);
   damaged[damaged.length-1]^=1;
   await writeFile(join(root,'broken.alpinebackup'),damaged);
   // Keep the original open when testing a damaged backup of the edited file.
   await page.locator('#reset').click();
   await until('Original wiederhergestellt.');
   await page.locator('#backup-import').setInputFiles(join(root,'broken.alpinebackup'));
   await until('Prüfsumme stimmt nicht');
   const unchanged=await readFile(await download('[data-format="docx"]'));
   assert.ok(unchanged.equals(await readFile(join(root,'media.docx'))));
   await copyFile(portable,join(root,'valid.alpinebackup'));
   await page.locator('#backup-import').setInputFiles(join(root,'valid.alpinebackup'));
   await until('Portable Sicherung geöffnet.');
   console.log('PASS rejected damaged backup, original intact, restored',damaged.length,'bytes');
  }else await until('Textänderung in Kopie verifiziert');
  for(const name of ['DOCX','ODT']){
   const download=page.waitForEvent('download');
   await page.getByRole('button',{name,exact:true}).click();
   await (await download).saveAs(join(root,'copy.'+name.toLowerCase()));
  }
  assert.deepEqual(errors,[]);
  console.log('Engine loaded, edited and exported in',Date.now()-start,'ms total');
 }else{
  const click=name=>page.getByRole('button',{name,exact:typeof name==='string'}).first().click();
  await page.goto(url.href);
  const chooser=page.waitForEvent('filechooser');
  await click(/Öffnen/);
  const start=Date.now();
  await (await chooser).setFiles(join(root,'media.docx'));
  const rescue=process.argv.includes('--rescue');
  let paper=page.locator('article.paper[contenteditable]').first();
  async function verify(){
   await paper.waitFor();
   assert.deepEqual(errors,[]);
   assert.equal(await paper.locator('img').count(),6);
   assert.deepEqual(await paper.locator('img').evaluateAll(async images=>Promise.all(images.map(async image=>{
    await image.decode();
    return image.naturalWidth;
   }))),Array(6).fill(rescue?1100:1024));
   assert.deepEqual((await paper.innerText()).match(/Motiv \d/g),Array.from({length:6},(_,i)=>'Motiv '+(i+1)));
  }
  await verify();
  console.log('Opened in',Date.now()-start,'ms');
  const saved=()=>page.locator('#save-state').filter({hasText:'Lokal gespeichert'}).waitFor();
  let initial;
  if(interrupt){
   await saved();
   initial=await interruptNext();
  }
  if(rescue){
   await saved();
   await page.evaluate(()=>{
    const put=IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put=function(...args){
     if(this.name==='documents')throw new DOMException('Test quota','QuotaExceededError');
     return put.apply(this,args);
    };
   });
  }
  await paper.click();
  await page.keyboard.press('Control+End');
  await page.keyboard.insertText(' – geprüft');
  if(interrupt){
   await page.locator('#save-state').filter({hasText:'Speichern fehlgeschlagen'}).waitFor();
   assert.match((await paper.innerText()).trim(),/Schluss – geprüft$/);
   await retry(initial,'#retry-save');
  }
  if(rescue){
   const download=page.waitForEvent('download');
   await click(/^Projektkopie herunterladen/);
   const file=await download;
   assert.match(file.suggestedFilename(),/\.awriter$/);
   const path=join(root,'rescue.awriter');
   await file.saveAs(path);
   const size=(await stat(path)).size;
   console.log('Rescue project bytes',size);
   assert.ok(size>25*1024*1024);
   assert.equal(await warnsOnLeave(),true);
   await page.close();
   page=await browser.newPage({serviceWorkers:'block',acceptDownloads:true});
   page.setDefaultTimeout(90000);
   page.on('pageerror',err=>errors.push(err.message));
   await page.goto(url.href);
   const open=page.waitForEvent('filechooser');
   await click(/Öffnen/);
   await (await open).setFiles(path);
   paper=page.locator('article.paper[contenteditable]').first();
   await page.waitForFunction(()=>document.querySelector('article.paper[contenteditable]')||
    document.querySelector('#notice')?.textContent.includes('überschreitet'));
   assert.ok(await paper.count(),await page.locator('#notice').innerText());
  }else{
   await saved();
   if(interrupt){
    assert.equal(await warnsOnLeave(),false);
    assert.notDeepEqual(await snapshot(),initial);
   }
   await page.reload();
   await page.locator('.file-open').first().click();
  }
  await verify();
  assert.match((await paper.innerText()).trim(),/Schluss – geprüft$/);
  await click('Datei');
  for(const [name,ext] of [[/^Word-Datei/,'docx'],[/^LibreOffice-Datei/,'odt']]){
   const download=page.waitForEvent('download');
   await click(name);
   await (await download).saveAs(join(root,'copy.'+ext));
  }
  assert.deepEqual(errors,[]);
  console.log('Saved, reopened and exported in',Date.now()-start,'ms total');
 }
}finally{await browser.close();}
