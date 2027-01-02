import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const {chromium}=createRequire(new URL('../libreoffice-lab/package.json',import.meta.url))('playwright-core');
import {readFile} from 'node:fs/promises';
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/usr/bin/chromium'});
try{
 const page=await browser.newPage();
 page.setDefaultTimeout(90000);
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
 const text='Grüße aus Wien und Graz. '.repeat(19).padEnd(500,'x');
 await field.fill(text);
 await press('Control+Enter',/^Native/);
 const content=bytes=>execFileSync('python3',['-c',`
from io import BytesIO
from zipfile import ZipFile
from xml.etree import ElementTree as ET
import sys
with ZipFile(BytesIO(sys.stdin.buffer.read())) as archive:
    body=ET.fromstring(archive.read("content.xml"))
    print(chr(10).join("".join(p.itertext()) for p in body.findall(".//{*}p")),end="")
`],{input:bytes,encoding:'utf8'});
 const initial=await save();
 assert.equal(content(initial),text);
 for(let i=0;i<3;i++){
  await press('Control+Shift+Home',/^Textauswahl geprüft/);
  assert.equal(await page.locator('#caret-selection').textContent(),'Auswahl „'+text+'“');
  await press('Control+Home',/^Einfügemarke am Dokumentanfang/);
  await press('Control+End',/^Einfügemarke am Dokumentende/);
  assert.deepEqual(await save(),initial);
 }
 async function holdWorker(){
  await page.evaluate(()=>{
   const send=Worker.prototype.postMessage;
   Worker.prototype.postMessage=function(...args){
    Worker.prototype.postMessage=send;
    window.continueEdit=()=>{delete window.continueEdit;send.apply(this,args);};
   };
  });
 }
 // Verify the queued action fails closed beyond the selection limit.
 await field.fill('Ö');
 await press('Control+Enter',/^Native/);
 const tooLong=await save();
 assert.equal(content(tooLong),text+'Ö');
 await holdWorker();
 await field.press('ArrowLeft');
 await page.waitForFunction(()=>!!window.continueEdit);
 await field.press('Control+a');
 await field.fill('Ersatz');await field.press('Control+Enter');
 await page.evaluate(()=>window.continueEdit());
 await page.waitForFunction(()=>!document.querySelector('#caret-cancel').disabled);
 assert.match(await status.innerText(),/^Fehler: Gesamtauswahl bis 500/);
 assert.equal(await field.inputValue(),'Ersatz');
 assert.ok(await page.locator('#caret-selection').isHidden());
 await field.fill('');
 assert.deepEqual(await save(),tooLong);
 console.log('PASS queued select-all at 501 units preserved input and exact document');
}finally{await browser.close();}
