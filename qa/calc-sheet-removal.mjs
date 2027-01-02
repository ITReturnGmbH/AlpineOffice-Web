// Three sheets with distinct values expose wrong selection after deleting the middle sheet.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
const {chromium}=createRequire(new URL('../office-modules-lab/package.json',import.meta.url))('playwright-core');
const root=await mkdtemp(join(tmpdir(),'calc-remove-'));
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/usr/bin/chromium'});
try{
 const page=await browser.newPage({serviceWorkers:'block',acceptDownloads:true});
 const errors=[];
 page.on('pageerror',err=>errors.push(err.message));
 page.setDefaultTimeout(15000);
 const button=name=>page.getByRole('button',{name,exact:typeof name==='string'}).first();
 const click=name=>button(name).click();
 const cell=name=>page.getByLabel(name,{exact:true}).first();
 const put=async(name,value)=>{await cell(name).fill(value);await cell(name).press('Tab');};
 const check=async(value,count)=>{
  assert.equal(await cell('A1').inputValue(),value);
  assert.equal(await page.getByRole('button',{name:/^Tabelle [1-3]$/}).count(),count);
 };
 await page.goto('http://127.0.0.1:4181/');
 await click(/^AlpineCalc/);
 await put('A1','11');
 await click('Blatt hinzufügen');
 await put('A1','22');
 await put('B1',"='Tabelle 2'!A1+1");
 await click('Blatt hinzufügen');
 await put('A1','33');
 await put('B1',"='Tabelle 1'!A1+A1");
 await check('33',3);
 await click('Tabelle 2');
 await click('Blatt löschen');await click('Abbrechen');
 await check('22',3);
 await click('Blatt löschen');await click('Bestätigen');
 await check('33',2);
 assert.equal(await cell('B1').inputValue(),'44');
 await click('Bearbeiten');await click('Rückgängig');
 await check('22',3);
 assert.equal(await cell('B1').inputValue(),'23');
 await click('Wiederholen');
 await check('33',2);
 assert.equal(await button('Tabelle 2').count(),0);
 await page.locator('#save-state').filter({hasText:'Lokal gespeichert'}).waitFor();
 await page.reload();await page.locator('.file-open').first().click();
 await click('Tabelle 3');await check('33',2);
 assert.equal(await cell('B1').inputValue(),'44');
 console.log('PASS cancellation, middle sheet removal, undo, redo and reload');
 await click('Datei');
 for(const [name,ext] of [[/Excel-Arbeitsmappe/,'xlsx'],[/OpenDocument-Tabelle/,'ods']]){
  const file=page.waitForEvent('download');
  await click(name);await (await file).saveAs(join(root,'copy.'+ext));
 }
 execFileSync('python3',['-c',`
from openpyxl import load_workbook
from odf.opendocument import load
from odf.table import Table,TableCell

book=load_workbook('copy.xlsx')
cached=load_workbook('copy.xlsx',data_only=True)
tables=load('copy.ods').spreadsheet.getElementsByType(Table)
assert book.sheetnames==cached.sheetnames==[t.getAttribute('name') for t in tables]==['Tabelle 1','Tabelle 3']
for sheet,table,expected in zip(book,tables,[11,33]):
    assert sheet['A1'].value==float(table.getElementsByType(TableCell)[0].getAttribute('value'))==expected
assert book['Tabelle 3']['B1'].value=="='Tabelle 1'!A1+A1"
b=tables[1].getElementsByType(TableCell)[1]
assert b.getAttribute('formula')=="of:=[$'Tabelle 1'.A1]+[.A1]",b.getAttribute('formula')
assert cached['Tabelle 3']['B1'].value==float(b.getAttribute('value'))==44
`],{cwd:root,stdio:'inherit'});
 console.log('PASS independent readers find both surviving sheets, correct formulas and results in XLSX and ODS');
 await click('Start');await click('Tabelle 1');await click('Blatt löschen');
 await page.getByText(/Tabelle 3 · B1 verweist/).waitFor();
 await check('11',2);
 await click('Tabelle 3');await click('Blatt löschen');await click('Bestätigen');
 await check('11',1);
 await click('Blatt löschen');
 await page.getByText(/mindestens ein Blatt/).waitFor();
 await check('11',1);
 assert.deepEqual(errors,[]);
 console.log('PASS reference protection, deleting last tab and preserving sole sheet');
}finally{
 await browser.close();
 await rm(root,{recursive:true,force:true});
}
