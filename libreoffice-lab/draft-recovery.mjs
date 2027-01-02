import {pageFixture,lastRenderedLine} from './test-page-layout.mjs';
import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import JSZip from 'jszip';

const profile=await mkdtemp(join(tmpdir(),'writer-recovery-'));
const launch=()=>chromium.launchPersistentContext(profile,{
 executablePath:process.env.CHROME_PATH||'/usr/bin/chromium',acceptDownloads:true
});
const url='http://127.0.0.1:4173/';
let context,page;
const el=id=>page.locator('#'+id);
const wait=text=>el('pending-state').filter({hasText:text}).waitFor();
const read=()=>page.evaluate(async()=>{
 const db=await new Promise(resolve=>{
  const request=indexedDB.open('alpineoffice-writer-lab');
  request.onsuccess=()=>resolve(request.result);
 });
 const store=db.transaction('drafts').objectStore('drafts');
 const keys=store.getAllKeys(),req=store.get('pending');
 return new Promise(resolve=>{req.onsuccess=()=>{
  db.close();resolve([keys.result,req.result?.text]);
 };});
});
async function open(file='qa-output/fixture.odt'){
 await el('init').click();
 await page.waitForFunction(()=>!document.querySelector('#file').disabled,null,{timeout:180000});
 await el('file').setInputFiles(file);
 await page.waitForFunction(()=>!document.querySelector('#reset').disabled,null,{timeout:150000});
 await el('canvas').click({position:{x:110,y:100}});
 await el('caret-text').waitFor();
}
async function interruptComposition(field,expected,snapshot=expected){
 await field.focus();
 const restored=await field.evaluate(input=>{
  input.setSelectionRange(0,2,'backward');
  input.dispatchEvent(new CompositionEvent('compositionstart',{bubbles:true}));
  input.setRangeText('仮',0,2,'end');
  input.dispatchEvent(new InputEvent('input',{bubbles:true,isComposing:true,data:'仮'}));
  input.blur();
  return [input.value,input.selectionStart,input.selectionEnd,input.selectionDirection];
 });
 assert.deepEqual(restored,[expected,0,2,'backward']);
 await wait('lokal gesichert');
 assert.deepEqual(await read(),[['pending'],snapshot]);
}
// A new composition can start in the same event turn as the previous edit.
async function composeImmediately(field,confirmed){
 await field.focus();
 const protectedDraft=await field.evaluate((input,text)=>{
  input.value=text;
  input.dispatchEvent(new InputEvent('input',{bubbles:true,data:text}));
  input.select();
  input.dispatchEvent(new CompositionEvent('compositionstart',{bubbles:true}));
  input.value=input.id==='inline-text'?'AlpineOffice':'';
  input.dispatchEvent(new InputEvent('input',{bubbles:true,isComposing:true,data:input.value}));
  const warned=!window.dispatchEvent(new Event('beforeunload',{cancelable:true}));
  input.value='仮';
  input.dispatchEvent(new InputEvent('input',{bubbles:true,isComposing:true,data:'仮'}));
  return warned;
 },confirmed);
 assert.ok(protectedDraft,'The temporary IME range must not suppress the navigation warning');
 await el('pending-state').filter({hasText:/lokal gesichert|Keine neue Sicherung/}).waitFor();
 assert.deepEqual(await read(),[['pending'],confirmed]);
 assert.equal(await field.inputValue(),'仮');
 assert.match(await el('pending-state').textContent(),/vor der Zeichenumwandlung/);
}
async function crash(session){
 const closed=context.waitForEvent('close',{timeout:20000});
 const stopped=session.send('Browser.crash').catch(()=>{});
 await closed;await stopped;
}
async function recoverInsertion(ext){
 const {makeDocument,readParagraphs}=await pageFixture(ext);
 const file={name:'Ziel.'+ext,mimeType:'application/octet-stream',
  buffer:await makeDocument(['Österreich','Österreich'])};
 const field=()=>el('caret-text');
 async function press(key){
  await field().press(key);
  await page.waitForFunction(()=>!document.querySelector('#caret-cancel').disabled,null,{timeout:90000});
  assert.doesNotMatch(await el('status').innerText(),/^Fehler:/,key);
 }
 context=await launch();page=await context.newPage();await page.goto(url);
 await open(file);
 await press('Control+End');await press('Control+ArrowUp');
 await el('pending-toggle').check();
 await field().fill('Alpin-');await wait('lokal gesichert');
 const saved=page.waitForEvent('download');
 await el('pending-download').click();
 const buffer=await readFile(await (await saved).path());
 const zip=await JSZip.loadAsync(buffer,{checkCRC32:true});
 const note=await zip.file('Hinweise.txt').async('string');
 assert.match(note,/Seite 1 – Text einfügen \(UTF-16-Position 11\)/);
 await crash(await context.newCDPSession(page));
 context=await launch();page=await context.newPage();await page.goto(url);
 await open(file);
 await press('Control+Home');
 const local=()=>el('pending-restore').click();
 const portable=()=>el('pending-import').setInputFiles({name:'Entwurf.zip',mimeType:'application/zip',buffer});
 const load=ext==='odt'?local:portable;
 // Both paragraphs begin with the same word. Matching the page alone
 // would allow an accidental insertion at the first occurrence.
 await load();await wait('passt nicht');
 assert.match(await el('pending-state').innerText(),/UTF-16-Position 11.*Aktuelle UTF-16-Position 0/);
 assert.equal(await field().inputValue(),'');
 assert.ok(await el('undo').isDisabled());
 await press('Control+End');await press('Control+ArrowUp');
 await load();await wait('Laden abgebrochen');
 assert.equal(await field().inputValue(),'');
 await press('Escape');
 const {x,y,count}=await lastRenderedLine(el('canvas'));
 assert.equal(count,2);
 await el('canvas').click({position:{x,y}});
 let prompt;
 page.once('dialog',d=>{prompt=d.message();return d.accept();});
 await load();await wait('Entwurf geladen');
 assert.match(prompt,/UTF-16-Position 11/);
 assert.equal(await field().inputValue(),'Alpin-');
 assert.ok(await el('undo').isDisabled());
 await press('Control+Enter');
 async function save(){
  const download=page.waitForEvent('download');
  await press('Control+s');
  return readFile(await (await download).path());
 }
 assert.deepEqual(await readParagraphs(page,await save()),['Österreich','Alpin-Österreich']);
 await press('Control+z');
 assert.deepEqual(await save(),file.buffer);
 page.once('dialog',d=>d.accept());
 await el('pending-delete').click();await wait('gelöscht');
 await context.close();
 console.log('PASS verified insertion position after crash, identical paragraphs, click, edit and exact undo',ext);
}
async function recoverSelection(){
 // Repeated "A" on the same page must not identify the wrong range.
 const zip=await JSZip.loadAsync(await readFile('qa-output/fixture.odt'));
 const source=await zip.file('content.xml').async('string');
 zip.file('content.xml',source.replace(/<office:text>.*?<\/office:text>/s,
  '<office:text><text:p>ABA</text:p></office:text>'));
 const file={name:'Auswahl.odt',mimeType:'application/vnd.oasis.opendocument.text',
  buffer:await zip.generateAsync({type:'nodebuffer'})};
 async function select(last){
  await el('caret-cancel').click();
  const position=await el('canvas').evaluate((c,last)=>{
   const {width:w,height:h}=c,data=c.getContext('2d').getImageData(0,0,w,h).data,r=c.getBoundingClientRect();
   let left=w,right=0,top=h,bottom=0;
   for(let i=0;i<data.length;i+=4)if(data[i]<120&&data[i+3]>200){
    const x=i/4%w,y=Math.floor(i/4/w);
    left=Math.min(x,left);right=Math.max(x,right);top=Math.min(top,y);bottom=Math.max(bottom,y);
   }
   return {x:(last?right+3:left-2)*r.width/w,y:(top+bottom)/2*r.height/h};
  },last);
  await el('canvas').click({position});
  await el('caret-text').press(last?'Shift+ArrowLeft':'Shift+ArrowRight');
  await el('status').filter({hasText:/Textauswahl geprüft|Fehler:/}).waitFor({timeout:90000});
  assert.equal(await el('status').textContent(),'Textauswahl geprüft.');
  assert.equal(await el('caret-selection').textContent(),'Auswahl „A“');
 }
 await open(file);
 await select(false);
 // Hold the next native request until the browser process is killed.
 // The selection replacement must survive even if submitted immediately.
 await el('pending-toggle').check();
 await page.evaluate(()=>{
  const send=Worker.prototype.postMessage;
  Worker.prototype.postMessage=function(...args){
   Worker.prototype.postMessage=send;
   window.heldRequest=()=>send.apply(this,args);
  };
  const field=document.querySelector('#caret-text');
  field.value='Grü';
  field.dispatchEvent(new Event('input',{bubbles:true}));
  field.form.requestSubmit();
 });
 await page.waitForFunction(()=>!!window.heldRequest);
 assert.equal(await el('caret-text').inputValue(),'');
 await wait('lokal gesichert');
 assert.deepEqual(await read(),[['pending'],'Grü']);
 await el('caret-text').press('ArrowRight');
 await el('caret-text').fill('ße');
 await wait('lokal gesichert');
 const pendingZip=page.waitForEvent('download');
 await el('pending-download').click();
 const savedDraft=await JSZip.loadAsync(await readFile(await (await pendingZip).path()),{checkCRC32:true});
 assert.deepEqual(await savedDraft.file('Arbeitskopie.odt').async('nodebuffer'),file.buffer);
 assert.equal(await savedDraft.file('Entwurf.txt').async('string'),'Grüße');
 assert.match(await savedDraft.file('Hinweise.txt').async('string'),/Cursorbewegung ab UTF-16-Position 3/);
 await el('caret-text').press('Escape');
 assert.equal(await el('caret-text').inputValue(),'ße');
 await wait('lokal gesichert');
 const session=await context.newCDPSession(page);
 await interruptComposition(el('caret-text'),'ße','Grüße');
 await el('caret-text').focus();
 await session.send('Input.imeSetComposition',{text:'仮',selectionStart:1,selectionEnd:1});
 await wait('Stand vor der Zeichenumwandlung lokal gesichert');
 assert.equal(await el('caret-text').inputValue(),'仮');
 assert.deepEqual(await read(),[['pending'],'Grüße']);
 assert.ok(await el('caret-cancel').isDisabled());
 await crash(session);
 context=await launch();page=await context.newPage();await page.goto(url);
 await wait('vorhanden');
 await open(file);
 await select(true);
 await el('pending-restore').click();await wait('passt nicht');
 assert.equal(await el('caret-text').inputValue(),'');
 await select(false);
 // Even a cancelled composition during the queued read invalidates this field.
 await page.evaluate(()=>{
  document.querySelector('#pending-restore').click();
  const field=document.querySelector('#caret-text');
  for(const name of ['compositionstart','compositionend'])
   field.dispatchEvent(new CompositionEvent(name,{bubbles:true}));
 });
 await wait('Eingabe hat sich geändert');
 assert.equal(await el('caret-text').inputValue(),'');
 await select(false);
 await el('pending-restore').click();await wait('Laden abgebrochen');
 page.once('dialog',d=>d.accept());
 await el('pending-restore').click();await wait('Entwurf geladen');
 assert.equal(await el('caret-text').inputValue(),'Grüße');
 assert.ok(await el('undo').isDisabled());
 await el('caret-text').press('Control+Enter');
 await el('status').filter({hasText:/Auswahl ersetzt|Fehler:/}).waitFor({timeout:90000});
 assert.equal(await el('status').textContent(),'Auswahl ersetzt und geprüft.');
 const saved=page.waitForEvent('download');
 await page.locator('[data-format="odt"]').click();
 const result=await JSZip.loadAsync(await readFile(await (await saved).path()),{checkCRC32:true});
 assert.match(await result.file('content.xml').async('string'),/>GrüßeBA<\/text:p>/);
 page.once('dialog',d=>d.accept());
 await el('pending-delete').click();await wait('gelöscht');
 await context.close();
 console.log('PASS selection recovery rejects identical text elsewhere and replaces only the confirmed range');
}
async function recoverWord(){
 await open();
 await el('caret-cancel').click();
 const position=await el('canvas').evaluate(canvas=>{
  const {width:w,height:h}=canvas,rect=canvas.getBoundingClientRect();
  const data=canvas.getContext('2d').getImageData(0,0,w,h).data;
  for(let y=10;y<h;y++){
   let left=w,count=0;
   for(let x=10;x<w-10;x++){
    const i=4*(y*w+x);
    if(data[i]<100&&data[i+1]<100&&data[i+2]<100&&data[i+3]>200){left=Math.min(x,left);count++;}
   }
   if(count>=4)return {x:(left+8)*rect.width/w,y:(y+4)*rect.height/h};
  }
  throw Error('No text pixels found');
 });
 const field=el('inline-text'),replacement='Bergbüro West';
 const selectWord=async()=>{
  await el('canvas').dblclick({position});
  await el('inline-text').waitFor();
  assert.equal(await el('inline-text').inputValue(),'AlpineOffice');
 };
 await selectWord();
 await field.fill(replacement);
 await el('pending-toggle').check();
 await wait('lokal gesichert');
 assert.deepEqual(await read(),[['pending'],replacement]);
 await interruptComposition(field,replacement);
 await field.fill('Bergbüro');
 await wait('lokal gesichert');
 await composeImmediately(field,replacement);
 await crash(await context.newCDPSession(page));
 context=await launch();page=await context.newPage();await page.goto(url);
 await wait('vorhanden');
 await open();
 await el('pending-restore').click();await wait('passt nicht');
 assert.equal(await el('caret-text').inputValue(),'');
 await el('caret-cancel').click();
 await selectWord();
 // An intervening edit must win, even if it restores the initial value.
 await page.evaluate(()=>{
  document.querySelector('#pending-restore').click();
  const field=document.querySelector('#inline-text');
  for(const text of ['Noch offen','AlpineOffice']){
   field.value=text;field.dispatchEvent(new Event('input',{bubbles:true}));
  }
 });
 await wait('Eingabe hat sich geändert');
 assert.equal(await el('inline-text').inputValue(),'AlpineOffice');
 await el('inline-cancel').click();await selectWord();
 await el('pending-restore').click();await wait('Laden abgebrochen');
 assert.equal(await el('inline-text').inputValue(),'AlpineOffice');
 page.once('dialog',d=>d.accept());
 await el('pending-restore').click();await wait('Entwurf geladen');
 assert.equal(await el('inline-text').inputValue(),replacement);
 assert.equal(await el('pending-toggle').isChecked(),false);
 assert.equal(await page.evaluate(()=>window.dispatchEvent(new Event('beforeunload',{cancelable:true}))),false);
 await el('pending-restore').click();await wait('Einfügestelle');
 assert.equal(await el('inline-text').inputValue(),replacement);
 await el('inline-text').press('Enter');
 await el('status').filter({hasText:/Native Seitenänderung verifiziert|Fehler:/}).waitFor();
 assert.match(await el('status').textContent(),/Native Seitenänderung verifiziert/);
 const saved=page.waitForEvent('download');
 await page.locator('[data-format="odt"]').click();
 const zip=await JSZip.loadAsync(await readFile(await (await saved).path()),{checkCRC32:true});
 const xml=await zip.file('content.xml').async('string');
 assert.equal(xml.split(replacement).length,2);
 assert.ok(!xml.includes('AlpineOffice'));
 assert.deepEqual(await read(),[['pending'],replacement]);
 page.once('dialog',d=>d.accept());
 await el('pending-delete').click();await wait('gelöscht');
 await context.close();
 console.log('PASS word recovery after crash rejects insertion and simultaneous edits, honors cancellation and commits once');
}
async function recoverBoundary(ext,portable=false){
 const {makeDocument,readParagraphs}=await pageFixture(ext);
 const lines=Array.from({length:110},(_,i)=>'Zeile '+String(i+1).padStart(3,'0'));
 const file={name:'Grenze.'+ext,mimeType:'application/octet-stream',buffer:await makeDocument(lines)};
 const draft='Alpen\nBüro';
 async function press(key){
  await el('caret-text').press(key);
  await page.waitForFunction(()=>!document.querySelector('#caret-cancel').disabled,null,{timeout:90000});
  assert.doesNotMatch(await el('status').innerText(),/^Fehler:/,key);
 }
 async function select(reverse){
  await open(file);
  await el('caret-cancel').click();
  const {x,y,count}=await lastRenderedLine(el('canvas'));
  assert.ok(count>10&&count<lines.length);
  await el('canvas').click({position:{x,y}});
  await press('Control+ArrowDown');
  if(reverse){
   await press('ArrowRight');await press('ArrowRight');
  }else await press('ArrowLeft');
  for(let n=0;n<3;n++)await press(reverse?'Shift+ArrowLeft':'Shift+ArrowRight');
  assert.equal(await el('caret-selection').textContent(),'Auswahl „'+lines[count-1].slice(-1)+'\nZ“');
  assert.ok((await el('pages').innerText()).startsWith(reverse?'1 /':'2 /'));
  return count;
 }
 context=await launch();page=await context.newPage();await page.goto(url);
 const count=await select(false);
 await el('pending-toggle').check();
 await el('caret-text').fill(draft);await wait('lokal gesichert');
 assert.deepEqual(await read(),[['pending'],draft]);
 const saved=page.waitForEvent('download');
 await el('pending-download').click();
 const buffer=await readFile(await (await saved).path());
 const rescue=await JSZip.loadAsync(buffer,{checkCRC32:true});
 const load=(bytes=buffer)=>portable?el('pending-import').setInputFiles({
  name:'Rettung.zip',mimeType:'application/zip',buffer:bytes
 }):el('pending-restore').click();
 assert.match(await rescue.file('Hinweise.txt').async('string'),/Seiten 1 und 2 – Auswahl ersetzen/);
 assert.equal(await rescue.file('Entwurf.txt').async('string'),draft);
 assert.deepEqual(await rescue.file('Arbeitskopie.'+ext).async('nodebuffer'),file.buffer);
 await crash(await context.newCDPSession(page));
 context=await launch();page=await context.newPage();await page.goto(url);
 await wait('vorhanden');
 if(portable){
  page.once('dialog',d=>d.accept());
  await el('pending-delete').click();await wait('gelöscht');
  assert.deepEqual(await read(),[[],undefined]);
 }
 assert.equal(await select(true),count);
 // A one-character change on the same pair of pages must still be rejected.
 await press('Shift+ArrowRight');
 await load();await wait('passt nicht');
 assert.equal(await el('caret-text').inputValue(),'');
 assert.ok(await el('undo').isDisabled());
 await press('Shift+ArrowLeft');
 if(portable){
  rescue.file('Entwurf.txt','Änderung nach dem Download');
  await load(await rescue.generateAsync({type:'nodebuffer'}));
  await wait('Prüfsumme der Notfall-ZIP');
  assert.equal(await el('caret-text').inputValue(),'');
  await load();await wait('Laden abgebrochen');
  assert.equal(await el('caret-text').inputValue(),'');
  assert.deepEqual(await save(),file.buffer);
 }
 let prompt;
 page.once('dialog',d=>{prompt=d.message();return d.accept();});
 await load();
 await wait('Entwurf geladen');
 assert.match(prompt,/Seiten 1 und 2/);
 assert.equal(await el('caret-text').inputValue(),draft);
 assert.ok(await el('undo').isDisabled());
 await press('Control+Enter');
 assert.match(await el('status').innerText(),/^Auswahl ersetzt/);
 async function save(){
  const download=page.waitForEvent('download');
  await press('Control+s');
  return readFile(await (await download).path());
 }
 const paragraphs=await readParagraphs(page,await save());
 const expected=lines.slice();
 expected[count-1]=lines[count-1].slice(0,-1)+'Alpen';
 expected[count]='Büro'+lines[count].slice(1);
 assert.deepEqual(paragraphs,expected);
 await press('Control+z');
 assert.deepEqual(await save(),file.buffer);
 if(portable)assert.deepEqual(await read(),[[],undefined]);
 else{
  page.once('dialog',d=>d.accept());
  await el('pending-delete').click();await wait('gelöscht');
 }
 await context.close();
 console.log('PASS cross-page draft restored in reverse after process crash, exact edit and undo',ext,portable?'ZIP':'IndexedDB');
}

