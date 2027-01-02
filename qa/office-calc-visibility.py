"""Independently render synthetic visibility exports produced by suite-030/qa.mjs."""
import os
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory

source = Path(__file__).resolve().parents[1] / 'suite-030/results'
with TemporaryDirectory(prefix='calc-visibility-') as name:
    folder = Path(name)
    for ext in ['xlsx','ods']:
        output = folder/ext
        output.mkdir()
        files = [source/f'visibility-{origin}.{ext}' for origin in ['xlsx','ods']]
        subprocess.run(['soffice','-env:UserInstallation='+(folder/'profile').as_uri(),
                        '--headless','--convert-to','pdf','--outdir',output,*files],
                       check=True,timeout=300,env=dict(os.environ,XDG_CACHE_HOME=str(folder/'cache')))
        for path in files:
            pdf = output/(path.stem+'.pdf')
            text = subprocess.check_output(['pdftotext','-layout',pdf,'-'],timeout=30).decode()
            assert text.count('\f')==1 and 'Geprüft' in text and 'Intern' not in text,(path,text)
            print('PASS desktop Calc shows the visible value only',path.name)
