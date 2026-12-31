// Test the exact native JSON size boundary without a large image decoder.
// Use a synthetic, ignored data field so the rendered document stays small.
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
const {chromium}=createRequire(new URL('../office-modules-lab/package.json',import.meta.url))('playwright-core');
const url=new URL(process.env.SUITE_URL||'http://127.0.0.1:4181/');
assert.ok(['localhost','127.0.0.1','[::1]'].includes(url.hostname));
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/usr/bin/chromium'});
try{
 const page=await browser.newPage({serviceWorkers:'block'});
 const errors=[],downloads=[];
 page.setDefaultTimeout(90000);
 page.on('pageerror',err=>errors.push(err.message));
 page.on('download',file=>downloads.push(file.suggestedFilename()));
 await page.goto(url.href);
 async function open(bytes){
  const next=page.waitForEvent('filechooser');
  await page.getByRole('button',{name:/Öffnen/}).first().click();
  const chooser=await next;
  const size=await chooser.element().evaluate((input,bytes)=>{
   const data={html:'<p>Alpen</p>',padding:''};
   const project={format:'alpine-document',version:1,document:{title:'Grenze',kind:'writer',data}};
   data.padding='x'.repeat(bytes-JSON.stringify(project).length);
   const file=new File([JSON.stringify(project)],'Grenze.AWRITER');
   const files=new DataTransfer();
   files.items.add(file);
   input.files=files.files;
   input.dispatchEvent(new Event('change',{bubbles:true}));
   return file.size;
  },bytes);
  assert.equal(size,bytes);
 }
 const limit=85*1024*1024;
 // Use a real writable stream in a temporary origin-private file system.
 // Only replace the system picker, which cannot run unattended.
 await page.evaluate(async()=>{
  const root=await navigator.storage.getDirectory();
  const target=await root.getFileHandle('Test.awriter',{create:true});
  window.opens=0;
  window.picks=0;
  window.showSaveFilePicker=async()=>{window.picks++;return target;};
  const create=target.createWritable.bind(target);
  target.createWritable=(...args)=>{window.opens++;return create(...args);};
  window.fileState=async()=>{
   const file=await target.getFile();
   return [window.picks,window.opens,file.size,file.lastModified];
  };
 });
 await open(limit-65536);
 const paper=page.locator('article.paper[contenteditable]').first();
 assert.equal(await paper.innerText(),'Alpen');
 const submit=page.locator('#modal').getByRole('button',{name:'Speichern',exact:true});
 await page.keyboard.press('Control+Shift+s');
 await submit.click();
 await page.locator('#notice').filter({hasText:'wurde als Datei gespeichert'}).waitFor();
 const previous=await page.evaluate(()=>window.fileState());
 assert.deepEqual(previous.slice(0,2),[1,1]);
 assert.ok(previous[2]>limit-70000&&previous[2]<limit);
 await paper.click();
 await page.keyboard.press('Control+End');
 const suffix='ü'.repeat(40000);
 await page.keyboard.insertText(suffix);
 await page.locator('#save-state').filter({hasText:'Lokal gespeichert'}).waitFor();
 await page.keyboard.press('Control+s');
 await page.locator('#notice').filter({hasText:'Das Projekt überschreitet 85 MiB'}).waitFor();
 await page.keyboard.press('Control+Shift+s');
 await submit.click();
 await page.locator('#modal [role=alert]').filter({hasText:'Das Projekt überschreitet 85 MiB'}).waitFor();
 assert.deepEqual(await page.evaluate(()=>window.fileState()),previous);
 assert.ok((await paper.innerText())==='Alpen'+suffix);
 console.log('PASS oversized UTF-8 snapshot blocked before second picker and before reopening writable stream');
 await page.reload();
 await page.locator('.file-open').first().waitFor();
 await open(limit+1);
 await page.getByText('Projektdatei überschreitet 85 MiB.',{exact:true}).waitFor();
 assert.equal(await page.locator('.file-open').count(),1);
 await open(limit);
 const editor=page.locator('article.paper[contenteditable]').first();
 assert.equal(await editor.innerText(),'Alpen');
 await page.evaluate(()=>{
  const put=IDBObjectStore.prototype.put;
  IDBObjectStore.prototype.put=function(...args){
   if(this.name==='documents')throw new DOMException('Test quota','QuotaExceededError');
   return put.apply(this,args);
  };
 });
 await editor.click();
 await page.keyboard.press('Control+End');
 await page.keyboard.insertText(' – Österreich');
 const prompt=page.waitForEvent('dialog');
 const press=page.getByRole('button',{name:/^Projektkopie herunterladen/}).click();
 const dialog=await prompt;
 const message=dialog.message();
 await dialog.dismiss();
 await press;
 assert.match(message,/größer als 85 MiB/);
 assert.equal(await editor.innerText(),'Alpen – Österreich');
 assert.equal(await page.getByRole('button',{name:'Erneut speichern'}).isVisible(),true);
 assert.deepEqual(downloads,[]);
 assert.deepEqual(errors,[]);
 console.log('PASS 85 MiB accepted, next byte rejected, oversized rescue cancelled without losing draft');
}finally{await browser.close();}
