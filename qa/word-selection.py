"""Forward selection in a synthetic DOCX or ODT with a table. Run the lab on port 4173."""
from pathlib import Path
from zipfile import ZipFile
import xml.etree.ElementTree as ET
import os
import subprocess
from tempfile import TemporaryDirectory
from docx import Document

repo = Path(__file__).resolve().parents[1]
test = r"""
import assert from 'node:assert/strict';
import {chromium} from 'playwright-core';
import {readFile} from 'node:fs/promises';
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/usr/bin/chromium'});
try{
 const page=await browser.newPage({acceptDownloads:true});
 const folder=process.argv[2],ext=process.argv[4]||'docx';
 await page.goto('http://127.0.0.1:4173/');
 const status=page.locator('#status'),field=page.locator('#caret-text');
 await page.locator('#init').click();
 await page.waitForFunction(()=>!document.querySelector('#file').disabled,null,{timeout:180000});
 await page.locator('#file').setInputFiles(folder+'/original.'+ext);
 await page.waitForFunction(()=>/^(Dokument geöffnet|Fehler:)/.test(document.querySelector('#status').textContent),null,{timeout:240000});
 assert.match(await status.innerText(),/^Dokument geöffnet/);
 const canvas=page.locator('#canvas');
 const position=await canvas.evaluate(c=>{
  const {width:w,height:h}=c,data=c.getContext('2d').getImageData(0,0,w,h).data,r=c.getBoundingClientRect();
  for(let y=10;y<h;y++)for(let x=10;x<w-10;x++){
   const k=(y*w+x)*4;
   if(data[k]<100&&data[k+3]>200)return {x:(x+8)*r.width/w,y:(y+3)*r.height/h};
  }
 });
 await canvas.click({position});
 async function press(key,pattern){
  await field.press(key);
  await page.waitForFunction(()=>!document.querySelector('#caret-cancel').disabled,null,{timeout:60000});
  assert.match(await status.innerText(),pattern);
 }
 async function save(name){
  const download=page.waitForEvent('download');
  await field.press('Control+s');
  await (await download).saveAs(folder+'/'+name+'.'+ext);
  await page.waitForFunction(()=>document.activeElement?.id==='caret-text');
 }
 const wrapped=process.argv[3]==='wrapped',count=Number(process.argv[5]||2),word='Donaudampfschifffahrt';
 await field.fill(wrapped?(' '+word).repeat(count):'Probe');
 await press('Control+Enter',/^Native Cursor/);
 await save('before');
 async function formatTest(){
  async function exportDoc(name){
   const download=page.waitForEvent('download');
   await page.locator('[data-format="docx"]').click();
   await (await download).saveAs(folder+'/'+name+'.docx');
   await page.waitForFunction(()=>!document.querySelector('#undo').disabled);
  }
  for(const [kind,key] of [['bold','b'],['italic','i'],['underline','u']]){
   await press('Shift+ArrowLeft',/^Textauswahl/);
   assert.equal(await page.locator('#caret-selection').innerText(),'Auswahl „e“');
   const button=page.locator('[data-selection-format="'+kind+'"]');
   assert.ok(await button.isVisible());
   if(kind==='bold'){
    await field.fill('Entwurf');
    await button.click();
    assert.match(await status.innerText(),/^Offene Texteingabe/);
    assert.equal(await field.inputValue(),'Entwurf');
    await field.fill('');
    // Simulate an unwanted style change to an identical word in the next
    // cell while keeping the selected character correctly formatted.
    await page.evaluate(()=>{
     const parse=DOMParser.prototype.parseFromString;
     DOMParser.prototype.parseFromString=function(...args){
      const xml=parse.apply(this,args);
      const w='http://schemas.openxmlformats.org/wordprocessingml/2006/main';
      const cells=xml.getElementsByTagNameNS(w,'tc');
      if(cells.length===2&&cells[0].getElementsByTagNameNS(w,'b').length){
       const run=cells[1].getElementsByTagNameNS(w,'t')[0].parentElement;
       const props=run.getElementsByTagNameNS(w,'rPr')[0]??xml.createElementNS(w,'w:rPr');
       run.prepend(props);
       props.append(xml.createElementNS(w,'w:i'));
       DOMParser.prototype.parseFromString=parse;
      }
      return xml;
     };
    });
    await press('Control+b',/^Fehler: Native Änderung konnte/);
    await save('rejected-format');
    assert.equal(await page.locator('#caret-selection').innerText(),'Auswahl „e“');
    await button.click();
    await page.waitForFunction(()=>!document.querySelector('#caret-cancel').disabled);
    assert.match(await status.innerText(),/^Auswahl formatiert/);
   }else await press('Control+'+key,/^Auswahl formatiert/);
   assert.equal(await field.isVisible(),false);
   await exportDoc(kind);
   await page.locator('#undo').click();
   await field.waitFor();
   await save('undo-'+kind);
   console.log('PASS native DOCX selection',kind);
  }
  await press('Control+y',/^Dokumentstand/);
  await exportDoc('redo');
 }
 async function replaceTest(){
 if(wrapped){
  for(let i=0;i<count;i++)await press('Control+Shift+ArrowLeft',/^Textauswahl/);
  assert.equal(await page.locator('#caret-selection').innerText(),'Auswahl „'+Array(count).fill(word).join(' ')+'“');
  const boxes=await page.locator('#selection-boxes span').evaluateAll(nodes=>nodes.map(node=>{
   const {x,y,width,height}=node.getBoundingClientRect();
   return {x,y,width,height};
  }).sort((a,b)=>a.y-b.y));
  // LibreOfficeKit combines the two full-width middle lines into one
  // rectangle between the two partial lines of the four-word case.
  assert.equal(boxes.length,count===4?3:2);
  if(count===4){
   assert.ok(Math.abs(boxes[1].height-2*boxes[2].height)<1);
   assert.ok(boxes[1].width>boxes[0].width&&boxes[1].width>boxes[2].width);
   assert.ok(Math.abs(boxes[1].x-boxes[2].x)<1);
  }
  for(let i=1;i<boxes.length;i++)assert.ok(boxes[i].y>=boxes[i-1].y+boxes[i-1].height-1);
  assert.ok(boxes[0].x>boxes[1].x&&boxes.every(box=>box.width>10&&box.height>5));
  // Simulate an export moving the second paragraph into the first
  // cell while leaving all text, rows, cells and object counts intact.
  await page.evaluate(()=>{
   const parse=DOMParser.prototype.parseFromString;
   DOMParser.prototype.parseFromString=function(...args){
    const xml=parse.apply(this,args);
    const cells=xml.getElementsByTagNameNS('http://schemas.openxmlformats.org/wordprocessingml/2006/main','tc');
    if(cells.length===4&&cells[0].textContent.includes('Schiff')){
     cells[0].append(cells[1].lastElementChild);
     DOMParser.prototype.parseFromString=parse;
    }
    return xml;
   };
  });
  await field.fill('Schiff');
  await press('Control+Enter',/^Fehler: Tabellenstruktur verändert/);
  assert.equal(await field.inputValue(),'Schiff');
  await field.fill('');
  await save('rejected');
  await field.fill('Schiff');
 }else{
  await press('ArrowLeft',/^Einfügemarke/);
  await press('Shift+ArrowRight',/^Textauswahl/);
  assert.equal(await page.locator('#caret-selection').innerText(),'Auswahl „e“');
  const bounds=async()=>{
   await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))));
   const rect=await canvas.boundingBox(),mark=await page.locator('#selection-boxes span').boundingBox();
   const caret=await page.locator('#caret-marker').boundingBox();
   assert.ok(mark&&mark.width>1&&Math.abs(mark.x+mark.width-caret.x)<2);
   assert.ok(Math.abs(mark.y-caret.y)<2);
   const x=(mark.x-rect.x)/rect.width,y=(mark.y-rect.y)/rect.height;
   const w=mark.width/rect.width,h=mark.height/rect.height;
   const ink=await canvas.evaluate((el,[x,y,w,h])=>{
    const pixels=el.getContext('2d').getImageData(x*el.width,y*el.height,w*el.width,h*el.height);
    return pixels.data.some((value,i)=>i%4===0&&value<120);
   },[x,y,w,h]);
   assert.ok(ink,'No visible glyph under the native selection');
   return [x,y,w,h];
  };
  const original=await bounds();
  for(const width of [650,1280]){
   await page.setViewportSize({width,height:720});
   const resized=await bounds();
   assert.ok(resized.every((value,i)=>Math.abs(value-original[i])<.001));
  }
  const table=process.argv[6]!=='body';
  const rejected=table?'ö\nü':'ö\tü';
  await field.fill(rejected);
  await press('Control+Enter',table?/^Fehler: Absatzwechsel beim Ersetzen/:/^Fehler: Bitte Tabulatoren/);
  assert.equal(await field.inputValue(),rejected);
  await field.fill('en');
 }
 await press('Control+Enter',/^Auswahl ersetzt/);
 await save('after');
 await press('Control+z',/^Dokumentstand/);
 await save('undo');
 await press('Control+Shift+z',/^Dokumentstand/);
 await save('redo');
 if(!wrapped){
  // The next flattened LF belongs to a different cell or a table.
  await press('Control+ArrowDown',/^Einfügemarke am Absatzende/);
  await press('Shift+ArrowRight',/^Fehler: Absatzgrenze/);
  await press('Delete',/^Fehler: Absatzgrenze/);
  await save('blocked');
  const bytes=name=>readFile(folder+'/'+name+'.'+ext);
  assert.ok((await bytes('blocked')).equals(await bytes('redo')));
  console.log('PASS selection and deletion blocked at table boundary',ext);
 }
 }
 if(process.argv[3]==='format')await formatTest();else await replaceTest();
}finally{await browser.close();}
"""


