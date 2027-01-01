// Test the native search toolbar without creating a caret selection first.
import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {chromium} from 'playwright-core';
import {pageFixture} from './test-page-layout.mjs';

const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/usr/bin/chromium'});
try{
 const page=await browser.newPage({acceptDownloads:true});
 const errors=[];
 page.on('pageerror',err=>errors.push(err.message));
 page.setDefaultTimeout(120000);
 await page.goto('http://127.0.0.1:4173/');
 await page.locator('#init').click();
 await page.locator('#file:enabled').waitFor();
 const ready=()=>page.locator('[data-native-format="bold"]:enabled').waitFor();
 for(const ext of ['odt','docx']){
  const {makeDocument,readParagraphs}=await pageFixture(ext);
  const lines=['Österreich','Vor Muster Ende','aaaa'];
  const buffer=await makeDocument(lines);
  const name='Suchformat.'+ext;
  await page.locator('#file').setInputFiles({name,buffer,mimeType:'application/octet-stream'});
  await page.waitForFunction(n=>document.querySelector('#filename').innerText===n,name);
  async function save(stem){
   const [file]=await Promise.all([page.waitForEvent('download'),page.locator('[data-format="'+ext+'"]').click()]);
   const bytes=await readFile(await file.path());
   await ready();
   assert.deepEqual(await readParagraphs(page,bytes),lines);
   if(stem)await writeFile('qa-output/search-'+stem+'.'+ext,bytes);
   return bytes;
  }
  async function apply(text,kind,pattern=/^Native Schriftformatierung verifiziert/){
   await page.locator('#find').fill(text);
   await page.locator('[data-native-format="'+kind+'"]').click();
   await ready();
   const message=await page.locator('#status').innerText();
   console.log(ext,text,kind,message);
   assert.match(message,pattern);
  }
  await apply('aaa','bold',/^Fehler: Bitte eindeutigen Text/);
  assert.deepEqual(await save(),buffer);
  await apply('Vor','italic');
  await apply('Mus','bold');
  const mixed=await save('mixed');
  await apply('Muster','bold');
  const full=await save('full');
  await page.locator('#undo').click();await ready();
  assert.deepEqual(await save(),mixed);
  await page.locator('#redo').click();await ready();
  assert.deepEqual(await save(),full);
  await apply('Muster','underline');
  await apply('Muster','bold');
  await save('clear');
  console.log('PASS mixed literal formatting, exact undo and redo',ext);
 }
 // A tab stop is layout metadata. A tab inside a run consumes a position.
 await page.locator('#file').setInputFiles('qa-output/tabstop.docx');
 await page.waitForFunction(()=>document.querySelector('#filename').innerText==='tabstop.docx');
 await page.locator('#find').fill('Ziel');
 await page.locator('[data-native-format="italic"]').click();
 await ready();
 assert.match(await page.locator('#status').innerText(),/^Native Schriftformatierung verifiziert/);
 const [download]=await Promise.all([page.waitForEvent('download'),page.locator('[data-format="docx"]').click()]);
 await download.saveAs('qa-output/search-tab.docx');
 console.log('PASS native literal formatting after DOCX tab');
 assert.deepEqual(errors,[]);
}finally{await browser.close();}
