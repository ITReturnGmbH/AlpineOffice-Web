"""Reopen the synthetic moved ranges with desktop Calc in both directions."""
import os
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory
from xml.etree import ElementTree as ET
from zipfile import ZipFile

from openpyxl import load_workbook

results = Path(__file__).resolve().parents[1] / 'suite-030' / 'results'
table = '{urn:oasis:names:tc:opendocument:xmlns:table:1.0}'
office = '{urn:oasis:names:tc:opendocument:xmlns:office:1.0}'


def check_xlsx(path):
    book = load_workbook(path)
    sheet = book['Mengen']
    assert all(sheet[key].value is None for key in ('A1', 'B1', 'C1'))
    assert (sheet['B3'].value, sheet['B3'].number_format, sheet['C3'].value) == (3, '0.00', 7)
    assert sheet['D3'].value == '=SUM(B3:C3)'
    assert book['Büro']['B1'].value in ('=Mengen!D3*2', "='Mengen'!D3*2")
    cached = load_workbook(path, data_only=True)
    assert (cached['Mengen']['D3'].value, cached['Büro']['B1'].value) == (10, 20)


def check_ods(path):
    with ZipFile(path) as archive:
        root = ET.fromstring(archive.read('content.xml'))
    formulas = [(cell.get(table+'formula'), float(cell.get(office+'value')))
                for cell in root.iter(table+'table-cell') if table+'formula' in cell.attrib]
    assert len(formulas) == 2 and formulas[0] == ('of:=SUM([.B3:.C3])', 10)
    assert formulas[1][0] in ('of:=[$Mengen.D3]*2', "of:=[$'Mengen'.D3]*2")
    assert formulas[1][1] == 20


if __name__ == '__main__':
    with TemporaryDirectory(prefix='alpine-move-') as name:
        target = Path(name)
        env = dict(os.environ, XDG_CACHE_HOME=str(target/'cache'))
        for source, dest, check in [('ods', 'xlsx', check_xlsx), ('xlsx', 'ods', check_ods)]:
            subprocess.run(['soffice', '-env:UserInstallation='+(target/'profile').as_uri(),
                            '--headless', '--convert-to', dest, '--outdir', target,
                            results / f'moved.{source}'], check=True, env=env, timeout=240)
            check(target / f'moved.{dest}')
            print(f'PASS moved range and dependent formula from {source} to {dest}')
