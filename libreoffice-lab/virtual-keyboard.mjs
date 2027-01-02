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
 async function sendTwice(type){
  assert.deepEqual(await field.evaluate((el,inputType)=>{
   const send=()=>el.dispatchEvent(new InputEvent('beforeinput',{inputType,bubbles:true,cancelable:true}));
   return [send(),send()];
  },type),[false,!type.startsWith('delete')],type);
 }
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
 const toStart='deleteHardLineBackward',toEnd='deleteHardLineForward';
 for(const type of [back,wordBack,wordForward,toStart,toEnd])assert.equal(await input(type),true);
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
 const undo='historyUndo',redo='historyRedo';
 assert.equal(await input(redo),true,'No document redo available');
 assert.equal(await input(undo,{cancelable:false}),true);
 assert.equal(await input(undo,{isComposing:true}),true);
 await page.keyboard.insertText('Entwurf');
 assert.equal(await input(undo),true,'Keep the field history while typing');
 await field.press('Control+a');
 await field.press('Backspace');
 assert.equal(await field.inputValue(),'');
 assert.equal(await input(undo),true,'Even a cleared draft has a local history');
 // Long-press keyboards may emit repeated beforeinput without keydown.
 // Clearing the last draft character must not expose the document below.
 for(const type of [back,forward,wordBack,wordForward,toStart,toEnd]){
  assert.equal(await input(type),false,type);
  assert.match(await page.locator('#status').innerText(),/^Entwurf geleert/,type);
 }
 for(const key of ['Backspace','Delete','Control+Backspace','Control+Delete']){
  await field.press(key);
  assert.match(await page.locator('#status').innerText(),/^Entwurf geleert/,key);
 }
 assert.equal(await input(undo),true);
 await field.press('Control+z');
 assert.equal(await field.inputValue(),'Entwurf');
 await field.press('Control+a');
 await field.press('Backspace');
 // A jump to the current document end does not move the caret.
 // It must not turn a draft undo into an undo of the last ODT edit.
 await field.evaluate(el=>{
  for(const key of ['End','a'])
   el.dispatchEvent(new KeyboardEvent('keydown',{key,ctrlKey:true,bubbles:true,cancelable:true}));
 });
 await status('Einfügemarke am Dokumentende');
 assert.ok(await page.locator('#caret-selection').isHidden());
 await field.press('ArrowRight');
 await status('Fehler: Absatzgrenze erreicht');
 assert.equal(await input(undo),true,'No-op navigation must preserve draft history');
 await field.press('Backspace');
 assert.match(await page.locator('#status').innerText(),/^Entwurf geleert/);
 await field.press('Control+z');
 assert.equal(await field.inputValue(),'Entwurf');
 await field.press('Control+a');
 await field.press('Backspace');
 console.log('PASS cleared draft survives unchanged edge, rapid select-all and rejected navigation');
 await field.press('ArrowLeft');
 await status('Einfügemarke');
 await field.press('ArrowRight');
 await status('Einfügemarke um ein Zeichen verschoben');
 await page.waitForFunction(()=>!document.querySelector('#caret-text').disabled);
 assert.deepEqual(await snapshot(),original);
 for(const [type,opts] of [[back,{cancelable:false}],[forward,{isComposing:true}],
   [wordBack,{cancelable:false}],[wordForward,{isComposing:true}],[toStart,{cancelable:false}],[toEnd,{isComposing:true}],['deleteSoftLineBackward',{}],['deleteSoftLineForward',{}],['deleteByCut',{}]])
  assert.equal(await input(type,opts),true);
 for(const type of [wordBack,wordForward,back,forward]){
  const word=type===wordBack||type===wordForward;
  if(type===forward||type===wordForward){
   await field.press(word?'Control+ArrowLeft':'ArrowLeft');
   await status('Einfügemarke');
  }
  // A second delete before the worker returns must never be queued.
  await sendTwice(type);
  await status(word?'Wortbereich gelöscht':'Zeichen am Cursor gelöscht');
  const changed=await snapshot();
  const zip=await JSZip.loadAsync(changed,{checkCRC32:true});
  const xml=await zip.file('content.xml').async('string');
  if(word){
   const text=await page.evaluate(xml=>new DOMParser().parseFromString(xml,'application/xml')
    .getElementsByTagNameNS('urn:oasis:names:tc:opendocument:xmlns:office:1.0','text')[0].textContent.trim(),xml);
   assert.equal(text,'Mit');
  }else assert.match(xml,/>Mit Grüße</);
  for(const [command,expected] of [[undo,original],[redo,changed]]){
   await sendTwice(command);
   await status('Dokumentstand wiederhergestellt');
   assert.deepEqual(await snapshot(),expected);
  }
  await field.press('Control+z');
  await status('Dokumentstand wiederhergestellt');
  assert.deepEqual(await snapshot(),original);
  if(type===wordForward){
   await field.press('Control+ArrowRight');
   await status('Einfügemarke wortweise');
  }
 }
 // Place the cursor inside the second of three paragraphs.
 await field.press('Control+End');
 await status('Einfügemarke am Dokumentende');
 await field.fill('\nWien und Graz\nEnde');
 await field.press('Control+Enter');
 await status('Native ');
 await field.press('Control+ArrowUp');
 await status('Einfügemarke am Absatzanfang');
 await sendTwice(toStart);
 await status('Absatzgrenze erreicht');
 await field.press('ArrowLeft');
 await status('Einfügemarke im benachbarten Absatz');
 await sendTwice(toEnd);
 await status('Absatzgrenze erreicht');
 await field.press('Control+ArrowLeft');
 await status('Einfügemarke wortweise');
 const intact=await snapshot();
 for(const [type,remaining] of [[toStart,'Graz'],[toEnd,'Wien und ']]){
  await sendTwice(type);
  await status('Absatzbereich gelöscht');
  const changed=await snapshot();
  const zip=await JSZip.loadAsync(changed,{checkCRC32:true});
  const xml=await zip.file('content.xml').async('string');
  const paragraphs=await page.evaluate(xml=>Array.from(new DOMParser().parseFromString(xml,'application/xml')
   .getElementsByTagNameNS('urn:oasis:names:tc:opendocument:xmlns:text:1.0','p'),p=>p.textContent),xml);
  assert.deepEqual(paragraphs,['Mit Grüßen',remaining,'Ende']);
  await sendTwice(undo);
  await status('Dokumentstand wiederhergestellt');
  assert.deepEqual(await snapshot(),intact);
 }
 console.log('PASS hard-line deletion in both directions preserves adjacent paragraphs');
 await field.press('Control+End');
 await status('Einfügemarke am Dokumentende');
 await field.press('Shift+ArrowLeft');
 await status('Textauswahl geprüft');
 const selected=page.locator('#caret-selection');
 assert.equal(await selected.innerText(),'Auswahl „e“');
 await page.context().grantPermissions(['clipboard-read','clipboard-write']);
 await page.keyboard.insertText('Ersatz');
 await field.press('Control+a');
 await field.press('Control+x');
 assert.equal(await field.inputValue(),'');
 for(const key of ['Control+x','Control+c','Meta+x','Meta+c']){
  await field.press(key);
  assert.match(await page.locator('#status').innerText(),/^Entwurf geleert/,key);
  assert.equal(await selected.innerText(),'Auswahl „e“');
  assert.equal(await page.evaluate(()=>navigator.clipboard.readText()),'Ersatz');
 }
 await field.press('Control+z');
 assert.equal(await field.inputValue(),'Ersatz');
 await field.press('Control+a');
 await field.press('Backspace');
 assert.deepEqual(await snapshot(),intact);
 console.log('PASS repeated cut protects ODT selection, clipboard and local draft undo');
 assert.deepEqual(errors,[]);
 console.log('PASS native IME protection, virtual character and word deletion and byte-exact ODT undo and redo');
}finally{await browser.close();}
