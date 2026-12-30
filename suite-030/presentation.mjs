import JSZip from './jszip.min-Brn995oq.js';
import {checkOfficeZipSizes} from './archive.js';

const drawing='http://schemas.openxmlformats.org/drawingml/2006/main';
const mime='application/vnd.openxmlformats-officedocument.presentationml.presentation';
const relations='http://schemas.openxmlformats.org/officeDocument/2006/relationships';

export function parseXml(source){
 if(/<!DOCTYPE|<!ENTITY/i.test(source))throw Error('XML mit Dokumenttyp ist nicht zugelassen.');
 const xml=new DOMParser().parseFromString(source,'application/xml');
 if(xml.querySelector('parsererror'))throw Error('Ungültiges Office-XML.');
 return xml;
}

export async function officeArchive(bytes,part){
 checkOfficeZipSizes(bytes,part);
 const zip=await JSZip.loadAsync(bytes);
 for(const entry of Object.values(zip.files)){
  if(entry.dir)continue;
  if(entry.unsafeOriginalName!==entry.name||/vbaProject|activeX|embeddings|_xmlsignatures|externalLinks|macrosheets/i.test(entry.name))
   throw Error('Aktive, eingebettete oder signierte Inhalte werden nicht unterstützt.');
  if(entry.name.toLowerCase().endsWith('.rels')){
   const xml=parseXml(await entry.async('text'));
   for(const link of xml.getElementsByTagNameNS('*','Relationship')){
    const target=(link.getAttribute('Target')||'').trim();
    if((link.getAttribute('TargetMode')||'Internal').trim()!=='Internal'||/^(?:[a-z][a-z0-9+.\-]*:|[/\\]{2})/i.test(target))
     throw Error('Datei mit externen Verknüpfungen abgelehnt.');
   }
  }
 }
 return zip;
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
  const options={x:0.8,w:11.7,color:'FFFFFF',margin:0,fit:'shrink',valign:'top'};
  slide.addText(page.title,{...options,y:0.6,h:1.4,fontSize:38,bold:true});
  slide.addText(page.text,{...options,y:2.25,h:4.7,fontSize:22});
  if(page.notes)slide.addNotes(page.notes);
 }
 const bytes=await deck.write({outputType:'uint8array'});
 download(name+'.pptx',new Blob([bytes],{type:mime}));
}

export async function editPresentation030(file){
 const zip=await officeArchive(new Uint8Array(await file.arrayBuffer()),'ppt/presentation.xml');
 async function read(name){
  const entry=zip.file(name);
  if(!entry)throw Error('Unvollständige Präsentation.');
  return parseXml(await entry.async('text'));
 }
 const manifest=await read('ppt/presentation.xml');
 const rels=await read('ppt/_rels/presentation.xml.rels');
 const paths=new Map(Array.from(rels.getElementsByTagNameNS('*','Relationship'),
  link=>[link.getAttribute('Id'),link.getAttribute('Target')]));
 const ids=manifest.getElementsByTagNameNS('*','sldId');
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
  const runs=Array.from(xml.getElementsByTagNameNS(drawing,'t'));
  if((total+=runs.length)>5000)throw Error('Mehr als 5000 Textabschnitte.');
  slides.push({path,xml,runs,dirty:false});
 }
 if(!total)throw Error('Keine bearbeitbaren Textabschnitte in dieser Präsentation.');
 // Edit only text nodes in their original shapes. Keep layouts, pictures,
 // animations and relationship parts outside the replacement model.
 const dialog=document.createElement('dialog');
 dialog.className='office-dialog';
 dialog.setAttribute('aria-label','AlpineSlides · PPTX-Text bearbeiten');
 const heading=document.createElement('h2');heading.textContent='AlpineSlides · PPTX-Text bearbeiten';
 const help=document.createElement('p');
 help.textContent='Textabschnitte im Originalformat. Bilder und Layout bleiben im Paket. Längere Texte können überlaufen. Änderungen werden erst beim Download gesichert.';
 const select=document.createElement('select');select.setAttribute('aria-label','Folie');
 slides.forEach(({runs},i)=>select.add(new Option('Folie '+(i+1)+' · '+runs.length+' Abschnitte',i)));
 const fields=document.createElement('section'),footer=document.createElement('footer');
 const save=document.createElement('button'),close=document.createElement('button'),status=document.createElement('p');
 save.textContent='PPTX-Kopie herunterladen';close.textContent='Schließen';status.role='status';
 function render(){
  const slide=slides[select.selectedIndex];
  fields.replaceChildren();
  slide.runs.forEach((node,i)=>{
   const label=document.createElement('label'),input=document.createElement('input');
   label.textContent='Text '+(i+1);input.value=node.textContent;
   input.oninput=()=>{node.textContent=input.value;slide.dirty=true;status.textContent='Ungesicherte Änderung';};
   label.append(input);fields.append(label);
  });
 }
 select.onchange=render;
 save.onclick=async()=>{
  save.disabled=true;select.disabled=true;fields.inert=true;
  try{
   for(const {path,xml,dirty} of slides){
    if(!dirty)continue;
    const source=new XMLSerializer().serializeToString(xml);
    parseXml(source);zip.file(path,source);
   }
   download(file.name.replace(/\.pptx$/i,'-Kopie.pptx'),await zip.generateAsync({type:'blob',mimeType:mime,compression:'DEFLATE'}));
   status.textContent='Download angefordert. Bitte die Kopie vor dem Schließen prüfen.';
  }catch(error){status.textContent=error.message;}
  finally{save.disabled=false;select.disabled=false;fields.inert=false;}
 };
 function exit(){
  if(!save.disabled&&(!slides.some(s=>s.dirty)||confirm('Schließen? Änderungen sind nur in heruntergeladenen Kopien enthalten.')))dialog.close();
 }
 close.onclick=exit;dialog.oncancel=event=>{event.preventDefault();exit();};
 function warnBeforeExit(event){
  if(slides.some(s=>s.dirty)){event.preventDefault();event.returnValue=true;}
 }
 window.addEventListener('beforeunload',warnBeforeExit);
 dialog.onclose=()=>{
  window.removeEventListener('beforeunload',warnBeforeExit);
  dialog.remove();
 };
 footer.append(save,close);dialog.append(heading,help,select,fields,status,footer);
 document.body.append(dialog);render();dialog.showModal();
}
