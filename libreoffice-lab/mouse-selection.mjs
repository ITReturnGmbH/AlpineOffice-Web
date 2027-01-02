import {pageFixture} from './test-page-layout.mjs';
import {discardPrompt} from './draft-check.mjs';
// Exercise real rendered glyphs, native range verification and exported files.
import {chromium} from 'playwright-core';
import JSZip from 'jszip';
import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/usr/bin/chromium'});
try{
 const page=await browser.newPage({acceptDownloads:true});
 const errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 page.setDefaultTimeout(150000);
 await page.goto('http://127.0.0.1:4173/');
 const field=page.locator('#caret-text'),status=page.locator('#status');
 await page.locator('#init').click();
 await page.waitForFunction(()=>!document.querySelector('#file').disabled);
 const ready=()=>page.waitForFunction(()=>!document.querySelector('#caret-cancel').disabled);
 async function save(){
  const [file]=await Promise.all([page.waitForEvent('download'),field.press('Control+s')]);
  const bytes=await readFile(await file.path());
  await ready();
  return bytes;
 }
 const renderedLines=canvas=>canvas.evaluate(c=>{
   const {width:w,height:h}=c,data=c.getContext('2d').getImageData(0,0,w,h).data,r=c.getBoundingClientRect();
   const result=[];
   for(let y=0;y<h;y++){
    let left=w,right=-1;
    for(let x=0;x<w;x++){
     const k=4*(y*w+x);
     if(data[k]<120&&data[k+3]>200){left=Math.min(left,x);right=x;}
    }
    if(right<left)continue;
    if(!result.length||y>result.at(-1).bottom+2)result.push({top:y,left,right});
    const line=result.at(-1);
    line.left=Math.min(left,line.left);line.right=Math.max(right,line.right);line.bottom=y;
   }
   return result.map(({top,bottom,left,right})=>({x:r.x+(left-2)*r.width/w,
    end:r.x+(right+3)*r.width/w,y:r.y+(top+bottom)/2*r.height/h}));
  });
 // A blank line between identical neighbours has no word to select.
 for(const ext of ['odt','docx']){
  const {makeDocument,readParagraphs}=await pageFixture(ext);
  const canvas=page.locator('#canvas');
  async function load(name,buffer,line){
   await page.locator('#file').setInputFiles({name,buffer,mimeType:'application/octet-stream'});
   await page.waitForFunction(n=>document.querySelector('#filename').innerText===n&&!document.querySelector('#reset').disabled,name);
   await page.evaluate(()=>window.scrollTo(0,0));
   const lines=await renderedLines(canvas);
   assert.equal(lines.length,2);
   const [first,last]=lines;
   const rect=await canvas.boundingBox();
   const y=first.y+line*(last.y-first.y)-rect.y;
   return async delta=>{
    await canvas.click({position:{x:first.x+delta-rect.x,y}});
    assert.equal(await page.evaluate(()=>document.activeElement?.id),'caret-text');
   };
  }
  const buffer=await makeDocument(['Berg','','Berg']);
  const click=await load('Leerzeile.'+ext,buffer,0.5);
  async function submit(value){
   await page.keyboard.insertText(value);
   await field.press('Control+Enter');await ready();
   return status.innerText();
  }
  await click(120);
  assert.match(await submit('Entwurf'),/^Fehler:/);
  assert.equal(await field.inputValue(),'Entwurf');
  await discardPrompt(page,()=>field.press('Escape'),true);
  const [original]=await Promise.all([page.waitForEvent('download'),page.locator('[data-format="'+ext+'"]').click()]);
  assert.deepEqual(await readFile(await original.path()),buffer);
  await ready();
  await click(3);
  const value=ext==='odt'?'Über':'Über\nWien';
  // A collision on the final probe must leave both the file and the
  // draft available. Retry the original at the same click without retyping.
  await page.evaluate(()=>{
   const uuid=crypto.randomUUID.bind(crypto);
   window.probes=0;
   Object.defineProperty(crypto,'randomUUID',{configurable:true,value:()=>++window.probes===2?'Berg':uuid()});
  });
  assert.match(await submit(value),/^Fehler: Einfügeposition nicht bestätigt/);
  assert.equal(await field.inputValue(),value);
  assert.equal(await page.evaluate(()=>{delete crypto.randomUUID;return window.probes;}),2);
  await field.press('Control+Enter');await ready();
  assert.match(await status.innerText(),/^Native /);
  assert.deepEqual(await readParagraphs(page,await save()),['Berg',...value.split('\n'),'Berg']);
  assert.match(await submit('!'),/^Native /);
  const written=await save();
  assert.deepEqual(await readParagraphs(page,written),['Berg',...(value+'!').split('\n'),'Berg']);
  for(let i=0;i<2;i++){await field.press('Control+z');await ready();}
  assert.deepEqual(await save(),buffer);
  for(let i=0;i<2;i++){await field.press('Control+y');await ready();}
  assert.deepEqual(await save(),written);
  await page.locator('#caret-cancel').click();
  console.log('PASS blank paragraph click, continued typing and byte-exact history',ext);
  const edges=await makeDocument(['','Berg','Berg','']);
  for(const first of [false,true]){
   const choose=await load((first?'Anfang.':'Ende.')+ext,edges,first?-1:2);
   await choose(3);
   assert.match(await submit('Österreich'),/^Native /);
   assert.deepEqual(await readParagraphs(page,await save()),[first?'Österreich':'','Berg','Berg',first?'':'Österreich']);
   await field.press('Control+z');await ready();
   assert.deepEqual(await save(),edges);
   await page.locator('#caret-cancel').click();
  }
  console.log('PASS empty first and last paragraph, exact undo',ext);
 }
 // Start with an unmodified ODT whose final body element is a table.
 // Writer adds an empty paragraph on its first save, even for disposable probes.
 {
  const path='qa-output/fixture.odt',canvas=page.locator('#canvas');
  await page.locator('#file').setInputFiles(path);
  await page.waitForFunction(()=>!document.querySelector('#reset').disabled);
  const position=await canvas.evaluate(c=>{
   const {width:w,height:h}=c,data=c.getContext('2d').getImageData(0,0,w,h).data,r=c.getBoundingClientRect();
   const lines=[];
   for(let y=0;y<h;y++){
    let left=w;
    for(let x=0;x<w;x++){
     const i=4*(y*w+x);
     if(data[i]<120&&data[i+3]>200){left=x;break;}
    }
    if(left===w)continue;
    if(!lines.length||lines.at(-1).end<y-2)lines.push({left,start:y});
    const line=lines.at(-1);
    line.left=Math.min(line.left,left);line.end=y;
   }
   const line=lines[2];
   return {x:(line.left-2)*r.width/w,y:(line.start+line.end)*r.height/(2*h)};
  });
  async function press(key,pattern){
   await field.press(key);await ready();
   assert.match(await status.innerText(),pattern);
  }
  await canvas.click({position});
  await press('ArrowRight',/^Einfügemarke/);
  await press('Shift+ArrowLeft',/^Textauswahl/);
  assert.equal(await page.locator('#caret-selection').textContent(),'Auswahl „U“');
  await field.fill('Ö\nU');
  await press('Control+Enter',/^Auswahl ersetzt/);
  const changed=await save();
  const text=execFileSync('python3',['-c',`
from io import BytesIO
from zipfile import ZipFile
from xml.etree import ElementTree as ET
import sys
with ZipFile(BytesIO(sys.stdin.buffer.read())) as z:
    body=ET.fromstring(z.read('content.xml')).find('.//{*}text')
    assert body[-2].tag.endswith('}table') and body[-1].tag.endswith('}p')
    print(chr(10).join(''.join(p.itertext()) for p in body.iterfind('.//{*}p')),end='')
`],{input:changed,encoding:'utf8'});
  assert.equal(text,'AlpineOffice Test\nEmpfaenger MUS TER.\nÖ\nUnveraenderter Absatz.\nArtikel\nMenge 12\n');
  await page.locator('#undo').click();await ready();
  const [restored]=await Promise.all([page.waitForEvent('download'),page.locator('[data-format="odt"]').click()]);
  assert.deepEqual(await readFile(await restored.path()),await readFile(path));
  await ready();
  await canvas.click({position});
  await press('Shift+ArrowRight',/^Textauswahl/);
  await press('Control+i',/^Auswahl formatiert/);
  await page.locator('#undo').click();await ready();
  await canvas.click({position});
  await field.fill('U');
  await press('Control+Enter',/^Native Cursor-Einfügung/);
  await press('Backspace',/^Zeichen am Cursor/);
  await field.press('Escape');
  await page.evaluate(()=>window.scrollTo(0,0));
  console.log('PASS cursor, selection, paragraph replacement, exact undo, formatting and repeated character before final ODT table');
 }
 for(const ext of ['odt','docx']){
  const exportedText=bytes=>execFileSync('python3',['-c',`
from io import BytesIO
from zipfile import ZipFile
from xml.etree import ElementTree as ET
import sys
with ZipFile(BytesIO(sys.stdin.buffer.read())) as archive:
    body=ET.fromstring(archive.read("content.xml" if sys.argv[1]=="odt" else "word/document.xml"))
    ns='{urn:oasis:names:tc:opendocument:xmlns:text:1.0}'
    for node in body.iter(ns+'s'):
        node.text=' '*int(node.get(ns+'c','1'))
    print(chr(10).join("".join(p.itertext()) for p in body.findall(".//{*}p")),end="")
`,ext],{input:bytes,encoding:'utf8'});
  const path='qa-output/blank-single.'+ext;
  await page.locator('#file').setInputFiles(path);
  await page.waitForFunction(name=>document.querySelector('#filename').innerText===name&&
   !document.querySelector('#reset').disabled,'blank-single.'+ext);
  const canvas=page.locator('#canvas');
  const bounds=()=>canvas.evaluate(c=>{
   const {width:w,height:h}=c,data=c.getContext('2d').getImageData(0,0,w,h).data,r=c.getBoundingClientRect();
   let left=w,right=0,top=h,bottom=0;
   for(let i=0;i<data.length;i+=4)if(data[i]<120&&data[i+3]>200){
    const x=i/4%w,y=Math.floor(i/4/w);
    left=Math.min(x,left);right=Math.max(x,right);top=Math.min(top,y);bottom=Math.max(bottom,y);
   }
   return {x:r.x+(left-2)*r.width/w,y:r.y+(top+bottom)/2*r.height/h,end:r.x+(right+3)*r.width/w};
  });
  await page.evaluate(()=>window.scrollTo(0,0));
  let line=await bounds();
  const drag=async(a,b)=>{
   await page.mouse.move(a,line.y);await page.mouse.down();
   await page.mouse.move(b,line.y,{steps:5});await page.mouse.up();
   await ready();
  };
  const baseline=await readFile(path);
  // Delay one real worker request so even fast machines submit the
  // next commands before the first result is available.
  async function holdWorker(){
   await page.evaluate(()=>{
    const send=Worker.prototype.postMessage;
    Worker.prototype.postMessage=function(...args){
     Worker.prototype.postMessage=send;
     window.continueEdit=()=>{delete window.continueEdit;send.apply(this,args);};
    };
   });
  }
  // Select all while the first move is still resolving. An early submit
  // must not insert the replacement at the intermediate cursor.
  for(const key of ['Control+a','Meta+a']){
   await page.mouse.click(line.x,line.y);
   await holdWorker();
   await field.press('ArrowRight');
   await page.waitForFunction(()=>!!window.continueEdit);
   await field.press(key);
   await field.fill('Ersatz');await field.press('Control+Enter');
   await page.evaluate(()=>window.continueEdit());
   await ready();
   assert.match(await status.innerText(),/Ersetzen mit Strg\+Enter bestätigen/);
   assert.equal(await field.inputValue(),'Ersatz');
   assert.equal(await page.locator('#caret-selection').textContent(),'Auswahl „Österreich – Grüße“');
   assert.ok(await page.locator('#undo').isDisabled());
   await field.press('Control+Enter');await ready();
   assert.equal(exportedText(await save()),'Ersatz');
   await field.press('Control+z');await ready();
   assert.ok((await save()).equals(baseline));
   await field.press('Escape');
   await page.evaluate(()=>window.scrollTo(0,0));line=await bounds();
  }
  console.log('PASS queued select all, explicit replacement and exact undo',ext);
  for(const [keys,expected,cancelable=true] of [
   [['ArrowRight','ArrowRight'],'ÖstXerreich – Grüße'],
   [['ArrowLeft','ArrowLeft'],'boundary'],
   [['ArrowRight','Delete'],'blocked'],
   [['ArrowRight','deleteContentBackward'],'blocked'],
   [['deleteWordForward'],'blocked'],
   [['ArrowRight','deleteSoftLineBackward'],'blocked'],
   [['ArrowRight','deleteSoftLineForward'],'blocked'],
   [['ArrowRight','deleteEntireSoftLine'],'blocked'],
   [['ArrowRight','deleteContentBackward'],'blocked',false],
   [['Control+a','deleteHardLineBackward'],'blocked'],
   [Array(9).fill('ArrowRight'),'blocked'],
   [['Control+a','Escape'],'ÖXsterreich – Grüße'],
   [['ArrowRight','Escape'],'ÖXsterreich – Grüße']
  ]){
   await page.mouse.click(line.x,line.y);
   await holdWorker();
   await field.press('ArrowRight');
   await page.waitForFunction(()=>!!window.continueEdit);
   for(const key of keys){
    if(!key.startsWith('delete'))await field.press(key);
    else assert.equal(await field.evaluate((el,[inputType,cancelable])=>{
     const event=new InputEvent('beforeinput',{inputType,bubbles:true,cancelable});
     // Chromium drops this Input Events Level 2 type in the constructor.
     // Exercise our handler only, without claiming native keyboard support.
     if(inputType==='deleteEntireSoftLine'&&!event.inputType)
      Object.defineProperty(event,'inputType',{value:inputType});
     return el.dispatchEvent(event);
    },[key,cancelable]),!cancelable);
   }
   if(expected==='blocked')assert.ok(await page.getByText(/^Zu viele oder nicht unterstützte/).isVisible());
   await field.fill('X');await field.press('Control+Enter');
   await page.evaluate(()=>window.continueEdit());
   await ready();
   if(['blocked','boundary'].includes(expected)){
    if(expected==='boundary')assert.match(await status.innerText(),/^Fehler: Absatzgrenze/);
    assert.equal(await field.inputValue(),'X');
    assert.ok(await page.locator('#undo').isDisabled());
    const deleted=keys.some(key=>key.startsWith('delete'));
    if(deleted){
     assert.match(await status.innerText(),/Ausstehende Tasten verworfen/);
     assert.ok(await page.locator('#caret-selection').isHidden());
    }
    if(expected==='boundary'||keys.includes('deleteSoftLineBackward')){
     await page.getByText(/^Cursorbewegung nicht übernommen/).waitFor();
     await field.press('Control+s');
     const saved=page.waitForEvent('download');
     await page.locator('#rescue-draft').click();
     const zip=await JSZip.loadAsync(await readFile(await (await saved).path()),{checkCRC32:true});
     assert.equal(await zip.file('Entwurf.txt').async('string'),'X');
     assert.deepEqual(await zip.file('Arbeitskopie.'+ext).async('nodebuffer'),baseline);
     assert.match(await zip.file('Hinweise.txt').async('string'),/Zielposition noch nicht bestätigt/);
     await ready();
    }
    if(deleted){
     // Only the first verified step may survive. Confirm explicitly,
     // verify the insertion location in the file, then restore the bytes.
     await field.press('Control+Enter');await ready();
     assert.equal(exportedText(await save()),'ÖXsterreich – Grüße');
     await field.press('Control+z');await ready();
    }else await field.fill('');
   }else{
    assert.equal(await field.inputValue(),'');
    assert.equal(exportedText(await save()),expected);
    await field.press('Control+z');await ready();
   }
   assert.ok((await save()).equals(baseline));
   await field.press('Escape');
   await page.evaluate(()=>window.scrollTo(0,0));line=await bounds();
  }
  console.log('PASS rapid cursor steps, boundary, blocked delete, overflow and Escape',ext);
  // Before the first Ö both "Ö|Ö" and "ÖÖ|" produce the same text.
  // Never apply a queued keystroke at a guessed boundary.
  for(const collide of [true,false]){
   await page.mouse.click(line.x+3,line.y);
   if(collide)await page.evaluate(()=>{
    const uuid=crypto.randomUUID.bind(crypto);
    window.probes=0;
    Object.defineProperty(crypto,'randomUUID',{configurable:true,value:()=>++window.probes===2?'Ö':uuid()});
   });
   await holdWorker();
   await field.fill('Ö');await field.press('Control+Enter');
   await field.fill('X');await field.press('Control+Enter');
   await page.waitForFunction(()=>!!window.continueEdit);
   assert.ok(await page.getByText(/^Eingabe vorgemerkt/).isVisible());
   await page.evaluate(()=>window.continueEdit());
   await ready();
   if(collide){
    assert.equal(await page.evaluate(()=>{delete crypto.randomUUID;return window.probes;}),2);
    assert.match(await status.innerText(),/^Fehler: Einfügeposition nicht bestätigt/);
    assert.equal(await field.inputValue(),'ÖX');
    assert.equal(await page.locator('#undo').isDisabled(),true);
    await discardPrompt(page,()=>field.press('Escape'),true);
   }else{
    assert.equal(await field.isVisible(),true);
    assert.equal(await field.inputValue(),'');
    assert.equal(exportedText(await save()),'ÖXÖsterreich – Grüße');
    await field.press('Control+z');await ready();
    assert.equal(exportedText(await save()),'ÖÖsterreich – Grüße');
    await field.press('Control+z');await ready();
   }
   const [file]=await Promise.all([page.waitForEvent('download'),page.locator('[data-format="'+ext+'"]').click()]);
   assert.ok((await readFile(await file.path())).equals(baseline));
   await ready();await page.evaluate(()=>window.scrollTo(0,0));line=await bounds();
  }
  console.log('PASS repeated first input, failed cursor check, queued continuation and two undos',ext);
  // No insertion or selection before the first key. Clicks in the
  // whitespace beyond the last glyph must never erase the last letter.
  for(const [x,key,expect] of [
   [line.x,'Delete','sterreich – Grüße'],[line.end,'Backspace','Österreich – Grüß'],
   [line.x,'Shift+ArrowRight'],[line.end,'ArrowLeft'],[line.end+90,'Backspace']
  ]){
   await page.mouse.click(x,line.y);
   await field.press(key);await ready();
   if(expect){
    assert.match(await status.innerText(),/^Zeichen am Cursor/);
    assert.equal(exportedText(await save()),expect);
    await field.press('Control+z');await ready();
   }else if(key==='Shift+ArrowRight'){
    assert.equal(await page.locator('#caret-selection').innerText(),'Auswahl „Ö“');
   }else if(key==='ArrowLeft'){
    assert.match(await status.innerText(),/^Einfügemarke um ein Zeichen/);
   }else assert.match(await status.innerText(),/^Fehler: Position nicht eindeutig/);
   assert.ok((await save()).equals(baseline),key+' changed the original');
   await field.press('Escape');
   await page.evaluate(()=>window.scrollTo(0,0));
   line=await bounds();
  }
  console.log('PASS first cursor key after click, undo and margin protection',ext);
  const step=async(key,pattern)=>{
   await field.press(key);await ready();
   const message=await status.innerText();
   if(pattern)assert.match(message,pattern);
  };
  await page.mouse.click(line.x,line.y);
  await step('ArrowRight',/^Einfügemarke/);
  await field.fill('Wien\nGraz');
  await step('Control+Enter',/^Native/);
  const split=await save();
  assert.equal(exportedText(split),'ÖWien\nGrazsterreich – Grüße');
  await step('Backspace',/^Zeichen am Cursor/);
  assert.equal(exportedText(await save()),'ÖWien\nGrasterreich – Grüße');
  await step('Control+z');
  assert.ok((await save()).equals(split));
  await step('Control+ArrowUp',/^Einfügemarke/);
  await step('Control+ArrowUp',/^Einfügemarke im benachbarten Absatz/);
  await step('Control+ArrowDown',/^Einfügemarke am Absatzende/);
  await step('Control+Shift+ArrowDown',/^Textauswahl/);
  assert.equal(await page.locator('#caret-selection').textContent(),'Auswahl „\nGrazsterreich – Grüße“');
  await step('ArrowLeft',/^Auswahl aufgehoben/);
  await step('Control+ArrowDown',/^Einfügemarke im benachbarten Absatz/);
  await step('Control+ArrowUp',/^Einfügemarke am Absatzanfang/);
  await step('Control+Shift+ArrowUp',/^Textauswahl/);
  assert.equal(await page.locator('#caret-selection').textContent(),'Auswahl „ÖWien\n“');
  assert.ok((await save()).equals(split));
  await field.fill('Berg\n');
  await step('Control+Enter',/^Auswahl ersetzt/);
  assert.equal(exportedText(await save()),'Berg\nGrazsterreich – Grüße');
  await step('Control+z');
  assert.ok((await save()).equals(split));
  console.log('PASS native adjacent paragraph jumps, selection both ways, replacement and exact undo',ext);
  await step('Backspace',/^Absätze verbunden/);
  assert.equal(exportedText(await save()),'ÖWienGrazsterreich – Grüße');
  await step('Control+z');
  assert.ok((await save()).equals(split));
  await step('ArrowLeft',/^Einfügemarke im/);
  await step('ArrowLeft',/^Einfügemarke/);
  for(let i=0;i<3;i++)await step('Shift+ArrowRight',/^Textauswahl/);
  assert.equal(await page.locator('#caret-selection').textContent(),'Auswahl „n\nG“');
  assert.ok(await page.locator('#caret-selection').isVisible());
  await field.fill('X');
  await step('Control+Enter',/^Auswahl ersetzt/);
  const replaced=await save();
  assert.equal(exportedText(replaced),'ÖWieXrazsterreich – Grüße');
  await writeFile('qa-output/paragraph-replaced.'+ext,replaced);
  await step('Control+z');
  assert.ok((await save()).equals(split));
  await step('Control+y');
  assert.ok((await save()).equals(replaced));
  console.log('PASS native paragraph join, selection, replacement and undo/redo',ext);
  await step('Control+z');
  for(const block of ['X\n\nÖ','\nTirol\n','\n']){
   for(let i=0;i<3;i++)await step('Shift+ArrowRight',/^Textauswahl/);
   assert.equal(await page.locator('#caret-selection').textContent(),'Auswahl „n\nG“');
   await field.fill(block);
   await step('Control+Enter',/^Auswahl ersetzt/);
   const multiline=await save();
   assert.equal(exportedText(multiline),'ÖWie'+block+'razsterreich – Grüße');
   if(block==='X\n\nÖ')await writeFile('qa-output/block-replaced.'+ext,multiline);
   await field.fill('Z');
   await step('Control+Enter',/^Native/);
   assert.equal(exportedText(await save()),'ÖWie'+block+'Zrazsterreich – Grüße');
   await step('Control+z');
   assert.ok((await save()).equals(multiline));
   await step('Control+z');
   assert.ok((await save()).equals(split));
   await step('Control+y');
   assert.ok((await save()).equals(multiline));
   await step('Control+z');
  }
  console.log('PASS multiline replacement, continued typing and undo/redo',ext);
  await field.press('Escape');
  for(const reverse of [false,true]){
   await page.evaluate(()=>window.scrollTo(0,0));
   const lines=await renderedLines(canvas);
   assert.equal(lines.length,2);
   const from=lines[0],to={x:lines[1].end,y:lines[1].y};
   const [a,b]=reverse?[to,from]:[from,to];
   await page.mouse.move(a.x,a.y);await page.mouse.down();
   await page.mouse.move(b.x,b.y,{steps:5});await page.mouse.up();await ready();
   assert.equal(await status.innerText(),'Textauswahl geprüft.');
   assert.equal(await page.locator('#caret-selection').textContent(),'Auswahl „ÖWien\nGrazsterreich – Grüße“');
   assert.ok((await save()).equals(split));
   if(!reverse)await field.press('Escape');
  }
  await field.fill('Alpen\nBüro');
  await step('Control+Enter',/^Auswahl ersetzt/);
  assert.equal(exportedText(await save()),'Alpen\nBüro');
  await step('Control+z');
  assert.ok((await save()).equals(split));
  console.log('PASS forward and backward paragraph drag, multiline replacement and exact undo',ext);
  await step('Control+z');
  assert.ok((await save()).equals(baseline));
  await field.press('Escape');
  await page.evaluate(()=>window.scrollTo(0,0));line=await bounds();
  for(const [a,b] of [[line.x,line.end],[line.end,line.x]]){
   await drag(a,b);
   assert.equal(await status.innerText(),'Textauswahl geprüft.');
   assert.equal(await page.locator('#caret-selection').innerText(),'Auswahl „Österreich – Grüße“');
   const mark=await page.locator('#selection-boxes span').boundingBox();
   assert.ok(mark&&Math.abs(mark.x-line.x)<6&&Math.abs(mark.x+mark.width-line.end)<6);
   assert.equal(await page.evaluate(()=>document.activeElement.id),'caret-text');
  }
  // The reverse drag ends before Ö. Shrink and restore it from that end.
  await field.press('Shift+ArrowRight');await ready();
  assert.equal(await page.locator('#caret-selection').innerText(),'Auswahl „sterreich – Grüße“');
  await field.press('Shift+ArrowLeft');await ready();
  assert.equal(await page.locator('#caret-selection').innerText(),'Auswahl „Österreich – Grüße“');
  await field.press('ArrowRight');await ready();
  await field.press('Control+Shift+ArrowLeft');await ready();
  assert.equal(await page.locator('#caret-selection').innerText(),'Auswahl „Grüße“');
  await page.context().grantPermissions(['clipboard-read','clipboard-write']);
  await page.evaluate(()=>{
   Object.defineProperty(navigator.clipboard,'writeText',{configurable:true,value:async()=>{
    throw new DOMException('Denied','NotAllowedError');
   }});
  });
  await field.press('Control+x');await ready();
  assert.match(await status.innerText(),/^Fehler: Ausschneiden nicht möglich/);
  assert.equal(await page.locator('#caret-selection').innerText(),'Auswahl „Grüße“');
  assert.deepEqual(await save(),await readFile(path));
  await page.evaluate(()=>delete navigator.clipboard.writeText);
  await field.press('Control+x');await ready();
  assert.match(await status.innerText(),/^Auswahl als Text ausgeschnitten/);
  assert.equal(await page.evaluate(()=>navigator.clipboard.readText()),'Grüße');
  assert.equal(exportedText(await save()),'Österreich – ');
  await field.press('Control+v');
  await page.waitForFunction(()=>document.querySelector('#caret-text').value==='Grüße',null,{timeout:5000});
  await field.press('Control+Enter');await ready();
  assert.equal(exportedText(await save()),'Österreich – Grüße');
  for(let i=0;i<2;i++){await field.press('Control+z');await ready();}
  assert.deepEqual(await save(),await readFile(path));
  console.log('PASS denied clipboard, cut, paste, verified export and two undos',ext);
  async function download(){
   const [file]=await Promise.all([page.waitForEvent('download'),page.locator('[data-format="'+ext+'"]').click()]);
   const bytes=await readFile(await file.path());
   await ready();
   return bytes;
  }
  async function history(id){
   await page.locator('#'+id).click();await ready();
   assert.equal(await status.innerText(),'Dokumentstand wiederhergestellt.');
  }
  for(const key of ['b','i','u']){
   await drag(line.end,line.x);
   await field.press('ArrowRight');await ready();
   await field.press('Control+Shift+ArrowLeft');await ready();
   assert.equal(await page.locator('#caret-selection').innerText(),'Auswahl „Grüße“');
   const format=async()=>{
    await field.press('Control+'+key);await ready();
    assert.match(await status.innerText(),/^Auswahl formatiert/);
    const bytes=await download();
    assert.equal(exportedText(bytes),'Österreich – Grüße');
    await page.evaluate(()=>window.scrollTo(0,0));line=await bounds();
    return bytes;
   };
   const partial=await format();
   await drag(line.x,line.end);
   assert.equal(await status.innerText(),'Textauswahl geprüft.');
   const complete=await format();
   await writeFile('qa-output/mixed-'+key+'.'+ext,complete);
   await history('undo');
   assert.deepEqual(await download(),partial);
   await history('redo');
   assert.deepEqual(await download(),complete);
   for(let i=0;i<2;i++){await history('undo');}
   assert.deepEqual(await download(),await readFile(path));
   await page.evaluate(()=>window.scrollTo(0,0));line=await bounds();
   console.log('PASS mixed direct formatting, undo and redo',key,ext);
  }
  await drag(line.end,line.x);
  assert.equal(await status.innerText(),'Textauswahl geprüft.');
  await field.fill('Grüße aus Wien');
  await drag(line.x,line.end);
  assert.match(await status.innerText(),/^Offene Texteingabe/);
  assert.equal(await field.inputValue(),'Grüße aus Wien');
  await field.press('Control+Enter');await ready();
  assert.match(await status.innerText(),/^Auswahl ersetzt/);
  const edited=await save();
  assert.equal(exportedText(edited),'Grüße aus Wien');
  await field.press('Control+z');await ready();
  assert.deepEqual(await save(),await readFile(path));
  await field.press('Control+y');await ready();
  assert.deepEqual(await save(),edited);
  console.log('PASS mouse selection both ways, draft protection, replacement, exact undo and redo',ext);
  await field.press('Escape');
  await page.evaluate(()=>window.scrollTo(0,0));line=await bounds();
  // Locate the two identical words from opposite ends of the same line.
  await drag(line.x,line.end);
  await field.fill('Wien Wien');await field.press('Control+Enter');await ready();
  const repeated=await save();
  assert.equal(exportedText(repeated),'Wien Wien');
  for(const second of [false,true]){
   await field.press('Escape');
   await page.evaluate(()=>window.scrollTo(0,0));
   line=await bounds();
   const middle=(line.x+line.end)/2;
   await drag(second?line.end:line.x,middle+(second?2:-2));
   assert.equal(await status.innerText(),'Textauswahl geprüft.');
   assert.equal(await page.locator('#caret-selection').innerText(),'Auswahl „Wien“');
   assert.ok((await save()).equals(repeated));
   await field.fill('Linz');await field.press('Control+Enter');await ready();
   assert.match(await status.innerText(),/^Auswahl ersetzt/);
   assert.equal(exportedText(await save()),second?'Wien Linz':'Linz Wien');
   await field.press('Control+z');await ready();
   assert.ok((await save()).equals(repeated));
  }
  console.log('PASS repeated words, both drag directions, replacement and exact undo',ext);
  await field.press('Escape');
  await page.evaluate(()=>window.scrollTo(0,0));line=await bounds();
  await drag(line.x,line.end);
  assert.equal(await status.innerText(),'Textauswahl geprüft.');
  const pair='Wien\nGraz',both=pair+'\n'+pair;
  await field.fill(both);await step('Control+Enter',/^Auswahl ersetzt/);
  const pairs=await save();
  assert.equal(exportedText(pairs),both);
  for(const second of [false,true]){
   await field.press('Escape');
   await page.evaluate(()=>window.scrollTo(0,0));
   const lines=await renderedLines(canvas);
   assert.equal(lines.length,4);
   const from=lines[second?2:0],last=lines[second?3:1];
   const to={x:last.end,y:last.y};
   const [a,b]=second?[to,from]:[from,to];
   await page.mouse.move(a.x,a.y);await page.mouse.down();
   await page.mouse.move(b.x,b.y,{steps:5});await page.mouse.up();await ready();
   assert.equal(await status.innerText(),'Textauswahl geprüft.');
   assert.equal(await page.locator('#caret-selection').textContent(),'Auswahl „'+pair+'“');
   assert.ok((await save()).equals(pairs));
   await field.fill('Linz');await step('Control+Enter',/^Auswahl ersetzt/);
   assert.equal(exportedText(await save()),second?pair+'\nLinz':'Linz\n'+pair);
   await step('Control+z');
   assert.ok((await save()).equals(pairs));
  }
  console.log('PASS repeated paragraph pairs, isolated replacement and exact undo',ext);
  await field.press('Escape');
  async function selectPair(styled){
   await page.evaluate(()=>window.scrollTo(0,0));
   const lines=await renderedLines(canvas);
   await page.mouse.move(lines[3].end,lines[3].y);await page.mouse.down();
   await page.mouse.move(lines[2].x,lines[2].y,{steps:5});await page.mouse.up();await ready();
   assert.equal(await status.innerText(),'Textauswahl geprüft.');
   await step('Shift+ArrowRight',/^Textauswahl/);
   assert.equal(await page.locator('#caret-selection').textContent(),(styled?'Kopieren oder formatieren – ':'')+'Auswahl „ien\nGraz“');
   assert.ok(await page.locator('#selection-tools').isVisible());
   assert.equal(await field.evaluate(el=>el.readOnly),styled);
  }
  for(const key of ['b','i','u']){
   await selectPair(false);
   await step('Control+'+key,/^Auswahl formatiert/);
   const formatted=await download();
   assert.equal(exportedText(formatted),both);
   await writeFile('qa-output/paragraph-format-'+key+'.'+ext,formatted);
   await history('undo');assert.deepEqual(await download(),pairs);
   await history('redo');assert.deepEqual(await download(),formatted);
   await history('undo');assert.deepEqual(await download(),pairs);
   console.log('PASS partial formatting across repeated paragraphs and exact undo/redo',key,ext);
  }
  let previous=pairs;
  for(const [index,key] of ['b','i','u','b'].entries()){
   await selectPair(index>0);
   if(index===1){
    await step('Delete',/^Fehler: Formatierte Absatzgrenze/);
    await step('Control+x',/^Fehler: Formatierte Absatzgrenze/);
    assert.deepEqual(await save(),previous);
   }
   await step('Control+'+key,/^Auswahl formatiert/);
   previous=await download();
   assert.equal(exportedText(previous),both);
   if(index>=2)await writeFile('qa-output/combined-'+index+'.'+ext,previous);
  }
  for(let i=0;i<4;i++)await history('undo');
  assert.deepEqual(await download(),pairs);
  console.log('PASS combine paragraph styles, remove bold, protected delete and exact undo',ext);
 }
 await page.getByRole('button',{name:'Neues Textdokument',exact:true}).click();
 await ready();
 const canvas=page.locator('#canvas');
 await canvas.click({position:{x:110,y:100}});
 await field.fill('Wien Wien\nGraz');
 await field.press('Control+Enter');await ready();
 assert.match(await status.innerText(),/^Native/);
 const original=await save();
 await field.press('Escape');
 for(const crossParagraph of [false,true]){
  await page.evaluate(()=>window.scrollTo(0,0));
  const lines=await renderedLines(canvas);
  assert.equal(lines.length,2);
  // Force a marker collision. A failed position proof must leave no selection.
  if(!crossParagraph)await page.evaluate(()=>Object.defineProperty(crypto,'randomUUID',{
   configurable:true,value:()=>{window.markerRequested=true;return 'Wien';}
  }));
  const end=crossParagraph?{x:lines[1].end,y:lines[1].y}:{x:(lines[0].x+lines[0].end)/2-2,y:lines[0].y};
  assert.equal(await page.evaluate(({x,y})=>document.elementFromPoint(x,y)?.id,lines[0]),'canvas');
  await page.mouse.move(lines[0].x,lines[0].y);await page.mouse.down();
  await page.mouse.move(end.x,end.y,{steps:5});await page.mouse.up();await ready();
  if(crossParagraph){
   assert.equal(await status.innerText(),'Textauswahl geprüft.');
   assert.equal(await page.locator('#caret-selection').textContent(),'Auswahl „Wien Wien\nGraz“');
   await field.press('Escape');
  }else assert.match(await status.innerText(),/^Fehler: Bitte eindeutigen Text/);
  if(!crossParagraph)assert.equal(await page.evaluate(()=>{
   delete crypto.randomUUID;return window.markerRequested;
  }),true);
  assert.equal(await field.isVisible(),false);
  const [file]=await Promise.all([page.waitForEvent('download'),page.locator('[data-format="odt"]').click()]);
  assert.deepEqual(await readFile(await file.path()),original);
  await ready();
 }
 console.log('PASS marker collision and paragraph crossing leave ODT unchanged');
 assert.deepEqual(errors,[]);
}finally{await browser.close();}
