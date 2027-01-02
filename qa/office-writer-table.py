"""Render synthetic Writer exports with desktop LibreOffice and inspect cell alignment."""
from pathlib import Path
from tempfile import TemporaryDirectory
import os
import subprocess
import fitz

root = Path(__file__).resolve().parents[1] / 'suite-030' / 'results'
grid = [('Ort', 'Land', 'Meter'), ('Graz', 'Steiermark', '353'), ('Innsbruck', 'Tirol', '574')]
redone = [('Ort', None, 'Meter'), (None, 'Land', None), ('Innsbruck', 'Tirol', '574')]
with TemporaryDirectory(prefix='writer-table-') as name:
    target = Path(name)
    for extension in ['docx', 'odt', 'via-odt.docx', 'redone.docx', 'redone.odt']:
        filename = 'writer-table' + ('-' if '.' in extension else '.') + extension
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
            history = extension.startswith('redone')
            rows = []
            for labels in redone if history else grid:
                positions = {}
                for col,label in enumerate(labels):
                    if label is None:
                        continue
                    # The header also says Tirol, so anchor the search to this row.
                    word, = [w for w in words if w[4] == label and
                             (not positions or abs(w[1]-next(iter(positions.values()))[1]) < 4)]
                    positions[col] = (word[0], word[1])
                rows.append(positions)
            origin = rows[0][0][0]
            prev = -1
            for row in rows:
                baseline = next(iter(row.values()))[1]
                assert baseline > prev
                prev = baseline
                for col,(x,y) in row.items():
                    assert abs(x-origin-col*144)<4 and abs(y-baseline)<4, (filename, rows)
            if history:
                # The edited two-word name may wrap in a narrow cell.
                extra, = [w for w in words if w[4] == 'Altstadt']
                assert origin-1 <= extra[0] < origin+144 and extra[1] >= prev-4
                assert not any(w[4] == 'Stadt' for w in words)
            assert page.get_images()
            print('PASS Writer 3x3 rendered table and picture', filename)

    def rendered_words(filename):
        out = target / filename
        out.mkdir()
        subprocess.run(['soffice', '-env:UserInstallation='+(target/'profile').as_uri(),
                        '--headless', '--convert-to', 'pdf', '--outdir', out, root/filename],
                       check=True, env=dict(os.environ, XDG_CACHE_HOME=str(target/'cache')), timeout=180)
        with fitz.open(out / (Path(filename).stem+'.pdf')) as pdf:
            assert len(pdf)==1
            return pdf[0].get_text('words')

    for filename in ['vertical-copy.docx', 'vertical-copy.odt', 'vertical-via-odt.docx']:
        y = {w[4]: w[1] for w in rendered_words(filename)}
        assert y['Oben'] < y['drei'] < y['fünf']
        for text, line in [('Mitte','drei'), ('Ändern','drei'), ('Unten','fünf'), ('Standard','Oben')]:
            assert abs(y[text]-y[line]) < 2, (filename, text, y)
        print('PASS Writer vertical positions', filename, y)

    for filename in ['joined-copy.docx', 'joined-copy.odt', 'joined-via-odt.docx']:
        words = rendered_words(filename)
        positions = {w[4]: w[:2] for w in words}
        assert len(positions) == len(words)
        origin = positions['West'][0]
        for offset,labels in [(0,['West','A','C']), (72,['B','D']), (180,['Nord','E']), (324,['Ost','Mitte','F'])]:
            for label in labels:
                assert abs(positions[label][0]-origin-offset)<2, (filename,label,positions)
        assert positions['West'][1] < positions['A'][1] < positions['C'][1]
        for label in ['B','Nord','Mitte','Neu']:
            assert abs(positions[label][1]-positions['A'][1])<2, (filename,label,positions)
        assert positions['Mitte'][0] < positions['Neu'][0] < origin+450
        print('PASS Writer mixed spans and edit beside vertical merge', filename)
