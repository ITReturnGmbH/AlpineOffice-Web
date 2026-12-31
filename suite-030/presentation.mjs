import {labelHeight} from './slide-labels.js';
import {tableRows} from './slide-table.js';
import {pictureBox,shapeBox} from './slide-image.js';
import {slideInk} from './slide-color.js';
import {readOfficePackage,parseXml} from './archive.js';

const drawing='http://schemas.openxmlformats.org/drawingml/2006/main';
const mime='application/vnd.openxmlformats-officedocument.presentationml.presentation';
const relations='http://schemas.openxmlformats.org/officeDocument/2006/relationships';

export {parseXml};
export async function officeArchive(bytes,part){
 const {default:JSZip}=await import('./jszip.min-Brn995oq.js');
 return readOfficePackage(bytes,part,JSZip);
}

export function download(name,blob){
 const a=document.createElement('a');
 a.href=URL.createObjectURL(blob);a.download=name;
 document.body.append(a);a.click();a.remove();
 setTimeout(()=>URL.revokeObjectURL(a.href),30000);
}

export async function writePresentation(name,pages){
 if(!globalThis.PptxGenJS){
  await new Promise((resolve,reject)=>{
   const script=document.createElement('script');
   script.src=new URL('./pdf-tools/pptxgen.bundle.js',import.meta.url);
   script.onload=resolve;script.onerror=()=>reject(Error('PPTX-Modul nicht verfügbar.'));
   document.head.append(script);
  });
 }
 const deck=new globalThis.PptxGenJS();
 deck.layout='LAYOUT_WIDE';deck.author='AlpineOffice';
 for(const page of pages){
  const slide=deck.addSlide();
  slide.background={color:page.color.slice(1)};
  const options={x:0.8,w:11.7,color:slideInk(page.color).slice(1),margin:0,fit:'shrink',valign:'top'};
  slide.addText(page.title,{...options,y:0.6,h:1.4,fontSize:38,bold:true});
  if(page.shape){
   const {x,y,width,height}=shapeBox(page);
   const {color,kind,side}=page.shape;
   slide.addShape(kind,{x:x/72,y:y/72,w:width/72,h:height/72,fill:{color},line:{transparency:100}});
   options.w=6.1;
   if(side==='left')options.x=460/72;
  }
  if(page.picture){
   const {x,y,width,height}=pictureBox(page.picture);
   slide.addImage({data:page.picture.data,altText:page.picture.alt,x:x/72,y:y/72,w:width/72,h:height/72});
   options.w=6.1;
   if(page.picture.side==='left')options.x=460/72;
  }
  if(page.table){
   const rows=tableRows(page.text);
   slide.addTable(rows.map((row,i)=>row.map(text=>({text,options:{bold:!i}}))),{
    x:0.8,y:2.25,w:11.7,rowH:0.72,fontSize:14,margin:0.06,autoPage:false,
    color:options.color,fill:{color:page.color.slice(1)},border:{type:'solid',pt:1,color:options.color}
   });
  }else slide.addText(page.text,{...options,y:2.25,h:4.7,fontSize:22});
  for(const {text,x,y,width,size,color} of page.labels??[]){
   slide.addText(text,{isTextBox:true,x:x/72,y:y/72,w:width/72,h:labelHeight(size)/72,
    margin:0,fontSize:size,align:'center',valign:'middle',fit:'shrink',color:'FFFFFF',fill:{color}});
  }
  if(page.notes)slide.addNotes(page.notes);
 }
 let bytes=await deck.write({outputType:'uint8array'});
 const tables=pages.flatMap((page,i)=>page.table&&(i===0||page.labels?.length)?[i+1]:[]);
 if(tables.length)bytes=await uniqueTableIds(bytes,tables);
 download(name+'.pptx',new Blob([bytes],{type:mime}));
}

const presentation='http://schemas.openxmlformats.org/presentationml/2006/main';
const children=(node,ns,tag)=>Array.from(node?.children??[]).filter(n=>n.namespaceURI===ns&&n.localName===tag);
const first=(node,ns,tag)=>children(node,ns,tag)[0];

