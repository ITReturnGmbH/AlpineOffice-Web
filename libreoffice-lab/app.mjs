import {rescueHints,installRecovery,unconfirmedPosition,insertionNote,insertionTarget,wordNote,selectionNote,selectionPages,matchesDraft} from './pending.mjs';
import {packBackup,unpackBackup} from './portable.mjs';
import {readOfficePackage,parseXml} from './archive.mjs';
import {emptyParagraphOrigin,blankDocxBody,replacementPlan,insertionStarts,manualStarts,terminalPageBreak,simpleBodySelection,bodyBreaks,clickOrigin,selectionLimit,dragRange,toggledFlags,comparableParagraphs,matchesReplacement,tableStructure,guardWorker,searchSteps,removeEdge,isSingleInsertion,insertionEnd,insertionPosition,cursorPosition,stepPosition,selectionBoxes,selectionRange,paragraphTarget,wordTarget,adjacentText,sealDraft,verifyDraft} from './safety.mjs';
import {WorkerBrowserConverter,createWasmPaths} from '@matbee/libreoffice-converter/browser';
import JSZip from 'jszip';
const $=id=>document.getElementById(id);
const state={engine:null,original:null,bytes:null,name:'',format:'',page:0,count:0,busy:false};
const undoStack=[],redoStack=[];
const historyBar=document.createElement('div');
historyBar.className='exports';
for(const [id,label] of [['undo','Rückgängig'],['redo','Wiederholen']]){
 const b=document.createElement('button');b.id=id;b.textContent=label;b.disabled=true;historyBar.append(b);
}
$('reset').before(historyBar);
function checkpoint(){
 const {page,bytes}=state;
 // Copy the coordinates only. Keeping pendingCaret.source would pin an
 // additional document buffer for every stored insertion position.
 // Undo a range edit at the original anchor, with no active selection.
 const origin=pendingCaret?.selection?.anchor??pendingCaret;
 const caret=pendingCaret?.source===bytes&&(origin?.offset!==undefined||origin?.restoreClick)?
  {point:[...origin.point],height:origin.height,offset:origin.offset,restoreClick:origin.restoreClick}:null;
 return {bytes:copy(bytes),page:caret?.point[0]??page,caret};
}
function remember(){undoStack.push(checkpoint());if(undoStack.length>10)undoStack.shift();redoStack.length=0;}
async function travel(from,to){
 if(!state.engine||!from.length)return;
 const target=from.at(-1),next=await inspect(target.bytes,state.format,target.page);
 const pageChanged=next.index!==state.page;
 to.push(checkpoint());from.pop();state.bytes=target.bytes;show(next);
 if(target.caret){
  beginCaret(target.caret);
  if(pageChanged)caretMarker.scrollIntoView({block:'center',inline:'nearest'});
 }
 status('Dokumentstand wiederhergestellt.');
}
function historyStacks(redo){
 return redo?[redoStack,undoStack]:[undoStack,redoStack];
}
async function historyShortcut(redo){
 if(state.busy||!state.engine||keepDraft())return;
 const [from,to]=historyStacks(redo);
 if(!from.length)return;
 if(pendingCaret&&from.at(-1).caret){
  await caretTask(pendingCaret,'',()=>travel(from,to));
 }else{
  await task(()=>travel(from,to));
  if(pendingCaret)$('caret-text').focus({preventScroll:true});
 }
}
const nativeButton=document.createElement('button');
nativeButton.textContent='Native Bearbeitung prüfen';nativeButton.disabled=true;
$('reset').before(nativeButton);
nativeButton.onclick=()=>task(async()=>{
 const editor=await state.engine.openDocument(copy(state.bytes),{inputFormat:state.format});
 try{
  if(typeof editor.getStructure!=='function')throw Error('Editor-Proxy nicht verfügbar.');
  const structure=await editor.getStructure();
  if(!structure||structure.success===false)throw Error('Native Dokumentstruktur nicht verfügbar.');
  status('Native Editor-Sitzung und Struktur erfolgreich gelesen. Keine Datei geändert.');
 }finally{await editor.close();}
});
const nativeEdit=document.createElement('button');
nativeEdit.textContent='Ersten Absatz nativ ersetzen (Test)';
nativeEdit.disabled=true;$('reset').before(nativeEdit);
function objectSignature(p){return [...p.xml.getElementsByTagName('*')].filter(n=>['tbl','table','drawing','image','object','pict','footnoteReference','endnoteReference'].includes(n.localName)).map(n=>n.localName).sort().join(',');}
function requireSameStructure(before,after,starts=before.starts){
 if(starts!==after.starts)throw Error('Manueller Seitenumbruch verändert. Arbeitskopie bleibt unverändert.');
 if(before.notes!==after.notes)throw Error('Fuß- oder Endnotentext verändert. Arbeitskopie bleibt unverändert.');
 if(before.tables!==after.tables)throw Error('Tabellenstruktur verändert. Arbeitskopie bleibt unverändert.');
}
function sameStructure(before,after,starts){
 requireSameStructure(before,after,starts);
 return objectSignature(before)===objectSignature(after);
}
function checkEditable(pkg){if(Object.keys(pkg.zip.files).some(n=>/signature|vbaproject|^Basic\/|^Scripts\//i.test(n)))throw Error('Signierte oder makrofähige Dokumente werden hier nicht bearbeitet.');}
async function nativeMutation(find,replacement,method='alpineReplaceFirst',args){
 if(!find||!replacement||find===replacement||/[\r\n\t]/.test(find+replacement))throw Error('Bitte einen geänderten einzeiligen Text eingeben.');
 const pkg=await readPackage(state.bytes,state.format);checkEditable(pkg);
 const before=pkg.paragraphs.map(p=>flatten(p,state.format)).join('\n');
 if(count(before,find)!==1)throw Error('Der Text muss für die native Vorschau eindeutig sein.');
 const offset=searchSteps(before,find);
 args??=[find,replacement,offset];
 const expected=before.replace(find,()=>replacement);
 const editor=await state.engine.openDocument(copy(state.bytes),{inputFormat:state.format});
 let modified,result;
 try{result=await state.engine._sendEditorOperation(editor.sessionId,method,args);}
 finally{modified=await editor.close();}
 if(!result?.success)throw Error('Native Auswahl oder Eingabe fehlgeschlagen: '+JSON.stringify(result??null).slice(0,600));
 if(!modified?.length)throw Error('Native Speicherung lieferte keine Dateidaten.');
 const after=await readPackage(modified,state.format);
 const actual=after.paragraphs.map(p=>flatten(p,state.format)).join('\n');
 if(!matchesReplacement(pkg,after,state.format,expected,actual)||!sameStructure(pkg,after))throw Error('Native Änderung nicht eindeutig gespeichert. Arbeitskopie unverändert.');
 const next=await inspect(modified,state.format,state.page);
 remember();state.bytes=copy(modified);show(next);
}
nativeEdit.onclick=()=>task(async()=>{
 const pkg=await readPackage(state.bytes,state.format);
 const first=pkg.paragraphs.length?flatten(pkg.paragraphs[0],state.format):'',replacement=$('replacement').value;
 await nativeMutation(first,replacement);
 status('Native Absatzänderung verifiziert.');
});
const nativeLiteral=document.createElement('button');nativeLiteral.textContent='Nativ ersetzen (Vorschau)';nativeLiteral.disabled=true;
$('replace').after(nativeLiteral);
nativeLiteral.onclick=()=>task(async()=>{
 const find=$('find').value,replacement=$('replacement').value;
 await nativeMutation(find,replacement);
 status('Native Textänderung verifiziert.');
});
// Incremental native insertion at a verified unique text anchor. This deliberately
// avoids claiming arbitrary caret editing: no layout-altering operation is committed
// unless the exported native package contains the exact expected text and objects.
const anchoredBar=document.createElement('div');
anchoredBar.className='backup-tools';
anchoredBar.innerHTML='<h2>Text gezielt einfügen (Vorschau)</h2><label for="insert-anchor">Eindeutigen Text suchen</label><input id="insert-anchor" maxlength="200" autocomplete="off"><label for="insert-side">Einfügeposition</label><select id="insert-side"><option value="after">Nach dem Suchtext</option><option value="before">Vor dem Suchtext</option></select><label for="insert-value">Einzufügender Text</label><input id="insert-value" maxlength="500" autocomplete="off"><button id="insert-after" disabled>Text nativ einfügen</button><p class="note">Nur einzeiliger Text vor oder nach einer eindeutig vorhandenen Textstelle. Noch kein frei beweglicher Textcursor.</p>';
$('replace').after(anchoredBar);
$('insert-after').onclick=()=>task(async()=>{
 const anchor=$('insert-anchor').value,addition=$('insert-value').value;
 if(!anchor||!addition||/[\r\n\t]/.test(anchor+addition))throw Error('Eindeutiges Wort und einzeiligen Text eingeben.');
 const before=await extract(state.bytes);
 if(count(before,anchor)!==1)throw Error('Das Suchwort muss im Dokument genau einmal vorkommen.');
 const replacement=$('insert-side').value==='before'?addition+anchor:anchor+addition;
 await nativeMutation(anchor,replacement);
 status('Native Texteinfügung verifiziert.');
});
// Direct double-click editing uses the engine's exact selection in document coordinates.
// Only a unique single-line word is accepted until selection ranges are fully tracked.
const inline=document.createElement('form');inline.id='inline-edit';inline.className='inline-edit';inline.hidden=true;
inline.innerHTML='<label for="inline-text">Text ändern</label><input id="inline-text" autocomplete="off"><button type="submit">Übernehmen</button><button type="button" id="inline-cancel">Abbrechen</button>';
document.querySelector('.paper').append(inline);
let pendingPoint=null,composingWord=false;
// An interrupted IME can blur without compositionend. Roll back the
// provisional range before recovery or a waiting engine response reads it.
function watchComposition(field,setActive){
 let before;
 field.addEventListener('compositionstart',()=>{
  if(before)return;
  before={value:field.value,start:field.selectionStart,end:field.selectionEnd,direction:field.selectionDirection};
  setActive(true);
 });
 field.addEventListener('compositionend',()=>{
  before=undefined;
  setActive(false);
 });
 field.addEventListener('blur',()=>{
  if(!before)return;
  field.value=before.value;
  field.setSelectionRange(before.start,before.end,before.direction);
  before=undefined;
  setActive(false);
  updateRescue();
  recovery.changed();
 });
 // The selection may cover the entire draft. Only the pre-IME value is
 // confirmed, even if the current field is empty or matches the original.
 return ()=>before?.value??field.value;
}
const confirmedWord=watchComposition($('inline-text'),active=>{composingWord=active;});
for(const type of ['input','compositionstart'])
 $('inline-text').addEventListener(type,()=>{if(pendingPoint)pendingPoint.edited=true;});
function closeInline(){inline.hidden=true;pendingPoint=null;updateRescue();}
$('inline-cancel').onclick=()=>cancelDraft(inline,closeInline);
$('canvas').ondblclick=e=>{if(dragged||state.busy||!state.engine||!state.bytes||keepDraft())return;closeCaret();const rect=e.currentTarget.getBoundingClientRect(),paper=document.querySelector('.paper').getBoundingClientRect();
 const point=[state.page,(e.clientX-rect.left)/rect.width,(e.clientY-rect.top)/rect.height];
 const position=[e.clientX-paper.left,e.clientY-paper.top];
 task(async()=>{
  closeInline();const pkg=await readPackage(state.bytes,state.format);checkEditable(pkg);
  const editor=await state.engine.openDocument(copy(state.bytes),{inputFormat:state.format});
  let result;try{result=await state.engine._sendEditorOperation(editor.sessionId,'alpineSelectAt',point);}finally{await editor.close();}
  const word=result?.data?.text;
  if(!result?.success||!word||count(await extract(state.bytes),word)!==1)throw Error('An dieser Stelle ist kein eindeutiges editierbares Wort erkannt.');
  pendingPoint={point,word,source:state.bytes,edited:false};$('inline-text').value=word;
  inline.style.left=Math.max(0,Math.min(position[0],document.querySelector('.paper').clientWidth-260))+'px';inline.style.top=Math.max(0,position[1]-35)+'px';
  inline.hidden=false;setTimeout(()=>{if(!inline.hidden){$('inline-text').focus();$('inline-text').select();}},0);status('Text direkt auf der Seite bearbeiten.');
 });
};
inline.onsubmit=e=>{e.preventDefault();if(composingWord||!pendingPoint)return;const {point,word}=pendingPoint,replacement=$('inline-text').value;
 task(async()=>{await nativeMutation(word,replacement,'alpineReplaceAt',[...point,word,replacement]);status('Native Seitenänderung verifiziert.');},inline);
};
inline.addEventListener('keydown',event=>{
 if(composingWord||event.isComposing||event.keyCode===229||event.key!=='Escape')return;
 event.preventDefault();
 if(!event.repeat)cancelDraft(inline,closeInline);
});
// Mouse/touch coordinates map to native LibreOfficeKit page twips. A single
// click starts a draft. After commit, resume only from a verified document
// offset and the last native cursor rectangle on the displayed page.
const caretForm=document.createElement('form');
caretForm.id='caret-edit';caretForm.className='inline-edit caret-edit';caretForm.hidden=true;
caretForm.innerHTML='<label for="caret-text">Fortlaufend schreiben (Vorschau)</label><textarea id="caret-text" rows="3" spellcheck="true" placeholder="Hier direkt tippen; Enter für neue Absätze. Strg+Enter übernimmt den Text."></textarea><p class="note">Strg+Enter übernimmt den Text. Bei leerem Feld wirken ←, →, Rücktaste und Entf auch zwischen einfachen Textabsätzen. Bei einem automatischen Seitenwechsel folgt die Vorschau der geprüften Einfügemarke. Rücktaste am Anfang oder Entf am Ende verbindet sie. Nach einem Klick prüft Writer zuerst die Position. Bis zu acht weitere Pfeilschritte oder Gesamtauswahlen können warten. Bei vorgemerkter Auswahl das Ersetzen nach der Prüfung mit Strg+Enter bestätigen. Esc verwirft wartende Schritte. Strg+← und Strg+→ springen zum Wortanfang oder Absatzrand. Am Rand führt ein weiterer Sprung in den benachbarten Absatz. Ohne Auswahl löschen Strg+Rücktaste und Strg+Entf nur innerhalb des Absatzes, einschließlich Leerzeichen und Satzzeichen im Bereich. Umschalt mit ← oder → markiert Text, mit Strg wortweise. Strg+C kopiert die Auswahl, Strg+X schneidet sie als Text aus. Über einen automatischen Seitenwechsel mit einem einfachen Absatzwechsel kannst du die Auswahl durch bis zu zwölf Absätze ersetzen, löschen oder als Text ausschneiden. Strg+V fügt Text in das Eingabefeld ein. Strg+A oder ⌘A markiert bei leerem Feld den gesamten einfachen Dokumenttext bis 500 UTF-16-Einheiten. Strg+↑ und Strg+↓ springen zum Absatzanfang oder -ende. Am Rand führt ein weiterer Sprung zum Anfang des vorherigen oder Ende des nächsten einfachen Absatzes. Mit Umschalt markieren sie den Text bis dorthin. Strg+Z und Strg+Y wechseln nach der Übernahme den Dokumentstand. Escape schließt das Feld. Das Verwerfen eines offenen Entwurfs muss bestätigt werden.</p><button type="submit">Einfügen</button><button type="button" id="caret-backspace">Letztes Zeichen im Wort löschen</button><button type="button" id="caret-delete">Erstes Zeichen im Wort löschen</button><button type="button" id="caret-cancel">Abbrechen</button>';
document.querySelector('.paper').append(caretForm);
const caretMarker=document.createElement('span');caretMarker.id='caret-marker';
caretMarker.className='caret-marker';caretMarker.hidden=true;
document.querySelector('.paper').append(caretMarker);
const highlights=document.createElement('div');
highlights.id='selection-boxes';
highlights.setAttribute('aria-hidden','true');
caretMarker.before(highlights);
const selectedText=document.createElement('p');
selectedText.id='caret-selection';selectedText.hidden=true;selectedText.tabIndex=0;
selectedText.setAttribute('role','status');
$('caret-text').before(selectedText);
let pendingCaret=null,caretBatch=false,draftEdits=0;
let submittedDraft=null;
// An empty textarea can still have local undo history after deleting a draft.
let requestedDraft=null;
let composingDraft=false;
const confirmedDraft=watchComposition($('caret-text'),active=>{
 composingDraft=active;
 if(!active)return;
 if(pendingCaret)pendingCaret.compositionStarted=true;
 if(requestedDraft!==null)requestNext(null);
});

// Setting textarea.value while an IME owns a range commits the provisional
// spelling. Wait for the browser to replace or cancel it before prepending
// the rejected edit. Blur also releases the lock for interrupted IMEs.
async function finishComposition(field){
 state.busy=true;controls();
 pendingNote.textContent='Bitte die laufende Zeicheneingabe abschließen oder abbrechen. Danach wird der Entwurf wiederhergestellt.';
 try{
  while(composingDraft)await new Promise(resolve=>{
   const done=()=>{
    field.removeEventListener('compositionend',done);
    field.removeEventListener('blur',done);
    setTimeout(resolve,0);
   };
   field.addEventListener('compositionend',done);
   field.addEventListener('blur',done);
  });
 }finally{state.busy=false;}
}
const pendingMoves=[],maxPendingMoves=8;
let movesBlocked=false;
$('caret-text').addEventListener('input',()=>{
 draftEdits++;
 if(requestedDraft!==null)requestNext(null);
});
const pendingNote=document.createElement('p');
pendingNote.className='note';pendingNote.hidden=true;
pendingNote.setAttribute('role','status');
function requestNext(text){
 requestedDraft=text;
 if(movesBlocked){
  pendingNote.textContent='Zu viele oder nicht unterstützte Tasten. Bitte die Position prüfen und den Entwurf nach Abschluss selbst bestätigen.';
  return;
 }
 pendingNote.textContent=text===null&&pendingMoves.length?
  'Vorgemerkte Cursorbewegungen: '+pendingMoves.length+'. Esc verwirft ausstehende Schritte.':text===null?
  'LibreOffice prüft die Änderung. Du kannst weiterschreiben und mit Strg+Enter die nächste Eingabe vormerken.':
  'Eingabe vorgemerkt. Weiteres Tippen oder Esc hebt die Vormerkung auf.';
}
requestNext(null);
$('caret-text').before(pendingNote);
// Pending text is not part of state.bytes until native editing and the
// round-trip checks both succeed. Keep the original target and draft together.
function draftField(){
 if(pendingCaret&&(caretBatch||composingDraft||$('caret-text').value.length))return $('caret-text');
 if(pendingPoint&&(composingWord||$('inline-text').value!==pendingPoint.word))return $('inline-text');
 return null;
}
// A failed worker cannot accept a pending edit. Keep the two versions
// separate and never mark the uncommitted text as part of the document.
let manualRescue=false,exportingPending=false;
const rescueBox=document.createElement('section');
rescueBox.hidden=true;
rescueBox.innerHTML='<p>Die Eingabe ist noch nicht übernommen. Die unverschlüsselte ZIP-Datei enthält Arbeitskopie und Text getrennt. Sicher aufbewahren.</p><button id="rescue-draft">Arbeitskopie und Entwurf sichern (.zip)</button>';
const rescueProgress=document.createElement('p');
rescueProgress.setAttribute('role','status');
rescueProgress.hidden=true;
$('status').after(rescueBox,rescueProgress);
// A failed movement can leave two pieces of input in one textarea.
// Keep the original split only for that caret and that exact text.
const uncertainDrafts=new WeakMap();
const placementWarning=document.createElement('p');
placementWarning.className='note';placementWarning.hidden=true;
placementWarning.setAttribute('role','status');
placementWarning.textContent='Cursorbewegung nicht übernommen. Bitte die Position prüfen. Beim Bestätigen wird der gesamte Entwurf an der aktuellen Stelle eingefügt.';
$('caret-text').before(placementWarning);
function updateRescue(){
 const draft=draftField();
 placementWarning.hidden=caretBatch||!draft||!uncertainDrafts.has(pendingCaret);
 if(!draft)manualRescue=false;
 rescueBox.hidden=!state.bytes||!draft||(!manualRescue&&(caretBatch||!!state.engine));
 $('rescue-draft').disabled=rescueBox.hidden||exportingPending||(caretBatch?!recoverySnapshot():state.busy);
}
for(const id of ['caret-text','inline-text'])$(id).addEventListener('input',updateRescue);
function rescueSnapshot(){
 const point=pendingCaret??pendingPoint;
 if(!point||!state.bytes||point.source!==state.bytes)return null;
 const text=pendingCaret?confirmedDraft():confirmedWord();
 if(pendingCaret?!text:text===point.word)return null;
 const page=point.point[0]+1;
 const uncertain=uncertainDrafts.get(point);
 const note=uncertain?(text===uncertain.text?uncertain.note:unconfirmedPosition):
  !pendingCaret?wordNote(page,point.word):
  point.selection?selectionNote(page,point):insertionNote(page,point.offset);
 return {bytes:state.bytes,format:state.format,text,note};
}
// Once the textarea is cleared for continued typing, the previous text
// still belongs to the old bytes until the engine's result is accepted.
// Never pair it with the edited file or infer a target after queued moves.
function recoverySnapshot(automatic=false){
 if(!automatic&&(composingDraft||composingWord))return null;
 if(!caretBatch)return rescueSnapshot();
 if(!pendingCaret||state.bytes!==pendingCaret.source)return null;
 const extra=confirmedDraft();
 // A pure movement or a step following a committed edit has no uncommitted
 // prefix. Preserve only the new text against the last verified bytes.
 if(!submittedDraft||submittedDraft.point.source!==state.bytes){
  if(!extra)return null;
  return {bytes:state.bytes,format:state.format,text:extra,
   note:unconfirmedPosition};
 }
 if(submittedDraft.point!==pendingCaret)return null;
 const {point,text}=submittedDraft,page=point.point[0]+1;
 let note=point.selection?selectionNote(page,point):insertionNote(page,point.offset);
 if(extra&&(pendingMoves.length||movesBlocked))
  note+='\nFolgetext nach vorgemerkter Cursorbewegung ab UTF-16-Position '+text.length+'. Bitte getrennt prüfen.';
 return {bytes:state.bytes,format:state.format,text:text+extra,note};
}
async function downloadRescue({bytes,format,text:value,note}){
  const text=new TextEncoder().encode(value);
  const zip=new JSZip();
  const file='Arbeitskopie.'+format;
  zip.file(file,bytes);
  zip.file('Entwurf.txt',text);
  zip.file('Hinweise.txt',await rescueHints(format,bytes,text,note));
  const blob=await zip.generateAsync({type:'blob',compression:'STORE'});
  const url=URL.createObjectURL(blob);
  const link=document.createElement('a');
  link.href=url;link.download='AlpineWriter-Notfallsicherung.zip';
  link.click();setTimeout(()=>URL.revokeObjectURL(url),60000);
}
$('rescue-draft').onclick=async()=>{
 if(exportingPending)return;
 const field=draftField(),data=recoverySnapshot();
 if(!data)return;
 if(caretBatch){
  // The worker owns task() and its status. Snapshot both parts before
  // yielding, even if the native edit commits while the ZIP is built.
  exportingPending=true;
  updateRescue();
  rescueProgress.hidden=false;
  rescueProgress.textContent='ZIP mit dem Stand beim Anklicken wird erstellt …';
  field.focus({preventScroll:true});
  try{
   await downloadRescue({...data,bytes:copy(data.bytes),
    note:data.note+'\nMomentaufnahme während der Prüfung. Vor einer manuellen Übernahme den aktuellen Dokumentstand vergleichen.'});
   rescueProgress.textContent='ZIP-Download angefordert. Spätere Änderungen sind darin nicht enthalten.';
  }catch(error){
   rescueProgress.textContent='ZIP-Sicherung fehlgeschlagen. '+error.message;
  }finally{
   exportingPending=false;
   updateRescue();
  }
  return;
 }
 if(state.busy)return;
 await task(async()=>{
  await downloadRescue(data);
  status('Download angefordert. Die Eingabe bleibt offen.'+(state.engine?'':' LibreOffice zum Übernehmen erneut starten.'));
 },field.form);
 if(field===draftField())field.focus();
};
// Only user-initiated cancellation may discard an uncommitted draft.
// Successful native edits and view changes use their own close paths.
function cancelDraft(form,close){
 if(state.busy||composingWord||composingDraft)return;
 const field=draftField();
 if(field){
  if(field.form!==form)return;
  const {selectionStart,selectionEnd,selectionDirection}=field;
  if(!confirm('Offenen Textentwurf verwerfen? Die Eingabe ist noch nicht im Dokument gespeichert.')){
   field.focus({preventScroll:true});
   field.setSelectionRange(selectionStart,selectionEnd,selectionDirection);
   return;
  }
  field.value='';
 }
 close();
}
function keepDraft(submitting=null){
 const field=draftField();
 if(!field||field.form===submitting)return false;
 status('Offene Texteingabe zuerst übernehmen oder mit Abbrechen verwerfen.');
 field.focus();
 return true;
}
let autosavePending=false;
window.addEventListener('beforeunload',event=>{
 if(autosavePending||exportingPending||draftField()){event.preventDefault();event.returnValue=true;}
});
function closeCaret(){
 caretForm.hidden=true;caretMarker.hidden=true;highlights.replaceChildren();pendingCaret=null;updateRescue();
}
function layoutCaret(){
 if(!pendingCaret)return;
 const rect=$('canvas').getBoundingClientRect();
 const paper=document.querySelector('.paper').getBoundingClientRect();
 const [,fx,fy]=pendingCaret.point;
 const height=pendingCaret.height?pendingCaret.height*rect.height:24;
 const x=rect.left-paper.left+fx*rect.width;
 const y=rect.top-paper.top+fy*rect.height-(pendingCaret.height?height/2:0);
 let bottom=y+height;
 const boxes=pendingCaret.selection?.boxes??[];
 highlights.replaceChildren(...boxes.map(box=>{
  const mark=document.createElement('span');
  const top=rect.top-paper.top+box.top*rect.height;
  bottom=Math.max(bottom,top+box.height*rect.height);
  Object.assign(mark.style,{left:rect.left-paper.left+box.left*rect.width+'px',top:top+'px',
   width:box.width*rect.width+'px',height:box.height*rect.height+'px'});
  return mark;
 }));
 caretMarker.style.left=x+'px';caretMarker.style.top=y+'px';
 caretMarker.style.height=height+'px';
 caretForm.style.left=Math.max(0,Math.min(x,paper.width-caretForm.offsetWidth))+'px';
 caretForm.style.top=Math.max(0,pendingCaret.height?bottom+4:y+15)+'px';
}
const caretObserver=new ResizeObserver(layoutCaret);
caretObserver.observe($('canvas'));
caretObserver.observe(document.querySelector('.paper'));
function copySelection(snapshot){
 if(state.busy||!snapshot?.selection||snapshot.source!==state.bytes)return;
 const report=message=>{if(snapshot===pendingCaret&&!state.busy)status(message);};
 if(!navigator.clipboard)return report('Zwischenablage nicht verfügbar.');
 navigator.clipboard.writeText(snapshot.selection.value).then(
  ()=>report('Auswahl als Text kopiert.'),()=>report('Kopieren nicht möglich. Bitte die Browserberechtigung prüfen.'));
}
const copyButton=document.createElement('button');
copyButton.type='button';copyButton.id='caret-copy';copyButton.textContent='Auswahl kopieren';
copyButton.onclick=()=>{
 copySelection(pendingCaret);
 $('caret-text').focus({preventScroll:true});
};
const caretSubmit=caretForm.querySelector('button[type=submit]');
caretSubmit.before(copyButton);
function spansPages(position){
 return !!position.selection&&position.selection.anchor.point[0]!==position.point[0];
}
function singlePageBreak(position){
 return spansPages(position)&&Math.abs(position.selection.anchor.point[0]-position.point[0])===1&&
  position.selection.value.split('\n').length===2;
}
function copyOnlyRange(position){
 return spansPages(position)&&!singlePageBreak(position);
}
function formatOnlyRange(pkg,lines,range){
 if(!range.value.includes('\n'))return false;
 const editable=bodyBreaks(pkg.body,pkg.paragraphs,lines);
 return range.value.split('').some((ch,i)=>ch==='\n'&&!editable.has(range.start+i));
}
function checkSelectionEdit(position,unit){
 if(position.selection?.formatOnly&&unit!=='format')
  throw Error('Formatierte Absatzgrenze. Bitte nur kopieren oder formatieren.');
 if(!spansPages(position))return;
 if(unit==='format'){
  if(singlePageBreak(position))return;
  throw Error('Seitenübergreifende Formatierung nur über einen einfachen Absatzwechsel möglich.');
 }
 if(!singlePageBreak(position)||!['character','word','selection','cut'].includes(unit))
  throw Error('Seitenübergreifende Auswahl nur bei einem einfachen Absatzwechsel bearbeiten.');
}
function beginCaret(position){
 pendingCaret={...position,source:state.bytes};
 const across=spansPages(position),formatOnly=!!position.selection?.formatOnly;
 const copyOnly=copyOnlyRange(position);
 $('caret-text').readOnly=(formatOnly||copyOnly)&&!$('caret-text').value;
 selectionTools.hidden=copyOnly||!position.selection||!(/[^\n]/.test(position.selection.value));
 selectedText.hidden=!position.selection;
 selectedText.textContent=position.selection?(copyOnly?'Nur kopieren – Auswahl „':formatOnly?'Kopieren oder formatieren – Auswahl „':'Auswahl „')+position.selection.value+'“':'';
 selectedText.scrollTop=0;
 caretSubmit.hidden=copyOnly||formatOnly;
 copyButton.hidden=!across&&!formatOnly;
 caretSubmit.textContent=position.selection?'Auswahl ersetzen':'Einfügen';
 for(const id of ['caret-backspace','caret-delete'])$(id).hidden=!!position.selection;
 if(!caretBatch){$('caret-text').value='';draftEdits=0;}
 caretForm.hidden=false;caretMarker.hidden=false;
 layoutCaret();
}
function commitCaret(modified,next,position,offset){
 const pageChanged=next.index!==state.page;
 // Keep the entire batch editable if we cannot attach its continuation.
 if(!position&&(composingDraft||$('caret-text').value||pendingMoves.length))
  throw Error('Neue Position nicht eindeutig. Beide Eingaben bleiben gemeinsam im Entwurf.');
 // Undo restores the original click after an accepted insertion. Keep its
 // offset unknown so the next edit verifies the target again, even on a
 // nonempty page. Never derive this offset from the new document layout.
 if(pendingCaret&&pendingCaret.offset===undefined)pendingCaret.restoreClick=true;
 remember();state.bytes=copy(modified);show(next);
 if(position){
  beginCaret({...position,offset});
  if(pageChanged)caretMarker.scrollIntoView({block:'center',inline:'nearest'});
 }
 else closeCaret();
}
async function caretTask(snapshot,submitted,action){
 if(state.busy||!state.engine||snapshot!==pendingCaret)return;
 const field=$('caret-text');
 let follow=false,verified=false,moving=!submitted;
 submittedDraft=submitted?{point:snapshot,text:submitted}:null;
 manualRescue=false;
 if(!exportingPending)rescueProgress.hidden=true;
 // A rejected move or a jump to the current edge leaves the draft's
 // undo history attached to the same caret. Do not reset the textarea
 // during navigation, even when it is already empty.
 const editsBeforeMove=draftEdits;
 caretBatch=true;pendingNote.hidden=false;
 if(submitted){uncertainDrafts.delete(snapshot);field.value='';draftEdits=0;}
 field.focus({preventScroll:true});
 if(submittedDraft)recovery.changed();
 try{
  verified=await task(action,caretForm);
  // A move must start from the last verified position. Keep the textarea
  // intact while resolving each step, including unconfirmed IME input.
  while(verified&&pendingMoves.length&&pendingCaret&&state.engine&&!movesBlocked){
   moving=true;
   const move=pendingMoves.shift(),origin=pendingCaret;
   requestNext(requestedDraft);
   verified=await task(()=>applyCaretStep(origin,...move),caretForm);
  }
  if(verified&&movesBlocked)status($('status').textContent+
   ' Ausstehende Tasten verworfen. Bitte die Position prüfen und die Eingabe selbst bestätigen.');
  if(verified&&!movesBlocked&&pendingCaret?.selection&&requestedDraft!==null&&requestedDraft===field.value)
   status(pendingCaret.selection.formatOnly||copyOnlyRange(pendingCaret)?
    'Diese Auswahl kann nicht ersetzt werden. Die Eingabe bleibt im Entwurf.':
    'Bitte die Markierung prüfen und das Ersetzen mit Strg+Enter bestätigen.');
  // Never send text that was edited after confirmation, or retry on a
  // failed worker, unresolved cursor or failed automatic backup.
  if(verified&&!movesBlocked&&!pendingMoves.length&&pendingCaret&&!pendingCaret.selection&&pendingCaret!==snapshot&&pendingCaret.offset!==undefined&&
     state.engine&&requestedDraft!==null&&requestedDraft===field.value)follow=true;
 }finally{
  // Worker errors and rejected changes leave the old document untouched.
  // An autosave failure after a successful edit must not duplicate it.
  const prepend=state.bytes===snapshot.source&&submitted;
  if(prepend&&composingDraft)await finishComposition(field);
  // Snapshot before merging the textarea or draining the queue. Otherwise
  // the next autosave would silently bind all text to the previous caret.
  if(pendingCaret&&(field.value||composingDraft)&&
     (movesBlocked||pendingMoves.length||moving&&!verified)){
   const record=recoverySnapshot(true);
   uncertainDrafts.set(pendingCaret,{text:record?.text,note:record?.note??unconfirmedPosition});
  }
  if(prepend){
   const {selectionStart,selectionEnd,selectionDirection}=field;
   field.value=submitted+field.value;
   field.setSelectionRange(submitted.length+selectionStart,submitted.length+selectionEnd,selectionDirection);
   draftEdits++;
  }
  // Only release the old undo guard after a verified move. New input
  // during the worker round trip has its own history even if cleared.
  if(!submitted&&pendingCaret!==snapshot&&draftEdits===editsBeforeMove)draftEdits=0;
  pendingMoves.length=0;movesBlocked=false;
  manualRescue=false;
  submittedDraft=null;caretBatch=false;recovery.changed();pendingNote.hidden=true;requestNext(null);controls();
  if(pendingCaret&&state.engine&&!state.busy)field.focus({preventScroll:true});
 }
 if(follow)caretForm.requestSubmit();
}
$('caret-cancel').onclick=()=>cancelDraft(caretForm,closeCaret);
// Keep taps and double clicks on their original paths. A mouse drag
// requests a native range, without executing any document change.
let mouseDown=null,dragged=false;
$('canvas').addEventListener('pointerdown',event=>{
 dragged=false;mouseDown=null;
 if(event.pointerType!=='mouse'||event.button!==0||!event.isPrimary||
    state.busy||!state.engine||!state.bytes)return;
 const rect=event.currentTarget.getBoundingClientRect();
 mouseDown={id:event.pointerId,x:event.clientX,y:event.clientY,rect,page:state.page,source:state.bytes};
 event.currentTarget.setPointerCapture(event.pointerId);
});
$('canvas').addEventListener('lostpointercapture',()=>{mouseDown=null;});
// A marker in the disposable editor disambiguates repeated text. Never
// put the resulting bytes into document state, history, autosave or exports.
async function markerOffset(pkg,text,temporary,marker,anchor){
 const after=await readPackage(temporary,state.format);
 const paragraphs=comparableParagraphs(pkg,after,state.format,pkg.paragraphs.length);
 if(!paragraphs||!sameStructure(pkg,after))return null;
 const changed=paragraphs.map(p=>flatten(p,state.format)).join('\n');
 if(anchor!==undefined&&!isSingleInsertion(text,changed,marker,anchor))return null;
 const end=insertionEnd(text,changed,marker);
 return end===null?null:end-marker.length;
}
$('canvas').addEventListener('pointerup',event=>{
 const from=mouseDown;
 if(!from||event.pointerId!==from.id)return;
 mouseDown=null;
 if(Math.hypot(event.clientX-from.x,event.clientY-from.y)<4)return;
 dragged=true;
 if(state.busy||!state.engine||from.source!==state.bytes||from.page!==state.page||keepDraft())return;
 const rect=event.currentTarget.getBoundingClientRect();
 const args=[(from.x-rect.left)/rect.width,(from.y-rect.top)/rect.height,
  (event.clientX-rect.left)/rect.width,(event.clientY-rect.top)/rect.height];
 if(['width','height','left','top'].some(k=>rect[k]!==from.rect[k])||
    !args.every(n=>Number.isFinite(n)&&n>=0&&n<=1))return status('Bitte innerhalb einer Seite markieren.');
 closeInline();closeCaret();
 task(async()=>{
  status('Textauswahl wird geprüft …');
  const pkg=await readPackage(state.bytes,state.format);checkEditable(pkg);
  const lines=pkg.paragraphs.map(p=>flatten(p,state.format)),text=lines.join('\n');
  let editor=await state.engine.openDocument(copy(state.bytes),{inputFormat:state.format});
  let verified;
  try{
   const send=(name,params)=>state.engine._sendEditorOperation(editor.sessionId,name,params);
   const hit=await send('alpineDrag',[state.page,...args]);
   const value=hit?.success&&hit.data?.text;
   // Only the package can distinguish an ordinary paragraph boundary
   // from a cell boundary, a manual page start or a soft line break.
   const breaks=typeof value==='string'&&value.includes('\n')?bodyBreaks(pkg.body,pkg.paragraphs,lines,{selectionOnly:true}):undefined;
   let selected=hit?.success&&dragRange(text,state.page,hit.data,undefined,breaks);
   if(!selected&&typeof value==='string'&&value.length<=selectionLimit&&!/[\t\r]/.test(value)&&
      text.indexOf(value)!==text.lastIndexOf(value)){
    const anchor=cursorPosition(hit.data.anchor,state.page);
    const marker=crypto.randomUUID();
    if(anchor&&!text.includes(marker)){
     const probe=await send('alpineCaretInsert',[...anchor.point,marker,true]);
     const temporary=await editor.close();editor=null;
     if(probe?.success&&temporary?.length){
      const offset=await markerOffset(pkg,text,temporary,marker);
      // The marker identifies an occurrence, never an exception to the
      // physical paragraph boundaries checked in the original document.
      selected=dragRange(text,state.page,hit.data,offset,breaks);
     }
     if(selected)editor=await state.engine.openDocument(copy(state.bytes),{inputFormat:state.format});
    }
   }
   if(!selected)throw Error('Bitte eindeutigen Text auf einer Seite markieren (bis 500 Zeichen, nur einfache Absatzwechsel).');
   const {anchor,range,focus,boxes}=selected;
   const check=await send('alpineCaretStep',[...anchor.point,range.direction,range.value,false,range.steps]);
   const position=check?.success&&cursorPosition(check.data?.cursor,state.page);
   if(!position||position.point.some((v,i)=>v!==focus.point[i])||
      JSON.stringify(selectionBoxes(check.data.cursor))!==JSON.stringify(boxes))
    throw Error('Auswahl nicht eindeutig. Bitte erneut markieren.');
   verified={...focus,offset:range.offset,selection:{anchor,value:range.value,boxes,formatOnly:formatOnlyRange(pkg,lines,range)}};
  }finally{await editor?.close();}
  beginCaret(verified);status('Textauswahl geprüft.');
 }).then(ok=>{if(ok&&pendingCaret)$('caret-text').focus({preventScroll:true});});
});
$('canvas').addEventListener('click',event=>{
 if(dragged||state.busy||!state.engine||!state.bytes||event.detail!==1||keepDraft())return;
 const rect=event.currentTarget.getBoundingClientRect();
 if(rect.width<=0||rect.height<=0)return;
 const point=[state.page,(event.clientX-rect.left)/rect.width,(event.clientY-rect.top)/rect.height];
 if(point.slice(1).some(n=>!Number.isFinite(n)||n<0||n>1))return;
 // Focus inside the original click so the first keystroke and mobile
 // keyboard activation are not lost. The form starts below the pointer.
 closeInline();closeCaret();
 beginCaret({point});
 $('caret-text').focus({preventScroll:true});
 status('Einfügeposition gewählt. Text eingeben und mit Einfügen bestätigen.');
});
caretForm.onsubmit=async event=>{
 event.preventDefault();
 const snapshot=pendingCaret,value=$('caret-text').value.replace(/\r\n?/g,'\n');
 if(composingDraft||!snapshot||state.busy||!state.engine)return;
 const lines=value.split('\n');
 if(value.includes('\t'))return status('Fehler: Bitte Tabulatoren vor dem Einfügen durch Leerzeichen ersetzen.');
 if(!value||value.length>1800||lines.length>12||lines.some(x=>x.length>500))
  return status('Fehler: Bitte 1 bis 12 Absätze mit je bis zu 500 Zeichen und insgesamt höchstens 1800 Zeichen eingeben.');
 if(snapshot.selection){
  return stepCaret(snapshot,0,true,'selection',false,value);
 }
 await caretTask(snapshot,value,async()=>{
  if(state.bytes!==snapshot.source)throw Error('Das Dokument wurde inzwischen geändert. Bitte erneut klicken.');
  const before=await readPackage(state.bytes,state.format);checkEditable(before);
  const prior=before.paragraphs.map(p=>flatten(p,state.format)),old=prior.join('\n');
  // The only cursor position in a blank document has no word to select.
  // Never fall back to appending when selection fails in nonempty text.
  if(old===''&&before.paragraphs.length===1&&snapshot.point[0]===0){
   const paragraph=before.paragraphs[0];
   const body=before.xml.getElementsByTagNameNS(state.format==='docx'?WORD:OFFICE,state.format==='docx'?'body':'text')[0];
   if(state.format==='docx'?blankDocxBody(body,paragraph):
      paragraph.parentElement===body&&!paragraph.children.length&&paragraph.localName==='p'){
    const multi=lines.length>1;
    await nativeTransform(multi?'alpineAppendParagraphs':'alpineAppendText',[multi?lines:value,true],
     value,(_,after)=>after.paragraphs.length===lines.length);
    status(multi?'Native Tastatureingabe verifiziert.':'Native Cursor-Einfügung verifiziert.');
    return;
   }
  }
  const editor=await state.engine.openDocument(copy(state.bytes),{inputFormat:state.format});
  const resume=snapshot.offset!==undefined;
  let result,modified;
  try{result=await state.engine._sendEditorOperation(editor.sessionId,lines.length>1?'alpineCaretTypeBlock':'alpineCaretInsert',[...snapshot.point,lines.length>1?lines:value,resume,!resume&&prior.includes('')]);}
  finally{modified=await editor.close();}
  if(!result?.success||!modified?.length)throw Error('Native Cursor-Eingabe fehlgeschlagen: '+JSON.stringify(result??null).slice(0,350));
  const after=await readPackage(modified,state.format);
  const paragraphs=comparableParagraphs(before,after,state.format,before.paragraphs.length+lines.length-1);
  if(!paragraphs)throw Error('Absatzanzahl verändert. Arbeitskopie bleibt unverändert.');
  const actual=paragraphs.map(p=>flatten(p,state.format)),changed=actual.join('\n');
  let end=insertionEnd(old,changed,value,snapshot.offset);
  let emptyOrigin;
  if(!resume&&!isSingleInsertion(old,changed,value,result.data?.anchor??'')){
   // SelectWord may report a neighbouring word on a blank line. Verify
   // the actual click and the paragraph on an independent document copy.
   const origin=result.data?.origin;
   if(origin){
    const offset=await probeOffset(state.bytes,before,snapshot.point,{text:old});
    emptyOrigin=emptyParagraphOrigin(before,prior,offset,snapshot.point,origin);
    if(emptyOrigin)end=insertionEnd(old,changed,value,offset);
   }
   if(!emptyOrigin||end===null)
    throw Error('Cursor-Einfügung nicht eindeutig verifiziert. Arbeitskopie bleibt unverändert.');
  }
  const starts=insertionStarts(before.starts,prior,actual,end,value);
  if(resume&&end===null||!sameStructure(before,after,starts))
   throw Error('Cursor-Einfügung nicht eindeutig verifiziert. Arbeitskopie bleibt unverändert.');
  // An insertion can create a page beyond the old document bounds.
  const position=insertionPosition(result.data?.cursor,state.page);
  // A repeated character can produce identical text at several offsets.
  // Read both insertion boundaries on separate copies before continuing.
  const repeated=end===null&&!resume&&lines.length===1;
  if(repeated){
   const start=position?await probeOffset(state.bytes,before,snapshot.point,{anchor:result.data.anchor,text:old}):null;
   end=insertionEnd(old,changed,value,start);
   if(end===null||!position)
    throw Error('Einfügeposition nicht bestätigt. Die Eingabe bleibt im Entwurf.');
  }
  await finishInsertion(modified,after,position,end,repeated,emptyOrigin);
  status(lines.length>1?'Native Tastatureingabe verifiziert.':'Native Cursor-Einfügung verifiziert.');
 });
};
async function finishInsertion(modified,after,position,end,repeated=false,emptyOrigin){
 const target=position?.point[0]??state.page;
 const next=await inspect(modified,state.format,target);
 if((repeated||emptyOrigin||target!==state.page)&&
    (!position||next.index!==target||end===null||await probeOffset(modified,after,position.point)!==end))
  throw Error('Einfügeposition nicht bestätigt. Die Eingabe bleibt im Entwurf.');
 if(emptyOrigin)Object.assign(pendingCaret,emptyOrigin);
 commitCaret(modified,next,end===null?null:position,end);
}
async function verifyEndpoints(pkg,text,anchor,snapshot){
  if(await probeOffset(state.bytes,pkg,anchor.point,{text})!==anchor.offset)
   throw Error('Auswahlposition unklar. Arbeitskopie bleibt unverändert.');
  if(snapshot&&await probeOffset(state.bytes,pkg,snapshot.point,{text})!==snapshot.offset)
   throw Error('Auswahlende unklar. Arbeitskopie bleibt unverändert.');
}
async function probeOffset(bytes,pkg,point,{anchor,text}={}){
 // A second probe must include the complete serialized document, even
 // when the comparison excluded a new empty paragraph after a table.
 text??=pkg.paragraphs.map(p=>flatten(p,state.format)).join('\n');
 const marker=crypto.randomUUID();
 if(text.includes(marker))return null;
 const editor=await state.engine.openDocument(copy(bytes),{inputFormat:state.format});
 let probe,temporary;
 try{
  probe=await state.engine._sendEditorOperation(editor.sessionId,'alpineCaretInsert',[...point,marker,anchor===undefined]);
 }finally{temporary=await editor.close();}
 if(!probe?.success||!temporary?.length||(anchor!==undefined&&probe.data?.anchor!==anchor))return null;
 return markerOffset(pkg,text,temporary,marker,anchor);
}
// A click focuses the input synchronously. Resolve its document offset only
// when the first navigation or deletion key actually needs it.
async function resolveClick(pkg,text,point,direction){
 const offset=await probeOffset(state.bytes,pkg,point,{text});
 const adjacent=adjacentText(text,offset,direction);
 if(!adjacent)return null;
 // Kit snaps whitespace clicks to the nearest line. Check both edges
 // of a single native glyph selection before accepting the click.
 const original=await state.engine.openDocument(copy(state.bytes),{inputFormat:state.format});
 try{
  const next=await state.engine._sendEditorOperation(original.sessionId,'alpineCaretStep',
   [...point,direction,adjacent.value,false]);
  if(!next?.success)return null;
  const origin=clickOrigin(point,next.data?.cursor,direction);
  return origin&&{...origin,offset};
 }finally{await original.close();}
}
async function revealCaret(position){
 const pageChanged=position.point[0]!==state.page;
 if(pageChanged){
  const next=await inspect(state.bytes,state.format,position.point[0]);
  if(next.index!==position.point[0]||next.count!==state.count)
   throw Error('Seitenwechsel nicht eindeutig. Bitte die Position erneut wählen.');
  show(next);
 }
 beginCaret(position);
 if(pageChanged)caretMarker.scrollIntoView({block:'center',inline:'nearest'});
}
// Absolute navigation does not require selecting all intervening text.
// Verify the reported coordinates by re-clicking them in the same disposable
// editor and checking the entire serialized document before showing the caret.
async function documentPosition(pkg,text,direction,bytes=state.bytes){
 const page=direction<0?0:state.count-1,offset=direction<0?0:text.length;
 const marker=crypto.randomUUID();
 if(text.includes(marker))return null;
 const editor=await state.engine.openDocument(copy(bytes),{inputFormat:state.format});
 const send=(op,args)=>state.engine._sendEditorOperation(editor.sessionId,op,args);
 let position,probe,temporary;
 try{
  const result=await send('alpineDocumentEdge',[page,direction]);
  position=result?.success&&cursorPosition(result.data?.cursor,page);
  if(position)probe=await send('alpineCaretInsert',[...position.point,marker,true]);
 }finally{temporary=await editor.close();}
 if(!probe?.success||!temporary?.length||await markerOffset(pkg,text,temporary,marker)!==offset)return null;
 return {...position,offset};
}
// A missing glyph can have zero width. Verify the logical offset in
// disposable copies before and after the delete, even for repeated text.
async function tailOperation(bytes,steps,expected,marker){
 const editor=await state.engine.openDocument(copy(bytes),{inputFormat:state.format});
 let result,output;
 try{
  result=await state.engine._sendEditorOperation(editor.sessionId,'alpineTail',[state.page,steps,expected,marker]);
 }finally{output=await editor.close();}
 const position=result?.success&&cursorPosition(result.data?.cursor,state.page);
 return position&&output?.length?{position,output}:null;
}
async function tailPosition(bytes,pkg,text,offset,steps){
 const marker=crypto.randomUUID();
 if(text.includes(marker))return null;
 const probe=await tailOperation(bytes,steps,'',marker);
 return probe&&await markerOffset(pkg,text,probe.output,marker)===offset?probe.position:null;
}
async function stepCaret(snapshot,direction,erase,unit,extend=false,replacement=''){
 await caretTask(snapshot,replacement,()=>applyCaretStep(snapshot,direction,erase,unit,extend,replacement));
}
async function applyCaretStep(snapshot,direction,erase,unit,extend=false,replacement=''){
  if(state.bytes!==snapshot.source)throw Error('Bitte die Einfügestelle erneut wählen.');
  if(erase)checkSelectionEdit(snapshot,unit);
  const pageEdit=erase&&spansPages(snapshot);
  if(unit==='cut'){
   // Request the clipboard while the key gesture is still active. An
   // unavailable or rejected write must never reach the native delete.
   if(!erase||!snapshot.selection||replacement||extend)throw Error('Keine gültige Auswahl.');
   status('Auswahl wird in die Zwischenablage kopiert …');
   try{await navigator.clipboard.writeText(snapshot.selection.value);}
   catch{throw Error('Ausschneiden nicht möglich. Die Auswahl bleibt erhalten. Bitte die Browserberechtigung prüfen.');}
   if(!state.engine||snapshot!==pendingCaret||state.bytes!==snapshot.source)
    throw Error('Auswahl kopiert. Bitte die Position vor dem Löschen erneut prüfen.');
  }
  const pkg=await readPackage(state.bytes,state.format);checkEditable(pkg);
  const lines=pkg.paragraphs.map(p=>flatten(p,state.format));
  const text=lines.join('\n');
  const all=unit==='all';
  const word=unit==='word',paragraph=unit==='paragraph',documentEdge=unit==='document'||all;
  if(all){
   if(!text){status('Kein Dokumenttext zum Markieren.');return;}
   if(text.length>selectionLimit)throw Error('Gesamtauswahl bis '+selectionLimit+' UTF-16-Einheiten möglich. Bitte einen Teil markieren.');
   if(!simpleBodySelection(pkg.body,pkg.paragraphs,lines))
    throw Error('Gesamtauswahl nur in einfachen Textabsätzen möglich.');
   // Resolve the anchor on a copy. Do not move the live caret or expose
   // a partial selection if either document edge fails verification.
   const start=await documentPosition(pkg,text,-1);
   if(!start)throw Error('Dokumentanfang nicht eindeutig.');
   snapshot={...start,source:state.bytes};
  }
  const edge=direction<0?0:text.length;
  const edgeStatus=direction<0?'Einfügemarke am Dokumentanfang.':'Einfügemarke am Dokumentende.';
  if(snapshot.offset===undefined&&(!documentEdge||extend)){
   status('Einfügeposition wird geprüft …');
   const position=await resolveClick(pkg,text,snapshot.point,direction);
   if(!position)throw Error('Position nicht eindeutig. Bitte direkt in den Text klicken.');
   Object.assign(snapshot,position);
   layoutCaret();
  }
  if(documentEdge&&snapshot.offset===edge){
   if(snapshot.selection&&!extend)await revealCaret({point:snapshot.point,height:snapshot.height,offset:edge});
   status(snapshot.selection&&extend?'Textauswahl unverändert.':edgeStatus);
   return;
  }
  if(documentEdge&&!extend){
   const position=await documentPosition(pkg,text,direction);
   if(!position)throw Error('Dokumentrand nicht eindeutig. Bitte die gewünschte Stelle anklicken.');
   await revealCaret(position);
   status(edgeStatus);
   return;
  }
  const editing=erase&&snapshot.selection;
  const anchor=snapshot.selection?.anchor??{point:snapshot.point,height:snapshot.height,offset:snapshot.offset};
  if(!extend&&!erase&&snapshot.selection&&unit==='character'){
   const edge=(snapshot.offset-anchor.offset)*direction>0?snapshot:anchor;
   await revealCaret({point:edge.point,height:edge.height,offset:edge.offset});
   status('Auswahl aufgehoben.');return;
  }
  const atBreak=text[snapshot.offset+(direction<0?-1:0)]==='\n';
  if(paragraph&&erase&&!editing&&(atBreak||snapshot.offset===edge)){
   status('Absatzgrenze erreicht. Text unverändert.');
   return;
  }
  if(word&&erase&&!editing&&atBreak)
   throw Error('Wortweises Löschen endet an der Absatzgrenze. Zum Verbinden Rücktaste oder Entf ohne Strg verwenden.');
  // Explicit page starts are safe to visit, never to merge or select.
  const breaks=documentEdge||atBreak||snapshot.selection?.value.includes('\n')?
   bodyBreaks(pkg.body,pkg.paragraphs,lines,{navigationOnly:!erase&&!extend,selectionOnly:extend}):undefined;
  // Validate every intervening paragraph before asking LibreOffice to move.
  // Never substitute a partial jump for an unreachable document boundary.
  let target;
  if(documentEdge){
   target=selectionRange(text,snapshot.offset,edge,breaks);
   if(!target)throw Error('Dokumentrand nicht erreichbar. Bitte mit Strg und Pfeiltasten absatzweise navigieren.');
  }else if(editing)target={offset:snapshot.offset};
  else{
   const move=paragraph?paragraphTarget:word?wordTarget:adjacentText;
   target=move(text,snapshot.offset,direction,word&&erase?undefined:breaks);
  }
  if(!target)throw Error(paragraph?'Absatzsprung nicht möglich. Bitte die Position anklicken.':word?'Wortsprung an dieser Stelle nicht möglich. Bitte die Position anklicken.':'Absatzgrenze erreicht. Bitte die nächste Position anklicken.');
  if(extend&&target.offset===anchor.offset){
   await revealCaret(anchor);status('Auswahl aufgehoben.');return;
  }
  if(extend||editing){
   target=selectionRange(text,anchor.offset,target.offset,breaks);
   if(!target||editing&&target.value!==snapshot.selection.value)
    throw Error('Auswahl nicht eindeutig oder zu lang. Bitte einen kürzeren Bereich wählen.');
   direction=target.direction;
  }
  const start=editing?target.start:Math.min(snapshot.offset,target.offset);
  const plan=erase?replacementPlan(pkg,lines,start,target.value,replacement):null;
  if(erase&&!plan)throw Error('Absatzwechsel beim Ersetzen nur in einfachen Textabsätzen möglich.');
  const multiline=replacement.includes('\n');
  if(multiline||pageEdit)await verifyEndpoints(pkg,text,anchor,pageEdit?snapshot:null);
  const editor=await state.engine.openDocument(copy(state.bytes),{inputFormat:state.format});
  const origin=extend||editing?anchor:snapshot;
  // A backward selection starts typing on the earlier page. A replacement
  // can then flow forward, even beyond the original document's last page.
  const firstPage=replacement?Math.min(origin.point[0],snapshot.point[0]):origin.point[0];
  let result,modified;
  try{
   result=await state.engine._sendEditorOperation(editor.sessionId,'alpineCaretStep',
    [...origin.point,direction,target.value,erase,target.steps??1,replacement,'',firstPage,documentEdge]);
  }finally{modified=await editor.close();}
  const cursor=result?.data?.cursor;
  let position=replacement?insertionPosition(cursor,firstPage):
   erase&&!pageEdit?cursorPosition(cursor,state.page):stepPosition(cursor,origin.point[0],state.count,direction);
  // Kit may return the exact selection but no cursor callback for a
  // trailing grapheme. Reopen the candidate and verify its end with a
  // disposable marker. Never commit a rejected or mismatched selection.
  const singleDelete=erase&&!editing&&!replacement&&unit==='character';
  const missingCursor=singleDelete&&
   !target.value.includes('\n')&&result?.success===false&&cursor===null&&result.data.selectionVerified===true&&!result.error;
  let candidate;
  const missingEnd=missingCursor&&direction<0&&snapshot.offset===text.length&&state.page===state.count-1;
  let recovered=false;
  if(missingCursor&&direction>0){
   // Forward deletion keeps the insertion point. Confirm that the
   // original coordinate still addresses the exact same offset.
   candidate=await readPackage(modified,state.format);
   if(await probeOffset(modified,candidate,snapshot.point)===start){
    position={point:snapshot.point,height:snapshot.height};
    recovered=true;
   }
  }else if(missingEnd){
   candidate=await readPackage(modified,state.format);
   position=await documentPosition(candidate,plan.lines.join('\n'),1,modified);
  }
  // Discard any failed candidate. Retry only from the unchanged original,
  // within the last paragraph and the normal 500-unit selection limit.
  if(!position&&result?.success===false&&singleDelete&&direction<0&&
     state.page===state.count-1&&snapshot.offset<text.length&&target.value.length>1&&
     (result.error==='Character mismatch'||missingCursor)){
   const tail=selectionRange(text,text.length,snapshot.offset);
   if(tail&&await tailPosition(state.bytes,pkg,text,snapshot.offset,tail.steps)){
    const retry=await tailOperation(state.bytes,tail.steps,target.value,'');
    if(retry){
     modified=retry.output;
     candidate=await readPackage(modified,state.format);
     position=await tailPosition(modified,candidate,plan.lines.join('\n'),start,tail.steps);
     recovered=!!position;
    }
   }
  }
  if(!(result?.success||missingEnd||recovered)||!position)throw Error('Position nicht eindeutig. Bitte die gewünschte Stelle anklicken.');
  const pageChanged=position.point[0]!==state.page;
  const across=position.point[0]!==origin.point[0];
  const crossed=target.value.split('\n').length-1;
  // A native paragraph selection can end at an empty line or a page edge.
  // Confirm the position by inserting a marker into a disposable copy.
  if((all||crossed||pageChanged||across)&&!erase&&await probeOffset(state.bytes,pkg,position.point,{text})!==target.offset)
   throw Error('Absatzwechsel nicht eindeutig. Bitte die gewünschte Stelle anklicken.');
  if(extend){
   await revealCaret({...position,offset:target.offset,selection:{anchor,value:target.value,formatOnly:formatOnlyRange(pkg,lines,target),boxes:across?[]:selectionBoxes(cursor)}});
   status('Textauswahl geprüft.');
  }else if(erase){
   const after=candidate??await readPackage(modified,state.format);
   const paragraphs=comparableParagraphs(pkg,after,state.format,plan.lines.length);
   if(!paragraphs||paragraphs.some((p,i)=>flatten(p,state.format)!==plan.lines[i])||
      !sameStructure(pkg,after,plan.starts))
    throw Error('Änderung nicht eindeutig verifiziert. Arbeitskopie bleibt unverändert.');
   if((crossed||multiline||pageChanged)&&await probeOffset(modified,after,position.point)!==start+replacement.length)
    throw Error('Position nach Absatzänderung unklar. Arbeitskopie bleibt unverändert.');
   const next=await inspect(modified,state.format,position.point[0]);
   if(next.index!==position.point[0])throw Error('Zielseite unklar. Arbeitskopie bleibt unverändert.');
   remember();state.bytes=copy(modified);show(next);
   beginCaret({...position,offset:start+replacement.length});
   if(pageChanged)caretMarker.scrollIntoView({block:'center',inline:'nearest'});
   if(unit==='cut')status('Auswahl als Text ausgeschnitten und geprüft.');
   else if(editing)status(replacement?'Auswahl ersetzt und geprüft.':'Auswahl gelöscht und geprüft.');
   else status(crossed?'Absätze verbunden und geprüft.':paragraph?'Absatzbereich gelöscht und geprüft.':word?'Wortbereich gelöscht und geprüft.':'Zeichen am Cursor gelöscht und geprüft.');
  }else{
   await revealCaret({...position,offset:target.offset});
   status(pageChanged?'Einfügemarke auf Seite '+(state.page+1)+'.':crossed?'Einfügemarke im benachbarten Absatz.':paragraph?(direction<0?'Einfügemarke am Absatzanfang.':'Einfügemarke am Absatzende.'):word?'Einfügemarke wortweise verschoben.':'Einfügemarke um ein Zeichen verschoben.');
  }
}
function caretCommand(event){
 if(event.target!==$('caret-text')||event.target.value||!pendingCaret||event.altKey)return;
 if((event.ctrlKey||event.metaKey)&&!event.shiftKey&&event.key.toLowerCase()==='a')
  return [1,false,'all',true];
 if(event.metaKey)return;
 const key=event.key,paragraph=key==='ArrowUp'||key==='ArrowDown';
 if(event.ctrlKey&&(key==='Home'||key==='End'))
  return [key==='Home'?-1:1,false,'document',event.shiftKey];
 const erase=key==='Backspace'||key==='Delete';
 if(paragraph&&!event.ctrlKey||erase&&event.shiftKey)return;
 if(!paragraph&&!erase&&key!=='ArrowLeft'&&key!=='ArrowRight')return;
 return [['ArrowLeft','ArrowUp','Backspace'].includes(key)?-1:1,erase,
  paragraph?'paragraph':event.ctrlKey?'word':'character',event.shiftKey];
}
// A held key can generate several independently cancelable deletions.
// Keep the empty draft's undo history until the user moves the caret.
function protectClearedDraft(){
 if(!draftEdits)return false;
 status('Entwurf geleert. Mit Strg+Z wiederherstellen oder vor dem Bearbeiten im Dokument die Einfügemarke neu setzen.');
 return true;
}
// A delete while the worker is busy invalidates the intended position.
// Stop queued navigation and automatic submission together, on all keyboards.
function blockCaretQueue(){
 pendingMoves.length=0;
 movesBlocked=true;
 requestNext(null);
}
// Hardware deletion is handled at keydown. Virtual keyboards can send
// beforeinput alone. Never promote a draft edit or IME correction.
$('caret-text').addEventListener('beforeinput',event=>{
 const field=event.currentTarget;
 if(event.defaultPrevented||event.isComposing||composingDraft||
    field!==document.activeElement||field.value||!pendingCaret||!state.engine)return;
 const type=event.inputType;
 // Soft line breaks depend on the layout and cannot be inferred from XML.
 const deletion=/^delete(Content|Word|HardLine)(Backward|Forward)$/.exec(type);
 if(state.busy){
  // Even a non-cancelable deletion or a visual line boundary makes
  // queued positions unsafe. Never apply the deletion to the document.
  if(caretBatch&&(deletion||/^delete(?:SoftLine(?:Backward|Forward)|EntireSoftLine)$/.test(type))){
   if(event.cancelable)event.preventDefault();
   blockCaretQueue();
  }
  return;
 }
 if(!event.cancelable)return;
 if(type==='historyUndo'||type==='historyRedo'){
  // An empty textarea can still have undoable edits after clearing a draft.
  // Leave those to the browser just as for Ctrl+Z and Ctrl+Y.
  const redo=type==='historyRedo';
  if(draftEdits||pendingCaret.source!==state.bytes||!historyStacks(redo)[0].length)return;
  event.preventDefault();
  historyShortcut(redo);
  return;
 }
 if(!deletion)return;
 event.preventDefault();
 if(protectClearedDraft())return;
 const unit=deletion[1]==='HardLine'?'paragraph':deletion[1]==='Word'?'word':'character';
 stepCaret(pendingCaret,deletion[2]==='Backward'?-1:1,true,unit);
});
caretForm.addEventListener('keydown',event=>{
 if(composingDraft||event.isComposing||event.keyCode===229)return;
 const command=caretCommand(event);
 // Keep select-all ordered with pending moves. A repeat or a cleared
 // draft must not select the document underneath the input field.
 if(command?.[2]==='all'&&(event.repeat||protectClearedDraft())){
  event.preventDefault();
  return;
 }
 if(state.busy){
  if(caretBatch&&command){
   event.preventDefault();
   // Never defer a destructive key. On overflow, discard outstanding
   // steps and require manual confirmation instead of guessing a target.
   if(command[1]||pendingMoves.length>=maxPendingMoves||movesBlocked){
    blockCaretQueue();
    return;
   }
   pendingMoves.push(command);
   requestNext(null);
   return;
  }
  if(event.key==='Enter'&&(event.ctrlKey||event.metaKey)){
   event.preventDefault();
   if(caretBatch&&!event.repeat&&event.target===$('caret-text')&&event.target.value)
    requestNext(event.target.value);
  }
  if(event.key==='Escape'&&caretBatch){
   event.preventDefault();
   const cancelled=pendingMoves.length;
   pendingMoves.length=0;requestNext(null);
   if(cancelled&&submittedDraft&&$('caret-text').value)recovery.changed();
  }
  return;
 }
 if(event.key==='Escape'){
  event.preventDefault();
  if(!event.repeat)cancelDraft(caretForm,closeCaret);
  return;
 }
 if(event.target===$('caret-text')&&pendingCaret?.selection&&
    (event.ctrlKey||event.metaKey)&&!event.altKey&&!event.shiftKey){
  const kind=formatKeys.get(event.key.toLowerCase());
  if(kind){
   event.preventDefault();
   if(!event.target.value&&protectClearedDraft())return;
   if(!event.repeat)formatSelection(kind);
   return;
  }
 }
 if(event.target===$('caret-text')&&!event.target.value&&pendingCaret?.selection&&
    pendingCaret.source===state.bytes&&(event.ctrlKey||event.metaKey)&&!event.altKey&&!event.shiftKey&&
    ['c','x'].includes(event.key.toLowerCase())){
  event.preventDefault();
  // A second cut after cutting the draft must neither replace the
  // clipboard nor remove the selection underneath the empty field.
  if(protectClearedDraft())return;
  if(!event.repeat){
   const snapshot=pendingCaret;
   if(event.key.toLowerCase()==='x'){
    stepCaret(snapshot,0,true,'cut');
    return;
   }
   copySelection(snapshot);
  }
  return;
 }
 if(command){
  event.preventDefault();
  if(command[1]&&protectClearedDraft())return;
  if(!event.repeat)stepCaret(pendingCaret,...command);
  return;
 }
 if(event.key==='Enter'&&(event.ctrlKey||event.metaKey)){event.preventDefault();caretForm.requestSubmit();}
});
// Narrow, fail-closed one-character deletion in a UNIQUE clicked word.
// A LOK single-click cursor can give an empty selection after CharRightSel
// in the pinned WASM build. Do not claim arbitrary caret Backspace/Delete.
// Reuse the independently tested native literal-selection and replacement
// primitive. The buttons deliberately name exact edge-of-word semantics.
async function deleteAtCaret(direction){
 const snapshot=pendingCaret;
 if(!snapshot||state.busy||!state.engine)return;
 await task(async()=>{
  if(state.bytes!==snapshot.source)throw Error('Das Dokument wurde inzwischen geändert. Bitte erneut klicken.');
  const before=await readPackage(state.bytes,state.format);checkEditable(before);
  const old=before.paragraphs.map(p=>flatten(p,state.format));
  const text=old.join('\n');
  // Resolve the clicked word on an unmodified native document.
  const editor=await state.engine.openDocument(copy(state.bytes),{inputFormat:state.format});
  let result;
  try{result=await state.engine._sendEditorOperation(editor.sessionId,'alpineSelectAt',snapshot.point);}
  finally{await editor.close();}
  const word=result?.data?.text;
  if(!result?.success||typeof word!=='string'||[...word].length<2||word.length>500||
     /[\r\n\t]/.test(word)||count(text,word)!==1)
   throw Error('Bitte ein eindeutiges Wort mit mindestens zwei Zeichen anklicken.');
  const offset=text.indexOf(word);
  if(offset<0||offset>3000)throw Error('Dieses Wort liegt außerhalb des nativen Bearbeitungsbereichs.');
  const replacement=removeEdge(word,direction==='backspace');
  const expected=text.slice(0,offset)+replacement+text.slice(offset+word.length);
  const check=(oldPkg,changedPkg)=>{
   const newer=changedPkg.paragraphs.map(p=>flatten(p,state.format));
   const changedIndices=old.map((v,i)=>v!==newer[i]?i:-1).filter(i=>i>=0);
   return newer.length===old.length&&changedIndices.length===1&&
     newer.join('\n')===expected;
  };
  await nativeTransform('alpineReplaceFirst',[word,replacement,searchSteps(text,word)],expected,check,{pkg:before,keepParagraphs:true});
  status('Ein Zeichen des angeklickten Wortes nativ gelöscht und verifiziert.');
 });
}
$('caret-backspace').onclick=()=>deleteAtCaret('backspace');
$('caret-delete').onclick=()=>deleteAtCaret('delete');

// A new document is an ordinary minimal ODT package, not an app-specific file.
const newDoc=document.createElement('button');newDoc.textContent='Neues Textdokument';newDoc.disabled=true;$('init').after(newDoc);
newDoc.onclick=()=>task(async()=>{
 const zip=new JSZip();
 zip.file('mimetype','application/vnd.oasis.opendocument.text',{compression:'STORE'});
 zip.file('content.xml','<?xml version="1.0" encoding="UTF-8"?><office:document-content xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0" office:version="1.2"><office:body><office:text><text:p/></office:text></office:body></office:document-content>');
 zip.file('META-INF/manifest.xml','<?xml version="1.0" encoding="UTF-8"?><manifest:manifest xmlns:manifest="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0" manifest:version="1.2"><manifest:file-entry manifest:full-path="/" manifest:media-type="application/vnd.oasis.opendocument.text"/><manifest:file-entry manifest:full-path="content.xml" manifest:media-type="text/xml"/></manifest:manifest>');
 const bytes=await zip.generateAsync({type:'uint8array',compression:'DEFLATE'});
 await open(new File([bytes],'Textdokument.odt',{type:'application/vnd.oasis.opendocument.text'}));status('Neues Textdokument erstellt.');
});
const append=document.createElement('button');append.textContent='Text am Ende einfügen';append.disabled=true;nativeLiteral.after(append);
async function nativeTransform(method,args,expected,verify,{objects=sameStructure,pkg,keepParagraphs=false}={}){
 pkg??=await readPackage(state.bytes,state.format);
 checkEditable(pkg);
 const editor=await state.engine.openDocument(copy(state.bytes),{inputFormat:state.format});
 let result,modified;try{result=await state.engine._sendEditorOperation(editor.sessionId,method,args);}finally{modified=await editor.close();}
 if(!result?.success||!modified?.length)throw Error('Native Operation fehlgeschlagen: '+JSON.stringify(result??null).slice(0,600));
 const after=await readPackage(modified,state.format);
 const paragraphs=keepParagraphs?comparableParagraphs(pkg,after,state.format,pkg.paragraphs.length):after.paragraphs;
 if(!paragraphs||paragraphs.map(p=>flatten(p,state.format)).join('\n')!==expected||
    !objects(pkg,after)||!verify(pkg,{...after,paragraphs}))throw Error('Native Änderung konnte nicht eindeutig verifiziert werden. Arbeitskopie unverändert.');
 if(caretBatch)return finishInsertion(modified,after,insertionPosition(result.data?.cursor,state.page),expected.length);
 const next=await inspect(modified,state.format,state.page);
 remember();state.bytes=copy(modified);show(next);
}
append.onclick=()=>task(async()=>{
 const value=$('replacement').value;if(!value||/[\r\n\t]/.test(value))throw Error('Bitte Text unter Ersetzen durch eingeben.');
 const before=await extract(state.bytes);
 await nativeTransform('alpineAppendText',[value,before===''],before?before+'\n'+value:value,()=>true);
 status('Native Texteingabe verifiziert.');
});
// Native bounded multi-paragraph input with an independently verified export.
const paragraphTools=document.createElement('div');
paragraphTools.className='backup-tools';
paragraphTools.innerHTML='<h2>Mehrere Absätze schreiben (Vorschau)</h2><label for="paragraph-input">Neue Absätze (2–15 Zeilen)</label><textarea id="paragraph-input" rows="4" maxlength="3000" spellcheck="true" placeholder="Erster Absatz&#10;Zweiter Absatz"></textarea><button id="append-paragraphs" disabled>Absätze nativ einfügen</button><p class="note">Fügt mehrere Absätze am Dokumentende ein. Das Ergebnis wird vor der Übernahme unabhängig geprüft.</p>';
append.after(paragraphTools);
$('append-paragraphs').onclick=()=>task(async()=>{
 const value=$('paragraph-input').value.replace(/\r\n?/g,'\n'),lines=value.split('\n');
 if(lines.length<2||lines.length>15||lines.some(line=>!line||line.length>500)||value.length>3000)throw Error('Bitte 2 bis 15 nichtleere Absätze mit höchstens 500 Zeichen pro Absatz eingeben.');
 const before=await extract(state.bytes),expected=before?before+'\n'+lines.join('\n'):lines.join('\n');
 await nativeTransform('alpineAppendParagraphs',[lines,before===''],expected,()=>true);
 $('paragraph-input').value='';
 status('Native Mehrabsatzeingabe verifiziert.');
});
// Verify direct DOCX properties across the entire body, independently of
// the worker's native selection, including text outside the target range.
function directFlags(pkg,text){
 const result=new Uint8Array(text.length);
 let offset=0;
 for(const p of pkg.paragraphs){
  const first=offset;
  for(const t of p.getElementsByTagNameNS(WORD,'*')){
   if(!['t','br','cr','tab'].includes(t.localName))continue;
   if(t.localName==='tab'&&t.parentElement?.localName==='tabs')continue;
   const run=t.parentElement;
   if(run?.namespaceURI!==WORD||run.localName!=='r')throw Error('Komplexer Textblock.');
   const props=[...run.children].find(n=>n.namespaceURI===WORD&&n.localName==='rPr');
   let bits=0;
   for(const prop of props?.children??[]){
    if(prop.namespaceURI!==WORD)continue;
    const value=prop.getAttributeNS(WORD,'val');
    if(['false','0','off','none'].includes(value))continue;
    if(prop.localName==='b')bits|=1;
    if(prop.localName==='i')bits|=2;
    if(prop.localName==='u')bits|=4;
   }
   const value=flatten(t,'docx');
   if(!text.startsWith(value,offset))throw Error('Komplexe Absatzstruktur.');
   result.fill(bits,offset,offset+value.length);
   offset+=value.length;
  }
  if(offset-first!==flatten(p,'docx').length)throw Error('Formatprüfung nur für einfache DOCX-Absätze.');
  offset++;
 }
 if(offset!==text.length+1)throw Error('Absatzgrenzen nicht eindeutig.');
 return result;
}
// Kit stores direct formatting of a whole paragraph on its automatic
// paragraph style. An explicit normal span must override that attribute.
function odtFlags(pkg,text){
 const style='urn:oasis:names:tc:opendocument:xmlns:style:1.0';
 const fo='urn:oasis:names:tc:opendocument:xmlns:xsl-fo-compatible:1.0';
 const unsupported=()=>Error('Formatprüfung nur für einfache ODT-Absätze und direkte Zeichenstile.');
 const spans=new Map(),paragraphs=new Map();
 for(const node of pkg.xml.getElementsByTagNameNS(style,'style')){
  const family=node.getAttributeNS(style,'family');
  if(family!=='text'&&family!=='paragraph')continue;
  const styles=family==='text'?spans:paragraphs;
  const name=node.getAttributeNS(style,'name');
  if(!name||styles.has(name))throw unsupported();
  const attrs=node.getElementsByTagNameNS(style,'text-properties')[0];
  const parent=node.getAttributeNS(style,'parent-style-name');
  if(parent&&!(family==='paragraph'&&parent==='Standard')){
   styles.set(name,null);continue;
  }
  let bits=0,mask=0;
  for(const [ns,key,on,off,bit] of [[fo,'font-weight','bold','normal',1],
      [fo,'font-style','italic','normal',2],[style,'text-underline-style','solid','none',4]]){
   const value=attrs?.getAttributeNS(ns,key);
   if(value==null)continue;
   if(value!==on&&value!==off){bits=null;break;}
   if(value===on)bits|=bit;
   mask|=bit;
  }
  styles.set(name,bits===null?null:{bits,mask});
 }
 const result=new Uint8Array(text.length);
 let offset=0;
 function add(node,bits){
  // Kit records automatic page boundaries as empty layout hints.
  if(node.namespaceURI===ODF&&node.localName==='soft-page-break'&&!node.hasChildNodes()&&!node.attributes.length)return;
  if(node.nodeType!==3&&(node.namespaceURI!==ODF||!['s','line-break','tab'].includes(node.localName)))throw unsupported();
  const value=flatten(node,'odt');
  if(!text.startsWith(value,offset))throw unsupported();
  result.fill(bits,offset,offset+value.length);
  offset+=value.length;
 }
 for(const p of pkg.paragraphs){
  const name=p.getAttributeNS(ODF,'style-name');
  const base=paragraphs.has(name)?paragraphs.get(name)?.bits:0;
  if(base==null)throw unsupported();
  for(const node of p.childNodes){
   if(node.namespaceURI===ODF&&node.localName==='span'){
    const span=spans.get(node.getAttributeNS(ODF,'style-name'));
    if(!span)throw unsupported();
    for(const child of node.childNodes)add(child,(base&~span.mask)|span.bits);
   }else add(node,base);
  }
  offset++;
 }
 if(offset!==text.length+1)throw unsupported();
 return result;
}
// Validate both workflows against the full body, including unaffected
// attributes outside the selection and runs with mixed initial styles.
function formatVerifier(pkg,paragraphs,text,start,value,kind){
 const flagsFor=state.format==='odt'?odtFlags:directFlags;
 const expected=toggledFlags(flagsFor(pkg,text),start,value.length,kind,value);
 if(!expected)throw Error('Ungültige Auswahl für diese Formatierung.');
 return (_,after)=>{
  if(after.paragraphs.length!==paragraphs.length||
     after.paragraphs.some((p,i)=>flatten(p,state.format)!==paragraphs[i]))return false;
  const actual=flagsFor(after,text);
  return expected.every((bits,i)=>bits===actual[i]);
 };
}
function formatSelection(kind){
 const snapshot=pendingCaret;
 return task(async()=>{
  if(!snapshot?.selection||snapshot.source!==state.bytes)
   throw Error('Bitte Text erneut markieren.');
  const pkg=await readPackage(state.bytes,state.format);
  checkSelectionEdit(snapshot,'format');
  const paragraphs=pkg.paragraphs.map(p=>flatten(p,state.format));
  const text=paragraphs.join('\n');
  const {anchor,value}=snapshot.selection;
  const breaks=value.includes('\n')?bodyBreaks(pkg.body,pkg.paragraphs,paragraphs,{selectionOnly:true}):undefined;
  const target=selectionRange(text,anchor.offset,snapshot.offset,breaks);
  if(!target||target.value!==value)throw Error('Auswahl nicht eindeutig.');
  const verify=formatVerifier(pkg,paragraphs,text,target.start,value,kind);
  if(spansPages(snapshot))await verifyEndpoints(pkg,text,anchor,snapshot);
  await nativeTransform('alpineCaretStep',[...anchor.point,target.direction,value,false,target.steps,'',kind],text,verify,{pkg,keepParagraphs:true});
  status('Auswahl formatiert und geprüft. Zum Weiterschreiben die neue Position anklicken.');
 }).then(()=>{if(pendingCaret&&!state.busy)$('caret-text').focus({preventScroll:true});});
}
const formatKeys=new Map();
const selectionTools=document.createElement('div');
selectionTools.hidden=true;selectionTools.id='selection-tools';
selectionTools.setAttribute('role','group');
selectionTools.setAttribute('aria-label','Auswahl formatieren');
selectedText.after(selectionTools);
const fmtBar=document.createElement('div');fmtBar.className='exports';
for(const [kind,label] of [['bold','Fett'],['italic','Kursiv'],['underline','Unterstrichen']]){
 const b=document.createElement('button');b.textContent=label;b.dataset.nativeFormat=kind;b.disabled=true;fmtBar.append(b);
 const tool=document.createElement('button');tool.type='button';tool.textContent=label;
 const shortcut={bold:'B',italic:'I',underline:'U'}[kind];
 formatKeys.set(shortcut.toLowerCase(),kind);
 tool.title=label+' (Strg+'+shortcut+')';
 tool.setAttribute('aria-keyshortcuts','Control+'+shortcut+' Meta+'+shortcut);
 tool.dataset.selectionFormat=kind;tool.onclick=()=>formatSelection(kind);
 selectionTools.append(tool);
 b.onclick=()=>pendingCaret?.selection?formatSelection(kind):task(async()=>{
  const find=$('find').value;
  const pkg=await readPackage(state.bytes,state.format);
  const paragraphs=pkg.paragraphs.map(p=>flatten(p,state.format));
  const text=paragraphs.join('\n'),start=text.indexOf(find);
  if(!find||/[\r\n\t]/.test(find)||start<0||start!==text.lastIndexOf(find))
   throw Error('Bitte eindeutigen Text unter Text suchen eingeben.');
  const offset=searchSteps(text,find);
  if(find.length>selectionLimit||offset>3000)throw Error('Bitte den Text direkt im Dokument markieren.');
  const verify=formatVerifier(pkg,paragraphs,text,start,find,kind);
  await nativeTransform('alpineFormatText',[find,offset,kind],text,verify,{pkg,keepParagraphs:true});
  status('Native Schriftformatierung verifiziert.');
 });
}
append.after(fmtBar);
// Images are inserted at the document end. Drag/resize remains a later native task.
const imageLabel=document.createElement('label');imageLabel.htmlFor='native-image';imageLabel.textContent='Bild am Dokumentende einfügen (PNG/JPEG)';
const imageInput=document.createElement('input');imageInput.id='native-image';imageInput.type='file';imageInput.accept='image/png,image/jpeg';imageInput.disabled=true;
fmtBar.after(imageLabel,imageInput);
imageInput.onchange=()=>{const file=imageInput.files[0];imageInput.value='';if(!file)return;task(async()=>{
 if(file.size===0||file.size>5*1024*1024)throw Error('PNG/JPEG bis 5 MB wählen.');
 const bytes=new Uint8Array(await file.arrayBuffer());let mime='';
 if(bytes.length>8&&[137,80,78,71,13,10,26,10].every((v,i)=>bytes[i]===v))mime='image/png';
 if(bytes[0]===255&&bytes[1]===216&&bytes[2]===255)mime='image/jpeg';
 if(!mime)throw Error('Ungültiges PNG/JPEG.');
 // The file extension and magic bytes alone do not prove a valid picture.
 // Decode in the browser before handing it to the native WASM engine. Keep
 // the original encoded PNG/JPEG bytes; never re-encode private pictures.
 let decoded;
 try{
  decoded=await createImageBitmap(new Blob([bytes],{type:mime}));
  if(!decoded.width||!decoded.height||decoded.width>10000||decoded.height>10000||
     decoded.width*decoded.height>16000000)
   throw Error('Bildabmessungen überschreiten das sichere Limit (16 Megapixel).');
 }catch(e){throw Error('Bild ist beschädigt, nicht dekodierbar oder zu groß: '+(e?.message||String(e)));}
 finally{decoded?.close();}
 const before=await extract(state.bytes);
 const imageTag=state.format==='docx'?'drawing':'image';
 await nativeTransform('alpineInsertImage',[bytes,mime],before,(_,p)=>Object.keys(p.zip.files).some(n=>state.format==='docx'?/^word\/media\//.test(n):/^Pictures\//.test(n)),{objects:(p,q)=>{
  const old=objectSignature(p).split(',').filter(Boolean),next=objectSignature(q).split(',').filter(Boolean);
  old.push(imageTag);requireSameStructure(p,q);
  return old.sort().join(',')===next.sort().join(',');
 }});
 status('Natives Bild eingefügt und Dateistruktur verifiziert.');
});};
// A single opt-in local backup slot; no cloud transfer.
const backupBar=document.createElement('div');backupBar.className='backup-tools';
backupBar.innerHTML='<h2>Lokale Sicherung</h2><p class="note">Alle Writer-Tabs teilen sich eine manuelle Sicherung. Sie ist von der automatischen Sicherung getrennt. Beim Löschen der Browserdaten gehen beide verloren.</p><button id="backup-save" disabled>Arbeitskopie sichern</button><button id="backup-restore" disabled>Sicherung öffnen</button><button id="backup-delete" disabled>Sicherung löschen</button>';
$('reset').after(backupBar);
const autoBar=document.createElement('div');
autoBar.className='backup-tools';
autoBar.innerHTML='<h2>Automatische lokale Sicherung</h2><label><input id="autosave-toggle" type="checkbox"> Nach Änderungen automatisch in diesem Browser sichern</label><p class="note">Freiwillig. Alle Writer-Tabs teilen sich eine automatische Sicherung. Sie wird nur lokal gespeichert, kann durch Löschen der Browserdaten verloren gehen und ersetzt keinen Dateiexport.</p><p id="autosave-state" class="note" role="status">Automatische Sicherung ausgeschaltet.</p><button id="autosave-retry" hidden>Automatische Sicherung erneut versuchen</button><button id="autosave-restore" disabled>Automatische Sicherung öffnen</button><button id="autosave-delete" disabled>Automatische Sicherung löschen</button>';
backupBar.after(autoBar);
// Portable file backups survive clearing browser storage and changing devices.
// This binary container is versioned, bounded, and checksummed. It is not
// encrypted or digitally signed; users should protect downloaded files.
const portableBar=document.createElement('div');
portableBar.className='backup-tools';
portableBar.innerHTML='<h2>Portable Sicherungsdatei</h2><p class="note">Original und Arbeitskopie in einer .alpinebackup-Datei speichern. Ohne Cloud. Die Datei enthält unverschlüsselte Dokumentdaten – sicher aufbewahren.</p><button id="backup-download" disabled>Portable Sicherung herunterladen</button><label for="backup-import">Portable Sicherung öffnen</label><input id="backup-import" type="file" accept=".alpinebackup" disabled>';
autoBar.after(portableBar);
$('backup-download').onclick=()=>task(async()=>{
 const {file,name}=await packBackup(state);
 const url=URL.createObjectURL(file);
 const link=document.createElement('a');
 link.href=url;
 link.download=(state.name.replace(/\.[^.]+$/,'').replace(/[^a-zA-Z0-9._-]+/g,'-').slice(0,100)||'AlpineWriter')+'.alpinebackup';
 link.click();setTimeout(()=>URL.revokeObjectURL(url),60000);
 status(name===state.name?'Download der portablen Sicherung angefordert.':'Download angefordert. Der Dokumentname in der Sicherung wurde auf '+name+' geändert.');
});
$('backup-import').onchange=event=>{
 const file=event.target.files?.[0];event.target.value='';
 if(!file)return;
 task(async()=>{
  const {metadata,original,working,legacy}=await unpackBackup(file);
  // Neither original nor working copy is trusted just because its checksum
  // matches: apply the same ZIP/XML limits as ordinary Office imports.
  await readPackage(original,metadata.format);
  await readPackage(working,metadata.format);
  const next=await inspect(working,metadata.format,state.page);
  replaceDocument(metadata.name,metadata.format,original,working,next);
  status(legacy?'Portable Sicherung geöffnet. Älteres Format ohne Prüfsumme für den Dateinamen.':'Portable Sicherung geöffnet.');
 });
};

// A tab owns only the last snapshot it saved or explicitly restored. Starting
// the engine (including recovery after a timeout) never claims an existing slot.
const savedRevision={working:null,autosave:null};
function restoreTarget(){
 const word=!!pendingPoint,point=word?pendingPoint:pendingCaret;
 const field=$(word?'inline-text':'caret-text');
 const ready=()=>point&&!copyOnlyRange(point)&&!point.selection?.formatOnly&&point.source===state.bytes&&state.engine&&!state.busy&&
  !caretBatch&&!composingDraft&&!composingWord&&!pendingMoves.length&&
  (word?pendingPoint===point&&state.page===point.point[0]&&!point.edited&&!inline.hidden&&field.value===point.word:
   pendingCaret===point&&state.page===point.point[0]&&!point.compositionStarted&&!draftEdits&&!field.value&&!caretForm.hidden);
 if(!ready())return null;
 return async record=>{
  if(!ready())return 'Die Eingabe hat sich geändert. Entwurf nicht geladen.';
  if(state.format!==record.format||state.bytes.length!==record.bytes.length||
     !state.bytes.every((byte,i)=>byte===record.bytes[i]))
   return 'Andere Arbeitskopie. Bitte die Arbeitskopie aus der Entwurfs-ZIP öffnen.';
  const target=word?{kind:'word',page:state.page+1,word:point.word}:
   point.selection?{kind:'selection',page:state.page+1,point}:{kind:'insert',page:state.page+1,offset:point.offset};
  if(record.note===unconfirmedPosition)return unconfirmedPosition;
  const saved=target.kind==='insert'&&insertionTarget(record.note);
  // A click is only an approximate position. Resolve it on a disposable
  // document and recheck the original target after the worker returns.
  if(saved&&saved.page===target.page&&target.offset===undefined){
   const ok=await task(async()=>{
    const pkg=await readPackage(state.bytes,state.format);
    checkEditable(pkg);
    target.offset=await probeOffset(state.bytes,pkg,point.point);
    status('Einfügestelle für den Entwurf geprüft.');
   },caretForm);
   if(!ok||target.offset===null)return 'Einfügestelle unklar. Bitte die Position mit den Pfeiltasten prüfen.';
   if(!ready())return 'Die Eingabe hat sich geändert. Entwurf nicht geladen.';
  }
  if(!matchesDraft(record,target)){
   if(saved){
    const current=target.offset===undefined?'':' Aktuelle UTF-16-Position '+target.offset+'.';
    return 'Entwurf passt nicht zur Einfügestelle. Gesichert auf Seite '+saved.page+
     ' an UTF-16-Position '+saved.offset+'.'+current+' Bitte die ursprüngliche Stelle wählen.';
   }
   return 'Entwurf passt nicht zur Einfügestelle, Auswahl oder zum gewählten Wort. Bitte die ZIP-Datei prüfen.';
  }
  const prompt=word?'Entwurf für „'+point.word+'“ auf Seite '+target.page+' zur Prüfung laden?':
   point.selection?'Entwurf für die markierte Auswahl auf '+selectionPages(target.page,point)+' zur Prüfung laden?':
   saved?record.note+'. Geprüfte Position stimmt überein. Text zur Prüfung laden?':
   record.note+'. Genaue Position nicht gespeichert. Text an der gewählten Stelle auf Seite '+target.page+' zur Prüfung laden?';
  if(!confirm(prompt+' Das Dokument bleibt zunächst unverändert.'))return 'Laden abgebrochen.';
  // Pin the verified offset for the actual insertion and later backups.
  if(saved)point.offset=saved.offset;
  field.value=record.text;
  if(word)point.edited=true;
  else draftEdits++;
  field.focus();
  field.setSelectionRange(field.value.length,field.value.length);
  updateRescue();
  return word?'Entwurf geladen. Wort und Ersatz vor dem Übernehmen prüfen.':
   point.selection?'Entwurf geladen. Auswahl und Ersatz vor dem Übernehmen prüfen.':
   'Entwurf geladen. Position und Text vor dem Einfügen prüfen.';
 };
}
const recovery=installRecovery({JSZip,restoreTarget,after:autoBar,db:backupDB,snapshot:()=>recoverySnapshot(true),
 composing:()=>composingWord||composingDraft,
 download:downloadRescue,validate:readPackage,revision:revisionOf});
for(const id of ['caret-text','inline-text']){
 // Repeated intermediate suggestions must not restart the debounce timer.
 $(id).addEventListener('input',()=>{
  if(!composingDraft&&!composingWord)recovery.changed();
 });
 for(const type of ['compositionstart','compositionend'])
  $(id).addEventListener(type,recovery.changed);
}
function revisionOf(draft){
 if(draft===undefined)return null;
 if(typeof draft?.digest==='string'&&draft.digest)return draft.digest;
 // Older snapshots have no digest. Retain their bytes only until the first write.
 return {legacy:draft};
}
function matchesRevision(draft,expected){
 if(expected===null||typeof expected==='string')return revisionOf(draft)===expected;
 const prior=expected.legacy;
 const same=(a,b)=>a instanceof Uint8Array&&b instanceof Uint8Array&&a.length===b.length&&a.every((v,i)=>v===b[i]);
 return !draft?.digest&&draft?.name===prior.name&&draft?.format===prior.format&&
  same(draft?.bytes,prior.bytes)&&same(draft?.original,prior.original);
}
async function confirmRevision(key,action){
 const current=await backupDB('get',undefined,key);
 const label=key==='working'?'manuelle':'automatische';
 if(!matchesRevision(current,savedRevision[key])&&!confirm(current===undefined?
   'Die '+label+' Sicherung wurde zwischenzeitlich gelöscht. Trotzdem fortfahren?':
   'Die '+label+' Sicherung stammt aus einem anderen Tab oder einer früheren Sitzung. Diese Sicherung wirklich '+action+'?'))
  throw Error('Vorgang abgebrochen. Die Arbeitskopie bleibt erhalten.');
 return revisionOf(current);
}
function backupDB(op,value,key='working',expected){return new Promise((resolve,reject)=>{
 const request=indexedDB.open('alpineoffice-writer-lab',1);
 let blocked=false;
 request.onupgradeneeded=()=>{
  if(blocked)request.transaction.abort();
  else request.result.createObjectStore('drafts');
 };
 request.onerror=()=>reject(request.error);
 request.onblocked=()=>{
  blocked=true;
  reject(Error('Lokale Sicherung wird in einem anderen Fenster verwendet.'));
 };
 request.onsuccess=()=>{
  const db=request.result;
  // A blocked open can still finish after its caller has reported failure.
  if(blocked){db.close();return;}
  try{
   const tx=db.transaction('drafts',op==='get'?'readonly':'readwrite');
   const store=tx.objectStore('drafts');
   let req,failure;
   tx.oncomplete=()=>{
    db.close();
    // Aborted transactions must never advance either tab-local revision.
    if(op!=='get'&&key!=='pending')savedRevision[key]=revisionOf(value);
    resolve(req.result);
   };
   tx.onabort=()=>{db.close();reject(failure||tx.error||Error('Lokale Speicherung abgebrochen.'));};
   const write=()=>op==='put'?store.put(value,key):store.delete(key);
   if(op==='get')req=store.get(key);
   else{
    // Compare and change inside one readwrite transaction, even after confirmation.
    const read=store.get(key);
    read.onsuccess=()=>{
     if(!matchesRevision(read.result,expected)){
      failure=Error(key==='working'?
       'Die manuelle Sicherung hat sich zwischenzeitlich geändert. Vorgang abgebrochen. Bitte erneut prüfen.':
       'Andere automatische Sicherung erkannt. Bitte die Arbeitskopie herunterladen oder die Sicherung ausdrücklich ersetzen.');
      failure.name='BackupConflict';
      tx.abort();return;
     }
     try{req=write();}catch(error){failure=error;tx.abort();}
    };
   }
  }catch(error){db.close();reject(error);}
 };
});}
$('backup-save').onclick=()=>task(async()=>{
 await backupDB('put',await sealDraft(state),'working',await confirmRevision('working','ersetzen'));
 status('Arbeitskopie lokal gesichert.');
});
$('backup-restore').onclick=()=>task(async()=>{
 const draft=await backupDB('get');
 if(!draft||!['docx','odt'].includes(draft.format)||!(draft.bytes instanceof Uint8Array)||!(draft.original instanceof Uint8Array)||typeof draft.name!=='string')throw Error('Keine gültige lokale Sicherung.');
 await verifyDraft(draft);
 await readPackage(draft.bytes,draft.format);await readPackage(draft.original,draft.format);
 const next=await inspect(draft.bytes,draft.format);
 replaceDocument(draft.name,draft.format,draft.original,draft.bytes,next);
 savedRevision.working=revisionOf(draft);
 status('Lokale Sicherung geöffnet.');
});
$('backup-delete').onclick=()=>task(async()=>{
 await backupDB('delete',undefined,'working',await confirmRevision('working','löschen'));
 status('Lokale Sicherung gelöscht.');
});

async function automaticBackup(expected=savedRevision.autosave){
 const note=$('autosave-state'),retry=$('autosave-retry');
 autosavePending=true;retry.hidden=true;
 note.textContent='Automatische Sicherung läuft …';
 try{
  const next=await sealDraft(state);
  await backupDB('put',next,'autosave',expected);
  autosavePending=false;
  note.textContent='Arbeitskopie automatisch lokal gesichert.';
 }catch(error){
  retry.hidden=false;
  note.textContent='Aktuelle Arbeitskopie nicht automatisch gesichert. '+(error.name==='BackupConflict'?
   'Sicherungskonflikt. Erneut versuchen, um das Ersetzen zu bestätigen, oder Arbeitskopie herunterladen.':
   'Bitte erneut versuchen oder herunterladen.');
  throw error;
 }
}
$('autosave-retry').onclick=()=>task(async()=>{
 await automaticBackup(await confirmRevision('autosave','ersetzen'));
 status('Automatische Sicherung aktualisiert.');
});
$('autosave-toggle').onchange=()=>{
 const toggle=$('autosave-toggle');
 if(toggle.checked&&keepDraft()){toggle.checked=false;return;}
 if(!toggle.checked&&autosavePending)return;
 $('autosave-retry').hidden=true;
 $('autosave-state').textContent=toggle.checked?'Automatische Sicherung eingeschaltet.':'Automatische Sicherung ausgeschaltet.';
 if(toggle.checked&&state.bytes)task(async()=>{
  await automaticBackup();
  status('Automatische Sicherung eingeschaltet.');
 });
};
$('autosave-restore').onclick=()=>task(async()=>{
 const draft=await backupDB('get',undefined,'autosave');
 if(!draft||!['docx','odt'].includes(draft.format)||!(draft.bytes instanceof Uint8Array)||!(draft.original instanceof Uint8Array)||typeof draft.name!=='string')throw Error('Keine gültige automatische Sicherung.');
 await verifyDraft(draft);
 await readPackage(draft.bytes,draft.format);await readPackage(draft.original,draft.format);
 const next=await inspect(draft.bytes,draft.format);
 replaceDocument(draft.name,draft.format,draft.original,draft.bytes,next);
 savedRevision.autosave=revisionOf(draft);
 $('autosave-retry').hidden=true;
 $('autosave-state').textContent='Automatische Sicherung geöffnet.';
 status('Automatische Sicherung geöffnet.');
});
$('autosave-delete').onclick=()=>task(async()=>{
 await backupDB('delete',undefined,'autosave',await confirmRevision('autosave','löschen'));
 $('autosave-retry').hidden=!autosavePending;
 $('autosave-state').textContent=autosavePending?'Sicherung gelöscht. Arbeitskopie nicht automatisch gesichert.':'Automatische Sicherung gelöscht.';
 status('Automatische Sicherung gelöscht.');
});
// Viewing tools do not mutate the document.
let zoom=100;
const viewTools=document.createElement('div');viewTools.className='view-tools';
viewTools.innerHTML='<label for="zoom">Zoom</label><select id="zoom"><option value="75">75 %</option><option value="100" selected>100 %</option><option value="125">125 %</option><option value="150">150 %</option><option value="200">200 %</option></select><button id="copytext" disabled>Dokumenttext kopieren</button>';
const navigation=document.createElement('form');
navigation.className='page-jump';
navigation.innerHTML='<label for="jump-page">Seite</label><input id="jump-page" type="number" inputmode="numeric" min="1" step="1" required><button type="submit">Gehe zu</button>';
viewTools.prepend(navigation);
document.querySelector('.pagebar').after(viewTools);
const directHint=document.createElement('p');directHint.className='note';directHint.textContent='Mit der Maus über Text in einem Absatz ziehen. Nach der Prüfung lässt sich die Auswahl bearbeiten. Doppelklick ändert ein einzelnes Wort.';directHint.hidden=true;viewTools.after(directHint);
$('zoom').onchange=()=>{
 if(keepDraft()){$('zoom').value=String(zoom);return;}
 closeInline();zoom=Number($('zoom').value);$('canvas').style.width=(850*zoom/100)+'px';$('canvas').style.maxWidth=zoom<=100?'100%':'none';};
$('copytext').onclick=()=>task(async()=>{if(!navigator.clipboard)throw Error('Zwischenablage nicht verfügbar.');await navigator.clipboard.writeText(await extract(state.bytes));status('Dokumenttext kopiert.');});
const controls=()=>{updateRescue();const ready=!!state.engine,doc=ready&&!!state.bytes;
 $('autosave-retry').disabled=state.busy||!state.bytes;
 $('autosave-toggle').disabled=state.busy;$('backup-download').disabled=state.busy||!state.bytes;$('backup-import').disabled=state.busy||!ready;
 $('autosave-restore').disabled=state.busy||!ready;$('autosave-delete').disabled=state.busy;
 $('paragraph-input').disabled=state.busy||!doc;$('append-paragraphs').disabled=state.busy||!doc;
 imageInput.disabled=state.busy||!doc;$('backup-save').disabled=state.busy||!state.bytes;$('backup-restore').disabled=state.busy||!ready;$('backup-delete').disabled=state.busy;
 $('copytext').disabled=state.busy||!doc;$('zoom').disabled=state.busy||!doc;directHint.hidden=!doc;
 nativeButton.disabled=state.busy||!doc;nativeEdit.disabled=state.busy||!doc;nativeLiteral.disabled=state.busy||!doc;newDoc.disabled=state.busy||!ready;append.disabled=state.busy||!doc;for(const b of fmtBar.children)b.disabled=state.busy||!doc;
 $('insert-anchor').disabled=state.busy||!doc;$('insert-side').disabled=state.busy||!doc;$('insert-value').disabled=state.busy||!doc;$('insert-after').disabled=state.busy||!doc;
 for(const button of selectionTools.children)button.disabled=state.busy||!doc;
 $('caret-cancel').disabled=state.busy;
 $('caret-text').disabled=state.busy&&!caretBatch;$('caret-backspace').disabled=state.busy||!ready;$('caret-delete').disabled=state.busy||!ready;copyButton.disabled=caretSubmit.disabled=state.busy||!ready;
 $('inline-cancel').disabled=state.busy;$('inline-text').disabled=state.busy;inline.querySelector('button[type=submit]').disabled=state.busy||!ready;
 $('undo').disabled=state.busy||!ready||!undoStack.length;$('redo').disabled=state.busy||!ready||!redoStack.length;
  $('init').disabled=state.busy||ready;$('file').disabled=state.busy||!ready;
  for(const id of ['find','replacement','replace','reset'])$(id).disabled=state.busy||!doc;
  for(const el of document.querySelectorAll('[data-format]'))el.disabled=state.busy||!state.bytes||(!ready&&el.dataset.format!==state.format);
  navigation.hidden=!doc||state.count<2;
  for(const field of navigation.elements)field.disabled=state.busy||navigation.hidden;
  $('prev').disabled=state.busy||!doc||state.page===0;$('next').disabled=state.busy||!doc||state.page+1>=state.count;
};
function status(message){$('status').textContent=message;}
async function task(action,submitting=null){
 if(state.busy||(action!==start&&keepDraft(submitting)))return;
 const prior=state.bytes,priorName=state.name;
 state.busy=true;controls();
 // Clear an earlier error immediately. Otherwise a status-based caller may
 // misinterpret yesterday's failure as the result of this new operation.
 status('Vorgang läuft …');
 try{
  await action();
  if($('autosave-toggle').checked&&state.bytes&&(state.bytes!==prior||state.name!==priorName)){
   try{await automaticBackup();}
   catch(error){status('Änderung übernommen. Automatische Sicherung fehlgeschlagen. '+error.message);return false;}
  }
  return true;
 }catch(e){status('Fehler: '+(e?.message||String(e)));}
 finally{state.busy=false;controls();}
}
function copy(data){return new Uint8Array(data);}
const paths=()=>createWasmPaths(new URL('wasm/',location.href).href);
// Show the stop control only for a live engine request. Cancelling must
// never interrupt a database write or discard a draft in the editor.
const cancelEngine=document.createElement('button');
cancelEngine.id='worker-cancel';cancelEngine.hidden=true;
cancelEngine.textContent='LibreOffice-Vorgang abbrechen';
$('status').after(cancelEngine);
function offerCancel(cancel){
 const timer=setTimeout(()=>{
  cancelEngine.hidden=false;
  cancelEngine.onclick=()=>{
   if(confirm('LibreOffice beenden und laufenden Vorgang abbrechen? Die letzte bestätigte Arbeitskopie bleibt erhalten. Danach LibreOffice erneut starten.'))cancel();
  };
 },3000);
 return ()=>{
  clearTimeout(timer);
  cancelEngine.hidden=true;
  cancelEngine.onclick=null;
 };
}
async function start(retry=true,budget=retry?140000:95000){
 const began=performance.now();
 if(!crossOriginIsolated||typeof SharedArrayBuffer==='undefined')throw Error('Dieser Server benötigt COOP/COEP-Header. Der bestehende GitHub-Pages-Stand bleibt unverändert.');
 $('progress').hidden=false;$('progress').removeAttribute('value');
 let workerFailure;
 const engine=new WorkerBrowserConverter({...paths(),browserWorkerJs:new URL('vendor/browser.worker.js',location.href).href,enableProgressTracking:true,onProgress(p){if(workerFailure)return;if(Number.isFinite(p.percent))$('progress').value=p.percent;status('LibreOffice: '+p.message);}});
 const stop=guardWorker(engine,error=>{
  workerFailure=error;
  if(state.engine===engine){
   state.engine=null;
   if(!state.busy){
    controls();
    status('Fehler: '+error.message+(state.bytes?' Die letzte Arbeitskopie kann weiterhin gespeichert werden.':''));
   }
  }
 },40000,retry?45000:budget,offerCancel,budget);
 try{
  await engine.initialize();state.engine=engine;status('LibreOffice-Technologie bereit.');
  // A crash/reload does not erase the IndexedDB recovery slot. Let the user
  // discover it without silently opening or overwriting their document.
  try{
   const saved=await backupDB('get',undefined,'autosave');
   if(!autosavePending&&saved?.bytes instanceof Uint8Array&&saved.bytes.length)
    $('autosave-state').textContent='Automatische Sicherung vorhanden – über „Automatische Sicherung öffnen“ wiederherstellen.';
  }catch{
   $('autosave-state').textContent='Status der lokalen Sicherung derzeit nicht verfügbar.';
  }
 }catch(e){
  stop(e);
  // Only retry startup. Never replay a document mutation.
  const remaining=budget-(performance.now()-began);
  if(!retry||workerFailure.name!=='TimeoutError'||remaining<45000)throw workerFailure;
  console.warn('LibreOffice-Start blockiert, ein neuer Worker wird gestartet.');
  return await start(false,Math.min(95000,remaining));
 }finally{$('progress').hidden=true;}
}
async function inspect(data,format,page=0){
 // Inspection only consumes copies. Never re-run an editor command or save.
 try{return await inspectOnce(data,format,page);}
 catch(error){
  if(error.name!=='TimeoutError'||state.engine)throw error;
  console.warn('Vorschau blockiert. Einmaliger Neustart für die unveränderte Kopie.');
  await start(false);
  return inspectOnce(data,format,page);
 }
}
async function inspectOnce(data,format,page){
 const info=await state.engine.getDocumentInfo(copy(data),{inputFormat:format});
 if(info.documentType!==0)throw Error('Nur Writer-Dokumente sind in diesem Test zugelassen.');
 const count=Number(info.pageCount);if(!Number.isInteger(count)||count<1)throw Error('Keine Seiten erkannt.');
 const index=Math.max(0,Math.min(page,count-1));
 const preview=await state.engine.renderPage(copy(data),{inputFormat:format},index,850);
 if(!preview.width||!preview.height||preview.data.length!==preview.width*preview.height*4)throw Error('Ungültige Seitenvorschau.');
 return {count,index,preview};
}
function show(next){closeInline();if(!caretBatch)closeCaret();state.count=next.count;state.page=next.index;
 $('jump-page').max=String(state.count);$('jump-page').value=String(state.page+1);
 const c=$('canvas');c.width=next.preview.width;c.height=next.preview.height;
 c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(next.preview.data),c.width,c.height),0,0);
 c.hidden=false;$('empty').hidden=true;$('pages').textContent=(state.page+1)+' / '+state.count;$('filename').textContent=state.name;
}
// Only replace after validating the incoming document. Cancelling leaves
// both the previous history and the unsaved working copy available.
function replaceDocument(name,format,original,bytes,next){
 if(autosavePending&&!confirm('Die aktuelle Arbeitskopie wurde nicht automatisch gesichert. Änderungen verwerfen und das andere Dokument öffnen?'))
  throw Error('Öffnen abgebrochen. Die Arbeitskopie bleibt erhalten.');
 if(autosavePending&&!$('autosave-toggle').checked){
  $('autosave-retry').hidden=true;
  $('autosave-state').textContent='Automatische Sicherung ausgeschaltet.';
 }
 if(!exportingPending)rescueProgress.hidden=true;
 recovery.opened();
 autosavePending=false;
 undoStack.length=0;redoStack.length=0;
 Object.assign(state,{name,format,original,bytes});
 show(next);
}
async function open(file){if(!file)return;const format=file.name.split('.').pop().toLowerCase();
 if(!['docx','odt'].includes(format)||!file.size||file.size>30*1024*1024)throw Error('Bitte eine DOCX- oder ODT-Datei bis 30 MB auswählen.');
 status('Dokument wird lokal geladen …');const data=new Uint8Array(await file.arrayBuffer());await readPackage(data,format);const next=await inspect(data,format);
 replaceDocument(file.name,format,copy(data),data,next);status('Dokument geöffnet. Originaldatei bleibt unverändert.');
}
// Independent Office XML verification. Search is literal and case sensitive.
const WORD='http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const ODF='urn:oasis:names:tc:opendocument:xmlns:text:1.0';
const OFFICE='urn:oasis:names:tc:opendocument:xmlns:office:1.0';
const XML='http://www.w3.org/XML/1998/namespace';
// Word may renumber note IDs on save. Compare the paragraphs bound to
// each reference in body order, keeping footnotes and endnotes distinct.
async function noteSignature(zip,body){
 const refs=Array.from(body.getElementsByTagNameNS(WORD,'*')).filter(n=>
  n.localName==='footnoteReference'||n.localName==='endnoteReference');
 if(!refs.length)return '';
 const invalid=()=>Error('Fuß- oder Endnoten sind nicht eindeutig zugeordnet. Arbeitskopie bleibt unverändert.');
 const read=async path=>{
  const entry=zip.file(path);
  if(!entry)throw invalid();
  return parseXml(await entry.async('text'));
 };
 const rels=await read('word/_rels/document.xml.rels');
 const links=Array.from(rels.getElementsByTagNameNS('http://schemas.openxmlformats.org/package/2006/relationships','Relationship'));
 const notes=new Map();
 for(const kind of ['footnote','endnote']){
  if(!refs.some(ref=>ref.localName===kind+'Reference'))continue;
  const matches=links.filter(link=>link.getAttribute('Type')==='http://schemas.openxmlformats.org/officeDocument/2006/relationships/'+kind+'s');
  if(matches.length!==1)throw invalid();
  const target=matches[0].getAttribute('Target')||'';
  const path=target.startsWith('/')?target.slice(1):'word/'+target;
  const root=(await read(path)).documentElement;
  if(root.namespaceURI!==WORD||root.localName!==kind+'s')throw invalid();
  for(const node of root.children){
   if(node.namespaceURI!==WORD||node.localName!==kind||!['normal',null].includes(node.getAttributeNS(WORD,'type')))continue;
   const id=node.getAttributeNS(WORD,'id'),key=kind+'Reference:'+id;
   if(!id||notes.has(key))throw invalid();
   notes.set(key,Array.from(node.getElementsByTagNameNS(WORD,'p'),p=>flatten(p,'docx')));
  }
 }
 return JSON.stringify(refs.map(ref=>{
  const paragraphs=notes.get(ref.localName+':'+ref.getAttributeNS(WORD,'id'));
  if(!paragraphs)throw invalid();
  return [ref.localName,paragraphs];
 }));
}
async function readPackage(data,format){
 if(!['docx','odt'].includes(format))throw Error('Office-Format nicht unterstützt.');
 const name=format==='docx'?'word/document.xml':'content.xml';
 const zip=await readOfficePackage(data,name,JSZip);
 const entry=zip.file(name);if(!entry)throw Error('Office-Datei enthält keinen Dokumenttext.');
 const source=await entry.async('string');
 if(/<!DOCTYPE\b/i.test(source))throw Error('DOCTYPE in Office-Dokumenten ist nicht zugelassen.');
 const xml=new DOMParser().parseFromString(source,'application/xml');
 if(xml.querySelector('parsererror'))throw Error('Dokument-XML ist ungültig.');
 const body=xml.getElementsByTagNameNS(format==='docx'?WORD:OFFICE,format==='docx'?'body':'text')[0];
 if(!body)throw Error('Kein Dokumenttextkörper.');
 const paragraphs=[...body.getElementsByTagNameNS(format==='docx'?WORD:ODF,'*')].filter(n=>format==='docx'?n.localName==='p':['p','h'].includes(n.localName));
 const notes=format==='docx'?await noteSignature(zip,body):'';
 return {zip,name,xml,body,paragraphs,notes,starts:manualStarts(body,paragraphs),tables:tableStructure(body)};
}
function flatten(node,format){
 if(node.nodeType===3)return format==='odt'||(node.parentNode.namespaceURI===WORD&&node.parentNode.localName==='t')?node.nodeValue:'';
 if(node.namespaceURI===WORD){
  // w:tabs/w:tab sets a paragraph stop. Only w:r/w:tab consumes a cursor position.
  if(node.localName==='tab')return node.parentNode.namespaceURI===WORD&&node.parentNode.localName==='r'?'\t':'';
  if(terminalPageBreak(node))return '';
  if(['br','cr'].includes(node.localName))return '\n';
 }
 if(node.namespaceURI===ODF){if(node.localName==='s')return ' '.repeat(Math.min(10000,Number(node.getAttributeNS(ODF,'c'))||1));if(node.localName==='tab')return '\t';if(node.localName==='line-break')return '\n';}
 return [...node.childNodes].map(n=>flatten(n,format)).join('');
}
async function extract(data,format=state.format){
 const pkg=await readPackage(data,format);
 return pkg.paragraphs.map(p=>flatten(p,format)).join('\n');
}
// LibreOffice may add a mandatory empty paragraph after a final table.
// Ignore at most one terminal newline ONLY when comparing cross-format exports.
function equivalent(a,b){return a===b||a===b+'\n'||b===a+'\n';}
function count(text,find){return text.split(find).length-1;}
// Narrow fallback adapter: modifies only plain text nodes, not layout, styles,
// embedded files, fields or other package members. Never flatten mixed runs.
async function replacePlain(data,format,find,replacement){
 const {zip,name,xml,paragraphs}=await readPackage(data,format);
 if(Object.keys(zip.files).some(n=>/signature|vbaproject|^Basic\/|^Scripts\//i.test(n)))throw Error('Signierte oder makrofähige Dokumente werden hier nicht bearbeitet.');
 const before=paragraphs.map(p=>flatten(p,format)).join('\n');
 searchSteps(before,find);
 const expected=before.split(find).join(replacement);
 let changes=0;
 for(const p of paragraphs){
  const nodes=[];
  if(format==='docx'){
   // Reject tracked changes and complex fields in affected paragraphs.
   if([...p.getElementsByTagNameNS(WORD,'*')].some(n=>['ins','del','moveFrom','moveTo','fldChar','fldSimple','instrText','drawing','sdt'].includes(n.localName)))continue;
   for(const t of p.getElementsByTagNameNS(WORD,'t'))if(t.childNodes.length===1&&t.firstChild.nodeType===3)nodes.push(t.firstChild);
  }else{
   // Only plain paragraphs/spans, no links, fields, nested notes or annotations.
   const collect=n=>{for(const child of n.childNodes){if(child.nodeType===3)nodes.push(child);else if(child.namespaceURI===ODF&&child.localName==='span')collect(child);}};
   collect(p);
  }
  for(const node of nodes){
   const old=node.nodeValue, hits=count(old,find);if(!hits)continue;
   const value=old.split(find).join(replacement);
   if(format==='odt'&&(/(^ | $| {2,}|[\t\r\n])/.test(value)))throw Error('Dieser ODT-Text benötigt eine komplexe Leerzeichenformatierung.');
   node.nodeValue=value;
   if(format==='docx'&&(/^\s|\s$/.test(value)))node.parentNode.setAttributeNS(XML,'xml:space','preserve');
   changes+=hits;
  }
 }
 if(!changes||changes!==count(before,find)||paragraphs.map(p=>flatten(p,format)).join('\n')!==expected)throw Error('Der Suchtext liegt teilweise in komplexen Feldern oder mehreren Formatierungsblöcken. Keine Änderung gespeichert.');
 zip.file(name,new XMLSerializer().serializeToString(xml),{compression:'DEFLATE'});
 const modified=await zip.generateAsync({type:'uint8array',compression:'DEFLATE'});
 if(await extract(modified,format)!==expected)throw Error('Die Änderung konnte nicht verifiziert werden.');
 return modified;
}
async function replace(){
 const find=$('find').value,replacement=$('replacement').value;
 if(!find||find===replacement||/[\r\n\t]/.test(find+replacement))throw Error('Einen anderen, einzeiligen Text eingeben.');
 status('Text wird formatbewahrend in einer Kopie ersetzt …');
 // Explicitly use our narrow adapter until upstream native edit is reliable.
 const modified=await replacePlain(state.bytes,state.format,find,replacement);
 const next=await inspect(modified,state.format,state.page);
 remember();state.bytes=copy(modified);show(next);status('Textänderung in Kopie verifiziert (AlpineOffice-Adapter).');
}
async function save(format){status('Export wird lokal erstellt …');
 const mime={docx:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',odt:'application/vnd.oasis.opendocument.text'};
 const r=format===state.format?{data:copy(state.bytes),filename:state.name,mimeType:mime[format]}:await state.engine.convert(copy(state.bytes),{inputFormat:state.format,outputFormat:format},state.name);
 if(!r.data?.length)throw Error('Leere Ausgabedatei.');
 if(format==='docx'||format==='odt'){const expected=await extract(state.bytes,state.format),actual=await extract(r.data,format);if(!(format===state.format?expected===actual:equivalent(expected,actual)))throw Error('Der exportierte Text weicht von der Arbeitskopie ab. Kein Download erstellt.');}
 const url=URL.createObjectURL(new Blob([r.data],{type:r.mimeType}));const a=document.createElement('a');a.href=url;a.download=state.name.replace(/\.[^.]+$/,'')+'-Arbeitskopie.'+format;a.click();setTimeout(()=>URL.revokeObjectURL(url),60000);status(format.toUpperCase()+' exportiert.');}
// File drag/drop is a browser-only input shortcut, never an upload.
// Invalid imports do not replace state.bytes, name, or the document history.
const fileDropZone=document.querySelector('.workspace');
const fileDropHint=document.createElement('p');
fileDropHint.className='note file-drop-hint';
fileDropHint.textContent='DOCX- oder ODT-Datei hier ablegen (bleibt in diesem Browser).';
fileDropZone.prepend(fileDropHint);
function draggingFiles(event){
 if(!event.dataTransfer?.types?.includes('Files'))return false;
 event.preventDefault();
 event.dataTransfer.dropEffect='copy';
 fileDropZone.classList.add('file-dragover');
 return true;
}
fileDropZone.addEventListener('dragenter',draggingFiles);
fileDropZone.addEventListener('dragover',draggingFiles);
fileDropZone.addEventListener('dragleave',event=>{
 if(!fileDropZone.contains(event.relatedTarget))fileDropZone.classList.remove('file-dragover');
});
fileDropZone.addEventListener('drop',event=>{
 if(!event.dataTransfer?.files?.length)return;
 event.preventDefault();
 fileDropZone.classList.remove('file-dragover');
 const file=event.dataTransfer.files[0];
 task(async()=>{
  if(!state.engine)throw Error('Bitte zuerst die LibreOffice-Technologie starten.');
  await open(file);
 });
});
// Prevent accidental browser navigation if an Office file is dropped outside
// the workspace, but never silently load or upload that file.
document.addEventListener('dragover',event=>{
 if(event.dataTransfer?.types?.includes('Files'))event.preventDefault();
});
document.addEventListener('drop',event=>{
 if(event.dataTransfer?.files?.length)event.preventDefault();
});
$('init').onclick=()=>task(start);$('file').onchange=e=>{const f=e.target.files[0];e.target.value='';task(()=>open(f));};
$('replace').onclick=()=>task(replace);$('reset').onclick=()=>task(async()=>{const next=await inspect(state.original,state.format);remember();state.bytes=copy(state.original);show(next);status('Original wiederhergestellt.');});
async function goToPage(index){
 if(state.busy||!state.engine||!state.bytes||!Number.isInteger(index)||index<0||index>=state.count)return;
 await task(async()=>{
  if(index!==state.page)show(await inspect(state.bytes,state.format,index));
  status('Seite '+(state.page+1)+' von '+state.count+'.');
 });
 $('jump-page').value=String(state.page+1);
}
navigation.onsubmit=event=>{event.preventDefault();goToPage($('jump-page').valueAsNumber-1);};
$('prev').onclick=()=>goToPage(state.page-1);
$('next').onclick=()=>goToPage(state.page+1);
$('undo').onclick=()=>task(()=>travel(undoStack,redoStack));
$('redo').onclick=()=>task(()=>travel(redoStack,undoStack));
document.addEventListener('keydown',e=>{
 if(composingWord||composingDraft||!(e.ctrlKey||e.metaKey)||e.altKey||e.isComposing||e.keyCode===229)return;
 const key=e.key.toLowerCase(),caret=e.target===$('caret-text');
 if(key==='s'&&draftField()){
  e.preventDefault();
  if(e.repeat||exportingPending)return;
  if(caretBatch){
   if(!recoverySnapshot())return;
   manualRescue=true;
   updateRescue();
   $('rescue-draft').focus();
   return;
  }
  if(state.busy)return;
  manualRescue=!!state.engine;
  updateRescue();
  status('Offene Texteingabe. Arbeitskopie und Entwurf getrennt sichern oder zuerst den Text übernehmen.');
  $('rescue-draft').focus();
  return;
 }
 if(!caret&&e.target.closest('input,textarea,[contenteditable]'))return;
 if(key==='s'&&state.bytes){
  e.preventDefault();
  task(()=>save(state.format)).then(()=>{
   if(caret&&pendingCaret)$('caret-text').focus({preventScroll:true});
  });
  return;
 }
 if(key==='z'||key==='y'){
  if(caret&&(draftEdits||e.target.value))return;
  e.preventDefault();
  if(!e.repeat)historyShortcut(key==='y'||e.shiftKey);
 }
});
document.querySelectorAll('[data-format]').forEach(el=>el.onclick=()=>task(()=>save(el.dataset.format)));controls();
