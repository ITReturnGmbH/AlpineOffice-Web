// Quoted sheet names use paired apostrophes. Never rewrite a sheet-like
// fragment inside an Excel string literal (including escaped double quotes).
const scopes=/"(?:[^"]|"")*"|'(?:[^']|'')+'!|[\p{L}_][\p{L}\p{M}\p{N}_.]*!/gu;
const unquote=part=>part.startsWith("'")?part.slice(1,-2).replaceAll("''","'"):part.slice(0,-1);
const quote=name=>"'"+name.replaceAll("'","''")+"'!";
const fold=name=>name.toUpperCase();

function segments(source,other,scope){
 if(source.length>2000)throw Error('#LIMIT!');
 const result=[];
 let position=0;
 for(const match of source.matchAll(scopes)){
  const token=match[0];
  if(position<match.index)result.push(other(source.slice(position,match.index)));
  result.push(token.startsWith('"')?other(token):scope(unquote(token),token));
  position=match.index+token.length;
 }
 if(position<source.length)result.push(other(source.slice(position)));
 return result;
}

// Some producers qualify both ends of a range. Collapse only matching
// sheet names, preserving anchors, quoted strings and unrelated tokens.
export function compactScopes(source){
 if(!source.includes('!'))return source;
 if(source.length>2001)throw Error('#LIMIT!');
 let result='',position=0,previous;
 for(const match of source.matchAll(scopes)){
  const token=match[0],between=source.slice(position,match.index);
  result+=between;
  position=match.index+token.length;
  if(token.startsWith('"')){
   result+=token;
   previous=undefined;
   continue;
  }
  const name=fold(unquote(token));
  const address=/^\s*(?=\$?[A-Z]\$?[1-9]\d*\b)/i.exec(source.slice(position));
  if(address)position+=address[0].length;
  if(address&&previous===name&&/^\$?[A-Z]\$?[1-9]\d*\s*:\s*$/i.test(between)){
   previous=undefined;
   continue;
  }
  result+=token;
  previous=name;
 }
 return result+source.slice(position);
}

export function tokens030(source,lex){
 if(!source.includes('!'))return lex(source);
 return segments(compactScopes(source),lex,name=>[{sheet:name}]).flat();
}

export function translate030(source,translate,exportNames){
 if(!source.includes('!'))return translate(source);
 return segments(compactScopes(source),translate,name=>{
  if(!name||name.length>31||/[\x00-\x1f\\/?*\[\]:]/.test(name))throw Error('#BEZUG!');
  if(!exportNames)return quote(name);
  const target=exportNames.get(fold(name));
  if(!target)throw Error('#BEZUG!');
  return quote(target);
 }).join('');
}

function dependencies(sheets,index,replacement){
 const old=fold(sheets[index].name),edits=[];
 for(const sheet of sheets){
  if(replacement===undefined&&sheet===sheets[index])continue;
  for(const [key,value] of Object.entries(sheet.cells)){
   if(sheet.textCells?.[key]||!value.startsWith('=')||!value.includes('!'))continue;
   const updated=segments(value.slice(1),v=>v,(name,token)=>{
    if(fold(name)!==old)return token;
    if(replacement===undefined)throw Error(sheet.name+' · '+key+' verweist auf dieses Blatt. Bitte zuerst die Formel ändern.');
    return quote(replacement);
   }).join('');
   if(updated.length>2000)throw Error('Umbenennen würde die maximale Formellänge überschreiten.');
   if('='+updated!==value)edits.push([sheet,key,'='+updated]);
  }
 }
 return edits;
}
export function renameReferences(sheets,index,name){
 // Collect all changes before writing anything so a rejected rename is atomic.
 const edits=dependencies(sheets,index,name);
 for(const [sheet,key,value] of edits)sheet.cells[key]=value;
 sheets[index].name=name;
}
// One-based positions match the grid and the XLSX row/column coordinates.
export function validVisibility(sheet){
 const axis=(values,max)=>values===undefined||Array.isArray(values)&&values.length<=max&&
  values.every((n,i)=>Number.isInteger(n)&&n>=1&&n<=max&&(!i||n>values[i-1]));
 return !!sheet&&[undefined,'hidden','veryHidden'].includes(sheet.hiddenState)&&
  axis(sheet.hiddenRows,200)&&axis(sheet.hiddenColumns,26);
}
export function checkVisibility(sheets){
 if(!sheets.every(validVisibility))throw Error('Ungültige Angaben zu ausgeblendeten Bereichen.');
 if(sheets.every(s=>s.hiddenState))throw Error('Mindestens ein Blatt muss beim Export sichtbar bleiben.');
}
export function hasHidden(sheet){
 return !!(sheet.hiddenState||sheet.hiddenRows?.length||sheet.hiddenColumns?.length);
}
export function checkRemoval(sheets,index){
 dependencies(sheets,index);
 if(!sheets.some((sheet,i)=>i!==index&&!sheet.hiddenState))
  throw Error('Mindestens ein Blatt muss beim Export sichtbar bleiben. Bitte zuerst ein Blatt hinzufügen.');
}
export function duplicateSheet(sheets,index){
 const copy=structuredClone(sheets[index]);
 // Rebind explicit local references only inside the detached copy. A failed
 // translation (e.g. formula length) must leave the entire workbook intact.
 renameReferences([copy],0,nextName030(sheets,'Kopie ',1));
 return copy;
}
export function nextName030(sheets,prefix,n=sheets.length+1){
 const used=new Set(sheets.map(s=>fold(s.name)));
 while(used.has(fold(prefix+n)))n++;
 return prefix+n;
}

