const prefix='data:image/png;base64,';
const maxEncoded=1200000;
const message='Bitte PNG oder JPEG mit bis zu 8 MB und 16 Megapixeln auswählen.';
function dimensions(width,height){
 if(!width||!height||width>8192||height>8192||width*height>16000000)throw Error(message);
 return {width,height};
}
export function rasterSize(bytes){
 const data=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
 if(bytes.length>=24&&data.getUint32(0)===0x89504e47&&data.getUint32(4)===0x0d0a1a0a&&
    data.getUint32(8)===13&&data.getUint32(12)===0x49484452)
  return {...dimensions(data.getUint32(16),data.getUint32(20)),type:'image/png'};
 // Check declared dimensions before giving JPEG data to the browser.
 if(bytes[0]===255&&bytes[1]===216){
  let pos=2;
  while(pos+4<=bytes.length&&bytes[pos]===255){
   while(bytes[pos]===255)pos++;
   const marker=bytes[pos++];
   if(pos+2>bytes.length)break;
   const length=data.getUint16(pos);
   if(length<2||pos+length>bytes.length||marker===218||marker===217)break;
   if([192,193,194].includes(marker)&&length>=8)
    return {...dimensions(data.getUint16(pos+5),data.getUint16(pos+3)),type:'image/jpeg'};
   pos+=length;
  }
 }
 throw Error(message);
}

function pictureSize(pic){
 const scale=Math.min(368/pic.width,334/pic.height)*(pic.percent??100)/100;
 return {width:pic.width*scale,height:pic.height*scale};
}
function fits({x,y},{width,height}){
 return Number.isInteger(x)&&Number.isInteger(y)&&x>=0&&y>=0&&x+width<=960&&y+height<=540;
}
export function validPicture(pic,allowPosition=true){
 if(pic===undefined)return true;
 if(!pic||!['left','right',undefined].includes(pic.side)||![50,75,100,undefined].includes(pic.percent)||
    !Number.isInteger(pic.width)||!Number.isInteger(pic.height)||
    typeof pic.alt!=='string'||pic.alt.length>250||typeof pic.data!=='string'||
    pic.data.length>maxEncoded||!pic.data.startsWith(prefix))return false;
 if((pic.x!==undefined||pic.y!==undefined)&&(!allowPosition||!fits(pic,pictureSize(pic))))return false;
 const raw=pic.data.slice(prefix.length);
 if(raw.length<44||raw.length%4||!/^[a-z0-9+/]+={0,2}$/i.test(raw))return false;
 try{
  const header=Uint8Array.from(atob(raw.slice(0,32)),ch=>ch.charCodeAt(0));
  const size=rasterSize(header);
  return size.type==='image/png'&&size.width===pic.width&&size.height===pic.height&&Math.max(pic.width,pic.height)<=1024;
 }catch{return false;}
}
export function pictureBox(pic){
 if(!pic||!validPicture(pic))throw Error('Ungültiges Folienbild.');
 const {width,height}=pictureSize(pic);
 return {x:pic.x??((pic.side==='left'?244:716)-width/2),y:pic.y??(330-height/2),width,height};
}
const shapes=new Map([['rect','Rechteck'],['ellipse','Ellipse'],['triangle','Dreieck']]);
const palette=new Map([['175AA6','Blau'],['127456','Grün'],['B54708','Orange'],['872E65','Violett']]);

export function validShape(page){
 const s=page.shape;
 return s===undefined||!!(s&&!page.picture&&!page.table&&shapes.has(s.kind)&&
  palette.has(s.color)&&['left','right'].includes(s.side)&&[50,75,100].includes(s.percent)&&
  (s.x===undefined&&s.y===undefined||fits(s,{width:368*s.percent/100,height:276*s.percent/100})));
}

export function shapeBox(page){
 if(!page.shape||!validShape(page))throw Error('Ungültige Folienform.');
 const {side,percent,x,y}=page.shape;
 const width=368*percent/100,height=276*percent/100;
 return {x:x??((side==='left'?244:716)-width/2),y:y??(330-height/2),width,height};
}

