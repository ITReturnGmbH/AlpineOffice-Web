export function blankSheet(rows=12,cols=8){return Array.from({length:rows},()=>Array(cols).fill(''));}
export function readCell(sheet,row,col,visiting=new Set(),cache=new Map()){
 const s=String(sheet[row]?.[col]??'');
 if(!s.startsWith('='))return s;
 const key=row+':'+col;
 if(cache.has(key))return cache.get(key);
 if(visiting.has(key))throw Error('Zirkelbezug');
 visiting.add(key);
 const number=ref=>{
  const m=/^([A-H])([1-9]|1[0-2])$/.exec(ref.toUpperCase());if(!m)throw Error('Zelladresse ungültig');
  const r=Number(m[2])-1,c=m[1].charCodeAt(0)-65;
  const v=readCell(sheet,r,c,visiting,cache);
  cache.set(r+':'+c,v);
  const n=Number(v);if(!Number.isFinite(n))throw Error('Formel benötigt Zahlen');return n;
 };
 try{
  const sum=/^=SUM\(([A-H](?:[1-9]|1[0-2])):([A-H](?:[1-9]|1[0-2]))\)$/i.exec(s);
  if(sum){
   const a=/^([A-H])(\d+)$/.exec(sum[1].toUpperCase()),b=/^([A-H])(\d+)$/.exec(sum[2].toUpperCase());
   const x=a[1].charCodeAt(0)-65,y=b[1].charCodeAt(0)-65,p=Number(a[2])-1,q=Number(b[2])-1;
   if(p>q||x>y)throw Error('Formelbereich ungültig');
   let result=0;
   for(let r=p;r<=q;r++)for(let c=x;c<=y;c++)result+=number(String.fromCharCode(65+c)+(r+1));
   return result;
  }
  const op=/^=([A-H](?:[1-9]|1[0-2]))\s*([+\-*/])\s*([A-H](?:[1-9]|1[0-2]))$/i.exec(s);
  if(!op)throw Error('Nur SUM und Zellrechnungen unterstützt');
  const a=number(op[1]),b=number(op[3]);
  if(op[2]==='+')return a+b;
  if(op[2]==='-')return a-b;
  if(op[2]==='*')return a*b;
  if(b===0)throw Error('Division durch Null');return a/b;
 }finally{visiting.delete(key);}
}
export function csvRead(input){
 const text=String(input).replace(/^\uFEFF/,'');if(text.length>200000)throw Error('CSV zu groß');
 const out=[];let row=[],field='',q=false;
 for(let i=0;i<text.length;i++){
  const c=text[i];
  if(c==='"'&&q&&text[i+1]==='"'){field+='"';i++;}
  else if(c==='"'&&q)q=false;
  else if(c==='"'&&!field)q=true;
  else if(c===','&&!q){row.push(field);field='';}
  else if((c==='\n'||c==='\r')&&!q){row.push(field);out.push(row);row=[];field='';if(c==='\r'&&text[i+1]==='\n')i++;}
  else field+=c;
 }
 if(q)throw Error('CSV-Anführungszeichen ungültig');
 if(row.length||field)out.push([...row,field]);
 if(out.length>100||out.some(r=>r.length>26||r.some(c=>c.length>1000)))throw Error('CSV-Limit überschritten');
 return out;
}
export function csvWrite(rows){return rows.map(row=>row.map(raw=>{
 const s=String(raw);if(s.length>1000)throw Error('Zelltext zu lang');
 return /[",\r\n]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s;
}).join(',')).join('\r\n')+'\r\n';}
export function newSlides(){return [{title:'AlpineOffice',body:'Neue Präsentation'}];}
export function validateSlides(slides){
 if(!Array.isArray(slides)||slides.length<1||slides.length>20)throw Error('1 bis 20 Folien erforderlich');
 return slides.map(item=>{
  if(!item||typeof item.title!=='string'||typeof item.body!=='string'||item.title.length>120||item.body.length>1500)throw Error('Ungültiger Folieninhalt');
  return {title:item.title,body:item.body};
 });
}
export function slidesWrite(slides){return JSON.stringify({format:'alpineoffice-slides-draft',version:1,slides:validateSlides(slides)},null,2);}
export function slidesRead(text){
 if(String(text).length>60000)throw Error('Entwurf zu groß');
 const draft=JSON.parse(text);
 if(draft?.format!=='alpineoffice-slides-draft'||draft?.version!==1)throw Error('Kein AlpineOffice-Entwurf');
 return validateSlides(draft.slides);
}
