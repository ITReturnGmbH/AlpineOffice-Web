import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const require=createRequire(new URL('../libreoffice-lab/package.json',import.meta.url));
const {chromium}=require('playwright-core');
const JSZip=require('jszip');
import {readFile} from 'node:fs/promises';
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/usr/bin/chromium'});
try{
 const page=await browser.newPage();
 page.setDefaultTimeout(180000);
 await page.goto('http://127.0.0.1:4173/');
 const status=page.locator('#status'),field=page.locator('#caret-text');
 await page.locator('#init').click();
 await page.getByRole('button',{name:'Neues Textdokument',exact:true}).click();
 await page.waitForFunction(()=>/^(Neues Textdokument erstellt|Fehler:)/.test(document.querySelector('#status').textContent));
 assert.match(await status.innerText(),/^Neues Textdokument erstellt/);
 await page.locator('#canvas').click({position:{x:110,y:100}});
 async function press(key,pattern){
  const start=Date.now();
  await field.press(key);
  await page.waitForFunction(()=>!document.querySelector('#caret-cancel').disabled);
  const message=await status.innerText();
  console.log(key,Date.now()-start,message.slice(0,120));
  assert.match(message,pattern);
 }
 async function save(){
  const [file]=await Promise.all([page.waitForEvent('download'),field.press('Control+s')]);
  const bytes=await readFile(await file.path());
  await page.waitForFunction(()=>document.activeElement?.id==='caret-text');
  return bytes;
 }
 // Interrupt the disposable position check, after Writer has already
 // serialized the three-page edit. The copy must never replace the original.
 {
  const blank=await save();
  const first=Array.from({length:12},(_,i)=>'⸻'.repeat(145)+String(101+i)).join('\n');
  const more=' Ende';
  await page.evaluate(()=>{
   const send=Worker.prototype.postMessage;
   Worker.prototype.postMessage=function(message,...rest){
    if(message?.editorMethod!=='alpineCaretInsert')return send.call(this,message,...rest);
    Worker.prototype.postMessage=send;
    window.stopProbe=()=>this.dispatchEvent(new Event('messageerror'));
   };
  });
  await field.fill(first);
  await field.press('Control+Enter');
  await page.waitForFunction(()=>!!window.stopProbe);
  await field.fill(more);
  await field.press('Control+Enter');
  assert.ok(await page.getByText(/^Eingabe vorgemerkt/).isVisible());
  await page.evaluate(()=>window.stopProbe());
  const rescue=page.locator('#rescue-draft');
  await rescue.waitFor({timeout:15000});
  assert.equal(await field.inputValue(),first+more);
  assert.equal(await page.locator('#pages').innerText(),'1 / 1');
  const [backup]=await Promise.all([page.waitForEvent('download'),rescue.click()]);
  const zip=await JSZip.loadAsync(await readFile(await backup.path()),{checkCRC32:true});
  assert.equal(await zip.file('Entwurf.txt').async('string'),first+more);
  assert.ok((await zip.file('Arbeitskopie.odt').async('nodebuffer')).equals(blank));
  await page.locator('#init').click();
  await page.waitForFunction(()=>!document.querySelector('#file').disabled);
  assert.equal(await field.inputValue(),first+more);
  await press('Control+Enter',/^Native/);
  assert.equal(await page.locator('#pages').innerText(),'3 / 3');
  const copy=await JSZip.loadAsync(await save());
  const stored=await page.evaluate(xml=>{
   const doc=new DOMParser().parseFromString(xml,'application/xml');
   return Array.from(doc.getElementsByTagNameNS('*','p'),p=>p.textContent).join('\n');
  },await copy.file('content.xml').async('string'));
  assert.equal(stored,first+more);
  await press('Control+z',/^Dokumentstand/);
  assert.ok(blank.equals(await save()));
  console.log('PASS interrupted page probe, exact blank backup, combined retry and undo');
 }
 await field.fill('Wien\n\nGraz');
 await press('Control+Enter',/^Native/);
 const split=await save();
 await press('Control+ArrowUp',/^Einfügemarke/);
 // Force the verification marker to match existing text. The worker has
 // already edited its copy by the time the resulting position is checked.
 await page.evaluate(()=>{crypto.randomUUID=()=>'Wien';});
 await press('Backspace',/^Fehler: Position nach Absatzänderung unklar/);
 assert.ok((await save()).equals(split));
 await page.evaluate(()=>{delete crypto.randomUUID;});
 for(let i=0;i<2;i++)await press('Shift+ArrowLeft',/^Textauswahl/);
 assert.equal(await page.locator('#caret-selection').textContent(),'Auswahl „\n\n“');
 // Reject a replacement after native paste, not at the initial anchor.
 await page.evaluate(()=>{
  const uuid=crypto.randomUUID.bind(crypto);
  let count=0;
  crypto.randomUUID=()=>++count===2?'Wien':uuid();
 });
 await field.fill('\nGrüße\n');
 await press('Control+Enter',/^Fehler: Position nach Absatzänderung unklar/);
 assert.equal(await field.inputValue(),'\nGrüße\n');
 assert.equal(await page.locator('#caret-selection').textContent(),'Auswahl „\n\n“');
 await page.evaluate(()=>{delete crypto.randomUUID;});
 await field.fill('');
 assert.ok((await save()).equals(split));
 console.log('PASS rejected multiline paste retains draft, selection and exact original');
 await press('Delete',/^Entwurf geleert/);
 assert.equal(await page.locator('#caret-selection').textContent(),'Auswahl „\n\n“');
 assert.ok((await save()).equals(split));
 await press('ArrowRight',/^Auswahl aufgehoben/);
 for(let i=0;i<2;i++)await press('Shift+ArrowLeft',/^Textauswahl/);
 assert.equal(await page.locator('#caret-selection').textContent(),'Auswahl „\n\n“');
 await press('Delete',/^Auswahl gelöscht/);
 const joined=await save();
 const text=execFileSync('python3',['-c',[
  'import sys,io,zipfile,xml.etree.ElementTree as ET',
  'xml=zipfile.ZipFile(io.BytesIO(sys.stdin.buffer.read())).read("content.xml")',
  'print(["".join(p.itertext()) for p in ET.fromstring(xml).findall(".//{*}p")])'
 ].join('\n')],{input:joined,encoding:'utf8'});
 assert.equal(text.trim(),"['WienGraz']");
 await press('Control+z',/^Dokumentstand/);
 assert.ok((await save()).equals(split));
 console.log('PASS ambiguous merge rejected, reverse selection across empty paragraph and exact undo');
 // Stop the worker after the verified selection was submitted, while
 // more text is already waiting in the input field.
 for(let i=0;i<2;i++)await press('Shift+ArrowLeft',/^Textauswahl/);
 await page.evaluate(()=>{
  const send=Worker.prototype.postMessage;
  Worker.prototype.postMessage=function(message,...rest){
   if(message?.editorMethod!=='alpineCaretStep')return send.call(this,message,...rest);
   Worker.prototype.postMessage=send;
   window.failPaste=()=>{
    send.call(this,message,...rest);
    queueMicrotask(()=>this.dispatchEvent(new Event('messageerror')));
   };
  };
 });
 const block='\nBüro\n',follow='Grüße aus Wien';
 await field.fill(block);
 await field.press('Control+Enter');
 await page.waitForFunction(()=>!!window.failPaste,null,{timeout:60000});
 await page.keyboard.insertText(follow);
 await page.evaluate(()=>window.failPaste());
 const rescue=page.locator('#rescue-draft');
 await rescue.waitFor({timeout:15000});
 assert.equal(await field.inputValue(),block+follow);
 const pending=page.waitForEvent('download');
 await rescue.click();
 const zip=await JSZip.loadAsync(await readFile(await (await pending).path()),{checkCRC32:true});
 assert.equal(await zip.file('Entwurf.txt').async('string'),block+follow);
 assert.ok((await zip.file('Arbeitskopie.odt').async('nodebuffer')).equals(split));
 console.log('PASS interrupted multiline replacement keeps both drafts and original ODT');
}finally{await browser.close()}
