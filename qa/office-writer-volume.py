"""Compare visible text and pagination with the synthetic 600-paragraph source."""
import argparse
import os
from pathlib import Path
import re
import subprocess
from tempfile import TemporaryDirectory

source = Path(__file__).resolve().parents[1] / 'suite-030' / 'results'


def render(target, name, env):
    folder = target / name
    folder.mkdir()
    subprocess.run(['soffice', '-env:UserInstallation=' + (target / 'profile').as_uri(),
                    '--headless', '--convert-to', 'pdf', '--outdir', folder, source / name],
                   check=True, env=env, timeout=180)
    pdf = folder / Path(name).with_suffix('.pdf')
    images = subprocess.check_output(['pdfimages', '-list', pdf], timeout=60).decode()
    assert len(re.findall(r'^\s*\d+\s+\d+\s+image\s', images, re.MULTILINE)) == 6, name
    return pdf


def read(name, pdf):
    text = subprocess.check_output(['pdftotext', '-layout', '-enc', 'UTF-8', pdf, '-'],
                                   timeout=60).decode()
    markers = [int(n) for n in re.findall(r'Absatz\s+(\d{4})', text)]
    assert markers == list(range(1, 601)), name
    assert text.count('Innsbruck') == 6 and text.count('Österreich') == 600, name
    tables = [i + 1 for i, page in enumerate(text.split('\f')) if 'Innsbruck' in page]
    print(name, text.count('\f'), 'pages, table markers on', tables)
    pages = [i for i, page in enumerate(text.split('\f'), 1)
             for _ in re.finditer(r'Absatz\s+\d{4}', page)]
    assert len(pages) == 600, name
    return text.split(), pages, (text.count("\f"), tables)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--strict-layout', action='store_true',
                        help='require identical page counts and paragraph and table marker pages')
    strict = parser.parse_args().strict_layout
    with TemporaryDirectory(prefix='alpine-volume-') as name:
        target = Path(name)
        env = dict(os.environ, XDG_CACHE_HOME=str(target / 'cache'))
        original = 'volume.docx'
        expected, reference, layout = read(original, render(target, original, env))
        expected.append('Schlussprüfung.')
        for document in ['volume-copy.docx', 'volume-copy.odt', 'Browser PDF']:
            pdf = source / 'volume-copy.pdf' if document == 'Browser PDF' else render(target, document, env)
            words, pages, current = read(document, pdf)
            assert words == expected, document
            moved = [i for i, pair in enumerate(zip(reference, pages), 1) if pair[0] != pair[1]]
            print(document, len(moved), 'paragraphs on different pages, first ten', moved[:10])
            if strict:
                assert not moved and current == layout, (document, current, layout, moved[:10])
        print('PASS identical words in order including final edit, ignoring whitespace')
