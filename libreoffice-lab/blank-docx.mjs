// Independent DOCX check for virtual keyboards in the Writer lab.
import assert from 'node:assert/strict';
import {chromium} from 'playwright-core';
import JSZip from 'jszip';
import {readFile} from 'node:fs/promises';
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/usr/bin/chromium'});
try{
 const page=await browser.newPage({hasTouch:true,acceptDownloads:true});
 page.setDefaultTimeout(90000);
 const field=page.locator('#caret-text');
 const status=async expected=>{
  await page.waitForFunction(prefix=>{
   const text=document.querySelector('#status').textContent;
   return text.startsWith(prefix)||text.startsWith('Fehler:');
  },expected);
  const text=await page.locator('#status').innerText();
  assert.ok(text.startsWith(expected),text);
 };
 const snapshot=async()=>{
  const result=page.waitForEvent('download');
  await page.getByRole('button',{name:'DOCX',exact:true}).click();
  const bytes=await readFile(await (await result).path());
  await page.locator('[data-format="docx"]:enabled').waitFor();
  return bytes;
 };
 const erase=async type=>{
  const cancelled=await field.evaluate((input,inputType)=>!input.dispatchEvent(
   new InputEvent('beforeinput',{inputType,bubbles:true,cancelable:true})),type);
  assert.ok(cancelled,type);
 };
 await page.goto('http://127.0.0.1:4173/');
 await page.locator('#init').click();
 await page.getByRole('button',{name:'Neues Textdokument',exact:true}).click();
 await status('Neues Textdokument erstellt');
 const buffer=await snapshot();
 await page.locator('#file').setInputFiles({name:'Test.docx',buffer,
  mimeType:'application/vnd.openxmlformats-officedocument.wordprocessingml.document'});
 await status('Dokument geöffnet');
 await page.locator('#canvas').click({position:{x:110,y:100}});
 await field.focus();
 await page.keyboard.insertText('Österreich');
 await field.press('Control+Enter');
 await status('Native ');
 const first=await JSZip.loadAsync(await snapshot(),{checkCRC32:true});
 assert.match(await first.file('word/document.xml').async('string'),/>Österreich</);
 await field.press('Control+z');
 await status('Dokumentstand wiederhergestellt');
 assert.deepEqual(await snapshot(),buffer);
 console.log('PASS blank DOCX reopened, first line and byte-exact undo');
 await field.focus();
 await page.keyboard.insertText('Wien\nMit Grüßen');
 await field.press('Control+Enter');
 await status('Native ');
 const original=await snapshot();
 await field.press('Meta+a');
 await status('Textauswahl geprüft');
 assert.equal(await page.locator('#caret-selection').textContent(),'Auswahl „Wien\nMit Grüßen“');
 assert.deepEqual(await snapshot(),original);
 await field.press('Control+Home');
 await status('Einfügemarke am Dokumentanfang');
 await field.press('Control+Shift+End');
 await status('Textauswahl geprüft');
 assert.equal(await page.locator('#caret-selection').textContent(),'Auswahl „Wien\nMit Grüßen“');
 // Deleting the replacement draft must not delete the underlying selection.
 await field.focus();
 await page.keyboard.insertText('Ersatz');
 await field.press('Control+a');
 await field.press('Backspace');
 assert.equal(await field.inputValue(),'');
 await field.press('Delete');
 await status('Entwurf geleert');
 await erase('deleteWordBackward');
 await status('Entwurf geleert');
 for(const key of ['Control+a','Control+x','Control+c','Control+b','Control+i','Control+u']){
  await field.press(key);
  assert.match(await page.locator('#status').innerText(),/^Entwurf geleert/,key);
 }
 assert.equal(await page.locator('#caret-selection').textContent(),'Auswahl „Wien\nMit Grüßen“');
 assert.deepEqual(await snapshot(),original);
 console.log('PASS DOCX selection intact after repeated deletion of a replacement draft');
 await field.press('Control+Shift+Home');
 await status('Auswahl aufgehoben');
 assert.ok(await page.locator('#caret-selection').isHidden());
 await field.press('Control+End');
 await status('Einfügemarke am Dokumentende');
 assert.deepEqual(await snapshot(),original);
 console.log('PASS DOCX Ctrl+Home/End, Shift selection over paragraph boundary and unchanged export');
 for(const [operation,expected] of [
  ['WordBackward','Mit'],['WordForward','Mit'],
  ['HardLineBackward','Grüßen'],['HardLineForward','Mit ']
 ]){
  if(operation==='WordForward'){
   await field.press('Control+ArrowLeft');
   await status('Einfügemarke wortweise');
  }
  await field.focus();
  await erase('delete'+operation);
  await status(operation.startsWith('Word')?'Wortbereich gelöscht':'Absatzbereich gelöscht');
  const zip=await JSZip.loadAsync(await snapshot(),{checkCRC32:true});
  const paragraphs=await page.evaluate(xml=>{
   const ns='http://schemas.openxmlformats.org/wordprocessingml/2006/main';
   const doc=new DOMParser().parseFromString(xml,'application/xml');
   return Array.from(doc.getElementsByTagNameNS(ns,'p'),p=>p.textContent);
  },await zip.file('word/document.xml').async('string'));
  assert.deepEqual(operation.startsWith('Word')?paragraphs.map(p=>p.trim()):paragraphs,['Wien',expected]);
  await field.press('Control+z');
  await status('Dokumentstand wiederhergestellt');
  assert.deepEqual(await snapshot(),original);
  console.log('PASS DOCX virtual deletion and byte-exact undo',operation);
 }
 await field.press('Control+ArrowUp');
 await status('Einfügemarke am Absatzanfang');
 await field.focus();
 await erase('deleteWordBackward');
 await status('Fehler: Wortweises Löschen endet an der Absatzgrenze');
 assert.deepEqual(await snapshot(),original);
 console.log('PASS DOCX virtual word deletion stops at paragraph boundary');
}finally{await browser.close();}
