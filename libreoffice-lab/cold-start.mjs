// Independent fresh profiles, standard browser settings and synthetic files only.
import {chromium} from 'playwright-core';
import {appendFile,writeFile,stat} from 'node:fs/promises';
import {performance} from 'node:perf_hooks';
import assert from 'node:assert/strict';

const repetitions=Number(process.env.COLD_RUNS??3);
assert.ok(Number.isInteger(repetitions)&&repetitions>=1&&repetitions<=20);
const report=[];
for(let i=1;i<=repetitions;i++){
 const run={attempt:i,events:[],restarts:0,opened:false};
 report.push(run);
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/usr/bin/chromium'});
 try{
  run.browser=browser.version();
  const page=await browser.newPage({locale:'de-AT'});
  await page.addInitScript(()=>{
   window.downloaded=0;
   window.Worker=class extends Worker{
    constructor(...args){
     super(...args);
     if(!String(args[0]).endsWith('/browser.worker.js'))return;
     this.addEventListener('message',({data})=>{
      const progress=data?.progress;
      if(data?.type==='progress'&&progress?.phase==='download-data'&&progress.bytesLoaded>window.downloaded)
       window.downloaded=progress.bytesLoaded;
     });
    }
   };
  });
  await page.goto('http://127.0.0.1:4173/');
  assert.ok(await page.evaluate(()=>crossOriginIsolated));
  const start=performance.now();
  function mark(phase){
   const ms=Math.round(performance.now()-start);
   run.events.push({phase,ms});
   console.log(i,phase,ms);
  }
  mark('start');
  page.on('console',message=>{
   const line=message.text();
   if(line.includes('LibreOffice-Start blockiert')||line.includes('Vorschau blockiert')){
    run.restarts++;
    mark(line.includes('Vorschau')?'retry-inspect':'retry-init');
   }
   if(line.includes('[LOK C++] lok_enableSyncEvents: Unipoll mode enabled'))mark('unipoll');
   if(line.includes('[LOK C++] lok_documentLoad('))mark('native-load');
   if(line.includes('[LOK C++] lok_documentLoad done'))mark('native-loaded');
  });
  page.on('requestfailed',request=>{
   const file=new URL(request.url()).pathname.split('/').pop();
   // Chromium can report an aborted request even after the worker has
   // received every byte. Retain the event and check actual delivery below.
   if(file==='soffice.data'&&request.failure()?.errorText==='net::ERR_ABORTED')mark('aborted-soffice.data');
   else if(['soffice.data','soffice.wasm'].includes(file))mark('failed-'+file);
  });
  page.on('requestfinished',request=>{
   const file=new URL(request.url()).pathname.split('/').pop();
   if(['soffice.data','soffice.wasm'].includes(file))mark(file);
  });
  await page.locator('#init').click();
  await page.waitForFunction(()=>!document.querySelector('#file').disabled||document.querySelector('#status').textContent.startsWith('Fehler:'),null,{timeout:180000});
  const status=page.locator('#status');
  assert.match(await status.innerText(),/bereit/);
  mark('ready');
  run.downloaded=await page.evaluate(()=>window.downloaded);
  assert.equal(run.downloaded,(await stat('dist/wasm/soffice.data')).size,'incomplete worker download progress');
  mark('verified-data');
  assert.ok(!run.events.some(e=>e.phase.startsWith('failed-')),'engine asset download failed');
  await page.locator('#file').setInputFiles('qa-output/fixture.odt');
  await page.waitForFunction(()=>/^(Dokument geöffnet\.|Fehler:)/.test(document.querySelector('#status').textContent),null,{timeout:240000});
  assert.match(await status.innerText(),/^Dokument geöffnet\./);
  assert.equal(await page.locator('#filename').innerText(),'fixture.odt');
  assert.ok(await page.locator('#canvas').evaluate(canvas=>{
   const data=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data;
   let ink=0;
   for(let p=0;p<data.length;p+=4)if(data[p+3]&&data[p]<100&&++ink>100)return true;
   return false;
  }));
  mark('rendered');
  run.opened=true;
 }catch(error){
  run.error=error.message.slice(0,400);
  console.error(i,run.error);
 }finally{
  await browser.close();
  // Fixed identifiers and elapsed milliseconds only. Do not copy console
  // messages, filenames, URLs or document content into public annotations.
  const timings=run.events.map(e=>e.phase+'='+e.ms+'ms').join(', ');
  const verdict=!run.opened?'failed':run.restarts?'recovered':'passed';
  if(process.env.GITHUB_ACTIONS==='true'){
   const level=verdict==='passed'?'notice':'error';
   console.log('::'+level+' title=Writer cold start '+i+'::'+verdict+' '+timings);
   if(process.env.GITHUB_STEP_SUMMARY)
    await appendFile(process.env.GITHUB_STEP_SUMMARY,'- Writer '+i+' **'+verdict+'** '+timings+'\n');
  }
  await writeFile('qa-output/cold-start.json',JSON.stringify(report,null,2)+'\n');
 }
}
const passed=report.filter(r=>r.opened&&!r.restarts).length;
console.log('First-attempt success',passed,'of',repetitions);
if(passed!==repetitions)process.exitCode=1;
