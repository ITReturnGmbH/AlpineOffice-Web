const functions={STDEV:'STABW',STDEVP:'STABWN',VAR:'VARIANZ',VARP:'VARIANZEN',LARGE:'KGRÖSSTE',SMALL:'KKLEINSTE',DATE:'DATUM',EDATE:'EDATUM',EOMONTH:'MONATSENDE',WEEKDAY:'WOCHENTAG',YEAR:'JAHR',MONTH:'MONAT',DAY:'TAG',TIME:'ZEIT',HOUR:'STUNDE',MINUTE:'MINUTE',SECOND:'SEKUNDE',LEFT:'LINKS',RIGHT:'RECHTS',MID:'TEIL',LEN:'LÄNGE',UPPER:'GROSS',LOWER:'KLEIN',TRIM:'GLÄTTEN',CLEAN:'SÄUBERN',FIND:'FINDEN',REPLACE:'ERSETZEN',SUBSTITUTE:'WECHSELN',TRUE:'WAHR',FALSE:'FALSCH',NOT:'NICHT',INDEX:'INDEX',MATCH:'VERGLEICH',VLOOKUP:'SVERWEIS',HLOOKUP:'WVERWEIS','COM.MICROSOFT.XLOOKUP':'XVERWEIS',SUM:'SUMME',AVERAGE:'MITTELWERT',MIN:'MIN',MAX:'MAX',COUNT:'ANZAHL',PRODUCT:'PRODUKT',MEDIAN:'MEDIAN',SQRT:'WURZEL',INT:'GANZZAHL',POWER:'POTENZ',ABS:'ABS',ROUND:'RUNDEN',ROUNDUP:'AUFRUNDEN',ROUNDDOWN:'ABRUNDEN',IF:'WENN',IFERROR:'WENNFEHLER',AVERAGEIF:'MITTELWERTWENN',AVERAGEIFS:'MITTELWERTWENNS',COUNTIFS:'ZÄHLENWENNS',SUMIFS:'SUMMEWENNS',COUNTIF:'ZÄHLENWENN',SUMIF:'SUMMEWENN',AND:'UND',OR:'ODER'};
// LibreOffice keeps modern Excel function names as vendor extensions.
// Always write the equivalent standard OpenFormula names.
const english=Object.fromEntries(Object.entries(functions).map(([k,v])=>[v,k]));
Object.assign(functions,{
 'COM.MICROSOFT.STDEV.S':'STABW','COM.MICROSOFT.STDEV.P':'STABWN',
 'COM.MICROSOFT.VAR.S':'VARIANZ','COM.MICROSOFT.VAR.P':'VARIANZEN'
});
const unsupported=()=>Error('Diese Formel kann nicht sicher zwischen Calc und ODS übertragen werden.');

// Match only a complete reference at the current position. Never fold case
// inside a sheet name. OpenFormula uses a dot before each cell address.
const calc=/(?:(?:'((?:[^']|'')+)'|([\p{L}_][\p{L}\p{M}\p{N}_.]*))!)?(\$?[A-Z]\$?[1-9]\d*)(?:\s*:\s*(\$?[A-Z]\$?[1-9]\d*))?/iuy;
const odsSheet=/\$?(?:'(?:[^']|'')+'|[\p{L}_][\p{L}\p{M}\p{N}_]*)/u;
const odsPoint='('+odsSheet.source+')?'+/\.(\$?[A-Z]\$?[1-9]\d*)/.source;
const ods=new RegExp('\\['+odsPoint+'(?::'+odsPoint+')?\\]','iuy');

function odsSheetName(scope){
 const name=scope?.replace(/^\$/,'');
 return name?.startsWith("'")?name.slice(1,-1).replaceAll("''","'"):name;
}
function odsReference([,scope,first,endScope,last]){
 // A repeated sheet must identify the same sheet with the same anchoring.
 // Do not turn a 3D range into an ordinary range on the first sheet.
 const name=odsSheetName(scope);
 if(endScope&&(!scope||scope.startsWith('$')!==endScope.startsWith('$')||
    name!==odsSheetName(endScope)))throw unsupported();
 return reference(name,first,last,false);
}

// Attribute whitespace is normalised by XML. Reject line breaks and tabs
// instead of silently changing a criterion when saving to content.xml.
const literal=/"(?:[^"\x00-\x1f]|"")*"/y;
// Consume the entire exponent before checking the next cell reference.
// Otherwise 1E3 would become 1[.E3] even though Calc evaluated it as 1000.
const other=/(?:COM\.MICROSOFT\.(?:XLOOKUP|(?:VAR|STDEV)\.[SP])|[A-ZÄÖÜß]+)(?=\s*\()|\d+(?:[.,]\d+)?(?:E[+-]?\d+)?|[\s()+*/;=<>-]/iy;

function reference(name,first,last,writing){
 if(name&&(name.length>31||/[\x00-\x1f\\/?*\[\]:]/.test(name)))throw unsupported();
 const sheet=name?"'"+name.replaceAll("'","''")+"'":'';
 const refs=last?[first,last]:[first];
 if(refs.some(s=>Number(s.match(/\d+$/)[0])>200))throw unsupported();
 const range=refs.join(writing?':.':':').toUpperCase();
 if(writing)return '['+(sheet?'$'+sheet:'')+'.'+range+']';
 return (sheet?sheet+'!':'')+range;
}

export function formula(value,writing){
 const prefix=writing?'=':'of:=';
 if(value.length>1024||!value.startsWith(prefix)||!value.slice(prefix.length).trim())throw unsupported();
 const cell=writing?calc:ods;
 let result=writing?'of:=':'=';
 for(let i=prefix.length;i<value.length;){
  if(value[i]==='"'){
   literal.lastIndex=i;
   const match=literal.exec(value);
   if(!match)throw unsupported();
   result+=match[0];
   i=literal.lastIndex;
   continue;
  }
  cell.lastIndex=i;
  const ref=cell.exec(value);
  if(ref){
   if(writing){
    const [,quoted,bare,first,last]=ref;
    result+=reference(quoted?.replaceAll("''","'")??bare,first,last,true);
   }else result+=odsReference(ref);
   i=cell.lastIndex;
   continue;
  }
  other.lastIndex=i;
  const token=other.exec(value)?.[0];
  if(!token)throw unsupported();
  if(/^[A-ZÄÖÜß]/i.test(token)){
   const fn=(writing?english:functions)[token.toUpperCase()];
   if(!fn)throw unsupported();
   result+=fn;
  }else{
   if(!writing&&token.includes(','))throw unsupported();
   result+=token.replace(',','.');
  }
  i=other.lastIndex;
 }
 if(result.length>1024)throw unsupported();
 return result;
}
