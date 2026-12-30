import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
import {readFile,mkdir} from 'node:fs/promises';
const path='qa-output-modules';await mkdir(path,{recursive:true});
const browser=await chromium.launch({
 executablePath:process.env.CHROME_PATH||'/usr/bin/google-chrome',
 headless:true,args:['--no-sandbox','--disable-dev-shm-usage']
});
try{
 const page=await browser.newPage({acceptDownloads:true,viewport:{width:1200,height:850}});
 page.setDefaultTimeout(20000);
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(process.env.MODULES_URL||'http://127.0.0.1:4173/');
 assert.match(await page.title(),/Calc & Slides Labor/);
 const cell=(address)=>page.getByRole('textbox',{name:address,exact:true});
 async function odf(id,kind){
  const download=page.waitForEvent('download');
  await page.locator('#'+id).click();
  const file=await download;
  await file.saveAs(path+'/'+file.suggestedFilename());
  const bytes=await readFile(path+'/'+file.suggestedFilename());
  assert.equal(bytes.readUInt16LE(8),0);
  assert.equal(bytes.toString('ascii',30,38),'mimetype');
  return page.evaluate(async({bytes,kind})=>{
   const zip=await JSZip.loadAsync(Uint8Array.from(bytes),{checkCRC32:true});
   const mime=await zip.file('mimetype').async('string');
   if(mime!=='application/vnd.oasis.opendocument.'+kind)throw Error(mime);
   let content;
   for(const name of ['styles.xml','META-INF/manifest.xml','content.xml']){
    content=new DOMParser().parseFromString(await zip.file(name).async('string'),'application/xml');
    if(content.querySelector('parsererror'))throw Error(name);
   }
   const formula=content.getElementsByTagName('table:table-cell')[2];
   return {formula:formula?.getAttribute('table:formula'),value:formula?.getAttribute('office:value'),
    pages:content.getElementsByTagName('draw:page').length,text:content.documentElement.textContent};
  },{bytes:[...bytes],kind});
 }
 for(const [address,value] of [['A1','10'],['B1','5'],['C1','=SUM(A1:B1)']]){
  await cell(address).fill(value);await cell(address).press('Tab');
 }
 assert.equal(await cell('D1').evaluate(el=>el===document.activeElement),true);
 await cell('D1').press('Enter');
 assert.equal(await cell('D2').evaluate(el=>el===document.activeElement),true);
 const ods=await odf('ods','spreadsheet');
 assert.equal(ods.formula,'of:=SUM([.A1:.B1])');assert.equal(ods.value,'15');
 assert.equal(await page.locator('#grid tr:nth-child(2) td:nth-child(4) small').innerText(),'15');
 await cell('A1').fill('8');await cell('A1').press('Tab');
 assert.equal(await page.locator('#grid tr:nth-child(2) td:nth-child(4) small').innerText(),'13');
 const pending=page.waitForEvent('download');await page.locator('#csv-export').click();
 const saved=await pending;assert.equal(saved.suggestedFilename(),'AlpineCalc.csv');
 await saved.saveAs(path+'/calc.csv');
 assert.match((await readFile(path+'/calc.csv','utf8')),/8,5,=SUM\(A1:B1\)/);
 console.log('PASS real Chromium Calc edit, recalculation and CSV download');
 await page.locator('#csv-input').setInputFiles({
  name:'quoted.csv',mimeType:'text/csv',
  buffer:Buffer.from('Text,Zahl,Notiz\r\n"mit, Komma",3,"äöü"\r\n')
 });
 await page.waitForFunction(()=>document.querySelector('#status').textContent==='CSV geladen.');
 assert.equal(await cell('A2').inputValue(),'mit, Komma');
 assert.equal(await cell('C2').inputValue(),'äöü');
 await page.locator('#csv-input').setInputFiles({
  name:'too-wide.csv',mimeType:'text/csv',buffer:Buffer.from('1,2,3,4,5,6,7,8,9')});
 await page.waitForFunction(()=>document.querySelector('#status').textContent.includes('12 Zeilen'));
 assert.equal(await cell('C2').inputValue(),'äöü');
 await page.locator('#csv-input').setInputFiles({name:'oversized.csv',mimeType:'text/csv',buffer:Buffer.alloc(200001,65)
 });
 await page.waitForFunction(()=>document.querySelector('#status').textContent.startsWith('Fehler:'));
 assert.equal(await cell('A2').inputValue(),'mit, Komma');
 console.log('PASS real Chromium CSV quoted import and invalid-file no-change guarantee');
 await page.locator('#slides-tab').click();
 await page.locator('#slide-title').fill('Alpine AG');
 await page.locator('#slide-body').fill('Willkommen in Österreich');
 assert.equal(await page.locator('#preview h2').innerText(),'Alpine AG');
 await page.locator('#slide-add').click();
 await page.locator('#slide-title').fill('Zweite Folie');
 await page.locator('#slide-body').fill('<img src=x onerror=alert(1)>');
 assert.equal(await page.locator('#preview img').count(),0);
 assert.match(await page.locator('#preview p').innerText(),/<img src=x/);
 await page.locator('#slide-list button').first().click();
 assert.equal(await page.locator('#slide-title').inputValue(),'Alpine AG');
 const pendingSlide=page.waitForEvent('download');
 await page.locator('#slide-export').click();const draft=await pendingSlide;
 await draft.saveAs(path+'/slides.json');
 const bytes=await readFile(path+'/slides.json');const parsed=JSON.parse(bytes.toString());
 assert.equal(parsed.slides.length,2);assert.equal(parsed.slides[1].title,'Zweite Folie');
 await page.locator('#slide-add').click();
 assert.equal(await page.locator('#slide-list button').count(),3);
 await page.locator('#slide-import').setInputFiles({name:'saved.json',mimeType:'application/json',buffer:bytes});
 await page.waitForFunction(()=>document.querySelector('#status').textContent==='Entwurf geladen.');
 assert.equal(await page.locator('#slide-list button').count(),2);
 assert.equal(await page.locator('#slide-title').inputValue(),'Alpine AG');
 await page.locator('#slide-import').setInputFiles({name:'broken.json',mimeType:'application/json',buffer:Buffer.from('{}')});
 await page.waitForFunction(()=>document.querySelector('#status').textContent.startsWith('Fehler:'));
 assert.equal(await page.locator('#slide-list button').count(),2);
 console.log('PASS real Chromium Slides text rendering, portable JSON roundtrip and invalid-file retention');
 await page.locator('#duplicate').click();
 await page.locator('#slide-title').fill('Ä<&>');
 const odp=await odf('odp','presentation');
 assert.equal(odp.pages,3);assert.match(odp.text,/Ä<&>/);
 await page.locator('#slide-list button').first().click();
 assert.equal(await page.locator('#slide-title').inputValue(),'Alpine AG');
 console.log('PASS ODS formula, ODP pages, duplicate isolation, keyboard focus and import bounds');
 await page.setViewportSize({width:390,height:844});
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),true);
 assert.deepEqual(errors,[]);
 console.log('PASS 390px Calc/Slides browser viewport and no JavaScript page errors');
}finally{await browser.close();}
