// Run after the suite-030 browser tests with the local Writer server.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createRequire} from 'node:module';
import {mkdtemp,readFile,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
const require=createRequire(new URL('../libreoffice-lab/package.json',import.meta.url));
const {chromium}=require('playwright-core');
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/usr/bin/chromium'});
const dir=await mkdtemp(join(tmpdir(),'writer-pages-'));
try{
 const page=await browser.newPage({acceptDownloads:true});
 const errors=[];
 page.on('pageerror',err=>errors.push(err.message));
 page.setDefaultTimeout(150000);
 await page.goto('http://127.0.0.1:4173/');
 const field=page.locator('#caret-text');
 await page.locator('#init').click();
 await page.locator('#file:enabled').waitFor();
 async function step(key,expected,number){
  await field.press(key);
  await page.waitForFunction(()=>!document.querySelector('#caret-cancel').disabled);
  assert.match(await page.locator('#status').innerText(),expected);
  assert.equal(await page.locator('#pages').innerText(),number+' / 3');
  assert.equal(await page.evaluate(()=>document.activeElement.id),'caret-text');
 }
 async function save(){
  const [file]=await Promise.all([page.waitForEvent('download'),field.press('Control+s')]);
  const bytes=await readFile(await file.path());
  await page.waitForFunction(()=>document.activeElement.id==='caret-text');
  return bytes;
 }
 const files=[];
 for(const source of ['number-right','header-separate'])
 for(const ext of ['odt','docx']){
  const name=source+'.'+ext;
  const buffer=await readFile(new URL('../suite-030/results/'+name,import.meta.url));
  await page.locator('#file').setInputFiles({name,buffer,mimeType:'application/octet-stream'});
  await page.waitForFunction(n=>document.querySelector('#filename').innerText===n&&!document.querySelector('#reset').disabled,name);
  const canvas=page.locator('#canvas');
  const position=await canvas.evaluate((c,header)=>{
   const {width:w,height:h}=c,data=c.getContext('2d').getImageData(0,0,w,h).data,r=c.getBoundingClientRect();
   const rows=[];
   for(let y=0;y<h;y++){
    let left=0;
    while(left<w&&data[(y*w+left)*4]>=120)left++;
    if(left===w)continue;
    if(!rows.length||y>rows.at(-1).bottom+3)rows.push({top:y,left});
    const row=rows.at(-1);
    row.left=Math.min(row.left,left);row.bottom=y;
   }
   if(rows.length<10)throw Error('Expected multiple paragraphs');
   const row=rows[header?1:0];
   return {x:(row.left-2)*r.width/w,y:(row.top+row.bottom)*r.height/(2*h)};
  },source==='header-separate');
  await canvas.click({position});
  await field.fill('Österreich ');
  await step('Control+Enter',/^Native/,1);
  const joined=await save();
  await step('Control+z',/^Dokumentstand/,1);
  assert.ok(buffer.equals(await save()));
  await step('Control+y',/^Dokumentstand/,1);
  assert.ok(joined.equals(await save()));
  await field.press('Escape');
  const file=join(dir,source+'-'+ext+'.'+ext);
  await writeFile(file,joined);
  files.push(file);
  console.log('PASS Insert at the first line, exact undo and redo',name);
 }
 assert.deepEqual(errors,[]);
 execFileSync('soffice',['-env:UserInstallation='+pathToFileURL(join(dir,'profile')).href,'--headless','--convert-to','pdf','--outdir',dir,...files],
  {timeout:240000,env:{...process.env,XDG_CACHE_HOME:join(dir,'cache')}});
 for(const source of ['number-right','header-separate'])
 for(const ext of ['odt','docx']){
  const text=execFileSync('pdftotext',['-layout','-enc','UTF-8',join(dir,source+'-'+ext+'.pdf'),'-'],{encoding:'utf8'});
  const pages=text.trim().split('\f');
  assert.equal(pages.length,3);
  const body=pages.map((part,index)=>{
   const words=part.trim().split(/\s+/);
   if(source==='header-separate')assert.deepEqual(words.splice(0,4),['Bericht','PAGE','12',String(index+1)]);
   else assert.deepEqual(words.splice(-4),['Archiv','PAGE','12',String(index+1)]);
   return words.join(' ');
  }).join(' ');
  assert.equal(body,'Österreich '+Array.from({length:75},(_,i)=>'Absatz Nummer '+(i+1)).join(' '));
  console.log('PASS desktop Writer shows the expected text on each of three pages',source,ext);
 }
}finally{
 await browser.close();
 await rm(dir,{recursive:true,force:true});
}
