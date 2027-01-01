// Verify the slide label limit, separate copies and retained styles offline.
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
const {chromium}=createRequire(new URL('../office-modules-lab/package.json',import.meta.url))('playwright-core');
const url=new URL(process.env.SUITE_URL||'http://127.0.0.1:4181/');
assert.ok(['localhost','127.0.0.1','[::1]'].includes(url.hostname));
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/usr/bin/chromium'});
try{
 const ctx=await browser.newContext({hasTouch:true,viewport:{width:390,height:844}});
 const page=await ctx.newPage(),errors=[];
 ctx.on('weberror',issue=>errors.push(issue.error().message));
 await page.goto(url.href);
 await page.waitForFunction(()=>!!navigator.serviceWorker.controller,null,{timeout:150000});
 await ctx.setOffline(true);
 assert.ok((await page.reload()).fromServiceWorker());
 const button=name=>page.getByRole('button',{name,exact:typeof name==='string'}).first();
 const field=name=>page.getByLabel(name,{exact:true}).first();
 const boxes=page.locator('.editor-stage .slide-labels g');
 const copy=button('Als Kopie einfügen');
 await button(/^AlpineSlides/).tap();
 await button('Textfelder').tap();
 assert.ok(await copy.isDisabled());
 await field('Text im Feld').fill('Original');
 await field('Schriftschnitt').selectOption('BoldItalic');
 await field('Unterstreichung').selectOption('single');
 await field('Schriftgröße (pt)').selectOption('16');
 await button('Textfeld übernehmen').tap();
 const session=await ctx.newCDPSession(page);
 const input=field('Text im Feld');
 await boxes.first().press('Enter');
 const tooLong='i'.repeat(79)+'🌲';
 for(const [draft,warning] of [[tooLong,/80/],['Nord\nSüd',/eine Zeile/]]){
  await input.selectText();
  await page.keyboard.insertText(draft);
  assert.equal(await input.inputValue(),draft);
  await input.press('Enter');
  assert.match(await page.locator('.slide-label-form p').innerText(),warning);
  assert.ok(await copy.isDisabled());
  assert.equal(await boxes.first().textContent(),'Original');
 }
 await input.selectText();
 await session.send('Input.imeSetComposition',{text:'ゆき',selectionStart:2,selectionEnd:2});
 assert.equal(await input.inputValue(),'ゆき');
 await input.evaluate(el=>el.form.requestSubmit());
 assert.ok(await input.isVisible());
 assert.ok(await copy.isDisabled());
 assert.equal(await boxes.first().textContent(),'Original');
 await input.dispatchEvent('keydown',{key:'Escape',isComposing:false});
 assert.ok(await input.isVisible());
 await session.send('Input.insertText',{text:'雪'});
 assert.equal(await input.inputValue(),'雪');
 await input.press('Escape');
 await input.waitFor({state:'hidden'});
 assert.equal(await boxes.first().textContent(),'Original');
 console.log('PASS offline Chromium IME conversion and cancellation leave the label unchanged');
 const limitText='i'.repeat(29)+'🌲'+'i'.repeat(49);
 await boxes.first().press('F2');
 await page.keyboard.insertText(limitText);
 // Make the geometric width independent of the character limit.
 await field('Breite (pt)').fill('800');
 await page.locator('.slide-label-form button:first-of-type:enabled').first().waitFor();
 assert.equal(await input.inputValue(),limitText);
 await input.press('Enter');
 assert.equal(await boxes.first().textContent(),limitText);
 await boxes.first().press('F2');
 assert.equal(await input.inputValue(),limitText);
 assert.equal(await field('Textfeld auswählen').locator('option').first().textContent(),'1 · '+limitText);
 await input.press('Escape');
 await button('Rückgängig').tap();
 assert.equal(await boxes.first().textContent(),'Original');
 console.log('PASS offline 80 UTF-16 units with intact emoji in label and chooser, undo after correction');
 // Show the grip on the selected object and drag only its right edge.
 await boxes.first().tap();
 const grip=boxes.first().getByRole('slider');
 const touch=(type,touchPoints)=>session.send('Input.dispatchTouchEvent',{type,touchPoints});
 let width;
 for(const fast of [true,false]){
  await boxes.first().focus();
  await grip.scrollIntoViewIfNeeded();
  const bounds=await grip.boundingBox();
  const start={x:bounds.x+bounds.width/2,y:bounds.y+bounds.height/2};
  await touch('touchStart',[start]);
  if(fast)await touch('touchMove',[{...start,x:start.x+24}]);
  else{
   for(let dx=2;dx<=24;dx+=2){
    await touch('touchMove',[{...start,x:start.x+dx}]);
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(resolve)));
   }
   await page.waitForTimeout(150);
  }
  await touch('touchEnd',[]);
  width=Number(await grip.getAttribute('aria-valuenow'));
  assert.ok(width>360&&width<900,String(width));
  assert.equal(await boxes.first().getAttribute('transform'),'translate(60 470)');
  await button('Rückgängig').tap();
  await boxes.first().locator('[role=slider][aria-valuenow="360"]').waitFor({timeout:4000});
  console.log('PASS offline touch resize and first undo tap at 390 px',fast?'fast':'slow',width);
 }
 await button('Wiederholen').tap();
 await boxes.first().locator('[role=slider][aria-valuenow="'+width+'"]').waitFor({timeout:4000});
 const expected=['Original'];
 for(let i=1;i<12;i++){
  await boxes.last().press('F2');
  const text='Kopie <'+i+'>';
  await field('Text im Feld').fill(text);
  await copy.tap();
  expected.push(text);
  assert.deepEqual(await boxes.allTextContents(),expected);
 }
 await boxes.last().press('Enter');
 assert.ok(await copy.isDisabled());
 assert.equal(await field('Textfeld auswählen').locator('option').count(),12);
 await field('Text im Feld').press('Escape');
 await button('Rückgängig').tap();
 assert.equal(await boxes.count(),11);
 await button('Wiederholen').tap();
 await page.locator('#save-state').filter({hasText:'Lokal gespeichert'}).waitFor();
 assert.ok((await page.reload()).fromServiceWorker());
 await page.locator('.file-open').first().tap();
 await boxes.nth(11).waitFor();
 assert.deepEqual(await boxes.allTextContents(),expected);
 assert.deepEqual(await boxes.locator('rect').evaluateAll(nodes=>nodes.map(el=>Number(el.getAttribute('width')))),Array(12).fill(width));
 const positions=await boxes.evaluateAll(nodes=>nodes.map(el=>el.getAttribute('transform')));
 assert.equal(new Set(positions).size,12);
 assert.equal(await boxes.locator('text[font-style="italic"][font-weight="bold"][text-decoration="underline"]').count(),12);
 assert.deepEqual(errors,[]);
 console.log('PASS offline touch simulation at 390 px, twelve independent labels, limit, history, style and reload');
}finally{await browser.close();}
