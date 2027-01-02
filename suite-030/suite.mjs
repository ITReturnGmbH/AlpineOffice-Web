import {visibleWriterCopy} from './word-visibility.js';
import {editLabels,updateLabels} from './slide-labels.js';
import {commonWordPadding,commonOdtPadding} from './word-spacing.js';
import {editTable,updateTable} from './slide-table.js';
import {chartDialog,series} from './charts.js';
import {noteTools} from './notes.js';
import {editShape,editPicture,updatePicture} from './slide-image.js';
import {fitRows,textDialog} from './number-format.js';
import {slideInk,slidePalette} from './slide-color.js';
import {replacementPreview,tableValues,pastePlan,pasteCells,rectangle,valueBlock,placeBlock,clipboardText} from './delimited.js';
import {hasHidden,duplicateSheet,renameReferences,checkRemoval,shiftAxis,movedCells,copiedFormulas} from './references.js';
import {writeOds} from './ods.js';
import {exportTable,rememberSource,attachLayoutExport,readWorkbook} from './workbook.js';
import {download,officeArchive,parseXml,writePresentation} from './presentation.js';
export {editPresentation030} from './presentation.js';

function button(title,action,report){
 const el=document.createElement('button');
 el.type='button';el.textContent=title;
 el.onclick=async()=>{
  try{await action();}
  catch(error){report(error.message);}
 };
 return el;
}

export function recovery030(doc,snapshot,restore,report){
 if(['writer','pdf'].includes(doc.kind))return [];
 return [
  button('Sicherungsstand',()=>snapshot(doc,true),report),
  button('Wiederherstellung',restore,report)
 ];
}

export function rename030(sheets,index,value,ctx,draw){
 const name=value.trim();
 if(!name||name.length>31||/[\\/?*\[\]:]/.test(name)||/^'|'$/.test(name)||
    sheets.some((s,i)=>i!==index&&s.name.toUpperCase()===name.toUpperCase()))
  return ctx.notice('Bitte einen eindeutigen gültigen Blattnamen mit bis zu 31 Zeichen wählen.');
 try{renameReferences(sheets,index,name);}
 catch(error){return ctx.notice(error.message);}
 ctx.change();draw();
}

function reviewWarning(xml,odt){
 const word='http://schemas.openxmlformats.org/wordprocessingml/2006/main';
 const strict='http://purl.oclc.org/ooxml/wordprocessingml/main';
 const office='urn:oasis:names:tc:opendocument:xmlns:office:1.0';
 const text='urn:oasis:names:tc:opendocument:xmlns:text:1.0';
 const risks=new Set();
 for(const node of xml.getElementsByTagName('*')){
  const {namespaceURI:ns,localName:name}=node;
  if(odt){
   if(ns===office&&name==='annotation')risks.add('Kommentare');
   if(ns===text&&['changed-region','change','change-start','change-end'].includes(name))risks.add('Änderungsverlauf');
   if(ns===text&&name==='note')risks.add('Fuß- oder Endnoten');
  }else if(ns===word||ns===strict){
   if(['commentReference','commentRangeStart','commentRangeEnd'].includes(name))risks.add('Kommentare');
   if(['ins','del','moveFrom','moveTo','cellIns','cellDel','cellMerge'].includes(name)||
      name.endsWith('PrChange')||name==='tblGridChange')risks.add('Änderungsverlauf');
   if(['footnoteReference','endnoteReference'].includes(name))risks.add('Fuß- oder Endnoten');
  }
 }
 return [...risks].join(', ');
}

export async function importWriter030(file,part,parse,sanitize){
 const bytes=await file.arrayBuffer();
 const zip=await officeArchive(new Uint8Array(bytes),part,/\.dotx$/i.test(file.name)?'dotx':undefined);
 // Compare visible picture references, not media files. Multiple occurrences
 // can share the same source. Avoid counting the fallback of an OOXML choice.
 const xml=parseXml(await zip.file(part).async('text'));
 const odt=part==='content.xml';
 const filtered=await visibleWriterCopy(zip,part,xml,parseXml);
 if(filtered&&!confirm('Kopie ohne ausgeblendeten Text öffnen? Erkannte ausgeblendete Texte entfallen auch beim Speichern und Exportieren. Komplexe Formatierungen können weitere Inhalte sichtbar machen. Das Original bleibt unverändert.'))return null;
 const risks=reviewWarning(xml,odt);
 if(risks&&!confirm('Eingeschränkte Writer-Kopie öffnen? '+risks+
    ' können beim Bearbeiten und Exportieren verloren gehen oder als normaler Text erscheinen. Das Original bleibt unverändert.'))return null;
 const pictures=odt?['image']:['blip','imagedata'];
 const expected=pictures.flatMap(tag=>Array.from(xml.getElementsByTagNameNS('*',tag)))
  .filter(node=>!node.closest('Fallback')&&!node.closest('del')).length;
 const data=await parse(filtered?await zip.generateAsync({type:"arraybuffer",compression:"DEFLATE"}):bytes);
 // Only a single page setup maps unambiguously to the main editor.
 // Preserve Word's distances in twips independently of the body margins.
 data.officeLineSpacing=true;
 const padding=odt?commonOdtPadding(xml):await commonWordPadding(xml,zip,parseXml);
 if(padding)data.tablePaddingTwips=padding;
 if(!odt){
  const ns='http://schemas.openxmlformats.org/wordprocessingml/2006/main';
  const sections=xml.getElementsByTagNameNS(ns,'sectPr');
  if(sections.length===1){
   const margins=sections[0].getElementsByTagNameNS(ns,'pgMar')[0];
   for(const name of ['header','footer']){
    const value=margins?.getAttributeNS(ns,name);
    if(/^\d{1,5}$/.test(value)&&Number(value)<=31680)data[name+'DistanceTwips']=Number(value);
   }
  }
 }
 data.html=sanitize(data.html);
 if(expected){
  const template=document.createElement('template');
  template.innerHTML=data.html;
  const found=template.content.querySelectorAll('img[src]').length;
  if(found<expected&&!confirm('Nicht alle Bilder wurden übernommen ('+found+' von '+expected+'). Trotzdem als unvollständige Kopie öffnen? Das Original bleibt unverändert.'))return null;
 }
 return data;
}

export async function openSheet030(file,name,parse,open){
 if(!file.size||file.size>30*1024*1024)throw Error('Bitte eine Office-Datei bis 30 MB auswählen.');
 const bytes=await file.arrayBuffer();
 const zip=await officeArchive(new Uint8Array(bytes),'xl/workbook.xml');
 if(!confirm('XLSX als Datenkopie öffnen? Auch ausgeblendete Blätter, Zeilen und Spalten können sichtbar werden, lokal gespeichert und mit exportiert werden. Bitte vor der Weitergabe prüfen. Nur Zellwerte und unterstützte Formeln werden übernommen. Ausgewählte Zahlenformate, Schriftstile, Farben und Rahmen bleiben erhalten. Weitere Formate, Diagramme und externe Verknüpfungen gehen in der Kopie verloren. Nur in dieser Sitzung ist zusätzlich eine Layoutkopie für Änderungen an bestehenden Zahlen und einfachen Texten verfügbar. Das Original bleibt erhalten.'))return;
 const data=await readWorkbook(zip,bytes,parse);
 rememberSource(data,file);
 await open('calc',name,data);
 return true;
}

