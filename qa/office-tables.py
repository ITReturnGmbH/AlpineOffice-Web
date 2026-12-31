"""Reopen the suite's two synthetic table exports with installed LibreOffice."""
from pathlib import Path
import os
import subprocess
from tempfile import TemporaryDirectory
from xml.etree import ElementTree as ET
from zipfile import ZipFile

source = Path(__file__).resolve().parents[1] / 'suite-030' / 'results'
table = '{urn:oasis:names:tc:opendocument:xmlns:table:1.0}'
office = '{urn:oasis:names:tc:opendocument:xmlns:office:1.0}'
presentation = '{urn:oasis:names:tc:opendocument:xmlns:presentation:1.0}'


def content(path):
    with ZipFile(path) as archive:
        return ET.fromstring(archive.read('content.xml'))


def matrix(xml):
    grid, = xml.iter(table + 'table')
    rows = []
    for row in grid.iter(table + 'table-row'):
        cells = row.findall(table + 'table-cell')
        assert len(cells) >= 2
        assert all(not ''.join(cell.itertext()) for cell in cells[2:])
        rows.append([''.join(cell.itertext()) for cell in cells[:2]])
    return rows


def check(target):
    calc = content(target / 'selection.ods')
    assert matrix(calc) == [['Ort & Land', 'Gäste'], ['<Wien>', '-5'], ['Graz', '10']]
    query, = calc.iter(table + 'database-range')
    assert query.get(table + 'name') == 'Daten'
    assert query.get(table + 'target-range-address') == 'Auswahl.A1:Auswahl.B3'
    assert query.get(table + 'display-filter-buttons') == 'true'
    numeric = [node.get(office + 'value') for node in calc.iter(table + 'table-cell')
               if node.get(office + 'value-type') == 'float']
    assert numeric == ['-5', '10'], numeric
    print('PASS LibreOffice Calc filter controls, table range, numbers and escaped labels')

    slide = content(target / 'table.odp')
    assert matrix(slide) == [['Ort', 'Gäste'], ['Graz', '012'], ['<A>', '17']]
    notes, = slide.iter(presentation + 'notes')
    assert 'Interne Tabelle' in ''.join(notes.itertext())
    edited = content(target / 'table-textbox.odp')
    assert matrix(edited) == matrix(slide)
    assert 'Rückfrage' in ''.join(edited.itertext())
    edited_notes, = edited.iter(presentation + 'notes')
    assert 'Interne Tabelle' in ''.join(edited_notes.itertext())
    print('PASS Impress edited text box with original table and notes')
    expected = ['Reiseziele', 'Ort', 'Gäste', 'Graz', '012', '<A>', '17']
    for pdf in [target / 'table.pdf', source / 'table.pdf']:
        text = subprocess.check_output(['pdftotext', '-layout', '-enc', 'UTF-8', pdf, '-'],
                                       timeout=60).decode()
        assert text.split() == expected and text.count('\f') == 1, (pdf.name, text)
    print('PASS Impress cells, leading zero, notes and same visible text in both PDFs')


if __name__ == '__main__':
    with TemporaryDirectory(prefix='alpine-tables-') as name:
        target = Path(name)
        env = dict(os.environ, XDG_CACHE_HOME=str(target / 'cache'))
        subprocess.run(['soffice', '--version'], env=env, check=True, timeout=60)
        for file, fmt in [('selection.xlsx', 'ods'), ('table.pptx', 'odp'), ('table-textbox.pptx', 'odp'), ('table.pptx', 'pdf')]:
            subprocess.run(['soffice', '-env:UserInstallation=' + (target / 'profile').as_uri(),
                            '--headless', '--convert-to', fmt, '--outdir', target, source / file],
                           env=env, check=True, timeout=180)
        check(target)
