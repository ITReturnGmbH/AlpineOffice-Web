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
convert(join(fixtures,'arithmetic.ods'),'xlsx');
convert(join(fixtures,'arithmetic-copy.xlsx'),'ods');
convert(join(fixtures,'conditions.ods'),'xlsx');
convert(join(fixtures,'conditions-copy.xlsx'),'ods');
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
  for(const [path,before] of [
   ['arithmetic.xlsx',[5,1008,-2,160,2,16]],
   ['arithmetic-copy.ods',[8,1009,-6,190,4,256]]
  ]){
   await open(path);
   const values=async expected=>{
    for(const [i,key] of ['B1','C1','B2','C2','B3','B4'].entries())
     assert.equal(await label(key).inputValue(),String(expected[i]),path+' '+key);
   };
   await values(before);
   await label('A1').fill('36');
   await label('E3').fill('1');
   await label('A3').click();
   await values([8,1001,-12,240,6,1296]);
   console.log('PASS desktop arithmetic recalculation',path);
  }
  for(const [path,before,after] of [
   ['conditions.xlsx',[3,17,2,5],[3,2,3,11]],
   ['conditions-copy.ods',[0,3,3,12],[0,2,3,14]]
  ]){
   await open(path);
   const values=async expected=>{
    for(const [i,key] of ['C1','D1','C2','D2'].entries())
     assert.equal(await label(key).inputValue(),String(expected[i]),key);
   };
   await values(before);
   await label('B2').fill('6');
   // The focused cell shows its source formula, so focus a plain value.
   await label('A3').click();
   await values(after);
   console.log('PASS desktop formula return',path);
  }
  assert.deepEqual(errors,[]);
 }catch(e){console.error(errors,(await page.locator('body').innerText()).slice(-450));throw e;}
}finally{await browser.close();}
for(const [ext,fmt] of [['pptx','odp'],['xlsx','ods']])convert(join(root,'edited.'+ext),fmt);
execFileSync('python3',['-c',`
import sys
from openpyxl import load_workbook
from pathlib import Path
from zipfile import ZipFile
from xml.etree import ElementTree as ET
root=Path(sys.argv[1])
xlsx = root / 'conditions.xlsx'
sheet = load_workbook(xlsx).active
cached = load_workbook(xlsx, data_only=True).active
assert sheet['A1'].value == 'Büro!A1, "Q"; <&>'
keys = ['C1', 'D1', 'C2', 'D2']
assert [sheet[k].value for k in keys] == [
    '=IF(A1="Büro!A1, ""Q""; <&>",B1,0)', '=IFERROR(12/B2,17)',
    '=COUNTIF(B1:B3,">=3")', '=SUMIF(A1:A3,"Wien",B1:B3)']
assert [cached[k].value for k in keys] == [3, 17, 2, 5]
print('PASS desktop ODS to XLSX with quoted text and division by zero')

table = '{urn:oasis:names:tc:opendocument:xmlns:table:1.0}'
office = '{urn:oasis:names:tc:opendocument:xmlns:office:1.0}'
with ZipFile(root / 'conditions-copy.ods') as archive:
    content = ET.fromstring(archive.read('content.xml'))
formulas = [(cell.get(table+'formula'), float(cell.get(office+'value')))
            for cell in content.iter(table+'table-cell') if table+'formula' in cell.attrib]
assert formulas == [
    ('of:=IF([.A1]="Büro!A1, ""Q""; <&>";[.B1];0)', 0),
    ('of:=IFERROR(12/[.B2];17)', 3),
    ('of:=COUNTIF([.B1:.B3];">=3")', 3),
    ('of:=SUMIF([.A1:.A3];"Wien";[.B1:.B3])', 12)], formulas
print('PASS desktop edited XLSX to ODS with recalculated conditions')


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
