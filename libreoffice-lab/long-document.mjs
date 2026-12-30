// Generated fixture only. Run after fixture.py with the isolated lab server running.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {chromium} from 'playwright-core';
import Zip from 'jszip';

const n=1200;
const zip=await Zip.loadAsync(await readFile('qa-output/multipage.odt'));
const source=await zip.file('content.xml').async('text');
const extra=Array.from({length:n-150},(_,i)=>'<text:p>Absatz '+(151+i)+' – AlpineOffice Mehrseitentest. Dies ist ein neutraler Testtext für die Seitennavigation und den PDF-Export.</text:p>').join('');
const closing='</text:p>';
const marker=source.indexOf('Absatz 150');
const last=source.indexOf(closing,marker)+closing.length;
assert.ok(marker>=0&&last>marker+closing.length);
zip.file('content.xml',source.slice(0,last)+extra+source.slice(last));
const buffer=await zip.generateAsync({type:'nodebuffer',compression:'DEFLATE'});
const b=await chromium.launch({executablePath:process.env.CHROME_PATH||'/usr/bin/chromium'});
try{
 const p=await b.newPage();
 const t=Date.now();let retries=0;
 p.on('console',m=>{if(m.text().includes('blockiert. Einmaliger')||m.text().includes('Start blockiert'))retries++});
 await p.goto('http://127.0.0.1:4173/');
 const until=async token=>{
  await p.waitForFunction(s=>{const msg=document.querySelector('#status').textContent;return msg.includes(s)||msg.startsWith('Fehler:')},token,{timeout:200000});
  const msg=await p.locator('#status').innerText();assert.ok(msg.includes(token),msg);
  console.log(token,Date.now()-t);
 };
 await p.locator('#init').click();await until('bereit.');
 await p.locator('#file').setInputFiles({name:'stress.odt',mimeType:'application/vnd.oasis.opendocument.text',buffer});
 await until('Dokument geöffnet.');
 const count=Number((await p.locator('#pages').innerText()).split('/')[1]);
 console.log('pages',count);assert.ok(count>25);
 const jump=p.locator('#jump-page');
 await jump.fill(String(count+1));
 assert.equal(await jump.evaluate(input=>input.checkValidity()),false);
 await jump.fill(String(count));await jump.press('Enter');
 await until('Seite '+count+' von '+count+'.');
 assert.ok(await p.locator('#next').isDisabled());
 assert.equal(await p.locator('#pages').innerText(),count+' / '+count);
 await p.locator('#find').fill('Absatz 1200');
 await p.locator('#replacement').fill('Absatz 1200 geprüft');
 await p.locator('#replace').click();await until('Textänderung in Kopie verifiziert');
 assert.equal(await jump.inputValue(),String(count));
 for(const format of ['ODT','PDF']){
  const download=p.waitForEvent('download',{timeout:60000});
  await p.getByRole('button',{name:format,exact:true}).click();
  const path=await (await download).path();
  const text=format==='PDF'?execFileSync('pdftotext',[path,'-'],{encoding:'utf8'}):await (await Zip.loadAsync(await readFile(path))).file('content.xml').async('text');
  assert.ok(text.includes('Absatz 1200 geprüft'));
  assert.ok(text.indexOf('Menge 12')>text.indexOf('Absatz 1200 geprüft'));
  assert.deepEqual([...text.matchAll(/Absatz (\d{3,4})/g)].map(m=>Number(m[1])),Array.from({length:n},(_,i)=>i+1));
  console.log('PASS',format,n,'markers',Date.now()-t);
 }
 assert.equal(retries,0);
}finally{await b.close()}
