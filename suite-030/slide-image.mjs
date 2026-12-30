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

export function validPicture(pic){
 if(pic===undefined)return true;
 if(!pic||!['left','right',undefined].includes(pic.side)||![50,75,100,undefined].includes(pic.percent)||
    typeof pic.alt!=='string'||pic.alt.length>250||typeof pic.data!=='string'||
    pic.data.length>maxEncoded||!pic.data.startsWith(prefix))return false;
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
 const scale=Math.min(368/pic.width,334/pic.height)*(pic.percent??100)/100;
 const width=pic.width*scale,height=pic.height*scale;
 return {x:(pic.side==='left'?244:716)-width/2,y:330-height/2,width,height};
}
function pictureNode(pic){
 pictureBox(pic);
 const image=document.createElement('img');
 image.alt=pic.alt;image.src=pic.data;image.className='slide-image';
 if(pic.side==='left')image.classList.add('image-left');
 image.style.width=(pic.percent??100)+'%';
 return image;
}
export function updatePicture(element,page){
 element.querySelector('.slide-image')?.remove();
 element.classList.toggle('has-picture',!!page.picture);
 if(page.picture)element.append(pictureNode(page.picture));
 return element;
}
export function pictureMarkup(page){
 return page.picture?pictureNode(page.picture).outerHTML:'';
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
  save.disabled=remove.disabled=true;
  const fileToUse=file.files[0];
  try{
   const next=fileToUse?await normalize(fileToUse,alt.value.trim()):{...page.picture,alt:alt.value.trim()};
   next.side=side.value;next.percent=Number(size.value);
   if(!validPicture(next))throw Error('Ungültige Bildposition oder Größe.');
   if(form.isConnected&&form.closest('dialog')?.open)apply(next);
  }catch(error){info.textContent=error.message||message;}
  finally{save.disabled=remove.disabled=false;}
 };
 ctx.show(note?'Notizbild':'Folienbild',form);
}

export function noteImageMarkup(page){
 if(!page.picture)return '';
 if(!validPicture(page.picture))throw Error('Ungültiges Notizbild.');
 // Encode punctuation as entities so labels cannot terminate the image
 // syntax or add HTML, links or new Markdown blocks.
 const alt=page.picture.alt.replace(/[\x00-\x1f!-\/:-@\[-`{-~]/g,c=>'&#'+c.charCodeAt(0)+';');
 return '\n\n!['+alt+']('+page.picture.data+')';
}
