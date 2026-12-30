"""Check single-section Word distances with and without stored page settings.

Use only generated documents in an isolated Chromium profile on loopback.
"""
from pathlib import Path
from tempfile import TemporaryDirectory
import subprocess
from docx import Document
from docx.shared import Twips

repo = Path(__file__).resolve().parents[1]
test = r"""
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
const {chromium}=createRequire(new URL('./office-modules-lab/package.json',import.meta.url))('playwright-core');
const root=process.argv[2];
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/usr/bin/chromium'});
try{
 const page=await browser.newPage({serviceWorkers:'block',acceptDownloads:true});
 const errors=[];
 page.on('pageerror',err=>errors.push(err.message));
 const click=name=>page.getByRole('button',{name,exact:typeof name==='string'}).first().click();
 for(const key of process.argv.slice(3)){
  await page.goto('http://127.0.0.1:4181/');
  const picker=page.waitForEvent('filechooser');
  await click(/Öffnen/);
  await (await picker).setFiles(root+'/'+key+'.docx');
  const paper=page.locator('article.paper[contenteditable]').first();
  await paper.getByText('Abstand '+key,{exact:true}).waitFor();
  await paper.click();await page.keyboard.press('Control+End');
  await page.keyboard.insertText(' geprüft');
  await page.locator('#save-state').filter({hasText:'Lokal gespeichert'}).waitFor();
  await page.reload();await page.locator('.file-open').first().click();
  await paper.getByText('Abstand '+key+' geprüft',{exact:true}).waitFor();
  await click('Datei');
  const out=page.waitForEvent('download');
  await click(/^Word-Datei/);
  await (await out).saveAs(root+'/'+key+'-copy.docx');
 }
 assert.deepEqual(errors,[]);
}finally{await browser.close();}
"""

cases = {
    'zero': (0, 0),
    'mixed': (815, 375),
    'missing': (None, None),
    'partial': (0, None),
}
if __name__ == '__main__':
    with TemporaryDirectory(prefix='alpine-distances-') as name:
        target = Path(name)
        for key, (header, footer) in cases.items():
            doc = Document()
            doc.add_paragraph('Abstand ' + key)
            section = doc.sections[0]
            section.header_distance = None if header is None else Twips(header)
            section.footer_distance = None if footer is None else Twips(footer)
            doc.save(target / (key + '.docx'))
        subprocess.run(['node', '--input-type=module', '-', target, *cases],
                       cwd=repo, input=test, text=True, timeout=240, check=True)
        for key, settings in cases.items():
            copy = Document(target / (key + '-copy.docx'))
            section, = copy.sections
            result = section.header_distance.twips, section.footer_distance.twips
            expected = tuple(200 if value is None else value for value in settings)
            assert result == expected, (key, result)
            assert [p.text for p in copy.paragraphs if p.text] == ['Abstand ' + key + ' geprüft']
            print('PASS Word', key, result)
