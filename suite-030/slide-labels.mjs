// Coordinates are points on the same widescreen page as the PDF and PPTX.
export const labelHeight=size=>size*2;
const palette=new Map([['175AA6','Blau'],['127456','Grün'],['872E65','Violett'],['222222','Anthrazit']]);
const limit=12;
const alignments=new Map([['center','Zentriert'],['left','Linksbündig'],['right','Rechtsbündig']]);
// Match the embedded PDF face where the system provides it.
const faces=new Map([
 ['default',{family:'DejaVu Sans',name:'Standard'}],
 ['Regular',{name:'Normal'}],['Bold',{name:'Fett',bold:true}],
 ['Italic',{name:'Kursiv',italic:true}],['BoldItalic',{name:'Fett kursiv',bold:true,italic:true}]
]);
// Only these four Liberation faces ship with the local PDF renderer.
export function labelFace(key='default'){
 const face=faces.get(key);
 if(!face)throw Error('Ungültiger Schriftschnitt.');
 const family=face.family??'Liberation Sans';
 return {family,css:face.family?family+', sans-serif':'AlpineSlideSans, Liberation Sans, Arial, sans-serif',
  bold:!!face.bold,italic:!!face.italic,file:face.family?null:'LiberationSans-'+key+'.ttf'};
}
export const labelInset=10;
export function labelOffset(width,advance,align){
 if(align==='left')return labelInset;
 if(align==='right')return width-labelInset-advance;
 return (width-advance)/2;
}
// Keep invalid input editable. Native maxlength truncates pasted text and
// single-line inputs discard line breaks before the application sees them.
function textProblem(value){
 if(typeof value!=='string'||!value)return 'Bitte Text eingeben.';
 if(value.length>80)return 'Bitte auf höchstens 80 Zeichen kürzen. Manche Zeichen wie Emoji zählen doppelt.';
 if(/[\r\n\u2028\u2029]/.test(value))return 'Das Textfeld unterstützt nur eine Zeile. Bitte die Umbrüche entfernen.';
 if(/[\x00-\x1f\x7f\ud800-\udfff\ufffe\uffff]/u.test(value))return 'Bitte ungültige Zeichen oder Steuerzeichen entfernen.';
 return value.trim()?'':'Bitte Text eingeben.';
}
export function validLabels(items){
 return items===undefined||Array.isArray(items)&&items.length<=limit&&items.every(item=>
  !!item&&!textProblem(item.text)&&palette.has(item.color)&&
  (item.face===undefined||faces.has(item.face))&&
  (item.align===undefined||alignments.has(item.align))&&
  (item.underline===undefined||typeof item.underline==='boolean')&&
  [16,20,24,32].includes(item.size)&&[item.x,item.y,item.width].every(Number.isInteger)&&
  item.x>=0&&item.y>=0&&item.width>=60&&item.x+item.width<=960&&item.y+labelHeight(item.size)<=540);
}

function svg(tag,attrs){
 const node=document.createElementNS('http://www.w3.org/2000/svg',tag);
 for(const [key,value] of Object.entries(attrs))node.setAttribute(key,value);
 return node;
}
function layer(items){
 if(!validLabels(items))throw Error('Ungültiges Textfeld.');
 const root=svg('svg',{viewBox:'0 0 960 540',preserveAspectRatio:'xMidYMid meet',class:'slide-labels',role:'img',
  'aria-label':items.map(item=>item.text).join(' · ')});
 root.style.cssText='position:absolute;inset:0;width:100%;height:100%;pointer-events:none';
 for(const {text,x,y,width,size,color,align,underline,face} of items){
  const font=labelFace(face);
  const height=labelHeight(size);
  const group=svg('g',{transform:'translate('+x+' '+y+')'});
  const anchor=align==='left'?'start':align==='right'?'end':'middle';
  const label=svg('text',{x:labelOffset(width,0,align),y:size*1.35,'text-anchor':anchor,
   fill:'white','font-size':size,'font-family':font.css});
  if(font.bold)label.setAttribute('font-weight','bold');
  if(font.italic)label.setAttribute('font-style','italic');
  if(underline)label.setAttribute('text-decoration','underline');
  label.textContent=text;label.style.whiteSpace='pre';
  group.append(svg('rect',{width,height,fill:'#'+color}),label);
  root.append(group);
 }
 return root;
}
export function labelMarkup(page){
 return page.labels?.length?layer(page.labels).outerHTML:'';
}
export function updateLabels(element,page,change,edit){
 element.querySelector('.slide-labels')?.remove();
 element.classList.toggle('has-labels',!!page.labels?.length);
 if(page.labels?.length){
  const root=layer(page.labels);
  if(change)enableMovement(root,page.labels,change,labelPosition,
   (item,index)=>'Textfeld '+(index+1)+' · '+item.text,
   (item,node,index)=>widthControl(item,node,index,change));
  if(change&&edit)Array.from(root.children).forEach((node,index)=>{
   node.setAttribute('aria-keyshortcuts','Enter F2');
   node.setAttribute('aria-label',node.getAttribute('aria-label')+' · Enter oder F2 zum Bearbeiten');
   const open=event=>{
    if(event.target.closest('.slide-grip')||!node.isConnected||node.classList.contains('moving')||event.defaultPrevented||
       event.isComposing||event.altKey||event.ctrlKey||event.metaKey||event.shiftKey)return;
    event.preventDefault();
    event.stopPropagation();
    if(!event.repeat)edit(index);
   };
   node.ondblclick=open;
   node.addEventListener('keydown',event=>{
    if(event.key==='Enter'||event.key==='F2')open(event);
   });
  });
  element.append(root);
 }
 return element;
}