const ref=/^\$?[A-Z]\$?(?:[1-9]\d?|1\d\d|200)$/;
export function qualified030(tokens,index,read,range){
 const name=tokens[index].sheet;
 const a=tokens[index+1];
 if(!ref.test(a))throw Error('#BEZUG!');
 const start=a.replaceAll('$','');
 if(tokens[index+2]!==':')return {length:2,value:()=>read(start,name)};
 const b=tokens[index+3];
 if(!ref.test(b))throw Error('#BEZUG!');
 return {length:4,value:()=>range(start,b.replaceAll('$',''),name)};
}

export function calculate030(sheets,cells,address,parse,numeric,forExport=false,ranges,onGap){
 const memo=new Map(),active=new Set(),indices=new Map();
 const start=sheets.findIndex(s=>s.cells===cells);
 // Keep JS recursion short. Suspend only on a dependency the parser
 // actually requests, so skipped IF branches cannot create false cycles.
 const suspended=new Set(),failures=new Map();
 let sections=0;
 // The grid owns this cache for one synchronous refresh. Never share
 // formula results across roots: cycles, depth limits and IFERROR can
 // make them depend on the evaluation path.
 let formulaReads=0;
 function range(first,last,name,load){
  const key=JSON.stringify([start,name,first,last]);
  const cached=ranges.values.get(key);
  if(cached)return Object.assign(cached.slice(),{width:cached.width});
  const prior=formulaReads;
  const cells=load(first,last,name);
  if(formulaReads===prior&&cells.length<=ranges.remaining&&ranges.values.size<256){
   ranges.remaining-=cells.length;
   ranges.values.set(key,Object.assign(cells.slice(),{width:cells.width}));
  }
  return cells;
 }
 function evaluate(index,key){
  if(index<0)throw Error('#BEZUG!');
  const id=index+':'+key;
  if(memo.has(id)){formulaReads++;return memo.get(id);}
  if(failures.has(id))throw failures.get(id);
  if(active.has(id)||suspended.has(id))throw Error('#KREIS!');
  const sheet=sheets[index],raw=sheet.cells[key]??'';
  if(sheet.textCells?.[key])return raw;
  if(!raw.startsWith('='))return numeric(raw.trim())?Number(raw.trim().replace(',','.')):raw;
  if(active.size===32){
   if(suspended.size>=480||++sections>512)throw Error('#LIMIT!');
   throw {pendingCell:true,index,key,id,path:[...active]};
  }
  formulaReads++;
  active.add(id);
  try{
   const result=parse(raw.slice(1),(target,name)=>{
    if(name===undefined)return evaluate(index,target);
    const key=fold(name);
    if(!indices.has(key)){
     const matches=sheets.filter(s=>fold(s.name)===key);
     if(matches.length!==1)throw Error('#BEZUG!');
     indices.set(key,sheets.indexOf(matches[0]));
    }
    return evaluate(indices.get(key),target);
   },ranges&&active.size===1?range:undefined,onGap&&(()=>onGap(sheet.name,key)));
   if(Array.isArray(result))throw Error('#WERT!');
   if(typeof result==='number'&&!Number.isFinite(result))throw Error('#ZAHL!');
   memo.set(id,result);
   return result;
  }catch(error){
   // A fallback may request the same failing dependency again. Do not
   // reevaluate its entire subtree or cache a suspended computation.
   if(!error.pendingCell)failures.set(id,error);
   throw error;
  }finally{active.delete(id);}
 }
 function resolve(){
  const stack=[{index:start,key:address}];
  while(stack.length){
   const current=stack.at(-1);
   try{
    const value=evaluate(current.index,current.key);
    if(stack.length===1)return value;
   }catch(error){
    if(error.pendingCell){
     for(const id of error.path)suspended.add(id);
     stack.push(error);
     continue;
    }
    if(stack.length===1||error.message==='#KREIS!'||error.message==='#LIMIT!')throw error;
    // The failed dependency is recorded. Retry it inside its caller
    // so the appropriate IFERROR can handle it.
    if(!failures.has(current.id))throw error;
   }
   for(const id of current.path)suspended.delete(id);
   stack.pop();
   // Retry the parent with the completed dependency in memo or failures.
  }
 }
 try{return resolve();}
 // The display label of a calculation error can itself be legitimate text.
 // File writers need to distinguish those cases before caching the result.
 catch(e){return forExport?undefined:/^#/.test(e.message)?e.message:'#FORMEL!';}
}

// Excel's 1900 system and the ODS default epoch agree from 1900-03-01.
// Use UTC calendar arithmetic, including overflow into adjacent months.
export function calendar030(name,args){
 const shift=name==='EDATUM'||name==='MONATSENDE';
 const arity=shift?2:(name==='DATUM'||name==='ZEIT')?3:1;
 if(args.length!==arity&&!(name==='WOCHENTAG'&&args.length===2))throw Error('#FORMEL!');
 const numbers=args.map(value=>{
  if(typeof value!=='number')throw Error('#WERT!');
  if(!Number.isFinite(value))throw Error('#ZAHL!');
  return Math.trunc(value);
 });
 // TIME is a clock, not a duration. Restrict its inputs to the integer
 // domain shared by Excel and Calc (fractional arguments differ).
 if(name==='ZEIT'){
  if(args.some(n=>!Number.isInteger(n)||n<0||n>32767))throw Error('#ZAHL!');
  const [hours,minutes,seconds]=numbers;
  return (hours*3600+minutes*60+seconds)%86400/86400;
 }
 if(['STUNDE','MINUTE','SEKUNDE'].includes(name)){
  const value=args[0],day=numbers[0];
  if(value<0||day>2958465)throw Error('#ZAHL!');
  const seconds=Math.round((value-day)*86400);
  const canonical=day+seconds/86400;
  // Accept Excel's 15 significant digits and tiny floating point drift
  // from addition, but do not round a fractional second into the next day.
  if(seconds>=86400||Math.abs(canonical-value)>Number.EPSILON*Math.max(1,value)&&
     Number(canonical.toPrecision(15))!==value)throw Error('#ZAHL!');
  if(name==='STUNDE')return Math.floor(seconds/3600);
  return name==='MINUTE'?Math.floor(seconds/60)%60:seconds%60;
 }
 const epoch=Date.UTC(1899,11,30),dayMs=86400000;
 let serial=numbers[0];
 if(name==='DATUM'){
  const [year,month,day]=numbers;
  // Do not let e.g. 1900-02-29 roll over to March 1 in JavaScript.
  // Day overflow from a month before March crosses Excel's phantom day.
  if(year<1900||year>9999||Date.UTC(year,month-1,1)<Date.UTC(1900,2,1))throw Error('#ZAHL!');
  serial=(Date.UTC(year,month-1,day)-epoch)/dayMs;
 }
 if(!Number.isInteger(serial)||serial<61||serial>2958465)throw Error('#ZAHL!');
 if(name==='DATUM')return serial;
 const date=new Date(epoch+serial*dayMs);
 if(shift){
  // Build the last day first. Moving a 31st directly with setUTCMonth
  // would spill into the following month instead of clipping the day.
  const months=args[1];
  if(!Number.isSafeInteger(months))throw Error('#ZAHL!');
  const last=new Date(Date.UTC(date.getUTCFullYear(),date.getUTCMonth()+months+1,0));
  if(name==='EDATUM')last.setUTCDate(Math.min(date.getUTCDate(),last.getUTCDate()));
  const result=(last.getTime()-epoch)/dayMs;
  if(!Number.isInteger(result)||result<61||result>2958465)throw Error('#ZAHL!');
  return result;
 }
 if(name==='WOCHENTAG'){
  const mode=args[1]??1,day=date.getUTCDay();
  if(mode===3)return (day+6)%7;
  const first=mode===1?0:mode===2?1:mode-10;
  if(![1,2,11,12,13,14,15,16,17].includes(mode))throw Error('#ZAHL!');
  return (day+7-first)%7+1;
 }
 if(name==='JAHR')return date.getUTCFullYear();
 if(name==='MONAT')return date.getUTCMonth()+1;
 if(name==='TAG')return date.getUTCDate();
 throw Error('#FORMEL!');
}

function cellText(value){
 if(Array.isArray(value))throw Error('#WERT!');
 if(typeof value==='boolean')return value?'WAHR':'FALSCH';
 return typeof value==='number'?String(value).replace('.',','):value;
}

// Treat search and replacement literally, including '$&' and backslashes.
// Check the expanded length before allocation, even for nested formulas.
function substitute(text,search,replacement,instance){
 if(!search){
  if(text.length>32767)throw Error('#WERT!');
  return text;
 }
 let from=0,occurrence=0,length=text.length;
 const chunks=[];
 for(let at=text.indexOf(search);at>=0;at=text.indexOf(search,at+search.length)){
  if(instance!==undefined&&++occurrence!==instance)continue;
  length+=replacement.length-search.length;
  if(length>32767&&replacement.length>=search.length)throw Error('#WERT!');
  chunks.push(text.slice(from,at),replacement);
  from=at+search.length;
  if(instance!==undefined)break;
 }
 if(length>32767)throw Error('#WERT!');
 return chunks.length?chunks.join('')+text.slice(from):text;
}

const textArity={
 LINKS:[1,2],RECHTS:[1,2],TEIL:[3,3],FINDEN:[2,3],ERSETZEN:[4,4],WECHSELN:[3,4]
};
export function text030(name,args){
 const [min,max]=textArity[name]??[1,1];
 if(args.length<min||args.length>max)throw Error('#FORMEL!');
 const [input,first,last,fourth]=args;
 const string=cellText(input);
 // Spreadsheet TRIM targets ASCII spaces only. Preserve NBSP and tabs.
 if(name==='GLÄTTEN')return string.replace(/ +/g,' ').replace(/^ | $/g,'');
 if(name==='SÄUBERN')return string.replace(/[\x00-\x1f]/g,'');
 if(name==='GROSS')return string.toUpperCase();
 if(name==='KLEIN')return string.toLowerCase();
 function count(value,min){
  if(typeof value==='string'&&/^[-+]?\d+(?:[.,]\d+)?$/.test(value.trim()))value=Number(value.trim().replace(',','.'));
  if(!Number.isFinite(value)||value<min)throw Error('#WERT!');
  return Math.trunc(value);
 }
 if(name==='FINDEN'){
  if(!string)throw Error('#WERT!');
  const source=cellText(first);
  const start=last===undefined?0:count(last,1)-1;
  const offset=start?Array.from(source).slice(0,start).join('').length:0;
  const at=source.indexOf(string,offset);
  if(at<0)throw Error('#WERT!');
  return Array.from(source.slice(0,at)).length+1;
 }
 if(name==='WECHSELN')return substitute(string,cellText(first),cellText(last),
  fourth===undefined?undefined:count(fourth,1));
 // Work in code points so that extracting text cannot leave a lone surrogate.
 const chars=Array.from(string);
 if(name==='LÄNGE')return chars.length;
 if(name==='ERSETZEN'){
  const start=count(first,1)-1;
  const result=chars.slice(0,start).join('')+cellText(fourth)+chars.slice(start+count(last,0)).join('');
  if(result.length>32767)throw Error('#WERT!');
  return result;
 }
 if(name==='TEIL'){
  const start=count(first,1)-1;
  return chars.slice(start,start+count(last,0)).join('');
 }
 const length=first===undefined?1:count(first,0);
 return (name==='LINKS'?chars.slice(0,length):chars.slice(Math.max(0,chars.length-length))).join('');
}

// Keep the fallback lazy. Flattening rectangles or mixing a row with a
// column would silently pair unrelated cells instead of returning an error.
export function xlookup030(args,criterion,onGap){
 if(args.length<3||args.length>6)throw Error('#FORMEL!');
 const key=args[0]();
 const vector=read=>{
  const value=read();
  if(!Array.isArray(value)){
   if(!read.reference)throw Error('#WERT!');
   return Object.assign([value],{width:1});
  }
  if(!value.length||value.width!==1&&value.width!==value.length)throw Error('#WERT!');
  return value;
 };
 const keys=vector(args[1]),values=vector(args[2]);
 const mode=args[4]?args[4]():0,direction=args[5]?args[5]():1;
 if(Array.isArray(key)||keys.width!==values.width||keys.length!==values.length||
    ![-1,0,1,2].includes(mode)||![1,-1,2,-2].includes(direction))throw Error('#WERT!');
 if(Math.abs(direction)===2){
  // Validate the entire vector before trusting its insertion point. Equal
  // keys have no portable tie-breaking rule in binary search mode.
  const ascending=direction===2;
  if(mode===2||!Number.isFinite(key)||keys.some((item,i)=>!Number.isFinite(item)||
     (i>0&&(ascending?item<=keys[i-1]:item>=keys[i-1]))))throw Error('#WERT!');
  let low=0,high=keys.length;
  while(low<high){
   const mid=Math.floor((low+high)/2);
   if(keys[mid]===key)return values[mid];
   if(ascending?keys[mid]<key:keys[mid]>key)low=mid+1;
   else high=mid;
  }
  const neighbor=(mode===1)===ascending?low:low-1;
  if(mode!==0&&neighbor>=0&&neighbor<keys.length)return values[neighbor];
  if(args[3])return args[3]();
  throw Error('#NV');
 }
 const approximate=mode===-1||mode===1;
 // Mixed data needs an ordering contract across spreadsheet applications.
 if(approximate&&(!Number.isFinite(key)||keys.some(item=>item!==''&&!Number.isFinite(item))))throw Error('#WERT!');
 if(onGap&&approximate&&keys.includes(''))onGap();
 const pattern=mode===2&&typeof key==='string'&&/[*?~]/.test(key)?criterion('='+key):null;
 const normalize=value=>typeof value==='string'?fold(value):value;
 const wanted=normalize(key);
 let nearest=-1;
 for(let i=direction===1?0:keys.length-1;i>=0&&i<keys.length;i+=direction){
  const item=keys[i];
  if(approximate&&item==='')continue;
  if(pattern?pattern(item):normalize(item)===wanted)return values[i];
  // Keep the first tie in search order. A later exact hit takes precedence.
  if(approximate&&(mode<0?item<key:item>key)&&
     (nearest<0||(mode<0?item>keys[nearest]:item<keys[nearest])))nearest=i;
 }
 if(nearest>=0)return values[nearest];
 if(args[3])return args[3]();
 throw Error('#NV');
}

// Range values are in row-major order with width stored on the array.
export function lookup030(name,args,criterion){
 const values=args[1];
 const vector=(v)=>Array.isArray(v)&&v.width>0;
 const index=(n,max)=>{
  if(typeof n!=='number'||!Number.isInteger(n)||n<1)throw Error('#WERT!');
  if(n>max)throw Error('#BEZUG!');
  return n-1;
 };
 if(name==='INDEX'){
  const [range,row,col]=args;
  if(!vector(range)||args.length<2||args.length>3)throw Error('#WERT!');
  const width=range.width,height=range.length/width;
  if(args.length===2&&height===1)return range[index(row,width)];
  if(args.length===2&&width>1)throw Error('#WERT!');
  return range[index(row,height)*width+index(col??1,width)];
 }
 const vertical=name==='SVERWEIS',horizontal=name==='WVERWEIS',table=vertical||horizontal;
 if(args.length!==(table?4:3)||!vector(values))throw Error('#WERT!');
 // Do not silently use exact matching for approximate or omitted modes.
 if(args.at(-1)!==0&&args.at(-1)!==false)throw Error('#WERT!');
 if(!table&&values.width!==1&&values.width!==values.length)throw Error('#NV');
 const offset=vertical?index(args[2],values.width):
  horizontal?index(args[2],values.length/values.width)*values.width:0;
 const limit=horizontal?values.width:values.length;
 const step=vertical?values.width:1;
 const key=args[0];
 if(Array.isArray(key)||key==='')throw Error('#WERT!');
 const wildcard=typeof key==='string'&&/[*?~]/.test(key)?criterion('='+key):null;
 for(let i=0;i<limit;i+=step){
  const item=values[i];
  if(item===''||typeof item!==typeof key)continue;
  if(wildcard?wildcard(item):typeof key==='string'?fold(key)===fold(item):key===item)
   return table?values[i+offset]:i+1;
 }
 throw Error('#NV');
}

// Neumaier summation keeps low bits lost to rounding, including when a
// new term is larger than the running total. Avoid rounding individual
// amounts or relaxing comparisons, which would mask real shortfalls.
function accumulator(){
 let total=0,correction=0,count=0;
 return {
  add(value){
   const next=total+value;
   if(!Number.isFinite(next))throw Error('#ZAHL!');
   correction+=Math.abs(total)>=Math.abs(value)?(total-next)+value:(value-next)+total;
   total=next;
   count++;
  },
  result(average){
   if(average&&!count)throw Error('#DIV/0!');
   return (total+correction)/(average?count:1);
  }
 };
}

// Single conditions take an optional value range last, multiple conditions take it first. Compare
// row and column counts before matching coordinates across sheets.
export function conditional030(name,args,criterion){
 const average=name.startsWith('MITTELWERT');
 const aggregate=average||name.startsWith('SUMME'),multi=name.endsWith('S');
 if(multi){
  if(args.length<2+Number(aggregate)||(args.length-Number(aggregate))%2)throw Error('#FORMEL!');
  if(args.length>254+Number(aggregate))throw Error('#LIMIT!');
 }else if(args.length<2||args.length>2+Number(aggregate))throw Error('#FORMEL!');
 let width,size;
 function range(arg){
  const value=arg();
  if(!Array.isArray(value)&&!arg.reference)throw Error('#WERT!');
  const cells=Array.isArray(value)?value:Object.assign([value],{width:1});
  width??=cells.width;
  size??=cells.length;
  if(!width||cells.width!==width||cells.length!==size)throw Error('#WERT!');
  return cells;
 }
 const values=aggregate?range(multi?args[0]:args[2]??args[0]):null;
 const pairs=[];
 for(let i=multi&&aggregate?1:0;i<(multi?args.length:2);i+=2){
  const cells=aggregate&&!multi&&!args[2]?values:range(args[i]);
  const key=args[i+1]();
  if(Array.isArray(key))throw Error('#WERT!');
  pairs.push({cells,match:criterion(key)});
 }
 const sum=aggregate?accumulator():null;
 let count=0;
 for(let i=0;i<size;i++){
  if(!pairs.every(({cells,match})=>match(cells[i])))continue;
  if(!aggregate)count++;
  else if(typeof values[i]==='number')sum.add(values[i]);
 }
 return aggregate?sum.result(average):count;
}

// Center before squaring so a large common offset does not erase the
// spread. Scale the deviations to keep standard deviations representable
// even when their squares would overflow or underflow.
function dispersion(name,values){
 const population=name==='STABWN'||name==='VARIANZEN';
 const divisor=values.length-(population?0:1);
 if(divisor<=0)throw Error('#DIV/0!');
 const origin=values[0];
 let scale=0;
 for(const n of values)scale=Math.max(scale,Math.abs(n-origin));
 if(!scale)return 0;
 // Opposite signs at the extremes can overflow the subtraction itself.
 const overflow=!Number.isFinite(scale);
 if(overflow)scale=Number.MAX_VALUE;
 const normalized=n=>overflow?n/scale-origin/scale:(n-origin)/scale;
 let sum=0;
 for(const n of values)sum+=normalized(n);
 const mean=sum/values.length;
 let squares=0;
 for(const n of values)squares+=(normalized(n)-mean)**2;
 const variance=squares/divisor;
 const result=name==='STABW'||name==='STABWN'?Math.sqrt(variance)*scale:variance*scale*scale;
 if(!Number.isFinite(result))throw Error('#ZAHL!');
 return result;
}

// Excel counts direct logical values and numeric text but ignores them
// in references. Keep the argument origin until after coercion.
export function aggregate030(name,args,numeric,reduce){
 const numbers=[];
 for(const arg of args){
  const value=arg();
  if(Array.isArray(value)){
   for(const cell of value)if(typeof cell==='number')numbers.push(cell);
  }else if(typeof value==='number')numbers.push(value);
  else if(!arg.reference){
   if(typeof value==='boolean')numbers.push(Number(value));
   else if(typeof value==='string'&&numeric(value.trim())){
    const number=Number(value.trim().replace(',','.'));
    if(!Number.isFinite(number))throw Error('#ZAHL!');
    numbers.push(number);
   }else if(name!=='ANZAHL')throw Error('#WERT!');
  }
 }
 if(name==='SUMME'||name==='MITTELWERT'){
  const sum=accumulator();
  for(const n of numbers)sum.add(n);
  return sum.result(name==='MITTELWERT');
 }
 return reduce?reduce(numbers):dispersion(name,numbers);
}

// AND and OR ignore empty or text cells in references, including ranges.
// Evaluate every argument so a later cell error still reaches the caller.
export function logical030(name,args){
 if(!args.length)throw Error('#FORMEL!');
 const all=name==='UND';
 let result=all,seen=false;
 for(const arg of args){
  const value=arg(),range=Array.isArray(value);
  for(const item of range?value:[value]){
   if(typeof item==='string'){
    if(range||arg.reference)continue;
    throw Error('#WERT!');
   }
   if(typeof item!=='number'&&typeof item!=='boolean')throw Error('#WERT!');
   seen=true;
   result=all?result&&Boolean(item):result||Boolean(item);
  }
 }
 if(!seen)throw Error('#WERT!');
 return result;
}

// Structural edits move absolute and relative A1 references alike. Only
// recognise the bounded grammar handled by Calc. Reject unfamiliar syntax
// before replacing any sheet, rather than silently leaving stale addresses.
const addressParts=/^(\$?)([A-Z])(\$?)([1-9]\d?|1\d\d|200)$/i;
const sheetScope=/'(?:[^']|'')+'!|[\p{L}_][\p{L}\p{M}\p{N}_.]*!/u;
const addressToken=/\$?[a-z]\$?\d+/;
const expressionToken=new RegExp([
 /"(?:[^"]|"")*"/.source,
 '(?<scope>'+sheetScope.source+')?(?<start>'+addressToken.source+')'+
  '(?:(?<separator>\\s*:\\s*)(?<end>'+addressToken.source+'))?',
 /(?<fn>[\p{L}_][\p{L}\p{N}_.]*)(?=\s*\()/u.source,
 /(?:TRUE|FALSE|WAHR|FALSCH)\b/.source,
 /\d+(?:[.,]\d+)?(?:E[+-]?\d+)?/.source,
 /[\s=<>+*/^%&(),;.-]/.source
].join('|'),'iuy');

