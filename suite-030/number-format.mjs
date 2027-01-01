// The project stores allowlisted Excel number formats, never formatted values.
const formats=new Map();
const labels={number:'Zahl',group:'Zahl mit Tausendertrennung',percent:'Prozent',euro:'Euro',dollar:'US-Dollar'};
for(let digits=0;digits<=6;digits++){
 const base=digits?'0.'+'0'.repeat(digits):'0';
 for(const [kind,code] of Object.entries({
  number:base,group:'#,##'+base,percent:base+'%',euro:'#,##'+base+' "€"',dollar:'"$"#,##'+base
 }))formats.set(code,{kind,digits});
}
for(const code of ['dd.mm.yyyy','yyyy-mm-dd','m/d/yy','mm-dd-yy'])formats.set(code,{kind:'date'});

export const clockFormat='hh:mm:ss';
formats.set(clockFormat,{kind:'clock'});

// Only civil times in a single day. ODF durations can span days or
// include fractions of a second. Never silently wrap or round those.
export function clockSerial(duration){
 const parts=/^PT(?:(\d{1,2})H)?(?:(\d{1,2})M)?(?:(\d{1,2})(?:\.0+)?S)?$/.exec(duration);
 if(parts&&duration!=='PT'){
  const [,h=0,m=0,s=0]=parts;
  if(h<24&&m<60&&s<60)return (h*3600+m*60+Number(s))/86400;
 }
 throw Error('ODS-Uhrzeit außerhalb eines Tages oder nicht sekundengenau.');
}

// Desktop Calc serializes Excel doubles to 15 significant decimal digits.
// Only restore that exact representation, never round arbitrary fractions.
export function excelNumber(value,code){
 if(!Number.isFinite(value)||value<0)return value;
 const day=Math.floor(value);
 if(code===clockFormat){
  if(day!==0)return value;
 }else if(code!==timestampFormat||day<1||day===60||day>2958465)return value;
 const seconds=Math.round((value-day)*86400);
 const canonical=day+seconds/86400;
 return seconds<86400&&Number(canonical.toPrecision(15))===value?canonical:value;
}

export function clockText(value,ods=false){
 const seconds=Math.round(value*86400);
 if(!Number.isFinite(value)||seconds<0||seconds>=86400||seconds/86400!==value)
  throw Error('Bitte eine Uhrzeit von 00:00:00 bis 23:59:59 in ganzen Sekunden verwenden.');
 const [h,m,s]=[Math.floor(seconds/3600),Math.floor(seconds/60)%60,seconds%60].map(n=>String(n).padStart(2,'0'));
 return ods?'PT'+h+'H'+m+'M'+s+'S':[h,m,s].join(':');
}

export const timestampFormat='yyyy-mm-dd hh:mm:ss';
formats.set(timestampFormat,{kind:'date',time:true});

// Calc escapes the literal separators when writing ISO masks to XLSX.
export function importedFormat(code){
 if(code==='yyyy\\-mm\\-dd')return 'yyyy-mm-dd';
 if(code==='yyyy\\-mm\\-dd\\ hh:mm:ss')return timestampFormat;
 return excelFormat(code);
}

export function excelFormat(code){
 return formats.has(code)?code:undefined;
}

export function formatSpec(code){
 const spec=formats.get(code);
 if(spec)return {...spec};
}

export function formatCode(kind,digits){
 return [...formats].find(([,s])=>s.kind===kind&&s.digits===digits)?.[0];
}

// ODF stores civil dates, while the spreadsheet model uses Excel serials.
// Never round a time component or normalize the fictitious 1900 leap day.
export function odsDate(serial){
 if(!Number.isInteger(serial)||serial<1||serial===60||serial>2958465)
  throw Error('Dieses Datum ist als ODS-Kalendertag nicht darstellbar. Bitte Datum oder Zeitanteil prüfen.');
 return calendar(serial,'yyyy-mm-dd');
}