function sheetTools(ctx,view,tool){
 const sheets=ctx.doc.data.sheets;
 function move(delta){
  const i=view.sheetIndex(),j=i+delta;
  if(!sheets[j])return ctx.notice('Blatt ist bereits am Rand.');
  [sheets[i],sheets[j]]=[sheets[j],sheets[i]];
  ctx.change();view.showSheet(j);
 }
 view.toolbar.push(tool('Blatt nach links',()=>move(-1)),tool('Blatt nach rechts',()=>move(1)),
  tool('Blatt duplizieren',()=>{
   const i=view.sheetIndex(),copy=duplicateSheet(sheets,i);
   sheets.splice(i+1,0,copy);ctx.change();view.showSheet(i+1);
  }),tool('Ausblendungen aufheben',async()=>{
   const sheet=sheets[view.sheetIndex()];
   if(!hasHidden(sheet))return ctx.notice('Dieses Blatt hat keine übernommenen Ausblendungen.');
   const parts=[];
   if(sheet.hiddenState)parts.push(sheet.hiddenState==='veryHidden'?'besonders ausgeblendetes Blatt':'ausgeblendetes Blatt');
   if(sheet.hiddenRows?.length)parts.push('Zeilen '+sheet.hiddenRows.join(', '));
   if(sheet.hiddenColumns?.length)parts.push('Spalten '+sheet.hiddenColumns.map(n=>String.fromCharCode(64+n)).join(', '));
   if(!await ctx.confirm('„'+sheet.name+'“ – '+parts.join(' · ')+'. Diese Inhalte in neuen XLSX- und ODS-Datenkopien sichtbar machen?'))return;
   delete sheet.hiddenState;delete sheet.hiddenRows;delete sheet.hiddenColumns;
   ctx.change();ctx.notice('Ausblendungen für Datenkopien aufgehoben.');
  }),tool('Blatt löschen',async()=>{
   if(sheets.length===1)return ctx.notice('Eine Arbeitsmappe braucht mindestens ein Blatt.');
   const i=view.sheetIndex();
   checkRemoval(sheets,i);
   if(!await ctx.confirm('Blatt „'+sheets[i].name+'“ löschen?'))return;
   sheets.splice(i,1);ctx.change();view.showSheet(Math.min(i,sheets.length-1));
  }));
}

async function drawingImage(view){
 const svg=view.body.querySelector('svg.drawing').cloneNode(true);
 // Drag feedback is transient. Export only committed drawing coordinates.
 svg.querySelector('.chosen-shape[transform]')?.removeAttribute('transform');
 svg.setAttribute('width','1800');svg.setAttribute('height','1200');
 const url=URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(svg)],{type:'image/svg+xml'}));
 try{
  const image=new Image();image.src=url;await image.decode();
  const canvas=document.createElement('canvas');canvas.width=1800;canvas.height=1200;
  canvas.getContext('2d').drawImage(image,0,0);
  const png=await new Promise(resolve=>canvas.toBlob(resolve));
  if(!png)throw Error('PNG konnte nicht erstellt werden.');
  return png;
 }finally{URL.revokeObjectURL(url);}
}

// The archived modules own the controls and their listeners. Move those
// nodes into labelled groups without cloning them or changing tab order.
const commandGroups={
 calc:{
  Start:[['Tabellenblätter',2],['Reihenfolge',2],['Blattverwaltung',3]],
  Bearbeiten:[['Verlauf',2],['Auswahl',2],['Verschieben',2],['Zwischenablage',3],['Zeilen und Spalten',4],['Suche',2],['Auswertung',2]],
  Format:[['Zellen',1],['Zahlen',1],['Übertragen',1]]
 },
 slides:{Start:[['Folien',2],['Organisieren',3],['Vortrag',2],['Folieninhalt',4],['Darstellung',2],['Verlauf',2]]},
 notes:{
  Start:[['Notizseiten',2],['Organisieren',3],['Bilder',1],['Verlauf',2],['Suche',1]],
  Format:[['Schrift',2],['Struktur',3],['Vorschau',1]]
 },
 draw:{Start:[['Zeichnen',4],['Auswahl und Stift',3],['Darstellung',2],['Beschriftung',1],['Objekte',2],['Ebenen',2],['Verlauf',2]]}
};
// Use a single set of decorative line icons for recurring actions.
const commandIcons={
 add:'M8 3v10M3 8h10',
 copy:'M5 5h8v9H5zM10 3V2H2v9h1',
 delete:'M2 4h12M6 4V2h4v2M4 4l1 10h6l1-10M7 7v4M9 7v4',
 undo:'M6 3 2 7l4 4M2 7h7q5 0 5 6',
 redo:'M10 3l4 4-4 4M14 7H7q-5 0-5 6',
 save:'M2 2h10l2 2v10H2zM5 2v4h6V2M5 14V9h6v5',
 search:'M11 7a4.5 4.5 0 1 1-9 0 4.5 4.5 0 0 1 9 0ZM10 10l4 4',
 print:'M5 5V2h6v3M5 12H2V5h12v7h-3M5 9h6v5H5z'
};
function commandIcon(button,name){
 if(!name||button.querySelector('.office-icon'))return;
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
 const path=document.createElementNS(svg.namespaceURI,'path');
 svg.setAttribute('viewBox','0 0 16 16');svg.setAttribute('aria-hidden','true');
 svg.classList.add('office-icon');
 path.setAttribute('d',commandIcons[name]);svg.append(path);button.prepend(svg);
}
function groupedCommands(kind,tab,items,translate){
 const layout=tab==='Datei'?[['Sicherung',3],['Dokument',2],['Export',items.length-6],['Druck',1]]:commandGroups[kind][tab];
 // Leave new or unexpected sets intact until their layout is defined.
 if(!layout||layout.some(([,size])=>size<1)||layout.reduce((n,[,size])=>n+size,0)!==items.length)return items;
 const actions=tab==='Datei'?{0:'save',[items.length-1]:'print'}:
  tab==='Start'?{
   calc:{0:'add',4:'copy',6:'delete'},slides:{0:'add',1:'copy',4:'delete',13:'undo',14:'redo'},
   notes:{0:'add',1:'copy',4:'delete',6:'undo',7:'redo',8:'search'},draw:{14:'undo',15:'redo'}
  }[kind]:tab==='Bearbeiten'?{0:'undo',1:'redo',6:'copy',13:'search'}:{};
 for(const [index,name] of Object.entries(actions))commandIcon(items[index],name);
 const strip=document.createElement('div'),row=document.createElement('div');
 strip.className='office-strip';
 row.className='office-groups';
 let offset=0;
 for(const [caption,count] of layout){
  const group=document.createElement('div'),body=document.createElement('div'),title=document.createElement('span');
  title.textContent=translate(caption);
  title.setAttribute('aria-hidden','true');
  group.className='office-group';
  group.setAttribute('role','group');
  group.setAttribute('aria-label',translate('Werkzeuge')+' · '+title.textContent);
  body.append(...items.slice(offset,offset+count));
  offset+=count;
  group.append(body,title);
  row.append(group);
 }
 const edge=(symbol,label,dir)=>{
  const button=document.createElement('button');
  button.type='button';button.textContent=symbol;
  button.title=translate(label);
  button.setAttribute('aria-label',button.title);
  button.onclick=()=>{
   const area=row.getBoundingClientRect();
   const boxes=Array.from(row.querySelectorAll('button,input,select'),el=>el.getBoundingClientRect())
    .filter(box=>box.width).sort((a,b)=>a.left-b.left);
   // Align the first clipped control at the opposite edge. If the
   // remaining space contains only group padding, go to the edge.
   const clipped=dir>0?boxes.find(b=>b.right>area.right+1):boxes.reverse().find(b=>b.left<area.left-1);
   const shift=clipped?(dir>0?clipped.left-area.left:clipped.right-area.right):0;
   row.scrollLeft+=dir*shift>1?shift:dir*row.clientWidth;
  };
  return button;
 };
 const prev=edge('‹','Werkzeuge nach links',-1),next=edge('›','Werkzeuge nach rechts',1);
 // A tab change may focus the first command before the first resize
 // notification. Never offer an unmeasured arrow as a tab stop.
 prev.hidden=next.hidden=true;
 strip.append(prev,row,next);
 function sync(){
  const overflow=row.scrollWidth>strip.clientWidth+1;
  const left=row.scrollLeft<1,right=row.scrollLeft+row.clientWidth>=row.scrollWidth-1;
  const active=document.activeElement;
  if((active===prev&&(!overflow||left))||(active===next&&(!overflow||right))){
   const commands=row.querySelectorAll(':is(button,input,select):enabled');
   const target=active===prev?commands[0]:commands[commands.length-1];
   target?.focus();
  }
  prev.hidden=next.hidden=!overflow;
  prev.disabled=left;
  next.disabled=right;
 }
 row.addEventListener('scroll',sync,{passive:true});
 // A command may already have focus when the first measurement adds
 // the arrows and narrows the row. Preserve focus on resize, but never
 // pull the user back when they scroll the strip manually.
 function revealFocus(){
  const active=document.activeElement;
  if(!row.contains(active))return;
  const box=active.getBoundingClientRect(),area=row.getBoundingClientRect();
  if(box.left<area.left)row.scrollLeft+=Math.floor(box.left-area.left);
  else if(box.right>area.right)row.scrollLeft+=Math.ceil(box.right-area.right);
 }
 row.addEventListener('focusin',revealFocus);
 const size=new ResizeObserver(()=>{sync();revealFocus();});
 size.observe(strip);
 for(const group of row.children)size.observe(group);
 return [strip];
}

