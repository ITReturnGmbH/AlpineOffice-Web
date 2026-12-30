import sys,re,hashlib,json,shutil,struct
from pathlib import Path
root,src=map(Path,sys.argv[1:3]);assets=root/'assets'
js=next(assets.glob('index-*-0211.js'));css=next(assets.glob('index-*-0211.css'));sw=root/'sw.js';html=root/'index.html';s=js.read_text()
def replace(a,b):
 global s
 assert s.count(a)==1,(a[:120],s.count(a))
 s=s.replace(a,b)
replace('yn=`0.2.11`','yn=`0.2.12`')
replace('./alpinepdf-0211.js','./alpinepdf-0212.js')
# Confirm completion directly with the worker controlling this tab (not stale registration state).
replace('const sw=navigator.serviceWorker;let timer,interval,listener;', 'const sw=navigator.serviceWorker;let timer,interval,listener,controllerListener;')
replace('const query=()=>{for(const worker of [registration.installing,registration.waiting,registration.active])worker?.postMessage({type:"ALP_UPDATE_STATUS"})};', '''const query=async()=>{try{const current=await sw.getRegistration();for(const worker of [current?.installing,current?.waiting,current?.active])worker?.postMessage({type:"ALP_UPDATE_STATUS"});const controller=sw.controller;if(controller){const channel=new MessageChannel(),timeout=setTimeout(()=>channel.port1.close(),5000);channel.port1.onmessage=event=>{clearTimeout(timeout);channel.port1.close();const d=event.data;if(d?.type==="ALP_UPDATE_PROGRESS"&&d.version===targetVersion&&d.phase==="ready"&&d.total>0&&d.completed===d.total)resolve()};controller.postMessage({type:"ALP_UPDATE_STATUS"},[channel.port2])}}catch{}};controllerListener=query;sw.addEventListener("controllerchange",controllerListener);''')
replace('if(data.phase==="ready"&&data.completed===data.total&&ev.source===registration.active&&registration.active?.state==="activated")resolve();','if(data.phase==="ready"&&data.completed===data.total)query();')
# avoid a query storm from status messages: only query on interval/controllerchange, not on every ready message
replace('if(data.phase==="ready"&&data.completed===data.total)query();','')
# After skipWaiting/clients.claim the new registration.active worker can differ from
# navigator.serviceWorker.controller until the next navigation. Ask the activated
# worker directly over MessageChannel before reloading the application.
replace('const controller=sw.controller;if(controller){','const controller=current?.active;if(controller?.state==="activated"){')
replace('if(listener)sw?.removeEventListener("message",listener)','if(listener)sw?.removeEventListener("message",listener);if(controllerListener)sw?.removeEventListener("controllerchange",controllerListener)')
# Use a unique navigation after completed activation, avoiding stale HTTP/module navigation cache.
replace('status.textContent="Update vollständig. AlpineOffice wird neu geladen …";location.reload();','status.textContent="Update vollständig. AlpineOffice wird neu geladen …";const nextUrl=new URL(location.href);nextUrl.searchParams.set("alp-update",targetVersion);location.replace(nextUrl.href);')
# Native launch: only main-process-selected files, always route through existing checked importer.
replace('Bn(),yr();if("launchQueue" in window)', '''Bn(),yr();if(window.alpineDesktop){let alpDesktopChain=Promise.resolve();const receive=()=>{alpDesktopChain=alpDesktopChain.then(async()=>{for(const entry of await window.alpineDesktop.takeFiles()){try{if(entry.error)throw Error(entry.name+": "+entry.error);await Xn(new File([entry.data],entry.name,{type:"application/octet-stream"}))}catch(err){Z(err.message||"Datei konnte nicht geöffnet werden.")}}}).catch(err=>Z(err.message))};window.alpineDesktop.onFiles(receive);receive()}if("launchQueue" in window)''')
replace('if(move){image.style.left=css(offset(d.left+dx));image.style.top=css(offset(d.top+dy))}', 'if(move){const [sx,sy]=alpSnapImage(image,d,dx,dy,ev.altKey);image.style.left=css(offset(d.left+sx));image.style.top=css(offset(d.top+sy))}')
replace('alpImageActive=null;if(cancel)alpImageRestore(d.before);','alpImageActive=null;alpGuideX.hidden=alpGuideY.hidden=true;if(cancel)alpImageRestore(d.before);')
replace('function alpSelectImage(){',(src/'writer-polish-0212.inc').read_text()+'\nfunction alpSelectImage(){')
notes=['Windows: eigener x64-Installer mit sechs Dateitypen und Dateisymbolen sowie direktem Dokumentimport.','AlpinePDF: Dokumente nebeneinander vergleichen, mehrere PDFs durchsuchen, Reparaturkopie und Kompressionsvorschau.','PDF: tabellenartige Textzellen und Hinweise auf mögliche vertrauliche Inhalte.','Writer: Hilfslinien mit Einrasten, Alternativtexte und Bildbeschriftungen.']
start=s.index(' const notes=[',s.index('function alpUpdatesPage()'));end=s.index('];',start)+1
s=s[:start]+' const notes='+json.dumps(notes,ensure_ascii=False)+s[end:]
replace('e("h2",{},"AlpineOffice aktualisieren")','e("h2",{},"AlpineOffice aktualisieren"),e("p",{},e("a",{href:"./downloads/AlpineOffice-Setup-0.2.12.exe",download:"AlpineOffice-Setup-0.2.12.exe"},"Windows-Installer herunterladen"))')
# The packaged desktop browser does not use a remote service-worker update to replace executable.
replace('function alpUpdatesPage(){','''function alpUpdatesPage(){if(window.alpineDesktop)return e("div",{class:"subpage"},e("h1",{},"Updates"),e("section",{class:"panel settings"},e("h2",{},"AlpineOffice Desktop"),e("p",{},"Installierte Version: "+yn+" (Vorschau)"),e("p",{},"Desktop-Updates werden über den Windows-Installer installiert. Deine lokalen Dokumente bleiben beim Aktualisieren erhalten."),e("a",{href:"https://mariostelzhamer7-code.github.io/AlpineOffice-Web/",target:"_blank",rel:"noopener"},"Aktuelle Version und Windows-Download öffnen")));''')
replace('e(`h2`,{},h(`Was ist AlpineOffice?`))','e(`h2`,{},h(`Was ist AlpineOffice?`)),e("p",{},e("a",{href:window.alpineDesktop?"https://mariostelzhamer7-code.github.io/AlpineOffice-Web/":"./downloads/AlpineOffice-Setup-0.2.12.exe",target:"_blank",rel:"noopener"},"AlpineOffice für Windows (x64) herunterladen")," – Vorschau, separate Installation. Die Web-App bleibt verfügbar.")')
replace('`serviceWorker`in navigator&&navigator.serviceWorker.register','!window.alpineDesktop&&`serviceWorker`in navigator&&navigator.serviceWorker.register')
js.write_text(s)
css.write_text(css.read_text()+'''
@media screen{
.alp-image-selection .alp-image-details{position:absolute;top:calc(100% + 12px);left:calc(50% - 14px);right:auto;bottom:auto;z-index:4;width:28px;min-width:28px;height:28px;min-height:28px;max-height:28px;pointer-events:auto;background:white;color:#1976d4;border:1px solid #1976d4;border-radius:4px;padding:0;touch-action:none}
.alp-image-guide-x,.alp-image-guide-y{position:absolute;z-index:9;pointer-events:none;background:#168ae0;opacity:.85}
.alp-image-guide-x{top:0;bottom:0;width:1px}.alp-image-guide-y{left:0;right:0;height:1px}
.alp-image-guide-x[hidden],.alp-image-guide-y[hidden]{display:none}
.alp-pro-controls{display:flex;flex-wrap:wrap;gap:.45rem;align-items:center}.alp-pro-controls input{width:7rem}
.alp-pro-compare{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:1rem}
.alp-pro-compare section{min-width:0}.alp-pro-compare strong{display:block;overflow-wrap:anywhere}
.alp-pro-compare canvas,.alp-pro-preview{background:white;display:block;width:100%;height:auto;max-height:65vh;object-fit:contain}
.alp-pro-table{max-height:50vh;overflow:auto;display:grid;gap:.4rem}.alp-pro-table-row{display:flex;gap:.4rem}.alp-pro-table-row input{min-width:6rem;width:100%}
@media(max-width:600px){.alp-pro-compare{grid-template-columns:1fr}}
}
''')
p=assets/'alpinepdf-0211.js';v=p.read_text();v=v.replace(' const ribbon={',(src/'pdf-pro-0212.inc').read_text()+'\n const ribbon={')
needle=" Erweitert:[group('PDF-Text und Layout'"
assert v.count(needle)==1
v=v.replace(needle," Erweitert:[group('Vergleich und Prüfung',tool('Nebeneinander vergleichen','pages',compareSideTool),act('Mehrere PDFs durchsuchen','search',multiSearchTool),act('Reparaturkopie','save',repairTool),tool('Kompressionsvorschau','image',compressionPreviewTool),tool('Vertrauliche Inhalte erkennen','check',sensitiveTool),tool('Textzellen bearbeiten','form',tableCellsTool)),group('PDF-Text und Layout'")
(assets/'alpinepdf-0212.js').write_text(v)
renames={p.name:p.name.replace('-0211.','-0212.') for p in (js,css)}
for p in list(assets.glob('*.js'))+list(assets.glob('*.css'))+[sw,html]:
 data=p.read_text();new=data
 for a,b in renames.items():new=new.replace(a,b)
 if new!=data:p.write_text(new)
