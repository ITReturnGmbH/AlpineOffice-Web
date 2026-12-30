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
 let cancelSheet=false;
 page.on('dialog',d=>cancelSheet&&d.message().startsWith('XLSX als Datenkopie')?d.dismiss():d.accept());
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
 phase='XLSX cancellation';
 cancelSheet=true;
 const cancelled=page.waitForEvent('dialog',d=>d.message().startsWith('XLSX als Datenkopie'));
 await open('input.xlsx');
 await cancelled;
 await page.waitForFunction(()=>document.readyState==='complete');
 assert.equal(await page.getByText(/^XLSX als Datenkopie importiert/).count(),0);
 assert.equal(await label('A1').count(),0);
 cancelSheet=false;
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
  return results;
 });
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
 phase='Independent ODS calendar and column styles';
 await open('calendar.ods');
 assert.match(await label('A1').inputValue(),/1[.\s]?234,1250/);
 assert.match(await label('B1').inputValue(),/\$/);
 assert.match(await label('C1').inputValue(),/12,50\s*%/);
 for(const [key,day,value] of [['D1','1900-02-28','59'],['E1','1900-03-01','61'],['F1','2024-02-29','45351']]){
  assert.equal(await label(key).inputValue(),day);
  await label(key).click();
  assert.equal(await label(key).inputValue(),value);
 }
 await label('F1').fill('60');await label('F1').press('Tab');
 await click('Datei');await click(/OpenDocument-Tabelle/);
 await page.getByText(/nicht darstellbar/).waitFor();
 assert.equal(await label('F1').inputValue(),'1900-02-29');
 console.log('PASS ODS column defaults, date boundaries and rejection of fictitious date');
 phase='All supported ODS formats';
 const masksDownload=page.waitForEvent('download');
 await page.evaluate(async()=>{
  const {writeOds}=await import('./assets/ods.js');
  const {formatCode}=await import('./assets/number-format.js');
  const codes=['dd.mm.yyyy','yyyy-mm-dd','m/d/yy','mm-dd-yy'];
  for(const kind of ['number','group','percent','euro','dollar']){
   for(let digits=0;digits<=6;digits++)codes.push(formatCode(kind,digits));
  }
  const sheet={name:'Alle',cells:{},formats:{}};
  codes.forEach((code,i)=>{
   const key='A'+(i+1);
   sheet.cells[key]=i<4?'45292':'-1234.125';
   sheet.formats[key]=code;
  });
  await writeOds({title:'Masken',data:{sheets:[sheet]}},(cells,key)=>Number(cells[key]));
 });
 await (await masksDownload).saveAs(root+'masks.ods');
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
 await click('Bearbeiten');await click('Werte kopieren');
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
 await click('Bearbeiten');await click('Werte kopieren');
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
 const picture=button('Bild 1');
 assert.equal(await label('Links (cm)').inputValue(),'2.54');
 await picture.press('ArrowRight');
 assert.equal(await label('Links (cm)').inputValue(),'2.64');
 await picture.press('Shift+ArrowDown');
 assert.equal(await label('Oben (cm)').inputValue(),'6.08');
 await picture.scrollIntoViewIfNeeded();
 const rect=await picture.boundingBox();
 const x=rect.x+rect.width/2,y=rect.y+rect.height/2;
 await page.mouse.move(x,y);await page.mouse.down();
 await page.mouse.move(x+55,y+15,{steps:5});await page.mouse.up();
 assert.ok(Number(await label('Links (cm)').inputValue())>2.64);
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
 phase='Draw';
 await start('Draw');
 await click('Rechteck');
 const box=await page.locator('svg.drawing').boundingBox();
 await page.mouse.move(box.x+20,box.y+30);await page.mouse.down();
 await page.mouse.move(box.x+150,box.y+130);await page.mouse.up();
 await click('Datei');await save('Bild (.png)','drawing.png');
 await click('Datei');await save('Zeichnung als PDF (.pdf)','drawing.pdf');
 console.log('PASS Draw');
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
