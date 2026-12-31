"""Compare native and Impress-rendered slide labels with DejaVu Sans installed."""
from pathlib import Path
import os
import subprocess
from tempfile import TemporaryDirectory

import fitz

source = Path(__file__).resolve().parents[1] / 'suite-030' / 'results'


def verify_edges(path):
    with fitz.open(path) as doc:
        assert len(doc) == 3
        for index, page in enumerate(doc):
            assert abs(page.rect.width-960) < 1 and abs(page.rect.height-540) < 1
            right, = page.search_for('Zweite Zeile')
            assert abs(right.x1-410) < 1 and 470 <= right.y0 < right.y1 <= 510, right
            left = page.search_for('Grüße <Tirol> & Wien')
            if index:
                assert not left
            else:
                first, = left
                assert abs(first.x0-600) < 1 and 10 <= first.y0 < first.y1 <= 50, first
                width = first.width
                print('PASS aligned text edges, points', path.name, round(first.x0), round(right.x1),
                      'first text width', round(first.width))
            assert 'Internes Textfeld' not in page.get_text()
        return width


with TemporaryDirectory(prefix='slides-labels-') as name:
    target = Path(name)
    native = verify_edges(source/'labels.pdf')
    subprocess.run(['soffice', '-env:UserInstallation='+(target/'profile').as_uri(),
                    '--headless', '--convert-to', 'pdf', '--outdir', target,
                    source/'labels.pptx', source/'labels-edited.pptx'],
                   check=True, env=dict(os.environ, XDG_CACHE_HOME=str(target/'cache')), timeout=180)
    for file in ['labels.pdf','labels-edited.pdf']:
        width = verify_edges(target/file)
        assert abs(native-width)<3, (file, native, width, 'Check DejaVu Sans availability')
