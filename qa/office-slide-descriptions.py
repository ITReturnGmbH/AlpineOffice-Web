"""Read the picture titles and descriptions that Impress imports from the browser copies."""
import os
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory
from xml.etree import ElementTree
from zipfile import ZipFile

source = Path(__file__).resolve().parents[1] / 'suite-030' / 'results'
expected = {
    'descriptions': ['image.png', None, 'JPEG'],
    'descriptions-undo': ['image.png', None, 'JPEG'],
    'descriptions-copy': ['See & <Ufer>\nWien', 'Berg „Schnee“', 'Wiese'],
    'descriptions-clear': [None, 'Berg „Schnee“', 'Wiese'],
}
with TemporaryDirectory(prefix='slides-alt-') as name:
    target = Path(name)
    subprocess.run(['soffice', '-env:UserInstallation='+(target/'profile').as_uri(),
                    '--headless', '--convert-to', 'odp', '--outdir', target,
                    *(source/(file+'.pptx') for file in expected)], check=True,
                   env=dict(os.environ, XDG_CACHE_HOME=str(target/'cache')), timeout=240)
    for file, (first, second, jpeg) in expected.items():
        with ZipFile(target/(file+'.odp')) as archive:
            xml = ElementTree.fromstring(archive.read('content.xml'))
        frames = [node for node in xml.findall('.//{*}page/{*}frame') if node.find('{*}image') is not None]
        assert [node.findtext('{*}title') for node in frames] == [None, 'Bildtitel', None, None, None, None]
        values = [node.findtext('{*}desc') for node in frames]
        assert values == [first, second, 'image.png', 'image.png', 'image.png', jpeg], (file, values)
        print('PASS Impress imported picture descriptions and separate title', file)
