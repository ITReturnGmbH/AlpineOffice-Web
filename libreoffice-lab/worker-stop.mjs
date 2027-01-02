// Exercise the pinned converter's real response handling in an isolated tab.
// An unknown response with a valid id removes the vendor's pending request
// without resolving it. Neither timeout nor explicit stop may hang the editor.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright-core';
import JSZip from 'jszip';

const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/usr/bin/chromium'});
try{
 const page=await browser.newPage({acceptDownloads:true});
 const errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 await page.addInitScript(()=>{
  window.starts=0;
  window.Worker=class extends Worker{
   constructor(...args){
    super(...args);
    if(!String(args[0]).endsWith('/browser.worker.js'))return;
    window.starts++;
    this.addEventListener('message',event=>{
     const {type,id}=event.data;
     if(!window.breakReply||type!==window.breakReply)return;
     event.stopImmediatePropagation();
     window.breakReply=null;
     window.lateReply=()=>this.dispatchEvent(new MessageEvent('message',{data:event.data}));
     this.dispatchEvent(new MessageEvent('message',{data:{type:'unsupported-reply',id}}));
    },true);
   }
   postMessage(data,...rest){
    if(data.type==='init'&&window.starts===1)return;
    return super.postMessage(data,...rest);
   }
  };
 });
 await page.goto('http://127.0.0.1:4173/');
 const el=id=>page.locator('#'+id);
 const cancel=el('worker-cancel'),field=el('caret-text');
 async function stop(accept){
  let message;
  page.once('dialog',async dialog=>{
   message=dialog.message();
   if(accept)await dialog.accept();else await dialog.dismiss();
  });
  await cancel.click();
  assert.match(message,/LibreOffice beenden/);
  if(accept){
   await cancel.waitFor({state:'hidden'});
   await el('status').filter({hasText:'Vorgang abgebrochen'}).waitFor({timeout:5000});
   assert.ok(await el('init').isEnabled());
  }else assert.ok(await cancel.isVisible());
 }
 async function start(){
  await el('init').click();
  await page.waitForFunction(()=>!document.querySelector('#file').disabled,null,{timeout:180000});
  assert.ok(await cancel.isHidden());
 }
 async function download(button){
  const pending=page.waitForEvent('download');
  await button.click();
  return readFile(await (await pending).path());
 }
 await el('init').click();
 await stop(false);
 await stop(true);
 assert.equal(await page.evaluate(()=>window.starts),1);
 console.log('PASS stalled init cancelled without automatic restart');
 await start();
 await el('file').setInputFiles('qa-output/fixture.odt');
 await page.waitForFunction(()=>!document.querySelector('#reset').disabled,null,{timeout:150000});
 await el('canvas').click({position:{x:110,y:100}});
 await el('pending-toggle').check();
 await field.fill('Probe');
 for(const manual of [true,false]){
  await page.evaluate(()=>{window.breakReply='editorOperationResult';});
  await field.press('Control+Enter');
  await page.waitForFunction(()=>!window.breakReply,null,{timeout:90000});
  if(manual){
   await field.press('ArrowRight');
   await page.keyboard.insertText('雪');
   await field.press('Control+Enter');
   await stop(false);
   assert.equal(await field.inputValue(),'雪');
   await stop(true);
  }else{
   await el('status').filter({hasText:'Zeitlimit für LibreOffice (editorOperation)'}).waitFor({timeout:55000});
  }
  await el('rescue-draft').waitFor();
  assert.ok(await cancel.isHidden());
  assert.equal(await field.inputValue(),'Probe雪');
  const rescue=await JSZip.loadAsync(await download(el('rescue-draft')),{checkCRC32:true});
  assert.equal(await rescue.file('Entwurf.txt').async('string'),'Probe雪');
  assert.deepEqual(await rescue.file('Arbeitskopie.odt').async('nodebuffer'),await readFile('qa-output/fixture.odt'));
  const hints=await rescue.file('Hinweise.txt').async('string');
  if(manual){
   assert.match(hints,/Cursorbewegung ab UTF-16-Position 5/);
   await page.getByText(/^Cursorbewegung nicht übernommen/).waitFor();
   await el('pending-state').filter({hasText:'lokal gesichert'}).waitFor();
   const local=await JSZip.loadAsync(await download(el('pending-download')),{checkCRC32:true});
   assert.equal(await local.file('Hinweise.txt').async('string'),hints);
   assert.equal(await local.file('Entwurf.txt').async('string'),'Probe雪');
   // Editing invalidates the split. Never guess a new offset.
   await field.fill('Neu: Probe雪');
   await el('pending-state').filter({hasText:'Zielposition noch nicht bestätigt'}).waitFor();
   const changed=await JSZip.loadAsync(await download(el('rescue-draft')),{checkCRC32:true});
   assert.match(await changed.file('Hinweise.txt').async('string'),/Zielposition noch nicht bestätigt/);
   await field.fill('Probe雪');
   console.log('PASS split point after cancelled worker, local and manual rescue, edited draft unbound');
  }else{
   assert.doesNotMatch(hints,/Cursorbewegung|Zielposition noch nicht bestätigt/);
   assert.ok(await page.getByText(/^Cursorbewegung nicht übernommen/).isHidden());
  }
  await start();
  await page.evaluate(()=>window.lateReply());
  assert.equal(await field.inputValue(),'Probe雪');
  assert.ok(await el('file').isEnabled());
  console.log('PASS unrecognized editor response, draft, original and restart',manual?'manual':'timeout');
 }
 await field.press('Control+Enter');
 await el('status').filter({hasText:'Native Cursor-Einfügung verifiziert'}).waitFor({timeout:90000});
 const saved=await JSZip.loadAsync(await download(page.locator('[data-format="odt"]')));
 assert.equal((await saved.file('content.xml').async('string')).split('Probe雪').length,2);
 assert.deepEqual(errors,[]);
 console.log('PASS only explicit retry inserts the draft once');
}finally{await browser.close();}
