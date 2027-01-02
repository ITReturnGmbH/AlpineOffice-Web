// Download this public fixture separately. Never include it in the web build.
// https://github.com/scanny/python-pptx/blob/v1.0.2/features/steps/test_files/shp-pos-and-size.pptx
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {execFileSync} from 'node:child_process';
const {chromium}=createRequire(new URL('../office-modules-lab/package.json',import.meta.url))('playwright-core');
const input=await readFile(process.argv[2]);
assert.equal(createHash('sha256').update(input).digest('hex'),
 '37190c51eaaac91ab7299dd2eddf794defb42af858e2c32b9e87d232751cc44d');
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/usr/bin/chromium'});
try{
 const page=await browser.newPage({acceptDownloads:true});
 const errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 const url='http://127.0.0.1:4181/';
 await page.goto(url);
 await page.waitForFunction(()=>!!navigator.serviceWorker.controller,null,{timeout:150000});
 await page.context().setOffline(true);
 const dialog=page.getByRole('dialog',{name:/PPTX bearbeiten/});
 const object=dialog.locator('.position-map button[aria-pressed=true]');
 const slide=index=>dialog.getByLabel('Folie',{exact:true}).selectOption({index});
 const action=name=>dialog.getByRole('button',{name,exact:true}).click();
 async function open(buffer){
  assert.ok((await page.goto(url)).fromServiceWorker());
  const chooser=page.waitForEvent('filechooser');
  await page.getByRole('button',{name:/Öffnen/}).first().click();
  await (await chooser).setFiles({name:'size.pptx',mimeType:'application/vnd.openxmlformats-officedocument.presentationml.presentation',buffer});
  await dialog.waitFor();
 }
 async function verify(count,description=''){
  const download=page.waitForEvent('download');
  await action('PPTX-Kopie herunterladen');
  const bytes=await readFile(await (await download).path());
  execFileSync('python3',['-c',`
import io, sys, zipfile
from xml.etree import ElementTree as ET
with zipfile.ZipFile(sys.argv[1]) as source, zipfile.ZipFile(io.BytesIO(sys.stdin.buffer.read())) as output:
    assert ET.fromstring(source.read('docProps/app.xml')).findtext('{*}Application')=='Microsoft Macintosh PowerPoint'
    assert sorted(source.namelist())==sorted(output.namelist())
    parts=['ppt/slides/slide1.xml','ppt/slides/slide2.xml']
    inverse=sys.argv[2]=='inverse'
    if not inverse:
        parts=parts[:int(sys.argv[2])]
    for name in source.namelist():
        if name not in parts:
            assert source.read(name)==output.read(name),name
            continue
        xml=ET.fromstring(source.read(name))
        extent,=xml.findall('.//{*}spTree/*/{*}spPr/{*}xfrm/{*}ext')
        assert extent.attrib=={'cx':'2743200','cy':'3657600'}
        if not inverse:
            extent.attrib.update(cx='2880360',cy='3840480')
        if sys.argv[3] and name==parts[1]:
            props,=xml.findall('.//{*}pic/{*}nvPicPr/{*}cNvPr')
            assert props.get('descr')=='monty-truth.png'
            props.set('descr',sys.argv[3])
        assert ET.tostring(xml)==ET.tostring(ET.fromstring(output.read(name))),name
`,process.argv[2],String(count),description],{input:bytes});
  return bytes;
 }
 await open(input);
 await object.press('NumpadAdd');
 await slide(1);
 await object.press('NumpadAdd');
 const copy=await verify(2);
 await action('Rückgängig');await verify(1);
 await action('Rückgängig');await verify(0);
 await open(copy);
 for(const index of [0,1]){
  await slide(index);
  assert.equal(await dialog.getByLabel('Größe (%)').inputValue(),'100');
  await object.press('Minus');
 }
 // A fresh edit serializes both slide trees anew. Compare parsed XML for
 // these two parts only. Undo above still requires byte-identical originals.
 await verify('inverse');
 const alt=dialog.getByLabel('Alternativtext Bild 1',{exact:true});
 assert.equal(await alt.inputValue(),'monty-truth.png');
 const description='Foto „Berge“ & <See>';
 await alt.fill(description);
 const edited=await verify('inverse',description);
 await action('Rückgängig');await verify('inverse');
 await open(edited);await slide(1);
 assert.equal(await alt.inputValue(),description);
 console.log('PASS offline PowerPoint for Mac picture description, unchanged media and undo');
 assert.deepEqual(errors,[]);
 console.log('PASS offline PowerPoint for Mac rectangle, picture, undo, reload and inverse resize');
}finally{await browser.close();}
