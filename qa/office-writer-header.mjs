// Run after the three synthetic header exports in suite-030/qa.mjs.
// Desktop Writer wraps the field and the label in styled spans on conversion.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtemp,rm} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
const {chromium}=createRequire(new URL('../office-modules-lab/package.json',import.meta.url))('playwright-core');
const root=fileURLToPath(new URL('../suite-030/results/',import.meta.url));
const dir=await mkdtemp(join(tmpdir(),'header-roundtrip-'));
const cases=['solo','inline','separate'];
let browser;
try{
 execFileSync('soffice',['-env:UserInstallation='+pathToFileURL(join(dir,'profile')).href,
  '--headless','--convert-to','odt','--outdir',dir,...cases.map(kind=>join(root,'header-'+kind+'.docx'))],
  {timeout:240000,env:{...process.env,XDG_CACHE_HOME:join(dir,'cache')}});
 browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/usr/bin/chromium'});
 const page=await browser.newPage({serviceWorkers:'block',acceptDownloads:true});
 const errors=[];
 page.on('pageerror',err=>errors.push(err.message));
 page.on('dialog',dialog=>dialog.accept());
 const click=name=>page.getByRole('button',{name,exact:typeof name==='string'}).first().click();
 for(const kind of cases){
  await page.goto('http://127.0.0.1:4181/');
  const picker=page.waitForEvent('filechooser');
  await click(/Öffnen/);
  await (await picker).setFiles(join(dir,'header-'+kind+'.odt'));
  await page.locator('article.paper[contenteditable]').first().waitFor();
  await click('Datei');
  const download=page.waitForEvent('download');
  await click(/^Word-Datei/);
  await (await download).saveAs(join(dir,kind+'.docx'));
 }
 assert.deepEqual(errors,[]);
 execFileSync('python3',['-c',`
import sys
from xml.etree import ElementTree
from zipfile import ZipFile
for kind in sys.argv[1:]:
    with ZipFile(kind+'.docx') as package:
        header=ElementTree.fromstring(package.read('word/header1.xml'))
    assert [n.text.strip() for n in header.findall('.//{*}instrText')]==['PAGE'],kind
    label=''.join(n.text or '' for n in header.findall('.//{*}t')).strip()
    assert label==('' if kind=='solo' else 'Bericht PAGE 12'),(kind,label)
    assert len(header.findall('.//{*}r/{*}tab'))==(2 if kind=='separate' else 0),kind
    print('PASS desktop Writer ODT to browser DOCX',kind)
`,...cases],{cwd:dir,stdio:'inherit'});
}finally{
 await browser?.close();
 await rm(dir,{recursive:true,force:true});
}
