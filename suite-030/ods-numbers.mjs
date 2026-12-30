import {excelFormat,formatCode,formatSpec,odsDate,showNumber} from './number-format.js';

const ns='urn:oasis:names:tc:opendocument:xmlns:';
export const number=ns+'datastyle:1.0',style=ns+'style:1.0';
const literal=value=>'<number:text>'+value+'</number:text>';
const symbols={euro:'€',dollar:'$'};
const currencies={euro:'EUR',dollar:'USD'};
const dateParts={y:'year',m:'month',d:'day'};
function dataStyle(code,spec){
 if(spec.kind==='date'){
  const parts=code.match(/y+|m+|d+|[-./]/g);
  return ['date',parts.map(part=>{
   const name=dateParts[part[0]];
   if(!name)return literal(part);
   const length=part.length===(name==='year'?4:2)?'long':'short';
   return '<number:'+name+' number:style="'+length+'"/>';
  }).join('')];
 }
 const {kind,digits}=spec;
 const symbol=symbols[kind];
 const grouped=kind==='group'||symbol;
 const value='<number:number number:min-integer-digits="1" number:decimal-places="'+digits+'"'+(grouped?' number:grouping="true"':'')+'/>';
 if(kind==='percent')return ['percentage',value+literal('%')];
 if(!symbol)return ['number',value];
 const money='<number:currency-symbol number:language="'+(kind==='euro'?'de':'en')+'" number:country="'+(kind==='euro'?'AT':'US')+'">'+symbol+'</number:currency-symbol>';
 return ['currency',kind==='euro'?value+literal(' ')+money:money+value];
}

export function odsFormats(){
 const styles=new Map();
 return {
  cell(sheet,key,value){
   if(typeof value==='boolean')return {attributes:'office:value-type="boolean" office:boolean-value="'+value+'"',label:value?'WAHR':'FALSCH'};
   if(typeof value!=='number')return {attributes:'office:value-type="string"',label:String(value)};
   if(!Number.isFinite(value))throw Error('Ungültiger Zahlenwert in '+key);
   const code=sheet.formats?.[key],spec=formatSpec(code);
   const plain='office:value-type="float" office:value="'+value+'"';
   if(!spec)return {attributes:plain,label:String(value)};
   if(!styles.has(code)){
    const [kind,body]=dataStyle(code,spec);
    const id=styles.size+1;
    const tag='number:'+kind+'-style';
    const xml='<'+tag+' style:name="N'+id+'">'+body+'</'+tag+'>'+
     '<style:style style:name="ce'+id+'" style:family="table-cell" style:data-style-name="N'+id+'"/>';
    styles.set(code,{id,xml});
   }
   const money=currencies[spec.kind];
   let attributes=plain;
   if(spec.kind==='date')attributes='office:value-type="date" office:date-value="'+odsDate(value)+'"';
   if(spec.kind==='percent')attributes='office:value-type="percentage" office:value="'+value+'"';
   if(money)attributes='office:value-type="currency" office:currency="'+money+'" office:value="'+value+'"';
   return {attributes:'table:style-name="ce'+styles.get(code).id+'" '+attributes,label:showNumber(sheet,key,value,String)};
  },
  xml(){return [...styles.values()].map(item=>item.xml).join('');}
 };
}

function readStyle(node){
 if(node.childElementCount>12)return;
 const parts=Array.from(node.children).filter(n=>n.namespaceURI===number);
 if(node.localName==='date-style'){
  let mask='';
  for(const part of parts){
   if(part.localName==='text'){mask+=part.textContent;continue;}
   if(!['day','month','year'].includes(part.localName))return;
   const long=part.getAttributeNS(number,'style')==='long';
   mask+=part.localName[0].repeat((long?2:1)*(part.localName==='year'?2:1));
  }
  return excelFormat(mask);
 }
 const digits=parts.find(n=>n.localName==='number');
 const decimals=digits?.getAttributeNS(number,'decimal-places');
 if(!decimals||!/^\d$/.test(decimals)||Number(decimals)>6)return;
 const decoration=parts.filter(n=>['text','currency-symbol'].includes(n.localName)).map(n=>n.textContent).join('').trim();
 let kind;
 if(node.localName==='percentage-style')kind='percent';
 else if(decoration==='€')kind='euro';
 else if(decoration==='$')kind='dollar';
 else if(!decoration&&node.localName==='number-style')kind=digits.getAttributeNS(number,'grouping')==='true'?'group':'number';
 return kind&&formatCode(kind,Number(decimals));
}

// LibreOffice often stores cell styles in content.xml, the corresponding
// number definitions in styles.xml, and applies them through column defaults.
export function readFormats(...documents){
 const data=new Map(),cells=new Map();
 for(const xml of documents){
  for(const node of xml.getElementsByTagNameNS(number,'*')){
   const name=node.getAttributeNS(style,'name');
   if(name&&node.localName.endsWith('-style'))data.set(name,readStyle(node));
  }
  for(const node of xml.getElementsByTagNameNS(style,'style')){
   const name=node.getAttributeNS(style,'name');
   if(name&&node.getAttributeNS(style,'family')==='table-cell')cells.set(name,node.getAttributeNS(style,'data-style-name'));
  }
 }
 return (name,type,currency)=>{
  const mask=data.get(cells.get(name)),spec=formatSpec(mask);
  if(type==='date')return spec?.kind==='date'?mask:'yyyy-mm-dd';
  if(type==='percentage')return spec?.kind==='percent'?mask:'0.00%';
  if(type==='currency'){
   const kind=currency==='EUR'?'euro':currency==='USD'?'dollar':undefined;
   if(!kind)return;
   return spec?.kind===kind?mask:formatCode(kind,spec?.digits??2);
  }
  if(type==='float'&&spec?.kind!=='date')return mask;
 };
}
