"""Build only a private web preview from a verified 0.2.13 dist."""
import base64
import hashlib
import ocr_check
import json
from pathlib import Path
import shutil
import sys
import subprocess

here = Path(__file__).resolve().parent
src = Path(sys.argv[1]).resolve()
out = here / 'dist'
version = '0.3.0-alpha.1'
assert src != out and json.loads((src/'version.json').read_text())['version']=='0.2.13'
entry, = (src/'assets').glob('index-*-0213.js')
code = entry.read_text()

def patch(anchor, replacement):
    global code
    if code.count(anchor) != 1:
        raise ValueError(f'Unexpected baseline at {anchor}')
    code = code.replace(anchor, replacement)

patch('yn=`0.2.13`',f'yn=`{version}`')
# Load heavy editor code only when its module is opened. The service worker
# still installs the same files for offline use. Never replace a newer view.
patch('import {renderAlpinePDF} from "./alpinepdf-0212.js";', 'let renderAlpinePDF;')
patch('import {hyphenateDe,hyphenateEn} from "./hyphenation-0164.js";', '''
let hyphenateDe,hyphenateEn,patternRequest030;
function loadPatterns030(){
 return patternRequest030??=import("./hyphenation-0164.js").then(module=>{
  ({hyphenateDe,hyphenateEn}=module);
 },()=>{hyphenateDe=hyphenateEn=null;});
}''')
# Keep provisional input in the editable DOM. Chromium sends its last
# composing input before compositionend, without a final normal input.
patch('spellcheck:`true`,oninput:()=>{if(u)for(let e of i.querySelectorAll',
      '''spellcheck:`true`,
 oncompositionstart:()=>{
  i.dataset.writerComposing="true";
  Hn(saveStatus030(En.get(r.doc.id),h),r.doc.id);
 },
 oncompositionend:()=>{
  delete i.dataset.writerComposing;
  if(!i.isConnected)return;
  if(G(i.innerHTML)!==r.doc.data.html)i.dispatchEvent(new Event("input",{bubbles:true}));
  else Hn(saveStatus030(En.get(r.doc.id),h),r.doc.id);
  alpScheduleFlow();
 },
 oninput:event=>{
  if(event.isComposing||i.dataset.writerComposing)return;
  if(u)for(let e of i.querySelectorAll''')
patch('alpButton("Wiederherstellung","↶",()=>alpRecoveryDialog())',
      'alpButton("Sicherungsstand","◷",()=>i.dataset.writerComposing?r.notice("Bitte zuerst die Zeicheneingabe abschließen."):alpQueueRecovery(r.doc,true)),alpButton("Wiederherstellung","↶",()=>alpRecoveryDialog())')
# A bare first line can be a text node directly inside the paper. Do
# not treat the outer editor wrapper as its paragraph during selection.
patch('const protectedBlock=node=>{if(!range)return false;const block=node.closest(',
      'const protectedBlock=node=>{if(!range)return false;const block=node.parentElement?.closest(')
patch('range.intersectsNode(block&&block!==paper?block:node)',
      'range.intersectsNode(block&&block!==paper&&paper.contains(block)?block:node)')
patch('&&!protectedBlock(el))nodes.push(node)', '&&!protectedBlock(node))nodes.push(node)')
# Never replace a live editing surface when a delayed import resolves.
# Schedule the regular layout pass, which protects the active text block.
patch('function alpRunFlow(){alpFlowStarted=0;', '''let waitingPatterns030=false;
function alpRunFlow(){
 if(i.dataset.writerComposing)return;
 if(M.alpHyphenation===true&&hyphenateDe===undefined&&!waitingPatterns030){
  waitingPatterns030=true;
  loadPatterns030().then(()=>{
   if(!i.isConnected||!M.alpHyphenation)return;
   if(!hyphenateDe)r.notice("Lokale Trennmuster fehlen. Writer nutzt die Silbentrennung des Browsers.");
   alpScheduleFlow();
  });
 }
 alpFlowStarted=0;''')
patch('Automatische Silbentrennung aktiv. Deutsch und Englisch verwenden ein lokales Trennmuster.',
      'Automatische Silbentrennung aktiv. Verfügbare deutsche und englische Trennmuster werden lokal angewendet.')
patch('function gr(n){', '''function gr(n){
 if(n.kind==="pdf"&&!renderAlpinePDF){
  const panel=e("section",{class:"subpage",role:"status","aria-live":"polite"},"AlpinePDF wird geladen …");
  const current=()=>panel.isConnected&&Y===n.id&&q.get(Y)===n;
  import("./alpinepdf-0212.js").then(module=>{
   renderAlpinePDF=module.renderAlpinePDF;
   if(current())yr();
  },()=>{
   if(current())panel.textContent="AlpinePDF konnte nicht geladen werden. Bitte offene Änderungen speichern, die Verbindung prüfen und die Seite neu laden.";
  });
  return panel;
 }
''')
# Keep the PWA launch queue and service worker. Drop only the two known
# desktop bridge fragments from the archived input, never from main.
for start, stop, digest in [
    ('if(window.alpineDesktop)return',' const notes=', '60ced18b35d1dbb9140967e81b48b6fb344cc1ef4c88c73cd113cb48fe70de1f'),
    ('if(window.alpineDesktop){','if("launchQueue"', 'e44c7f9014d28861ff066b072a3a54f6a9b7e94fce512bd10847929ad17a8248'),
]:
    index = code.index(start)
    fragment = code[index:code.index(stop,index)]
    if hashlib.sha256(fragment.encode()).hexdigest() != digest:
        raise ValueError('Review desktop-only baseline branch')
    patch(fragment,'')
patch('!window.alpineDesktop&&`serviceWorker`in navigator','`serviceWorker`in navigator')
if 'alpineDesktop' in code or 'Windows-Installer' in code:
    raise ValueError('Unexpected desktop bridge in web preview')
patch('https://github.com/mariostelzhamer7-code/AlpineOffice-Web','https://github.com/ITReturnGmbH/AlpineOffice-Web')
patch('h(`DOCX unterstützt grundlegende Dokumente. PPTX, OCR und digitale Signaturen sind geplant.`)',
      '`AlpineWriter · DOCX / ODT · AlpineCalc · XLSX / ODS · AlpineSlides · PPTX · AlpinePDF · OCR / `+h(`Digitale Signaturen`)')
# Alpha versions are deliberately not comparable to the stable channel.
# Keep the stable update path available when a release build is authorized.
patch('const release=await response.json();', '''const release=await response.json();
  if(yn.includes("-")){
   if(typeof release?.version!=="string"||!/^\\d+\\.\\d+\\.\\d+(?:-alpha\\.\\d+)?$/.test(release.version))throw Error("Ungültige Versionsinformation");
   latest.textContent="Serverversion: "+release.version;
   status.textContent=release.version===yn?"Die Versionsnummer entspricht dieser Entwicklungsversion.":"Andere Serverversion. Kein automatischer Wechsel aus der Entwicklungsversion.";
   return;
  }''')
patch('d=a.render({doc:n,','d=enhance030(a,{doc:n,')
patch('f=[t(h(`Speichern`),$(()=>or(n)))','f=[t(h(`Speichern`),$(()=>or(n))),...recovery030(n,alpQueueRecovery,alpRecoveryDialog,Z)')
# Keep the separate lab out of the positional list of file exports.
close_action = 'action(closeButton,"×","Dokument schließen")'
patch(close_action, close_action + """,action(t("LibreOffice-Labor öffnen",()=>{
 if(!window.crossOriginIsolated&&!navigator.serviceWorker?.controller)
  return Z("Das Labor benötigt die abgeschlossene Offline-Einrichtung oder COOP/COEP-Serverheader.");
 window.open("./writer/index.html","_blank","noopener");
}),"↗","In neuem Tab öffnen. Das aktuelle Dokument bleibt hier.")""")
# Keep Office imports separate from native projects, including rescue copies.
patch(r'''function Xn(t){if(t.size>(/\.pdf$/i.test(t.name)?60*1024*1024:/\.(?:apdf|alpine)$/i.test(t.name)?85*1024*1024:26214400))throw Error(/\.pdf$/i.test(t.name)?"PDF überschreitet 60 MiB.":h(`Diese Vorabversion importiert Einzeldateien bis 25 MB.`));''',
      'function Xn(t){checkImportSize030(t,alpNativeTypeByName(t.name));')
patch('function ir(e,t=tr(e.title,e.kind))', '''function rescueProject030(doc){
 const data=new Blob([er(doc)]);
 if(data.size>projectLimit030&&!confirm("Die Projektkopie ist größer als 85 MiB und lässt sich in dieser Version nicht öffnen. Tab geöffnet lassen und Speicherplatz freigeben. Kopie trotzdem herunterladen?"))return;
 n(tr("Notkopie – "+doc.title,doc.kind),data,alpNativeTypes[doc.kind].mime);
}
function ir(e,t=tr(e.title,e.kind))''')
# Validate before choosing a destination or opening a previously linked file.
patch('async function nr(e,t){let n=await t.createWritable();try{await n.write(er(e)),await n.close()}catch(e){throw await n.abort().catch(()=>{}),e}}',
      '''async function linkProject030(doc,handle,revision){
 const link={fileDocumentId:doc.id,handle,revision};
 Dn.set(doc.id,link);
 try{await S(J,"settings","readwrite",store=>store.put(link,"document-file:"+doc.id));return true}
 catch{return false}
}
async function nr(doc,handle,data=projectSnapshot030(er(doc))){
 const previous=Dn.get(doc.id);
 const same=previous&&(previous.handle===handle||await handle.isSameEntry(previous.handle));
 const revision=await writeProject030(handle,alpNativeTypes[doc.kind].ext,data,same?previous.revision:undefined);
 if(await linkProject030(doc,handle,revision))rr(handle.name);
 else Z("Datei gespeichert. Die Verknüpfung ist nur für diese Sitzung bestätigt.");
}''')
patch('function ir(e,t=tr(e.title,e.kind)){n(t,er(e),alpNativeTypes[e.kind]?.mime||"application/x-alpineoffice")}',
      'function ir(e,t=tr(e.title,e.kind),data){n(t,data??projectSnapshot030(er(e)),alpNativeTypes[e.kind]?.mime||"application/x-alpineoffice")}')