// PptxGenJS 3.12 assigns the first table slideNumber + 1. This can
// duplicate a title or text box ID. Only adjust our own generated slides.
async function uniqueTableIds(bytes,tables){
 const {default:JSZip}=await import('./jszip.min-Brn995oq.js');
 const zip=await JSZip.loadAsync(bytes);
 let changed=false;
 for(const index of tables){
  const path='ppt/slides/slide'+index+'.xml';
  const xml=parseXml(await zip.file(path).async('text'));
  const ids=Array.from(xml.getElementsByTagNameNS(presentation,'cNvPr'));
  const table=ids.find(node=>node.parentElement.localName==='nvGraphicFramePr');
  const used=new Set(ids.filter(node=>node!==table).map(node=>Number(node.getAttribute('id'))));
  if(!table||used.size!==ids.length-1)throw Error('Objekte der Tabellenfolie nicht eindeutig.');
  if(used.has(Number(table.getAttribute('id')))){
   table.setAttribute('id',String(Math.max(...used)+1));
   zip.file(path,new XMLSerializer().serializeToString(xml),{createFolders:false});
   changed=true;
  }
 }
 return changed?zip.generateAsync({type:'uint8array',compression:'DEFLATE'}):bytes;
}

// Follow each slide's own relationship, independent of file numbering or
// presentation order. Page numbers, slide thumbnails and headers are fields,
// not editable note text.
async function speakerNotes(zip,read,slidePath,used){
 const linksPath=slidePath.replace('slides/','slides/_rels/')+'.rels';
 if(!zip.file(linksPath))return;
 const links=await read(linksPath);
 const refs=Array.from(links.getElementsByTagNameNS('*','Relationship'))
  .filter(link=>link.getAttribute('Type')===relations+'/notesSlide');
 if(!refs.length)return;
 const target=refs[0].getAttribute('Target');
 const match=/^(?:\.\.\/|\/ppt\/)(notesSlides\/notesSlide\d+\.xml)$/.exec(target);
 if(refs.length!==1||!match||refs[0].getAttribute('TargetMode')==='External')
  throw Error('Notizen können keiner eindeutigen Folie zugeordnet werden.');
 const path='ppt/'+match[1];
 if(used.has(path))throw Error('Mehrere Folien verweisen auf dieselben Notizen.');
 used.add(path);
 const xml=await read(path),root=xml.documentElement;
 if(root.namespaceURI!==presentation||root.localName!=='notes')throw Error('Ungültige Notizenseite.');
 const tree=first(first(root,presentation,'cSld'),presentation,'spTree');
 const runs=[];
 for(const shape of children(tree,presentation,'sp')){
  const props=first(shape,presentation,'nvSpPr');
  const ph=first(first(props,presentation,'nvPr'),presentation,'ph');
  if(ph?.getAttribute('type')!=='body')continue;
  const locks=first(first(props,presentation,'cNvSpPr'),drawing,'spLocks');
  if(['noTextEdit','noSelect'].some(k=>['1','true'].includes(locks?.getAttribute(k))))continue;
  const body=first(shape,presentation,'txBody');
  for(const para of children(body,drawing,'p')){
   for(const run of children(para,drawing,'r')){
    const text=first(run,drawing,'t');
    if(text)runs.push(text);
   }
  }
 }
 return {path,xml,runs,dirty:false};
}

// Protect calculated fields and text in locked shapes or groups. Resolve
// locks once per object, even for shapes containing thousands of text runs.
export function editableRuns030(xml){
 const locked=new WeakSet();
 for(const kind of ['spLocks','graphicFrameLocks','grpSpLocks']){
  for(const lock of xml.getElementsByTagNameNS(drawing,kind)){
   if(!['noTextEdit','noSelect'].some(k=>['1','true'].includes(lock.getAttribute(k))))continue;
   for(let p=lock.parentElement;p;p=p.parentElement){
    if(p.namespaceURI===presentation&&['sp','graphicFrame','grpSp'].includes(p.localName)){
     locked.add(p);break;
    }
   }
  }
 }
 const texts=xml.getElementsByTagNameNS(drawing,'t');
 if(texts.length>5000)throw Error('Mehr als 5000 Textabschnitte.');
 return Array.from(texts).filter(node=>{
  const run=node.parentElement;
  if(run?.namespaceURI!==drawing||run.localName!=='r')return false;
  for(let parent=run.parentElement;parent;parent=parent.parentElement){
   if(locked.has(parent))return false;
  }
  return true;
 });
}

