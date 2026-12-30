"""Optional rendering check using headless Impress and PyMuPDF on QA files only."""
from pathlib import Path
import os
import subprocess
from tempfile import TemporaryDirectory

import pymupdf

results = Path(__file__).parent.resolve() / 'results'
expected = {
    'scaled': (1530000, 2160000, 1714500, 1238250),
    'position-reset': (914400, 1828800, 1143000, 825500),
}

with TemporaryDirectory(prefix='alpineoffice-slides-') as name:
    target = Path(name)
    env = dict(os.environ, XDG_CACHE_HOME=str(target/'cache'))
    subprocess.run(['soffice', '-env:UserInstallation='+(target/'profile').as_uri(),
                    '--headless', '--convert-to', 'pdf', '--outdir', target,
                    *(results / (key+'.pptx') for key in expected)],
                   check=True, timeout=240, env=env)
    for key, geometry in expected.items():
        with pymupdf.open(target / (key+'.pdf')) as pdf:
            assert len(pdf) == 2
            images = pdf[0].get_image_info()
            assert len(images) == 1
            left, top, right, bottom = images[0]['bbox']
            actual = left, top, right-left, bottom-top
            # 914400 EMU/inch divided by 72 PDF points/inch.
            assert all(abs(n-u/12700)<1 for n,u in zip(actual,geometry)), (key,actual)
            print('PASS Impress rendered image position and size', key)
