import sys,re,hashlib,json
from pathlib import Path
root=Path(sys.argv[1]);assets=root/'assets'
js_files=list(assets.glob('index-*-0212.js'))
css_files=list(assets.glob('index-*-0212.css'))
assert len(js_files)==len(css_files)==1,'Expected precisely one AlpineOffice 0.2.12 app bundle and stylesheet'
js,css=js_files[0],css_files[0]
sw=root/'sw.js';html=root/'index.html';version=root/'version.json'
assert json.loads(version.read_text())['version']=='0.2.12','Release must build on version 0.2.12'
code=js.read_text()
old='yn=`0.2.12`';new='yn=`0.2.13`'
assert code.count(old)==1,'Existing bundle version marker unexpectedly changed'
code=code.replace(old,new)
notes=[
 'AlpineOffice Web 0.2.13: Wartungsupdate für die browserbasierte Office-Suite.',
 'Alle sechs Module bleiben wie bisher verfügbar. Keine Windows-Installation erforderlich.',
 'Der Offline-App-Cache wird für diese Version erneuert; vorhandene lokale Dokumente bleiben beim Versionswechsel erhalten.',
 'Die experimentelle LibreOffice-Writer-Technologie und die neuen Calc-/Slides-Labore gehören nicht zu diesem stabilen Update.'
]
anchor=code.index('function alpUpdatesPage()')
start=code.index(' const notes=[',anchor)
end=code.index('];',start)+1
code=code[:start]+' const notes='+json.dumps(notes,ensure_ascii=False)+code[end:]
js.write_text(code)
renames={js.name:js.name.replace('-0212.','-0213.'),css.name:css.name.replace('-0212.','-0213.')}
for p in list(assets.glob('*.js'))+list(assets.glob('*.css'))+[sw,html]:
 text=p.read_text()
 updated=text
 for before,after in renames.items():updated=updated.replace(before,after)
 if updated!=text:p.write_text(updated)
for p in [js,css]:p.rename(p.with_name(renames[p.name]))
version.write_text(json.dumps({'version':'0.2.13','date':'2026-12-30','notes':notes},ensure_ascii=False))
worker=sw.read_text()
assert worker.count("releaseVersion = '0.2.12'")==1,'Worker version unexpectedly changed'
worker=worker.replace("releaseVersion = '0.2.12'","releaseVersion = '0.2.13'")
pdf=assets/'alpinepdf-0212.js'
assert pdf.is_file(),'Existing PDF engine missing'
newcache='pages-0213-'+hashlib.sha256((code+pdf.read_text()).encode()).hexdigest()[:10]
pattern=r"(const cacheName = prefix \\+ ')[^']+(')"
matches=list(re.finditer(pattern,worker))
assert len(matches)==1,'Cannot safely update offline cache identifier'
worker=re.sub(pattern,lambda m:m.group(1)+newcache+m.group(2),worker,count=1)
sw.write_text(worker)
assert renames[js.name] in html.read_text() or list(assets.glob('index-*-0213.js')),'App entrypoint missing'
print('AlpineOffice Web 0.2.13 maintenance candidate: version, offline cache, app assets, release notes')
