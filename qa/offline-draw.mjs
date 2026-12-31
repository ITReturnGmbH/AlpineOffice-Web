// Install into a disposable profile. Exercise a reopened project with the network disabled.
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const {chromium}=createRequire(new URL('../office-modules-lab/package.json',import.meta.url))('playwright-core');
const port=Number(process.env.DRAW_TEST_PORT||4194);
const url=new URL('http://127.0.0.1:'+port+'/');
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/usr/bin/chromium'});
const server=spawn(process.execPath,['../libreoffice-lab/serve.mjs'],{
 cwd:new URL('../suite-030/',import.meta.url),env:{...process.env,PORT:String(port)}
});
try{
 const started=await once(server.stdout,'data',{signal:AbortSignal.timeout(10000)});
 assert.match(started[0].toString(),/AlpineOffice Lab/);
 const ctx=await browser.newContext({locale:'de-AT'});
 const initial=await ctx.newPage();
 await initial.goto(url.href);
 await initial.waitForFunction(()=>!!navigator.serviceWorker.controller,null,{timeout:150000});
 await initial.close();
 const stopped=once(server,'exit');
 server.kill();await stopped;
 await assert.rejects(fetch(url),/fetch failed/);
 await ctx.setOffline(true);
 const page=await ctx.newPage(),errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 const click=name=>page.getByRole('button',{name,exact:typeof name==='string'}).first().click();
 const field=name=>page.getByLabel(name,{exact:true}).first();
 const reopen=async()=>{
  await page.locator('#save-state').filter({hasText:'Lokal gespeichert'}).waitFor();
  assert.ok((await page.reload()).fromServiceWorker());
  await page.locator('.file-open').first().click();
  await page.locator('svg.drawing ellipse').waitFor();
  await field('Zeichenobjekt').selectOption('0');
 };
 const session=await ctx.newCDPSession(page);
 await session.send('Network.enable');
 await session.send('Network.setCacheDisabled',{cacheDisabled:true});
 assert.ok((await page.goto(url.href)).fromServiceWorker());
 await click(/^AlpineDraw/);await click('Ellipse');
 const {x,y}=await page.locator('svg.drawing').boundingBox();
 await page.mouse.move(x+210,y+120);await page.mouse.down();
 await page.mouse.move(x+10,y+20);await page.mouse.up();
 await reopen();
 const ellipse=page.locator('svg.drawing ellipse');
 await click('Objekt bearbeiten');
 for(const [name,value] of [['X-Position','200'],['Y-Position','100'],['Objektbreite','201'],['Objekthöhe','75']])
  await field(name).fill(value);
 await field('Fläche füllen').check();await field('Füllfarbe').fill('#7c3aed');
 await click('Objekt übernehmen');
 await reopen();
 assert.equal(await ellipse.getAttribute('cx'),'300.5');
 assert.equal(await ellipse.getAttribute('cy'),'137.5');
 assert.equal(await ellipse.getAttribute('fill'),'#7c3aed');
 await click('Objekt bearbeiten');await field('Fläche füllen').uncheck();
 await click('Objekt übernehmen');
 assert.equal(await ellipse.getAttribute('fill'),'none');
 await click('Rückgängig');assert.equal(await ellipse.getAttribute('fill'),'#7c3aed');
 await click('Datei');
 const pending=page.waitForEvent('download');
 await click(/Zeichnung \(.svg/);
 const svg=await readFile(await (await pending).path(),'utf8');
 assert.match(svg,/rx="100.5"/);assert.match(svg,/ry="37.5"/);
 assert.match(svg,/fill="#7c3aed"/);assert.doesNotMatch(svg,/chosen-shape/);
 assert.deepEqual(errors,[]);
 console.log('PASS offline ellipse resize, color, reopen, clear fill, undo and SVG');
}finally{if(!server.killed)server.kill();await browser.close();}