def check_format():
    with TemporaryDirectory(prefix='writer-format-') as name:
        target = Path(name)
        doc = Document()
        table = doc.add_table(rows=1, cols=2)
        table.cell(0, 0).text = 'AlpineOffice Test'
        table.cell(0, 1).text = 'Probe'
        doc.add_paragraph('Probe')
        doc.save(target/'original.docx')
        subprocess.run(['node', '--input-type=module', '-', target, 'format'], input=test, text=True,
                       cwd=repo/'libreoffice-lab', timeout=480, check=True)
        before = (target/'before.docx').read_bytes()
        assert (target/'rejected-format.docx').read_bytes() == before
        original = Document(target/'before.docx').tables[0].cell(0, 0).text
        assert original.count('Probe') == 1
        for kind in ('bold','italic','underline'):
            assert (target/('undo-'+kind+'.docx')).read_bytes() == before
            copy = Document(target/(kind+'.docx'))
            cells = copy.tables[0].rows[0].cells
            assert [c.text for c in cells] == [original, 'Probe']
            assert copy.paragraphs[0].text == 'Probe'
            for attr in ('bold','italic','underline'):
                flags = [bool(getattr(r,attr)) for p in (cells[0].paragraphs[0],cells[1].paragraphs[0],copy.paragraphs[0])
                         for r in p.runs for _ in r.text]
                selected = [index for index,on in enumerate(flags) if on]
                assert selected == ([original.index('Probe')+4] if attr == kind else []), (kind,attr,selected)
        assert (target/'redo.docx').read_bytes() == (target/'underline.docx').read_bytes()
        print('PASS direct properties, untouched duplicate literals, exact undo and redo')


