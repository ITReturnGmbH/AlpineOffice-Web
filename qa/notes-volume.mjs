// Local Chromium probe using only a disposable notebook in a fresh profile.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const {chromium}=createRequire(new URL('../office-modules-lab/package.json',import.meta.url))('playwright-core');
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/usr/bin/chromium'});
try{
 const page=await browser.newPage({serviceWorkers:'block'});
 page.setDefaultTimeout(120000);
 const click=name=>page.getByRole('button',{name,exact:typeof name==='string'}).first().click();
 await page.goto('http://127.0.0.1:4181/');
 await click(/^AlpineNotes/);
 const field=page.getByLabel('Inhalt',{exact:true});
 const lines=Array.from({length:2500},(_,i)=>'Zeile '+i+' – Über die Alpen 🏔️ 東京').join('\n');
 await field.fill('Start – Ende');
 await field.evaluate(el=>el.setSelectionRange(6,7));
 await page.context().grantPermissions(['clipboard-write'],{origin:new URL(page.url()).origin});
 await page.evaluate(value=>navigator.clipboard.writeText(value),lines);
 await field.press('Control+v');
 assert.ok(await field.inputValue()==='Start '+lines+' Ende');
 await click('Rückgängig');
 assert.equal(await field.inputValue(),'Start – Ende');
 await click('Wiederholen');
 assert.ok(await field.inputValue()==='Start '+lines+' Ende');
 console.log('PASS headless Chromium clipboard paste of 2500 lines, undo and redo');
 await click('Seite hinzufügen');
 await field.fill('Start – Ende');
 await field.evaluate(el=>el.setSelectionRange(6,7));
 const text=('Grüße aus Wien 🏔️ '.repeat(50)+'\n').repeat(4300);
 assert.ok(text.length>4000000);
 const start=Date.now();
 await page.keyboard.insertText(text);
 const expected='Start '+text+' Ende';
 async function verify(){
  assert.ok(await field.evaluate((el,value)=>el.value===value,expected),'note content differs');
 }
 await verify();
 console.log('PASS direct insertion',text.length,'UTF-16 units including validation in',Date.now()-start,'ms');
 await click('Rückgängig');
 await page.getByText('Aktueller Stand zu groß für den Verlauf. Inhalt bleibt erhalten.',{exact:true}).first().waitFor();
 await verify();
 await page.locator('#save-state').filter({hasText:'Lokal gespeichert'}).waitFor();
 await page.reload();await page.locator('.file-open').first().click();
 assert.ok(await field.inputValue()==='Start '+lines+' Ende');
 await page.locator('.page-list button').nth(1).click();
 await verify();
 console.log('PASS oversized history protects the current note, exact reload');
}finally{await browser.close();}
