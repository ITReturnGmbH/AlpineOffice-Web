// Disposable Chromium profile. Build suite-030, generate formats.py fixtures
// and serve the development build on port 4181 before running this probe.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
const {chromium}=createRequire(new URL('../office-modules-lab/package.json',import.meta.url))('playwright-core');
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/usr/bin/chromium'});
try{
 for(const undo of [false,true]){
  const page=await browser.newPage({serviceWorkers:'block'});
  page.on('dialog',dialog=>dialog.accept());
  const click=name=>page.getByRole('button',{name,exact:typeof name==='string'}).first().click();
  const cell=name=>page.getByLabel(name,{exact:true}).first();
  await page.goto('http://127.0.0.1:4181/');
  await page.context().grantPermissions(['clipboard-write','clipboard-read'],{origin:new URL(page.url()).origin});
  const chooser=page.waitForEvent('filechooser');
  await click(/Öffnen/);
  await (await chooser).setFiles(fileURLToPath(new URL('../suite-030/results/input.xlsx',import.meta.url)));
  await cell('A1').click();
  await cell('C1').click({modifiers:['Shift']});
  await page.keyboard.press('Control+x');
  await click('Büro');
  await cell('B3').click();
  await page.keyboard.press('Control+v');
  await click('Bestätigen');
  await cell('A4').click();
  assert.equal(await cell('A1').inputValue(),'Graz');
  assert.equal(await cell('D3').inputValue(),'8');
  if(undo){
   await click('Bearbeiten');
   await click('Rückgängig');
   assert.equal(await cell('D3').inputValue(),'');
  }
  await page.locator('#save-state').filter({hasText:'Lokal gespeichert'}).waitFor();
  await page.reload();
  await page.locator('.file-open').first().click();
  await click('Mengen');
  assert.equal(await cell('A1').inputValue(),undo?'3,00':'');
  assert.equal(await cell('C1').inputValue(),undo?'8':'');
  await click('Büro');
  assert.equal(await cell('A1').inputValue(),'Graz');
  assert.equal(await cell('B3').inputValue(),undo?'':'3,00');
  assert.equal(await cell('D3').inputValue(),undo?'':'8');
  console.log('PASS local Calc reload after',undo?'undo':'cross-sheet move');
  await page.close();
 }
}finally{await browser.close();}
