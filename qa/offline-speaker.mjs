// Run against the local suite build. The popup must work without network
// requests, and note content must remain inert even when it resembles HTML.
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
const {chromium}=createRequire(new URL('../office-modules-lab/package.json',import.meta.url))('playwright-core');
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
