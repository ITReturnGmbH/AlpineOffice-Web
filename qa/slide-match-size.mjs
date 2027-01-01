// Use only the synthetic align-input.pptx from suite-030/formats.py generate.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
const {chromium}=createRequire(new URL('../office-modules-lab/package.json',import.meta.url))('playwright-core');
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/usr/bin/chromium'});
try{
 for(const width of [320,390,768]){
  const page=await browser.newPage({viewport:{width,height:720},hasTouch:true,serviceWorkers:'block'});
  const errors=[];
  page.on('pageerror',err=>errors.push(err.message));
  page.on('dialog',dialog=>dialog.accept());
  await page.goto('http://127.0.0.1:4181/');
  const picker=page.waitForEvent('filechooser');
  await page.getByRole('button',{name:/Öffnen/}).first().tap();
  await (await picker).setFiles(fileURLToPath(new URL('../suite-030/results/align-input.pptx',import.meta.url)));
  const dialog=page.getByRole('dialog',{name:/PPTX bearbeiten/});
  const label=name=>dialog.getByLabel(name,{exact:true});
  await label('Folienobjekt').selectOption({index:1});
  await label('Ausrichten an').selectOption('0');
  const mode=label('Maße des Bezugsobjekts');
  const match=dialog.getByRole('button',{name:'Größe übernehmen'});
  await mode.press('End');
  assert.equal(await mode.inputValue(),'both');
  await mode.press('Tab');
  assert.ok(await match.evaluate(el=>document.activeElement===el));
  for(const control of [mode,match]){
   await control.scrollIntoViewIfNeeded();
   const rect=await control.boundingBox();
   assert.ok(rect.x>=0&&rect.x+rect.width<=width+1,JSON.stringify(rect));
  }
  assert.ok(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth+1),String(width));
  await match.press('Enter');
  const size=async()=>Promise.all(['Formbreite (cm)','Formhöhe (cm)'].map(async name=>
   Math.round(Number(await label(name).inputValue())*360000)));
  assert.deepEqual(await size(),[1143000,825500]);
  await dialog.getByRole('button',{name:'Rückgängig',exact:true}).tap();
  assert.deepEqual(await size(),[2743200,1371600]);
  await label('Ausrichten an').selectOption('0');await mode.selectOption('both');
  await match.tap();
  assert.deepEqual(await size(),[1143000,825500]);
  assert.deepEqual(errors,[]);
  console.log('PASS PPTX reference size with keyboard, touch and undo at',width);
  await page.close();
 }
}finally{await browser.close();}
