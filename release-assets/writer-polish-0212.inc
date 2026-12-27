const alpImageDetails=e("button",{type:"button",class:"alp-image-details","aria-label":"Bildbeschreibung und Beschriftung",title:"Bildbeschreibung und Beschriftung"},"Aa");
alpImageBox.append(alpImageDetails);
alpImageDetails.addEventListener("click",()=>{const image=s;if(!image?.isConnected)return;const alt=e("input",{"aria-label":"Alternativtext",value:image.alt||"",maxlength:250}),caption=e("input",{"aria-label":"Bildbeschriftung",maxlength:250});
 r.show("Bildbeschreibung und Beschriftung",e("form",{class:"writer-bands-form",onsubmit:ev=>{ev.preventDefault();image.alt=alt.value;const value=caption.value.trim();if(value){const block=image.closest("p,div,li,td,th");const line=e("p",{},value);line.style.fontStyle="italic";if(block&&block!==i&&i.contains(block)&&block.parentElement===i)block.after(line);else if(block&&block!==i&&i.contains(block))block.append(e("br"),document.createTextNode(value));else{let anchor=image;while(anchor.parentElement&&anchor.parentElement!==i&&i.contains(anchor.parentElement))anchor=anchor.parentElement;anchor.after(line)}}i.dispatchEvent(new Event("input"));r.close();alpUpdateImageBox()}},e("label",{},"Alternativtext",alt),e("label",{},"Neue Bildbeschriftung (optional)",caption),e("p",{},"Die Beschriftung wird als bearbeitbarer Text im Dokument eingefügt."),e("button",{type:"submit",class:"primary"},"Übernehmen")));
});
const alpGuideX=e("div",{class:"alp-image-guide-x",hidden:true,"aria-hidden":"true"}),alpGuideY=e("div",{class:"alp-image-guide-y",hidden:true,"aria-hidden":"true"});alpPage.append(alpGuideX,alpGuideY);
function alpSnapImage(image,d,dx,dy,free){
 const cm=96/2.54,scale=d.scale,a=alpPage.getBoundingClientRect(),b=d.b,px=b.left+dx*cm*scale,py=b.top+dy*cm*scale;
 const xTargets=[a.left,a.left+a.width/2,a.right],yTargets=[a.top,a.top+a.height/2,a.bottom];for(const other of [...i.querySelectorAll("img")].slice(0,100)){if(other===image)continue;const q=other.getBoundingClientRect();xTargets.push(q.left,q.left+q.width/2,q.right);yTargets.push(q.top,q.top+q.height/2,q.bottom)}
 function best(vals,targets){let result=null;for(const value of vals)for(const target of targets){const diff=target-value;if(Math.abs(diff)<=7&&(!result||Math.abs(diff)<Math.abs(result.diff)))result={diff,target}}return result}
 const x=free?null:best([px,px+b.width/2,px+b.width],xTargets),y=free?null:best([py,py+b.height/2,py+b.height],yTargets);
 alpGuideX.hidden=!x;alpGuideY.hidden=!y;if(x)alpGuideX.style.left=(x.target-a.left)/scale+"px";if(y)alpGuideY.style.top=(y.target-a.top)/scale+"px";
 return [dx+(x?.diff||0)/scale/cm,dy+(y?.diff||0)/scale/cm]
}
