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
  await dialog.getByRole('button',{name:'Rückgängig',exact:true}).tap();
  const grip=dialog.locator('.position-grip');
  await grip.evaluate(el=>el.scrollIntoView({block:'center'}));
  const {x,y}=await grip.boundingBox();
  const session=await page.context().newCDPSession(page);
  const touch=(type,dx=0)=>session.send('Input.dispatchTouchEvent',{
   type,touchPoints:type==='touchEnd'||type==='touchCancel'?[]:[{x:x+12+dx,y:y+12}]
  });
  for(const end of ['touchCancel','touchEnd']){
   await touch('touchStart');
   for(const dx of [-10,-20,-30,-40])await touch('touchMove',dx);
   // Release at rest so Chromium does not suppress the next tap after a fling.
   await page.waitForTimeout(200);
   await touch(end);
   await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
   if(end==='touchEnd'){
    const [w,h]=await size();
    assert.ok(w<2743200&&Math.abs(w-2*h)<=1);
    await dialog.getByRole('button',{name:'Rückgängig',exact:true}).evaluate(el=>el.scrollIntoView({block:'center'}));
    const previous=await grip.elementHandle();
    await dialog.getByRole('button',{name:'Rückgängig',exact:true}).tap();
    await previous.waitForElementState('hidden',{timeout:3000});
   }
   assert.deepEqual(await size(),[2743200,1371600]);
  }
  await label('Folienobjekt').selectOption({index:0});
  const image=dialog.locator('.position-map button[aria-pressed=true]');
  await image.press('NumpadAdd');
  assert.equal(await label('Größe (%)').inputValue(),'105');
  if(width===768){
   const keys=page.waitForEvent('download');
   await dialog.getByRole('button',{name:'PPTX-Kopie herunterladen'}).click();
   await (await keys).saveAs(fileURLToPath(new URL('../suite-030/results/size-keys-image.pptx',import.meta.url)));
  }
  await image.press('Minus');
  assert.equal(await label('Größe (%)').inputValue(),'100');
  if(width===768){
   await grip.evaluate(el=>el.scrollIntoView({block:'center'}));
   const corner=await grip.boundingBox();
   await page.mouse.move(corner.x+12,corner.y+12);
   await page.mouse.down();
   await page.mouse.move(corner.x+92,corner.y+52,{steps:8});
   await page.mouse.up();
   assert.ok(Number(await label('Größe (%)').inputValue())>150);
   const download=page.waitForEvent('download');
   await dialog.getByRole('button',{name:'PPTX-Kopie herunterladen'}).click();
   await (await download).saveAs(fileURLToPath(new URL('../suite-030/results/size-grip-image.pptx',import.meta.url)));
  }
  await session.detach();
  assert.deepEqual(errors,[]);
  console.log('PASS PPTX reference size, grip, touch cancellation and undo at',width);
  await page.close();
 }
}finally{await browser.close();}
