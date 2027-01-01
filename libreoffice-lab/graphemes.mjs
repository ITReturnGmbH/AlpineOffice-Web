import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {chromium} from 'playwright-core';
import {readFile} from 'node:fs/promises';
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/usr/bin/chromium'});
try{
 const page=await browser.newPage();
 page.on('dialog',dialog=>dialog.accept());
 page.setDefaultTimeout(90000);
 // Optional fault injection runs against the locally served test worker only.
 const misplaced=process.argv.includes('--wrong-offset');
 if(misplaced)await page.route('**/browser.worker.js',async route=>{
  const response=await route.fetch(),original=await response.text();
  const loop='for(let i=0;i<steps;i++)l.postUnoCommand(p,".uno:GoLeft");';
  assert.equal(original.split(loop).length,2);
  await route.fulfill({response,body:original.replace(loop,loop.replace('i<steps','i<steps-1'))});
 });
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
 cases: for(const format of ['odt','docx'])for(const mode of ['middle','forward','end']){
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
  const forward=mode==='forward',suffix=mode==='end'?'':'!?';
  const base=forward?'W':format==='odt'?'Wien':'Graz';
  const combined='a\u0308',text=base+'👩‍💻🙂'+combined+suffix;
  await field.fill(text);
  await press('Control+Enter',/^Native/);
  if(forward){
   await press('Control+Home',/^Einfügemarke/);
   await press('ArrowRight',/^Einfügemarke/);
  }else for(let i=0;i<suffix.length;i++)await press('ArrowLeft',/^Einfügemarke/);
  const initial=await save();
  assert.equal(content(initial),text);
  let current=initial;
  const remaining=forward?['🙂'+combined,combined,'']:['👩‍💻🙂','👩‍💻',''];
  for(const expected of remaining){
   if(misplaced&&expected==='👩‍💻'){
    await press('Backspace',/^Fehler: Position nicht eindeutig/);
    assert.deepEqual(await save(),current);
    console.log('PASS refused wrong native offset without changing ODT');
    break;
   }
   if(format==='odt')await press(forward?'Delete':'Backspace',/^Zeichen am Cursor gelöscht/);
   else{
    const cancelled=await field.evaluate((input,forward)=>!input.dispatchEvent(new InputEvent('beforeinput',
     {inputType:forward?'deleteContentForward':'deleteContentBackward',bubbles:true,cancelable:true})),forward);
    assert.ok(cancelled);
    await page.waitForFunction(()=>!document.querySelector('#caret-cancel').disabled);
    assert.match(await status.innerText(),/^Zeichen am Cursor gelöscht/);
   }
   const next=await save();
   assert.equal(content(next),base+expected+suffix);
   await press('Control+z',/^Dokumentstand wiederhergestellt/);
   assert.deepEqual(await save(),current);
   await press('Control+y',/^Dokumentstand wiederhergestellt/);
   assert.deepEqual(await save(),next);
   current=next;
  }
  if(misplaced)break cases;
  console.log('PASS',format,'graphemes and byte-exact history',mode);
 }
}finally{await browser.close();}
