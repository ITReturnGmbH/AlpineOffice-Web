// Exercise input from a keyboard without a hardware keydown. Chromium's
// composition range is real, the mobile beforeinput events are synthetic.
import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
import JSZip from 'jszip';
import {readFile} from 'node:fs/promises';

const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/usr/bin/chromium'});
try{
 const page=await browser.newPage({hasTouch:true,acceptDownloads:true});
 const errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 const field=page.locator('#caret-text');
 const client=await page.context().newCDPSession(page);
 const status=async expected=>{
  await page.waitForFunction(text=>{
   const value=document.querySelector('#status').textContent;
   return value.startsWith(text)||value.startsWith('Fehler:');
  },expected,{timeout:120000});
  const actual=await page.locator('#status').innerText();
  assert.ok(actual.startsWith(expected),actual);
 };
 const input=(inputType,options={})=>field.evaluate((el,init)=>
  el.dispatchEvent(new InputEvent('beforeinput',init)),{inputType,bubbles:true,cancelable:true,...options});
 async function snapshot(){
  const download=page.waitForEvent('download');
  await field.press('Control+s');
  const bytes=await readFile(await (await download).path());
  await page.waitForFunction(()=>document.activeElement?.id==='caret-text'&&!document.activeElement.disabled);
  return bytes;
 }
 await page.goto('http://127.0.0.1:4173/');
 await page.locator('#init').click();
 await page.waitForFunction(()=>!document.querySelector('#file').disabled,null,{timeout:180000});
 await page.getByRole('button',{name:'Neues Textdokument',exact:true}).click();
 await status('Neues Textdokument erstellt');
 await page.locator('#canvas').click({position:{x:110,y:100}});
 await page.keyboard.insertText('Mit Grüß');
 const wordBack='deleteWordBackward',wordForward='deleteWordForward';
 const back='deleteContentBackward',forward='deleteContentForward';
 for(const type of [back,wordBack,wordForward])assert.equal(await input(type),true);
 await client.send('Input.imeSetComposition',{text:'er',selectionStart:2,selectionEnd:2});
 assert.equal(await input(wordBack),true);
 await field.dispatchEvent('keydown',{key:'s',ctrlKey:true,isComposing:false});
 assert.ok(await page.locator('#rescue-draft').isHidden());
 await field.dispatchEvent('keydown',{key:'Escape',isComposing:false});
 assert.ok(await field.isVisible(),'Escape during composition closed the draft');
 await field.evaluate(el=>el.form.requestSubmit());
 assert.equal(await field.inputValue(),'Mit Grüßer');
 await client.send('Input.insertText',{text:'en'});
 assert.equal(await field.inputValue(),'Mit Grüßen');
 await field.press('Control+Enter');
 await status('Native ');
 const original=await snapshot();
 for(const [type,opts] of [[back,{cancelable:false}],[forward,{isComposing:true}],
   [wordBack,{cancelable:false}],[wordForward,{isComposing:true}],['deleteSoftLineBackward',{}],['deleteByCut',{}]])
  assert.equal(await input(type,opts),true);
 for(const type of [wordBack,wordForward,back,forward]){
  const word=type===wordBack||type===wordForward;
  if(type===forward||type===wordForward){
   await field.press(word?'Control+ArrowLeft':'ArrowLeft');
   await status('Einfügemarke');
  }
  // A second delete before the worker returns must never be queued.
  assert.deepEqual(await field.evaluate((el,inputType)=>{
   const send=()=>el.dispatchEvent(new InputEvent('beforeinput',{inputType,bubbles:true,cancelable:true}));
   return [send(),send()];
  },type),[false,true]);
  await status(word?'Wortbereich gelöscht':'Zeichen am Cursor gelöscht');
  const zip=await JSZip.loadAsync(await snapshot(),{checkCRC32:true});
  const xml=await zip.file('content.xml').async('string');
  if(word){
   const text=await page.evaluate(xml=>new DOMParser().parseFromString(xml,'application/xml')
    .getElementsByTagNameNS('urn:oasis:names:tc:opendocument:xmlns:office:1.0','text')[0].textContent.trim(),xml);
   assert.equal(text,'Mit');
  }else assert.match(xml,/>Mit Grüße</);
  await field.press('Control+z');
  await status('Dokumentstand wiederhergestellt');
  assert.deepEqual(await snapshot(),original);
  if(type===wordForward){
   await field.press('Control+ArrowRight');
   await status('Einfügemarke wortweise');
  }
 }
 assert.deepEqual(errors,[]);
 console.log('PASS native IME protection, virtual character and word deletion and byte-exact ODT undo');
}finally{await browser.close();}