export function enhance030(module,ctx){
 const view=module.render(ctx),doc=ctx.doc;
 view.body.addEventListener('keydown',ribbonJump);
 if(Object.hasOwn(commandGroups,doc.kind))view.groupCommands=(...args)=>groupedCommands(doc.kind,...args);
 const tool=(title,fn)=>button(title,fn,ctx.notice);
 if(doc.kind==='calc'){view.output['OpenDocument-Tabelle (.ods)']=()=>writeOds(doc,ctx.calculate030);sheetTools(ctx,view,tool);workbookHistory(ctx,view,tool);attachLayoutExport(doc,view,ctx.calculate030);}
 if(doc.kind==='slides'){
  pageHistory(ctx,view,tool);
  const audiencePages=()=>{
   const pages=doc.data.pages.filter(page=>!page.hidden).map(({title,text,color,shape,picture,table,labels})=>
    ({title,text,color,shape,picture,table,labels}));
   if(!pages.length)throw Error('Bitte zuerst eine Folie einblenden.');
   return structuredClone(pages);
  };
  view.output['PPTX für Publikum (.pptx)']=()=>writePresentation('Vortrag',audiencePages());
  view.output['Folien als PDF (.pdf)']=async()=>{
   const pages=audiencePages();
   await (await import('./page-pdf.js')).slidesPdf(doc.title,pages);
  };
  view.output['PowerPoint (.pptx)']=()=>{
   const privateParts=[];
   if(doc.data.pages.some(page=>page.hidden))privateParts.push('ausgeblendete Folien');
   if(doc.data.pages.some(page=>page.notes))privateParts.push('Sprechernotizen');
   if(privateParts.length&&!confirm('Die PPTX-Datei enthält '+privateParts.join(' und ')+'. Für eine Kopie ohne diese Inhalte „PPTX für Publikum“ wählen. Vollständige Datei herunterladen?'))return;
   return writePresentation(doc.title,structuredClone(doc.data.pages));
  };
 }
 if(doc.kind==='notes'){
  const endEdit=pageHistory(ctx,view,tool);
  noteTools(ctx,view,tool,endEdit);
  let next=0,previous='';
  view.toolbar.push(tool('Notizen durchsuchen',async()=>{
   const query=await ctx.ask('Titel, Abschnitt oder Inhalt suchen',previous);
   if(!query)return;
   if(query!==previous)next=0;
   previous=query;
   const pages=doc.data.pages;
   for(let i=0;i<pages.length;i++){
    const index=(next+i)%pages.length,p=pages[index];
    if([p.title,p.section,p.text].some(v=>v.toLocaleLowerCase().includes(query.toLocaleLowerCase()))){
     next=index+1;view.selectPage(index);ctx.notice('Seite '+next+' von '+pages.length);return;
    }
   }
   ctx.notice('Keine passende Notiz gefunden.');
  }));
 }
 if(doc.kind==='draw'){
  view.output['Bild (.png)']=async()=>download(doc.title+'.png',await drawingImage(view));
  view.output['Zeichnung als PDF (.pdf)']=async()=>{
   const png=await drawingImage(view);
   await (await import('./page-pdf.js')).drawingPdf(doc.title,png);
  };
 }
 return view;
}

// History belongs to the open document. Bound each direction by both the
// number of actions and the serialized size of the retained project data.
const historyLimit=4000000;
function pushHistory(stack,entry){
 stack.push(entry);
 let cost=0;
 for(let i=stack.length-1;i>=0;i--){
  cost+=stack[i].data.length;
  if(cost>historyLimit||stack.length-i>40){stack.splice(0,i+1);break;}
 }
}

function slideColors(ctx,view,pages,index){
 const form=document.createElement('form'),options=document.createElement('div');
 const all=document.createElement('input'),label=document.createElement('label');
 const apply=document.createElement('button');
 form.className='slide-colors';options.className='slide-swatches';
 all.type='checkbox';label.append(all,' Auf alle Folien anwenden');
 apply.type='submit';apply.textContent='Farben übernehmen';apply.className='primary';
 apply.disabled=true;
 let chosen;
 for(const [name,color] of slidePalette){
  const item=document.createElement('button');
  item.type='button';item.textContent=name;item.style.backgroundColor=color;item.style.color=slideInk(color);
  item.setAttribute('aria-pressed','false');
  item.onclick=()=>{
   chosen=color;
   for(const other of options.children)other.setAttribute('aria-pressed',String(other===item));
   apply.disabled=false;
  };
  options.append(item);
 }
 form.append(options,label,apply);
 form.onsubmit=event=>{
  event.preventDefault();
  if(!chosen)return;
  const targets=all.checked?pages:[pages[index]];
  ctx.close();
  if(targets.every(page=>page.color===chosen))return;
  for(const page of targets)page.color=chosen;
  ctx.change();view.selectPage(index);
 };
 ctx.show('Folienfarben',form);
}

// Bind each field to its own page, including after reordering or undo.
// Some browsers send the final input before compositionend, others after it.
export function pageInput030(page,key,change,sync){
 let composing=false;
 function pending({target}){
  if(composing)return;
  composing=true;
  target.setAttribute('data-page-composing','');
  sync();
 }
 function finish(target){
  composing=false;
  target.removeAttribute('data-page-composing');
  sync();
 }
 function commit(target){
  if(target.value!==page[key].replace(/\r\n?/g,'\n'))change(key,target.value);
 }
 return {
  value:page[key],
  oncompositionstart:pending,
  oninput(event){
   if(event.isComposing)return pending(event);
   if(!composing)commit(event.target);
  },
  oncompositionend({target}){
   if(!composing)return;
   finish(target);
   commit(target);
  },
  onblur({target}){
   if(!composing)return;
   target.value=page[key];
   finish(target);
  }
 };
}

