"""Render only synthetic native selection outputs and inspect the resulting PDF."""
import os
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory

import fitz

source = Path(__file__).resolve().parents[1] / 'libreoffice-lab' / 'qa-output'
fixtures = ['selection-bold.odt', 'selection-italic.odt', 'selection-underline.odt',
            'native-selected-format.docx']


def verify(target):
    for name in fixtures:
        with fitz.open(target / Path(name).with_suffix('.pdf')) as document:
            assert len(document) == 1
            page = document[0]
            spans = [span for block in page.get_text('dict')['blocks']
                     for line in block.get('lines', []) for span in line['spans']]
            text = ''.join(span['text'] for span in spans)
            bold = ''.join(span['text'] for span in spans if span['flags'] & fitz.TEXT_FONT_BOLD)
            italic = ''.join(span['text'] for span in spans if span['flags'] & fitz.TEXT_FONT_ITALIC)
            if name.endswith('.docx'):
                assert italic == 'be' and 'CursorProbe' in bold, (name, bold, italic)
                assert bold.replace('CursorProbe', '', 1) == 'AlpineOffice Test', bold
            else:
                assert text == 'Österreich – Grüße', (name, text)
                assert bold == ('Grüße' if name == 'selection-bold.odt' else ''), (name, bold)
                assert italic == ('Grüße' if name == 'selection-italic.odt' else ''), (name, italic)
                # Writer draws the underline separately from the text. Match
                # its endpoints to the actual word, independent of page margins.
                if name == 'selection-underline.odt':
                    word, = page.search_for('Grüße')
                    line, = page.get_drawings()
                    kind, start, end = line['items'][0]
                    assert kind == 'l' and line['type'] == 's' and line['width'] > 0
                    assert abs(start.x - word.x0) < 1 and abs(end.x - word.x1) < 1
                    assert spans[-1]['origin'][1] < start.y == end.y < word.y1
                else:
                    assert not page.get_drawings(), name
            print('PASS desktop Writer selection formatting', name)


if __name__ == '__main__':
    with TemporaryDirectory(prefix='writer-format-pdf-') as name:
        target = Path(name)
        env = dict(os.environ, XDG_CACHE_HOME=str(target / 'cache'))
        subprocess.run(['soffice', '-env:UserInstallation=' + (target / 'profile').as_uri(),
                        '--headless', '--convert-to', 'pdf', '--outdir', target,
                        *(source / file for file in fixtures)], env=env, check=True, timeout=300)
        verify(target)
