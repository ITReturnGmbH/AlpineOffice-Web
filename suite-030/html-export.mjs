// Check standalone exports as local documents in a fresh offline browser.
// The test marker must remain plain text in both document models.
import {createRequire} from 'node:module';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import assert from 'node:assert/strict';
const {chromium}=createRequire(new URL('../office-modules-lab/package.json',import.meta.url))('playwright-core');
const root=process.env.SUITE_URL||'http://127.0.0.1:4181/';
const folder=await mkdtemp(join(tmpdir(),'alpineoffice-html-'));
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/usr/bin/chromium'});
const policyHeader='meta[http-equiv="Content-Security-Policy"]';
try{
 const marker='Büro <b>Nord</b> & "Süd"';
 const edit=await browser.newPage({serviceWorkers:'block',acceptDownloads:true});
 const offline=await browser.newContext({serviceWorkers:'block',offline:true});
 const output=await offline.newPage();
 const external=[];
 output.on('request',req=>{if(/^https?:/.test(req.url()))external.push(req.url());});
 for(const kind of ['Writer','Slides']){
  const writer=kind==='Writer';
  await edit.goto(root);
  const click=name=>edit.getByRole('button',{name,exact:typeof name==='string'}).first().click();
  if(writer){
   const chooser=edit.waitForEvent('filechooser');
   await click(/Öffnen/);
   await (await chooser).setFiles(join('results','rich-writer.docx'));
   await edit.locator('article.paper[contenteditable]').first().click();
   await edit.keyboard.press('Control+End');
   await edit.keyboard.insertText(marker);
  }else{
   await click(/^AlpineSlides/);
   await edit.getByLabel('Folientitel',{exact:true}).fill(marker);
   await edit.getByLabel('Sprechernotizen',{exact:true}).fill('Privater Hinweis');
   await click('Folienbild');
   await edit.locator('#modal input[type=file]').setInputFiles(join('results','landscape.png'));
   await edit.getByLabel('Alternativtext',{exact:true}).fill(marker);
   await click('Bild übernehmen');
   await edit.locator('.editor-stage img.slide-image').waitFor();
  }
  await click('Datei');
  const pending=edit.waitForEvent('download');
  await click(writer?/^HTML \(/:'Folien (.html)');
  const file=join(folder,kind+'.html');
  await (await pending).saveAs(file);
  const raw=await readFile(file,'utf8');
  assert.ok(!raw.includes('Privater Hinweis'));
  await output.setContent(raw);
  assert.ok((await output.locator('body').innerText()).includes(marker));
  assert.equal(await output.locator(policyHeader).count(),1);
  const policy=await output.locator(policyHeader).getAttribute('content');
  for(const clause of ["default-src 'none'","script-src 'none'","img-src data:","base-uri 'none'","form-action 'none'"])
   assert.ok(policy.split(';').map(s=>s.trim()).includes(clause));
  assert.equal(await output.locator('meta[name=referrer]').getAttribute('content'),'no-referrer');
  assert.equal(await output.locator('script,iframe,object,form').count(),0);
  const picture=output.locator('img');
  assert.equal(await picture.count(),1);
  assert.match(await picture.getAttribute('src'),/^data:image\/png;base64,/);
  await picture.evaluate(img=>img.decode());
  if(!writer)assert.equal(await picture.getAttribute('alt'),marker);
  assert.deepEqual(external,[]);
  console.log('PASS offline HTML with literal markup, local image and restrictive content policy',kind);
 }
}finally{
 await browser.close();
 await rm(folder,{recursive:true,force:true});
}