patch('try{let t;if(a)try{t=await window.showSaveFilePicker(',
      'try{const snapshot=projectSnapshot030(er(n));let t;if(a)try{t=await window.showSaveFilePicker(')
patch('if(!t){ir(n,e),s.isConnected','if(!t){ir(n,e,snapshot),s.isConnected')
patch('await nr(n,t),Dn.set(n.id,t),s.isConnected&&K.close(),rr(t.name);try{await S(J,`settings`,`readwrite`,e=>e.put({fileDocumentId:n.id,handle:t},`document-file:`+n.id))}catch{Z(h(`Datei gespeichert. Der Browser merkt sich den Speicherort nur bis zum Schließen der App.`))}',
      'await nr(n,t,snapshot),s.isConnected&&K.close()')
patch('Dn.get(n.id)?.name','Dn.get(n.id)?.handle.name')
patch('let t=Dn.get(e.id);if(!t){ar(e);return}', 'let t=Dn.get(e.id)?.handle;if(!t){ar(e);return}')
patch('(await nr(e,t),rr(t.name))','(await nr(e,t))')
# Legacy settings have no comparison point. Require a deliberate target choice.
patch('Dn.set(t.fileDocumentId,t.handle)','typeof t.revision==="string"&&Dn.set(t.fileDocumentId,t)')
patch('const opened=await Xn(await handle.getFile());','const source=await handle.getFile(),opened=await Xn(source);')
patch('Dn.set(opened.id,handle);try{await S(J,"settings","readwrite",s=>s.put({fileDocumentId:opened.id,handle},"document-file:"+opened.id))}catch{}',
      'await linkProject030(opened,handle,await fileRevision030(source));')
patch('onclick:()=>ir(v.doc,tr(v.doc.title+"-Sicherung"))','onclick:$(()=>ir(v.doc,tr(v.doc.title+"-Sicherung")))')
patch('()=>{ir(n),K.close()}', '$(()=>{ir(n),K.close()})')
patch('catch(e){Z(e.message)}finally{On.delete(n.id),i.disabled=!1}',
      'catch(error){if(K.open&&s.isConnected)saveError.textContent=error.message;else Z(error.message)}finally{On.delete(n.id),i.disabled=!1}')
patch('let s=e(`form`,{class:`writer-bands-form`,onsubmit:e=>{e.preventDefault(),o()}}',
      'let saveError=e("p",{role:"alert"}),s=e(`form`,{class:`writer-bands-form`,onsubmit:e=>{e.preventDefault(),saveError.textContent="",o()}},saveError')
# En tracks the latest write per document, including failures until a retry commits.
patch('for(let t of e)q.set(t.id,t);if(X=', 'for(let t of e)q.set(t.id,remember030(t));if(X=')
patch('for(let e of n)q.set(e.id,e);Kn(', 'for(let e of n)q.set(e.id,remember030(e));Kn(')
patch('return S(J,`documents`,`readwrite`,t=>t.put(e))','return change030(J,e)')
patch('await S(J,`documents`,`readwrite`,t=>t.delete(e.id))','await change030(J,e,true)')
patch('function Vn(e){e.updated=Date.now();','function Vn(e){e.updated=Math.max(Date.now(),e.updated+1);')
patch('En.set(e.id,t),Hn(h(`Wird gespeichert …`))','En.set(e.id,t),Hn(h(`Wird gespeichert …`),e.id)')
patch('.catch(t=>{Hn(h(`Speichern fehlgeschlagen`),e.id),Z(h(`Speichern fehlgeschlagen. Bitte die Projektdatei exportieren. `)+t.message)})',
      '.catch(error=>{if(En.get(e.id)!==t)return;t.failed=true;t.quota=error.name==="QuotaExceededError";t.conflict=error.name==="VersionError";Hn(saveStatus030(t,h),e.id);Z(t.quota?h("Zu wenig Speicherplatz im Browser. Tab geöffnet lassen und die Projektkopie herunterladen. Die Kopie ist unverschlüsselt. Danach Speicherplatz freigeben und erneut speichern."):t.conflict?error.message+" Bitte als Kopie sichern.":h(`Speichern fehlgeschlagen. Bitte die Projektdatei exportieren. `)+error.message)})')
patch('t&&(t.textContent=e)}}function Un(e)', 't&&(t.textContent=document.querySelector("article.paper[data-writer-composing],textarea[data-calc-composing],[data-page-composing]")&&!En.get(Y)?.failed?"Zeicheneingabe noch nicht bestätigt":e);retry030(document.getElementById("retry-save"),En.get(Y))}}function Un(e)')
patch('En.has(n.id)?h(`Speichern ausstehend`):h(`Lokal gespeichert`)),d.zoomControls',
      'saveStatus030(En.get(n.id),h)),e("button",{id:"retry-save",type:"button",hidden:!En.get(n.id)?.failed,onclick:$(()=>{if(En.get(n.id)?.conflict)return fork030(J,n,En,q,Tn,Dn,id=>{if(Y===n.id)Y=id;yr();Z("Konfliktkopie gespeichert. Original nach Neuladen verfügbar.")},state=>{Hn(saveStatus030(state,h),n.id);Z("Zu wenig Speicherplatz für die Konfliktkopie. Tab geöffnet lassen und die Projektkopie herunterladen. Die Kopie ist unverschlüsselt.")});if(En.get(n.id)?.failed)Vn(n)})},En.get(n.id)?.conflict?"Als Kopie sichern":h("Erneut speichern")),e("button",{id:"quota-download",type:"button",hidden:!canRescue030(En.get(n.id)),onclick:$(()=>{if(canRescue030(En.get(n.id)))rescueProject030(n)})},h("Projektkopie herunterladen (unverschlüsselt)")),d.zoomControls')
patch('async function or(e){if(On.has(e.id))','async function or(e){if(En.get(e.id)?.conflict)return Z("Speicherkonflikt. Bitte als Kopie sichern.");if(On.has(e.id))')
# Keep the existing recovery dialog and all 0.2.13 settings keys.
start=code.index('function alpQueueRecovery(')
stop=code.index('async function alpRecoveryDialog',start)
previous=code[start:stop]
if hashlib.sha256(previous.encode()).hexdigest()!='3c567f30f6ef4d90194b751583588fd98e94c05e0d28ad88e0bb1ae27dac8408':
    raise ValueError('Review recovery storage compatibility')
patch(previous,'function alpQueueRecovery(doc,force=false){queueRecovery(J,alpRecoveryClock,alpRecoveryPrefix,Z,doc,force)}\n')
patch('alpQueueRecovery(n,true);Z("Sicherungsstand angefordert. Öffne Wiederherstellung zur Kontrolle.")','alpQueueRecovery(n,true)')
patch('const records=(await S(J,"settings","readonly",x=>x.getAll())).filter(x=>x?.key?.startsWith(alpRecoveryPrefix)&&Array.isArray(x.versions));const versions=records.flatMap(x=>x.versions.map(v=>({...v,key:x.key}))).sort((a,b)=>b.saved-a.saved);',
      'const {records,versions,skipped}=recoveryList(await S(J,"settings","readonly",x=>x.getAll()),alpRecoveryPrefix,Yn);')
patch('versions.length?null:e("p",{},"Noch keine Wiederherstellungspunkte vorhanden.")',
      'skipped?e("p",{role:"alert"},"Ungültige Sicherungseinträge übersprungen ("+skipped+"). Gespeicherte Daten blieben unverändert."):null,versions.length?null:e("p",{},"Keine lesbaren Wiederherstellungspunkte vorhanden.")')
patch('new Date(v.saved).toLocaleString("de-AT")', 'new Date(v.saved).toLocaleString("de-AT")+(v.version===1?" · Prüfsumme geprüft":" · Altbestand ohne Prüfsumme")')
# Retain the v1 backup schema, restore as copies in one add-only transaction.
start=code.index('function Qn(){n(`AlpineOffice-Sicherung.json`')
write_copies="await S(J,`documents`,`readwrite`,e=>{for(let t of n)e.add(t)});"
end=code.index(write_copies,start)+len(write_copies)
patch(code[start:end],"""function Qn(){return exportBackup(J,S,En,q,Rn,n,Z)}function $n(){Jn(`.json`,async e=>{
 const {documents,verified}=await readBackup(e);
 let n=documents.map(Yn);
 const message=verified?"Prüfsumme bestätigt. ":"Ältere Sicherung ohne Prüfsumme. Nur aus vertrauenswürdiger Quelle verwenden. ";
 if(await Rn(message+h(`{count} Dokumente als Kopien wiederherstellen?`,{count:n.length}))){await restoreCopies(J,S,n);""")
