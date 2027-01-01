import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {chromium} from 'playwright-core';
import {readFile} from 'node:fs/promises';
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/usr/bin/chromium'});
try{
 const page=await browser.newPage();
 page.on('dialog',dialog=>dialog.accept());
 page.setDefaultTimeout(90000);
 await page.goto('http://127.0.0.1:4173/');
 const status=page.locator('#status'),field=page.locator('#caret-text');
 await page.locator('#init').click();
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
 const content=bytes=>execFileSync('python3',['-c',`
from io import BytesIO
from zipfile import ZipFile
from xml.etree import ElementTree as ET
import sys
with ZipFile(BytesIO(sys.stdin.buffer.read())) as archive:
    body=ET.fromstring(archive.read("content.xml" if "content.xml" in archive.namelist() else "word/document.xml"))
    print(chr(10).join("".join(p.itertext()) for p in body.findall(".//{*}p")),end="")
`],{input:bytes,encoding:'utf8'});
 for(const format of ['odt','docx']){
  await page.getByRole('button',{name:'Neues Textdokument',exact:true}).click();
  await page.waitForFunction(()=>/^(Neues Textdokument erstellt|Fehler:)/.test(document.querySelector('#status').textContent));
  assert.match(await status.innerText(),/^Neues Textdokument erstellt/);
  if(format==='docx'){
   const [file]=await Promise.all([page.waitForEvent('download'),page.getByRole('button',{name:'DOCX',exact:true}).click()]);
   await page.locator('#file').setInputFiles({name:'Test.docx',buffer:await readFile(await file.path()),
    mimeType:'application/vnd.openxmlformats-officedocument.wordprocessingml.document'});
   await page.waitForFunction(()=>document.querySelector('#status').textContent.startsWith('Dokument geöffnet'));
  }
  await page.locator('#canvas').click({position:{x:110,y:100}});
  const text=(format==='odt'?'Wien':'Graz')+'👩‍💻🙂a\u0308';
  await field.fill(text);
  await press('Control+Enter',/^Native/);
  const initial=await save();
  assert.equal(content(initial),text);
  let current=initial;
  const base=text.slice(0,4);
  for(const expected of [base+'👩‍💻🙂',base+'👩‍💻',base]){
   if(format==='odt')await press('Backspace',/^Zeichen am Cursor gelöscht/);
   else{
    const cancelled=await field.evaluate(input=>!input.dispatchEvent(new InputEvent('beforeinput',
     {inputType:'deleteContentBackward',bubbles:true,cancelable:true})));
    assert.ok(cancelled);
    await page.waitForFunction(()=>!document.querySelector('#caret-cancel').disabled);
    assert.match(await status.innerText(),/^Zeichen am Cursor gelöscht/);
   }
   const next=await save();
   assert.equal(content(next),expected);
   await press('Control+z',/^Dokumentstand wiederhergestellt/);
   assert.deepEqual(await save(),current);
   await press('Control+y',/^Dokumentstand wiederhergestellt/);
   assert.deepEqual(await save(),next);
   current=next;
  }
  console.log('PASS',format,'trailing graphemes and byte-exact history');
 }
}finally{await browser.close();}
