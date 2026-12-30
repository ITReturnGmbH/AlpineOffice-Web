// CSV/TSV carry no formula or cell-type metadata. Only simple, short decimal
// literals are inferred as numbers. Preserve identifiers and formulas as text.
function delimiter(text){
 // An unquoted header may contain the other dialect's separator.
 // Prefer the separator that gives a consistent width across records.
 const rows=[];
 let quoted=false,commas=0,semis=0;
 function record(){
  if(commas||semis)rows.push([commas,semis]);
  commas=semis=0;
 }
 for(let i=0;i<text.length;i++){
  const c=text[i];
  if(c==='"'){
   if(quoted&&text[i+1]==='"'){i++;continue;}
   // A separator touching the outside of a quoted field is decisive.
   // The strict parser below still rejects inconsistent quoting.
   const outside=text[quoted?i+1:i-1];
   if(outside===','||outside===';')return outside;
   quoted=!quoted;
  }else if(!quoted){
   if(c===';')semis++;
   if(c===',')commas++;
   if(c==='\n'||c==='\r')record();
   if(rows.length>=200)break;
  }
 }
 record();
 if(!rows.length)return ',';
 const stable=i=>rows[0][i]>0&&rows.every(row=>row[i]===rows[0][i]);
 if(stable(1))return ';';
 if(stable(0))return ',';
 return rows[0][1]?';':',';
}

export async function readDelimited(file){
 if(file.size>25*1024*1024)throw Error('CSV- oder TSV-Datei zu groß.');
 const bytes=await file.arrayBuffer();
 let text;
 try{text=new TextDecoder('utf-8',{fatal:true}).decode(bytes);}
 catch{throw Error('Bitte die Tabelle mit UTF-8-Kodierung speichern.');}
 if(/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(text))throw Error('Unzulässiges Steuerzeichen in der Tabelle.');
 const sep=/\.tsv$/i.test(file.name)?'\t':delimiter(text);
 const cells={},textCells={};
 let row=1,col=0,value='',quoted=false,closed=false;
 function field(){
  if(row>200||col>=26)throw Error('Die Tabelle überschreitet das Limit von 200 Zeilen oder 26 Spalten.');
  const key=String.fromCharCode(65+col)+row;
  if(value){
   cells[key]=value;
   if(!/^-?(?:0|[1-9]\d*)(?:[.,]\d{1,12})?$/.test(value)||value.replace(/\D/g,'').length>15)
    textCells[key]=true;
  }
  col++;value='';closed=false;
 }
 for(let i=0;i<text.length;i++){
  const c=text[i];
  if(quoted){
   if(c!=='"')value+=c;
   else if(text[i+1]==='"'){value+='"';i++;}
   else{quoted=false;closed=true;}
  }else if(c===sep)field();
  else if(c==='\n'||c==='\r'){
   field();row++;col=0;
   if(c==='\r'&&text[i+1]==='\n')i++;
  }else if(closed||c==='"'&&value)throw Error('Ungültige Anführungszeichen in Zeile '+row+'.');
  else if(c==='"')quoted=true;
  else value+=c;
  if(value.length>32767)throw Error('Eine Zelle überschreitet 32767 Zeichen.');
 }
 if(quoted)throw Error('Nicht geschlossenes Anführungszeichen in Zeile '+row+'.');
 if(col||value||closed)field();
 return {sheets:[{name:'Import',cells,textCells}]};
}