function referenceMapper(names,target,parse,invalid,transform){
 return function rewrite(formula,sheet,key){
  if(formula.length>2001)invalid();
  formula=compactScopes(formula);
  let pos=0,result='';
  while(pos<formula.length){
   expressionToken.lastIndex=pos;
   const token=expressionToken.exec(formula);
   if(!token)invalid();
   pos=expressionToken.lastIndex;
   const {scope,start,end,fn}=token.groups;
   if(fn&&/^(?:INDIRECT|INDIREKT|OFFSET|BEREICH\.VERSCHIEBEN)$/i.test(fn))invalid();
   // A colon outside a complete range could otherwise turn two endpoints
   // into independent references during a structural change.
   if(!start){if(token[0]===':')invalid();result+=token[0];continue;}
   const name=fold(scope?unquote(scope):sheet.name);
   if(!names.has(name))invalid();
   const a=parse(start),b=end?parse(end):a;
   if(target&&name!==fold(target.name)){result+=token[0];continue;}
   result+=transform(a,b,sheet,key,token,name);
  }
  if(result.length>2001)invalid();
  return result;
 };
}

// Copies shift every relative coordinate, including on explicitly named
// sheets. Unqualified references resolve on the destination sheet. Prepare
// the whole batch before the caller can overwrite even a single cell.
export function copiedFormulas(sheets,index,source,destination,edits){
 const sheet=sheets[index],names=new Set(sheets.map(s=>fold(s.name)));
 const invalid=()=>{throw Error('Formelbezug nicht unterstützt. Bitte „Werte einfügen“ verwenden.');};
 if(!sheet||names.size!==sheets.length)invalid();
 const dx=destination.left-source.left,dy=destination.top-source.top;
 if(!Number.isInteger(dx)||!Number.isInteger(dy))invalid();
 function translated(key){
  const match=addressParts.exec(key);
  if(!match)invalid();
  const [,fixedCol,col,fixedRow,num]=match;
  const x=col.toUpperCase().charCodeAt(0)+(fixedCol?0:dx);
  const y=Number(num)+(fixedRow?0:dy);
  if(x<65||x>90||y<1||y>200)
   throw Error('Kopierter Bezug '+key+' würde außerhalb von A1 bis Z200 liegen.');
  return fixedCol+String.fromCharCode(x)+fixedRow+y;
 }
 const rewrite=referenceMapper(names,null,translated,invalid,(a,b,owner,key,token)=>{
  const {scope,separator,end}=token.groups;
  return (scope??'')+a+(end?separator+b:'');
 });
 return edits.map(({key,value,literal})=>{
  if(literal||!value?.startsWith('='))return {key,value,literal};
  return {key,value:rewrite(value,sheet,key),literal:false};
 });
}