export function odsSerial(value){
 const iso=/^(\d{4}-\d{2}-\d{2})(?:T00:00:00(?:\.0+)?)?$/.exec(value)?.[1];
 if(iso&&iso>='1900-01-01'){
  const days=(Date.parse(iso+'T00:00:00Z')-Date.UTC(1899,11,31))/86400000;
  const serial=days+(days>=60?1:0);
  if(Number.isInteger(serial)&&odsDate(serial)===iso)return serial;
 }
 throw Error('ODS-Datum ungültig. Unterstützt werden Datumswerte ab 1900 mit ganzen Sekunden ohne Zeitzone.');
}

// A civil timestamp has no timezone. Preserve whole seconds only when the
// resulting Excel double converts back exactly, including near midnight.
export function odsTimestamp(value){
 const match=/^(\d{4}-\d{2}-\d{2})T([01]\d|2[0-3]):([0-5]\d):([0-5]\d)(?:\.0+)?$/.exec(value);
 if(!match)return odsSerial(value);
 return odsSerial(match[1])+(Number(match[2])*3600+Number(match[3])*60+Number(match[4]))/86400;
}

// Excel counts day 1 from 1899-12-31, while Calc normally uses 1899-12-30.
// Changing the serial to match one reader would corrupt the other.
export function earlyExcelDate(sheets,calculate){
 for(const sheet of sheets){
  for(const [key,code] of Object.entries(sheet.formats??{})){
   if(formats.get(code)?.kind!=='date'||sheet.textCells?.[key]||!sheet.cells[key])continue;
   const value=calculate(sheet.cells,key,sheet.textCells,sheets);
   if(typeof value==='number'&&value>=1&&value<61)return sheet.name+' · '+key;
  }
 }
}

export function odsDateTime(serial){
 const day=Math.floor(serial),date=odsDate(day);
 const seconds=Math.round((serial-day)*86400);
 if(seconds>=86400||day+seconds/86400!==serial)
  throw Error('Zeitanteil nicht sekundengenau als ODS darstellbar.');
 const pad=n=>String(n).padStart(2,'0');
 return date+'T'+[Math.floor(seconds/3600),Math.floor(seconds/60)%60,seconds%60].map(pad).join(':');
}

function calendar(serial,code){
 const day=Math.floor(serial);
 if(day<1||day>2958465)return '########';
 // Excel's 1900 calendar includes the fictitious leap day at serial 60.
 const date=new Date(Date.UTC(1899,11,31+day-(day>=60?1:0)));
 const year=String(date.getUTCFullYear());
 const month=String(date.getUTCMonth()+1).padStart(2,'0');
 const d=day===60?'29':String(date.getUTCDate()).padStart(2,'0');
 if(code==='yyyy-mm-dd')return [year,month,d].join('-');
 if(code==='mm-dd-yy')return [month,d,year.slice(-2)].join('-');
 if(code==='m/d/yy')return [Number(month),Number(d),year.slice(-2)].join('/');
 return [d,month,year].join('.');
}

const cache=new Map();
export function showNumber(sheet,key,value,plain){
 const code=sheet.formats?.[key],spec=formats.get(code);
 if(!spec||typeof value!=='number'||!Number.isFinite(value))return plain(value);
 const {kind,digits}=spec;
 if(kind==='clock'){try{return clockText(value);}catch{return '########';}}
 if(spec.time){
  try{return odsDateTime(value).replace('T',' ');}catch{return '########';}
 }
 if(kind==='date')return calendar(value,code);
 if(!cache.has(code)){
  const options={minimumFractionDigits:digits,maximumFractionDigits:digits,useGrouping:kind!=='number'&&kind!=='percent'};
  if(kind==='percent')options.style='percent';
  if(kind==='euro'||kind==='dollar'){
   options.style='currency';options.currency=kind==='euro'?'EUR':'USD';
  }
  cache.set(code,new Intl.NumberFormat('de-AT',options));
 }
 return cache.get(code).format(value);
}

