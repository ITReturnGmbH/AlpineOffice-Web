// Use a disposable, headless browser profile and synthetic text only.
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const {chromium}=createRequire(new URL('../office-modules-lab/package.json',import.meta.url))('playwright-core');
const b=await chromium.launch({executablePath:process.env.CHROME_PATH||'/usr/bin/chromium'});
try{
 const ctx=await b.newContext({serviceWorkers:'block'});
 const p=await ctx.newPage();
 const root=process.env.SUITE_URL||'http://127.0.0.1:4181/';
 assert.ok(['localhost','127.0.0.1','[::1]'].includes(new URL(root).hostname));
 await p.goto(root);
 await p.getByRole('button',{name:/^AlpineWriter/}).first().click();
 const editor=p.locator('article.paper[contenteditable]').first();
 const key=k=>p.keyboard.press(k);
 const errors=[];
 p.on('pageerror',err=>errors.push(err.message));
 const client=await ctx.newCDPSession(p);
 const compose=text=>client.send('Input.imeSetComposition',{text,selectionStart:text.length,selectionEnd:text.length});
 const commit=text=>client.send('Input.insertText',{text});
 const check=async text=>assert.equal((await editor.innerText()).replaceAll('\u00a0',' ').trim(),text);
 await editor.click();
 await p.evaluate(()=>{
  window.imeEvents=[];
  for(const type of ['compositionstart','compositionupdate','compositionend']){
   document.addEventListener(type,e=>window.imeEvents.push([type,e.data]));
  }
 });
 await commit('Grüße aus Wien');
 await key('Home');
 await compose('とう');
 await compose('とうきょう');
 await compose('東京');
 await commit('東京 — ');
 await check('東京 — Grüße aus Wien');
 await key('End');
 await compose('仮入力');
 await check('東京 — Grüße aus Wien仮入力');
 await compose('');
 await check('東京 — Grüße aus Wien');
 await commit(' · ');
 await compose('はる');
 await commit('春');
 const text='東京 — Grüße aus Wien · 春';
 await check(text);
 await key('Control+z');
 await check('東京 — Grüße aus Wien ·');
 await key('Control+y');
 await check(text);
 const events=await p.evaluate(()=>window.imeEvents);
 assert.deepEqual(events.filter(([type])=>type==='compositionend').map(([,value])=>value),['東京 — ','','春']);
 await p.locator('#save-state').filter({hasText:'Lokal gespeichert'}).waitFor();
 await p.reload();await p.locator('.file-open').first().click();await check(text);
 console.log('PASS Writer IME updates, commit, cancellation and reload');
 await p.getByRole('button',{name:'Datei',exact:true}).first().click();
 const files=[];
 for(const format of [/^Word-Datei/,/^LibreOffice-Datei/]){
  const [file]=await Promise.all([p.waitForEvent('download'),p.getByRole('button',{name:format}).first().click()]);
  files.push({name:file.suggestedFilename(),path:await file.path()});
 }
 for(const file of files){
  await p.goto(root);
  const [picker]=await Promise.all([p.waitForEvent('filechooser'),p.getByRole('button',{name:/Öffnen/}).first().click()]);
  await picker.setFiles({name:file.name,mimeType:'application/octet-stream',buffer:await readFile(file.path)});
  await check(text);
  console.log('PASS Writer IME text reopened',file.name);
 }
 // The optional isolated Writer laboratory uses a separate input control.
 const lab=process.env.WRITER_URL||'http://127.0.0.1:4173/';
 assert.ok(['localhost','127.0.0.1','[::1]'].includes(new URL(lab).hostname));
 await p.addInitScript(()=>{
  window.Worker=class extends Worker{
   constructor(...args){
    super(...args);
    if(String(args[0]).endsWith('/browser.worker.js'))window.writerWorker=this;
   }
  };
 });
 await p.goto(lab);
 p.setDefaultTimeout(180000);
 await p.locator('#init').click();
 await p.getByRole('button',{name:'Neues Textdokument',exact:true}).click();
 await p.waitForFunction(()=>/^(Neues Textdokument erstellt|Fehler:)/.test(document.querySelector('#status').textContent));
 assert.match(await p.locator('#status').innerText(),/^Neues Textdokument erstellt/);
 await p.locator('#canvas').click({position:{x:110,y:100}});
 assert.equal(await p.evaluate(()=>document.activeElement.id),'caret-text');
 await compose('とう');
 await compose('東京');
 await commit('東京 — Grüße aus Wien · ');
 await compose('仮入力');
 await compose('');
 await compose('はる');
 await commit('春');
 assert.equal(await p.locator('#caret-text').inputValue(),text);
 await key('Control+Enter');
 await p.waitForFunction(()=>/^(Native (Tastatureingabe|Cursor-Einfügung) verifiziert|Fehler:)/.test(document.querySelector('#status').textContent));
 assert.match(await p.locator('#status').innerText(),/^Native (Tastatureingabe|Cursor-Einfügung) verifiziert/);
 let lastOdt;
 async function checkExports(expected){
  for(const format of ['DOCX','ODT']){
   const [file]=await Promise.all([p.waitForEvent('download'),p.getByRole('button',{name:format,exact:true}).click()]);
   const output=execFileSync('python3',['-c',`
from zipfile import ZipFile
from xml.etree import ElementTree as ET
import sys
with ZipFile(sys.argv[1]) as archive:
    xml=ET.fromstring(archive.read('content.xml' if sys.argv[2]=='ODT' else 'word/document.xml'))
    print(''.join(''.join(p.itertext()) for p in xml.findall('.//{*}p')),end='')
`,await file.path(),format],{encoding:'utf8'});
   assert.equal(output,expected);
   if(format==='ODT')lastOdt=await readFile(await file.path());
   console.log('PASS native Writer IME export',format);
  }
 }
 await checkExports(text);
 // Type before the native selection completes. The field must retain the
 // draft until the selected text is confirmed and the user submits it.
 const field=p.locator('#caret-text');
 await p.evaluate(()=>{
  const worker=window.writerWorker;
  const post=worker.postMessage.bind(worker);
  worker.postMessage=(...args)=>{
   worker.postMessage=post;
   window.resumeSelection=()=>post(...args);
  };
 });
 await field.press('Control+Shift+ArrowUp');
 await p.waitForFunction(()=>!!window.resumeSelection);
 assert.ok(await p.locator('#caret-cancel').isDisabled());
 await compose('ゆき');
 await commit('雪 in Tirol');
 await p.evaluate(()=>window.resumeSelection());
 await p.waitForFunction(()=>!document.querySelector('#caret-cancel').disabled);
 assert.match(await p.locator('#status').innerText(),/^Textauswahl geprüft/);
 assert.equal(await p.locator('#caret-selection').innerText(),'Auswahl „'+text+'“');
 assert.equal(await field.inputValue(),'雪 in Tirol');
 await field.press('Control+Enter');
 await p.waitForFunction(()=>!document.querySelector('#caret-cancel').disabled);
 assert.match(await p.locator('#status').innerText(),/^Auswahl ersetzt/);
 await checkExports('雪 in Tirol');
 console.log('PASS native Writer retains IME draft during paragraph selection');
 // Interrupt the next native replacement before any file can be committed.
 await field.press('Control+Shift+ArrowUp');
 await p.waitForFunction(()=>!document.querySelector('#caret-cancel').disabled);
 assert.equal(await p.locator('#caret-selection').innerText(),'Auswahl „雪 in Tirol“');
 await compose('ゆき');
 await commit('Schnee · 雪');
 await p.evaluate(()=>{
  const worker=window.writerWorker;
  const post=worker.postMessage.bind(worker);
  worker.postMessage=(...args)=>{
   worker.postMessage=post;
   window.failReplacement=()=>{
    post(...args);
    queueMicrotask(()=>worker.dispatchEvent(new Event('messageerror')));
   };
  };
 });
 await field.press('Control+Enter');
 await p.waitForFunction(()=>!!window.failReplacement);
 await compose('仮入力');
 await p.evaluate(()=>window.failReplacement());
 await p.getByText(/^Bitte die laufende Zeicheneingabe/).waitFor({timeout:45000});
 assert.equal(await field.inputValue(),'仮入力');
 await compose('');
 const rescue=p.locator('#rescue-draft');
 await rescue.waitFor({state:'visible',timeout:45000});
 assert.equal(await field.inputValue(),'Schnee · 雪');
 const [archive]=await Promise.all([p.waitForEvent('download'),rescue.click()]);
 const JSZip=createRequire(new URL('../libreoffice-lab/package.json',import.meta.url))('jszip');
 const zip=await JSZip.loadAsync(await readFile(await archive.path()),{checkCRC32:true});
 assert.deepEqual(await zip.file('Arbeitskopie.odt').async('nodebuffer'),lastOdt);
 assert.equal(await zip.file('Entwurf.txt').async('string'),'Schnee · 雪');
 const notes=(await zip.file('Hinweise.txt').async('string')).split('\n');
 const digest=data=>createHash('sha256').update(data).digest('hex');
 assert.deepEqual(notes.slice(-5),[
  'Seite 1 – Auswahl ersetzen (UTF-16, 0 bis vor 10)',
  'Auswahl: 雪 in Tirol',
  'SHA-256 Entwurf.txt '+digest('Schnee · 雪'),
  'SHA-256 Arbeitskopie.odt '+digest(lastOdt),
  'SHA-256 Hinweise bis hier '+digest(notes.slice(0,-1).join('\n'))
 ]);
 console.log('PASS interrupted native replacement preserves file, selected text and IME draft');
 await p.locator('#init').click();
 await p.waitForFunction(()=>!document.querySelector('#file').disabled);
 assert.equal(await field.inputValue(),'Schnee · 雪');
 assert.equal(await p.locator('#caret-selection').innerText(),'Auswahl „雪 in Tirol“');
 const beforeRestart=lastOdt;
 await field.press('Control+Enter');
 await p.waitForFunction(()=>!document.querySelector('#caret-cancel').disabled);
 assert.match(await p.locator('#status').innerText(),/^Auswahl ersetzt/);
 await checkExports('Schnee · 雪');
 await field.press('Control+z');
 await p.waitForFunction(()=>!document.querySelector('#caret-cancel').disabled);
 assert.match(await p.locator('#status').innerText(),/^Dokumentstand/);
 await checkExports('雪 in Tirol');
 assert.deepEqual(lastOdt,beforeRestart);
 console.log('PASS explicit retry after worker restart and byte-exact ODT undo');
 // Undo returned to the original selection anchor at the paragraph end.
 // Interrupt the queued step only after the first native movement finished.
 await p.evaluate(()=>{
  const worker=window.writerWorker,send=worker.postMessage.bind(worker);
  const marker=document.querySelector('#caret-marker'),start=marker.style.left;
  worker.postMessage=(...args)=>{
   worker.postMessage=(...next)=>{
    if(marker.style.left===start)return send(...next);
    worker.postMessage=send;
    window.secondStepInterrupted=true;
    queueMicrotask(()=>worker.dispatchEvent(new Event('messageerror')));
   };
   window.releaseFirstStep=()=>send(...args);
  };
 });
 await field.press('ArrowLeft');
 await p.waitForFunction(()=>!!window.releaseFirstStep);
 await field.press('ArrowLeft');
 await compose('ゆき');await commit('雪');
 await field.press('Control+Enter');
 await p.evaluate(()=>window.releaseFirstStep());
 await rescue.waitFor({state:'visible',timeout:45000});
 assert.ok(await p.evaluate(()=>window.secondStepInterrupted));
 assert.equal(await field.inputValue(),'雪');
 const [backup]=await Promise.all([p.waitForEvent('download'),rescue.click()]);
 const recovered=await JSZip.loadAsync(await readFile(await backup.path()),{checkCRC32:true});
 assert.deepEqual(await recovered.file('Arbeitskopie.odt').async('nodebuffer'),beforeRestart);
 assert.equal(await recovered.file('Entwurf.txt').async('string'),'雪');
 console.log('PASS worker interruption during queued movement retains IME draft and original bytes');
 assert.deepEqual(errors,[]);
}finally{await b.close();}