patch('Ln("Automatische Wiederherstellung",e("div",{class:"alp-feature-list"},', 'const preference=await recoveryPreference(J,S,alpRecoveryClock);Ln("Automatische Wiederherstellung",e("div",{class:"alp-feature-list"},preference,')
patch('Der aktuelle Dokumentstand wird unabhängig davon automatisch gespeichert.', 'Die Einstellung gilt in diesem Browser. Das aktuelle Projekt wird weiterhin lokal gespeichert. Manuelle Sicherungen bleiben möglich.')
patch('Alle automatischen Wiederherstellungspunkte löschen?', 'Alle automatischen und manuellen Wiederherstellungspunkte löschen?')
patch('Bis zu drei Writer-Sicherungen (je 4 MB)','Bis zu drei Projektstände (je 4 Millionen Zeichen)')
patch('xlsx`,Xn)', 'xlsx,.pptx,.ods,.svg`,Xn)')
patch('||`Import`;if(/\\.pdf$/i.test(t.name))', '||`Import`;if(/\\.pptx$/i.test(t.name))return editPresentation030(t);if(/\\.ods$/i.test(t.name))return openOds(t,n,Q);if(/\\.svg$/i.test(t.name))return Q("draw",n,await importDrawing(t));if(/\\.pdf$/i.test(t.name))')
patch('const data=await importOdt(await t.arrayBuffer());data.html=G(data.html);',
      'const data=await importWriter030(t,"content.xml",importOdt,G);if(!data)return;')
patch('r=await e(await t.arrayBuffer());r.html=G(r.html),await Q(`writer`,n,r)',
      'r=await importWriter030(t,"word/document.xml",e,G);if(!r)return;await Q(`writer`,n,r)')
patch('await Q(`calc`,n,e(await t.arrayBuffer())),Z(h(`XLSX als Kopie importiert.', 'if(!await openSheet030(t,n,e,Q))return;Z(h(`XLSX als Kopie importiert.')
patch('Z(h(`XLSX als Kopie importiert. Formatierungen und Diagramme werden nicht übernommen.',
      'Z(h(`XLSX als Datenkopie importiert. Nur ausgewählte Zahlen- und Schriftformate bleiben erhalten.')
# Replace only the file import. The clipboard parser has different rules.
begin=code.index('let r=await t.text();if(/\\.(csv|tsv)')
end=code.index('if(/\\.txt$/i.test(t.name))',begin)
patch(code[begin:end],r'if(/\.(csv|tsv)$/i.test(t.name))return Q(`calc`,n,await readDelimited(t));let r=await t.text();')
# Retain the existing expression grammar and function implementations. Sheet
# tokens are resolved lazily, so WENN and WENNFEHLER keep their semantics.
patch('function j(e,t,n){let r=new Set', 'const isCalcNumber030=value=>O(value);function j(e,t,n,sheets,forExport,ranges,onGap){if(sheets)return calculate030(sheets,e,t,ie,O,forExport,ranges,onGap);let r=new Set')
patch('c=e=>j(s().cells,e,s().textCells)','c=(e,ranges)=>j(s().cells,e,s().textCells,i.sheets,false,ranges)')
patch('let n=(e.match(/"(?:[^"]|"")*"|','let n=tokens030(e,e=>(e.match(/"(?:[^"]|"")*"|')
patch('e:e.toUpperCase()),r=0,i=e=>n[r]', 'e:e.toUpperCase())),r=0,i=e=>n[r]')
patch('if(e.message===`#KREIS!`||e.message===`#LIMIT!`)throw e;', 'if(e.pendingCell||e.message===`#KREIS!`||e.message===`#LIMIT!`)throw e;')
patch('function ie(e,t){if(e.length>', 'function ie(e,t,sharedRange,onGap){if(e.length>')
patch('function c(e,n){let[r,i]=ee(e)', 'function c(e,n,sheetName){return sharedRange?sharedRange(e,n,sheetName,readRange):readRange(e,n,sheetName)}function readRange(e,n,sheetName){let[r,i]=ee(e)')
patch('s.push(t(te(n)+e));return s','s.push(t(te(n)+e,sheetName));s.width=Math.abs(r-a)+1;return s')
begin=code.index('if(e===`ZÄHLENWENN`||e===`SUMMEWENN`)')
end=code.index('if(Object.hasOwn(E,e))',begin)
patch(code[begin:end],'if(["ZÄHLENWENN","SUMMEWENN","ZÄHLENWENNS","SUMMEWENNS","MITTELWERTWENN","MITTELWERTWENNS"].includes(e))return conditional030(e,t,re);')
patch('[A-ZÄ]+|<=','[A-ZÄÖÜß]+|<=')
patch('/^[A-ZÄ]+$/','/^[A-ZÄÖÜ]+$/')
patch('E={ABS:([e])', 'E={AUFRUNDEN:([v,d])=>directedRound030(v,d,true),ABRUNDEN:([v,d])=>directedRound030(v,d,false),ABS:([e])')
begin=code.index('RUNDEN:([e,t])=>{let n=Math.trunc(t);')
end=code.index('},D=new Set([`POTENZ`,`RUNDEN`])',begin)
patch(code[begin:end],'RUNDEN:([v,d])=>directedRound030(v,d)')
patch('D=new Set([`POTENZ`,`RUNDEN`])','D=new Set([`POTENZ`,`RUNDEN`,`AUFRUNDEN`,`ABRUNDEN`])')
begin=code.index('if(e===`XVERWEIS`){n(3,5);')
end=code.index('if(["ZÄHLENWENN"',begin)
patch(code[begin:end],'if(["KGRÖSSTE","KKLEINSTE"].includes(e))return rankValue030(e,t);if(["DATUM","EDATUM","MONATSENDE","WOCHENTAG","JAHR","MONAT","TAG","ZEIT","STUNDE","MINUTE","SEKUNDE"].includes(e))return calendar030(e,t.map(f=>f()));if(["LINKS","RECHTS","TEIL","LÄNGE","GROSS","KLEIN","GLÄTTEN","SÄUBERN","FINDEN","ERSETZEN","WECHSELN"].includes(e))return text030(e,t.map(f=>f()));if(["INDEX","SVERWEIS","WVERWEIS","VERGLEICH"].includes(e))return lookup030(e,t.map(f=>f()),re);if(e===`XVERWEIS`)return xlookup030(t,re,onGap);')
patch('let e=n[r++];if(o(e))return()=>t(s(e));', 'if(n[r]?.sheet!==undefined){const ref=qualified030(n,r,t,c);r+=ref.length;return Object.assign(ref.value,{reference:true})}let e=n[r++];if(o(e))return Object.assign(()=>t(s(e)),{reference:true});')
patch('let r=t.flatMap(e=>e());if(e===`UND`)return r.length>0&&r.every(Boolean);if(e===`ODER`)return r.some(Boolean);',
      'if(e===`UND`||e===`ODER`)return logical030(e,t);let r=t.flatMap(e=>e());')
patch('let r=t.flatMap(e=>e());if(e===`NICHT`)return n(1),!r[0];if(Object.hasOwn(T,e))return T[e](r.filter(e=>typeof e==`number`));',
      'if(Object.hasOwn(T,e))return aggregate030(e,t,O,T[e]);if(["STABW","STABWN","VARIANZ","VARIANZEN"].includes(e))return aggregate030(e,t,O);let r=t.flatMap(e=>e());if(e===`NICHT`)return n(1),!r[0];')
# Large repeated ranges can exceed the JS argument limit when spread.
for op in ['min','max']:
    patch(f'Math.{op}(...e):0',f'e.reduce((a,b)=>Math.{op}(a,b)):0')
# Record the previously active sheet before moving focus to the new one.
patch('name:h(`Tabelle `)+(i.sheets.length+1),cells:{}}),a=i.sheets.length-1,o=`A1`,r.change(),_()',
      'name:nextName030(i.sheets,h(`Tabelle `)),cells:{}}),r.change(),a=i.sheets.length-1,o=`A1`,_()')
patch('let i=r.doc.data,a=0,o=`A1`,s=()=>i.sheets[a]', 'let visibleRows=24,i=r.doc.data,a=0,o=`A1`,s=()=>i.sheets[a]')
patch('t<=tn(s().cells);t++', 't<=Math.max(visibleRows,tn(s().cells));t++')
# Single-line inputs silently discard imported line breaks on focus.
patch('f=e(`input`,{"aria-label":h(`Formelleiste`)', 'f=e(`textarea`,{rows:1,"aria-label":h(`Formelleiste`)')
patch('let i=r+t,a=e(`input`,{"aria-label":i', 'let i=r+t,a=e(`textarea`,{rows:1,wrap:"off","aria-label":i')
# Compare DOM-normalized text before changing literal flags or raw CRLF data.
patch('e!==(t[o]||``)&&(s().textCells',r'e!==(t[o]||``).replace(/\r\n?/g,"\n")&&(s().textCells')
# Commit text without waiting for blur. Keep the active editor's native
# selection and defer grid-wide formula rendering during a typing burst.
patch('function g(e){let t=s().cells;', 'function g(e,editor,literal){let t=s().cells;')
patch('s().textCells&&delete s().textCells[o],e?t[o]=e:delete t[o]', 'literal?(s().textCells??={})[o]=true:s().textCells&&delete s().textCells[o],e?t[o]=e:delete t[o]')
patch('f.value=e,r.change(),m())}f.addEventListener', 'editor!==f&&(f.value=e),r.change(editor),!editor&&m())}f.addEventListener')
patch('f.addEventListener(`change`,()=>g(f.value))','f.addEventListener(`blur`,()=>g(f.value))')
patch('e.key===`Enter`&&(e.preventDefault(),f.blur())','!e.isComposing&&e.keyCode!==229&&!e.altKey&&e.key===`Enter`&&(e.preventDefault(),f.blur())')
patch('if(e.key!==`Enter`)return;e.preventDefault();let n=p.get(r+(t+1))','if(e.isComposing||e.keyCode===229||e.altKey||e.key!==`Enter`)return;e.preventDefault();let n=p.get(r+(t+(e.shiftKey?-1:1)))')
patch('return _(),{toolbar:[t(h(`Blatt hinzufügen`)', 'return _(),{sheetIndex:()=>a,activeCell:()=>o,reveal:row=>{if(row>Math.max(visibleRows,tn(s().cells))){visibleRows=row;_()}},expand:()=>{visibleRows=Math.min(200,Math.max(visibleRows,tn(s().cells))+25);_()},showSheet:index=>{a=index;o="A1";_()},toolbar:[t(h(`Blatt hinzufügen`)')
patch('e.sheets.every(e=>typeof e?.name==`string`&&e.cells','e.sheets.every(e=>validVisibility(e)&&validFormats(e?.formats)&&validTypography(e?.typography)&&typeof e?.name==`string`&&e.cells')
# Keep edits and CSV output on raw values. Localized formatting applies to
# the grid and print copy, including evaluated formula results.
patch('return _(),{sheetIndex:()=>a','const numberTools=formatTools(r,s,()=>o,m);return _(),{numberTools,syncSaveState:()=>Hn(saveStatus030(En.get(r.doc.id),h),r.doc.id),editCell:g,refreshCells:(edit=true)=>m(edit),sheetIndex:()=>a')
# Keep number localization identical without constructing thousands of
# Intl formatters. A single cell edit only invalidates itself and formulas.
patch('e.toLocaleString(m(),{useGrouping:!1,maximumFractionDigits:12})','plainNumber(e,m())')
patch('function m(){for(let[e,t]of p)document.activeElement!==t&&(t.value=nn(c(e)))',
      'function m(edit=false){numberTools.sync();refreshGrid(p,s(),o,c,nn,edit,document.activeElement)')
