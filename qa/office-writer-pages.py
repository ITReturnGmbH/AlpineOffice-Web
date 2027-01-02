"""Render browser exports with an independent Writer engine and inspect page counters."""
import os
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory
from xml.etree import ElementTree

source = Path(__file__).resolve().parents[1] / 'suite-030/results'
with TemporaryDirectory(prefix='writer-pages-') as name:
    folder = Path(name)
    paths = [source/f'number-{side}{suffix}' for side in ('left','center','right')
             for suffix in ('.odt','-again.docx')]
    paths.extend(source/f'header-{kind}{suffix}' for kind in ('solo','inline','separate')
                 for suffix in ('.odt','-again.docx'))
    paths.extend([source/'writer-output.odt',source/'writer-via-odt.docx'])
    subprocess.run(['soffice', '-env:UserInstallation='+(folder/'profile').as_uri(),
                    '--headless', '--convert-to', 'pdf', '--outdir', folder, *paths],
                   check=True, timeout=240, env=dict(os.environ, XDG_CACHE_HOME=str(folder/'cache')))
    breaks={}
    for path in paths:
        side = path.stem.split('-')[1]
        xml = subprocess.check_output(['pdftotext','-bbox',folder/(path.stem+'.pdf'),'-'])
        pages = ElementTree.fromstring(xml).findall('.//{*}page')
        if path.name.startswith('writer-'):
            page,=pages
            words=page.findall('.//{*}word')
            assert words[0].text=='Kopfzeile' and abs(float(words[0].get('yMin')))<1
            assert words[2].text=='Grüße' and abs(float(words[2].get('yMin'))-72)<1
            assert words[-2].text=='Fußzeile' and abs(float(page.get('height'))-float(words[-2].get('yMax'))-40.75)<1
            print('PASS', path.name, 'header, body and footer edges in points',0,72,40.75)
            continue
        assert len(pages)==3
        endings=[]
        body=[]
        for i,page in enumerate(pages,1):
            words=page.findall('.//{*}word')
            if path.name.startswith('header-'):
                top=sorted((w for w in words if float(w.get('yMin'))<50),key=lambda w:float(w.get('xMin')))
                expected=[] if side=='solo' else ['Bericht','PAGE','12']
                assert [w.text for w in top]==expected+[str(i)],path
                number=top[-1]
                assert abs(float(number.get('yMin'))-36)<1
                x=float(number.get('xMin'))/float(page.get('width'))
                if side=='inline':
                    assert 0<float(number.get('xMin'))-float(top[-2].get('xMax'))<6
                else:
                    assert (.47<x<.53 if side=='solo' else x>.75),path
                body.extend(w.text for w in words if w not in top)
            else:
                number=words[-1]
                assert number.text==str(i) and abs(float(page.get('height'))-float(number.get('yMax'))-36)<1, path
                x=(float(number.get('xMin'))+float(number.get('xMax')))/(2*float(page.get('width')))
                assert {'left':x<.25,'center':.47<x<.53,'right':x>.75}[side], (path,x)
                if side!='center':
                    assert ' '.join(n.text for n in words[-4:-1])=='Archiv PAGE 12'
                body.extend(word.text for word in words[:(-1 if side=='center' else -4)])
            endings.append(body[-1])
        assert breaks.setdefault(side,endings)==endings,(path,breaks,endings)
        assert ' '.join(body)==' '.join('Absatz Nummer '+str(i) for i in range(1,76)),path
        print('PASS', path.name, len(pages), 'dynamic page numbers, last paragraph per page',endings)