export function shiftAxis(sheets,index,active,axis,delta){
 const row=axis==='row',limit=row?200:26;
 const target=sheets[index];
 const invalid=()=>{throw Error('Nicht unterstützter Zellbezug. Arbeitsmappe unverändert.');};
 if(!target||!['row','column'].includes(axis)||![1,-1].includes(delta))invalid();
 function parse(key){
  const match=addressParts.exec(key);
  if(!match)invalid();
  const [,fixedCol,col,fixedRow,num]=match;
  return {position:row?Number(num):col.toUpperCase().charCodeAt(0)-64,render(n){
   if(n<1||n>limit)throw Error('Daten oder Bezüge würden außerhalb von A1 bis Z200 liegen.');
   return fixedCol+(row?col:String.fromCharCode(64+n))+fixedRow+(row?n:num);
  }};
 }
 const pivot=parse(active).position;
 const moved=n=>n<pivot?n:n+delta;
 const names=new Set(sheets.map(s=>fold(s.name)));
 if(names.size!==sheets.length)invalid();
 const rewrite=referenceMapper(names,target,parse,invalid,(a,b,sheet,key,token)=>{
   const {scope,separator,end}=token.groups;
   if(delta<0&&a.position===pivot&&b.position===pivot)
    throw Error(sheet.name+' · '+key+' verweist auf den zu löschenden Bereich. Bitte zuerst die Formel ändern.');
   // If the low end itself is removed, its successor takes that address.
   const edge=(x,y)=>x.render(delta<0&&x.position===pivot&&x.position<y.position?pivot:moved(x.position));
   return (scope??'')+edge(a,b)+(end?separator+edge(b,a):'');
 });
 const next=sheets.map(sheet=>{
  const updated={...sheet};
  const hidden=row?'hiddenRows':'hiddenColumns';
  if(sheet===target&&sheet[hidden]){
   const positions=sheet[hidden].filter(n=>delta>0||n!==pivot).map(moved);
   if(positions.some(n=>n>limit))throw Error('Ein ausgeblendeter Bereich würde außerhalb von A1 bis Z200 liegen.');
   if(positions.length)updated[hidden]=positions;
   else delete updated[hidden];
  }
  for(const field of ['cells','formats','textCells','typography']){
   if(!sheet[field])continue;
   const entries={};
   for(const [key,value] of Object.entries(sheet[field])){
    let dest=key;
    if(sheet===target){
     const address=parse(key);
     if(delta<0&&address.position===pivot)continue;
     dest=address.render(moved(address.position));
    }
    entries[dest]=field==='cells'&&!sheet.textCells?.[key]&&value.startsWith('=')?
     rewrite(value,sheet,key):value;
   }
   updated[field]=entries;
  }
  return updated;
 });
 sheets.splice(0,sheets.length,...next);
}

