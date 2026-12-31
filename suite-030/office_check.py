"""Optional independent check of synthetic Calc downloads with installed LibreOffice.

Run after formats.py verify. Only the test environment needs the office binary.
"""
import os
import re
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory
from xml.etree import ElementTree as ET
from zipfile import ZipFile

from openpyxl import load_workbook

results = Path(__file__).parent.resolve() / 'results'
table = '{urn:oasis:names:tc:opendocument:xmlns:table:1.0}'
office = '{urn:oasis:names:tc:opendocument:xmlns:office:1.0}'


def report_row(path):
    with ZipFile(path) as file:
        root = ET.fromstring(file.read('content.xml'))
    sheet = root.find('.//' + table + 'table')
    return sheet.find('.//' + table + 'table-row').findall(table + 'table-cell')


def verify_typography(folder):
    styled = load_workbook(folder / 'typography.xlsx').active
    assert styled['A1'].value == 'Titel'
    assert styled['C1'].value is None and styled['C1'].alignment.horizontal == 'right'
    assert styled['B1'].value == '=1+2' and styled['B1'].number_format == '0.00%'
    for address, align in [('A1','center'),('B1','right')]:
        cell = styled[address]
        assert cell.alignment.wrap_text is True
        assert cell.font.color.rgb[-6:].upper() == '164E85'
        assert cell.fill.patternType == 'solid' and cell.fill.fgColor.rgb[-6:].upper() == 'FEF3C7'
        for side in [cell.border.left, cell.border.right, cell.border.top, cell.border.bottom]:
            assert side.style == 'thin' and side.color.rgb[-6:].upper() == '475569', side
        assert cell.font.name == 'Georgia' and cell.font.sz == 16
        assert cell.font.bold and cell.font.italic and cell.font.underline == 'single'
        assert cell.alignment.horizontal == align, (address, cell.alignment.horizontal)
    print('PASS XLSX text styles, alignment and percentage formula')


