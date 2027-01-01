// Exercise the shared save dialog in a disposable browser profile. Replace
// the OS picker with real file handles from the origin-private file system.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
const {chromium}=createRequire(new URL('../office-modules-lab/package.json',import.meta.url))('playwright-core');
const url=new URL(process.env.SUITE_URL||'http://127.0.0.1:4181/');
assert.ok(['localhost','127.0.0.1','[::1]'].includes(url.hostname));
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/usr/bin/chromium'});
try{
 const page=await browser.newPage({serviceWorkers:'block',acceptDownloads:true});
 const errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 const dialog=page.locator('#modal');
 const submit=dialog.getByRole('button',{name:'Speichern',exact:true});
 const ready=()=>page.locator('#save-state').filter({hasText:'Lokal gespeichert'}).waitFor();
 for(const module of ['Writer','Calc','Slides','Notes','Draw','PDF']){
  const kind=module.toLowerCase(),name='Test.a'+kind;
  await page.goto(url.href);
  await page.getByRole('button',{name:new RegExp('^Alpine'+module)}).first().click();
  await page.locator('.toolbar').waitFor();
  await ready();
  await page.evaluate(async name=>{
   const root=await navigator.storage.getDirectory();
   const original=await root.getFileHandle('Test.docx',{create:true});
   const stream=await original.createWritable();
   await stream.write('Unverändert');
   await stream.close();
   const target=await root.getFileHandle(name,{create:true});
   window.showSaveFilePicker=async()=>original;
   window.pickTarget=()=>{window.showSaveFilePicker=async()=>target;};
   window.contents=async handle=>(await (handle==='original'?original:target).getFile()).text();
  },name);
  await page.keyboard.press('Control+Shift+s');
  await submit.click();
  await dialog.getByRole('alert').filter({hasText:'Zieldatei wurde nicht geändert'}).waitFor();
  assert.equal(await page.evaluate(()=>window.contents('original')),'Unverändert');
  await page.evaluate(()=>window.pickTarget());
  await submit.click();
  await dialog.waitFor({state:'hidden'});
  const read=async()=>JSON.parse(await page.evaluate(()=>window.contents()));
  const saved=await read();
  assert.equal(saved.format,'alpine-document');
  assert.equal(saved.document.kind,kind);
  if(module==='Writer'){
   await page.locator('article.paper[contenteditable]').first().click();
   await page.keyboard.insertText('Österreich – 峰');
   await ready();
   // Wait for a fresh acknowledgement after stream.close(). Reading an
   // OPFS File snapshot during the atomic swap can throw NotReadableError.
   const savedNotice=page.locator('#notice').filter({hasText:'„'+name+'“ wurde als Datei gespeichert.'});
   await savedNotice.waitFor({state:'hidden'});
   await page.keyboard.press('Control+s');
   await savedNotice.waitFor();
   assert.ok((await read()).document.data.html.includes('Österreich – 峰'));
  }
  const expected=await read();
  await page.evaluate(()=>{window.showSaveFilePicker=undefined;});
  await page.keyboard.press('Control+Shift+s');
  const pending=page.waitForEvent('download');
  await submit.click();
  const copy=await pending;
  assert.ok(copy.suggestedFilename().endsWith('.a'+kind));
  assert.deepEqual(JSON.parse(await readFile(await copy.path(),'utf8')),expected);
  assert.deepEqual(errors,[]);
  console.log('PASS',module,'wrong extension refused, native stream matches download');
 }
}finally{await browser.close();}