patch('o=i,d.textContent=i,a.value=f.value=s().cells[i]', 'o=i,numberTools.sync(),d.textContent=i,a.value=f.value=s().cells[i]')
patch('a.value=nn(c(i))','a.value=showNumber(s(),i,c(i),nn)')
patch('t.nextElementSibling.textContent=nn(c(e))','t.nextElementSibling.textContent=showNumber(s(),e,c(e),nn)')
patch('e&&(s().name=e,r.change(),_())','e&&rename030(i.sheets,a,e,r,_)')
patch('d=enhance030(a,{doc:n,','d=enhance030(a,{calculate030:j,isNumber:isCalcNumber030,doc:n,')
start=code.index('y.push(t(h(`Präsentieren`),()=>{')+len('y.push(t(h(`Präsentieren`),()=>{')
end=code.index('}))),g(),{toolbar:y',start)
present=code[start:end]
if hashlib.sha256(present.encode()).hexdigest()!='1882d5391e8ee7d5963984f0b2b550e5f40240fd44bfc8e0b9d24d7427c4e2cf':
    raise ValueError('Review slide presentation integration')
patch(present,'present030(s,c,l,h)')
# Visibility belongs to the slide, so it travels with copies, moves and history.
patch('i?``:(e.section||h(`Allgemein`))', 'i?(e.hidden?"Ausgeblendet · ":""):(e.section||h(`Allgemein`))')
patch('async()=>{await s.confirm(h(i?`Folie löschen?`',
      'async()=>{if(i&&c.length>1&&!c.some((item,n)=>n!==l&&!item.hidden))return s.notice("Bitte zuerst eine andere Folie einblenden.");await s.confirm(h(i?`Folie löschen?`')
patch('</style>`+c.map(e=>`<section style="background:', '</style>`+c.filter(page=>!page.hidden).map(e=>`<section style="background:')
patch('function g(){m();let t=p(),n=(e,n)=>{t[e]=n,s.change(),', 'function g(){m();s.pageSelected?.(l);let t=p(),n=(e,n)=>{t[e]=n,s.change(document.activeElement),')
for key in ('title','text','notes','section'):
    patch('value:t.'+key+',oninput:e=>n(`'+key+'`,e.target.value)',
          '...pageInput030(t,"'+key+'",n,()=>Hn(saveStatus030(En.get(s.doc.id),h),s.doc.id))')
patch('g(),{toolbar:y,body:e(`div`,{class:`pages-stage`}', 'g(),{selectPage:index=>{l=index;g()},toolbar:y,body:e(`div`,{class:`pages-stage`}')
patch('class:`work-title`+(y?" alp-work-title":"" )','class:"work-title alp-work-title", "data-kind":n.kind')
patch('class:y?"alp-work-title-text":null','class:"alp-work-title-text"')
patch('class:y?"primary alp-work-save":"primary"','class:"primary alp-work-save"')
patch('e(`nav`,{class:`ribbon-tabs`,"aria-label":h(`Menüband`)})', 'e(`div`,{class:`ribbon-tabs`,role:"toolbar","aria-label":h(`Menüband`)})')
patch('y?b(n):n)),y&&e==="Einfügen"', 'y?b(n):d.groupCommands?.(e,n,h)??n)),y&&e==="Einfügen"')
patch('class:`flag`,"aria-label":`Österreich`','class:`flag`,role:"img","aria-label":`Österreich`')
patch('class:`work-body`},d.body','class:`work-body`,tabindex:y?0:-1},d.body')
patch('y&&e==="Einfügen"&&alpCompactInsert()', 'y&&e==="Einfügen"&&alpCompactInsert(),y&&e==="Start"&&writerLabels(o)')
patch('if(alpZoomLabel)alpZoomLabel.textContent=percent+" %";','if(alpZoomLabel){alpZoomLabel.textContent=percent+" %";alpZoomLabel.setAttribute("aria-label",alpZoomLabel.title+" "+alpZoomLabel.textContent)}')
patch('alpZoomLabel.className="alp-zoom-percent";','alpZoomLabel.className="alp-zoom-percent";alpZoomLabel.setAttribute("aria-label",alpZoomLabel.title+" "+alpZoomLabel.textContent);')
patch('_.replaceChildren(...w.map(e=>t(h(e),()=>{E=!0;if(d.pdfFile)', 'ribbon030(_,...w.map(e=>t(h(e),()=>{E=!0;if(d.pdfFile)')
patch('i&&(o.style.backgroundColor=t.color)','i&&(o.style.color=slideInk(t.color),o.style.backgroundColor=t.color)')
patch('`<section style="background:`+e.color','`<section style="color:`+slideInk(e.color)+`;background:`+e.color')
patch('i?typeof e.notes==`string`','i?(e.hidden===undefined||typeof e.hidden==="boolean")&&validLabels(e.labels)&&validTable(e)&&validShape(e)&&validPicture(e.picture)&&typeof e.notes==`string`')
patch('i&&(o.style.color=slideInk(t.color)', 'i&&(updateTable(updatePicture(o,t),t),o.style.color=slideInk(t.color)')
patch(':typeof e.section==`string`)),render(s)', ':e.labels===undefined&&e.shape===undefined&&validPicture(e.picture,false)&&typeof e.section==`string`)),render(s)')
patch('i&&(updateTable(updatePicture(o,t),t),','updatePicture(o,t,i?enableMovement:null,()=>s.change()),i&&(updateTable(o,t),updateLabels(o,t,()=>s.change(),index=>s.editLabel(t,index)),')
patch('e.section+`\n\n`+e.text).join(', 'e.section+`\n\n`+e.text+noteImageMarkup(e)).join(')
patch('function _(e){c.splice(++l,0,e)', 'function _(e){if(e.picture&&JSON.stringify([...c,e]).length>3900000)return s.notice("Zu viele Bilddaten für eine weitere Kopie.");c.splice(++l,0,e)')
patch('`</h1><p>`+an(e.text)+`</p></section>`','`</h1>`+(e.table?tableElement(e).outerHTML:`<p>`+an(e.text)+`</p>`)+pictureMarkup(e)+labelMarkup(e)+`</section>`')
patch('section{padding:8vw;min-height:65vh;', 'table{border-collapse:collapse;width:100%}td,th{padding:.35em;border:1px solid currentColor;overflow-wrap:anywhere}section img{max-width:100%;max-height:55vh;object-fit:contain;place-self:center}'
      '@media(min-width:601px),print{section:has(img,.free-object){display:grid;grid-template-columns:1.2fr 1fr;gap:1rem}'
      'section:has(.image-left,.free-left){grid-template-columns:1fr 1.2fr}section:has(.free-left) p{grid-column:2}.image-left{grid-area:2/1}h1{grid-column:1/-1}p{overflow-wrap:anywhere}}'
      'section:has(.slide-labels,.free-object){position:relative;aspect-ratio:16/9}section{padding:8vw;min-height:65vh;')
patch('c.map(t=>e(`section`,{},e(`h2`,{},t.title),e(`p`,{},t.text)))',
      'c.filter(page=>!i||!page.hidden).map(t=>updateLabels(updateTable(updatePicture(e(`section`,{},e(`h2`,{},t.title),e(`p`,{},t.text)),t),i?t:{}),i?t:{}))')
# Preview may still open damaged sources. A PDF must never silently omit an
# image that the browser could not decode. Check in document order.
# Draw retains its existing vector schema with optional presentation fields.
patch('function _n(e){let t={stroke:e.color,"stroke-width":e.width,fill:`none`',
      """function _n(e){let t={stroke:e.color,"stroke-width":e.width,fill:e.fill??"none",
      ...(e.dash==="dashed"?{"stroke-dasharray":3*e.width+" "+2*e.width}:e.dash==="dotted"?{"stroke-dasharray":"0 "+2*e.width}:{})""")
patch('Object.keys(pn).includes(e.tool)&&',
      r"""Object.keys(pn).includes(e.tool)&&
      (e.fill===undefined||(["rect","ellipse"].includes(e.tool)&&typeof e.fill==="string"&&/^#[\da-f]{6}$/i.test(e.fill)))&&
      [undefined,"dashed","dotted"].includes(e.dash)&&""")