def verify(folder):
    verify_typography(folder)
    multi=load_workbook(folder / 'multiline.xlsx').active
    assert [cell.value for cell in multi[2][:3]]==['Zeile 1\nZeile 2','Neu\nText','Formel\nLeiste']
    print('PASS LibreOffice preserves imported and edited ODS line breaks')
    logic = load_workbook(folder / 'logical.xlsx', data_only=True)['Artikel']
    for address, expected in [('D1',True),('E1',False),('D2',True),('E2',False),('A3',True),('B3',False)]:
        assert logic[address].value is expected, (address, logic[address].value)
    formulas = load_workbook(folder / 'logical.xlsx')['Artikel']
    assert formulas['A3'].value == '=AND(D1,NOT(E2))' and formulas['B3'].value == '=OR(E1,FALSE())'
    print('PASS LibreOffice reads typed boolean cells and nested logic')
    shifted = report_row(folder / 'shifted.ods')
    assert [float(c.get(office+'value')) for c in shifted[:6]] == [15,7,42,50,1,30]
    # Calc may omit quotes around a sheet name without spaces.
    formula = shifted[0].get(table+'formula')
    assert formula.replace("[$'Büro'.", "[$Büro.") == "of:=SUM([$'O''Brien & Co'.$B$1:.B3])+[$Büro.A1]", formula
    restored = load_workbook(folder / 'shifted.xlsx', data_only=True)
    assert [cell.value for cell in restored['Bericht'][1][:6]] == [15,7,42,50,1,30]
    assert restored["O'Brien & Co"]['B3'].value == 5
    print('PASS LibreOffice recalculates shifted references in XLSX and ODS')
    expected_totals = [19, 11, 42]
    linked = report_row(folder / 'linked-copy.ods')
    assert [float(c.get(office+'value')) for c in linked[:3]] == expected_totals
    assert linked[0].get(table+'formula') == "of:=SUM([$'O''Brien & Co'.$A$1:.A2])+[$'Büro''s Zahlen'.A1]"
    assert [float(c.get(office+'value')) for c in linked[3:6]] == [50,1,30]
    formatted = report_row(folder / 'formatted.ods')
    assert [float(c.get(office+'value')) for c in formatted[:3]] == [3, 5, 8]
    assert formatted[3].get(office+'date-value') == '2024-01-01'
    assert '€' in ''.join(formatted[2].itertext())
    assert '%' in ''.join(formatted[1].itertext())
    print('PASS LibreOffice reads formatted XLSX dates, percentages, currency and linked formulas')
    masks = load_workbook(folder / 'masks.xlsx').active
    assert masks.max_row == 40
    stamp = load_workbook(folder / 'timestamp.xlsx')['Kalender']['G1']
    assert stamp.value.isoformat() == '2024-02-29T23:59:59', stamp.value
    stamp_ods = report_row(folder / 'timestamp.ods')[6]
    assert stamp_ods.get(office+'date-value') == '2024-02-29T23:59:59', stamp_ods.attrib
    workbook = stamp.parent
    cells = report_row(folder / 'timestamp.ods')
    for index, expected_time in enumerate(['00:00:00','12:34:56','23:59:59'], start=7):
        assert workbook.cell(1,index+1).value.isoformat() == expected_time
        raw = cells[index].get(office+'time-value')
        match = re.fullmatch(r'PT(\d+)H(\d+)M(\d+)(?:\.0+)?S',raw or '')
        assert match and ':'.join(v.zfill(2) for v in match.groups()) == expected_time, raw
    print('PASS LibreOffice civil timestamps and clock times from ODS and XLSX')
    for i, row in enumerate(masks, start=1):
        cell = row[0]
        if i < 5:
            assert cell.value.date().isoformat() == '2024-01-01'
            continue
        if i == 5:
            assert cell.value.isoformat() == '2024-01-01T12:00:00'
            continue
        assert cell.value == -1234.125 and cell.number_format != 'General'
        digits = (i-6) % 7
        mask = re.sub(r"\[[^]]*\]", "", cell.number_format)
        assert mask.count("0") == digits+1, cell.number_format
        if i >= 34:
            assert '$$' in cell.number_format or '"$"' in cell.number_format
        elif i >= 27:
            assert '€' in cell.number_format
        elif i >= 20:
            assert '%' in cell.number_format
    print('PASS 40 LibreOffice Calc formats')
    checked = load_workbook(folder / 'formatted.xlsx')['Mengen']
    assert checked['A1'].number_format == '0.000' and checked['B1'].number_format == '0.00%'
    assert '€' in checked['C1'].number_format and checked['C1'].value == '=SUM(A1:B1)'
    assert checked['D1'].value.date().isoformat() == '2024-01-01'
    assert load_workbook(folder / 'formatted.xlsx',data_only=True)['Mengen']['C1'].value == 8
    print('PASS LibreOffice reads typed ODS percentage, currency formula and calendar day')
    book = load_workbook(folder / 'linked.xlsx')
    assert book.sheetnames == ['Bericht', "O'Brien & Co", "Büro's Zahlen", 'History (2)']
    reference = load_workbook(results / 'linked-copy.xlsx')
    for address in ['A1', 'B1', 'C1']:
        assert book['Bericht'][address].value == reference['Bericht'][address].value, book['Bericht'][address].value
    data = load_workbook(folder / 'linked.xlsx', data_only=True)
    assert [cell.value for cell in data['Bericht'][1][:3]] == expected_totals
    assert [cell.value for cell in data['Bericht'][1][3:6]] == [50,1,30]
    print('PASS LibreOffice reads the ODS export and preserves sheet references and values')


if __name__ == '__main__':
    with TemporaryDirectory(prefix='alpineoffice-check-') as name:
        target = Path(name)
        env = dict(os.environ, XDG_CACHE_HOME=str(target/'cache'))
        subprocess.run(['soffice', '--version'], check=True, env=env, timeout=60)
        for fmt, files in [('ods', ['linked-copy.xlsx','formatted.xlsx','shifted.xlsx','timestamp.xlsx']), ('xlsx', ['typography.ods','multiline.ods','linked.ods','formatted.ods','masks.ods','logical.ods','shifted.ods','timestamp.ods'])]:
            subprocess.run(['soffice', '-env:UserInstallation='+(target/'profile').as_uri(),
                            '--headless', '--convert-to', fmt, '--outdir', target,
                            *(results / f for f in files)], check=True, timeout=max(240, 90*len(files)), env=env)
        verify(target)