function formatRun(node,input,index,changed){
 const run=node.parentElement;
 const details=document.createElement('details'),summary=document.createElement('summary');
 details.className='pptx-text-style';
 summary.textContent='Schrift für Text '+index;
 details.append(summary);
 let props=first(run,drawing,'rPr');
 const preview=()=>{
  const enabled=key=>['1','true'].includes(props?.getAttribute(key));
  input.style.fontWeight=enabled('b')?'bold':'';
  input.style.fontStyle=enabled('i')?'italic':'';
  input.style.textDecoration=props?.hasAttribute('u')&&props.getAttribute('u')!=='none'?'underline':'';
 };
 preview();
 details.ontoggle=()=>{
  if(!details.open||details.childElementCount>1)return;
  const panel=document.createElement('div');
  for(const [key,name] of [['b','Fett'],['i','Kursiv'],['u','Unterstrichen']]){
   const label=document.createElement('label'),select=document.createElement('select');
   label.textContent=name;label.append(select);panel.append(label);
   select.setAttribute('aria-label',name+' für Text '+index);
   const current=props?.getAttribute(key);
   const on=key==='u'?'sng':'1',off=key==='u'?'none':'0';
   select.add(new Option('Geerbt',''));
   select.add(new Option('Ein',on));select.add(new Option('Aus',off));
   const value=key==='u'?current:current==='true'?'1':current==='false'?'0':current;
   if(value&&value!==on&&value!==off)select.add(new Option('Originalstil',value));
   select.value=value??'';
   select.onchange=()=>{
    if(!props){
     props=node.ownerDocument.createElementNS(drawing,'a:rPr');
     run.insertBefore(props,node);
    }
    if(select.value)props.setAttribute(key,select.value);
    else props.removeAttribute(key);
    if(!props.attributes.length&&!props.childNodes.length){props.remove();props=null;}
    preview();changed();
   };
  }
  details.append(panel);
 };
 return details;
}

// Split only edited runs on a private copy. The live document stays editable
// across multiple downloads, including removal of previously entered breaks.
function exportPart(part,budget){
 const {xml,multiline}=part;
 if(!multiline?.size)return xml;
 let extra=0;
 const copy=xml.cloneNode(true);
 const originals=Array.from(xml.getElementsByTagNameNS(drawing,'t'));
 const targets=Array.from(copy.getElementsByTagNameNS(drawing,'t'));
 originals.forEach((text,index)=>{
  if(!multiline.has(text))return;
  const target=targets[index],run=target.parentElement;
  const lines=text.textContent.split('\n');
  budget.left-=lines.length-1;
  if(budget.left<0||targets.length+extra+lines.length-1>5000)
   throw Error('Zu viele Textabschnitte. Bitte weniger Zeilenumbrüche verwenden.');
  extra+=lines.length-1;
  if(run.parentElement?.localName!=='p'||run.getElementsByTagNameNS(drawing,'extLst').length)
   throw Error('Zeilenumbrüche in diesem speziellen Textabschnitt werden nicht unterstützt.');
  target.textContent=lines[0];
  const fragment=copy.createDocumentFragment();
  for(let i=1;i<lines.length;i++){
   const next=run.cloneNode(true);
   first(next,drawing,'t').textContent=lines[i];
   fragment.append(copy.createElementNS(drawing,'a:br'),next);
  }
  run.after(fragment);
 });
 return copy;
}