function pageHistory(ctx,view,tool){
 const pages=ctx.doc.data.pages,persist=ctx.change;
 const undo=[],redo=[];
 let prior=JSON.stringify(pages),index=0,editing=null;
 const back=tool('Rückgängig',()=>travel(undo,redo));
 const forward=tool('Wiederholen',()=>travel(redo,undo));
 function sync(){
  back.disabled=!undo.length;forward.disabled=!redo.length;
 }
 let visibility;
 ctx.pageSelected=selected=>{
  index=selected;editing=null;
  if(visibility)visibility.textContent=pages[index].hidden?'Folie einblenden':'Folie ausblenden';
 };
 view.body.addEventListener('focusout',event=>{
  if(editing!==event.target)return;
  editing=null;
  if(undo.at(-1)?.data===prior)undo.pop();
  sync();
 });
 ctx.change=editor=>{
  const data=JSON.stringify(pages);
  if(data!==prior){
   if(!editor||editor!==editing)pushHistory(undo,{data:prior,index});
   editing=editor??null;prior=data;redo.length=0;
   sync();
  }
  persist();
 };
 function travel(from,to){
  if(!from.length)return;
  // Do not discard the current state when the reverse step cannot retain it.
  if(prior.length>historyLimit)return ctx.notice('Aktueller Stand zu groß für den Verlauf. Inhalt bleibt erhalten.');
  pushHistory(to,{data:prior,index});
  const entry=from.pop();
  // Keep the array shared with the existing editor and presentation view.
  pages.length=0;
  for(const page of JSON.parse(entry.data))pages.push(page);
  prior=entry.data;
  view.selectPage(entry.index);
  sync();persist();
 }
 const notes=ctx.doc.kind==='notes';
 const picture=tool(notes?'Notizbild':'Folienbild',()=>{
  const current=pages[index];
  if(!notes&&current.shape)return ctx.notice('Bitte zuerst die Folienform entfernen.');
  if(!notes&&current.table)return ctx.notice('Bitte die Tabelle zuerst in Text umwandeln.');
  editPicture(ctx,current,next=>{
   if(current!==pages[index]||!view.body.isConnected)return;
   if(next&&JSON.stringify(pages.map(page=>page===current?{...page,picture:next}:page)).length>3900000)
    throw Error('Zu viele Bilddaten für den Verlauf. Bitte ein kleineres Bild verwenden.');
   if(next)current.picture=next;
   else delete current.picture;
   ctx.close();ctx.change();view.selectPage(index);
  });
 });
 if(notes){
  view.toolbar.push(picture,back,forward);sync();
  return ()=>{editing=null;};
 }
 const table=tool('Folientabelle',()=>editTable(ctx,pages[index],()=>view.selectPage(index)));
 const shape=tool('Folienform',()=>{
  const current=pages[index];
  editShape(ctx,current,slideInk(current.color),next=>{
   if(current!==pages[index]||!view.body.isConnected)return;
   if(next)current.shape=next;
   else delete current.shape;
   ctx.close();ctx.change();view.selectPage(index);
  });
 });
 const labels=tool('Textfelder',()=>ctx.editLabel(pages[index]));
 ctx.editLabel=(current,selected)=>{
  if(current!==pages[index]||!view.body.isConnected)return;
  const currentCount=current.labels?.length??0;
  editLabels(ctx,current,(next,target)=>{
   if(current!==pages[index]||!view.body.isConnected)return;
   if(next.length)current.labels=next;
   else delete current.labels;
   ctx.close();ctx.change();view.selectPage(index);
   if(selected!==undefined||next.length>currentCount)
    view.body.querySelector('.slide-labels.movable-labels')?.children[target]?.focus({preventScroll:true});
  },selected);
 };
 visibility=tool('Folie ausblenden',()=>{
  const current=pages[index];
  if(current.hidden)delete current.hidden;
  else{
   if(!pages.some(page=>page!==current&&!page.hidden))return ctx.notice('Mindestens eine Folie muss sichtbar bleiben.');
   current.hidden=true;
  }
  ctx.change();view.selectPage(index);
  ctx.notice(current.hidden?'Folie ausgeblendet. In der PPTX-Datei bleibt sie enthalten.':'Folie wieder sichtbar.');
 });
 view.toolbar.push(picture,shape,labels,table,visibility,tool('Folienfarben',()=>slideColors(ctx,view,pages,index)),back,forward);
 sync();
}

