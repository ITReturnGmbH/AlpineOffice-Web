// Create two independent desktop ODS files with identical numeric cells.
// The only difference in the input is a real embedded chart.
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
const {chromium}=createRequire(new URL('../office-modules-lab/package.json',import.meta.url))('playwright-core');
const root=await mkdtemp(join(tmpdir(),'office-odf-objects-'));
let browser;
try{
 execFileSync('python3',['-c',`
from openpyxl import Workbook
from openpyxl.chart import BarChart, Reference
book = Workbook()
sheet = book.active
for row in [(3, 5), (7, 11)]:
    sheet.append(row)
book.save('plain.xlsx')
chart = BarChart()
chart.add_data(Reference(sheet, min_col=1, max_col=2, min_row=1, max_row=2))
sheet.add_chart(chart, 'D2')
book.save('chart.xlsx')
`],{cwd:root});
 execFileSync('soffice',['-env:UserInstallation='+pathToFileURL(join(root,'profile')).href,
  '--headless','--convert-to','ods','--outdir',root,'plain.xlsx','chart.xlsx'],
  {cwd:root,timeout:240000,env:{...process.env,XDG_CACHE_HOME:join(root,'cache')},stdio:'inherit'});
 execFileSync('python3',['-c',`
from zipfile import ZipFile
from xml.etree import ElementTree as ET
for name in ['plain', 'chart']:
    with ZipFile(name+'.ods') as archive:
        content = ET.fromstring(archive.read('content.xml'))
        obj = content.find('.//{urn:oasis:names:tc:opendocument:xmlns:drawing:1.0}object')
        assert (obj is not None) == (name == 'chart')
        assert (b'application/vnd.oasis.opendocument.chart' in archive.read('META-INF/manifest.xml')) == (name == 'chart')
`],{cwd:root});
 browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/usr/bin/chromium'});
 const page=await browser.newPage({serviceWorkers:'block'});
 page.on('dialog',dialog=>dialog.accept());
 const open=async file=>{
  await page.goto('http://127.0.0.1:4181/');
  const picker=page.waitForEvent('filechooser');
  await page.getByRole('button',{name:/Öffnen/}).first().click();
  await (await picker).setFiles(join(root,file));
 };
 await open('chart.ods');
 await page.getByText(/Aktive Office-Inhalte/).first().waitFor();
 assert.equal(await page.locator('.file-open').count(),0);
 await open('plain.ods');
 for(const [cell,value] of [['A1','3'],['B1','5'],['A2','7'],['B2','11']])
  assert.equal(await page.getByLabel(cell,{exact:true}).first().inputValue(),value);
 await page.locator('#save-state').filter({hasText:'Lokal gespeichert'}).waitFor();
 await page.reload();
 await page.locator('.file-open').first().waitFor();
 assert.equal(await page.locator('.file-open').count(),1);
 console.log('PASS desktop ODS chart refused without a project, plain ODS retains all four values');
}finally{
 await browser?.close();
 await rm(root,{recursive:true,force:true});
}
