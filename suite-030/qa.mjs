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
 let cancelReview=false,cancelSheet=false,cancelPicture=false,cancelDate=false;
 const pictureWarning='Nicht alle Bilder wurden übernommen';
 const warnings=[];page.on('dialog',d=>{if(d.message().startsWith(pictureWarning))warnings.push(d.message());});
 page.on('dialog',d=>d.message().startsWith('Diese Datenkopie enthält keine Schriftformatierung')||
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
  await home();
  const initial=await page.evaluate(()=>performance.getEntriesByType('resource').map(e=>new URL(e.name).pathname));
  for(const asset of ['hyphenation-0164.js','alpinepdf-0212.js','slide-position.js','jszip.min-Brn995oq.js'])
   assert.ok(!initial.some(path=>path.endsWith('/'+asset)),asset);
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
  await home();
  console.log('PASS typing before and during the first hyphenation request');
  {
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
   await home();
  }
  console.log('PASS deferred Writer and PDF assets, navigation during download and reopen');
  if(engine==='chromium'){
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
  const stored=await page.evaluate(()=>new Promise((resolve,reject)=>{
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
  assert.equal(stored,0,'cancelled import must not persist a project');
 }
 cancelSheet=false;
 for(const ext of ['xlsx','ods']){
  await open('hidden.'+ext);
  assert.equal(await label('B1').inputValue(),'Interne Spalte');
  assert.equal(await label('A2').inputValue(),'Interne Zeile');
  await click('Intern');
  assert.equal(await label('A1').inputValue(),'Interner Wert');
 }
 console.log('PASS XLSX and ODS hidden sheet warning, cancellation and explicit import');
 phase='XLSX and archive import';
 await open('input.xlsx');
 const checks=await page.evaluate(async()=>{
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
  const defaults='<Types><Default Extension="bin" ContentType="application/vnd.ms-excel.sheet.binary.macroEnabled.main"/></Types>';
  const sheet=new Zip().file(part,'<workbook/>').file('[Content_Types].xml',defaults);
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
  const safe=new Zip().file(doc,page('<w:t>INCLUDETEXT</w:t><w:fldSimple w:instr="PAGE"/><w:fldSimple w:instr="MERGEFIELD Link"/>'));
  await officeArchive(await safe.generateAsync({type:'uint8array'}),doc);
  for(const [main,path,xml] of [
   [doc,'word/header1.xml',page('<w:fldSimple w:instr=" INCLUDEPICTURE "/>')],
   [doc,doc,page('<w:fldChar w:fldCharType="begin"/><w:instrText>INCLUDE</w:instrText><w:instrText>TEXT</w:instrText><w:fldChar w:fldCharType="end"/>')],
   ['content.xml','content.xml','<p><dde-connection-decl/></p>']
  ]){
   const file=new Zip().file(main,'<p/>').file(path,xml);
   try{await officeArchive(await file.generateAsync({type:'uint8array'}),main);results.push('accepted');}
   catch(e){results.push(e.message);}
  }
  return results;
 });
 assert.equal(checks.length,9);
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
 phase='Independent ODS calendar and column styles';
 await open('calendar.ods');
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
 await open('calendar.ods');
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
   for(const [i,key] of ['B1','C1','D1','E1','A2','B2','C2','D2'].entries())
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
 phase='Calc cross-sheet references';
 await open('linked.xlsx');
 const checkLookups=async()=>{
  for(const [cell,value] of [['D1','50'],['E1','1'],['F1','30']])assert.equal(await label(cell).inputValue(),value,cell);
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
 await click('Datei');await save(/Excel-Arbeitsmappe/,'linked-via-ods.xlsx');
 console.log('PASS ODS references, edits and recalculation across sheets');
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

 phase='PPTX character formatting';
 await open('input.pptx');
 const showStyle=()=>page.getByText('Schrift für Text 1',{exact:true}).click();
 await showStyle();
 const styles=['Fett','Kursiv','Unterstrichen'].map(name=>label(name+' für Text 1'));
 for(const field of styles)assert.equal(await field.inputValue(),'');
 for(const [i,field] of styles.entries())await field.selectOption(i===2?'sng':'1');
 await click('Folie nach hinten');await click('Folie nach vorne');await showStyle();
 assert.deepEqual(await Promise.all(styles.map(field=>field.inputValue())),['1','1','sng']);
 await save('PPTX-Kopie herunterladen','styled.pptx');
 await click('Schließen');
 await open('styled.pptx');await showStyle();
 assert.deepEqual(await Promise.all(styles.map(field=>field.inputValue())),['1','1','sng']);
 await styles[0].selectOption('0');
 await styles[1].selectOption('');
 await styles[2].selectOption('none');
 await save('PPTX-Kopie herunterladen','styled-off.pptx');
 await click('Schließen');
 const allowed=await page.evaluate(async()=>{
  const {editableRuns030}=await import('./assets/presentation.js');
  const xml=new DOMParser().parseFromString('<p:sld xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><p:sp><a:spLocks noTextEdit="1"/><a:r><a:t>locked</a:t></a:r></p:sp><p:sp><a:fld><a:t>field</a:t></a:fld><a:r><a:t>text</a:t></a:r></p:sp></p:sld>','application/xml');
  return editableRuns030(xml).map(n=>n.textContent);
 });
 assert.deepEqual(allowed,['text']);
 console.log('PASS PPTX explicit and inherited character styles, fields and locks');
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
 await page.keyboard.press('Home');
 assert.equal(await slideTitle.innerText(),'Alpine 030');
 const navButton=name=>stage.getByRole('button',{name,exact:true});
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
 await click('Datei');await save(/PowerPoint/,'new.pptx');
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
  await click('Textfelder');await label('Textfeld auswählen').selectOption('new');
  await label('Text im Feld').fill('Zweite Zeile');await label('Oben (pt)').fill('470');
  await label('Feldfarbe').selectOption('127456');await click('Textfeld übernehmen');
  assert.equal(await overlay.count(),2);
  await click('Duplizieren');
  await click('Textfelder');await click('Textfeld entfernen');
  assert.equal(await overlay.count(),1);
  await click('Folientabelle');await label('Tabellendaten').fill('Ort\tGäste\nGraz\t012');await click('Tabelle übernehmen');
  await click('Duplizieren'); // A third-slide table would otherwise collide with text box ID 4.
  await page.locator('#save-state').filter({hasText:'Lokal gespeichert'}).waitFor();
  await page.reload();await page.locator('.file-open').first().click();
  assert.equal(await overlay.count(),2);
  await click('Präsentieren');
  assert.equal(await page.locator('.slide-content .slide-labels text').count(),2);
  await click('Weiter');assert.equal(await page.locator('.slide-content .slide-labels text').count(),1);
  await click('Dialog schließen');
  await click('Datei');await save(/PowerPoint/,'labels.pptx');
  await click('Datei');await save('Folien als PDF (.pdf)','labels.pdf');
  await click('Datei');await save('Folien (.html)','labels.html');
  const html=await readFile(root+'labels.html','utf8');
  assert.ok(html.includes('Grüße &lt;Tirol&gt; &amp; Wien')&&!html.includes('Internes Textfeld'));
  await open('labels.pptx');await button('Textfeld 3').first().waitFor();
  await click('Textfeld einfügen');await page.keyboard.insertText('Nachtrag');
  await save('PPTX-Kopie herunterladen','labels-edited.pptx');
  await click('Schließen');
  console.log('PASS native text fields, history, copy, table, presentation, reload and editable exports');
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
  await page.locator('#save-state').filter({hasText:'Lokal gespeichert'}).waitFor();
  await page.reload();await page.locator('.file-open').first().click();
  assert.equal(await shape.getAttribute('alt'),'Rechteck · Blau');
  await click('Präsentieren');
  assert.equal(await page.locator('.present-dialog .slide-shape').getAttribute('alt'),'Rechteck · Blau');
  await click('Dialog schließen');
  await click('Datei');await save(/PowerPoint/,'native-shapes.pptx');
  await click('Datei');await save('Folien als PDF (.pdf)','native-shapes.pdf');
  await click('Datei');await save('Folien (.html)','native-shapes.html');
  const markup=await readFile(root+'native-shapes.html','utf8');
  assert.equal((markup.match(/data:image\/svg\+xml,/g)??[]).length,3);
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
 phase='Notes picture';
 {
  await start('Notes');
  await label('Inhalt').fill('See am Berg');
  await click('Notizbild');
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
 const failed=page.locator('#save-state').filter({hasText:'Speichern fehlgeschlagen'});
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
   const notes=docs=>docs.filter(d=>d?.kind==='notes').map(d=>d.data.pages[0].text);
   const current=notes(await read('documents'));
   const history=notes((await read('settings')).flatMap(s=>s?.versions?.map(v=>v.doc)??[]));
   return {current,history};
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
 await page.locator('#modal').getByText('Als Kopie öffnen',{exact:true}).first().click();
 await label('Inhalt').waitFor();
 assert.equal(await label('Inhalt').inputValue(),'Mit automatischem Stand');
 console.log('PASS invalid recovery entries skipped and latest valid copy opened');
 phase='Writer import';
 for(const name of ['input.docx','input.odt']){
  await open(name);
  const text=await page.locator('article.paper[contenteditable]').first().innerText();
  assert.match(text,/Grüße aus Österreich/);
 }
 console.log('PASS Writer DOCX and ODT imports');
 phase='Writer hidden';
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
 console.log('PASS PDF page tools');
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
  console.log('PASS ribbon focus and keyboard',kind);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),kind);
 }
 assert.deepEqual(errors,[]);
 console.log('PASS six narrow viewports');
}catch(error){
 if(process.env.GITHUB_ACTIONS==='true'){
  const detail=String(error.message).split('\n').slice(0,5).join(' ').slice(0,350).replaceAll('%','%25').replaceAll('\r',' ');
  console.error('::error title='+engine+' '+phase+'::'+detail);
 }
 throw error;
}finally{await browser.close();}
