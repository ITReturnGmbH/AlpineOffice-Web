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
 const sep=/\.tsv$/i.test(file.name)?'\t':delimiter(text);
 const {cells,textCells}=parseFields(text,sep);
 return {sheets:[{name:'Import',cells,textCells}]};
}

function parseFields(text,sep){
 const widths=[];
 if(/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(text))throw Error('Unzulässiges Steuerzeichen in der Tabelle.');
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
   field();widths.push(col);row++;col=0;
   if(c==='\r'&&text[i+1]==='\n')i++;
  }else if(closed||c==='"'&&value)throw Error('Ungültige Anführungszeichen in Zeile '+row+'.');
  else if(c==='"')quoted=true;
  else value+=c;
  if(value.length>32767)throw Error('Eine Zelle überschreitet 32767 Zeichen.');
 }
 if(quoted)throw Error('Nicht geschlossenes Anführungszeichen in Zeile '+row+'.');
 if(col||value||closed){field();widths.push(col);}
 return {cells,textCells,widths};
}

// Validate the entire rectangle before touching the workbook. Empty fields
// clear previous values, but number formatting belongs to the destination.
export function pastePlan(text,address){
 if(text.length>25*1024*1024)throw Error('Die Zwischenablage ist zu groß.');
 const {cells,textCells,widths}=parseFields(text,'\t');
 const width=widths[0];
 if(!width||widths.some(n=>n!==width))throw Error('Alle Zeilen müssen gleich viele Spalten enthalten.');
 const left=address.charCodeAt(0),top=Number(address.slice(1));
 if(!/^[A-Z][1-9]\d{0,2}$/.test(address)||left+width>91||top+widths.length>201)
  throw Error('Der eingefügte Bereich reicht über Z200 hinaus.');
 const edits=[];
 for(let y=0;y<widths.length;y++)for(let x=0;x<width;x++){
  const source=String.fromCharCode(65+x)+(y+1);
  edits.push({key:String.fromCharCode(left+x)+(top+y),value:cells[source],literal:textCells[source]});
 }
 return edits;
}

export function pasteCells(sheet,edits){
 for(const {key,value,literal} of edits){
  if(value===undefined)delete sheet.cells[key];
  else sheet.cells[key]=value;
  if(literal)(sheet.textCells??={})[key]=true;
  else if(sheet.textCells)delete sheet.textCells[key];
 }
}

export function rectangle(input){
 const ends=input.trim().toUpperCase().split(':');
 if(ends.length>2||ends.some(s=>!/^([A-Z])([1-9]\d?|1\d\d|200)$/.test(s)))
  throw Error('Bitte eine Zelle oder einen Bereich zwischen A1 und Z200 eingeben.');
 const x=ends.map(s=>s.charCodeAt(0)),y=ends.map(s=>Number(s.slice(1)));
 const left=Math.min(...x),top=Math.min(...y),right=Math.max(...x),bottom=Math.max(...y);
 const start=String.fromCharCode(left)+top,end=String.fromCharCode(right)+bottom;
 return {left,top,width:right-left+1,height:bottom-top+1,start,end};
}

export function valueBlock(range,read){
 const {left,top,width,height}=rectangle(range);
 const entries=[];
 let size=0;
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){
  const raw=read(String.fromCharCode(left+x)+(top+y));
  const literal=typeof raw==='string'&&raw!=='';
  const value=typeof raw==='boolean'?(raw?'=WAHR()':'=FALSCH()'):raw===''?undefined:String(raw);
  if(value?.length>32767||(size+=value?.length??0)>4000000)throw Error('Zu viele Daten zum Kopieren.');
  entries.push({value,literal});
 }
 return {width,height,entries};
}

export function placeBlock(block,address){
 const {left,top}=rectangle(address);
 if(left+block.width>91||top+block.height>201)throw Error('Der eingefügte Bereich reicht über Z200 hinaus.');
 return block.entries.map((entry,i)=>({...entry,
  key:String.fromCharCode(left+i%block.width)+(top+Math.floor(i/block.width))}));
}