patch('m=Object.entries(pn).map', """alpFill=e("select",{"aria-label":"Füllung"}),
      alpDash=e("select",{"aria-label":"Linienart"}),m=Object.entries({...pn,move:"Verschieben"}).map""")
patch('return o.addEventListener(`pointerdown`,e=>{if(e.button!==0||l)return;',
      """for(const [v,label] of [["","Ohne Füllung"],["#dbeafe","Hellblau"],["#dcfce7","Hellgrün"],["#fef3c7","Hellgelb"],["#fce7f3","Rosa"],["#ffffff","Weiß"]])
        alpFill.add(new Option(label,v));
      for(const [v,label] of [["","Durchgezogen"],["dashed","Gestrichelt"],["dotted","Gepunktet"]])
        alpDash.add(new Option(label,v));
      return o.addEventListener(`pointerdown`,e=>{if(e.button!==0||l)return;if(c==="move")return layers.begin(e);""")
patch('c=e,m.forEach(e=>e.setAttribute(`aria-pressed`','c=e,layers.mode(c),m.forEach(e=>e.setAttribute(`aria-pressed`')
patch('l={tool:c,color:f.value,width:', """l={tool:c,color:f.value,
      ...(["rect","ellipse"].includes(c)&&alpFill.value?{fill:alpFill.value}:{}),
      ...(alpDash.value?{dash:alpDash.value}:{}),width:""")
patch('function _n(e){let t={stroke:e.color','function _n(e){if(e.tool==="text")return captionNode(e);let t={stroke:e.color')
patch('valid:e=>Array.isArray(e.shapes)&&','valid:e=>validCaptions(e.captions)&&Array.isArray(e.shapes)&&')
patch('let i=r.doc.data.shapes,o=a(`svg`','let i=readObjects(r.doc.data),o=a(`svg`')
patch('s=[],c=`pen`,l,u;', 'c=`pen`,l,u;const layers=objectTools(i,o,key=>h(pn[key]),r,d,()=>!!l,g);')
patch('toolbar:[...m,f,p,t(h(`Rückgängig`),()=>{i.length&&(s.push(i.pop()),r.change(),d())}),t(h(`Wiederholen`),()=>{s.length&&(i.push(s.pop()),r.change(),d())})]',
      'toolbar:[...m,f,p,alpFill,alpDash,...layers.controls,t(h(`Rückgängig`),layers.undo),t(h(`Wiederholen`),layers.redo)]')
patch('o.addEventListener(`pointercancel`,()=>{l=void 0,d()}),d(),{toolbar:[...m',
      'o.addEventListener(`pointercancel`,e=>{if(!l||e.pointerId!==u)return;l=void 0,d(),layers.highlight()}),d(),{toolbar:[...m')
# At the sample limit, avoid corrupting the beginning of a pen stroke.
patch('l.tool===`pen`&&l.points.length<5e3?l.points.push(t):l.points[1]=t',
      'extendStroke(l,t)')
patch('l.tool===`pen`?l.points.push(t):l.points[1]=t,i.push(l),s.length=0,l=void 0,r.change(),d()', 'extendStroke(l,t);const shape=l;l=void 0;layers.add(shape)')
# Carry the empty paragraph caret through project saves and undo.
patch('const charStyle=e.tagName==="SPAN"','const caretOnly=e.tagName==="BR"&&e.hasAttribute("data-alp-caret-only");const charStyle=e.tagName==="SPAN"')
patch('if(charStyle)e.dataset.alpCharStyle=charStyle;', 'if(caretOnly)e.dataset.alpCaretOnly="";if(charStyle)e.dataset.alpCharStyle=charStyle;')
# Validate the exact sanitized snapshot passed to the writer exporters.
start=code.index('"Word-Datei (.docx)":async()=>{if(M.review?.original)')
end=code.index('};function alpPhysicalMargins',start)
exports=code[start:end]
for anchor,fmt in [('e(M,G(i.innerHTML))','DOCX'),('exportDotx(M,G(i.innerHTML))','DOTX'),
                   ('exportOdt(M,G(i.innerHTML))','ODT'),('+G(i.innerHTML),`text/html`','HTML')]:
    assert exports.count(anchor)==1,fmt
    exports=exports.replace(anchor,anchor.replace('G(i.innerHTML)',f'await alpCheckedWriterHTML("{fmt}")'))
exports=exports.replace('"HTML (.html)":()=>n(', '"HTML (.html)":async()=>n(')
patch(code[start:end],exports)
patch('function alpPhysicalMargins(data){',"""async function alpCheckPictures(container,format){
 const images=[...container.querySelectorAll("img")];
 const decoded=await Promise.all(images.map(img=>img.decode().then(()=>!!img.naturalWidth&&!!img.naturalHeight,()=>false)));
 const broken=decoded.indexOf(false);
 if(broken!==-1)throw Error("Bild konnte nicht geladen werden (Bild "+(broken+1)+" im Abschnitt). Bitte ersetzen oder entfernen. "+format+" nicht gespeichert.");
}
async function alpCheckedWriterHTML(format){
 const html=G(i.innerHTML);
 const snapshot=document.createElement("div");
 snapshot.innerHTML=html;
 await alpCheckPictures(snapshot,format);
 if(format==="HTML"||!snapshot.querySelector("br[data-alp-caret-only]"))return html;
 stripEmptyCarets(snapshot);
 return snapshot.innerHTML;
}
function alpPhysicalMargins(data){""")
patch('holder.replaceChildren(paper);await Promise.all([...paper.querySelectorAll("img")].map(img=>img.decode().catch(()=>{})));await document.fonts?.ready;\n const flow=alpPageFlow(paper,data,null);',
      """holder.replaceChildren(paper);
 await alpCheckPictures(paper,"PDF");
 if(data.alpHyphenation===true)await loadPatterns030();
 await document.fonts?.ready;
 const flow=alpPageFlow(paper,data,null);""")
# Standalone exports contain only text, inline presentation styles and
# embedded images. Keep active content and resource loading disabled.
html_policy = """<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'none'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'"><meta name="referrer" content="no-referrer">"""
for title in ['Textdokument','Präsentation']:
    start = '<!doctype html><meta charset="utf-8">'
    tag = '<title>'+title+'</title>'
    patch(start+tag,start+html_policy+tag)
patch('n(r.name+`.xlsx`,e(i),$t)','n(r.name+`.xlsx`,await styledXlsx(structuredClone(i),e),$t)')
# Adjacent vertical margins may collapse. Correct the measured shortfall
# after moving a block, so the first line respects the new page's top inset.
flow_shift='node.style.setProperty("--alp-flow-shift",delta+"px");box=position(node)'
patch(flow_shift, flow_shift+';const shortfall=target-box.top;if(shortfall>0.1){node.style.setProperty("--alp-flow-shift",(delta+shortfall)+"px");box=position(node)}')
patch('alpApplyHyphens(paper,data);alpTabPositions(paper);',
      'layoutOfficeText(paper,data);alpApplyHyphens(paper,data);alpTabPositions(paper);')
patch('t.innerHTML=e;alpStripGeneratedHyphens(t.content);',
      't.innerHTML=e;alpStripGeneratedHyphens(t.content);for(const node of t.content.querySelectorAll("p[style]"))node.style.removeProperty("--alp-natural-leading");')
patch('headerY=Math.max(15,flow.top*.65)', 'headerY=bandInset(data.headerDistanceTwips,flow.top,hf.size*4/3,true)')
patch('zoneY=flow.height-Math.max(12,flow.bottom*.35)', 'zoneY=flow.height-bandInset(data.footerDistanceTwips,flow.bottom,12,false)')
patch('ctx.fillText(footer,x,flow.height-Math.max(12,flow.bottom*.35))', 'ctx.fillText(footer,x,zoneY)')
# Imported widths are measured in twips and rarely match a 0.1 cm step.
# Do not reapply one row's width when changing an unrelated property.
patch('const width=e("input",{type:"number",min:.2,max:25,step:.1,placeholder:"Unverändert","aria-label":"Spaltenbreite (cm)",value:parseFloat(cell.style.width)||""});',
      'const originalWidth=cell.style.width.endsWith("cm")?parseFloat(cell.style.width):NaN;'
      'const width=e("input",{type:"number",min:.2,max:25,step:"any",placeholder:"Unverändert","aria-label":"Spaltenbreite (cm)",value:originalWidth>=.2&&originalWidth<=25?originalWidth:""});'
      'const column=singleColumn(table,cell);if(!column){scope.options[2].disabled=true;width.disabled=true;width.value="";width.placeholder="Spalte nicht eindeutig"}')
patch('()=>rows.map(row=>row.cells[cell.cellIndex]).filter(Boolean)', '()=>column||[]')
patch('if(width.value)for(const row of rows){const col=row.cells[cell.cellIndex]',
      'if(column&&width.value&&width.valueAsNumber!==originalWidth)for(const col of column){')
# Writer keeps a cloned range while a ribbon control has focus.
begin=code.index('function Lt(t,n,r,i){let a=getSelection()?.anchorNode')
end=code.index('var Rt=`modulepreload`',begin)
code=code[:begin]+code[end:]
patch('()=>Lt(r,i,n,c)','()=>editTableAxis(r,i,n,V())')
patch('je(`Spalte rechts einfügen`,`col-add`)','je(`Spalte links einfügen`,`col-before`),je(`Spalte rechts einfügen`,`col-add`)')
patch('i.addEventListener(`keydown`,e=>{if(e.key==="F7")','watchEmptyParagraphs(i);watchCellTyping(i);i.addEventListener(`keydown`,e=>{tableKey(e,i);if(e.defaultPrevented||e.key==="Tab")return;if(e.key==="F7")')
patch('"Spalte rechts einfügen":`⊞`','"Spalte links einfügen":`⊞`,"Spalte rechts einfügen":`⊞`')
patch('je(`Spalte löschen`,`col-remove`)',
      'je(`Spalte löschen`,`col-remove`),je(`Zeile nach oben`,`row-up`),je(`Zeile nach unten`,`row-down`),'
      'je(`Spalte nach links`,`col-left`),je(`Spalte nach rechts`,`col-right`),je(`Tabellenschritt zurück`,`undo`),je(`Tabellenschritt wiederholen`,`redo`)')
