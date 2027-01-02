// After suite-030/qa.mjs, with the web suite running on port 4181.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtemp,rm} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
const {chromium}=createRequire(new URL('../office-modules-lab/package.json',import.meta.url))('playwright-core');
const root=fileURLToPath(new URL('../suite-030/results/',import.meta.url));
const dir=await mkdtemp(join(tmpdir(),'picture-roundtrip-'));
const cases=['picture-title-out','picture-clear'];
let browser;
try{
 for(const [input,output] of [['docx','odt'],['odt','docx']]){
  execFileSync('soffice',['-env:UserInstallation='+pathToFileURL(join(dir,'profile')).href,
   '--headless','--convert-to',output,'--outdir',dir,...cases.map(name=>join(root,name+'.'+input))],
   {timeout:240000,env:{...process.env,XDG_CACHE_HOME:join(dir,'cache')}});
 }
 browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/usr/bin/chromium'});
 const page=await browser.newPage({serviceWorkers:'block',acceptDownloads:true});
 const errors=[];
 page.on('pageerror',err=>errors.push(err.message));
 page.on('dialog',dialog=>dialog.accept());
 const click=name=>page.getByRole('button',{name,exact:typeof name==='string'}).first().click();
 for(const kind of cases)for(const ext of ['docx','odt']){
  await page.goto(process.env.SUITE_URL||'http://127.0.0.1:4181/');
  const picker=page.waitForEvent('filechooser');
  await click(/Öffnen/);
  const name=kind+'.'+ext;
  await (await picker).setFiles(join(dir,name));
  const image=page.locator('article.paper[contenteditable] img');
  const actual=await image.evaluate(async n=>{await n.decode();return [n.title,n.alt]});
  assert.deepEqual(actual,kind==='picture-clear'?['','']:['Berg "Ötztal"','Oben & unten\n<Ort>'],name);
  console.log('PASS desktop Writer conversion and browser import',name);
 }
 assert.deepEqual(errors,[]);
}finally{
 await browser?.close();
 await rm(dir,{recursive:true,force:true});
}
