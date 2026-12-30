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
 function record(shape,from,to){
  if(!shape||from===to||from< -1||to<0||to>=shapes.length+(from===-1?1:0))return;
  future.length=0;
  const entry={shape,from,to};
  past.push(entry);
  apply(entry);
 }
 return {
  add:shape=>record(shape,-1,shapes.length),
  move:(from,to)=>record(shapes[from],from,to),
  undo(){
   // As before, reopened drawings can unwind their original strokes.
   const entry=past.pop()??(shapes.length?{shape:shapes.at(-1),from:-1,to:shapes.length-1}:null);
   if(!entry)return;
   future.push(entry);
   apply({shape:entry.shape,from:entry.to,to:entry.from});
  },
  redo(){
   const entry=future.pop();
   if(entry){past.push(entry);apply(entry);}
  }
 };
}

export function objectTools(shapes,svg,name,change,redraw,busy){
 const select=document.createElement('select');
 select.setAttribute('aria-label','Zeichenobjekt');
 function action(label,position){
  const button=document.createElement('button');
  button.type='button';
  button.textContent=label;
  button.onclick=()=>{if(!busy())history.move(select.selectedIndex-1,position());};
  return button;
 }
 const front=action('In den Vordergrund',()=>shapes.length-1);
 const back=action('In den Hintergrund',()=>0);
 function highlight(){
  const index=select.selectedIndex-1;
  svg.querySelector('.chosen-shape')?.classList.remove('chosen-shape');
  svg.children[index]?.classList.add('chosen-shape');
  front.disabled=index<0||index===shapes.length-1;
  back.disabled=index<=0;
 }
 function update(index){
  select.replaceChildren(new Option('Objekt auswählen',''));
  const options=document.createDocumentFragment();
  shapes.forEach((shape,i)=>options.append(new Option((i+1)+' · '+name(shape.tool),String(i))));
  select.append(options);
  select.selectedIndex=index+1;
  highlight();
 }
 const history=shapeHistory(shapes,index=>{
  change();redraw();update(index);
 });
 select.onchange=highlight;
 update(-1);
 return {controls:[select,front,back],highlight,add:history.add,
  undo:()=>{if(!busy())history.undo();},redo:()=>{if(!busy())history.redo();}};
}