def check_odt(target, direction):
    subprocess.run(['soffice', '-env:UserInstallation=' + (target/'profile').as_uri(),
                    '--headless', '--convert-to', 'odt', '--outdir', target, target/'original.docx'],
                   env=dict(os.environ, XDG_CACHE_HOME=str(target/'cache')), check=True, timeout=120)
    subprocess.run(['node', '--input-type=module', '-', target, 'single', 'odt'], input=test, text=True,
                   cwd=repo/'libreoffice-lab', timeout=480, check=True)
    t = '{urn:oasis:names:tc:opendocument:xmlns:table:1.0}'
    text = '{urn:oasis:names:tc:opendocument:xmlns:text:1.0}'
    for key, word in [('original', ''), ('before', 'Probe'), ('after', 'Proben')]:
        with ZipFile(target/(key+'.odt')) as archive:
            root = ET.fromstring(archive.read('content.xml'))
        tables = list(root.iter(t+'table'))
        assert len(tables) == 1
        rows = tables[0].findall(t+'table-row')
        first = rows[0][0]
        axis = 'columns' if direction == 'horizontal' else 'rows'
        assert first.get(t+'number-'+axis+'-spanned') == '2'
        expected = [['AlpineOffice Test', 'AlpineOffice Test'], ['Menge', '012']]
        value = ''.join(first.itertext())
        if word:
            assert value.count(word) == 1 and value.replace(word, '') == 'AlpineOffice Test', value
        else:
            assert value == 'AlpineOffice Test'
        prefix = [[value, None]] if direction == 'horizontal' else [[value, '018'], [None, '030']]
        actual = [[None if cell.tag == t+'covered-table-cell' else ''.join(cell.itertext())
                   for cell in row] for row in rows]
        assert actual == prefix + expected, actual
        assert list(root.iter(text+'p'))[-1].text == 'Unverändert'
    for a,b in [('before','undo'),('after','redo')]:
        assert (target/(a+'.odt')).read_bytes() == (target/(b+'.odt')).read_bytes()
    print('PASS editing inside', direction, 'ODT merge with exact undo/redo')


