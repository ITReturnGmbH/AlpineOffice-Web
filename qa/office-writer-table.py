"""Render synthetic Writer exports with desktop LibreOffice and inspect cell alignment."""
from pathlib import Path
from tempfile import TemporaryDirectory
import os
import subprocess
import fitz

root = Path(__file__).resolve().parents[1] / 'suite-030' / 'results'
grid = [('Ort', 'Land', 'Meter'), ('Graz', 'Steiermark', '353'), ('Innsbruck', 'Tirol', '574')]
with TemporaryDirectory(prefix='writer-table-') as name:
    target = Path(name)
    for extension in ['docx', 'odt', 'via-odt.docx']:
        filename = 'writer-table' + ('-' if extension.startswith('via') else '.') + extension
        source = root / filename
        out = target / extension
        out.mkdir()
        subprocess.run(['soffice', '-env:UserInstallation='+(target/'profile').as_uri(),
                        '--headless', '--convert-to', 'pdf', '--outdir', out, source],
                       check=True, env=dict(os.environ, XDG_CACHE_HOME=str(target/'cache')), timeout=180)
        with fitz.open(out / (source.stem+'.pdf')) as pdf:
            assert len(pdf) == 1
            page = pdf[0]
            words = page.get_text('words')
            rows = []
            for labels in grid:
                positions = []
                for label in labels:
                    word, = [w for w in words if w[4] == label and (not positions or abs(w[1]-positions[0][1]) < 4)]
                    positions.append((word[0], word[1]))
                rows.append(positions)
            print(filename, rows, flush=True)
            assert all(max(y for x,y in row)-min(y for x,y in row)<4 for row in rows)
            assert all(max(x for x,y in col)-min(x for x,y in col)<4 for col in zip(*rows))
            assert all(rows[i][0][1]<rows[i+1][0][1] for i in [0,1])
            for row in rows:
                assert all(abs(row[i+1][0]-row[i][0]-144)<4 for i in [0,1])
            assert page.get_images()
            print('PASS Writer 3x3 rendered table and picture', filename)
