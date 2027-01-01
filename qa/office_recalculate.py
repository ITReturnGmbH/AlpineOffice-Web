"""Recalculate ODS and XLSX browser exports without cached formula results."""
import os
import re
from pathlib import Path
import subprocess
from zipfile import ZipFile

from odf.opendocument import load
from odf.table import TableCell
from openpyxl import load_workbook

fixtures = Path(__file__).resolve().parents[1] / 'suite-030' / 'results'


def recalculate(ods_path, xlsx_path, keys, name):
    root = Path(name)
    book = load_workbook(xlsx_path)
    # openpyxl keeps the expressions and drops the results.
    assert all(book.active[key].data_type == 'f' for key in keys)
    book.save(root / 'edited.xlsx')
    uncached = load_workbook(root / 'edited.xlsx', data_only=True).active
    assert all(uncached[key].value is None for key in keys)
    # Leave OpenFormula attributes, namespaces and references intact.
    with ZipFile(ods_path) as source, ZipFile(root / 'original.ods', 'w') as target:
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
    first = [original[key].value for key in keys]
    edited = load(str(root / 'edited.ods')).spreadsheet.getElementsByType(TableCell)
    results = [float(c.getAttribute('value')) for c in edited if c.getAttribute('formula')]
    assert len(results) == len(keys)
    return first, results