const cell=/^([A-Z])([1-9]\d?|1\d\d|200)$/;
export function validFormats(map){
 return map==null||typeof map==='object'&&!Array.isArray(map)&&
  Object.entries(map).every(([address,code])=>cell.test(address)&&formats.has(code));
}

export function assignFormat(sheet,range,code){
 const parts=range.trim().toUpperCase().split(':');
 const first=cell.exec(parts[0]),last=cell.exec(parts.at(-1));
 if(parts.length>2||!first||!last)throw Error('Bitte eine Zelle oder einen Bereich zwischen A1 und Z200 eingeben.');
 if(code!==undefined&&!formats.has(code))throw Error('Unbekanntes Zahlenformat.');
 const columns=[first[1].charCodeAt(0),last[1].charCodeAt(0)],rows=[+first[2],+last[2]];
 const next={...sheet.formats};
 for(let col=Math.min(...columns);col<=Math.max(...columns);col++){
  for(let row=Math.min(...rows);row<=Math.max(...rows);row++){
   const address=String.fromCharCode(col)+row;
   if(code)next[address]=code;
   else delete next[address];
  }
 }
 if(Object.keys(next).length)sheet.formats=next;
 else delete sheet.formats;
}

export function formatTools(ctx,sheet,active,refresh){
 const group=document.createElement('div');
 group.className='number-tools';
 function select(label,entries){
  const el=document.createElement('select');
  el.setAttribute('aria-label',label);
  for(const [value,title] of entries)el.add(new Option(title,value));
  const box=document.createElement('label');
  box.append(label,el);group.append(box);
  return el;
 }
 const kind=select('Zahlenformat',[['','Standard'],...Object.entries(labels),
  ['dd.mm.yyyy','Datum TT.MM.JJJJ'],['yyyy-mm-dd','Datum JJJJ-MM-TT'],
  ['m/d/yy','Datum M/T/JJ'],['mm-dd-yy','Datum MM-TT-JJ'],[timestampFormat,'Datum mit Uhrzeit (Sekunden)'],[clockFormat,'Uhrzeit HH:MM:SS']]);
 const digits=select('Dezimalstellen',Array.from({length:7},(_,i)=>[String(i),String(i)]));
 function sync(){
  const code=sheet().formats?.[active()],spec=formats.get(code);
  kind.value=spec?.kind==='date'||spec?.kind==='clock'?code:spec?.kind??'';
  digits.value=String(spec?.digits??2);
  digits.disabled=!spec||spec.digits===undefined;
 }
 function apply(){
  const target=sheet(),address=active();
  let code=excelFormat(kind.value);
  if(!code&&kind.value)code=formatCode(kind.value,Number(digits.value));
  assignFormat(target,address,code);
  ctx.change();refresh();
 }
 kind.onchange=digits.onchange=apply;
 async function copyRange(suggested){
  const target=sheet(),source=active(),code=target.formats?.[source];
  const prompt=code?'Zahlenformat von '+source+' übertragen auf (z. B. B2:B20)':'Zahlenformat entfernen in (z. B. B2:B20)';
  const range=await ctx.ask(prompt,suggested||source);
  if(!range)return;
  assignFormat(target,range,code);
  ctx.change();refresh();
 }
 return {group,sync,copyRange};
}

const plainFormats=new Map();
export function plainNumber(value,locale){
 if(!plainFormats.has(locale))
  plainFormats.set(locale,new Intl.NumberFormat(locale,{useGrouping:false,maximumFractionDigits:12}));
 return plainFormats.get(locale).format(value);
}