async function recoverMovement(ext){
 const {makeDocument}=await pageFixture(ext);
 const file={name:'Schritt.'+ext,mimeType:'application/octet-stream',
  buffer:await makeDocument(['Zeile eins','Zeile zwei'])};
 context=await launch();page=await context.newPage();await page.goto(url);
 await open(file);
 await el('pending-toggle').check();
 // Hold a pure cursor task. No earlier text submission exists to trigger
 // a combined snapshot. The final insertion point is still unknown.
 await page.evaluate(()=>{
  const send=Worker.prototype.postMessage;
  Worker.prototype.postMessage=function(...args){
   Worker.prototype.postMessage=send;
   window.heldRequest=()=>send.apply(this,args);
  };
 });
 const field=el('caret-text'),draft='Grüße aus Wien\n山';
 await field.press('ArrowLeft');
 await page.waitForFunction(()=>!!window.heldRequest);
 await field.press('Control+s');
 assert.ok(await el('rescue-draft').isHidden());
 await field.press('ArrowRight');
 await field.fill(draft);
 await field.press('Control+Enter');
 await el('pending-state').filter({hasText:/lokal gesichert|Keine neue Sicherung|fehlgeschlagen/}).waitFor();
 assert.deepEqual(await read(),[['pending'],draft]);
 assert.match(await el('pending-state').innerText(),/Zielposition noch nicht bestätigt/);
 await field.press('Control+s');
 const live=page.waitForEvent('download');
 await el('rescue-draft').click();
 const snapshot=await JSZip.loadAsync(await readFile(await (await live).path()),{checkCRC32:true});
 assert.equal(await snapshot.file('Entwurf.txt').async('string'),draft);
 assert.deepEqual(await snapshot.file('Arbeitskopie.'+ext).async('nodebuffer'),file.buffer);
 assert.match(await snapshot.file('Hinweise.txt').async('string'),/Zielposition noch nicht bestätigt/);
 assert.equal(await field.inputValue(),draft);
 await crash(await context.newCDPSession(page));
 context=await launch();page=await context.newPage();await page.goto(url);
 await wait('vorhanden');
 const saved=page.waitForEvent('download');
 await el('pending-download').click();
 const zip=await JSZip.loadAsync(await readFile(await (await saved).path()),{checkCRC32:true});
 assert.equal(await zip.file('Entwurf.txt').async('string'),draft);
 assert.deepEqual(await zip.file('Arbeitskopie.'+ext).async('nodebuffer'),file.buffer);
 assert.match(await zip.file('Hinweise.txt').async('string'),/Zielposition noch nicht bestätigt/);
 await open(file);
 await el('pending-restore').click();await wait('Zielposition noch nicht bestätigt');
 assert.equal(await el('caret-text').inputValue(),'');
 page.once('dialog',d=>d.accept());
 await el('pending-delete').click();await wait('gelöscht');
 await context.close();
 console.log('PASS crash during unverified movement preserves pending text for ZIP only',ext);
}

