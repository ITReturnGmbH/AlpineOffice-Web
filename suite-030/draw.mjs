// Preserve the start of long pen strokes. Thin the existing samples when
// the point budget fills, leaving room for the rest of the gesture.
export function extendStroke(shape,point){
 const points=shape.points;
 if(shape.tool!=='pen'||(points.length===2&&points[0]===points[1])){points[1]=point;return;}
 if(points.length>=5000){
  let write=2;
  for(let read=3;read<points.length;read+=2)points[write++]=points[read];
  points.length=write;
 }
 points.push(point);
}

// Shapes are immutable once the pointer is released. Record only the
// changed shape and its two positions, even for long pen gestures.
export function shapeHistory(shapes,changed){
 const past=[],future=[];
 function apply({shape,from,to}){
  if(from>=0)shapes.splice(from,1);
  if(to>=0)shapes.splice(to,0,shape);
  changed(to);
 }
 function record(shape,from,to,previous){
  if(!shape||(!previous&&from===to)||from< -1||to<0||to>=shapes.length+(from===-1?1:0))return;
  future.length=0;
  const entry={shape,from,to,previous};
  past.push(entry);
  apply(entry);
 }
 return {
  add:shape=>record(shape,-1,shapes.length),
  replace:(index,item)=>record(item,index,index,shapes[index]),
  move:(from,to)=>record(shapes[from],from,to),
  undo(){
   // As before, reopened drawings can unwind their original strokes.
   const entry=past.pop()??(shapes.length?{shape:shapes.at(-1),from:-1,to:shapes.length-1}:null);
   if(!entry)return;
   future.push(entry);
   apply({shape:entry.previous??entry.shape,from:entry.to,to:entry.from});
  },
  redo(){
   const entry=future.pop();
   if(entry){past.push(entry);apply(entry);}
  }
 };
}

function captionBounds(item){
 const canvas=document.createElement('canvas').getContext('2d');
 canvas.font=item.size+'px sans-serif';
 const bounds=canvas.measureText(item.text);
 const left=Math.max(0,Math.ceil(bounds.actualBoundingBoxLeft));
 const top=Math.max(item.size,Math.ceil(bounds.actualBoundingBoxAscent));
 return {x:item.x-left,y:item.y-top,
  w:left+Math.ceil(Math.max(bounds.width,bounds.actualBoundingBoxRight)),
  h:top+Math.max(0,Math.ceil(bounds.actualBoundingBoxDescent))};
}
const moveBox=item=>item.tool==='text'?captionBounds(item):shapeBox(item);
export function moveDelta({x,y,w,h},dx,dy){
 if(![x,y,w,h,dx,dy].every(Number.isFinite)||w>900||h>600)return [0,0];
 return [Math.max(-x,Math.min(900-w-x,dx)),Math.max(-y,Math.min(600-h-y,dy))];
}
export function translatedObject(item,[dx,dy]){
 if(!dx&&!dy)return item;
 if(item.tool==='text')return {...item,x:item.x+dx,y:item.y+dy};
 return {...item,points:item.points.map(([a,b])=>[a+dx,b+dy])};
}

