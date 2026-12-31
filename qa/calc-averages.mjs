// Populate the complete grid with an independently generated XLSX and verify
// every dependent and unrelated average before/after an edit and two exports.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
const {chromium}=createRequire(new URL('../office-modules-lab/package.json',import.meta.url))('playwright-core');
const url=new URL(process.env.SUITE_URL||'http://127.0.0.1:4181/');
assert.ok(['localhost','127.0.0.1','[::1]'].includes(url.hostname));
const fixture=execFileSync('python3',['-c',`
from openpyxl import Workbook
import sys
book=Workbook()
for n in range(1,201):
    book.active.append([n%10,n,*range(3,25),
        f'=AVERAGEIF($A$1:$A$200,A{n},$B$1:$B$200)',
        f'=AVERAGEIFS($B$1:$B$200,$A$1:$A$200,A{n},$B$1:$B$200,">100")'])
book.save(sys.stdout.buffer)
`]);
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/usr/bin/chromium'});
try{
 const page=await browser.newPage({locale:'de-AT',serviceWorkers:'block'});
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.on('dialog',d=>d.accept());
 const click=name=>page.getByRole('button',{name,exact:typeof name==='string'}).first().click();
 const value=key=>page.locator('.sheet textarea[aria-label="'+key+'"]');
 const open=async(name,buffer)=>{
  await page.goto(url.href);
  const picker=page.waitForEvent('filechooser');
  await click(/Öffnen/);
  await (await picker).setFiles({name,buffer,mimeType:'application/octet-stream'});
  await value('Z200').waitFor();
 };
 const check=async(stage,edited)=>{
  const cells=await page.locator('.sheet textarea[aria-label]').evaluateAll(nodes=>
   Object.fromEntries(nodes.map(el=>[el.getAttribute('aria-label'),el.value])));
  assert.equal(Object.keys(cells).length,5200);
  for(let n=1;n<=200;n++){
   const first=n%10||10;
   const changed=edited&&first===10;
   assert.equal(cells['Y'+n],String(first+95+(changed?10:0)),stage+' Y'+n);
   assert.equal(cells['Z'+n],String(first+145+(changed?20:0)),stage+' Z'+n);
  }
  console.log('PASS',stage,'400 averages across 5200 cells');
 };
 await open('groups.xlsx',fixture);
 await check('import',false);
 if(process.env.CALC_TIMINGS==='1'){
  // Leaving a cell immediately flushes the pending calculation. Time that update
  // inside the page, excluding the Playwright round trip and painting.
  await value('B200').focus();
  const times=await value('B200').evaluate(async field=>{
   const last=document.querySelector('.sheet textarea[aria-label="Z200"]');
   const samples=[];
   for(let i=0;i<14;i++){
    await new Promise(requestAnimationFrame);
    field.focus();
    field.value=i%2?'200':'400';
    const event=new InputEvent('input',{bubbles:true,inputType:'insertText'});
    field.dispatchEvent(event);
    const start=performance.now();
    field.blur();
    const elapsed=performance.now()-start;
    if(last.value!==(i%2?'155':'175'))throw Error('Incorrect Z200 after input '+i+': '+last.value);
    if(i>=2)samples.push(elapsed);
   }
   return samples;
  });
  const sorted=[...times].sort((a,b)=>a-b);
  console.log('Cell blur to DOM update ms',JSON.stringify(times),'median',(sorted[5]+sorted[6])/2);
  await check('timing',false);
 }
 const started=Date.now();
 await value('B200').fill('400');
 await page.waitForFunction(()=>document.querySelector('.sheet textarea[aria-label="Z200"]').value==='175');
 assert.equal(await page.evaluate(()=>document.activeElement.getAttribute('aria-label')),'B200');
 console.log('Edit to refreshed last result',Date.now()-started,'ms');
 await check('edit',true);
 await value('B200').press('Tab');
 await page.locator('#save-state').filter({hasText:'Lokal gespeichert'}).waitFor();
 await page.reload();await page.locator('.file-open').first().click();
 await value('Z200').waitFor();await check('reload',true);
 for(const button of [/Excel-Arbeitsmappe/,/OpenDocument-Tabelle/]){
  await click('Datei');
  const pending=page.waitForEvent('download');
  await click(button);
  const file=await pending;
  await open(file.suggestedFilename(),await readFile(await file.path()));
  await check(file.suggestedFilename(),true);
  // A file of cached constants would pass the first check. Change the
  // source twice to verify both imported functions still recalculate.
  for(const [input,result] of [['200','155'],['400','175']]){
   await value('B200').fill(input);
   await page.waitForFunction(expected=>document.querySelector('.sheet textarea[aria-label="Z200"]').value===expected,result);
   await check(file.suggestedFilename()+' B200='+input,input==='400');
  }
  await value('B200').press('Tab');
 }
 assert.deepEqual(errors,[]);
}finally{await browser.close();}
