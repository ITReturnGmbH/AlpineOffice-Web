// Static-host rehearsal on an isolated local origin with no server COOP/COEP.
import {createRequire} from 'node:module';
import {execFileSync} from 'node:child_process';
import {createServer} from 'node:http';
import {createReadStream} from 'node:fs';
import {readFile,stat} from 'node:fs/promises';
import {resolve,sep,extname} from 'node:path';
import {once} from 'node:events';
import assert from 'node:assert/strict';
const {chromium}=createRequire(new URL('../office-modules-lab/package.json',import.meta.url))('playwright-core');
const root=resolve('dist'),prefix='/AlpineOffice-Web/';
const types={'.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript','.wasm':'application/wasm','.json':'application/json','.webmanifest':'application/manifest+json','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp','.woff2':'font/woff2'};
let wasm=0,corrupt=false,disconnect=false,update=false;
const server=createServer(async(req,res)=>{
 try{
  const path=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
  if(!path.startsWith(prefix))throw Error();
  const file=resolve(root,path.slice(prefix.length)||'index.html');
  if(!file.startsWith(root+sep)||!(await stat(file)).isFile())throw Error();
  if(path.includes('/writer/wasm/'))wasm++;
  if(disconnect){res.destroy();return;}
  if(corrupt&&path.endsWith('/writer/app.js')){res.end('altered');return;}
  if(req.url.endsWith('?server-policy')){
   res.setHeader('Cross-Origin-Opener-Policy','unsafe-none');
   res.setHeader('Cross-Origin-Embedder-Policy','unsafe-none');
  }
  res.writeHead(200,{'Content-Type':types[extname(file)]||'application/octet-stream','Cache-Control':'no-store'});
  if(update&&path===prefix+'sw.js'){
   res.end(await readFile(file,'utf8')+'\n// simulate a new worker revision');return;
  }
  const stream=createReadStream(file);
  res.on('close',()=>stream.destroy());
  stream.on('error',()=>res.destroy());
  stream.pipe(res);
 }catch{res.writeHead(404);res.end();}
});
server.listen(0,'127.0.0.1');
await once(server,'listening');
const base='http://127.0.0.1:'+server.address().port+prefix;
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/usr/bin/chromium'});
try{
 const context=await browser.newContext({locale:'de-AT'});
 const page=await context.newPage();
 const lab=base+'writer/index.html';
 const notices=base+'writer/Embedded-fonts.txt';
 await page.goto(lab);
 assert.equal(await page.getByRole("link",{name:"Schriftlizenzen"}).evaluate(a=>a.href),notices);
 const link=page.getByRole('link',{name:'Konverter-Quelltext (ZIP)'});
 const download=page.waitForEvent('download');
 await link.click();
 const archive=await download;
 assert.equal(archive.suggestedFilename(),'converter-sources.zip');
 assert.equal(await archive.failure(),null);
 const metadata=await page.request.get(notices);
 assert.ok(metadata.ok());
 assert.equal((await metadata.text()).match(/^SHA-256 [0-9a-f]{64}$/gm)?.length,137);
 assert.equal(await page.evaluate(()=>crossOriginIsolated),false);
 await page.locator('#init').click();
 await page.locator('#status').filter({hasText:'COOP'}).waitFor();
 assert.equal(wasm,0);
 console.log('PASS direct access without isolation requests no engine assets');
 const stale='alpineoffice-writer:'+base+':old';
 const other='alpineoffice-writer:'+base+'other/:old';
 await page.evaluate(async keys=>{for(const key of keys)await caches.open(key);},[stale,other]);
 await page.goto(base);
 await page.waitForFunction(()=>!!navigator.serviceWorker.controller,null,{timeout:150000});
 assert.equal(await page.evaluate(()=>crossOriginIsolated),false);
 assert.equal(wasm,0);
 await page.waitForFunction(key=>caches.has(key).then(present=>!present),stale);
 assert.ok(await page.evaluate(key=>caches.has(key),other));
 console.log('PASS unisolated suite installed, no Writer WASM prefetch, scoped cleanup');
 const probe=await page.context().newPage();
 const custom=await probe.goto(lab+'?server-policy');
 assert.ok(custom.fromServiceWorker());
 for(const key of ['cross-origin-opener-policy','cross-origin-embedder-policy'])
  assert.equal(await custom.headerValue(key),'unsafe-none');
 assert.equal(await probe.evaluate(()=>crossOriginIsolated),false);
 await probe.close();
 assert.equal(wasm,0);
 console.log('PASS explicit server policy preserved');
 await page.getByRole('button',{name:/^AlpineWriter/}).first().click();
 const editor=page.locator('article.paper[contenteditable]').first();
 await editor.click();
 await page.keyboard.insertText('Entwurf im Hauptfenster');
 await page.getByRole('button',{name:'Datei',exact:true}).first().click();
 const [writer,response]=await Promise.all([
  page.context().waitForEvent('page'),
  page.context().waitForEvent('response',r=>r.url()===lab&&r.request().isNavigationRequest()),
  page.getByRole('button',{name:/LibreOffice-Labor öffnen/}).click()
 ]);
 await writer.waitForLoadState('domcontentloaded');
 assert.ok(response.fromServiceWorker());
 assert.ok(await writer.evaluate(()=>crossOriginIsolated&&typeof SharedArrayBuffer==='function'&&!opener));
 console.log('PASS isolated Writer navigation via scoped service worker');
 await writer.locator('#init').click();
 await writer.waitForFunction(()=>!document.querySelector('#file').disabled||document.querySelector('#status').textContent.startsWith('Fehler:'),null,{timeout:180000});
 assert.match(await writer.locator('#status').innerText(),/bereit/);
 await writer.getByRole('button',{name:'Neues Textdokument',exact:true}).click();
 await writer.waitForFunction(()=>/^(Neues Textdokument erstellt|Fehler:)/.test(document.querySelector('#status').textContent),null,{timeout:120000});
 assert.match(await writer.locator('#status').innerText(),/Neues Textdokument erstellt/);
 await page.getByRole('button',{name:'Zurück zum Dokument'}).click();
 assert.match(await editor.innerText(),/Entwurf im Hauptfenster/);
 assert.equal(await page.evaluate(()=>crossOriginIsolated),false);
 assert.ok(wasm>0);
 console.log('PASS real Writer engine and new ODT without server isolation headers');
 const install=writer.getByRole('button',{name:/LibreOffice offline speichern/});
 await install.waitFor();
 const packKeysFromPage=tab=>tab.evaluate(async base=>{
  const keys=(await caches.keys()).filter(k=>k.startsWith('alpineoffice-writer:'+base+':'));
  return keys.length?(await (await caches.open(keys[0])).keys()).map(r=>r.url):[];
 },base);
 assert.deepEqual(await packKeysFromPage(writer),[]);
 corrupt=true;
 await install.click();
 await writer.getByText(/^Vorgang fehlgeschlagen/).waitFor({timeout:90000});
 assert.deepEqual(await packKeysFromPage(writer),[]);
 console.log('PASS modified Writer asset rejected without partial offline package');
 corrupt=false;
 await install.click();
 const remove=writer.getByRole('button',{name:'Offline-Paket entfernen'});
 await remove.waitFor({timeout:120000});
 const urls=await packKeysFromPage(writer);
 assert.ok(urls.includes(notices)&&urls.includes(base+'writer/converter-sources.zip'));
 assert.ok(urls.every(url=>url.startsWith(base+'writer/')));
 console.log('PASS optional Writer package including sources and licenses',urls.length);
 await writer.close();
 const count=wasm;
 disconnect=true;
 const offline=await context.newPage();
 await offline.goto(lab);
 assert.ok(await offline.evaluate(()=>crossOriginIsolated));
 await offline.locator('#init').click();
 await offline.waitForFunction(()=>!document.querySelector('#file').disabled||document.querySelector('#status').textContent.startsWith('Fehler:'),null,{timeout:180000});
 assert.match(await offline.locator('#status').innerText(),/bereit/);
 await offline.getByRole('button',{name:'Neues Textdokument',exact:true}).click();
 await offline.getByText(/^Neues Textdokument erstellt/).waitFor({timeout:90000});
 await offline.locator('#canvas').click({position:{x:110,y:100}});
 const field=offline.locator('#caret-text');
 await field.fill('Österreich');
 await field.press('Control+Enter');
 await offline.locator('#status').filter({hasText:/Native .*verifiziert/}).waitFor({timeout:90000});
 const [file]=await Promise.all([offline.waitForEvent('download'),offline.locator('[data-format="odt"]').click()]);
 const text=execFileSync('python3',['-c',`
import sys
from xml.etree import ElementTree as ET
from zipfile import ZipFile
with ZipFile(sys.argv[1]) as archive:
    body=ET.fromstring(archive.read("content.xml")).find(".//{*}body")
    print("".join(body.itertext()).strip(),end="")
`,await file.path()],{encoding:'utf8'});
 assert.equal(text,'Österreich');
 assert.equal(wasm,count);
 console.log('PASS cold Writer start, input and verified ODT with disconnected server');
 await offline.getByRole('button',{name:'Offline-Paket entfernen'}).click();
 await offline.getByRole('button',{name:/LibreOffice offline speichern/}).waitFor();
 assert.deepEqual(await packKeysFromPage(offline),[]);
 assert.ok(await page.evaluate(key=>caches.has(key),other));
 assert.match(await editor.innerText(),/Entwurf im Hauptfenster/);
 assert.ok(await page.evaluate(async()=>!!await caches.match(new URL('index.html',location.href))));
 console.log('PASS removed only the optional package');
 // A controlling worker can change while a user's draft is open.
 // Display a warning rather than automatically reloading the document.
 await field.fill('Offener Entwurf');
 disconnect=false;update=true;
 await page.evaluate(async()=>{await (await navigator.serviceWorker.ready).update();});
 await offline.getByText(/^Neue Version verfügbar. Offene Entwürfe/).waitFor({timeout:150000});
 assert.equal(await field.inputValue(),'Offener Entwurf');
 assert.ok(await offline.getByRole('button',{name:/LibreOffice offline speichern/}).isHidden());
 assert.match(await editor.innerText(),/Entwurf im Hauptfenster/);
 console.log('PASS worker change keeps both drafts and disables outdated package controls');
}finally{
 await browser.close();server.close();
}