def check(in_table, wrapped=False, merged=False, target_merge=None, odt=False, count=2):
    with TemporaryDirectory(prefix='writer-selection-') as name:
        target = Path(name)
        doc = Document()
        if not in_table:
            doc.add_paragraph('AlpineOffice Test')
        table = doc.add_table(rows=2, cols=2)
        table.cell(0, 0).text = 'AlpineOffice Test' if in_table else 'Unverändert'
        table.cell(0, 1).text = 'AlpineOffice Test'
        table.cell(1, 0).text = 'Menge'
        table.cell(1, 1).text = '012'
        if merged:
            for _ in range(3):
                table.add_row()
            table.cell(2, 0).merge(table.cell(2, 1)).text = 'Abschnitt'
            table.cell(3, 0).merge(table.cell(4, 0)).text = 'Summe'
            table.cell(3, 1).text = '018'
            table.cell(4, 1).text = '030'
        if target_merge:
            first = table.rows[0]._tr
            top = table.add_row()
            first.addprevious(top._tr)
            if target_merge == 'horizontal':
                top.cells[0].merge(top.cells[1]).text = 'AlpineOffice Test'
            else:
                second = table.add_row()
                first.addprevious(second._tr)
                top.cells[0].merge(second.cells[0]).text = 'AlpineOffice Test'
                top.cells[1].text = '018'
                second.cells[1].text = '030'
        if in_table:
            doc.add_paragraph('Unverändert')
        doc.save(target/'original.docx')
        if odt:
            return check_odt(target, target_merge)
        subprocess.run(['node', '--input-type=module', '-', target, 'wrapped' if wrapped else 'single', 'docx', str(count), 'table' if in_table else 'body'], input=test, text=True,
                       cwd=repo/'libreoffice-lab', timeout=480, check=True)
        expected = (' Donaudampfschifffahrt' * count, ' Schiff') if wrapped else ('Probe', 'Proben')
        for key, word in zip(('before', 'after'), expected):
            copy = Document(target/(key+'.docx'))
            assert len(copy.tables) == 1
            rows = [[cell.text for cell in row.cells] for row in copy.tables[0].rows]
            text = rows[0][0] if in_table else copy.paragraphs[0].text
            if target_merge:
                cells = copy.tables[0].rows
                if target_merge == 'horizontal':
                    assert cells[0].cells[0]._tc is cells[0].cells[1]._tc
                    assert rows[0] == [text, text]
                    rows = rows[1:]
                else:
                    assert cells[0].cells[0]._tc is cells[1].cells[0]._tc
                    assert rows[:2] == [[text, '018'], [text, '030']]
                    rows = rows[2:]
                assert rows[0][0] == 'AlpineOffice Test'
                print('PASS editing inside', target_merge, 'DOCX merge', key)
            assert len(rows) == (5 if merged else 2) and all(len(row) == 2 for row in rows)
            if merged:
                assert rows[2:] == [['Abschnitt', 'Abschnitt'], ['Summe', '018'], ['Summe', '030']], rows
                cells = copy.tables[0].rows
                assert cells[2].cells[0]._tc is cells[2].cells[1]._tc
                assert cells[3].cells[0]._tc is cells[4].cells[0]._tc
                print('PASS horizontal and vertical DOCX merges preserved', key)
            assert rows[0][1] == 'AlpineOffice Test' and rows[1] == ['Menge', '012'], rows
            assert text.count(word) == 1 and text.replace(word, '') == 'AlpineOffice Test', text
            assert (copy.paragraphs[0].text if in_table else rows[0][0]) == 'Unverändert'
        if wrapped:
            assert (target/'before.docx').read_bytes() == (target/'rejected.docx').read_bytes()
            print('PASS rejected simulated cell redistribution preserves DOCX bytes and draft')
        for a,b in [('before','undo'),('after','redo')]:
            assert (target/(a+'.docx')).read_bytes() == (target/(b+'.docx')).read_bytes()
        print('PASS DOCX', 'wrapped selection' if wrapped else 'forward selection and rejected draft',
              'in table' if in_table else 'in paragraph', 'with replacement and exact undo/redo')


if __name__ == '__main__':
    check_format()
    check(True, wrapped=True)
    check(True, wrapped=True, count=4)
    check(True)
    check(False)
    check(True, merged=True)
    check(True, target_merge='horizontal')
    check(True, target_merge='vertical')
    check(True, target_merge='horizontal', odt=True)
    check(True, target_merge='vertical', odt=True)