export function labelPosition(item,dx,dy){
 return {
  x:Math.max(0,Math.min(960-item.width,Math.round(item.x+dx))),
  y:Math.max(0,Math.min(540-labelHeight(item.size),Math.round(item.y+dy)))
 };
}

function fontSpec(item){
 const font=labelFace(item.face);
 return (font.italic?'italic ':'')+(font.bold?'bold ':'')+item.size+'px '+font.css;
}

// Keep the left edge fixed. A project may have been created with different
// font metrics, so never force it wider on a click or on cancellation.
export function labelWidth(item,advance,requested){
 const minimum=Math.min(item.width,Math.max(60,Math.ceil(advance+2*labelInset)));
 return Math.max(minimum,Math.min(960-item.x,Math.round(requested)));
}
function widthControl(item,node,index,change){
 const [rect,text]=node.children;
 const handle=svg('circle',{class:'slide-grip',role:'slider',tabindex:0,r:10,cy:item.size,
  'aria-label':'Breite Textfeld '+(index+1)+' in Punkt','aria-orientation':'horizontal'});
 node.append(handle);
 const measure=document.createElement('canvas').getContext('2d');
 measure.font=fontSpec(item);
 const current=()=>item.width;
 let advance;
 function preview(width){
  rect.setAttribute('width',width);
  text.setAttribute('x',labelOffset(width,0,item.align));
  handle.setAttribute('cx',width-9);
  handle.setAttribute('aria-valuenow',width);
  handle.setAttribute('aria-valuetext',width+' pt');
 }
 function refresh(){
  advance=document.fonts.check(measure.font,item.text)?measure.measureText(item.text).width:Infinity;
  handle.setAttribute('aria-valuemin',labelWidth(item,advance,0));
  handle.setAttribute('aria-valuemax',960-item.x);
  preview(current());
 }
 function snap(dx){return labelWidth(item,advance,current()+dx);}
 function commit(width){
  if(!node.isConnected)return;
  preview(width);
  if(width===current())return;
  item.width=width;
  change();
 }
 function key(event){
  const step=event.shiftKey?10:1;
  const dx={ArrowLeft:-step,ArrowDown:-step,ArrowRight:step,ArrowUp:step,Home:-960,End:960}[event.key];
  if(typeof dx!=='number')return;
  event.preventDefault();
  refresh();
  commit(snap(dx));
 }
 handle.onfocus=refresh;
 refresh();
 return {handle,current,snap,preview,commit,key,refresh};
}

