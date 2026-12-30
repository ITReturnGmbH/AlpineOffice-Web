"""Optional independent check of synthetic Calc downloads with installed LibreOffice.

Run after formats.py verify. Only the test environment needs the office binary.
"""
import os
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory
from xml.etree import ElementTree as ET
from zipfile import ZipFile

from openpyxl import load_workbook

results = Path(__file__).parent.resolve() / 'results'
table = '{urn:oasis:names:tc:opendocument:xmlns:table:1.0}'
office = '{urn:oasis:names:tc:opendocument:xmlns:office:1.0}'


def report_row(path):
    with ZipFile(path) as file:
        root = ET.fromstring(file.read('content.xml'))
    sheet = root.find('.//' + table + 'table')
    return sheet.find('.//' + table + 'table-row').findall(table + 'table-cell')


def verify(folder):
    expected = [19, 11, 42]
    linked = report_row(folder / 'linked-copy.ods')
    assert [float(c.get(office+'value')) for c in linked[:3]] == expected
    assert linked[0].get(table+'formula') == "of:=SUM([$'O''Brien & Co'.$A$1:.A2])+[$'Büro''s Zahlen'.A1]"
    formatted = report_row(folder / 'formatted.ods')
    assert [float(c.get(office+'value')) for c in formatted[:3]] == [3, 5, 8]
    assert formatted[3].get(office+'date-value') == '2024-01-01'
    assert '€' in ''.join(formatted[2].itertext())
    assert '%' in ''.join(formatted[1].itertext())
    print('PASS LibreOffice reads formatted XLSX dates, percentages, currency and linked formulas')
    book = load_workbook(folder / 'linked.xlsx')
    assert book.sheetnames == ['Bericht', "O'Brien & Co", "Büro's Zahlen", 'History (2)']
    reference = load_workbook(results / 'linked-copy.xlsx')
    for address in ['A1', 'B1', 'C1']:
        assert book['Bericht'][address].value == reference['Bericht'][address].value, book['Bericht'][address].value
    data = load_workbook(folder / 'linked.xlsx', data_only=True)
    assert [cell.value for cell in data['Bericht'][1][:3]] == expected
    print('PASS LibreOffice reads the ODS export and preserves sheet references and values')


if __name__ == '__main__':
    with TemporaryDirectory(prefix='alpineoffice-check-') as name:
        target = Path(name)
        env = dict(os.environ, XDG_CACHE_HOME=str(target/'cache'))
        subprocess.run(['soffice', '--version'], check=True, env=env, timeout=60)
        for fmt, files in [('ods', ['linked-copy.xlsx','formatted.xlsx']), ('xlsx', ['linked.ods'])]:
            subprocess.run(['soffice', '-env:UserInstallation='+(target/'profile').as_uri(),
                            '--headless', '--convert-to', fmt, '--outdir', target,
                            *(results / f for f in files)], check=True, timeout=240, env=env)
        verify(target)
