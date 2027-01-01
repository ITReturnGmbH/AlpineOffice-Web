// Disposable profile and a blank synthetic document. Hold a cursor request
// after a confirmed insertion, then type while that movement is pending.
import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const require=createRequire(new URL('../libreoffice-lab/package.json',import.meta.url));
const {chromium}=require('playwright-core'),Zip=require('jszip');
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/usr/bin/chromium'});
try{
 const page=await browser.newPage({serviceWorkers:'block',acceptDownloads:true});
 page.setDefaultTimeout(90000);
 const el=id=>page.locator('#'+id);
 await page.goto('http://127.0.0.1:4173/');
 await el('init').click();
 await page.getByRole('button',{name:'Neues Textdokument',exact:true}).click();
 await el('status').filter({hasText:/^Neues Textdokument erstellt/}).waitFor();
 await el('canvas').click({position:{x:110,y:100}});
 await el('pending-toggle').check();
 const field=el('caret-text');
 await field.fill('Alpen');
 await page.evaluate(()=>{
  const marker=document.querySelector('#caret-marker'),start=marker.style.left;
  const send=Worker.prototype.postMessage;
  Worker.prototype.postMessage=function(...args){
   if(marker.style.left===start)return send.apply(this,args);
   Worker.prototype.postMessage=send;
   window.resumeMove=()=>send.apply(this,args);
  };
  const field=document.querySelector('#caret-text');
  field.form.requestSubmit();
  field.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowLeft',bubbles:true,cancelable:true}));
 });
 await page.waitForFunction(()=>!!window.resumeMove);
 await field.fill('Gruß');
 await el('pending-state').filter({hasText:'Zielposition noch nicht bestätigt'}).waitFor();
 const download=page.waitForEvent('download');
 await el('pending-download').click();
 const saved=await Zip.loadAsync(await readFile(await (await download).path()),{checkCRC32:true});
 assert.equal(await saved.file('Entwurf.txt').async('string'),'Gruß');
 const work=await saved.file('Arbeitskopie.odt').async('nodebuffer');
 const text=async bytes=>{
  const zip=await Zip.loadAsync(bytes,{checkCRC32:true});
  return page.evaluate(xml=>Array.from(new DOMParser().parseFromString(xml,'application/xml')
   .getElementsByTagNameNS('*','p'),p=>p.textContent).join(''),await zip.file('content.xml').async('string'));
 };
 assert.equal(await text(work),'Alpen');
 await page.evaluate(()=>window.resumeMove());
 await page.locator('#caret-cancel:enabled').waitFor();
 assert.equal(await field.inputValue(),'Gruß');
 await field.press('Control+Enter');
 await page.locator('#caret-cancel:enabled').waitFor();
 const [file]=await Promise.all([page.waitForEvent('download'),field.press('Control+s')]);
 assert.equal(await text(await readFile(await file.path())),'AlpeGrußn');
 console.log('PASS verified insertion stays in ODT, only pending suffix in ZIP, exact subsequent edit');
}finally{await browser.close();}
