import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import {join} from 'node:path';
const {chromium}=createRequire(new URL('../office-modules-lab/package.json',import.meta.url))('playwright-core');
const root=process.argv[2];
const url=new URL(process.env.SUITE_URL||'http://127.0.0.1:4181/');
assert.ok(['localhost','127.0.0.1','[::1]'].includes(url.hostname));
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/usr/bin/chromium'});
try{
 const page=await browser.newPage({serviceWorkers:'block',acceptDownloads:true});
 const errors=[];
 page.on('pageerror',err=>errors.push(err.message));
 page.on('dialog',async dialog=>{console.log(dialog.message());errors.push(dialog.message());await dialog.accept();});
 page.setDefaultTimeout(90000);
 if(process.argv[3]==='--lab'){
  const start=Date.now();
  await page.goto('http://127.0.0.1:4173/');
  async function until(token){
   await page.waitForFunction(t=>{
    const msg=document.querySelector('#status').textContent;
    return msg.includes(t)||msg.startsWith('Fehler:');
   },token,{timeout:200000});
   const msg=await page.locator('#status').innerText();
   assert.ok(msg.includes(token),msg);
   console.log(token,Date.now()-start,'ms');
  }
  await page.locator('#init').click();
  await until('bereit.');
  await page.locator('#file').setInputFiles(join(root,'media.docx'));
  await until('Dokument geöffnet.');
  await page.locator('#find').fill('Schluss');
  await page.locator('#replacement').fill('Schluss – geprüft');
  await page.locator('#replace').click();
  await until('Textänderung in Kopie verifiziert');
  for(const name of ['DOCX','ODT']){
   const download=page.waitForEvent('download');
   await page.getByRole('button',{name,exact:true}).click();
   await (await download).saveAs(join(root,'copy.'+name.toLowerCase()));
  }
  assert.deepEqual(errors,[]);
  console.log('Engine loaded, edited and exported in',Date.now()-start,'ms total');
 }else{
  const click=name=>page.getByRole('button',{name,exact:typeof name==='string'}).first().click();
  await page.goto(url.href);
  const chooser=page.waitForEvent('filechooser');
  await click(/Öffnen/);
  const start=Date.now();
  await (await chooser).setFiles(join(root,'media.docx'));
  const paper=page.locator('article.paper[contenteditable]').first();
  async function verify(){
   await paper.waitFor();
   assert.deepEqual(errors,[]);
   assert.equal(await paper.locator('img').count(),6);
   assert.deepEqual(await paper.locator('img').evaluateAll(async images=>Promise.all(images.map(async image=>{
    await image.decode();
    return image.naturalWidth;
   }))),Array(6).fill(1024));
   assert.deepEqual((await paper.innerText()).match(/Motiv \d/g),Array.from({length:6},(_,i)=>'Motiv '+(i+1)));
  }
  await verify();
  console.log('Opened in',Date.now()-start,'ms');
  await paper.click();
  await page.keyboard.press('Control+End');
  await page.keyboard.insertText(' – geprüft');
  await page.locator('#save-state').filter({hasText:'Lokal gespeichert'}).waitFor();
  await page.reload();
  await page.locator('.file-open').first().click();
  await verify();
  assert.match((await paper.innerText()).trim(),/Schluss – geprüft$/);
  await click('Datei');
  for(const [name,ext] of [[/^Word-Datei/,'docx'],[/^LibreOffice-Datei/,'odt']]){
   const download=page.waitForEvent('download');
   await click(name);
   await (await download).saveAs(join(root,'copy.'+ext));
  }
  assert.deepEqual(errors,[]);
  console.log('Saved, reopened and exported in',Date.now()-start,'ms total');
 }
}finally{await browser.close();}