try{
 for(const ext of ['odt','docx'])await recoverInsertion(ext);
 for(const ext of ['odt','docx'])await recoverMovement(ext);
 for(const ext of ['odt','docx']){await recoverBoundary(ext);await recoverBoundary(ext,true);}
 context=await launch();page=await context.newPage();await page.goto(url);
 await recoverSelection();
 context=await launch();page=await context.newPage();await page.goto(url);
 await recoverWord();
 context=await launch();page=await context.newPage();await page.goto(url);
 await open();
 await el('caret-text').fill('Entwurf');
 await page.waitForTimeout(800);
 assert.deepEqual(await read(),[[],undefined]);
 await el('pending-toggle').check();
 await wait('lokal gesichert');
 const session=await context.newCDPSession(page);
 await interruptComposition(el('caret-text'),'Entwurf');
 await composeImmediately(el('caret-text'),'Neuer Entwurf');
 await el('caret-text').blur();
 assert.equal(await el('caret-text').inputValue(),'Neuer Entwurf');
 await el('caret-text').fill('Entwurf');
 await wait('lokal gesichert');
 await el('caret-text').focus();await el('caret-text').press('End');
 await session.send('Input.imeSetComposition',{text:'仮',selectionStart:1,selectionEnd:1});
 await page.waitForTimeout(800);
 assert.deepEqual(await read(),[['pending'],'Entwurf']);
 await session.send('Input.insertText',{text:' geprüft'});
 await wait('lokal gesichert');
 const expected='Entwurf geprüft';
 assert.deepEqual(await read(),[['pending'],expected]);
 await page.evaluate(()=>{
  const put=IDBObjectStore.prototype.put;
  IDBObjectStore.prototype.put=function(value,key){
   const req=put.call(this,value,key);
   if(key==='pending')req.addEventListener('success',()=>this.transaction.abort());
   return req;
  };
 });
 await el('caret-text').fill('noch offen');
 await wait('fehlgeschlagen');
 assert.deepEqual(await read(),[['pending'],expected]);
 assert.equal(await el('caret-text').inputValue(),'noch offen');
 await crash(session);
 context=await launch();page=await context.newPage();await page.goto(url);
 await wait('vorhanden');
 assert.equal(await el('pending-toggle').isChecked(),false);
 const download=page.waitForEvent('download');
 await el('pending-download').click();
 const zip=await JSZip.loadAsync(await readFile(await (await download).path()),{checkCRC32:true});
 assert.equal(await zip.file('Entwurf.txt').async('string'),expected);
 assert.deepEqual(await zip.file('Arbeitskopie.odt').async('nodebuffer'),await readFile('qa-output/fixture.odt'));
 await el('pending-restore').click();
 await wait('Einfügestelle');
 await open();
 // Type before the asynchronous database read can complete.
 await page.evaluate(()=>{
  document.querySelector('#pending-restore').click();
  const field=document.querySelector('#caret-text');
  field.value='Zeitgleiche Eingabe';
  field.dispatchEvent(new Event('input',{bubbles:true}));
 });
 await wait('Eingabe hat sich geändert');
 assert.equal(await el('caret-text').inputValue(),'Zeitgleiche Eingabe');
 page.once('dialog',d=>d.accept());
 await el('caret-cancel').click();
 await el('canvas').click({position:{x:110,y:100}});
 await el('caret-text').waitFor();
 await el('pending-restore').click();
 await wait('Laden abgebrochen');
 assert.equal(await el('caret-text').inputValue(),'');
 page.once('dialog',d=>d.accept());
 await el('pending-restore').click();
 await wait('Entwurf geladen');
 assert.equal(await el('caret-text').inputValue(),expected);
 assert.equal(await el('pending-toggle').isChecked(),false);
 await el('pending-restore').click();
 await wait('Einfügestelle');
 assert.equal(await el('caret-text').inputValue(),expected);
 await el('caret-text').press('Control+Enter');
 await page.waitForFunction(()=>!document.querySelector('#reset').disabled&&
  document.querySelector('#caret-text').value==='',null,{timeout:120000});
 const saved=page.waitForEvent('download');
 await page.locator('[data-format="odt"]').click();
 const odt=await JSZip.loadAsync(await readFile(await (await saved).path()));
 const xml=await odt.file('content.xml').async('string');
 assert.equal(xml.split(expected).length,2);
 await el('canvas').click({position:{x:110,y:100}});
 await el('caret-text').waitFor();
 await el('pending-restore').click();
 await wait('Andere Arbeitskopie');
 assert.equal(await el('caret-text').inputValue(),'');
 assert.deepEqual(await read(),[['pending'],expected]);
 console.log('PASS confirmed draft restored once after crash, wrong working copy rejected');
 await el('caret-text').fill('anderer Text');
 await el('pending-toggle').check();
 await wait('Anderer Entwurf');
 assert.deepEqual(await read(),[['pending'],expected]);
 page.once('dialog',d=>d.dismiss());
 await el('pending-delete').click();
 assert.deepEqual(await read(),[['pending'],expected]);
 page.once('dialog',d=>d.accept());
 await el('pending-delete').click();
 await wait('gelöscht');
 assert.deepEqual(await read(),[[],undefined]);
 assert.equal(await el('caret-text').inputValue(),'anderer Text');
 await el('pending-toggle').check();
 await wait('lokal gesichert');
 assert.deepEqual(await read(),[['pending'],'anderer Text']);
 await page.evaluate(()=>new Promise((resolve,reject)=>{
  const request=indexedDB.open('alpineoffice-writer-lab');
  request.onsuccess=()=>{
   const db=request.result,tx=db.transaction('drafts','readwrite');
   const store=tx.objectStore('drafts'),get=store.get('pending');
   get.onsuccess=()=>store.put({...get.result,note:'beschädigt'},'pending');
   tx.oncomplete=()=>{db.close();resolve();};
   tx.onabort=()=>reject(tx.error);
  };
 }));
 let unexpected=false;
 page.on('download',()=>{unexpected=true;});
 await el('pending-download').click();
 await wait('Prüfsumme');
 assert.equal(unexpected,false);
 assert.equal(await el('caret-text').inputValue(),'anderer Text');
 console.log('PASS Writer optional recovery, IME, transaction abort, Chromium crash, ZIP before WASM, conflict, deletion, retry and corrupt metadata');
}finally{
 await context?.close();
 await rm(profile,{recursive:true,force:true});
}
