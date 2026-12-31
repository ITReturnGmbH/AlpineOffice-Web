"""Recalculate the duplicate-sheet fixtures in desktop Calc without cached results."""
import os
from pathlib import Path
import re
import subprocess
from tempfile import TemporaryDirectory
from zipfile import ZipFile

from openpyxl import load_workbook

fixtures = Path(__file__).resolve().parents[1] / 'suite-030' / 'results'
with TemporaryDirectory(prefix='calc-sheet-copy-') as name:
    root = Path(name)
    out = root / 'converted'
    out.mkdir()
    book = load_workbook(fixtures / 'duplicated.xlsx')
    book.save(root / 'excel.xlsx')
    assert load_workbook(root / 'excel.xlsx', data_only=True)['Tabelle 6']['B1'].value is None
    # Keep the exported OpenFormula strings and XML namespace prefixes intact.
    with ZipFile(fixtures / 'duplicated.ods') as source, ZipFile(root / 'open.ods', 'w') as target:
        for info in source.infolist():
            data = source.read(info)
            if info.filename == 'content.xml':
                data, count = re.subn(
                    rb' office:value-type="(?:float|string)"(?: office:value="[^"]+")? (table:formula="[^"]+")><text:p>[^<]*</text:p>',
                    rb' \1>', data)
                assert count == data.count(b'table:formula=') == 14
            target.writestr(info, data)
    subprocess.run(['soffice', '-env:UserInstallation=' + (root / 'profile').as_uri(),
                    '--headless', '--convert-to', 'xlsx', '--outdir', out,
                    root / 'excel.xlsx', root / 'open.ods'],
                   check=True, timeout=300, env={**os.environ, 'XDG_CACHE_HOME': str(root / 'cache')})
    for file, result in [('excel.xlsx', 57), ('open.xlsx', 62)]:
        values = load_workbook(out / file, data_only=True)
        assert values.sheetnames == book.sheetnames
        assert values['Bericht']['B1'].value == 7
        assert values['Büro']['B1'].value == 49
        assert values['Tabelle 6']['B1'].value == result
        assert values['Tabelle 6']['C1'].value == 'Büro!A1'
        assert values['Tabelle 7']['A1'].value == 'Start'
        for sheet,total,count in [('Büro',16,1),('Tabelle 6',31 if file=='excel.xlsx' else 36,2)]:
            actual = (values[sheet]['D1'].value, values[sheet]['E1'].value)
            assert actual == (total,count), (file,sheet,actual)
            print('PASS desktop Calc SUMIFS and COUNTIFS', file, sheet, actual)
        print('PASS desktop Calc recalculated', file, 'original 49, copy', result)