function workbookHistory(ctx,view,tool){
 view.body.addEventListener('keydown',event=>{
  const field=event.target;
  if(!field.matches('.sheet textarea,.formula textarea')||event.key!=='Enter'||!event.altKey||
     event.isComposing||event.keyCode===229||event.ctrlKey||event.metaKey)return;
  event.preventDefault();
  field.setRangeText('\n',field.selectionStart,field.selectionEnd,'end');
  field.dispatchEvent(new Event('input',{bubbles:true}));
 });
 const sheets=ctx.doc.data.sheets;
 const undo=[],redo=[],persist=ctx.change;
 const snapshot=()=>JSON.stringify(sheets);
 let prior=snapshot(),cut=null;
 // Save each completed input even while the user stays in the cell.
 // Coalesce the session in the workbook history. Native textarea undo
 // remains available while typing. Recalculate once typing has settled.
 let editing=null,refreshTimer,initial;
 view.body.addEventListener('focusin',event=>{
  if(!event.target.matches('.sheet textarea,.formula textarea'))return;
  const sheet=sheets[view.sheetIndex()],key=view.activeCell();
  initial={field:event.target,raw:sheet.cells[key]??'',literal:sheet.textCells?.[key]};
 });
 ctx.change=editor=>{
  const data=snapshot();
  if(data!==prior){
   cut=null;
   if(!editor||editing!==editor)pushHistory(undo,{data:prior,index:view.sheetIndex()});
   editing=editor??null;
   redo.length=0;prior=data;
  }
  persist();
 };
 const isEditor=field=>field.matches('.sheet textarea,.formula textarea');
 function pending(field){
  if(field.hasAttribute('data-calc-composing'))return;
  field.setAttribute('data-calc-composing','');
  view.syncSaveState();
 }
 function finish(field){
  field.removeAttribute('data-calc-composing');
  view.syncSaveState();
 }
 view.body.addEventListener('compositionstart',({target})=>{
  if(isEditor(target)&&document.activeElement===target)pending(target);
 });
 // Restore the last accepted raw value before the grid's own blur handler
 // if the input method disconnects without sending compositionend.
 view.body.addEventListener('blur',({target})=>{
  if(!target.hasAttribute('data-calc-composing'))return;
  target.value=sheets[view.sheetIndex()].cells[view.activeCell()]??'';
  finish(target);
 },true);
 function edited(event){
  const field=event.target;
  if(!isEditor(field)||document.activeElement!==field)return;
  if(event.isComposing)return pending(field);
  if(field.hasAttribute('data-calc-composing')){
   if(event.type!=='compositionend')return;
   finish(field);
  }
  // Local textarea undo must also restore imported literal types and CRLF.
  const restored=initial?.field===field&&initial.raw.replace(/\r\n?/g,'\n')===field.value;
  view.editCell(restored?initial.raw:field.value,field,restored&&initial.literal);
  if(field.matches('.sheet textarea'))fitRows(field);
  clearTimeout(refreshTimer);
  refreshTimer=setTimeout(()=>{
   if(view.body.isConnected)view.refreshCells();
  },250);
 }
 view.body.addEventListener('input',edited);
 view.body.addEventListener('compositionend',edited);
 view.body.addEventListener('focusout',event=>{
  if(initial?.field===event.target)initial=null;
  if(editing!==event.target)return;
  clearTimeout(refreshTimer);
  editing=null;
  if(undo.at(-1)?.data===prior)undo.pop();
  view.refreshCells();
 });
 const cellField=key=>view.body.querySelector('.sheet textarea[aria-label="'+key+'"]');
 let selected=null,block=null;
 function clearSelection(){
  if(!selected)return;
  for(const field of view.body.querySelectorAll('.range-cell'))field.classList.remove('range-cell');
  selected=null;
 }
 function activeRange(){
  if(selected?.first.isConnected)return selected.range;
  return view.activeCell();
 }
 function mark(input){
  const {start,end,top,height,left,width}=rectangle(input);
  clearSelection();
  view.reveal(top+height-1);
  const first=cellField(start);
  first.focus();
  for(const field of view.body.querySelectorAll('.sheet textarea')){
   const key=field.getAttribute('aria-label'),x=key.charCodeAt(0),y=Number(key.slice(1));
   if(x>=left&&x<left+width&&y>=top&&y<top+height)field.classList.add('range-cell');
  }
  selected={first,range:start+':'+end};
  ctx.notice(selected.range+' markiert. '+(width*height)+' Zellen.');
 }
 view.body.addEventListener('pointerdown',event=>{
  if(!event.target.matches('.sheet textarea'))return;
  if(!event.shiftKey||event.button!==0){clearSelection();return;}
  event.preventDefault();
  const range=view.activeCell()+':'+event.target.getAttribute('aria-label');
  document.activeElement?.blur();
  mark(range);
 });
 view.body.addEventListener('focusin',event=>{
  if(event.target.matches('.sheet textarea')&&event.target!==selected?.first)clearSelection();
 });
 view.body.addEventListener('input',clearSelection);
 view.body.addEventListener('keydown',event=>{
  if(event.key==='Escape'){clearSelection();cut=null;}
 });
 function readBlock(range){
  const sheet=sheets[view.sheetIndex()];
  // The system clipboard always gets the calculated, escaped values.
  // Keep the original cells in a separate workbook-local snapshot.
  const values=valueBlock(range,key=>ctx.calculate030(sheet.cells,key,sheet.textCells,sheets));
  const source=rectangle(range);
  const entries=placeBlock(values,source.start).map(({key})=>({
   value:sheet.cells[key],literal:!!sheet.textCells?.[key]
  }));
  return {...values,original:{...source,entries}};
 }
 function prepareMove(range,text=null){
  if(text===null)cellField(view.activeCell())?.focus();
  block=null;
  cut={range,index:view.sheetIndex(),before:prior,text};
  ctx.notice(range+' zum Verschieben vorgemerkt. Ziel in dieser Arbeitsmappe wählen und „Hierher verschieben“ anklicken. Esc bricht ab.');
 }
 async function finishMove(){
  const pending=cut,index=view.sheetIndex(),address=view.activeCell();
  if(!pending)return ctx.notice('Zuerst einen Bereich ausschneiden.');
  if(snapshot()!==pending.before)return ctx.notice('Die Tabelle hat sich geändert. Bitte erneut ausschneiden.');
  if(prior.length>historyLimit)return ctx.notice('Arbeitsmappe zu groß für den Verlauf.');
  const source=rectangle(pending.range),destination=rectangle(address);
  const next=movedCells(sheets,pending.index,source,destination,index);
  if(JSON.stringify(next).length>historyLimit)return ctx.notice('Arbeitsmappe zu groß für den Verlauf.');
  const last=String.fromCharCode(destination.left+source.width-1)+(destination.top+source.height-1);
  const range=address===last?address:address+':'+last;
  const from=pending.index===index?pending.range:'„'+sheets[pending.index].name+'“ · '+pending.range;
  const to=pending.index===index?range:'„'+sheets[index].name+'“ · '+range;
  if(!await ctx.confirm(from+' nach '+to+' verschieben? Formeln, Bezüge und Zellformate werden angepasst.'))return;
  if(!view.body.isConnected||pending!==cut||view.sheetIndex()!==index||snapshot()!==pending.before)
   return ctx.notice('Die Tabelle hat sich geändert. Bitte erneut ausschneiden.');
  cut=null;
  sheets.splice(0,sheets.length,...next);
  ctx.change();view.showSheet(index);mark(range);
  ctx.notice(from+' nach '+to+' verschoben.');
 }
 for(const type of ['copy','cut'])view.body.addEventListener(type,event=>{
  if(!selected?.first.isConnected||event.target!==selected.first)return;
  event.preventDefault();
  cut=null;block=null;
  try{
   const next=readBlock(selected.range);
   const text=clipboardText(next);
   event.clipboardData.setData('text/plain',text);
   if(type==='cut')return prepareMove(selected.range,text);
   block=next;
   ctx.notice(selected.range+' kopiert. In Calc „Werte einfügen“ oder „Mit Formeln einfügen“ wählen.');
  }catch(error){ctx.notice(error.message);}
 });
 async function applyBlock(field,edits,notice){
  const index=view.sheetIndex(),sheet=sheets[index],address=view.activeCell();
  field.blur();
  const range=address+':'+edits.at(-1).key;
  const before=prior;
  const tooLarge='Zu groß für den Verlauf. Bitte einen kleineren Bereich oder eine kleinere Arbeitsmappe verwenden.';
  if(before.length>historyLimit)return ctx.notice(tooLarge);
  const updated=structuredClone(sheet);
  pasteCells(updated,edits);
  if(JSON.stringify(sheets.map((entry,i)=>i===index?updated:entry)).length>historyLimit)return ctx.notice(tooLarge);
  if(edits.some(({key})=>Object.hasOwn(sheet.cells,key))&&
     !await ctx.confirm('Zellinhalte in '+range+' überschreiben? Leere Felder löschen vorhandene Werte.'))return;
  if(!field.isConnected||view.sheetIndex()!==index||sheets[index]!==sheet||before!==prior)
   return ctx.notice('Das Blatt hat sich geändert. Bitte erneut einfügen.');
  sheets[index]=updated;
  ctx.change();view.showSheet(index);
  view.body.querySelector('.sheet textarea[aria-label="'+address+'"]')?.focus();
  ctx.notice(range+' eingefügt. '+notice);
 }
 view.body.addEventListener('paste',async event=>{
  const field=event.target;
  if(!field.matches('.sheet textarea')||event.defaultPrevented)return;
  const text=event.clipboardData?.getData('text/plain');
  if(text&&cut?.text&&text.replace(/\r\n?/g,'\n')===cut.text.replace(/\r\n?/g,'\n')){
   event.preventDefault();
   // Close the old editor before the dialog can restore focus to it.
   // Its blur handler would otherwise edit A1 during showSheet().
   field.blur();
   try{await finishMove();}catch(error){ctx.notice(error.message);}
   return;
  }
  cut=null;
  if(!text?.includes('\t'))return;
  event.preventDefault();
  if(text.length>historyLimit)return ctx.notice('Zu viele Daten für den Verlauf.');
  try{
   await applyBlock(field,pastePlan(text,view.activeCell()),'Formeln aus der Zwischenablage bleiben Text.');
  }catch(error){ctx.notice(error.message);}
 });
 function travel(from,to){
  if(!from.length)return ctx.notice('Kein weiterer Stand verfügbar.');
  // Do not discard the current state when the reverse step cannot retain it.
  if(prior.length>historyLimit)return ctx.notice('Aktueller Stand zu groß für den Verlauf. Inhalt bleibt erhalten.');
  pushHistory(to,{data:prior,index:view.sheetIndex()});
  const entry=from.pop();
  cut=null;prior=entry.data;
  sheets.length=0;
  for(const sheet of JSON.parse(prior))sheets.push(sheet);
  view.showSheet(Math.min(entry.index,sheets.length-1));
  persist();
 }
 const tools=[tool('Rückgängig',()=>travel(undo,redo)),tool('Wiederholen',()=>travel(redo,undo)),
  tool('Mehr Zeilen',view.expand)];
 tools.push(tool('Bereich markieren',async()=>{
  const range=await ctx.ask('Bereich markieren (z. B. A1:C5)',activeRange());
  if(range)mark(range);
 }),tool('Bereich ausschneiden',()=>prepareMove(activeRange())),
 tool('Hierher verschieben',finishMove),tool('Bereich kopieren',()=>{
  cut=null;block=null;
  const range=activeRange();
  block=readBlock(range);
  ctx.notice(range+' kopiert. Zielzelle auswählen und „Werte einfügen“ oder „Mit Formeln einfügen“ wählen.');
 }),tool('Werte einfügen',async()=>{
  if(!block)return ctx.notice('Zuerst Werte in dieser Arbeitsmappe kopieren.');
  const key=view.activeCell();
  await applyBlock(cellField(key),placeBlock(block,key),'Zahlenformate am Ziel bleiben erhalten.');
 }),tool('Mit Formeln einfügen',async()=>{
  if(!block)return ctx.notice('Zuerst einen Bereich in dieser Arbeitsmappe kopieren.');
  const key=view.activeCell(),source=block.original;
  const edits=copiedFormulas(sheets,view.sheetIndex(),source,rectangle(key),placeBlock(source,key));
  await applyBlock(cellField(key),edits,'Relative Bezüge angepasst. Zellformate am Ziel bleiben erhalten.');
 }));
 for(const [axis,label] of [['row','Zeile'],['column','Spalte']]){
  for(const delta of [1,-1]){
   const action=label+(delta===1?' einfügen':' löschen');
   tools.push(tool(action,async()=>{
    const index=view.sheetIndex(),address=view.activeCell();
    const position=axis==='row'?address.slice(1):address[0];
    if(delta<0&&!await ctx.confirm(label+' '+position+' in „'+sheets[index].name+'“ mit allen Zellinhalten löschen?'))return;
    shiftAxis(sheets,index,address,axis,delta);
    ctx.change();view.showSheet(index);
    view.body.querySelector('.sheet textarea[aria-label="'+CSS.escape(address)+'"]')?.focus();
    ctx.notice(label+' '+position+(delta>0?' eingefügt.':' gelöscht.'));
   }));
  }
 }
 let last='',cursor=0;
 tools.push(tool('Zelle suchen',async()=>{
  const term=await ctx.ask('Werte und Formeln in allen Blättern suchen',last);
  if(!term)return;
  if(term!==last)cursor=0;
  last=term;
  const matches=[];
  sheets.forEach(({cells},i)=>{
   for(const [address,value] of Object.entries(cells)){
    if(value.toLocaleLowerCase().includes(term.toLocaleLowerCase()))matches.push([i,address]);
   }
  });
  if(!matches.length)return ctx.notice('Keine passende Zelle gefunden.');
  cursor%=matches.length;
  const [index,address]=matches[cursor++];
  view.showSheet(index);
  view.body.querySelector('.sheet textarea[aria-label="'+CSS.escape(address)+'"]')?.focus();
  ctx.notice(sheets[index].name+' · '+address+' · '+cursor+' von '+matches.length);
 }));
 tools.push(tool('Text ersetzen',()=>{
  const index=view.sheetIndex(),sheet=sheets[index],before=prior;
  if(before.length>historyLimit)return ctx.notice('Diese Arbeitsmappe ist zu groß für den Verlauf.');
  const form=document.createElement('form');
  form.className='cell-text-tools';
  function field(title){
   const label=document.createElement('label'),input=document.createElement('input');
   input.maxLength=32767;label.append(title,input);form.append(label);return input;
  }
  const find=field('Suchtext'),replacement=field('Ersetzen durch');
  find.required=true;
  const scope=document.createElement('select'),scopeLabel=document.createElement('label');
  scopeLabel.textContent='Suchbereich';
  scope.add(new Option('Aktuelles Blatt','active'));
  scope.add(new Option('Alle Blätter','all'));
  scopeLabel.append(scope);form.append(scopeLabel);
  const note=document.createElement('p'),message=document.createElement('p');
  note.textContent='Nur Textzellen im gewählten Bereich. Groß- und Kleinschreibung beachten. Ein leeres Ersatzfeld entfernt den Suchtext. Zahlen und Formeln bleiben erhalten.';
  message.setAttribute('role','status');
  const cancel=document.createElement('button'),submit=document.createElement('button');
  cancel.type='button';cancel.textContent='Abbrechen';cancel.onclick=()=>ctx.close();
  submit.type='submit';submit.className='primary';submit.textContent='Treffer prüfen';
  form.append(note,message,cancel,submit);
  let preview;
  form.oninput=scope.onchange=()=>{preview=null;message.textContent='';submit.textContent='Treffer prüfen';};
  form.onsubmit=event=>{
   event.preventDefault();
   if(view.sheetIndex()!==index||sheets[index]!==sheet||before!==prior||before!==snapshot()){
    ctx.close();return ctx.notice('Das Blatt hat sich geändert. Bitte erneut suchen.');
   }
   const all=scope.value==='all';
   if(preview&&preview.all===all&&preview.find===find.value&&preview.replacement===replacement.value){
    sheets.splice(0,sheets.length,...preview.updated);
    ctx.close();ctx.change();view.showSheet(index);
    return ctx.notice('Text ersetzt. Geänderte Zellen '+(all?'in der Arbeitsmappe':'im Blatt „'+sheet.name+'“')+' · '+preview.count);
   }
   try{
    preview=replacementPreview(sheets,index,all,find.value,replacement.value,ctx.isNumber,historyLimit);
    if(!preview){message.textContent='Keine Änderung für diesen Suchtext.';return;}
    message.textContent='Betroffene Zellen ('+preview.count+') · '+preview.addresses.join(', ')+(preview.count>12?' …':'');
    submit.textContent='Alle ersetzen';
   }catch(error){message.textContent=error.message;}
  };
  ctx.show('Text ersetzen · '+sheet.name,form);find.focus();
 }));
 tools.push(tool('Auswahl als Excel-Tabelle',async()=>{
  const range=activeRange(),sheet=sheets[view.sheetIndex()];
  const rows=tableValues(range,key=>{
   const value=ctx.calculate030(sheet.cells,key,sheet.textCells,sheets);
   if(sheet.cells[key]?.startsWith('=')&&!sheet.textCells?.[key]&&typeof value==='string'&&value.startsWith('#'))
    throw Error('Bitte zuerst die Formel in '+key+' prüfen.');
   return value;
  });
  const caution=hasHidden(sheet)?'Ausgeblendete Daten in der Auswahl werden in der neuen Tabelle sichtbar. ':'';
  if(!confirm(caution+range+' als eigenständige Excel-Tabelle mit Filtern speichern? Enthält nur die aktuellen Werte der Auswahl. Formeln, Zahlenformate und andere Blätter bleiben im Projekt.'))return;
  download(ctx.doc.title+'-Tabelle.xlsx',await exportTable(rows));
 }));
 tools.push(tool('Diagramm aus Auswahl',()=>{
  const range=activeRange(),sheet=sheets[view.sheetIndex()];
  if(hasHidden(sheet)&&!confirm('Ausgeblendete Daten in der Auswahl werden im Diagramm sichtbar. Fortfahren?'))return;
  const data=series(rectangle(range),key=>ctx.calculate030(sheet.cells,key,sheet.textCells,sheets));
  chartDialog(ctx,data,range,download);
 }));
 const textTool=tool('Zellgestaltung',()=>{
  const range=activeRange(),{left,top,width,height}=rectangle(range);
  const keys=[];
  for(let y=top;y<top+height;y++)for(let x=left;x<left+width;x++)keys.push(String.fromCharCode(x)+y);
  textDialog(ctx,sheets[view.sheetIndex()],keys,range,()=>view.refreshCells(false));
 });
 for(const [name,output] of Object.entries(view.output)){
  if(!name.endsWith('(.csv)'))continue;
  view.output[name]=(...args)=>{
   if(hasHidden(sheets[view.sheetIndex()])&&!confirm('Ausgeblendete Daten des aktiven Blatts werden in CSV sichtbar. Trotzdem exportieren?'))return;
   if(Object.keys(sheets[view.sheetIndex()].typography??{}).length&&
      !confirm('Diese Datenkopie enthält keine Schriftformatierung, Ausrichtung, Zellfarben oder Rahmen. Bitte das AlpineOffice-Projekt für die Gestaltung aufbewahren. Fortfahren?'))return;
   return output(...args);
  };
 }
 view.ribbon={Start:view.toolbar,Bearbeiten:tools,Format:[textTool,view.numberTools.group,tool('Format auf Bereich',()=>view.numberTools.copyRange(activeRange()))]};
}

