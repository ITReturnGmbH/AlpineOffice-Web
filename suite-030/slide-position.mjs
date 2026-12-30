// Edit only explicit offsets and dimensions of top-level objects, in the original OOXML units.
// Layout/master placeholders, groups, rotation and locked objects stay untouched.
const p='http://schemas.openxmlformats.org/presentationml/2006/main';
const a='http://schemas.openxmlformats.org/drawingml/2006/main';
const cm=360000;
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

export function positionPanel(manifest,slide,changed){
 const size=child(manifest.documentElement,p,'sldSz');
 const width=integer(size,'cx'),height=integer(size,'cy');
 const tree=child(child(slide.xml.documentElement,p,'cSld'),p,'spTree');
 if(!tree||!width||!height||width/height>5||height/width>5)return;
 const objects=[];
 for(const node of tree.children){
  if(node.namespaceURI!==p||!['sp','pic'].includes(node.localName))continue;
  const transform=child(child(node,p,'spPr'),a,'xfrm');
  const off=child(transform,a,'off'),ext=child(transform,a,'ext');
  if(!off||!ext||Number(transform.getAttribute('rot')))continue;
  const locked=key=>['spLocks','picLocks'].some(tag=>Array.from(node.getElementsByTagNameNS(a,tag))
   .some(lock=>['1','true'].includes(lock.getAttribute(key))));
  if(locked('noMove')||locked('noSelect'))continue;
  const x=integer(off,'x'),y=integer(off,'y'),w=integer(ext,'cx'),h=integer(ext,'cy');
  if(!w||!h||!(x+w<=width&&y+h<=height))continue;
  const name=node.getElementsByTagNameNS(p,'cNvPr')[0]?.getAttribute('name');
  const caption=(node.localName==='pic'?'Bild':'Form')+' '+(objects.length+1);
  objects.push({off,ext,w,h,x,y,resize:!locked('noResize'),caption,name:name?.slice(0,80)||caption});
 }
 if(!objects.length||objects.length>100)return;
 slide.positions??=new WeakMap();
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
 const alignment=element('select'),apply=element('button','Ausrichten');
 alignment.setAttribute('aria-label','Ausrichtung auf der Folie');
 for(const [key,title] of [['center','Folienmitte'],['left','Linker Rand'],['middleX','Horizontal zentrieren'],
   ['right','Rechter Rand'],['top','Oberer Rand'],['middleY','Vertikal zentrieren'],['bottom','Unterer Rand']])
  alignment.add(new Option(title,key));
 apply.type='button';
 apply.onclick=()=>{
  const dx=width-active.w,dy=height-active.h;
  const [x,y]={
   center:[dx/2,dy/2],left:[0,active.y],middleX:[dx/2,active.y],right:[dx,active.y],
   top:[active.x,0],middleY:[active.x,dy/2],bottom:[active.x,dy]
  }[alignment.value];
  move(active,x,y);
 };
 tools.append(alignment,apply);
 const reset=element('button','Position und Größe zurücksetzen');
 reset.onclick=()=>move(active,...slide.positions.get(active.off));
 tools.append(reset);
 let active=objects[0];
 function paint(obj,x,y){
  obj.box.style.width=100*obj.w/width+'%';obj.box.style.height=100*obj.h/height+'%';
  obj.box.style.left=100*x/width+'%';obj.box.style.top=100*y/height+'%';
 }
 function sync(){
  select.selectedIndex=objects.indexOf(active);
  for(const obj of objects)obj.box.setAttribute('aria-pressed',String(obj===active));
  inputs.forEach((input,i)=>{
   const limit=i?height-active.h:width-active.w;
   input.max=String(limit/cm);
   input.value=String(Math.min(limit/cm,Number(((i?active.y:active.x)/cm).toFixed(4))));
  });
  const [x,y,w,h]=slide.positions.get(active.off);
  scale.disabled=!active.resize;
  scale.max=String(Math.min(1000,(width-active.x)*100/w,(height-active.y)*100/h));
  scale.value=String(Number((active.w*100/w).toFixed(4)));
  reset.disabled=x===active.x&&y===active.y&&w===active.w&&h===active.h;
 }
 function move(obj,x,y,w=obj.w,h=obj.h){
  if(obj.resize&&(w!==obj.w||h!==obj.h)){
   obj.ext.setAttribute('cx',w);obj.ext.setAttribute('cy',h);
   obj.w=w;obj.h=h;changed();
  }
  const nextX=clamp(x,width-obj.w),nextY=clamp(y,height-obj.h);
  if(obj.x!==nextX||obj.y!==nextY){
   obj.off.setAttribute('x',nextX);obj.off.setAttribute('y',nextY);
   obj.x=nextX;obj.y=nextY;changed();
  }
  paint(obj,obj.x,obj.y);sync();
 }
 select.onchange=()=>{active=objects[select.selectedIndex];sync();};
 for(const obj of objects){
  if(!slide.positions.has(obj.off))slide.positions.set(obj.off,[obj.x,obj.y,obj.w,obj.h]);
  select.add(new Option(obj.caption+' · '+obj.name));
  const box=element('button',obj.caption);obj.box=box;
  box.title=obj.name;
  paint(obj,obj.x,obj.y);board.append(box);
  box.onclick=()=>{active=obj;sync();};
  box.onkeydown=e=>{
   const vector={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
   if(!vector)return;
   e.preventDefault();active=obj;
   const step=e.shiftKey?cm:cm/10;
   move(obj,obj.x+step*vector[0],obj.y+step*vector[1]);
  };
  let drag;
  function location(e){
   return [clamp(obj.x+(e.clientX-drag.x)*width/board.clientWidth,width-obj.w),
           clamp(obj.y+(e.clientY-drag.y)*height/board.clientHeight,height-obj.h)];
  }
  box.onpointerdown=e=>{
   if(e.button!==0||!e.isPrimary)return;
   active=obj;sync();drag={id:e.pointerId,x:e.clientX,y:e.clientY};box.setPointerCapture(e.pointerId);
  };
  box.onpointermove=e=>{if(drag?.id===e.pointerId)paint(obj,...location(e));};
  box.onpointerup=e=>{
   if(drag?.id!==e.pointerId)return;
   move(obj,...location(e));drag=null;
  };
  box.onlostpointercapture=box.onpointercancel=()=>{drag=null;paint(obj,obj.x,obj.y);};
 }
 sync();
 panel.append(element('h3','Objektposition'),element('p','Schematische Ansicht beweglicher Objekte. Zum Verschieben ziehen oder Pfeiltasten verwenden. Mit Umschalt in 1-cm-Schritten. Die Größe bezieht sich auf das Original und behält die Proportionen bei.'),board,tools);
 return panel;
}