const svgNode=tag=>document.createElementNS('http://www.w3.org/2000/svg',tag);
// Only the editor gets a grip. Keep previews out of history and project data.
export function fittingPercent(item,size,requested){
 for(const percent of [100,75,50]){
  if(requested>=percent-12.5&&fits(item,size(percent)))return percent;
 }
 return 50;
}
function resizeControl(item,box,content,group,change){
 const handle=svgNode('circle');
 const picture=content.localName==='image';
 const current=()=>item.percent??100;
 const size=percent=>picture?pictureSize({...item,percent}):{width:368*percent/100,height:276*percent/100};
 const full=size(100);
 handle.setAttribute('class','slide-grip');
 handle.setAttribute('r',11);
 handle.setAttribute('role','slider');
 handle.setAttribute('tabindex','0');
 handle.setAttribute('aria-label',picture?'Bildgröße in Prozent':'Formgröße in Prozent');
 handle.setAttribute('aria-valuemin',50);
 group.append(handle);
 function preview(percent){
  const {width,height}=size(percent);
  if(picture){
   content.setAttribute('width',width);
   content.setAttribute('height',height);
  }else content.setAttribute('transform','scale('+(percent/100)+')');
  handle.setAttribute('cx',Math.max(Math.min(14,960-item.x-11),width-14));
  handle.setAttribute('cy',Math.max(Math.min(14,540-item.y-11),height-14));
  handle.setAttribute('aria-valuenow',percent);
  handle.setAttribute('aria-valuetext',percent+' %');
 }
 function refresh(){
  preview(current());
  handle.setAttribute('aria-valuemax',fittingPercent(item,size,100));
 }
 function commit(percent){
  if(!group.isConnected)return;
  preview(percent);
  if(percent===current())return;
  item.percent=percent;
  Object.assign(box,size(percent));
  change();
 }
 function snap(dx,dy){
  // Project the pointer movement onto the diagonal to preserve aspect ratio.
  const delta=(dx*full.width+dy*full.height)/(full.width**2+full.height**2);
  return fittingPercent(item,size,current()+100*delta);
 }
 function key(event){
  const next={ArrowLeft:current()-25,ArrowDown:current()-25,ArrowRight:current()+25,
   ArrowUp:current()+25,Home:50,End:100}[event.key];
  if(typeof next!=='number')return;
  event.preventDefault();
  commit(fittingPercent(item,size,next));
 }
 refresh();
 return {handle,current,snap,preview,commit,key,refresh};
}
function freeObject(item,box,content,classes,name,enableMovement,change){
 const root=svgNode('svg'),group=svgNode('g');
 root.setAttribute('viewBox','0 0 960 540');
 root.setAttribute('role','img');root.setAttribute('aria-label',name);
 root.setAttribute('class','free-object '+classes+(item.side==='left'?' free-left':''));
 root.style.cssText='position:absolute;inset:0;width:100%;height:100%;pointer-events:none';
 group.setAttribute('transform','translate('+box.x+' '+box.y+')');
 group.append(content);root.append(group);
 if(enableMovement)enableMovement(root,[item],change,(item,dx,dy)=>({
  x:Math.max(0,Math.min(Math.floor(960-box.width),Math.round(item.x+dx))),
  y:Math.max(0,Math.min(Math.floor(540-box.height),Math.round(item.y+dy)))
 }),()=>name,()=>resizeControl(item,box,content,group,change));
 return root;
}

// Use only fixed paths and palette colors, never external image data.
function shapeNode(page,enableMovement,change){
 const box=shapeBox(page);
 const {kind,color,side,percent}=page.shape;
 const paths={rect:'M0 0H368V276H0Z',ellipse:'M0 138A184 138 0 1 0 368 138A184 138 0 1 0 0 138Z',triangle:'M184 0L368 276H0Z'};
 if(page.shape.x!==undefined){
  const path=svgNode('path');
  path.setAttribute('d',paths[kind]);path.setAttribute('fill','#'+color);
  path.setAttribute('transform','scale('+(percent/100)+')');
  return freeObject(page.shape,box,path,'slide-shape free-shape',shapes.get(kind)+' · '+palette.get(color),enableMovement,change);
 }
 const svg='<svg xmlns="http://www.w3.org/2000/svg" width="368" height="276"><path fill="#'+color+'" d="'+paths[kind]+'"/></svg>';
 const image=document.createElement('img');
 image.alt=shapes.get(kind)+' · '+palette.get(color);
 image.className='slide-image slide-shape'+(side==='left'?' image-left':'');
 image.src='data:image/svg+xml,'+encodeURIComponent(svg);
 image.style.width=percent+'%';
 return image;
}