// Cut and paste. Build a complete replacement before changing
// any cell. A reference following only part of a range would split it.
export function movedCells(sheets,index,source,destination,toIndex=index){
 const origin=sheets[index],target=sheets[toIndex],names=new Set(sheets.map(s=>fold(s.name)));
 const invalid=()=>{throw Error('Zellbezug nicht eindeutig. Arbeitsmappe unverändert.');};
 if(!origin||!target||names.size!==sheets.length)invalid();
 const {top,left,width,height}=source;
 const dx=destination.left-left,dy=destination.top-top;
 if(![top,left,width,height,dx,dy].every(Number.isInteger)||width<1||height<1||
    left<65||top<1||left+width>91||top+height>201||
    left+dx<65||top+dy<1||left+dx+width>91||top+dy+height>201)
  throw Error('Der Zielbereich liegt außerhalb von A1 bis Z200.');
 if(origin===target&&!dx&&!dy)throw Error('Bitte eine andere Zielzelle wählen.');
 const inside=(x,y)=>x>=left&&x<left+width&&y>=top&&y<top+height;
 const overlaps=(x1,y1,x2,y2)=>Math.min(x1,x2)<left+width&&Math.max(x1,x2)>=left&&
  Math.min(y1,y2)<top+height&&Math.max(y1,y2)>=top;
 function parse(key){
  const match=addressParts.exec(key);
  if(!match)invalid();
  const [,fixedCol,col,fixedRow,num]=match,x=col.toUpperCase().charCodeAt(0),y=Number(num);
  return {x,y,moves:inside(x,y),address:fixedCol+String.fromCharCode(x+dx)+fixedRow+(y+dy)};
 }
 const sourceName=fold(origin.name),targetName=fold(target.name);
 const rewrite=referenceMapper(names,null,parse,invalid,(a,b,sheet,key,token,name)=>{
  const {scope,separator,end}=token.groups;
  const relocating=sheet===origin&&parse(key).moves;
  if(name===sourceName){
   if(a.moves&&b.moves){
    // Unqualified references stay local when both formula and data move.
    const prefix=origin===target?(scope??''):relocating&&!scope?'':quote(target.name);
    return prefix+a.address+(end?separator+b.address:'');
   }
   if(overlaps(a.x,a.y,b.x,b.y))
    throw Error(sheet.name+' · '+key+' verweist auf einen nur teilweise verschobenen Bereich.');
   if(origin!==target&&relocating&&!scope)return quote(origin.name)+token[0];
  }
  if(name===targetName&&overlaps(a.x-dx,a.y-dy,b.x-dx,b.y-dy))
   throw Error(sheet.name+' · '+key+' verweist bereits auf das Ziel.');
  return token[0];
 });
 const fields=['cells','formats','textCells','typography'];
 const next=sheets.map(sheet=>{
  const updated={...sheet,cells:{}};
  if(sheet===origin||sheet===target){
   for(const field of fields)if(sheet[field])updated[field]={};
  }
  return updated;
 });
 let found=false;
 for(const [owner,sheet] of sheets.entries()){
  for(const field of fields){
   if(!sheet[field]||sheet!==origin&&sheet!==target&&field!=='cells')continue;
   for(const [key,value] of Object.entries(sheet[field])){
    const point=sheet===origin||sheet===target?parse(key):null;
    const moves=sheet===origin&&point.moves;
    if(!moves&&sheet===target&&inside(point.x-dx,point.y-dy))
     throw Error('Zielzelle '+key+' enthält bereits Daten oder Formatierungen.');
    if(moves)found=true;
    const entries=next[moves?toIndex:owner][field]??={};
    entries[moves?point.address:key]=field==='cells'&&!sheet.textCells?.[key]&&value.startsWith('=')?
     rewrite(value,sheet,key):value;
   }
  }
 }
 if(!found)throw Error('Der ausgewählte Bereich ist leer.');
 return next;
}

