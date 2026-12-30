"""Render synthetic Writer lab exports with a separate installed LibreOffice."""
from pathlib import Path
import os
import re
import subprocess
from tempfile import TemporaryDirectory

results = Path(__file__).parent.resolve() / 'qa-output'
inputs = ['native-keyboard.docx','native-images.docx','multi-paragraph.odt','multipage.odt']
def normalized(path):
    return ' '.join(subprocess.check_output(['pdftotext',path,'-']).decode('utf-8').split())

with TemporaryDirectory(prefix='writer-render-') as name:
    target = Path(name)
    env = dict(os.environ, XDG_CACHE_HOME=str(target/'cache'))
    subprocess.run(['soffice', '-env:UserInstallation='+(target/'profile').as_uri(),
                    '--headless','--convert-to','pdf','--outdir',target,
                    *(results / f for f in inputs)],env=env,check=True,timeout=300)
    keyboard = normalized(target/'native-keyboard.pdf')
    assert keyboard.count('Tastatur äöü Zweite Zeile') == 1 and 'Menge 12' in keyboard, keyboard
    assert keyboard.index('Tastatur äöü Zweite Zeile') < keyboard.index('Empfaenger') < keyboard.index('Menge 12'), keyboard
    print('PASS desktop Writer keyboard input and table markers')
    for base in ['native-images.pdf','multi-paragraph.pdf','multipage.pdf']:
        assert normalized(target/base) == normalized(results/base), base
    images = subprocess.check_output(['pdfimages','-list',target/'native-images.pdf']).decode()
    assert len(re.findall(r'^\s*\d+\s+\d+\s+image\s',images,re.MULTILINE)) >= 2
    text = normalized(target/'multipage.pdf')
    assert re.findall(r'Absatz (\d{3})',text) == [f'{n:03d}' for n in range(1,151)]
    assert text.endswith('Artikel Menge 12')
    print('PASS desktop Writer Unicode, 2 images, 150 paragraphs in order and final table')