// Keep the return target local to this workspace. The toolbar gets rebuilt
// on a tab change, while the document and the ribbon bar stay mounted.
const ribbonOrigins=new WeakMap();
function ribbonJump(event){
 if(event.defaultPrevented||event.isComposing||event.keyCode===229||event.key!=='F10'||
    !event.altKey||event.ctrlKey||event.metaKey||event.shiftKey)return;
 const target=event.target;
 if(target.closest('dialog')||document.activeElement!==target)return;
 const bar=target.closest('.workspace')?.querySelector('.ribbon-tabs');
 const button=bar?.querySelector('button[aria-pressed="true"]');
 if(!button||button.disabled||!button.getClientRects().length)return;
 event.preventDefault();
 event.stopPropagation();
 if(event.repeat)return;
 const selection=getSelection();
 const range=target.isContentEditable&&selection?.rangeCount&&
  target.contains(selection.anchorNode)&&target.contains(selection.focusNode)?
  [selection.anchorNode,selection.anchorOffset,selection.focusNode,selection.focusOffset]:null;
 const input=typeof target.selectionStart==='number'?
  [target.selectionStart,target.selectionEnd,target.selectionDirection]:null;
 // Tab may move into the commands and Shift+Tab back to the tabs.
 // Only retain the selection during navigation. A command can replace
 // content, change the selection or open a dialog with its own Escape.
 ribbonOrigins.get(bar)?.cancel();
 const tools=bar.closest('.workspace').querySelector('.toolbar');
 const controller=new AbortController(),{signal}=controller;
 function cancel(){
  controller.abort();
  ribbonOrigins.delete(bar);
 }
 function leave(e){
  if(!bar.contains(e.relatedTarget)&&!tools?.contains(e.relatedTarget))cancel();
 }
 ribbonOrigins.set(bar,{button,target,range,input,value:input?target.value:null,cancel});
 bar.addEventListener('focusout',leave,{signal});
 if(tools){
  tools.addEventListener('focusout',leave,{signal});
  for(const type of ['click','input','change']){
   tools.addEventListener(type,e=>{
    if(!e.target.closest('.office-strip > button'))cancel();
   },{capture:true,signal});
  }
  tools.addEventListener('keydown',e=>{
   if(e.key!=='Escape'||e.defaultPrevented||e.isComposing||e.keyCode===229||
      e.ctrlKey||e.altKey||e.metaKey||e.shiftKey||e.target.closest('dialog,[popover]')||
      CSS.supports('selector(:popover-open)')&&tools.querySelector(':popover-open'))return;
   e.preventDefault();e.stopPropagation();
   // Move focus off the file view before its contents are replaced.
   button.focus({preventScroll:true});
   returnFromRibbon(bar);
  },{signal});
 }
 button.focus();
 button.scrollIntoView({block:'nearest',inline:'nearest'});
}
function returnFromRibbon(bar){
 const origin=ribbonOrigins.get(bar);
 if(!origin)return;
 const {button,target,range,input,value}=origin;
 const body=bar.closest('.workspace')?.querySelector('.work-body');
 // File replaces the document in Writer and PDF. Use the normal tab
 // action, including PDF's asynchronous check for pending changes.
 if(body&&!body.getClientRects().length&&button.getAttribute('aria-pressed')!=='true'){
  origin.returning=true;
  button.click();
  return;
 }
 origin.cancel();
 if(!body?.contains(target)||!target.getClientRects().length||target.disabled){
  body?.focus();return;
 }
 target.focus();
 if(document.activeElement!==target)return;
 if(input&&target.value===value)target.setSelectionRange(...input);
 const valid=(node,index)=>target.contains(node)&&index<=(node.length??node.childNodes.length);
 if(range&&valid(range[0],range[1])&&valid(range[2],range[3]))getSelection().setBaseAndExtent(...range);
}

