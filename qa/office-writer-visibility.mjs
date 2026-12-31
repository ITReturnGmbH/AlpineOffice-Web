// Render the synthetic originals and cross-convert them with desktop Writer.
// Check the offline browser copy and local database, then render the exports.
import {execFileSync} from 'node:child_process';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import {fileURLToPath,pathToFileURL} from 'node:url';
const {chromium}=createRequire(new URL('../office-modules-lab/package.json',import.meta.url))('playwright-core');
const JSZip=createRequire(new URL('../libreoffice-lab/package.json',import.meta.url))('jszip');
const url=new URL(process.env.SUITE_URL||'http://127.0.0.1:4181/');
assert.ok(['localhost','127.0.0.1','[::1]'].includes(url.hostname));
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/usr/bin/chromium'});
const root=await mkdtemp(join(tmpdir(),'office-hidden-'));
const fixtures=process.argv[2]||fileURLToPath(new URL('../suite-030/results/',import.meta.url));
function convert(fmt,...files){
 execFileSync('soffice',['-env:UserInstallation='+pathToFileURL(join(root,'profile')).href,
  '--headless','--convert-to',fmt,'--outdir',root,...files],
  {timeout:180000,env:{...process.env,XDG_CACHE_HOME:join(root,'cache')}});
}
const pdfText=name=>execFileSync('pdftotext',[join(root,name+'.pdf'),'-'],{encoding:'utf8'}).trim();
try{
 const original=['hidden-word.docx','hidden-odf.odt'].map(name=>join(fixtures,name));
 convert('pdf',...original);
 for(const stem of ['hidden-word','hidden-odf'])assert.equal(pdfText(stem),'Talblick');
 convert('odt',original[0]);
 convert('docx',original[1]);
 const ctx=await browser.newContext({locale:'de-AT'});
 const initial=await ctx.newPage();
 await initial.goto(url.href);
 await initial.waitForFunction(()=>!!navigator.serviceWorker.controller,null,{timeout:150000});
 await initial.close();
 await ctx.setOffline(true);
 const page=await ctx.newPage();
 const errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 const session=await ctx.newCDPSession(page);
 await session.send('Network.enable');
 await session.send('Network.setCacheDisabled',{cacheDisabled:true});
 await page.goto(url.href);
 assert.equal(await page.evaluate(()=>navigator.onLine),false);
 const click=name=>page.getByRole('button',{name,exact:typeof name==='string'}).first().click();
 page.on('dialog',dialog=>dialog.accept());
 const records=()=>page.evaluate(async()=>{
  const db=await new Promise((ok,fail)=>{
   const open=indexedDB.open('alpineoffice');
   open.onsuccess=()=>ok(open.result);open.onerror=()=>fail(open.error);
  });
  const read=store=>new Promise((ok,fail)=>{
   const req=db.transaction(store).objectStore(store).getAll();
   req.onsuccess=()=>ok(req.result);req.onerror=()=>fail(req.error);
  });
  try{return [await read('documents'),await read('settings')];}
  finally{db.close();}
 });
 const outputs=[];
 for(const file of ['hidden-word.odt','hidden-odf.docx']){
  await page.goto(url.href);
  const chooser=page.waitForEvent('filechooser');
  const warning=page.waitForEvent('dialog',d=>d.message().startsWith('Kopie ohne ausgeblendeten Text'));
  await click(/Öffnen/);
  await (await chooser).setFiles(join(root,file));
  await warning;
  const body=page.locator('article.paper[contenteditable]').first();
  assert.equal((await body.innerText()).replaceAll('\u00ad','').trim(),'Talblick');
  await body.click();
  await page.keyboard.press('Control+End');
  await page.keyboard.insertText(' offline');
  await page.locator('#save-state').filter({hasText:'Lokal gespeichert'}).waitFor();
  await page.reload();
  const values=await records();
  const current=values[0].find(doc=>doc.title===file.split('.')[0]);
  assert.ok(current);
  assert.match(current.data.html,/offline/);
  const versions=values[1].flatMap(item=>item?.versions??[]);
  const recovery=versions.find(v=>v.doc?.id===current.id);
  assert.ok(recovery,'expected an automatic recovery copy of '+file);
  assert.match(recovery.doc.data.html,/Tal/);
  assert.doesNotMatch(JSON.stringify(values),/InternDirekt|InternVorlage/);
  await page.locator('.file-open').first().click();
  assert.equal((await body.innerText()).replaceAll('\u00ad','').trim(),'Talblick offline');
  await click('Datei');
  for(const [button,ext] of [[/^Word-Datei/,'docx'],[/^LibreOffice-Datei/,'odt']]){
   const pending=page.waitForEvent('download');
   await click(button);
   const target=join(root,file+'-to-'+ext+'.'+ext);
   await (await pending).saveAs(target);
   const zip=await JSZip.loadAsync(await readFile(target),{checkCRC32:true});
   for(const name of Object.keys(zip.files).filter(n=>n.endsWith('.xml')))
    assert.doesNotMatch(await zip.file(name).async('text'),/InternDirekt|InternVorlage/);
   outputs.push(target);
  }
 }
 assert.deepEqual(errors,[]);
 convert('pdf',...outputs);
 for(const file of outputs)assert.equal(pdfText(file.slice(root.length+1,file.lastIndexOf('.'))),'Talblick offline');
 console.log('PASS desktop originals, cross-conversion, offline edits, IndexedDB and automatic snapshots, four XML archives and desktop PDFs');
}finally{
 await browser.close();
 await rm(root,{recursive:true,force:true});
}