export async function editPresentation030(file){
 if(!file.size||file.size>30*1024*1024)throw Error('Bitte eine Office-Datei bis 30 MB auswählen.');
 const zip=await officeArchive(new Uint8Array(await file.arrayBuffer()),'ppt/presentation.xml');
 async function read(name){
  const entry=zip.file(name);
  if(!entry)throw Error('Unvollständige Präsentation.');
  return parseXml(await entry.async('text'));
 }
 const {positionPanel,shapeTools}=await import('./slide-position.js');
 const manifest=await read('ppt/presentation.xml');
 const rels=await read('ppt/_rels/presentation.xml.rels');
 const paths=new Map(Array.from(rels.getElementsByTagNameNS('*','Relationship'),
  link=>[link.getAttribute('Id'),link.getAttribute('Target')]));
 const list=Array.from(manifest.documentElement.children).find(el=>el.namespaceURI===presentation&&el.localName==='sldIdLst');
 const ids=Array.from(list?.children||[]).filter(el=>el.namespaceURI===presentation&&el.localName==='sldId');
 const sections=manifest.getElementsByTagNameNS('*','sectionLst').length>0;
 const allowMove=!sections&&ids.length===list?.children.length;
 const originalOrder=await zip.file('ppt/presentation.xml').async('uint8array');
 if(!ids.length||ids.length>200)throw Error('Unterstützt werden 1 bis 200 Folien.');
 const slides=[],usedPaths=new Set();
 let total=0;
 for(const id of ids){
  const target=paths.get(id.getAttributeNS(relations,'id'));
  if(!/^(?:\/ppt\/)?slides\/slide\d+\.xml$/.test(target))throw Error('Unbekannter Folienpfad.');
  const path=target.startsWith('/')?target.slice(1):'ppt/'+target;
  if(usedPaths.has(path))throw Error('Doppelte Folienverweise werden nicht unterstützt.');
  usedPaths.add(path);
  const xml=await read(path);
  const runs=editableRuns030(xml);
  const notes=await speakerNotes(zip,read,path,usedPaths);
  if((total+=runs.length+(notes?.runs.length??0))>5000)throw Error('Mehr als 5000 Textabschnitte.');
  slides.push({id,path,xml,runs,notes,dirty:false});
 }
 const reordered=()=>slides.some((slide,i)=>slide.id!==ids[i]);
 const changed=()=>reordered()||slides.some(slide=>slide.dirty||slide.notes?.dirty);
 // Edit text nodes and explicit object offsets in place. Keep layouts, pictures,
 // animations and relationship parts outside the replacement model.
 const dialog=document.createElement('dialog');
 dialog.className='office-dialog';
 dialog.setAttribute('aria-label','AlpineSlides · PPTX bearbeiten');
 const heading=document.createElement('h2');heading.textContent='AlpineSlides · PPTX bearbeiten';
 const help=document.createElement('p');
 help.textContent='Text und Schrift einzelner Abschnitte sowie vorhandene Sprechernotizen bearbeiten. „Geerbt“ übernimmt die Vorgabe aus Absatz oder Vorlage. Enter fügt einen Zeilenumbruch ein. Beim erneuten Öffnen ist jede Zeile ein eigener Textabschnitt. Bilder und Layoutvorlagen bleiben im Paket. Längere Texte können überlaufen. Änderungen werden erst beim Download gesichert.';
 const select=document.createElement('select');select.setAttribute('aria-label','Folie');
 const nav=document.createElement('div');nav.className='pptx-navigation';
 const back=document.createElement('button'),forward=document.createElement('button');
 back.textContent='Folie nach vorne';forward.textContent='Folie nach hinten';
 nav.append(select,back,forward);
 if(!allowMove)help.textContent+=' Bei Abschnitten oder erweiterten Folienlisten ist die Reihenfolge geschützt.';
 function title(slide,index){
  const first=slide.runs.find(run=>run.textContent.trim());
  return 'Folie '+(index+1)+' · '+(first?.textContent.trim().slice(0,55)||'Ohne Text');
 }
 function refresh(index){
  select.replaceChildren();
  slides.forEach((slide,i)=>select.add(new Option(title(slide,i),i)));
  select.selectedIndex=index;render();
 }
 function move(delta){
  const index=select.selectedIndex,next=index+delta;
  if(!allowMove||save.disabled||!slides[next])return;
  [slides[index],slides[next]]=[slides[next],slides[index]];
  refresh(next);
  status.textContent='Folie auf Position '+(next+1)+' von '+slides.length+'.';
  select.focus();
 }
 back.onclick=()=>move(-1);
 forward.onclick=()=>move(1);
 const fields=document.createElement('section'),footer=document.createElement('footer');
 const save=document.createElement('button'),close=document.createElement('button'),status=document.createElement('p');
 save.textContent='PPTX-Kopie herunterladen';close.textContent='Schließen';status.role='status';
 function render(){
  const slide=slides[select.selectedIndex];
  back.disabled=!allowMove||select.selectedIndex===0;
  forward.disabled=!allowMove||select.selectedIndex===slides.length-1;
  fields.replaceChildren();
  if(!slide.runs.length)fields.textContent='Diese Folie enthält keine bearbeitbaren Textabschnitte.';
  const shapes=shapeTools(manifest,slide,(message,newText)=>{
   const previous=slide.runs.length;
   slide.runs=editableRuns030(slide.xml);
   total+=slide.runs.length-previous;
   select.selectedOptions[0].textContent=title(slide,select.selectedIndex);
   slide.dirty=true;render();status.textContent=message;
   if(newText){
    const field=fields.querySelectorAll('textarea')[slide.runs.indexOf(newText)];
    field.focus();field.select();
   }else fields.querySelector('[aria-pressed="true"]')?.focus();
  },5000-total);
  if(shapes)fields.append(shapes);
  const positions=positionPanel(manifest,slide,(message='Ungesicherte Position')=>{
   slide.dirty=true;status.textContent=message;
  });
  if(positions)fields.append(positions);
  function editRuns(part,caption){
   part.runs.forEach((node,i)=>{
    const label=document.createElement('label'),input=document.createElement('textarea');input.rows=2;
    label.textContent=caption+' '+(i+1);input.value=node.textContent;
    input.oninput=()=>{
     node.textContent=input.value;part.dirty=true;
     part.previews?.get(node)?.();
     part.multiline??=new Set();
     if(input.value.includes('\n'))part.multiline.add(node);
     else part.multiline.delete(node);
     if(part===slide)select.selectedOptions[0].textContent=title(slide,select.selectedIndex);
     status.textContent='Ungesicherte Änderung';
    };
    label.append(input);fields.append(label);
    if(part===slide)fields.append(formatRun(node,input,i+1,()=>{
     slide.dirty=true;status.textContent='Ungesicherte Schriftänderung';
    }));
   });
  }
  editRuns(slide,'Text');
  if(slide.notes?.runs.length){
   const heading=document.createElement('h3');
   heading.textContent='Sprechernotizen';
   fields.append(heading);
   editRuns(slide.notes,'Notiz');
  }
 }
 select.onchange=render;
 save.onclick=async()=>{
  // Ctrl+S does not move focus like a click on the download button.
  const input=document.activeElement;
  if(fields.contains(input)&&input.type==='number')input.blur();
  save.disabled=true;nav.inert=true;fields.inert=true;
  try{
   const budget={left:5000-total};
   for(const part of slides.flatMap(s=>s.notes?[s,s.notes]:[s])){
    const {path,dirty}=part;
    if(!dirty)continue;
    const xml=exportPart(part,budget);
    const source=new XMLSerializer().serializeToString(xml);
    parseXml(source);zip.file(path,source,{createFolders:false});
   }
   // Keep slide IDs and relationship targets together. Moving an existing
   // element changes the show order without renaming any media or slide parts.
   if(reordered()){
    for(const slide of slides)list.appendChild(slide.id);
    const source=new XMLSerializer().serializeToString(manifest);
    parseXml(source);
    zip.file('ppt/presentation.xml',source,{createFolders:false});
   }else zip.file('ppt/presentation.xml',originalOrder,{createFolders:false});
   download(file.name.replace(/\.pptx$/i,'-Kopie.pptx'),await zip.generateAsync({type:'blob',mimeType:mime,compression:'DEFLATE'}));
   status.textContent='Download angefordert. Bitte die Kopie vor dem Schließen prüfen.';
  }catch(error){status.textContent=error.message;}
  finally{save.disabled=false;nav.inert=false;fields.inert=false;}
 };
 dialog.onkeydown=event=>{
  if((event.ctrlKey||event.metaKey)&&!event.altKey&&event.key.toLowerCase()==='s'){
   event.preventDefault();event.stopPropagation();
   if(!event.repeat&&!save.disabled)save.click();
  }
 };
 function exit(){
  if(!save.disabled&&(!changed()||confirm('Schließen? Änderungen sind nur in heruntergeladenen Kopien enthalten.')))dialog.close();
 }
 close.onclick=exit;dialog.oncancel=event=>{event.preventDefault();exit();};
 function warnBeforeExit(event){
  if(changed()){event.preventDefault();event.returnValue=true;}
 }
 window.addEventListener('beforeunload',warnBeforeExit);
 dialog.onclose=()=>{
  window.removeEventListener('beforeunload',warnBeforeExit);
  dialog.remove();
 };
 footer.append(save,close);dialog.append(heading,help,nav,fields,status,footer);
 document.body.append(dialog);refresh(0);dialog.showModal();
}
