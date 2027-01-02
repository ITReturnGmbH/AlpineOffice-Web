import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {chromium} from 'playwright-core';
import {readFile} from 'node:fs/promises';
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/usr/bin/chromium'});
try{
 const page=await browser.newPage();
 page.setDefaultTimeout(90000);
 await page.goto('http://127.0.0.1:4173/');
 const status=page.locator('#status'),field=page.locator('#caret-text');
 await page.locator('#init').click();
 await page.getByRole('button',{name:'Neues Textdokument',exact:true}).click();
 await page.waitForFunction(()=>/^(Neues Textdokument erstellt|Fehler:)/.test(document.querySelector('#status').textContent));
 assert.match(await status.innerText(),/^Neues Textdokument erstellt/);
 await page.locator('#canvas').click({position:{x:110,y:100}});
 async function press(key,pattern){
  const start=Date.now();
  await field.press(key);
  await page.waitForFunction(()=>!document.querySelector('#caret-cancel').disabled);
  const message=await status.innerText();
  console.log(key,Date.now()-start,message.slice(0,120));
  assert.match(message,pattern);
 }
 async function save(){
  const [file]=await Promise.all([page.waitForEvent('download'),field.press('Control+s')]);
  const bytes=await readFile(await file.path());
  await page.waitForFunction(()=>document.activeElement?.id==='caret-text');
  return bytes;
 }
 const text='Grüße aus Wien und Graz. '.repeat(19).padEnd(500,'x');
 await field.fill(text);
 await press('Control+Enter',/^Native/);
 const content=bytes=>execFileSync('python3',['-c',`
from io import BytesIO
from zipfile import ZipFile
from xml.etree import ElementTree as ET
import sys
with ZipFile(BytesIO(sys.stdin.buffer.read())) as archive:
    body=ET.fromstring(archive.read("content.xml"))
    print(chr(10).join("".join(p.itertext()) for p in body.findall(".//{*}p")),end="")
`],{input:bytes,encoding:'utf8'});
 const initial=await save();
 assert.equal(content(initial),text);
 await press('ArrowLeft',/^Einfügemarke um ein Zeichen/);
 await press('Control+a',/^Textauswahl geprüft/);
 assert.equal(await page.locator('#caret-selection').textContent(),'Auswahl „'+text+'“');
 await press('ArrowRight',/^Auswahl aufgehoben/);
 assert.deepEqual(await save(),initial);
 await press('Control+Shift+Home',/^Textauswahl geprüft/);
 assert.equal(await page.locator('#caret-selection').textContent(),'Auswahl „'+text+'“');
 await press('Control+Shift+Home',/^Textauswahl unverändert/);
 await press('Control+Home',/^Einfügemarke am Dokumentanfang/);
 assert.ok(await page.locator('#caret-selection').isHidden());
 await press('Control+End',/^Einfügemarke am Dokumentende/);
 assert.deepEqual(await save(),initial);
 await press('Control+Shift+ArrowUp',/^Textauswahl/);
 assert.equal(await page.locator('#caret-selection').innerText(),'Auswahl „'+text+'“');
 assert.ok(await page.locator('#selection-boxes span').count()>1);
 const preview=page.locator('#caret-selection');
 await page.setViewportSize({width:390,height:844});
 assert.ok(await preview.evaluate(node=>node.scrollHeight>node.clientHeight&&node.scrollWidth<=node.clientWidth));
 await preview.focus();await preview.press('End');
 await page.waitForFunction(()=>document.querySelector('#caret-selection').scrollTop>0);
 await page.setViewportSize({width:1280,height:720});
 await press('Control+Shift+ArrowDown',/^Auswahl aufgehoben/);
 await press('Control+ArrowUp',/^Einfügemarke am Absatzanfang/);
 await press('Control+Shift+ArrowDown',/^Textauswahl/);
 assert.equal(await page.locator('#caret-selection').innerText(),'Auswahl „'+text+'“');
 await press('ArrowLeft',/^Auswahl aufgehoben/);
 await press('Shift+ArrowRight',/^Textauswahl geprüft/);
 assert.equal(await page.locator('#caret-selection').textContent(),'Auswahl „G“');
 await press('Control+a',/^Textauswahl geprüft/);
 assert.equal(await page.locator('#caret-selection').textContent(),'Auswahl „'+text+'“');
 await field.fill('Österreich');
 await press('Control+Enter',/^Auswahl ersetzt/);
 const changed=await save();
 assert.equal(content(changed),'Österreich');
 assert.notDeepEqual(initial,changed);
 await press('Control+z',/^Dokumentstand/);
 assert.deepEqual(await save(),initial);
 await press('Control+y',/^Dokumentstand/);
 assert.deepEqual(await save(),changed);
 const block=Array.from({length:12},(_,i)=>'Zeile'+String(i+1).padStart(2,'0')+'ä'.repeat(i===11?143:142)).join('\n');
 assert.equal(block.length,1800);
 await press('Control+Shift+ArrowUp',/^Textauswahl/);
 for(const invalid of [block+'x',Array(13).fill('X').join('\n'),'x'.repeat(501)+'\nEnde']){
  await field.fill(invalid);
  await press('Control+Enter',/^Fehler: Bitte 1 bis 12/);
  assert.equal(await field.inputValue(),invalid);
 }
 await field.fill(block);
 await press('Control+Enter',/^Auswahl ersetzt/);
 const large=await save();
 assert.equal(content(large),block);
 await field.fill(' Ende');
 await press('Control+Enter',/^Native/);
 assert.equal(content(await save()),block+' Ende');
 await press('Control+z',/^Dokumentstand/);
 assert.deepEqual(await save(),large);
 await press('Control+z',/^Dokumentstand/);
 assert.deepEqual(await save(),changed);
 console.log('PASS 12 paragraph replacement at the 1800 unit limit, continued typing and two undos');
 const clusters=['A\u0308','🇦🇹','👍🏽','👩‍💻'];
 await field.fill(clusters.join(''));
 await press('Control+Enter',/^Native/);
 const snapshots=[changed,await save()];
 assert.equal(content(snapshots.at(-1)),'Österreich'+clusters.join(''));
 while(clusters.length){
  await press('Backspace',/^Zeichen am Cursor gelöscht/);
  clusters.pop();
  snapshots.push(await save());
  assert.equal(content(snapshots.at(-1)),'Österreich'+clusters.join(''));
 }
 for(const snapshot of snapshots.slice(0,-1).reverse()){
  await press('Control+z',/^Dokumentstand/);
  assert.deepEqual(await save(),snapshot);
 }
 console.log('PASS combined characters and emoji deleted one at a time with byte-exact undo');
 await field.fill(text);
 await press('Control+Enter',/^Native/);
 const tooLong=await save();
 assert.equal(content(tooLong),'Österreich'+text);
 await press('Control+Home',/^Einfügemarke am Dokumentanfang/);
 await press('Control+End',/^Einfügemarke am Dokumentende/);
 await press('Control+a',/^Fehler: Gesamtauswahl bis 500/);
 await press('Control+Shift+Home',/^Fehler: Dokumentrand/);
 await press('Control+Shift+ArrowUp',/^Fehler: Absatzsprung/);
 assert.equal(await page.locator('#caret-selection').isVisible(),false);
 assert.deepEqual(await save(),tooLong);
 console.log('PASS 500-unit selection in both directions, replacement, exact undo and redo');
}finally{await browser.close();}
