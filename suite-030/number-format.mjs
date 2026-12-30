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

export function excelFormat(code){
 return formats.has(code)?code:undefined;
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
  ['m/d/yy','Datum M/T/JJ'],['mm-dd-yy','Datum MM-TT-JJ']]);
 const digits=select('Dezimalstellen',Array.from({length:7},(_,i)=>[String(i),String(i)]));
 function sync(){
  const code=sheet().formats?.[active()],spec=formats.get(code);
  kind.value=spec?.kind==='date'?code:spec?.kind??'';
  digits.value=String(spec?.digits??2);
  digits.disabled=!spec||spec.kind==='date';
 }
 function apply(){
  const target=sheet(),address=active();
  let code=excelFormat(kind.value);
  if(!code&&kind.value)code=[...formats].find(([,s])=>s.kind===kind.value&&s.digits===Number(digits.value))?.[0];
  assignFormat(target,address,code);
  ctx.change();refresh();
 }
 kind.onchange=digits.onchange=apply;
 async function copyRange(){
  const target=sheet(),source=active(),code=target.formats?.[source];
  const prompt=code?'Zahlenformat von '+source+' übertragen auf (z. B. B2:B20)':'Zahlenformat entfernen in (z. B. B2:B20)';
  const range=await ctx.ask(prompt,source);
  if(!range)return;
  assignFormat(target,range,code);
  ctx.change();refresh();
 }
 return {group,sync,copyRange};
}
