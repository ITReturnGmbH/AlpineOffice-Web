"""Verify empty cells after desktop LibreOffice reads both browser exports."""
import os
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory
from xml.etree import ElementTree
from zipfile import ZipFile

from openpyxl import load_workbook

fixtures = Path(__file__).resolve().parents[1] / 'suite-030' / 'results'
# A formatted blank must not become a zero or an empty string.
with ZipFile(fixtures / 'blank-formats.ods') as archive:
    ods = ElementTree.fromstring(archive.read('content.xml'))
styled = [cell for cell in ods.findall('.//{*}table-cell')
          if any(key.endswith('}style-name') for key in cell.attrib)]
assert sum(not len(cell) and not any(key.endswith('}value-type') for key in cell.attrib)
           for cell in styled) == 44
with ZipFile(fixtures / 'blank-formats.xlsx') as archive:
    xlsx = ElementTree.fromstring(archive.read('xl/worksheets/sheet1.xml'))
assert len([cell for cell in xlsx.findall('.//{*}c') if not len(cell) and cell.get('s')]) == 44
print('PASS 44 styled blanks without values in each browser export')

with TemporaryDirectory(prefix='calc-blanks-') as name:
    root = Path(name)
    for fmt in ['ods', 'xlsx']:
        dest = root / fmt
        dest.mkdir()
        subprocess.run(['soffice', '-env:UserInstallation=' + (root / 'profile').as_uri(),
                        '--headless', '--convert-to', 'xlsx', '--outdir', dest,
                        fixtures / ('blank-formats.' + fmt)], check=True, timeout=240,
                       env={**os.environ, 'XDG_CACHE_HOME': str(root / 'cache')})
        sheet = load_workbook(dest / 'blank-formats.xlsx').active
        assert sheet['A1'].value == 'Angebot'
        for key, code in [('B2', '0.00%'), ('D4', 'yyyy-mm-dd'), ('Z200', '0.0000')]:
            cell = sheet[key]
            assert cell.value is None, (fmt, key, cell.value)
            assert cell.number_format.replace(r'\-', '-').lower() == code, (fmt, key, cell.number_format)
        print('PASS desktop Calc retained three blank cell formats from', fmt)
