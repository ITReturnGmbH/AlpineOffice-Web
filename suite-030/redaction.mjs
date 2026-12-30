// Synthetic text, metadata and attachment. Exercise both redaction outputs
// via the editor and inspect the resulting files independently with Poppler.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {execFileSync} from 'node:child_process';
import {readFile,writeFile,mkdtemp} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
const {chromium}=createRequire(new URL('../office-modules-lab/package.json',import.meta.url))('playwright-core');
const {PDFDocument,StandardFonts}=createRequire(new URL('./pdf-deps/package.json',import.meta.url))('pdf-lib');
const dir=await mkdtemp(join(tmpdir(),'alpine-redaction-'));
const doc=await PDFDocument.create(),font=await doc.embedFont(StandardFonts.HelveticaBold);
doc.setTitle('PRIVATE-METADATA');
await doc.attach(Buffer.from('PRIVATE-PAYLOAD'),'PRIVATE-ATTACHMENT.txt');
const sheet=doc.addPage([600,360]);
sheet.drawText('SECRET',{font,x:70,y:260,size:34});
sheet.drawText('PUBLIC',{font,x:70,y:100,size:34});
const field=doc.getForm().createTextField('PRIVATE-FIELD');
field.setText('PRIVATE');
field.addToPage(sheet,{x:290,y:260,width:120,height:30});
const original=Buffer.from(await doc.save()),input=join(dir,'input.pdf');
await writeFile(input,original);
const check=(tool,...args)=>execFileSync(tool,args,{encoding:'utf8'});
assert.match(check('pdftotext',input,'-'),/SECRET/);
assert.match(check('pdfinfo',input),/PRIVATE-METADATA/);
assert.match(check('pdfdetach','-list',input),/PRIVATE-ATTACHMENT/);
assert.equal((await PDFDocument.load(original)).getForm().getFields().length,1);
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/usr/bin/chromium'});
try{
 const page=await browser.newPage({serviceWorkers:'block',acceptDownloads:true});
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.setDefaultTimeout(45000);
 await page.goto(process.env.SUITE_URL||'http://127.0.0.1:4181/');
 const button=name=>page.getByRole('button',{name,exact:true}).first();
 const picker=page.waitForEvent('filechooser');
 await page.getByRole('button',{name:/Öffnen/}).first().click();
 await (await picker).setFiles(input);
 await page.getByText(/Seite 1 von 1/).first().waitFor();
 await button('Sichern').click();
 await button('Schwärzung markieren').click();
 const overlay=page.locator('.alp-pdf-overlay:visible').first();
 await overlay.scrollIntoViewIfNeeded();
 const box=await overlay.boundingBox();
 const point=(x,y)=>page.mouse.move(box.x+box.width*x/600,box.y+box.height*y/360,{steps:5});
 await point(45,50);await page.mouse.down();await point(265,125);await page.mouse.up();
 // A second mask, dragged in reverse, covers the complete form field.
 await point(440,125);await page.mouse.down();await point(275,50);await page.mouse.up();
 for(const kind of ['image','ocr']){
  await button('Geschwärzte Kopie speichern').click();
  await page.getByLabel('Schwärzungsverfahren').selectOption(kind);
  if(kind==='ocr')await page.getByLabel('OCR-Sprache',{exact:true}).selectOption('eng');
  const pending=page.waitForEvent('download',{timeout:120000});
  await button('Geschwärzte Kopie erstellen').click();
  const file=await pending;
  assert.equal(file.suggestedFilename(),'geschwaerzte-kopie.pdf');
  const path=join(dir,kind+'.pdf');await file.saveAs(path);
  const text=check('pdftotext',path,'-').trim();
  assert.equal(text,kind==='image'?'':'PUBLIC');
  assert.doesNotMatch(check('pdfinfo',path),/PRIVATE/);
  assert.match(check('pdfdetach','-list',path),/^0 embedded files/);
  const copy=await PDFDocument.load(await readFile(path));
  assert.equal(copy.getPageCount(),1);
  assert.equal(copy.getForm().getFields().length,0);
  assert.equal(copy.getPage(0).node.Annots()?.size()??0,0);
  const prefix=join(dir,kind);
  check('pdftoppm','-scale-to','600','-singlefile','-png',path,prefix);
  check('pdfimages','-png',path,prefix);
  assert.equal(check('pdfimages','-list',path).trim().split('\n').length,3);
  execFileSync('python3',['-c',`from PIL import Image
import sys
page=Image.open(sys.argv[1]).convert('L')
assert page.size==(600,360)
assert page.crop((60,65,250,115)).getextrema()==(0,0)
assert page.crop((285,65,425,115)).getextrema()==(0,0)
image=Image.open(sys.argv[2]).convert('L')
assert image.size==(1800,1080)
for x0,x1 in [(60,250),(285,425)]:
    assert image.crop((3*x0,195,3*x1,345)).getextrema()==(0,0)
assert page.crop((60,210,250,275)).getextrema()==(0,255)`,prefix+'.png',prefix+'-000.png']);
  console.log('PASS redaction',kind,'black pixels, visible public area, text, annotations, metadata and attachments');
 }
 assert.deepEqual(await readFile(input),original);
 assert.deepEqual(errors,[]);
}finally{await browser.close();}
