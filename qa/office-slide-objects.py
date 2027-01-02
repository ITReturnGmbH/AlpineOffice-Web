"""Compare hidden shape visibility before and after the browser round trip."""
from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import ZipFile
import os
import subprocess

import fitz


root = Path(__file__).resolve().parents[1] / 'suite-030' / 'results'
with TemporaryDirectory(prefix='slides-hidden-') as name:
    out = Path(name)
    source = root / 'object-visibility.pptx'
    edited = root / 'object-visibility-copy.pptx'
    files = [source, edited]
    for flag in ['1', 'true', '0', 'false', ' 1 ', ' true ', 'yes']:
        variant = out / ('source-' + flag.replace(' ', '_') + '.pptx')
        with ZipFile(source) as original, ZipFile(variant, 'w') as target:
            for info in original.infolist():
                data = original.read(info)
                if info.filename == 'ppt/slides/slide1.xml':
                    assert data.count(b'hidden=" true "') == 1
                    data = data.replace(b'hidden=" true "', ('hidden="' + flag + '"').encode())
                target.writestr(info, data)
        files.append(variant)
    subprocess.run(['soffice', '-env:UserInstallation=' + (out/'profile').as_uri(),
                    '--headless', '--convert-to', 'pdf', '--outdir', out, *files],
                   check=True, timeout=180, env=dict(os.environ, XDG_CACHE_HOME=str(out/'cache')))
    visible = {}
    for file in files:
        with fitz.open(out / (file.stem + '.pdf')) as pdf:
            assert len(pdf) == 1
            text = pdf[0].get_text().splitlines()
            assert ('Ausblick' if file == edited else 'Freigabe') in text
            assert 'Gruppe intern' not in text and 'Notiz intern' not in text
            picture, = pdf[0].get_image_info()
            assert abs(picture['bbox'][0] - 216) < 1
            visible[file.stem] = 'Entwurf intern' in text
    assert visible[source.stem] == visible[edited.stem] == visible['source-_true_']
    assert not visible['source-1'] and not visible['source-true']
    assert visible['source-0'] and visible['source-false']
    print('PASS unchanged visibility after editing. Text visible in PDF by hidden attribute', visible)
    if visible[edited.stem]:
        print('WARNING LibreOffice printed a hidden object with whitespace around true')
