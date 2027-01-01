import {pageFixture,lastRenderedLine} from './test-page-layout.mjs';
// Test manual and automatic page breaks in empty and populated Writer documents.
import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {chromium} from 'playwright-core';
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/usr/bin/chromium'});
try{
 const page=await browser.newPage({acceptDownloads:true});
 await page.context().grantPermissions(['clipboard-write','clipboard-read']);
 const selection=page.locator('#caret-selection');
 const errors=[];
 page.on('pageerror',err=>errors.push(err.message));
 page.setDefaultTimeout(120000);
 await page.goto('http://127.0.0.1:4173/');
 const field=page.locator('#caret-text'),status=page.locator('#status');
 await page.locator('#init').click();
 await page.locator('#file:enabled').waitFor();
 const lines=Array.from({length:130},(_,i)=>'Zeile '+String(i+1).padStart(3,'0'));
 const ready=()=>page.waitForFunction(()=>!document.querySelector('#caret-cancel').disabled);
 const current=async()=>Number((await page.locator('#pages').innerText()).split('/')[0]);
 async function step(key,pattern,index){
  await field.press(key);
  await ready();
  const msg=await status.innerText();
  console.log(key,await current(),msg);
  assert.match(msg,pattern);
  assert.equal(await current(),index);
  assert.equal(await page.evaluate(()=>document.activeElement.id),'caret-text');
 }
 async function visibleMarker(){
  assert.ok(await page.locator('#caret-marker').evaluate(marker=>{
   const rect=marker.getBoundingClientRect();
   return rect.top>=0&&rect.bottom<=innerHeight;
  }));
 }
 async function save(){
  const [file]=await Promise.all([page.waitForEvent('download'),field.press('Control+s')]);
  const bytes=await readFile(await file.path());
  await ready();
  return bytes;
 }
 for(const ext of ['odt','docx']){
  const {word,path,zip,xml,first,last,makeDocument,readParagraphs}=await pageFixture(ext);
  async function checkText(expected){
   const edited=await save();
   const paragraphs=await readParagraphs(page,edited);
   assert.deepEqual(paragraphs,expected);
   return edited;
  }
  async function load(name,buffer){
   await page.locator('#file').setInputFiles({name,buffer,mimeType:'application/octet-stream'});
   await page.waitForFunction(n=>document.querySelector('#filename').innerText===n&&!document.querySelector('#reset').disabled,name);
  }
  const canvas=page.locator('#canvas');
  // The accent is a separate code point. A partial replacement would
  // otherwise leave it attached to the preceding or inserted character.
  const unicode=await makeDocument(['A A\u0308🇦🇹👍🏽👩‍💻 Ende']);
  await load('Zeichen.'+ext,unicode);
  const download=async()=>{
   const [file]=await Promise.all([page.waitForEvent('download'),page.locator('[data-format="'+ext+'"]').click()]);
   return readFile(await file.path());
  };
  async function replace(find,native){
   await page.locator('#find').fill(find);
   await page.locator('#replacement').fill('Neu');
   await page.getByRole('button',{name:native?'Nativ ersetzen (Vorschau)':'In Kopie ersetzen',exact:true}).click();
   await page.waitForFunction(()=>/^(Native Textänderung verifiziert|Textänderung in Kopie verifiziert|Fehler:)/.test(document.querySelector('#status').textContent));
   return status.innerText();
  }
  assert.match(await replace('A',false),/Teil eines Zeichens/);
  assert.match(await replace('💻',true),/Teil eines Zeichens/);
  assert.ok(unicode.equals(await download()));
  assert.match(await replace('👩‍💻 Ende',true),/^Native Textänderung verifiziert/);
  await writeFile('qa-output/grapheme.'+ext,await download());
  await page.locator('#undo').click();
  await page.waitForFunction(()=>document.querySelector('#status').textContent==='Dokumentstand wiederhergestellt.');
  assert.ok(unicode.equals(await download()));
  console.log('PASS grapheme replacement, partial match rejection and exact undo',ext);
  // Wide glyphs create multiple pages within a single allowed paste.
  if(word){
   zip.file(path,xml.slice(0,first)+'<w:p/>'+xml.slice(last));
   await load('Neu.docx',await zip.generateAsync({type:'nodebuffer'}));
  }else{
   await page.getByRole('button',{name:'Neues Textdokument',exact:true}).click();
   await page.waitForFunction(()=>/^Neues Textdokument erstellt/.test(document.querySelector('#status').textContent));
  }
  await canvas.click({position:{x:110,y:100}});
  const blank=await save();
  const block=Array.from({length:12},(_,i)=>'⸻'.repeat(145)+String(101+i));
  await field.fill(block.join('\n'));
  // Hold the first real operation until the second input is confirmed.
  await page.evaluate(()=>{
   const send=Worker.prototype.postMessage;
   Worker.prototype.postMessage=function(...args){
    Worker.prototype.postMessage=send;
    window.releaseBlock=()=>{delete window.releaseBlock;send.apply(this,args);};
   };
  });
  await field.press('Control+Enter');
  await page.waitForFunction(()=>!!window.releaseBlock);
  await field.fill(' Ende');
  await field.press('Control+Enter');
  assert.ok(await page.getByText(/^Eingabe vorgemerkt/).isVisible());
  await page.evaluate(()=>window.releaseBlock());
  await ready();
  assert.match(await status.innerText(),/^Native Cursor-Einfügung/);
  const finalPage=await current();
  assert.ok(finalPage>=3);
  assert.equal(await page.locator('#pages').innerText(),finalPage+' / '+finalPage);
  assert.equal(await page.evaluate(()=>document.activeElement.id),'caret-text');
  await visibleMarker();
  const withSuffix=block.slice();
  withSuffix[11]+=' Ende';
  await checkText(withSuffix);
  await step('Control+z',/^Dokumentstand/,finalPage);
  await checkText(block);
  await step('Control+z',/^Dokumentstand/,1);
  assert.ok(blank.equals(await save()));
  await step('Control+y',/^Dokumentstand/,finalPage);
  await visibleMarker();
  await step('Control+y',/^Dokumentstand/,finalPage);
  await checkText(withSuffix);
  await field.press('Escape');
  console.log('PASS multipage first input, queued follow-up, undo and redo',ext,finalPage);

  const source=await makeDocument(lines);
  await load('Seiten.'+ext,source);
  const lastLine=()=>lastRenderedLine(canvas);
  const {x,y,count}=await lastLine();
  assert.ok(count>10&&count<lines.length);
  console.log(ext,count,'lines on first page');
  const lastPage=Number((await page.locator('#pages').innerText()).split('/')[1]);
  assert.ok(lastPage>=3);
  await canvas.click({position:{x,y}});
  // The initial click has no trusted offset. Undo must refocus the
  // original point and revalidate it before accepting a new insertion.
  for(const prefix of ['Österreich ','Wien ']){
   await page.keyboard.insertText(prefix);
   await step('Control+Enter',/^Native/,1);
   const edited=lines.slice();
   edited[count-1]=prefix+edited[count-1];
   await checkText(edited);
   await step('Control+z',/^Dokumentstand/,1);
   assert.deepEqual(await save(),source);
  }
  console.log('PASS initial click restored after undo and rechecked for subsequent typing',ext);
  await step('Control+End',/^Einfügemarke am Dokumentende/,lastPage);
  await visibleMarker();
  await field.fill(' Ende');
  await step('Control+Enter',/^Native/,lastPage);
  await checkText([...lines.slice(0,-1),lines.at(-1)+' Ende']);
  await step('Control+z',/^Dokumentstand/,lastPage);
  assert.deepEqual(await save(),source);
  await step('Control+Home',/^Einfügemarke am Dokumentanfang/,1);
  await visibleMarker();
  await field.fill('Start ');
  await step('Control+Enter',/^Native/,1);
  await checkText(['Start '+lines[0],...lines.slice(1)]);
  await step('Control+z',/^Dokumentstand/,1);
  assert.deepEqual(await save(),source);
  console.log('PASS direct document edges, insertion, full paragraph check and exact undo',ext,lastPage);
  await load('Rand.'+ext,source);
  // Select exactly the last digit, the separator and the next line's Z.
  // Compute the boundary from Kit's actual layout, not a fixed page size.
  for(const key of ['b','i','u']){
   const reverse=key==='i';
   await canvas.click({position:{x,y}});
   await step('Control+ArrowDown',/^Einfügemarke am Absatzende/,1);
   if(reverse){
    await step('ArrowRight',/^Einfügemarke auf Seite/,2);
    await step('ArrowRight',/^Einfügemarke/,2);
   }else await step('ArrowLeft',/^Einfügemarke/,1);
   for(const n of [0,1,2])await step(reverse?'Shift+ArrowLeft':'Shift+ArrowRight',/^Textauswahl/,
    reverse?(n===0?2:1):(n===0?1:2));
   assert.equal(await selection.textContent(),'Auswahl „'+lines[count-1].slice(-1)+'\nZ“');
   assert.ok(await page.locator('#selection-tools').isVisible());
   if(key==='b'){
    // Collide with the second probe only. No mutation or undo entry.
    await page.evaluate(()=>{
     const uuid=crypto.randomUUID.bind(crypto);
     let calls=0;
     Object.defineProperty(crypto,'randomUUID',{configurable:true,value:()=>++calls===2?'Zeile':uuid()});
    });
    await step('Control+b',/^Fehler: Auswahlende unklar/,2);
    await page.evaluate(()=>{delete crypto.randomUUID;});
    assert.ok(source.equals(await save()));
    assert.ok(await page.locator('#undo').isDisabled());
   }
   await field.press('Control+'+key);await ready();
   assert.match(await status.innerText(),/^Auswahl formatiert/);
   const formatted=await download();
   await writeFile('qa-output/page-format-'+key+'.'+ext,formatted);
   await page.locator('#undo').click();await ready();
   assert.deepEqual(await download(),source);
   await page.locator('#redo').click();await ready();
   assert.deepEqual(await download(),formatted);
   await load('Seiten-'+key+'.'+ext,source);
   console.log('PASS page boundary formatting and exact history',ext,key);
  }
  await writeFile('qa-output/page-format-'+ext+'.txt',String(count));
  await canvas.click({position:{x,y}});
  await step('Control+ArrowDown',/^Einfügemarke am Absatzende/,1);
  await step('Control+Delete',/^Fehler: Wortweises Löschen endet an der Absatzgrenze/,1);
  await step('Control+ArrowRight',/^Einfügemarke auf Seite/,2);
  await visibleMarker();
  await step('Control+Backspace',/^Fehler: Wortweises Löschen endet an der Absatzgrenze/,2);
  await step('Control+Shift+ArrowLeft',/^Textauswahl/,1);
  assert.equal(await selection.textContent(),'Auswahl „'+lines[count-1].slice(-3)+'\n“');
  await step('ArrowRight',/^Auswahl aufgehoben/,2);
  await step('Control+ArrowLeft',/^Einfügemarke auf Seite/,1);
  await step('Control+ArrowRight',/^Einfügemarke wortweise/,1);
  await step('Control+Shift+ArrowRight',/^Textauswahl/,2);
  assert.equal(await selection.textContent(),'Auswahl „\n“');
  await step('ArrowLeft',/^Auswahl aufgehoben/,1);
  assert.ok(source.equals(await save()));
  console.log('PASS word navigation and selection across pages without implicit deletion',ext);
  await field.fill('\nFortsetzung');
  await step('Control+Enter',/^Native/,2);
  await visibleMarker();
  const more=lines.slice();
  more.splice(count,0,'Fortsetzung');
  await checkText(more);
  await field.fill(' geprüft');
  await step('Control+Enter',/^Native/,2);
  more[count]+=' geprüft';
  await checkText(more);
  await step('Control+z',/^Dokumentstand/,2);
  await step('Control+z',/^Dokumentstand/,1);
  assert.ok(source.equals(await save()));
  await step('Control+y',/^Dokumentstand/,2);
  await step('Control+z',/^Dokumentstand/,1);
  await step('Shift+ArrowRight',/^Textauswahl/,2);
  assert.equal(await selection.textContent(),'Auswahl „\n“');
  await step('Shift+ArrowRight',/^Textauswahl/,2);
  await field.press('Control+c');
  await page.waitForFunction(()=>document.querySelector('#status').innerText==='Auswahl als Text kopiert.');
  assert.equal(await page.evaluate(()=>navigator.clipboard.readText()),'\nZ');
  await step('Shift+ArrowLeft',/^Textauswahl/,2);
  await step('Shift+ArrowLeft',/^Auswahl aufgehoben/,1);
  await step('Control+Shift+ArrowDown',/^Textauswahl/,2);
  assert.equal(await selection.textContent(),'Auswahl „\n'+lines[count]+'“');
  await step('Control+Shift+ArrowDown',/^Textauswahl/,2);
  assert.ok(await page.locator('#caret-edit button[type=submit]').isHidden());
  assert.ok(await field.evaluate(el=>el.readOnly));
  await field.press('x');
  assert.equal(await field.inputValue(),'');
  assert.ok(await page.locator('#selection-tools').isHidden());
  await step('Control+b',/^Fehler: Seitenübergreifende Formatierung/,2);
  await step('Control+x',/^Fehler: Seitenübergreifende/,2);
  assert.equal(await page.evaluate(()=>navigator.clipboard.readText()),'\nZ');
  await step('Delete',/^Fehler: Seitenübergreifende/,2);
  assert.ok(source.equals(await save()));
  await step('ArrowLeft',/^Auswahl aufgehoben/,1);
  await step('Control+Shift+ArrowDown',/^Textauswahl/,2);
  await step('Backspace',/^Auswahl gelöscht/,1);
  await checkText(lines.filter((_,i)=>i!==count));
  await step('Control+z',/^Dokumentstand/,1);
  assert.ok(source.equals(await save()));
  await step('Control+Shift+ArrowDown',/^Textauswahl/,2);
  await page.evaluate(()=>Object.defineProperty(navigator.clipboard,'writeText',{configurable:true,
   value:async()=>{throw new DOMException('Denied','NotAllowedError');}}));
  await step('Control+x',/^Fehler: Ausschneiden nicht möglich/,2);
  await page.evaluate(()=>{delete navigator.clipboard.writeText;});
  assert.equal(await page.evaluate(()=>navigator.clipboard.readText()),'\nZ');
  assert.equal(await selection.textContent(),'Auswahl „\n'+lines[count]+'“');
  assert.ok(source.equals(await save()));
  await step('Control+x',/^Auswahl als Text ausgeschnitten/,1);
  assert.equal(await page.evaluate(()=>navigator.clipboard.readText()),'\n'+lines[count]);
  const cut=await checkText(lines.filter((_,i)=>i!==count));
  await writeFile('qa-output/page-cut.'+ext,cut);
  await step('Control+z',/^Dokumentstand/,1);
  assert.deepEqual(await save(),source);
  await step('Control+y',/^Dokumentstand/,1);
  assert.deepEqual(await save(),cut);
  await step('Control+z',/^Dokumentstand/,1);
  assert.equal(await page.locator('#caret-selection').isVisible(),false);
  assert.ok(source.equals(await save()));
  await step('ArrowRight',/^Einfügemarke auf Seite /,2);
  await visibleMarker();
  await step('Control+Shift+ArrowUp',/^Textauswahl/,1);
  assert.equal(await selection.textContent(),'Auswahl „'+lines[count-1]+'\n“');
  await page.locator('#caret-copy').click();
  await page.waitForFunction(()=>document.querySelector('#status').innerText==='Auswahl als Text kopiert.');
  assert.equal(await page.evaluate(()=>navigator.clipboard.readText()),lines[count-1]+'\n');
  const draft='Entwurf\n\nTest';
  await field.fill(draft);
  // Make only the post-edit position probe fail, after both endpoints passed.
  await page.evaluate(()=>{
   const uuid=crypto.randomUUID.bind(crypto);
   let calls=0;
   Object.defineProperty(crypto,'randomUUID',{configurable:true,value:()=>++calls===3?'Zeile':uuid()});
  });
  await step('Control+Enter',/^Fehler: Position nach Absatzänderung unklar/,1);
  await page.evaluate(()=>{delete crypto.randomUUID;});
  assert.equal(await field.inputValue(),draft);
  await field.fill('');
  assert.deepEqual(await save(),source);
  await field.fill(draft);
  await step('Control+Enter',/^Auswahl ersetzt/,2);
  await visibleMarker();
  const replaced=lines.slice();
  replaced.splice(count-1,2,'Entwurf','','Test'+lines[count]);
  const editedBlock=await checkText(replaced);
  await writeFile('qa-output/page-replace.'+ext,editedBlock);
  await step('Control+z',/^Dokumentstand/,2);
  assert.deepEqual(await save(),source);
  await step('Control+y',/^Dokumentstand/,2);
  assert.deepEqual(await save(),editedBlock);
  await field.fill('✓');
  await step('Control+Enter',/^Native/,2);
  replaced[count+1]='Test✓'+lines[count];
  await checkText(replaced);
  await step('Control+z',/^Dokumentstand/,2);
  await step('Control+z',/^Dokumentstand/,2);
  assert.deepEqual(await save(),source);
  await step('Control+Shift+ArrowUp',/^Textauswahl/,1);
  await field.fill('Überarbeitet ');
  await step('Control+Enter',/^Auswahl ersetzt/,1);
  const merged=lines.slice();
  merged.splice(count-1,2,'Überarbeitet '+lines[count]);
  await checkText(merged);
  await step('Control+z',/^Dokumentstand/,2);
  assert.ok(source.equals(await save()));
  await step('Control+y',/^Dokumentstand/,1);
  await checkText(merged);
  await field.fill('✓');
  await step('Control+Enter',/^Native/,1);
  merged[count-1]='Überarbeitet ✓'+lines[count];
  await checkText(merged);
  await step('Control+z',/^Dokumentstand/,1);
  await step('Control+z',/^Dokumentstand/,2);
  assert.ok(source.equals(await save()));
  await step('Control+Shift+ArrowUp',/^Textauswahl/,1);
  await step('ArrowRight',/^Auswahl aufgehoben/,2);
  assert.ok(await page.locator('#caret-copy').isHidden());
  await step('ArrowLeft',/^Einfügemarke auf Seite /,1);
  await step('Control+ArrowDown',/^Einfügemarke auf Seite /,2);
  assert.ok(source.equals(await save()));
  await field.fill(' geprüft');
  await step('Control+Enter',/^Native/,2);
  const expected=lines.slice();
  expected[count]+=' geprüft';
  await checkText(expected);
  await step('Control+z',/^Dokumentstand/,2);
  assert.ok(source.equals(await save()));
  await field.press('Escape');
  // Fill just one page, then type past the old end of the document.
  const short=lines.slice(0,count),original=await makeDocument(short);
  const shortName='Umbruch.'+ext;
  await load(shortName,original);
  assert.match(await page.locator('#pages').innerText(),/^1 \/ 1$/);
  await canvas.click({position:{x,y}});
  await step('Control+ArrowDown',/^Einfügemarke am Absatzende/,1);
  await step('Shift+ArrowLeft',/^Textauswahl/,1);
  await field.fill('X\nZusatz');
  await step('Control+Enter',/^Auswahl ersetzt/,2);
  await visibleMarker();
  await checkText([...short.slice(0,-1),short.at(-1).slice(0,-1)+'X','Zusatz']);
  await step('Control+z',/^Dokumentstand/,1);
  assert.deepEqual(await save(),original);
  await field.fill('\nNeue Seite');
  // Force a probe collision. Neither page nor bytes may change on failure.
  await page.evaluate(()=>Object.defineProperty(crypto,'randomUUID',{configurable:true,value:()=>'Zeile'}));
  await step('Control+Enter',/^Fehler: Einfügeposition nicht bestätigt/,1);
  await page.evaluate(()=>{delete crypto.randomUUID;});
  assert.equal(await field.inputValue(),'\nNeue Seite');
  assert.equal(await page.locator('#undo').isDisabled(),true);
  await step('Control+Enter',/^Native/,2);
  await visibleMarker();
  await checkText([...short,'Neue Seite']);
  await step('Control+z',/^Dokumentstand/,1);
  assert.ok(original.equals(await save()));
  await field.press('Escape');
  // The first paragraph ends in bold. Move both ways, but never merge runs.
  const mixed=word?
   '<w:p><w:r><w:t>Wi</w:t></w:r><w:r><w:rPr><w:b/></w:rPr><w:t>en</w:t></w:r></w:p><w:p><w:r><w:t>Graz</w:t></w:r></w:p>':
   '<text:p>Wi<text:span text:style-name="B">en</text:span></text:p><text:p>Graz</text:p>';
  zip.file(path,xml.slice(0,first)+mixed+xml.slice(last));
  const formatted=await zip.generateAsync({type:'nodebuffer'});
  await load('Fett.'+ext,formatted);
  const second=await lastLine();
  await canvas.click({position:{x:second.x+16,y:second.y}});
  await step('Control+ArrowUp',/^Einfügemarke am Absatzanfang/,1);
  await step('Backspace',/^Fehler: Absatzgrenze/,1);
  await step('ArrowLeft',/^Einfügemarke im benachbarten Absatz/,1);
  await step('Shift+ArrowRight',/^Textauswahl/,1);
  assert.ok(await field.evaluate(el=>el.readOnly));
  await step('Delete',/^Fehler: Formatierte Absatzgrenze/,1);
  await step('ArrowLeft',/^Auswahl aufgehoben/,1);
  await step('Delete',/^Fehler: Absatzgrenze/,1);
  await step('ArrowRight',/^Einfügemarke im benachbarten Absatz/,1);
  assert.ok(formatted.equals(await save()));
  await field.fill('Neu ');
  await step('Control+Enter',/^Native/,1);
  const changed=await checkText(['Wien','Neu Graz']);
  await step('Control+z',/^Dokumentstand/,1);
  assert.ok(formatted.equals(await save()));
  await field.press('Escape');
  await load('Geprüft.'+ext,changed);
  const reopened=await lastLine();
  await canvas.click({position:{x:reopened.x+16,y:reopened.y}});
  await writeFile('qa-output/styled-boundary.'+ext,await checkText(['Wien','Neu Graz']));
  await field.press('Escape');
  console.log('PASS mixed formatting navigation and exact undo',ext);
  // The second paragraph starts on a new page by explicit formatting.
  const body=word?
   '<w:p><w:r><w:t>Wien</w:t></w:r></w:p><w:p><w:pPr><w:pageBreakBefore/></w:pPr><w:r><w:t>Graz</w:t></w:r></w:p>':
   '<text:p>Wien</text:p><text:p text:style-name="NewPage">Graz</text:p>';
  const head=xml.slice(0,first).replace('</office:automatic-styles>',
   '<style:style style:name="NewPage" style:family="paragraph" style:parent-style-name="Standard">'+
   '<style:paragraph-properties fo:break-before="page"/></style:style></office:automatic-styles>');
  zip.file(path,head+body+xml.slice(last));
  const manual=await zip.generateAsync({type:'nodebuffer'});
  await load('Manuell.'+ext,manual);
  assert.equal(await page.locator('#pages').innerText(),'1 / 2');
  const start=await lastLine();
  assert.equal(start.count,1);
  await canvas.click({position:{x:start.x,y:start.y}});
  await step('Control+ArrowDown',/^Einfügemarke am Absatzende/,1);
  await step('Delete',/^Fehler: Absatzgrenze/,1);
  await field.fill('\nZusatz');
  await step('Control+Enter',/^Native/,1);
  const shifted=await checkText(['Wien','Zusatz','Graz']);
  await writeFile('qa-output/manual-shift.'+ext,shifted);
  // Only the ordinary paragraph boundary before Zusatz can be removed.
  await step('Control+ArrowUp',/^Einfügemarke am Absatzanfang/,1);
  await step('Backspace',/^Absätze verbunden/,1);
  await writeFile('qa-output/manual-join.'+ext,await checkText(['WienZusatz','Graz']));
  assert.equal(await page.locator('#pages').innerText(),'1 / 2');
  await step('Control+z',/^Dokumentstand/,1);
  assert.ok(shifted.equals(await save()));
  await step('Shift+ArrowLeft',/^Textauswahl/,1);
  assert.equal(await selection.textContent(),'Auswahl „\n“');
  await field.fill('\nZwischen\n');
  await step('Control+Enter',/^Auswahl ersetzt/,1);
  await writeFile('qa-output/manual-replace.'+ext,await checkText(['Wien','Zwischen','Zusatz','Graz']));
  await step('Control+z',/^Dokumentstand/,1);
  assert.ok(shifted.equals(await save()));
  await step('Control+ArrowDown',/^Einfügemarke am Absatzende/,1);
  assert.equal(await page.locator('#pages').innerText(),'1 / 2');
  await step('ArrowRight',/^Einfügemarke auf Seite /,2);
  await step('Control+z',/^Dokumentstand/,1);
  assert.ok(manual.equals(await save()));
  await step('ArrowRight',/^Einfügemarke auf Seite /,2);
  await visibleMarker();
  await step('Backspace',/^Fehler: Absatzgrenze/,2);
  await step('ArrowLeft',/^Einfügemarke auf Seite /,1);
  assert.ok(manual.equals(await save()));
  await step('Control+ArrowDown',/^Einfügemarke auf Seite /,2);
  await field.fill(' geprüft');
  await step('Control+Enter',/^Native/,2);
  await writeFile('qa-output/manual-page.'+ext,await checkText(['Wien','Graz geprüft']));
  assert.equal(await page.locator('#pages').innerText(),'2 / 2');
  // DOCX now uses a terminal w:br instead of w:pageBreakBefore.
  await step('Control+ArrowUp',/^Einfügemarke am Absatzanfang/,2);
  await step('Shift+ArrowLeft',/^Fehler: Absatzgrenze/,2);
  await step('ArrowLeft',/^Einfügemarke auf Seite /,1);
  await step('Delete',/^Fehler: Absatzgrenze/,1);
  await step('ArrowRight',/^Einfügemarke auf Seite /,2);
  await step('Control+z',/^Dokumentstand/,2);
  assert.ok(manual.equals(await save()));
  await field.press('Escape');
  console.log('PASS manual page break navigation, protected boundary and exact undo',ext);
  console.log('PASS page navigation, copy, delete, replace, redo, exact insertion and undo',ext);
 }
 assert.deepEqual(errors,[]);
}finally{await browser.close();}
