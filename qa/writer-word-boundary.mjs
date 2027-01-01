// Run from libreoffice-lab after python3 fixture.py. Serve the lab on 4173.
import assert from 'node:assert/strict';
import {readFile,writeFile,mkdtemp} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createRequire} from 'node:module';
import {pageFixture,lastRenderedLine} from '../libreoffice-lab/test-page-layout.mjs';
const {chromium}=createRequire(new URL('../libreoffice-lab/package.json',import.meta.url))('playwright-core');
// Optional external rendering check with a fresh profile and synthetic inputs only.
async function render(ext,changed,lines){
 const dir=await mkdtemp(join(tmpdir(),'writer-word-'));
 const input=join(dir,'changed.'+ext);
 await writeFile(input,changed);
 execFileSync('soffice',['-env:UserInstallation='+pathToFileURL(join(dir,'profile')).href,
  '--headless','--convert-to','pdf','--outdir',dir,input],{timeout:120000,env:{...process.env,XDG_CACHE_HOME:join(dir,'cache')}});
 const text=execFileSync('pdftotext',['-enc','UTF-8',join(dir,'changed.pdf'),'-'],{encoding:'utf8',timeout:30000});
 // PDF extraction turns paragraph and page boundaries into whitespace.
 assert.equal(text.trim().replace(/\s+/gu,' '),lines.join(' '));
 console.log('PASS desktop rendering',ext,lines.length,'paragraphs',dir);
}
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/usr/bin/chromium'});
try{
 const page=await browser.newPage({acceptDownloads:true});
 const errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 page.setDefaultTimeout(120000);
 await page.goto('http://127.0.0.1:4173/');
 const field=page.locator('#caret-text'),canvas=page.locator('#canvas');
 const ready=()=>page.locator('#caret-cancel:enabled').waitFor();
 async function step(key,pattern){
  await field.press(key);
  await ready();
  assert.match(await page.locator('#status').innerText(),pattern,key);
 }
 async function save(){
  const [file]=await Promise.all([page.waitForEvent('download'),field.press('Control+s')]);
  await ready();
  return readFile(await file.path());
 }
 await page.locator('#init').click();
 await page.locator('#file:enabled').waitFor();
 for(const ext of ['odt','docx']){
  const {makeDocument,readParagraphs}=await pageFixture(ext);
  const lines=Array.from({length:130},(_,i)=>'Zeile '+String(i+1).padStart(3,'0'));
  const name='Wortsprung.'+ext,buffer=await makeDocument(lines);
  await page.locator('#file').setInputFiles({name,buffer,mimeType:'application/octet-stream'});
  await page.waitForFunction(n=>document.querySelector('#filename').innerText===n&&!document.querySelector('#reset').disabled,name);
  const {x,y,count}=await lastRenderedLine(canvas);
  assert.ok(count>1&&count<lines.length);
  await canvas.click({position:{x,y}});
  await step('Control+ArrowDown',/^Einfügemarke am Absatzende/);
  await step('Control+ArrowRight',/^Einfügemarke auf Seite 2/);
  await step('Control+Shift+ArrowLeft',/^Textauswahl geprüft/);
  assert.equal(await page.locator('#caret-selection').textContent(),'Auswahl „'+lines[count-1].slice(-3)+'\n“');
  await field.fill('Österreich\nGrüße ');
  await step('Control+Enter',/^Auswahl ersetzt/);
  lines[count-1]='Zeile Österreich';
  lines[count]='Grüße '+lines[count];
  const changed=await save();
  assert.deepEqual(await readParagraphs(page,changed),lines);
  await step('Control+z',/^Dokumentstand/);
  assert.deepEqual(await save(),buffer);
  await step('Control+y',/^Dokumentstand/);
  assert.deepEqual(await save(),changed);
  if(process.argv.includes('--render'))await render(ext,changed,lines);
  console.log('PASS',ext,'cross-page word selection, replacement and exact history',count);
 }
 assert.deepEqual(errors,[]);
}finally{await browser.close();}
