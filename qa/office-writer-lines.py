"""Reopen the browser's table exports in LibreOffice and verify explicit breaks."""
import os
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory
from docx import Document

source = Path(__file__).resolve().parents[1] / 'suite-030/results'
expected = ['Nord\nSüd\n\nGrüße aus Wien' + ' – Sommer im Gebirge' * 12,
            'Nord Süd', 'NordSüd', 'Nord\nSüd']
with TemporaryDirectory(prefix='writer-lines-') as name:
    folder = Path(name)
    for path in [source/'line-styles-again.docx', source/'line-styles-copy.odt',
                 source/'placeholders-copy.docx', source/'placeholders-copy.odt']:
        output=folder/path.name
        output.mkdir()
        subprocess.run(['soffice', '-env:UserInstallation='+(folder/'profile').as_uri(),
                        '--headless', '--convert-to', 'docx', '--outdir', output, path],
                       check=True, timeout=240, env=dict(os.environ, XDG_CACHE_HOME=str(folder/'cache')))
        table = Document(output/(path.stem+'.docx')).tables[0]
        if path.stem=='placeholders-copy':
            assert [p.text for p in table.cell(0,0).paragraphs]==['Start','','Mitte','\n','Ende','','Nachtrag\n\n']
            print('PASS LibreOffice reopened the empty paragraphs and standalone break', path.name)
            continue
        assert [row.cells[0].text for row in table.rows] == expected
        print('PASS LibreOffice reopened the four cells with exact text and line breaks', path.name)
