import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
const playwright=createRequire(new URL('../office-modules-lab/package.json',import.meta.url))('playwright-core');
const root=fileURLToPath(new URL('./results/',import.meta.url));
const engine=process.env.SUITE_BROWSER||'chromium';
assert.ok(['chromium','firefox','webkit'].includes(engine));
const browser=await playwright[engine].launch(engine==='chromium'?{executablePath:process.env.CHROME_PATH||'/usr/bin/chromium'}:{});
let phase='start';
console.log('Suite browser',engine,browser.version());
try{
 const page=await browser.newPage({serviceWorkers:'block',acceptDownloads:true});
 const errors=[];
 page.on('pageerror',err=>errors.push(err.message));
 let cancelGap=false,cancelHidden=false;
 let cancelAxis=false,cancelReview=false,cancelSheet=false,cancelPicture=false,cancelDate=false;
 const pictureWarning='Nicht alle Bilder wurden übernommen';
 const warnings=[];page.on('dialog',d=>{if(d.message().startsWith(pictureWarning))warnings.push(d.message());});
 page.on('dialog',d=>cancelHidden&&d.message().startsWith('Ausgeblendete Daten')||cancelAxis&&d.message().startsWith('Spalte ')||d.message().startsWith('Diese Datenkopie enthält keine Schriftformatierung')||
  cancelGap&&d.message().startsWith('XVERWEIS in ')||
  cancelDate&&d.message().startsWith('Historisches Excel-Datum')||
  cancelReview&&/^(Eingeschränkte Writer-Kopie|Kopie ohne ausgeblendeten Text)/.test(d.message())||
  cancelPicture&&d.message().startsWith(pictureWarning)||
  cancelSheet&&/^(XLSX|ODS) als Datenkopie/.test(d.message())?d.dismiss():d.accept());
 page.setDefaultTimeout(16000);
 const home=()=>page.goto(process.env.SUITE_URL||'http://127.0.0.1:4181/');
 const button=name=>page.getByRole('button',{name,exact:typeof name==='string'}).first();
 const click=name=>button(name).click();
 const label=name=>page.getByLabel(name,{exact:true}).first();
 async function open(path){
  await home();
  const chooser=page.waitForEvent('filechooser');
  await click(/Öffnen/);
  await (await chooser).setFiles(root+path);
 }
 async function start(kind){
  await home();await click(new RegExp('^Alpine'+kind));
  await page.locator('.toolbar').waitFor();
 }
 async function save(name,path){
  const download=page.waitForEvent('download');
  await click(name);await (await download).saveAs(root+path);
 }
 phase='Web help and development updates';
 await home();
 await click('Hilfe');
 const help=page.locator('.subpage');
 assert.equal(await help.getByRole('link',{name:'Projekt auf GitHub'}).getAttribute('href'),'https://github.com/ITReturnGmbH/AlpineOffice-Web');
 assert.match(await help.innerText(),/AlpineSlides · PPTX/);
 assert.doesNotMatch(await help.innerText(),/Signaturen sind geplant/);
 await click('Updates');
 const statusUpdate=page.locator('.alp-update-status');
 const checkVersion=async expected=>{
  await click('Nach Updates suchen');
  await statusUpdate.filter({hasText:expected}).waitFor();
  assert.equal(await button('Update installieren').count(),0);
 };
 await checkVersion(/Versionsnummer entspricht/);
 for(const version of ['0.2.13','0.3.0','0.3.0-alpha.2','not a version']){
  const path='**/version.json?check=*';
  await page.route(path,route=>route.fulfill({json:{version}}));
  await checkVersion(version.startsWith('0.')?/Andere Serverversion/:/Updateprüfung nicht möglich/);
  if(version.startsWith('0.'))assert.ok((await help.innerText()).includes('Serverversion: '+version));
  await page.unroute(path);
 }
 console.log('PASS web help and development updates stay on the preview channel');
 phase='Deferred editor modules';
 // These launches create projects. Keep the import privacy test's profile empty.
 async function checkDeferred(page){
  const home=()=>page.goto(process.env.SUITE_URL||'http://127.0.0.1:4181/');
  const button=name=>page.getByRole('button',{name,exact:typeof name==='string'}).first();
  const click=name=>button(name).click();
  phase='Deferred modules – initial load';
  await home();
  await button(/^AlpineWriter/).waitFor();
  const initial=await page.evaluate(()=>performance.getEntriesByType('resource').map(e=>new URL(e.name).pathname));
  for(const asset of ['hyphenation-0164.js','alpinepdf-0212.js','slide-position.js','jszip.min-Brn995oq.js'])
   assert.ok(!initial.some(path=>path.endsWith('/'+asset)),asset);
  // Leave via the app before navigating away from an editor. The PDF
  // toolbar may appear before the viewer has finished initializing.
  async function returnToStart(name){
   phase='Deferred modules – exit '+name;
   await click('Startseite');
   await button(/^AlpineCalc/).waitFor();
   assert.equal(await page.locator('.toolbar').count(),0);
   phase='Deferred modules – reload after '+name;
   await home();
   await button(/^AlpineWriter/).waitFor();
  }
  phase='Deferred modules – Writer patterns';
  async function enablePatterns(){
   await click('Layout');await click(/Silbentrennung/);
   await click('Automatisch (Dokumentsprache)');
  }
  const paper=page.locator('article.paper[contenteditable]').first();
  const patterns='**/assets/hyphenation-0164.js';
  let resume;
  const gate=new Promise(resolve=>{resume=resolve;});
  let requested=false;
  await page.route(patterns,async route=>{requested=true;await gate;await route.continue();},{times:1});
  await click(/^AlpineWriter/);
  await paper.click();
  const word='Donaudampfschifffahrtsgesellschaft';
  await page.keyboard.insertText(word);
  await page.keyboard.press('Enter');
  assert.equal(requested,false);
  const started=page.waitForRequest(patterns);
  await enablePatterns();
  await started;
  await paper.press('Control+End');
  await page.keyboard.insertText('Österreich');
  resume();
  await paper.locator('[data-alp-auto-hyphen]').first().waitFor();
  assert.ok(await paper.evaluate(el=>document.activeElement===el));
  await page.keyboard.insertText(' – Grüße');
  assert.equal((await paper.innerText()).replace(/[\u00ad\n]/g,'').replaceAll('\u00a0',' '),word+'Österreich – Grüße');
  await page.locator('#save-state').filter({hasText:'Lokal gespeichert'}).waitFor();
  await returnToStart('Writer');
  console.log('PASS typing before and during the first hyphenation request');
  {
   phase='Deferred modules – PDF import';
   const name='PDF',file='alpinepdf-0212.js';
   const pattern='**/assets/'+file;
   let received;
   const request=page.waitForRequest(pattern);
   const blocked=new Promise(resolve=>{received=resolve;});
   await page.route(pattern,route=>received(route),{times:1});
   await click(new RegExp('^Alpine'+name));
   await page.getByText('Alpine'+name+' wird geladen …',{exact:true}).waitFor();
   await request;
   await click('Startseite');
   await button(/^AlpineCalc/).waitFor();
   await (await blocked).continue();
   await page.evaluate(async file=>{
    await import('./assets/'+file);
    await new Promise(resolve=>requestAnimationFrame(resolve));
   },file);
   assert.equal(await page.locator('.toolbar').count(),0);
   await click(new RegExp('^Alpine'+name));
   await page.locator('.toolbar').waitFor();
   await returnToStart('PDF');
  }
  console.log('PASS deferred Writer and PDF assets, navigation during download and reopen');
  if(engine==='chromium'){
   phase='Deferred modules – missing resources';
   await page.route('**/assets/hyphenation-0164.js',route=>route.abort(),{times:1});
   await click(/^AlpineWriter/);
   await enablePatterns();
   await page.getByText(/^Lokale Trennmuster fehlen/).waitFor();
   await paper.fill('Ohne Trennmuster');
   await page.locator('#save-state').filter({hasText:'Lokal gespeichert'}).waitFor();
   assert.equal(await paper.innerText(),'Ohne Trennmuster');
   await home();
   await page.route('**/assets/alpinepdf-0212.js',route=>route.abort(),{times:1});
   await click(/^AlpinePDF/);
   await page.getByText(/^AlpinePDF konnte nicht geladen werden/).waitFor();
   await click('Startseite');
   await button(/^AlpineCalc/).waitFor();
   console.log('PASS missing editor resources retain Writer input and PDF navigation');
  }
 }
 const deferred=await browser.newPage({serviceWorkers:'block'});
 deferred.on('pageerror',err=>errors.push(err.message));
 try{await checkDeferred(deferred);}finally{await deferred.close();}
 await page.bringToFront();
 phase='Ambiguous XLSX input';
 const projectCount=()=> page.evaluate(()=>new Promise((resolve,reject)=>{
   const open=indexedDB.open('alpineoffice');
   open.onerror=()=>reject(open.error);
   open.onsuccess=()=>{
    const db=open.result;
    const count=db.transaction('documents').objectStore('documents').count();
    count.onsuccess=()=>resolve(count.result);
    count.onerror=()=>reject(count.error);
    db.close();
   };
  }));
 phase='Unsupported SVG drawings';
 for(const file of ['unsupported.svg','outside.svg','styled.svg','wrong-namespace.svg','too-many.svg']){
  await open(file);
  await page.getByText(/SVG nicht unterstützt/).first().waitFor();
  assert.equal(await projectCount(),0,file+' should not create a partial drawing');
 }
 console.log('PASS unsupported SVG drawings declined before creating a project');
 phase='Unsupported calendar origins';
 for(const [file,reason] of [['mac.xlsx',/Datumssystem 1904/],['invalid-origin.xlsx',/XLSX-Datumssystem/],
                            ['two-origins.xlsx',/XLSX-Datumssystem/],['mac.ods',/ODS-Bezugsdatum/],['two-origins.ods',/ODS-Bezugsdatum/]]){
  await open(file);
  await page.getByText(reason).first().waitFor();
  assert.equal(await label('A1').count(),0);
  assert.equal(await projectCount(),0,file+' should not create a partial project');
 }
 console.log('PASS invalid and unsupported spreadsheet origins');
 for(const fixture of ['duplicate-cell','duplicate-value','duplicate-sheet-id','duplicate-rel','aliased-sheet','wrong-type']){
  await open(fixture+'.xlsx');
  await page.getByText(/Uneindeutige .*XLSX-/).first().waitFor();
  assert.equal(await label('A1').count(),0);
  assert.equal(await projectCount(),0,'ambiguous input must not persist a project');
 }
 console.log('PASS ambiguous XLSX cells, values, sheet IDs, relationships, targets and types');
 for(const [fixture,reason] of [['matrix-results',/Matrixformeln/],['what-if',/Excel-Datentabellen/],
                              ['missing-master',/Formel fehlt/],['constant-error',/Excel-Fehlerwert/]]){
  await open(fixture+'.xlsx');
  await page.getByText(reason).first().waitFor();
  assert.equal(await label('A1').count(),0);
  assert.equal(await projectCount(),0,fixture+' must not persist cached results as data');
 }
 console.log('PASS unsafe Excel formula caches and error constants refused');
 phase='Ambiguous ODS input';
 for(const file of ['orphan.ods','long-text.ods','untyped.ods','empty-formula.ods']){
  await open(file);
  await page.getByText(/Diese ODS-Funktion oder Zellart/).first().waitFor();
  assert.equal(await label('A1').count(),0);
  assert.equal(await projectCount(),0,file+' should not create a partial project');
 }
 console.log('PASS rejected misplaced or oversized ODS text, missing type and empty formula');
 phase='Office package identity';
 for(const file of ['wrong-root.xlsx','two-roots.pptx','template.docx','wrong-xml.docx',
                    'wrong-manifest.odt','wrong-body.ods','two-bodies.ods']){
  await open(file);
  await page.getByText(/Dateityp und Dokumentinhalt/).first().waitFor();
  assert.equal(await projectCount(),0,file+' should not create a project');
 }
 console.log('PASS inconsistent Office type, root relationship, XML, manifest and body refused before import');
 phase='Unsupported active Office content';
 for(const file of ['data-source.xlsx','embedded.pptx','import-part.docx','source.ods','source.odt','nested-object.odt','floating-frame.ods','nested-chart.ods']){
  await open(file);
  await page.getByText(/Aktive Office-Inhalte/).first().waitFor();
  assert.equal(await projectCount(),0,file+' should not create a project');
 }
 console.log('PASS declined data sources, document imports and embedded packages without a partial project');
 phase='Hidden sheet privacy warning';
 for(const ext of ['xlsx','ods']){
  cancelSheet=true;
  const cancelled=page.waitForEvent('dialog',d=>d.message().startsWith(ext.toUpperCase()+' als Datenkopie'));
  await open('hidden.'+ext);
  const warning=(await cancelled).message();
  assert.match(warning,/ausgeblendete Blätter, Zeilen und Spalten/);
  assert.match(warning,/lokal gespeichert und mit exportiert/);
  await page.waitForFunction(()=>document.readyState==='complete');
  assert.equal(await page.getByText(/^XLSX als Datenkopie importiert/).count(),0);
  assert.equal(await label('A1').count(),0);
  const stored=await projectCount();
  assert.equal(stored,0,'cancelled import must not persist a project');
 }
 cancelSheet=false;
 for(const ext of ['xlsx','ods']){
  await open('hidden.'+ext);
  assert.equal(await label('B1').inputValue(),'Interne Spalte');
  assert.equal(await label('A2').inputValue(),'Interne Zeile');
  await click('Intern');
  assert.equal(await label('A1').inputValue(),'Interner Wert');
  await click('Übersicht');
  await click('Blatt löschen');
  await page.getByText(/Mindestens ein Blatt muss beim Export sichtbar bleiben/).waitFor();
  await label('B2').click();
  await click('Bearbeiten');await click('Zeile einfügen');await click('Spalte einfügen');
  await click('Rückgängig');await click('Wiederholen');
  assert.equal(await label('C1').inputValue(),'Interne Spalte');
  assert.equal(await label('A3').inputValue(),'Interne Zeile');
  await label('A1').fill('Geprüft');await label('A1').press('Tab');
  await page.locator('#save-state').filter({hasText:'Lokal gespeichert'}).waitFor();
  await page.reload();await page.locator('.file-open').first().click();
  assert.equal(await label('A1').inputValue(),'Geprüft');
  await click('Datei');
  const files=[],track=file=>files.push(file);
  page.on('download',track);
  for(const [suffix,action] of [['xlsx',/Excel-Arbeitsmappe/],['ods',/OpenDocument-Tabelle/]]){
   cancelHidden=true;
   const pending=page.waitForEvent('dialog',d=>d.message().startsWith('Ausgeblendete Daten'));
   await click(action);
   const message=(await pending).message();
   assert.equal(message.includes('nur einfach ausgeblendet'),ext==='xlsx'&&suffix==='ods');
   cancelHidden=false;
   await save(action,'visibility-'+ext+'.'+suffix);
  }
  cancelHidden=true;
  const warningCsv=page.waitForEvent('dialog',d=>d.message().includes('in CSV sichtbar'));
  await click('Aktives Blatt (.csv)');await warningCsv;
  cancelHidden=false;
  page.off('download',track);
  assert.equal(files.length,2);
  if(ext==='xlsx'){
   await click('Start');await click('Intern');await click('Blatt nach links');
   await click('Datei');await save(/Excel-Arbeitsmappe/,'visibility-reordered.xlsx');
   await click('Start');await click('Intern');await click('Blatt nach rechts');await click('Übersicht');
   await click('Datei');
  }
  await click('Start');await click('Ausblendungen aufheben');
  await page.getByText(/Zeilen 3 · Spalten C/).waitFor();
  await click('Abbrechen');await click('Ausblendungen aufheben');await click('Bestätigen');
  await click('Intern');await click('Ausblendungen aufheben');await click('Bestätigen');
  await click('Bearbeiten');await click('Rückgängig');
  await click('Start');await click('Ausblendungen aufheben');
  await page.getByText(/ausgeblendetes Blatt/).waitFor();
  await click('Abbrechen');await click('Bearbeiten');await click('Wiederholen');
  await click('Datei');await save(/Excel-Arbeitsmappe/,'unhidden-'+ext+'.xlsx');

 }
 console.log('PASS XLSX and ODS hidden sheet warning, cancellation and explicit import');
 phase='XLSX and archive import';
 await open('input.xlsx');
 const checks=await page.evaluate(async([xlsx,docx])=>{
  const {officeArchive}=await import('./assets/presentation.js');
  const {default:Zip}=await import('./assets/jszip.min-Brn995oq.js');
  const part='xl/workbook.xml',results=[];
  for(const [path,data] of [
   ['xl/_rels/workbook.xml.rels','<Relationships><Relationship TargetMode="External" Target="relative"/></Relationships>'],
   ['xl/_rels/workbook.xml.rels','<Relationships><Relationship Target=" https://example.invalid"/></Relationships>'],
   ['xl/vbaProject.bin','test'],
   ['xl/_rels/workbook.xml.rels','<!DOCTYPE x><x/>']
  ]){
   const zip=new Zip().file(part,'<workbook/>').file(path,data);
   const bytes=await zip.generateAsync({type:'uint8array'});
   try{await officeArchive(bytes,part);results.push('accepted');}
   catch(e){results.push(e.message);}
  }
  // Empty declarations exercise policy decisions without executing any content.
  const rels='http://schemas.openxmlformats.org/officeDocument/2006/relationships/';
  const strict='http://purl.oclc.org/ooxml/officeDocument/relationships/';
  for(const [path,data] of [
   ['xl/connections.xml','<connections/>'],
   ['xl/queryTables/queryTable1.xml','<queryTable/>'],
   ...[rels+'oleObject',strict+'control',rels+'aFChunk',rels+'externalLink',rels+'queryTable',
       'http://schemas.microsoft.com/office/2006/relationships/xlMacrosheet'].map(type=>
    ['xl/_rels/workbook.xml.rels','<Relationships><Relationship Type="'+type+'" Target="part.xml"/></Relationships>']),
   ...['openxmlformats-officedocument.spreadsheetml.connections','openxmlformats-officedocument.spreadsheetml.queryTable','openxmlformats-officedocument.spreadsheetml.externalLink',
       'ms-excel.macrosheet','ms-excel.intlmacrosheet','ms-office.webextension'].map(kind=>
    ['[Content_Types].xml','<Types><Override PartName="/part.xml" ContentType="application/vnd.'+kind+'+xml"/></Types>'])
  ]){
   const file=new Zip().file(part,'<workbook/>').file(path,data);
   try{await officeArchive(await file.generateAsync({type:'uint8array'}),part);}
   catch(error){if(error.message.startsWith('Aktive Office-Inhalte'))continue;throw error;}
   throw Error('Unsupported declaration accepted: '+path);
  }
  const sheet=await Zip.loadAsync(xlsx,{base64:true});
  const defaults='<Default Extension="bin" ContentType="application/vnd.ms-excel.sheet.binary.macroEnabled.main"/>';
  const types=await sheet.file('[Content_Types].xml').async('text');
  sheet.file('[Content_Types].xml',types.replace('</Types>',defaults+'</Types>'));
  await officeArchive(await sheet.generateAsync({type:'uint8array'}),part);
  sheet.file('xl/custom.bin','test');
  try{await officeArchive(await sheet.generateAsync({type:'uint8array'}),part);results.push('accepted');}
  catch(e){results.push(e.message);}
  const odt=new Zip().file('content.xml','<p xmlns:l="http://www.w3.org/1999/xlink" l:href="https://example.invalid/"/>');
  try{await officeArchive(await odt.generateAsync({type:'uint8array'}),'content.xml');results.push('accepted');}
  catch(e){results.push(e.message);}
  const word='http://schemas.openxmlformats.org/wordprocessingml/2006/main';
  const doc='word/document.xml';
  const page=body=>'<w:p xmlns:w="'+word+'">'+body+'</w:p>';
  const safe=await Zip.loadAsync(docx,{base64:true});
  safe.file('word/header1.xml',page('<w:t>INCLUDETEXT altChunk connections queryTable</w:t><w:fldSimple w:instr="PAGE"/><w:fldSimple w:instr="MERGEFIELD Link"/>'));
  await officeArchive(await safe.generateAsync({type:'uint8array'}),doc);
  for(const [main,path,xml] of [
   [doc,'word/header1.xml',page('<w:fldSimple w:instr=" INCLUDEPICTURE "/>')],
   [doc,'word/header1.xml',page('<w:fldSimple w:instr=" INCLUDETEXT "/>').replace(word,'http://purl.oclc.org/ooxml/wordprocessingml/main')],
   [doc,doc,page('<w:fldChar w:fldCharType="begin"/><w:instrText>INCLUDE</w:instrText><w:instrText>TEXT</w:instrText><w:fldChar w:fldCharType="end"/>')],
   ['content.xml','content.xml','<p><dde-connection-decl/></p>']
  ]){
   const file=new Zip().file(main,'<p/>').file(path,xml);
   try{await officeArchive(await file.generateAsync({type:'uint8array'}),main);results.push('accepted');}
   catch(e){results.push(e.message);}
  }
  return results;
 },await Promise.all(['input.xlsx','rich-writer.docx'].map(name=>readFile(root+name,'base64'))));
 assert.equal(checks.length,10);
 for(const result of checks.slice(6))assert.match(result,/Aktive/);
 assert.match(checks[0],/externen/);assert.match(checks[1],/externen/);
 assert.match(checks[2],/Aktive/);assert.match(checks[3],/Dokumenttyp/);
 assert.match(checks[4],/Aktive/);assert.match(checks[5],/externen/);
 console.log('PASS rejected external relationships, macros and DTD');
 phase='Calc edit and layout export';
 await label('A1').fill('7');await label('A1').press('Tab');
 await click('Bearbeiten');
 await click('Rückgängig');assert.equal(await label('A1').inputValue(),'3,00');
 await click('Wiederholen');assert.equal(await label('A1').inputValue(),'7,00');
 await click('Datei');await save(/XLSX mit Originallayout/,'layout.xlsx');
 await click('Bearbeiten');await click('Mehr Zeilen');await label('A49').waitFor();
 await click('Start');await click('Blatt nach rechts');
 await click('Datei');await save(/Excel-Arbeitsmappe/,'copy.xlsx');
 phase='ODS export and reimport';
 await save(/OpenDocument-Tabelle/,'copy.ods');
 await open('copy.ods');
 assert.equal(await label('A1').inputValue(),'Graz');
 await click('Datei');await save(/Excel-Arbeitsmappe/,'via-ods.xlsx');
 phase='ODS literal cells';
 await open('literal.ods');
 assert.equal(await label('B2').inputValue(),'=1+2');
 assert.equal(await label('C1').inputValue(),'Grüße & Öl');
 assert.equal(await label('A2').inputValue(),'00123');
 await click('Datei');await save(/Excel-Arbeitsmappe/,'literal.xlsx');
 await open('literal.xlsx');
 await click('Datei');await save(/OpenDocument-Tabelle/,'logical.ods');
 await open('logical.ods');
 assert.equal(await label('A3').inputValue(),await label('D1').inputValue());
 assert.equal(await label('B3').inputValue(),await label('E2').inputValue());
 assert.notEqual(await label('A3').inputValue(),await label('B3').inputValue());
 const rejected=await page.evaluate(async encoded=>{
  const {readOds}=await import('./assets/ods.js');
  const file=new Blob([Uint8Array.from(atob(encoded),c=>c.charCodeAt(0))]);
  try{await readOds(file);return 'accepted';}catch(e){return e.message;}
 },(await readFile(root+'too-many.ods')).toString('base64'));
 assert.match(rejected,/200 Zeilen/);
 assert.equal(await label('A2').inputValue(),'00123');
 await open('copy.xlsx');
 assert.equal(await label('A1').inputValue(),'Graz');
 console.log('PASS Calc import, edit, move and export');
 phase='Shared XLSX formulas';
 await open('grouped.xlsx');
 assert.equal(await label('B1').inputValue(),'4');
 assert.equal(await label('B2').inputValue(),'6');
 assert.equal(await label('C1').inputValue(),'#DIV/0!');
 assert.equal(await label('D1').inputValue(),'5');
 await label('A2').fill('9');await label('A2').press('Enter');
 assert.equal(await label('B2').inputValue(),'18');
 await click('Datei');await save(/Excel-Arbeitsmappe/,'grouped-copy.xlsx');
 await save(/XLSX mit Originallayout/,'grouped-layout.xlsx');
 for(const file of ['grouped-copy.xlsx','grouped-layout.xlsx']){
  await open(file);
  assert.equal(await label('B2').inputValue(),'18');
  assert.equal(await label('D1').inputValue(),'5');
 }
 console.log('PASS shared formulas recalculate in XLSX data and layout copies');
 phase='XLSX layout with text cells';
 await open('shared.xlsx');
 const editCell=async(key,value)=>{
  await label(key).fill(value);await label(key).press('Tab');
 };
 assert.equal(await label('A1').inputValue(),'Wien');
 await editCell('A1','Linz & <Süd>');
 await editCell('C1','Erste');await editCell('D1','Zweite');
 await editCell('G1','Änderung');
 await click('Datei');await save(/XLSX mit Originallayout/,'shared-layout.xlsx');
 await editCell('E1','Richtext');
 await click(/XLSX mit Originallayout/);
 await page.getByText(/Formatkopie nur für Zahlen/).waitFor();
 await open('shared-layout.xlsx');
 assert.equal(await label('A1').inputValue(),'Linz & <Süd>');
 assert.equal(await label('B1').inputValue(),'Wien');
 assert.equal(await label('E1').inputValue(),'Nordost');
 await open('inline.xlsx');
 await editCell('A1','Kärnten & Tirol');
 await click('Datei');await save(/XLSX mit Originallayout/,'inline-layout.xlsx');
 console.log('PASS XLSX text layout, shared strings, rejected rich text and inline cells');
 phase='Calc ODS blank defaults';
 for(const file of ['blank-defaults.ods','inherited.ods','inherited.xlsx']){
  await open(file);
  await click('Format');
  for(const [key,kind] of [['A1','group'],['B2','group'],['C2','percent'],['A3','percent'],['B4','percent'],['C4','group']]){
   await label(key).click();
   assert.equal(await label(key).inputValue(),'');
   assert.equal(await label('Zahlenformat').inputValue(),kind,file+' '+key);
  }
  if(file==='blank-defaults.ods'){
   await click('Datei');await save(/OpenDocument-Tabelle/,'inherited.ods');
  }else if(file==='inherited.ods'){
   await click('Datei');await save(/Excel-Arbeitsmappe/,'inherited.xlsx');
  }
  await label('A1').fill('1234.5');await label('A3').fill('0.125');
  await label('D4').fill('0.125');await label('B2').click();
  assert.match(await label('A1').inputValue(),/1[.\s]234,5000/);
  assert.match(await label('A3').inputValue(),/12,50\s*%/);
  assert.doesNotMatch(await label('D4').inputValue(),/%/);
 }
 {
  const limits=await page.evaluate(async base64=>{
   const {readOds}=await import('./assets/ods.js');
   const {default:JSZip}=await import('./assets/jszip.min-Brn995oq.js');
   const zip=await JSZip.loadAsync(base64,{base64:true});
   const xml=await zip.file('content.xml').async('string');
   const row='<table:table-row table:default-cell-style-name="RowStyle" table:number-rows-repeated="1048576">'+
    '<table:table-cell table:number-columns-repeated="16384"/></table:table-row>';
   zip.file('content.xml',xml.slice(0,xml.indexOf('<table:table-row'))+row+xml.slice(xml.indexOf('</table:table>')));
   const {sheets:[sheet]}=await readOds(await zip.generateAsync({type:'blob'}));
   return [Object.keys(sheet.cells).length,Object.keys(sheet.formats).length,
    Object.keys(sheet.typography).length,sheet.formats.Z200,sheet.typography.Z200.slant];
  },await readFile(root+'blank-defaults.ods','base64'));
  assert.deepEqual(limits,[0,5200,5200,'0.00%','italic']);
 }
 console.log('PASS ODS blank cell, row and column defaults after editing and export');
 phase='Calc blank formats';
 for(const file of ['blank-input.xlsx','blank-formats.ods','blank-formats.xlsx']){
  await open(file);
  await click('Format');
  for(const [key,kind] of [['B2','percent'],['D4','yyyy-mm-dd']]){
   await label(key).click();
   assert.equal(await label(key).inputValue(),'');
   assert.equal(await label('Zahlenformat').inputValue(),kind,file+' '+key);
  }
  if(file==='blank-input.xlsx'){
   await click('Datei');await save(/OpenDocument-Tabelle/,'blank-formats.ods');
  }else if(file==='blank-formats.ods'){
   await click('Datei');await save(/Excel-Arbeitsmappe/,'blank-formats.xlsx');
  }
  await label('B2').fill('0.125');await label('D4').fill('45292');await label('A1').click();
  assert.match(await label('B2').inputValue(),/12,50\s*%/);
  assert.equal(await label('D4').inputValue(),'2024-01-01');
 }
 phase='Calc number formats';
 await open('input.xlsx');
 assert.equal(await label('A1').inputValue(),'3,00');
 await label('A1').click();
 assert.equal(await label('A1').inputValue(),'3');
 await click('Format');
 assert.equal(await label('Dezimalstellen').inputValue(),'2');
 await label('Dezimalstellen').selectOption('3');
 assert.equal(await label('A1').inputValue(),'3,000');
 await click('Format auf Bereich');
 await page.locator('#modal input').fill('B1:C1');await click('Bestätigen');
 assert.equal(await label('B1').inputValue(),'5,000');
 assert.equal(await label('C1').inputValue(),'8,000');
 await click('Bearbeiten');await click('Rückgängig');
 assert.equal(await label('B1').inputValue(),'5');
 assert.equal(await label('C1').inputValue(),'8');
 await click('Format');
 await label('B1').click();await label('Zahlenformat').focus();await label('Zahlenformat').selectOption('percent');
 assert.match(await label('B1').inputValue(),/500,00\s*%/);
 await label('C1').click();await label('Zahlenformat').focus();await label('Zahlenformat').selectOption('euro');
 assert.match(await label('C1').inputValue(),/8,00/);
 assert.equal(await label('Formelleiste').inputValue(),'=SUMME(A1:B1)');
 await label('D1').fill('45292');await label('Zahlenformat').focus();await label('Zahlenformat').selectOption('dd.mm.yyyy');
 assert.equal(await label('D1').inputValue(),'01.01.2024');
 await click('Datei');await click(/XLSX mit Originallayout/);
 await page.getByText(/Zahlenformat geändert/).waitFor();
 await save(/Excel-Arbeitsmappe/,'formatted.xlsx');
 await open('formatted.xlsx');
 assert.equal(await label('A1').inputValue(),'3,000');
 assert.match(await label('B1').inputValue(),/500,00\s*%/);
 assert.match(await label('C1').inputValue(),/€/);
 assert.equal(await label('D1').inputValue(),'01.01.2024');
 console.log('PASS Excel formats, formula preservation and layout-copy protection');
 phase='ODS number and date styles';
 await click('Datei');await save(/OpenDocument-Tabelle/,'formatted.ods');
 await open('formatted.ods');
 assert.equal(await label('A1').inputValue(),'3,000');
 assert.match(await label('B1').inputValue(),/500,00\s*%/);
 assert.match(await label('C1').inputValue(),/^(?:€\s*8,00|8,00\s*€)$/);
 assert.equal(await label('D1').inputValue(),'01.01.2024');
 await label('A1').fill('4');await label('A1').press('Tab');
 assert.match(await label('C1').inputValue(),/^(?:€\s*9,00|9,00\s*€)$/);
 await click('Datei');await save(/Excel-Arbeitsmappe/,'formatted-via-ods.xlsx');
 console.log('PASS ODS masks, calendar day and currency formula recalculation');
 phase='Desktop Calc clock precision';
 await open('desktop-clock.xlsx');
 assert.equal(await label('A1').inputValue(),'12:34:56');
 assert.equal(await label('B1').inputValue(),'2024-02-29 23:59:59');
 assert.equal(await label('C1').inputValue(),'2024-02-29');
 await click('Datei');await save(/OpenDocument-Tabelle/,'desktop-clock.ods');
 await open('desktop-clock.ods');
 assert.equal(await label('A1').inputValue(),'12:34:56');
 assert.equal(await label('B1').inputValue(),'2024-02-29 23:59:59');
 assert.equal(await label('C1').inputValue(),'2024-02-29');
 console.log('PASS 15-digit Excel clock value exported as whole ODS seconds');
 phase='Explicit default calendar origins';
 for(const [file,key] of [['default-origin.ods','F1'],['default-origin.xlsx','B1']]){
  await open(file);
  assert.equal(await label(key).inputValue(),'2024-02-29');
 }
 console.log('PASS explicit default origins retain leap day');
 phase='Independent ODS calendar and column styles';
 await open('calendar-masks.ods');
 assert.equal(await label('A1').evaluate(el=>el.style.borderTopStyle),'solid');
 assert.match(await label('A1').inputValue(),/1[.\s]?234,1250/);
 assert.match(await label('B1').inputValue(),/\$/);
 assert.match(await label('C1').inputValue(),/12,50\s*%/);
 for(const [key,day,value] of [['D1','1900-02-28','59'],['E1','1900-03-01','61'],['F1','2024-02-29','45351']]){
  assert.equal(await label(key).inputValue(),day);
  await label(key).click();
  assert.equal(await label(key).inputValue(),value);
 }
 const timestamp='2024-02-29 23:59:59';
 const checkClock=async()=>{
  for(const [key,clock] of [['H1','00:00:00'],['I1','12:34:56'],['J1','23:59:59']])
   assert.equal(await label(key).inputValue(),clock);
 };
 await checkClock();
 assert.equal(await label('G1').inputValue(),timestamp);
 await click('Datei');await save(/OpenDocument-Tabelle/,'timestamp.ods');
 await open('timestamp.ods');
 await checkClock();
 assert.equal(await label('G1').inputValue(),timestamp);
 await click('Datei');
 cancelDate=true;
 const historical=page.waitForEvent('dialog',d=>d.message().startsWith('Historisches Excel-Datum'));
 let downloads=0;
 const countDownload=()=>downloads++;
 page.on('download',countDownload);
 await click(/Excel-Arbeitsmappe/);
 assert.match((await historical).message(),/Kalender · D1/);
 cancelDate=false;
 assert.equal(await label('G1').inputValue(),timestamp);
 await save(/Excel-Arbeitsmappe/,'timestamp.xlsx');
 page.off('download',countDownload);
 assert.equal(downloads,1);
 await open('timestamp.xlsx');
 await checkClock();
 await click('Format');await label('H1').click();
 const formatClock=label('Zahlenformat');
 await formatClock.focus();
 assert.equal(await formatClock.inputValue(),'hh:mm:ss');
 await formatClock.selectOption('');
 await label('H1').fill('0.5');await formatClock.focus();
 await formatClock.selectOption('hh:mm:ss');
 assert.equal(await label('H1').inputValue(),'12:00:00');
 await label('H1').fill('1');await label('H1').press('Tab');
 assert.equal(await label('H1').inputValue(),'########');
 await click('Datei');await click(/OpenDocument-Tabelle/);
 await page.getByText(/Bitte eine Uhrzeit von/).waitFor();
 console.log('PASS clock time import, reformatting, XLSX and ODS export and invalid duration');
 assert.equal(await label('G1').inputValue(),timestamp);
 await open('calendar-masks.ods');
 await label('F1').fill('60');await label('F1').press('Tab');
 await click('Datei');await click(/OpenDocument-Tabelle/);
 await page.getByText(/nicht darstellbar/).waitFor();
 assert.equal(await label('F1').inputValue(),'1900-02-29');
 console.log('PASS ODS column defaults, date boundaries and rejection of fictitious date');
 phase='ODS dates, numbers and currencies';
 const masksDownload=page.waitForEvent('download');
 await page.evaluate(async()=>{
  const {writeOds}=await import('./assets/ods.js');
  const {formatCode}=await import('./assets/number-format.js');
  const codes=['dd.mm.yyyy','yyyy-mm-dd','m/d/yy','mm-dd-yy','yyyy-mm-dd hh:mm:ss'];
  for(const kind of ['number','group','percent','euro','dollar']){
   for(let digits=0;digits<=6;digits++)codes.push(formatCode(kind,digits));
  }
  const sheet={name:'Alle',cells:{},formats:{}};
  codes.forEach((code,i)=>{
   const key='A'+(i+1);
   sheet.cells[key]=i<4?'45292':i===4?'45292.5':'-1234.125';
   sheet.formats[key]=code;
  });
  await writeOds({title:'Masken',data:{sheets:[sheet]}},(cells,key)=>Number(cells[key]));
 });
 await (await masksDownload).saveAs(root+'masks.ods');
 phase='Calc text results';
 {
  const values=async changed=>{
   const expected=changed?['Seil','270','eil','9','=1+2','Grüße & <Ö>','Neu','7,50']:['Büro','042','üro','8','#Intern','Grüße & <Ö>','','offen'];
   expected.push(changed?'SEIL-1270':'BÜRO-042',changed?'seil-1270':'büro-042','Tirol Süd','Alpensee');
   expected.push(...(changed?['9','ID-1270','Seil-127X','Tal.Seil.Tal']:['6','ID-042','Büro-X42','Tal.Büro.Tal']));
   for(const [i,key] of ['B1','C1','D1','E1','A2','B2','C2','D2','B4','C4','D4','E4','B6','C6','D6','E6'].entries())
    assert.equal(await label(key).inputValue(),expected[i],key);
  };
  await open('text-results.xlsx');
  await values(false);
  await click('Datei');await save(/OpenDocument-Tabelle/,'text-results.ods');
  await save(/Excel-Arbeitsmappe/,'text-first.xlsx');
  await open('text-results.ods');
  await values(false);
  await label('A1').fill('Seil-1270');await label('A3').click();
  await values(true);
  await click('Datei');await save(/Excel-Arbeitsmappe/,'text-copy.xlsx');
  await open('text-copy.xlsx');await values(true);
  await label('A3').fill('=1/0');await label('A3').press('Tab');
  await click('Datei');await click(/OpenDocument-Tabelle/);
  await page.getByText(/A3 – Formel konnte nicht berechnet werden/).waitFor();
  console.log('PASS text formula results, leading zeros and error detection in XLSX and ODS');
 }
 phase='Calc clock components';
 {
  const values=async hour=>{
   const clock=hour+':59:59',overflow=hour==='23';
   for(const [key,value] of Object.entries({B1:clock,C1:'2024-02-29 '+clock,D1:Number(hour),E1:59,F1:59,
      B2:overflow?'00:02:02':'10:02:02',C2:overflow?0:10,D2:2,E2:2}))
    assert.equal(await label(key).inputValue(),String(value),key);
  };
  await open('time-functions.xlsx');await values('23');
  await click('Datei');await save(/OpenDocument-Tabelle/,'time-functions.ods');
  await open('time-functions.ods');await values('23');
  await label('A1').fill('9');await label('A1').press('Tab');
  await label('A2').click();await values('09');
  await click('Datei');await save(/Excel-Arbeitsmappe/,'time-functions-copy.xlsx');
  await open('time-functions-copy.xlsx');await values('09');
  console.log('PASS clock values, date-time formulas and midnight rollover in XLSX and ODS');
 }
 phase='Calc calendar';
 {
  const values=async(year,day)=>{
   for(const [key,value] of Object.entries({B1:year+'-02-'+day,C1:year,D1:2,E1:day,F1:day+30,
    A2:year+'-02-'+day,B2:year+'-03-31',C2:year===2024?5:3,D2:year===2024?4:2,E2:year===2024?3:1,F2:year===2024?1:6}))
    assert.equal(await label(key).inputValue(),String(value),key);
  };
  await open('calendar.xlsx');
  await values(2024,29);
  await click('Datei');await save(/OpenDocument-Tabelle/,'calendar.ods');
  await open('calendar.ods');
  await values(2024,29);
  await label('A1').fill('2023');await label('A1').press('Tab');
  await label('A2').click();
  assert.equal(await label('A2').inputValue(),'=EDATUM(DATUM(A1;1;31);1)');
  await label('A1').click();
  await values(2023,28);
  await click('Datei');await save(/Excel-Arbeitsmappe/,'calendar-copy.xlsx');
  await open('calendar-copy.xlsx');
  await values(2023,28);
  await label('C2').fill('=TAG(DATUM(1900;2;29))');await label('C2').press('Tab');
  assert.equal(await label('C2').inputValue(),'#ZAHL!');
  await label('C2').fill('=TAG(DATUM(2024;3;0))');await label('C2').press('Tab');
  assert.equal(await label('C2').inputValue(),'29');
  console.log('PASS leap day and date components after XLSX, ODS, edit and XLSX reimport');
 }
 phase='Calc dispersion';
 {
  const values=async changed=>{
   const expected=changed?[Math.sqrt(28),Math.sqrt(56/3),28,56/3]:[2,Math.sqrt(8/3),4,8/3];
   for(const [i,n] of expected.entries()){
    const raw=await label('B'+(i+1)).inputValue();
    assert.ok(Math.abs(Number(raw.replace(',','.'))-n)<1e-8,raw+' expected '+n);
   }
  };
  await open('dispersion.xlsx');await values(false);
  for(const [i,fn] of ['STABW','STABWN','VARIANZ','VARIANZEN'].entries()){
   const cell=label('B'+(i+1));
   await cell.focus();assert.equal(await cell.inputValue(),'='+fn+'($A$1:A5)');
  }
  await click('Datei');await save(/OpenDocument-Tabelle/,'dispersion.ods');
  await open('dispersion.ods');await values(false);
  await label('A5').fill('12');await label('A5').press('Tab');await values(true);
  await click('Datei');await save(/Excel-Arbeitsmappe/,'dispersion-copy.xlsx');
  await open('dispersion-copy.xlsx');await values(true);
  console.log('PASS sample and population statistics in XLSX, ODS and edited XLSX');
 }
 phase='Calc ranked values';
 {
  const values=async expected=>{
   for(const [i,n] of expected.entries())assert.equal(await label('D'+(i+1)).inputValue(),String(n));
  };
  await open('rank.xlsx');await values([9,0,-4,9]);
  await click('Datei');await save(/OpenDocument-Tabelle/,'rank.ods');
  await open('rank.ods');await values([9,0,-4,9]);
  await label('A1').fill('-7');await label('A1').press('Tab');
  await values([3,-4,-7,9]);
  await label('C1').fill('3');await label('C1').press('Tab');
  await label('D1').focus();
  assert.equal(await label('D1').inputValue(),'=KGRÖSSTE($A$1:B4;C1)');
  await label('C1').focus();
  await values([0,0,-7,9]);
  await label('C1').fill('2');await label('C1').press('Tab');
  await click('Datei');await save(/Excel-Arbeitsmappe/,'rank-copy.xlsx');
  await open('rank-copy.xlsx');await values([3,-4,-7,9]);
  console.log('PASS ranked values in ODS and XLSX');
 }
 phase='Calc aggregates';
 {
  const values=async changed=>{
   const expected=changed?[7,2,1,0,3,0,2.5,4,99,1]:[9,3,1,0,3,6,3.5,7,99,1];
   for(const [i,key] of ['B1','C1','D1','E1','B2','C2','D2','E2','B3','C3'].entries())
    assert.equal(await label(key).inputValue(),String(expected[i]).replace('.',','),key);
   assert.equal(await label('A4').inputValue(),'007');
  };
  await open('aggregates.xlsx');await values(false);
  await click('Datei');await save(/OpenDocument-Tabelle/,'aggregates.ods');
  await open('aggregates.ods');await values(false);
  await label('A1').fill('4');await label('A1').press('Tab');
  await label('A2').click();await values(true);
  await click('Datei');await save(/Excel-Arbeitsmappe/,'aggregates-copy.xlsx');
  await open('aggregates-copy.xlsx');await values(true);
  console.log('PASS direct logical values, numeric range, ignored text and recalculation');
 }
 phase='Calc arithmetic';
 {
  const values=async expected=>{
   for(const [i,key] of ['B1','C1','B2','C2','B3','B4','A5','B5','C5','D5','A6','B6','C6','D6','A7','B7','C7','D7'].entries())assert.equal(await label(key).inputValue(),String(expected[i]).replace('.',','),key);
  };
  await open('arithmetic.xlsx');
  await values([5,1008,-2,160,2,16,1.34,1.33,-1.34,-1.33,10,0,-10,0,0.2,-0.2,0.1,0.15]);
  await click('Datei');await save(/OpenDocument-Tabelle/,'arithmetic.ods');
  await open('arithmetic.ods');
  await values([5,1008,-2,160,2,16,1.34,1.33,-1.34,-1.33,10,0,-10,0,0.2,-0.2,0.1,0.15]);
  await label('A1').fill('16');await label('A1').press('Tab');
  await label('E3').fill('9');await label('E3').press('Tab');
  await values([8,1009,-6,190,4,256,5.34,5.33,-5.34,-5.33,20,10,-20,-10,-2.9,2.9,0.1,0.15]);
  await click('Datei');await save(/Excel-Arbeitsmappe/,'arithmetic-copy.xlsx');
  await open('arithmetic-copy.xlsx');
  await values([8,1009,-6,190,4,256,5.34,5.33,-5.34,-5.33,20,10,-20,-10,-2.9,2.9,0.1,0.15]);
  console.log('PASS directional rounding, scientific notation and arithmetic functions in ODS and XLSX');
 }
 phase='Calc conditions';
 {
  const values=async expected=>{
   for(const [i,key] of ['C1','D1','C2','D2'].entries())assert.equal(await label(key).inputValue(),String(expected[i]),key);
  };
  await open('conditions.xlsx');
  await values([3,17,2,5]);
  await click('Datei');await save(/OpenDocument-Tabelle/,'conditions.ods');
  await open('conditions.ods');
  await values([3,17,2,5]);
  await label('B2').fill('4');await label('B2').press('Tab');
  await label('A1').fill('Wien');await label('A1').press('Tab');
  await values([0,3,3,12]);
  await click('Datei');await save(/Excel-Arbeitsmappe/,'conditions-copy.xlsx');
  await open('conditions-copy.xlsx');
  await values([0,3,3,12]);
  console.log('PASS quoted criteria, IFERROR, COUNTIF and SUMIF via ODS and XLSX');
 }
 phase='Calc empty lookup keys';
 {
  await open('tiers-gap.xlsx');
  const checkTiers=async(filled=false)=>{
   const values=[51,52,80,52,filled?20:77,51,52,77,77];
   for(const [i,value] of values.entries())assert.equal(await label('C'+(i+1)).inputValue(),String(value));
  };
  const notices=[],downloads=[];
  const notice=d=>{if(d.message().startsWith('XVERWEIS in '))notices.push(d.message());};
  const track=d=>downloads.push(d.suggestedFilename());
  page.on('dialog',notice);page.on('download',track);
  await checkTiers();
  await click('Datei');
  for(const name of [/OpenDocument-Tabelle/,/Excel-Arbeitsmappe/,/XLSX mit Originallayout/]){
   cancelGap=true;
   const warning=page.waitForEvent('dialog',d=>d.message().startsWith('XVERWEIS in '));
   await click(name);
   assert.match((await warning).message(),/Preise · C1/);
   cancelGap=false;
   await checkTiers();
  }
  assert.equal(downloads.length,0);
  await save(/OpenDocument-Tabelle/,'tiers-gap.ods');
  await open('tiers-gap.ods');await checkTiers();
  await click('Datei');await save(/Excel-Arbeitsmappe/,'tiers-copy.xlsx');
  await open('tiers-copy.xlsx');await checkTiers();
  assert.equal(notices.length,5);
  assert.equal(downloads.length,2);
  await label('A2').fill('-2');await label('A2').press('Tab');await checkTiers(true);
  await click('Datei');await save(/OpenDocument-Tabelle/,'tiers-filled.ods');
  assert.equal(notices.length,5);
  await label('A2').fill('');await label('A2').press('Tab');await checkTiers();
  page.off('dialog',notice);page.off('download',track);
  console.log('PASS blank XLOOKUP key, cancellation, recalc and numeric export without warning');
 }
 phase='Calc cross-sheet references';
 await open('linked.xlsx');
 const checkLookups=async(binary="50")=>{
  for(const [cell,value] of [['D1','50'],['E1','1'],['F1','30'],['G1','50'],['H1','50'],['I1','36'],['J1','12'],['K1','99'],['L1','30'],['M1','50'],['N1','99'],['O1','50'],['P1',binary],['Q1',binary]])assert.equal(await label(cell).inputValue(),value,cell);
 };
 await checkLookups();
 assert.equal(await label('A1').inputValue(),'15');
 await click('Büro');
 await label('A1').fill('11');await label('A1').press('Tab');
 await click('Blatt löschen');
 await page.getByText(/Bericht · A1 verweist/).waitFor();
 await click('Blatt umbenennen');
 await page.locator('#modal input').fill("Büro's Zahlen");await click('Bestätigen');
 await click('Bericht');
 assert.equal(await label('A1').inputValue(),'19');
 assert.equal(await label('B1').inputValue(),'11');
 await click('Bearbeiten');await click('Rückgängig');
 await button('Büro').waitFor();
 await click('Wiederholen');
 await button("Büro's Zahlen").waitFor();
 await click('Datei');await save(/Excel-Arbeitsmappe/,'linked-copy.xlsx');
 await open('linked-copy.xlsx');
 await checkLookups();
 assert.equal(await label('A1').inputValue(),'19');
 console.log('PASS cross-sheet references, rename, delete protection and reload');
 phase='ODS cross-sheet references';
 await click('Datei');await save(/OpenDocument-Tabelle/,'linked.ods');
 await open('linked.ods');
 await checkLookups();
 assert.equal(await label('A1').inputValue(),'19');
 assert.equal(await label('B1').inputValue(),'11');
 assert.equal(await label('C1').inputValue(),'42');
 await click("Büro's Zahlen");
 await label('A1').fill('13');await label('A1').press('Tab');
 await click('Bericht');
 assert.equal(await label('A1').inputValue(),'21');
 await click("O'Brien & Co");
 await label('B2').fill('75');await label('B2').press('Tab');
 await click('Bericht');
 assert.equal(await label('G1').inputValue(),'75');
 for(const cell of ['H1','M1','O1','P1','Q1'])assert.equal(await label(cell).inputValue(),'75',cell);
 await click('Datei');await save(/Excel-Arbeitsmappe/,'linked-via-ods.xlsx');
 await open('linked-via-ods.xlsx');
 assert.equal(await label('G1').inputValue(),'75');
 for(const cell of ['H1','M1','O1','P1','Q1'])assert.equal(await label(cell).inputValue(),'75',cell);
 console.log('PASS ODS references, edits and recalculation across sheets');
 phase='Calc long dependencies';
 {
  await open('chain.xlsx');
  const end=async expected=>assert.equal(await label('B1').inputValue(),expected);
  const change=async(value,expected)=>{
   await label('A1').fill(value);await label('A1').press('Tab');
   await label('C1').click();
   await end(expected);
  };
  await end('202');
  await change('=B1','#KREIS!');
  await click('Bearbeiten');await click('Rückgängig');await end('202');
  await click('Wiederholen');await end('#KREIS!');
  await change('5','206');
  await click('Datei');await save(/Excel-Arbeitsmappe/,'chain-copy.xlsx');
  await open('chain-copy.xlsx');await end('206');
  await change('10','211');
  await click('Datei');await save(/OpenDocument-Tabelle/,'chain.ods');
  await open('chain.ods');await end('211');
  await change('20','221');
  await click('Folge');
  assert.equal(await label('A101').inputValue(),'121');
  assert.equal(await label('A200').inputValue(),'220');
  console.log('PASS 201 linked formulas across sheets, cycle, undo, redo, XLSX and ODS');
 }
 phase='Calc duplicate and add sheets';
 await open('linked.xlsx');
 await click('Büro');
 {
  const put=async(key,value)=>{await label(key).fill(value);await label(key).press('Tab');};
  const rename=async value=>{
   await click('Blatt umbenennen');
   await page.locator('#modal input').fill(value);await click('Bestätigen');
  };
  await put('B1',"='Büro'!$A$1+History!A1");
  await put('C1','="Büro!A1"');
  await put('A2','16');await put('A3','40');
  await put('F1','Wien');await put('F2','Wien');await put('F3','Graz');
  await put('D1',`=SUMMEWENNS('Büro'!$A$1:A3;F1:F3;"Wien";A1:A3;">=15")`);
  await put('E1','=ZÄHLENWENNS(F1:F3;"Wien";A1:A3;">=15")');
  await put('H1','=MITTELWERTWENN(F1:F3;"Wien";A1:A3)');
  await put('I1',`=MITTELWERTWENNS('Büro'!$A$1:A3;F1:F3;"Wien";A1:A3;">=15")`);
  const totals=async(sum,count)=>{
   assert.equal(await label('D1').inputValue(),String(sum));
   assert.equal(await label('E1').inputValue(),String(count));
   const decimal=n=>String(n).replace('.',',');
   assert.equal(await label('H1').inputValue(),decimal(count===1?11.5:sum/2));
   assert.equal(await label('I1').inputValue(),decimal(sum/count));
  };
  await totals(16,1);
  await click('Blatt duplizieren');
  await button('Kopie 1').waitFor();
  await put('A1','15');
  await label('G1').click();
  await totals(31,2);
  assert.equal(await label('B1').inputValue(),'57');
  await rename('bÜRO');
  await page.getByText(/eindeutigen gültigen Blattnamen/).waitFor();
  await button('Kopie 1').waitFor();
  await rename('Tabelle 6');
  await click('Büro');
  assert.equal(await label('B1').inputValue(),'49');
  await click('Blatt hinzufügen');
  await button('Tabelle 7').waitFor();
  await click('Bearbeiten');await click('Rückgängig');
  assert.equal(await label('A1').inputValue(),'7');
  assert.equal(await button('Tabelle 7').count(),0);
  await click('Wiederholen');
  assert.equal(await label('A1').inputValue(),'');
  await put('A1','Start');
  await click('Datei');await save(/Excel-Arbeitsmappe/,'duplicated.xlsx');
  await open('duplicated.xlsx');
  await click('Tabelle 6');
  assert.equal(await label('B1').inputValue(),'57');
  assert.equal(await label('C1').inputValue(),'Büro!A1');
  await totals(31,2);
  await put('A1','20');
  await totals(36,2);
  await click('Datei');await save(/OpenDocument-Tabelle/,'duplicated.ods');
  await open('duplicated.ods');
  await click('Tabelle 6');
  assert.equal(await label('B1').inputValue(),'62');
  await totals(36,2);
  await click('Büro');
  await totals(16,1);
  assert.equal(await label('B1').inputValue(),'49');
  await click('Tabelle 7');
  assert.equal(await label('A1').inputValue(),'Start');
  console.log('PASS duplicated self references, duplicate names, active sheet undo, XLSX and ODS');
 }
 phase='Calc binary lookup gaps';
 await open('linked.xlsx');
 await click("O'Brien & Co");
 for(const key of ['G1','G2']){await label(key).fill('');await label(key).press('Tab');}
 await click('Bericht');
 await checkLookups('#WERT!');
 await click('Datei');await save(/Excel-Arbeitsmappe/,'lookup-gap.xlsx');
 await click(/OpenDocument-Tabelle/);
 await page.getByText(/P1.*Formel konnte nicht berechnet werden/).waitFor();
 await open('lookup-gap.xlsx');
 await checkLookups('#WERT!');
 await click("O'Brien & Co");
 for(const [key,value] of [['G1','5'],['G2','3']]){await label(key).fill(value);await label(key).press('Tab');}
 await click('Bericht');
 await checkLookups();
 console.log('PASS binary lookup gaps, ODS protection, XLSX reload and repair');
 phase='Calc ODS repeated endpoints';
 {
  await open('repeated-scope.ods');
  const sums=async value=>{
   for(const key of ['A1','A2'])assert.equal(await label(key).inputValue(),value);
  };
  await sums('8');
  await click("O'Brien & Co");
  await label('A2').click();await label('A1').click({modifiers:['Shift']});
  await click('Bearbeiten');await click('Bereich ausschneiden');
  await label('B3').click();await click('Hierher verschieben');await click('Bestätigen');
  assert.equal(await label('B4').inputValue(),'5');
  await click('Rückgängig');
  assert.equal(await label('A2').inputValue(),'5');
  assert.equal(await label('B4').inputValue(),'');
  await click('Wiederholen');
  assert.equal(await label('A1').inputValue(),'');
  await label('B4').fill('7');await label('B4').press('Tab');
  await click('Bilanz');await sums('10');
  await click('Datei');await save(/Excel-Arbeitsmappe/,'scope-move.xlsx');
  await save(/OpenDocument-Tabelle/,'scope-move.ods');
  for(const name of ['scope-move.xlsx','scope-move.ods']){
   await open(name);await sums('10');
   await click("O'Brien & Co");
   assert.equal(await label('B3').inputValue(),'3');
   assert.equal(await label('B4').inputValue(),'7');
  }
  console.log('PASS ODS repeated sheet endpoints, move, undo, redo, recalculate and reload');
 }
 phase='Calc ranges with repeated sheet names';
 {
  await open('scoped.xlsx');
  const check=async total=>{
   await page.waitForFunction(n=>document.querySelector('.sheet textarea[aria-label="A1"]')?.value===n,total);
   assert.equal(await label('A2').inputValue(),'23');
  };
  await check('8');
  await label('A3').fill("=SUMME('O''Brien & Co'! A1 : 'O''Brien & Co'! A2)");
  await label('A3').press('Tab');
  assert.equal(await label('A3').inputValue(),'8');
  await click('Datei');await save(/OpenDocument-Tabelle/,'scoped.ods');
  await click("O'Brien & Co");await label('A2').click();
  await click('Bearbeiten');await click('Zeile einfügen');
  await label('A2').fill('7');await label('A2').press('Tab');
  await label('A1').click();await click('Spalte einfügen');
  await click('Bilanz');await check('15');
  assert.equal(await label('A3').inputValue(),'15');
  await click('Datei');await save(/Excel-Arbeitsmappe/,'scoped-shift.xlsx');
  await save(/OpenDocument-Tabelle/,'scoped-shift.ods');
  for(const name of ['scoped-shift.xlsx','scoped-shift.ods']){
   await open(name);await check('15');
   assert.equal(await label('A3').inputValue(),'15');
  }
  await click("O'Brien & Co");await label('B2').click();
  await click('Bearbeiten');await click('Zeile löschen');await click('Bestätigen');
  await label('A1').click();await click('Spalte löschen');await click('Bestätigen');
  await click('Bilanz');await check('8');
  assert.equal(await label('A3').inputValue(),'8');
  await click('Datei');await save(/Excel-Arbeitsmappe/,'scoped-back.xlsx');
  console.log('PASS Calc repeated sheet qualifiers, spaced ranges, edits, XLSX and ODS');
 }
 phase='Calc structural edits';
 await open('linked.xlsx');
 await click("O'Brien & Co");
 await label('A2').click();
 await click('Bearbeiten');await click('Zeile einfügen');
 assert.equal(await label('A2').inputValue(),'');
 assert.equal(await label('A3').inputValue(),'5');
 await click('Spalte einfügen');
 assert.equal(await label('B3').inputValue(),'5');
 await click('Rückgängig');assert.equal(await label('A3').inputValue(),'5');
 await click('Wiederholen');assert.equal(await label('B3').inputValue(),'5');
 await click('Bericht');
 assert.equal(await label('A1').inputValue(),'15');
 await checkLookups();
 await click('Datei');await save(/Excel-Arbeitsmappe/,'shifted.xlsx');
 await save(/OpenDocument-Tabelle/,'shifted.ods');
 await open('shifted.ods');
 assert.equal(await label('A1').inputValue(),'15');
 await checkLookups();
 await click("O'Brien & Co");
 await label('A2').click();await click('Bearbeiten');
 await click('Spalte löschen');await click('Bestätigen');
 assert.equal(await label('A3').inputValue(),'5');
 await label('A2').click();await click('Zeile löschen');await click('Bestätigen');
 assert.equal(await label('A2').inputValue(),'5');
 await click('Büro');await label('A1').click();
 await click('Zeile löschen');await click('Bestätigen');
 await page.getByText(/Bericht · A1 verweist auf den zu löschenden Bereich/).waitFor();
 assert.equal(await label('A1').inputValue(),'7');
 await click('Bericht');
 await checkLookups();
 await click('Datei');await save(/Excel-Arbeitsmappe/,'shifted-back.xlsx');
 console.log('PASS Calc row and column edits, history, linked formulas, XLSX and ODS');
 phase='Calc composition';
 {
  await start('Calc');
  const status=page.locator('#save-state');
  const saved=status.filter({hasText:'Lokal gespeichert'});
  await label('B3').click();
  await label('B3').fill('=1+2');
  await saved.waitFor();
  for(const name of ['B3','Formelleiste']){
   const field=label(name);
   const preview=()=>field.evaluate(el=>{
    el.dispatchEvent(new CompositionEvent('compositionstart',{bubbles:true}));
    el.value='仮';
    el.dispatchEvent(new InputEvent('input',{bubbles:true,isComposing:true,data:'仮'}));
    el.dispatchEvent(new InputEvent('input',{bubbles:true,data:'仮'}));
   });
   await field.focus();await preview();
   assert.equal(await status.innerText(),'Zeicheneingabe noch nicht bestätigt');
   await field.blur();await saved.waitFor();
   await label('B3').focus();
   assert.equal(await label('B3').inputValue(),'=1+2');
   assert.equal(await label('Formelleiste').inputValue(),'=1+2');
   await field.focus();await preview();
   await field.evaluate(el=>{
    el.value='=1+2';
    el.dispatchEvent(new CompositionEvent('compositionend',{bubbles:true,data:''}));
   });
   await saved.waitFor();
  }
  await label('Formelleiste').evaluate(el=>{
   el.dispatchEvent(new CompositionEvent('compositionstart',{bubbles:true}));
   el.value='雪';
   el.dispatchEvent(new CompositionEvent('compositionend',{bubbles:true,data:'雪'}));
  });
  await saved.waitFor();await page.reload();await page.locator('.file-open').first().click();
  assert.equal(await label('B3').inputValue(),'雪');
  console.log('PASS Calc composition, interrupted blur, formula preservation and confirmed reload');
 }
 phase='Calc live save';
 await start('Calc');
 const calcSaved=()=>page.locator('#save-state').filter({hasText:'Lokal gespeichert'}).waitFor();
 const reopenCalc=async()=>{
  await page.reload();
  await page.locator('.file-open').first().click();
  await label('B3').waitFor();
 };
 await label('B3').focus();
 await page.keyboard.type('Entwurf ');
 await page.keyboard.insertText('Ö');
 await calcSaved();
 assert.equal(await page.evaluate(()=>document.activeElement.getAttribute('aria-label')),'B3');
 await reopenCalc();
 assert.equal(await label('B3').inputValue(),'Entwurf Ö');
 await label('A1').click();
 await label('Formelleiste').fill('=1+2');
 await calcSaved();
 assert.equal(await page.evaluate(()=>document.activeElement.getAttribute('aria-label')),'Formelleiste');
 await reopenCalc();
 assert.equal(await label('A1').inputValue(),'3');
 await label('A1').click();
 assert.equal(await label('Formelleiste').inputValue(),'=1+2');
 await label('Formelleiste').press('End');
 await page.keyboard.type('+30');
 await click('Bearbeiten');
 assert.equal(await label('A1').inputValue(),'33');
 await click('Rückgängig');
 assert.equal(await label('A1').inputValue(),'3');
 await click('Wiederholen');
 assert.equal(await label('A1').inputValue(),'33');
 console.log('PASS Calc live save, grid and formula reload without blur and one history step');
 phase='Calc borders';
 {
  const edges=key=>label(key).evaluate(field=>[field,field.nextElementSibling].map(el=>
   ['Left','Right','Top','Bottom'].reduce((mask,side,i)=>
    mask|(el.style['border'+side+'Style']==='solid'?1<<i:0),0)));
  const check=async()=>{
   for(let mask=1;mask<=15;mask++)assert.deepEqual(await edges('A'+mask),[mask,mask],'A'+mask);
  };
  await open('borders.xlsx');await check();
  await label('A15').click();await click('Format');await click('Zellgestaltung');
  await label('Rahmen').selectOption('top bottom');
  await click('Gestaltung übernehmen');
  assert.deepEqual(await edges('A15'),[12,12]);
  await click('Zellgestaltung');await label('Rahmen').selectOption('');
  await click('Gestaltung übernehmen');
  assert.deepEqual(await edges('A15'),[0,0]);
  await click('Bearbeiten');await click('Rückgängig');
  assert.deepEqual(await edges('A15'),[12,12]);
  await click('Rückgängig');await check();
  await click('Datei');await save(/OpenDocument-Tabelle/,'borders.ods');
  await open('borders.ods');await check();
  await click('Datei');await save(/Excel-Arbeitsmappe/,'borders-copy.xlsx');
  await open('borders-copy.xlsx');await check();
  console.log('PASS 15 Calc border combinations in grid, print, history, ODS and XLSX');
 }
 phase='Calc text formatting';
 await start('Calc');
 await label('A1').fill('Titel');
 await label('B1').fill('=1+2');
 await label('A1').click({modifiers:['Shift']});
 await click('Format');await click('Zellgestaltung');
 await label('Fett').selectOption('bold');
 await label('Kursiv').selectOption('italic');
 await label('Unterstrichen').selectOption('underline');
 await label('Schriftgröße').selectOption('16pt');
 await label('Schriftart').selectOption('Georgia');
 await label('Schriftfarbe').selectOption('#164e85');
 await label('Zellhintergrund').selectOption('#fef3c7');
 await label('Textumbruch').selectOption('pre-wrap');
 await label('Rahmen').selectOption('1px solid #475569');
 await label('Ausrichtung').selectOption('center');
 await click('Gestaltung übernehmen');
 const fontState=address=>label(address).evaluate(el=>[el.style.fontWeight,el.style.fontStyle,el.style.textDecoration,
  el.style.fontSize,el.style.fontFamily,el.style.textAlign,el.nextElementSibling.style.fontWeight,
  el.style.color,el.style.backgroundColor,el.style.borderTopStyle,el.nextElementSibling.style.borderLeftStyle,el.wrap]);
 const style=['bold','italic','underline','16pt','Georgia','center','bold','rgb(22, 78, 133)','rgb(254, 243, 199)','solid','solid','soft'];
 assert.deepEqual(await fontState('A1'),style);
 assert.deepEqual(await fontState('B1'),style);
 assert.equal(await label('B1').inputValue(),'3');
 await click('Bearbeiten');await click('Rückgängig');
 assert.equal((await fontState('A1'))[0],'');
 await click('Wiederholen');
 await calcSaved();await reopenCalc();
 assert.deepEqual(await fontState('B1'),style);
 await label('B1').click();await label('C1').click({modifiers:['Shift']});
 await click('Format');await click('Zellgestaltung');
 assert.equal(await label('Fett').inputValue(),'mixed');
 await label('Ausrichtung').selectOption('right');
 await click('Gestaltung übernehmen');
 assert.equal((await fontState('B1'))[0],'bold');
 assert.equal((await fontState('C1'))[0],'');
 assert.equal((await fontState('C1'))[5],'right');
 await click('Zellgestaltung');await click('Gestaltung zurücksetzen');await click('Gestaltung übernehmen');
 assert.equal((await fontState('B1'))[0],'');
 assert.equal((await fontState('C1'))[5],'');
 assert.deepEqual(await fontState('A1'),style);
 assert.equal(await label('B1').inputValue(),'3');
 await click('Datei');
 const warning=page.waitForEvent('dialog',d=>d.message().startsWith('Diese Datenkopie enthält keine Schriftformatierung'));
 await click('Aktives Blatt (.csv)');await warning;
 console.log('PASS Calc CSV formatting warning');
 await click('Format');await click('Bearbeiten');await click('Rückgängig');
 await label('B1').click();await click('Format');
 await label('Zahlenformat').focus();await label('Zahlenformat').selectOption('percent');
 await click('Datei');await save(/OpenDocument-Tabelle/,'typography.ods');
 await save(/Excel-Arbeitsmappe/,'typography.xlsx');
 for(const path of ['typography.ods','typography.xlsx']){
  await open(path);
  assert.deepEqual(await fontState('A1'),style);
  assert.deepEqual(await fontState('B1'),style.map((v,i)=>i===5?'right':v));
  assert.equal((await fontState('C1'))[5],'right');
  assert.match(await label('B1').inputValue(),/300,00\s*%/);
  await label('B1').click();
  assert.equal(await label('Formelleiste').inputValue(),'=1+2');
  console.log('PASS text, empty style and formula with both font and percent format',path);
 }
 await click('Start');await click('Blatt hinzufügen');
 await label('F9').click();await click('Format');await click('Zellgestaltung');
 await label('Ausrichtung').selectOption('left');await click('Gestaltung übernehmen');
 await click('Datei');await save(/Excel-Arbeitsmappe/,'typography-extra.xlsx');
 await open('typography-extra.xlsx');
 assert.deepEqual(await fontState('A1'),style);
 await page.locator('.calc-stage button').last().click();
 assert.equal((await fontState('F9'))[5],'left');
 assert.equal(await label('F9').inputValue(),'');
 const wrapped='Langer Inhalt mit genügend Wörtern für mehrere Zeilen';
 await label('F9').fill(wrapped);
 await click('Format');await click('Zellgestaltung');
 await label('Textumbruch').selectOption('pre-wrap');await click('Gestaltung übernehmen');
 phase='Calc wrap';
 const dimensions=await label('F9').evaluate(async el=>{
  await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)));
  return {height:el.offsetHeight,css:el.style.height,content:el.scrollHeight,width:el.clientWidth,
   focus:el===document.activeElement,wrap:el.wrap,whiteSpace:getComputedStyle(el).whiteSpace,length:el.value.length};
 });
 assert.ok(dimensions.height>48,JSON.stringify(dimensions));
 assert.equal(await label('F9').inputValue(),wrapped);
 assert.equal(await label('F9').evaluate(el=>el.scrollWidth<=el.clientWidth+1),true);
 await click('Zellgestaltung');await label('Textumbruch').selectOption('');await click('Gestaltung übernehmen');
 assert.equal(await label('F9').evaluate(el=>el.wrap),'off');
 assert.equal(await label('F9').inputValue(),wrapped);
 console.log('PASS Calc native typography, print styles, range, history, reopen and mixed reset');
 phase='Calc charts';
 {
  await start('Calc');
  for(const [address,value] of Object.entries({A1:'Nord & Ost',B1:'-5',A2:'<Bild>',B2:'0',A3:'Süd',B3:'=B1*(-2)'}))
   await label(address).fill(value);
  await label('A1').click({modifiers:['Shift']});
  await click('Bearbeiten');await click('Diagramm aus Auswahl');
  const chart=page.locator('.chart-dialog svg');
  assert.equal(await chart.locator('rect').count(),4);
  assert.equal(await chart.locator('rect').nth(1).getAttribute('fill'),'#9b3240');
  await save('Diagramm als SVG','chart-bars.svg');
  await label('Diagrammtyp').selectOption('line');
  assert.equal(await chart.locator('circle').count(),3);
  assert.match(await chart.locator('desc').textContent(),/Nord & Ost -5, <Bild> 0, Süd 10/);
  await save('Diagramm als SVG','chart-line.svg');
  await click('Dialog schließen');
  await label('B3').click();
  assert.equal(await label('Formelleiste').inputValue(),'=B1*(-2)');
  console.log('PASS Calc charts with negative, zero and positive formula results');
 }
 phase='Calc selected table';
 {
  await start('Calc');
  for(const [key,value] of Object.entries({A1:'Nicht exportieren',C2:'Ort & Land',D2:'Gäste',C3:'<Wien>',D3:'-5',C4:'Graz',D4:'=D3*(-2)'}))
   await label(key).fill(value);
  await label('C2').click({modifiers:['Shift']});
  await click('Bearbeiten');
  await save('Auswahl als Excel-Tabelle','selection.xlsx');
  await label('D4').click();
  assert.equal(await label('Formelleiste').inputValue(),'=D3*(-2)');
  console.log('PASS selected table with computed values and unchanged source');
 }
 phase='Calc full grid';
 await home();
 const fullGrid=Array.from({length:200},(_,i)=>Array.from({length:26},(_,j)=>String(i*26+j)).join(';')).join('\n');
 const fullPicker=page.waitForEvent('filechooser');
 await click(/Öffnen/);
 const startedGrid=Date.now();
 await (await fullPicker).setFiles({name:'Raster.csv',mimeType:'text/csv',buffer:Buffer.from(fullGrid)});
 assert.equal(await label('Z200').inputValue(),'5199');
 const shownGrid=Date.now();
 await label('A1').fill('=Z200+1');await label('A1').press('Tab');
 await label('B1').fill('=A1*2');await label('B1').press('Tab');
 await label('Z200').fill('12');
 await page.waitForFunction(()=>document.querySelector('.sheet textarea[aria-label="B1"]').value==='26');
 assert.equal(await page.evaluate(()=>document.activeElement.getAttribute('aria-label')),'Z200');
 await calcSaved();
 await reopenCalc();
 assert.equal(await label('B1').inputValue(),'26');
 assert.equal(await label('Y200').inputValue(),'5198');
 assert.equal(await label('Z200').inputValue(),'12');
 console.log('PASS 5200 Calc cells, linked formulas, reload, initial display in',shownGrid-startedGrid,'ms');
 phase='Calc selection and values';
 await open('structured.csv');
 await label('C2').click();
 await label('C2').fill('x');
 await label('C2').fill('=1+2');
 await label('C2').press('Tab');
 assert.equal(await label('C2').inputValue(),'=1+2');
 await calcSaved();
 await reopenCalc();
 assert.equal(await label('C2').inputValue(),'=1+2');
 await label('D2').click();
 await label('B2').click({modifiers:['Shift']});
 assert.equal(await page.locator('.sheet textarea.range-cell').count(),3);
 if(engine==='chromium'){
  await page.context().grantPermissions(['clipboard-write','clipboard-read'],{origin:new URL(page.url()).origin});
  await page.keyboard.press('Control+c');
  assert.equal(await page.evaluate(()=>navigator.clipboard.readText()),"00123\t'=1+2\t7");
  await page.keyboard.press('Control+x');
  assert.equal(await label('B2').inputValue(),'00123');
 }
 await click('Bearbeiten');await click('Bereich kopieren');
 await click('Start');await click('Blatt hinzufügen');
 await label('C3').click();
 await click('Bearbeiten');await click('Werte einfügen');
 assert.equal(await label('C3').inputValue(),'00123');
 assert.equal(await label('D3').inputValue(),'=1+2');
 assert.equal(await label('E3').inputValue(),'7');
 await click('Rückgängig');
 assert.equal(await label('D3').inputValue(),'');
 await click('Wiederholen');
 await label('F3').fill('=E3*2');await label('F3').press('Tab');
 await click('Bereich markieren');
 await page.locator('#modal input').fill('F3:E3');await click('Bestätigen');
 assert.equal(await page.locator('.sheet textarea.range-cell').count(),2);
 await click('Format');await click('Format auf Bereich');
 assert.equal(await page.locator('#modal input').inputValue(),'E3:F3');
 await click('Abbrechen');
 await click('Bearbeiten');await click('Bereich kopieren');
 await label('A1').click();await click('Werte einfügen');
 assert.equal(await label('B1').inputValue(),'14');
 await label('B1').click();
 assert.equal(await label('Formelleiste').inputValue(),'14');
 await click('Bereich markieren');
 await page.locator('#modal input').fill('Y199:Z200');await click('Bestätigen');
 assert.equal(await page.locator('.sheet textarea.range-cell').count(),4);
 await page.keyboard.press('Escape');
 assert.equal(await page.locator('.sheet textarea.range-cell').count(),0);
 console.log('PASS range selection, cross-sheet values, literal text and undo');
 phase='Calc copy formulas';
 {
  await open('input.xlsx');
  const enter=async (key,value)=>{
   await label(key).fill(value);await label(key).press('Tab');
  };
  await enter('A2','7');await enter('B2','11');
  await enter('C3','13');await enter('D3','17');
  await enter('D2','=$A$1+B$1+$A2+B2');
  await enter('E2','=SUMME(Mengen!A1:B1)');
  assert.equal(await label('D2').inputValue(),'26');
  assert.equal(await label('E2').inputValue(),'8');
  await label('E2').click();await label('D2').click({modifiers:['Shift']});
  await click('Bearbeiten');await click('Bereich kopieren');
  await click('Büro');
  await label('A1').click();await click('Bearbeiten');await click('Mit Formeln einfügen');
  await page.getByText(/Kopierter Bezug .* außerhalb/).last().waitFor();
  assert.equal(await label('A1').inputValue(),'Graz');
  await enter('A1','2');await enter('D1','4');await enter('A4','8');await enter('D4','16');
  await enter('G4','alt');
  await label('F4').click();await click('Mit Formeln einfügen');await click('Abbrechen');
  assert.equal(await label('F4').inputValue(),'');
  assert.equal(await label('G4').inputValue(),'alt');
  await click('Mit Formeln einfügen');await click('Bestätigen');
  await label('H4').click();
  assert.equal(await label('F4').inputValue(),'30');
  assert.equal(await label('G4').inputValue(),'30');
  await click('Rückgängig');
  assert.equal(await label('G4').inputValue(),'alt');
  assert.equal(await label('F4').inputValue(),'');
  await click('Wiederholen');
  await enter('D4','20');
  assert.equal(await label('F4').inputValue(),'34');
  await click('Mengen');
  await enter('D3','21');
  assert.equal(await label('D2').inputValue(),'26');
  assert.equal(await label('E2').inputValue(),'8');
  await click('Datei');await save(/Excel-Arbeitsmappe/,'formula-copy.xlsx');
  await save(/OpenDocument-Tabelle/,'formula-copy.ods');
  for(const path of ['formula-copy.xlsx','formula-copy.ods']){
   await open(path);await click('Büro');
   assert.equal(await label('F4').inputValue(),'34');
   assert.equal(await label('G4').inputValue(),'34');
   await label('F4').click();
   assert.equal(await label('Formelleiste').inputValue(),'=$A$1+D$1+$A4+D4');
   await label('G4').click();
   assert.equal(await label('Formelleiste').inputValue(),"=SUMME('Mengen'!C3:D3)");
  }
  console.log('PASS cross-sheet formula paste, bounds, mixed references, undo, XLSX and ODS');
  await open('structured.csv');
  await enter('E2','=D2*2');
  await label('E2').click();await label('B2').click({modifiers:['Shift']});
  if(engine==='chromium'){
   await page.context().grantPermissions(['clipboard-write','clipboard-read'],{origin:new URL(page.url()).origin});
   await page.keyboard.press('Control+c');
   assert.equal(await page.evaluate(()=>navigator.clipboard.readText()),"00123\t'=1+2\t7\t14");
   await click('Bearbeiten');
  }else{
   await click('Bearbeiten');await click('Bereich kopieren');
  }
  await label('C2').click();await click('Mit Formeln einfügen');await click('Bestätigen');
  await label('G2').click();
  for(const [cell,value] of [['C2','00123'],['D2','=1+2'],['E2','7'],['F2','14']])
   assert.equal(await label(cell).inputValue(),value,cell);
  await label('F2').click();
  assert.equal(await label('Formelleiste').inputValue(),'=E2*2');
  await click('Rückgängig');
  assert.equal(await label('F2').inputValue(),'');
  assert.equal(await label('C2').inputValue(),'=1+2');
  console.log('PASS overlapping formula copy preserves imported literal text and calculated clipboard');
 }
 phase='Calc cut and move';
 await open('input.xlsx');
 await click('Büro');
 await label('B1').fill('=Mengen!C1*2');await label('B1').press('Tab');
 assert.equal(await label('B1').inputValue(),'16');
 await click('Mengen');
 await label('C1').click();
 await label('A1').click({modifiers:['Shift']});
 await click('Bearbeiten');await click('Bereich ausschneiden');
 await page.keyboard.press('Escape');
 await label('B3').click();await click('Hierher verschieben');
 await page.getByText('Zuerst einen Bereich ausschneiden.',{exact:true}).last().waitFor();
 await label('B1').click();await label('A1').click({modifiers:['Shift']});
 await click('Bereich ausschneiden');
 await label('C1').click();await click('Hierher verschieben');
 await page.getByText(/Zielzelle C1 enthält bereits/).last().waitFor();
 await label('C1').click();await label('A1').click({modifiers:['Shift']});await click('Bereich ausschneiden');
 await label('B3').click();await click('Hierher verschieben');
 await click('Abbrechen');
 assert.equal(await label('C1').inputValue(),'8');
 assert.equal(await label('D3').inputValue(),'');
 if(engine==='chromium'){
  await page.context().grantPermissions(['clipboard-write','clipboard-read'],{origin:new URL(page.url()).origin});
  await label('C1').click();await label('A1').click({modifiers:['Shift']});
  await page.keyboard.press('Control+x');
  assert.equal(await label('C1').inputValue(),'8');
  await label('B3').click();
  await page.keyboard.press('Control+v');
 }else await click('Hierher verschieben');
 await click('Bestätigen');
 await label('F2').click();
 assert.equal(await label('A1').inputValue(),'');
 assert.equal(await label('B3').inputValue(),'3,00');
 assert.equal(await label('D3').inputValue(),'8');
 await click('Rückgängig');
 assert.equal(await label('C1').inputValue(),'8');
 assert.equal(await label('D3').inputValue(),'');
 await click('Wiederholen');
 assert.equal(await label('D3').inputValue(),'8');
 await label('C3').fill('7');await label('C3').press('Tab');
 await click('Büro');
 assert.equal(await label('B1').inputValue(),'20');
 await click('Mengen');
 await click('Datei');await save(/Excel-Arbeitsmappe/,'moved.xlsx');
 await save(/OpenDocument-Tabelle/,'moved.ods');
 for(const path of ['moved.xlsx','moved.ods']){
  await open(path);
  assert.equal(await label('B3').inputValue(),'3,00');
  assert.equal(await label('D3').inputValue(),'10');
  await click('Büro');
  assert.equal(await label('B1').inputValue(),'20');
 }
 console.log('PASS cut, cancellation, move, undo, dependent formula and XLSX/ODS reload');
 phase='Calc cross-sheet cut and move';
 {
  await open('input.xlsx');
  const put=async(key,value)=>{await label(key).fill(value);await label(key).press('Tab');};
  await put('A2','7');
  await put('D1','=C1+$A$2');
  await put('B2','=D1*2');
  await click('Büro');
  await put('B1','=Mengen!D1*3');
  await click('Mengen');
  await label('A1').click();await label('D1').click({modifiers:['Shift']});
  await click('Bearbeiten');await click('Bereich ausschneiden');
  await click('Büro');
  await label('A1').click();await click('Hierher verschieben');
  await page.getByText(/Zielzelle A1 enthält bereits/).last().waitFor();
  await label('B3').click();await click('Hierher verschieben');
  await page.getByText(/„Mengen“ · A1:D1 nach „Büro“ · B3:E3 verschieben/).last().waitFor();
  await click('Abbrechen');
  assert.equal(await label('E3').inputValue(),'');
  if(engine==='chromium'){
   await click('Mengen');
   await label('A1').click();await label('D1').click({modifiers:['Shift']});
   await page.keyboard.press('Control+x');
   await click('Büro');await label('B3').click();
   await page.keyboard.press('Control+v');
  }else await click('Hierher verschieben');
  await click('Bestätigen');
  await label('A4').click();
  assert.equal(await label('B3').inputValue(),'3,00');
  assert.equal(await label('E3').inputValue(),'15');
  assert.equal(await label('A1').inputValue(),'Graz');
  assert.equal(await label('B1').inputValue(),'45');
  await click('Rückgängig');
  assert.equal(await label('A1').inputValue(),'Graz');
  assert.equal(await label('E3').inputValue(),'');
  await click('Mengen');
  assert.equal(await label('D1').inputValue(),'15');
  await click('Wiederholen');
  assert.equal(await label('E3').inputValue(),'15');
  await click('Mengen');
  assert.equal(await label('D1').inputValue(),'');
  assert.equal(await label('B2').inputValue(),'30');
  await put('A2','9');
  await label('B2').click();
  assert.equal(await label('B2').inputValue(),"='Büro'!E3*2");
  await label('A4').click();
  assert.equal(await label('B2').inputValue(),'34');
  await click('Büro');
  assert.equal(await label('E3').inputValue(),'17');
  assert.equal(await label('B1').inputValue(),'51');
  await click('Datei');await save(/Excel-Arbeitsmappe/,'cross-move.xlsx');
  await save(/OpenDocument-Tabelle/,'cross-move.ods');
  for(const path of ['cross-move.xlsx','cross-move.ods']){
   await open(path);
   assert.equal(await label('A1').inputValue(),'');
   assert.equal(await label('B2').inputValue(),'34');
   await click('Büro');
   assert.equal(await label('B3').inputValue(),'3,00');
   assert.equal(await label('B1').inputValue(),'51');
   await put('C3','6');
   assert.equal(await label('E3').inputValue(),'18');
   await click('Mengen');
   assert.equal(await label('B2').inputValue(),'36');
  }
  console.log('PASS cross-sheet move, occupied target, cancel, undo, redo, XLSX and ODS recalculation');
 }
 phase='Calc text replacement';
 await start('Calc');
 for(const [key,value] of [['A1','Öl'],['B1','Öl und Öl'],['C1','öl'],['D1','7'],['E1','=D1+7']]){
  await label(key).fill(value);await label(key).press('Tab');
 }
 await click('Bearbeiten');
 async function previewReplace(term,value){
  await click('Text ersetzen');
  await label('Suchtext').fill(term);await label('Ersetzen durch').fill(value);
  await click('Treffer prüfen');
 }
 await previewReplace('7','9');
 await page.getByText('Keine Änderung für diesen Suchtext.').waitFor();
 await click('Abbrechen');
 await previewReplace('Öl','alt');
 await page.getByText('Betroffene Zellen (2) · A1, B1').waitFor();
 await label('Ersetzen durch').fill('=1+2');
 assert.equal(await button('Alle ersetzen').count(),0);
 await click('Treffer prüfen');await click('Alle ersetzen');
 assert.equal(await label('A1').inputValue(),'=1+2');
 assert.equal(await label('B1').inputValue(),'=1+2 und =1+2');
 assert.equal(await label('C1').inputValue(),'öl');
 assert.equal(await label('E1').inputValue(),'14');
 await click('Rückgängig');
 assert.equal(await label('A1').inputValue(),'Öl');
 assert.equal(await label('B1').inputValue(),'Öl und Öl');
 await click('Wiederholen');await calcSaved();await reopenCalc();
 assert.equal(await label('A1').inputValue(),'=1+2');
 assert.equal(await label('E1').inputValue(),'14');
 await click('Datei');await save(/Excel-Arbeitsmappe/,'replaced.xlsx');
 await save(/OpenDocument-Tabelle/,'replaced.ods');
 console.log('PASS Calc replacement preview, numbers and formulas skipped, literal result, grouped history and reload');
 phase='Calc workbook replacement';
 await open('shared-unicode.xlsx');
 for(const key of ['A1','B1'])assert.equal(await label(key).inputValue(),'Zeichen 💻');
 assert.equal(await label('C1').inputValue(),'&#x1F4BB;');
 await open('search-book.xlsx');
 await click('Bearbeiten');
 await previewReplace('A','X');
 const scope=page.getByRole('combobox',{name:'Suchbereich',exact:true});
 assert.equal(await scope.inputValue(),'active');
 await page.getByText('Betroffene Zellen (1) · A1',{exact:true}).waitFor();
 await scope.selectOption('all');
 assert.equal(await button('Alle ersetzen').count(),0);
 await click('Treffer prüfen');
 await page.getByText(/Blatt „Graz“ .*A1 nur einen Teil eines Zeichens/).waitFor();
 assert.equal(await button('Alle ersetzen').count(),0);
 await label('Suchtext').fill('👩‍💻');await label('Ersetzen durch').fill('=1+2');
 await click('Treffer prüfen');
 await page.getByText('Betroffene Zellen (2) · „Wien“!B1, „Graz“!B1').waitFor();
 await click('Alle ersetzen');
 assert.equal(await label('A1').inputValue(),'A');
 assert.equal(await label('B1').inputValue(),'=1+2');
 await click('Graz');
 assert.equal(await label('A1').inputValue(),'A\u0308');
 assert.equal(await label('B1').inputValue(),'=1+2 und =1+2');
 await click('Bearbeiten');await click('Rückgängig');
 assert.equal(await label('B1').inputValue(),'👩‍💻');
 await click('Graz');
 assert.equal(await label('B1').inputValue(),'👩‍💻 und 👩‍💻');
 await click('Bearbeiten');await click('Wiederholen');
 await calcSaved();await reopenCalc();
 await click('Graz');
 assert.equal(await label('B1').inputValue(),'=1+2 und =1+2');
 assert.equal(await label('D1').inputValue(),'15');
 await click('Datei');await save(/Excel-Arbeitsmappe/,'search-result.xlsx');
 await save(/OpenDocument-Tabelle/,'search-result.ods');
 console.log('PASS Calc workbook replacement preview, grapheme guard, single undo, redo and reload');
 phase='Calc TSV paste';
 await start('Calc');
 if(engine==='chromium')await page.context().grantPermissions(['clipboard-write'],{origin:new URL(page.url()).origin});
 async function pasteGrid(address,text){
  await label(address).focus();
  if(engine==='chromium'){
   await page.evaluate(value=>navigator.clipboard.writeText(value),text);
   await page.keyboard.press('Control+v');
   return;
  }
  await label(address).evaluate((target,value)=>{
   const event=new Event('paste',{bubbles:true,cancelable:true});
   Object.defineProperty(event,'clipboardData',{value:{getData:type=>type==='text/plain'?value:''}});
   if(target.dispatchEvent(event))throw Error('Missing paste handler');
  },text);
 }
 await pasteGrid('B2','00123\t=1+2\r\n"Zeile 1\nZeile 2"\t7\r\n');
 assert.equal(await label('C2').inputValue(),'=1+2');
 assert.equal(await label('B3').inputValue(),'Zeile 1\nZeile 2');
 await pasteGrid('B2','4\t\n5\t6');
 await click('Abbrechen');
 assert.equal(await label('B2').inputValue(),'00123');
 await pasteGrid('B2','4\t\n5\t6');
 await click('Bestätigen');
 assert.equal(await label('C2').inputValue(),'');
 assert.equal(await label('C3').inputValue(),'6');
 await click('Bearbeiten');await click('Rückgängig');
 assert.equal(await label('B2').inputValue(),'00123');
 assert.equal(await label('C2').inputValue(),'=1+2');
 assert.equal(await label('C3').inputValue(),'7');
 await click('Wiederholen');
 assert.equal(await label('B2').inputValue(),'4');
 assert.equal(await label('B3').inputValue(),'5');
 await pasteGrid('Z2','links\trechts');
 await page.getByText('Der eingefügte Bereich reicht über Z200 hinaus.',{exact:true}).first().waitFor();
 assert.equal(await label('Z2').inputValue(),'');
 console.log('PASS Calc TSV paste, overwrite, cancel, undo and redo');
 phase='Multiline Calc';
 await open('multiline.csv');
 await label('A2').click();
 assert.equal(await label('Formelleiste').inputValue(),'Zeile 1\nZeile 2');
 await label('A2').press('Tab');
 assert.equal(await label('A2').inputValue(),'Zeile 1\nZeile 2');
 async function twoLines(field,first,last){
  await field.fill(first);
  await field.press('Alt+Enter');
  await page.keyboard.insertText(last);
  await field.press('Enter');
 }
 await twoLines(label('B2'),'Neu','Text');
 await label('C2').click();
 await twoLines(label('Formelleiste'),'Formel','Leiste');
 await click('Datei');await save(/Excel-Arbeitsmappe/,'multiline.xlsx');
 await save(/OpenDocument-Tabelle/,'multiline.ods');
 for(const path of ['multiline.xlsx','multiline.ods']){
  await open(path);
  assert.equal(await label('A2').inputValue(),'Zeile 1\nZeile 2');
  assert.equal(await label('B2').inputValue(),'Neu\nText');
  assert.equal(await label('C2').inputValue(),'Formel\nLeiste');
 }
 console.log('PASS multiline Calc focus, input and XLSX/ODS roundtrip');
 phase='CSV and TSV import';
 await open('structured.csv');
 assert.equal(await label('A1').inputValue(),'Artikel; Bezeichnung');
 assert.equal(await label('B2').inputValue(),'00123');
 assert.equal(await label('C2').inputValue(),'=1+2');
 await click('Datei');await save(/Excel-Arbeitsmappe/,'structured-copy.xlsx');
 await save('Aktives Blatt (.csv)','structured-copy.csv');
 await open('quoted.csv');
 assert.equal(await label('A2').inputValue(),'Öl');
 assert.equal(await label('B2').inputValue(),'3;EUR');
 await open('structured.tsv');
 assert.equal(await label('A2').inputValue(),'Graz; Wien');
 assert.equal(await label('B2').inputValue(),'3,5');
 console.log('PASS CSV and TSV types, literal text and export');
 phase='PPTX transition';
 {
  const effect=label('Folienübergang'),slide=label('Folie');
  await open('effects.pptx');
  assert.equal(await effect.inputValue(),'none');
  await effect.selectOption('push-r');
  await slide.selectOption({index:1});
  assert.equal(await effect.inputValue(),'fade');
  await effect.selectOption('wipe-u');
  for(const index of [2,3,4,5,6,7]){
   await slide.selectOption({index});
   assert.ok(await effect.isDisabled());
  }
  await click('Rückgängig');assert.equal(await effect.inputValue(),'fade');
  await click('Rückgängig');assert.equal(await effect.inputValue(),'none');
  await save('PPTX-Kopie herunterladen','effects-undo.pptx');
  await click('Wiederholen');assert.equal(await effect.inputValue(),'push-r');
  await click('Wiederholen');assert.equal(await effect.inputValue(),'wipe-u');
  await save('PPTX-Kopie herunterladen','effects-copy.pptx');
  await open('effects-copy.pptx');
  assert.equal(await effect.inputValue(),'push-r');
  await effect.selectOption('none');
  await slide.selectOption({index:1});
  assert.equal(await effect.inputValue(),'wipe-u');
  await effect.selectOption('none');
  await save('PPTX-Kopie herunterladen','effects-clear.pptx');
  await effect.selectOption('fade');
  await label('Text 1').fill('Nächster Halt');
  await click('Folie nach vorne');
  await save('PPTX-Kopie herunterladen','effects-moved.pptx');
  await open('effects-moved.pptx');
  assert.equal(await effect.inputValue(),'fade');
  assert.equal(await label('Text 1').inputValue(),'Nächster Halt');
  await slide.selectOption({index:1});
  assert.equal(await effect.inputValue(),'none');
  console.log('PASS PPTX transition change, timing, protected effects, clear, history and reorder');
 }
 phase='PPTX automatic slide advance';
 {
  const speed=label('Übergangsgeschwindigkeit'),advance=label('Folienwechsel'),slide=label('Folie');
  await open('effects.pptx');
  assert.equal(await advance.inputValue(),'click');
  assert.equal(await speed.inputValue(),'default');
  const previousSize=page.viewportSize();
  await page.setViewportSize({width:390,height:844});
  const fits=()=>advance.evaluate(el=>{
   const dialog=el.closest('dialog').getBoundingClientRect();
   return [...el.closest('dialog').querySelectorAll('.pptx-transition select')].every(menu=>{
    const rect=menu.getBoundingClientRect();
    return rect.left>=dialog.left&&rect.right<=Math.min(innerWidth,dialog.right)+1&&rect.height>=44;
   });
  });
  assert.ok(await fits());
  await advance.selectOption('both:10000');
  await slide.selectOption({index:1});
  assert.equal(await speed.inputValue(),'med');
  assert.equal(await advance.inputValue(),'auto:4500');
  await speed.selectOption('slow');
  await save('PPTX-Kopie herunterladen','advance-speed.pptx');
  await advance.selectOption('auto:5000');
  for(const index of [2,3,4,5,6,7]){
   await slide.selectOption({index});
   assert.ok(await speed.isDisabled());
   assert.ok(await advance.isDisabled());
   assert.ok(await fits());
  }
  await page.setViewportSize(previousSize);
  await click('Rückgängig');assert.equal(await advance.inputValue(),'auto:4500');
  await click('Rückgängig');assert.equal(await speed.inputValue(),'med');
  await click('Rückgängig');assert.equal(await advance.inputValue(),'click');
  await save('PPTX-Kopie herunterladen','advance-undo.pptx');
  for(let i=0;i<3;i++)await click('Wiederholen');
  await click('Folie nach vorne');
  await save('PPTX-Kopie herunterladen','advance-move.pptx');
  await open('advance-move.pptx');
  assert.equal(await advance.inputValue(),'auto:5000');
  assert.equal(await speed.inputValue(),'slow');
  assert.equal(await label('Folienübergang').inputValue(),'fade');
  await advance.selectOption('click');
  await speed.selectOption('default');
  await slide.selectOption({index:1});
  assert.equal(await advance.inputValue(),'both:10000');
  await save('PPTX-Kopie herunterladen','advance-click.pptx');
  await open('advance-click.pptx');
  assert.equal(await advance.inputValue(),'click');
  assert.equal(await speed.inputValue(),'default');
  console.log('PASS PPTX speed, independent advance settings, protected effects, history and reorder');
 }
 phase='PPTX background';
 {
  const background=label('Folienhintergrund');
  await open('colors.pptx');
  assert.equal(await background.inputValue(),'#ab3490');
  const preview=()=>page.locator('.position-map').evaluate(el=>getComputedStyle(el).backgroundColor);
  await background.selectOption('#cce6d5');
  assert.equal(await preview(),'rgb(204, 230, 213)');
  await label('Folie').selectOption({index:1});
  assert.ok(await background.isDisabled());
  await click('Rückgängig');
  assert.equal(await background.inputValue(),'#ab3490');
  assert.equal(await preview(),'rgb(171, 52, 144)');
  await save('PPTX-Kopie herunterladen','colors-reset.pptx');
  await click('Wiederholen');
  assert.equal(await background.inputValue(),'#cce6d5');
  await save('PPTX-Kopie herunterladen','colors-edited.pptx');
  await open('colors-edited.pptx');
  assert.equal(await background.inputValue(),'#cce6d5');
  await background.selectOption('inherit');
  assert.equal(await preview(),'rgb(248, 251, 255)');
  await save('PPTX-Kopie herunterladen','colors-layout.pptx');
  await open('colors-layout.pptx');
  assert.equal(await background.inputValue(),'inherit');
  await background.selectOption('#fce6c8');
  await label('Text 1').fill('Sand und Berge');
  await click('Folie nach hinten');
  await save('PPTX-Kopie herunterladen','colors-reordered.pptx');
  await open('colors-reordered.pptx');
  assert.ok(await background.isDisabled());
  await label('Folie').selectOption({index:1});
  assert.equal(await background.inputValue(),'#fce6c8');
  assert.equal(await label('Text 1').inputValue(),'Sand und Berge');
  console.log('PASS PPTX RGB background, protected gradient, undo, redo, inherit, order and reopen');
 }
 phase='PPTX picture descriptions';
 {
  await open('descriptions.pptx');
  const first=label('Alternativtext Bild 1'),second=label('Alternativtext Bild 2');
  const download='PPTX-Kopie herunterladen';
  assert.equal(await first.inputValue(),'image.png');
  assert.equal(await second.inputValue(),'');
  assert.equal(await page.locator('.pptx-description').count(),3);
  assert.match(await second.locator('..').innerText(),/Bildtitel/);
  const jpeg=label('Alternativtext Bild 3');
  assert.equal(await jpeg.inputValue(),'JPEG');
  await first.focus();
  await first.evaluate(el=>{
   el.dispatchEvent(new CompositionEvent('compositionstart',{bubbles:true}));
   el.value='仮';
   el.dispatchEvent(new InputEvent('input',{bubbles:true,isComposing:true}));
  });
  assert.ok(await button(download).isDisabled());
  await first.blur();
  assert.equal(await first.inputValue(),'image.png');
  assert.ok(await button('Rückgängig').isDisabled());
  const description='See & <Ufer>\nWien';
  await first.fill(description);await second.fill('Berg „Schnee“');
  await second.press('Control+z');
  assert.equal(await second.inputValue(),'');
  assert.ok(await second.evaluate(el=>el===document.activeElement));
  await click('Rückgängig');await save(download,'descriptions-undo.pptx');
  await click('Wiederholen');await click('Wiederholen');
  await jpeg.fill('Wiese');
  await label('Folie').selectOption('1');
  assert.equal(await page.locator('.pptx-description').count(),0);
  await label('Folie').selectOption('0');
  await save(download,'descriptions-copy.pptx');
  await open('descriptions-copy.pptx');
  assert.equal(await jpeg.inputValue(),'Wiese');
  assert.equal(await first.inputValue(),description);
  assert.equal(await second.inputValue(),'Berg „Schnee“');
  await first.fill('');await save(download,'descriptions-clear.pptx');
  await open('descriptions-clear.pptx');
  assert.equal(await first.inputValue(),'');
  assert.equal(await second.inputValue(),'Berg „Schnee“');
  console.log('PASS PPTX picture descriptions, protected objects, IME cancellation, undo and reopen');
 }
 phase='PPTX history';
 {
  await open('notes.pptx');
  const dialog=page.getByRole('dialog',{name:/PPTX bearbeiten/});
  const undo=dialog.getByRole('button',{name:'Rückgängig',exact:true});
  const redo=dialog.getByRole('button',{name:'Wiederholen',exact:true});
  const dirty=()=>page.evaluate(()=>!window.dispatchEvent(new Event('beforeunload',{cancelable:true})));
  assert.ok(await undo.isDisabled()&&await redo.isDisabled());
  await label('Text 1').fill('Neu');
  await label('Text 1').press('End');await page.keyboard.type(' 2026');
  await label('Notiz 1').fill('Intern\nWien');
  await label('Notiz 1').press('Control+z');
  assert.equal(await label('Notiz 1').inputValue(),'Erster Vortrag');
  await page.keyboard.press('Control+Shift+z');
  assert.equal(await label('Notiz 1').inputValue(),'Intern\nWien');
  await page.getByText('Schrift für Text 1',{exact:true}).click();
  await label('Fett für Text 1').selectOption('1');
  await button('Bild 1').press('ArrowRight');
  await click('Textfeld einfügen');
  await label('Text 2').fill('Projekt\nAlpen');
  await click('Letztes neues Textfeld entfernen');
  await undo.click();
  assert.equal(await label('Text 2').inputValue(),'Projekt\nAlpen');
  await redo.click();
  assert.equal(await label('Text 2').count(),0);
  await undo.click();
  await click('Folie ausblenden');
  assert.ok(await redo.isDisabled());
  await click('Folie nach hinten');
  await save('PPTX-Kopie herunterladen','history.pptx');
  assert.ok(await dirty());
  await undo.click();await undo.click();
  assert.equal(await label('Folie').inputValue(),'0');
  assert.ok(await button('Folie ausblenden').isVisible());
  await undo.click();
  assert.equal(await label('Text 2').inputValue(),'Text');
  await undo.click();
  assert.equal(await label('Text 2').count(),0);
  assert.equal(await label('Links (cm)').inputValue(),'2.64');
  await undo.click();
  assert.equal(await label('Links (cm)').inputValue(),'2.54');
  await undo.click();
  await page.getByText('Schrift für Text 1',{exact:true}).click();
  assert.equal(await label('Fett für Text 1').inputValue(),'');
  await undo.click();await undo.click();
  assert.equal(await label('Text 1').inputValue(),'Alpen & Täler');
  assert.equal(await label('Notiz 1').inputValue(),'Erster Vortrag');
  assert.ok(await undo.isDisabled());
  assert.equal(await dirty(),false);
  await save('PPTX-Kopie herunterladen','history-original.pptx');
  for(let i=0;i<8;i++)await redo.click();
  assert.ok(await redo.isDisabled());
  assert.equal(await label('Folie').inputValue(),'1');
  assert.equal(await label('Text 1').inputValue(),'Neu 2026');
  assert.equal(await label('Text 2').inputValue(),'Projekt\nAlpen');
  assert.ok(await button('Folie einblenden').isVisible());
  await save('PPTX-Kopie herunterladen','history-redone.pptx');
  await click('Schließen');
  await open('input.pptx');
  await click('Form einfügen');
  const fill=label('Füllfarbe der Auswahl');
  await fill.selectOption('872E65');
  await undo.click();
  assert.equal(await fill.inputValue(),'175AA6');
  await page.keyboard.press('Control+y');
  assert.equal(await fill.inputValue(),'872E65');
  const left=label('Links (cm)'),size=label('Größe (%)');
  const prior=await left.inputValue();
  await size.fill('150');await size.press('Tab');
  await label('Ausrichtung auf der Folie').selectOption('right');
  await click('Ausrichten');
  const aligned=await left.inputValue();
  assert.notEqual(aligned,prior);
  await click('Position und Größe zurücksetzen');
  assert.equal(await size.inputValue(),'100');
  assert.equal(await left.inputValue(),prior);
  await undo.click();
  assert.equal(await size.inputValue(),'150');
  assert.equal(await left.inputValue(),aligned);
  await redo.click();
  assert.equal(await size.inputValue(),'100');
  assert.equal(await left.inputValue(),prior);
  await click('Schließen');
  console.log('PASS PPTX fill and combined size and position history');
  console.log('PASS PPTX grouped typing, notes, style, position, removed text box, visibility and order history');
 }
 phase='PPTX edit and reorder';
 await open('input.pptx');
 await label('Text 1').fill('Änderung <2026>');
 await save('PPTX-Kopie herunterladen','copy.pptx');
 assert.ok(await button('Folie nach vorne').isDisabled());
 await click('Folie nach hinten');
 assert.equal(await label('Text 1').inputValue(),'Änderung <2026>');
 assert.ok(await button('Folie nach hinten').isDisabled());
 await save('PPTX-Kopie herunterladen','reordered.pptx');
 await click('Folie nach vorne');
 await save('PPTX-Kopie herunterladen','order-restored.pptx');
 phase='PPTX object positioning';
 const priorViewport=page.viewportSize();
 await page.setViewportSize({width:1280,height:700});
 const picture=button('Bild 1');
 assert.equal(await label('Links (cm)').inputValue(),'2.54');
 await picture.press('ArrowRight');
 assert.equal(await label('Links (cm)').inputValue(),'2.64');
 await picture.press('Shift+ArrowDown');
 assert.equal(await label('Oben (cm)').inputValue(),'6.08');
 await picture.scrollIntoViewIfNeeded();
 const rect=await picture.boundingBox();
 const x=rect.x+rect.width/2,y=rect.y+rect.height/2;
 assert.ok(await picture.evaluate((box,{x,y})=>document.elementFromPoint(x,y)===box,{x,y}));
 await page.mouse.move(x,y);await page.mouse.down();
 await page.mouse.move(x+55,y+15,{steps:5});await page.mouse.up();
 assert.ok(Number(await label('Links (cm)').inputValue())>2.64);
 await page.setViewportSize(priorViewport);
 await click('Position und Größe zurücksetzen');
 assert.equal(await label('Links (cm)').inputValue(),'2.54');
 assert.equal(await label('Oben (cm)').inputValue(),'5.08');
 await label('Links (cm)').fill('4.25');await label('Links (cm)').press('Tab');
 await label('Oben (cm)').fill('6');await label('Oben (cm)').press('Tab');
 await click('Folie nach hinten');await click('Folie nach vorne');
 assert.equal(await label('Links (cm)').inputValue(),'4.25');
 await save('PPTX-Kopie herunterladen','position.pptx');
 await label('Größe (%)').fill('150');await label('Größe (%)').press('Tab');
 assert.equal(await label('Größe (%)').inputValue(),'150');
 await save('PPTX-Kopie herunterladen','scaled.pptx');
 const alignObject=async(mode,x,y)=>{
  await label('Ausrichtung auf der Folie').selectOption(mode);
  await click('Ausrichten');
  assert.ok(Math.abs(Number(await label('Links (cm)').inputValue())-x)<0.0001,mode);
  assert.ok(Math.abs(Number(await label('Oben (cm)').inputValue())-y)<0.0001,mode);
  assert.equal(await label('Größe (%)').inputValue(),'150');
 };
 const dx=(9144000-1714500)/360000,dy=(6858000-1238250)/360000;
 await alignObject('left',0,6);await alignObject('bottom',0,dy);
 await alignObject('middleX',dx/2,dy);await alignObject('top',dx/2,0);
 await alignObject('right',dx,0);await alignObject('middleY',dx,dy/2);
 await alignObject('center',dx/2,dy/2);
 await save('PPTX-Kopie herunterladen','aligned.pptx');
 await click('Position und Größe zurücksetzen');
 await save('PPTX-Kopie herunterladen','position-reset.pptx');
 await click('Schließen');
 await open('position.pptx');
 assert.equal(await label('Links (cm)').inputValue(),'4.25');
 assert.equal(await label('Oben (cm)').inputValue(),'6');
 const limits=await page.evaluate(async()=>{
  const {positionPanel}=await import('./assets/slide-position.js');
  const xml=s=>new DOMParser().parseFromString(s,'application/xml');
  const ns='xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"';
  const manifest=xml('<p:presentation '+ns+'><p:sldSz cx="9000000" cy="5000000"/></p:presentation>');
  const make=attr=>positionPanel(manifest,{xml:xml('<p:sld '+ns+'><p:cSld><p:spTree><p:sp><p:nvSpPr><p:cNvSpPr><a:spLocks '+attr+'/></p:cNvSpPr></p:nvSpPr><p:spPr><a:xfrm><a:off x="360000" y="720000"/><a:ext cx="3600000" cy="1800000"/></a:xfrm></p:spPr></p:sp></p:spTree></p:cSld></p:sld>')},()=>{});
  return [!!make('noMove="1"'),!!make('noSelect="true"'),make('noResize="1"').querySelector('input[min="1"]').disabled,!!make('')];
 });
 assert.deepEqual(limits,[false,false,true,true]);
 console.log('PASS PPTX drag, keys, positions, proportions, locks, reset and reopen');
 await click('Schließen');
 phase='PPTX shape insertion';
 await open('input.pptx');
 assert.equal(await button('Letzte neue Form entfernen').isDisabled(),true);
 await click('Form einfügen');
 await label('Links (cm)').fill('2');await label('Links (cm)').press('Tab');
 await label('Oben (cm)').fill('3');await label('Oben (cm)').press('Tab');
 await label('Neue Form').selectOption('ellipse');
 await label('Füllfarbe der Form').selectOption('127456');
 await click('Form einfügen');
 await label('Größe (%)').fill('50');await label('Größe (%)').press('Tab');
 assert.equal(await label('Füllfarbe der Form').inputValue(),'127456');
 await label('Füllfarbe der Form').selectOption('175AA6');
 await label('Neue Form').selectOption('triangle');await click('Form einfügen');
 await save('PPTX-Kopie herunterladen','shapes.pptx');
 await click('Letzte neue Form entfernen');
 await save('PPTX-Kopie herunterladen','shapes-removed.pptx');
 await click('Schließen');
 await open('shapes.pptx');
 assert.equal(await button('Letzte neue Form entfernen').isDisabled(),true);
 assert.equal(await label('Folienobjekt').locator('option').count(),4);
 await label('Folienobjekt').selectOption({index:1});
 assert.equal(await label('Links (cm)').inputValue(),'2');
 assert.equal(await label('Oben (cm)').inputValue(),'3');
 const width=label('Formbreite (cm)'),height=label('Formhöhe (cm)'),fill=label('Füllfarbe der Auswahl');
 assert.equal(await fill.inputValue(),'175AA6');
 await fill.selectOption('872E65');
 await width.fill('999');await width.press('Tab');
 assert.equal(await width.inputValue(),'5.08');
 await width.fill('6');await width.press('Tab');
 await height.fill('2.5');await height.press('Tab');
 assert.equal(await label('Größe (%)').inputValue(),'');
 await click('Füllfarbe zurücksetzen');
 assert.equal(await width.inputValue(),'6');
 assert.equal(await fill.inputValue(),'175AA6');
 await fill.selectOption('B54708');
 await click('Position und Größe zurücksetzen');
 assert.equal(await width.inputValue(),'5.08');
 assert.equal(await fill.inputValue(),'B54708');
 await width.fill('6');await width.press('Tab');
 await height.fill('2.5');await height.press('Tab');
 await label('Folie').selectOption({index:1});await label('Folie').selectOption({index:0});
 assert.equal(await fill.isVisible(),false);
 assert.equal(await width.isVisible(),false);
 await label('Folienobjekt').selectOption({index:1});
 assert.equal(await button('Füllfarbe zurücksetzen').isEnabled(),true);
 assert.equal(await height.inputValue(),'2.5');
 await height.fill('3');
 await button('Bild 1').click();
 await label('Folienobjekt').selectOption({index:1});
 assert.equal(await height.inputValue(),'3');
 await height.fill('2.5');
 const shapeDownload=page.waitForEvent('download');
 await height.press('Control+s');
 await (await shapeDownload).saveAs(root+'shapes-edited.pptx');
 await click('Schließen');await open('shapes-edited.pptx');
 await label('Folienobjekt').selectOption({index:1});
 assert.equal(await width.inputValue(),'6');
 assert.equal(await height.inputValue(),'2.5');
 assert.equal(await fill.inputValue(),'B54708');
 assert.equal(await button('Füllfarbe zurücksetzen').isEnabled(),false);
 console.log('PASS PPTX independent shape dimensions, fill, reset and reopen');
 await click('Schließen');
 phase='PPTX text boxes';
 await open('input.pptx');
 await click('Textfeld einfügen');
 assert.ok(await label('Text 2').evaluate(el=>el===document.activeElement&&el.selectionEnd===el.value.length));
 await page.keyboard.insertText('Berg <A> & Tal\nGrüße');
 assert.match(await button('Textfeld 2').textContent(),/Berg <A> & Tal/);
 await page.getByText('Schrift für Text 2',{exact:true}).click();
 await label('Fett für Text 2').selectOption('1');
 for(const [name,value] of [['Links (cm)','2'],['Oben (cm)','3'],['Formbreite (cm)','10'],['Formhöhe (cm)','4']]){
  await label(name).fill(value);await label(name).press('Tab');
 }
 await save('PPTX-Kopie herunterladen','textbox.pptx');
 await click('Letztes neues Textfeld entfernen');
 assert.equal(await label('Text 2').count(),0);
 await save('PPTX-Kopie herunterladen','textbox-removed.pptx');
 await click('Schließen');await open('textbox.pptx');
 assert.equal(await label('Text 2').inputValue(),'Berg <A> & Tal');
 assert.equal(await label('Text 3').inputValue(),'Grüße');
 assert.ok(await button('Letzte neue Form entfernen').isDisabled());
 await button('Textfeld 2').press('Shift+ArrowRight');
 assert.equal(await label('Links (cm)').inputValue(),'3');
 assert.equal(await label('Formbreite (cm)').inputValue(),'10');
 assert.equal(await label('Formhöhe (cm)').inputValue(),'4');
 await label('Text 3').fill('Grüße aus Wien');
 await save('PPTX-Kopie herunterladen','textbox-edited.pptx');
 await click('Schließen');
 console.log('PASS PPTX text box insertion, placement, formatting, removal and editing after reopen');
 const boxGuards=await page.evaluate(async()=>{
  const {shapeTools,positionPanel}=await import('./assets/slide-position.js');
  const xml=s=>new DOMParser().parseFromString(s,'application/xml');
  const ns='xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"';
  const manifest=xml('<p:presentation '+ns+'><p:sldSz cx="9000000" cy="5000000"/></p:presentation>');
  const slide={xml:xml('<p:sld '+ns+'><p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1"/></p:nvGrpSpPr><p:grpSpPr/></p:spTree></p:cSld></p:sld>')};
  const add=remaining=>shapeTools(manifest,slide,()=>{},remaining).querySelectorAll('button')[1];
  const exhausted=add(0).disabled,button=add(1);
  document.body.append(button.parentElement);button.click();button.parentElement.remove();
  const box=slide.inserted[0],lock=slide.xml.createElementNS('http://schemas.openxmlformats.org/drawingml/2006/main','a:spLocks');
  box.getElementsByTagNameNS('*','cNvSpPr')[0].append(lock);
  const panel=()=>positionPanel(manifest,slide,()=>{});
  lock.setAttribute('noChangeAspect','1');
  const ratio=panel().querySelectorAll('input')[3].disabled;
  lock.setAttribute('noMove','true');
  return [exhausted,ratio,!!panel()];
 });
 assert.deepEqual(boxGuards,[true,true,false]);
 const shapeGuards=await page.evaluate(async()=>{
  const {shapeTools,positionPanel}=await import('./assets/slide-position.js');
  const xml=s=>new DOMParser().parseFromString(s,'application/xml');
  const ns='xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"';
  const manifest=xml('<p:presentation '+ns+'><p:sldSz cx="9000000" cy="5000000"/></p:presentation>');
  const make=id=>({xml:xml('<p:sld '+ns+'><p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1"/></p:nvGrpSpPr><p:grpSpPr/><p:sp><p:nvSpPr><p:cNvPr id="'+id+'"/></p:nvSpPr></p:sp><p:extLst/></p:spTree></p:cSld></p:sld>')});
  const slide=make(8),control=shapeTools(manifest,slide,()=>{});
  document.body.append(control);
  control.querySelector('button').click();control.remove();
  const inserted=slide.inserted[0];
  const geometry=inserted.getElementsByTagNameNS('*','prstGeom')[0];
  const lock=slide.xml.createElementNS(geometry.namespaceURI,'a:spLocks');
  inserted.getElementsByTagNameNS('*','cNvSpPr')[0].append(lock);
  const permissions=()=>{
   const panel=positionPanel(manifest,slide,()=>{});
   return [panel.querySelector('input').disabled,panel.querySelector('input[min="1"]').disabled,
    panel.querySelectorAll('input')[3].disabled,
    panel.querySelector('[aria-label="Füllfarbe der Auswahl"]').disabled];
  };
  lock.setAttribute('noChangeAspect','1');
  const ratio=permissions();
  lock.setAttribute('noResize','true');
  const locked=permissions();
  const color=inserted.getElementsByTagNameNS('*','srgbClr')[0];
  color.append(slide.xml.createElementNS(geometry.namespaceURI,'a:alpha'));
  const alpha=permissions();
  return [ratio,locked,alpha,!!shapeTools(manifest,make(1),()=>{}),!!shapeTools(manifest,make('NaN'),()=>{}),
   shapeTools(manifest,make('4294967295'),()=>{}).querySelector('button').disabled,
   slide.inserted[0].nextElementSibling.localName,slide.inserted[0].getElementsByTagNameNS('*','cNvPr')[0].getAttribute('id')];
 });
 assert.deepEqual(shapeGuards,[[false,false,true,false],[false,true,true,false],[false,true,true,true],false,false,true,'extLst','9']);
 console.log('PASS PPTX add, position, resize, remove and reopen shapes');

 phase='PPTX paragraph alignment';
 {
  await open('paragraph-input.pptx');
  const alignment=i=>label('Absatzausrichtung ab Text '+i);
  const show=i=>page.getByText('Schrift für Text '+i,{exact:true}).click();
  await show(1);
  assert.equal(await alignment(1).inputValue(),'');
  await alignment(1).selectOption('ctr');
  for(const i of [1,2])assert.equal(await label('Text '+i).evaluate(el=>el.style.textAlign),'center');
  await show(2);
  assert.equal(await alignment(2).count(),0);
  await show(3);await alignment(3).selectOption('r');
  await click('Rückgängig');await show(3);
  assert.equal(await alignment(3).inputValue(),'');
  await click('Wiederholen');await show(3);
  assert.equal(await alignment(3).inputValue(),'r');
  await show(4);
  assert.equal(await alignment(4).inputValue(),'r');
  await alignment(4).selectOption('just');
  assert.equal(await label('Text 4').evaluate(el=>el.style.textAlign),'justify');
  await alignment(4).selectOption('l');
  for(const i of [5,6]){
   await show(i);
   assert.equal(await alignment(i).count(),0);
  }
  await show(7);await alignment(7).selectOption('just');
  await save('PPTX-Kopie herunterladen','paragraph-edit.pptx');
  await click('Schließen');await open('paragraph-edit.pptx');
  for(const [i,value] of [[1,'ctr'],[3,'r'],[7,'just'],[4,'l']]){
   await show(i);
   assert.equal(await alignment(i).inputValue(),value);
   await alignment(i).selectOption('');
  }
  await click('Rückgängig');await show(4);
  assert.equal(await alignment(4).inputValue(),'l');
  await click('Wiederholen');
  await save('PPTX-Kopie herunterladen','paragraph-reset.pptx');
  await click('Schließen');
  console.log('PASS PPTX paragraph alignment, shared runs, undo, redo, inheritance and protected fields');
 }
 phase='PPTX hidden objects';
 {
  const check=async(text,description)=>{
   await label('Text 1').waitFor();
   await page.getByText(/^Ausgeblendete Objekte bleiben.*in PDF übernehmen/).waitFor();
   assert.equal(await label('Text 1').inputValue(),text);
   assert.equal(await label('Text 2').count(),0);
   assert.equal(await label('Notiz 1').count(),0);
   assert.equal(await label('Alternativtext Bild 1').inputValue(),description);
   assert.equal(await page.locator('.pptx-description').count(),1);
   assert.equal(await label('Folienobjekt').locator('option').count(),2);
   assert.doesNotMatch(await page.getByRole('dialog',{name:/PPTX bearbeiten/}).textContent(),/intern/);
   assert.ok(await button('Eine Ebene nach vorne').isDisabled());
  };
  await open('object-visibility.pptx');
  await check('Freigabe','Seeblick');
  await label('Text 1').fill('Ausblick');
  await label('Alternativtext Bild 1').fill('Bergsee');
  await click('Rückgängig');await check('Ausblick','Seeblick');
  await click('Wiederholen');await check('Ausblick','Bergsee');
  await save('PPTX-Kopie herunterladen','object-visibility-copy.pptx');
  await click('Schließen');
  await open('object-visibility-copy.pptx');
  await check('Ausblick','Bergsee');
  await click('Schließen');
  console.log('PASS PPTX hidden shape, group, picture and notes, editing visible siblings and reopening');
 }
 phase='PPTX protected text targets';
 {
  await open('character-target.pptx');
  const editable=label('Text 1');
  await editable.waitFor();
  assert.equal(await editable.inputValue(),'Tal');
  assert.equal(await label('Text 2').count(),0);
  await page.getByText(/^Geschützte Textabschnitte/).waitFor();
  await editable.fill('Tal & Höhe');
  await click('Rückgängig');assert.equal(await editable.inputValue(),'Tal');
  await click('Wiederholen');assert.equal(await editable.inputValue(),'Tal & Höhe');
  await save('PPTX-Kopie herunterladen','character-target-copy.pptx');
  await click('Schließen');
  await open('character-target-copy.pptx');
  assert.equal(await editable.inputValue(),'Tal & Höhe');
  assert.equal(await label('Text 2').count(),0);
  await click('Schließen');
  console.log('PASS PPTX character target, whitespace locks, alternate content and independent edit');
 }
 phase='PPTX character formatting';
 await open('input.pptx');
 const showStyle=()=>page.getByText('Schrift für Text 1',{exact:true}).click();
 await showStyle();
 const inkField=label('Schriftfarbe für Text 1');
 assert.equal(await inkField.inputValue(),'');
 await inkField.selectOption('#7d263b');
 await click('Rückgängig');await showStyle();
 assert.equal(await inkField.inputValue(),'');
 await click('Wiederholen');await showStyle();
 assert.equal(await inkField.inputValue(),'#7d263b');
 const sizeField=label('Schriftgröße für Text 1');
 assert.equal(await sizeField.inputValue(),'');
 await sizeField.selectOption('3200');
 await click('Rückgängig');await showStyle();
 assert.equal(await sizeField.inputValue(),'');
 await click('Wiederholen');await showStyle();
 assert.equal(await sizeField.inputValue(),'3200');
 const styles=['Fett','Kursiv','Unterstrichen'].map(name=>label(name+' für Text 1'));
 for(const field of styles)assert.equal(await field.inputValue(),'');
 for(const [i,field] of styles.entries())await field.selectOption(i===2?'sng':'1');
 await click('Folie nach hinten');await click('Folie nach vorne');await showStyle();
 assert.deepEqual(await Promise.all(styles.map(field=>field.inputValue())),['1','1','sng']);
 await save('PPTX-Kopie herunterladen','styled.pptx');
 await click('Schließen');
 await open('styled.pptx');await showStyle();
 assert.equal(await inkField.inputValue(),'#7d263b');
 await inkField.selectOption('');
 assert.equal(await sizeField.inputValue(),'3200');
 await sizeField.selectOption('');
 assert.deepEqual(await Promise.all(styles.map(field=>field.inputValue())),['1','1','sng']);
 await styles[0].selectOption('0');
 await styles[1].selectOption('');
 await styles[2].selectOption('none');
 await save('PPTX-Kopie herunterladen','styled-off.pptx');
 await click('Schließen');
 await open('protected-ink.pptx');await showStyle();
 await page.getByText('Schrift für Text 2',{exact:true}).click();
 assert.ok(await inkField.isDisabled());
 assert.ok(await label('Schriftfarbe für Text 2').isDisabled());
 await styles[0].selectOption('1');
 await label('Text 2').fill(' · Graz');
 await save('PPTX-Kopie herunterladen','protected-edited.pptx');
 await click('Schließen');
 const allowed=await page.evaluate(async()=>{
  const {editableRuns030}=await import('./assets/presentation.js');
  const xml=new DOMParser().parseFromString('<p:sld xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><p:sp><a:spLocks noTextEdit="1"/><a:r><a:t>locked</a:t></a:r></p:sp><p:sp><a:fld><a:t>field</a:t></a:fld><a:r><a:t>text</a:t></a:r></p:sp></p:sld>','application/xml');
  return editableRuns030(xml).map(n=>n.textContent);
 });
 assert.deepEqual(allowed,['text']);
 console.log('PASS PPTX explicit and inherited character styles, fields and locks');
 phase='PPTX direct position';
 {
  await open('partial.pptx');
  const dialog=page.getByRole('dialog',{name:/PPTX bearbeiten/});
  const target=label('Zielposition');
  const move=button('An Position verschieben');
  const order=async expected=>{
   const titles=await label('Folie').locator('option').allTextContents();
   assert.deepEqual(titles.map(text=>text.split(' · ').at(-1)),expected);
   assert.equal(await target.inputValue(),String(Number(await label('Folie').inputValue())+1));
   assert.ok(await move.isDisabled());
  };
  const initial=['Alpen & Täler','Übersicht','Leer','Geschützt','Zusatz'];
  const last=[initial[0],...initial.slice(2),initial[1]];
  await label('Folie').selectOption('1');
  await order(initial);
  await click('Folie ausblenden');
  await target.selectOption('5');
  await move.click();
  await order(last);
  assert.equal(await label('Notiz 1').inputValue(),'Bestehende Notiz');
  assert.equal(await label('Folie').inputValue(),'4');
  await dialog.getByRole('button',{name:'Rückgängig',exact:true}).click();
  await order(initial);
  await dialog.getByRole('button',{name:'Wiederholen',exact:true}).click();
  await order(last);
  await save('PPTX-Kopie herunterladen','jump-last.pptx');
  await target.selectOption('1');await move.click();
  await order([initial[1],initial[0],...initial.slice(2)]);
  assert.ok(await button('Folie einblenden').isVisible());
  await save('PPTX-Kopie herunterladen','jump-first.pptx');
  await click('Schließen');
  await open('jump-last.pptx');
  await label('Folie').selectOption('4');
  await order(last);
  assert.equal(await label('Notiz 1').inputValue(),'Bestehende Notiz');
  assert.ok(await button('Folie einblenden').isVisible());
  await click('Schließen');
  await open('sections.pptx');
  await target.waitFor();
  assert.ok(await target.isDisabled()&&await move.isDisabled()&&await button('Folie nach hinten').isDisabled());
  await click('Schließen');
  for(const [fixture,error] of [['duplicate-slide',/Uneindeutige Foliennummer/],
                                ['duplicate-link',/Uneindeutige Präsentationsverknüpfung/],
                                ['two-lists',/Uneindeutige Folienliste/],
                                ['wrong-slide-root',/Ungültige Folienstruktur/],
                                ['two-slide-texts',/Uneindeutiger Textabschnitt/],
                                ['two-note-texts',/Uneindeutiger Textabschnitt/],
                                ['duplicate-forward',/Uneindeutige Präsentationsverknüpfung/],
                                ['duplicate-reverse',/Uneindeutige Präsentationsverknüpfung/],
                                ['wrong-slide-type',/Ungültige Folienverknüpfung/]]){
   await open(fixture+'.pptx');
   await page.getByText(error).first().waitFor();
   assert.equal(await dialog.count(),0);
  }
  console.log('PASS direct PPTX positioning, undo, redo, hidden notes and ambiguous links');
 }
 phase='PPTX adjacent runs';
 await open('adjacent-runs.pptx');
 await page.getByText('Schrift für Text 2',{exact:true}).click();
 assert.ok(await label('Schriftfarbe für Text 2').isDisabled());
 const suffixSize=label('Schriftgröße für Text 2');
 assert.equal(await suffixSize.inputValue(),'1750');
 await suffixSize.selectOption('3600');
 await suffixSize.selectOption('1750');
 await showStyle();await sizeField.selectOption('2400');
 assert.equal(await inkField.inputValue(),'#ab1267');
 await inkField.selectOption('#144639');
 await label('Text 1').fill('Neu\nFolge');
 await label('Folie').selectOption('1');
 await label('Notiz 1').fill('Neu\nFolge');
 await save('PPTX-Kopie herunterladen','adjacent-copy.pptx');
 await open('adjacent-copy.pptx');
 for(const [index,caption] of [['0','Text'],['1','Notiz']]){
  await label('Folie').selectOption(index);
  for(const [i,value] of ['Neu','Folge',' · Ende'].entries())
   assert.equal(await label(caption+' '+(i+1)).inputValue(),value);
 }
 await click('Schließen');
 console.log('PASS PPTX adjacent title and speaker note runs after multiline edits');
 phase='PPTX first notes master';
 await open('input.pptx');
 await label('Notiz 1').fill('Vertraulich <Team> & Gäste\nZweite Zeile');
 await click('Folie nach hinten');
 await label('Folie').selectOption('0');
 await label('Notiz 1').fill('Nur Übersicht');
 await save('PPTX-Kopie herunterladen','first-notes.pptx');
 await label('Notiz 1').fill('');
 await label('Folie').selectOption('1');
 await click('Folie nach vorne');
 await save('PPTX-Kopie herunterladen','first-notes-one.pptx');
 await label('Notiz 1').fill('');
 await save('PPTX-Kopie herunterladen','first-notes-reset.pptx');
 await click('Schließen');
 await open('first-notes.pptx');
 assert.equal(await label('Notiz 1').inputValue(),'Nur Übersicht');
 await label('Folie').selectOption('1');
 assert.equal(await label('Notiz 1').inputValue(),'Vertraulich <Team> & Gäste');
 assert.equal(await label('Notiz 2').inputValue(),'Zweite Zeile');
 await label('Notiz 2').fill('Korrektur');
 await save('PPTX-Kopie herunterladen','first-notes-edited.pptx');
 await click('Schließen');
 console.log('PASS first PPTX notes master, reordered notes, clean reset and reopened edit');
 phase='PPTX new notes';
 await open('partial.pptx');
 await page.getByText('Sprechernotizen · neue Seite bei Eingabe').waitFor();
 assert.equal(await label('Notiz 1').inputValue(),'');
 await label('Notiz 1').fill('Erster Teil <Ä> &\nZweiter Teil');
 await click('Folie nach hinten');
 await label('Folie').selectOption('0');
 assert.equal(await label('Notiz 1').inputValue(),'Bestehende Notiz');
 await label('Folie').selectOption('2');
 await label('Notiz 1').fill('Vorher leer');
 await label('Folie').selectOption('3');
 assert.equal(await label('Notiz 1').count(),0);
 await label('Folie').selectOption('4');
 await label('Notiz 1').fill('Letzte Folie');
 await save('PPTX-Kopie herunterladen','added-notes.pptx');
 await label('Notiz 1').fill('');
 await label('Folie').selectOption('1');
 await label('Notiz 1').fill('');
 await save('PPTX-Kopie herunterladen','cleared-notes.pptx');
 await click('Schließen');
 await open('added-notes.pptx');
 for(const [index,value] of [[0,'Bestehende Notiz'],[1,'Erster Teil <Ä> &'],[2,'Vorher leer'],[4,'Letzte Folie']]){
  await label('Folie').selectOption(String(index));
  assert.equal(await label('Notiz 1').inputValue(),value);
  if(index===1)assert.equal(await label('Notiz 2').inputValue(),'Zweiter Teil');
 }
 await click('Schließen');
 await open('full-notes.pptx');
 await label('Notiz 1').fill('Einer zu viel');
 await click('PPTX-Kopie herunterladen');
 await page.getByText('Mehr als 5000 Textabschnitte.',{exact:true}).waitFor();
 assert.equal(await label('Notiz 1').inputValue(),'Einer zu viel');
 await label('Notiz 1').fill('');
 await save('PPTX-Kopie herunterladen','full-notes-copy.pptx');
 await click('Schließen');
 await open('wrong-note.pptx');
 await page.getByText(/Notizenseite verweist nicht eindeutig/).first().waitFor();
 assert.equal(await button('PPTX-Kopie herunterladen').count(),0);
 console.log('PASS new PPTX note pages, empty body, locked notes, reset and conflicting backlink');
 phase='PPTX composition';
 {
  await open('notes.pptx');
  const download=button('PPTX-Kopie herunterladen');
  const session=engine==='chromium'?await page.context().newCDPSession(page):null;
  const blocked=async field=>{
   assert.equal(await download.isDisabled(),true);
   assert.equal(await field.evaluate(el=>el.dispatchEvent(new KeyboardEvent('keydown',{
    bubbles:true,cancelable:true,key:'s',ctrlKey:true
   }))),false);
   await page.getByText('Zeicheneingabe noch nicht bestätigt',{exact:true}).waitFor();
  };
  for(const name of ['Text 1','Notiz 1']){
   const field=label(name),original=await field.inputValue();
   await field.focus();
   await field.evaluate(el=>{
    el.dispatchEvent(new CompositionEvent('compositionstart',{bubbles:true}));
    el.value='仮';
    el.dispatchEvent(new InputEvent('input',{bubbles:true,isComposing:true,data:'仮'}));
    el.dispatchEvent(new InputEvent('input',{bubbles:true,data:'仮'}));
   });
   await blocked(field);
   await field.blur();
   assert.equal(await field.inputValue(),original);
   assert.equal(await button('Rückgängig').isDisabled(),true);
   assert.equal(await download.isEnabled(),true);
   await field.focus();await field.press('End');
   if(session){
    await session.send('Input.imeSetComposition',{text:'ゆき',selectionStart:2,selectionEnd:2});
    await blocked(field);
    await session.send('Input.insertText',{text:'雪'});
   }else await field.evaluate(el=>{
    el.dispatchEvent(new CompositionEvent('compositionstart',{bubbles:true}));
    el.value+='雪';
    el.dispatchEvent(new CompositionEvent('compositionend',{bubbles:true,data:'雪'}));
   });
   assert.equal(await field.inputValue(),original+'雪');
   await field.press('Control+z');
   assert.equal(await field.inputValue(),original);
   await field.press('Control+y');
   assert.equal(await field.inputValue(),original+'雪');
   if(name==='Text 1')await field.press('Control+z');
  }
  const copy=page.waitForEvent('download');
  await label('Notiz 1').press('Control+s');
  await (await copy).saveAs(root+'confirmed-notes.pptx');
  await click('Schließen');await open('confirmed-notes.pptx');
  assert.equal(await label('Notiz 1').inputValue(),'Erster Vortrag雪');
  await click('Schließen');
  console.log('PASS PPTX composition, interrupted blur, shortcut guard, undo, redo and confirmed export');
 }
 phase='PPTX speaker notes';
 await open('notes.pptx');
 assert.equal(await label('Notiz 1').inputValue(),'Erster Vortrag');
 assert.equal(await label('Notiz 2').inputValue(),'Nur intern');
 await label('Notiz 1').fill('Grüße <Team> & Gäste');
 assert.equal(await page.evaluate(()=>window.dispatchEvent(new Event('beforeunload',{cancelable:true}))),false);
 await click('Folie nach hinten');
 assert.equal(await label('Notiz 1').inputValue(),'Grüße <Team> & Gäste');
 await label('Folie').selectOption('0');
 assert.equal(await label('Notiz 1').inputValue(),'Zweiter Vortrag');
 const notesCopy=page.waitForEvent('download');
 await label('Notiz 1').press('Control+s');
 await (await notesCopy).saveAs(root+'notes-copy.pptx');
 await click('Schließen');
 await open('notes-copy.pptx');
 assert.equal(await label('Notiz 1').inputValue(),'Zweiter Vortrag');
 await label('Folie').selectOption('1');
 assert.equal(await label('Notiz 1').inputValue(),'Grüße <Team> & Gäste');
 assert.equal(await label('Text 1').inputValue(),'Alpen & Täler');
 phase='PPTX soft line breaks';
 await label('Text 1').fill('Alpen\n\n& Täler');
 await label('Notiz 1').fill('Erste Zeile\nZweite Zeile');
 await save('PPTX-Kopie herunterladen','breaks.pptx');
 await label('Text 1').fill('Wieder einzeilig');
 await save('PPTX-Kopie herunterladen','breaks-reset.pptx');
 await click('Schließen');
 await open('breaks.pptx');
 await label('Folie').selectOption('1');
 for(const [name,value] of [['Text 1','Alpen'],['Text 2',''],['Text 3','& Täler'],
  ['Notiz 1','Erste Zeile'],['Notiz 2','Zweite Zeile'],['Notiz 3','Nur intern']])
  assert.equal(await label(name).inputValue(),value);
 await click('Schließen');
 console.log('PASS PPTX notes, close warning, keyboard save, reorder and reopen');
 phase='Page composition';
 for(const [kind,fields] of [['Slides',['Folientitel','Inhalt','Sprechernotizen']],['Notes',['Seitentitel','Inhalt','Abschnitt']]]){
  await start(kind);
  const saved=page.locator('#save-state').filter({hasText:'Lokal gespeichert'});
  await page.evaluate(()=>{
   const put=IDBObjectStore.prototype.put;
   window.pageWrites=[];
   IDBObjectStore.prototype.put=function(doc,...args){
    if(this.name==='documents')window.pageWrites.push(JSON.stringify(doc.data.pages));
    return put.call(this,doc,...args);
   };
  });
  for(const name of fields){
   const field=label(name);
   await field.fill(name);await saved.waitFor();
   const preview=()=>field.evaluate(el=>{
    el.dispatchEvent(new CompositionEvent('compositionstart',{bubbles:true}));
    el.value='仮';
    el.dispatchEvent(new InputEvent('input',{bubbles:true,isComposing:true,data:'仮'}));
    el.dispatchEvent(new InputEvent('input',{bubbles:true,data:'仮'}));
   });
   await preview();
   assert.equal(await page.locator('#save-state').innerText(),'Zeicheneingabe noch nicht bestätigt');
   await field.blur();await saved.waitFor();
   assert.equal(await field.inputValue(),name);
   await field.focus();await preview();
   await field.evaluate((el,name)=>{
    el.value=name+'雪';
    el.dispatchEvent(new CompositionEvent('compositionend',{bubbles:true,data:'雪'}));
    el.dispatchEvent(new InputEvent('input',{bubbles:true,data:'雪'}));
   },name);
   await saved.waitFor();
  }
  const writes=await page.evaluate(()=>window.pageWrites);
  assert.ok(writes.length>0&&writes.every(data=>!data.includes('仮')));
  await page.reload();await page.locator('.file-open').first().click();
  for(const name of fields)assert.equal(await label(name).inputValue(),name+'雪');
  console.log('PASS',kind,'composition interruption, confirmed fields and reload');
 }
 phase='Slides';
 await start('Slides');
 await label('Folientitel').fill('Alpine 030');await click('Folie hinzufügen');
 await label('Folientitel').fill('Zweite');await label('Inhalt').fill('Grüße aus Österreich\nBudget 50 €');await label('Sprechernotizen').fill('Sprechertext');
 await click('Hintergrund');
 await page.locator('#modal input[type=color]').fill('#ffffff');
 await click('Bestätigen');
 assert.equal(await label('Folientitel').evaluate(el=>getComputedStyle(el).color),'rgb(0, 0, 0)');
 phase='Native slide history';
 const pageTitles=()=>page.locator('.page-list button').allTextContents();
 const originalTitles=['Alpine 030','Zweite'];
 await click('Nach vorne');
 assert.deepEqual(await pageTitles(),['Zweite','Alpine 030']);
 await click('Rückgängig');
 assert.deepEqual(await pageTitles(),originalTitles);
 assert.equal(await label('Folientitel').inputValue(),'Zweite');
 await click('Duplizieren');
 assert.equal((await pageTitles()).length,3);
 assert.ok(await button('Wiederholen').isDisabled());
 await click('Rückgängig');
 await click('Löschen');await click('Bestätigen');
 assert.deepEqual(await pageTitles(),['Alpine 030']);
 await click('Rückgängig');
 assert.deepEqual(await pageTitles(),originalTitles);
 assert.equal(await label('Sprechernotizen').inputValue(),'Sprechertext');
 await click('Wiederholen');
 assert.deepEqual(await pageTitles(),['Alpine 030']);
 await click('Rückgängig');
 await label('Sprechernotizen').press('End');
 await page.keyboard.type(' TEST');
 await click('Rückgängig');
 assert.equal(await label('Sprechernotizen').inputValue(),'Sprechertext');
 await click('Wiederholen');
 assert.equal(await label('Sprechernotizen').inputValue(),'Sprechertext TEST');
 await click('Rückgängig');
 console.log('PASS native slide history, duplication, position, delete and grouped notes');
 phase='Slide palette';
 const slideBackground=()=>page.locator('.slide').first().evaluate(el=>el.style.backgroundColor);
 await click('Folienfarben');await click('Sand');await click('Dialog schließen');
 assert.equal(await slideBackground(),'rgb(255, 255, 255)');
 await click('Folienfarben');await click('Tanne');
 await label('Auf alle Folien anwenden').check();await click('Farben übernehmen');
 assert.equal(await slideBackground(),'rgb(20, 70, 57)');
 await click('Alpine 030');
 assert.equal(await slideBackground(),'rgb(20, 70, 57)');
 await click('Rückgängig');
 assert.equal(await label('Folientitel').inputValue(),'Zweite');
 assert.equal(await slideBackground(),'rgb(255, 255, 255)');
 await click('Alpine 030');
 assert.equal(await slideBackground(),'rgb(20, 57, 99)');
 await click('Zweite');
 console.log('PASS palette cancel, deck-wide change and exact restoration');
 phase='Slide presentation';
 await click('Präsentieren');
 const stage=page.locator('.present-dialog .presentation');
 const slideTitle=stage.locator('h2');
 await stage.waitFor();
 assert.equal(await slideTitle.evaluate(el=>getComputedStyle(el).color),'rgb(0, 0, 0)');
 assert.equal(await slideTitle.innerText(),'Zweite');
 assert.ok(!(await stage.innerText()).includes('Sprechertext'));
 const navButton=name=>stage.getByRole('button',{name,exact:true});
 phase='Slide speaker window';
 const speakerButton=navButton('Sprecheransicht');
 const openSpeaker=async()=>{
  const created=page.context().waitForEvent('page',{timeout:15000});
  await speakerButton.click();
  const popup=await created;
  popup.setDefaultTimeout(15000);
  try{
   await popup.getByRole('button',{name:'Notizen anzeigen'}).waitFor();
  }catch(error){
   const state=popup.isClosed()?'closed':await popup.evaluate(()=>JSON.stringify({
    ready:document.readyState,buttons:document.querySelectorAll('button').length,
    hasTitle:!!document.title,opener:!!window.opener
   }));
   throw Error('Speaker window '+state+' on slide '+await stage.locator('h2').innerText()+': '+error.message);
  }
  assert.ok(await popup.evaluate(()=>window.opener===null));
  return popup;
 };
 const speaker=await openSpeaker();
 assert.doesNotMatch(await speaker.locator('body').textContent(),/Sprechertext|Zweite/);
 await speaker.getByRole('button',{name:'Notizen anzeigen'}).click();
 const speakerNotes=speaker.locator('article');
 assert.equal(await speakerNotes.innerText(),'Sprechertext');
 assert.equal(await speaker.locator('h2').innerText(),'Zweite');
 assert.doesNotMatch(await stage.textContent(),/Sprechertext/);
 await speaker.getByRole('button',{name:'Zurück'}).click();
 assert.equal(await slideTitle.innerText(),'Alpine 030');
 assert.equal(await speakerNotes.innerText(),'Keine Sprechernotizen.');
 assert.match(await speaker.locator('main p').innerText(),/Zweite/);
 await speaker.keyboard.press('End');
 assert.equal(await slideTitle.innerText(),'Zweite');
 await speaker.keyboard.press('Escape');
 assert.equal(await speakerNotes.textContent(),'');
 await speaker.getByRole('button',{name:'Notizen anzeigen'}).click();
 await page.bringToFront();
 await navButton('Zurück').click();
 assert.equal(await speaker.locator('h2').innerText(),'Alpine 030');
 await navButton('Weiter').click();
 assert.equal(await speakerNotes.innerText(),'Sprechertext');
 await speaker.close();
 await stage.evaluate(el=>{window.originalOpen=window.open;window.open=()=>null;});
 await speakerButton.click();
 assert.match(await stage.innerText(),/Sprecheransicht blockiert/);
 assert.doesNotMatch(await stage.textContent(),/Sprechertext/);
 await stage.evaluate(()=>{window.open=window.originalOpen;delete window.originalOpen;});
 await stage.focus();
 console.log('PASS speaker window privacy, navigation, cover, popup denial');
 phase='Slide fullscreen';
 await page.keyboard.press('Home');
 assert.equal(await slideTitle.innerText(),'Alpine 030');
 await navButton('Weiter').click();
 await page.keyboard.press('PageUp');
 assert.equal(await slideTitle.innerText(),'Alpine 030');
 await page.keyboard.press('End');
 assert.equal(await slideTitle.innerText(),'Zweite');
 if(engine==='chromium'){
  await navButton('Vollbild').click();
  await navButton('Vollbild beenden').waitFor();
  assert.ok(await stage.evaluate(el=>document.fullscreenElement===el));
  await page.keyboard.press('ArrowLeft');
  assert.equal(await slideTitle.innerText(),'Alpine 030');
  await navButton('Vollbild beenden').click();
  await navButton('Vollbild').waitFor();
  assert.equal(await page.evaluate(()=>!!document.fullscreenElement),false);
 }
 await stage.evaluate(el=>{el.requestFullscreen=()=>Promise.reject(new Error('Unavailable'));});
 await navButton('Vollbild').click();
 await navButton('Fensteransicht beenden').waitFor();
 const size=await stage.boundingBox(),viewport=page.viewportSize();
 assert.ok(size.width>=viewport.width-3&&size.height>=viewport.height-3,JSON.stringify(size));
 await page.setViewportSize({width:390,height:844});
 const nav=stage.locator('.present-nav');
 assert.ok(await stage.evaluate(el=>el.clientWidth===innerWidth&&el.clientHeight===innerHeight));
 assert.ok(await nav.evaluate(el=>el.scrollWidth<=el.clientWidth&&el.getBoundingClientRect().bottom<=innerHeight+1));
 await navButton('Fensteransicht beenden').click();
 await navButton('Vollbild').click();
 await navButton('Fensteransicht beenden').waitFor();
 await page.setViewportSize(viewport);
 await page.keyboard.press('Escape');
 await navButton('Vollbild').waitFor();
 await click('Dialog schließen');
 await stage.waitFor({state:'hidden'});
 assert.equal(await label('Sprechernotizen').inputValue(),'Sprechertext');
 console.log('PASS presentation keyboard, private notes and fullscreen fallback');
 await click('Datei');await save('Folien (.html)','slides.html');
 const html=await readFile(root+'slides.html','utf8');
 assert.match(html,/color:#000000;background:#ffffff/i);
 assert.ok(!html.includes('Sprechertext'));
 const notesWarning=page.waitForEvent('dialog',d=>d.message().includes('enthält Sprechernotizen.'));
 await click('Datei');await save(/PowerPoint/,'new.pptx');await notesWarning;
 await click('Datei');await save('Folien als PDF (.pdf)','slides.pdf');
 const pdfErrors=await page.evaluate(async()=>{
  const {slidesPdf}=await import('./assets/page-pdf.js');
  const errors=[];
  for(const text of ['X'.repeat(200),'\u{10ffff}']){
   try{await slidesPdf('Test',[{color:'#000000',title:'Test',text}]);errors.push('download');}
   catch(e){errors.push(e.message);}
  }
  return errors;
 });
 assert.match(pdfErrors[0],/Folie 1 .*passt nicht/);
 assert.match(pdfErrors[1],/Folie 1 .*PDF-Schrift/);
 console.log('PASS Slides edit, copy, new presentation and PDF export limits');
 phase='Slide visibility';
 {
  await start('Slides');
  const pages=page.locator('.page-list button');
  const title=label('Folientitel');
  await title.fill('Anfang');
  await click('Folie ausblenden');
  await page.getByText('Mindestens eine Folie muss sichtbar bleiben.').waitFor();
  await click('Folie hinzufügen');await title.fill('Reserve');
  await label('Inhalt').fill('Nur intern');await label('Sprechernotizen').fill('Geheimer Hinweis');
  await click('Folie ausblenden');
  assert.match(await pages.nth(1).innerText(),/Ausgeblendet/);
  await click('Rückgängig');assert.equal(await pages.nth(1).innerText(),'Reserve');
  await click('Wiederholen');
  await pages.first().click();await click('Löschen');
  await page.getByText('Bitte zuerst eine andere Folie einblenden.').waitFor();
  await pages.nth(1).click();await click('Folie hinzufügen');await title.fill('Ende');
  await label('Sprechernotizen').fill('Private Schlussnotiz');
  await page.locator('#save-state').filter({hasText:'Lokal gespeichert'}).waitFor();
  await page.reload();await page.locator('.file-open').first().click();
  assert.deepEqual(await pages.allTextContents(),['Anfang','Ausgeblendet · Reserve','Ende']);
  await pages.nth(1).click();
  assert.equal(await label('Sprechernotizen').inputValue(),'Geheimer Hinweis');
  await click('Präsentieren');
  const show=page.locator('.present-dialog .presentation');
  await show.waitFor();
  assert.equal(await show.locator('h2').innerText(),'Ende');
  await page.keyboard.press('ArrowLeft');
  assert.equal(await show.locator('h2').innerText(),'Anfang');
  await page.keyboard.press('ArrowRight');
  assert.equal(await show.locator('h2').innerText(),'Ende');
  assert.match(await show.innerText(),/2 \/ 2/);
  const privateView=await openSpeaker();
  await privateView.getByRole('button',{name:'Notizen anzeigen'}).click();
  await privateView.keyboard.press('Home');
  assert.equal(await show.locator('h2').innerText(),'Anfang');
  assert.match(await privateView.locator('main p').innerText(),/Ende/);
  assert.doesNotMatch(await privateView.locator('body').textContent(),/Reserve|Nur intern|Geheimer Hinweis/);
  const closed=privateView.waitForEvent('close');
  await page.bringToFront();
  await click('Dialog schließen');
  await closed;
  await page.evaluate(()=>window.dispatchEvent(new Event('beforeprint')));
  assert.deepEqual(await page.locator('.print-pages h2').allTextContents(),['Anfang','Ende']);
  await click('Datei');await save('Folien (.html)','audience.html');
  assert.doesNotMatch(await readFile(root+'audience.html','utf8'),/Reserve|Nur intern|Geheimer Hinweis/);
  await click('Datei');await save('Folien als PDF (.pdf)','audience.pdf');
  await click('Datei');await save('PPTX für Publikum (.pptx)','audience.pptx');
  const warning=page.waitForEvent('dialog',d=>d.message().includes('ausgeblendete Folien und Sprechernotizen'));
  await click('Datei');await save(/PowerPoint/,'hidden-native.pptx');await warning;
  await open('hidden-native.pptx');
  const select=label('Folie');
  await select.selectOption('1');
  assert.match(await select.locator('option:checked').textContent(),/Ausgeblendet/);
  await click('Folie einblenden');
  await save('PPTX-Kopie herunterladen','shown.pptx');
  await click('Folie ausblenden');
  await save('PPTX-Kopie herunterladen','restored-hidden.pptx');
  await label('Text 1').fill('Reserve neu');
  await click('Folie nach vorne');
  await select.selectOption('1');await click('Folie ausblenden');
  await select.selectOption('2');assert.ok(await button('Folie ausblenden').isDisabled());
  await save('PPTX-Kopie herunterladen','moved-hidden.pptx');
  await click('Schließen');await open('moved-hidden.pptx');
  assert.match(await select.locator('option:checked').textContent(),/Ausgeblendet.*Reserve neu/);
  assert.equal(await label('Notiz 1').inputValue(),'Geheimer Hinweis');
  await click('Schließen');
  console.log('PASS hidden slide history, print, audience, HTML, PDF and editable PPTX copies');
 }
 phase='Native slide labels';
 {
  await start('Slides');
  await label('Folientitel').fill('Regionen');await label('Inhalt').fill('Sommer');
  await label('Sprechernotizen').fill('Internes Textfeld');
  const overlay=page.locator('.editor-stage .slide-labels text');
  await click('Textfelder');
  await label('Text im Feld').fill('Grüße <Tirol> & Wien');
  await label('Links (pt)').fill('850');await click('Textfeld übernehmen');
  await page.getByText(/Das Feld muss auf die Folie/).waitFor();
  await label('Links (pt)').fill('100');await label('Oben (pt)').fill('400');
  await page.locator('.label-board').press('Shift+ArrowRight');
  await click('Textfeld übernehmen');
  assert.equal(await overlay.textContent(),'Grüße <Tirol> & Wien');
  assert.equal(await page.locator('.editor-stage .slide-labels g').getAttribute('transform'),'translate(110 400)');
  await click('Rückgängig');assert.equal(await overlay.count(),0);
  await click('Wiederholen');assert.equal(await overlay.count(),1);
  const layout=async(node,anchor,x,underline)=>{
   assert.equal(await node.getAttribute('text-anchor'),anchor);
   assert.equal(await node.getAttribute('x'),String(x));
   assert.equal(await node.getAttribute('text-decoration'),underline?'underline':null);
  };
  await layout(overlay,'middle',180,false);
  await click('Textfelder');
  await label('Textausrichtung').selectOption('left');
  await label('Unterstreichung').selectOption('single');
  await layout(page.locator('.label-board text'),'start',10,true);
  await click('Textfeld übernehmen');
  await layout(overlay,'start',10,true);
  await click('Rückgängig');await layout(overlay,'middle',180,false);
  await click('Wiederholen');await layout(overlay,'start',10,true);
  const box=page.locator('.editor-stage .movable-labels g').first();
  const position=()=>box.getAttribute('transform');
  const dragLabel=async cancel=>{
   const target=await box.evaluate(el=>{
    const svg=el.ownerSVGElement;
    svg.scrollIntoView({block:'center'});
    const {x,y}=new DOMPoint(940,4).matrixTransform(svg.getScreenCTM());
    return {x,y};
   });
   const rect=await box.boundingBox();
   await page.mouse.move(rect.x+rect.width/2,rect.y+rect.height/2);
   await page.mouse.down();
   await page.mouse.move(target.x,target.y,{steps:5});
   await page.locator('.movable-labels g.moving').waitFor();
   assert.equal(await position(),'translate(600 0)');
   if(cancel)await page.keyboard.press('Escape');
   await page.mouse.up();
   assert.equal(await box.evaluate(el=>el.classList.contains('moving')),false);
  };
  await dragLabel(true);
  assert.equal(await position(),'translate(110 400)');
  await dragLabel(false);
  await click('Rückgängig');assert.equal(await position(),'translate(110 400)');
  await click('Wiederholen');assert.equal(await position(),'translate(600 0)');
  await box.press('Shift+ArrowLeft');await box.press('Shift+ArrowDown');
  assert.equal(await position(),'translate(590 10)');
  await click('Textfelder');await label('Textfeld auswählen').selectOption('new');
  assert.equal(await label('Textausrichtung').inputValue(),'center');
  assert.equal(await label('Unterstreichung').inputValue(),'none');
  await label('Textausrichtung').selectOption('right');
  await label('Text im Feld').fill('Zweite Zeile');await label('Oben (pt)').fill('470');
  await label('Feldfarbe').selectOption('127456');await click('Textfeld übernehmen');
  assert.equal(await overlay.count(),2);
  const groups=page.locator('.editor-stage .slide-labels g');
  const second=groups.nth(1);
  await second.dblclick();
  const field=label('Text im Feld');
  await field.waitFor();
  assert.equal(await field.inputValue(),'Zweite Zeile');
  assert.deepEqual(await field.evaluate(el=>[document.activeElement===el,el.selectionStart,el.selectionEnd]),
   [true,0,'Zweite Zeile'.length],'Direct edit selects the full label');
  await page.keyboard.insertText('Kopie');
  await click('Als Kopie einfügen');
  assert.equal(await overlay.count(),3);
  assert.equal(await overlay.nth(1).textContent(),'Zweite Zeile');
  assert.equal(await overlay.last().textContent(),'Kopie');
  await layout(overlay.last(),'end',350,false);
  assert.equal(await groups.last().getAttribute('transform'),'translate(60 422)');
  assert.ok(await groups.last().evaluate(el=>document.activeElement===el),'Copied label receives focus');
  await groups.last().press('F2');
  for(const [draft,warning] of [['i'.repeat(79)+'🌲',/80/],['Nord\nSüd',/eine Zeile/]]){
   await field.fill(draft);
   await field.press('Enter');
   assert.equal(await field.inputValue(),draft);
   assert.equal(await field.getAttribute('aria-invalid'),'true');
   assert.match(await page.locator('.slide-label-form p').innerText(),warning);
   assert.ok(await button('Als Kopie einfügen').isDisabled());
   assert.equal(await overlay.last().textContent(),'Kopie');
  }
  assert.ok(await field.evaluate(el=>{
   el.dispatchEvent(new CompositionEvent('compositionstart',{bubbles:true}));
   el.value='候補';
   el.dispatchEvent(new Event('input',{bubbles:true}));
   el.form.requestSubmit();
   const protectedEdit=el.isConnected&&el.closest('dialog').open&&el.form.querySelector('button').disabled;
   el.dispatchEvent(new CompositionEvent('compositionend',{bubbles:true}));
   return protectedEdit;
  }));
  assert.equal(await overlay.last().textContent(),'Kopie');
  await field.fill('Nachtrag');await field.press('Enter');
  assert.equal(await overlay.last().textContent(),'Nachtrag');
  await groups.last().press('Enter');
  await field.fill('Entwurf');
  const protectedDraft=await field.evaluate(async el=>{
   const dialog=el.closest('dialog');
   el.dispatchEvent(new CompositionEvent('compositionstart',{bubbles:true,data:'候'}));
   const prevented=!el.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true}));
   el.dispatchEvent(new CompositionEvent('compositionend',{bubbles:true,data:''}));
   await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
   return [dialog.open,prevented,el.value,el.isConnected,el.getBoundingClientRect().width>0];
  });
  assert.deepEqual(protectedDraft,[true,true,'Entwurf',true,true],'Escape during label composition '+JSON.stringify(protectedDraft));
  await field.waitFor({state:'visible'});
  await field.press('Escape');
  await field.waitFor({state:'hidden'});
  assert.equal(await overlay.last().textContent(),'Nachtrag');
  const grip=groups.last().getByRole('slider',{name:'Breite Textfeld 3 in Punkt'});
  const checkWidth=async width=>{
   assert.equal(await grip.getAttribute('aria-valuenow'),String(width));
   assert.equal(await groups.last().locator('rect').getAttribute('width'),String(width));
   await layout(overlay.last(),'end',width-10,false);
   assert.equal(await groups.last().getAttribute('transform'),'translate(60 422)');
   assert.equal(await groups.nth(1).locator('rect').getAttribute('width'),'360');
  };
  for(const cancel of [true,false]){
   await grip.focus();
   await grip.scrollIntoViewIfNeeded();
   const hit=await grip.boundingBox();
   await page.mouse.move(hit.x+hit.width/2,hit.y+hit.height/2);
   await page.mouse.down();
   await page.mouse.move(hit.x+hit.width/2+40,hit.y+hit.height/2,{steps:4});
   const preview=Number(await grip.getAttribute('aria-valuenow'));
   assert.ok(preview>360);
   if(cancel)await page.keyboard.press('Escape');
   await page.mouse.up();
   await checkWidth(cancel?360:preview);
   if(!cancel){await click('Rückgängig');await checkWidth(360);}
  }
  await grip.press('Home');
  const minimum=Number(await grip.getAttribute('aria-valuemin'));
  assert.ok(minimum>60&&minimum<360);
  await checkWidth(minimum);
  await grip.press('End');await checkWidth(900);
  await click('Rückgängig');await checkWidth(minimum);
  await click('Rückgängig');await checkWidth(360);
  await grip.press('Shift+ArrowRight');await checkWidth(370);
  await click('Rückgängig');await checkWidth(360);
  await click('Wiederholen');await checkWidth(370);
  await click('Datei');await save(/PowerPoint/,'labels-width.pptx');
  await click('Datei');await save('Folien als PDF (.pdf)','labels-width.pdf');
  await click('Start');await click('Rückgängig');await checkWidth(360);
  await click('Datei');await save(/PowerPoint/,'labels-duplicate.pptx');
  await click('Datei');await save('Folien als PDF (.pdf)','labels-duplicate.pdf');
  await click('Start');
  await click('Rückgängig');assert.equal(await overlay.last().textContent(),'Kopie');
  await click('Rückgängig');assert.equal(await overlay.count(),2);
  await click('Wiederholen');assert.equal(await overlay.last().textContent(),'Kopie');
  await click('Rückgängig');assert.equal(await overlay.count(),2);
  await click('Duplizieren');
  await click('Textfelder');await click('Textfeld entfernen');
  assert.equal(await overlay.count(),1);
  await click('Folientabelle');await label('Tabellendaten').fill('Ort\tGäste\nGraz\t012');await click('Tabelle übernehmen');
  await click('Duplizieren'); // A third-slide table would otherwise collide with text box ID 4.
  await page.locator('#save-state').filter({hasText:'Lokal gespeichert'}).waitFor();
  await page.reload();await page.locator('.file-open').first().click();
  assert.equal(await overlay.count(),2);
  assert.equal(await position(),'translate(590 10)');
  await layout(overlay.first(),'start',10,true);
  await layout(overlay.last(),'end',350,false);
  await click('Präsentieren');
  await layout(page.locator('.slide-content .slide-labels text').first(),'start',10,true);
  assert.equal(await page.locator('.slide-content .movable-labels').count(),0);
  assert.equal(await page.locator('.slide-content .slide-labels text').count(),2);
  await click('Weiter');assert.equal(await page.locator('.slide-content .slide-labels text').count(),1);
  await click('Dialog schließen');
  await click('Datei');await save(/PowerPoint/,'labels.pptx');
  await click('Datei');await save('Folien als PDF (.pdf)','labels.pdf');
  await click('Datei');await save('Folien (.html)','labels.html');
  const html=await readFile(root+'labels.html','utf8');
  assert.ok(html.includes('text-anchor="start"')&&html.includes('text-anchor="end"')&&html.includes('text-decoration="underline"'));
  assert.ok(html.includes('translate(590 10)')&&!html.includes('movable-labels'));
  assert.ok(html.includes('Grüße &lt;Tirol&gt; &amp; Wien')&&!html.includes('Internes Textfeld'));
  await open('labels.pptx');await button('Textfeld 3').first().waitFor();
  await click('Textfeld einfügen');await page.keyboard.insertText('Nachtrag');
  await save('PPTX-Kopie herunterladen','labels-edited.pptx');
  await click('Schließen');
  console.log('PASS native text fields, history, copy, table, presentation, reload and editable exports');
 }
 phase='Native slide typefaces';
 {
  await start('Slides');
  const styles=['Regular','Bold','Italic','BoldItalic'];
  const overlay=page.locator('.editor-stage .slide-labels text');
  const check=async(node,style)=>{
   assert.match(await node.getAttribute('font-family'),/Liberation Sans/);
   assert.equal(await node.getAttribute('font-weight'),style.includes('Bold')?'bold':null);
   assert.equal(await node.getAttribute('font-style'),style.includes('Italic')?'italic':null);
  };
  for(const [index,style] of styles.entries()){
   await click('Textfelder');
   if(index)await label('Textfeld auswählen').selectOption('new');
   assert.equal(await label('Schriftschnitt').inputValue(),'default');
   await label('Text im Feld').fill('Grüße '+style);
   await label('Oben (pt)').fill(String(240+index*60));
   await label('Schriftschnitt').selectOption(style);
   await check(page.locator('.label-board text').last(),style);
   await click('Textfeld übernehmen');
   await check(overlay.last(),style);
  }
  await click('Rückgängig');assert.equal(await overlay.count(),3);
  await click('Wiederholen');await check(overlay.last(),'BoldItalic');
  await page.locator('#save-state').filter({hasText:'Lokal gespeichert'}).waitFor();
  await page.reload();await page.locator('.file-open').first().click();
  await click('Textfelder');
  for(const [index,style] of styles.entries()){
   await label('Textfeld auswählen').selectOption({index});
   assert.equal(await label('Schriftschnitt').inputValue(),style);
   await check(overlay.nth(index),style);
  }
  await click('Textfeld übernehmen');
  await click('Datei');await save(/PowerPoint/,'faces.pptx');
  await click('Datei');await save('Folien als PDF (.pdf)','faces.pdf');
  await click('Datei');await save('Folien (.html)','faces.html');
  const html=await readFile(root+'faces.html','utf8');
  assert.equal((html.match(/font-weight="bold"/g)??[]).length,2);
  assert.equal((html.match(/font-style="italic"/g)??[]).length,2);
  // DejaVu Sans contains the snowman, the packaged bold face does not.
  const missing=await page.evaluate(async()=>{
   const {slidesPdf}=await import('./assets/page-pdf.js');
   const field={text:'☃',x:20,y:60,width:200,size:20,face:'Bold',color:'175AA6'};
   try{await slidesPdf('Test',[{title:'',text:'',color:'#ffffff',labels:[field]}]);}
   catch(error){return error.message;}
  });
  assert.match(missing,/Folie 1 .*☃.*fehlt in der PDF-Schrift/);
  await open('faces.pptx');await button('Textfeld 3').first().waitFor();
  await click('Textfeld einfügen');await page.keyboard.insertText('Nachtrag');
  await save('PPTX-Kopie herunterladen','faces-edited.pptx');
  await click('Schließen');
  console.log('PASS native font styles, history, reload, HTML, PDF and editable PPTX');
 }
 phase='Native slide label order';
 {
  await start('Slides');
  const overlay=page.locator('.editor-stage .slide-labels text');
  const preview=page.locator('.label-board text');
  const order=label('Textfeldebene');
  const blue='Blaue Fläche',green='Grüne Fläche';
  await click('Textfelder');
  assert.ok(await order.isDisabled());
  await label('Text im Feld').fill(blue);
  await click('Textfeld übernehmen');
  await click('Textfelder');await label('Textfeld auswählen').selectOption('new');
  await label('Text im Feld').fill(green);
  await label('Links (pt)').fill('250');await label('Oben (pt)').fill('470');
  await label('Feldfarbe').selectOption('127456');
  assert.equal(await order.inputValue(),'1');
  await order.selectOption('0');
  assert.deepEqual(await preview.allTextContents(),[green,blue]);
  assert.equal(await page.locator('.label-board .current-label').getAttribute('x'),'250');
  await click('Textfeld übernehmen');
  assert.deepEqual(await overlay.allTextContents(),[green,blue]);
  await click('Textfelder');await order.selectOption('1');
  assert.deepEqual(await preview.allTextContents(),[blue,green]);
  await click('Dialog schließen');
  assert.deepEqual(await overlay.allTextContents(),[green,blue]);
  await click('Textfelder');await order.selectOption('1');
  await label('Text im Feld').fill('Grün vorne');
  await click('Textfeld übernehmen');
  const final=[blue,'Grün vorne'];
  assert.deepEqual(await overlay.allTextContents(),final);
  await click('Rückgängig');assert.deepEqual(await overlay.allTextContents(),[green,blue]);
  await click('Wiederholen');assert.deepEqual(await overlay.allTextContents(),final);
  await page.locator('#save-state').filter({hasText:'Lokal gespeichert'}).waitFor();
  await page.reload();await page.locator('.file-open').first().click();
  assert.deepEqual(await overlay.allTextContents(),final);
  await click('Präsentieren');
  assert.deepEqual(await page.locator('.slide-content .slide-labels text').allTextContents(),final);
  await click('Dialog schließen');
  await click('Datei');await save(/PowerPoint/,'label-order.pptx');
  await click('Datei');await save('Folien als PDF (.pdf)','label-order.pdf');
  await click('Datei');await save('Folien (.html)','label-order.html');
  const html=await readFile(root+'label-order.html','utf8');
  assert.ok(html.includes(blue)&&html.indexOf(blue)<html.indexOf('Grün vorne')&&!html.includes('current-label'));
  console.log('PASS text field paint order in preview, history, reload, presentation and HTML');
 }
 phase='PPTX reference sizes';
 {
  await open('align-input.pptx');
  const dialog=page.getByRole('dialog',{name:/PPTX bearbeiten/});
  const action=name=>dialog.getByRole('button',{name,exact:true});
  const objects=label('Folienobjekt'),target=label('Ausrichten an'),axis=label('Maße des Bezugsobjekts');
  const match=action('Größe übernehmen'),undo=action('Rückgängig'),redo=action('Wiederholen');
  const size=async(w,h)=>{
   assert.equal(Math.round(Number(await label('Formbreite (cm)').inputValue())*360000),w);
   assert.equal(Math.round(Number(await label('Formhöhe (cm)').inputValue())*360000),h);
  };
  await objects.selectOption({index:1});
  const selected=dialog.locator('.position-map button[aria-pressed=true]');
  await selected.evaluate(el=>el.scrollIntoView({block:'center'}));
  const rect=await selected.boundingBox();
  const left=await label('Links (cm)').inputValue();
  await page.mouse.move(rect.x+rect.width/2,rect.y+rect.height/2);
  await page.mouse.down();
  await page.mouse.move(rect.x+rect.width/2-30,rect.y+rect.height/2,{steps:4});
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('NumpadAdd');
  await page.keyboard.press('Escape');
  await page.mouse.up();
  assert.ok(await dialog.isVisible(),'Escape during drag closed the PPTX editor');
  assert.equal(await label('Links (cm)').inputValue(),left);
  assert.ok(await undo.isDisabled());
  await selected.press('NumpadAdd');await size(2880360,1440180);
  await save('PPTX-Kopie herunterladen','size-keys.pptx');
  await undo.click();await size(2743200,1371600);
  await redo.click();await size(2880360,1440180);
  await selected.press('Minus');await size(2743200,1371600);
  const grip=dialog.locator('.position-grip');
  async function dragGrip(cancel){
   await grip.evaluate(el=>el.scrollIntoView({block:'center'}));
   const {x,y,width,height}=await grip.boundingBox();
   const board=await dialog.locator('.position-map').boundingBox();
   await page.mouse.move(x+width/2,y+height/2);
   await page.mouse.down();
   await page.mouse.move(x+width/2+board.width*0.17,y+height/2,{steps:5});
   await size(2743200,1371600);
   if(cancel)await page.keyboard.press('Escape');
   await page.mouse.up();
  }
  await dragGrip(true);await size(2743200,1371600);
  await undo.click();await size(2880360,1440180);
  await undo.click();await size(2743200,1371600);
  assert.ok(await undo.isDisabled());
  await dragGrip(false);await size(3657600,1828800);
  await selected.press('NumpadAdd');await size(3657600,1828800);
  await undo.click();await size(2743200,1371600);
  await redo.click();await size(3657600,1828800);
  await save('PPTX-Kopie herunterladen','size-grip.pptx');
  await undo.click();await size(2743200,1371600);
  assert.ok(await axis.isHidden());
  await target.selectOption('0');
  await axis.selectOption('width');await match.click();
  await size(1143000,1371600);
  assert.ok(await match.isDisabled());
  await undo.click();await size(2743200,1371600);
  await target.selectOption('0');
  await axis.selectOption('height');await match.click();
  await size(2743200,825500);
  await undo.click();await size(2743200,1371600);
  await target.selectOption('0');
  await axis.selectOption('both');await match.click();
  await size(1143000,825500);
  await undo.click();await size(2743200,1371600);
  await save('PPTX-Kopie herunterladen','size-restored.pptx');
  await redo.click();await size(1143000,825500);
  await save('PPTX-Kopie herunterladen','size-caption.pptx');
  await undo.click();
  await objects.selectOption({index:0});
  await target.selectOption('1');
  assert.ok(await axis.locator('option[value="both"]').isDisabled());
  await axis.selectOption('width');await match.click();
  assert.equal(await label('Größe (%)').inputValue(),'240');
  await save('PPTX-Kopie herunterladen','size-picture.pptx');
  await undo.click();
  await label('Links (cm)').fill('21');await label('Links (cm)').press('Tab');
  await target.selectOption('1');await axis.selectOption('width');
  assert.ok(await match.isDisabled());
  await dialog.getByText(/Die Zielgröße liegt außerhalb/).waitFor();
  await undo.click();assert.equal(await label('Links (cm)').inputValue(),'2.54');
  await click('Schließen');await open('size-caption.pptx');
  await objects.selectOption({index:1});await size(1143000,825500);
  await click('Schließen');await open('size-picture.pptx');
  assert.equal(await label('Größe (%)').inputValue(),'100');
  await target.selectOption('1');await axis.selectOption('width');
  assert.ok(await match.isDisabled());
  await click('Schließen');
  await open('size-keys.pptx');
  await objects.selectOption({index:1});await size(2880360,1440180);
  await click('Schließen');
  const locks=await page.evaluate(async()=>{
   const {positionPanel}=await import('./assets/slide-position.js');
   const xml=s=>new DOMParser().parseFromString(s,'application/xml');
   const ns='xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"';
   const manifest=xml('<p:presentation '+ns+'><p:sldSz cx="9000000" cy="5000000"/></p:presentation>');
   const shape=(lock,w,h)=>'<p:sp><p:nvSpPr><p:cNvSpPr><a:spLocks '+lock+'/></p:cNvSpPr></p:nvSpPr>'+
    '<p:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="'+w+'" cy="'+h+'"/></a:xfrm><a:prstGeom prst="rect"/></p:spPr></p:sp>';
   return ['noResize="1"','noChangeAspect="true"',''].map(lock=>{
    const slide={xml:xml('<p:sld '+ns+'><p:cSld><p:spTree>'+shape(lock,200,100)+shape('',300,250)+'</p:spTree></p:cSld></p:sld>')};
    let changes=0;
    const panel=positionPanel(manifest,slide,()=>changes++);
    const target=panel.querySelector('[aria-label="Ausrichten an"]'),axis=panel.querySelector('[aria-label="Maße des Bezugsobjekts"]');
    target.value='1';target.onchange();axis.value='height';axis.onchange();
    const match=Array.from(panel.querySelectorAll('button')).find(b=>b.textContent==='Größe übernehmen');
    match.click();
    const ext=slide.xml.getElementsByTagNameNS('*','ext')[0];
    if(panel.querySelector('.position-grip').hidden!==axis.hidden)throw Error('Incorrect resize lock');
    const button=panel.querySelector('.position-map button');
    for(const options of [{ctrlKey:true},{metaKey:true},{altKey:true},{isComposing:true}]){
     if(!button.dispatchEvent(new KeyboardEvent('keydown',{key:'+',cancelable:true,...options})))
      throw Error('Intercepted modified resize shortcut');
    }
    const before=[axis.hidden,axis.options[2].disabled,changes,ext.getAttribute('cx'),ext.getAttribute('cy')];
    button.dispatchEvent(new KeyboardEvent('keydown',{key:'+'}));
    return [...before,changes,ext.getAttribute('cx'),ext.getAttribute('cy')];
   });
  });
  assert.deepEqual(locks,[[true,true,0,'200','100',0,'200','100'],[false,true,1,'500','250',2,'525','263'],[false,false,1,'200','250',2,'210','263']]);
  console.log('PASS PPTX reference width, height, combined size, picture ratio, bounds, history and reopen');
 }
 phase='PPTX reference alignment';
 {
  await open('align-input.pptx');
  const dialog=page.getByRole('dialog',{name:/PPTX bearbeiten/});
  const action=name=>dialog.getByRole('button',{name,exact:true});
  const target=label('Ausrichten an'),mode=label('Ausrichtung auf der Folie');
  const apply=action('Ausrichten'),undo=action('Rückgängig'),redo=action('Wiederholen');
  const position=async(x,y)=>{
   assert.ok(Math.abs(Number(await label('Links (cm)').inputValue())-x/360000)<0.0001);
   assert.ok(Math.abs(Number(await label('Oben (cm)').inputValue())-y/360000)<0.0001);
  };
  await label('Folienobjekt').selectOption({index:1});
  assert.equal(await target.inputValue(),'slide');
  assert.ok(await target.locator('option').nth(2).isDisabled());
  await target.selectOption('0');
  const gap=label('Abstand (cm)');
  assert.ok(await gap.isHidden());
  await mode.selectOption('before');
  assert.ok(await apply.isDisabled());
  await mode.selectOption('after');
  for(const bad of ['','-0.1','100']){
   await gap.fill(bad);assert.ok(await apply.isDisabled());
   assert.ok(await undo.isDisabled());
  }
  await gap.fill('0');await apply.click();await position(2057400,1555750);
  await undo.click();await position(5486400,3657600);
  await target.selectOption('0');await mode.selectOption('after');
  await gap.fill('0.5');await apply.click();await position(2237400,1555750);
  await save('PPTX-Kopie herunterladen','align-after.pptx');
  await mode.selectOption('above');await apply.click();await position(114300,277200);
  await save('PPTX-Kopie herunterladen','align-above.pptx');
  await mode.selectOption('below');await apply.click();await position(114300,2834300);
  await save('PPTX-Kopie herunterladen','align-below.pptx');
  await target.selectOption('slide');
  assert.equal(await mode.inputValue(),'center');
  assert.ok(await gap.isHidden());
  await undo.click();await position(114300,277200);
  await redo.click();await position(114300,2834300);
  for(let i=0;i<3;i++)await undo.click();
  await position(5486400,3657600);
  await label('Folienobjekt').selectOption({index:0});
  await target.selectOption('1');await mode.selectOption('before');
  await gap.fill('0.5');await apply.click();await position(4163400,3930650);
  await save('PPTX-Kopie herunterladen','align-before.pptx');
  await undo.click();await position(914400,1828800);
  await label('Folienobjekt').selectOption({index:1});
  await target.selectOption('0');
  await mode.selectOption('right');
  assert.ok(await apply.isDisabled());
  await dialog.getByText(/über den Folienrand verschieben/).waitFor();
  assert.ok(await undo.isDisabled());
  await mode.selectOption('left');await apply.click();
  await position(914400,3657600);
  await mode.selectOption('middleY');await apply.click();
  await position(914400,1555750);
  await save('PPTX-Kopie herunterladen','align-object.pptx');
  await undo.click();await position(914400,3657600);
  await redo.click();await position(914400,1555750);
  await undo.click();await undo.click();
  await save('PPTX-Kopie herunterladen','align-restored.pptx');
  await label('Folienobjekt').selectOption({index:0});
  await target.selectOption('1');await mode.selectOption('center');await apply.click();
  await position(6286500,3930650);
  await label('Folienobjekt').selectOption({index:1});
  assert.equal(await target.inputValue(),'slide');
  await click('Schließen');
  await open('align-object.pptx');
  await label('Folienobjekt').selectOption({index:1});await position(914400,1555750);
  await click('Schließen');
  await open('align-below.pptx');
  await label('Folienobjekt').selectOption({index:1});await position(114300,2834300);
  await click('Schließen');
  console.log('PASS PPTX reference alignment, gap on four sides, bounds, history and reopen');
 }
 phase='PPTX object order';
 {
  await open('label-order.pptx');
  const dialog=page.getByRole('dialog',{name:/PPTX bearbeiten/});
  const action=name=>dialog.getByRole('button',{name,exact:true});
  const front=action('Eine Ebene nach vorne'),back=action('Eine Ebene nach hinten');
  const undo=action('Rückgängig'),redo=action('Wiederholen');
  const objects=dialog.locator('.position-map button');
  await objects.nth(3).waitFor();
  const order=async(first,second)=>{
   assert.deepEqual((await objects.allTextContents()).slice(-2),[first,second]);
   assert.equal(await label('Text 1').inputValue(),first);
   assert.equal(await label('Text 2').inputValue(),second);
  };
  const blue='Blaue Fläche',green='Grün vorne';
  await order(blue,green);
  await label('Folienobjekt').selectOption({index:3});
  assert.ok(await front.isDisabled());
  await back.click();
  await order(green,blue);
  assert.equal(await objects.nth(2).getAttribute('aria-pressed'),'true');
  await save('PPTX-Kopie herunterladen','layers-reversed.pptx');
  await undo.click();await order(blue,green);
  assert.ok(await undo.isDisabled());
  await save('PPTX-Kopie herunterladen','layers-original.pptx');
  await redo.click();await order(green,blue);
  await front.click();await order(blue,green);
  await click('Textfeld einfügen');
  await page.keyboard.insertText('Mitte');
  await back.click();
  assert.deepEqual((await objects.allTextContents()).slice(-3),[blue,'Mitte',green]);
  await click('Letztes neues Textfeld entfernen');await order(blue,green);
  await undo.click();
  assert.deepEqual((await objects.allTextContents()).slice(-3),[blue,'Mitte',green]);
  await redo.click();await order(blue,green);
  await undo.click();
  await label('Text 2').fill('Mitte geändert');
  await save('PPTX-Kopie herunterladen','layers-inserted.pptx');
  await click('Schließen');
  await open('layers-inserted.pptx');
  await objects.nth(4).waitFor();
  assert.deepEqual((await objects.allTextContents()).slice(-3),[blue,'Mitte geändert',green]);
  await click('Schließen');
  await open('input.pptx');
  await click('Form einfügen');
  await back.click();
  assert.deepEqual(await objects.allTextContents(),['Form 1','Bild 2']);
  assert.ok(await back.isDisabled());
  await save('PPTX-Kopie herunterladen','layers-picture.pptx');
  await click('Schließen');
  const blocked=await page.evaluate(async()=>{
   const {positionPanel}=await import('./assets/slide-position.js');
   const xml=s=>new DOMParser().parseFromString(s,'application/xml');
   const ns='xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"';
   const manifest=xml('<p:presentation '+ns+'><p:sldSz cx="9000000" cy="5000000"/></p:presentation>');
   const shape=(id,extra='')=>'<p:sp><p:nvSpPr><p:cNvPr id="'+id+'"/>'+extra+'</p:nvSpPr><p:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="500000" cy="500000"/></a:xfrm></p:spPr></p:sp>';
   const disabled=(middle='',end='',id=3)=>{
    const slide={xml:xml('<p:sld '+ns+'><p:cSld><p:spTree>'+shape(1)+middle+shape(id)+'</p:spTree></p:cSld>'+end+'</p:sld>')};
    const panel=positionPanel(manifest,slide,()=>{});
    return [...panel.querySelectorAll('button')].find(b=>b.textContent==='Eine Ebene nach vorne').disabled;
   };
   return [disabled(),disabled('<p:grpSp/>'),disabled('<p:graphicFrame/>'),disabled(shape(2,'<p:nvPr><p:ph/></p:nvPr>')),
    disabled(shape(2,'<p:cNvSpPr><a:spLocks noMove="1"/></p:cNvSpPr>')),disabled('','<p:timing/>'),disabled('','',1),
    disabled(shape(2,'<p:cNvSpPr><a:spLocks noSelect=" true "/></p:cNvSpPr>')),
    disabled(shape(2,'<p:cNvSpPr><a:spLocks noMove="false"/></p:cNvSpPr>'))];
  });
  assert.deepEqual(blocked,[false,true,true,true,true,true,true,true,false]);
  console.log('PASS PPTX adjacent layer swap, text binding, removal, history and reopen');
 }
 async function resizeObject(free,picture){
  const grip=free.getByRole('slider',{name:picture?'Bildgröße in Prozent':'Formgröße in Prozent'});
  const check=async percent=>{
   assert.equal(await grip.getAttribute('aria-valuenow'),String(percent));
   // Firefox includes the focus stroke in client bounds. Measure the SVG geometry
   // in slide units, independent of the editor's visual feedback and zoom.
   const [width,height]=await free.locator(picture?'image':'path').evaluate(el=>{
    const box=el.getBBox();
    const scale=el.getScreenCTM().a/el.ownerSVGElement.getScreenCTM().a;
    return [box.width*scale,box.height*scale];
   });
   assert.ok(Math.abs(width-368*percent/100)<0.01,JSON.stringify({width,percent,picture}));
   assert.ok(Math.abs(height-(picture?184:276)*percent/100)<0.01,JSON.stringify({height,percent,picture}));
  };
  await check(50);
  for(const cancel of [true,false]){
   const [start,end]=await grip.evaluate(el=>{
    el.ownerSVGElement.scrollIntoView({block:'center'});
    const {x,y,width,height}=el.getBoundingClientRect();
    const scale=el.getScreenCTM().a;
    return [[x+width/2,y+height/2],[x+width/2+92*scale,y+height/2+55*scale]];
   });
   await page.mouse.move(...start);await page.mouse.down();await page.mouse.move(...end,{steps:5});
   await check(75);
   if(cancel)await page.keyboard.press('Escape');
   await page.mouse.up();
   await check(cancel?50:75);
  }
  await click('Rückgängig');await check(50);
  await click('Wiederholen');await check(75);
  await grip.press('ArrowUp');await check(100);
  await grip.press('ArrowLeft');await check(75);
  if(picture){
   await page.locator('#save-state').filter({hasText:'Lokal gespeichert'}).waitFor();
   await page.reload();await page.locator('.file-open').first().click();
   await check(75);
  }
  await click('Datei');await save(/PowerPoint/,picture?'resize-image.pptx':'resize-shape.pptx');
  await click('Start');
  await grip.press('Home');await check(50);
  console.log('PASS direct resize with preview, cancellation, history and keyboard',picture?'image':'shape');
 }
 phase='Native slide shapes';
 {
  await start('Slides');
  const shape=page.locator('.editor-stage img.slide-shape');
  await label('Folientitel').fill('Flächen');
  await label('Inhalt').fill('Text daneben');
  await label('Sprechernotizen').fill('Private Formnotiz');
  await click('Folienform');await click('Dialog schließen');
  assert.equal(await shape.count(),0);
  for(const [kind,color,side,percent,name] of [
   ['rect','175AA6','right','100','Rechteck · Blau'],
   ['ellipse','127456','left','75','Ellipse · Grün'],
   ['triangle','B54708','right','50','Dreieck · Orange']
  ]){
   if(kind!=='rect')await click('Duplizieren');
   await click('Folienform');
   await label('Formtyp').selectOption(kind);
   await label('Füllfarbe').selectOption(color);
   await label('Formposition').selectOption(side);
   await label('Formgröße').selectOption(percent);
   await click('Form übernehmen');
   await shape.evaluate(img=>img.decode());
   assert.equal(await shape.getAttribute('alt'),name);
   assert.equal(await shape.evaluate(img=>img.classList.contains('image-left')),side==='left');
  }
  await click('Folientabelle');await page.getByText('Bitte zuerst die Folienform entfernen.',{exact:true}).waitFor();
  await click('Folienbild');assert.equal(await page.locator('#modal input[type=file]').count(),0);
  await click('Folienform');await click('Form entfernen');
  assert.equal(await shape.count(),0);
  await click('Rückgängig');assert.equal(await shape.getAttribute('alt'),'Dreieck · Orange');
  await click('Wiederholen');assert.equal(await shape.count(),0);
  await click('Rückgängig');
  await click('Folienform');
  await label('Form frei positionieren').check();
  await label('Form links (pt)').fill('777');
  await click('Form übernehmen');
  assert.equal(await label('Form links (pt)').evaluate(field=>field.validity.rangeOverflow),true);
  await label('Form links (pt)').fill('500');
  await label('Form oben (pt)').fill('200');
  await click('Form übernehmen');
  const free=page.locator('.editor-stage .free-shape g');
  const at=()=>free.getAttribute('transform');
  assert.equal(await at(),'translate(500 200)');
  await resizeObject(free,false);
  for(const cancel of [true,false]){
   const target=await free.evaluate(el=>{
    const svg=el.ownerSVGElement;
    svg.scrollIntoView({block:'center'});
    const {x,y}=new DOMPoint(940,4).matrixTransform(svg.getScreenCTM());
    return {x,y};
   });
   const bounds=await free.boundingBox();
   await page.mouse.move(bounds.x+bounds.width/2,bounds.y+bounds.height/2);
   await page.mouse.down();
   await page.mouse.move(target.x,target.y,{steps:5});
   await page.locator('.free-shape g.moving').waitFor();
   assert.equal(await at(),'translate(776 0)');
   if(cancel)await page.keyboard.press('Escape');
   await page.mouse.up();
   assert.equal(await at(),cancel?'translate(500 200)':'translate(776 0)');
  }
  await click('Rückgängig');assert.equal(await at(),'translate(500 200)');
  await click('Wiederholen');assert.equal(await at(),'translate(776 0)');
  await free.getByRole('slider').press('End');
  assert.equal(await free.getByRole('slider').getAttribute('aria-valuenow'),'50');
  await free.press('Shift+ArrowLeft');await free.press('Shift+ArrowDown');
  assert.equal(await at(),'translate(766 10)');
  await click('Folienform');
  assert.equal(await label('Form links (pt)').inputValue(),'766');
  await label('Form frei positionieren').uncheck();
  await click('Form übernehmen');
  assert.equal(await shape.getAttribute('alt'),'Dreieck · Orange');
  await click('Rückgängig');assert.equal(await at(),'translate(766 10)');
  await page.locator('#save-state').filter({hasText:'Lokal gespeichert'}).waitFor();
  await page.reload();await page.locator('.file-open').first().click();
  assert.equal(await shape.getAttribute('alt'),'Rechteck · Blau');
  await click('Präsentieren');
  assert.equal(await page.locator('.present-dialog .slide-shape').getAttribute('alt'),'Rechteck · Blau');
  await click('Weiter');await click('Weiter');
  assert.equal(await page.locator('.present-dialog .free-shape g').getAttribute('transform'),'translate(766 10)');
  assert.equal(await page.locator('.present-dialog .free-shape [tabindex]').count(),0);
  await click('Dialog schließen');
  await click('Datei');await save(/PowerPoint/,'native-shapes.pptx');
  await click('Datei');await save('Folien als PDF (.pdf)','native-shapes.pdf');
  await click('Datei');await save('Folien (.html)','native-shapes.html');
  const markup=await readFile(root+'native-shapes.html','utf8');
  assert.equal((markup.match(/data:image\/svg\+xml,/g)??[]).length,2);
  assert.ok(markup.includes('translate(766 10)')&&!markup.includes('movable-labels'));
  assert.ok(!markup.includes('Private Formnotiz'));
  console.log('PASS native shapes, independent copies, undo, reload and three exports');
 }
 phase='Slide pictures';
 {
  await start('Slides');
  await label('Folientitel').fill('Panorama');
  await label('Inhalt').fill('Blick vom Berg');
  await label('Sprechernotizen').fill('Geheime Bildnotiz');
  await click('Folienbild');
  const fileField=page.locator('#modal input[type=file]');
  await fileField.setInputFiles({name:'invalid.png',mimeType:'image/png',buffer:Buffer.from('<svg></svg>')});
  await click('Bild übernehmen');
  await page.locator('#modal [role=status]').filter({hasText:'Megapixeln'}).waitFor();
  await fileField.setInputFiles(root+'landscape.png');
  const alt='Der Berg "Blau" & See';
  await label('Alternativtext').fill(alt);await click('Bild übernehmen');
  const picture=page.locator('.editor-stage img.slide-image');
  await picture.waitFor();
  assert.equal(await picture.getAttribute('alt'),alt);
  await picture.evaluate(img=>img.decode());
  const box=await picture.boundingBox(),textBox=await label('Inhalt').boundingBox();
  assert.ok(box.width>50&&box.height>30&&box.x>=textBox.x+textBox.width-1,JSON.stringify([box,textBox]));
  await click('Folienbild');await click('Bild entfernen');
  assert.equal(await picture.count(),0);
  await click('Rückgängig');await picture.waitFor();
  await page.locator('#save-state').filter({hasText:'Lokal gespeichert'}).waitFor();
  await page.reload();await page.locator('.file-open').first().click();
  await picture.waitFor();
  await click('Präsentieren');
  const audience=page.locator('.present-dialog .presentation');
  assert.equal(await audience.locator('img').getAttribute('alt'),alt);
  assert.ok(!(await audience.innerText()).includes('Geheime Bildnotiz'));
  await click('Dialog schließen');
  await click('Datei');await save(/PowerPoint/,'picture.pptx');
  await click('Datei');await save('Folien als PDF (.pdf)','picture.pdf');
  await click('Datei');await save('Folien (.html)','picture.html');
  const markup=await readFile(root+'picture.html','utf8');
  assert.match(markup,/data:image\/png;base64,/);
  assert.ok(!markup.includes('Geheime Bildnotiz'));
  console.log('PASS Slides image validation, editor, removal, undo, reload, presentation and three exports');
  await click('Start');await click('Folienbild');
  await fileField.setInputFiles(root+'portrait.jpg');await click('Bild übernehmen');
  await page.locator('#modal').waitFor({state:'hidden'});
  await picture.evaluate(img=>img.decode());
  assert.deepEqual(await picture.evaluate(img=>[img.naturalWidth,img.naturalHeight]),[512,1024]);
  await click('Rückgängig');await picture.evaluate(img=>img.decode());
  assert.equal(await picture.evaluate(img=>img.naturalWidth),480);
  console.log('PASS JPEG replacement, bounded resolution and original PNG restored');
  await click('Folienbild');await label('Bildposition').selectOption('left');
  await label('Bildgröße').selectOption('75');await click('Bild übernehmen');
  await page.locator('#modal').waitFor({state:'hidden'});
  assert.equal(await picture.evaluate(el=>el.style.width),'75%');
  await click('Rückgängig');
  assert.equal(await picture.evaluate(el=>el.style.width),'100%');
  await click('Wiederholen');await click('Folienbild');
  assert.equal(await label('Bildposition').inputValue(),'left');
  assert.equal(await label('Bildgröße').inputValue(),'75');
  await label('Bildgröße').selectOption('50');await click('Bild übernehmen');
  await page.locator('#modal').waitFor({state:'hidden'});
  await page.locator('#save-state').filter({hasText:'Lokal gespeichert'}).waitFor();
  await page.reload();await page.locator('.file-open').first().click();
  const leftOfText=async(img,body)=>{
   await img.evaluate(el=>el.decode());
   const a=await img.boundingBox(),b=await body.boundingBox();
   assert.ok(a.width>20&&a.x+a.width<=b.x+1,JSON.stringify([a,b]));
   assert.equal(await img.evaluate(el=>el.style.width),'50%');
  };
  await leftOfText(picture,label('Inhalt'));
  await click('Präsentieren');await leftOfText(audience.locator('img'),audience.locator('p'));
  await click('Dialog schließen');
  await click('Datei');await save(/PowerPoint/,'picture-left.pptx');
  await click('Datei');await save('Folien als PDF (.pdf)','picture-left.pdf');
  await click('Datei');await save('Folien (.html)','picture-left.html');
  const htmlPage=await browser.newPage();
  await htmlPage.setContent(await readFile(root+'picture-left.html','utf8'));
  await leftOfText(htmlPage.locator('img'),htmlPage.locator('p'));
  await htmlPage.close();
  console.log('PASS Slides left image at half size in editor, presentation and HTML');
  await click('Start');await click('Folienbild');
  await label('Bild frei positionieren').check();
  await label('Bild links (pt)').fill('777');
  await click('Bild übernehmen');
  await page.getByText(/Maximal 776 pt von links/).waitFor();
  await label('Bild links (pt)').fill('280');await label('Bild oben (pt)').fill('200');
  await click('Bild übernehmen');
  const free=page.locator('.editor-stage .free-picture g');
  const at=()=>free.getAttribute('transform');
  assert.equal(await at(),'translate(280 200)');
  await resizeObject(free,true);
  for(const cancel of [true,false]){
   const target=await free.evaluate(el=>{
    const svg=el.ownerSVGElement;
    svg.scrollIntoView({block:'center'});
    const {x,y}=new DOMPoint(12,527).matrixTransform(svg.getScreenCTM());
    return {x,y};
   });
   const bounds=await free.boundingBox();
   assert.ok(Math.abs(bounds.width/bounds.height-2)<0.02);
   await page.mouse.move(bounds.x+bounds.width/2,bounds.y+bounds.height/2);
   await page.mouse.down();await page.mouse.move(target.x,target.y,{steps:5});
   await page.locator('.free-picture g.moving').waitFor();
   assert.equal(await at(),'translate(0 448)');
   if(cancel)await page.keyboard.press('Escape');
   await page.mouse.up();
   assert.equal(await at(),cancel?'translate(280 200)':'translate(0 448)');
  }
  await click('Rückgängig');assert.equal(await at(),'translate(280 200)');
  await click('Wiederholen');assert.equal(await at(),'translate(0 448)');
  await free.getByRole('slider').press('End');
  assert.equal(await free.getByRole('slider').getAttribute('aria-valuenow'),'50');
  await free.press('Shift+ArrowRight');await free.press('Shift+ArrowUp');
  assert.equal(await at(),'translate(10 438)');
  await click('Folienbild');
  await fileField.setInputFiles(root+'portrait.jpg');await click('Bild übernehmen');
  await page.getByText(/373 pt von oben/).waitFor();
  await click('Dialog schließen');
  assert.equal(await at(),'translate(10 438)');
  await page.locator('#save-state').filter({hasText:'Lokal gespeichert'}).waitFor();
  await page.reload();await page.locator('.file-open').first().click();
  assert.equal(await at(),'translate(10 438)');
  await click('Präsentieren');
  assert.equal(await audience.locator('.free-picture').getAttribute('aria-label'),alt);
  assert.equal(await audience.locator('.free-picture g').getAttribute('transform'),'translate(10 438)');
  await click('Dialog schließen');
  await click('Datei');await save(/PowerPoint/,'picture-free.pptx');
  await click('Datei');await save('Folien als PDF (.pdf)','picture-free.pdf');
  await click('Datei');await save('Folien (.html)','picture-free.html');
  const html=await readFile(root+'picture-free.html','utf8');
  assert.ok(!html.includes('Geheime Bildnotiz')&&!html.includes('movable-labels')&&!html.includes('slide-grip'));
  const viewer=await browser.newPage();
  await viewer.setContent(html);
  const object=viewer.locator('.free-picture');
  assert.equal(await object.getAttribute('aria-label'),alt);
  assert.equal(await object.locator('g').getAttribute('transform'),'translate(10 438)');
  assert.equal(await object.locator('image').getAttribute('href'),await free.locator('image').getAttribute('href'));
  await viewer.close();
  console.log('PASS free slide image placement, rejected portrait replacement and three exports');
 }
 phase='Slide table';
 {
  await start('Slides');
  await label('Folientitel').fill('Reiseziele');
  await label('Sprechernotizen').fill('Interne Tabelle');
  await label('Inhalt').fill('');
  await click('Folientabelle');await click('Zellen bearbeiten');
  assert.equal(await label('Tabellenzelle A1').inputValue(),'Spalte 1');
  assert.equal(await label('Tabellenzelle B2').inputValue(),'');
  await label('Tabellenzelle A1').press('Enter');
  assert.ok(await label('Tabellenzelle A2').evaluate(el=>document.activeElement===el));
  await click('Dialog schließen');
  assert.equal(await label('Inhalt').inputValue(),'');
  const data='Ort\tGäste\nGraz\t012\n<A>\t17';
  await label('Inhalt').fill(data);
  await click('Folientabelle');
  const input=label('Tabellendaten');
  assert.equal(await input.inputValue(),data);
  await input.fill('Ort\tGäste\nWien');
  await click('Tabelle übernehmen');
  await page.getByText(/Gleich viele Spalten je Zeile/).waitFor();
  await input.fill(data.replace('Graz','Wien')+'\n');
  await click('Zellen bearbeiten');
  await label('Tabellenzelle A2').fill('Graz');
  await click('Tabelle übernehmen');
  const cells=page.locator('.editor-stage .slide-table td');
  assert.deepEqual(await cells.allTextContents(),['Graz','012','<A>','17']);
  await click('Folientabelle');await click('Zellen bearbeiten');
  const a=label('Tabellenzelle A1'),b=label('Tabellenzelle B2');
  await a.fill('');
  await click('Tabelle übernehmen');
  assert.equal(await a.getAttribute('aria-invalid'),'true');
  await a.fill('Ziel');await a.press('ArrowDown');
  assert.equal(await page.evaluate(()=>document.activeElement.getAttribute('aria-label')),'Tabellenzelle A2');
  await label('Tabellenzelle A2').press('Tab');
  assert.ok(await b.evaluate(el=>document.activeElement===el));
  assert.ok(await b.evaluate(el=>{
   const data=new DataTransfer();
   data.setData('text/plain','A\tB\n1\t2');
   const event=new Event('paste',{bubbles:true,cancelable:true});
   Object.defineProperty(event,'clipboardData',{value:data});
   return !el.dispatchEvent(event);
  }));
  assert.equal(await b.inputValue(),'012');
  await b.fill('1234567890123456789');await click('Tabelle übernehmen');
  assert.equal(await b.inputValue(),'1234567890123456789');
  await b.fill('001');
  await click('Tabellendaten einfügen');
  assert.equal(await input.inputValue(),'Ziel\tGäste\nGraz\t001\n<A>\t17');
  await click('Zellen bearbeiten');await click('Tabelle übernehmen');
  assert.equal(await cells.nth(1).textContent(),'001');
  await click('Rückgängig');
  assert.equal(await cells.nth(1).textContent(),'012');
  assert.equal(await page.locator('.editor-stage .slide-table th').first().textContent(),'Ort');
  await click('Folientabelle');await click('Zellen bearbeiten');
  await b.fill('99');await click('Dialog schließen');
  assert.equal(await cells.nth(1).textContent(),'012');
  await click('Folientabelle');await click('In Text umwandeln');
  assert.equal(await label('Inhalt').inputValue(),data);
  await click('Rückgängig');
  assert.equal(await cells.count(),4);
  await page.locator('#save-state').filter({hasText:'Lokal gespeichert'}).waitFor();
  await page.reload();await page.locator('.file-open').first().click();
  await cells.first().waitFor();
  await click('Präsentieren');
  assert.equal(await page.locator('.present-dialog .slide-table th').count(),2);
  await click('Dialog schließen');
  await click('Datei');await save(/PowerPoint/,'table.pptx');
  await click('Datei');await save('Folien als PDF (.pdf)','table.pdf');
  await click('Datei');await save('Folien (.html)','table.html');
  const html=await readFile(root+'table.html','utf8');
  assert.ok(html.includes('<table')&&html.includes('&lt;A&gt;')&&!html.includes('Interne Tabelle'));
  await open('table.pptx');
  await click('Textfeld einfügen');
  await page.keyboard.insertText('Rückfrage');
  await save('PPTX-Kopie herunterladen','table-textbox.pptx');
  await click('Schließen');
  console.log('PASS Slides table grid, input validation, cancel, grouped undo, reload, presentation and three exports');
 }
 phase='PDF text to PPTX with private JSZip';
 await home();
 const [converted]=await Promise.all([page.waitForEvent('download'),page.evaluate(async data=>{
  const pdfjs=await import('./assets/pdfjs/pdf.min.mjs');
  pdfjs.GlobalWorkerOptions.workerSrc=new URL('./assets/pdfjs/pdf.worker.min.mjs',location.href).href;
  const {slidesReconstruct}=await import('./assets/pdf-convert-0199.js');
  const {download}=await import('./assets/presentation.js');
  const previous=globalThis.JSZip;
  const document=await pdfjs.getDocument({data:Uint8Array.from(data),isEvalSupported:false}).promise;
  try{
   const bytes=await slidesReconstruct(document);
   if(globalThis.JSZip!==previous)throw Error('PPTX generator replaced global JSZip');
   download('pdf-to-slides.pptx',new Blob([bytes]));
  }finally{await document.destroy();}
 },[...await readFile(root+'slides.pdf')])]);
 await converted.saveAs(root+'pdf-to-slides.pptx');
 console.log('PASS PDF text to PPTX with private JSZip');
 phase='Draw';
 await start('Draw');
 await click('Rechteck');
 await label('Füllung').selectOption('#fef3c7');
 await label('Linienart').selectOption('dashed');
 const box=await page.locator('svg.drawing').boundingBox();
 await page.mouse.move(box.x+20,box.y+30);await page.mouse.down();
 await page.mouse.move(box.x+150,box.y+130);await page.mouse.up();
 const shape=page.locator('svg.drawing rect');
 assert.equal(await shape.getAttribute('fill'),'#fef3c7');
 await click('Rückgängig');assert.equal(await shape.count(),0);
 await click('Wiederholen');
 await page.locator('#save-state').filter({hasText:'Lokal gespeichert'}).waitFor();
 await page.reload();await page.locator('.file-open').first().click();
 assert.equal(await shape.getAttribute('stroke-dasharray'),'12 8');
 await click('Datei');await save(/Zeichnung \(.svg/,'drawing.svg');
 await save('Bild (.png)','drawing.png');
 await click('Datei');await save('Zeichnung als PDF (.pdf)','drawing.pdf');
 await click('Start');await click('Stift');
 await label('Linienart').selectOption('dotted');
 const area=await page.locator('svg.drawing').boundingBox();
 await page.mouse.move(area.x+40,area.y+140);await page.mouse.down();
 await page.mouse.move(area.x+135,area.y+190,{steps:10});await page.mouse.up();
 const stroke=page.locator('svg.drawing polyline');
 assert.equal(await stroke.getAttribute('stroke-dasharray'),'0 8');
 assert.equal(await stroke.getAttribute('fill'),'none');
 const points=(await stroke.getAttribute('points')).trim().split(' ');
 assert.ok(points.length>=3&&points[0]!==points[1]);
 const layers=label('Zeichenobjekt');
 const order=()=>page.locator('svg.drawing').evaluate(el=>[...el.children].map(c=>c.localName));
 await layers.selectOption('0');
 assert.equal(await page.locator('svg.drawing rect.chosen-shape').count(),1);
 assert.ok(await button('In den Hintergrund').isDisabled());
 await click('In den Vordergrund');
 assert.deepEqual(await order(),['polyline','rect']);
 assert.ok(await button('In den Vordergrund').isDisabled());
 await click('In den Hintergrund');
 assert.deepEqual(await order(),['rect','polyline']);
 await click('Rückgängig');await click('Wiederholen');await click('Rückgängig');
 assert.deepEqual(await order(),['polyline','rect']);
 await page.locator('#save-state').filter({hasText:'Lokal gespeichert'}).waitFor();
 await page.reload();await page.locator('.file-open').first().click();
 await shape.waitFor();
 assert.deepEqual(await order(),['polyline','rect']);
 await layers.selectOption('1');await click('Datei');await save(/Zeichnung \(.svg/,'layers.svg');
 await click('Start');await click('Text einfügen');
 await label('Beschriftung').fill('Berg <A> & Tal');
 await label('X-Position').fill('890');await click('Text übernehmen');
 await page.getByText(/Beschriftung muss in die Zeichenfläche/).waitFor();
 await label('X-Position').fill('200');await click('Text übernehmen');
 const caption=page.locator('svg.drawing text');
 assert.equal(await caption.textContent(),'Berg <A> & Tal');
 await click('Text bearbeiten');await label('Beschriftung').fill('Grüße <B>');await click('Text übernehmen');
 await click('Rückgängig');assert.equal(await caption.textContent(),'Berg <A> & Tal');
 await click('Wiederholen');assert.equal(await caption.textContent(),'Grüße <B>');
 await click('In den Hintergrund');
 await page.locator('#save-state').filter({hasText:'Lokal gespeichert'}).waitFor();
 await page.reload();await page.locator('.file-open').first().click();await caption.waitFor();
 assert.deepEqual(await order(),['text','polyline','rect']);
 await click('Datei');await save(/Zeichnung \(.svg/,'caption.svg');
 await save('Bild (.png)','caption.png');
 await click('Start');await layers.selectOption('2');
 const oldX=await shape.getAttribute('x');
 await click('Objekt bearbeiten');
 await label('X-Position').fill('880');await label('Objektbreite').fill('120');
 await click('Objekt übernehmen');
 await page.getByText(/Objekt muss auf die Zeichenfläche/).waitFor();
 assert.equal(await shape.getAttribute('x'),oldX);
 await label('X-Position').fill('500');await label('Y-Position').fill('300');
 await label('Objekthöhe').fill('90');await label('Konturstärke').fill('5');
 await label('Konturart').selectOption('dotted');await label('Füllfarbe').fill('#16a34a');
 await click('Objekt übernehmen');
 assert.equal(await shape.getAttribute('fill'),'#16a34a');
 await click('Rückgängig');
 assert.equal(await shape.getAttribute('x'),oldX);
 assert.equal(await shape.getAttribute('fill'),'#fef3c7');
 await click('Wiederholen');
 await page.locator('#save-state').filter({hasText:'Lokal gespeichert'}).waitFor();
 await page.reload();await page.locator('.file-open').first().click();await shape.waitFor();
 assert.equal(await shape.getAttribute('x'),'500');
 assert.equal(await shape.getAttribute('stroke-dasharray'),'0 10');
 assert.deepEqual(await order(),['text','polyline','rect']);
 await click('Datei');await save(/Zeichnung \(.svg/,'edited-draw.svg');
 await save('Bild (.png)','edited-draw.png');
 console.log('PASS Draw object editing, rejected geometry, undo, redo and reload');
 console.log('PASS Draw text, bounds, editing, order and persistence');
 console.log('PASS Draw fill, stroke styles, pen, undo, stacking order and exports');
 phase='Draw drag and keyboard';
 {
  await click('Start');await click('Verschieben');
  const svg=page.locator('svg.drawing');
  const coords=()=>shape.evaluate(el=>['x','y','width','height'].map(key=>el.getAttribute(key)));
  async function drag(cancel){
   await svg.scrollIntoViewIfNeeded();
   const rect=await shape.boundingBox(),canvas=await svg.boundingBox();
   await page.mouse.move(rect.x+rect.width/2,rect.y+rect.height/2);
   await page.mouse.down();
   await page.mouse.move(canvas.x+2,canvas.y+2,{steps:5});
   const preview=svg.locator('rect[transform]');
   await preview.waitFor({state:'attached'});
   if(cancel){
    await page.keyboard.press('Escape');
    await preview.waitFor({state:'detached'});
   }
   await page.mouse.up();
   await preview.waitFor({state:'detached'});
   assert.equal(await shape.getAttribute('transform'),null);
  }
  await drag(true);
  assert.deepEqual(await coords(),['500','300','120','90']);
  assert.ok(await shape.evaluate(el=>el.classList.contains('chosen-shape')));
  await drag(false);
  assert.deepEqual(await coords(),['0','0','120','90']);
  await click('Rückgängig');
  assert.deepEqual(await coords(),['500','300','120','90']);
  await click('Wiederholen');
  await svg.press('Shift+ArrowRight');await svg.press('ArrowDown');
  assert.deepEqual(await coords(),['10','1','120','90']);
  await page.locator('#save-state').filter({hasText:'Lokal gespeichert'}).waitFor();
  await page.reload();await page.locator('.file-open').first().click();await shape.waitFor();
  assert.deepEqual(await coords(),['10','1','120','90']);
  assert.deepEqual(await order(),['text','polyline','rect']);
  await click('Datei');await save(/Zeichnung \(.svg/,'dragged.svg');
  await save('Bild (.png)','dragged.png');
  await click('Datei');await save('Zeichnung als PDF (.pdf)','dragged.pdf');
  console.log('PASS Draw drag, Escape, history, keyboard, reload and three exports');
 }
 phase='Draw SVG import';
 {
  const before=await projectCount();
  await open('dragged.svg');
  const svg=page.locator('svg.drawing');
  await svg.waitFor();
  assert.equal(await projectCount(),before+1);
  assert.deepEqual(await svg.evaluate(el=>[...el.children].map(c=>c.localName)),['text','polyline','rect']);
  assert.equal(await svg.locator('text').textContent(),'Grüße <B>');
  await click('Datei');await save(/Zeichnung \(.svg/,'roundtrip.svg');
  await click('Start');await click('Verschieben');
  await label('Zeichenobjekt').selectOption('2');
  await svg.press('Shift+ArrowDown');
  assert.equal(await svg.locator('rect').getAttribute('y'),'11');
  await click('Rückgängig');
  assert.equal(await svg.locator('rect').getAttribute('y'),'1');
  await click('Wiederholen');
  await page.locator('#save-state').filter({hasText:'Lokal gespeichert'}).waitFor();
  await page.reload();await page.locator('.file-open').first().click();
  assert.equal(await svg.locator('rect').getAttribute('y'),'11');
  await click('Datei');await save(/Zeichnung \(.svg/,'reopened.svg');
  await open('primitives.svg');
  assert.equal(await svg.locator('ellipse').getAttribute('rx'),'60.5');
  assert.equal(await svg.locator('line').getAttribute('x1'),'451');
  await click('Datei');await save(/Zeichnung \(.svg/,'primitives-copy.svg');
  console.log('PASS editable SVG drawings, order, exact re-export, move, history and reload');
 }
 phase='Notes picture';
 {
  await start('Notes');
  await label('Inhalt').fill('See am Berg');
  await click('Notizbild');
  assert.equal(await label('Bild frei positionieren').count(),0);
  await page.locator('#modal input[type=file]').setInputFiles(root+'landscape.png');
  const alt='See ](link) <a>';
  await label('Alternativtext').fill(alt);
  await click('Bild übernehmen');
  const image=page.locator('.note img.slide-image');
  assert.equal(await image.getAttribute('alt'),alt);
  await click('Notizbild');await click('Bild entfernen');
  assert.equal(await image.count(),0);
  await click('Rückgängig');await image.waitFor();
  await page.locator('#save-state').filter({hasText:'Lokal gespeichert'}).waitFor();
  await page.reload();await page.locator('.file-open').first().click();
  await image.waitFor();await image.evaluate(el=>el.decode());
  assert.equal(await label('Inhalt').inputValue(),'See am Berg');
  await click('Format');await click('Markdown-Vorschau');
  assert.equal(await page.locator('.note-preview img').getAttribute('alt'),alt);
  await click('Dialog schließen');await click('Datei');await save(/Notizen \(.md/,'picture-notes.md');
  const md=await readFile(root+'picture-notes.md','utf8');
  assert.ok(md.includes('See am Berg')&&!md.includes('](link)')&&!md.includes('<a>'));
  assert.ok(md.includes(']('+(await image.getAttribute('src'))+')'));
  console.log('PASS Notes normalized picture, remove, undo, reload, preview and Markdown image');
 }
 phase='Notes tasks and bulk input';
 {
  await start('Notes');
  const body=label('Inhalt');
  const source='## Tour 🏔️\n| A | B |\n| --- | --- |\n| 1 | 2 |\n';
  const lines='**Öl** holen\n\n- [X] 東京\n<img src=x> prüfen';
  const list='- [ ] **Öl** holen\n\n- [X] 東京\n- [ ] <img src=x> prüfen';
  await body.fill(source+lines);
  await body.evaluate((el,start)=>el.setSelectionRange(start,el.value.length),source.length);
  await click('Format');await click('Aufgabenliste');
  assert.equal(await body.inputValue(),source+list);
  await click('Markdown-Vorschau');
  const preview=page.locator('.note-preview');
  const tasks=preview.getByRole('checkbox');
  assert.equal(await tasks.count(),3);
  assert.equal(await preview.locator('img').count(),0);
  assert.equal(await preview.locator('strong').innerText(),'Öl');
  assert.ok(await tasks.nth(1).isChecked());
  await tasks.first().check();
  await tasks.nth(1).press('Space');
  await click('Dialog schließen');
  const first=source+list.replace('[ ]','[x]');
  const final=first.replace('[X]','[ ]');
  assert.equal(await body.inputValue(),final);
  await click('Start');await click('Rückgängig');
  assert.equal(await body.inputValue(),first);
  await click('Wiederholen');
  assert.equal(await body.inputValue(),final);
  await click('Seite hinzufügen');
  const text=Array.from({length:2500},(_,i)=>'Zeile '+i+' – Grüße 🏔️ 東京').join('\n');
  await body.fill('vor alt nach');
  const untouched=await body.evaluate((el,data)=>{
   const send=options=>el.dispatchEvent(new InputEvent('beforeinput',
    {inputType:'insertText',data,bubbles:true,cancelable:true,...options}));
   return send({isComposing:true})&&send({inputType:'insertReplacementText'})&&
    send({cancelable:false})&&send({data:'kurz'})&&el.value==='vor alt nach';
  },text);
  assert.ok(untouched);
  await body.evaluate(el=>{el.focus();el.setSelectionRange(4,7);});
  if(engine==='chromium'){
   await page.keyboard.insertText(text);
  }else{
   await body.evaluate((el,data)=>{
    const event=new InputEvent('beforeinput',{data,inputType:'insertText',bubbles:true,cancelable:true});
    if(el.dispatchEvent(event))throw Error('Bulk input not handled');
   },text);
  }
  const large='vor '+text+' nach';
  assert.equal(await body.inputValue(),large);
  assert.equal(await body.evaluate(el=>el.selectionStart),4+text.length);
  await click('Rückgängig');
  assert.equal(await body.inputValue(),'vor alt nach');
  await click('Wiederholen');
  assert.equal(await body.inputValue(),large);
  await body.evaluate(el=>{el.focus();el.setSelectionRange(el.value.length,el.value.length);});
  await page.keyboard.insertText('!');
  const pages=page.locator('.page-list button');
  await pages.first().click();
  assert.equal(await body.inputValue(),final);
  await page.locator('#save-state').filter({hasText:'Lokal gespeichert'}).waitFor();
  await page.reload();await page.locator('.file-open').first().click();
  assert.equal(await body.inputValue(),final);
  await pages.nth(1).click();
  assert.equal(await body.inputValue(),large+'!');
  await click('Datei');await save(/Notizen \(.md/,'tasks.md');
  const markdown=await readFile(root+'tasks.md','utf8');
  assert.ok(markdown.includes(final)&&markdown.includes(large+'!'));
  console.log('PASS Notes tasks, Unicode bulk edit, page switch, history, reload and Markdown');
 }
 phase='Notes Markdown';
 {
  await start('Notes');
  const body=label('Inhalt'),source='Berge\nGipfel\tHöhe\nTest\t1234\n<img src=x>';
  await body.fill(source);
  const select=async(a,b)=>body.evaluate((el,[start,end])=>{el.focus();el.setSelectionRange(start,end);},[a,b]);
  await select(0,5);await click('Format');await click('Fett');
  assert.ok((await body.inputValue()).startsWith('**Berge**'));
  await select(0,0);await click('Überschrift');
  const content=await body.inputValue();
  await select(content.indexOf('Gipfel'),content.indexOf('\n<img'));await click('Tabelle');
  const formatted='## **Berge**\n| Gipfel | Höhe |\n| --- | --- |\n| Test | 1234 |\n<img src=x>';
  assert.equal(await body.inputValue(),formatted);
  await click('Start');await click('Rückgängig');assert.equal(await body.inputValue(),content);
  await click('Wiederholen');assert.equal(await body.inputValue(),formatted);
  await page.locator('#save-state').filter({hasText:'Lokal gespeichert'}).waitFor();
  await page.reload();await page.locator('.file-open').first().click();
  assert.equal(await body.inputValue(),formatted);
  await click('Format');await click('Markdown-Vorschau');
  const preview=page.locator('.note-preview');
  assert.equal(await preview.locator('h2 strong').innerText(),'Berge');
  assert.deepEqual(await preview.locator('td').allTextContents(),['Test','1234']);
  assert.equal(await preview.locator('img').count(),0);
  assert.ok((await preview.innerText()).includes('<img src=x>'));
  await click('Dialog schließen');await click('Datei');await save(/Notizen \(.md/,'formatted-notes.md');
  assert.ok((await readFile(root+'formatted-notes.md','utf8')).includes(formatted));
  await click('Start');await click('Seite hinzufügen');
  const large=Array.from({length:2500},(_,i)=>'Notiz '+i+' – Über den Wolken in Österreich').join('\n');
  await body.fill('Entwurf — Ende');await select(0,7);
  const started=Date.now();
  await body.evaluate((el,text)=>{
   const transfer=new DataTransfer();
   transfer.setData('text/plain',text.replaceAll('\n','\r\n'));
   const event=new Event('paste',{bubbles:true,cancelable:true});
   Object.defineProperty(event,'clipboardData',{value:transfer});
   el.dispatchEvent(event);
  },large);
  assert.equal(await body.inputValue(),large+' — Ende');
  console.log('PASS Notes multiline paste handler in',Date.now()-started,'ms');
  await click('Rückgängig');assert.equal(await body.inputValue(),'Entwurf — Ende');
  await click('Wiederholen');assert.equal(await body.inputValue(),large+' — Ende');
  await select(0,5);await click('Format');await click('Kursiv');
  const saved='*Notiz*'+large.slice(5)+' — Ende';
  await page.locator('#save-state').filter({hasText:'Lokal gespeichert'}).waitFor();
  await page.reload();await page.locator('.file-open').first().click();
  assert.equal(await body.inputValue(),formatted);
  await page.locator('.page-list button').nth(1).click();
  assert.equal(await body.inputValue(),saved);
  await click('Format');await click('Markdown-Vorschau');
  assert.equal(await preview.locator('em').innerText(),'Notiz');
  assert.equal(await preview.locator('div').count(),2500);
  assert.match(await preview.locator('div').last().innerText(),/Notiz 2499/);
  await click('Dialog schließen');
  console.log('PASS Notes Markdown, literal HTML, table, history, local reload and export');
 }
 phase='Notes';
 await start('Notes');
 await label('Seitentitel').fill('Einkauf');
 await label('Inhalt').fill('Öl und Brot');
 await click('Seite hinzufügen');await click('Notizen durchsuchen');
 await page.locator('#modal input').fill('Brot');await click('Bestätigen');
 assert.equal(await label('Seitentitel').inputValue(),'Einkauf');
 await page.locator('#save-state').filter({hasText:'Lokal gespeichert'}).waitFor();
 await click('Datei');await click('Sicherungsstand');
 await page.getByText('Sicherungsstand lokal gespeichert.',{exact:true}).waitFor();
 phase='Recovery transaction abort';
 await label('Inhalt').fill('Spätere Änderung');
 await page.locator('#save-state').filter({hasText:'Lokal gespeichert'}).waitFor();
 // Simulate cancellation after the request succeeds, before the commit.
 await page.evaluate(()=>{
  const original=IDBObjectStore.prototype.put;
  IDBObjectStore.prototype.put=function(...args){
   const req=original.apply(this,args);
   if(this.name==='settings'&&String(args[1]).startsWith('writer-recovery:')){
    IDBObjectStore.prototype.put=original;
    req.addEventListener('success',()=>this.transaction.abort());
   }
   return req;
  };
 });
 await click('Sicherungsstand');
 await page.getByText(/Sicherungsstand konnte nicht gespeichert werden/).waitFor();
 assert.equal(await label('Inhalt').inputValue(),'Spätere Änderung');
 await start('Notes');
 await click('Datei');await click('Wiederherstellung');
 await page.locator('#modal').getByText(/Als Kopie öffnen/).first().click();
 await label('Inhalt').waitFor();assert.equal(await label('Inhalt').inputValue(),'Öl und Brot');
 console.log('PASS Notes search, aborted transaction and recovery after reload');
 phase='Repeated project write failure';
 // Force a quota exception on this page only. Keep failing through a retry
 // and another user edit, then allow the newest text to commit.
 await page.evaluate(()=>{
  const original=IDBObjectStore.prototype.put;
  window.failedWrites=0;
  IDBObjectStore.prototype.put=function(...args){
   if(this.name==='documents'){
    window.failedWrites++;
    throw new DOMException('Test quota','QuotaExceededError');
   }
   return original.apply(this,args);
  };
  window.restoreWrites=()=>{IDBObjectStore.prototype.put=original;};
 });
 const retry=button('Erneut speichern');
 const failed=page.locator('#save-state').filter({hasText:'Speichern fehlgeschlagen – Zu wenig Browser-Speicher'});
 await label('Inhalt').fill('Entwurf');
 await failed.waitFor();
 await retry.click({timeout:3000});
 await page.waitForFunction(()=>window.failedWrites>=2);
 await failed.waitFor();
 await label('Inhalt').fill('Geänderter Entwurf');
 await page.waitForFunction(()=>window.failedWrites>=3);
 await failed.waitFor();
 await page.evaluate(()=>window.restoreWrites());
 await retry.click({timeout:3000});
 await page.locator('#save-state').filter({hasText:'Lokal gespeichert'}).waitFor();
 assert.equal(await retry.isVisible(),false);
 await home();await click('Notizbuch – Wiederhergestellt');
 assert.equal(await label('Inhalt').inputValue(),'Geänderter Entwurf');
 console.log('PASS repeated quota exceptions, edits and retry after recovery');
 phase='Optional recovery points';
 const preference=page.getByRole('checkbox',{name:'Automatische Wiederherstellungspunkte für alle sechs Module'});
 const recoveryMenu=async()=>{
  await click('Datei');await click('Wiederherstellung');
  await preference.waitFor();
 };
 const recoveryValues=async()=>page.evaluate(async()=>{
  const db=await new Promise((ok,fail)=>{
   const open=indexedDB.open('alpineoffice');
   open.onsuccess=()=>ok(open.result);open.onerror=()=>fail(open.error);
  });
  const read=store=>new Promise((ok,fail)=>{
   const req=db.transaction(store).objectStore(store).getAll();
   req.onsuccess=()=>ok(req.result);req.onerror=()=>fail(req.error);
  });
  try{
   const notes=docs=>docs.filter(d=>d?.kind==='notes').map(d=>d.data?.pages?.[0]?.text);
   const current=notes(await read('documents'));
   const histories=(await read('settings')).filter(s=>Array.isArray(s?.versions))
    .map(s=>notes(s.versions.map(v=>v?.doc)));
   return {current,history:histories.flat(),histories};
  }finally{db.close();}
 });
 await recoveryMenu();
 assert.ok(await preference.isChecked());
 await preference.uncheck();
 await page.locator('#modal').getByText(/Ausgeschaltet/).waitFor();
 const previous=(await recoveryValues()).history;
 await start('Notes');
 await label('Inhalt').fill('Nur aktuelles Projekt');
 await page.locator('#save-state').filter({hasText:'Lokal gespeichert'}).waitFor();
 await recoveryMenu();
 assert.equal(await preference.isChecked(),false);
 const disabled=await recoveryValues();
 assert.ok(disabled.current.includes('Nur aktuelles Projekt'));
 assert.deepEqual(disabled.history,previous);
 await click('Dialog schließen');
 await click('Sicherungsstand');
 await page.getByText('Sicherungsstand lokal gespeichert.',{exact:true}).waitFor();
 assert.ok((await recoveryValues()).history.includes('Nur aktuelles Projekt'));
 await click('Wiederherstellung');
 await preference.check();
 await page.locator('#modal').getByText('Eingeschaltet.',{exact:true}).waitFor();
 await click('Dialog schließen');
 await label('Inhalt').fill('Mit automatischem Stand');
 await page.locator('#save-state').filter({hasText:'Lokal gespeichert'}).waitFor();
 assert.ok((await recoveryValues()).history.includes('Mit automatischem Stand'));
 console.log('PASS optional recovery points, independent document save and manual backup');
 phase='Corrupt recovery entry';
 await page.evaluate(()=>new Promise((resolve,reject)=>{
  const open=indexedDB.open('alpineoffice');
  open.onerror=()=>reject(open.error);
  open.onsuccess=()=>{
   const db=open.result;
   const tx=db.transaction('settings','readwrite');
   const store=tx.objectStore('settings');
   const all=store.getAll();
   all.onsuccess=()=>{
    const record=all.result.find(r=>r?.versions?.[0]?.doc?.data?.pages?.[0]?.text==='Mit automatischem Stand');
    if(!record||record.versions[0].version!==1){tx.abort();return;}
    const bad=structuredClone(record.versions[0]);
    bad.doc.data.pages[0].text='Unbemerkte Inhaltsänderung';
    bad.doc.title='Falscher Stand';
    record.versions.unshift(bad);
    store.put(record,record.key);
   };
   const key='writer-recovery:broken';
   tx.objectStore('settings').put({key,versions:[null,{saved:Date.now(),doc:{id:'broken',kind:'notes',title:'Unlesbar',data:null}}]},key);
   tx.oncomplete=()=>{db.close();resolve();};
   tx.onabort=()=>{db.close();reject(tx.error);};
  };
 }));
 await recoveryMenu();
 assert.match(await page.locator('#modal [role=alert]').innerText(),/übersprungen \(3\)/);
 assert.equal(await page.locator('#modal').getByText('Unlesbar').count(),0);
 assert.equal(await page.locator('#modal').getByText('Falscher Stand').count(),0);
 await page.locator('#modal').getByText(/Prüfsumme geprüft/).first().waitFor();
 await click('Dialog schließen');
 await label('Inhalt').fill('Neuer manueller Stand');
 await page.locator('#save-state').filter({hasText:'Lokal gespeichert'}).waitFor();
 await click('Sicherungsstand');
 await page.getByText('Sicherungsstand lokal gespeichert.',{exact:true}).waitFor();
 const retained=(await recoveryValues()).histories.find(row=>row[0]==='Neuer manueller Stand');
 assert.deepEqual(retained,['Neuer manueller Stand','Mit automatischem Stand','Nur aktuelles Projekt']);
 await recoveryMenu();
 assert.match(await page.locator('#modal [role=alert]').innerText(),/übersprungen \(2\)/);
 await page.locator('#modal').getByText('Als Kopie öffnen',{exact:true}).nth(1).click();
 await label('Inhalt').waitFor();
 assert.equal(await label('Inhalt').inputValue(),'Mit automatischem Stand');
 console.log('PASS corrupt entry skipped, older snapshots retained after rotation and reopened as a separate copy');
 phase='Writer composition';
 {
  await start('Writer');
  const paper=page.locator('article.paper[contenteditable]').first();
  const saved=page.locator('#save-state').filter({hasText:'Lokal gespeichert'});
  await saved.waitFor();
  await paper.click();await page.keyboard.insertText('Wien');
  await saved.waitFor();
  await paper.evaluate(el=>{
   const put=IDBObjectStore.prototype.put;
   window.writerWrites=[];
   window.beforeComposition=el.innerHTML;
   IDBObjectStore.prototype.put=function(doc,...args){
    if(this.name==='documents'&&doc.kind==='writer')window.writerWrites.push(doc.data.html);
    return put.call(this,doc,...args);
   };
   el.dispatchEvent(new CompositionEvent('compositionstart',{bubbles:true}));
   el.textContent='Wien仮';
   el.dispatchEvent(new InputEvent('input',{bubbles:true,isComposing:true,data:'仮'}));
  });
  assert.equal(await page.locator('#save-state').innerText(),'Zeicheneingabe noch nicht bestätigt');
  await paper.evaluate(el=>{
   el.innerHTML=window.beforeComposition;
   el.dispatchEvent(new CompositionEvent('compositionend',{bubbles:true,data:''}));
  });
  await saved.waitFor();
  assert.deepEqual(await page.evaluate(()=>window.writerWrites),[]);
  await paper.evaluate(el=>{
   el.dispatchEvent(new CompositionEvent('compositionstart',{bubbles:true}));
   el.textContent='Wienゆき';
   el.dispatchEvent(new InputEvent('input',{bubbles:true,isComposing:true,data:'ゆき'}));
   el.textContent='Wien雪';
   el.dispatchEvent(new CompositionEvent('compositionend',{bubbles:true,data:'雪'}));
  });
  await saved.waitFor();
  assert.deepEqual(await page.evaluate(()=>window.writerWrites),['Wien雪']);
  await page.reload();await page.locator('.file-open').first().click();
  assert.equal(await paper.innerText(),'Wien雪');
  console.log('PASS Writer composition cancellation, no provisional writes and confirmed text after reload');
 }
 phase='Writer import';
 for(const name of ['input.docx','input.odt']){
  await open(name);
  const text=await page.locator('article.paper[contenteditable]').first().innerText();
  assert.match(text,/Grüße aus Österreich/);
 }
 console.log('PASS Writer DOCX and ODT imports');
 phase='Writer hidden';
 {
  const pending=page.waitForEvent('dialog',d=>d.message().startsWith('Kopie ohne ausgeblendeten Text'));
  await open('hidden-paragraph.odt');
  await pending;
  const body=page.locator('article.paper[contenteditable]').first();
  assert.equal((await body.innerText()).replaceAll('\u00ad','').trim(),'Talblick');
 }
 for(const file of ['hidden-odf.odt','hidden-word.docx']){
  for(const cancel of [true,false]){
   cancelReview=cancel;
   const pending=page.waitForEvent('dialog',d=>d.message().startsWith('Kopie ohne ausgeblendeten Text'));
   await open(file);
   await pending;
   if(cancel){
    await page.reload();
    assert.equal(await page.getByText(file.split('.')[0],{exact:true}).count(),0);
   }
  }
  const body=page.locator('article.paper[contenteditable]').first();
  assert.equal((await body.innerText()).replaceAll('\u00ad','').trim(),'Talblick');
  await body.click();await page.keyboard.press('Control+End');await page.keyboard.insertText(' geprüft');
  await page.locator('#save-state').filter({hasText:'Lokal gespeichert'}).waitFor();
  await page.reload();await page.locator('.file-open').first().click();
  assert.equal((await body.innerText()).replaceAll('\u00ad','').trim(),'Talblick geprüft');
  await click('Datei');
  const prefix='visible-'+file.split('.')[1];
  await save(/^Word-Datei/,prefix+'.docx');
  await save(/^LibreOffice-Datei/,prefix+'.odt');
  await save(/^PDF-Datei/,prefix+'.pdf');
 }
 console.log('PASS hidden text excluded from Writer after confirmation, edit and local reload');
 phase='Writer comment anchors';
 {
  const warning=page.waitForEvent('dialog',d=>d.message().includes('Kommentare'));
  await open('comment-anchors.docx');
  await warning;
  const body=page.locator('article.paper[contenteditable]').first();
  await body.getByText('See am See').first().click();
  await page.keyboard.press('End');await page.keyboard.insertText(' geprüft');
  await page.locator('#save-state').filter({hasText:'Lokal gespeichert'}).waitFor();
  await page.reload();await page.locator('.file-open').first().click();
  await body.getByText('See am See geprüft').first().waitFor();
  await click('Datei');await save(/^Word-Datei/,'comment-copy.docx');
  console.log('PASS DOCX comments after edit and local reload');
 }
 phase='Writer review';
 for(const [ext,risk] of [['odt',/Kommentare/],['docx',/Änderungsverlauf/]]){
  for(const cancel of [true,false]){
   cancelReview=cancel;
   const warning=page.waitForEvent('dialog',d=>d.message().startsWith('Eingeschränkte Writer-Kopie'));
   await open('review-source-'+ext+'.'+ext);
   assert.match((await warning).message(),risk);
   if(cancel){
    await page.reload();
    assert.equal(await page.getByText('review-source-'+ext,{exact:true}).count(),0);
   }
  }
  const body=page.locator('article.paper[contenteditable]').first();
  assert.equal((await body.innerText()).trim(),'Bergland');
  await body.click();await page.keyboard.press('Control+End');await page.keyboard.insertText(' geprüft');
  assert.equal((await body.innerText()).trim(),'Bergland geprüft');
  await click('Datei');
  await save(/^Word-Datei/,'review-'+ext+'.docx');
  await save(/^LibreOffice-Datei/,'review-'+ext+'.odt');
  await save(/^PDF-Datei/,'review-'+ext+'.pdf');
 }
 console.log('PASS review warning, cancel, edit and export without annotation or deleted text');
 phase='Writer rich document';
 await home();
 const paddingChecks=await page.evaluate(async()=>{
  const {commonWordPadding}=await import('./assets/word-spacing.js');
  const parse=text=>new DOMParser().parseFromString(text,'application/xml');
  const table=top=>'<w:tbl><w:tblPr><w:tblCellMar>'+
   ['top','left','bottom','right'].map(k=>'<w:'+k+' w:type="dxa" w:w="'+(k==='top'?top:100)+'"/>').join('')+
   '</w:tblCellMar></w:tblPr></w:tbl>';
  return Promise.all([table(0)+table(0),table(1)+table(0),table(0)+'<w:tcMar/>',table(-1)].map(content=>
   commonWordPadding(parse('<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">'+content+'</w:document>'),null,parse)));
 });
 assert.deepEqual(paddingChecks,[{top:0,left:100,bottom:100,right:100},undefined,undefined,undefined]);
 await open('template.dotx');
 await page.locator('article.paper[contenteditable]').first().getByText('Ende März',{exact:true}).last().waitFor();
 await open('rich-writer.docx');
 const paper=page.locator('article.paper[contenteditable]').first();
 const lastCell=paper.locator('td').nth(3);
 await lastCell.click();await page.keyboard.press('End');
 await page.keyboard.insertText(' m');
 assert.equal((await lastCell.innerText()).trim(),'574 m');
 await paper.getByText('Ende März',{exact:true}).last().click();
 await page.keyboard.press('End');await page.keyboard.insertText(' · geprüft');
 const checkPaper=async()=>{
  assert.equal((await paper.innerText()).replace(/\s+/gu,' ').trim(),
   'Grüße aus Österreich Höhe über dem Meer Ort Meter Innsbruck 574 m Ende März · geprüft');
  assert.equal(await paper.locator('td').count(),4);
  assert.equal((await lastCell.innerText()).trim(),'574 m');
  assert.equal(await paper.locator('img').count(),1);
  await paper.locator('img').evaluate(img=>img.decode());
 };
 await checkPaper();
 await page.locator('#save-state').filter({hasText:'Lokal gespeichert'}).waitFor();
 await page.reload();await page.locator('.file-open').first().click();await checkPaper();
 await click('Datei');
 await save(/^Word-Datei/,'writer-output.docx');
 await save(/^LibreOffice-Datei/,'writer-output.odt');
 await save(/^PDF-Datei/,'writer-output.pdf');
 for(const ext of ['docx','odt']){
  await open('writer-output.'+ext);
  await checkPaper();
 }
 await click('Datei');await save(/^Word-Datei/,'writer-via-odt.docx');
 console.log('PASS Writer rich text, table edit, image, save, reopen, DOCX, ODT and PDF downloads');
 phase='Writer image descriptions';
 {
  const img=page.locator('article.paper img').first();
  const original=['Tal & "See"','Blau <grün>'],edited=['Berg "Ötztal"','Oben & unten\n<Ort>'];
  async function checkPicture(expected){
   await img.waitFor();
   assert.deepEqual(await img.evaluate(n=>[n.title,n.alt]),expected);
  }
  async function editPicture(before,after){
   await img.click();
   await click('Bildbeschreibung und Beschriftung');
   for(const [index,name] of ['Bildtitel','Alternativtext'].entries()){
    assert.equal(await label(name).inputValue(),before[index]);
    await label(name).fill(after[index]);
   }
   await click('Übernehmen');
   await checkPicture(after);
  }
  await open('picture-legacy.odt');
  await checkPicture(['','Bergsee']);
  await open('picture-external.odt');
  await checkPicture(['','']);
  await open('picture-title.docx');
  await checkPicture(original);
  await editPicture(original,edited);
  await page.locator('#save-state').filter({hasText:'Lokal gespeichert'}).waitFor();
  await page.reload();await page.locator('.file-open').first().click();await checkPicture(edited);
  await click('Datei');
  await save(/^Word-Datei/,'picture-title-out.docx');
  await save(/^LibreOffice-Datei/,'picture-title-out.odt');
  for(const ext of ['docx','odt']){
   await open('picture-title-out.'+ext);
   await checkPicture(edited);
  }
  await editPicture(edited,['','']);
  await click('Datei');
  await save(/^Word-Datei/,'picture-clear.docx');
  await save(/^LibreOffice-Datei/,'picture-clear.odt');
  for(const ext of ['docx','odt']){
   await open('picture-clear.'+ext);
   await checkPicture(['','']);
  }
  console.log('PASS Writer picture title, multiline description, local reload, DOCX and ODT, clearing both');
 }
 phase='Writer named page layout';
 await open('layout-brief.odt');
 await paper.getByText('Vorlage Brief',{exact:true}).waitFor();
 await click('Datei');await save(/^Word-Datei/,'layout-brief.docx');
 phase='Writer page numbers';
 {
  const editor=page.locator('article.paper[contenteditable]').first();
  for(const [alignment,option] of [['right','Unten rechts'],['center','Unten mittig'],['left','Unten links']]){
   const stem='number-'+alignment;
   await open(alignment==='center'?'number-blank.docx':'number-text.docx');
   await editor.waitFor();
   await click('Einfügen');await click(/Weitere Seitenfelder/);await click(/Seitenzahlen/);await click(option);
   await click('Datei');await save(/^Word-Datei/,stem+'.docx');
   await open(stem+'.docx');await editor.waitFor();
   await click('Datei');await save(/^LibreOffice-Datei/,stem+'.odt');
   await open(stem+'.odt');await editor.waitFor();
   await click('Datei');await save(/^Word-Datei/,stem+'-again.docx');
  }
  await click('Einfügen');await click(/Weitere Seitenfelder/);await click(/Seitenzahlen/);await click('Keine Seitenzahlen');
  await click('Datei');await save(/^LibreOffice-Datei/,'number-removed.odt');
  await open('number-cached.docx');await editor.waitFor();
  await click('Datei');await save(/^Word-Datei/,'number-right-cached.docx');
 }
 phase='Writer header page numbers';
 {
  for(const [kind,option] of [['solo','Oben mittig'],['inline','Kopfzeile – hinter dem Text'],['separate','Oben rechts']]){
   const stem='header-'+kind;
   await open(kind==='solo'?'number-blank.docx':'number-header.docx');
   await paper.waitFor();
   await click('Einfügen');await click(/Weitere Seitenfelder/);await click(/Seitenzahlen/);await click(option);
   await click('Datei');await save(/^Word-Datei/,stem+'.docx');
   await open(stem+'.docx');await paper.waitFor();
   await click('Datei');await save(/^LibreOffice-Datei/,stem+'.odt');
   await open(stem+'.odt');await paper.waitFor();
   await click('Datei');await save(/^Word-Datei/,stem+'-again.docx');
  }
  await click('Einfügen');await click(/Weitere Seitenfelder/);await click(/Seitenzahlen/);await click('Keine Seitenzahlen');
  await click('Datei');await save(/^LibreOffice-Datei/,'header-removed.odt');
 }
 phase='Writer empty paragraphs';
 {
  await open('placeholders.docx');
  const paragraphs=page.locator('article.paper[contenteditable] table td').first().locator('p');
  const checkBlanks=async()=>{
   await paragraphs.last().waitFor();
   assert.deepEqual(await paragraphs.evaluateAll(nodes=>nodes.map(p=>[p.textContent,p.querySelectorAll('br:not([data-alp-caret-only])').length])),
    [['Start',0],['',0],['Mitte',0],['',1],['Ende',0],['',0],['Nachtrag',2]]);
  };
  await paragraphs.last().click();
  await paragraphs.last().evaluate(p=>{
   const range=document.createRange();
   range.selectNodeContents(p);range.collapse(false);
   getSelection().removeAllRanges();getSelection().addRange(range);
  });
  await page.keyboard.press('Enter');
  await page.keyboard.press('Enter');
  await page.keyboard.insertText('Nachtrag');
  await page.keyboard.press('Shift+Enter');
  await page.keyboard.press('Shift+Enter');
  await checkBlanks();
  await page.locator('#save-state').filter({hasText:'Lokal gespeichert'}).waitFor();
  await page.reload();await page.locator('.file-open').first().click();
  await checkBlanks();
  await click('Datei');await save(/^Word-Datei/,'placeholders-copy.docx');
  await save(/^LibreOffice-Datei/,'placeholders-copy.odt');
  for(const ext of ['docx','odt']){
   await open('placeholders-copy.'+ext);
   await checkBlanks();
  }
 }
 phase='Writer manual line breaks';
 {
  await open('line-styles.docx');
  const cells=page.locator('article.paper[contenteditable] table').first().locator('td,th');
  const checkLines=async extra=>{
   await cells.nth(2).waitFor();
   const info=await cells.evaluateAll(nodes=>nodes.map(cell=>{
    const p=cell.querySelector('p');
    const runs=[...p.querySelectorAll('span')].filter(s=>s.textContent);
    return [p.style.textAlign,p.querySelectorAll('br').length,p.textContent,runs[0]?.style.fontSize];
   }));
   assert.deepEqual(info,[['right',3,'NordSüdGrüße aus Wien'+extra,'14pt'],
    ['center',0,'Nord Süd','15pt'],['left',0,'NordSüd','16pt'],['right',1,'NordSüd','17pt']]);
   const styles=await cells.first().evaluate(cell=>[...cell.querySelectorAll('span')]
    .filter(s=>s.textContent).map(s=>[s.textContent,s.style.fontWeight,s.style.fontStyle,s.style.fontSize]));
   assert.ok(styles.some(([t,b])=>t.includes('Nord')&&b==='bold'));
   assert.ok(styles.some(([t,,i,size])=>t.includes('Grüße')&&i==='italic'&&size==='12pt'));
  };
  await checkLines('');
  const extra=' – Sommer im Gebirge'.repeat(12);
  await cells.first().click();
  await cells.first().evaluate(cell=>{
   const range=document.createRange();
   range.selectNodeContents(cell.querySelector('p'));range.collapse(false);
   getSelection().removeAllRanges();getSelection().addRange(range);
  });
  await page.keyboard.insertText(extra);
  await click('Datei');await save(/^Word-Datei/,'line-styles-copy.docx');
  await save(/^LibreOffice-Datei/,'line-styles-copy.odt');
  await open('line-styles-copy.docx');await checkLines(extra);
  await click('Datei');await save(/^Word-Datei/,'line-styles-again.docx');
  console.log('PASS DOCX cell breaks, distinct paragraph styles, long text and repeated export');
 }
 phase='Writer merged table';
 {
  const view=async (name,edited='Mitte Neu')=>{
   await open(name);
   const t=page.locator('article.paper[contenteditable] table').first();
   await t.waitFor();
   const last=edited==="Mitte"?2160:2520;
   assert.deepEqual(await t.evaluate(t=>Array.from(t.rows,r=>Array.from(r.cells,c=>
    [c.textContent.trim(),c.colSpan,c.rowSpan,Math.round(parseFloat(c.style.width)*1440/2.54),c.style.verticalAlign]))),[
    [['West',2,1,3600,'top'],['Nord',1,2,2880,'bottom'],['Ost',1,1,last,'top']],
    [['A',1,1,1440,'middle'],['B',1,1,2160,'bottom'],[edited,1,1,last,'middle']],
    [['C',1,1,1440,'bottom'],['D',1,1,2160,'top'],['E',1,1,2880,'middle'],['F',1,1,last,'bottom']]
   ],name);
   return t;
  };
  const table=await view('joined.docx','Mitte');
  await table.getByText('Mitte',{exact:true}).click();
  await page.keyboard.press('End');
  await page.keyboard.insertText(' Neu');
  const dialog=async text=>{
   await table.getByText(text,{exact:true}).click();
   await click('Einfügen');
   if(await button('Tabellenwerkzeuge').count())await click('Tabellenwerkzeuge');
   await click('Tabellenformatierung');
  };
  const apply=()=>page.locator('#modal').getByRole('button',{name:'Anwenden',exact:true}).click();
  await dialog('West');
  assert.ok(await label('Spaltenbreite (cm)').isDisabled());
  assert.ok(await label('Anwenden auf').evaluate(n=>n.options[2].disabled));
  await apply();
  await dialog('Mitte Neu');
  await label('Spaltenbreite (cm)').fill('4.445');
  await apply();
  await click('Datei');
  await save(/^Word-Datei/,'joined-copy.docx');
  await save(/^LibreOffice-Datei/,'joined-copy.odt');
  await view('joined-copy.docx');
  await view('joined-copy.odt');
  await click('Datei');
  await save(/^Word-Datei/,'joined-via-odt.docx');
  await view('joined-via-odt.docx');
  console.log('PASS Writer merged table widths, alignment and edit beside rowspan through DOCX and ODT');
 }
 phase='Writer vertical cell alignment';
 {
  await open('vertical-cells.docx');
  const cells=page.locator('article.paper[contenteditable] table').first().locator('td,th');
  const check=async expected=>{
   await cells.nth(4).waitFor();
   assert.deepEqual(await cells.evaluateAll(nodes=>nodes.map(c=>c.style.verticalAlign)),expected);
  };
  await check(['top','middle','bottom','top','']);
  await cells.nth(3).click();
  await click('Einfügen');
  if(await button('Tabellenwerkzeuge').count())await click('Tabellenwerkzeuge');
  await click('Tabellenformatierung');
  await label('Vertikale Ausrichtung').selectOption('middle');
  assert.equal(await label('Spaltenbreite (cm)').inputValue(),'3.048');
  await page.locator('#modal').getByRole('button',{name:'Anwenden',exact:true}).click();
  const expected=['top','middle','bottom','middle',''];
  await check(expected);
  await click('Datei');
  await save(/^Word-Datei/,'vertical-copy.docx');
  await save(/^LibreOffice-Datei/,'vertical-copy.odt');
  await open('vertical-copy.odt');
  await check(expected);
  await click('Datei');
  await save(/^Word-Datei/,'vertical-via-odt.docx');
  await open('vertical-via-odt.docx');
  await check(expected);
  await open('vertical-inherited.odt');
  await check(['bottom','top','middle','','bottom']);
  console.log('PASS Writer vertical cell alignment, dialog, DOCX and ODT round trip');
 }
 phase='Writer table navigation and structure';
 {
  await open('rich-writer.docx');
  const paper=page.locator('article.paper[contenteditable]').first();
  const cells=paper.locator('td,th');
  const table=paper.locator('table').first();
  const matrix=()=>table.evaluate(t=>Array.from(t.rows,r=>Array.from(r.cells,c=>c.textContent.trim())));
  const at=()=>table.evaluate(t=>{
   const n=getSelection().anchorNode;
   const cell=(n.nodeType===1?n:n.parentElement).closest('td,th');
   return [cell?.parentElement.rowIndex,cell?.cellIndex];
  });
  const action=async name=>{
   if(await button('Tabellenwerkzeuge').count())await click('Tabellenwerkzeuge');
   await click(name);
  };
  const key=k=>page.keyboard.press(k);
  const type=text=>page.keyboard.insertText(text);
  await cells.nth(1).click();
  await key('Tab');assert.deepEqual(await at(),[1,0]);
  await key('Shift+Tab');assert.deepEqual(await at(),[0,1]);
  await key('Tab');await key('Tab');
  await click('Einfügen');
  await action('Spalte links einfügen');
  assert.deepEqual(await at(),[1,1]);
  await type('Tirol');
  await key('Shift+Tab');await key('Shift+Tab');await key('Shift+Tab');
  assert.deepEqual(await at(),[0,1]);
  await type('Land');
  await action('Zeile darunter einfügen');
  assert.deepEqual(await at(),[1,1]);
  await key('Shift+Tab');await type('Graz');
  await key('Tab');await type('Steiermark');
  await key('Tab');await type('353');
  const expected=[['Ort','Land','Meter'],['Graz','Steiermark','353'],['Innsbruck','Tirol','574']];
  assert.deepEqual(await matrix(),expected);
  await action('Spalte rechts einfügen');
  await type('Verwerfen');
  const cancel=page.waitForEvent('dialog');
  cancelAxis=true;
  await action('Spalte löschen');
  assert.match((await cancel).message(),/Spalte 4 mit allen Inhalten/);
  assert.equal((await matrix())[1][3],'Verwerfen');
  cancelAxis=false;
  await action('Spalte löschen');
  assert.deepEqual(await at(),[1,2]);
  await action('Zeile darüber einfügen');
  await type('Entwurf');
  const remove=page.waitForEvent('dialog');
  await action('Zeile löschen');
  assert.match((await remove).message(),/Zeile 2 mit allen Inhalten/);
  assert.deepEqual(await at(),[1,2]);
  assert.deepEqual(await matrix(),expected);
  await table.evaluate(t=>{
   const a=t.rows[0].cells[0],b=t.rows[1].cells[1];
   getSelection().setBaseAndExtent(a,0,b,b.childNodes.length);
  });
  await action('Spalte links einfügen');
  await page.getByText('Bitte genau eine Tabellenzelle wählen.',{exact:true}).first().waitFor();
  assert.deepEqual(await matrix(),expected);
  await page.locator('#save-state').filter({hasText:'Lokal gespeichert'}).waitFor();
  await page.reload();await page.locator('.file-open').first().click();
  assert.deepEqual(await matrix(),expected);
  await click('Datei');await save(/^Word-Datei/,'writer-table.docx');
  await save(/^LibreOffice-Datei/,'writer-table.odt');
  for(const ext of ['docx','odt']){
   await open('writer-table.'+ext);
   assert.deepEqual(await matrix(),expected);
   assert.equal(await paper.locator('img').count(),1);
   assert.deepEqual(await cells.evaluateAll(items=>items.map(c=>c.style.width)),Array(9).fill('5.08cm'));
  }
  await click('Datei');await save(/^Word-Datei/,'writer-table-via-odt.docx');
  console.log('PASS Writer Tab, Shift+Tab, table axes, delete confirmation, ambiguous selection, reload and DOCX/ODT');
  phase='Writer moving table rows and columns';
  await open('move-writer.docx');
  await cells.nth(3).click();
  await click('Einfügen');
  await action('Zeile nach unten');
  assert.deepEqual(await at(),[2,1]);
  await action('Spalte nach links');
  assert.deepEqual(await at(),[2,0]);
  await key('End');await type(' m');
  const moved=[['Meter','Ort'],['353','Graz'],['574 m','Innsbruck']];
  assert.deepEqual(await matrix(),moved);
  await action('Spalte nach links');
  await page.getByText('Der Tabellenrand ist erreicht.').first().waitFor();
  await action('Tabellenschritt zurück');
  assert.deepEqual(await matrix(),moved.map(row=>[row[1],row[0]]));
  await key('Control+z');
  assert.deepEqual(await matrix(),[['Ort','Meter'],['Innsbruck','574 m'],['Graz','353']]);
  await key('Control+y');await key('Control+y');
  assert.deepEqual(await matrix(),moved);
  await action('Zeile nach oben');
  await action('Spalte nach rechts');
  assert.deepEqual(await matrix(),[['Ort','Meter'],['Innsbruck','574 m'],['Graz','353']]);
  await key('Control+z');await key('Control+z');
  assert.deepEqual(await matrix(),moved);
  await page.locator('#save-state').filter({hasText:'Lokal gespeichert'}).waitFor();
  await page.reload();await page.locator('.file-open').first().click();
  assert.deepEqual(await matrix(),moved);
  await click('Datei');await save(/^Word-Datei/,'moved-table.docx');
  await save(/^LibreOffice-Datei/,'moved-table.odt');
  console.log('PASS Writer row and column movement, edits, bounds, history and reload');
  phase='Writer table history';
  await open('rich-writer.docx');
  const checkCells=async(step,expected)=>{
   const actual=await matrix();
   assert.deepEqual(actual,expected,step+' expected '+JSON.stringify(expected)+' received '+JSON.stringify(actual));
  };
  const original=[['Ort','Meter'],['Innsbruck','574']];
  await cells.nth(3).click();
  await click('Einfügen');
  await action('Spalte löschen');
  await checkCells('remove column',[['Ort'],['Innsbruck']]);
  await key('Control+z');
  await checkCells('undo column',original);
  assert.deepEqual(await at(),[1,1]);
  cancelAxis=true;
  await key('Control+y');
  await checkCells('cancel redo',original);
  cancelAxis=false;
  await key('Control+y');
  await checkCells('redo column',[['Ort'],['Innsbruck']]);
  await paper.evaluate(el=>{
   const events=[];
   el.tableEvents=events;
   for(const name of ['keydown','beforeinput','input'])el.addEventListener(name,e=>{
    events.push([name,e.inputType||e.key,e.defaultPrevented]);
   });
  });
  await key('End');await page.keyboard.type(' Stadt');
  assert.equal((await matrix())[1][0],'Innsbruck Stadt');
  // A browser may record a typing run as one step or as individual keys.
  // Every undo must shorten the suffix without changing the table.
  let typed='Innsbruck Stadt';
  while(typed!=='Innsbruck'){
   await key('Control+z');
   // The final space can be a separate undo step and may be nonbreaking.
   const actual=await matrix(),value=(await cells.nth(1).textContent()).replaceAll('\u00a0',' ');
   assert.ok(value?.startsWith('Innsbruck')&&typed.startsWith(value)&&value.length<typed.length,
    'cell text undo from '+typed+' received '+JSON.stringify(actual)+' events '+JSON.stringify(await paper.evaluate(el=>el.tableEvents.slice(-8))));
   await checkCells('native text undo',[['Ort'],[value.trimEnd()]]);
   typed=value;
  }
  await key('End');await type(' Altstadt');
  await action('Tabellenschritt zurück');
  const edited=[original[0],['Innsbruck Altstadt','574']];
  await checkCells('restore beside edited cell',edited);
  await action('Zeile löschen');
  await checkCells('delete row',[original[0]]);
  await key('Control+z');
  await checkCells('restore row',edited);
  await action('Tabellenschritt wiederholen');
  await checkCells('redo row',[original[0]]);
  await action('Tabellenschritt zurück');
  await action('Spalte links einfügen');
  await type('Tirol');
  await action('Zeile darüber einfügen');
  await type('Land');
  const expanded=[['Ort','','Meter'],['','Land',''],['Innsbruck Altstadt','Tirol','574']];
  await checkCells('insert both axes',expanded);
  await action('Tabellenschritt zurück');
  await action('Tabellenschritt zurück');
  await checkCells('undo both axes',edited);
  assert.deepEqual(await cells.evaluateAll(items=>items.map(c=>c.style.width)),Array(4).fill('7.62cm'));
  await action('Tabellenschritt wiederholen');
  await action('Tabellenschritt wiederholen');
  await checkCells('redo both axes',expanded);
  await click('Start');
  await click('Rückgängig');
  assert.equal((await matrix()).length,2);
  await click('Wiederholen');
  await checkCells('ribbon redo',expanded);
  await page.locator('#save-state').filter({hasText:'Lokal gespeichert'}).waitFor();
  await page.reload();await page.locator('.file-open').first().click();
  await checkCells('reload',expanded);
  await click('Datei');await save(/^Word-Datei/,'writer-table-redone.docx');
  await save(/^LibreOffice-Datei/,'writer-table-redone.odt');
  console.log('PASS Writer table undo, redo, cancellation, surviving cell edits, native text undo and reload');
 }
 {
  const edge=await page.evaluate(async()=>{
   const {editTableAxis}=await import('./assets/word-table.js');
   const editor=document.createElement('div');
   editor.contentEditable='true';
   editor.innerHTML='<table><tr><td><strong>A</strong></td><td>B</td></tr><tr><td>C</td><td>D</td></tr></table>';
   document.body.append(editor);
   try{
    const table=editor.firstElementChild,first=table.rows[0].cells[0];
    const notices=[];
    const run=action=>{
     const range=document.createRange();range.selectNodeContents(table.rows[0].cells[0]);
     editTableAxis({notice:m=>notices.push(m)},editor,action,range);
    };
    const head=table.createTHead();
    head.append(table.rows[0]);
    run('row-down');
    const section=head.rows[0].cells[0]===first&&notices.at(-1).includes('Tabellenabschnitt');
    table.tBodies[0].prepend(head.rows[0]);head.remove();
    first.colSpan=2;
    run('col-right');
    const merged=table.rows[0].cells[0]===first&&notices.at(-1).includes('verbundene Zellen');
    first.colSpan=1;
    run('col-remove');run('undo');
    const restored=table.rows[0].cells[0]===first&&first.innerHTML==='<strong>A</strong>';
    run('row-add');run('redo');
    const branched=table.rows.length===3&&table.rows[0].cells.length===2&&notices.at(-1).includes('Kein weiterer');
    table.rows[2].cells[0].colSpan=2;
    run('undo');
    const blocked=table.rows.length===3&&notices.at(-1).includes('nicht sicher');
    table.rows[2].cells[0].colSpan=1;
    table.rows[0].after(table.rows[2]);
    run('undo');
    const reordered=table.rows[1].textContent==='CD'&&table.rows.length===3&&notices.at(-1).includes('nicht sicher');
    for(let i=0;i<21;i++)run('row-add');
    for(let i=0;i<21;i++)run('undo');
    return [section,merged,restored,branched,blocked,reordered,table.rows.length,notices.at(-1).includes('Kein weiterer')];
   }finally{editor.remove();}
  });
  assert.deepEqual(edge,[true,true,true,true,true,true,4,true]);
  console.log('PASS table node identity, new branch, merged and reordered guards, 20-step history');
 }
 {
  const edge=await page.evaluate(async()=>{
   const {editTableAxis,tableTab}=await import('./assets/word-table.js');
   const editor=document.createElement('div');
   editor.contentEditable='true';
   editor.innerHTML='<table><tr><td>Außen<table><tr><td>A</td><td>B</td></tr></table></td><td>Z</td></tr></table>';
   document.body.append(editor);
   try{
    const [outer,inner]=editor.querySelectorAll('table');
    const select=cell=>getSelection().collapse(cell,0);
    const move=shiftKey=>{
     const event=new KeyboardEvent('keydown',{key:'Tab',shiftKey,cancelable:true});
     tableTab(event,editor);
     return event.defaultPrevented;
    };
    const notices=[];
    const edit=action=>editTableAxis({notice:m=>notices.push(m)},editor,action,getSelection().getRangeAt(0));
    const cells=inner.rows[0].cells;
    select(cells[0]);
    const start=move(true),inside=move(false),end=move(false);
    edit('col-before');
    const values=Array.from(cells,c=>c.textContent);
    cells[0].colSpan=2;
    select(cells[0]);
    edit('row-add');
    return [start,inside,end,values,outer.rows[0].cells.length,inner.rows.length,notices.length];
   }finally{editor.remove();}
  });
  assert.deepEqual(edge,[false,true,false,['A','','B'],2,1,1]);
  console.log('PASS Writer nested table, untrapped Tab at both boundaries and merged cell guard');
 }
 {
  phase='Missing Writer picture';
  assert.deepEqual(warnings,[]);
  cancelPicture=true;
  const warning=page.waitForEvent('dialog',d=>d.message().startsWith(pictureWarning));
  await open('missing-picture.docx');
  assert.match((await warning).message(),/0 von 1/);
  await page.reload();
  assert.equal(await page.getByText('missing-picture',{exact:true}).count(),0);
  cancelPicture=false;
  await open('missing-picture.docx');
  const copy=page.locator('article.paper[contenteditable]').first();
  assert.match(await copy.innerText(),/Ende März/);
  assert.equal(await copy.locator('img').count(),0);
  assert.equal(warnings.length,2);
  console.log('PASS missing Writer picture prompts before opening a partial copy');
  phase='Damaged Writer picture';
  await open('broken-picture.docx');
  const article=page.locator('article.paper[contenteditable]').first();
  await article.locator('img').waitFor({state:'attached'});
  assert.equal(await article.locator('img').evaluate(i=>i.naturalWidth),0);
  await click('Datei');
  let incomplete=false;
  const onDownload=()=>{incomplete=true;};
  page.on('download',onDownload);
  for(const [command,format] of [[/^PDF-Datei/,'PDF'],[/^Word-Datei/,'DOCX'],[/^Word-Vorlage/,'DOTX'],[/^LibreOffice-Datei/,'ODT'],[/^HTML \(/,'HTML']]){
   await click(command);
   await page.getByText(new RegExp('Bild konnte nicht geladen werden .*Bild 1 im Abschnitt.*'+format+' nicht gespeichert')).waitFor();
   assert.equal(incomplete,false);
  }
  page.off('download',onDownload);
  await click('Start');
  await article.focus();
  await article.locator('img').evaluate(img=>{
   const range=document.createRange();range.selectNode(img);
   const selection=getSelection();selection.removeAllRanges();selection.addRange(range);
  });
  await page.keyboard.press('Delete');
  assert.equal(await article.locator('img').count(),0);
  await click('Datei');await save(/^LibreOffice-Datei/,'repaired-writer.odt');
  console.log('PASS damaged Writer image blocks five exports until removed');
  phase='Writer large DOCX';
  page.setDefaultTimeout(90000);
  const begin=Date.now();
  await open('volume.docx');
  const volume=page.locator('article.paper[contenteditable]').first();
  const verifyVolume=async()=>{
   const text=await volume.innerText();
   assert.deepEqual(text.match(/Absatz \d{4}/g),Array.from({length:600},(_,i)=>'Absatz '+String(i+1).padStart(4,'0')));
   assert.equal(await volume.locator('table').count(),6);
   assert.equal(await volume.locator('img').count(),6);
   await page.waitForFunction(()=>document.querySelector('article.paper[contenteditable] p')?.style.getPropertyValue('--alp-natural-leading'),null,{timeout:10000});
   const layout=await volume.evaluate(paper=>{
    const paragraph=paper.querySelector('p'),sample=document.createElement('span');
    const {fontFamily,fontSize,fontWeight,fontStyle,lineHeight}=paragraph.style;
    Object.assign(sample.style,{fontFamily,fontSize,fontWeight,fontStyle,lineHeight:'normal',position:'absolute',visibility:'hidden'});
    sample.textContent='Ágj';document.body.append(sample);
    const natural=sample.offsetHeight;sample.remove();
    const cell=getComputedStyle(paper.querySelector('td'));
    return [Number(lineHeight),natural,parseFloat(getComputedStyle(paragraph).lineHeight),parseFloat(cell.paddingTop),parseFloat(cell.paddingLeft)];
   });
   const [factor,natural,actual,top,left]=layout;
   assert.equal(factor,1.15);
   assert.ok(natural>0&&Math.abs(actual-natural*factor)<0.1,JSON.stringify(layout));
   assert.ok(top===0&&Math.abs(left-7.2)<0.1,JSON.stringify(layout));
  };
  await verifyVolume();
  console.log('PASS Writer 600 paragraphs and six tables and images opened in',Date.now()-begin,'ms');
  await volume.click();await page.keyboard.press('Control+End');await page.keyboard.insertText(' Schlussprüfung.');
  await page.locator('#save-state').filter({hasText:'Lokal gespeichert'}).waitFor();
  await page.reload();await page.locator('.file-open').first().click();
  await verifyVolume();assert.match((await volume.innerText()).trim(),/Schlussprüfung\.$/);
  await click('Datei');await save(/^Word-Datei/,'volume-copy.docx');
  await save(/^LibreOffice-Datei/,'volume-copy.odt');
  console.log('PASS Writer long document reopened and DOCX and ODT saved after',Date.now()-begin,'ms');
  await save(/^PDF-Datei/,'volume-copy.pdf');
  console.log('PASS Writer PDF saved after',Date.now()-begin,'ms');
  page.setDefaultTimeout(16000);
 }
 phase='Writer';
 await start('Writer');
 const editor=page.locator('article.paper[contenteditable]').first();
 await editor.click();await page.keyboard.type('Test');await page.keyboard.press('Enter');
 await page.keyboard.insertText('Österreich');await page.keyboard.press('Backspace');
 assert.match(await editor.innerText(),/Test\s+Österreic/);
 console.log('PASS Writer direct keyboard input');
 phase='PDF';
 await start('PDF');await click('Seiten');await page.locator('.toolbar button').first().waitFor();
 await open('slides.pdf');
 async function pdfPage(number,portrait=false,total=2){
  await page.getByText('Seite '+number+' von '+total+' ·',{exact:false}).first().waitFor();
  await page.waitForFunction(({number,portrait})=>{
   const thumb=document.querySelector('button[data-page="'+number+'"][aria-current="page"] canvas');
   const view=document.querySelector('.alp-pdf-overlay')?.getBoundingClientRect();
   return thumb&&view?.width>0&&[thumb,view].every(box=>portrait?box.height>box.width:box.width>box.height);
  },{number,portrait});
 }
 await pdfPage(1);
 await click('Seiten');await click('Seite nach unten');await pdfPage(2);
 await click('Start');await click('Rückgängig');await pdfPage(1);
 await click('Wiederholen');await pdfPage(2);
 await click('Seiten');await click('Rechts drehen');await pdfPage(2,true);
 await click('Start');await save('PDF speichern','moved.pdf');
 await open('moved.pdf');await pdfPage(1);
 await page.locator('button[data-page="2"]').click();await pdfPage(2,true);
 await click('Seiten');await click('Links drehen');await pdfPage(2);
 await click('Seiten extrahieren');await label('Seitenbereich').fill('2');
 await save('PDF speichern','extracted.pdf');
 console.log('PASS PDF page order, undo/redo focus, rotation, reopen and extraction');
 phase='narrow displays';
 await page.setViewportSize({width:390,height:844});
 for(const kind of ['Writer','Calc','Slides','PDF','Notes','Draw']){
  await start(kind);
  phase=kind+' ribbon keyboard';
  const ribbon=page.getByRole('toolbar',{name:'Menüband',exact:true});
  const tabs=ribbon.getByRole('button');
  const current=ribbon.locator('button[aria-pressed="true"]');
  const focused=ribbon.locator('button:focus');
  assert.equal(await ribbon.locator('button[tabindex="0"]').count(),1);
  assert.equal(await current.innerText(),'Start');
  await current.focus();
  phase=kind+' End visibility';
  await page.keyboard.press('End');
  assert.equal(await focused.innerText(),await tabs.last().innerText());
  const bounds=await focused.evaluate(async b=>{
   await new Promise(resolve=>requestAnimationFrame(resolve));
   const box=b.getBoundingClientRect(),bar=b.parentElement;
   return {left:box.left,right:box.right,height:box.height,width:innerWidth,scroll:bar.scrollLeft,client:bar.clientWidth,zoom:getComputedStyle(b).zoom};
  });
  assert.ok(bounds.left>=-1&&bounds.right<=bounds.width+1,kind+' focus must be visible '+JSON.stringify(bounds));
  phase=kind+' wrap and activate File';
  await page.keyboard.press('ArrowRight');
  assert.equal(await focused.innerText(),'Datei');
  assert.equal(await current.innerText(),'Start');
  await page.keyboard.press('Enter');
  await ribbon.locator('button[aria-pressed="true"]:focus').filter({hasText:'Datei'}).waitFor();
  phase=kind+' return to Start';
  await page.keyboard.press('ArrowLeft');
  assert.equal(await focused.innerText(),await tabs.last().innerText());
  await page.keyboard.press('Home');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Space');
  await ribbon.locator('button[aria-pressed="true"]:focus').filter({hasText:'Start'}).waitFor();
  assert.equal(await ribbon.locator('button[tabindex="0"]').count(),1);
  phase=kind+' document to ribbon and back';
  if(kind==='Draw')await click('Verschieben');
  const source=kind==='Writer'?page.locator('article.paper[contenteditable]').first():
   kind==='Draw'?page.locator('svg.drawing'):
   kind==='PDF'?page.locator('.work-body button').first():
   label({Notes:'Inhalt',Slides:'Folientitel',Calc:'B2'}[kind]);
  const editing=!['PDF','Draw'].includes(kind);
  await source.focus();
  if(editing){
   await page.keyboard.insertText('Bergsee');
   await page.keyboard.press('Shift+ArrowLeft');
   await page.keyboard.press('Shift+ArrowLeft');
  }
  assert.ok(await source.evaluate(el=>document.activeElement===el),kind);
  await source.evaluate(el=>el.dispatchEvent(new KeyboardEvent('keydown',{key:'F10',altKey:true,isComposing:true,bubbles:true})));
  assert.ok(await source.evaluate(el=>document.activeElement===el),kind+' composing');
  await page.keyboard.press('Alt+F10');
  assert.equal(await focused.innerText(),'Start');
  await page.keyboard.press('End');
  await page.keyboard.press('Escape');
  assert.ok(await source.evaluate(el=>document.activeElement===el),kind+' Escape');
  if(editing){
   await page.keyboard.insertText('tal');
   const text=await source.evaluate(el=>el.value??el.innerText.trim());
   assert.equal(text,'Bergstal',kind);
  }
  await page.keyboard.press('Alt+F10');
  await page.keyboard.press('Home');
  await page.keyboard.press('Enter');
  await ribbon.locator('button[aria-pressed="true"]:focus').filter({hasText:'Datei'}).waitFor();
  await page.keyboard.press('Escape');
  await page.waitForFunction(el=>document.activeElement===el,await source.elementHandle(),{timeout:3000});
  phase=kind+' command navigation and selection';
  if(editing){
   await page.keyboard.press('End');
   await page.keyboard.press('Shift+ArrowLeft');
   await page.keyboard.press('Shift+ArrowLeft');
  }
  await page.keyboard.press('Alt+F10');
  const firstCommand=page.locator('.toolbar button:enabled:visible').first();
  if(engine==='chromium')await page.keyboard.press('Tab');
  else await firstCommand.focus();
  const inTools=()=>page.evaluate(()=>!!document.activeElement.closest('.toolbar'));
  assert.ok(await inTools(),kind+' command');
  await page.evaluate(()=>document.activeElement.dispatchEvent(new KeyboardEvent('keydown',{
   key:'Escape',isComposing:true,bubbles:true,cancelable:true
  })));
  assert.ok(await inTools(),kind+' composing command');
  await page.keyboard.press('Escape');
  await page.waitForFunction(el=>document.activeElement===el,await source.elementHandle(),{timeout:3000});
  if(editing){
   // Continuing the selection left must extend it, not shrink it.
   await page.keyboard.press('Shift+ArrowLeft');
   await page.keyboard.insertText('teg');
   assert.equal(await source.evaluate(el=>el.value??el.innerText.trim()),'Bergsteg',kind);
  }
  phase=kind+' file command and return';
  await page.keyboard.press('Alt+F10');
  await page.keyboard.press('Home');
  await page.keyboard.press('Enter');
  await ribbon.locator('button[aria-pressed="true"]:focus').filter({hasText:'Datei'}).waitFor();
  await firstCommand.focus();
  assert.ok(await inTools(),kind+' file command');
  await page.keyboard.press('Escape');
  await page.waitForFunction(el=>document.activeElement===el,await source.elementHandle(),{timeout:3000});
  console.log('PASS command focus, IME guard and return',kind);
  console.log('PASS ribbon shortcut and return',kind);
  console.log('PASS ribbon focus and keyboard',kind);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),kind);
 }
 assert.deepEqual(errors,[]);
 console.log('PASS six narrow viewports');
}catch(error){
 if(process.env.GITHUB_ACTIONS==='true'){
  const detail=(String(error.stack).split('\n').find(line=>line.includes('qa.mjs:'))?.trim()+' '+String(error.message)).split('\n').slice(0,5).join(' ').slice(0,350).replaceAll('%','%25').replaceAll('\r',' ');
  console.error('::error title='+engine+' '+phase+'::'+detail);
 }
 throw error;
}finally{await browser.close();}
