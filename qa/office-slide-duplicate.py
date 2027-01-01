"""Check label geometry after Impress renders the web PPTX and in the native PDF."""
import os
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory
from xml.etree import ElementTree

source = Path(__file__).resolve().parents[1] / 'suite-030' / 'results'
with TemporaryDirectory(prefix='slides-duplicate-') as name:
    target = Path(name)
    subprocess.run(['soffice', '-env:UserInstallation='+(target/'profile').as_uri(),
                    '--headless', '--convert-to', 'pdf', '--outdir', target,
                    source/'labels-duplicate.pptx', source/'labels-width.pptx'],
                   check=True, timeout=300, env=dict(os.environ, XDG_CACHE_HOME=str(target/'cache')))
    for filename, delta in [('labels-duplicate.pdf', 0), ('labels-width.pdf', 10)]:
        for engine, folder in [('Slides', source), ('Impress', target)]:
            pdf = folder/filename
            xml = ElementTree.fromstring(subprocess.check_output(['pdftotext', '-bbox-layout', pdf, '-']))
            lines = xml.findall('.//{*}line')
            labels = {' '.join(word.text for word in line.findall('{*}word')): line for line in lines}
            assert not any('Internes' in text or 'Textfeld' in text for text in labels)
            original, copy = labels['Zweite Zeile'], labels['Nachtrag']
            gap = float(original.get('yMin')) - float(copy.get('yMax'))
            right = [float(node.get('xMax')) for node in (original, copy)]
            distance = float(original.get('yMin')) - float(copy.get('yMin'))
            print(engine, 'gap', gap, 'right edges', right, 'distance', distance)
            assert gap > 0 and abs(distance-48) < 1
            assert abs(right[1]-right[0]-delta) < 2 and abs(right[0]-410) < 3
            print('PASS right-aligned separate text and private speaker notes', engine)
