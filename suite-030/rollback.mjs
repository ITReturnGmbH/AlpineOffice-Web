// Disposable origin. Only use fresh browser profiles and synthetic documents.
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
 const kinds=['calc','draw','notes','pdf','slides','writer'];
 async function createSet(title){
  for(const name of ['Writer','Calc','Slides','Draw','PDF']){
   await page.getByRole('button',{name:new RegExp('^Alpine'+name)}).first().click();
   await page.locator('.toolbar').waitFor({timeout:20000});
   if(name==='Writer'){
    const paper=page.locator('article.paper[contenteditable]').first();
    await paper.click();await page.keyboard.insertText('Writer '+title);
   }else if(name==='Calc'){
    const cell=page.getByLabel('A1',{exact:true}).first();
    await cell.fill('42');await cell.press('Tab');
    if(title==='Alpha'){
     await cell.click();
     await page.getByRole('button',{name:'Format',exact:true}).click();
     await page.getByRole('button',{name:'Zellgestaltung',exact:true}).click();
     await page.getByLabel('Fett',{exact:true}).selectOption('bold');
     await page.getByLabel('Zellhintergrund',{exact:true}).selectOption('#fef3c7');
     await page.getByLabel('Rahmen',{exact:true}).selectOption('1px solid #475569');
     await page.getByRole('button',{name:'Gestaltung übernehmen',exact:true}).click();
    }
   }else if(name==='Slides'){
    await page.getByLabel('Folientitel',{exact:true}).first().fill('Slides '+title);
    if(title==='Alpha'){
     await page.getByRole('button',{name:'Folienbild',exact:true}).click();
     const data=await page.evaluate(()=>document.createElement('canvas').toDataURL().split(',')[1]);
     await page.locator('#modal input[type=file]').setInputFiles({name:'probe.png',mimeType:'image/png',buffer:Buffer.from(data,'base64')});
     await page.getByLabel('Alternativtext',{exact:true}).fill('Testbild');
     await page.getByLabel('Bild frei positionieren',{exact:true}).check();
     await page.getByLabel('Bild links (pt)',{exact:true}).fill('435');
     await page.getByLabel('Bild oben (pt)',{exact:true}).fill('210');
     await page.getByRole('button',{name:'Bild übernehmen',exact:true}).click();
     await page.locator('.editor-stage .free-picture image').waitFor();
     await page.getByRole('button',{name:'Folie hinzufügen',exact:true}).click();
     await page.getByRole('button',{name:'Folientabelle',exact:true}).click();
     await page.getByLabel('Tabellendaten',{exact:true}).fill('Ort\tGäste\nGraz\t012');
     await page.getByRole('button',{name:'Tabelle übernehmen',exact:true}).click();
     await page.locator('.editor-stage .slide-table').waitFor();
     await page.getByRole('button',{name:'Folie hinzufügen',exact:true}).click();
     await page.getByRole('button',{name:'Folienform',exact:true}).click();
     await page.getByLabel('Formtyp',{exact:true}).selectOption('triangle');
     await page.getByLabel('Form frei positionieren',{exact:true}).check();
     await page.getByLabel('Form links (pt)',{exact:true}).fill('520');
     await page.getByLabel('Form oben (pt)',{exact:true}).fill('175');
     await page.getByRole('button',{name:'Form übernehmen',exact:true}).click();
     await page.locator('.editor-stage .slide-shape').waitFor();
     await page.getByRole('button',{name:'Textfelder',exact:true}).click();
     await page.getByLabel('Text im Feld',{exact:true}).fill('Wien 030');
     await page.getByRole('button',{name:'Textfeld übernehmen',exact:true}).click();
    }
   }else if(name==='Draw'){
    await page.getByRole('button',{name:'Rechteck',exact:true}).first().click();
    const box=await page.locator('svg.drawing').boundingBox();
    await page.mouse.move(box.x+20,box.y+30);await page.mouse.down();
    await page.mouse.move(box.x+150,box.y+130);await page.mouse.up();
    if(title==='Alpha'){
     await page.getByRole('button',{name:'Linie',exact:true}).first().click();
     await page.mouse.move(box.x+45,box.y+60);await page.mouse.down();
     await page.mouse.move(box.x+170,box.y+120);await page.mouse.up();
     await page.getByLabel('Zeichenobjekt',{exact:true}).selectOption('0');
     await page.getByRole('button',{name:'In den Vordergrund',exact:true}).click();
     await page.getByRole('button',{name:'Objekt bearbeiten',exact:true}).click();
     await page.getByLabel('X-Position',{exact:true}).fill('320');
     await page.getByLabel('Objektbreite',{exact:true}).fill('260');
     await page.getByRole('button',{name:'Objekt übernehmen',exact:true}).click();
     await page.getByRole('button',{name:'Text einfügen',exact:true}).click();
     await page.getByLabel('Beschriftung',{exact:true}).fill('Test Ä');
     await page.getByRole('button',{name:'Text übernehmen',exact:true}).click();
     await page.locator('svg.drawing text').waitFor();
    }
   }
   if(name!=='PDF')await page.locator('#save-state').filter({hasText:'Lokal gespeichert'}).waitFor({timeout:15000});
   console.log('Created',title,name);
   await page.reload();
  }
  await page.getByRole('button',{name:/^AlpineNotes/}).first().click();
  await page.getByLabel('Seitentitel',{exact:true}).fill(title);
  await page.getByLabel('Inhalt',{exact:true}).fill('Prüfung '+title+' äöü');
  if(title==='Alpha'){
   await page.getByRole('button',{name:'Notizbild',exact:true}).click();
   const data=await page.evaluate(()=>document.createElement('canvas').toDataURL().split(',')[1]);
   await page.locator('#modal input[type=file]').setInputFiles({name:'see.png',mimeType:'image/png',buffer:Buffer.from(data,'base64')});
   await page.getByLabel('Alternativtext',{exact:true}).fill('See');
   await page.getByRole('button',{name:'Bild übernehmen',exact:true}).click();
   await page.locator('.note img.slide-image').waitFor();
  }
  await page.locator('#save-state').filter({hasText:'Lokal gespeichert'}).waitFor();
 }
 async function records(store='documents'){
  return page.evaluate(async store=>{
   const db=await new Promise((ok,fail)=>{
    const req=indexedDB.open('alpineoffice');
    req.onsuccess=()=>ok(req.result);req.onerror=()=>fail(req.error);
   });
   const docs=await new Promise((ok,fail)=>{
    const req=db.transaction(store).objectStore(store).getAll();
    req.onsuccess=()=>ok(req.result);req.onerror=()=>fail(req.error);
   });
   db.close();
   if(store==='settings')return docs.filter(item=>item?.key?.startsWith('writer-recovery:'));
   return docs.map(({id,kind,title,data})=>({id,kind,title,data}));
  },store);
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
 await createSet('Altbestand');
 const old=await records();
 const initialRecovery=await records('settings');
 assert.ok(initialRecovery.some(entry=>entry.versions[0].doc.kind==='writer'));
 assert.deepEqual(old.map(d=>d.kind).sort(),kinds);
 assert.ok(old.some(d=>d.kind==='notes'&&d.data.pages.some(p=>p.text==='Prüfung Altbestand äöü')));
 await switchBuild(preview);
 assert.deepEqual(await records(),old);
 assert.deepEqual(await records('settings'),initialRecovery);
 console.log('PASS upgrade from 0.2.13 keeps all six documents');
 await createSet('Alpha');
 const both=await records();
 assert.equal(both.length,old.length+kinds.length);
 assert.deepEqual(both.map(d=>d.kind).sort(),[...kinds,...kinds].sort());
 assert.ok(both.some(d=>d.kind==='notes'&&d.data.pages.some(p=>p.text==='Prüfung Alpha äöü'&&p.picture?.alt==='See')));
 assert.deepEqual(both.find(d=>d.kind==='calc'&&d.data.sheets[0].typography?.A1)?.data.sheets[0].typography.A1,
  {weight:'bold',fill:'#fef3c7',border:'1px solid #475569'});
 const slides=both.find(d=>d.kind==='slides'&&d.data.pages[0].picture?.alt==='Testbild');
 assert.equal(slides.data.pages[0].picture.x,435);
 assert.equal(slides.data.pages[0].picture.y,210);
 assert.equal(slides.data.pages[1].table,true);
 assert.equal(slides.data.pages[2].labels[0].text,'Wien 030');
 assert.deepEqual(slides.data.pages[2].shape,{kind:'triangle',color:'175AA6',side:'right',percent:75,x:520,y:175});
 assert.equal(slides.data.pages[1].text,'Ort\tGäste\nGraz\t012');
 assert.ok(both.some(d=>d.kind==='draw'&&d.data.captions?.[0]?.text==='Test Ä'&&d.data.shapes.map(s=>s.tool).join(',')==='line,rect'&&
  d.data.shapes[1].points[0][0]===320&&d.data.shapes[1].points.at(-1)[0]===580));
 const backups=await records('settings');
 const ids=new Set(old.map(d=>d.id));
 const fresh=backups.map(b=>b.versions[0].doc).filter(doc=>!ids.has(doc.id));
 // A new empty PDF workspace has no source bytes to restore.
 const expected=both.filter(d=>!ids.has(d.id)&&(d.kind!=='pdf'||d.data.pdf));
 assert.equal(expected.filter(d=>d.kind!=='pdf').length,5);
 assert.deepEqual(fresh.map(doc=>doc.id).sort(),expected.map(doc=>doc.id).sort());
 for(const entry of initialRecovery)assert.deepEqual(backups.find(item=>item.key===entry.key),entry);
 // The new reader must list both generations before switching back.
 const click=name=>page.getByRole('button',{name,exact:true}).first().click();
 await click('Datei');await click('Wiederherstellung');
 const modal=page.locator('#modal');
 await modal.getByRole('checkbox',{name:/Automatische Wiederherstellungspunkte/}).waitFor();
 assert.equal(await modal.locator('[role=alert]').count(),0);
 const oldCount=initialRecovery.reduce((sum,row)=>sum+row.versions.length,0);
 assert.equal(await modal.getByText(/Altbestand ohne Prüfsumme/).count(),oldCount);
 assert.equal(await modal.getByText(/Prüfsumme geprüft/).count(),
  backups.reduce((sum,row)=>sum+row.versions.length,0)-oldCount);
 assert.equal(await modal.getByRole('button',{name:'Als Kopie öffnen'}).count(),
  backups.reduce((count,row)=>count+row.versions.length,0));
 await modal.getByRole('checkbox',{name:/Automatische Wiederherstellungspunkte/}).uncheck();
 await modal.getByText(/Ausgeschaltet/).waitFor();
 await click('Dialog schließen');
 console.log('PASS recovery list includes both generations, preference changed before rollback');
 await page.reload();await click('Einstellungen');
 await click('Sicherung exportieren');
 const pending=page.waitForEvent('download');
 await click('Bestätigen');
 const exported=await pending;
 const raw=await readFile(await exported.path());
 assert.equal(JSON.parse(raw).integrity.algorithm,'SHA-256');
 await switchBuild(previous);
 assert.deepEqual(await records(),both);
 assert.deepEqual(await records('settings'),backups);
 await ctx.setOffline(true);
 await page.reload();
 await checkVersion('0.2.13');
 assert.deepEqual(await records(),both);
 assert.deepEqual(await records('settings'),backups);
 assert.deepEqual(errors,[]);
 console.log('PASS 0.2.13 restored and available offline, all twelve projects and recovery records unchanged');
 // Exercise the real 0.2.13 v1 reader, still offline, after all preservation checks.
 await click('Einstellungen');
 const choose=page.waitForEvent('filechooser');
 await click('Sicherung wiederherstellen');
 await (await choose).setFiles({name:'Sicherung.json',mimeType:'application/json',buffer:raw});
 await click('Bestätigen');
 await page.getByText('12 Dokumente wiederhergestellt.',{exact:true}).waitFor({timeout:20000});
 const restored=await records();
 assert.equal(restored.length,24);
 const known=new Set(both.map(doc=>doc.id));
 assert.deepEqual(restored.filter(doc=>known.has(doc.id)),both);
 const content=docs=>docs.map(({kind,title,data})=>JSON.stringify([kind,title,data])).sort();
 assert.deepEqual(content(restored.filter(doc=>!known.has(doc.id))),content(both));
 assert.deepEqual(errors,[]);
 console.log('PASS 0.2.13 restores all twelve documents from a new portable backup as independent copies');
}finally{
 await browser?.close();
 server.closeAllConnections();
 server.close();
}
