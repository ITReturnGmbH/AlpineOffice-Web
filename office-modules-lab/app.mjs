import {exportOdf} from './odf.mjs';
import{blankSheet,readCell,csvRead,csvWrite,newSlides,slidesRead,slidesWrite}from './core.mjs';
const $=id=>document.getElementById(id);let sheet=blankSheet(),slides=newSlides(),active=0;
function msg(s){$('status').textContent=s;}
function save(name,data,type){const u=URL.createObjectURL(new Blob([data],{type})),a=document.createElement('a');a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),20000);}
function recalculate(){
 const cells=$('grid').querySelectorAll('td');
 sheet.forEach((row,r)=>row.forEach((value,c)=>{
  const result=cells[r*8+c].querySelector('small');
  try{result.textContent=value.startsWith('=')?String(readCell(sheet,r,c)):'';}
  catch(e){result.textContent='Fehler: '+e.message;}
 }));
}
function grid(){
 const root=$('grid');
 root.replaceChildren();
 const top=root.insertRow();
 top.append(document.createElement('th'));
 for(const label of 'ABCDEFGH'){
  const th=document.createElement('th');th.textContent=label;top.append(th);
 }
 sheet.forEach((row,r)=>{
  const line=root.insertRow(), heading=document.createElement('th');
  heading.textContent=r+1;line.append(heading);
  row.forEach((value,c)=>{
   const input=document.createElement('input');
   input.setAttribute('aria-label',String.fromCharCode(65+c)+(r+1));
   input.maxLength=1000;input.value=value;
   input.oninput=()=>{row[c]=input.value;recalculate();};
   input.onchange=()=>msg('Zelle gespeichert.');
   input.onkeydown=e=>{
    if(e.key!=='Enter'||e.isComposing)return;
    const target=root.rows[r+1+(e.shiftKey?-1:1)];
    target?.cells[c+1].querySelector('input')?.focus();
   };
   line.insertCell().append(input,document.createElement('small'));
  });
 });
 recalculate();
}
$('csv-input').onchange=e=>{let f=e.target.files?.[0];e.target.value='';if(!f)return;(async()=>{if(f.size>200000)throw Error('CSV zu gross');let rows=csvRead(await f.text()),next=blankSheet();if(rows.length>12||rows.some(row=>row.length>8||row.some(v=>/[\r\n]/.test(v))))
 throw Error('Maximal 12 Zeilen und 8 Spalten ohne Zellumbrüche. Tabelle bleibt unverändert.');
rows.forEach((row,r)=>row.forEach((v,c)=>next[r][c]=v));sheet=next;grid();msg('CSV geladen.');})().catch(err=>msg('Fehler: '+err.message));};
$('csv-export').onclick=()=>{try{save('AlpineCalc.csv',csvWrite(sheet),'text/csv');msg('CSV exportiert.');}catch(e){msg('Fehler: '+e.message);}};
function tab(id){for(let k of ['calc','slides'])$(k).hidden=k!==id;}$('calc-tab').onclick=()=>tab('calc');$('slides-tab').onclick=()=>tab('slides');
function draw(){let s=slides[active];$('slide-title').value=s.title;$('slide-body').value=s.body;let pv=$('preview');pv.replaceChildren();let h=document.createElement('h2'),p=document.createElement('p');h.textContent=s.title;p.textContent=s.body;pv.append(h,p);let list=$('slide-list');list.replaceChildren();slides.forEach((v,i)=>{let b=document.createElement('button');b.textContent='Folie '+(i+1);b.onclick=()=>{active=i;draw();};list.append(b);});}
for(let [id,key]of[['slide-title','title'],['slide-body','body']])$(id).oninput=()=>{slides[active][key]=$(id).value;$('preview').querySelector(key==='title'?'h2':'p').textContent=slides[active][key];};
$('slide-add').onclick=()=>{if(slides.length>=20){msg('Maximal 20 Folien.');return;}slides.push({title:'Neue Folie',body:''});active=slides.length-1;draw();};
$('slide-export').onclick=()=>{try{save('AlpineSlides.json',slidesWrite(slides),'application/json');msg('Entwurf gespeichert.');}catch(e){msg('Fehler: '+e.message);}};
$('slide-import').onchange=e=>{let f=e.target.files?.[0];e.target.value='';if(!f)return;(async()=>{if(f.size>60000)throw Error('Entwurf zu gross');let next=slidesRead(await f.text());slides=next;active=0;draw();msg('Entwurf geladen.');})().catch(err=>msg('Fehler: '+err.message));};
grid();draw();
$('duplicate').onclick=()=>{
 if(slides.length>=20)return msg('Maximal 20 Folien.');
 slides.splice(active+1,0,{...slides[active]});
 active++;draw();msg('Folie dupliziert.');
};
for(const [id,kind,name] of [['ods','spreadsheet','AlpineCalc.ods'],['odp','presentation','AlpineSlides.odp']]){
 $(id).onclick=async()=>{
  try{
   const file=await exportOdf(new JSZip(),kind,id==='ods'?sheet:slides);
   save(name,file,file.type);msg(name+' exportiert.');
  }catch(e){msg('Fehler: '+e.message);}
 };
}
