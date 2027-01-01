import {readFile} from 'node:fs/promises';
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
  const cached=await (await caches.open(key)).keys();
  const cores=cached.filter(req=>req.url.includes('/pdf-tools/core/'));
  if(cores.length!==4||cores.some(req=>!req.url.endsWith('.wasm.js')))
   throw Error('Expected only the four embedded OCR engines');
  return cached.length;
 });
 assert.ok(count>300);
 await ctx.setOffline(true);
 const [zipLicense,sheetLicense,deckLicense]=await page.evaluate(()=>Promise.all(
  ['licenses/jszip-LICENSE.markdown','licenses/xlsx-LICENSE','assets/pdf-tools/pptxgenjs-license.txt'].map(async path=>{
   const response=await fetch('./'+path);
   if(!response.ok)throw Error('Missing '+path);
   return response.text();
  })
 ));
 assert.match(zipLicense,/Stuart Knightley/);
 assert.match(sheetLicense,/SheetJS LLC/);
 assert.match(deckLicense,/Brent Ely/);
 console.log('PASS offline JSZip, SheetJS and PptxGenJS licenses');
 const [signatureNotices,bsd,fontNotices]=await page.evaluate(()=>Promise.all(
  ['signature-notices.txt','ieee754-license.txt','fontkit-notices.txt'].map(async name=>{
   const response=await fetch('./assets/pdf-tools/'+name);
   if(!response.ok)throw Error('Missing '+name);
   return response.text();
  })
 ));
 for(const text of ['@pdf-lib/fontkit 1.1.1','Andrew Dillon','Devon Govett','Niklas von Hertzen',
                    'Copyright Joyent','2013 Google Inc.','END OF TERMS AND CONDITIONS','Jean-loup Gailly'])
  assert.ok(fontNotices.includes(text),text);
 console.log('PASS offline fontkit and bundled component notices');
 assert.match(bsd,/Fair Oaks Labs/);
 assert.ok(signatureNotices.includes(bsd));
 for(const text of ['Digital Bazaar','Jean-loup Gailly and Mark Adler','Copyright (c) Microsoft Corporation',
                    'sign-0191','sign-0197','verify-0192','verify-0197'])
  assert.ok(signatureNotices.includes(text),text);
 console.log('PASS offline signature worker notices and BSD text');
 const notice=await page.evaluate(async()=>{
  const response=await fetch('./assets/hyphenation-license.txt');
  if(!response.ok)throw Error('Missing hyphenation notices');
  return response.text();
 });
 for(const author of ['Yevhen Tiurin','Stephan Hennig','Gerard D.C. Kuiken'])
  assert.ok(notice.includes(author),author);
 console.log('PASS offline ISC and both pattern notices');
 await page.reload();
 await page.getByRole('button',{name:/^AlpineNotes/}).first().click();
 await page.getByLabel('Seitentitel',{exact:true}).fill('Offline-Test');
 await page.getByLabel('Inhalt',{exact:true}).fill('Änderung ohne Netz');
 const noteTool=title=>page.getByRole('button',{name:title,exact:true}).first().click();
 await noteTool('Format');await noteTool('Aufgabenliste');await noteTool('Markdown-Vorschau');
 await page.locator('.note-preview').getByRole('checkbox').check();
 await noteTool('Dialog schließen');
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
  return result.some(doc=>doc.kind==='notes'&&doc.data.pages.some(p=>p.title==='Offline-Test'&&p.text==='- [x] Änderung ohne Netz'));
 });
 assert.ok(found);
 await page.getByRole('button',{name:/^AlpineSlides/}).first().click();
 await page.getByLabel('Folientitel',{exact:true}).fill('Österreich');
 await page.getByRole('button',{name:'Textfelder',exact:true}).first().click();
 await page.getByLabel('Text im Feld',{exact:true}).fill('Grüße aus Wien');
 await page.getByLabel('Schriftschnitt',{exact:true}).selectOption('BoldItalic');
 await page.getByRole('button',{name:'Textfeld übernehmen',exact:true}).click();
 assert.ok(await page.evaluate(()=>document.fonts.check('italic bold 20px AlpineSlideSans')));
 await page.getByRole('button',{name:'Datei',exact:true}).first().click();
 const saved=page.waitForEvent('download');
 await page.getByRole('button',{name:'Folien als PDF (.pdf)',exact:true}).click();
 const file=await saved;
 assert.equal(await file.failure(),null);
 assert.match(file.suggestedFilename(),/\.pdf$/i);
 console.log('PASS offline Slides PDF with local font');
 for(const [name,file] of [['Writer','hyphenation-0164.js'],['PDF','alpinepdf-0212.js']]){
  const fresh=await ctx.newPage();
  const response=fresh.waitForResponse(r=>r.url().endsWith('/assets/'+file));
  await fresh.goto(url);
  await fresh.getByRole('button',{name:new RegExp('^Alpine'+name)}).first().click();
  await fresh.locator('.toolbar').waitFor();
  if(name==='Writer'){
   await fresh.getByRole('button',{name:'Layout',exact:true}).first().click();
   await fresh.getByRole('button',{name:/Silbentrennung/}).first().click();
   await fresh.getByRole('button',{name:'Automatisch (Dokumentsprache)',exact:true}).click();
  }
  const cachedModule=await response;
  assert.ok(cachedModule.fromServiceWorker());
  assert.ok((await cachedModule.body()).equals(await readFile(new URL("./dist/assets/"+file,import.meta.url))),file);
  await fresh.close();
 }
 console.log('PASS offline Writer and PDF via deferred cached modules');
 // Exercise the shipped Tesseract worker, language files and WASM while
 // offline. No OCR model has been loaded into the worker's own cache.
 const tools=new URL('assets/pdf-tools/',url).href;
 await page.addScriptTag({url:tools+'tesseract.min.js'});
 await page.evaluate(async url=>{
  const font=new FontFace('AlpineOCR',await (await fetch(url)).arrayBuffer());
  document.fonts.add(await font.load());
 },tools+'DejaVuSans.ttf');
 const samples={deu:'RECHNUNG',eng:'INVOICE',pol:'FAKTURA',ron:'FACTURA',ukr:'ДОКУМЕНТ'};
 for(const [language,word] of Object.entries(samples)){
  const actual=await page.evaluate(async({tools,language,word})=>{
   const canvas=document.createElement('canvas');
   canvas.width=820;canvas.height=140;
   const ctx=canvas.getContext('2d');
   ctx.fillStyle='white';ctx.fillRect(0,0,canvas.width,canvas.height);
   ctx.font='68px AlpineOCR';ctx.fillStyle='black';ctx.fillText(word,40,95);
   const worker=await Tesseract.createWorker(language,1,{
    workerPath:tools+'worker.min.js',corePath:tools+'core',langPath:tools+'lang',
    workerBlobURL:false,cacheMethod:'none'
   });
   try{return (await worker.recognize(canvas)).data.text.trim();}
   finally{await worker.terminate();}
  },{tools,language,word});
  assert.equal(actual,word,language+' OCR: '+actual);
 }
 console.log('PASS offline Tesseract worker reads five synthetic words in five languages');
 console.log('PASS offline reload, persisted Notes edit, lazy WASM, cache entries',count);
}finally{await browser.close();}
