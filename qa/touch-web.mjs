// Test touch interaction with the web UI in Chromium. This does not
// simulate a mobile IME, an on-screen keyboard or device hardware.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const {chromium}=createRequire(new URL('../office-modules-lab/package.json',import.meta.url))('playwright-core');
const url=new URL(process.env.SUITE_URL||'http://127.0.0.1:4181/');
assert.ok(['127.0.0.1','localhost','[::1]'].includes(url.hostname));
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/usr/bin/chromium'});
try{
 for(const viewport of [{width:390,height:844},{width:1024,height:768}]){
  const page=await browser.newPage({serviceWorkers:'block',viewport,isMobile:true,hasTouch:true,locale:'de-AT'});
  const errors=[];
  page.on('pageerror',err=>errors.push(err.message));
  const open=async kind=>{
   await page.goto(url.href);
   await page.getByRole('button',{name:new RegExp('^Alpine'+kind)}).first().tap();
   await page.locator('.toolbar').waitFor();
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true,kind);
  };
  const button=name=>page.getByRole('button',{name,exact:true}).first();
  const tap=name=>button(name).tap();
  const field=name=>page.getByLabel(name,{exact:true}).first();
  const type=async(name,value)=>{
   await field(name).tap();
   await page.keyboard.insertText(value);
   assert.equal(await field(name).inputValue(),value);
  };
  const stored=async()=>{
   await page.locator('#save-state').filter({hasText:'Lokal gespeichert'}).waitFor();
   await page.reload();await page.locator('.file-open').first().tap();
  };
  await open('Notes');
  await type('Seitentitel','Österreich');
  await type('Inhalt','Äpfel und Öl');
  await tap('Format');await tap('Überschrift');await tap('Markdown-Vorschau');
  assert.equal(await page.locator('.note-preview h2').innerText(),'Äpfel und Öl');
  await tap('Dialog schließen');await stored();
  assert.equal(await field('Inhalt').inputValue(),'## Äpfel und Öl');
  console.log('PASS',viewport.width,'Notes tap, heading, preview and reload');
  await open('Slides');
  await type('Folientitel','Berg und Tal');await tap('Folie hinzufügen');
  await type('Folientitel','Alpensee');
  await tap('Folientabelle');
  await type('Tabellendaten','Ort\tGäste\nGraz\t012');
  await tap('Tabelle übernehmen');
  assert.equal(await page.locator('.editor-stage .slide-table td').last().innerText(),'012');
  await tap('Präsentieren');
  assert.equal(await page.locator('.slide-content h2').innerText(),'Alpensee');
  const table=page.locator('.slide-content .slide-table');
  assert.equal(await table.locator('td').first().innerText(),'Graz');
  assert.ok(await table.evaluate(el=>el.scrollWidth<=el.parentElement.clientWidth+1));
  await tap('Zurück');
  assert.equal(await table.count(),0);
  assert.equal(await page.locator('.slide-content h2').innerText(),'Berg und Tal');
  await tap('Dialog schließen');
  console.log('PASS',viewport.width,'Slides insert, table, present and return to text');
  await open('Calc');
  await type('A1','=1+2');await field('B1').tap();
  assert.equal(await field('A1').inputValue(),'3');
  await stored();
  assert.equal(await field('A1').inputValue(),'3');
  console.log('PASS',viewport.width,'Calc formula and reload');
  await open('Writer');
  const paper=page.locator('article.paper[contenteditable]').first();
  await paper.tap();await page.keyboard.insertText('Grüße aus Wien');
  await stored();assert.match(await paper.innerText(),/Grüße aus Wien/);
  console.log('PASS',viewport.width,'Writer text and reload');
  await open('Draw');await tap('Rechteck');await tap('Linie');
  assert.equal(await button('Linie').getAttribute('aria-pressed'),'true');
  await open('PDF');await tap('Seiten');
  assert.equal(await button('Seiten').getAttribute('aria-pressed'),'true');
  console.log('PASS',viewport.width,'Draw tools and PDF ribbon');
  assert.deepEqual(errors,[]);
  await page.close();
 }
}finally{await browser.close();}
