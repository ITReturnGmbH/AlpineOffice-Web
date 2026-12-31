"""Desktop LibreOffice round trip for synthetic Writer review cases from suite-030/qa.mjs."""
import argparse
import os
from pathlib import Path
from shutil import copyfile
import subprocess
from tempfile import TemporaryDirectory
from xml.etree import ElementTree
from zipfile import ZipFile

from docx import Document

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('results', nargs='?', type=Path,
                    default=Path(__file__).resolve().parents[1] / 'suite-030' / 'results')
fixtures = parser.parse_args().results

with TemporaryDirectory(prefix='writer-review-') as name:
    root = Path(name)

    def convert(fmt, *files):
        subprocess.run(['soffice', '-env:UserInstallation=' + (root / 'profile').as_uri(),
                        '--headless', '--convert-to', fmt, '--outdir', root, *files],
                       timeout=180, check=True, env={**os.environ, 'XDG_CACHE_HOME': str(root / 'cache')})

    # Keep the four independent desktop PDFs under different names.
    inputs = []
    for original in ('docx', 'odt'):
        for ext in ('docx', 'odt'):
            path = root / f'{original}-to-{ext}.{ext}'
            copyfile(fixtures / f'review-{original}.{ext}', path)
            inputs.append(path)
    convert('pdf', *inputs)
    for path in inputs:
        text = subprocess.check_output(['pdftotext', path.with_suffix('.pdf'), '-']).decode()
        assert text.strip() == 'Bergland geprüft', (path, text)
    print('PASS four independent desktop Writer PDFs')

    convert('odt', fixtures / 'comment-copy.docx')
    with ZipFile(root / 'comment-copy.odt') as archive:
        content = ElementTree.fromstring(archive.read('content.xml'))
        assert len(content.findall('.//{*}annotation')) == 3
        assert len(content.findall('.//{*}annotation-end')) == 1
    convert('docx', root / 'comment-copy.odt')
    doc = Document(root / 'comment-copy.docx')
    assert [p.text for p in doc.paragraphs] == ['Im Hochgebirge liegt Schnee.', 'Bergland', 'See am See geprüft']
    # Desktop Writer renumbers the references in document order.
    comments = {str(c.comment_id): c.text for c in doc.comments}
    marks = []
    for number, p in enumerate(doc.paragraphs):
        position = 0
        for node in p._p.iter():
            tag = node.tag.split('}')[-1]
            if tag == 't':
                position += len(node.text or '')
            elif tag in ('commentReference', 'commentRangeStart', 'commentRangeEnd'):
                key = node.get('{http://schemas.openxmlformats.org/wordprocessingml/2006/main}id')
                marks.append((number, position, tag, comments[key]))
    assert marks == [
        (0, 0, 'commentReference', 'Ursprüngliche Textstelle: See\nDoppelt'),
        (0, 3, 'commentRangeStart', 'Bereich'),
        (0, 14, 'commentRangeEnd', 'Bereich'),
        (0, 14, 'commentReference', 'Bereich'),
        (1, 4, 'commentReference', 'Punkt'),
    ], marks
    print('PASS point, mixed bold range and ambiguous quote through desktop Writer ODT and DOCX')