for p in (js,css):p.rename(p.with_name(renames[p.name]))
(root/'version.json').write_text(json.dumps({'version':'0.2.12','date':'2026-12-27','notes':notes},ensure_ascii=False))
v=sw.read_text();v=re.sub(r"(const cacheName = prefix \+ ')[^']+(')",lambda m:m[1]+"pages-0212-"+hashlib.sha256((s+(assets/'alpinepdf-0212.js').read_text()).encode()).hexdigest()[:10]+m[2],v)
assert v.count("releaseVersion = '0.2.11'")==1
v=v.replace("releaseVersion = '0.2.11'","releaseVersion = '0.2.12'")
oldstatus="event.source?.postMessage({...progress,completed,phase:completed===files.length?'ready':'downloading'});"
assert v.count(oldstatus)==1
v=v.replace(oldstatus,"const reply={...progress,completed,phase:completed===files.length?'ready':'downloading'};if(event.ports?.[0])event.ports[0].postMessage(reply);else event.source?.postMessage(reply);")
m=re.search(r'const files = (\[.*?\]);',v);files=sorted(set(json.loads(m[1])+['assets/alpinepdf-0212.js']));v=v[:m.start(1)]+json.dumps(files)+v[m.end(1):];sw.write_text(v)
for f in files:assert (root/f).is_file(),f
print('0.2.12: Windows launch bridge, Writer guides and additional PDF workflows')
