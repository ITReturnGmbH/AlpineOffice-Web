// Test links across reloads using actual OPFS handles and a separate writer.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const {chromium}=createRequire(new URL('../office-modules-lab/package.json',import.meta.url))('playwright-core');
const url=new URL(process.env.SUITE_URL||'http://127.0.0.1:4181/');
assert.ok(['localhost','127.0.0.1','[::1]'].includes(url.hostname));
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/usr/bin/chromium'});
try{
 const page=await browser.newPage({serviceWorkers:'block'});
 const errors=[];
 page.on('pageerror',err=>errors.push(err.message));
 await page.addInitScript(()=>{
  window.target='Original.awriter';
  window.openTarget=async name=>(await navigator.storage.getDirectory()).getFileHandle(name,{create:true});
  window.showSaveFilePicker=()=>window.openTarget(window.target);
 });
 await page.goto(url.href);
 const editor=page.locator('article.paper[contenteditable]').first();
 const dialog=page.locator('#modal');
 const submit=dialog.getByRole('button',{name:'Speichern',exact:true});
 const notice=hasText=>page.locator('#notice').filter({hasText}).waitFor();
 const read=name=>page.evaluate(async name=>(await (await window.openTarget(name)).getFile()).text(),name);
 const append=async text=>{
  await editor.click();
  await page.keyboard.press('Control+End');
  await page.keyboard.insertText(text);
  await page.locator('#save-state').filter({hasText:'Lokal gespeichert'}).waitFor();
 };
 const reload=async()=>{
  await page.reload();
  await page.locator('.file-open').first().click();
  await editor.waitFor();
 };
 await page.getByRole('button',{name:/^AlpineWriter/}).first().click();
 await append('Wien');
 await page.keyboard.press('Control+Shift+s');
 await submit.click();
 await dialog.waitFor({state:'hidden'});
 await reload();
 await append(' Tirol');
 await page.keyboard.press('Control+s');
 await notice('wurde als Datei gespeichert');
 const original=await read('Original.awriter');
 assert.match(JSON.parse(original).document.data.html,/Wien Tirol/);
 await reload();
 const other=original.replace('Wien Tirol','Graz Tirol');
 assert.notEqual(other,original);
 assert.equal(Buffer.byteLength(original),Buffer.byteLength(other));
 await page.evaluate(async data=>{
  const stream=await (await window.openTarget('Original.awriter')).createWritable();
  await stream.write(data);
  await stream.close();
 },other);
 await append(' Süd');
 await page.keyboard.press('Control+s');
 await notice('verknüpfte Datei wurde geändert');
 assert.equal(await read('Original.awriter'),other);
 await page.keyboard.press('Control+Shift+s');
 await submit.click();
 await dialog.getByRole('alert').filter({hasText:'verknüpfte Datei wurde geändert'}).waitFor();
 await page.evaluate(()=>{window.target='Kopie.awriter';});
 await submit.click();
 await dialog.waitFor({state:'hidden'});
 assert.equal(await read('Original.awriter'),other);
 assert.match(JSON.parse(await read('Kopie.awriter')).document.data.html,/Wien Tirol Süd/);
 await reload();
 await append(' Ost');
 await page.keyboard.press('Control+s');
 await notice('wurde als Datei gespeichert');
 assert.equal(await read('Original.awriter'),other);
 assert.match(JSON.parse(await read('Kopie.awriter')).document.data.html,/Wien Tirol Süd Ost/);
 // Earlier builds persisted a handle but no file revision. Never infer the
 // saved revision from the current file, which may have changed meanwhile.
 const copy=await read('Kopie.awriter');
 await page.evaluate(async id=>{
  const db=await new Promise((ok,fail)=>{
   const open=indexedDB.open('alpineoffice');
   open.onsuccess=()=>ok(open.result);
   open.onerror=()=>fail(open.error);
  });
  try{
   const handle=await window.openTarget('Kopie.awriter');
   await new Promise((ok,fail)=>{
    const tx=db.transaction('settings','readwrite');
    tx.oncomplete=ok;
    tx.onabort=()=>fail(tx.error);
    tx.objectStore('settings').put({fileDocumentId:id,handle},'document-file:'+id);
   });
  }finally{db.close();}
 },JSON.parse(copy).document.id);
 await reload();
 await append(' West');
 await page.keyboard.press('Control+s');
 await submit.waitFor();
 await page.keyboard.press('Escape');
 assert.equal(await read('Kopie.awriter'),copy);
 console.log('PASS legacy link requires choosing a target again');

 // Simulate the launchQueue delivery with the existing OPFS file. A file
 // arriving this way must be compared with the bytes read at launch.
 await page.addInitScript(()=>{
  Object.defineProperty(window,'launchQueue',{value:{setConsumer(callback){window.deliver=callback;}}});
 });
 await page.reload();
 await page.waitForFunction(()=>typeof window.deliver==='function');
 await page.evaluate(async()=>window.deliver({files:[await window.openTarget('Original.awriter')]}));
 await editor.waitFor();
 assert.equal(await editor.innerText(),'Graz Tirol');
 await page.evaluate(async data=>{
  const stream=await (await window.openTarget('Original.awriter')).createWritable();
  await stream.write(data);
  await stream.close();
 },original);
 await append(' Nord');
 await page.keyboard.press('Control+s');
 await notice('verknüpfte Datei wurde geändert');
 assert.equal(await read('Original.awriter'),original);
 assert.equal(await editor.innerText(),'Graz Tirol Nord');
 console.log('PASS file opened via launch queue protected against later changes');
 assert.deepEqual(errors,[]);
 console.log('PASS equal-length outside edit preserved, same target refused, new target persisted across reload');
}finally{await browser.close();}