function coordinates(name,current){
 const free=document.createElement('input'),toggle=document.createElement('label');
 free.type='checkbox';free.checked=current?.x!==undefined;
 toggle.append(free,name+' frei positionieren');
 const fields=document.createElement('div');
 fields.className='shape-coordinates';
 function coordinate(name){
  const field=document.createElement('input'),label=document.createElement('label');
  field.type='number';field.min='0';field.required=true;
  label.append(name,field);fields.append(label);return field;
 }
 const x=coordinate(name+' links (pt)'),y=coordinate(name+' oben (pt)');
 const hint=document.createElement('p');
 hint.textContent='Folie mit 960 × 540 pt. Nach dem Übernehmen das Objekt ziehen oder mit Pfeiltasten bewegen. Am runden Griff die Größe mit der Maus oder den Pfeiltasten ändern. Das Objekt kann Text verdecken.';
 fields.append(hint);
 return {free,toggle,fields,x,y};
}

export function editShape(ctx,page,ink,apply){
 if(page.picture||page.table)return ctx.notice('Bitte zuerst das Folienbild entfernen oder die Tabelle in Text umwandeln.');
 const form=document.createElement('form');
 form.className='slide-picture-form';
 const draft={kind:'rect',color:'175AA6',side:'right',percent:75,...page.shape};
 const preview=document.createElement('div');
 preview.className='shape-preview';
 preview.style.backgroundColor=page.color;
 preview.style.color=ink;
 const {free,toggle,fields,x,y}=coordinates('Form',draft);
 function defaults(){
  const {x:left,y:top}=shapeBox({shape:draft});
  x.value=Math.round(left);y.value=Math.round(top);
 }
 function render(){
  const {width,height}=shapeBox({shape:{...draft,x:undefined,y:undefined}});
  fields.hidden=x.disabled=y.disabled=!free.checked;
  x.max=960-width;y.max=540-height;
  if(free.checked){draft.x=x.valueAsNumber;draft.y=y.valueAsNumber;}
  else{delete draft.x;delete draft.y;}
  preview.classList.toggle('free-preview',free.checked);
  if(validShape({shape:draft}))preview.replaceChildren(shapeNode({shape:draft}));
  else preview.replaceChildren();
 }
 defaults();
 free.onchange=()=>{if(free.checked)defaults();render();};
 x.oninput=y.oninput=render;
 for(const [key,title,values] of [
  ['kind','Formtyp',shapes],['color','Füllfarbe',palette],
  ['side','Formposition',[['right','Rechts vom Text'],['left','Links vom Text']]],
  ['percent','Formgröße',[['100','100 %'],['75','75 %'],['50','50 %']]]
 ]){
  const label=document.createElement('label'),select=document.createElement('select');
  for(const [value,name] of values)select.add(new Option(name,value));
  select.value=String(draft[key]);select.setAttribute('aria-label',title);
  select.onchange=()=>{draft[key]=key==='percent'?Number(select.value):select.value;render();};
  label.append(title,select);form.append(label);
 }
 render();
 const submit=document.createElement('button');
 submit.className='primary';submit.type='submit';submit.textContent='Form übernehmen';
 form.append(toggle,fields,preview,submit);
 if(page.shape){
  const remove=document.createElement('button');
  remove.type='button';remove.textContent='Form entfernen';
  remove.onclick=()=>apply(undefined);form.append(remove);
 }
 form.onsubmit=event=>{event.preventDefault();if(validShape({shape:draft}))apply(draft);};
 ctx.show('Folienform',form);
}

function pictureNode(pic,enableMovement,change){
 const box=pictureBox(pic);
 if(pic.x!==undefined){
  const image=svgNode('image');
  image.setAttribute('width',box.width);image.setAttribute('height',box.height);
  image.setAttribute('href',pic.data);
  return freeObject(pic,box,image,'free-picture',pic.alt||'Folienbild',enableMovement,change);
 }
 const image=document.createElement('img');
 image.alt=pic.alt;image.src=pic.data;image.className='slide-image';
 if(pic.side==='left')image.classList.add('image-left');
 image.style.width=(pic.percent??100)+'%';
 return image;
}
export function updatePicture(element,page,enableMovement,change){
 element.querySelector('.slide-image,.free-object')?.remove();
 element.classList.toggle('has-free-object',page.shape?.x!==undefined||page.picture?.x!==undefined);
 element.classList.toggle('has-picture',!!(page.picture||page.shape));
 if(page.shape)element.append(shapeNode(page,enableMovement,change));
 if(page.picture)element.append(pictureNode(page.picture,enableMovement,change));
 return element;
}
export function pictureMarkup(page){
 return page.shape?shapeNode(page).outerHTML:page.picture?pictureNode(page.picture).outerHTML:'';
}

