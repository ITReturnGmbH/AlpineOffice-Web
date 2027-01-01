"""Render only synthetic native selection outputs and inspect the resulting PDF."""
import os
from pathlib import Path
from shutil import copyfile
import subprocess
from tempfile import TemporaryDirectory

import fitz

source = Path(__file__).resolve().parents[1] / 'libreoffice-lab' / 'qa-output'
fixtures = ['selection-bold.odt', 'selection-italic.odt', 'selection-underline.odt',
            'native-selected-format.docx']
fixtures.extend(f'mixed-{key}.{ext}' for key in 'biu' for ext in ('docx', 'odt'))


page_fixtures = [f'page-format-{key}.{ext}' for key in 'biu' for ext in ('docx', 'odt')]


def verify_page_boundary(document, name):
    key = Path(name).stem[-1]
    ext = Path(name).suffix[1:]
    count = int((source / f'page-format-{ext}.txt').read_text())
    lines = [f'Zeile {i:03d}' for i in range(1, 131)]
    assert document[0].get_text().splitlines() == lines[:count], name
    assert [line for page in document for line in page.get_text().splitlines()] == lines, name
    mask = fitz.TEXT_FONT_BOLD | fitz.TEXT_FONT_ITALIC
    expected = {'b': fitz.TEXT_FONT_BOLD, 'i': fitz.TEXT_FONT_ITALIC, 'u': 0}[key]
    for page in document:
        chars = [(char, span['flags'] & mask) for block in page.get_text('rawdict')['blocks']
                 for line in block.get('lines', []) for span in line['spans'] for char in span['chars']]
        selected = {0: len(chars) - 1, 1: 0}.get(page.number)
        for index, (char, flags) in enumerate(chars):
            assert flags == (expected if index == selected else 0), (name, page.number, char)
        if key == 'u' and selected is not None:
            char = chars[selected][0]
            box = fitz.Rect(char['bbox'])
            stroke, = page.get_drawings()
            kind, start, end = stroke['items'][0]
            assert kind == 'l' and stroke['type'] == 's' and stroke['width'] > 0
            assert abs(start.x - box.x0) < 1 and abs(end.x - box.x1) < 1
            assert char['origin'][1] < start.y == end.y < box.y1
        else:
            assert not page.get_drawings(), name
    print('PASS desktop Writer page boundary', name, count)


def verify(target):
    for name in page_fixtures:
        with fitz.open(target / (name + '.pdf')) as document:
            verify_page_boundary(document, name)
    for name in fixtures:
        with fitz.open(target / (name + '.pdf')) as document:
            assert len(document) == 1
            page = document[0]
            spans = [span for block in page.get_text('dict')['blocks']
                     for line in block.get('lines', []) for span in line['spans']]
            text = ''.join(span['text'] for span in spans)
            bold = ''.join(span['text'] for span in spans if span['flags'] & fitz.TEXT_FONT_BOLD)
            italic = ''.join(span['text'] for span in spans if span['flags'] & fitz.TEXT_FONT_ITALIC)
            if name == 'native-selected-format.docx':
                assert italic == 'be' and 'CursorProbe' in bold, (name, bold, italic)
                assert bold.replace('CursorProbe', '', 1) == 'AlpineOffice Test', bold
            else:
                assert text == 'Österreich – Grüße', (name, text)
                selected = text if name.startswith('mixed-') else 'Grüße'
                style = Path(name).stem
                assert bold == (selected if style in ('selection-bold', 'mixed-b') else ''), (name, bold)
                assert italic == (selected if style in ('selection-italic', 'mixed-i') else ''), (name, italic)
                # Writer draws the underline separately from the text. Match
                # its endpoints to the actual word, independent of page margins.
                if style in ('selection-underline', 'mixed-u'):
                    word, = page.search_for(selected)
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
        # Keep equal stems in different formats from overwriting one another.
        inputs = [target / (file + Path(file).suffix) for file in fixtures + page_fixtures]
        for file, path in zip(fixtures + page_fixtures, inputs):
            copyfile(source / file, path)
        subprocess.run(['soffice', '-env:UserInstallation=' + (target / 'profile').as_uri(),
                        '--headless', '--convert-to', 'pdf', '--outdir', target,
                        *inputs], env=env, check=True, timeout=300)
        verify(target)
