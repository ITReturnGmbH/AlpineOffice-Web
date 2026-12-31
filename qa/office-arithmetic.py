"""Recalculate the browser arithmetic exports without cached formula results."""
import os
import re
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory
from zipfile import ZipFile

from odf.opendocument import load
from odf.table import TableCell
from openpyxl import load_workbook

fixtures = Path(__file__).resolve().parents[1] / 'suite-030' / 'results'
cases = [
    ('arithmetic', ['B1', 'C1', 'B2', 'C2', 'B3', 'B4'], [5, 1008, -2, 160, 2, 16], [8, 1009, -6, 190, 4, 256]),
    ('rank', ['D1', 'D2', 'D3', 'D4'], [9, 0, -4, 9], [3, -4, -7, 9]),
]


def verify(stem, keys, before, after, name):
    root = Path(name)
    book = load_workbook(fixtures / f'{stem}-copy.xlsx')
    # openpyxl keeps the expressions and drops the results.
    assert all(book.active[key].data_type == 'f' for key in keys)
    book.save(root / 'edited.xlsx')
    # Leave OpenFormula attributes, namespaces and references intact.
    with ZipFile(fixtures / f'{stem}.ods') as source, ZipFile(root / 'original.ods', 'w') as target:
        for info in source.infolist():
            data = source.read(info)
            if info.filename == 'content.xml':
                data, count = re.subn(
                    rb' office:value-type="float" office:value="[^"]+" (table:formula="[^"]+")><text:p>[^<]*</text:p>',
                    rb' \1>', data)
                assert count == len(keys)
            target.writestr(info, data)
    for fmt, file in [('xlsx', 'original.ods'), ('ods', 'edited.xlsx')]:
        subprocess.run(['soffice', '-env:UserInstallation=' + (root / 'profile').as_uri(),
                        '--headless', '--convert-to', fmt, '--outdir', root, root / file],
                       check=True, timeout=240, env={**os.environ, 'XDG_CACHE_HOME': str(root / 'cache')})
    original = load_workbook(root / 'original.xlsx', data_only=True).active
    assert [original[key].value for key in keys] == before
    edited = load(str(root / 'edited.ods')).spreadsheet.getElementsByType(TableCell)
    results = [float(c.getAttribute('value')) for c in edited if c.getAttribute('formula')]
    assert results == after, results
    print('PASS desktop Calc evaluated ODS and XLSX formulas without cached results', stem)


for case in cases:
    with TemporaryDirectory(prefix='calc-arithmetic-') as name:
        verify(*case, name)