export function objectTools(shapes,svg,name,ctx,redraw,busy,point){
 let drag;
 const locked=()=>busy()||!!drag;
 // WebKit can leave keyboard focus on the toolbar during SVG capture.
 function cancelKey(event){
  if(event.key!=='Escape')return;
  event.preventDefault();event.stopPropagation();
  finish();
 }
 function cancelBlur(){finish();}
 function finish(event){
  if(!drag||event&&event.pointerId!==drag.id)return;
  const {node,index,item,id}=drag;
  const next=event?.type==='pointerup'?translatedObject(item,position(event)):item;
  drag=null;
  window.removeEventListener('keydown',cancelKey,true);
  window.removeEventListener('blur',cancelBlur);
  node.removeAttribute('transform');
  if(svg.hasPointerCapture(id))svg.releasePointerCapture(id);
  if(next!==item&&shapes[index]===item)history.replace(index,next);
 }
 function position(event){
  const [x,y]=point(event);
  return moveDelta(drag.box,x-drag.x,y-drag.y);
 }
 function begin(event){
  if(locked())return;
  const index=Array.prototype.indexOf.call(svg.children,event.target);
  select.selectedIndex=index+1;highlight();
  event.preventDefault();
  svg.focus({preventScroll:true});
  if(index<0)return;
  const [x,y]=point(event);
  svg.setPointerCapture(event.pointerId);
  drag={id:event.pointerId,index,item:shapes[index],node:event.target,box:moveBox(shapes[index]),x,y};
  window.addEventListener('keydown',cancelKey,true);
  window.addEventListener('blur',cancelBlur);
 }
 svg.addEventListener('pointermove',event=>{
  if(!drag||event.pointerId!==drag.id)return;
  const [dx,dy]=position(event);
  drag.node.setAttribute('transform','translate('+dx+' '+dy+')');
 });
 for(const type of ['pointerup','pointercancel','lostpointercapture'])svg.addEventListener(type,finish);
 svg.addEventListener('keydown',event=>{
  if(locked()||event.ctrlKey||event.metaKey||event.altKey||!svg.classList.contains('moving'))return;
  const delta={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[event.key];
  const index=select.selectedIndex-1,item=shapes[index];
  if(!delta||!item)return;
  event.preventDefault();
  const step=event.shiftKey?10:1;
  const next=translatedObject(item,moveDelta(moveBox(item),step*delta[0],step*delta[1]));
  if(next!==item)history.replace(index,next);
 });
 function mode(tool){
  finish();
  svg.classList.toggle('moving',tool==='move');
  if(tool==='move')svg.setAttribute('tabindex','0');
  else svg.removeAttribute('tabindex');
 }
 const select=document.createElement('select');
 select.setAttribute('aria-label','Zeichenobjekt');
 function action(label,position){
  const button=document.createElement('button');
  button.type='button';
  button.textContent=label;
  button.onclick=()=>{if(!locked())history.move(select.selectedIndex-1,position());};
  return button;
 }
 const insert=document.createElement('button'),edit=document.createElement('button');
 insert.type=edit.type='button';
 insert.textContent='Text einfügen';edit.textContent='Text bearbeiten';
 insert.onclick=()=>{
  if(locked())return;
  if(ctx.doc.data.captions?.length>=500)return ctx.notice('Höchstens 500 Beschriftungen pro Zeichnung.');
  captionDialog(ctx,null,history.add);
 };
 edit.onclick=()=>{
  const index=select.selectedIndex-1;
  const current=shapes[index];
  if(locked()||!current)return;
  const dialog=current.tool==='text'?captionDialog:shapeDialog;
  dialog(ctx,current,item=>{
   if(!locked()&&shapes[index]===current&&item!==current)history.replace(index,item);
  });
 };
 const front=action('In den Vordergrund',()=>shapes.length-1);
 const back=action('In den Hintergrund',()=>0);
 function highlight(){
  const index=select.selectedIndex-1;
  svg.querySelector('.chosen-shape')?.classList.remove('chosen-shape');
  svg.children[index]?.classList.add('chosen-shape');
  front.disabled=index<0||index===shapes.length-1;
  back.disabled=index<=0;
  edit.disabled=!shapes[index];
  edit.textContent=shapes[index]?.tool==='text'?'Text bearbeiten':'Objekt bearbeiten';
 }
 function update(index){
  select.replaceChildren(new Option('Objekt auswählen',''));
  const options=document.createDocumentFragment();
  shapes.forEach((shape,i)=>options.append(new Option((i+1)+' · '+(shape.tool==='text'?'Text '+shape.text.slice(0,20):name(shape.tool)),String(i))));
  select.append(options);
  select.selectedIndex=index+1;
  highlight();
 }
 const history=shapeHistory(shapes,index=>{
  storeObjects(ctx.doc.data,shapes);ctx.change();redraw();update(index);
 });
 select.onchange=()=>{finish();highlight();};
 update(-1);
 return {mode,begin,controls:[insert,select,edit,front,back],highlight,add:history.add,
  undo:()=>{if(!locked())history.undo();},redo:()=>{if(!locked())history.redo();}};
}

// Older readers validate every shape tool. Keep captions separate in
// storage and insert them at their visual index only while editing.
export function validCaptions(labels){
 return labels===undefined||Array.isArray(labels)&&labels.length<=500&&labels.every((label,i)=>
  label?.tool==='text'&&Number.isSafeInteger(label.index)&&label.index>=0&&
  (!i||label.index>labels[i-1].index)&&typeof label.text==='string'&&
  !!label.text.trim()&&label.text.length<=120&&!/[\x00-\x1f]/.test(label.text)&&
  typeof label.color==='string'&&/^#[a-f0-9]{6}$/i.test(label.color)&&
  Number.isInteger(label.x)&&label.x>=0&&label.x<900&&
  Number.isInteger(label.size)&&label.size>=10&&label.size<=96&&
  Number.isInteger(label.y)&&label.y>=label.size&&label.y<=600);
}
export function readObjects(data){
 const objects=[...data.shapes];
 for(const item of data.captions??[])objects.splice(item.index,0,item);
 return objects;
}
export function storeObjects(data,objects){
 const shapes=[],captions=[];
 objects.forEach((item,index)=>{
  if(item.tool==='text')captions.push({...item,index});
  else shapes.push(item);
 });
 data.shapes=shapes;
 if(captions.length)data.captions=captions;
 else delete data.captions;
}
export function captionNode(item){
 const node=document.createElementNS('http://www.w3.org/2000/svg','text');
 node.setAttribute('x',item.x);node.setAttribute('y',item.y);
 node.setAttribute('fill',item.color);
 node.setAttribute('font-family','sans-serif');node.setAttribute('font-size',item.size);
 node.setAttributeNS('http://www.w3.org/XML/1998/namespace','xml:space','preserve');
 node.textContent=item.text;
 return node;
}
function objectForm(){
 const form=document.createElement('form');
 function field(name,value,type='text',min,max){
  const label=document.createElement('label'),input=document.createElement('input');
  label.textContent=name;input.type=type;input.required=true;
  if(type==='number'){input.min=min;input.max=max;}
  input.value=value;label.append(input);form.append(label);
  return input;
 }
 return {form,field};
}
function captionDialog(ctx,prior,apply){
 const {form,field}=objectForm();
 const text=field('Beschriftung',prior?.text??'');
 text.maxLength=120;
 const x=field('X-Position',prior?.x??50,'number',0,899);
 const y=field('Grundlinie von oben',prior?.y??100,'number',10,600);
 const size=field('Schriftgröße in Pixeln',prior?.size??32,'number',10,96);
 const color=field('Textfarbe',prior?.color??'#1e4f80','color');
 const status=document.createElement('p'),save=document.createElement('button');
 status.role='alert';save.textContent='Text übernehmen';form.append(status,save);
 form.onsubmit=event=>{
  event.preventDefault();
  const item={tool:'text',x:x.valueAsNumber,y:y.valueAsNumber,size:size.valueAsNumber,text:text.value,color:color.value};
  const box=captionBounds(item);
  if(!validCaptions([{...item,index:0}])||box.x<0||box.y<0||box.x+box.w>900||box.y+box.h>600){
   status.textContent='Text und Position prüfen. Die Beschriftung muss in die Zeichenfläche passen.';return;
  }
  ctx.close();apply(item);
 };
 ctx.show(prior?'Text bearbeiten':'Text einfügen',form);
}

// Match the SVG renderer. Only the pen draws intermediate points.
export function shapeBox(shape){
 const points=shape.tool==='pen'?shape.points:[shape.points[0],shape.points.at(-1)];
 let x=Infinity,y=Infinity,right=-Infinity,bottom=-Infinity;
 for(const [a,b] of points){
  x=Math.min(x,a);y=Math.min(y,b);right=Math.max(right,a);bottom=Math.max(bottom,b);
 }
 return {x,y,w:right-x,h:bottom-y};
}

export function changeShape(shape,{x,y,w,h,color,width,dash,fill}){
 const box=shapeBox(shape);
 const hex=value=>typeof value==='string'&&/^#[a-f0-9]{6}$/i.test(value);
 if(!hex(color)||!Number.isFinite(width)||width<=0||width>24||
    !['','dashed','dotted'].includes(dash)||
    (fill!==''&&(!['rect','ellipse'].includes(shape.tool)||!hex(fill))))return;
 let points=shape.points;
 if(x!==box.x||y!==box.y||w!==box.w||h!==box.h){
  if(![x,y,w,h].every(Number.isFinite)||x<0||y<0||w<0||h<0||x+w>900||y+h>600||
     (box.w===0)!==(w===0)||(box.h===0)!==(h===0))return;
  const axis=(v,start,span,target,size)=>span===0||v===start?target:
   v===start+span?target+size:target+(v-start)*(size/span);
  points=points.map(([a,b])=>[axis(a,box.x,box.w,x,w),axis(b,box.y,box.h,y,h)]);
  if(points.some(pair=>pair.some(v=>!Number.isFinite(v)||Math.abs(v)>5000)))return;
 }
 if(points===shape.points&&color===shape.color&&width===shape.width&&
    dash===(shape.dash??'')&&fill===(shape.fill??''))return shape;
 const result={...shape,points,color,width};
 if(dash)result.dash=dash;else delete result.dash;
 if(fill)result.fill=fill;else delete result.fill;
 return result;
}

function shapeDialog(ctx,shape,apply){
 const {form,field}=objectForm(),box=shapeBox(shape);
 form.className="draw-properties";
 function number(name,value,min,max){
  const input=field(name,value,'number',min,max);
  input.step='any';
  return input;
 }
 const x=number('X-Position',box.x,0,900),y=number('Y-Position',box.y,0,600);
 const w=number('Objektbreite',box.w,0,900),h=number('Objekthöhe',box.h,0,600);
 w.disabled=!box.w;h.disabled=!box.h;
 const color=field('Konturfarbe',shape.color,'color');
 const width=number('Konturstärke',shape.width,0,24);
 const label=document.createElement('label'),dash=document.createElement('select');
 dash.setAttribute('aria-label','Konturart');
 label.textContent='Konturart';label.append(dash);form.append(label);
 for(const [key,name] of [['','Durchgezogen'],['dashed','Gestrichelt'],['dotted','Gepunktet']])
  dash.add(new Option(name,key));
 dash.value=shape.dash??'';
 let filled,fill;
 if(['rect','ellipse'].includes(shape.tool)){
  filled=field('Fläche füllen','','checkbox');filled.required=false;filled.checked=!!shape.fill;
  fill=field('Füllfarbe',shape.fill??'#dbeafe','color');fill.disabled=!filled.checked;
  filled.onchange=()=>{fill.disabled=!filled.checked;};
 }
 const status=document.createElement('p'),save=document.createElement('button');
 status.role='alert';save.textContent='Objekt übernehmen';form.append(status,save);
 form.onsubmit=event=>{
  event.preventDefault();
  const item=changeShape(shape,{x:x.valueAsNumber,y:y.valueAsNumber,w:w.valueAsNumber,h:h.valueAsNumber,
   color:color.value,width:width.valueAsNumber,dash:dash.value,fill:filled?.checked?fill.value:''});
  if(!item){
   status.textContent='Größe und Kontur prüfen. Das Objekt muss auf die Zeichenfläche von 900 × 600 passen.';return;
  }
  ctx.close();apply(item);
 };
 ctx.show('Objekt bearbeiten',form);
}

// Accept only the flat SVG vocabulary produced by AlpineDraw. Reconstruct
// plain model data. Never attach source nodes to a document or load the SVG.
export async function importDrawing(file){
 const reject=()=>{throw Error('SVG nicht unterstützt. Bitte eine einfache AlpineDraw-Zeichnung mit 900 × 600 öffnen.');};
 const ns='http://www.w3.org/2000/svg';
 let source;
 try{source=new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer());}
 catch{reject();}
 source=source.replace(/^<\?xml version="1.0"(?: encoding="utf-8")?\?>/i,'');
 if(/<(?!(?:\/?(?:svg|rect|ellipse|line|polyline|text))(?=[\s/>]))/.test(source))reject();
 // Bound the number of opening tags before allocating an XML tree.
 let openings=0;
 for(const tag of source.matchAll(/<[a-z]/g))if(++openings>2501)reject();
 const xml=new DOMParser().parseFromString(source,'application/xml');
 const root=xml.documentElement;
 function check(node,attrs){
  if(node.namespaceURI!==ns||node.prefix||Array.from(node.attributes).some(a=>!attrs.includes(a.name)))reject();
 }
 check(root,['xmlns','width','height','viewBox']);
 if(root.localName!=='svg'||root.getAttribute('width')!=='900'||root.getAttribute('height')!=='600'||
    root.getAttribute('viewBox')!=='0 0 900 600'||root.childElementCount>2500)reject();
 const number=value=>{
  if(!value||value.length>32||!/^\d+(?:\.\d+)?(?:e[+-]?\d+)?$/i.test(value))reject();
  const n=Number(value);
  if(!Number.isFinite(n)||n===0&&/[1-9]/.test(value.split(/e/i)[0]))reject();
  return n;
 };
 const color=value=>{
  if(!/^#[a-f0-9]{6}$/i.test(value))reject();
  return value;
 };
 const coordinates={rect:['x','y','width','height'],ellipse:['cx','cy','rx','ry'],
  line:['x1','y1','x2','y2'],polyline:['points']};
 const objects=[];
 let count=0;
 for(const node of root.childNodes){
  if(node.nodeType===3&&!node.data.trim())continue;
  if(node.nodeType!==1||node.childElementCount)reject();
  const tool=node.localName,get=key=>node.getAttribute(key),num=key=>number(get(key));
  if(tool==='text'){
   check(node,['x','y','fill','font-family','font-size','xml:space']);
   if(get('font-family')!=='sans-serif'||get('xml:space')!=='preserve')reject();
   objects.push({tool,x:num('x'),y:num('y'),size:num('font-size'),color:color(get('fill')),text:node.textContent});
   continue;
  }
  if(!Object.hasOwn(coordinates,tool)||node.textContent.trim())reject();
  check(node,[...coordinates[tool],'stroke','stroke-width','fill','stroke-dasharray','stroke-linecap','stroke-linejoin']);
  const width=num('stroke-width'),fill=get('fill'),pattern=get('stroke-dasharray');
  if(width<=0||width>24||get('stroke-linecap')!=='round'||get('stroke-linejoin')!=='round')reject();
  const item={tool:tool==='polyline'?'pen':tool,color:color(get('stroke')),width};
  if(fill!=='none'){
   if(tool!=='rect'&&tool!=='ellipse')reject();
   item.fill=color(fill);
  }
  if(pattern!==null){
   if(pattern===3*width+' '+2*width)item.dash='dashed';
   else if(pattern==='0 '+2*width)item.dash='dotted';
   else reject();
  }
  if(tool==='polyline'){
   const points=get('points')?.trim().split(/\s+/,5001);
   if(!points||points.length<2||points.length>5000||count+points.length>100000)reject();
   item.points=points.map(pair=>pair.split(',',3).map(number));
  }else{
   const [x,y,w,h]=coordinates[tool].map(num);
   item.points=tool==='rect'?[[x,y],[x+w,y+h]]:
    tool==='ellipse'?[[x-w,y-h],[x+w,y+h]]:[[x,y],[w,h]];
  }
  count+=item.points.length;
  if(count>100000||item.points.some(([x,y,...rest])=>rest.length||!(x>=0&&x<=900&&y>=0&&y<=600)))reject();
  objects.push(item);
 }
 const data={};
 storeObjects(data,objects);
 if(!validCaptions(data.captions))reject();
 return data;
}
