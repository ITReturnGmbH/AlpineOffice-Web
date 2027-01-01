"""Recalculate calendar functions, long dependencies, sheet duplication and cross-sheet moves in desktop Calc without cached results."""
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
    load_workbook(fixtures / 'cross-move.xlsx').save(root / 'moved.xlsx')
    assert load_workbook(root / 'moved.xlsx', data_only=True)['Mengen']['B2'].value is None
    load_workbook(fixtures / 'chain-copy.xlsx').save(root / 'long.xlsx')
    assert load_workbook(root / 'long.xlsx', data_only=True)['Eingabe']['B1'].value is None
    load_workbook(fixtures / 'calendar-copy.xlsx').save(root / 'calendar.xlsx')
    assert all(c.value is None for c in load_workbook(root / 'calendar.xlsx', data_only=True).active[1][1:])
    for source_name,output_name,expected in [('calendar.ods','calendar-ods.ods',11),('duplicated.ods','open.ods',18),('cross-move.ods','moved-ods.ods',4),
                                             ('chain.ods','long-ods.ods',201)]:
        with ZipFile(fixtures / source_name) as source, ZipFile(root / output_name, 'w') as target:
            for info in source.infolist():
                data = source.read(info)
                if info.filename == 'content.xml':
                    data, count = re.subn(
                        rb' office:value-type="(?:float|string|date)"(?: office:(?:date-)?value="[^"]+")? (table:formula="[^"]+")><text:p>[^<]*</text:p>',
                        rb' \1>', data)
                    assert count == data.count(b'table:formula=') == expected
                target.writestr(info, data)
    subprocess.run(['soffice', '-env:UserInstallation=' + (root / 'profile').as_uri(),
                    '--headless', '--convert-to', 'xlsx', '--outdir', out,
                    root / 'excel.xlsx', root / 'open.ods', root / 'moved.xlsx', root / 'moved-ods.ods',
                    root / 'long.xlsx', root / 'long-ods.ods', root / 'calendar.xlsx', root / 'calendar-ods.ods'],
                   check=True, timeout=450, env={**os.environ, 'XDG_CACHE_HOME': str(root / 'cache')})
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
            means = tuple(values[sheet][key].value for key in ('H1','I1'))
            assert means == ((11.5,16) if count==1 else (total/2,total/2)), (file,sheet,means)
            print('PASS desktop Calc SUMIFS, COUNTIFS, AVERAGEIF and AVERAGEIFS', file, sheet, actual, means)
        print('PASS desktop Calc recalculated', file, 'original 49, copy', result)
    for file in ['moved.xlsx','moved-ods.xlsx']:
        values = load_workbook(out / file, data_only=True)
        assert values.sheetnames == ['Mengen','Büro']
        assert all(values['Mengen'][key].value is None for key in ['A1','B1','C1','D1'])
        assert values['Mengen']['B2'].value == 34
        assert [values['Büro'][key].value for key in ['D3','E3','B1']] == [8,17,51]
        print('PASS desktop Calc recalculated cross-sheet move', file)

    for file, start in [('long.xlsx',5),('long-ods.xlsx',10)]:
        values = load_workbook(out / file, data_only=True)
        assert values['Eingabe']['B1'].value == start + 201
        assert [values['Folge'][f'A{i}'].value for i in range(1,201)] == list(range(start+1,start+201))
        print('PASS desktop Calc recalculated 201 dependencies', file, start+201)

    for file, year, day in [('calendar.xlsx',2023,28),('calendar-ods.xlsx',2024,29)]:
        sheet=load_workbook(out / file, data_only=True).active
        row=sheet[1]
        assert row[1].value.date().isoformat()==f'{year}-02-{day}'
        assert [c.value for c in row[2:]]==[year,2,day,day+30]
        assert [c.value.date().isoformat() for c in sheet[2][:2]]==[f'{year}-02-{day}',f'{year}-03-31']
        assert [c.value for c in sheet[2][2:]]==([5,4,3,1] if year==2024 else [3,2,1,6])
        print('PASS desktop Calc recalculated DATE, YEAR, MONTH, DAY, EDATE, EOMONTH and WEEKDAY',file)
