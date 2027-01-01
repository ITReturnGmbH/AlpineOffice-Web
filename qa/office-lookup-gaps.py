"""Measure recalculation differences in the browser exports with and without gaps."""
from tempfile import TemporaryDirectory
from openpyxl import load_workbook

from office_recalculate import fixtures as files, recalculate

keys = [f'C{i}' for i in range(1, 10)]
with TemporaryDirectory(prefix='calc-gap-') as folder:
    ods, xlsx = recalculate(files / 'tiers-gap.ods', files / 'tiers-copy.xlsx', keys, folder)
    sheet = load_workbook(files / 'tiers-copy.xlsx', data_only=True).active
    expected = [sheet[key].value for key in keys]
    assert expected == [51, 52, 80, 52, 77, 51, 52, 77, 77]
    for fmt, values in [('ODS', ods), ('XLSX', xlsx)]:
        assert all(isinstance(value, (float, int)) for value in values)
        changes = [(key, old, new) for key, old, new in zip(keys, expected, values) if old != new]
        print(fmt, 'differences after recalculation (cell, AlpineCalc, LibreOffice)', changes)

with TemporaryDirectory(prefix='calc-filled-') as folder:
    ods, xlsx = recalculate(files / 'tiers-filled.ods', files / 'offline-gap-filled.xlsx', keys, folder)
    assert ods == xlsx == [51, 52, 80, 52, 20, 51, 52, 77, 77], (ods, xlsx)
    print('PASS nine numeric XLOOKUP formulas recalculated in both browser exports')
