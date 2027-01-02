// Run against the local suite build. The popup must work without network
// requests, and note content must remain inert even when it resembles HTML.
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const require=createRequire(new URL('../office-modules-lab/package.json',import.meta.url));
const {chromium}=require('playwright-core');
const JSZip=require('jszip');
const url=new URL(process.env.SUITE_URL||'http://127.0.0.1:4181/');
assert.ok(['localhost','127.0.0.1','[::1]'].includes(url.hostname));
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/usr/bin/chromium'});
try{
 const ctx=await browser.newContext();
 const page=await ctx.newPage();
 const errors=[];
 ctx.on('weberror',issue=>errors.push(issue.error().message));
 await page.goto(url.href);
 await page.waitForFunction(()=>!!navigator.serviceWorker.controller,null,{timeout:150000});
 await ctx.setOffline(true);
 assert.ok((await page.reload()).fromServiceWorker());
 const click=name=>page.getByRole('button',{name,exact:typeof name==='string'}).first().click();
 await click(/^AlpineSlides/);
 const notes='<img src="privat.png"> & <script>throw 1</script>\n'+'Langtext'.repeat(130);
 await page.getByLabel('Folientitel',{exact:true}).fill('Auftakt');
 await page.getByLabel('Sprechernotizen',{exact:true}).fill(notes);
 const downloads=[];
 page.on('download',item=>downloads.push(item.suggestedFilename()));
 const warnings=[];
 page.on('dialog',async dialog=>{
  warnings.push(dialog.message());
  await dialog.dismiss();
 });
 await click('Datei');await click('PowerPoint (.pptx)');
 assert.equal(warnings.length,1);
 assert.match(warnings[0],/enthält Sprechernotizen\..*PPTX für Publikum/);
 await click('Start');
 await click('Folie hinzufügen');
 await page.getByLabel('Folientitel',{exact:true}).fill('Interne Bildfolie');
 await click('Folienbild');
 const png=await page.evaluate(()=>{
  const canvas=document.createElement('canvas');
  canvas.getContext('2d').fillRect(0,0,50,50);
  return canvas.toDataURL().split(',')[1];
 });
 await page.locator('#modal input[type=file]').setInputFiles({
  name:'intern.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')
 });
 await page.getByLabel('Alternativtext',{exact:true}).fill('Privates Foto');
 await click('Bild übernehmen');
 await page.locator('.editor-stage img.slide-image').waitFor();
 await click('Folie ausblenden');
 await page.locator('.page-list button').first().click();
 await click('Datei');
 const pending=page.waitForEvent('download');
 await click('PPTX für Publikum (.pptx)');
 const deck=await JSZip.loadAsync(await readFile(await (await pending).path()));
 assert.deepEqual(downloads,['Vortrag.pptx']);
 assert.equal(warnings.length,1);
 assert.match(await deck.file('ppt/slides/slide1.xml').async('string'),/Auftakt/);
 assert.equal(deck.file('ppt/slides/slide2.xml'),null);
 assert.deepEqual(deck.file(/^ppt\/media\//),[]);
 for(const entry of Object.values(deck.files)){
  if(!entry.dir)assert.doesNotMatch(await entry.async('string'),/privat\.png|Langtext|Interne Bildfolie|Privates Foto|intern\.png/);
 }
 assert.equal(await page.getByLabel('Sprechernotizen',{exact:true}).inputValue(),notes);
 console.log('PASS offline cancellation, editable audience PPTX and unchanged notes');
 await click('Start');
 await click('Präsentieren');
 async function open(){
  const created=ctx.waitForEvent('page');
  await click('Sprecheransicht');
  const view=await created;
  const toggle=view.getByRole('button',{name:'Notizen anzeigen'});
  await toggle.waitFor();
  assert.ok(!(await view.locator('body').textContent()).includes('privat.png'));
  await view.setViewportSize({width:360,height:640});
  await toggle.click();
  assert.equal(await view.locator('article').textContent(),notes);
  assert.equal(await view.locator('article *').count(),0);
  assert.ok(await view.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  assert.doesNotMatch(await page.locator('.present-dialog').textContent(),/privat\.png/);
  return view;
 }
 const view=await open();
 await page.bringToFront();
 await click('Sprecheransicht');
 assert.equal(ctx.pages().length,2);
 await view.getByRole('button',{name:'Notizen verbergen'}).click();
 assert.equal(await view.locator('article').textContent(),'');
 await view.close();
 const reopened=await open();
 const closed=reopened.waitForEvent('close',{timeout:15000});
 await page.bringToFront();
 await page.reload();
 await closed;
 assert.deepEqual(errors,[]);
 console.log('PASS offline private notes, inert markup, 360 px, reuse, reopen and page exit');
}finally{await browser.close();}
