import sys,re,json
from pathlib import Path
root=Path(sys.argv[1]);assets=root/'assets'
html=(root/'index.html').read_text();sw=(root/'sw.js').read_text();version=json.loads((root/'version.json').read_text())
scripts=list(assets.glob('index-*-0213.js'));styles=list(assets.glob('index-*-0213.css'))
assert len(scripts)==len(styles)==1,'Wrong versioned entrypoints'
js=scripts[0].read_text()
assert js.count('yn=`0.2.13`')==1
assert version['version']=='0.2.13' and len(version['notes'])>=3
assert '0.3.0' not in version['version']
assert scripts[0].name in html and styles[0].name in html
assert scripts[0].name in sw and styles[0].name in sw
assert "releaseVersion = '0.2.13'" in sw and 'pages-0213-' in sw
assert 'pages-0212-' not in sw
assert 'index-*-0212.' not in html
files=re.search(r'const files = (\\[.*?\\]);',sw)
assert files is not None,'Service worker precache manifest not found'
precache=json.loads(files[1])
for path in precache:
 assert (root/path).is_file(),path
assert 'assets/alpinepdf-0212.js' in precache
manifest=json.loads((root/'manifest.webmanifest').read_text())
assert len(manifest['file_handlers'])>=6,'Six-module native file handlers missing'
assert all(x in js for x in ['AlpineWriter','AlpineCalc','AlpineSlides','AlpinePDF','AlpineNotes','AlpineDraw'])
assert all('Installer' not in note for note in version['notes'])
print('0.2.13 STATIC RELEASE QA PASS: six modules, version, PWA worker, hashed entrypoints, offline precache and no installer')
