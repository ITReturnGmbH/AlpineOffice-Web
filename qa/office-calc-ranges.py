"""Verify the changed mixed references with a fresh desktop Calc calculation."""
from tempfile import TemporaryDirectory

from office_recalculate import fixtures, recalculate


with TemporaryDirectory(prefix='calc-ranges-') as name:
    ods, xlsx = recalculate(fixtures / 'scoped-shift.ods', fixtures / 'scoped-shift.xlsx',
                            ['A1', 'A2', 'A3'], name)
    assert ods == xlsx == [15, 23, 15], (ods, xlsx)
    print('PASS recalculated ODS and XLSX range references', ods, xlsx)

with TemporaryDirectory(prefix='calc-move-') as name:
    ods, xlsx = recalculate(fixtures / 'scope-move.ods', fixtures / 'scope-move.xlsx',
                            ['A1', 'A2'], name)
    assert ods == xlsx == [10, 10], (ods, xlsx)
    print('PASS recalculated ODS and XLSX moved and reversed references', ods, xlsx)
