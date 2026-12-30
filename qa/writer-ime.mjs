// Use a disposable, headless browser profile and synthetic text only.
import {readFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const {chromium}=createRequire(new URL('../office-modules-lab/package.json',import.meta.url))('playwright-core');
const b=await chromium.launch({executablePath:process.env.CHROME_PATH||'/usr/bin/chromium'});
try{
 const ctx=await b.newContext({serviceWorkers:'block'});
 const p=await ctx.newPage();
 const root=process.env.SUITE_URL||'http://127.0.0.1:4181/';
 assert.ok(['localhost','127.0.0.1','[::1]'].includes(new URL(root).hostname));
 await p.goto(root);
 await p.getByRole('button',{name:/^AlpineWriter/}).first().click();
 const editor=p.locator('article.paper[contenteditable]').first();
 const key=k=>p.keyboard.press(k);
 const errors=[];
 p.on('pageerror',err=>errors.push(err.message));
 const client=await ctx.newCDPSession(p);
 const compose=text=>client.send('Input.imeSetComposition',{text,selectionStart:text.length,selectionEnd:text.length});
 const commit=text=>client.send('Input.insertText',{text});
 const check=async text=>assert.equal((await editor.innerText()).replaceAll('\u00a0',' ').trim(),text);
 await editor.click();
 await p.evaluate(()=>{
  window.imeEvents=[];
  for(const type of ['compositionstart','compositionupdate','compositionend']){
   document.addEventListener(type,e=>window.imeEvents.push([type,e.data]));
  }
 });
 await commit('Grüße aus Wien');
 await key('Home');
 await compose('とう');
 await compose('とうきょう');
 await compose('東京');
 await commit('東京 — ');
 await check('東京 — Grüße aus Wien');
 await key('End');
 await compose('仮入力');
 await check('東京 — Grüße aus Wien仮入力');
 await compose('');
 await check('東京 — Grüße aus Wien');
 await commit(' · ');
 await compose('はる');
 await commit('春');
 const text='東京 — Grüße aus Wien · 春';
 await check(text);
 await key('Control+z');
 await check('東京 — Grüße aus Wien ·');
 await key('Control+y');
 await check(text);
 const events=await p.evaluate(()=>window.imeEvents);
 assert.deepEqual(events.filter(([type])=>type==='compositionend').map(([,value])=>value),['東京 — ','','春']);
 await p.locator('#save-state').filter({hasText:'Lokal gespeichert'}).waitFor();
 await p.reload();await p.locator('.file-open').first().click();await check(text);
 console.log('PASS Writer IME updates, commit, cancellation and reload');
 await p.getByRole('button',{name:'Datei',exact:true}).first().click();
 const files=[];
 for(const format of [/^Word-Datei/,/^LibreOffice-Datei/]){
  const [file]=await Promise.all([p.waitForEvent('download'),p.getByRole('button',{name:format}).first().click()]);
  files.push({name:file.suggestedFilename(),path:await file.path()});
 }
 for(const file of files){
  await p.goto(root);
  const [picker]=await Promise.all([p.waitForEvent('filechooser'),p.getByRole('button',{name:/Öffnen/}).first().click()]);
  await picker.setFiles({name:file.name,mimeType:'application/octet-stream',buffer:await readFile(file.path)});
  await check(text);
  console.log('PASS Writer IME text reopened',file.name);
 }
 // The optional isolated Writer laboratory uses a separate input control.
 const lab=process.env.WRITER_URL||'http://127.0.0.1:4173/';
 assert.ok(['localhost','127.0.0.1','[::1]'].includes(new URL(lab).hostname));
 await p.goto(lab);
 p.setDefaultTimeout(180000);
 await p.locator('#init').click();
 await p.getByRole('button',{name:'Neues Textdokument',exact:true}).click();
 await p.waitForFunction(()=>/^(Neues Textdokument erstellt|Fehler:)/.test(document.querySelector('#status').textContent));
 assert.match(await p.locator('#status').innerText(),/^Neues Textdokument erstellt/);
 await p.locator('#canvas').click({position:{x:110,y:100}});
 assert.equal(await p.evaluate(()=>document.activeElement.id),'caret-text');
 await compose('とう');
 await compose('東京');
 await commit('東京 — Grüße aus Wien · ');
 await compose('仮入力');
 await compose('');
 await compose('はる');
 await commit('春');
 assert.equal(await p.locator('#caret-text').inputValue(),text);
 await key('Control+Enter');
 await p.waitForFunction(()=>/^(Native (Tastatureingabe|Cursor-Einfügung) verifiziert|Fehler:)/.test(document.querySelector('#status').textContent));
 assert.match(await p.locator('#status').innerText(),/^Native (Tastatureingabe|Cursor-Einfügung) verifiziert/);
 for(const format of ['DOCX','ODT']){
  const [file]=await Promise.all([p.waitForEvent('download'),p.getByRole('button',{name:format,exact:true}).click()]);
  const output=execFileSync('python3',['-c',`
from zipfile import ZipFile
from xml.etree import ElementTree as ET
import sys
with ZipFile(sys.argv[1]) as archive:
    xml=ET.fromstring(archive.read('content.xml' if sys.argv[2]=='ODT' else 'word/document.xml'))
    print(''.join(''.join(p.itertext()) for p in xml.findall('.//{*}p')),end='')
`,await file.path(),format],{encoding:'utf8'});
  assert.equal(output,text);
  console.log('PASS native Writer IME export',format);
 }
 assert.deepEqual(errors,[]);
}finally{await b.close();}
