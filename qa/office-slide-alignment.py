"""Measure edited and inherited PPTX paragraph positions in Impress PDF output."""
import os
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory
from xml.etree import ElementTree

source = Path(__file__).resolve().parents[1] / 'suite-030' / 'results'
with TemporaryDirectory(prefix='slides-paragraph-') as name:
    target = Path(name)
    stems = ['paragraph-edit', 'paragraph-reset']
    subprocess.run(['soffice', '-env:UserInstallation='+(target/'profile').as_uri(),
                    '--headless', '--convert-to', 'pdf', '--outdir', target,
                    *(source/(stem+'.pptx') for stem in stems)],
                   check=True, timeout=300, env=dict(os.environ, XDG_CACHE_HOME=str(target/'cache')))
    for stem in stems:
        pdf = target/(stem+'.pdf')
        xml = ElementTree.fromstring(subprocess.check_output(['pdftotext', '-bbox', pdf, '-']))
        page, = xml.findall('.//{*}page')
        width = float(page.get('width'))
        words = {word.text: (float(word.get('xMin')), float(word.get('xMax')))
                 for word in page.findall('.//{*}word')}
        assert {'Alpen', 'und', 'Täler', 'Wien', 'Graz', 'Seite', '1', 'Vorlage'} <= words.keys(), words
        # The box is centred with a one-inch margin and 0.1 inch of inner padding.
        left = words['Graz'][0]
        assert abs(left-79.2) < 2 and abs(width-720) < 1
        if stem == 'paragraph-edit':
            centre = (words['Alpen'][0]+words['Täler'][1])/2
            right = words['Wien'][1]
            assert abs(centre-width/2) < 2 and abs(right-(width-left)) < 2, words
            print('PASS Impress left, centre and right in points', left, centre, right)
        else:
            assert all(abs(words[key][0]-left) < 2 for key in ('Alpen','Wien')), words
            print('PASS Impress inherited left margin in points', left)
