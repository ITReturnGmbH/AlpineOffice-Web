// Run from the repository root after formats.py generate and a local web build.
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const {chromium}=createRequire(new URL('../office-modules-lab/package.json',import.meta.url))('playwright-core');
const JSZip=createRequire(new URL('../libreoffice-lab/package.json',import.meta.url))('jszip');
const url=new URL(process.env.SUITE_URL||'http://127.0.0.1:4181/');
assert.ok(['localhost','127.0.0.1','[::1]'].includes(url.hostname));
const original=await readFile(new URL('../suite-030/results/input.pptx',import.meta.url));
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/usr/bin/chromium'});
try{
 const ctx=await browser.newContext({locale:'de-AT'});
 const initial=await ctx.newPage();
 await initial.goto(url.href);
 await initial.waitForFunction(()=>!!navigator.serviceWorker.controller,null,{timeout:150000});
 await initial.close();
 await ctx.setOffline(true);
 const page=await ctx.newPage();
 const errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 page.on('dialog',dialog=>dialog.accept());
 const session=await ctx.newCDPSession(page);
 await session.send('Network.enable');
 await session.send('Network.setCacheDisabled',{cacheDisabled:true});
 const click=name=>page.getByRole('button',{name,exact:typeof name==='string'}).first().click();
 const note=page.getByLabel('Notiz 1',{exact:true});
 await session.send('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0});
 async function open(buffer){
  assert.ok((await page.goto(url.href)).fromServiceWorker());
  assert.equal(await page.evaluate(()=>navigator.onLine),false);
  const picker=page.waitForEvent('filechooser');
  await click(/Öffnen/);
  await (await picker).setFiles({name:'Test.pptx',mimeType:'application/vnd.openxmlformats-officedocument.presentationml.presentation',buffer});
  await page.getByRole('dialog',{name:/PPTX bearbeiten/}).waitFor();
 }
 async function save(){
  const download=page.waitForEvent('download');
  await click('PPTX-Kopie herunterladen');
  return JSZip.loadAsync(await readFile(await (await download).path()),{checkCRC32:true});
 }
 await open(original);
 await note.fill('Nur im Vortragspult');
 await click('Folie ausblenden');
 const saved=await save();
 const props=await saved.file('docProps/app.xml').async('text');
 assert.match(props,/<HiddenSlides>1<\/HiddenSlides>/);
 assert.match(props,/<Notes>1<\/Notes>/);
 const locations=[];
 for(const entry of Object.values(saved.files)){
  if(!entry.dir&&(await entry.async('text')).includes('Nur im Vortragspult'))locations.push(entry.name);
 }
 assert.deepEqual(locations,['ppt/notesSlides/notesSlide1.xml']);
 await click('Rückgängig');await click('Rückgängig');
 const reset=await save(),source=await JSZip.loadAsync(original);
 assert.deepEqual(Object.keys(reset.files).sort(),Object.keys(source.files).sort());
 for(const key of Object.keys(source.files)){
  if(!source.files[key].dir)
   assert.deepEqual(await reset.file(key).async('nodebuffer'),await source.file(key).async('nodebuffer'),key);
 }
 await click('Schließen');
 console.log('PASS offline first note, hidden count, text confined to notes and byte-exact undo');

 // A package with orphaned note parts must not be overwritten. Ordinary
 // slide editing must still preserve the original orphaned part verbatim.
 const orphan='ppt/notesMasters/notesMaster1.xml';
 source.file(orphan,'<original/>',{createFolders:false});
 await open(await source.generateAsync({type:'nodebuffer'}));
 assert.equal(await note.count(),0);
 await page.getByLabel('Text 1',{exact:true}).fill('Test');
 const guarded=await save();
 assert.equal(await guarded.file(orphan).async('text'),'<original/>');
 assert.deepEqual(Object.keys(guarded.files).sort(),Object.keys(source.files).sort());
 assert.deepEqual(errors,[]);
 console.log('PASS offline orphaned master remains untouched during slide edit');
}finally{await browser.close();}
