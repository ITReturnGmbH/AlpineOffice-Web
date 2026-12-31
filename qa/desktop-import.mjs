// Round trip desktop LibreOffice exports through the local browser suite.
import assert from 'node:assert/strict';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {createRequire} from 'node:module';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
const {chromium}=createRequire(new URL('../office-modules-lab/package.json',import.meta.url))('playwright-core');
const url=new URL(process.env.SUITE_URL||'http://127.0.0.1:4181/');
assert.ok(['127.0.0.1','localhost','[::1]'].includes(url.hostname));
const root=await mkdtemp(join(tmpdir(),'office-import-'));
console.log('Temporary desktop fixtures',root);
const fixtures=fileURLToPath(new URL('../suite-030/results/',import.meta.url));
const convert=(path,format)=>execFileSync('soffice',[
 '-env:UserInstallation='+pathToFileURL(join(root,'profile')).href,'--headless',
 '--convert-to',format,'--outdir',root,path
],{timeout:180000,env:{...process.env,XDG_CACHE_HOME:join(root,'cache')},stdio:'inherit'});
for(const ext of ['pptx','xlsx'])convert(join(fixtures,'input.'+ext),ext);
convert(join(fixtures,'timestamp.ods'),'xlsx');
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/usr/bin/chromium'});
try{
 const page=await browser.newPage({serviceWorkers:'block',locale:'de-AT'});
 page.setDefaultTimeout(16000);
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.on('dialog',d=>d.accept());
 const click=name=>page.getByRole('button',{name,exact:typeof name==='string'}).first().click();
 const label=name=>page.getByLabel(name,{exact:true}).first();
 async function open(path){
  await page.goto(url.href);
  const pending=page.waitForEvent('filechooser');
  await click(/Öffnen/);
  await (await pending).setFiles(join(root,path));
 }
 async function save(button,path){
  const pending=page.waitForEvent('download');
  await click(button);
  await (await pending).saveAs(join(root,path));
 }
 try{
  await open('input.pptx');
  assert.equal(await label('Text 1').inputValue(),'Alpen & Täler');
  await label('Text 1').fill('Schnee & Eis');
  await save('PPTX-Kopie herunterladen','edited.pptx');
  await open('edited.pptx');
  assert.equal(await label('Text 1').inputValue(),'Schnee & Eis');
  console.log('PASS Impress file edited and reopened in Slides');
  await open('input.xlsx');
  assert.equal(await label('A1').inputValue(),'3,00');
  await label('A1').fill('7');await label('A1').press('Tab');
  assert.equal(await label('C1').inputValue(),'12');
  await click('Datei');await save(/XLSX mit Originallayout/,'edited.xlsx');
  await open('edited.xlsx');
  assert.equal(await label('A1').inputValue(),'7,00');
  assert.equal(await label('C1').inputValue(),'12');
  console.log('PASS Calc file edited and reopened with updated formula result');
  await open('timestamp.xlsx');
  const times=[['F1','2024-02-29'],['G1','2024-02-29 23:59:59'],['H1','00:00:00'],['I1','12:34:56'],['J1','23:59:59']];
  for(const [key,time] of times)assert.equal(await label(key).inputValue(),time);
  // Exclude the fixture's historical serial 60, which has no ODF calendar day.
  await label('D1').fill('');await label('D1').press('Tab');
  await click('Datei');await save(/OpenDocument-Tabelle/,'reopened.ods');
  await open('reopened.ods');
  for(const [key,time] of times)assert.equal(await label(key).inputValue(),time);
  console.log('PASS desktop Calc ISO date, timestamp and clocks through XLSX and ODS');
  assert.deepEqual(errors,[]);
 }catch(e){console.error(errors,(await page.locator('body').innerText()).slice(-450));throw e;}
}finally{await browser.close();}
for(const [ext,fmt] of [['pptx','odp'],['xlsx','ods']])convert(join(root,'edited.'+ext),fmt);
execFileSync('python3',['-c',`
import sys
from pathlib import Path
from zipfile import ZipFile
from xml.etree import ElementTree as ET
root=Path(sys.argv[1])
def read(fmt):
    with ZipFile(root/('edited.'+fmt)) as f:
        return ET.fromstring(f.read('content.xml'))
pages=read('odp').findall('.//{*}page')
assert len(pages)==2
assert 'Schnee & Eis' in ''.join(pages[0].itertext())
assert pages[0].find('.//{*}image') is not None
assert 'Übersicht' in ''.join(pages[1].itertext())
sheets=read('ods').findall('.//{*}table')
table='{urn:oasis:names:tc:opendocument:xmlns:table:1.0}'
value='{urn:oasis:names:tc:opendocument:xmlns:office:1.0}value'
assert [s.get(table+'name') for s in sheets]==['Mengen','Büro']
cells=sheets[0].find('.//{*}table-row').findall('{*}table-cell')
assert [c.get(value) for c in cells[:3]]==['7','5','12']
assert 'SUM(' in cells[2].get(table+'formula','')
assert 'Graz' in ''.join(sheets[1].itertext())
print('PASS desktop Impress image and titles, Calc sheets and recalculated sum')
`,root],{stdio:'inherit'});
await rm(root,{recursive:true});
