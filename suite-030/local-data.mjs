// Disposable browser, no permission grants and synthetic fixtures only.
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const {chromium}=createRequire(new URL('../office-modules-lab/package.json',import.meta.url))('playwright-core');
const root=new URL(process.env.SUITE_URL||'http://127.0.0.1:4181/');
const marker='PrivateProbe030';
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/usr/bin/chromium'});
try{
 const ctx=await browser.newContext({serviceWorkers:'block',permissions:[]});
 const unexpected=[],permissions=[],errors=[];
 // This test must never transmit document data or contact a remote host.
 await ctx.route('**/*',route=>{
  const req=route.request(),url=new URL(req.url());
  if(url.origin!==root.origin||req.method()!=='GET'||req.postData()!==null||
     req.url().includes(marker)||JSON.stringify(req.headers()).includes(marker)){
   unexpected.push([req.method(),url.origin,req.resourceType()]);
   return route.abort();
  }
  return route.continue();
 });
 await ctx.routeWebSocket('**/*',socket=>{unexpected.push('WebSocket');socket.close();});
 await ctx.exposeFunction('recordPermission',name=>permissions.push(name));
 await ctx.addInitScript(()=>{
  // Make a surprise picker or storage request fail rather than opening it.
  for(const [object,names] of [[window,['showOpenFilePicker','showDirectoryPicker','showSaveFilePicker']],
   [navigator.storage,['persist']],[navigator.clipboard,['read','readText','write','writeText']],
   [navigator.mediaDevices,['getUserMedia','getDisplayMedia']],[window.Notification,['requestPermission']]]){
   for(const name of names)if(typeof object?.[name]==='function'){
    Object.defineProperty(object,name,{value:async()=>{
     await window.recordPermission(name);
     throw new DOMException('Denied by test','NotAllowedError');
    }});
   }
  }
 });
 const page=await ctx.newPage();
 page.on('pageerror',error=>errors.push(error.message));
 const click=name=>page.getByRole('button',{name,exact:typeof name==='string'}).first().click();
 let importing=false,pickers=0;
 page.on('filechooser',()=>{pickers++;if(!importing)unexpected.push('File picker');});
 for(const name of ['Writer','Calc','Slides','Notes','Draw','PDF']){
  await page.goto(root.href);await click(new RegExp('^Alpine'+name));
  await page.locator('.toolbar').waitFor();
  if(name==='Writer')await page.locator('article.paper[contenteditable]').first().fill(marker);
  if(name==='Calc')await page.getByLabel('A1',{exact:true}).first().fill(marker);
  if(name==='Slides'||name==='Notes')await page.getByLabel('Inhalt',{exact:true}).first().fill(marker);
  if(name==='Draw')await click('Rechteck');
  if(!['Draw','PDF'].includes(name))await page.locator('#save-state').filter({hasText:'Lokal gespeichert'}).waitFor();
 }
 assert.equal(pickers,0);
 const file='results/rich-writer.docx';
 const original=await readFile(file);
 await page.goto(root.href);
 importing=true;
 const picker=page.waitForEvent('filechooser');
 await click(/Öffnen/);
 await (await picker).setFiles(file);
 importing=false;
 const paper=page.locator('article.paper[contenteditable]').first();
 await paper.click();await page.keyboard.press('Control+End');await page.keyboard.insertText(marker);
 await page.locator('#save-state').filter({hasText:'Lokal gespeichert'}).waitFor();
 await click('Datei');
 const pending=page.waitForEvent('download');
 await click(/^Word-Datei/);
 const copy=await pending;
 assert.equal(await copy.failure(),null);
 assert.notDeepEqual(await readFile(await copy.path()),original);
 assert.deepEqual(await readFile(file),original);
 assert.equal(pickers,1);
 assert.deepEqual(permissions,[]);
 assert.deepEqual(unexpected,[]);
 assert.deepEqual(errors,[]);
 console.log('PASS six module starts, local edits, one selected DOCX, separate download, original unchanged');
 console.log('PASS only same-origin GET requests, no marker in request URLs or headers, no monitored permission requests');
}finally{await browser.close();}
