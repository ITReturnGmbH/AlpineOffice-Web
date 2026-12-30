// Test PDF conversion through the offline UI with native and legacy streams.
import {execFileSync} from 'node:child_process';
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
 for(const legacy of [false,true]){
  const page=await ctx.newPage();
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  const session=await ctx.newCDPSession(page);
  await session.send('Network.enable');
  await session.send('Network.setCacheDisabled',{cacheDisabled:true});
  await page.goto(url.href);
  assert.equal(await page.evaluate(()=>navigator.onLine),false);
  const click=name=>page.getByRole('button',{name,exact:typeof name==='string'}).first().click();
  if(!legacy){
   const names=['LICENSE.txt','cmaps/LICENSE','iccs/LICENSE',
    'standard_fonts/LICENSE_FOXIT','standard_fonts/LICENSE_LIBERATION',
    ...['JBIG2','OPENJPEG','PDFJS_JBIG2','PDFJS_OPENJPEG','PDFJS_QCMS','QCMS'].map(name=>'wasm/LICENSE_'+name)];
   for(const name of [...names.map(n=>'pdfjs/'+n),'pdf-tools/THIRD_PARTY_LICENSES','pdf-tools/arshad-shah-qpdf-wasm-license.txt']){
    const path='assets/'+name;
    const bytes=await page.evaluate(async path=>{
     const response=await fetch(path);
     if(!response.ok)throw Error(path+' '+response.status);
     return [...new Uint8Array(await response.arrayBuffer())];
    },path);
    assert.deepEqual(Buffer.from(bytes),await readFile(new URL('../suite-030/dist/'+path,import.meta.url)));
   }
   console.log('PASS 11 offline PDF.js and two qpdf notices match the build');
  }
  if(legacy)await page.evaluate(()=>{
   if(!delete ReadableStream.prototype[Symbol.asyncIterator])throw Error('Cannot simulate legacy stream');
  });
  const [chooser]=await Promise.all([page.waitForEvent('filechooser'),click(/Öffnen/)]);
  await chooser.setFiles({name:'Folien.pdf',mimeType:'application/pdf',
   buffer:await readFile(new URL('../suite-030/results/slides.pdf',import.meta.url))});
  try{
   if(!legacy){
    await click('Werkzeuge');
    await click('Verlustfrei optimieren');
    const [download]=await Promise.all([page.waitForEvent('download'),click('Optimierte PDF speichern')]);
    const original=await readFile(new URL('../suite-030/results/slides.pdf',import.meta.url));
    const optimized=await readFile(await download.path());
    assert.notDeepEqual(optimized,original);
    const words=input=>execFileSync('pdftotext',['-layout','-enc','UTF-8','-','-'],{input,encoding:'utf8'});
    assert.match(words(original),/Grüße aus Österreich/);
    assert.equal(words(optimized),words(original));
    for(const n of ['1','2']){
     const image=input=>execFileSync('pdftoppm',['-f',n,'-singlefile','-scale-to','640','-png','-'],{input});
     const reference=image(original);
     assert.ok(reference.length>100);
     assert.deepEqual(image(optimized),reference);
    }
    console.log('PASS offline qpdf optimization retains text and rendered pages');
   }
   await click('Export');
   await click('PowerPoint mit Text');
   const [file]=await Promise.all([page.waitForEvent('download'),click('Exportieren')]);
   assert.equal(await file.failure(),null);
   const archive=await JSZip.loadAsync(await readFile(await file.path()),{checkCRC32:true});
   const slides=archive.file(/^ppt\/slides\/slide\d+\.xml$/);
   assert.equal(slides.length,2);
   for(const [index,expected] of ['Alpine 030','Zweite Grüße aus Österreich Budget 50 €'].entries()){
    const xml=await archive.file('ppt/slides/slide'+(index+1)+'.xml').async('text');
    const words=await page.evaluate(xml=>{
     const doc=new DOMParser().parseFromString(xml,'application/xml');
     return Array.from(doc.getElementsByTagNameNS('*','t'),n=>n.textContent).join(' ').trim().replace(/\s+/g,' ');
    },xml);
    assert.equal(words,expected);
   }
   assert.deepEqual(errors,[]);
   console.log('PASS offline PDF to editable PPTX',legacy?'with getReader':'with native iteration');
  }catch(error){console.error(errors,(await page.locator('body').innerText()).slice(-650));throw error;}
  await page.close();
 }
}finally{await browser.close();}
