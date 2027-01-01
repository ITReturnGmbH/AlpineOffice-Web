import {discardPrompt} from './draft-check.mjs';
// Interrupt a real native edit after the browser posted the request. The
// previous file and the unsent text must both be recoverable without WASM.
import {createHash} from 'node:crypto';
import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import JSZip from 'jszip';

const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/usr/bin/chromium'});
try{
 const page=await browser.newPage({acceptDownloads:true});
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript(()=>{
  window.Worker=class extends Worker{
   constructor(...args){
    super(...args);
    if(String(args[0]).endsWith('/browser.worker.js'))window.writerWorker=this;
   }
  };
 });
 await page.goto('http://127.0.0.1:4173/');
 const el=id=>page.locator('#'+id);
 async function start(){
  await el('init').click();
  await page.waitForFunction(()=>!document.querySelector('#file').disabled,null,{timeout:180000});
 }
 await start();
 await el('file').setInputFiles('qa-output/fixture.odt');
 await page.waitForFunction(()=>!document.querySelector('#reset').disabled,null,{timeout:150000});
 const canvas=el('canvas');
 const firstWord=()=>canvas.evaluate(c=>{
  const {width:w,height:h}=c,data=c.getContext('2d').getImageData(0,0,w,h).data,r=c.getBoundingClientRect();
  for(let y=10;y<h;y++){
   let left=-1,count=0;
   for(let x=10;x<w-10;x++){
    const k=(y*w+x)*4;
    if(data[k]<100&&data[k+3]>200){if(left<0)left=x;count++;}
   }
   if(count>=4)return {x:(left+8)*r.width/w,y:y*r.height/h};
  }
  throw Error('Missing fixture text');
 });
 await canvas.click({position:await firstWord()});
 const draft='Notfallprobe äöü';
 const field=el('caret-text');
 async function holdNextOperation(){
  await page.evaluate(()=>{
   const worker=window.writerWorker;
   const post=worker.postMessage.bind(worker);
   worker.postMessage=(...args)=>{
    worker.postMessage=post;
    window.releaseWriter=crash=>{
     delete window.releaseWriter;
     post(...args);
     if(crash)queueMicrotask(()=>worker.dispatchEvent(new Event('messageerror')));
    };
   };
  });
  await field.press('Control+Enter');
  await page.waitForFunction(()=>!!window.releaseWriter);
  assert.ok(await field.isEnabled());
  assert.equal(await field.inputValue(),'');
  assert.equal(await page.evaluate(()=>window.dispatchEvent(new Event('beforeunload',{cancelable:true}))),false);
 }
 // Reject a discard without losing text, selection, focus or the original target.
 const unsent='Österreich\n雪 und Sonne';
 await field.fill(unsent);
 await field.evaluate(el=>el.setSelectionRange(2,7,'backward'));
 await discardPrompt(page,()=>field.press('Escape'),false);
 assert.equal(await field.inputValue(),unsent);
 assert.deepEqual(await field.evaluate(el=>[document.activeElement===el,el.selectionStart,el.selectionEnd,el.selectionDirection]),[true,2,7,'backward']);
 await discardPrompt(page,()=>el('caret-cancel').click(),false);
 assert.equal(await field.inputValue(),unsent);
 assert.ok(await field.evaluate(el=>document.activeElement===el));
 assert.equal(await page.evaluate(()=>window.dispatchEvent(new Event('beforeunload',{cancelable:true}))),false);
 await discardPrompt(page,()=>el('caret-cancel').click(),true);
 assert.ok(await field.isHidden());
 assert.equal(await page.evaluate(()=>window.dispatchEvent(new Event('beforeunload',{cancelable:true}))),true);
 await canvas.click({position:await firstWord()});
 assert.equal(await field.inputValue(),'');
 console.log('PASS discard prompt preserves multiline draft, backward selection and leave protection');
 const longDraft=Array(4).fill('a'.repeat(460)).join('\n')+'Ende';
 await field.focus();
 await page.keyboard.insertText(longDraft);
 await field.press('Control+Enter');
 assert.match(await el('status').innerText(),/1800 Zeichen/);
 assert.equal(await field.inputValue(),longDraft);
 await field.press('Control+s');
 assert.ok(await el('rescue-draft').isVisible());
 const manual=await JSZip.loadAsync(await download(el('rescue-draft')),{checkCRC32:true});
 assert.deepEqual(await manual.file('Arbeitskopie.odt').async('nodebuffer'),await readFile('qa-output/fixture.odt'));
 assert.equal(await manual.file('Entwurf.txt').async('string'),longDraft);
 const checksum=createHash('sha256').update(longDraft).digest('hex');
 assert.ok((await manual.file('Hinweise.txt').async('string')).includes('SHA-256 Entwurf.txt '+checksum));
 assert.equal(await field.inputValue(),longDraft);
 assert.ok(await page.evaluate(()=>document.activeElement?.id==='caret-text'));
 await field.fill('');
 await field.fill('Notfallprobe');
 console.log('PASS manual rescue of oversized unsent draft and verified working file');
 assert.equal(await el('rescue-draft').isVisible(),false);
 await holdNextOperation();
 await page.keyboard.insertText(' äöü');
 await field.press('Control+Enter');
 await page.getByText(/^Eingabe vorgemerkt/).waitFor();
 await field.press('Control+s');
 assert.ok(await el('rescue-draft').isEnabled());
 // Simulate a failed browser download. Retry must not release the worker,
 // invalidate the draft or replace the engine's own status.
 const engineStatus=await el('status').innerText();
 await page.evaluate(()=>{
  const create=URL.createObjectURL;
  URL.createObjectURL=(...args)=>{
   URL.createObjectURL=create;
   throw Error('Testfehler');
  };
 });
 await el('rescue-draft').click();
 await page.getByText('ZIP-Sicherung fehlgeschlagen. Testfehler').waitFor();
 assert.equal(await el('status').innerText(),engineStatus);
 assert.ok(await el('rescue-draft').isEnabled());
 const running=await JSZip.loadAsync(await download(el('rescue-draft')),{checkCRC32:true});
 assert.equal(await running.file('Entwurf.txt').async('string'),draft);
 assert.deepEqual(await running.file('Arbeitskopie.odt').async('nodebuffer'),await readFile('qa-output/fixture.odt'));
 assert.match(await running.file('Hinweise.txt').async('string'),/Momentaufnahme während der Prüfung/);
 assert.equal(await field.inputValue(),' äöü');
 assert.ok(await field.evaluate(e=>document.activeElement===e));
 await page.getByText(/^Eingabe vorgemerkt/).waitFor();
 assert.ok(await el('reset').isDisabled());
 console.log('PASS independent ZIP during blocked worker request, verified bytes and queued text');
 await page.evaluate(()=>window.releaseWriter(true));
 await el('rescue-draft').waitFor({timeout:15000});
 await discardPrompt(page,()=>field.press('Escape'),false);
 assert.ok(await el('rescue-draft').isVisible());
 assert.ok(await el('init').isEnabled());
 assert.equal(await field.inputValue(),draft);
 async function download(locator){
  const pending=page.waitForEvent('download');
  await locator.click();
  return readFile(await (await pending).path());
 }
 const zip=await JSZip.loadAsync(await download(el('rescue-draft')),{checkCRC32:true});
 assert.deepEqual(await zip.file('Arbeitskopie.odt').async('nodebuffer'),await readFile('qa-output/fixture.odt'));
 assert.equal(await zip.file('Entwurf.txt').async('string'),draft);
 assert.match(await zip.file('Hinweise.txt').async('string'),/Seite 1 – Text einfügen/);
 assert.equal(await field.inputValue(),draft);
 assert.equal(await page.evaluate(()=>window.dispatchEvent(new Event('beforeunload',{cancelable:true}))),false);
 console.log('PASS interrupted native edit, exact document and separate Unicode draft');
 await start();
 assert.equal(await el('rescue-draft').isVisible(),false);
 assert.equal(await field.inputValue(),draft);
 const more='NochMehr';
 await holdNextOperation();
 await field.press('ArrowRight');
 await page.keyboard.insertText('Noch');
 await field.press('Control+s');
 const moving=await JSZip.loadAsync(await download(el('rescue-draft')),{checkCRC32:true});
 assert.equal(await moving.file('Entwurf.txt').async('string'),draft+'Noch');
 assert.ok((await moving.file('Hinweise.txt').async('string')).includes('UTF-16-Position '+draft.length+'.'));
 await field.press('Escape');
 assert.equal(await field.inputValue(),'Noch');
 console.log('PASS ZIP preserves split point after pending movement');
 await field.press('Control+Enter');
 await page.getByText(/^Eingabe vorgemerkt/).waitFor();
 await field.press('Escape');
 await page.getByText(/^LibreOffice prüft/).waitFor();
 assert.equal(await field.inputValue(),'Noch');
 await field.press('Control+Enter');
 await page.keyboard.insertText('Mehr');
 await page.getByText(/^LibreOffice prüft/).waitFor();
 assert.equal(await field.inputValue(),more);
 await page.evaluate(()=>window.releaseWriter(false));
 async function verified(){
  await page.waitForFunction(()=>/^(Native Cursor-Einfügung verifiziert|Fehler:)/.test(document.querySelector('#status').textContent),null,{timeout:150000});
  assert.match(await el('status').innerText(),/Native Cursor-Einfügung verifiziert/);
 }
 await verified();
 assert.equal(await field.inputValue(),more);
 await holdNextOperation();
 const last='Ende';
 await page.keyboard.insertText(last);
 await field.press('Control+Enter');
 await field.press('Control+Enter');
 await page.getByText(/^Eingabe vorgemerkt/).waitFor();
 await page.evaluate(()=>window.releaseWriter(false));
 await page.waitForFunction(()=>document.querySelector('#caret-text').value===''||document.querySelector('#status').textContent.startsWith('Fehler:'),null,{timeout:150000});
 await verified();
 assert.equal(await field.inputValue(),'');
 const combined=draft+more+last;
 const saved=await JSZip.loadAsync(await download(page.locator('[data-format="odt"]')));
 const xml=await saved.file('content.xml').async('string');
 const readParagraphs=xml=>page.evaluate(xml=>{
  const parsed=new DOMParser().parseFromString(xml,'application/xml');
  const body=parsed.getElementsByTagNameNS('urn:oasis:names:tc:opendocument:xmlns:office:1.0','text')[0];
  return Array.from(body.getElementsByTagNameNS('urn:oasis:names:tc:opendocument:xmlns:text:1.0','p'),p=>p.textContent);
 },xml);
 const paragraphs=await readParagraphs(xml);
 assert.equal(paragraphs.join('\n').split(combined).length,2);
 assert.equal(paragraphs[0].replace(combined,''),'AlpineOffice Test');
 assert.ok(paragraphs[0].indexOf(combined)>0&&paragraphs[0].indexOf(combined)<'AlpineOffice'.length);
 assert.deepEqual(paragraphs.slice(1,5),['Empfaenger MUS TER.','Unveraenderter Absatz.','Artikel','Menge 12']);
 assert.ok(paragraphs.length===5||(paragraphs.length===6&&paragraphs[5]===''));
 assert.deepEqual(errors,[]);
 console.log('PASS restart, cancel and commit queued edits exactly once');
 // The clicked word appears at the same coordinates on three pages. Only
 // the third occurrence may change, even after rescaling the canvas.
 const repeated=await JSZip.loadAsync(await readFile('qa-output/fixture.odt'));
 const source=await repeated.file('content.xml').async('string');
 const style='<style:style style:name="NextPage" style:family="paragraph"><style:paragraph-properties fo:break-before="page"/></style:style>';
 const contents=[1,2,3].map(n=>'<text:p'+(n>1?' text:style-name="NextPage"':'')+'>Wiederholung Nummer '+n+'</text:p>').join('');
 repeated.file('content.xml',source.replace('</office:automatic-styles>',style+'</office:automatic-styles>').replace(/<office:text>.*<\/office:text>/s,'<office:text>'+contents+'</office:text>'));
 const pristine=await repeated.generateAsync({type:'nodebuffer'});
 await el('file').setInputFiles({name:'repeated.odt',mimeType:'application/vnd.oasis.opendocument.text',buffer:pristine});
 await el('filename').filter({hasText:'repeated.odt'}).waitFor();
 assert.equal(await el('pages').innerText(),'1 / 3');
 await el('jump-page').fill('3');
 await el('jump-page').press('Enter');
 await el('pages').filter({hasText:'3 / 3'}).waitFor();
 await el('zoom').selectOption('75');
 await canvas.click({position:await firstWord()});
 await field.fill('ZIEL');
 await field.press('Control+Enter');
 await page.waitForFunction(()=>/^(Native Cursor-Einfügung verifiziert|Fehler:)/.test(document.querySelector('#status').textContent),null,{timeout:150000});
 assert.match(await el('status').innerText(),/Native Cursor-Einfügung verifiziert/);
 const committed=await download(page.locator('[data-format="odt"]'));
 const third=await JSZip.loadAsync(committed);
 const words=await readParagraphs(await third.file('content.xml').async('string'));
 assert.deepEqual(words.slice(0,2),['Wiederholung Nummer 1','Wiederholung Nummer 2']);
 assert.equal(words[2].replace('ZIEL',''),'Wiederholung Nummer 3');
 assert.ok(words[2].indexOf('ZIEL')>0&&words[2].indexOf('ZIEL')<'Wiederholung'.length,words[2]);
 assert.equal(words.length,3);
 assert.deepEqual(errors,[]);
 console.log('PASS repeated word, page 3 at 75% zoom');
 await el('jump-page').fill('1');
 await el('jump-page').press('Enter');
 await el('pages').filter({hasText:'1 / 3'}).waitFor();
 for(const [command,position,expected] of [['undo','3 / 3',pristine],['redo','1 / 3',committed]]){
  await el(command).click();
  await el('pages').filter({hasText:position}).waitFor({timeout:150000});
  assert.equal(await el('zoom').inputValue(),'75');
  assert.deepEqual(await download(page.locator('[data-format="odt"]')),expected);
 }
 assert.deepEqual(errors,[]);
 console.log('PASS cross-page undo and redo restore exact files and page positions');
 // A worker failure must not turn provisional IME text into literal input.
 await canvas.click({position:await firstWord()});
 await field.fill('ABC ');
 await holdNextOperation();
 const client=await page.context().newCDPSession(page);
 await page.keyboard.insertText('[]');
 await field.press('ArrowLeft');
 await client.send('Input.imeSetComposition',{text:'ゆき',selectionStart:2,selectionEnd:2});
 await page.evaluate(()=>window.releaseWriter(true));
 await page.getByText(/^Bitte die laufende Zeicheneingabe/).waitFor();
 assert.equal(await field.inputValue(),'[ゆき]');
 assert.ok(await el('init').isDisabled());
 assert.ok(await el('rescue-draft').isHidden());
 assert.equal(await page.evaluate(()=>window.dispatchEvent(new Event('beforeunload',{cancelable:true}))),false);
 await client.send('Input.insertText',{text:'雪'});
 await el('rescue-draft').waitFor();
 assert.equal(await field.inputValue(),'ABC [雪]');
 assert.equal(await field.evaluate(e=>e.selectionStart),6);
 await page.keyboard.insertText('!');
 const rescue=await JSZip.loadAsync(await download(el('rescue-draft')),{checkCRC32:true});
 assert.equal(await rescue.file('Entwurf.txt').async('string'),'ABC [雪!]');
 assert.deepEqual(await rescue.file('Arbeitskopie.odt').async('nodebuffer'),committed);
 assert.deepEqual(errors,[]);
 console.log('PASS interrupted native edit during IME composition, caret and exact rescue');
}finally{await browser.close();}
