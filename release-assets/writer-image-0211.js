const alpImageBox=e("div",{class:"alp-image-selection",hidden:true,"aria-label":"Bildauswahl"});
const alpImageHandles=["nw","n","ne","w","e","sw","s","se"].map(dir=>e("button",{type:"button",class:"alp-image-handle alp-handle-"+dir,"aria-label":"Bildgröße ändern "+dir,title:"Bildgröße ändern"}));
const alpImageDrag=e("button",{type:"button",class:"alp-image-move","aria-label":"Bildposition ändern",title:"Bild verschieben"},"↕");
const alpImageUndo=e("button",{type:"button",class:"alp-image-undo","aria-label":"Letzte Bildänderung rückgängig",title:"Bildänderung rückgängig"},"↶");
const alpImageHistory=[];let alpImageActive=null;
alpImageBox.append(...alpImageHandles,alpImageDrag,alpImageUndo);alpPage.append(alpImageBox);
function alpUpdateImageBox(){
 if(!s?.isConnected||!i.contains(s)){alpImageBox.hidden=true;return}
 const a=alpPage.getBoundingClientRect(),b=s.getBoundingClientRect(),scale=a.width/alpPage.offsetWidth||1;if(!b.width||!b.height){alpImageBox.hidden=true;return}
 alpImageBox.hidden=false;alpImageBox.style.left=(b.left-a.left)/scale+"px";alpImageBox.style.top=(b.top-a.top)/scale+"px";alpImageBox.style.width=b.width/scale+"px";alpImageBox.style.height=b.height/scale+"px";
 alpImageUndo.disabled=!alpImageHistory.some(h=>h.image===s);
}
function alpImageSnapshot(image){return {image,style:image.getAttribute("style"),wrap:image.getAttribute("data-alp-wrap")}}
function alpImageRestore(h){if(h.style==null)h.image.removeAttribute("style");else h.image.setAttribute("style",h.style);if(h.wrap==null)h.image.removeAttribute("data-alp-wrap");else h.image.setAttribute("data-alp-wrap",h.wrap)}
function alpImageCommit(before){if(before.image.getAttribute("style")===before.style&&before.image.getAttribute("data-alp-wrap")===before.wrap)return;alpImageHistory.push(before);if(alpImageHistory.length>20)alpImageHistory.shift();i.dispatchEvent(new Event("input"));alpUpdateImageBox()}
alpImageUndo.addEventListener("click",()=>{const index=alpImageHistory.findLastIndex(h=>h.image===s);if(index>=0){alpImageRestore(alpImageHistory.splice(index,1)[0]);i.dispatchEvent(new Event("input"));alpUpdateImageBox()}});
function alpImagePointer(handle,dir,direct=false){
 const cm=96/2.54,clamp=x=>Math.max(.1,Math.min(25,x)),offset=x=>Math.max(-30,Math.min(30,x)),round=x=>Math.round(x*1000)/1000,css=x=>round(x)+"cm";
 const move=dir==="move";
 function promote(image,b,scale){
  if(["front","behind"].includes(image.dataset.alpWrap))return;
  // Preserve the visible starting position when changing inline/float into free placement.
  const w=b.width/scale/cm,h=b.height/scale/cm;image.style.width=css(clamp(w));image.style.height=css(clamp(h));alpImageWrap(image,"front");
  image.style.left="0cm";image.style.top="0cm";const origin=image.getBoundingClientRect();image.style.left=css(offset((b.left-origin.left)/scale/cm));image.style.top=css(offset((b.top-origin.top)/scale/cm));
 }
 handle.addEventListener("pointerdown",ev=>{
  if(ev.button!==0||alpImageActive)return;const image=direct?ev.target.closest("img"):s;if(!image?.isConnected||!i.contains(image))return;
  s=image;alpUpdateImageBox();ev.preventDefault();ev.stopPropagation();
  const a=alpPage.getBoundingClientRect(),b=image.getBoundingClientRect(),scale=a.width/alpPage.offsetWidth||1;
  alpImageActive={handle,id:ev.pointerId,image,scale,b,x:ev.clientX,y:ev.clientY,w:b.width/scale/cm,h:b.height/scale/cm,left:parseFloat(image.style.left)||0,top:parseFloat(image.style.top)||0,before:alpImageSnapshot(image),started:false};
  (direct?image:handle).setPointerCapture(ev.pointerId);
 });
 handle.addEventListener("pointermove",ev=>{
  const d=alpImageActive;if(!d||d.handle!==handle||d.id!==ev.pointerId)return;const {image,scale,x,y,w,h,b}=d,dx=(ev.clientX-x)/scale/cm,dy=(ev.clientY-y)/scale/cm;
  if(!d.started){if(Math.hypot(ev.clientX-x,ev.clientY-y)<3)return;d.started=true;if(move){promote(image,b,scale);d.left=parseFloat(image.style.left)||0;d.top=parseFloat(image.style.top)||0}}
  if(move){image.style.left=css(offset(d.left+dx));image.style.top=css(offset(d.top+dy))}
  else{const xdir=dir.includes("w")?-1:dir.includes("e")?1:0,ydir=dir.includes("n")?-1:dir.includes("s")?1:0,fx=xdir*dx/w,fy=ydir*dy/h,factor=Math.max(.1/w,.1/h,Math.min(25/w,25/h,1+(Math.abs(fx)>=Math.abs(fy)?fx:fy)));image.style.width=css(clamp(w*factor));image.style.height=css(clamp(h*factor));if(["front","behind"].includes(image.dataset.alpWrap)){if(xdir<0)image.style.left=css(offset(d.left+w-w*factor));if(ydir<0)image.style.top=css(offset(d.top+h-h*factor))}}
  alpUpdateImageBox();
 });
 function finish(ev,cancel){const d=alpImageActive;if(!d||d.handle!==handle||d.id!==ev.pointerId)return;alpImageActive=null;if(cancel)alpImageRestore(d.before);else if(d.started)alpImageCommit(d.before);alpUpdateImageBox()}
 handle.addEventListener("pointerup",ev=>finish(ev,false));handle.addEventListener("pointercancel",ev=>finish(ev,true));handle.addEventListener("lostpointercapture",ev=>finish(ev,true));
 if(!direct)handle.addEventListener("keydown",ev=>{if(!s?.isConnected||!["ArrowLeft","ArrowRight","ArrowUp","ArrowDown"].includes(ev.key))return;ev.preventDefault();const before=alpImageSnapshot(s),delta=["ArrowRight","ArrowDown"].includes(ev.key)?.2:-.2;if(move){const b=s.getBoundingClientRect(),a=alpPage.getBoundingClientRect();promote(s,b,a.width/alpPage.offsetWidth||1);const key=["ArrowLeft","ArrowRight"].includes(ev.key)?"left":"top";s.style[key]=css(offset((parseFloat(s.style[key])||0)+delta))}else{const w=s.offsetWidth/cm,h=s.offsetHeight/cm,f=Math.max(.1/w,.1/h,Math.min(25/w,25/h,1+delta/w));s.style.width=css(w*f);s.style.height=css(h*f)}alpImageCommit(before)})
}
for(let j=0;j<alpImageHandles.length;j++)alpImagePointer(alpImageHandles[j],["nw","n","ne","w","e","sw","s","se"][j]);alpImagePointer(alpImageDrag,"move");alpImagePointer(i,"move",true);
i.addEventListener("dragstart",ev=>{if(ev.target.closest("img"))ev.preventDefault()});
