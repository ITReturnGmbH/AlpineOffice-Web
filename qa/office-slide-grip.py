"""Check the image resized in qa/slide-match-size.mjs in OOXML and Impress."""
import os
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory
from xml.etree import ElementTree as ET
from zipfile import ZipFile

import pymupdf

root = Path(__file__).resolve().parents[1] / 'suite-030' / 'results'


def check(edited, keyboard):
    with ZipFile(root / 'align-input.pptx') as source, ZipFile(edited) as saved:
        assert set(source.namelist()) == set(saved.namelist())
        part = 'ppt/slides/slide1.xml'
        for name in source.namelist():
            if name != part:
                assert source.read(name) == saved.read(name), name
        before, after = (ET.fromstring(z.read(part)) for z in (source, saved))
        path = './/{*}spTree/{*}pic/{*}spPr/{*}xfrm/{*}ext'
        original, resized = before.find(path), after.find(path)
        w, h = (int(resized.get(key)) for key in ('cx', 'cy'))
        assert original.attrib == {'cx': '1143000', 'cy': '825500'}
        if keyboard:
            assert (w, h) == (1200150, 866775)
        else:
            assert w > 1143000 * 1.5
        assert abs(h - w * 825500 / 1143000) < 1
        original.attrib.update(cx=str(w), cy=str(h))
        assert ET.tostring(before) == ET.tostring(after)

    with TemporaryDirectory(prefix='slides-grip-') as name:
        target = Path(name)
        subprocess.run(['soffice', '-env:UserInstallation='+(target/'profile').as_uri(),
                        '--headless', '--convert-to', 'pdf', '--outdir', target, edited],
                       check=True, timeout=240, env=dict(os.environ, XDG_CACHE_HOME=str(target/'cache')))
        with pymupdf.open(target / edited.with_suffix('.pdf').name) as pdf:
            assert len(pdf) == 2 and 'Bergsee' in pdf[0].get_text()
            image, = pdf[0].get_image_info()
            x, y, right, bottom = image['bbox']
            actual = (x, y, right-x, bottom-y)
            expected = (72, 144, w/12700, h/12700)
            assert all(abs(n-u) < 1 for n, u in zip(actual, expected)), (actual, expected)
            print('PASS Impress picture anchor and resized dimensions in points', actual)


check(root / 'size-keys-image.pptx', True)
check(root / 'size-grip-image.pptx', False)
