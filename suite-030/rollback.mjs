// Disposable origin. Only use fresh browser profiles and synthetic notes.
import {createRequire} from 'node:module';
import {createServer} from 'node:http';
import {createReadStream} from 'node:fs';
import {readFile,stat} from 'node:fs/promises';
import {extname,resolve,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {once} from 'node:events';
import assert from 'node:assert/strict';
const {chromium}=createRequire(new URL('../office-modules-lab/package.json',import.meta.url))('playwright-core');
const previous=resolve(process.argv[2]);
const preview=fileURLToPath(new URL('./dist',import.meta.url));
const version=async dir=>JSON.parse(await readFile(resolve(dir,'version.json'),'utf8')).version;
assert.equal(await version(previous),'0.2.13');
assert.equal(await version(preview),'0.3.0-alpha.1');
let root=previous;
const mime={'.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript','.json':'application/json','.webmanifest':'application/manifest+json','.wasm':'application/wasm','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp','.woff2':'font/woff2'};
const server=createServer(async(req,res)=>{
 try{
  const path=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
  const target=resolve(root,'.'+(path==='/'?'/index.html':path));
  if(!target.startsWith(root+sep)||!(await stat(target)).isFile())throw Error();
  res.writeHead(200,{'Content-Type':mime[extname(target)]||'application/octet-stream',
   'Cache-Control':'no-store','Cross-Origin-Opener-Policy':'same-origin','Cross-Origin-Embedder-Policy':'require-corp'});
  const stream=createReadStream(target);
  stream.on('error',()=>res.destroy());
  res.on('close',()=>stream.destroy());
  stream.pipe(res);
 }catch{res.writeHead(404);res.end();}
});
server.listen(0,'127.0.0.1');
await once(server,'listening');
let browser;
try{
 browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/usr/bin/chromium'});
 const ctx=await browser.newContext();
 const page=await ctx.newPage();
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.setDefaultTimeout(150000);
 await page.goto('http://127.0.0.1:'+server.address().port+'/');
 await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
 async function checkVersion(expected){
  const current=await page.evaluate(async()=> {
   const response=await fetch('./version.json');
   return (await response.json()).version;
  });
  assert.equal(current,expected);
  await page.getByText('Vorschau '+expected,{exact:true}).waitFor({timeout:20000});
 }
 async function note(title){
  await page.getByRole('button',{name:/^AlpineNotes/}).first().click();
  await page.getByLabel('Seitentitel',{exact:true}).fill(title);
  await page.getByLabel('Inhalt',{exact:true}).fill('Prüfung '+title+' äöü');
  await page.locator('#save-state').filter({hasText:'Lokal gespeichert'}).waitFor();
 }
 async function records(){
  return page.evaluate(async()=>{
   const db=await new Promise((ok,fail)=>{
    const req=indexedDB.open('alpineoffice');
    req.onsuccess=()=>ok(req.result);req.onerror=()=>fail(req.error);
   });
   const docs=await new Promise((ok,fail)=>{
    const req=db.transaction('documents').objectStore('documents').getAll();
    req.onsuccess=()=>ok(req.result);req.onerror=()=>fail(req.error);
   });
   db.close();
   return docs.filter(d=>d.kind==='notes').map(d=>({id:d.id,pages:d.data.pages}));
  });
 }
 async function switchBuild(dir){
  root=dir;
  await page.evaluate(async()=>{
   const registration=await navigator.serviceWorker.ready;
   const old=navigator.serviceWorker.controller;
   window.controllerSwitched=false;
   navigator.serviceWorker.addEventListener('controllerchange',()=>{
    if(navigator.serviceWorker.controller!==old)window.controllerSwitched=true;
   });
   await registration.update();
  });
  await page.waitForFunction(()=>window.controllerSwitched);
  await page.reload();
  await checkVersion(await version(dir));
 }
 await checkVersion('0.2.13');
 await note('Altbestand');
 const old=await records();
 assert.ok(old.some(d=>d.pages.some(p=>p.text==='Prüfung Altbestand äöü')));
 await switchBuild(preview);
 assert.deepEqual(await records(),old);
 console.log('PASS upgrade from 0.2.13 keeps existing note');
 await note('Alpha');
 const both=await records();
 assert.equal(both.length,old.length+1);
 assert.ok(both.some(d=>d.pages.some(p=>p.text==='Prüfung Alpha äöü')));
 await switchBuild(previous);
 assert.deepEqual(await records(),both);
 await ctx.setOffline(true);
 await page.reload();
 await checkVersion('0.2.13');
 assert.deepEqual(await records(),both);
 assert.deepEqual(errors,[]);
 console.log('PASS 0.2.13 restored and available offline, both note IDs and pages unchanged');
}finally{
 await browser?.close();
 server.closeAllConnections();
 server.close();
}