// Measure all wrapped cells in a single layout pass, after the sheet is
// mounted. Read dimensions before setting any height to avoid reflow loops.
const pendingWrap=new Set();
function measureWrap(){
 const cells=[...pendingWrap].filter(el=>el.isConnected&&el.wrap==='soft');
 pendingWrap.clear();
 applyHeights(cells);
 // Gecko may still expose the unwrapped scrollHeight until the first
 // paint after changing wrap. Recheck once, ignoring later edits.
 if(cells.length)requestAnimationFrame(()=>applyHeights(cells.filter(el=>
  el.isConnected&&el.wrap==='soft'&&!pendingWrap.has(el))));
}
function applyHeights(cells){
 const heights=cells.map(el=>el.scrollHeight+el.offsetHeight-el.clientHeight);
 cells.forEach((el,i)=>{if(heights[i])el.style.height=heights[i]+'px';});
}
export function fitRows(field){
 if(field.wrap==='soft'){
  field.style.height='auto';
  if(!pendingWrap.size)requestAnimationFrame(measureWrap);
  pendingWrap.add(field);
 }
 const rows=Math.min(5,field.value.split('\n',5).length);
 if(field.rows!==rows)field.rows=rows;
}

export function refreshGrid(fields,sheet,active,calculate,plain,edit,focused){
 const ranges={values:new Map(),remaining:40000};
 for(const [key,field] of fields){
  // Formulas can refer to any sheet. All literal cells except the edited
  // one are unchanged. Structural and formatting changes refresh all.
  if(!edit)renderTypography(field,sheet.typography?.[key]);
  // Firefox may return focus to the cell after closing the dialog.
  // Keep the live draft intact but still measure its new wrapping style.
  if(field===focused){
   if(!edit)fitRows(field);
   continue;
  }
  if(edit&&key!==active&&!sheet.cells[key]?.startsWith('='))continue;
  const value=showNumber(sheet,key,calculate(key,ranges),plain);
  if(field.value!==value)field.value=value;
  fitRows(field);
 }
}
// Use only a bounded set of presentation values in locally stored projects.
export const borderSides=['left','right','top','bottom'];
const line='1px solid #475569';
const sideNames={left:'Links',right:'Rechts',top:'Oben',bottom:'Unten'};
// Preserve the original value for a full frame in saved projects.
export function borderValue(sides){
 return sides.length===4?line:sides.join(' ');
}
const borders=new Map();
for(const mask of [15,4,8,1,2,12,3,5,6,9,10,7,11,13,14]){
 const sides=borderSides.filter((_,index)=>mask&(1<<index));
 borders.set(borderValue(sides),sides);
}
export const cellEdges=value=>borders.get(value)??[];

const typography={
 weight:['Fett','fontWeight','bold'],
 slant:['Kursiv','fontStyle','italic'],
 underline:['Unterstrichen','textDecoration','underline'],
 wrap:['Textumbruch','whiteSpace','pre-wrap'],
 align:['Ausrichtung','textAlign','left','center','right'],
 family:['Schriftart','fontFamily','Arial','Georgia','Verdana','monospace','serif','sans-serif'],
 color:['Schriftfarbe','color','#102a43','#164e85','#155838','#822335','#502475'],
 fill:['Zellhintergrund','backgroundColor','#ffffff','#dbeafe','#dcfce7','#fef3c7','#fce7f3'],
 border:['Rahmen','border',...borders.keys()],
 size:['Schriftgröße','fontSize','10pt','11pt','12pt','14pt','16pt','18pt','20pt','24pt']
};
export function validTypography(map){
 if(map==null)return true;
 return typeof map==='object'&&!Array.isArray(map)&&Object.entries(map).every(([address,properties])=>
  cell.test(address)&&properties&&typeof properties==='object'&&!Array.isArray(properties)&&
  Object.entries(properties).every(([key,value])=>
   Object.hasOwn(typography,key)&&typography[key].includes(value,2)));
}

export function changeTypography(sheet,keys,property,value){
 if((!Object.hasOwn(typography,property)||
    value!==''&&!typography[property].includes(value,2)))throw Error('Ungültiges Schriftformat.');
 const next={...sheet.typography};
 for(const address of keys){
  if(!cell.test(address))throw Error('Ungültige Zelladresse.');
  const fields={...next[address]};
  if(value)fields[property]=value;
  else delete fields[property];
  if(Object.keys(fields).length)next[address]=fields;
  else delete next[address];
 }
 if(Object.keys(next).length)sheet.typography=next;
 else delete sheet.typography;
}

