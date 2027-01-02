// Ten ten-cent amounts must reach a one-euro threshold, including after export.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
const {chromium}=createRequire(new URL('../office-modules-lab/package.json',import.meta.url))('playwright-core');
const url=new URL(process.env.SUITE_URL||'http://127.0.0.1:4181/');
assert.ok(['localhost','127.0.0.1','[::1]'].includes(url.hostname));
const fixture=execFileSync('python3',['-c',`
from openpyxl import Workbook
import sys
book=Workbook()
for i in range(10):
    book.active.append([0.1,'ja'])
for i,f in enumerate(['SUM(A1:A10)','AVERAGE(A1:A10)*10','SUMIF(B1:B10,"ja",A1:A10)','SUMIFS(A1:A10,B1:B10,"ja")','AVERAGEIF(B1:B10,"ja",A1:A10)*10','AVERAGEIFS(A1:A10,B1:B10,"ja")*10'],1):
    book.active['C'+str(i)]='='+f
    book.active['D'+str(i)]=f'=IF({f}>=1,1,0)'
book.save(sys.stdout.buffer)
`]);
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/usr/bin/chromium'});
try{
 const page=await browser.newPage({locale:'de-AT',serviceWorkers:'block'});
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.on('dialog',d=>d.accept());
 const click=name=>page.getByRole('button',{name,exact:typeof name==='string'}).first().click();
 const value=key=>page.locator('.sheet textarea[aria-label="'+key+'"]');
 const open=async(name,buffer)=>{
  await page.goto(url.href);
  const picker=page.waitForEvent('filechooser');
  await click(/Öffnen/);
  await (await picker).setFiles({name,buffer,mimeType:'application/octet-stream'});
  await value('D6').waitFor();
 };
 async function check(stage){
  for(const [input,expected] of [['0,1','1'],['0,09','0'],['0,1','1']]){
   await value('A10').fill(input);
   await value('A10').press('Tab');
   const results=await page.locator('.sheet textarea[aria-label]').evaluateAll(nodes=>
    Object.fromEntries(nodes.map(el=>[el.getAttribute('aria-label'),el.value])));
   for(let i=1;i<=6;i++){
    assert.equal(results['D'+i],expected,stage+' D'+i+' input '+input+' amount '+results['C'+i]);
    if(expected==='1')assert.equal(results['C'+i],'1',stage+' C'+i);
   }
  }
  console.log('PASS',stage,'six one-euro thresholds and recalculation');
 }
 await open('money.xlsx',fixture);
 await check('input');
 for(const button of [/Excel-Arbeitsmappe/,/OpenDocument-Tabelle/]){
  await click('Datei');
  const pending=page.waitForEvent('download');
  await click(button);
  const file=await pending;
  const bytes=await readFile(await file.path());
  // Check stored results before the web reader can recalculate them.
  execFileSync('python3',['-c',`
from io import BytesIO
from openpyxl import load_workbook
from zipfile import ZipFile
from xml.etree import ElementTree as ET
import sys
data=sys.stdin.buffer.read()
if sys.argv[1].endswith('.xlsx'):
    cached=load_workbook(BytesIO(data),data_only=True).active
    live=load_workbook(BytesIO(data)).active
    for row in range(1,7):
        for key in ('C'+str(row),'D'+str(row)):
            assert live[key].data_type=='f' and cached[key].value==1, (key,live[key].value,cached[key].value)
else:
    ns={'t':'urn:oasis:names:tc:opendocument:xmlns:table:1.0','o':'urn:oasis:names:tc:opendocument:xmlns:office:1.0'}
    root=ET.fromstring(ZipFile(BytesIO(data)).read('content.xml'))
    rows=root.findall('.//t:table/t:table-row',ns)
    assert len(rows)>=10
    for row in rows[:6]:
        cells=row.findall('t:table-cell',ns)
        assert len(cells)>=4
        for cell in cells[2:4]:
            assert cell.get('{%s}formula'%ns['t']) and float(cell.get('{%s}value'%ns['o']))==1, cell.attrib
`,file.suggestedFilename()],{input:bytes});
  await open(file.suggestedFilename(),bytes);
  await check(file.suggestedFilename());
 }
 assert.deepEqual(errors,[]);
}finally{await browser.close();}
