import sys,re,hashlib,json,shutil
from pathlib import Path
root,src=map(Path,sys.argv[1:3]);assets=root/'assets'
js=next(assets.glob('index-*-0210.js'));css=next(assets.glob('index-*-0210.css'));sw=root/'sw.js';html=root/'index.html'
s=js.read_text()
assert s.count('yn=`0.2.10`')==1
s=s.replace('yn=`0.2.10`','yn=`0.2.11`').replace('./alpinepdf-0209.js','./alpinepdf-0211.js')
# Preserve existing image menus and formatting handlers, extend selection and gestures.
start=s.index('const alpImageBox=e(');end=s.index('function alpSelectImage',start)
oldSelect=s[end:s.index('function alpImagePointer',end)]
stop=s.index('i.addEventListener("keydown",ev=>{if(ev.key==="Escape")',end)
s=s[:start]+(src/'writer-image-0211.js').read_text()+'\n'+oldSelect+s[stop:]
notes=['AlpineWriter: Bilder direkt greifen, verschieben und mit acht Ziehpunkten proportional skalieren.','AlpinePDF: Sicherheits- und Barrierefreiheits-Vorprüfung, Drucklayout und Bildexport mit Auflösung.','Lokale PDF-Automatisierung mit Drehung und Bates-Nummerierung.','Native vollständige PDF-Textobjekte suchen und ersetzen; Bild-Wasserzeichen.']
oldnotes=['Eigene Dateiformate und Dateisymbole für alle sechs AlpineOffice-Module.','Bestehende AlpineOffice- und Office-Dateien weiterhin öffnen und exportieren.','Update-Fortschritt anhand tatsächlich zwischengespeicherter Dateien.','Bild direkt in Start und Einfügen in AlpineWriter einfügen.']
for a,b in zip(oldnotes,notes):s=s.replace(a,b)
js.write_text(s)
css.write_text(css.read_text()+'''
@media screen{
.alp-image-selection .alp-image-handle{width:14px;height:14px;border-radius:2px;right:auto;bottom:auto;left:auto;top:auto;transform:translate(-50%,-50%);z-index:2}
.alp-image-selection .alp-handle-nw{left:0;top:0;cursor:nwse-resize}.alp-image-selection .alp-handle-n{left:50%;top:0;cursor:ns-resize}.alp-image-selection .alp-handle-ne{left:100%;top:0;cursor:nesw-resize}.alp-image-selection .alp-handle-w{left:0;top:50%;cursor:ew-resize}.alp-image-selection .alp-handle-e{left:100%;top:50%;cursor:ew-resize}.alp-image-selection .alp-handle-sw{left:0;top:100%;cursor:nesw-resize}.alp-image-selection .alp-handle-s{left:50%;top:100%;cursor:ns-resize}.alp-image-selection .alp-handle-se{left:100%;top:100%;cursor:nwse-resize}.alp-image-selection .alp-image-move{top:-33px;left:calc(50% - 31px)}
.alp-image-undo{position:absolute;top:-33px;left:calc(50% + 1px);width:28px;height:28px;pointer-events:auto;background:white;color:#1976d4;border:1px solid #1976d4;border-radius:4px;padding:0;touch-action:none}.alp-image-undo:disabled{opacity:.5}
.paper[contenteditable=true] img{cursor:move;touch-action:none;-webkit-user-drag:none}
@media(pointer:coarse){.alp-image-selection .alp-image-handle{width:20px;height:20px}}
}
''')
p=assets/'alpinepdf-0209.js';v=p.read_text()
v='import {inspectPdf,makePrintCopy,normalizeRecipe,applyRecipe} from "./pdf-pro-0211.js";\n'+v
assert v.count(' const ribbon={')==1
v=v.replace(' const ribbon={',(src/'pdf-ui-0211.js').read_text()+'\n const ribbon={')
needle=" Hilfe:[group('AlpinePDF'"
assert v.count(needle)==1
v=v.replace(needle," Erweitert:[group('PDF-Text und Layout',tool('Suchen und ersetzen','search',replaceExactTool),tool('Bild-Wasserzeichen','image',imageWatermarkTool),tool('Drucklayout erstellen','print',printLayoutTool),tool('Seiten als Bilder exportieren','image',imageRangeTool)),group('Prüfung',tool('PDF-Sicherheitsprüfung','check',auditTool),tool('Barrierefreiheit prüfen','check',accessibilityTool)),group('Automatisierung',tool('PDF-Automatisierung','pages',automationTool))],\n"+needle)
(assets/'alpinepdf-0211.js').write_text(v)
shutil.copyfile(src/'pdf-pro-0211.js',assets/'pdf-pro-0211.js')
renames={p.name:p.name.replace('-0210.','-0211.') for p in (js,css)}
for p in list(assets.glob('*.js'))+list(assets.glob('*.css'))+[sw,html]:
 data=p.read_text();new=data
 for a,b in renames.items():new=new.replace(a,b)
 if new!=data:p.write_text(new)
for p in (js,css):p.rename(p.with_name(renames[p.name]))
(root/'version.json').write_text(json.dumps({'version':'0.2.11','date':'2026-12-27','notes':notes},ensure_ascii=False))
v=sw.read_text();v=re.sub(r"(const cacheName = prefix \+ ')[^']+(')",lambda m:m[1]+"pages-0211-"+hashlib.sha256((s+(assets/'alpinepdf-0211.js').read_text()+(assets/'pdf-pro-0211.js').read_text()).encode()).hexdigest()[:10]+m[2],v)
assert v.count("releaseVersion = '0.2.10'")==1
v=v.replace("releaseVersion = '0.2.10'","releaseVersion = '0.2.11'")
m=re.search(r'const files = (\[.*?\]);',v);files=sorted(set(json.loads(m[1])+['assets/alpinepdf-0211.js','assets/pdf-pro-0211.js']));v=v[:m.start(1)]+json.dumps(files)+v[m.end(1):];sw.write_text(v)
for f in files:assert (root/f).is_file(),f
print('0.2.11: interactive Writer images and professional PDF tools')
