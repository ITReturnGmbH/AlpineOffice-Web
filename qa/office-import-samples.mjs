// Download the pinned, public fixtures separately. Never ship them with the app.
// https://github.com/python-openxml/python-docx/blob/e45454602b53e8e572b179ccf1c91093ec9f4ed7/features/steps/test_files/blk-paras-and-tables.docx
// https://github.com/jmcnamara/XlsxWriter/blob/e943bee8c9cdf0661cfdb83d5497e0725390e41e/xlsxwriter/test/comparison/xlsx_files/autofilter00.xlsx
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
const {chromium}=createRequire(new URL('../office-modules-lab/package.json',import.meta.url))('playwright-core');
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/usr/bin/chromium'});
try{
 const page=await browser.newPage({serviceWorkers:'block',acceptDownloads:true});
 const click=name=>page.getByRole('button',{name,exact:typeof name==='string'}).first().click();
 page.on('dialog',d=>d.accept());
 async function open(path,digest){
  const input=await readFile(path);
  assert.equal(createHash('sha256').update(input).digest('hex'),digest);
  await page.goto('http://127.0.0.1:4181/');
  const chooser=page.waitForEvent('filechooser');
  await click(/Öffnen/);
  await (await chooser).setFiles(path);
 }
 async function save(name){
  await click('Datei');
  const pending=page.waitForEvent('download');
  await click(name);
  return (await pending).path();
 }
 await open(process.argv[2],'93f40c8a23dbcbc75b073e0f7050a5f064e6aff58c1bc6c6003359122e9faf79');
 const paper=page.locator('article.paper[contenteditable]').first();
 await paper.waitFor();
 assert.equal(await paper.locator('table').count(),4);
 assert.equal(await paper.locator('td,th').count(),8);
 await paper.getByText(/^Lorem ipsum/).first().click();
 await page.keyboard.press('Home');
 await page.keyboard.insertText('Prüfung ');
 const word=await save(/^Word-Datei/);
 await open(process.argv[3],'a524e7c148f8b440f150c889da86e0275f73920d210af7bfcbf8c8627d0391c5');
 const cell=name=>page.getByLabel(name,{exact:true}).first();
 assert.equal(await cell('A1').inputValue(),'Region');
 assert.equal(await cell('D51').inputValue(),'February');
 await cell('C2').fill('9001');
 await cell('C2').press('Tab');
 const excel=await save(/Excel-Arbeitsmappe/);
 // Keep each download in the disposable browser profile. Read from a stream
 // because Playwright uses internal filenames without Office extensions.
 execFileSync('python3',['-c',`
from io import BytesIO
from pathlib import Path
from sys import argv
from docx import Document
from openpyxl import load_workbook
def read(path):
    return BytesIO(Path(path).read_bytes())
def tables(path):
    doc=Document(read(path))
    return [(len(t.xpath('./w:tr')),len(t.xpath('./w:tr/w:tc'))) for t in doc._element.xpath('.//w:tbl')]
def text(path):
    return ''.join(t.text or '' for t in Document(read(path))._element.xpath('.//w:t'))
assert tables(argv[1])==tables(argv[2])
assert text(argv[2])=='Prüfung '+text(argv[1])
print('PASS Word DOCX text order and four tables including a nested table')
source,copy=(load_workbook(read(p)).active for p in argv[3:5])
assert source['C2'].value==9000 and source.max_row==51 and source.max_column==4
source['C2']=9001
assert list(source.values)==list(copy.values)
print('PASS Excel XLSX 51 rows, four columns and one edited number')
`,process.argv[2],word,process.argv[3],excel],{stdio:'inherit'});
}finally{await browser.close();}
