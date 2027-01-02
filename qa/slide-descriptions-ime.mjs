// Use the native Slides export from suite-030/qa.mjs to test the PPTX editor.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
const require=createRequire(new URL('../office-modules-lab/package.json',import.meta.url));
const {chromium}=require('playwright-core'),Zip=require('jszip');
const bytes=await readFile(new URL('../suite-030/results/picture.pptx',import.meta.url));
const original=await Zip.loadAsync(bytes);
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/usr/bin/chromium'});
try{
 const page=await browser.newPage({acceptDownloads:true,viewport:{width:390,height:844},hasTouch:true,serviceWorkers:'block'});
 const errors=[],downloads=[];
 page.on('pageerror',err=>errors.push(err.message));
 page.on('dialog',dialog=>dialog.accept());
 page.on('download',item=>downloads.push(item));
 const session=await page.context().newCDPSession(page);
 const alt=page.getByLabel('Alternativtext Bild 1',{exact:true});
 const note=page.getByLabel('Notiz 1',{exact:true});
 const save=page.getByRole('button',{name:'PPTX-Kopie herunterladen',exact:true});
 async function open(buffer){
  await page.goto('http://127.0.0.1:4181/');
  const picker=page.waitForEvent('filechooser');
  await page.getByRole('button',{name:/Öffnen/}).first().tap();
  await (await picker).setFiles({name:'Panorama.pptx',buffer,mimeType:'application/vnd.openxmlformats-officedocument.presentationml.presentation'});
  await alt.waitFor();
  assert.equal(await note.inputValue(),'Geheime Bildnotiz');
 }
 async function exportCopy(changed){
  const download=page.waitForEvent('download');
  await alt.press('Control+s');
  const copy=await readFile(await (await download).path());
  const output=await Zip.loadAsync(copy,{checkCRC32:true});
  assert.deepEqual(Object.keys(output.files).sort(),Object.keys(original.files).sort());
  for(const [name,file] of Object.entries(original.files)){
   if(file.dir||changed&&name==='ppt/slides/slide1.xml')continue;
   assert.deepEqual(await output.file(name).async('nodebuffer'),await file.async('nodebuffer'),name);
  }
  return copy;
 }
 await open(bytes);
 const initial='Der Berg "Blau" & See';
 assert.equal(await alt.inputValue(),initial);
 await alt.tap();await alt.press('Control+End');
 await session.send('Input.imeSetComposition',{text:'ゆき',selectionStart:2,selectionEnd:2});
 assert.ok(await save.isDisabled());
 assert.equal(await alt.evaluate(el=>el.dispatchEvent(new KeyboardEvent('keydown',{
  bubbles:true,cancelable:true,key:'s',ctrlKey:true,isComposing:true
 }))),false);
 await session.send('Input.insertText',{text:'雪'});
 assert.equal(await alt.inputValue(),initial+'雪');
 assert.ok(await save.isEnabled());
 await alt.press('Control+z');
 assert.equal(await alt.inputValue(),initial);
 await exportCopy(false);
 await alt.press('Control+y');
 const copy=await exportCopy(true);
 await open(copy);
 assert.equal(await alt.inputValue(),initial+'雪');
 assert.equal(downloads.length,2);
 assert.deepEqual(errors,[]);
 console.log('PASS native PPTX description, IME, save guard, exact undo, redo, notes and reimport');
}finally{await browser.close();}
