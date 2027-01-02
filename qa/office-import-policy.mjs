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
 const origin='http://127.0.0.1:4181';
 const outside=[];
 await page.route('**/*',route=>{
  if(new URL(route.request().url()).origin===origin)return route.continue();
  outside.push(route.request().url());
  return route.abort();
 });
 await page.goto(origin+'/');
 const word='word/document.xml';
 for(const [source,blocked,part] of [
  ['input.xlsx','data-source.xlsx','xl/workbook.xml'],
  ['input.pptx','embedded.pptx','ppt/presentation.xml'],
  ['rich-writer.docx','import-part.docx',word],
  ['template.dotx',null,word],
  ['calendar-masks.ods','source.ods','content.xml'],
  ['hidden-odf.odt','source.odt','content.xml'],
  ['hidden-odf.odt','nested-object.odt','content.xml'],
  ['calendar-masks.ods','floating-frame.ods','content.xml'],
  ['calendar-masks.ods','nested-chart.ods','content.xml']
 ]){
  const format=source.split('.').pop();
  const reason=await page.evaluate(async({original,changed,part,format})=>{
   const {officeArchive}=await import('./assets/presentation.js');
   const bytes=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
   const zip=await officeArchive(bytes(original),part,format);
   if(format==='odt'||format==='ods'){
    // Ordinary images and unrelated XML element names remain acceptable.
    const path='styles.xml';
    const originalStyles=await zip.file(path).async('string');
    const plain='<d:frame xmlns:d="urn:oasis:names:tc:opendocument:xmlns:drawing:1.0">'+
     '<d:image/></d:frame><m:object xmlns:m="urn:example:metadata"/>';
    const modified=originalStyles.replace('<office:styles>','<office:styles>'+plain);
    if(modified===originalStyles)throw Error('Missing styles fixture');
    zip.file(path,modified);
    const manifest='META-INF/manifest.xml';
    const originalManifest=await zip.file(manifest).async('string');
    const withEntry=(name,type)=>originalManifest.replace('</manifest:manifest>',
     '<manifest:file-entry manifest:full-path="'+name+'" manifest:media-type="'+type+'"/></manifest:manifest>');
    zip.file(manifest,withEntry('Configurations2/','application/vnd.sun.xml.ui.configuration'));
    await officeArchive(await zip.generateAsync({type:'uint8array'}),part,format);
    zip.file('Object 1/content.xml','<o:document-content xmlns:o="urn:oasis:names:tc:opendocument:xmlns:office:1.0"/>');
    const nested=await zip.generateAsync({type:'uint8array'});
    zip.remove('Object 1/');
    let refused=false;
    try{await officeArchive(nested,part,format);}
    catch(error){if(!error.message.startsWith('Aktive Office-Inhalte'))throw error;refused=true;}
    if(!refused)throw Error('Nested document accepted');
    for(const mime of ['application/vnd.sun.xml.calc','application/vnd.sun.star.oleobject']){
     zip.file(manifest,withEntry('Object 2/',mime));
     const data=await zip.generateAsync({type:'uint8array'});
     try{await officeArchive(data,part,format);}
     catch(error){if(error.message.startsWith('Aktive Office-Inhalte'))continue;throw error;}
     throw Error('Unsupported declaration accepted: '+mime);
    }
   }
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
  assert.match(reason,/^Aktive Office-Inhalte/,(blocked??source)+' '+reason);
  console.log('PASS',source,'accepted and unsupported declaration refused',blocked??'header');
 }
 const actions=await page.evaluate(async original=>{
  const {officeArchive}=await import('./assets/presentation.js');
  const bytes=Uint8Array.from(atob(original),c=>c.charCodeAt(0));
  const part='ppt/presentation.xml';
  const zip=await officeArchive(bytes,part,'pptx');
  const standard='http://schemas.openxmlformats.org/drawingml/2006/main';
  const strict='http://purl.oclc.org/ooxml/drawingml/main';
  const results=[];
  for(const [path,kind,namespace,action] of [
   ['ppt/slides/slide1.xml','hlinkClick',standard,'ppaction://hlinkshowjump?jump=nextslide'],
   ['ppt/slides/slide1.xml','hlinkClick',standard,'urn:example:unsupported'],
   ['ppt/slideMasters/slideMaster1.xml','hlinkHover',strict,'urn:example:unsupported'],
   ['ppt/slideLayouts/slideLayout1.xml','hlinkMouseOver',standard,'urn:example:unsupported'],
   ['ppt/slides/slide1.xml','hlinkClick',standard,'ppaction://hlinkshowjump?jump=nextslide&amp;extra=1'],
  ]){
   const source=await zip.file(path).async('string');
   const node='<d:'+kind+' xmlns:d="'+namespace+'" action="'+action+'"/>';
   const edited=source.replace(/<p:cNvPr([^>]*?)\/>/,'<p:cNvPr$1>'+node+'</p:cNvPr>');
   if(source===edited)throw Error('Missing fixture properties in '+path);
   zip.file(path,edited);
   const data=await zip.generateAsync({type:'uint8array'});
   try{await officeArchive(data,part,'pptx');results.push('allowed');}
   catch(error){
    if(!error.message.startsWith('Aktive Office-Inhalte'))throw error;
    results.push('refused');
   }
   zip.file(path,source);
  }
  return results;
 },await fixture('input.pptx'));
 assert.deepEqual(actions,['allowed','refused','refused','refused','refused']);
 console.log('PASS PPTX internal navigation allowed and unknown actions refused across slides, masters and layouts');
 const jumps=await page.evaluate(async original=>{
  const {officeArchive}=await import('./assets/presentation.js');
  const bytes=Uint8Array.from(atob(original),c=>c.charCodeAt(0));
  const part='ppt/presentation.xml',path='ppt/slides/_rels/slide1.xml.rels';
  const zip=await officeArchive(bytes,part,'pptx');
  const source=await zip.file(path).async('string');
  const outcomes=[];
  for(const edited of [
   source.replace('Target="slide2.xml"','Target="missing.xml"'),
   source.replace('relationships/slide"','relationships/slideLayout"'),
   source.replace('Target="slide2.xml"','Target="slide2.xml" TargetMode="External"'),
   source.replace('Id="rId2"','Id="rId9"'),
   source.replace('Id="rId1"','Id="rId2"')
  ]){
   if(edited===source)throw Error('Missing slide relationship in fixture');
   zip.file(path,edited);
   const data=await zip.generateAsync({type:'uint8array'});
   try{await officeArchive(data,part,'pptx');outcomes.push('allowed');}
   catch(error){
    if(!/^(Aktive Office-Inhalte|Datei mit externen Verknüpfungen)/.test(error.message))throw error;
    outcomes.push('refused');
   }
  }
  return outcomes;
 },await fixture('character-target.pptx'));
 assert.deepEqual(jumps,Array(5).fill('refused'));
 console.log('PASS slide jump refused for missing target, wrong role, external, missing or duplicate relationship');
 assert.deepEqual(outside,[]);
 console.log('PASS no requests outside the local origin');
}finally{await browser.close();}