function renderTypography(field,properties){
 if(!properties&&!field.dataset?.formatted)return;
 field.wrap=properties?.wrap?'soft':'off';
 if(!properties?.wrap)field.style.height='';
 for(const [,css] of Object.values(typography)){
  field.style[css]='';
  if(field.nextElementSibling)field.nextElementSibling.style[css]='';
 }
 for(const [key,value] of Object.entries(properties??{})){
  if(key==='border'){
   for(const side of cellEdges(value)){
    field.style.setProperty('border-'+side,line);
    field.nextElementSibling?.style.setProperty('border-'+side,line);
   }
   continue;
  }
  const css=typography[key][1];
  field.style[css]=value;
  if(field.nextElementSibling)field.nextElementSibling.style[css]=value;
 }
 // Preserve contrast in both themes when only one color is set.
 for(const el of [field,field.nextElementSibling]){
  if(!el)continue;
  if(properties?.color&&!properties.fill)el.style.backgroundColor='#ffffff';
  if(properties?.fill&&!properties.color)el.style.color='#102a43';
 }
 if(properties)field.dataset.formatted='1';
 else delete field.dataset.formatted;
}

export function textDialog(ctx,sheet,keys,range,refresh){
 const form=document.createElement('form'),fields=new Map();
 form.className='cell-text-tools';
 for(const [key,[title,,...values]] of Object.entries(typography)){
  const label=document.createElement('label'),select=document.createElement('select');
  const current=new Set(keys.map(address=>sheet.typography?.[address]?.[key]??''));
  if(current.size>1)select.add(new Option('Gemischt beibehalten','mixed'));
  select.add(new Option(key==='border'?'Kein Rahmen':values.length===1?'Aus':'Standard',''));
  for(const value of values){
   const names={'pre-wrap':'Automatisch','#102a43':'Anthrazit','#164e85':'Dunkelblau','#155838':'Dunkelgrün','#822335':'Bordeaux','#502475':'Violett',
    '#ffffff':'Weiß','#dbeafe':'Hellblau','#dcfce7':'Hellgrün','#fef3c7':'Hellgelb','#fce7f3':'Rosa','1px solid #475569':'Alle Seiten',
    bold:'Ein',italic:'Ein',underline:'Ein',left:'Links',center:'Zentriert',right:'Rechts',
    monospace:'Nichtproportional',serif:'Mit Serifen','sans-serif':'Ohne Serifen'};
   const title=key==='border'&&value!==line?cellEdges(value).map(side=>sideNames[side]).join(' + '):names[value]??value;
   select.add(new Option(title,value));
  }
  select.setAttribute('aria-label',title);
  select.value=current.size>1?'mixed':[...current][0];
  fields.set(key,{select,initial:select.value});
  label.append(title,select);form.append(label);
 }
 const message=document.createElement('p'),save=document.createElement('button'),reset=document.createElement('button');
 message.textContent='Schrift, Ausrichtung, Farben und Rahmen bleiben im Projekt sowie in ODS- und XLSX-Datenkopien erhalten. CSV enthält keine Gestaltung.';
 reset.type='button';reset.textContent='Gestaltung zurücksetzen';
 reset.onclick=()=>{for(const {select} of fields.values())select.value='';};
 save.type='submit';save.className='primary';save.textContent='Gestaltung übernehmen';
 form.append(message,reset,save);
 form.onsubmit=event=>{
  event.preventDefault();
  let changed=false;
  for(const [key,{initial,select}] of fields){
   if(select.value===initial||select.value==='mixed')continue;
   changeTypography(sheet,keys,key,select.value);
   changed=true;
  }
  ctx.close();
  if(changed){ctx.change();refresh();}
 };
 ctx.show('Zellgestaltung · '+range,form);
}
