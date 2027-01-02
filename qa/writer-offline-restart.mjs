// Use a disposable profile and a temporary loopback proxy. All restarts
// run after the proxy has completely shut down.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {createServer,get} from 'node:http';
import {once} from 'node:events';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
const {chromium}=createRequire(new URL('../office-modules-lab/package.json',import.meta.url))('playwright-core');
const JSZip=createRequire(new URL('../libreoffice-lab/package.json',import.meta.url))('jszip');
const profile=await mkdtemp(join(tmpdir(),'alpineoffice-offline-'));
const launch=()=>chromium.launchPersistentContext(profile,{
 executablePath:process.env.CHROME_PATH||'/usr/bin/chromium',acceptDownloads:true,locale:'de-AT'
});
const proxy=createServer((req,res)=>{
 const upstream=get({hostname:'127.0.0.1',port:4181,path:req.url},source=>{
  res.writeHead(source.statusCode,{'content-type':source.headers['content-type']||'application/octet-stream',
   'cache-control':'no-store'});
  source.on('error',()=>res.destroy()).pipe(res);
 });
 upstream.on('error',()=>res.destroy());
 res.on('close',()=>upstream.destroy());
});
let context;
try{
 proxy.listen(0,'127.0.0.1');
 await once(proxy,'listening');
 const base='http://127.0.0.1:'+proxy.address().port+'/';
 const lab=base+'writer/index.html';
 context=await launch();
 let page=await context.newPage();
 await page.goto(base);
 await page.waitForFunction(()=>!!navigator.serviceWorker.controller,null,{timeout:150000});
 await page.goto(lab);
 await page.getByRole('button',{name:/LibreOffice offline speichern/}).click();
 await page.getByRole('button',{name:'Offline-Paket entfernen'}).waitFor({timeout:180000});
 await context.close();
 proxy.closeAllConnections();
 await new Promise(resolve=>proxy.close(resolve));
 console.log('PASS package installed, browser and server stopped');
 async function startOffline(){
  context=await launch();
  page=await context.newPage();
  page.setDefaultTimeout(150000);
  const response=await page.goto(lab);
  assert.ok(response.fromServiceWorker());
  assert.ok(await page.evaluate(()=>crossOriginIsolated));
  await page.locator('#init').click();
  await page.locator('#file:enabled').waitFor();
 }
 async function exportOdt(){
  const [file]=await Promise.all([page.waitForEvent('download'),page.locator('[data-format="odt"]').click()]);
  return readFile(await file.path());
 }
 await startOffline();
 const [response,bytes]=await Promise.all([
  page.waitForResponse(r=>r.url().endsWith('/converter-sources.zip')),
  page.evaluate(async()=>Array.from(new Uint8Array(await (await fetch('./converter-sources.zip')).arrayBuffer())))
 ]);
 assert.ok(response.fromServiceWorker());
 const source=await JSZip.loadAsync(Uint8Array.from(bytes),{checkCRC32:true});
 const manifest=JSON.parse(await source.file('engine-sources.json').async('string'));
 assert.equal(Object.keys(manifest.upstreamBuildSha256).length,5);
 for(const path of Object.keys(manifest.upstreamBuildSha256)){
  assert.deepEqual(await source.file('upstream/'+path).async('nodebuffer'),
   await readFile(new URL('../libreoffice-lab/upstream/'+path,import.meta.url)));
 }
 const [noticeResponse,notices]=await Promise.all([
  page.waitForResponse(r=>r.url().endsWith('/ENGINE-NOTICE.txt')),
  page.evaluate(async()=>await (await fetch('./ENGINE-NOTICE.txt')).text())
 ]);
 assert.ok(noticeResponse.fromServiceWorker());
 assert.ok(notices.includes('This software is based in part on the work of the Independent JPEG Group.'));
 assert.ok(notices.includes('© 1996-2024 The FreeType Project (www.freetype.org).'));
 assert.equal(Object.keys(manifest.runtimeNotices).length,40);
 for(const [name,info] of Object.entries(manifest.runtimeNotices)){
  const file=await source.file('licenses/runtime/'+name).async('nodebuffer');
  assert.deepEqual(file,await readFile(new URL('../libreoffice-lab/licenses/runtime/'+name,import.meta.url)));
  assert.ok(notices.includes(info.source)&&notices.includes(file.toString('utf8')),name);
 }
 console.log('PASS offline converter build inputs, Core patch, JPEG attribution and 40 runtime notices');
 await page.locator('#autosave-toggle').check();
 await page.getByRole('button',{name:'Neues Textdokument',exact:true}).click();
 await page.getByText(/^Neues Textdokument erstellt/).waitFor();
 await page.locator('#canvas').click({position:{x:110,y:100}});
 const field=page.locator('#caret-text');
 await field.fill('Grüße aus Wi\nen');
 await page.locator('#caret-text').press('Control+Enter');
 await page.locator('#status').filter({hasText:/Native .*verifiziert/}).waitFor();
 await page.locator('#autosave-state').filter({hasText:/automatisch lokal gesichert/}).waitFor();
 async function step(key,expected){
  await field.press(key);
  await page.waitForFunction(()=>!document.querySelector('#caret-cancel').disabled);
  assert.match(await page.locator('#status').innerText(),expected);
 }
 await step('Control+ArrowUp',/^Einfügemarke am Absatzanfang/);
 await step('Backspace',/^Absätze verbunden/);
 await page.locator('#autosave-state').filter({hasText:/automatisch lokal gesichert/}).waitFor();
 const download=page.waitForEvent('download');
 await field.press('Control+s');
 const manual=await readFile(await (await download).path());
 const joined=await JSZip.loadAsync(manual,{checkCRC32:true});
 assert.match(await joined.file('content.xml').async('string'),/Grüße aus Wien/);
 await page.waitForFunction(()=>!document.querySelector('#caret-cancel').disabled);
 await page.locator('#backup-save').click();
 await page.locator('#status').filter({hasText:'Arbeitskopie lokal gesichert'}).waitFor();
 for(let i=0;i<2;i++)await step('Shift+ArrowLeft',/^Textauswahl/);
 assert.equal(await page.locator('#caret-selection').textContent(),'Auswahl „Wi“');
 await field.fill('Noch offen');
 await field.press('Control+a');
 await field.press('Backspace');
 assert.equal(await field.inputValue(),'');
 await virtual('deleteContentBackward',/^Entwurf geleert/);
 await step('Delete',/^Entwurf geleert/);
 assert.equal(await page.locator('#caret-selection').textContent(),'Auswahl „Wi“');
 assert.deepEqual(await exportOdt(),manual);
 console.log('PASS offline selection and ODT intact after repeated deletions in the cleared draft');
 await context.grantPermissions(['clipboard-read','clipboard-write'],{origin:base});
 await field.focus();
 await page.keyboard.insertText('Lokaler Entwurf');
 await field.press('Control+a');
 await field.press('Control+x');
 assert.equal(await field.inputValue(),'');
 for(const key of ['Control+a','Control+x','Control+c','Control+b']){
  await step(key,/^Entwurf geleert/);
  assert.equal(await page.evaluate(()=>navigator.clipboard.readText()),'Lokaler Entwurf');
 }
 await field.press('Control+z');
 assert.equal(await field.inputValue(),'Lokaler Entwurf');
 await field.press('Control+y');
 assert.equal(await field.inputValue(),'');
 await step('Control+x',/^Entwurf geleert/);
 assert.equal(await page.locator('#caret-selection').textContent(),'Auswahl „Wi“');
 assert.deepEqual(await exportOdt(),manual);
 console.log('PASS offline cut, draft undo and redo keep the clipboard, ODT and selection intact');
 await field.fill('Graz\n\nWeiter nach Wi');
 await step('Control+Enter',/^Auswahl ersetzt/);
 await page.locator('#autosave-state').filter({hasText:/automatisch lokal gesichert/}).waitFor();
 const saved=await exportOdt();
 async function paragraphs(bytes){
  const zip=await JSZip.loadAsync(bytes,{checkCRC32:true});
  return page.evaluate(source=>{
   const xml=new DOMParser().parseFromString(source,'application/xml');
   return Array.from(xml.getElementsByTagNameNS('urn:oasis:names:tc:opendocument:xmlns:text:1.0','p'),p=>p.textContent);
  },await zip.file('content.xml').async('string'));
 }
 assert.deepEqual(await paragraphs(saved),['Grüße aus Graz','','Weiter nach Wien']);
 async function virtual(type,expected){
  await field.focus();
  assert.equal(await field.evaluate((el,inputType)=>el.dispatchEvent(
   new InputEvent('beforeinput',{inputType,bubbles:true,cancelable:true})),type),false,type);
  await page.waitForFunction(()=>!document.querySelector('#caret-cancel').disabled);
  assert.match(await page.locator('#status').innerText(),expected);
  await page.locator('#autosave-state').filter({hasText:/automatisch lokal gesichert/}).waitFor();
 }
 // Exercise virtual history with automatic backups and no running server.
 // The final undo must survive a complete browser restart.
 for(const [type,expected] of [['historyUndo',manual],['historyRedo',saved]]){
  await virtual(type,/^Dokumentstand wiederhergestellt/);
  assert.deepEqual(await exportOdt(),expected);
  console.log('PASS offline byte-exact ODT',type);
 }
 await step('Control+a',/^Textauswahl geprüft/);
 const whole='Grüße aus Graz\n\nWeiter nach Wien';
 assert.equal(await page.locator('#caret-selection').textContent(),'Auswahl „'+whole+'“');
 await field.press('Control+c');
 await page.waitForFunction(async value=>await navigator.clipboard.readText()===value,whole);
 assert.deepEqual(await exportOdt(),saved);
 console.log('PASS offline select all, clipboard including blank paragraph and unchanged ODT');
 await step('Control+End',/^Einfügemarke am Dokumentende/);
 for(let i=0;i<2;i++)await step('ArrowLeft',/^Einfügemarke/);
 await virtual('deleteHardLineBackward',/^Absatzbereich gelöscht/);
 assert.deepEqual(await paragraphs(await exportOdt()),['Grüße aus Graz','','en']);
 await virtual('historyUndo',/^Dokumentstand wiederhergestellt/);
 assert.deepEqual(await exportOdt(),saved);
 console.log('PASS offline hard-line deletion preserves blank paragraph and suffix, undo autosaved');
 await context.close();
 console.log('PASS offline after restart, ODT paragraphs joined, multiline selection replacement verified and autosaved');
 await startOffline();
 await page.locator('#autosave-restore').click();
 await page.locator('#status').filter({hasText:/^Automatische Sicherung geöffnet\.$/}).waitFor();
 assert.equal(await page.locator('#autosave-toggle').isChecked(),false);
 assert.ok(await page.locator('#autosave-retry').isHidden());
 assert.deepEqual(await exportOdt(),saved);
 console.log('PASS byte-exact ODT restored after another offline restart');
 assert.notDeepEqual(manual,saved);
 // The manual emergency file must not depend on the optional draft database.
 const text='Entwurf nach Neustart 👩‍💻';
 await page.locator('#canvas').click({position:{x:110,y:100}});
 await page.locator('#caret-text').fill(text);
 await page.locator('#caret-text').press('Control+s');
 const rescueDownload=page.waitForEvent('download');
 await page.locator('#rescue-draft').click();
 const rescue={name:'Entwurf.zip',mimeType:'application/zip',
  buffer:await readFile(await (await rescueDownload).path())};
 await context.close();
 await startOffline();
 await page.locator('#autosave-restore').click();
 await page.locator('#status').filter({hasText:'Automatische Sicherung geöffnet'}).waitFor();
 // A fresh tab must not discard the earlier manual snapshot without asking.
 const ask=page.waitForEvent('dialog');
 const save=page.locator('#backup-save').click();
 const dialog=await ask;
 assert.match(dialog.message(),/manuelle Sicherung.*ersetzen/);
 await dialog.dismiss();
 await save;
 await page.locator('#status').filter({hasText:'Vorgang abgebrochen'}).waitFor();
 assert.deepEqual(await exportOdt(),saved);
 await page.locator('#backup-restore').click();
 await page.locator('#status').filter({hasText:'Lokale Sicherung geöffnet'}).waitFor();
 assert.deepEqual(await exportOdt(),manual);
 await page.locator('#canvas').click({position:{x:110,y:100}});
 await page.locator('#pending-import').setInputFiles(rescue);
 await page.locator('#pending-state').filter({hasText:'Andere Arbeitskopie'}).waitFor();
 assert.equal(await page.locator('#caret-text').inputValue(),'');
 assert.deepEqual(await exportOdt(),manual);
 await page.locator('#backup-delete').click();
 await page.locator('#status').filter({hasText:'Lokale Sicherung gelöscht'}).waitFor();
 await page.locator('#autosave-restore').click();
 await page.locator('#status').filter({hasText:'Automatische Sicherung geöffnet'}).waitFor();
 assert.deepEqual(await exportOdt(),saved);
 await page.locator('#canvas').click({position:{x:110,y:100}});
 page.once('dialog',d=>d.accept());
 await page.locator('#pending-import').setInputFiles(rescue);
 await page.locator('#pending-state').filter({hasText:'Entwurf geladen'}).waitFor();
 assert.equal(await page.locator('#caret-text').inputValue(),text);
 assert.equal(await page.locator('#pending-toggle').isChecked(),false);
 page.once('dialog',d=>d.accept());
 await page.locator('#caret-cancel').click();
 assert.deepEqual(await exportOdt(),saved);
 console.log('PASS offline rescue ZIP rejects other version and loads text only after restart');
 console.log('PASS offline manual and automatic snapshots stay independent across restarts, cancellation and deletion');
 // Commit a conversion and immediately start another one. Keep the second
 // composition active across the debounce period, then crash this profile.
 await page.locator('#canvas').click({position:{x:110,y:100}});
 await page.locator('#pending-toggle').check();
 const draft=page.locator('#caret-text');
 await draft.fill('Grüße aus Wien · ');
 const client=await context.newCDPSession(page);
 const compose=text=>client.send('Input.imeSetComposition',{
  text,selectionStart:text.length,selectionEnd:text.length
 });
 await compose('ゆき');
 await client.send('Input.insertText',{text:'雪'});
 await compose('か');
 const confirmed='Grüße aus Wien · 雪';
 for(const suggestion of ['かり','仮','仮入','仮入力']){
  await page.waitForTimeout(140);
  await compose(suggestion);
 }
 await page.locator('#pending-state').filter({hasText:'vor der Zeichenumwandlung lokal gesichert'}).waitFor({timeout:8000});
 assert.equal(await draft.inputValue(),confirmed+'仮入力');
 const closed=context.waitForEvent('close',{timeout:20000});
 const crash=client.send('Browser.crash').catch(()=>{});
 await closed;await crash;
 context=await launch();
 page=await context.newPage();
 assert.ok((await page.goto(lab)).fromServiceWorker());
 await page.locator('#pending-state').filter({hasText:'vorhanden'}).waitFor();
 assert.equal(await page.locator('#pending-toggle').isChecked(),false);
 const recovery=page.waitForEvent('download');
 await page.locator('#pending-download').click();
 const restored=await JSZip.loadAsync(await readFile(await (await recovery).path()),{checkCRC32:true});
 assert.equal(await restored.file('Entwurf.txt').async('string'),confirmed);
 assert.deepEqual(await restored.file('Arbeitskopie.odt').async('nodebuffer'),saved);
 console.log('PASS offline crash during consecutive Chromium conversions, confirmed draft and exact ODT rescued before engine startup');

}finally{
 await context?.close();
 if(proxy.listening){proxy.closeAllConnections();proxy.close();}
 await rm(profile,{recursive:true,force:true});
}
