import {labelHeight,labelInset,labelFace} from './slide-labels.js';
import {tableRows} from './slide-table.js';
import {pictureBox,shapeBox} from './slide-image.js';
import {slideInk,slidePalette} from './slide-color.js';
import {checkOfficeZipSizes,readOfficePackage,parseXml} from './archive.js';

const drawing='http://schemas.openxmlformats.org/drawingml/2006/main';
const mime='application/vnd.openxmlformats-officedocument.presentationml.presentation';
const relations='http://schemas.openxmlformats.org/officeDocument/2006/relationships';

export {parseXml};
export async function officeArchive(bytes,part,format){
 const {default:JSZip}=await import('./jszip.min-Brn995oq.js');
 return readOfficePackage(bytes,part,JSZip,format);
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
  slide.hidden=!!page.hidden;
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
  for(const {text,x,y,width,size,color,align,underline,face} of page.labels??[]){
   const {family,bold,italic}=labelFace(face);
   slide.addText(text,{isTextBox:true,x:x/72,y:y/72,w:width/72,h:labelHeight(size)/72,
    // The pinned PPTX writer takes left, right, bottom and top in points.
    margin:align&&align!=='center'?[labelInset,labelInset,0,0]:0,
    fontFace:family,bold,italic,fontSize:size,align:align??'center',underline:underline?{style:'sng'}:undefined,
    valign:'middle',fit:'shrink',color:'FFFFFF',fill:{color}});
  }
  if(page.notes)slide.addNotes(page.notes);
 }
 let bytes=await deck.write({outputType:'uint8array'});
 const tables=pages.flatMap((page,i)=>page.table&&(i===0||page.labels?.length)?[i+1]:[]);
 const hidden=pages.filter(page=>page.hidden).length;
 if(tables.length||hidden)bytes=await finalizeSlides(bytes,tables,hidden);
 download(name+'.pptx',new Blob([bytes],{type:mime}));
}

const presentation='http://schemas.openxmlformats.org/presentationml/2006/main';
const children=(node,ns,tag)=>Array.from(node?.children??[]).filter(n=>n.namespaceURI===ns&&n.localName===tag);
const first=(node,ns,tag)=>children(node,ns,tag)[0];

// The slide's show attribute controls the presentation. Keep the optional
// extended property in sync without adding new parts to imported files.
async function updateCounts(zip,counts,write){
 const path='docProps/app.xml';
 if(!zip.file(path))return;
 const xml=parseXml(await zip.file(path).async('text'));
 let changed=false;
 for(const [key,count] of Object.entries(counts)){
  const node=first(xml.documentElement,'http://schemas.openxmlformats.org/officeDocument/2006/extended-properties',key);
  if(!node||node.textContent===String(count))continue;
  node.textContent=String(count);
  changed=true;
 }
 if(changed)write(path,xml);
}