// Use the SVG transform so letterboxing and responsive scaling don't
// change the drag distance. Only the editor gets interactive controls.
export function enableMovement(root,items,change,move,describe,makeResize){
 root.setAttribute('role','group');
 root.setAttribute('aria-label','Objekte verschieben');
 root.classList.add('movable-labels');
 let drag;
 // A fast touch drag can suppress the click on the next toolbar tap
 // in Chromium even with touch-action:none. Keep other touches native.
 root.addEventListener('touchmove',event=>{
  if(drag&&drag.touch&&event.touches.length===1&&event.cancelable)event.preventDefault();
 },{passive:false});
 function paint(node,{x,y}){
  node.setAttribute('transform','translate('+x+' '+y+')');
 }
 function commit(node,item,next,resize){
  if(!node.isConnected||!items.includes(item))return;
  paint(node,next);
  if(item.x===next.x&&item.y===next.y)return;
  Object.assign(item,next);
  resize?.refresh();
  change();
 }
 function position(event){
  const point=new DOMPoint(event.clientX,event.clientY).matrixTransform(drag.inverse);
  const dx=point.x-drag.start.x,dy=point.y-drag.start.y;
  return drag.sizing?drag.resize.snap(dx,dy):move(drag.item,dx,dy);
 }
 function finish(event){
  if(!drag||event&&event.pointerId!==drag.id)return;
  const {node,item,id,sizing,resize}=drag;
  const next=event?.type==='pointerup'?position(event):sizing?resize.current():item;
  drag=null;
  window.removeEventListener('keydown',escape,true);
  window.removeEventListener('blur',cancel);
  window.removeEventListener('pointerup',finish,true);
  window.removeEventListener('pointercancel',finish,true);
  node.classList.remove('moving');
  if(node.hasPointerCapture(id))node.releasePointerCapture(id);
  if(sizing)resize.commit(next);
  else commit(node,item,next,resize);
 }
 function cancel(){finish();}
 function escape(event){
  if(event.key!=='Escape')return;
  event.preventDefault();event.stopPropagation();cancel();
 }
 items.forEach((item,index)=>{
  const node=root.children[index];
  const resize=makeResize?.(item,node,index);
  node.setAttribute('tabindex','0');
  node.setAttribute('role','group');
  node.setAttribute('aria-label',describe(item,index)+' · Mit Pfeiltasten verschieben');
  node.onkeydown=event=>{
   if(drag||event.ctrlKey||event.metaKey||event.altKey||event.isComposing)return;
   if(resize&&event.target===resize.handle){
    resize.key(event);
    return;
   }
   const delta={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[event.key];
   if(!delta)return;
   event.preventDefault();
   const step=event.shiftKey?10:1;
   commit(node,item,move(item,step*delta[0],step*delta[1]),resize);
  };
  node.onpointerdown=event=>{
   if(drag||event.button!==0||!event.isPrimary)return;
   const inverse=root.getScreenCTM()?.inverse();
   if(!inverse||!Number.isFinite(inverse.a))return;
   event.preventDefault();
   const sizing=event.target===resize?.handle;
   if(sizing)resize.refresh();
   (sizing?resize.handle:node).focus({preventScroll:true});
   node.setPointerCapture(event.pointerId);
   drag={node,item,sizing,resize,touch:event.pointerType==='touch',id:event.pointerId,inverse,start:new DOMPoint(event.clientX,event.clientY).matrixTransform(inverse)};
   node.classList.add('moving');
   window.addEventListener('keydown',escape,true);
   window.addEventListener('blur',cancel);
   window.addEventListener('pointerup',finish,true);
   window.addEventListener('pointercancel',finish,true);
  };
  node.onpointermove=event=>{
   if(drag?.id!==event.pointerId||drag.node!==node)return;
   if(drag.sizing)resize.preview(position(event));
   else paint(node,position(event));
  };
  node.onlostpointercapture=finish;
 });
}

// The array is the paint order for SVG, PDF and PPTX. A new field has
// source === items.length. Keep the dialog's source indices stable until save.
export function orderedLabels(items,source,destination,draft){
 const count=items.length+Number(source===items.length);
 if(count>limit||![source,destination].every(i=>Number.isInteger(i)&&i>=0&&i<count))
  throw Error('Ungültige Textfeldebene.');
 const next=items.slice();
 next.splice(source,1);
 next.splice(destination,0,draft);
 return next;
}

// Prefer a free slot in the same column. Always keep the copy separate
// from its source, even if the remaining page is full of other labels.
export function copyLabel(item,items=[]){
 const height=labelHeight(item.size),gap=8;
 const below=item.y+height+gap,above=item.y-height-gap;
 const fallback=below+height<=540?below:above;
 const candidates=[below,above];
 for(const other of items)candidates.push(other.y+labelHeight(other.size)+gap,other.y-height-gap);
 const y=candidates.find(top=>top>=0&&top+height<=540&&Math.abs(top-item.y)>=height&&
  items.every(other=>item.x>=other.x+other.width||item.x+item.width<=other.x||
   top>=other.y+labelHeight(other.size)||top+height<=other.y));
 return {...item,y:y??fallback};
}

export function editLabels(ctx,page,apply,initialIndex){
 const items=page.labels??[];
 const form=document.createElement('form');form.className='slide-label-form';
 function field(title,node){
  const label=document.createElement('label');
  label.textContent=title;node.setAttribute('aria-label',title);
  label.append(node);form.append(label);return node;
 }
 function select(title,options){
  const node=field(title,document.createElement('select'));
  for(const [key,name] of options)node.add(new Option(name,key));
  return node;
 }
 const list=select('Textfeld auswählen',items.map((item,i)=>[i,(i+1)+' · '+item.text]));
 if(items.length<limit)list.add(new Option('Neues Textfeld','new'));
 const text=field('Text im Feld',document.createElement('textarea'));
 text.rows=2;text.required=true;text.enterKeyHint='done';
 let composing=false;
 function composition(active){
  if(composing===active)return;
  composing=active;preview();
 }
 text.addEventListener('compositionstart',()=>composition(true));
 for(const type of ['compositionend','blur'])text.addEventListener(type,()=>composition(false));
 text.onkeydown=event=>{
  if(event.key==='Enter'&&!event.defaultPrevented){
   if(composing||event.isComposing||event.keyCode===229)return;
   event.preventDefault();
   if(!event.repeat)form.requestSubmit();
   return;
  }
  if(event.key!=='Escape'||event.defaultPrevented)return;
  // Suppress the dialog's own Escape action even if the input method
  // has consumed the key and only its composition state remains.
  event.preventDefault();
  event.stopPropagation();
  if(composing||event.isComposing||event.keyCode===229)return;
  if(!event.repeat)ctx.close();
 };
 const board=document.createElement('div');
 board.className='label-board';board.style.backgroundColor=page.color;
 board.tabIndex=0;board.setAttribute('aria-label','Position mit Pfeiltasten ändern');
 form.append(board);
 function number(title,min,max){
  const input=field(title,document.createElement('input'));
  input.type='number';input.required=true;input.min=min;input.max=max;return input;
 }
 const x=number('Links (pt)',0,900),y=number('Oben (pt)',0,508),width=number('Breite (pt)',60,960);
 const size=select('Schriftgröße (pt)',[16,20,24,32].map(n=>[n,n]));
 const color=select('Feldfarbe',palette);
 const align=select('Textausrichtung',alignments);
 const face=select('Schriftschnitt',Array.from(faces,([key,item])=>[key,labelFace(key).family+' · '+item.name]));
 const underline=select('Unterstreichung',[['none','Keine'],['single','Einfach']]);
 const order=select('Textfeldebene',[]);
 const status=document.createElement('p');status.role='alert';
 const save=document.createElement('button'),remove=document.createElement('button');
 save.textContent='Textfeld übernehmen';remove.type='button';remove.textContent='Textfeld entfernen';
 const duplicate=document.createElement('button');
 duplicate.type='button';duplicate.textContent='Als Kopie einfügen';
 form.append(status,save,duplicate,remove);
 const read=()=>({text:text.value,x:x.valueAsNumber,y:y.valueAsNumber,width:width.valueAsNumber,size:Number(size.value),color:color.value,
  ...(face.value==='default'?{}:{face:face.value}),
  ...(align.value==='center'?{}:{align:align.value}),...(underline.value==='single'?{underline:true}:{})});
 const measure=document.createElement('canvas').getContext('2d');
 const loading=new Map();
 function preview(){
  const draft=read(),destination=order.selectedIndex;
  const font=labelFace(draft.face);
  measure.font=fontSpec(draft);
  // Measure the exact face used by the PDF export, even on devices
  // without a local installation. A late load may only refresh this form.
  if(font.file&&!loading.has(font.file)){
   const key=font.file;
   loading.set(key,'pending');
   document.fonts.load(measure.font).then(loaded=>loaded.length>0,()=>false).then(ok=>{
    loading.set(key,ok?'ready':'failed');
    if(form.isConnected&&labelFace(face.value).file===key)preview();
   });
  }
  const state=loading.get(font.file);
  const problem=textProblem(draft.text);
  text.setAttribute('aria-invalid',String(!!problem&&!composing));
  list.disabled=composing;
  remove.disabled=composing||list.value==='new';
  save.disabled=composing||!!problem||state==='pending'||state==='failed';
  duplicate.disabled=save.disabled||list.value==='new'||items.length>=limit;
  const geometry=validLabels([{...draft,text:'A'}]);
  const fits=!problem&&measure.measureText(draft.text).width<=draft.width-2*labelInset;
  const next=geometry?orderedLabels(items,list.selectedIndex,destination,
   {...draft,text:fits&&validLabels([draft])?draft.text:'…'}):items;
  const root=layer(next);
  board.replaceChildren(root);
  if(geometry){
   // Keep the outline visible even when another field fully covers this one.
   const outline=svg('rect',{x:draft.x,y:draft.y,width:draft.width,height:labelHeight(draft.size),
    fill:'none',class:'current-label','aria-hidden':'true'});
   root.append(outline);
  }
  status.textContent=composing?'Bitte die Zeicheneingabe abschließen.':
   problem?problem:
   state==='pending'?'Schrift wird geladen …':
   state==='failed'?'Schrift konnte nicht geladen werden. Bitte den Standardschnitt wählen.':
   !geometry?'Das Feld muss auf die Folie von 960 × 540 pt passen.':
   !fits?'Bitte das Feld verbreitern oder den Text kürzen.':
   'Feld ziehen oder mit Pfeiltasten verschieben. Die Vorschau zeigt nur Textfelder.';
  return !save.disabled&&geometry&&fits&&validLabels(next)&&validLabels([draft])?next:null;
 }
 let selected,initial;
 const snapshot=()=>JSON.stringify([read(),order.selectedIndex]);
 function load(){
  selected=list.selectedIndex;
  const item=items[list.selectedIndex]??{text:'',x:60,y:470-items.length*38,width:360,size:20,color:'175AA6'};
  text.value=item.text;x.value=item.x;y.value=item.y;width.value=item.width;size.value=item.size;color.value=item.color;
  face.value=item.face??'default';
  align.value=item.align??'center';underline.value=item.underline?'single':'none';
  const count=items.length+Number(list.value==='new');
  order.replaceChildren();
  for(let i=0;i<count;i++){
   const hint=count===1?'':i===0?' · Hinten':i===count-1?' · Vorne':'';
   order.add(new Option((i+1)+' von '+count+hint,i));
  }
  order.selectedIndex=selected;
  order.disabled=count===1;
  initial=snapshot();
  preview();
 }
 list.onchange=()=>{
  if(initial!==snapshot()&&!confirm('Änderungen an diesem Textfeld verwerfen?')){
   list.selectedIndex=selected;preview();return;
  }
  load();
 };
 form.oninput=event=>{if(event.target!==list)preview();};
 function move(left,top){
  if(!Number.isFinite(width.valueAsNumber))return;
  x.value=Math.max(0,Math.min(960-width.valueAsNumber,Math.round(left)));
  y.value=Math.max(0,Math.min(540-labelHeight(Number(size.value)),Math.round(top)));
  preview();
 }
 board.onkeydown=event=>{
  const delta={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[event.key];
  if(!delta)return;
  event.preventDefault();
  const step=event.shiftKey?10:1;
  move(Number(x.value)+step*delta[0],Number(y.value)+step*delta[1]);
 };
 let drag;
 board.onpointerdown=e=>{
  if(e.button!==0||!e.isPrimary||!validLabels([{...read(),text:'A'}]))return;
  drag={id:e.pointerId,x:e.clientX,y:e.clientY,left:Number(x.value),top:Number(y.value)};
  board.setPointerCapture(e.pointerId);
 };
 board.onpointermove=e=>{
  if(drag?.id===e.pointerId)move(drag.left+(e.clientX-drag.x)*960/board.clientWidth,drag.top+(e.clientY-drag.y)*540/board.clientHeight);
 };
 board.onpointercancel=()=>{if(drag)move(drag.left,drag.top);drag=null;};
 board.onlostpointercapture=board.onpointerup=()=>{drag=null;};
 duplicate.onclick=()=>{
  if(duplicate.disabled||!form.reportValidity()||!preview())return;
  apply([...items,copyLabel(read(),items)],items.length);
 };
 remove.onclick=()=>{if(items[list.selectedIndex])apply(items.filter((_,i)=>i!==list.selectedIndex),
  Math.min(list.selectedIndex,items.length-2));};
 form.onsubmit=event=>{event.preventDefault();const next=preview();if(next)apply(next,order.selectedIndex);};
 if(initialIndex!==undefined)list.selectedIndex=initialIndex;
 load();ctx.show('Textfelder',form);
 if(initialIndex!==undefined){text.focus();text.select();}
}
