"""Recalculate the synthetic AlpineCalc text formulas in desktop LibreOffice."""
from argparse import ArgumentParser
import os
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory

from odf import teletype
from odf.opendocument import load
from odf.table import TableCell
from openpyxl import load_workbook

parser = ArgumentParser(description=__doc__)
parser.add_argument('results', nargs='?', type=Path,
                    default=Path(__file__).resolve().parents[1] / 'suite-030' / 'results')
fixtures = parser.parse_args().results
keys = ['B1', 'C1', 'D1', 'E1', 'A2', 'B2', 'C2', 'D2', 'B4', 'C4', 'D4', 'E4', 'B6', 'C6', 'D6', 'E6']
before = ['Büro', '042', 'üro', 8, '#Intern', 'Grüße & <Ö>', '', 'offen',
          'BÜRO-042', 'büro-042', 'Tirol Süd', 'Alpensee', 6, 'ID-042', 'Büro-X42', 'Tal.Büro.Tal']
after = ['Seil', '270', 'eil', 9, '=1+2', 'Grüße & <Ö>', 'Neu', 7.5,
         'SEIL-1270', 'seil-1270', 'Tirol Süd', 'Alpensee', 9, 'ID-1270', 'Seil-127X', 'Tal.Seil.Tal']


def formulas(path):
    return [cell for cell in load(str(path)).spreadsheet.getElementsByType(TableCell)
            if cell.getAttribute('formula')]


def check_ods(path, expected):
    cells = formulas(path)
    assert [c.getAttribute('formula') for c in cells] == odf_formulas
    for key, cell, value in zip(keys, cells, expected, strict=True):
        if isinstance(value, str):
            # Calc can leave an empty string formula untyped in ODS.
            assert cell.getAttribute('valuetype') == 'string' or not value
            assert teletype.extractText(cell) == value, (key, teletype.extractText(cell))
        else:
            assert cell.getAttribute('valuetype') == 'float'
            assert float(cell.getAttribute('value')) == value, key


def check_xlsx(path):
    sheet = load_workbook(path).active
    cached = load_workbook(path, data_only=True).active
    for key, value in zip(keys, before, strict=True):
        assert sheet[key].value == original[key].value, (key, sheet[key].value)
        assert cached[key].value == (value if value != '' else None), (key, cached[key].value)
    assert sheet['D2'].number_format == '0.00'


original = load_workbook(fixtures / 'text-results.xlsx').active
odf_formulas = [cell.getAttribute('formula') for cell in formulas(fixtures / 'text-results.ods')]
with TemporaryDirectory(prefix='calc-text-') as name:
    root = Path(name)
    for fmt, sources in [('xlsx', ['text-results.ods']), ('ods', ['text-first.xlsx', 'text-copy.xlsx'])]:
        subprocess.run(['soffice', '-env:UserInstallation=' + (root / 'profile').as_uri(),
                        '--headless', '--convert-to', fmt, '--outdir', root,
                        *(fixtures / file for file in sources)], check=True, timeout=240,
                       env={**os.environ, 'XDG_CACHE_HOME': str(root / 'cache')})
    check_xlsx(root / 'text-results.xlsx')
    check_ods(root / 'text-first.ods', before)
    check_ods(root / 'text-copy.ods', after)
    print('PASS desktop Calc recalculated sixteen formulas across ODS and both XLSX exports')
