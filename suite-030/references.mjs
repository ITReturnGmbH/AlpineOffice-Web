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

export function tokens030(source,lex){
 if(!source.includes('!'))return lex(source);
 return segments(source,lex,name=>[{sheet:name}]).flat();
}

export function translate030(source,translate,exportNames){
 if(!source.includes('!'))return translate(source);
 return segments(source,translate,name=>{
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
export function checkRemoval(sheets,index){
 dependencies(sheets,index);
}
export function nextName030(sheets,prefix){
 let n=sheets.length+1;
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

export function calculate030(sheets,cells,address,parse,numeric){
 const memo=new Map(),active=new Set(),indices=new Map();
 const start=sheets.findIndex(s=>s.cells===cells);
 function evaluate(index,key){
  if(index<0)throw Error('#BEZUG!');
  const id=index+':'+key;
  if(memo.has(id))return memo.get(id);
  if(active.has(id))throw Error('#KREIS!');
  if(active.size>=100)throw Error('#LIMIT!');
  const sheet=sheets[index],raw=sheet.cells[key]??'';
  if(sheet.textCells?.[key])return raw;
  if(!raw.startsWith('='))return numeric(raw.trim())?Number(raw.trim().replace(',','.')):raw;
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
   });
   if(Array.isArray(result))throw Error('#WERT!');
   if(typeof result==='number'&&!Number.isFinite(result))throw Error('#ZAHL!');
   memo.set(id,result);
   return result;
  }finally{active.delete(id);}
 }
 try{return evaluate(start,address);}
 catch(e){return /^#/.test(e.message)?e.message:'#FORMEL!';}
}
