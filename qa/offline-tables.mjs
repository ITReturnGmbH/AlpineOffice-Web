// Local test only. Install in a disposable profile, then exercise the
// lazy file writers in separate offline tabs with the HTTP cache disabled.
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const {chromium}=createRequire(new URL('../office-modules-lab/package.json',import.meta.url))('playwright-core');
const JSZip=createRequire(new URL('../libreoffice-lab/package.json',import.meta.url))('jszip');
const url=new URL(process.env.SUITE_URL||'http://127.0.0.1:4181/');
assert.ok(['localhost','127.0.0.1','[::1]'].includes(url.hostname));
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/usr/bin/chromium'});
try{
 const ctx=await browser.newContext({locale:'de-AT'});
 const initial=await ctx.newPage();
 await initial.goto(url.href);
 await initial.waitForFunction(()=>!!navigator.serviceWorker.controller,null,{timeout:150000});
 await initial.close();
 await ctx.setOffline(true);
 for(const kind of ['Calc','Slides']){
  const page=await ctx.newPage();
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  const session=await ctx.newCDPSession(page);
  await session.send('Network.enable');
  await session.send('Network.setCacheDisabled',{cacheDisabled:true});
  await page.goto(url.href);
  assert.equal(await page.evaluate(()=>navigator.onLine),false);
  const field=name=>page.getByLabel(name,{exact:true}).first();
  const click=name=>page.getByRole('button',{name,exact:typeof name==='string'}).first().click();
  page.on('dialog',dialog=>dialog.accept());
  await click(new RegExp('^Alpine'+kind));
  if(kind==='Calc'){
   for(const [key,value] of Object.entries({B2:'Stadt',C2:'Gäste',B3:'Wien',C3:'=6*7'}))await field(key).fill(value);
   await field('B2').click({modifiers:['Shift']});
   await click('Bearbeiten');
  }else{
   await click('Folientabelle');
   await field('Tabellendaten').fill('Stadt\tGäste\nWien\t42');
   await click('Tabelle übernehmen');await click('Folie hinzufügen');
   await click('Folienform');await field('Formtyp').selectOption('triangle');
   await field('Füllfarbe').selectOption('872E65');await click('Form übernehmen');
   await page.locator('.editor-stage .slide-shape').evaluate(img=>img.decode());
   await click('Textfelder');await field('Text im Feld').fill('Alpen offline');
   await click('Textfeld übernehmen');
   await click('Datei');
  }
  const download=page.waitForEvent('download');
  await click(kind==='Calc'?'Auswahl als Excel-Tabelle':/PowerPoint/);
  const saved=await download;
  assert.equal(await saved.failure(),null);
  const archive=await JSZip.loadAsync(await readFile(await saved.path()),{checkCRC32:true});
  const xml=await archive.file(kind==='Calc'?'xl/worksheets/sheet1.xml':'ppt/slides/slide1.xml').async('text');
  assert.match(xml,/Wien/);assert.match(xml,/>42</);
  if(kind==='Calc'){
   assert.match(await archive.file('xl/tables/table1.xml').async('text'),/autoFilter ref="A1:B2"/);
   await field('B4').fill('3');await field('C4').fill('4');await field('D4').fill('=SUMME(B4:C4)');
   await field('B4').click({modifiers:['Shift']});
   await click('Bereich kopieren');await field('B6').click();await click('Mit Formeln einfügen');
   await field('B6').fill('8');await field('B6').press('Tab');
   assert.equal(await field('D4').inputValue(),'7');
   assert.equal(await field('D6').inputValue(),'12');
   await field('D6').click();
   assert.equal(await field('Formelleiste').inputValue(),'=SUMME(B6:C6)');
   console.log('PASS offline formula copy and independent recalculation');
   await field('B7').fill('Alpen-007');
   await field('C7').fill('=RECHTS(B7;3)');
   await field('D7').fill('=WENN(LÄNGE(B7)=9;"#Berg";"Tal")');
   await field('B8').click();
   assert.equal(await field('C7').inputValue(),'007');
   assert.equal(await field('D7').inputValue(),'#Berg');
   await field('E3').fill('4');
   await field('E4').fill('6');
   await field('C8').fill('=1E3+POTENZ(E3;2)');
   await field('C8').click();
   await click('Bereich kopieren');await field('C9').click();await click('Mit Formeln einfügen');
   await field('B9').click();
   assert.equal(await field('C8').inputValue(),'1016');
   assert.equal(await field('C9').inputValue(),'1036');
   await field('C9').click();
   assert.equal(await field('Formelleiste').inputValue(),'=1E3+POTENZ(E4;2)');
   await click('Datei');
   for(const [button,part] of [[/OpenDocument-Tabelle/,'content.xml'],[/Excel-Arbeitsmappe/,'xl/worksheets/sheet1.xml']]){
    const pending=page.waitForEvent('download');
    await click(button);
    const file=await pending;
    const zip=await JSZip.loadAsync(await readFile(await file.path()),{checkCRC32:true});
    const sheet=await zip.file(part).async('text');
    assert.match(sheet,/RIGHT\(/);
    assert.match(sheet,/LEN\(/);
    assert.match(sheet,/>007</);
    assert.match(sheet,/>#Berg</);
    assert.ok(sheet.includes(part==='content.xml'?'of:=1E3+POWER([.E4];2)':'1E3+POWER(E4,2)'));
    assert.match(sheet,/>1036</);
   }
   console.log('PASS offline scientific literals, shifted references, text functions and cached results in ODS and XLSX');
  }else{
   assert.match(xml,/<a:tbl>/);
   const second=await archive.file('ppt/slides/slide2.xml').async('text');
   assert.match(second,/>Alpen offline</);
   assert.match(second,/<a:prstGeom prst="triangle"/);
   assert.match(second,/<a:srgbClr val="872E65"/);
   await click('Datei');
   const html=page.waitForEvent('download');
   await click('Folien (.html)');
   const output=await ctx.newPage();
   await output.setContent(await readFile(await (await html).path(),'utf8'));
   const shape=output.locator('section img.slide-shape');
   await shape.evaluate(img=>img.decode());
   assert.equal(await shape.getAttribute('alt'),'Dreieck · Violett');
   assert.equal(await output.locator('table td').last().innerText(),'42');
   assert.equal(await output.locator('section .slide-labels text').textContent(),'Alpen offline');
   await output.close();
   console.log('PASS offline native triangle in editable PPTX and standalone HTML');
   await click('Start');await click('Folie ausblenden');
   await click('Datei');
   const publicFile=page.waitForEvent('download');
   await click('Folien (.html)');
   const audience=await readFile(await (await publicFile).path(),'utf8');
   assert.match(audience,/Wien/);
   assert.doesNotMatch(audience,/Alpen offline|Dreieck · Violett/);
   console.log('PASS offline HTML omits hidden shape and label');
   // Reopen the generated deck in a fresh offline tab. No PPTX editor
   // assets should depend on opening a presentation while online.
   const edit=await ctx.newPage();
   const editSession=await ctx.newCDPSession(edit);
   await editSession.send('Network.enable');
   await editSession.send('Network.setCacheDisabled',{cacheDisabled:true});
   assert.ok((await edit.goto(url.href)).fromServiceWorker());
   assert.equal(await edit.evaluate(()=>navigator.onLine),false);
   edit.on('pageerror',error=>errors.push(error.message));
   edit.on('dialog',dialog=>dialog.accept());
   const picker=edit.waitForEvent('filechooser');
   await edit.getByRole('button',{name:/Öffnen/}).first().click();
   await (await picker).setFiles({name:'Tabelle.pptx',mimeType:'application/vnd.openxmlformats-officedocument.presentationml.presentation',buffer:await readFile(await saved.path())});
   await edit.getByRole('button',{name:'Textfeld einfügen'}).click();
   await edit.keyboard.insertText('Österreich & Tirol');
   await edit.getByLabel('Notiz 1',{exact:true}).fill('Intern & vertraulich');
   await edit.getByRole('button',{name:'Folie ausblenden',exact:true}).click();
   const copy=edit.waitForEvent('download');
   await edit.getByRole('button',{name:'PPTX-Kopie herunterladen'}).click();
   const edited=await JSZip.loadAsync(await readFile(await (await copy).path()),{checkCRC32:true});
   const first=await edited.file('ppt/slides/slide1.xml').async('text');
   assert.match(first,/<p:sld\b[^>]* show="0"/);
   assert.match(await edited.file('docProps/app.xml').async('text'),/<HiddenSlides>1<\/HiddenSlides>/);
   assert.match(first,/Österreich &amp; Tirol/);
   assert.doesNotMatch(first,/Intern|vertraulich/);
   assert.match(await edited.file('ppt/notesSlides/notesSlide1.xml').async('text'),/Intern &amp; vertraulich/);
   const otherNotes='ppt/notesSlides/notesSlide2.xml';
   assert.equal(await edited.file(otherNotes).async('text'),await archive.file(otherNotes).async('text'));
   assert.match(first,/<a:tbl>/);assert.match(first,/>42</);
   assert.equal(await edited.file('ppt/slides/slide2.xml').async('text'),second);
   for(const [command,expected] of [['Rückgängig',archive],['Wiederholen',edited]]){
    const button=edit.getByRole('button',{name:command,exact:true});
    for(let i=0;i<4;i++)await button.click();
    assert.ok(await button.isDisabled());
    const pending=edit.waitForEvent('download');
    await edit.keyboard.press('Control+s');
    const actual=await JSZip.loadAsync(await readFile(await (await pending).path()),{checkCRC32:true});
    assert.deepEqual(Object.keys(actual.files).sort(),Object.keys(expected.files).sort());
    for(const key of Object.keys(expected.files)){
     if(expected.files[key].dir)continue;
     const bytes=await actual.file(key).async('nodebuffer');
     assert.ok(bytes.equals(await expected.file(key).async('nodebuffer')),command+' '+key);
    }
    console.log('PASS offline history restores all PPTX parts',command);
   }
   await edit.close();
   console.log('PASS offline PPTX text box and private notes, unchanged table and second slide with notes');
  }
  assert.deepEqual(errors,[]);
  console.log('PASS offline table export',kind,saved.suggestedFilename());
  await page.close();
 }
}finally{await browser.close();}