async function normalize(file,alt){
 if(!file?.size||file.size>8000000)throw Error(message);
 const bytes=new Uint8Array(await file.arrayBuffer());
 const {type}=rasterSize(bytes);
 const url=URL.createObjectURL(new Blob([bytes],{type}));
 const image=new Image();
 try{
  image.src=url;
  await image.decode();
  const {width,height}=dimensions(image.naturalWidth,image.naturalHeight);
  const canvas=document.createElement('canvas');
  for(let limit=1024;limit>=256;limit/=2){
   const ratio=Math.min(1,limit/Math.max(width,height));
   canvas.width=Math.max(1,Math.round(width*ratio));canvas.height=Math.max(1,Math.round(height*ratio));
   canvas.getContext('2d').drawImage(image,0,0,canvas.width,canvas.height);
   const pic={data:canvas.toDataURL('image/png'),alt,width:canvas.width,height:canvas.height};
   if(validPicture(pic))return pic;
  }
  throw Error('Das Bild ist zu groß.');
 }finally{URL.revokeObjectURL(url);}
}

export function editPicture(ctx,page,apply){
 const note=ctx.doc.kind==='notes';
 const form=document.createElement('form'),file=document.createElement('input'),alt=document.createElement('input');
 const save=document.createElement('button'),remove=document.createElement('button'),info=document.createElement('p');
 form.className='slide-picture-form';
 file.type='file';file.accept='image/png,image/jpeg';file.required=!page.picture;
 alt.maxLength=250;alt.value=page.picture?.alt??'';
 const side=document.createElement('select'),size=document.createElement('select');
 side.add(new Option('Rechts vom Text','right'));side.add(new Option('Links vom Text','left'));
 side.value=page.picture?.side??'right';
 for(const percent of [100,75,50])size.add(new Option(percent+' %',String(percent)));
 size.value=String(page.picture?.percent??100);
 for(const [text,input] of [['Bild auswählen (PNG oder JPEG)',file],['Alternativtext',alt],['Bildposition',side],['Bildgröße',size]]){
  if(note&&input===side)continue;
  const label=document.createElement('label');
  input.setAttribute('aria-label',text);label.append(text,input);form.append(label);
 }
 const placement=note?null:coordinates('Bild',page.picture);
 if(placement){
  const {free,toggle,fields,x,y}=placement;
  const initial=page.picture?pictureBox(page.picture):{x:60,y:160};
  x.value=Math.round(initial.x);y.value=Math.round(initial.y);
  x.max=959;y.max=539;
  free.onchange=()=>{fields.hidden=x.disabled=y.disabled=!free.checked;};
  free.onchange();
  form.append(toggle,fields);
 }
 info.textContent='Die Größe bezieht sich auf den Bildbereich. Die Kopie wird auf höchstens 1024 Pixel je Seite verkleinert.';
 info.setAttribute('role','status');
 save.textContent='Bild übernehmen';save.className='primary';save.type='submit';
 form.append(info,save);
 if(page.picture){
  remove.type='button';remove.textContent='Bild entfernen';
  remove.onclick=()=>apply(undefined);
  form.append(remove);
 }
 form.onsubmit=async event=>{
  event.preventDefault();
  if(save.disabled)return;
  const fileToUse=file.files[0];
  const controls=Array.from(form.elements).filter(field=>!field.disabled);
  for(const field of controls)field.disabled=true;
  try{
   const next=fileToUse?await normalize(fileToUse,alt.value.trim()):{...page.picture,alt:alt.value.trim()};
   next.side=side.value;next.percent=Number(size.value);
   if(placement?.free.checked){
    next.x=placement.x.valueAsNumber;next.y=placement.y.valueAsNumber;
    const box=pictureSize(next);
    if(!fits(next,box))throw Error('Das Bild passt nicht auf die Folie. Maximal '+Math.floor(960-box.width)+' pt von links und '+Math.floor(540-box.height)+' pt von oben.');
   }else{delete next.x;delete next.y;}
   if(!validPicture(next))throw Error('Ungültige Bildposition oder Größe.');
   if(form.isConnected&&form.closest('dialog')?.open)apply(next);
  }catch(error){info.textContent=error.message||message;}
  finally{for(const field of controls)field.disabled=false;}
 };
 ctx.show(note?'Notizbild':'Folienbild',form);
}

export function noteImageMarkup(page){
 if(!page.picture)return '';
 if(!validPicture(page.picture,false))throw Error('Ungültiges Notizbild.');
 // Encode punctuation as entities so labels cannot terminate the image
 // syntax or add HTML, links or new Markdown blocks.
 const alt=page.picture.alt.replace(/[\x00-\x1f!-\/:-@\[-`{-~]/g,c=>'&#'+c.charCodeAt(0)+';');
 return '\n\n!['+alt+']('+page.picture.data+')';
}