// For external spreadsheets, keep formula-like literals inert as in CSV.
export function clipboardText(block){
 const rows=[];
 for(let i=0;i<block.entries.length;i+=block.width){
  rows.push(block.entries.slice(i,i+block.width).map(({value='',literal})=>{
   if(literal&&/^\s*[=+@-]/.test(value))value="'"+value;
   if(!literal&&value.startsWith('='))value=value==='=WAHR()'?'WAHR':'FALSCH';
   return /["\t\r\n]/.test(value)?'"'+value.replaceAll('"','""')+'"':value;
  }).join('\t'));
 }
 return rows.join('\r\n');
}

// A value-only export must not reinterpret a calculated string as a formula.
export function tableValues(range,read){
 const {left,top,width,height}=rectangle(range);
 if(height<2)throw Error('Bitte eine Kopfzeile und mindestens eine Datenzeile markieren.');
 const names=new Set();
 let size=0;
 return Array.from({length:height},(_,y)=>Array.from({length:width},(_,x)=>{
  const key=String.fromCharCode(left+x)+(top+y);
  const value=read(key);
  if(!['string','number','boolean'].includes(typeof value)||
    typeof value==='number'&&!Number.isFinite(value)||
    typeof value==='string'&&(value.length>32767||/[\x00-\x08\x0b-\x1f]|_x[\da-f]{4}_/i.test(value)))
   throw Error('Bitte den Wert in '+key+' prüfen.');
  if((size+=String(value).length)>4000000)throw Error('Zu viele Daten in der Auswahl.');
  if(!y){
   const name=String(value).normalize('NFC').toUpperCase();
   if(typeof value!=='string'||!name||value.trim()!==value||value.length>255||
      /[\t\n]/.test(value)||names.has(name))
    throw Error('Die erste Zeile benötigt eindeutige Textüberschriften ohne äußere Leerzeichen.');
   names.add(name);
  }
  return value;
 }));
}

// Walk non-overlapping hits in the same order as split(). A partial hit
// anywhere cancels the preview, including edits planned on previous sheets.
let characterSegments;
function checkCharacters(raw,find,key){
 if(!/[^\x00-\x7f]/.test(raw))return;
 if(typeof Intl.Segmenter!=='function')throw Error('Zeichengrenzen nicht prüfbar.');
 let start=raw.indexOf(find);
 characterSegments??=new Intl.Segmenter(undefined,{granularity:'grapheme'});
 for(const {index,segment} of characterSegments.segment(raw)){
  const next=index+segment.length,end=start+find.length;
  if(index<start&&next>start||index<end&&next>end)
   throw Error('Der Suchtext umfasst in '+key+' nur einen Teil eines Zeichens. Bitte das vollständige Zeichen suchen.');
  if(next===end){
   start=raw.indexOf(find,end);
   if(start<0)return;
  }
 }
}

// Prepare a complete change set before mutating any cell. Treat replacement
// strings literally, including $&, and never turn user text into a formula.
export function replaceTextPlan(sheet,find,replacement,isNumber,limit){
 if(!find||find===replacement)return [];
 if(/[\x00-\x1f]/.test(find+replacement))throw Error('Bitte einzeiligen Text eingeben.');
 const changes=[];
 let total=0;
 for(const [key,raw] of Object.entries(sheet.cells)){
  if(!sheet.textCells?.[key]&&(raw.startsWith('=')||isNumber(raw.trim())))continue;
  if(!raw.includes(find))continue;
  if(raw.length>32767)throw Error('Der Text in '+key+' ist zu lang.');
  checkCharacters(raw,find,key);
  const parts=raw.split(find);
  const length=raw.length+(parts.length-1)*(replacement.length-find.length);
  if(length>32767)throw Error('Der neue Text in '+key+' wäre zu lang.');
  if((total+=length)>limit)throw Error('Zu viele Änderungen für den Verlauf.');
  changes.push({key,value:length?parts.join(replacement):undefined,literal:length>0});
 }
 return changes;
}

// Clone only the affected sheets. Keep the existing sheets array alive
// for the editor and commit this snapshot as one history entry.
export function replacementPreview(sheets,index,all,find,replacement,isNumber,limit){
 const updated=sheets.slice(),addresses=[];
 let count=0,remaining=limit;
 for(const [i,sheet] of sheets.entries()){
  if(!all&&i!==index)continue;
  let edits;
  try{edits=replaceTextPlan(sheet,find,replacement,isNumber,remaining);}
  catch(error){throw Error('Blatt „'+sheet.name+'“ · '+error.message);}
  if(!edits.length)continue;
  updated[i]=structuredClone(sheet);
  pasteCells(updated[i],edits);
  count+=edits.length;
  for(const {key,value} of edits){
   remaining-=value?.length??0;
   if(addresses.length<12)addresses.push(all?'„'+sheet.name+'“!'+key:key);
  }
 }
 if(!count)return null;
 if(JSON.stringify(updated).length>limit)throw Error('Zu viele Änderungen für den Verlauf.');
 return {updated,count,addresses,find,replacement,all};
}
