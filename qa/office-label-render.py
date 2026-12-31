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
                    source/'labels.pptx', source/'labels-edited.pptx', source/'label-order.pptx', source/'layers-reversed.pptx'],
                   check=True, env=dict(os.environ, XDG_CACHE_HOME=str(target/'cache')), timeout=180)
    for file in ['labels.pdf','labels-edited.pdf']:
        width = verify_edges(target/file)
        assert abs(native-width)<3, (file, native, width, 'Check DejaVu Sans availability')

    for path in [source/'label-order.pdf',target/'label-order.pdf']:
        with fitz.open(path) as doc:
            assert len(doc)==1
            page=doc[0]
            assert page.search_for('Blaue Fläche') and page.search_for('Grün vorne')
            image=page.get_pixmap()
            for x,expected in [(65,(23,90,166)),(260,(18,116,86)),(600,(18,116,86))]:
                pixel=image.pixel(x,475)
                assert all(abs(a-b)<=1 for a,b in zip(pixel,expected,strict=True)), (x,pixel)
            print('PASS visible overlap in', 'native PDF' if path.parent==source else 'Impress PDF')

    with fitz.open(target/'layers-reversed.pdf') as doc:
        page=doc[0]
        assert page.search_for('Blaue Fläche') and page.search_for('Grün vorne')
        image=page.get_pixmap()
        assert image.pixel(260,475)==image.pixel(65,475)
        assert image.pixel(260,475)!=image.pixel(600,475)
        print('PASS imported PPTX text box moved behind its neighbor in Impress')
