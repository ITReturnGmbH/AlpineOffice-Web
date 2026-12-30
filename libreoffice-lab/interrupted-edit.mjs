// Interrupt a real native edit after the browser posted the request. The
// previous file and the unsent text must both be recoverable without WASM.
import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import JSZip from 'jszip';

const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/usr/bin/chromium'});
try{
 const page=await browser.newPage({acceptDownloads:true});
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript(()=>{
  window.Worker=class extends Worker{
   constructor(...args){
    super(...args);
    if(String(args[0]).endsWith('/browser.worker.js'))window.writerWorker=this;
   }
  };
 });
 await page.goto('http://127.0.0.1:4173/');
 const el=id=>page.locator('#'+id);
 async function start(){
  await el('init').click();
  await page.waitForFunction(()=>!document.querySelector('#file').disabled,null,{timeout:180000});
 }
 await start();
 await el('file').setInputFiles('qa-output/fixture.odt');
 await page.waitForFunction(()=>!document.querySelector('#reset').disabled,null,{timeout:150000});
 const canvas=el('canvas');
 const position=await canvas.evaluate(c=>{
  const {width:w,height:h}=c,data=c.getContext('2d').getImageData(0,0,w,h).data,r=c.getBoundingClientRect();
  for(let y=10;y<h;y++){
   let left=-1,count=0;
   for(let x=10;x<w-10;x++){
    const k=(y*w+x)*4;
    if(data[k]<100&&data[k+3]>200){if(left<0)left=x;count++;}
   }
   if(count>=4)return {x:(left+8)*r.width/w,y:y*r.height/h};
  }
  throw Error('Missing fixture text');
 });
 await canvas.click({position});
 const draft='Notfallprobe äöü';
 const field=el('caret-text');
 await field.fill(draft);
 assert.equal(await el('rescue-draft').isVisible(),false);
 await page.evaluate(()=>{
  const worker=window.writerWorker;
  const post=worker.postMessage.bind(worker);
  worker.postMessage=(...args)=>{
   post(...args);
   queueMicrotask(()=>worker.dispatchEvent(new Event('messageerror')));
  };
 });
 await field.press('Control+Enter');
 await el('rescue-draft').waitFor({timeout:15000});
 assert.ok(await el('init').isEnabled());
 assert.equal(await field.inputValue(),draft);
 async function download(locator){
  const pending=page.waitForEvent('download');
  await locator.click();
  return readFile(await (await pending).path());
 }
 const zip=await JSZip.loadAsync(await download(el('rescue-draft')),{checkCRC32:true});
 assert.deepEqual(await zip.file('Arbeitskopie.odt').async('nodebuffer'),await readFile('qa-output/fixture.odt'));
 assert.equal(await zip.file('Entwurf.txt').async('string'),draft);
 assert.match(await zip.file('Hinweise.txt').async('string'),/Seite 1 – Text einfügen/);
 assert.equal(await field.inputValue(),draft);
 assert.equal(await page.evaluate(()=>window.dispatchEvent(new Event('beforeunload',{cancelable:true}))),false);
 console.log('PASS interrupted native edit, exact document and separate Unicode draft');
 await start();
 assert.equal(await el('rescue-draft').isVisible(),false);
 assert.equal(await field.inputValue(),draft);
 await field.press('Control+Enter');
 await page.waitForFunction(()=>/^(Native Cursor-Einfügung verifiziert|Fehler:)/.test(document.querySelector('#status').textContent),null,{timeout:150000});
 assert.match(await el('status').innerText(),/Native Cursor-Einfügung verifiziert/);
 const saved=await JSZip.loadAsync(await download(page.locator('[data-format="odt"]')));
 const xml=await saved.file('content.xml').async('string');
 const paragraphs=await page.evaluate(xml=>{
  const parsed=new DOMParser().parseFromString(xml,'application/xml');
  const body=parsed.getElementsByTagNameNS('urn:oasis:names:tc:opendocument:xmlns:office:1.0','text')[0];
  return Array.from(body.getElementsByTagNameNS('urn:oasis:names:tc:opendocument:xmlns:text:1.0','p'),p=>p.textContent);
 },xml);
 assert.equal(paragraphs.join('\n').split(draft).length,2);
 assert.equal(paragraphs[0].replace(draft,''),'AlpineOffice Test');
 assert.ok(paragraphs[0].indexOf(draft)>0&&paragraphs[0].indexOf(draft)<'AlpineOffice'.length);
 assert.deepEqual(paragraphs.slice(1,5),['Empfaenger MUS TER.','Unveraenderter Absatz.','Artikel','Menge 12']);
 assert.ok(paragraphs.length===5||(paragraphs.length===6&&paragraphs[5]===''));
 assert.deepEqual(errors,[]);
 console.log('PASS restart and commit pending edit exactly once');
}finally{await browser.close();}
