"""Verify text beginning with '=' after a second conversion by desktop Calc.

Use only the synthetic replacement fixtures written by suite-030/qa.mjs.
"""
import os
from pathlib import Path
from shutil import copyfile
import subprocess
from tempfile import TemporaryDirectory
from xml.etree import ElementTree as ET
from zipfile import ZipFile

from openpyxl import load_workbook

results = Path(__file__).resolve().parents[1] / 'suite-030' / 'results'
table = '{urn:oasis:names:tc:opendocument:xmlns:table:1.0}'
office = '{urn:oasis:names:tc:opendocument:xmlns:office:1.0}'


def check(target):
    xlsx = target / 'from-ods.xlsx'
    cells = load_workbook(xlsx).active
    assert [(cell.value, cell.data_type) for cell in cells[1][:5]] == [
        ('=1+2', 's'), ('=1+2 und =1+2', 's'), ('öl', 's'), (7, 'n'), ('=D1+7', 'f')]
    assert load_workbook(xlsx, data_only=True).active['E1'].value == 14
    print('PASS Calc ODS to XLSX preserves literal text and recalculated formula')
    with ZipFile(target / 'from-xlsx.ods') as archive:
        xml = ET.fromstring(archive.read('content.xml'))
    row = next(xml.iter(table+'table-row')).findall(table+'table-cell')[:5]
    assert [''.join(cell.itertext()) for cell in row[:3]] == ['=1+2', '=1+2 und =1+2', 'öl']
    assert all(cell.get(office+'value-type') == 'string' and cell.get(table+'formula') is None for cell in row[:3])
    assert [float(cell.get(office+'value')) for cell in row[3:]] == [7, 14]
    assert row[4].get(table+'formula') == 'of:=[.D1]+7'
    print('PASS Calc XLSX to ODS preserves literal text and recalculated formula')


if __name__ == '__main__':
    with TemporaryDirectory(prefix='alpine-replace-') as name:
        target = Path(name)
        env = dict(os.environ, XDG_CACHE_HOME=str(target/'cache'))
        for ext, dest in [('ods', 'xlsx'), ('xlsx', 'ods')]:
            source = target / f'from-{ext}.{ext}'
            copyfile(results / f'replaced.{ext}', source)
            subprocess.run(['soffice', '-env:UserInstallation='+(target/'profile').as_uri(),
                            '--headless', '--convert-to', dest, '--outdir', target, source],
                           check=True, env=env, timeout=240)
        check(target)