// Keep native toggle buttons. Arrow navigation must not activate PDF actions
// or interrupt editing until the user presses Enter, Space or clicks.
export function ribbon030(bar,...buttons){
 // The module's button order and actions are fixed for the lifetime of
 // this bar. Preserve the active DOM node through keyboard activation.
 if(bar.children.length===buttons.length&&buttons.length){
  const existing=Array.from(bar.children);
  if(existing.every((b,i)=>b.textContent===buttons[i].textContent)){
   for(const [i,b] of existing.entries()){
    const current=buttons[i].getAttribute('aria-pressed')==='true';
    b.setAttribute('aria-pressed',String(current));
    b.tabIndex=current?0:-1;
   }
   const origin=ribbonOrigins.get(bar);
   if(origin?.returning&&origin.button.getAttribute('aria-pressed')==='true'){
    queueMicrotask(()=>{
     if(ribbonOrigins.get(bar)===origin&&bar.contains(document.activeElement))returnFromRibbon(bar);
    });
   }
   return;
  }
 }
 const selected=buttons.find(b=>b.getAttribute('aria-pressed')==='true')??buttons[0];
 function tabStop(target){
  for(const button of buttons)button.tabIndex=button===target?0:-1;
 }
 function focus(button){
  tabStop(button);
  button.focus({preventScroll:true});
  // WebKit can leave the last button outside a nested horizontal scroller
  // with scrollIntoView. Bring its focus ring inside the bar itself.
  const box=button.getBoundingClientRect(),bounds=bar.getBoundingClientRect();
  const left=Math.max(0,bounds.left+bar.clientLeft)+4;
  const right=Math.min(innerWidth,bounds.left+bar.clientLeft+bar.clientWidth)-4;
  if(box.left<left)bar.scrollLeft+=Math.floor(box.left-left);
  else if(box.right>right)bar.scrollLeft+=Math.ceil(box.right-right);

 }
 bar.setAttribute('aria-keyshortcuts','Alt+F10');
 bar.title='Alt+F10 vom Dokument zum Menüband · Esc vor dem Ausführen eines Befehls zurück';
 bar.replaceChildren(...buttons);
 tabStop(selected);
 bar.onfocusin=event=>{
  if(buttons.includes(event.target))tabStop(event.target);
 };
 bar.onkeydown=event=>{
  if(event.ctrlKey||event.metaKey||event.altKey||event.shiftKey||event.isComposing||event.keyCode===229)return;
  const i=buttons.indexOf(event.target);
  if(i<0)return;
  if(event.key==='Escape'&&ribbonOrigins.has(bar)){
   event.preventDefault();event.stopPropagation();
   returnFromRibbon(bar);return;
  }
  const dir=getComputedStyle(bar).direction==='rtl'?-1:1;
  let next;
  switch(event.key){
   case 'ArrowRight':next=i+dir;break;
   case 'ArrowLeft':next=i-dir;break;
   case 'Home':next=0;break;
   case 'End':next=buttons.length-1;break;
   default:return;
  }
  event.preventDefault();
  event.stopPropagation();
  focus(buttons[(next+buttons.length)%buttons.length]);
 };
}

