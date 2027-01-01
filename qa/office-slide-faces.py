"""Verify text and font styles after desktop Impress renders both PPTX exports."""
import os
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory
from xml.etree import ElementTree

source = Path(__file__).resolve().parents[1] / 'suite-030' / 'results'
with TemporaryDirectory(prefix='slides-faces-') as name:
    target = Path(name)
    stems = ['faces', 'faces-edited']
    subprocess.run(['soffice', '-env:UserInstallation='+(target/'profile').as_uri(),
                    '--headless', '--convert-to', 'pdf', '--outdir', target,
                    *(source/(stem+'.pptx') for stem in stems)],
                   check=True, timeout=300, env=dict(os.environ, XDG_CACHE_HOME=str(target/'cache')))
    for stem in stems:
        pdf = target/(stem+'.pdf')
        xml = ElementTree.fromstring(subprocess.check_output(['pdftohtml', '-xml', '-stdout', '-i', pdf]))
        labels = {''.join(node.itertext()).strip(): node for node in xml.findall('.//text')}
        for style in ('Regular', 'Bold', 'Italic', 'BoldItalic'):
            text = 'Grüße '+style
            assert text in labels, labels.keys()
            node = labels[text]
            assert (node.find('.//b') is not None) == ('Bold' in style), ElementTree.tostring(node)
            assert (node.find('.//i') is not None) == ('Italic' in style), ElementTree.tostring(node)
        assert ('Nachtrag' in labels) == (stem == 'faces-edited')
        print('PASS Impress rendered all four font styles', stem)
