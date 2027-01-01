"""Recalculate the unsorted XLOOKUP examples in a separate desktop engine."""
import json
import os
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory

from odf.opendocument import load
from odf.table import TableCell
from openpyxl import Workbook

# Keep in step with the numeric XVERWEIS cases in references.test.mjs.
cases = [(6, -1, 1), (6, -1, -1), (6, 1, 1), (0, 1, -1), (0, -1, 1),
         (5, 1, 1), (5, -1, -1), (-3, -1, 1), (10, 1, 1)]


def recalculate(root, second):
    rows = [(9, 90), (second, 20), (5, 51), (5, 52), (8, 80)]
    engine = Path(__file__).resolve().parents[1] / 'suite-030' / 'dist' / 'assets'
    browser_values = subprocess.check_output(['node', '--input-type=module', '-e', """
        import {xlookup030} from './references.js';
        const [rows,cases] = JSON.parse(process.argv[1]);
        const column = i => Object.assign(rows.map(pair => pair[i] ?? ''), {width: 1});
        const values = cases.map(([key, mode, order]) =>
            xlookup030([key,column(0),column(1),77,mode,order].map(value => () => value)));
        console.log(JSON.stringify(values));
    """, json.dumps([rows, cases])], cwd=engine, text=True, timeout=30)
    book = Workbook()
    for pair in rows:
        book.active.append(pair)
    for index, (key, mode, order) in enumerate(cases, 1):
        book.active[f'C{index}'] = f'=_xlfn.XLOOKUP({key},A1:A5,B1:B5,77,{mode},{order})'
    path = root / ('gap.xlsx' if second is None else 'tiers.xlsx')
    book.save(path)
    subprocess.run(['soffice', '-env:UserInstallation=' + (root / 'profile').as_uri(),
                    '--headless', '--convert-to', 'ods', '--outdir', root, path],
                   check=True, timeout=240, env={**os.environ, 'XDG_CACHE_HOME': str(root / 'cache')})
    cells = load(str(path.with_suffix('.ods'))).spreadsheet.getElementsByType(TableCell)
    return json.loads(browser_values), [float(cell.getAttribute('value')) for cell in cells if cell.getAttribute('formula')]


with TemporaryDirectory(prefix='calc-tiers-') as name:
    folder = Path(name)
    alpine, numeric = recalculate(folder, -2)
    assert alpine == numeric == [51, 52, 80, 52, 20, 51, 52, 77, 77], numeric
    print('PASS nine numeric XLOOKUP cases with duplicate keys and unsorted prices')
    # A blank is skipped in AlpineCalc. Record any difference without treating
    # a particular desktop engine's handling of blanks as a stable reference.
    expected, gap = recalculate(folder, None)
    assert expected == [51, 52, 80, 52, 77, 51, 52, 77, 77]
    assert len(gap) == len(expected)
    for case, actual, wanted in zip(cases, gap, expected):
        if actual != wanted:
            print('DIFFERENCE with blank key', case, 'desktop', actual, 'AlpineCalc', wanted)
