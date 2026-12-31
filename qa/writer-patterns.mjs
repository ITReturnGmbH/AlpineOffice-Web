// Confirm that optional display hyphens do not become permanent document text.
import {createRequire} from 'node:module';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
const {chromium}=createRequire(new URL('../office-modules-lab/package.json',import.meta.url))('playwright-core');
const root=new URL(process.env.SUITE_URL||'http://127.0.0.1:4181/');
assert.ok(['localhost','127.0.0.1','[::1]'].includes(root.hostname));
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/usr/bin/chromium'});
try{
 const page=await browser.newPage({serviceWorkers:'block',acceptDownloads:true});
 const requests=[],errors=[];
 page.on('request',req=>{if(req.url().includes('/hyphenation-'))requests.push(req.url());});
 page.on('pageerror',err=>errors.push(err.message));
 const click=name=>page.getByRole('button',{name,exact:typeof name==='string'}).first().click();
 await page.goto(root.href);
 await click(/^AlpineWriter/);
 const paper=page.locator('article.paper[contenteditable]').first();
 const word='Donaudampfschifffahrtsgesellschaft',end='Grüße';
 await paper.click();
 await page.keyboard.insertText(word);
 await page.keyboard.press('Enter');
 await page.keyboard.insertText(end);
 assert.equal(requests.length,0);
 await click('Layout');await click(/Silbentrennung/);await click('Automatisch (Dokumentsprache)');
 const generated=paper.locator('[data-alp-auto-hyphen]').first();
 await generated.waitFor();
 assert.ok((await generated.textContent()).includes('\u00ad'));
 await page.locator('#save-state').filter({hasText:'Lokal gespeichert'}).waitFor();
 await page.reload();await page.locator('.file-open').first().click();
 await generated.waitFor();
 assert.equal((await paper.innerText()).replace(/[\n\u00ad]/g,''),word+end);
 await click('Datei');
 for(const [command,format] of [[/^Word-Datei/,'docx'],[/^LibreOffice-Datei/,'odt'],[/^PDF-Datei/,'pdf']]){
  const [file]=await Promise.all([page.waitForEvent('download'),click(command)]);
  const path=await file.path();
  const text=format==='pdf'?execFileSync('pdftotext',[path,'-'],{encoding:'utf8'}):
    execFileSync('python3',['-c',`
import sys
from zipfile import ZipFile
from xml.etree import ElementTree as ET
with ZipFile(sys.argv[1]) as archive:
    xml=ET.fromstring(archive.read("word/document.xml" if sys.argv[2]=="docx" else "content.xml"))
    assert not xml.findall(".//{*}softHyphen")
    print("".join("".join(p.itertext()) for p in xml.findall(".//{*}p")))
`,path,format],{encoding:'utf8'});
  assert.equal(text.replace(/\s/g,''),word+end,format);
  console.log('PASS generated line breaks stay out of exported text',format);
 }
 assert.deepEqual(errors,[]);
}finally{await browser.close();}
