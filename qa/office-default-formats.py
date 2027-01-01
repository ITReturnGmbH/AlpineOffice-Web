"""Cross-check explicit browser exports and report how desktop Calc reads ODS defaults."""
from pathlib import Path
import os
import subprocess
from tempfile import TemporaryDirectory
from zipfile import ZipFile

from openpyxl import load_workbook

fixtures = Path(__file__).resolve().parents[1] / 'suite-030' / 'results'


def verify(sheet):
    for row in sheet['A1:D4']:
        for cell in row:
            assert cell.value is None, cell.coordinate
            grouped = (cell.row <= 2) == (cell.column <= 2)
            expected = ('General', False, False) if cell.column == 4 else (
                ('#,##0.0000', True, False) if grouped else ('0.00%', False, True))
            actual = cell.number_format, cell.font.bold, cell.font.italic
            assert actual == expected, (cell.coordinate, actual, expected)
    assert sheet['A5'].value == 1234.5 and sheet['A5'].number_format == '#,##0.0000'


with TemporaryDirectory(prefix='calc-defaults-') as name:
    root = Path(name)
    dest = root / 'converted'
    dest.mkdir()
    files = [fixtures / 'blank-defaults.ods']
    # Preserve the exact bytes for each download, with distinct names for conversion.
    for fmt in ['ods', 'xlsx']:
        copy = root / ('browser-' + fmt + '.' + fmt)
        copy.write_bytes((fixtures / ('inherited.' + fmt)).read_bytes())
        files.append(copy)
    cells = b'<table:table-cell table:number-columns-repeated="4"/>'
    first = b'<table:table-row table:number-rows-repeated="2">' + cells + b'</table:table-row>'
    single = b'<table:table-row>' + cells + b'</table:table-row>'
    later = b' table:default-cell-style-name="RowStyle" table:number-rows-repeated="2"'
    with ZipFile(files[0]) as original:
        for stem, old, new in [
            ('individual-cells', cells, b'<table:table-cell/>' * 4),
            ('individual-rows', first, single * 2),
            ('no-later-default', later, b' table:number-rows-repeated="2"'),
        ]:
            variant = root / (stem + '.ods')
            with ZipFile(variant, 'w') as archive:
                for entry in original.infolist():
                    data = original.read(entry)
                    if entry.filename == 'content.xml':
                        assert data.count(old) == 1
                        data = data.replace(old, new)
                    archive.writestr(entry.filename, data, compress_type=entry.compress_type)
            files.append(variant)
    subprocess.run(['soffice', '-env:UserInstallation=' + (root / 'profile').as_uri(),
                    '--headless', '--convert-to', 'xlsx', '--outdir', dest, *files],
                   check=True, timeout=360, env={**os.environ, 'XDG_CACHE_HOME': str(root / 'cache')})
    for file in files:
        sheet = load_workbook(dest / (file.stem + '.xlsx'))['Vorlage']
        if file.stem.startswith('browser-'):
            verify(sheet)
            print('PASS desktop Calc retained all 16 blank cells and styles from', file.name)
        else:
            print(file.name, 'desktop formats in A1:D2', [[c.number_format for c in r] for r in sheet['A1:D2']])