// SMALL and LARGE count repeated numbers separately. Filter into a fresh
// array so sorting cannot reorder the range seen by INDEX or a later lookup.
export function rankValue030(name,args){
 if(args.length!==2)throw Error('#FORMEL!');
 const range=args[0](),rank=args[1]();
 if(typeof rank!=='number')throw Error('#WERT!');
 if(!Number.isInteger(rank)||rank<1)throw Error('#ZAHL!');
 const values=Array.isArray(range)?range:[range];
 if(!Array.isArray(range)&&!args[0].reference&&typeof range!=='number')throw Error('#WERT!');
 const numbers=values.filter(Number.isFinite);
 if(rank>numbers.length)throw Error('#ZAHL!');
 numbers.sort((a,b)=>a-b);
 return numbers[name==='KGRÖSSTE'?numbers.length-rank:rank-1];
}

// Shift the decimal point in base 10. Multiplication by a power of ten
// can turn an exact decimal boundary into a fractional value (e.g. 1.15).
// Omit the direction for ROUND. All three forms round the magnitude
// before restoring the sign, including negative half-way cases.
export function directedRound030(value,places,away=null){
 if(!Number.isFinite(value)||!Number.isFinite(places))throw Error('#ZAHL!');
 if(value===0)return 0;
 const digits=Math.trunc(places);
 // Use the shortest round-tripping decimal for ROUND. Converting the
 // binary value straight to 15 digits can round a trailing decimal 5
 // down, e.g. 4.02 - 3.37 is represented as 0.6499999999999995.
 const [mantissa,exponent]=Math.abs(value).toExponential(away===null?undefined:14).split('e');
 const shift=Number(exponent)+digits;
 if(shift>=16||away!==null&&shift>=14)return value;
 let scaled;
 if(shift < -1)scaled=0;
 else if(away===null&&shift<14&&mantissa.length>16){
  // At least one guard digit follows the 15 significant digits.
  const decimal=mantissa.replace('.','');
  const units=Number(decimal.slice(0,15))+Number(decimal[15]>='5');
  scaled=Number(units+'e'+(shift-14));
 }else scaled=Number(mantissa+'e'+shift);
 const units=away===null?Math.round(scaled):away?Math.ceil(scaled)||1:Math.floor(scaled);
 if(!units)return 0;
 const result=Number(units+'e'+(-digits));
 if(!Number.isFinite(result))throw Error('#ZAHL!');
 return Math.sign(value)*result;
}
