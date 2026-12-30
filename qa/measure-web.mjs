// Synthetic development measurements only. No documents, credentials or
// network from outside the specified loopback origin are needed.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {performance} from 'node:perf_hooks';
const {chromium}=createRequire(new URL('../office-modules-lab/package.json',import.meta.url))('playwright-core');
const url=new URL(process.env.SUITE_URL||'http://127.0.0.1:4181/');
assert.ok(['127.0.0.1','localhost','[::1]'].includes(url.hostname));
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/usr/bin/chromium',
 args:['--enable-precise-memory-info']});
const samples=[];
const settled=page=>page.evaluate(async()=>{
 await document.fonts.ready;
 await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve())));
 return {heapMiB:Math.round(performance.memory.usedJSHeapSize/1048576*10)/10,
  encodedKiB:Math.round(performance.getEntriesByType('resource').reduce((n,r)=>n+r.encodedBodySize,0)/1024)};
});
try{
 for(let run=1;run<=3;run++){
  for(const name of ['Writer','Calc','Slides','PDF','Notes','Draw']){
   const context=await browser.newContext({serviceWorkers:'block',viewport:{width:1366,height:900}});
   const page=await context.newPage(),unexpected=[];
   await page.route('**/*',route=>{
    const target=new URL(route.request().url());
    if(target.origin!==url.origin||target.pathname.includes('/writer/wasm/')){
     unexpected.push(target.href);return route.abort();
    }
    return route.continue();
   });
   const begin=performance.now();
   await page.goto(url.href);
   const button=page.getByRole('button',{name:new RegExp('^Alpine'+name)}).first();
   await button.waitFor();
   const home=await settled(page);
   const click=performance.now();
   await button.click();await page.locator('.toolbar').waitFor();
   const editor=await settled(page);
   const record={run,name,homeMs:Math.round(click-begin),editorMs:Math.round(performance.now()-click),home,editor};
   if(name==='Slides'){
    const field=page.getByLabel('Folientitel',{exact:true});
    const start=performance.now();
    for(let i=0;i<10;i++){
     if(i)await page.getByRole('button',{name:'Folie hinzufügen',exact:true}).click();
     await field.fill('Österreich '+i);
     await page.getByLabel('Inhalt',{exact:true}).fill('Messung der Folienbearbeitung '+i);
    }
    await page.locator('#save-state').filter({hasText:'Lokal gespeichert'}).waitFor();
    assert.equal(await page.locator('.page-list button').count(),10);
    record.tenSlides=await settled(page);
    record.tenSlidesMs=Math.round(performance.now()-start);
   }
   assert.deepEqual(unexpected,[]);
   samples.push(record);
   console.error('PASS',name,run);
   await context.close();
  }
 }
 console.log(JSON.stringify({version:browser.version(),samples},null,2));
}finally{await browser.close();}