patch('function p(e,t,n=V()){','function p(e,t,n=V()){if(tableShortcut(i,e))return;')
code='import {singleColumn,editTableAxis,tableKey,tableShortcut,watchCellTyping} from "./word-table.js";\n'+code
for anchor,replacement in [
    ('let t=e.tagName===`IMG`?e.getAttribute(`src`)',
     'const pictureTitle=e.title;let t=e.tagName===`IMG`?e.getAttribute(`src`)'),
    ('e.setAttribute(`alt`,r||``);if(imageStyle)',
     'e.setAttribute(`alt`,r||``);if(pictureTitle)e.title=pictureTitle;if(imageStyle)'),
    ('const alt=e("input",{"aria-label":"Alternativtext",value:image.alt||"",maxlength:250}),caption=',
     'const alt=e("textarea",{"aria-label":"Alternativtext",rows:3}),pictureTitle=e("textarea",{"aria-label":"Bildtitel",rows:2});alt.value=image.alt;pictureTitle.value=image.title;const caption='),
    ('image.alt=alt.value;const value=caption',
     'image.alt=alt.value;image.title=pictureTitle.value;const value=caption'),
    ('e("label",{},"Alternativtext",alt),',
     'e("label",{},"Bildtitel",pictureTitle),e("label",{},"Alternativtext",alt),'),
]:
    if code.count(anchor)!=1:
        raise ValueError(f'Review Writer picture metadata at {anchor}')
    code=code.replace(anchor,replacement)
code='import {validLabels,updateLabels,labelMarkup,enableMovement} from "./slide-labels.js";\nimport {layoutOfficeText,bandInset,watchEmptyParagraphs,stripEmptyCarets} from "./word-spacing.js";\nimport {validTable,updateTable,tableElement} from "./slide-table.js";\nimport {importDrawing,extendStroke,objectTools,validCaptions,readObjects,captionNode} from "./draw.js";\nimport {updatePicture,validShape,validPicture,pictureMarkup,noteImageMarkup} from "./slide-image.js";\nimport {styledXlsx} from "./workbook.js";\nimport {slideInk} from "./slide-color.js";\nimport {fileRevision030,projectSnapshot030,writeProject030,projectLimit030,checkImportSize030,remember030,change030,saveStatus030,retry030,fork030,canRescue030} from "./project-storage.js";\nimport {formatTools,showNumber,validFormats,validTypography,plainNumber,refreshGrid} from "./number-format.js";\nimport {readDelimited} from "./delimited.js";\nimport {exportBackup,readBackup,restoreCopies,queueRecovery,recoveryPreference,recoveryList} from "./recovery.js";\nimport {validVisibility,aggregate030,directedRound030,rankValue030,calendar030,text030,logical030,conditional030,lookup030,xlookup030,calculate030,tokens030,qualified030,nextName030} from "./references.js";\nimport {openOds} from "./ods.js";\nimport {present030,ribbon030,writerLabels,pageInput030,enhance030,recovery030,editPresentation030,openSheet030,importWriter030,rename030} from "./suite.js";\n'+code
notes = code.index(' const notes=[',code.index('function alpUpdatesPage()'))
code = code[:notes]+' const notes=["Interne Entwicklungsversion. Nur für Tests mit Kopien."]'+code[code.index('];',notes)+1:]
assets = out/'assets'
shutil.copytree(src,out,dirs_exist_ok=True)
(assets/entry.name).write_text(code)
subprocess.run(["node","--input-type=module","--check"],input=code,text=True,check=True)
# Use the original single-section header/footer distances when available.
writer, = (src/'assets').glob('writer-docx-*.js')
word = writer.read_text()
word='import {wordRow,wordColumns} from "./word-table.js";\n'+word
for anchor,replacement in [
    ('if(cells.length!==table.rows[ri].cells.length)continue;for(let ci=0;ci<cells.length;ci++){const cell=table.rows[ri].cells[ci],pr=child(cells[ci],"tcPr"),tw=Number(val(pr,"tcW","w"))||grid[ci],fill=',
     'for(const {ci,cell,pr,tw} of wordRow(cells,table.rows[ri],grid,child,val)){const fill='),
    ('columnWidths:[...a.rows[0].cells].every(cell=>cell.style.width.endsWith("cm"))?[...a.rows[0].cells].map(cell=>Math.round(parseFloat(cell.style.width)*1440/2.54)):void 0',
     'columnWidths:wordColumns(a)'),
]:
    if word.count(anchor)!=1:
        raise ValueError(f'Review Writer table grid at {anchor}')
    word=word.replace(anchor,replacement)
for anchor,replacement in [
    ('if(docPr?.getAttribute("descr"))img.alt=docPr.getAttribute("descr");',
     'if(docPr){img.alt=docPr.getAttribute("descr")??"";img.title=docPr.getAttribute("title")??""}'),
    ('altText:{title:e.alt||``,description:e.alt||``,name:e.alt||``}',
     'altText:{title:e.title||``,description:e.alt||``,name:"Bild"}'),
]:
    if word.count(anchor)!=1:
        raise ValueError(f'Review Writer picture metadata at {anchor}')
    word=word.replace(anchor,replacement)

if word.count('header:200,footer:200')!=1:
    raise ValueError('Review Word page margins')
word=word.replace('header:200,footer:200', ','.join(
    f'{name}:Number.isInteger(e.{name}DistanceTwips)&&e.{name}DistanceTwips>=0&&e.{name}DistanceTwips<=31680?e.{name}DistanceTwips:200'
    for name in ('header','footer')))
for anchor, replacement in [
    ('await b_(r.content,{config:n,heading:i})','await b_(r.content,{config:n,heading:i,tableMargins:wordPadding(e.tablePaddingTwips)})'),
    ('new pc({rows:e,columnWidths:', 'new pc({rows:e,margins:t.tableMargins,columnWidths:')]:
    if word.count(anchor)!=1:
        raise ValueError('Review Word table margins')
    word=word.replace(anchor,replacement)
for anchor,replacement in [
    ('function alpNativeCommentRead(xml,comments){','function alpNativeCommentRead(xml,comments){const points=commentPoints(xml);'),
    ('id:"word-"+id,quote,anchor:','id:"word-"+id,wordPoint:anchors.has(id)?undefined:points.get(id),quote,anchor:'),
    ('for(const [index,c] of comments.entries()){const quote=', 'const texts=paragraphs.map(plain);for(const [index,c] of comments.entries()){const quote='),
    ('matches=quote?paragraphs.filter(p=>plain(p).includes(quote)):[],target=matches.length===1?matches[0]:paragraphs[0],',''),
    ('const first=[...target.children].find(n=>n.localName!=="pPr");target.insertBefore(start,first||null);target.append(end,reference);',
     'const attached=attachComment(paragraphs,texts,quote,c.wordPoint,start,end,reference);'),
    ('...(quote&&matches.length!==1?["Ursprüngliche Textstelle: "+quote]:[])',
     '...(attached?[]:[quote?"Ursprüngliche Textstelle: "+quote:"Textstelle nicht eindeutig zugeordnet."])')]:
    if word.count(anchor)!=1:
        raise ValueError(f'Review DOCX comment handling at {anchor}')
    word=word.replace(anchor,replacement)
word='import {commentPoints,attachComment} from "./word-comments.js";\n'+word
for anchor,replacement in [
    ('bold:!!l_(runProp||p,"b")[0],italic:!!l_(runProp||p,"i")[0]',
     'bold:enabled("b"),italic:enabled("i")'),
    ('runProp=l_(p,"rPr")[0],format=', 'runProp=l_(p,"rPr")[0],enabled=key=>{const el=l_(runProp||p,key)[0];return !!el&&!["false","0","off"].includes(at(el))},format='),
    ('if(r==="footer"){const para=', 'if(r==="footer"){const numbered=wordFooterNumber(band);if(numbered)return numbered;const para='),
    ('p.alpFooterAuthor=p.footer.author;', 'if(p.footer.number)p.alpPageNumber=p.footer.number;p.alpFooterAuthor=p.footer.author;')]:
    if word.count(anchor)!=1:
        raise ValueError(f'Review DOCX page numbers at {anchor}')
    word=word.replace(anchor,replacement)
# Match rendered paragraphs with their explicit Word line breaks intact.
for anchor, replacement in [
    ('el.append(document.createElement("br"));const pr=child(source,"pPr")','el.append(emptyCaret());const pr=child(source,"pPr")'),
    ('const key=norm(txt(p));', 'const key=paragraphKey(txt(p));'),
    ('const source=paragraphs.get(norm(el.textContent))?.shift();',
     'const rendered=paragraphText(el),source=paragraphs.get(paragraphKey(rendered))?.shift();'),
    ('!el.querySelector("img,a,ul,ol,br")&&runs.length&&runs.every(run=>[...run.children].every(n=>["rPr","t"].includes(n.localName)))&&runs.map(txt).join("")===el.textContent',
     'rendered.length&&!el.querySelector("img,a,ul,ol")&&runs.length&&runs.every(simpleWordRun)&&runs.map(txt).join("")===rendered'),
    ('span.textContent=txt(run);const charId=', 'appendWordRun(span,run);const charId=')]:
    if word.count(anchor)!=1:
        raise ValueError(f'Review DOCX line breaks at {anchor}')
    word=word.replace(anchor,replacement)
