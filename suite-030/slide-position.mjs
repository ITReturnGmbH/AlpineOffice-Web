import {slideInk} from './slide-color.js';
// Edit only explicit offsets and dimensions of top-level objects, in the original OOXML units.
// Layout/master placeholders, groups, rotation and locked objects stay untouched.
const p='http://schemas.openxmlformats.org/presentationml/2006/main';
const a='http://schemas.openxmlformats.org/drawingml/2006/main';
const cm=360000;
const colors=[['175AA6','Blau'],['127456','Grün'],['B54708','Orange'],['872E65','Violett']];
const child=(node,ns,name)=>Array.from(node?.children??[]).find(e=>e.namespaceURI===ns&&e.localName===name);
const integer=(node,name)=>{
 const raw=node?.getAttribute(name);
 return /^\d{1,10}$/.test(raw)?Number(raw):NaN;
};
const clamp=(value,max)=>Math.max(0,Math.min(max,Math.round(value)));
const labels=['Links (cm)','Oben (cm)'];
const element=(tag,text='')=>{
 const el=document.createElement(tag);el.textContent=text;return el;
};

function isTextBox(node){
 const props=child(child(node,p,'nvSpPr'),p,'cNvSpPr');
 return ['1','true'].includes(props?.getAttribute('txBox'))&&!!child(node,p,'txBody');
}

