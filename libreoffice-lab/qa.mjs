import {discardPrompt} from './draft-check.mjs';
import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
import JSZip from 'jszip';
import {readFile,mkdir} from 'node:fs/promises';
const out='qa-output';await mkdir(out,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
const failures=[];
try{
 const page=await browser.newPage({locale:'de-AT',acceptDownloads:true,hasTouch:true,viewport:{width:1200,height:850}});page.setDefaultTimeout(45000);
 page.on('pageerror',e=>console.error('Page error',e.message));
 page.on('requestfailed',r=>console.error('Failed asset',r.url(),r.failure()?.errorText));
 page.on('console',m=>{if(m.type()==='error')console.error('Browser error',m.text().slice(0,500));});
 await page.goto('http://127.0.0.1:4173/');
 assert.equal(await page.evaluate(()=>crossOriginIsolated),true);
 async function continueFrom(text,erase=false){
  const field=page.locator('#caret-text');
  assert.equal(await field.isVisible(),true,'no native insertion position');
  await page.waitForFunction(()=>document.activeElement?.id==='caret-text'&&!document.activeElement.disabled,null,{timeout:5000});
  assert.equal(await field.inputValue(),'');
  const marker=page.locator('#caret-marker');
  // The keyboard or a taller editing form can scroll the viewport. Read
  // both rectangles in the same frame and measure on the rendered page.
  const onPage=()=>marker.evaluate(node=>{
   const box=node.getBoundingClientRect();
   const canvas=document.querySelector('#canvas').getBoundingClientRect();
   return {x:box.left-canvas.left,y:box.top-canvas.top,height:box.height,
    page:document.querySelector('#pages').textContent};
  });
  const start=await onPage();
  assert.ok(start&&start.height>0);
  for(const key of erase?['ArrowLeft','ArrowRight']:['ArrowLeft','ArrowRight','Control+ArrowLeft','Control+ArrowRight']){
   const x=(await onPage()).x;
   await page.keyboard.press(key);
   await page.waitForFunction(()=>/^(Einfügemarke|Fehler:)/.test(document.querySelector('#status').textContent));
   assert.match(await page.locator('#status').innerText(),/^Einfügemarke/);
   const delta=(await onPage()).x-x;
   assert.ok(key.endsWith('ArrowLeft')?delta<0:delta>0);
   if(key.startsWith('Control'))assert.ok(Math.abs(delta)>10);
  }
  assert.ok(Math.abs((await onPage()).x-start.x)<1);
  if(erase){
   for(const key of ['ArrowLeft','Delete','Backspace']){
    await page.keyboard.press(key);
    await page.waitForFunction(()=>/^(Einfügemarke|Zeichen am Cursor|Fehler:)/.test(document.querySelector('#status').textContent));
    assert.match(await page.locator('#status').innerText(),key==='ArrowLeft'?/^Einfügemarke/:/^Zeichen am Cursor/);
   }
  }
  const insertionX=(await onPage()).x;
  await page.keyboard.insertText(text);
  await page.keyboard.press('Control+Enter');
  await page.waitForFunction(()=>/^(Native Cursor-Einfügung verifiziert|Fehler:)/.test(document.querySelector('#status').textContent));
  assert.match(await page.locator('#status').innerText(),/Native Cursor-Einfügung verifiziert/);
  const end=await onPage();
  assert.ok(end&&end.page===start.page&&end.x>insertionX&&Math.abs(end.y-start.y)<2,`cursor should advance on this line: ${JSON.stringify({start,insertionX,end})}`);
 }
 async function download(format,filename){
  const download=page.waitForEvent('download',{timeout:45000});
  await page.getByRole('button',{name:format,exact:true}).click();
  const failure=page.waitForFunction(()=>document.querySelector('#status').textContent.startsWith('Fehler:'),null,{timeout:45000}).then(async()=>{throw Error(await page.locator('#status').innerText());});
  const d=await Promise.race([download,failure]);await d.saveAs(out+'/'+filename);
  await page.waitForFunction(()=>!document.querySelector('[data-format="pdf"]').disabled);
 }
 // A blocked read may trigger one worker restart. Wait for the app's own
 // terminal state rather than retrying a timed-out document in the test.
 async function waitForInspection(success){
  await page.waitForFunction(([selector,expected])=>{
   const status=document.querySelector('#status').textContent;
   return status.startsWith('Fehler:')||document.querySelector(selector).textContent.startsWith(expected);
  },success,{timeout:240000});
 }
 async function coldOpen(file){
  await page.getByRole('button',{name:'LibreOffice-Technologie starten',exact:true}).click();
  await page.waitForFunction(()=>!document.querySelector('#file').disabled||document.querySelector('#status').textContent.startsWith('Fehler:'),null,{timeout:180000});
  assert.match(await page.locator('#status').innerText(),/bereit/);
  console.log('PASS native WASM initialization for '+file);
  await page.locator('#file').setInputFiles(out+'/'+file);
  await waitForInspection(['#filename',file]);
  assert.match(await page.locator('#status').innerText(),/^Dokument geöffnet\./);
 }
 const suite=process.env.WRITER_SUITE||'all';
 assert.ok(['all','editing','long','portable'].includes(suite));
 if(suite==='all'||suite==='editing'){
 await coldOpen('fixture.odt');
 const pixels=await page.locator('#canvas').evaluate(c=>Array.from(c.getContext('2d').getImageData(0,0,c.width,c.height).data).filter((v,i)=>i%4===0&&v<100).length);
 assert.ok(pixels>100,'Rendered page should contain text');console.log('PASS native ODT rendering');
 await download('DOCX','original.docx');
 await download('PDF','original.pdf');
 assert.equal((await readFile(out+'/original.pdf')).subarray(0,5).toString(),'%PDF-');
 console.log('PASS native DOCX and PDF export');
 await page.locator('#file').setInputFiles(out+'/original.docx');
 await page.waitForFunction(()=>document.querySelector('#filename').textContent==='original.docx'||document.querySelector('#status').textContent.startsWith('Fehler:'));
 assert.match(await page.locator('#status').innerText(),/Dokument geöffnet/);
 console.log('PASS native DOCX import');
 await page.getByRole('button',{name:'Native Bearbeitung prüfen',exact:true}).click();
 await page.waitForFunction(()=>/^(Native Editor-Sitzung|Fehler:)/.test(document.querySelector('#status').textContent));
 assert.match(await page.locator('#status').innerText(),/erfolgreich gelesen/);
 console.log('PASS native editor session structure and close');
 try{
 await page.locator('#replacement').fill('Native AlpineWriter Probe');
 await page.getByRole('button',{name:'Ersten Absatz nativ ersetzen (Test)',exact:true}).click();
 await page.waitForFunction(()=>/^(Native Absatzänderung verifiziert|Fehler:)/.test(document.querySelector('#status').textContent));
 assert.match(await page.locator('#status').innerText(),/Native Absatzänderung verifiziert/);
 await download('DOCX','native-edited.docx');
 await download('PDF','native-edited.pdf');
 console.log('PASS native paragraph replacement and verified save');
 }catch(e){failures.push('Native DOCX edit: '+e.message);console.error('FAIL '+failures.at(-1));await download('DOCX','native-rejected.docx');assert.deepEqual(await readFile(out+'/native-rejected.docx'),await readFile(out+'/original.docx'));}
 await page.getByRole('button',{name:'Original wiederherstellen'}).click();
 await page.waitForFunction(()=>document.querySelector('#status').textContent==='Original wiederhergestellt.');
 // Verified insertion into a unique existing anchor; keep original intact on failure.
 try{
  await page.locator('#insert-anchor').fill('MUS TER');
  await page.locator('#insert-value').fill(' Ergänzung');
  await page.getByRole('button',{name:'Text nativ einfügen',exact:true}).click();
  await page.waitForFunction(()=>/^(Native Texteinfügung verifiziert|Fehler:)/.test(document.querySelector('#status').textContent));
  assert.match(await page.locator('#status').innerText(),/Native Texteinfügung verifiziert/);
  await download('DOCX','native-insert-anchor.docx');
  console.log('PASS native insertion after unique anchor');
 }catch(e){failures.push('Native insertion after anchor: '+e.message);console.error('FAIL '+failures.at(-1));}
 await page.getByRole('button',{name:'Original wiederherstellen'}).click();
 await page.waitForFunction(()=>document.querySelector('#status').textContent==='Original wiederhergestellt.');
 // Insert before a uniquely identifiable literal, then verify the saved native DOCX.
 try{
  await page.locator('#insert-anchor').fill('MUS TER');
  await page.locator('#insert-side').selectOption('before');
  await page.locator('#insert-value').fill('NEU ');
  await page.getByRole('button',{name:'Text nativ einfügen',exact:true}).click();
  await page.waitForFunction(()=>/^(Native Texteinfügung verifiziert|Fehler:)/.test(document.querySelector('#status').textContent));
  assert.match(await page.locator('#status').innerText(),/Native Texteinfügung verifiziert/);
  await download('DOCX','native-insert-before.docx');
  console.log('PASS native insertion before unique anchor');
 }catch(e){failures.push('Native insertion before anchor: '+e.message);console.error('FAIL '+failures.at(-1));}
 await page.getByRole('button',{name:'Original wiederherstellen'}).click();
 await page.waitForFunction(()=>document.querySelector('#status').textContent==='Original wiederhergestellt.');
 // Native text in a later paragraph, using verified cursor movement.
 try{
  await page.locator('#find').fill('MUS TER');await page.locator('#replacement').fill('Native Empfaenger');
  await page.getByRole('button',{name:'Nativ ersetzen (Vorschau)',exact:true}).click();
  await page.waitForFunction(()=>/^(Native Textänderung verifiziert|Fehler:)/.test(document.querySelector('#status').textContent));
  assert.match(await page.locator('#status').innerText(),/Native Textänderung verifiziert/);
  await download('DOCX','native-literal.docx');console.log('PASS native literal replacement in later paragraph');
 }catch(e){failures.push('Native literal: '+e.message);console.error('FAIL '+failures.at(-1));}
 await page.locator('#reset').click();await page.waitForFunction(()=>document.querySelector('#status').textContent==='Original wiederhergestellt.');
 // On-page single click opens a native point-insertion field rather than
 // replacing a complete word. Export is independently inspected in verify.py.
 try{
  const xy=await page.locator('#canvas').evaluate(c=>{
   const {width:w,height:h}=c,data=c.getContext('2d').getImageData(0,0,w,h).data,r=c.getBoundingClientRect();
   const dark=(x,y)=>{const k=(y*w+x)*4;return data[k]<100&&data[k+1]<100&&data[k+2]<100&&data[k+3]>200};
   for(let y=10;y<h;y++){let first=-1,n=0;for(let x=10;x<w-10;x++)if(dark(x,y)){n++;if(first<0)first=x;}
    if(n>=4)return {x:(first+8)*r.width/w,y:y*r.height/h};}
   throw Error('No editable page text pixels');
  });
  await page.locator('#canvas').click({position:xy});
  await page.locator('#caret-edit').waitFor({state:'visible'});
  assert.equal(await page.locator('#caret-marker').isVisible(),true);
  await page.locator('#caret-text').fill('Cursor\tProbe');
  await page.getByRole('button',{name:'Einfügen',exact:true}).click();
  await page.locator('#status').filter({hasText:'Tabulatoren'}).waitFor();
  assert.equal(await page.locator('#caret-text').inputValue(),'Cursor\tProbe');
  await page.locator('#caret-text').fill('CursorXY');
  await page.locator('#caret-text').press('Control+s');
  assert.match(await page.locator('#status').innerText(),/Offene Texteingabe/);
  await page.locator('#reset').click();
  assert.match(await page.locator('#status').innerText(),/Offene Texteingabe/);
  await page.locator('#canvas').dblclick({position:{x:10,y:10}});
  assert.equal(await page.locator('#caret-text').inputValue(),'CursorXY');
  assert.ok(await page.locator('#caret-text').isVisible());
  assert.equal(await page.evaluate(()=>!window.dispatchEvent(new Event('beforeunload',{cancelable:true}))),true);
  await page.getByRole('button',{name:'Einfügen',exact:true}).click();
  await page.waitForFunction(()=>/^(Native Cursor-Einfügung verifiziert|Fehler:)/.test(document.querySelector('#status').textContent));
  assert.match(await page.locator('#status').innerText(),/Native Cursor-Einfügung verifiziert/);
  await continueFrom('Probe',true);
  await download('DOCX','native-caret.docx');
  const field=page.locator('#caret-text');
  for(const selection of ['e','be']){
   await field.press('Shift+ArrowLeft');
   await page.waitForFunction(()=>!document.querySelector('#caret-cancel').disabled);
   assert.equal(await page.locator('#caret-selection').innerText(),'Auswahl „'+selection+'“');
  }
  await field.press('Control+i');
  await page.waitForFunction(()=>!document.querySelector('#caret-cancel').disabled);
  assert.match(await page.locator('#status').innerText(),/^Auswahl formatiert/);
  assert.equal(await field.isVisible(),false);
  await download('DOCX','native-selected-format.docx');
  await page.locator('#undo').click();
  await field.waitFor();
  await download('DOCX','native-selected-undo.docx');
  assert.deepEqual(await readFile(out+'/native-selected-undo.docx'),await readFile(out+'/native-caret.docx'));
  console.log('PASS native DOCX selection italic and byte-identical undo');
  console.log('PASS native point insertion by page click and verified DOCX export');
 }catch(e){failures.push('Native page cursor: '+e.message);console.error('FAIL '+failures.at(-1));}
 if(await page.locator('#caret-edit').isVisible())await page.locator('#caret-cancel').click();
 await page.locator('#reset').click();await page.waitForFunction(()=>document.querySelector('#status').textContent==='Original wiederhergestellt.');
 // Persistent keyboard composition at the clicked page position:
 // type Unicode and Enter in the on-page textarea, commit with Ctrl+Enter.
 try{
  const xy=await page.locator('#canvas').evaluate(c=>{
   const {width:w,height:h}=c,data=c.getContext('2d').getImageData(0,0,w,h).data,r=c.getBoundingClientRect();
   const dark=(x,y)=>{const k=(y*w+x)*4;return data[k]<100&&data[k+1]<100&&data[k+2]<100&&data[k+3]>200};
   for(let y=10;y<h;y++){let first=-1,n=0;for(let x=10;x<w-10;x++)if(dark(x,y)){n++;if(first<0)first=x;}
    if(n>=4)return {x:(first+8)*r.width/w,y:y*r.height/h};}
   throw Error('No editable page text pixels');
  });
  await page.locator('#canvas').click({position:xy});
  await page.locator('#caret-edit').waitFor({state:'visible'});
  await page.locator('#caret-text').fill('Tastatur äöü');
  await page.locator('#caret-text').dispatchEvent('keydown',{key:'Enter',ctrlKey:true,isComposing:true});
  assert.equal(await page.locator('#caret-text').isEnabled(),true);
  await page.locator('#caret-text').press('Enter');
  await page.locator('#caret-text').pressSequentially('Zweite Zeile', {delay:12});
  assert.equal(await page.locator('#caret-text').inputValue(),'Tastatur äöü\nZweite Zeile');
  await page.locator('#caret-text').press('Control+Enter');
  await page.waitForFunction(()=>/^(Native Tastatureingabe verifiziert|Fehler:)/.test(document.querySelector('#status').textContent));
  assert.match(await page.locator('#status').innerText(),/Native Tastatureingabe verifiziert/);
  await download('DOCX','native-keyboard.docx');
  console.log('PASS continuous Unicode keyboard composition with Enter and verified native DOCX export');
 }catch(e){failures.push('Continuous keyboard composition: '+e.message);console.error('FAIL '+failures.at(-1));}
 if(await page.locator('#caret-edit').isVisible())await page.locator('#caret-cancel').click();
 await page.locator('#reset').click();await page.waitForFunction(()=>document.querySelector('#status').textContent==='Original wiederhergestellt.');
 // Synthetic Chromium touchscreen regression: a 390px mobile-sized viewport
 // must permit choosing an exact location on the rendered page, composing
 // Unicode text and exporting without corrupting the original DOCX.
 try{
  await page.setViewportSize({width:390,height:844});
  await page.locator('#canvas').scrollIntoViewIfNeeded();
  const tap=await page.locator('#canvas').evaluate(canvas=>{
   const w=canvas.width,h=canvas.height,pixels=canvas.getContext('2d').getImageData(0,0,w,h).data;
   const dark=(x,y)=>{const k=(y*w+x)*4;return pixels[k]<100&&pixels[k+1]<100&&pixels[k+2]<100&&pixels[k+3]>200};
   const rect=canvas.getBoundingClientRect();
   for(let y=10;y<h;y++){let first=-1,count=0;
    for(let x=10;x<w-10;x++)if(dark(x,y)){count++;if(first<0)first=x;}
    if(count>=4)return {x:rect.left+(first+8)*rect.width/w,y:rect.top+y*rect.height/h};
   }
   throw Error('No dark text pixels available for touchscreen hit test');
  });
  assert.ok(tap.x>=0&&tap.y>=0&&tap.x<=390&&tap.y<=844,JSON.stringify(tap));
  await page.touchscreen.tap(tap.x,tap.y);
  await page.locator('#caret-edit').waitFor({state:'visible'});
  assert.equal(await page.locator('#caret-marker').isVisible(),true);
  await page.locator('#caret-text').fill('Mobil Probe äöü');
  await page.getByRole('button',{name:'Einfügen',exact:true}).click();
  await page.waitForFunction(()=>/^(Native Cursor-Einfügung verifiziert|Fehler:)/.test(document.querySelector('#status').textContent));
  assert.match(await page.locator('#status').innerText(),/Native Cursor-Einfügung verifiziert/);
  await download('DOCX','native-touch.docx');
  console.log('PASS synthetic Chromium touchscreen page tap and Unicode insertion at 390px width');
 }catch(e){failures.push('Touch page edit: '+e.message);console.error('FAIL '+failures.at(-1));}
 await page.setViewportSize({width:1200,height:850});
 if(await page.locator('#caret-edit').isVisible())await page.locator('#caret-cancel').click();
 await page.locator('#reset').click();await page.waitForFunction(()=>document.querySelector('#status').textContent==='Original wiederhergestellt.');
 // Native forward deletion at a clicked position must preserve all other
 // document text and table structure; failed actions leave the prior copy.
 try{
  const xy=await page.locator('#canvas').evaluate(c=>{
   const {width:w,height:h}=c,data=c.getContext('2d').getImageData(0,0,w,h).data,r=c.getBoundingClientRect();
   const dark=(x,y)=>{const k=(y*w+x)*4;return data[k]<100&&data[k+1]<100&&data[k+2]<100&&data[k+3]>200};
   for(let y=10;y<h;y++){let first=-1,n=0;for(let x=10;x<w-10;x++)if(dark(x,y)){n++;if(first<0)first=x;}
    if(n>=4)return {x:(first+8)*r.width/w,y:y*r.height/h};}
   throw Error('No editable page text pixels');
  });
  await page.locator('#canvas').click({position:xy});
  await page.locator('#caret-edit').waitFor({state:'visible'});
  await page.locator('#caret-delete').click();
  await page.waitForFunction(()=>/^(Ein Zeichen des angeklickten Wortes nativ gelöscht und verifiziert|Fehler:)/.test(document.querySelector('#status').textContent));
  assert.match(await page.locator('#status').innerText(),/Ein Zeichen des angeklickten Wortes nativ gelöscht und verifiziert/);
  await download('DOCX','native-caret-delete.docx');
  console.log('PASS one-character deletion at unique clicked word with verified native DOCX export');
 }catch(e){failures.push('Native page deletion: '+e.message);console.error('FAIL '+failures.at(-1));}
 if(await page.locator('#caret-edit').isVisible())await page.locator('#caret-cancel').click();
 await page.locator('#reset').click();await page.waitForFunction(()=>document.querySelector('#status').textContent==='Original wiederhergestellt.');
 // Locate the first rendered text line from the actual canvas pixels, then double click.
 try{
  const xy=await page.locator('#canvas').evaluate(c=>{
   const {width:w,height:h}=c,data=c.getContext('2d').getImageData(0,0,w,h).data,r=c.getBoundingClientRect();
   const dark=(x,y)=>{const k=(y*w+x)*4;return data[k]<100&&data[k+1]<100&&data[k+2]<100&&data[k+3]>200};
   // The line gap can be under four pixels. Averaging the entire
   // connected block previously aimed at the second of three lines.
   for(let y=10;y<h;y++){
    let n=0,left=w;
    for(let x=10;x<w-10;x++)if(dark(x,y)){n++;left=Math.min(left,x);}
    if(n>=4)return {x:(left+8)*r.width/w,y:(y+4)*r.height/h};
   }
   throw Error('No text pixels found');
  });
  await page.locator('#canvas').dblclick({position:xy});
  await page.waitForFunction(()=>!document.querySelector('#inline-edit').hidden||document.querySelector('#status').textContent.startsWith('Fehler:'));
  assert.equal(await page.locator('#inline-edit').isVisible(),true,await page.locator('#status').innerText());
  const selected=await page.locator('#inline-text').inputValue();
  assert.equal(selected,'AlpineOffice');
  const wordField=page.locator('#inline-text');
  await wordField.focus();
  await wordField.dispatchEvent('compositionstart');
  await wordField.dispatchEvent('keydown',{key:'Escape',isComposing:false});
  assert.ok(await wordField.isVisible());
  await wordField.dispatchEvent('compositionend');
  await wordField.fill('');
  await discardPrompt(page,()=>wordField.press('Escape'),false);
  assert.ok(await wordField.isVisible());
  assert.equal(await wordField.inputValue(),'');
  await wordField.fill('AlpineDirekt');
  await discardPrompt(page,()=>page.locator('#inline-cancel').click(),false);
  assert.ok(await wordField.evaluate(el=>document.activeElement===el));
  await page.locator('#zoom').selectOption('150');
  assert.equal(await page.locator('#zoom').inputValue(),'100');
  assert.equal(await page.locator('#inline-text').inputValue(),'AlpineDirekt');
  assert.ok(await page.locator('#inline-text').isVisible());
  await page.getByRole('button',{name:'Übernehmen',exact:true}).click();
  await page.waitForFunction(()=>/^(Native Seitenänderung verifiziert|Fehler:)/.test(document.querySelector('#status').textContent));
  assert.match(await page.locator('#status').innerText(),/Native Seitenänderung verifiziert/);
  assert.equal(await page.evaluate(()=>window.dispatchEvent(new Event('beforeunload',{cancelable:true}))),true);
  console.log('PASS unsent drafts survive reset, double-click, save shortcut and zoom until commit');
  await download('DOCX','native-inline.docx');console.log('PASS native on-page double-click word editing');
 }catch(e){failures.push('Native page edit: '+e.message);console.error('FAIL '+failures.at(-1));}
 if(await page.locator('#inline-edit').isVisible())await page.locator('#inline-cancel').click();
 await page.locator('#reset').click();await page.waitForFunction(()=>document.querySelector('#status').textContent==='Original wiederhergestellt.');
 try{
  await page.locator('#find').fill('MUS TER');
  for(const name of ['Fett','Kursiv','Unterstrichen']){
   await page.getByRole('button',{name,exact:true}).click();
   await page.waitForFunction(()=>/^(Native Schriftformatierung verifiziert|Fehler:)/.test(document.querySelector('#status').textContent));
   assert.match(await page.locator('#status').innerText(),/Native Schriftformatierung verifiziert/,name);
   await page.waitForFunction(()=>!document.querySelector('[data-native-format="bold"]').disabled);
  }
  await download('DOCX','native-format.docx');
  console.log('PASS native bold italic underline');
 }catch(e){failures.push('Native formatting: '+e.message);console.error('FAIL '+failures.at(-1));}
 await page.locator('#reset').click();await page.waitForFunction(()=>document.querySelector('#status').textContent==='Original wiederhergestellt.');
 await page.locator('#find').fill('MUS TER');await page.locator('#replacement').fill('Alpine AG');
 await page.getByRole('button',{name:'In Kopie ersetzen'}).click();
 await page.waitForFunction(()=>/^(Textänderung in Kopie verifiziert|Fehler:)/.test(document.querySelector('#status').textContent));
 assert.match(await page.locator('#status').innerText(),/verifiziert/);
 await download('DOCX','edited.docx');await download('ODT','edited.odt');await download('PDF','edited.pdf');
 console.log('PASS verified adapter edit and native DOCX/ODT/PDF roundtrip');
 await page.getByRole('button',{name:'Rückgängig',exact:true}).click();
 await page.waitForFunction(()=>document.querySelector('#status').textContent==='Dokumentstand wiederhergestellt.');
 await download('DOCX','undo.docx');
 assert.deepEqual(await readFile(out+'/undo.docx'),await readFile(out+'/original.docx'));
 await page.getByRole('button',{name:'Wiederholen',exact:true}).click();
 await page.waitForFunction(()=>document.querySelector('#status').textContent==='Dokumentstand wiederhergestellt.');
 await download('DOCX','redo.docx');
 assert.deepEqual(await readFile(out+'/redo.docx'),await readFile(out+'/edited.docx'));
 console.log('PASS undo and redo preserve exact document bytes');
 await page.locator('#find').fill('Nicht vorhanden');await page.locator('#replacement').fill('Fehler');
 await page.getByRole('button',{name:'In Kopie ersetzen'}).click();
 await page.waitForFunction(()=>document.querySelector('#status').textContent.startsWith('Fehler:'));
 await download('DOCX','after-rejected.docx');
 assert.deepEqual(await readFile(out+'/edited.docx'),await readFile(out+'/after-rejected.docx'));
 console.log('PASS rejected edit preserves previous bytes');
 await page.getByRole('button',{name:'Original wiederherstellen'}).click();
 await page.waitForFunction(()=>document.querySelector('#status').textContent==='Original wiederhergestellt.');
 await download('DOCX','restored.docx');
 assert.deepEqual(await readFile(out+'/original.docx'),await readFile(out+'/restored.docx'));
 console.log('PASS restore without modifying original file');
 await page.locator('#file').setInputFiles(out+'/fixture.odt');
 await page.waitForFunction(()=>document.querySelector('#filename').textContent==='fixture.odt'||document.querySelector('#status').textContent.startsWith('Fehler:'));
 assert.match(await page.locator('#status').innerText(),/Dokument geöffnet/);
 await page.locator('#find').fill('MUS TER');await page.locator('#replacement').fill('Alpine AG');
 await page.getByRole('button',{name:'In Kopie ersetzen'}).click();
 await page.waitForFunction(()=>/^(Textänderung in Kopie verifiziert|Fehler:)/.test(document.querySelector('#status').textContent));
 assert.match(await page.locator('#status').innerText(),/verifiziert/);
 await download('ODT','edited-direct.odt');await download('PDF','edited-direct.pdf');
 console.log('PASS direct ODT adapter edit and native PDF export');
 await page.locator('#zoom').selectOption('150');assert.equal(await page.locator('#canvas').evaluate(c=>c.style.width),'1275px');
 await page.locator('#zoom').selectOption('100');
 await page.keyboard.press('Control+s');await page.waitForFunction(()=>document.querySelector('#status').textContent==='ODT exportiert.');
 console.log('PASS zoom and keyboard save');
 await page.locator('#file').setInputFiles(out+'/tabstop.docx');
 await waitForInspection(['#filename','tabstop.docx']);
 assert.match(await page.locator('#status').innerText(),/^Dokument geöffnet/);
 await page.locator('#replacement').fill('Neuer Titel');
 await page.getByRole('button',{name:'Ersten Absatz nativ ersetzen (Test)',exact:true}).click();
 await page.waitForFunction(()=>/^(Native Absatzänderung verifiziert|Fehler:)/.test(document.querySelector('#status').textContent));
 assert.match(await page.locator('#status').innerText(),/^Native Absatzänderung verifiziert/);
 await page.locator('#find').fill('Ziel');
 await page.locator('#replacement').fill('Ergebnis');
 await page.getByRole('button',{name:'Nativ ersetzen (Vorschau)',exact:true}).click();
 await page.waitForFunction(()=>/^(Native Textänderung verifiziert|Fehler:)/.test(document.querySelector('#status').textContent));
 assert.match(await page.locator('#status').innerText(),/^Native Textänderung verifiziert/);
 await download('DOCX','tabstop-edited.docx');
 console.log('PASS DOCX paragraph tab stops and typed tab during native replacements');
 await page.locator('#file').setInputFiles(out+'/notes.docx');
 await waitForInspection(['#filename','notes.docx']);
 assert.match(await page.locator('#status').innerText(),/^Dokument geöffnet/);
 await page.locator('#replacement').fill('Neuer Titel');
 await page.getByRole('button',{name:'Ersten Absatz nativ ersetzen (Test)',exact:true}).click();
 await page.waitForFunction(()=>/^(Native Absatzänderung verifiziert|Fehler:)/.test(document.querySelector('#status').textContent));
 assert.match(await page.locator('#status').innerText(),/^Native Absatzänderung verifiziert/);
 await download('DOCX','notes-edited.docx');
 await download('PDF','notes-edited.pdf');
 {
  const damaged=await JSZip.loadAsync(await readFile(out+'/notes.docx'));
  const part='word/footnotes.xml';
  damaged.file(part,(await damaged.file(part).async('string')).replace('w:id="2"','w:id="1"'));
  await page.locator('#file').setInputFiles({name:'ambiguous-notes.docx',mimeType:'application/octet-stream',
   buffer:await damaged.generateAsync({type:'nodebuffer'})});
  await waitForInspection(['#filename','ambiguous-notes.docx']);
  assert.match(await page.locator('#status').innerText(),/Fuß- oder Endnoten sind nicht eindeutig/);
  await download('DOCX','notes-preserved.docx');
  assert.deepEqual(await readFile(out+'/notes-preserved.docx'),await readFile(out+'/notes-edited.docx'));
 }
 console.log('PASS native DOCX title edit with footnotes, endnotes and ambiguous note refusal');
 }
 if(suite==='all'||suite==='long'){
 if(suite==='all')await page.reload();
 await coldOpen('multipage.odt');
 const total=Number((await page.locator('#pages').innerText()).split('/')[1]);assert.ok(total>2,'Expected a multipage document');
 await page.locator('#next').click();await page.waitForFunction(()=>document.querySelector('#pages').textContent.startsWith('2 /'));
 await page.locator('#prev').click();await page.waitForFunction(()=>document.querySelector('#pages').textContent.startsWith('1 /'));
 await download('PDF','multipage.pdf');
 await page.locator('#file').setInputFiles({name:'invalid.docx',mimeType:'application/octet-stream',buffer:Buffer.from('not a valid DOCX')});
 await page.waitForFunction(()=>document.querySelector('#status').textContent.startsWith('Fehler:'));
 assert.equal(await page.locator('#filename').innerText(),'multipage.odt');
 await download('ODT','after-invalid.odt');
 assert.deepEqual(await readFile(out+'/after-invalid.odt'),await readFile(out+'/multipage.odt'));
  // A drag-and-drop document on the rendered workspace follows the same
 // import validation as the file picker. An invalid drop cannot erase work.
 const droppedBytes=await readFile(out+'/multipage.odt');
 await page.locator('.workspace').evaluate((workspace,base64)=>{
  const raw=Uint8Array.from(atob(base64),c=>c.charCodeAt(0));
  const transfer=new DataTransfer();
  transfer.items.add(new File([raw],'dropped.odt',{type:'application/vnd.oasis.opendocument.text'}));
  workspace.dispatchEvent(new DragEvent('dragenter',{bubbles:true,cancelable:true,dataTransfer:transfer}));
  workspace.dispatchEvent(new DragEvent('drop',{bubbles:true,cancelable:true,dataTransfer:transfer}));
 },droppedBytes.toString('base64'));
 await page.waitForFunction(()=>document.querySelector('#filename').textContent==='dropped.odt'||document.querySelector('#status').textContent.startsWith('Fehler:'));
 assert.match(await page.locator('#status').innerText(),/Dokument geöffnet/);
 await download('ODT','dragged-valid.odt');
 assert.deepEqual(await readFile(out+'/dragged-valid.odt'),await readFile(out+'/multipage.odt'));
 await page.locator('.workspace').evaluate(workspace=>{
  const transfer=new DataTransfer();
  transfer.items.add(new File([Uint8Array.from([0,1,2,3])],'broken.docx',{type:'application/octet-stream'}));
  workspace.dispatchEvent(new DragEvent('drop',{bubbles:true,cancelable:true,dataTransfer:transfer}));
 });
 await page.waitForFunction(()=>document.querySelector('#status').textContent.startsWith('Fehler:'));
 assert.equal(await page.locator('#filename').innerText(),'dropped.odt');
 await download('ODT','dragged-after-invalid.odt');
 assert.deepEqual(await readFile(out+'/dragged-after-invalid.odt'),await readFile(out+'/dragged-valid.odt'));
 await page.locator('#file').setInputFiles(out+'/multipage.odt');
 await page.waitForFunction(()=>document.querySelector('#filename').textContent==='multipage.odt'||document.querySelector('#status').textContent.startsWith('Fehler:'));
 assert.match(await page.locator('#status').innerText(),/^Dokument geöffnet\./);
 assert.equal(await page.locator('#filename').innerText(),'multipage.odt');
 console.log('PASS browser-native DOCX/ODT drag-drop import and invalid-drop working-copy retention');
 console.log('PASS multipage navigation, PDF export and corrupt import protection');
 // A different ODF document kind can also contain content.xml.
 const mismatch=await JSZip.loadAsync(await readFile(out+'/fixture.odt'));
 const manifest='META-INF/manifest.xml';
 mismatch.file(manifest,(await mismatch.file(manifest).async('text')).replace('opendocument.text','opendocument.spreadsheet'));
 await page.locator('#file').setInputFiles({name:'mismatch.odt',mimeType:'application/vnd.oasis.opendocument.text',
  buffer:await mismatch.generateAsync({type:'nodebuffer'})});
 await page.locator('#status').filter({hasText:'Dateityp und Dokumentinhalt'}).waitFor();
 assert.equal(await page.locator('#filename').innerText(),'multipage.odt');
 await download('ODT','after-wrong-kind.odt');
 assert.deepEqual(await readFile(out+'/after-wrong-kind.odt'),await readFile(out+'/multipage.odt'));
 console.log('PASS incompatible manifest rejected with exact retention of current Writer document');
 // Inert metadata only. Refusing an unsupported import must not replace
 // the open document or send the candidate to LibreOfficeKit.
 const inactive=await JSZip.loadAsync(await readFile(out+'/fixture.odt'));
 const sourceXml=await inactive.file('content.xml').async('text');
 const query='<t:database-source-sql xmlns:t="urn:oasis:names:tc:opendocument:xmlns:table:1.0"/>';
 const embedded='<d:object xmlns:d="urn:oasis:names:tc:opendocument:xmlns:drawing:1.0"/>';
 for(const [name,declaration] of [['database',query],['nested-object',embedded]]){
  inactive.file('content.xml',sourceXml.replace('<office:text>','<office:text>'+declaration));
  await page.locator('#file').setInputFiles({name:name+'.odt',mimeType:'application/vnd.oasis.opendocument.text',
   buffer:await inactive.generateAsync({type:'nodebuffer'})});
  await page.locator('#status').filter({hasText:'Aktive Office-Inhalte'}).waitFor();
  assert.equal(await page.locator('#filename').innerText(),'multipage.odt');
  const output='after-'+name+'-declaration.odt';
  await download('ODT',output);
  assert.deepEqual(await readFile(out+'/'+output),await readFile(out+'/multipage.odt'));
  console.log('PASS ODT declaration refused with exact retention of current Writer document',name);
 }
 // A ZIP bomb-like ODT is tiny on disk but expands its document XML to
 // 12 MiB. It must be rejected before native WASM gets the data, with exact
 // retention of the user's prior valid document and its filename.
 const oversized=new JSZip();
 oversized.file('mimetype','application/vnd.oasis.opendocument.text');
 oversized.file('content.xml','<document>'+('A'.repeat(12*1024*1024))+'</document>');
 const compressed=await oversized.generateAsync({type:'nodebuffer',compression:'DEFLATE',compressionOptions:{level:9}});
 assert.ok(compressed.length<500000,'Expected highly compressed synthetic archive');
 await page.locator('#file').setInputFiles({name:'oversized.odt',mimeType:'application/vnd.oasis.opendocument.text',buffer:compressed});
 await page.waitForFunction(()=>document.querySelector('#status').textContent.startsWith('Fehler:'));
 assert.match(await page.locator('#status').innerText(),/Sicherheitslimit/);
 assert.equal(await page.locator('#filename').innerText(),'multipage.odt');
 await download('ODT','after-oversized-archive.odt');
 assert.deepEqual(await readFile(out+'/after-oversized-archive.odt'),await readFile(out+'/multipage.odt'));
 console.log('PASS ZIP bomb-like Office archive rejected before WASM with exact previous document retention');

 await page.setViewportSize({width:390,height:844});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 console.log('PASS mobile-width layout');
 await page.setViewportSize({width:1200,height:850});
 try{
  await page.getByRole('button',{name:'Neues Textdokument',exact:true}).click();
  await page.waitForFunction(()=>/^(Neues Textdokument erstellt|Fehler:)/.test(document.querySelector('#status').textContent));
  assert.match(await page.locator('#status').innerText(),/Neues Textdokument erstellt/);
  // No word exists to anchor a click before the first letter. Verify both
  // native insertion paths and undo back to the same pristine ODT each time.
  await download('ODT','blank-original.odt');
  for(const [name,lines] of [['single',['Österreich']],['multi',['Erster Absatz','','Über die']]]){
   await page.locator('#canvas').click({position:{x:110,y:100}});
   // No wait for the focus event. The field must receive the first key.
   assert.equal(await page.evaluate(()=>document.activeElement.id),'caret-text');
   for(const [index,line] of lines.entries()){
    if(index)await page.keyboard.press('Enter');
    if(line)await page.keyboard.insertText(line);
   }
   await page.keyboard.press('Control+Enter');
   await page.waitForFunction(()=>/^(Native (Tastatureingabe|Cursor-Einfügung) verifiziert|Fehler:)/.test(document.querySelector('#status').textContent));
   assert.match(await page.locator('#status').innerText(),/^Native (Tastatureingabe|Cursor-Einfügung) verifiziert/);
   await continueFrom(name==='single'?' – Grüße':' Alpen');
   if(name==='single'){
    const marker=page.locator('#caret-marker');
    const end=await marker.boundingBox();
    for(const [key,expected] of [['ArrowUp','Absatzanfang'],['ArrowDown','Absatzende']]){
     await page.keyboard.press('Control+'+key);
     await page.waitForFunction(label=>document.querySelector('#status').textContent.includes(label)||
       document.querySelector('#status').textContent.startsWith('Fehler:'),expected);
     assert.ok((await page.locator('#status').innerText()).includes(expected));
     const pos=await marker.boundingBox();
     assert.ok(key==='ArrowUp'?pos.x<end.x-20:Math.abs(pos.x-end.x)<1);
    }
    console.log('PASS verified Ctrl+Up and Ctrl+Down within ODT paragraph');
    const shortcut=async key=>{
     await page.keyboard.press(key);
     await page.waitForFunction(()=>document.querySelector('#status').textContent==='Dokumentstand wiederhergestellt.'&&
      document.activeElement?.id==='caret-text'&&!document.activeElement.disabled);
    };
    await shortcut('Control+z');
    assert.ok((await marker.boundingBox()).x<end.x);
    await shortcut('Control+Shift+z');
    assert.ok(Math.abs((await marker.boundingBox()).x-end.x)<1);
    for(const key of ['Backspace','Delete']){
     if(key==='Delete'){
      await page.keyboard.press('Control+ArrowLeft');
      await page.waitForFunction(()=>/^Einfügemarke wortweise/.test(document.querySelector('#status').textContent));
     }
     await page.keyboard.press('Control+'+key);
     await page.waitForFunction(()=>/^(Wortbereich|Fehler:)/.test(document.querySelector('#status').textContent));
     assert.match(await page.locator('#status').innerText(),/^Wortbereich/);
     assert.ok((await marker.boundingBox()).x<end.x);
     const saved=page.waitForEvent('download');
     await page.keyboard.press('Control+s');
     await (await saved).saveAs(out+'/word-'+key+'.odt');
     await page.waitForFunction(()=>document.activeElement?.id==='caret-text');
     await shortcut('Control+z');
    }
    await page.keyboard.press('Control+ArrowRight');
    await page.waitForFunction(()=>/^Einfügemarke wortweise/.test(document.querySelector('#status').textContent));
    assert.ok(Math.abs((await marker.boundingBox()).x-end.x)<1);
    console.log('PASS verified Ctrl+Backspace and Ctrl+Delete with undo');
    const selectionKey=async(key,expected)=>{
     await page.keyboard.press(key);
     await page.waitForFunction(()=>!document.querySelector('#caret-cancel').disabled);
     const message=await page.locator('#status').innerText();
     assert.ok(message.startsWith(expected),key+' · '+message);
    };
    const selectText=async(key,text)=>{
     await selectionKey(key,'Textauswahl geprüft');
     assert.equal(await page.locator('#caret-selection').innerText(),'Auswahl „'+text+'“');
    };
    const highlight=page.locator('#selection-boxes span');
    const checkHighlight=async()=>{
     const box=await highlight.boundingBox(),caret=await marker.boundingBox();
     assert.ok(box&&box.width>1&&box.height>1);
     assert.ok(Math.abs(box.x-caret.x)<2&&Math.abs(box.y-caret.y)<2);
     assert.ok(Math.abs(box.x+box.width-end.x)<2);
     return box.width;
    };
    await selectText('Shift+ArrowLeft','e');
    const singleWidth=await checkHighlight();
    await selectText('Shift+ArrowLeft','ße');
    assert.ok(await checkHighlight()>singleWidth);
    await page.context().grantPermissions(['clipboard-read','clipboard-write']);
    await page.keyboard.press('Control+c');
    await page.waitForFunction(()=>document.querySelector('#status').textContent==='Auswahl als Text kopiert.');
    assert.equal(await page.evaluate(()=>navigator.clipboard.readText()),'ße');
    await selectText('Shift+ArrowRight','e');
    assert.ok(Math.abs(await checkHighlight()-singleWidth)<1);
    await selectionKey('Shift+ArrowRight','Auswahl aufgehoben');
    assert.ok(await page.locator('#caret-selection').isHidden());
    assert.equal(await highlight.count(),0);
    for(const [key,kind] of [['b','bold'],['i','italic'],['u','underline']]){
     await selectText('Control+Shift+ArrowLeft','Grüße');
     await selectionKey('Control+'+key,'Auswahl formatiert');
     assert.equal(await highlight.count(),0);
     await download('ODT','selection-'+kind+'.odt');
     await page.locator('#undo').click();
     await page.locator('#caret-text').waitFor();
     await page.waitForFunction(()=>!document.querySelector('#caret-cancel').disabled);
     await page.locator('#caret-text').focus();
    }
    console.log('PASS native ODT selection formatting, all three commands and undo');
    for(const mode of ['replace','delete']){
     await selectText('Control+Shift+ArrowLeft','Grüße');
     assert.ok(await checkHighlight()>singleWidth);
     if(mode==='replace'){
      await page.keyboard.insertText('Wien');
      await selectionKey('Control+Enter','Auswahl ersetzt');
     }else await selectionKey('Delete','Auswahl gelöscht');
     assert.equal(await highlight.count(),0);
     const saved=page.waitForEvent('download');
     await page.keyboard.press('Control+s');
     await (await saved).saveAs(out+'/selection-'+mode+'.odt');
     await page.waitForFunction(()=>document.activeElement?.id==='caret-text');
     await shortcut('Control+z');
     assert.ok(Math.abs((await marker.boundingBox()).x-end.x)<1);
    }
    console.log('PASS native Shift selection, contraction, cancellation, replacement, deletion and undo');
    const saveKey=page.waitForEvent('download');
    await page.keyboard.press('Control+s');
    await (await saveKey).saveAs(out+'/blank-shortcut.odt');
    await page.waitForFunction(()=>document.activeElement?.id==='caret-text');
    await page.keyboard.type('Test');
    await page.keyboard.press('Control+z');
    assert.equal(await page.locator('#caret-text').inputValue(),'');
    await page.keyboard.press('Control+y');
    assert.equal(await page.locator('#caret-text').inputValue(),'Test');
    assert.ok(Math.abs((await marker.boundingBox()).x-end.x)<1);
    await discardPrompt(page,()=>page.keyboard.press('Escape'),true);
    console.log('PASS native document history restores cursor, Ctrl+S and draft-local history');
   }
   await download('ODT','blank-'+name+'.odt');
   await download('DOCX','blank-'+name+'.docx');
   if(name==='single')assert.deepEqual(await readFile(out+'/blank-shortcut.odt'),await readFile(out+'/blank-single.odt'));
   for(let j=0;j<2;j++){
    await page.getByRole('button',{name:'Rückgängig',exact:true}).click();
    await page.waitForFunction(()=>document.querySelector('#status').textContent==='Dokumentstand wiederhergestellt.');
   }
   await download('ODT','blank-undo.odt');
   assert.deepEqual(await readFile(out+'/blank-undo.odt'),await readFile(out+'/blank-original.odt'));
   console.log('PASS blank page cursor input and exact undo '+name);
  }
  for(const line of ['Neuer Text – Österreich','Zweiter Absatz mit Umlauten: äöü']){
   await page.locator('#replacement').fill(line);
   await page.getByRole('button',{name:'Text am Ende einfügen',exact:true}).click();
   await page.waitForFunction(()=>/^(Native Texteingabe verifiziert|Fehler:)/.test(document.querySelector('#status').textContent));
   assert.match(await page.locator('#status').innerText(),/Native Texteingabe verifiziert/);
  }
  await download('ODT','created.odt');await download('DOCX','created.docx');await download('PDF','created.pdf');
  console.log('PASS new document and native Unicode paragraph creation');
 }catch(e){failures.push('Native create and append: '+e.message);console.error('FAIL '+failures.at(-1));}

 // Insert real PNG into the newly created native ODT.
 try{
  const png=await page.evaluate(()=>{const c=document.createElement('canvas');c.width=32;c.height=24;const x=c.getContext('2d');x.fillStyle='#1769b2';x.fillRect(0,0,32,24);x.fillStyle='#ffffff';x.fillRect(8,6,16,12);return c.toDataURL('image/png').split(',')[1];});
  await page.locator('#native-image').setInputFiles({name:'test.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')});
  await page.waitForFunction(()=>/^(Natives Bild eingefügt|Fehler:)/.test(document.querySelector('#status').textContent));
  assert.match(await page.locator('#status').innerText(),/Natives Bild eingefügt/);
  await download('ODT','native-image.odt');await download('DOCX','native-image.docx');await download('PDF','native-image.pdf');
  console.log('PASS native PNG insertion and ODT DOCX PDF output');
  // Independently exercise JPEG rather than assuming PNG implies JPEG works.
  const jpg=await page.evaluate(()=>{
   const c=document.createElement('canvas');c.width=48;c.height=32;
   const x=c.getContext('2d');x.fillStyle='#f7b621';x.fillRect(0,0,48,32);
   x.fillStyle='#263a65';x.fillRect(9,8,30,16);
   return c.toDataURL('image/jpeg',.9).split(',')[1];
  });
  const imageBeforeInvalid=Buffer.from(jpg,'base64');
  assert.equal(imageBeforeInvalid.subarray(0,3).toString('hex'),'ffd8ff');
  await page.locator('#native-image').setInputFiles({name:'second.jpg',mimeType:'image/jpeg',buffer:imageBeforeInvalid});
  await page.waitForFunction(()=>/^(Natives Bild eingefügt|Fehler:)/.test(document.querySelector('#status').textContent));
  assert.match(await page.locator('#status').innerText(),/Natives Bild eingefügt/);
  await download('ODT','native-images.odt');await download('DOCX','native-images.docx');await download('PDF','native-images.pdf');
  // A fake JPEG with the right initial magic bytes must not enter LibreOffice
  // or alter a valid document. The original archive is retained exactly.
  await page.locator('#native-image').setInputFiles({name:'broken.jpg',mimeType:'image/jpeg',buffer:Buffer.from([255,216,255,1,2,3,255,217])});
  await page.waitForFunction(()=>document.querySelector('#status').textContent.startsWith('Fehler:'));
  assert.match(await page.locator('#status').innerText(),/nicht dekodierbar|beschädigt/);
  await download('ODT','native-images-after-rejected.odt');
  assert.deepEqual(await readFile(out+'/native-images-after-rejected.odt'),await readFile(out+'/native-images.odt'));
  console.log('PASS native JPEG and PNG coexist in ODT DOCX PDF; corrupt JPEG rejected without data loss');
 }catch(e){failures.push('Native image: '+e.message);console.error('FAIL '+failures.at(-1));}
 // Test a single native operation producing multiple Unicode paragraphs and valid exports.
 try{
  await page.getByRole('button',{name:'Neues Textdokument',exact:true}).click();
  await page.waitForFunction(()=>/^(Neues Textdokument erstellt|Fehler:)/.test(document.querySelector('#status').textContent));
  assert.match(await page.locator('#status').innerText(),/Neues Textdokument erstellt/);
  await page.locator('#paragraph-input').fill('Erster Absatz – Österreich\nZweiter Absatz: äöü ÄÖÜ\nDritter Absatz: AlpineOffice 0.3');
  await page.getByRole('button',{name:'Absätze nativ einfügen',exact:true}).click();
  await page.waitForFunction(()=>/^(Native Mehrabsatzeingabe verifiziert|Fehler:)/.test(document.querySelector('#status').textContent));
  assert.match(await page.locator('#status').innerText(),/Native Mehrabsatzeingabe verifiziert/);
  await download('ODT','multi-paragraph.odt');
  await download('DOCX','multi-paragraph.docx');
  await download('PDF','multi-paragraph.pdf');
  await page.locator('#paragraph-input').fill('Nur ein Absatz');
  await page.getByRole('button',{name:'Absätze nativ einfügen',exact:true}).click();
  await page.waitForFunction(()=>document.querySelector('#status').textContent.startsWith('Fehler:'));
  assert.match(await page.locator('#status').innerText(),/2 bis 15/);
  await download('ODT','multi-paragraph-after-rejected.odt');
  assert.deepEqual(await readFile(out+'/multi-paragraph-after-rejected.odt'),await readFile(out+'/multi-paragraph.odt'));
  console.log('PASS native multi-paragraph Unicode input, exported files and rejected-change retention');
 }catch(e){failures.push('Native multi-paragraph input: '+e.message);console.error('FAIL '+failures.at(-1));}
 // Optional local autosave must survive resetting and restore the exact document bytes.
 try{
  await page.locator('#autosave-toggle').check();
  await page.waitForFunction(()=>document.querySelector('#autosave-state').textContent.includes('gesichert'));
  await page.locator('#replacement').fill('Auto-Sicherung mit äöü');
  await page.getByRole('button',{name:'Text am Ende einfügen',exact:true}).click();
  await page.waitForFunction(()=>/^(Native Texteingabe verifiziert|Fehler:)/.test(document.querySelector('#status').textContent));
  assert.match(await page.locator('#status').innerText(),/Native Texteingabe verifiziert/);
  await download('ODT','autosave-original.odt');
  // Simulate closing and reopening the browser tab: restore from IndexedDB,
  // not from in-memory state. The opt-in switch must not silently turn on.
  await page.reload();
  assert.equal(await page.locator('#autosave-toggle').isChecked(),false);
  await page.getByRole('button',{name:'LibreOffice-Technologie starten',exact:true}).click();
  await page.waitForFunction(()=>!document.querySelector('#file').disabled||document.querySelector('#status').textContent.startsWith('Fehler:'),null,{timeout:180000});
  assert.match(await page.locator('#status').innerText(),/bereit/);
  assert.match(await page.locator('#autosave-state').innerText(),/Sicherung vorhanden/);
  await page.getByRole('button',{name:'Automatische Sicherung öffnen',exact:true}).click();
  await waitForInspection(['#status','Automatische Sicherung geöffnet']);
  assert.match(await page.locator('#status').innerText(),/Automatische Sicherung geöffnet/);
  await download('ODT','autosave-restored.odt');
  assert.deepEqual(await readFile(out+'/autosave-restored.odt'),await readFile(out+'/autosave-original.odt'));
  await page.getByRole('button',{name:'Automatische Sicherung löschen',exact:true}).click();
  await page.waitForFunction(()=>document.querySelector('#status').textContent==='Automatische Sicherung gelöscht.');
  await page.getByRole('button',{name:'Automatische Sicherung öffnen',exact:true}).click();
  await page.waitForFunction(()=>document.querySelector('#status').textContent.startsWith('Fehler:'));
  console.log('PASS opt-in autosave survives browser reload, exact native recovery and deletion');
 }catch(e){failures.push('Opt-in autosave: '+e.message);console.error('FAIL '+failures.at(-1));}
 // Use a known valid document regardless of the previous image gate.
 await page.locator('#file').setInputFiles(out+'/multipage.odt');
 await page.waitForFunction(()=>document.querySelector('#filename').textContent==='multipage.odt'||document.querySelector('#status').textContent.startsWith('Fehler:'));
 assert.match(await page.locator('#status').innerText(),/Dokument geöffnet/);
 await page.context().grantPermissions(['clipboard-read','clipboard-write']);
 await page.getByRole('button',{name:'Dokumenttext kopieren',exact:true}).click();
 await page.waitForFunction(()=>document.querySelector('#status').textContent==='Dokumenttext kopiert.'||document.querySelector('#status').textContent.startsWith('Fehler:'));assert.equal(await page.locator('#status').innerText(),'Dokumenttext kopiert.');
 assert.match(await page.evaluate(()=>navigator.clipboard.readText()),/Absatz 150/);
 console.log('PASS real clipboard text');
 await page.emulateMedia({colorScheme:'dark'});
 assert.equal(await page.evaluate(()=>getComputedStyle(document.documentElement).getPropertyValue('--panel').trim()),'#1b2e40');
 assert.equal(await page.evaluate(()=>getComputedStyle(document.documentElement).getPropertyValue('--ink').trim()),'#e7f1fc');
 await page.emulateMedia({colorScheme:'light'});console.log('PASS dark mode palette');
 for(const width of [390,768,1024,1440]){await page.setViewportSize({width,height:900});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,'Viewport '+width);}
 await page.setViewportSize({width:1200,height:850});console.log('PASS phone, tablet and desktop viewport widths');
 await page.getByRole('button',{name:'Arbeitskopie sichern',exact:true}).click();
 await page.waitForFunction(()=>document.querySelector('#status').textContent==='Arbeitskopie lokal gesichert.'||document.querySelector('#status').textContent.startsWith('Fehler:'));assert.equal(await page.locator('#status').innerText(),'Arbeitskopie lokal gesichert.');
 await page.context().setOffline(true);await download('PDF','warm-offline.pdf');await page.context().setOffline(false);
 console.log('PASS initialized engine exports while offline');
 await page.reload();await page.getByRole('button',{name:'LibreOffice-Technologie starten'}).click();
 await page.waitForFunction(()=>!document.querySelector('#file').disabled||document.querySelector('#status').textContent.startsWith('Fehler:'),null,{timeout:180000});
 assert.match(await page.locator('#status').innerText(),/bereit/);
 await page.getByRole('button',{name:'Sicherung öffnen',exact:true}).click();
 await waitForInspection(['#status','Lokale Sicherung geöffnet']);
 assert.match(await page.locator('#status').innerText(),/Lokale Sicherung geöffnet/);
 await download('ODT','recovered.odt');assert.deepEqual(await readFile(out+'/recovered.odt'),await readFile(out+'/multipage.odt'));
 await page.getByRole('button',{name:'Sicherung löschen',exact:true}).click();
 await page.waitForFunction(()=>document.querySelector('#status').textContent==='Lokale Sicherung gelöscht.'||document.querySelector('#status').textContent.startsWith('Fehler:'));assert.equal(await page.locator('#status').innerText(),'Lokale Sicherung gelöscht.');
 await page.getByRole('button',{name:'Sicherung öffnen',exact:true}).click();await page.waitForFunction(()=>document.querySelector('#status').textContent.startsWith('Fehler:'));
 console.log('PASS local backup survives reload, exact restoration, and deletion');
 }
 if(suite==='all'||suite==='portable'){
 if(suite==='all')await page.reload();
 await coldOpen('fixture.odt');
 // Portable file backup retains both original and working bytes across a full
 // browser reload. A corrupted file must be rejected without any state change.
 try{
  // Back up two real, different, independently checked ODT versions.
  // This avoids relying on unsupported native append to a long document.
  const autosaved=async()=>Buffer.from(await page.evaluate(()=>new Promise((resolve,reject)=>{
   const open=indexedDB.open('alpineoffice-writer-lab');
   open.onerror=()=>reject(open.error);
   open.onsuccess=()=>{
    const db=open.result;
    const req=db.transaction('drafts').objectStore('drafts').get('autosave');
    req.onsuccess=()=>{db.close();resolve(Array.from(req.result.bytes));};
    req.onerror=()=>{db.close();reject(req.error);};
   };
  })));
  await page.locator('#autosave-toggle').check();
  await page.locator('#autosave-state').filter({hasText:'lokal gesichert'}).waitFor();
  assert.deepEqual(await autosaved(),await readFile(out+'/fixture.odt'));
  await page.evaluate(()=>{
   const put=IDBObjectStore.prototype.put;
   IDBObjectStore.prototype.put=function(...args){
    const req=put.apply(this,args);
    if(this.name==='drafts'&&args[1]==='autosave'){
     IDBObjectStore.prototype.put=put;
     this.transaction.abort();
    }
    return req;
   };
  });
  await page.locator('#find').fill('MUS TER');
  await page.locator('#replacement').fill('Alpine Wiederherstellung äöü');
  await page.getByRole('button',{name:'In Kopie ersetzen',exact:true}).click();
  await page.locator('#autosave-retry').waitFor();
  assert.match(await page.locator('#status').innerText(),/Änderung übernommen.*Sicherung fehlgeschlagen/);
  assert.match(await page.locator('#autosave-state').innerText(),/nicht automatisch gesichert/);
  assert.deepEqual(await autosaved(),await readFile(out+'/fixture.odt'));
  const canLeave=()=>page.evaluate(()=>window.dispatchEvent(new Event('beforeunload',{cancelable:true})));
  assert.equal(await canLeave(),false);
  const warning=page.waitForEvent('dialog').then(async dialog=>{
   const text=dialog.message();
   await dialog.dismiss();
   return text;
  });
  await page.locator('#autosave-restore').click();
  assert.match(await warning,/nicht automatisch gesichert/);
  await page.locator('#status').filter({hasText:'Öffnen abgebrochen'}).waitFor();
  assert.equal(await canLeave(),false);
  await download('ODT','portable-working.odt');
  await page.locator('#autosave-retry').click();
  await page.locator('#autosave-state').filter({hasText:'lokal gesichert'}).waitFor();
  assert.deepEqual(await autosaved(),await readFile(out+'/portable-working.odt'));
  assert.ok(await page.locator('#autosave-retry').isHidden());
  assert.equal(await canLeave(),true);
  await page.locator('#autosave-toggle').uncheck();
  console.log('PASS failed autosave retains prior bytes and retry stores latest edit');
  const pending=page.waitForEvent('download',{timeout:45000});
  await page.getByRole('button',{name:'Portable Sicherung herunterladen',exact:true}).click();
  const saved=await pending;await saved.saveAs(out+'/portable.alpinebackup');
  await page.locator('#reset').click();
  await page.waitForFunction(()=>document.querySelector('#status').textContent==='Original wiederhergestellt.');
  await download('ODT','portable-original.odt');
  assert.deepEqual(await readFile(out+'/portable-original.odt'),await readFile(out+'/fixture.odt'));
  await page.addInitScript(()=>{
   window.Worker=class extends Worker{
    constructor(...args){
     super(...args);
     if(String(args[0]).endsWith('/browser.worker.js'))window.writerTestWorker=this;
    }
   };
  });
  await page.reload();
  await page.getByRole('button',{name:'LibreOffice-Technologie starten',exact:true}).click();
  await page.waitForFunction(()=>!document.querySelector('#file').disabled||document.querySelector('#status').textContent.startsWith('Fehler:'),null,{timeout:180000});
  assert.match(await page.locator('#status').innerText(),/bereit/);
  await page.locator('#backup-import').setInputFiles(out+'/portable.alpinebackup');
  await waitForInspection(['#status','Portable Sicherung geöffnet']);
  assert.match(await page.locator('#status').innerText(),/Portable Sicherung geöffnet/);
  assert.equal(await page.locator('#filename').innerText(),'fixture.odt');
  await download('ODT','portable-restored.odt');
  assert.deepEqual(await readFile(out+'/portable-restored.odt'),await readFile(out+'/portable-working.odt'));
  await page.locator('#reset').click();
  await page.waitForFunction(()=>document.querySelector('#status').textContent==='Original wiederhergestellt.');
  await download('ODT','portable-original-restored.odt');
  assert.deepEqual(await readFile(out+'/portable-original-restored.odt'),await readFile(out+'/fixture.odt'));
  // Return to recovered working state to ensure a rejected backup does not
  // replace a valid current document.
  await page.locator('#backup-import').setInputFiles(out+'/portable.alpinebackup');
  await waitForInspection(['#status','Portable Sicherung geöffnet']);
  assert.match(await page.locator('#status').innerText(),/Portable Sicherung geöffnet/);
  const backup=await readFile(out+'/portable.alpinebackup');
  const end=13+backup.readUInt32LE(9);
  const info=JSON.parse(backup.subarray(13,end));
  assert.match(info.headerSha256,/^[a-f0-9]{64}$/);
  for(const index of [backup.indexOf('fixture.odt'),backup.indexOf('headerSha256'),end,backup.length-1]){
   assert.ok(index>=13);
   const corrupt=Buffer.from(backup);corrupt[index]^=1;
   await page.locator('#backup-import').setInputFiles({name:'corrupt.alpinebackup',mimeType:'application/octet-stream',buffer:corrupt});
   await page.waitForFunction(()=>document.querySelector('#status').textContent.startsWith('Fehler:'));
   assert.match(await page.locator('#status').innerText(),/Prüfsumme/);
   assert.equal(await page.locator('#filename').innerText(),'fixture.odt');
  }
  await download('ODT','portable-after-rejected.odt');
  assert.deepEqual(await readFile(out+'/portable-after-rejected.odt'),await readFile(out+'/portable-working.odt'));
  delete info.headerSha256;
  const oldHeader=Buffer.from(JSON.stringify(info));
  const legacy=Buffer.concat([backup.subarray(0,13),oldHeader,backup.subarray(end)]);
  legacy.writeUInt32LE(oldHeader.length,9);
  await page.locator('#backup-import').setInputFiles({name:'legacy.alpinebackup',mimeType:'application/octet-stream',buffer:legacy});
  await waitForInspection(['#status','Portable Sicherung geöffnet']);
  assert.match(await page.locator('#status').innerText(),/Älteres Format/);
  await page.evaluate(()=>window.writerTestWorker.dispatchEvent(new Event('messageerror')));
  assert.match(await page.locator('#status').innerText(),/Arbeitskopie/);
  assert.ok(await page.locator('#init').isEnabled());
  assert.ok(await page.locator('#file').isDisabled());
  assert.ok(await page.locator('#backup-save').isEnabled());
  assert.ok(await page.locator('[data-format="pdf"]').isDisabled());
  const rescue=page.waitForEvent('download');
  await page.locator('[data-format="odt"]').click();
  await (await rescue).saveAs(out+'/rescued.odt');
  assert.deepEqual(await readFile(out+'/rescued.odt'),await readFile(out+'/portable-working.odt'));
  console.log('PASS exact working copy available after idle worker failure');
  console.log('PASS portable original and working file backup, browser reload, hashes and corruption no-change retention');
 }catch(e){failures.push('Portable file backup: '+e.message);console.error('FAIL '+failures.at(-1));}

 }
 if(failures.length)throw Error(failures.join('\n'));
}finally{await browser.close();}
