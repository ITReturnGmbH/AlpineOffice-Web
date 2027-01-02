"""Recalculate the browser arithmetic exports without cached formula results."""
from math import isclose
from statistics import stdev, pstdev, variance, pvariance
from tempfile import TemporaryDirectory
from office_recalculate import fixtures, recalculate

cases = [
    ('aggregates', ['B1', 'C1', 'D1', 'E1', 'B2', 'C2', 'D2', 'E2', 'B3', 'C3'],
     [9, 3, 1, 0, 3, 6, 3.5, 7, 99, 1], [7, 2, 1, 0, 3, 0, 2.5, 4, 99, 1]),
    ('arithmetic', ['B1', 'C1', 'B2', 'C2', 'B3', 'B4', 'A5', 'B5', 'C5', 'D5', 'A6', 'B6', 'C6', 'D6', 'A7', 'B7', 'C7', 'D7'],
     [5, 1008, -2, 160, 2, 16, 1.34, 1.33, -1.34, -1.33, 10, 0, -10, 0, 0.2, -0.2, 0.1, 0.15],
     [8, 1009, -6, 190, 4, 256, 5.34, 5.33, -5.34, -5.33, 20, 10, -20, -10, -2.9, 2.9, 0.1, 0.15]),
    ('rank', ['D1', 'D2', 'D3', 'D4'], [9, 0, -4, 9], [3, -4, -7, 9]),
    ('linked', ['A1', 'B1', 'C1', 'D1', 'E1', 'F1', 'G1', 'H1', 'I1', 'J1', 'K1', 'L1', 'M1', 'N1', 'O1', 'P1', 'Q1'],
     [19, 11, 42, 50, 1, 30, 50, 50, 36, 12, 99, 30, 50, 99, 50, 50, 50], [21, 13, 42, 75, 1, 30, 75, 75, 36, 12, 99, 30, 75, 99, 75, 75, 75]),
]


def verify(stem, keys, before, after, name):
    suffix = 'via-ods' if stem == 'linked' else 'copy'
    first, results = recalculate(fixtures / f'{stem}.ods', fixtures / f'{stem}-{suffix}.xlsx', keys, name)
    assert first == before, first
    assert results == after, results
    print('PASS desktop Calc evaluated ODS and XLSX formulas without cached results', stem)


def verify_dispersion(name):
    keys = ['B1', 'B2', 'B3', 'B4']
    first, edited = recalculate(fixtures / 'dispersion.ods', fixtures / 'dispersion-copy.xlsx', keys, name)
    for actual, series in [(first, [2, 4, 6]), (edited, [2, 4, 12])]:
        for value, function in zip(actual, [stdev, pstdev, variance, pvariance], strict=True):
            assert isclose(value, function(series), rel_tol=1e-12), (value, series, function.__name__)
    print('PASS desktop Calc recalculation and Python sample and population statistics')


if __name__ == '__main__':
    with TemporaryDirectory(prefix='calc-dispersion-') as name:
        verify_dispersion(name)
    for case in cases:
        with TemporaryDirectory(prefix='calc-arithmetic-') as name:
            verify(*case, name)