word='import {wordFooterNumber,wordPadding,emptyCaret,paragraphKey,paragraphText,simpleWordRun,appendWordRun} from "./word-spacing.js";\n'+word
(assets/writer.name).write_text(word)
odt=src/'assets/odt-0184.js'
odt_code=odt.read_text()
for anchor,replacement in [
    ('img.alt=attr(node,"draw","name")||"Bild";',
     'const title=child(node,"svg","title");img.title=title?.textContent??"";img.alt=child(node,"svg","desc")?.textContent??(!title&&nodes(meta,"meta","generator")[0]?.textContent==="AlpineWriter"?attr(node,"draw","name"):"");'),
    ('esc(n.alt||"Bild")',
     'esc("Bild "+file)'),
    ('xlink:actuate="onLoad"/></draw:frame>',
     'xlink:actuate="onLoad"/>\'+(n.title?\'<svg:title>\'+esc(n.title)+\'</svg:title>\':\'\')+\'<svg:desc>\'+esc(n.alt||"")+\'</svg:desc></draw:frame>'),
]:
    if odt_code.count(anchor)!=1:
        raise ValueError(f'Review Writer picture metadata at {anchor}')
    odt_code=odt_code.replace(anchor,replacement)
anchor='add(cell,"fo:padding","0.1cm")'
if odt_code.count(anchor)!=1:
    raise ValueError('Review ODT table margins')
empty='if(tag==="p"&&!el.hasChildNodes())el.append(make("br"))'
if odt_code.count(empty)!=1:
    raise ValueError('Review empty ODT paragraphs')
odt_code=odt_code.replace(empty,'if(tag==="p"&&!el.textContent&&!el.querySelector("br,img"))el.append(emptyCaret())')
odt_code='import {odtPadding,emptyCaret} from "./word-spacing.js";\n'+odt_code.replace(
    anchor,'for(const [key,val] of odtPadding(data.tablePaddingTwips))add(cell,key,val)')
# The generic office:* fallback recursively renders annotation paragraphs as document text.
anchor='if([NS.office,NS.text,NS.table].includes(k))await children(parent)'
if odt_code.count(anchor)!=1:
    raise ValueError('Review ODT annotation handling')
odt_code=odt_code.replace(anchor,
    'if(k===NS.office&&["annotation","annotation-end"].includes(l)){skipped++;return}'+anchor)
for anchor,replacement in [
    ('const st=map.get(styleName),prop=child(st,"style","table-cell-properties"),color=attr(prop,"fo","background-color");',
     'const st=map.get(styleName),prop=child(st,"style","table-cell-properties"),color=attr(prop,"fo","background-color");el.style.verticalAlign=odtCellAlignment(st,map);'),
    ('if(family==="table-cell"){add(cell,"fo:background-color",color(css.backgroundColor));',
     'if(family==="table-cell"){add(cell,"style:vertical-align",cellAlignment(css.verticalAlign));add(cell,"fo:background-color",color(css.backgroundColor));')
]:
    if odt_code.count(anchor)!=1:
        raise ValueError('Review ODT cell alignment')
    odt_code=odt_code.replace(anchor,replacement)
anchor='await children(el);const repeat='
if odt_code.count(anchor)!=1:
    raise ValueError('Review ODT column width import')
odt_code='import {applyOdtWidths,cellAlignment,odtCellAlignment} from "./word-table.js";\n'+odt_code.replace(
    anchor,'await children(el);if(l==="table")applyOdtWidths(el,node,map,cm);const repeat=')
# LibreOffice can emit a default layout before the one referenced by the master.
for anchor,replacement in [
    ('const layout=nodes(styles,"style","page-layout-properties")[0]',
     'const master=nodes(styles,"style","master-page")[0],layoutName=attr(master,"style","page-layout-name"),'
     'layout=child(nodes(styles,"style","page-layout").find(node=>layoutName&&attr(node,"style","name")===layoutName),"style","page-layout-properties")||nodes(styles,"style","page-layout-properties")[0]'),
    ('const master=nodes(styles,"style","master-page")[0],p={','const p={...readOdtBands(layout,master,margins,child,attr,cm),'),
    ('Math.round(value*100)/100:1.4','Number(value.toFixed(4)):1.4'),
    ('||1.4,ma=[','||1.4,pageFooter=odtFooterNumber(data,txt),bands=odtPageBands(data,base,pageFooter.xml),pageHeader=odtHeaderNumber(data,txt,w,bands.margins),ma=['),
    ('(Number.isFinite(data.margins?.[side])?data.margins[side]:base)','Number(bands.margins[side].toFixed(6))'),
    ("""(data.header?'<style:header-style><style:header-footer-properties fo:min-height="0.5cm" fo:margin-bottom="0.3cm"/></style:header-style>':"")+(data.footer?'<style:footer-style><style:header-footer-properties fo:min-height="0.5cm" fo:margin-top="0.3cm"/></style:footer-style>':"")""",'bands.xml')]:
    if odt_code.count(anchor)!=1:
        raise ValueError(f'Review ODT page margins at {anchor}')
    odt_code=odt_code.replace(anchor,replacement)
for anchor,replacement in [
    ('header:child(master,"style","header")?.textContent.trim().slice(0,2000)||""',
     '...readOdtHeader(child(master,"style","header"),styles,NS)'),
    ("""(data.header?'<style:header><text:p>'+txt(data.header)+'</text:p></style:header>':"")""",'pageHeader.xml'),
    ('footer:child(master,"style","footer")?.textContent.trim().slice(0,2000)||""',
     '...readOdtFooter(child(master,"style","footer"),styles,NS)'),
    ('<office:automatic-styles><style:page-layout',"""<office:automatic-styles>'+pageHeader.style+pageFooter.style+'<style:page-layout"""),
    ("""(data.footer?'<style:footer><text:p>'+txt(data.footer)+'</text:p></style:footer>':"")""",'pageFooter.xml')]:
    if odt_code.count(anchor)!=1:
        raise ValueError(f'Review ODT page numbers at {anchor}')
    odt_code=odt_code.replace(anchor,replacement)
odt_code='import {odtHeaderNumber,readOdtHeader,odtPageBands,readOdtBands,odtFooterNumber,readOdtFooter} from "./word-spacing.js";\n'+odt_code
(assets/odt.name).write_text(odt_code)
# SheetJS omits formula cells whose cached <v> is empty without sheetStubs.
calc, = (src/'assets').glob('calc-xlsx-*.js')
sheet = calc.read_text()
assert sheet.count('cellFormula:!0') == 1
sheet = sheet.replace('cellFormula:!0','cellFormula:!0,sheetStubs:!0,cellNF:!0')
assert sheet.count('function u(e,t){')==1 and sheet.count('let i=a(s,r,c);')==1
sheet='import {excelFormat,importedFormat,excelNumber} from "./number-format.js";\nimport {translate030} from "./references.js";\n'+sheet.replace(
    'function u(e,t){','function u(e,t,names){return translate030(e,part=>translatePart(part,t),names)}function translatePart(e,t){')
error_cache='let i=a(s,r,c);e[r]=typeof i==`string`&&/^#/.test(i)?'
assert sheet.count(error_cache)==1
sheet=sheet.replace(error_cache,'let i=a(s,r,c,eSheets,true);e[r]=i===undefined?')
assert sheet.count('function p(e){let r=t.book_new()')==1
sheet=sheet.replace('function p(e){let r=t.book_new()','function p(e){const eSheets=e.sheets;let r=t.book_new()')
# Excel reserves HISTORY. Resolve every exported sheet name before writing
# formulas so forward references also follow any necessary renaming.
for anchor, replacement in [
    ('[A-ZÄ_][A-ZÄ_.0-9]*','[A-ZÄÖÜß_][A-ZÄÖÜß_.0-9]*'),
    ('XLOOKUP:`XVERWEIS`','"STDEV.S":`STABW`,"STDEV.P":`STABWN`,"VAR.S":`VARIANZ`,"VAR.P":`VARIANZEN`,STDEV:`STABW`,STDEVP:`STABWN`,VAR:`VARIANZ`,VARP:`VARIANZEN`,ROUNDUP:`AUFRUNDEN`,ROUNDDOWN:`ABRUNDEN`,LARGE:`KGRÖSSTE`,SMALL:`KKLEINSTE`,DATE:`DATUM`,EDATE:`EDATUM`,EOMONTH:`MONATSENDE`,WEEKDAY:`WOCHENTAG`,YEAR:`JAHR`,MONTH:`MONAT`,DAY:`TAG`,TIME:`ZEIT`,HOUR:`STUNDE`,MINUTE:`MINUTE`,SECOND:`SEKUNDE`,AVERAGEIF:`MITTELWERTWENN`,AVERAGEIFS:`MITTELWERTWENNS`,COUNTIFS:`ZÄHLENWENNS`,SUMIFS:`SUMMEWENNS`,LEFT:`LINKS`,RIGHT:`RECHTS`,MID:`TEIL`,LEN:`LÄNGE`,UPPER:`GROSS`,LOWER:`KLEIN`,TRIM:`GLÄTTEN`,CLEAN:`SÄUBERN`,FIND:`FINDEN`,REPLACE:`ERSETZEN`,SUBSTITUTE:`WECHSELN`,INDEX:`INDEX`,MATCH:`VERGLEICH`,VLOOKUP:`SVERWEIS`,HLOOKUP:`WVERWEIS`,XLOOKUP:`XVERWEIS`'),
    ('let t={},i={},a=n.Sheets[e]', 'let t={},i={},formats={},a=n.Sheets[e]'),
    ('n.t===`n`?t[e]=String(n.v)', 'n.t===`n`?t[e]=String(excelNumber(n.v,formats[e]))'),
    ('n.f?t[e]=', 'const mask=importedFormat(n.z);if(mask)formats[e]=mask;n.f?t[e]='),
    ('return{name:e,cells:t,textCells:i}', 'return{name:e,cells:t,textCells:i,formats}'),
    ('return{sheets:n.SheetNames.map', 'if(n.Workbook?.WBProps?.date1904)throw Error("Das Datumssystem 1904 wird noch nicht unterstützt.");return{sheets:n.SheetNames.map'),
    ('for(let{name:n,cells:s,textCells:c}of e.sheets)', 'for(let{name:n,cells:s,textCells:c,formats}of e.sheets)'),
    ('let d=t.decode_cell(r);',r'o=o.replace(/\r\n?/g,"\n");let d=t.decode_cell(r);'),
    ('}e[`!ref`]=t.encode_range', 'if(excelFormat(formats?.[r]))e[r].z=formats[r]}e[`!ref`]=t.encode_range'),
    ('o=new Set([`HISTORY`]);', 'o=new Set([`HISTORY`]),names=new Map(eSheets.map(s=>[s.name.toUpperCase(),f(s.name,o)]));'),
    ('t=u(o.slice(1),!0)', 't=u(o.slice(1),!0,names)'),
    ('t.book_append_sheet(r,e,f(n,o))','t.book_append_sheet(r,e,names.get(n.toUpperCase()))')
]:
    if sheet.count(anchor)!=1:
        raise ValueError(f'Unexpected XLSX baseline at {anchor}')
    sheet=sheet.replace(anchor,replacement)
