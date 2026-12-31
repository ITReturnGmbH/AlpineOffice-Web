// Run against the unmodified python-pptx v1.0.2 PowerPoint for Mac fixture.
// https://github.com/scanny/python-pptx/blob/v1.0.2/features/steps/test_files/sld-background.pptx
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
const {chromium}=createRequire(new URL('../office-modules-lab/package.json',import.meta.url))('playwright-core');
const JSZip=createRequire(new URL('../libreoffice-lab/package.json',import.meta.url))('jszip');
const input=await readFile(process.argv[2]);
assert.equal(createHash('sha256').update(input).digest('hex'),
 '978f1467210c82d11879434294dd3cf3d4305d3fd1f1cd146f6cfd7fd9cb99cb');
const source=await JSZip.loadAsync(input,{checkCRC32:true});
assert.match(await source.file('docProps/app.xml').async('string'),/>Microsoft Macintosh PowerPoint</);
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/usr/bin/chromium'});
try{
 const page=await browser.newPage({serviceWorkers:'block',acceptDownloads:true});
 const click=name=>page.getByRole('button',{name,exact:typeof name==='string'}).first().click();
 const color=page.getByLabel('Folienhintergrund',{exact:true});
 const second=()=>page.getByLabel('Folie',{exact:true}).selectOption({index:1});
 async function open(buffer){
  await page.goto('http://127.0.0.1:4181/');
  const chooser=page.waitForEvent('filechooser');
  await click(/Öffnen/);
  await (await chooser).setFiles({name:'slides.pptx',mimeType:'application/vnd.openxmlformats-officedocument.presentationml.presentation',buffer});
 }
 async function verify(changed){
  const download=page.waitForEvent('download');
  await click('PPTX-Kopie herunterladen');
  const bytes=await readFile(await (await download).path());
  const output=await JSZip.loadAsync(bytes,{checkCRC32:true});
  assert.deepEqual(Object.keys(output.files).sort(),Object.keys(source.files).sort());
  const differences=[];
  for(const name of Object.keys(source.files)){
   if(source.files[name].dir)continue;
   if(!(await source.file(name).async('nodebuffer')).equals(await output.file(name).async('nodebuffer')))differences.push(name);
  }
  assert.deepEqual(differences.sort(),changed.slice().sort());
  return bytes;
 }
 await open(input);
 assert.equal(await color.inputValue(),'inherit');
 await second();
 assert.equal(await color.inputValue(),'#ff0000');
 await color.selectOption('#143963');
 const copy=await verify(['ppt/slides/slide2.xml']);
 await click('Rückgängig');
 await verify([]);
 await open(copy);
 assert.equal(await color.inputValue(),'inherit');
 await second();
 assert.equal(await color.inputValue(),'#143963');
 console.log('PASS PowerPoint for Mac fixture, local RGB, inherited background, undo, package entries and reload');
 const effect=page.getByLabel('Folienübergang',{exact:true});
 await open(input);
 assert.equal(await effect.inputValue(),'none');
 await effect.selectOption('fade');
 await second();
 await effect.selectOption('push-l');
 const transitions=await verify(['ppt/slides/slide1.xml','ppt/slides/slide2.xml']);
 await click('Rückgängig');await click('Rückgängig');
 await verify([]);
 await open(transitions);
 assert.equal(await effect.inputValue(),'fade');
 await second();
 assert.equal(await effect.inputValue(),'push-l');
 console.log('PASS PowerPoint for Mac fixture, fade, push, undo and reload');
 await open(input);
 const label=name=>page.getByLabel(name,{exact:true});
 await click('Textfeld einfügen');
 await label('Text 1').fill('Alpen & Täler\nGraz');
 await label('Notiz 1').fill('Nur intern\nWien');
 const pending=page.waitForEvent('download');
 await click('PPTX-Kopie herunterladen');
 const path=await (await pending).path();
 execFileSync('python3',['-c',`
from pptx import Presentation
import sys
slides=Presentation(sys.argv[1]).slides
assert len(slides)==2
assert [s.text for s in slides[0].shapes if s.has_text_frame]==['Alpen & Täler'+chr(11)+'Graz']
assert slides[0].notes_slide.notes_text_frame.text=='Nur intern'+chr(11)+'Wien'
assert not slides[1].has_notes_slide
`,path]);
 for(let i=0;i<3;i++)await click('Rückgängig');
 await verify([]);
 await open(await readFile(path));
 for(const [name,value] of [['Text 1','Alpen & Täler'],['Text 2','Graz'],['Notiz 1','Nur intern'],['Notiz 2','Wien']])
  assert.equal(await label(name).inputValue(),value);
 await second();
 assert.equal(await label('Notiz 1').inputValue(),'');
 assert.equal(await label('Text 1').count(),0);
 console.log('PASS PowerPoint for Mac fixture, multiline text box, first notes, undo and reopen');
}finally{await browser.close();}
