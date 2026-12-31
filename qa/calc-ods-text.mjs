// Run against the local suite after formats.py generate. Use only synthetic text.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
const require=createRequire(new URL('../libreoffice-lab/package.json',import.meta.url));
const {chromium}=require('playwright-core'),Zip=require('jszip');
const source=await Zip.loadAsync(await readFile(new URL('../suite-030/results/literal.ods',import.meta.url)));
const xml=await source.file('content.xml').async('string');
const text='=雪'+'🌲'.repeat(16381)+'End';
assert.equal(text.length,32767);
const mixed='Vor  <&>\t🌲\nNach';
const content=xml.replace('00123','<![CDATA['+text+']]>').replace('<![CDATA[=1+2]]>',
 'Vor<text:s text:c="2"/><![CDATA[<&>]]><text:tab/><text:span><![CDATA[🌲]]></text:span><text:line-break/>Nach');
assert.ok(content.includes(text)&&content.includes('Vor<text:s'));
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/usr/bin/chromium'});
try{
 const page=await browser.newPage({serviceWorkers:'block',acceptDownloads:true});
 const errors=[];
 page.on('pageerror',err=>errors.push(err.message));
 page.on('dialog',dialog=>dialog.accept());
 const click=name=>page.getByRole('button',{name}).first().click();
 const label=name=>page.getByLabel(name,{exact:true}).first();
 async function open(buffer,ext){
  await page.goto('http://127.0.0.1:4181/');
  const [chooser]=await Promise.all([page.waitForEvent('filechooser'),click(/Öffnen/)]);
  await chooser.setFiles({name:'Text.'+ext,buffer,mimeType:'application/octet-stream'});
 }
 async function save(name){
  const [download]=await Promise.all([page.waitForEvent('download'),click(name)]);
  return readFile(await download.path());
 }
 source.file('content.xml',content);
 await open(await source.generateAsync({type:'nodebuffer'}),'ods');
 assert.ok(await label('A2').inputValue()===text);
 await label('C2').fill('Neu');
 await label('C2').press('Tab');
 await click(/^Datei$/);
 const ods=await save(/OpenDocument-Tabelle/),xlsx=await save(/Excel-Arbeitsmappe/);
 for(const [ext,bytes] of [['ods',ods],['xlsx',xlsx]]){
  await open(bytes,ext);
  assert.ok(await label('A2').inputValue()===text,ext);
  assert.equal(await label('C2').inputValue(),'Neu');
  await click(/^Datei$/);
  const buffer=await save(/OpenDocument-Tabelle/);
  const result=await page.evaluate(async data=>{
   const {readOds}=await import('./assets/ods.js');
   const {sheets}=await readOds(new Blob([Uint8Array.from(atob(data),c=>c.charCodeAt(0))]));
   return sheets[0];
  },buffer.toString('base64'));
  for(const row of [1,2]){
   assert.ok(result.cells['A'+row]===text,ext+' long text');
   assert.equal(result.cells['B'+row],mixed);
   assert.equal(result.textCells['A'+row],true);
  }
  console.log('PASS',ext,'32767 UTF-16 units, literal formula prefix, spacing, tab, newline and adjacent edit');
 }
 source.file('content.xml',content.replace(text,text+'x'));
 await open(await source.generateAsync({type:'nodebuffer'}),'ods');
 await page.getByText(/Diese ODS-Funktion oder Zellart/).first().waitFor();
 assert.equal(await label('A1').count(),0);
 assert.deepEqual(errors,[]);
 console.log('PASS 32768 UTF-16 units refused');
}finally{await browser.close();}