(assets/calc.name).write_text(sheet)
for name in ['suite','word-table','word-spacing','word-comments','word-visibility','slide-table','charts','notes','draw','project-storage','presentation','slide-position','slide-color','slide-image','slide-labels','workbook','ods','ods-numbers','ods-formula','references','page-pdf','recovery','delimited','number-format']:
    shutil.copyfile(here/(name+'.mjs'),assets/(name+'.js'))
shutil.copyfile(here.parent/'libreoffice-lab/archive.mjs',assets/'archive.js')
shutil.copyfile(here/'suite.css',assets/'suite.css')
# PDF mutations can change the page number before serialization. Store the
# original position together with the bytes in the bounded history.
pdf_editor = assets/'alpinepdf-0212.js'
editor = pdf_editor.read_bytes()
if hashlib.sha256(editor).hexdigest() != '960b7bdb8cdb83c13dc26eb6f45166ec46b5eaba8aad996e5c41dbdddbe7a87a':
    raise ValueError('Review PDF history before changing the baseline')
editor = editor.decode()
for before, after in [
    ('persist(next,{history=true}', 'persist(next,{history=true,previousPage=page}'),
    ('undo.push(bytes)', 'undo.push({bytes,page:previousPage})'),
    ('undo.reduce((a,b)=>a+b.length', 'undo.reduce((a,b)=>a+b.bytes.length'),
    ('async function mutate(fn){if(busy)return;', 'async function mutate(fn){if(busy)return;const previousPage=page;'),
    ('persist(next);await reload()}finally',
     'persist(next,{previousPage});await reload()}catch(err){page=previousPage;throw err}finally'),
    ('to.push(bytes);persist(from.pop(),{history:false})',
     'to.push({bytes,page});const entry=from.pop();page=entry.page;persist(entry.bytes,{history:false})'),
]:
    if editor.count(before) != 1:
        raise ValueError('Unexpected PDF history anchor '+before)
    editor = editor.replace(before,after)
pdf_editor.write_text(editor)
# Older WebKit has getReader() but no async iterator on ReadableStream.
# Keep the compatibility code local to PDF.js and retain the license header.
pdf_module = assets/'pdfjs/pdf.min.mjs'
pdf_source = (src/'assets/pdfjs/pdf.min.mjs').read_bytes()
if hashlib.sha256(pdf_source).hexdigest() != '0d29c4871eff0b72f3896825f2673ddf7dfbccf815a7095a5d14f5aa68fab0e5':
    raise ValueError('Review PDF.js text stream support before changing the baseline')
loop = 'for await(const t of e){i.lang??=t.lang;'
pdf_code = pdf_source.decode()
if pdf_code.count(loop) != 1 or 'alpineTextChunks' in pdf_code:
    raise ValueError('Unexpected PDF.js text reader')
pdf_code = pdf_code.replace(loop,loop.replace('of e)', 'of alpineTextChunks(e))'))
pdf_module.write_text(pdf_code+'\n'+(here/'pdf-stream.mjs').read_text())
html = (src/'index.html').read_text().replace('</head>','<link rel="stylesheet" href="./assets/suite.css"></head>')
(out/'index.html').write_text(html)
(out/'version.json').write_text(json.dumps(dict(version=version,notes=['Interne Entwicklungsversion. Keine Freigabe.'])))
sw = (src/'sw.js').read_text()
files = ['assets/'+n for n in ('suite.js','word-table.js','word-spacing.js','word-comments.js','word-visibility.js','slide-table.js','charts.js','notes.js','draw.js','project-storage.js','presentation.js','slide-position.js','slide-color.js','slide-image.js','slide-labels.js','workbook.js','ods.js','ods-numbers.js','ods-formula.js','references.js','page-pdf.js','recovery.js','delimited.js','number-format.js','archive.js','suite.css')]
# Incremental builds may come from an older local baseline. Rebuild all
# signature workers from its entry files and the reviewed development lock.
subprocess.run(['node',str(here/'pdf-deps/build.mjs'),str(src.parent.parent),str(out)],check=True)
files.extend(['assets/pdf-tools/ieee754-license.txt','assets/pdf-tools/signature-notices.txt','assets/pdf-tools/fontkit-notices.txt'])
files.extend(['licenses/jszip-LICENSE.markdown','licenses/xlsx-LICENSE'])
files.extend(ocr_check.install(assets/"pdf-tools"))
# Each OCR wrapper already embeds its own engine. Retain all four variants
# for offline use without downloading a second copy of each binary.
redundant = ocr_check.redundant_cores(assets/'pdf-tools')
for path in redundant:
    entry_path = json.dumps(path)+', '
    if sw.count(entry_path)!=1 or json.dumps(path+'.js') not in sw:
        raise ValueError('Unexpected OCR cache manifest')
    sw = sw.replace(entry_path,'')
print('Offline OCR duplicate bytes avoided',sum((out/p).stat().st_size for p in redundant))
# The existing SW already caches this path. Always start with the pristine
# notice, including on an incremental rebuild, and invalidate stale caches.
notice = 'hyphenation-license.txt'
original = (src/'assets'/notice).read_bytes()
patterns = (here/'hyphen-notices.txt').read_bytes()
for data,expected in [
    ((assets/'hyphenation-0164.js').read_bytes(),'b16291af811e91f2fc218e8fb205edc52f79cdb50760a1d69be4defa7e95c52c'),
    (original,'0fa6b07fcb135af2756b7f2278ef31d43429610c8389e867d8d886428984da1e'),
    (patterns,'71ba0321c8ec2b2e0658953118e1ca4e3925c16d92b5e808696c3a806de4115a')
]:
    if hashlib.sha256(data).hexdigest()!=expected:
        raise ValueError('Review hyphenation module or notices')
if 'assets/'+notice not in sw:
    files.append('assets/'+notice)
(assets/notice).write_bytes(original+patterns)
digest = hashlib.sha256((code+sheet+word+odt_code).encode())
digest.update(original+patterns)
digest.update(pdf_module.read_bytes())
digest.update(pdf_editor.read_bytes())
digest.update(json.dumps(redundant).encode())
# The optional Writer download has its own version and never enters the
# normal precache. Include license texts and sources in the same transaction.
lab = out/'writer'
source_lab = here.parent/'libreoffice-lab/dist'
shutil.copytree(source_lab,lab,dirs_exist_ok=True)
shutil.copyfile(here/'writer-offline.js',lab/'offline.js')
html = (source_lab/'index.html').read_text()
assert html.count('</body>')==1
(lab/'index.html').write_text(html.replace('</body>','<script type="module" src="offline.js"></script></body>'))
paths = sorted([path.relative_to(source_lab).as_posix() for path in source_lab.rglob('*') if path.is_file()]+['offline.js'])
def integrity(path):
    with path.open('rb') as stream:
        return 'sha256-'+base64.b64encode(hashlib.file_digest(stream,'sha256').digest()).decode()
manifest = json.dumps({path:integrity(lab/path) for path in paths})
size = sum((lab/path).stat().st_size for path in paths)
isolation=(here/'writer-isolation.js').read_text().replace('WRITER_FILES',manifest).replace(
    'WRITER_VERSION',hashlib.sha256(manifest.encode()).hexdigest()).replace('WRITER_SIZE',str(-(-size//1048576)))
digest.update(isolation.encode())
sw+='\n'+isolation
for worker in sorted((assets/'pdf-tools').glob('pdf-*-worker.js')):
    digest.update(worker.read_bytes())
digest.update((here/'pdf-deps/package-lock.json').read_bytes())
digest.update((assets/'pdf-tools/pptxgen.bundle.js').read_bytes())
for f in files:
    digest.update((out/f).read_bytes())
sw = sw.replace('const files = [','const files = ['+json.dumps(files)[1:-1]+',',1)
sw = sw.replace('0.2.13',version).replace('pages-0213-63a3dda263','alpha-'+digest.hexdigest()[:16])
(out/'sw.js').write_text(sw)
print('Development only',out)
