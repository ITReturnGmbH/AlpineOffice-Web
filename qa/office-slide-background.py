"""Render edited PPTX backgrounds in desktop Impress and sample the PDF margins."""
from io import BytesIO
import os
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory
from PIL import Image

source = Path(__file__).resolve().parents[1] / 'suite-030' / 'results'
expected = {'reset': 'AB3490', 'edited': 'CCE6D5', 'layout': 'FFFFFF', 'reordered': 'FCE6C8'}
with TemporaryDirectory(prefix='slides-background-') as name:
    target = Path(name)
    subprocess.run(['soffice', '-env:UserInstallation='+(target/'profile').as_uri(),
                    '--headless', '--convert-to', 'pdf', '--outdir', target,
                    *(source/('colors-'+key+'.pptx') for key in expected)], check=True,
                   env=dict(os.environ, XDG_CACHE_HOME=str(target/'cache')), timeout=240)
    gradient = None
    for key, color in expected.items():
        pdf = target/('colors-'+key+'.pdf')
        def margins(page):
            data = subprocess.check_output(['pdftoppm', '-f', str(page), '-singlefile',
                                            '-scale-to', '320', '-png', pdf])
            image = Image.open(BytesIO(data)).convert('RGB')
            return [bytes(image.getpixel(point)).hex().upper() for point in
                    [(5, 5), (image.width-6, image.height-6)]]
        page = 2 if key == 'reordered' else 1
        actual = margins(page)
        assert actual == [color, color], (key, actual)
        other = margins(3-page)
        if gradient is None:
            gradient = other
            assert gradient[0] != gradient[1], gradient
        assert other == gradient, (key, other)
        print('PASS Impress background', key, actual, 'gradient', other)