// The audience never receives the speaker notes. The new window starts
// covered because the browser may put it on the projector or in a tab.
function speakerWindow(pages,current,go,keys,dispose){
 // An explicit about:blank can schedule a second navigation in Firefox
 // and discard the controls we attach to the initial document.
 const win=window.open('','_blank','popup,width=600,height=720');
 if(!win)return null;
 try{
  win.opener=null;
  const doc=win.document;
  doc.documentElement.lang='de';
  doc.title='AlpineSlides · Sprecheransicht';
  const make=(tag,text='')=>{
   const el=doc.createElement(tag);el.textContent=text;return el;
  };
  doc.head.append(make('style',`
   :root{font:110%/1.5 system-ui,sans-serif;color-scheme:light dark}
   body{margin:0 auto;padding:1rem;max-width:45rem;overflow-wrap:anywhere}
   header,nav{display:flex;flex-wrap:wrap;gap:.65rem;align-items:center}
   header{justify-content:space-between;position:sticky;top:0;background:Canvas;border-bottom:1px solid;padding-block:.6rem}
   h1{font-size:1.05rem;margin:0}h2{font-size:1.5rem;line-height:1.25}
   button{font:inherit;border:1px solid;border-radius:.45rem;background:Canvas;color:CanvasText;min-height:44px;padding:.45rem .8rem}
   button:disabled{opacity:.55}button:focus-visible{outline:3px solid Highlight;outline-offset:3px}
   header button,nav button:last-child{background:#143963;color:white}
   nav{justify-content:center;position:sticky;bottom:0;background:Canvas;padding-block:.75rem}
   article{white-space:pre-wrap;font-size:1.2rem;min-height:5rem;border-inline-start:4px solid #4085be;padding:.75rem}
   @media print{body{display:none}}
  `));
  const header=make('header'),toggle=make('button','Notizen anzeigen');
  const cover=make('p','Dieses Fenster zuerst auf einen privaten Bildschirm verschieben. Bei gespiegelten Bildschirmen sieht das Publikum auch die Notizen.');
  const panel=make('main'),title=make('h2'),notes=make('article'),nextTitle=make('p');
  const nav=make('nav'),back=make('button','Zurück'),count=make('span'),next=make('button','Weiter');
  let visible=false;
  title.setAttribute('aria-live','polite');
  notes.setAttribute('aria-label','Sprechernotizen');
  panel.append(title,notes,nextTitle);header.append(make('h1','Sprecheransicht'),toggle);
  nav.append(back,count,next);doc.body.replaceChildren(header,cover,panel,nav);
  function render(){
   const i=current();
   panel.hidden=!visible;cover.hidden=visible;
   toggle.textContent=visible?'Notizen verbergen':'Notizen anzeigen';
   toggle.setAttribute('aria-pressed',String(visible));
   title.textContent=visible?(pages[i].title||'Ohne Titel'):'';
   notes.textContent=visible?(pages[i].notes||'Keine Sprechernotizen.'):'';
   nextTitle.textContent=!visible?'':pages[i+1]?'Als Nächstes · '+(pages[i+1].title||'Ohne Titel'):'Letzte Folie';
   count.textContent=(i+1)+' / '+pages.length;
   const focused=doc.activeElement;
   back.disabled=i===0;next.disabled=i===pages.length-1;
   if(focused===next&&next.disabled)back.focus();
   if(focused===back&&back.disabled)next.focus();
   win.scrollTo(0,0);
  }
  toggle.onclick=()=>{visible=!visible;render();};
  back.onclick=()=>go(current()-1);next.onclick=()=>go(current()+1);
  doc.onkeydown=event=>{
   if(event.key==='Escape'){visible=false;render();toggle.focus();return;}
   keys(event);
  };
  const alive=()=>{
   // A user can navigate the separate window away from the presentation.
   try{return !win.closed&&win.document===doc;}catch{return false;}
  };
  const clear=()=>{doc.body.replaceChildren();doc.onkeydown=null;dispose(win);};
  win.addEventListener('pagehide',clear,{once:true});
  render();toggle.focus();
  return {win,render,focus:()=>win.focus(),close:()=>{clear();win.close();},alive};
 }catch{
  win.close();return null;
 }
}

// Keep the navigation mounted so that changing slides preserves keyboard
// focus. Only title, body, picture and background enter the audience view.
export function present030(ctx,all,start,translate){
 const pages=all.filter(page=>!page.hidden);
 if(!pages.length)return ctx.notice('Bitte zuerst eine Folie einblenden.');
 // From a hidden slide, begin at the next visible slide or the last visible one.
 start=Math.min(all.slice(0,start).filter(page=>!page.hidden).length,pages.length-1);
 const stage=document.createElement('div'),content=document.createElement('div');
 const title=document.createElement('h2'),body=document.createElement('p');
 const controls=document.createElement('div'),position=document.createElement('span');
 const note=document.createElement('span');
 stage.className='presentation slide';stage.tabIndex=0;
 content.className='slide-content';content.tabIndex=0;
 controls.className='present-nav';
 position.setAttribute('aria-live','polite');note.role='status';
 let index=start;
 const back=button(translate('Zurück'),()=>go(index-1),ctx.notice);
 const next=button(translate('Weiter'),()=>go(index+1),ctx.notice);
 const full=button('Vollbild',toggle,ctx.notice);
 content.append(title,body);
 const speaker=button('Sprecheransicht',openSpeaker,ctx.notice);
 speaker.title='Sprecheransicht in einem eigenen Fenster öffnen';
 let view;
 function openSpeaker(){
  if(view?.alive()){view.focus();return;}
  view=speakerWindow(pages,()=>index,go,keys,win=>{if(view?.win===win)view=null;});
  if(!view)note.textContent='Sprecheransicht blockiert. Bitte Pop-ups für diese Seite erlauben.';
  else sync();
 }
 controls.append(back,position,next,full,speaker,note);
 stage.append(content,controls);
 ctx.show(translate('Bildschirmpräsentation'),stage,'present-dialog');
 const dialog=stage.closest('dialog');
 function go(target){
  if(!pages[target])return;
  index=target;
  const page=pages[index];
  title.textContent=page.title;body.textContent=page.text;
  updateLabels(updateTable(updatePicture(content,page),page),page);
  content.scrollTop=0;
  stage.style.backgroundColor=page.color;
  stage.style.color=slideInk(page.color);
  position.textContent=(index+1)+' / '+pages.length;
  if(view?.alive())view.render();
  const focused=document.activeElement;
  back.disabled=index===0;next.disabled=index===pages.length-1;
  if(focused===back&&back.disabled||focused===next&&next.disabled)stage.focus();
 }
 function sync(){
  const fallback=dialog.classList.contains('slide-expanded');
  const native=document.fullscreenElement===stage;
  full.textContent=native?'Vollbild beenden':fallback?'Fensteransicht beenden':'Vollbild';
  full.setAttribute('aria-pressed',String(native||fallback));
  note.textContent=fallback?'Vollbild nicht verfügbar. Präsentation im Browserfenster.':'';
 }
 async function toggle(){
  if(document.fullscreenElement===stage)await document.exitFullscreen();
  else if(dialog.classList.contains('slide-expanded'))dialog.classList.remove('slide-expanded');
  else{
   try{await stage.requestFullscreen();}
   catch{if(dialog.open)dialog.classList.add('slide-expanded');}
  }
  sync();
 }
 stage.addEventListener('fullscreenchange',sync);
 const cancel=event=>{
  if(dialog.classList.contains('slide-expanded')){
   event.preventDefault();dialog.classList.remove('slide-expanded');sync();
  }
 };
 dialog.addEventListener('cancel',cancel);
 const closeSpeaker=()=>{if(view?.alive())view.close();view=null;};
 window.addEventListener('pagehide',closeSpeaker,{once:true});
 dialog.addEventListener('close',()=>{
  dialog.removeEventListener('cancel',cancel);
  window.removeEventListener('pagehide',closeSpeaker);
  closeSpeaker();
 },{once:true});
 function keys(event){
  if(event.ctrlKey||event.metaKey||event.altKey||event.isComposing)return;
  const targets={ArrowLeft:index-1,PageUp:index-1,ArrowRight:index+1,PageDown:index+1,Home:0,End:pages.length-1};
  if(event.key===' '&&event.target.tagName!=='BUTTON')targets[' ']=index+1;
  if(!Object.hasOwn(targets,event.key))return;
  event.preventDefault();go(targets[event.key]);
 };
 stage.onkeydown=keys;
 go(index);sync();stage.focus();
}

// Decorative letter samples are not command names. Keep the visible shortcut
// or caption in the spoken name where it differs from the longer command.
export function writerLabels(bar){
 for(const glyph of bar.querySelectorAll('.start-icon,.writer-heading-sample,.command-icon,.writer-color-glyph')){
  const text=glyph.firstChild;
  if(text?.nodeType===Node.TEXT_NODE&&text.data.trim()){
   glyph.dataset.glyph=text.data;
   text.remove();
  }
 }
 for(const button of bar.querySelectorAll('.writer-output-tile,.writer-heading-card,.writer-color-control,.start-style-card')){
  const label=button.title;
  const caption=(button.querySelector('.writer-heading-caption,.writer-color-label,.start-tool-label')??button).textContent.trim();
  if(label&&caption&&!label.toLowerCase().includes(caption.toLowerCase()))
   button.setAttribute('aria-label',caption+' – '+label);
 }
}
