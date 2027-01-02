// Run after formats.py generate against the locally served development build.
import {createRequire} from 'node:module';
import {execFileSync} from 'node:child_process';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
const require=createRequire(new URL('../office-modules-lab/package.json',import.meta.url));
const {chromium}=require('playwright-core'),Zip=require('jszip');
const home=new URL(process.env.SUITE_URL||'http://127.0.0.1:4181/');
assert.ok(['localhost','127.0.0.1','[::1]'].includes(home.hostname));
const source=fileURLToPath(new URL('../suite-030/results/dispersion.xlsx',import.meta.url));
const dir=await mkdtemp(join(tmpdir(),'office-dispersion-'));
let browser;
try{
 execFileSync('soffice',['-env:UserInstallation='+pathToFileURL(join(dir,'profile')).href,
  '--headless','--convert-to','ods','--outdir',dir,source],
  {timeout:240000,env:{...process.env,XDG_CACHE_HOME:join(dir,'cache')}});
 const input=join(dir,'dispersion.ods');
 const archive=await Zip.loadAsync(await readFile(input));
 const xml=await archive.file('content.xml').async('string');
 for(const name of ['STDEV.S','STDEV.P','VAR.S','VAR.P'])
  assert.ok(xml.includes('COM.MICROSOFT.'+name+'('),name);
 browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/usr/bin/chromium'});
 const page=await browser.newPage({acceptDownloads:true});
 const errors=[];
 page.on('pageerror',err=>errors.push(err.message));
 page.on('dialog',dialog=>dialog.accept());
 const click=name=>page.getByRole('button',{name,exact:typeof name==='string'}).first().click();
 const cell=name=>page.getByLabel(name,{exact:true}).first();
 await page.goto(home.href);
 await page.waitForFunction(()=>!!navigator.serviceWorker.controller,null,{timeout:150000});
 await page.context().setOffline(true);
 async function open(path){
  assert.ok((await page.goto(home.href)).fromServiceWorker());
  const chooser=page.waitForEvent('filechooser');
  await click(/Öffnen/);
  await (await chooser).setFiles(path);
 }
 async function values(sample,population){
  for(const [index,n] of [Math.sqrt(sample),Math.sqrt(population),sample,population].entries()){
   const raw=await cell('B'+(index+1)).inputValue();
   assert.ok(Math.abs(Number(raw.replace(',','.'))-n)<1e-8,raw+' expected '+n);
  }
 }
 await open(input);await values(4,8/3);
 for(const [i,key] of ['A1','A3','A5'].entries()){
  await cell(key).fill(String(100000000000001+i));await cell(key).press('Tab');
 }
 await values(1,2/3);
 for(const [button,file] of [[/OpenDocument-Tabelle/,'copy.ods'],[/Excel-Arbeitsmappe/,'copy.xlsx']]){
  await click('Datei');
  const pending=page.waitForEvent('download');
  await click(button);
  const target=join(dir,file);
  await (await pending).saveAs(target);
  await open(target);await values(1,2/3);
  assert.equal(await cell('A5').inputValue(),'100000000000003');
 }
 assert.deepEqual(errors,[]);
 console.log('PASS offline LibreOffice extensions, large offset, ODS and XLSX reimport');
}finally{
 await browser?.close();
 await rm(dir,{recursive:true,force:true});
}
