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
    ('aggregates', ['B1', 'C1', 'D1', 'E1', 'B2', 'C2', 'D2', 'E2', 'B3', 'C3'],
     [9, 3, 1, 0, 3, 6, 3.5, 7, 99, 1], [7, 2, 1, 0, 3, 0, 2.5, 4, 99, 1]),
    ('arithmetic', ['B1', 'C1', 'B2', 'C2', 'B3', 'B4', 'A5', 'B5', 'C5', 'D5', 'A6', 'B6', 'C6', 'D6'],
     [5, 1008, -2, 160, 2, 16, 1.34, 1.33, -1.34, -1.33, 10, 0, -10, 0],
     [8, 1009, -6, 190, 4, 256, 5.34, 5.33, -5.34, -5.33, 20, 10, -20, -10]),
    ('rank', ['D1', 'D2', 'D3', 'D4'], [9, 0, -4, 9], [3, -4, -7, 9]),
    ('linked', ['A1', 'B1', 'C1', 'D1', 'E1', 'F1', 'G1', 'H1', 'I1', 'J1', 'K1', 'L1', 'M1', 'N1', 'O1', 'P1', 'Q1'],
     [19, 11, 42, 50, 1, 30, 50, 50, 36, 12, 99, 30, 50, 99, 50, 50, 50], [21, 13, 42, 75, 1, 30, 75, 75, 36, 12, 99, 30, 75, 99, 75, 75, 75]),
]


def verify(stem, keys, before, after, name):
    root = Path(name)
    suffix = 'via-ods' if stem == 'linked' else 'copy'
    book = load_workbook(fixtures / f'{stem}-{suffix}.xlsx')
    # openpyxl keeps the expressions and drops the results.
    assert all(book.active[key].data_type == 'f' for key in keys)
    book.save(root / 'edited.xlsx')
    uncached = load_workbook(root / 'edited.xlsx', data_only=True).active
    assert all(uncached[key].value is None for key in keys)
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
