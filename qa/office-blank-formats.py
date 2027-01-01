"""Verify empty cells after desktop LibreOffice reads both browser exports."""
import os
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory

from openpyxl import load_workbook

fixtures = Path(__file__).resolve().parents[1] / 'suite-030' / 'results'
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
