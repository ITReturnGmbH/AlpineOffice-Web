// Run after suite-030/formats.py generate with the preview served locally.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
const {chromium}=createRequire(new URL('../office-modules-lab/package.json',import.meta.url))('playwright-core');
const root=new URL('../suite-030/results/',import.meta.url);
const fixture=name=>readFile(new URL(name,root),'base64');
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/usr/bin/chromium'});
try{
 const page=await browser.newPage({serviceWorkers:'block'});
 await page.goto('http://127.0.0.1:4181/');
 const word='word/document.xml';
 for(const [source,blocked,part] of [
  ['input.xlsx','data-source.xlsx','xl/workbook.xml'],
  ['input.pptx','embedded.pptx','ppt/presentation.xml'],
  ['rich-writer.docx','import-part.docx',word],
  ['template.dotx',null,word],
  ['calendar-masks.ods','source.ods','content.xml'],
  ['hidden-odf.odt','source.odt','content.xml']
 ]){
  const format=source.split('.').pop();
  const reason=await page.evaluate(async({original,changed,part,format})=>{
   const {officeArchive}=await import('./assets/presentation.js');
   const bytes=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
   const zip=await officeArchive(bytes(original),part,format);
   if(format==='dotx'){
    // Strict Word namespace in a secondary part, with a different prefix.
    const path='word/header1.xml';
    const header=body=>'<x:hdr xmlns:x="http://purl.oclc.org/ooxml/wordprocessingml/main">'+body+'</x:hdr>';
    const build=body=>zip.file(path,header(body)).generateAsync({type:'base64'});
    await officeArchive(bytes(await build('<x:p><x:r><x:t>altChunk</x:t></x:r></x:p>')),part,format);
    changed=await build('<x:altChunk/>');
   }
   try{await officeArchive(bytes(changed),part,format);}
   catch(error){return error.message;}
   return 'accepted';
  },{original:await fixture(source),changed:blocked&&await fixture(blocked),part,format});
  assert.match(reason,/^Aktive Office-Inhalte/,source+' '+reason);
  console.log('PASS',source,'accepted and unsupported declaration refused');
 }
}finally{await browser.close();}
