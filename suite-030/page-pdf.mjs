import {labelHeight,labelInset,labelOffset,labelFace} from './slide-labels.js';
import {tableRows} from './slide-table.js';
import {pictureBox,shapeBox} from './slide-image.js';
import {slideInk} from './slide-color.js';
import {PDFDocument,rgb} from './es-CxuTjUz9.js';
import {download} from './presentation.js';

async function savePdf(title,pdf){
 pdf.setTitle(title);pdf.setCreator('AlpineOffice Web');
 download(title+'.pdf',new Blob([await pdf.save()],{type:'application/pdf'}));
}

export async function drawingPdf(title,png){
 const pdf=await PDFDocument.create();
 const image=await pdf.embedPng(await png.arrayBuffer());
 pdf.addPage([900,600]).drawImage(image,{x:0,y:0,width:900,height:600});
 await savePdf(title,pdf);
}

// Keep the full text selectable. Measure before painting and refuse a partial
// download if the text cannot fit even at the minimum readable font size.
function textBlock(page,font,text,top,height,preferred,ink,width=840,x=60){
 if(!text)return;
 if(text.length>10000)throw Error('Zu viel Text für eine Folie.');
 const paragraphs=text.replace(/\r\n?/g,'\n').replaceAll('\t','    ').split('\n');
 if(paragraphs.length>36)throw Error('Zu viel Text für eine Folie.');
 for(let size=preferred;size>=12;size-=2){
  const lines=[];
  for(const paragraph of paragraphs){
   let line='';
   for(const word of paragraph.split(/( +)/)){
    if(!word)continue;
    if(font.widthOfTextAtSize(line+word,size)>width){
     if(line.trim())lines.push(line.trimEnd());
     line=word.trimStart();
    }else line+=word;
   }
   lines.push(line.trimEnd());
  }
  if(lines.length*size*1.25>height||lines.some(l=>font.widthOfTextAtSize(l,size)>width))continue;
  lines.forEach((line,i)=>{
   if(line)page.drawText(line,{font,size,x,y:540-top-size-i*size*1.25,color:ink});
  });
  return;
 }
 throw Error('Text passt nicht auf die Folie. Bitte kürzen oder auf mehrere Folien verteilen.');
}

export async function slidesPdf(title,slides){
 const pdf=await PDFDocument.create();
 const {default:fontkit}=await import('./pdf-tools/fontkit-0200.js');
 pdf.registerFontkit(fontkit);
 const fonts=new Map();
 async function loadFont(file){
  if(!fonts.has(file)){
   const response=await fetch(new URL(file,import.meta.url));
   if(!response.ok)throw Error('PDF-Schrift fehlt.');
   const font=await pdf.embedFont(await response.arrayBuffer(),{subset:true});
   fonts.set(file,{font,supported:new Set(font.getCharacterSet())});
  }
  return fonts.get(file);
 }
 function checkText(text,supported){
  for(const char of text)if(!/[\r\n\t]/.test(char)&&!supported.has(char.codePointAt(0)))
   throw Error('Zeichen „'+char+'“ fehlt in der PDF-Schrift.');
 }
 const regular=await loadFont('./pdf-tools/DejaVuSans.ttf');
 const {font}=regular;
 for(const [index,slide] of slides.entries()){
  try{
   if(slide.title.length+slide.text.length>20000)throw Error('Zu viel Text für eine Folie.');
   checkText(slide.title+slide.text,regular.supported);
   const ink=slideInk(slide.color)==='#000000'?rgb(0,0,0):rgb(1,1,1);
   const color=rgb(...slide.color.slice(1).match(/../g).map(pair=>parseInt(pair,16)/255));
   const page=pdf.addPage([960,540]);
   page.drawRectangle({x:0,y:0,width:960,height:540,color});
   textBlock(page,font,slide.title,34,112,38,ink);
   if(slide.table){
    const rows=tableRows(slide.text),width=840/rows[0].length;
    rows.forEach((row,i)=>row.forEach((value,j)=>{
     const x=60+j*width,top=160+i*56;
     page.drawRectangle({x,y:540-top-56,width,height:56,borderColor:ink,borderWidth:1});
     textBlock(page,font,value,top+6,44,i?16:18,ink,width-12,x+6);
    }));
   }else textBlock(page,font,slide.text,160,346,22,ink,slide.picture||slide.shape?440:840,(slide.picture??slide.shape)?.side==='left'?460:60);
   if(slide.shape){
    const {x,y,width,height}=shapeBox(slide);
    const color=rgb(...slide.shape.color.match(/../g).map(pair=>parseInt(pair,16)/255));
    if(slide.shape.kind==='ellipse')page.drawEllipse({x:x+width/2,y:540-y-height/2,xScale:width/2,yScale:height/2,color});
    else if(slide.shape.kind==='triangle')page.drawSvgPath('M '+width/2+' 0 L '+width+' '+height+' L 0 '+height+' Z',{x,y:540-y,color});
    else page.drawRectangle({x,y:540-y-height,width,height,color});
   }
   if(slide.picture){
    const {x,y,width,height}=pictureBox(slide.picture);
    const image=await pdf.embedPng(slide.picture.data);
    page.drawImage(image,{x,y:540-y-height,width,height});
   }
   for(const {text,x,y,width,size,color,align,underline,face} of slide.labels??[]){
    const {file}=labelFace(face);
    const {font,supported}=file?await loadFont('./pdfjs/standard_fonts/'+file):regular;
    checkText(text,supported);
    const advance=font.widthOfTextAtSize(text,size),height=labelHeight(size);
    if(advance>width-(align&&align!=='center'?2*labelInset:8))throw Error('Textfeld zu schmal. Bitte das Feld verbreitern oder den Text kürzen.');
    page.drawRectangle({x,y:540-y-height,width,height,color:rgb(...color.match(/../g).map(pair=>parseInt(pair,16)/255))});
    const left=x+labelOffset(width,advance,align),baseline=540-y-size*1.35;
    page.drawText(text,{font,size,x:left,y:baseline,color:rgb(1,1,1)});
    if(underline)page.drawRectangle({x:left,y:baseline-size*.15,width:advance,height:size*.06,color:rgb(1,1,1)});
   }
  }catch(error){throw Error('Folie '+(index+1)+' – '+error.message);}
 }
 await savePdf(title,pdf);
}
