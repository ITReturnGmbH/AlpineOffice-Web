/* Local PDF tools, intentionally conservative around signatures, rotations and active content. */
export function inspectPdf(doc,lib){
 const keys=new Map(),urls=new Set(),visited=new Set(),names=['JavaScript','JS','OpenAction','AA','Launch','EmbeddedFiles','EmbeddedFile','RichMedia','XFA','OCProperties','AcroForm','StructTreeRoot','ActualText','Alt','Metadata','URI','GoToR','SubmitForm','ImportData'];
 const wanted=new Set(names);let scanned=0,limited=false;
 function hit(k){if(wanted.has(k))keys.set(k,(keys.get(k)||0)+1)}
 function walk(o,depth=0){
  if(!o||visited.has(o))return;if(depth>50||scanned>=100000){limited=true;return}visited.add(o);scanned++;
  if(o instanceof lib.PDFRef){walk(doc.context.lookup(o),depth+1);return}
  if(o instanceof lib.PDFArray){for(let j=0;j<o.size();j++)walk(o.get(j),depth+1);return}
  if(o instanceof lib.PDFStream){walk(o.dict,depth+1);return}
  if(!(o instanceof lib.PDFDict))return;
  for(const [name,value] of o.entries()){
   const k=name.decodeText();hit(k);
   const v=doc.context.lookup(value);
   if(k==='S'||k==='Type'||k==='Subtype'){if(v instanceof lib.PDFName)hit(v.decodeText())}
   if(k==='URI'&&(v instanceof lib.PDFString||v instanceof lib.PDFHexString)&&urls.size<100)urls.add(v.decodeText().slice(0,1000));
   walk(value,depth+1)
  }
 }
 for(const [,o] of doc.context.enumerateIndirectObjects())walk(o);
 const marked=doc.catalog.lookupMaybe(lib.PDFName.of('MarkInfo'),lib.PDFDict)?.lookup(lib.PDFName.of('Marked'))===lib.PDFBool.True;
 const lang=doc.catalog.lookup(lib.PDFName.of('Lang'));
 return {counts:Object.fromEntries(keys),urls:[...urls],scanned,limited,marked,language:lang?.decodeText?.()||'',title:doc.getTitle()||'',pages:doc.getPageCount()}
}
export async function makePrintCopy(source,lib,ids,{layout='2',width=842,height=595,margin=18,gap=10}={}){
 if(!['1','2','4','booklet'].includes(layout)||![width,height,margin,gap].every(Number.isFinite)||width<100||height<100||width>2500||height>2500||margin<0||gap<0||!ids.length||ids.length>500||ids.some(i=>!Number.isInteger(i)||i<0||i>=source.getPageCount()))throw Error('Ungültiges Drucklayout.');
 const out=await lib.PDFDocument.create(),order=[...ids];
 if(layout==='booklet'){while(order.length%4)order.push(null);const arranged=[];for(let i=0;i<order.length/2;i+=2)arranged.push(order[order.length-1-i],order[i],order[i+1],order[order.length-2-i]);order.splice(0,order.length,...arranged)}
 const cols=layout==='1'?1:2,rows=layout==='4'?2:1,per=cols*rows,cw=(width-2*margin-(cols-1)*gap)/cols,ch=(height-2*margin-(rows-1)*gap)/rows;
 if(cw<20||ch<20)throw Error('Ränder zu groß.');
 for(let off=0;off<order.length;off+=per){
  const sheet=out.addPage([width,height]);for(let k=0;k<per;k++){const id=order[off+k];if(id==null)continue;const p=source.getPage(id),box=p.getCropBox(),rotation=((p.getRotation().angle%360)+360)%360;if(rotation)throw Error('Gedrehte Seiten bitte zuerst normalisieren.');if(!p.node.Contents())continue;const embedded=await out.embedPage(p,{left:box.x,bottom:box.y,right:box.x+box.width,top:box.y+box.height}),f=Math.min(cw/box.width,ch/box.height),w=box.width*f,h=box.height*f;
   sheet.drawPage(embedded,{x:margin+(k%cols)*(cw+gap)+(cw-w)/2,y:height-margin-Math.floor(k/cols)*(ch+gap)-ch+(ch-h)/2,width:w,height:h});
  }
 }
 return out
}
export function normalizeRecipe(recipe){
 if(!recipe||typeof recipe!=='object')throw Error('Ungültiges Rezept.');
 const rotation=Number(recipe.rotation||0),prefix=String(recipe.prefix||'').trim(),start=Number(recipe.start||1);
 if(![0,90,180,270].includes(rotation)||prefix.length>40||!Number.isSafeInteger(start)||start<1||start>99999999||(!rotation&&!prefix))throw Error('Ungültige Automatisierung.');return {rotation,prefix,start}
}
export async function applyRecipe(doc,lib,recipe){
 const r=normalizeRecipe(recipe);if(doc.getForm().getFields().some(f=>f instanceof lib.PDFSignature))throw Error('Signierte Dateien bleiben unverändert.');
 const font=r.prefix?await doc.embedFont(lib.StandardFonts.Helvetica):null;
 if(r.prefix)font.encodeText(r.prefix);
 for(const [index,p] of doc.getPages().entries()){
  if(r.rotation)p.setRotation(lib.degrees((p.getRotation().angle+r.rotation)%360));
  if(font){const box=p.getCropBox(),a=((p.getRotation().angle%360)+360)%360,t=r.prefix+String(r.start+index).padStart(6,'0'),w=font.widthOfTextAtSize(t,10);if(w>box.width-24||box.height<30)throw Error('Seite zu klein für Nummerierung.');const x=a===90?box.width-16:a===180?box.width-12:12,y=a===180?box.height-16:a===270?box.height-12:16;p.drawText(t,{x:box.x+x,y:box.y+y,font,size:10,rotate:lib.degrees(a),color:lib.rgb(.1,.1,.1)})}
 }
 return r
}