// PptxGenJS 3.12 assigns the first table slideNumber + 1. This can
// duplicate a title or text box ID. Only adjust our own generated slides.
async function finalizeSlides(bytes,tables,hidden){
 const {default:JSZip}=await import('./jszip.min-Brn995oq.js');
 const zip=await JSZip.loadAsync(bytes);
 let changed=false;
 if(hidden)await updateCounts(zip,{HiddenSlides:hidden},(path,xml)=>{
  zip.file(path,new XMLSerializer().serializeToString(xml),{createFolders:false});
  changed=true;
 });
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

const packageRels='http://schemas.openxmlformats.org/package/2006/relationships';
const contentTypes='http://schemas.openxmlformats.org/package/2006/content-types';
const relPart=path=>path.replace(/([^/]+)$/,'_rels/$1.rels');
const related=(xml,type)=>children(xml.documentElement,packageRels,'Relationship')
 .filter(link=>link.getAttribute('Type')===relations+'/'+type);
// XML Schema booleans accept surrounding whitespace. Treat an
// unrecognized lock as protected rather than allowing an unintended edit.
const preventsTextEdit=lock=>['noTextEdit','noSelect'].some(key=>
 lock.hasAttribute(key)&&!['0','false'].includes(lock.getAttribute(key).trim()));
// A hidden group suppresses all descendants even if the child has
// hidden="0". Visibility here is independent of the slide's show flag.
function hiddenObjects(xml){
 const hidden=new Set();
 for(const props of xml.getElementsByTagNameNS(presentation,'cNvPr')){
  const owner=props.parentElement?.parentElement;
  if(owner&&props.hasAttribute('hidden')&&!['0','false'].includes(props.getAttribute('hidden').trim()))
   hidden.add(owner);
 }
 return hidden;
}
const textLocked=shape=>{
 const props=first(shape,presentation,'nvSpPr');
 return children(first(props,presentation,'cNvSpPr'),drawing,'spLocks').some(preventsTextEdit);
};

// Only reuse an unambiguous notes master. Never copy another slide's notes,
// thumbnail references, placeholders with custom text or creation IDs.
async function noteTemplate(read,rels,manifest){
 const masters=related(rels,'notesMaster');
 if(masters.length!==1)return;
 const ids=Array.from(manifest.getElementsByTagNameNS(presentation,'notesMasterId'));
 if(ids.length&&(ids.length!==1||ids[0].getAttributeNS(relations,'id')!==masters[0].getAttribute('Id')))return;
 const match=/^(?:\/ppt\/)?(notesMasters\/notesMaster\d+\.xml)$/.exec(masters[0].getAttribute('Target'));
 if(!match)return;
 const root=(await read('ppt/'+match[1])).documentElement;
 if(root.namespaceURI!==presentation||root.localName!=='notesMaster')return;
 const tree=first(first(root,presentation,'cSld'),presentation,'spTree');
 const hidden=hiddenObjects(root);
 if(hidden.has(tree))return;
 const indices=new Map();
 for(const shape of children(tree,presentation,'sp')){
  const props=first(shape,presentation,'nvSpPr');
  const ph=first(first(props,presentation,'nvPr'),presentation,'ph');
  const type=ph?.getAttribute('type');
  if(type!=='body'&&type!=='sldImg')continue;
  const idx=ph.getAttribute('idx')??'0';
  if(!/^\d{1,9}$/.test(idx)||indices.has(type)||hidden.has(shape)||type==='body'&&textLocked(shape))return;
  indices.set(type,idx);
 }
 if(indices.size!==2||indices.get('body')===indices.get('sldImg'))return;
 return {master:match[1],indices};
}

function blankNote(template,slidePath,links){
 const shape=(type,id,body='')=>`<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="${type}"/>
  <p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr>
  <p:ph type="${type}" idx="${template.indices.get(type)}"/></p:nvPr></p:nvSpPr>
  <p:spPr/>${body}</p:sp>`;
 const xml=parseXml(`<p:notes xmlns:p="${presentation}" xmlns:a="${drawing}"><p:cSld><p:spTree>
  <p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/>
  ${shape('sldImg',2)}${shape('body',3,'<p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:r><a:t/></a:r></a:p></p:txBody>')}
  </p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:notes>`);
 const backlinks=parseXml(`<Relationships xmlns="${packageRels}">
  <Relationship Id="rId1" Type="${relations}/notesMaster" Target="../${template.master}"/>
  <Relationship Id="rId2" Type="${relations}/slide" Target="../${slidePath.slice(4)}"/>
 </Relationships>`);
 const runs=[xml.getElementsByTagNameNS(drawing,'t')[0]];
 return {xml,runs,pending:runs,dirty:false,links,backlinks,slidePath};
}

// Only bootstrap a clean presentation. Do not repair dangling references or
// choose between multiple themes. Existing notes masters use noteTemplate.
async function firstNoteTemplate(zip,read,rels,manifest){
 const root=manifest.documentElement;
 if(related(rels,'notesMaster').length||first(root,presentation,'notesMasterIdLst')||
    Object.keys(zip.files).some(name=>/^ppt\/notes(?:Masters|Slides)\/.+/i.test(name)))return;
 const themes=related(rels,'theme');
 if(themes.length!==1)return;
 const theme=/^(?:\/ppt\/)?(theme\/theme\d+\.xml)$/.exec(themes[0].getAttribute('Target'))?.[1];
 if(!theme||!zip.file('ppt/'+theme))return;
 const size=first(root,presentation,'notesSz');
 const width=Number(size?.getAttribute('cx')),height=Number(size?.getAttribute('cy'));
 if(![width,height].every(n=>Number.isSafeInteger(n)&&n>=914400&&n<=51206400))return;
 const themeRoot=(await read('ppt/'+theme)).documentElement;
 if(themeRoot.namespaceURI!==drawing||themeRoot.localName!=='theme')return;
 const types=await read('[Content_Types].xml');
 if(children(types.documentElement,contentTypes,'Override').some(node=>
  /^\/ppt\/notes(?:Masters|Slides)\//i.test(node.getAttribute('PartName'))))return;
 return {master:'notesMasters/notesMaster1.xml',indices:new Map([['sldImg','1'],['body','2']]),theme,width,height};
}

// Build the master, its theme relationship and the two package declarations
// on export only. Work on copies so clearing all new notes removes every part.
function attachMaster(template,manifest,rels,types,write){
 const {width,height,theme,master}=template;
 const shape=(type,id,top)=>`<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="${type}"/>
  <p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr>
  <p:ph type="${type}" idx="${template.indices.get(type)}"/></p:nvPr></p:nvSpPr>
  <p:spPr><a:xfrm><a:off x="${Math.round(width*.1)}" y="${Math.round(height*top)}"/>
  <a:ext cx="${Math.round(width*.8)}" cy="${Math.round(height*.4)}"/></a:xfrm>
  <a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr>
  ${type==='body'?'<p:txBody><a:bodyPr/><a:lstStyle/><a:p/></p:txBody>':''}</p:sp>`;
 const xml=parseXml(`<p:notesMaster xmlns:p="${presentation}" xmlns:a="${drawing}"><p:cSld><p:spTree>
  <p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/>
  ${shape('sldImg',2,.06)}${shape('body',3,.52)}</p:spTree></p:cSld>
  <p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2"
   accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/>
  <p:notesStyle><a:lvl1pPr><a:defRPr sz="1200"/></a:lvl1pPr></p:notesStyle></p:notesMaster>`);
 const path='ppt/'+master;
 write(path,xml);
 write(relPart(path),parseXml(`<Relationships xmlns="${packageRels}">
  <Relationship Id="rId1" Type="${relations}/theme" Target="../${theme}"/></Relationships>`));
 const override=types.createElementNS(contentTypes,'Override');
 override.setAttribute('PartName','/'+path);
 override.setAttribute('ContentType','application/vnd.openxmlformats-officedocument.presentationml.notesMaster+xml');
 types.documentElement.append(override);
 const links=rels.cloneNode(true);
 const id=addRelationship(links,'notesMaster',master);
 write('ppt/_rels/presentation.xml.rels',links);
 const root=manifest.documentElement;
 const list=manifest.createElementNS(presentation,'p:notesMasterIdLst');
 const ref=manifest.createElementNS(presentation,'p:notesMasterId');
 ref.setAttributeNS(relations,'r:id',id);
 list.append(ref);
 root.insertBefore(list,first(root,presentation,'handoutMasterIdLst')??first(root,presentation,'sldIdLst'));

}

function addRelationship(links,type,target){
 const ids=new Set(Array.from(links.documentElement.children,el=>el.getAttribute('Id')));
 let id=1;
 while(ids.has('rId'+id))id++;
 const link=links.createElementNS(packageRels,'Relationship');
 link.setAttribute('Id','rId'+id);
 link.setAttribute('Type',relations+'/'+type);
 link.setAttribute('Target',target);
 links.documentElement.append(link);
 return 'rId'+id;
}

function attachNote(part,types,used,write){
 let n=1,path;
 do{path='ppt/notesSlides/notesSlide'+(n++)+'.xml';}
 while(used.has(path.toLowerCase())||used.has(relPart(path).toLowerCase()));
 used.add(path.toLowerCase());
 const links=part.links.cloneNode(true);
 addRelationship(links,'notesSlide','../'+path.slice(4));
 const override=types.createElementNS(contentTypes,'Override');
 override.setAttribute('PartName','/'+path);
 override.setAttribute('ContentType','application/vnd.openxmlformats-officedocument.presentationml.notesSlide+xml');
 types.documentElement.append(override);
 write(relPart(part.slidePath),links);
 write(relPart(path),part.backlinks);
 return path;
}

// Follow each slide's own relationship, independent of file numbering or
// presentation order. Page numbers, slide thumbnails and headers are fields,
// not editable note text.
// A picture description belongs to its own cNvPr, even when several
// pictures share one image. Never read or rewrite the media itself.
function pictureDescriptions(xml,zip,links,hidden){
 const tree=first(first(xml.documentElement,presentation,'cSld'),presentation,'spTree');
 const pictures=children(tree,presentation,'pic');
 if(!links||hidden.has(tree)||pictures.length>100)return [];
 const unique=(parent,ns,key)=>{
  const matches=children(parent,ns,key);
  if(matches.length===1)return matches[0];
 };
 const result=[];
 for(const pic of pictures){
  if(hidden.has(pic))continue;
  const nv=unique(pic,presentation,'nvPicPr'),props=unique(nv,presentation,'cNvPr');
  const blip=unique(unique(pic,presentation,'blipFill'),drawing,'blip');
  if(!props||!blip||blip.hasAttributeNS(relations,'link')||
     pic.getElementsByTagNameNS('*','decorative').length||
     pic.getElementsByTagNameNS(presentation,'ph').length||
     ['videoFile','audioFile','wavAudioFile','quickTimeFile','media','svgBlip'].some(tag=>
      pic.getElementsByTagNameNS('*',tag).length)||
     Array.from(pic.getElementsByTagNameNS(drawing,'picLocks')).some(lock=>
      lock.hasAttribute('noSelect')&&!['0','false'].includes(lock.getAttribute('noSelect').trim())))continue;
  const rel=links.get(blip.getAttributeNS(relations,'embed'));
  if(rel?.getAttribute('Type')!==relations+'/image'||
     ![null,'Internal'].includes(rel.getAttribute('TargetMode')))continue;
  const media=/^(?:\.\.\/|\/ppt\/)(media\/[\w.-]+\.(?:png|jpe?g))$/i.exec(rel.getAttribute('Target'));
  if(media&&zip.file('ppt/'+media[1]))result.push(props);
 }
 return result;
}

async function speakerNotes(zip,read,slidePath,used,template,links){
 if(!links)return;
 const refs=related(links,'notesSlide');
 if(!refs.length){
  if(template&&links.documentElement.namespaceURI===packageRels&&related(links,'slideLayout').length===1)
   return blankNote(template,slidePath,links);
  return;
 }
 const target=refs[0].getAttribute('Target');
 const match=/^(?:\.\.\/|\/ppt\/)(notesSlides\/notesSlide\d+\.xml)$/.exec(target);
 if(refs.length!==1||!match||refs[0].getAttribute('TargetMode')==='External')
  throw Error('Notizen können keiner eindeutigen Folie zugeordnet werden.');
 const path='ppt/'+match[1];
 if(used.has(path))throw Error('Mehrere Folien verweisen auf dieselben Notizen.');
 used.add(path);
 const backlinks=await read(relPart(path));
 relationshipMap(backlinks);
 const reverse=related(backlinks,'slide');
 const dest=reverse[0]?.getAttribute('Target');
 if(reverse.length!==1||!['/'+slidePath,'../'+slidePath.slice(4)].includes(dest))
  throw Error('Notizenseite verweist nicht eindeutig auf ihre Folie.');
 const xml=await read(path),root=xml.documentElement;
 validateSlidePart(xml,'notes');
 const tree=first(first(root,presentation,'cSld'),presentation,'spTree');
 const runs=[],pending=[],hidden=hiddenObjects(xml);
 for(const shape of children(tree,presentation,'sp')){
  const props=first(shape,presentation,'nvSpPr');
  const ph=first(first(props,presentation,'nvPr'),presentation,'ph');
  if(ph?.getAttribute('type')!=='body')continue;
  if(hidden.has(tree)||hidden.has(shape)||textLocked(shape))continue;
  const body=first(shape,presentation,'txBody');
  // Populate a plain empty placeholder only in memory until text is entered.
  const paras=children(body,drawing,'p');
  if(paras.length===1&&Array.from(paras[0].children).every(el=>
    el.namespaceURI===drawing&&['pPr','endParaRPr'].includes(el.localName))){
   const run=xml.createElementNS(drawing,'a:r');
   run.append(xml.createElementNS(drawing,'a:t'));
   paras[0].insertBefore(run,first(paras[0],drawing,'endParaRPr')??null);
   pending.push(run.firstElementChild);
  }
  for(const para of children(body,drawing,'p')){
   for(const run of children(para,drawing,'r')){
    const text=first(run,drawing,'t');
    if(text)runs.push(text);
   }
  }
 }
 return {path,xml,runs,pending,concealed:hidden.size>0,dirty:false};
}

// Protect calculated fields and text in locked shapes or groups. Resolve
// locks once per object, even for shapes containing thousands of text runs.
export function editableRuns030(xml,hidden=hiddenObjects(xml)){
 const locked=new WeakSet(hidden);
 // Character offsets in animation targets refer to the whole shape,
 // not just the individual run being edited. Protect all its runs.
 const targets=new Set();
 for(const range of xml.getElementsByTagNameNS(presentation,'charRg')){
  const text=range.parentElement,target=text?.parentElement;
  if(text?.namespaceURI===presentation&&text.localName==='txEl'&&
     target?.namespaceURI===presentation&&target.localName==='spTgt'){
   const id=target.getAttribute('spid')?.trim();
   if(/^\+?\d+$/.test(id))targets.add(Number(id));
  }
 }
 if(targets.size)for(const props of xml.getElementsByTagNameNS(presentation,'cNvPr')){
  const id=props.getAttribute('id')?.trim(),shape=props.parentElement?.parentElement;
  if(shape&&/^\+?\d+$/.test(id)&&targets.has(Number(id)))locked.add(shape);
 }
 // Changing only one compatibility branch leaves other viewers showing
 // stale text. Preserve both until their contents can be edited together.
 for(const alternative of xml.getElementsByTagNameNS(
  'http://schemas.openxmlformats.org/markup-compatibility/2006','AlternateContent'))locked.add(alternative);
 for(const kind of ['spLocks','graphicFrameLocks','grpSpLocks']){
  for(const lock of xml.getElementsByTagNameNS(drawing,kind)){
   if(!preventsTextEdit(lock))continue;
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

// Only edit a single opaque sRGB fill. In particular, theme references
// and color transforms (including alpha) must survive edits to other styles.
function runColor(run,props){
 if(!props)return '';
 if(children(run,drawing,'rPr').length!==1)return null;
 const fills=[];
 for(const node of props.children){
  if(node.namespaceURI!==drawing)return null;
  if(['noFill','solidFill','gradFill','blipFill','pattFill','grpFill'].includes(node.localName))fills.push(node);
 }
 if(!fills.length)return '';
 const fill=fills[0],rgb=first(fill,drawing,'srgbClr');
 if(fills.length!==1||fill.localName!=='solidFill'||fill.childElementCount!==1||!rgb||rgb.childElementCount)return null;
 for(const node of [fill,rgb]){
  if(Array.from(node.attributes).some(a=>a.namespaceURI!=='http://www.w3.org/2000/xmlns/'&&
    !(node===rgb&&!a.namespaceURI&&a.name==='val')))return null;
 }
 const value=rgb.getAttribute('val');
 return /^[0-9a-f]{6}$/i.test(value)?'#'+value.toLowerCase():null;
}

function applyRunColor(props,value){
 const xml=props.ownerDocument;
 first(props,drawing,'solidFill')?.remove();
 if(!value)return;
 const fill=xml.createElementNS(drawing,'a:solidFill');
 const rgb=xml.createElementNS(drawing,'a:srgbClr');
 rgb.setAttribute('val',value.slice(1).toUpperCase());
 fill.append(rgb);
 // DrawingML places the fill after the outline, before effects and fonts.
 const outline=first(props,drawing,'ln');
 props.insertBefore(fill,outline?outline.nextElementSibling:props.firstElementChild);
}

const alignments=new Map([
 ['',['Geerbt','']],['l',['Linksbündig','left']],['ctr',['Zentriert','center']],
 ['r',['Rechtsbündig','right']],['just',['Blocksatz','justify']]
]);

// Only the first run presents a selector. Keep fields, uncommon alignment
// modes and ambiguous XML untouched, even if a neighbouring run is editable.
function paragraphStyle(paragraph){
 const body=paragraph?.parentElement;
 if(paragraph?.namespaceURI!==drawing||paragraph.localName!=='p'||
    body?.namespaceURI!==presentation||body.localName!=='txBody'||
    body.parentElement?.namespaceURI!==presentation||body.parentElement.localName!=='sp')return;
 const properties=children(paragraph,drawing,'pPr');
 if(properties.length>1||properties.length&&properties[0]!==paragraph.firstElementChild)return;
 for(const part of paragraph.children){
  if(part.namespaceURI!==drawing||!['pPr','r','br','endParaRPr'].includes(part.localName))return;
 }
 const value=properties[0]?.getAttribute('algn')??'';
 if(!alignments.has(value))return;
 return {paragraph,value,inputs:[]};
}

// Keep the original properties node and its children. History only swaps
// the alignment and whether the node itself was present.
function setAlignment(paragraph,value,keepEmpty=false){
 let props=first(paragraph,drawing,'pPr');
 const previous={paragraph,value:props?.getAttribute('algn')??'',keepEmpty:!!props};
 if(!props&&(value||keepEmpty)){
  props=paragraph.ownerDocument.createElementNS(drawing,'a:pPr');
  paragraph.prepend(props);
 }
 if(value)props.setAttribute('algn',value);
 else if(props){
  props.removeAttribute('algn');
  if(!keepEmpty&&!props.attributes.length&&!props.childNodes.length)props.remove();
 }
 return previous;
}

function alignmentControl(group,index,changed){
 const label=document.createElement('label'),select=document.createElement('select');
 label.textContent='Absatzausrichtung';
 select.setAttribute('aria-label','Absatzausrichtung ab Text '+index);
 for(const [key,[name]] of alignments)select.add(new Option(name,key));
 select.value=group.value;
 select.onchange=()=>{
  const value=select.value;
  if(!alignments.has(value)||value===group.value)return;
  const previous=setAlignment(group.paragraph,value);
  group.value=value;
  for(const field of group.inputs)field.style.textAlign=alignments.get(value)[1];
  changed(previous);
 };
 label.append(select);
 return label;
}

function formatRun(node,input,index,changed,group){
 if(group){
  group.inputs.push(input);
  input.style.textAlign=alignments.get(group.value)[1];
 }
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
  if(group?.inputs[0]===input)panel.append(alignmentControl(group,index,changed));
  for(const [key,name] of [['b','Fett'],['i','Kursiv'],['u','Unterstrichen'],['sz','Schriftgröße'],['color','Schriftfarbe']]){
   const label=document.createElement('label'),select=document.createElement('select');
   label.textContent=name;label.append(select);panel.append(label);
   select.setAttribute('aria-label',name+' für Text '+index);
   const current=key==='color'?runColor(run,props):props?.getAttribute(key);
   select.add(new Option('Geerbt',''));
   if(key==='color'){
    if(current===null){
     select.replaceChildren(new Option('Originalfarbe geschützt'));
     select.disabled=true;
     continue;
    }
    const colors=[['Schwarz','#000000'],['Weiß','#ffffff'],...slidePalette];
    for(const [name,value] of colors)select.add(new Option(name,value));
    if(current&&!colors.some(([,value])=>value===current))select.add(new Option('Original '+current,current));
    select.value=current;
    label.className='pptx-text-color';
    label.style.setProperty('--pptx-ink',current);
   }else if(key==='sz'){
    // DrawingML stores hundredths of a point. Preserve imported sizes
    // outside the preset list without rounding them to a nearby option.
    const sizes=[8,9,10,11,12,14,16,18,20,22,24,28,32,36,40,44,48,54,60,66,72,80,88,96];
    for(const size of sizes)select.add(new Option(size+' pt',String(size*100)));
    if(current&&!sizes.some(size=>String(size*100)===current)){
     const caption=/^\d+$/.test(current)&&Number(current)>=100&&Number(current)<=400000?
      (Number(current)/100).toLocaleString('de-AT')+' pt':'Originalgröße';
     select.add(new Option(caption,current));
    }
    select.value=current??'';
   }else{
    const on=key==='u'?'sng':'1',off=key==='u'?'none':'0';
    select.add(new Option('Ein',on));select.add(new Option('Aus',off));
    const value=key==='u'?current:current==='true'?'1':current==='false'?'0':current;
    if(value&&value!==on&&value!==off)select.add(new Option('Originalstil',value));
    select.value=value??'';
   }
   select.onchange=()=>{
    const previous=props?.cloneNode(true);
    if(!props){
     props=node.ownerDocument.createElementNS(drawing,'a:rPr');
     run.insertBefore(props,node);
    }
    if(key==='color'){
     applyRunColor(props,select.value);
     label.style.setProperty('--pptx-ink',select.value);
    }else if(select.value)props.setAttribute(key,select.value);
    else props.removeAttribute(key);
    if(!props.attributes.length&&!props.childNodes.length){props.remove();props=null;}
    preview();changed({run,props:previous});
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

// Only replace plain, local RGB backgrounds. Leave theme references,
// effects, transparency, media and extension markup intact.
function backgroundColor(xml){
 const root=xml.documentElement;
 const common=children(root,presentation,'cSld');
 if(root.namespaceURI!==presentation||root.localName!=='sld'||common.length!==1)return null;
 const body=common[0],backgrounds=children(body,presentation,'bg');
 if(children(body,presentation,'spTree').length!==1||
    root.getElementsByTagNameNS(presentation,'bg').length!==backgrounds.length)return null;
 if(!backgrounds.length)return body.firstElementChild===first(body,presentation,'spTree')?'inherit':null;
 const bg=backgrounds[0],props=first(bg,presentation,'bgPr');
 const fill=first(props,drawing,'solidFill'),rgb=first(fill,drawing,'srgbClr');
 const effects=first(props,drawing,'effectLst');
 if(backgrounds.length!==1||body.firstElementChild!==bg||!rgb||rgb.childElementCount||
    bg.childElementCount!==1||fill.childElementCount!==1||props.firstElementChild!==fill||
    props.childElementCount!==(effects?2:1)||effects?.childElementCount||effects?.attributes.length)return null;
 for(const node of [bg,props,fill,rgb]){
  if(Array.from(node.attributes).some(a=>a.namespaceURI!=='http://www.w3.org/2000/xmlns/'&&
    !(node===rgb&&!a.namespaceURI&&a.name==='val')))return null;
 }
 const color=rgb.getAttribute('val');
 return /^[0-9a-f]{6}$/i.test(color)?'#'+color.toLowerCase():null;
}
function applyBackground(xml,color){
 const body=first(xml.documentElement,presentation,'cSld');
 first(body,presentation,'bg')?.remove();
 if(color==='inherit')return;
 if(!/^#[0-9a-f]{6}$/i.test(color))throw Error('Ungültige Folienfarbe.');
 const bg=xml.createElementNS(presentation,'p:bg');
 const props=xml.createElementNS(presentation,'p:bgPr');
 const fill=xml.createElementNS(drawing,'a:solidFill');
 const rgb=xml.createElementNS(drawing,'a:srgbClr');
 rgb.setAttribute('val',color.slice(1).toUpperCase());
 fill.append(rgb);props.append(fill);bg.append(props);
 body.insertBefore(bg,first(body,presentation,'spTree'));
}

// Preserve unsupported transitions as a whole, including audio and extensions.
const speeds=new Map([['default','Vorgabe'],['slow','Langsam'],['med','Mittel'],['fast','Schnell']]);
function advanceOptions(original){
 const choices=new Map([['click','Nur per Klick']]);
 const times=new Set([3000,5000,10000,15000,30000,60000]);
 if(original==='locked')choices.set('locked','Ohne Klick und Zeit (Original)');
 if(original.includes(':'))times.add(Number(original.split(':')[1]));
 for(const ms of [...times].sort((a,b)=>a-b)){
  const seconds=(ms/1000).toLocaleString('de-AT',{useGrouping:false});
  choices.set('auto:'+ms,'Nur nach '+seconds+' s');
  choices.set('both:'+ms,'Nach '+seconds+' s oder per Klick');
 }
 return choices;
}
function transitionSettings(xml){
 const node=first(xml.documentElement,presentation,'transition');
 const speed=node?.getAttribute('spd')??'default';
 const time=node?.getAttribute('advTm')??null;
 const click=node?.getAttribute('advClick')??'1';
 if(node?.hasAttribute('spd')&&(!speeds.has(speed)||speed==='default')||
    !['0','1','false','true'].includes(click)||
    time!==null&&(!/^\d+$/.test(time)||Number(time)>4294967295))return null;
 const manual=click==='1'||click==='true';
 const advance=time===null?(manual?'click':'locked'):(manual?'both:':'auto:')+Number(time);
 return {advance,speed};
}
const effects=new Map([['none','Kein Effekt'],['fade','Überblenden']]);
for(const [dir,label] of [['l','links'],['r','rechts'],['u','oben'],['d','unten']]){
 effects.set('push-'+dir,'Schieben nach '+label);
 effects.set('wipe-'+dir,'Wischen nach '+label);
}
function transitionEffect(xml){
 const root=xml.documentElement;
 const order=['cSld','clrMapOvr','transition','timing','extLst'];
 let previous=-1;
 for(const node of root.children){
  const rank=order.indexOf(node.localName);
  if(node.namespaceURI!==presentation||rank<=previous)return null;
  previous=rank;
 }
 if(root.namespaceURI!==presentation||root.localName!=='sld'||!first(root,presentation,'cSld'))return null;
 const transition=first(root,presentation,'transition');
 if(root.getElementsByTagNameNS(presentation,'transition').length!==(transition?1:0))return null;
 if(!transition)return 'none';
 const plain=(node,names)=>Array.from(node.attributes).every(attr=>
  attr.namespaceURI==='http://www.w3.org/2000/xmlns/'||(!attr.namespaceURI&&names.includes(attr.name)));
 if(!transitionSettings(xml)||!plain(transition,['spd','advClick','advTm'])||transition.childElementCount>1)return null;
 const effect=transition.firstElementChild;
 if(!effect)return 'none';
 if(effect.namespaceURI!==presentation||effect.childElementCount||effect.textContent.trim())return null;
 if(effect.localName==='fade'&&plain(effect,[]))return 'fade';
 if(!['push','wipe'].includes(effect.localName)||!plain(effect,['dir']))return null;
 const key=effect.localName+'-'+(effect.getAttribute('dir')??'l');
 return effects.has(key)?key:null;
}
function applyTransition(xml,slide){
 const {effect:key,advance,speed}=slide;
 if(!effects.has(key)||transitionEffect(xml)===null)throw Error('Folienübergang kann nicht sicher geändert werden.');
 const root=xml.documentElement;
 let transition=first(root,presentation,'transition');
 if(!transition){
  transition=xml.createElementNS(presentation,'p:transition');
  root.insertBefore(transition,first(root,presentation,'timing')??first(root,presentation,'extLst')??null);
 }
 // Change only the requested attributes. A speed-only edit must not
 // normalize existing boolean spellings, delay values or effect defaults.
 if(speed!==slide.initialSpeed){
  if(speed==='default')transition.removeAttribute('spd');
  else transition.setAttribute('spd',speed);
 }
 if(advance!==slide.initialAdvance){
  const [mode,time]=advance.split(':');
  if(mode==='click')transition.removeAttribute('advTm');
  else transition.setAttribute('advTm',time);
  transition.setAttribute('advClick',mode==='auto'?'0':'1');
 }
 if(key===slide.initialEffect&&key!=='none')return;
 transition.firstElementChild?.remove();
 if(key==='none'){
  if(!['advClick','advTm','spd'].some(name=>transition.hasAttribute(name)))transition.remove();
  return;
 }
 const [name,dir]=key.split('-');
 const effect=xml.createElementNS(presentation,'p:'+name);
 if(dir)effect.setAttribute('dir',dir);
 transition.append(effect);
}

// Multiline export clones an entire run for each added line. Never clone
// a second text value or silently omit it from the speaker notes editor.
function validateSlidePart(xml,kind){
 const root=xml.documentElement;
 const bodies=children(root,presentation,'cSld');
 if(root.namespaceURI!==presentation||root.localName!==kind||
    bodies.length!==1||children(bodies[0],presentation,'spTree').length!==1)
  throw Error(kind==='notes'?'Ungültige Notizenseite.':'Ungültige Folienstruktur.');
 for(const run of xml.getElementsByTagNameNS(drawing,'r')){
  const texts=children(run,drawing,'t');
  if(texts.length!==1||texts[0].childElementCount)
   throw Error('Uneindeutiger Textabschnitt in Folie oder Notiz. Bitte die Quelldatei prüfen.');
 }
}

function relationshipMap(xml){
 const root=xml.documentElement,links=new Map();
 if(root.namespaceURI!==packageRels||root.localName!=='Relationships')
  throw Error('Ungültige Präsentationsverknüpfungen.');
 for(const link of root.children){
  const key=link.getAttribute('Id');
  if(link.namespaceURI!==packageRels||link.localName!=='Relationship'||
     !key?.trim()||key.trim()!==key||links.has(key))
   throw Error('Uneindeutige Präsentationsverknüpfung.');
  links.set(key,link);
 }
 return links;
}

export async function editPresentation030(file){
 if(!file.size||file.size>30*1024*1024)throw Error('Bitte eine Office-Datei bis 30 MB auswählen.');
 const bytes=new Uint8Array(await file.arrayBuffer());
 const zip=await officeArchive(bytes,'ppt/presentation.xml');
 async function read(name){
  const entry=zip.file(name);
  if(!entry)throw Error('Unvollständige Präsentation.');
  return parseXml(await entry.async('text'));
 }
 const {positionPanel,shapeTools}=await import('./slide-position.js');
 const manifest=await read('ppt/presentation.xml');
 const rels=await read('ppt/_rels/presentation.xml.rels');
 const links=relationshipMap(rels);
 const lists=children(manifest.documentElement,presentation,'sldIdLst');
 if(lists.length>1)throw Error('Uneindeutige Folienliste in der Präsentation.');
 const [list]=lists;
 const ids=children(list,presentation,'sldId');
 const sections=manifest.getElementsByTagNameNS('*','sectionLst').length>0;
 const allowMove=!sections&&ids.length===list?.children.length;
 if(!ids.length||ids.length>200)throw Error('Unterstützt werden 1 bis 200 Folien.');
 const template=await noteTemplate(read,rels,manifest)??await firstNoteTemplate(zip,read,rels,manifest);
 const slides=[],usedPaths=new Set(),slideIds=new Set();
 let total=0;
 for(const id of ids){
  const number=id.getAttribute('id')?.trim();
  if(!/^\d+$/.test(number)||slideIds.has(Number(number)))throw Error('Uneindeutige Foliennummer in der Präsentation.');
  slideIds.add(Number(number));
  const link=links.get(id.getAttributeNS(relations,'id'));
  if(link?.getAttribute('Type')!==relations+'/slide'||link.getAttribute('TargetMode')==='External')
   throw Error('Ungültige Folienverknüpfung.');
  const target=link.getAttribute('Target');
  if(!/^(?:\/ppt\/)?slides\/slide\d+\.xml$/.test(target))throw Error('Unbekannter Folienpfad.');
  const path=target.startsWith('/')?target.slice(1):'ppt/'+target;
  if(usedPaths.has(path))throw Error('Doppelte Folienverweise werden nicht unterstützt.');
  usedPaths.add(path);
  const xml=await read(path);
  validateSlidePart(xml,'sld');
  const concealed=hiddenObjects(xml);
  const runs=editableRuns030(xml,concealed);
  const linksPath=relPart(path);
  const slideLinks=zip.file(linksPath)?await read(linksPath):null;
  const pictures=pictureDescriptions(xml,zip,slideLinks&&relationshipMap(slideLinks),concealed);
  const notes=await speakerNotes(zip,read,path,usedPaths,template,slideLinks);
  if((total+=runs.length+(notes?notes.runs.length-notes.pending.length:0))>5000)throw Error('Mehr als 5000 Textabschnitte.');
  const show=xml.documentElement.getAttribute('show')?.trim();
  if(show!==undefined&&!['1','true','0','false'].includes(show))throw Error('Unbekannte Sichtbarkeit der Folie.');
  const hidden=show==='0'||show==='false';
  const background=backgroundColor(xml),effect=transitionEffect(xml);
  const {advance,speed}=transitionSettings(xml)??{};
  slides.push({id,path,xml,runs,notes,pictures,concealed,dirty:false,hidden,initialHidden:hidden,background,initialBackground:background,
   effect,initialEffect:effect,advance,initialAdvance:advance,speed,initialSpeed:speed});
 }
 const reordered=()=>slides.some((slide,i)=>slide.id!==ids[i]);
 const visibilityChanged=slide=>slide.hidden!==slide.initialHidden;
 const effectChanged=slide=>slide.effect!==slide.initialEffect||
  slide.advance!==slide.initialAdvance||slide.speed!==slide.initialSpeed;
 const backgroundChanged=slide=>slide.background!==slide.initialBackground;
 const changed=()=>reordered()||slides.some(slide=>slide.dirty||slide.notes?.dirty||visibilityChanged(slide)||backgroundChanged(slide)||effectChanged(slide));
 // Edit text nodes and explicit object offsets in place. Keep layouts, pictures,
 // animations and relationship parts outside the replacement model.
 const dialog=document.createElement('dialog');
 dialog.className='office-dialog';
 dialog.setAttribute('aria-label','AlpineSlides · PPTX bearbeiten');
 const heading=document.createElement('h2');heading.textContent='AlpineSlides · PPTX bearbeiten';
 const help=document.createElement('p');
 help.textContent='Text und Schrift einzelner Abschnitte sowie Sprechernotizen bearbeiten. Bei der ersten Notiz kann Slides eine einfache Vorlage hinzufügen. Die Ausrichtung unter „Schrift“ beim ersten Textabschnitt gilt für den gesamten Absatz. „Geerbt“ übernimmt die Vorgabe aus Absatz oder Vorlage. Enter fügt einen Zeilenumbruch ein. Beim erneuten Öffnen ist jede Zeile ein eigener Textabschnitt. Schriftgröße und Farbe gelten für die Präsentation. Designfarben und komplexe Füllungen bleiben geschützt. Alternativtexte für eingebettete PNG- und JPEG-Bilder lassen sich unter den Textabschnitten bearbeiten. Bilder und Layoutvorlagen bleiben im Paket. Größere Schrift oder längere Texte können überlaufen. Änderungen werden erst beim Download gesichert.';
 const select=document.createElement('select');select.setAttribute('aria-label','Folie');
 const nav=document.createElement('div');nav.className='pptx-navigation';
 const back=document.createElement('button'),forward=document.createElement('button');
 back.textContent='Folie nach vorne';forward.textContent='Folie nach hinten';
 const visibility=document.createElement('button');
 const destination=document.createElement('select'),applyMove=document.createElement('button');
 destination.setAttribute('aria-label','Zielposition');
 for(let i=1;i<=slides.length;i++)destination.add(new Option('Position '+i,String(i)));
 destination.disabled=!allowMove||slides.length===1;
 applyMove.textContent='An Position verschieben';
 destination.onchange=()=>{applyMove.disabled=destination.disabled||destination.selectedIndex===select.selectedIndex;};
 nav.append(select,back,forward,destination,applyMove,visibility);
 // Each entry keeps just the previous values and the original XML nodes.
 // Swapping the values in place gives the reverse operation for redo.
 const past=[],future=[];
 const undo=document.createElement('button'),redo=document.createElement('button');
 undo.textContent='Rückgängig';redo.textContent='Wiederholen';
 undo.title='Strg+Z';redo.title='Strg+Y oder Strg+Umschalt+Z';
 nav.append(undo,redo);
 let typing;
 function syncHistory(){
  undo.disabled=!past.length;
  redo.disabled=!future.length;
 }
 function record(slide,change,part=slide){
  future.length=0;
  const field=change.text??change.description;
  if(!field||typing!==field){
   past.push({slide,part,dirty:part?.dirty,...change});
   if(past.length>30)past.shift();
  }
  typing=field;
  if(part)part.dirty=true;
  syncHistory();
 }
 function updateRuns(slide){
  const previous=slide.runs.length;
  slide.runs=editableRuns030(slide.xml,slide.concealed);
  total+=slide.runs.length-previous;
 }
 function setText(part,node,value){
  node.textContent=value;
  part.multiline??=new Set();
  if(value.includes('\n'))part.multiline.add(node);
  else part.multiline.delete(node);
 }
 function travel(from,to){
  if(save.disabled||!from.length)return;
  typing=undefined;
  const entry=from.pop();
  const {slide,part,text,shape,tree,run,attributes}=entry;
  if(part)[part.dirty,entry.dirty]=[entry.dirty,part.dirty];
  if(text){
   const current=text.textContent;
   setText(part,text,entry.value);
   entry.value=current;
  }else if(entry.description){
   const current=entry.description.getAttribute('descr');
   if(entry.value===null)entry.description.removeAttribute('descr');
   else entry.description.setAttribute('descr',entry.value);
   entry.value=current;
  }else if(entry.layer){
   const current=entry.object.nextSibling;
   entry.object.parentNode.insertBefore(entry.object,entry.before);
   entry.before=current;
   updateRuns(slide);
  }else if(shape){
   if(shape.parentElement){
    entry.before=shape.nextSibling;
    for(const node of shape.getElementsByTagNameNS(drawing,'t'))slide.multiline?.delete(node);
    slide.inserted.pop();
    shape.remove();
   }else{
    tree.insertBefore(shape,entry.before);
    slide.inserted.push(shape);
    for(const node of shape.getElementsByTagNameNS(drawing,'t')){
     if(node.textContent.includes('\n'))(slide.multiline??=new Set()).add(node);
    }
   }
   updateRuns(slide);
  }else if(entry.paragraph){
   Object.assign(entry,setAlignment(entry.paragraph,entry.value,entry.keepEmpty));
  }else if(run){
   const current=first(run,drawing,'rPr');
   current?.remove();
   if(entry.props)run.insertBefore(entry.props,first(run,drawing,'t'));
   entry.props=current;
  }else if(attributes){
   for(const tuple of attributes){
    const [node,key,value]=tuple;
    tuple[2]=node.getAttribute(key);
    node.setAttribute(key,value);
   }
  }else if(entry.transition){
   const key=entry.transition;
   [slide[key],entry.value]=[entry.value,slide[key]];
  }else if(entry.background){
   [slide.background,entry.background]=[entry.background,slide.background];
  }else if(entry.visibility){
   slide.hidden=!slide.hidden;
  }else{
   const i=slides.indexOf(slide),j=entry.index;
   relocate(i,j);
   entry.index=i;
  }
  to.push(entry);
  syncHistory();
  refresh(slides.indexOf(slide),entry.object);
  status.textContent=to===future?'Änderung zurückgenommen.':'Änderung wiederholt.';
  if(text){
   const offset=part===slide?0:slide.runs.length;
   fields.querySelectorAll('textarea')[offset+part.runs.indexOf(text)]?.focus();
  }else if(entry.description){
   fields.querySelectorAll('.pptx-description')[slide.pictures.indexOf(entry.description)]?.focus();
  }else if(entry.object||shape){
   fields.querySelector('[aria-pressed="true"]')?.focus();
  }else select.focus();
 }
 undo.onclick=()=>travel(past,future);
 redo.onclick=()=>travel(future,past);
 syncHistory();

 help.textContent+=' Ausgeblendete Folien, Objekte und Notizen bleiben in der PPTX-Datei enthalten.';
 visibility.onclick=()=>{
  const index=select.selectedIndex,slide=slides[index];
  if(save.disabled||visibility.disabled)return;
  record(slide,{visibility:true},null);
  slide.hidden=!slide.hidden;
  select.selectedOptions[0].textContent=title(slide,index);
  syncVisibility(slide);
  status.textContent=slide.hidden?'Folie ausgeblendet. In der Datei bleibt sie enthalten.':'Folie wieder sichtbar.';
 };
 function syncVisibility(slide){
  visibility.textContent=slide.hidden?'Folie einblenden':'Folie ausblenden';
  visibility.disabled=!slide.hidden&&!slides.some(item=>item!==slide&&!item.hidden);
  visibility.title=visibility.disabled?'Mindestens eine Folie muss sichtbar bleiben.':'';
 }
 if(!allowMove)help.textContent+=' Bei Abschnitten oder erweiterten Folienlisten ist die Reihenfolge geschützt.';
 function title(slide,index){
  const first=slide.runs.find(run=>run.textContent.trim());
  return 'Folie '+(index+1)+(slide.hidden?' · Ausgeblendet':'')+' · '+(first?.textContent.trim().slice(0,55)||'Ohne Text');
 }
 function refresh(index,selected){
  select.replaceChildren();
  slides.forEach((slide,i)=>select.add(new Option(title(slide,i),i)));
  select.selectedIndex=index;render(selected);
 }
 // Positions are final indices. Shift intervening slides as a block, keeping
 // each slide's relationship, notes, visibility and history on the same object.
 function relocate(index,next){
  const [slide]=slides.splice(index,1);
  slides.splice(next,0,slide);
 }
 function move(next){
  const index=select.selectedIndex;
  if(!allowMove||save.disabled||!slides[next]||next===index)return;
  record(slides[index],{index},null);
  relocate(index,next);
  refresh(next);
  status.textContent='Folie auf Position '+(next+1)+' von '+slides.length+'.';
  select.focus();
 }
 back.onclick=()=>move(select.selectedIndex-1);
 forward.onclick=()=>move(select.selectedIndex+1);
 applyMove.onclick=()=>move(destination.selectedIndex);
 const fields=document.createElement('section'),footer=document.createElement('footer');
 const save=document.createElement('button'),close=document.createElement('button'),status=document.createElement('p');
 save.textContent='PPTX-Kopie herunterladen';close.textContent='Schließen';status.role='status';
 let composing;
 function bindText(input,readValue,commit){
  // A provisional edit must never enter the XML, preview or undo stack.
  function begin(){
   if(composing?.input===input)return;
   composing?.cancel();
   const previous=status.textContent;
   composing={input,previous,cancel(){
    input.value=readValue();
    finish();
   }};
   save.disabled=true;
   status.textContent='Zeicheneingabe noch nicht bestätigt';
  }
  function finish(){
   status.textContent=composing.previous;
   composing=undefined;
   save.disabled=false;
  }
  input.addEventListener('compositionstart',begin);
  input.addEventListener('compositionend',()=>{
   if(composing?.input!==input)return;
   finish();
   commit();
  });
  input.onblur=()=>{
   if(composing?.input===input)composing.cancel();
   typing=undefined;
  };
  input.oninput=event=>{
   if(event.isComposing)return begin();
   if(!composing)commit();
  };
 }
 function render(selected){
  composing?.cancel();
  typing=undefined;
  const slide=slides[select.selectedIndex];
  syncVisibility(slide);
  destination.selectedIndex=select.selectedIndex;
  applyMove.disabled=true;
  back.disabled=!allowMove||select.selectedIndex===0;
  forward.disabled=!allowMove||select.selectedIndex===slides.length-1;
  fields.replaceChildren();
  if(!slide.runs.length)fields.textContent='Diese Folie enthält keine bearbeitbaren Textabschnitte.';
  if(slide.concealed.size||slide.notes?.concealed){
   const hint=document.createElement('p');
   hint.textContent='Ausgeblendete Objekte bleiben in der Datei enthalten. Andere Programme können sie anzeigen oder in PDF übernehmen. Prüfe die Ausgabe vor der Weitergabe.';
   fields.append(hint);
  }
  if(slide.xml.getElementsByTagNameNS(drawing,'r').length>slide.runs.length){
   const protection=document.createElement('p');
   protection.textContent='Geschützte Textabschnitte bleiben unverändert. Dazu gehören gesperrte Objekte, alternative Darstellungen und Texte mit Animationen für einzelne Zeichen.';
   fields.append(protection);
  }
  const background=document.createElement('label'),colors=document.createElement('select');
  background.className='pptx-background';
  background.append('Folienhintergrund ',colors);
  colors.setAttribute('aria-label','Folienhintergrund');
  const preview=()=>{
   if(slide.background?.startsWith('#'))fields.style.setProperty('--pptx-background',slide.background);
   else fields.style.removeProperty('--pptx-background');
  };
  preview();
  if(slide.background===null){
   colors.add(new Option('Komplexer Hintergrund bleibt erhalten'));
   colors.disabled=true;
  }else{
   colors.add(new Option('Aus Layout übernehmen','inherit'));
   for(const [name,color] of slidePalette)colors.add(new Option(name,color));
   if(slide.initialBackground!=='inherit'&&!slidePalette.some(([,color])=>color===slide.initialBackground))
    colors.add(new Option('Original '+slide.initialBackground,slide.initialBackground));
   colors.value=slide.background;
   colors.onchange=()=>{
    if(!colors.value||colors.value===slide.background)return;
    record(slide,{background:slide.background},null);
    slide.background=colors.value;preview();
    status.textContent='Folienhintergrund geändert. Textfarben bleiben erhalten. Bitte Kontrast prüfen.';
   };
  }
  fields.append(background);
  function transitionMenu(title,key,options){
   const label=document.createElement('label'),choice=document.createElement('select');
   label.className='pptx-transition';
   label.append(title+' ',choice);
   choice.setAttribute('aria-label',title);
   if(slide.effect===null){
    choice.add(new Option('Komplexer Übergang bleibt erhalten'));
    choice.disabled=true;
   }else{
    for(const [value,name] of options)choice.add(new Option(name,value));
    choice.value=slide[key];
    choice.onchange=()=>{
     if(!options.has(choice.value)||choice.value===slide[key])return;
     record(slide,{transition:key,value:slide[key]},null);
     slide[key]=choice.value;
     status.textContent='Übergang geändert. Wiedergabe in der heruntergeladenen PPTX-Kopie.';
    };
   }
   fields.append(label);
  }
  transitionMenu('Folienübergang','effect',effects);
  transitionMenu('Übergangsgeschwindigkeit','speed',speeds);
  transitionMenu('Folienwechsel','advance',advanceOptions(slide.initialAdvance??'click'));
  const shapes=shapeTools(manifest,slide,(message,newText,change)=>{
   record(slide,change);
   updateRuns(slide);
   select.selectedOptions[0].textContent=title(slide,select.selectedIndex);
   render();status.textContent=message;
   if(newText){
    const field=fields.querySelectorAll('textarea')[slide.runs.indexOf(newText)];
    field.focus();field.select();
   }else fields.querySelector('[aria-pressed="true"]')?.focus();
  },5000-total);
  if(shapes)fields.append(shapes);
  const positions=positionPanel(manifest,slide,(message='Ungesicherte Position',change)=>{
   record(slide,change);
   if(change.layer){
    updateRuns(slide);
    refresh(slides.indexOf(slide),change.object);
    fields.querySelector('[aria-pressed="true"]')?.focus();
   }
   status.textContent=message;
  },selected);
  if(positions)fields.append(positions);
  function editRuns(part,caption){
   const paragraphs=new Map();
   part.runs.forEach((node,i)=>{
    const label=document.createElement('label'),input=document.createElement('textarea');input.rows=2;
    label.textContent=caption+' '+(i+1);input.value=node.textContent;
    bindText(input,()=>node.textContent,commit);
    function commit(){
     if(node.textContent.replace(/\r\n?/g,'\n')===input.value)return;
     record(slide,{text:node,value:node.textContent},part);
     setText(part,node,input.value);
     part.previews?.get(node)?.();
     if(part===slide)select.selectedOptions[0].textContent=title(slide,select.selectedIndex);
     status.textContent='Ungesicherte Änderung';
    }
    label.append(input);fields.append(label);
    if(part===slide){
     const paragraph=node.parentElement.parentElement;
     if(!paragraphs.has(paragraph))paragraphs.set(paragraph,paragraphStyle(paragraph));
     fields.append(formatRun(node,input,i+1,change=>{
      record(slide,change);
      status.textContent=change.paragraph?'Ungesicherte Absatzausrichtung':'Ungesicherte Schriftänderung';
     },paragraphs.get(paragraph)));
    }
   });
  }
  editRuns(slide,'Text');
  if(slide.notes?.runs.length){
   const heading=document.createElement('h3');
   heading.textContent=slide.notes.backlinks?'Sprechernotizen · neue Seite bei Eingabe':'Sprechernotizen';
   fields.append(heading);
   editRuns(slide.notes,'Notiz');
  }
  if(slide.pictures.length){
   const heading=document.createElement('h3');
   heading.textContent='Alternativtexte für Bilder';
   fields.append(heading);
   slide.pictures.forEach((props,i)=>{
    const label=document.createElement('label'),input=document.createElement('textarea');
    const caption='Alternativtext Bild '+(i+1),name=props.getAttribute('name');
    label.textContent=caption;
    input.className='pptx-description';input.rows=2;
    input.setAttribute('aria-label',caption);
    const title=props.getAttribute('title');
    if(name||title){
     const hint=document.createElement('small');
     hint.id='pptx-picture-'+i;
     hint.style.overflowWrap='anywhere';
     hint.textContent=[name?.slice(0,100),title?.slice(0,160)].filter(Boolean).join(' · ');
     input.setAttribute('aria-describedby',hint.id);
     label.append(hint);
    }
    const read=()=>props.getAttribute('descr')??'';
    input.value=read();
    bindText(input,read,()=>{
     if(input.value===read().replace(/\r\n?/g,'\n'))return;
     record(slide,{description:props,value:props.getAttribute('descr')});
     if(input.value)props.setAttribute('descr',input.value);
     else props.removeAttribute('descr');
     status.textContent='Ungesicherter Alternativtext';
    });
    label.append(input);fields.append(label);
   });
  }
 }
 select.onchange=()=>render();
 save.onclick=async()=>{
  // Ctrl+S does not move focus like a click on the download button.
  const input=document.activeElement;
  if(fields.contains(input)&&input.type==='number')input.blur();
  typing=undefined;
  save.disabled=true;nav.inert=true;fields.inert=true;
  try{
   // Rebuild each download from the verified original so clearing a new
   // note after saving also removes its relationship and content type.
   const {default:JSZip}=await import('./jszip.min-Brn995oq.js');
   const output=await JSZip.loadAsync(bytes);
   const write=(path,xml)=>{
    const source=new XMLSerializer().serializeToString(xml);
    parseXml(source);output.file(path,source,{createFolders:false});
   };
   const used=new Set(Object.keys(zip.files).map(name=>name.toLowerCase()));
   let types,addedNotes=0;
   // Empty placeholders are editor controls, not existing text runs.
   const budget={left:5000-total};
   for(const part of slides.flatMap(s=>s.notes?[s,s.notes]:[s])){
    if(!part.dirty&&!visibilityChanged(part)&&!backgroundChanged(part)&&!effectChanged(part))continue;
    if(part.pending?.length){
     if(part.runs.length===part.pending.length&&part.pending.every(node=>!node.textContent))continue;
     budget.left-=part.pending.length;
     if(budget.left<0)throw Error('Mehr als 5000 Textabschnitte.');
    }
    let path=part.path;
    if(part.backlinks){
     if(!types){
      types=await read('[Content_Types].xml');
      if(types.documentElement.namespaceURI!==contentTypes)throw Error('Ungültige Inhaltstypen.');
      for(const node of children(types.documentElement,contentTypes,'Override'))
       used.add((node.getAttribute('PartName')??'').slice(1).toLowerCase());
     }
     path=attachNote(part,types,used,write);addedNotes++;
    }
    let xml=exportPart(part,budget);
    if(effectChanged(part)){
     if(xml===part.xml)xml=xml.cloneNode(true);
     applyTransition(xml,part);
    }
    if(backgroundChanged(part)){
     if(xml===part.xml)xml=xml.cloneNode(true);
     applyBackground(xml,part.background);
    }
    if(visibilityChanged(part)){
     if(xml===part.xml)xml=xml.cloneNode(true);
     xml.documentElement.setAttribute('show',part.hidden?'0':'1');
    }
    write(path,xml);
   }
   const counts={};
   if(slides.some(visibilityChanged))counts.HiddenSlides=slides.filter(slide=>slide.hidden).length;
   if(addedNotes)counts.Notes=slides.filter(slide=>slide.notes?.path).length+addedNotes;
   if(Object.keys(counts).length)await updateCounts(zip,counts,write);

   // Keep slide IDs and relationship targets together. Moving an existing
   // element changes the show order without renaming any media or slide parts.
   const addMaster=types&&template?.theme;
   if(reordered()||addMaster){
    // A previous download may have had a different order. Never mutate the
    // source manifest, including when a later download adds only the master.
    const copy=manifest.cloneNode(true);
    if(reordered()){
     const order=first(copy.documentElement,presentation,'sldIdLst');
     order.replaceChildren(...slides.map(slide=>copy.importNode(slide.id,true)));
    }
    if(addMaster)attachMaster(template,copy,rels,types,write);
    write('ppt/presentation.xml',copy);
   }
   if(types)write('[Content_Types].xml',types);
   const result=await output.generateAsync({type:'uint8array',compression:'DEFLATE'});
   checkOfficeZipSizes(result,'ppt/presentation.xml');
   download(file.name.replace(/\.pptx$/i,'-Kopie.pptx'),new Blob([result],{type:mime}));
   status.textContent='Download angefordert. Bitte die Kopie vor dem Schließen prüfen.';
  }catch(error){status.textContent=error.message;}
  finally{save.disabled=false;nav.inert=false;fields.inert=false;}
 };
 dialog.onkeydown=event=>{
  if(composing||event.isComposing||event.keyCode===229){
   if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='s')event.preventDefault();
   event.stopPropagation();
   return;
  }
  if(!(event.ctrlKey||event.metaKey)||event.altKey)return;
  const key=event.key.toLowerCase();
  if(key==='z'||key==='y'){
   // An unsaved number field still has a browser-local editing history.
   if(event.target.type==='number')return;
   event.preventDefault();event.stopPropagation();
   if(!event.repeat)(key==='y'||event.shiftKey?redo:undo).click();
  }else if(key==='s'){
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