export function positionPanel(manifest,slide,changed,selected){
 const size=child(manifest.documentElement,p,'sldSz');
 const width=integer(size,'cx'),height=integer(size,'cy');
 const tree=child(child(slide.xml.documentElement,p,'cSld'),p,'spTree');
 if(!tree||slide.concealed?.has(tree)||!width||!height||width/height>5||height/width>5)return;
 const objects=[];
 for(const node of tree.children){
  if(node.namespaceURI!==p||!['sp','pic'].includes(node.localName)||slide.concealed?.has(node))continue;
  const transform=child(child(node,p,'spPr'),a,'xfrm');
  const off=child(transform,a,'off'),ext=child(transform,a,'ext');
  if(!off||!ext||Number(transform.getAttribute('rot'))!==0)continue;
  const locked=key=>['spLocks','picLocks'].some(tag=>Array.from(node.getElementsByTagNameNS(a,tag))
   .some(lock=>lock.hasAttribute(key)&&!['0','false'].includes(lock.getAttribute(key).trim())));
  if(locked('noMove')||locked('noSelect'))continue;
  const x=integer(off,'x'),y=integer(off,'y'),w=integer(ext,'cx'),h=integer(ext,'cy');
  if(!w||!h||!(x+w<=width&&y+h<=height))continue;
  const name=node.getElementsByTagNameNS(p,'cNvPr')[0]?.getAttribute('name');
  const textBox=isTextBox(node);
  const caption=(node.localName==='pic'?'Bild':textBox?'Textfeld':'Form')+' '+(objects.length+1);
  const props=child(node,p,'spPr'),kind=child(props,a,'prstGeom')?.getAttribute('prst');
  const basic=node.localName==='sp'&&['rect','triangle','ellipse'].includes(kind)&&
   !node.getElementsByTagNameNS(p,'ph').length&&!child(props,a,'custGeom');
  const simple=basic&&!textBox&&!node.getElementsByTagNameNS(a,'t').length;
  const adjustable=simple||(basic&&kind==='rect'&&textBox);
  const resize=!locked('noResize');
  const solid=child(props,a,'solidFill'),rgb=child(solid,a,'srgbClr');
  const fill=simple&&solid?.childElementCount===1&&rgb&&!rgb.childElementCount&&
   /^[a-f0-9]{6}$/i.test(rgb.getAttribute('val'))?rgb:null;
  objects.push({node,off,ext,w,h,x,y,resize,kind,fill,stretch:adjustable&&resize&&!locked('noChangeAspect'),
   caption,name:name?.slice(0,80)||caption});
 }
 if(!objects.length||objects.length>100)return;
 slide.previews=new WeakMap();
 slide.positions??=new WeakMap();
 slide.originalFills??=new WeakMap();
 const panel=element('section'),board=element('div'),tools=element('div');
 panel.className='position-panel';
 board.className='position-map';board.style.aspectRatio=width+'/'+height;
 board.style.maxWidth=Math.min(560,320*width/height)+'px';
 tools.className='position-tools';
 const select=element('select');select.setAttribute('aria-label','Folienobjekt');
 tools.append(select);
 const inputs=labels.map((title,i)=>{
  const label=element('label',title),input=element('input');
  input.type='number';input.min='0';input.step='any';input.inputMode='decimal';
  input.onchange=()=>{
   const value=input.valueAsNumber*cm;
   if(!Number.isFinite(value)||value<0||value>Number(input.max)*cm){
    input.setCustomValidity('Position außerhalb der Folie.');input.reportValidity();input.setCustomValidity('');sync();return;
   }
   move(active,i?active.x:value,i?value:active.y);
  };
  label.append(input);tools.append(label);return input;
 });
 const scaleLabel=element('label','Größe (%)'),scale=element('input');
 scale.type='number';scale.min='1';scale.step='any';scale.inputMode='decimal';
 scale.onchange=()=>{
  const factor=scale.valueAsNumber/100;
  const [,,w,h]=slide.positions.get(active.off);
  const nextW=Math.round(w*factor),nextH=Math.round(h*factor);
  if(!active.resize||!Number.isFinite(factor)||factor<0.01||factor>10||nextW<1||nextH<1||
     active.x+nextW>width||active.y+nextH>height){
   scale.setCustomValidity('Die Größe muss auf die Folie passen und zwischen 1 und 1000 Prozent liegen.');
   scale.reportValidity();scale.setCustomValidity('');sync();return;
  }
  move(active,active.x,active.y,nextW,nextH);
 };
 scaleLabel.append(scale);tools.append(scaleLabel);
 const dimensions=['Formbreite (cm)','Formhöhe (cm)'].map((title,i)=>{
  const label=element('label',title),input=element('input');
  input.type='number';input.min=String(1/cm);input.step='any';input.inputMode='decimal';
  input.onchange=()=>{
   if(!active.stretch)return;
   const amount=input.valueAsNumber*cm,limit=i?height-active.y:width-active.x;
   if(!Number.isFinite(amount)||amount<1||amount>limit){
    input.setCustomValidity('Die Form muss auf die Folie passen.');
    input.reportValidity();input.setCustomValidity('');sync();return;
   }
   const size=Math.round(amount);
   move(active,active.x,active.y,i?active.w:size,i?size:active.h);
  };
  label.append(input);tools.append(label);return input;
 });
 const fillSelect=element('select'),restoreFill=element('button','Füllfarbe zurücksetzen');
 fillSelect.setAttribute('aria-label','Füllfarbe der Auswahl');
 for(const [key,name] of colors)fillSelect.add(new Option(name,key));
 tools.append(fillSelect,restoreFill);
 function recolor(value){
  if(!active.fill||value===active.fill.getAttribute('val'))return;
  const previous=active.fill.getAttribute('val');
  active.fill.setAttribute('val',value);
  active.box.style.backgroundColor='#'+value;
  active.box.style.color=slideInk('#'+value);
  syncFill();changed('Ungesicherte Füllfarbe',{object:active.node,attributes:[[active.fill,'val',previous]]});
 }
 fillSelect.onchange=()=>{if(colors.some(([key])=>key===fillSelect.value))recolor(fillSelect.value);};
 restoreFill.onclick=()=>{if(active.fill)recolor(slide.originalFills.get(active.fill));};
 const reference=element('select'),warning=element('span');
 reference.setAttribute('aria-label','Ausrichten an');
 reference.add(new Option('An der Folie','slide'));
 objects.forEach((obj,i)=>reference.add(new Option('An '+obj.caption+' · '+obj.name,String(i))));
 reference.hidden=objects.length<2;
 warning.setAttribute('role','status');
 const alignment=element('select'),apply=element('button','Ausrichten');
 alignment.setAttribute('aria-label','Ausrichtung auf der Folie');
 for(const [key,title] of [['center','Folienmitte'],['left','Linker Rand'],['middleX','Horizontal zentrieren'],
   ['right','Rechter Rand'],['top','Oberer Rand'],['middleY','Vertikal zentrieren'],['bottom','Unterer Rand']])
  alignment.add(new Option(title,key));
 const adjacent=new Map([['before','Links daneben'],['after','Rechts daneben'],['above','Darüber'],['below','Darunter']]);
 const group=element('optgroup');
 group.label='Am Bezugsobjekt zentriert';
 for(const [key,title] of adjacent)group.append(new Option(title,key));
 alignment.append(group);
 const gapLabel=element('label','Abstand (cm)'),gap=element('input');
 gap.type='number';gap.step='any';gap.min='0';gap.value='0';gap.inputMode='decimal';
 gap.oninput=syncAlignment;
 gapLabel.append(gap);
 apply.type='button';
 function destination(){
  const target=objects[reference.value]??{x:0,y:0,w:width,h:height};
  const dx=target.w-active.w,dy=target.h-active.h;
  const x=target.x,y=target.y;
  // Use the XML units throughout. Only the gap from the control and
  // a half-unit centre need rounding, never the existing object bounds.
  const amount=adjacent.has(alignment.value)?gap.valueAsNumber:0;
  const distance=Math.round(amount*cm);
  if(amount<0||!Number.isSafeInteger(distance))return;
  const [left,top]={
   before:[x-active.w-distance,y+dy/2],after:[x+target.w+distance,y+dy/2],
   above:[x+dx/2,y-active.h-distance],below:[x+dx/2,y+target.h+distance],
   center:[x+dx/2,y+dy/2],left:[x,active.y],middleX:[x+dx/2,active.y],right:[x+dx,active.y],
   top:[active.x,y],middleY:[active.x,y+dy/2],bottom:[active.x,y+dy]
  }[alignment.value].map(Math.round);
  if(left>=0&&top>=0&&left+active.w<=width&&top+active.h<=height)return [left,top];
 }
 // Match the exact XML dimensions, never the rounded centimetre display.
 // Derive proportional dimensions from the original to avoid rounding drift.
 const axis=element('select'),match=element('button','Größe übernehmen'),sizeNotice=element('span');
 axis.setAttribute('aria-label','Maße des Bezugsobjekts');
 for(const [key,title] of [['width','Breite'],['height','Höhe'],['both','Breite und Höhe']])
  axis.add(new Option(title,key));
 match.type='button';
 sizeNotice.setAttribute('role','status');
 function matchedSize(){
  const target=objects[reference.value];
  if(!target||target===active||!active.resize)return;
  let w=target.w,h=target.h;
  if(active.stretch){
   if(axis.value==='width')h=active.h;
   if(axis.value==='height')w=active.w;
  }else{
   const [,,originalW,originalH]=slide.positions.get(active.off);
   if(axis.value==='both')return;
   const factor=axis.value==='width'?w/originalW:h/originalH;
   if(factor<0.01||factor>10)return;
   if(axis.value==='width')h=Math.round(originalH*factor);
   else w=Math.round(originalW*factor);
  }
  if(w>0&&h>0&&active.x+w<=width&&active.y+h<=height)return [w,h];
 }
 function syncSize(){
  const available=reference.value!=='slide'&&active.resize;
  axis.hidden=match.hidden=sizeNotice.hidden=!available;
  axis.disabled=!available;
  axis.options[2].disabled=!active.stretch;
  if(!active.stretch&&axis.value==='both')axis.value='width';
  const size=matchedSize();
  match.disabled=!size||size[0]===active.w&&size[1]===active.h;
  sizeNotice.textContent=!available?'':!size?'Die Zielgröße liegt außerhalb der Folie oder des erlaubten Größenbereichs.':
   !active.stretch?'Das Seitenverhältnis bleibt erhalten.':'';
 }
 axis.onchange=syncSize;
 match.onclick=()=>{
  const size=matchedSize();
  if(size)move(active,active.x,active.y,...size);
 };
 function syncAlignment(){
  if(objects[reference.value]===active)reference.value='slide';
  objects.forEach((obj,i)=>{reference.options[i+1].disabled=obj===active;});
  syncSize();
  const onSlide=reference.value==='slide';
  alignment.options[0].textContent=onSlide?'Folienmitte':'Objektmitte';
  group.hidden=group.disabled=onSlide;
  if(onSlide&&adjacent.has(alignment.value))alignment.value='center';
  gapLabel.hidden=gap.disabled=!adjacent.has(alignment.value);
  const invalidGap=!gap.disabled&&(!Number.isFinite(gap.valueAsNumber)||gap.valueAsNumber<0);
  apply.disabled=!destination();
  warning.hidden=!apply.disabled;
  warning.textContent=invalidGap?'Bitte einen Abstand ab 0 cm eingeben.':
   apply.disabled?'Diese Ausrichtung würde das Objekt über den Folienrand verschieben.':'';
 }
 reference.onchange=alignment.onchange=syncAlignment;
 apply.onclick=()=>{
  const point=destination();
  if(point)move(active,...point);
 };
 tools.append(reference,alignment,gapLabel,apply,warning,axis,match,sizeNotice);
 const reset=element('button','Position und Größe zurücksetzen');
 reset.onclick=()=>move(active,...slide.positions.get(active.off));
 tools.append(reset);
 // Only cross an immediately adjacent movable sibling. An omitted shape,
 // group, placeholder or extension must never silently change its layer.
 const layers=new Set(objects.map(obj=>obj.node).filter(node=>{
  const meta=child(node,p,node.localName==='pic'?'nvPicPr':'nvSpPr');
  return integer(child(meta,p,'cNvPr'),'id')>0&&!node.getElementsByTagNameNS(p,'ph').length;
 }));
 const ids=Array.from(slide.xml.getElementsByTagNameNS(p,'cNvPr'),node=>integer(node,'id'));
 if(slide.xml.getElementsByTagNameNS(p,'timing').length||ids.some(id=>!id||id>4294967295)||
    new Set(ids).size!==ids.length)layers.clear();
 const behind=element('button','Eine Ebene nach hinten'),ahead=element('button','Eine Ebene nach vorne');
 tools.append(behind,ahead);
 function neighbor(forward){
  const node=active.node;
  const other=forward?node.nextElementSibling:node.previousElementSibling;
  return layers.has(node)&&layers.has(other)?other:null;
 }
 function reorder(forward){
  if(!panel.isConnected)return;
  const other=neighbor(forward);
  if(!other)return;
  const object=active.node,before=object.nextSibling;
  tree.insertBefore(object,forward?other.nextSibling:other);
  changed('Objektebene geändert. Zum Speichern die PPTX-Kopie herunterladen.',{object,layer:true,before});
 }
 behind.onclick=()=>reorder(false);
 ahead.onclick=()=>reorder(true);
 let drag,sizing;
 let active=objects.find(obj=>obj.node===selected)??objects.find(obj=>obj.node===slide.inserted?.at(-1))??objects[0];
 const grip=element('span','⤡');
 grip.className='position-grip';
 grip.title='Größe proportional ändern';
 grip.setAttribute('aria-hidden','true');
 function paint(obj,x,y,w=obj.w,h=obj.h){
  obj.box.style.width=100*w/width+'%';obj.box.style.height=100*h/height+'%';
  if(obj===active){
   grip.hidden=!obj.resize;
   grip.style.left='clamp(12px,'+100*(x+w)/width+'%,100% - 12px)';
   grip.style.top='clamp(12px,'+100*(y+h)/height+'%,100% - 12px)';
  }
  obj.box.style.left=100*x/width+'%';obj.box.style.top=100*y/height+'%';
 }
 function sync(){
  paint(active,active.x,active.y);
  select.selectedIndex=objects.indexOf(active);
  syncAlignment();
  behind.disabled=!neighbor(false);
  ahead.disabled=!neighbor(true);
  for(const obj of objects){
   obj.box.setAttribute('aria-pressed',String(obj===active));
   if(obj.box.style.clipPath)obj.box.style.borderBottom=obj===active?'4px solid currentColor':'';
  }
  inputs.forEach((input,i)=>{
   const limit=i?height-active.h:width-active.w;
   input.max=String(limit/cm);
   input.value=String(Math.min(limit/cm,Number(((i?active.y:active.x)/cm).toFixed(4))));
  });
  const [x,y,w,h]=slide.positions.get(active.off);
  scale.disabled=!active.resize;
  scale.max=String(Math.min(1000,(width-active.x)*100/w,(height-active.y)*100/h));
  // A custom aspect ratio has no single percentage of the original.
  const proportional=Math.abs(active.w*h-active.h*w)<=(w+h)/2;
  scale.value=proportional?String(Number((active.w*100/w).toFixed(4))):'';
  scale.placeholder='Individuell';
  dimensions.forEach((input,i)=>{
   input.parentElement.hidden=input.disabled=!active.stretch;
   input.max=String((i?height-active.y:width-active.x)/cm);
   input.value=String((i?active.h:active.w)/cm);
  });
  syncFill();
  reset.disabled=x===active.x&&y===active.y&&w===active.w&&h===active.h;
 }
 function syncFill(){
  fillSelect.hidden=restoreFill.hidden=fillSelect.disabled=!active.fill;
  restoreFill.disabled=true;
  if(active.fill){
   const value=active.fill.getAttribute('val');
   if(fillSelect.options.length>colors.length)fillSelect.remove(colors.length);
   if(!colors.some(([key])=>key===value))fillSelect.add(new Option('Original #'+value,value));
   fillSelect.value=value;
   restoreFill.disabled=value===slide.originalFills.get(active.fill);
  }
 }
 function move(obj,x,y,w=obj.w,h=obj.h){
  const attributes=[];
  if(obj.resize&&(w!==obj.w||h!==obj.h)){
   for(const key of ['cx','cy'])attributes.push([obj.ext,key,obj.ext.getAttribute(key)]);
   obj.ext.setAttribute('cx',w);obj.ext.setAttribute('cy',h);
   obj.w=w;obj.h=h;
  }
  const nextX=clamp(x,width-obj.w),nextY=clamp(y,height-obj.h);
  if(obj.x!==nextX||obj.y!==nextY){
   for(const key of ['x','y'])attributes.push([obj.off,key,obj.off.getAttribute(key)]);
   obj.off.setAttribute('x',nextX);obj.off.setAttribute('y',nextY);
   obj.x=nextX;obj.y=nextY;
  }
  if(attributes.length)changed(undefined,{object:obj.node,attributes});
  paint(obj,obj.x,obj.y);sync();
 }
 // pointerdown precedes change on the focused number field. Commit the
 // previous object's input before switching the selection or repainting.
 function commitInput(){
  const input=document.activeElement;
  if(tools.contains(input)&&input.type==='number')input.blur();
 }
 select.onchange=()=>{commitInput();active=objects[select.selectedIndex];sync();};
 for(const obj of objects){
  if(!slide.positions.has(obj.off))slide.positions.set(obj.off,[obj.x,obj.y,obj.w,obj.h]);
  select.add(new Option(obj.caption+' · '+obj.name));
  const box=element('button',obj.caption);obj.box=box;
  if(isTextBox(obj.node)){
   const body=child(obj.node,p,'txBody');
   const parts=Array.from(body.getElementsByTagNameNS(a,'*')).filter(n=>['p','br','t'].includes(n.localName));
   const preview=()=>{
    let text='';
    for(const part of parts){
     if(text.length>=100)break;
     if(part.localName==='t')text+=part.textContent.slice(0,100-text.length);
     else if(text)text+=' ';
    }
    box.textContent=text.trim()||obj.caption;
   };
   box.setAttribute('aria-label',obj.caption);
   preview();
   for(const part of parts)if(part.localName==='t')slide.previews.set(part,preview);
  }
  box.title=obj.name;
  const props=child(obj.node,p,'spPr'),kind=obj.kind;
  if(obj.fill&&!slide.originalFills.has(obj.fill))slide.originalFills.set(obj.fill,obj.fill.getAttribute('val'));
  const fill=child(child(props,a,'solidFill'),a,'srgbClr')?.getAttribute('val');
  if(['rect','triangle','ellipse'].includes(kind)&&/^[0-9a-f]{6}$/i.test(fill)){
   box.style.backgroundColor='#'+fill;
   box.style.color=slideInk('#'+fill);
   if(kind==='ellipse')box.style.borderRadius='50%';
   if(kind==='triangle')box.style.clipPath='polygon(50% 0,100% 100%,0 100%)';
  }
  paint(obj,obj.x,obj.y);board.append(box);
  box.onclick=()=>{active=obj;sync();};
  box.onkeydown=e=>{
   const vector={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
   const scaleKey=e.key==='+'||e.key==='-';
   if(!vector&&!scaleKey||e.isComposing||e.altKey||e.ctrlKey||e.metaKey)return;
   e.preventDefault();
   if(drag||sizing)return;
   active=obj;
   if(scaleKey){
    if(obj.resize)move(obj,obj.x,obj.y,...proportionalSize(obj,e.key==='+'?0.05:1/1.05-1));
    else sync();
    return;
   }
   const step=e.shiftKey?cm:cm/10;
   move(obj,obj.x+step*vector[0],obj.y+step*vector[1]);
   // The sticky download bar is not part of the browser's visibility check.
   const dialog=panel.closest('dialog'),footer=dialog?.querySelector('footer');
   const rect=box.getBoundingClientRect();
   if(footer&&(rect.bottom>footer.getBoundingClientRect().top||rect.top<dialog.getBoundingClientRect().top))
    box.scrollIntoView({block:'center',inline:'nearest'});
  };
  function location(e){
   return [clamp(obj.x+(e.clientX-drag.x)*width/board.clientWidth,width-obj.w),
           clamp(obj.y+(e.clientY-drag.y)*height/board.clientHeight,height-obj.h)];
  }
  box.onpointerdown=e=>{
   if(e.button!==0||!e.isPrimary||drag||sizing)return;
   commitInput();active=obj;sync();
   box.focus({preventScroll:true});
   drag={obj,id:e.pointerId,x:e.clientX,y:e.clientY};box.setPointerCapture(e.pointerId);
  };
  box.onpointermove=e=>{if(drag?.id===e.pointerId)paint(obj,...location(e));};
  box.onpointerup=e=>{
   if(drag?.id!==e.pointerId)return;
   move(obj,...location(e));drag=null;
  };
  box.onlostpointercapture=box.onpointercancel=e=>{
   if(drag?.id===e.pointerId)cancelDrag();
  };
 }
 board.append(grip);
 function cancelDrag(){
  if(!drag)return;
  const {obj}=drag;
  drag=null;
  paint(obj,obj.x,obj.y);
 }
 function cancelSize(){
  if(!sizing)return;
  const {obj}=sizing;
  sizing=null;
  paint(obj,obj.x,obj.y);
 }
 grip.onpointerdown=e=>{
  if(e.button!==0||!e.isPrimary||!active.resize||sizing||drag)return;
  e.preventDefault();
  commitInput();
  active.box.focus({preventScroll:true});
  sizing={obj:active,id:e.pointerId,x:e.clientX,y:e.clientY};
  grip.setPointerCapture(e.pointerId);
 };
 function resizePreview(e){
  if(sizing?.id!==e.pointerId)return;
  const {obj}=sizing;
  if(obj!==active||!board.clientWidth||!board.clientHeight)return cancelSize();
  const {x,y,w,h}=obj;
  // Project the pointer movement onto the displayed diagonal. Preserve
  // the current aspect ratio even after separate width and height edits.
  const dx=w*board.clientWidth/width,dy=h*board.clientHeight/height;
  const delta=((e.clientX-sizing.x)*dx+(e.clientY-sizing.y)*dy)/(dx*dx+dy*dy);
  const size=proportionalSize(obj,delta);
  paint(obj,x,y,...size);
  return size;
 }
 function proportionalSize(obj,delta){
  const {x,y,w,h}=obj;
  const [,,originalW,originalH]=slide.positions.get(obj.off);
  const proportional=Math.abs(w*originalH-h*originalW)<=(originalW+originalH)/2;
  const [baseW,baseH]=proportional?[originalW,originalH]:[w,h];
  const current=(w*baseW+h*baseH)/(baseW*baseW+baseH*baseH);
  const min=Math.min(current,Math.max(1/baseW,1/baseH,0.01));
  const max=Math.min((width-x)/baseW,(height-y)/baseH,10);
  const factor=Math.min(max,Math.max(min,current*(1+delta)));
  return delta===0?[w,h]:[Math.max(1,Math.round(baseW*factor)),Math.max(1,Math.round(baseH*factor))];
 }
 grip.onpointermove=resizePreview;
 grip.onpointerup=e=>{
  const size=resizePreview(e);
  if(!size)return;
  sizing=null;
  move(active,active.x,active.y,...size);
 };
 grip.onlostpointercapture=grip.onpointercancel=cancelSize;
 panel.addEventListener('keydown',e=>{
  if((sizing||drag)&&e.key==='Escape'){
   e.preventDefault();e.stopPropagation();
   cancelDrag();cancelSize();
  }
 });
 sync();
 panel.append(element('h3','Objektposition'),element('p','Schematische Ansicht beweglicher Objekte. Zum Verschieben ziehen oder Pfeiltasten verwenden. Mit Umschalt in 1-cm-Schritten. Zum proportionalen Skalieren den Griff rechts unten ziehen oder am fokussierten Objekt Plus und Minus drücken. Escape bricht das Ziehen ab. Prozentwerte stellen das ursprüngliche Seitenverhältnis her. Bei einfachen Formen und rechteckigen Textfeldern lassen sich Breite und Höhe getrennt ändern. Die Schriftgröße bleibt gleich. Die Ebenenfolge lässt sich zwischen direkt benachbarten beweglichen Objekten ändern. Platzhalter und Folien mit Zeitsteuerung sind ausgenommen.'),board,tools);
 return panel;
}

// Append simple DrawingML shapes without making new relationships. Only
// objects inserted in this session may be removed by this control.
export function shapeTools(manifest,slide,refresh,remaining=5000){
 const size=child(manifest.documentElement,p,'sldSz');
 const width=integer(size,'cx'),height=integer(size,'cy');
 const xml=slide.xml,tree=child(child(xml.documentElement,p,'cSld'),p,'spTree');
 if(!tree||slide.concealed?.has(tree)||!width||!height||width/height>5||height/width>5||
    width<cm||height<cm||!child(tree,p,'nvGrpSpPr')||!child(tree,p,'grpSpPr'))return;
 const ids=new Set();
 for(const props of xml.getElementsByTagNameNS(p,'cNvPr')){
  const id=integer(props,'id');
  if(!id||ids.has(id)||id>4294967295||ids.size>=5000)return;
  ids.add(id);
 }
 if(!ids.size)return;
 const count=Array.from(tree.children).filter(n=>n.namespaceURI===p&&['sp','pic'].includes(n.localName)).length;
 const tools=element('div');tools.className='position-tools';
 const kind=element('select'),color=element('select');
 kind.setAttribute('aria-label','Neue Form');
 color.setAttribute('aria-label','Füllfarbe der Form');
 for(const [key,name] of [['rect','Rechteck'],['ellipse','Ellipse'],['triangle','Dreieck']])kind.add(new Option(name,key));
 for(const [key,name] of colors)color.add(new Option(name,key));
 if(slide.shapeChoice){
  kind.value=slide.shapeChoice.kind;
  color.value=slide.shapeChoice.color;
 }
 const add=element('button','Form einfügen'),remove=element('button','Letzte neue Form entfernen');
 const inserted=slide.inserted??=[];
 add.disabled=count>=100||inserted.length>=20||ids.size>=5000||ids.has(4294967295);
 const addText=element('button','Textfeld einfügen');
 addText.disabled=add.disabled||remaining<1||xml.getElementsByTagNameNS(a,'t').length>=5000;
 remove.disabled=!inserted.length;
 if(inserted.length&&isTextBox(inserted.at(-1)))remove.textContent='Letztes neues Textfeld entfernen';
 add.onclick=()=>insert(false);
 addText.onclick=()=>insert(true);
 function insert(textBox){
  if((textBox?addText:add).disabled||!tools.isConnected)return;
  const id=Math.max(...ids)+1;
  const shape=xml.createElementNS(p,'p:sp');
  function append(parent,tag,attrs={}){
   const el=xml.createElementNS(tag.startsWith('p:')?p:a,tag);
   for(const [name,value] of Object.entries(attrs))el.setAttribute(name,value);
   parent.append(el);return el;
  }
  const meta=append(shape,'p:nvSpPr');
  append(meta,'p:cNvPr',{id,name:(textBox?'Textfeld':kind.selectedOptions[0].text)+' '+id});
  append(meta,'p:cNvSpPr',textBox?{txBox:1}:{});append(meta,'p:nvPr');
  const props=append(shape,'p:spPr'),transform=append(props,'a:xfrm');
  const cx=Math.round(width/(textBox?2:5)),cy=Math.round(height/5);
  const pos=(textBox?0.15:0.35)+inserted.length%5*0.075;
  append(transform,'a:off',{x:Math.round(width*pos),y:Math.round(height*pos)});
  append(transform,'a:ext',{cx,cy});
  append(append(props,'a:prstGeom',{prst:textBox?'rect':kind.value}),'a:avLst');
  if(textBox)append(props,'a:noFill');
  else append(append(props,'a:solidFill'),'a:srgbClr',{val:color.value});
  append(append(props,'a:ln'),'a:noFill');
  let text;
  if(textBox){
   const body=append(shape,'p:txBody');
   append(append(body,'a:bodyPr',{wrap:'square'}),'a:noAutofit');
   append(body,'a:lstStyle');
   const run=append(append(body,'a:p'),'a:r');
   append(run,'a:rPr',{sz:1800});
   text=append(run,'a:t');text.textContent='Text';
  }
  tree.insertBefore(shape,child(tree,p,'extLst')??null);
  slide.shapeChoice={kind:kind.value,color:color.value};
  inserted.push(shape);
  refresh(textBox?'Textfeld eingefügt. Text unten bearbeiten, Position und Größe unter „Objektposition“ anpassen.':
   'Form eingefügt. Position und Größe unter „Objektposition“ anpassen.',text,{shape,tree});
 }
 remove.onclick=()=>{
  if(!inserted.length||!tools.isConnected)return;
  const last=inserted.at(-1),textBox=isTextBox(last);
  if(textBox&&!confirm('Neues Textfeld samt Inhalt entfernen?'))return;
  for(const run of last.getElementsByTagNameNS(a,'t'))slide.multiline?.delete(run);
  const before=last.nextSibling;
  inserted.pop().remove();
  refresh(textBox?'Neues Textfeld entfernt.':'Zuletzt eingefügte Form entfernt.',undefined,{shape:last,tree,before});
 };
 tools.append(kind,color,add,addText,remove);
 return tools;
}
