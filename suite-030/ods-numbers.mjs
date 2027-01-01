import {borderSides,borderValue,cellEdges,clockFormat,clockText,validTypography,excelFormat,formatCode,formatSpec,odsDate,odsDateTime,showNumber} from './number-format.js';

const ns='urn:oasis:names:tc:opendocument:xmlns:';
export const number=ns+'datastyle:1.0',style=ns+'style:1.0';
const literal=value=>'<number:text>'+value+'</number:text>';
const symbols={euro:'€',dollar:'$'};
const currencies={euro:'EUR',dollar:'USD'};
const dateParts={y:'year',m:'month',d:'day'};
function dataStyle(code,spec){
 if(spec.time||spec.kind==='clock'){
  const time=['hours','minutes','seconds'].map(tag=>'<number:'+tag+' number:style="long"/>').join(literal(':'));
  if(spec.kind==='clock')return ['time',time];
  const date=dataStyle('yyyy-mm-dd',{kind:'date'})[1];
  return ['date',date+literal(' ')+time];
 }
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

export const fo=ns+'xsl-fo-compatible:1.0';
const svg=ns+'svg-compatible:1.0';
function textStyle(data){
 if(!data)return '';
 // Never interpolate arbitrary CSS from a project into XML.
 if(!validTypography({A1:data}))throw Error('Ungültige Zellgestaltung.');
 const {align,weight,slant,underline,size,family,color,fill,border}=data;
 const direction=align==='left'?'start':align==='right'?'end':align;
 const cell=[data.wrap&&'fo:wrap-option="wrap"',direction&&'style:text-align-source="fix"',fill&&'fo:background-color="'+fill+'"',
  ...((cellEdges(border).length===4)?['fo:border="0.75pt solid #475569"']:
   cellEdges(border).map(side=>'fo:border-'+side+'="0.75pt solid #475569"'))].filter(Boolean);
 const paragraph=(cell.length?'<style:table-cell-properties '+cell.join(' ')+'/>':'')+
  (direction?'<style:paragraph-properties fo:text-align="'+direction+'"/>':'');
 const attrs=[
  color&&'fo:color="'+color+'"',
  weight&&'fo:font-weight="bold"',slant&&'fo:font-style="italic"',
  underline&&'style:text-underline-style="solid" style:text-underline-type="single"',
  size&&'fo:font-size="'+size+'"',family&&'style:font-name="'+family+'"'
 ].filter(Boolean);
 return paragraph+(attrs.length?'<style:text-properties '+attrs.join(' ')+'/>':'');
}

function readTextStyle(node,faces){
 const result={};
 function add(key,value){
  if(value&&validTypography({A1:{[key]:value}}))result[key]=value;
 }
 for(const part of node.children){
  if(part.namespaceURI!==style)continue;
  if(part.localName==='paragraph-properties'){
   const align=part.getAttributeNS(fo,'text-align');
   add('align',align==='start'?'left':align==='end'?'right':align);
  }
  if(part.localName==='table-cell-properties'){
   if(part.getAttributeNS(fo,'wrap-option')==='wrap')result.wrap='pre-wrap';
   add('fill',part.getAttributeNS(fo,'background-color')?.toLowerCase());
   // LibreOfficeDev 26.8 writes a thin XLSX edge as 0.74pt.
   const border=part.getAttributeNS(fo,'border')?.toLowerCase();
   const sides=borderSides.filter(side=>{
    const value=part.getAttributeNS(fo,'border-'+side)?.toLowerCase()??border;
    return ['0.74pt solid #475569','0.75pt solid #475569'].includes(value);
   });
   add('border',borderValue(sides));
  }
  if(part.localName!=='text-properties')continue;
  add('color',part.getAttributeNS(fo,'color')?.toLowerCase());
  add('weight',part.getAttributeNS(fo,'font-weight'));
  add('slant',part.getAttributeNS(fo,'font-style'));
  if(part.getAttributeNS(style,'text-underline-style')==='solid')result.underline='underline';
  add('size',part.getAttributeNS(fo,'font-size'));
  const name=part.getAttributeNS(style,'font-name');
  add('family',faces.get(name)??part.getAttributeNS(fo,'font-family')??name);
 }
 if(Object.keys(result).length)return result;
}

export function odsFormats(){
 const numbers=new Map(),styles=new Map(),families=new Set();
 function cellStyle(data,code){
  const spec=formatSpec(code);
  if(!data&&!spec)return '';
  const text=textStyle(data);
  if(data?.family)families.add(data.family);
  if(spec&&!numbers.has(code)){
   const [kind,body]=dataStyle(code,spec);
   const id='N'+(numbers.size+1),tag='number:'+kind+'-style';
   numbers.set(code,{id,xml:'<'+tag+' style:name="'+id+'">'+body+'</'+tag+'>'});
  }
  const value=spec?' style:data-style-name="'+numbers.get(code).id+'"':'';
  const key=value+text;
  if(!styles.has(key)){
   const id='ce'+(styles.size+1);
   styles.set(key,{id,xml:'<style:style style:name="'+id+'" style:family="table-cell"'+value+'>'+text+'</style:style>'});
  }
  return 'table:style-name="'+styles.get(key).id+'" ';
 }
 return {
  empty(data){return cellStyle(data);},
  faces(){
   if(!families.size)return '';
   return '<office:font-face-decls xmlns:svg="'+svg+'">'+[...families].map(f=>
    '<style:font-face style:name="'+f+'" svg:font-family="'+f+'"/>').join('')+'</office:font-face-decls>';
  },
  cell(sheet,key,value){
   const formula=!sheet.textCells?.[key]&&sheet.cells?.[key]?.startsWith('=');
   const code=typeof value==='number'||formula?sheet.formats?.[key]:undefined,spec=formatSpec(code);
   const prefix=cellStyle(sheet.typography?.[key],code);
   if(typeof value==='boolean')return {attributes:prefix+'office:value-type="boolean" office:boolean-value="'+value+'"',label:value?'WAHR':'FALSCH'};
   if(typeof value!=='number')return {attributes:prefix+'office:value-type="string"',label:String(value)};
   if(!Number.isFinite(value))throw Error('Ungültiger Zahlenwert in '+key);
   const plain='office:value-type="float" office:value="'+value+'"';
   if(!spec)return {attributes:prefix+plain,label:String(value)};
   const money=currencies[spec.kind];
   let attributes=plain;
   if(spec.kind==='clock')attributes='office:value-type="time" office:time-value="'+clockText(value,true)+'"';
   if(spec.kind==='date')attributes='office:value-type="date" office:date-value="'+(spec.time?odsDateTime(value):odsDate(value))+'"';
   if(spec.kind==='percent')attributes='office:value-type="percentage" office:value="'+value+'"';
   if(money)attributes='office:value-type="currency" office:currency="'+money+'" office:value="'+value+'"';
   return {attributes:prefix+attributes,label:showNumber(sheet,key,value,String)};
  },
  xml(){return [...numbers.values(),...styles.values()].map(item=>item.xml).join('');}
 };
}

function readStyle(node){
 if(node.childElementCount>12)return;
 const parts=Array.from(node.children).filter(n=>n.namespaceURI===number);
 if(node.localName==='date-style'||node.localName==='time-style'){
  let mask='';
  for(const part of parts){
   if(part.localName==='text'){mask+=part.textContent;continue;}
   if(['hours','minutes','seconds'].includes(part.localName)){
    if(part.getAttributeNS(number,'style')!=='long'||Number(part.getAttributeNS(number,'decimal-places')))return;
    mask+=part.localName[0].repeat(2);
    continue;
   }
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
 const data=new Map(),cells=new Map(),faces=new Map(),texts=new Map();
 for(const xml of documents){
  for(const node of xml.getElementsByTagNameNS(style,'font-face')){
   const name=node.getAttributeNS(style,'name'),family=node.getAttributeNS(svg,'font-family');
   if(name&&family)faces.set(name,family);
  }
 }
 for(const xml of documents){
  for(const node of xml.getElementsByTagNameNS(number,'*')){
   const name=node.getAttributeNS(style,'name');
   if(name&&node.localName.endsWith('-style'))data.set(name,readStyle(node));
  }
  for(const node of xml.getElementsByTagNameNS(style,'style')){
   const name=node.getAttributeNS(style,'name');
   if(name&&node.getAttributeNS(style,'family')==='table-cell'){
    cells.set(name,node.getAttributeNS(style,'data-style-name'));
    texts.set(name,readTextStyle(node,faces));
   }
  }
 }
 return {texts,mask(name,type,currency){
  const mask=data.get(cells.get(name)),spec=formatSpec(mask);
  if(type==='time')return clockFormat;
  if(type==='date')return spec?.kind==='date'?mask:'yyyy-mm-dd';
  if(type==='percentage')return spec?.kind==='percent'?mask:'0.00%';
  if(type==='currency'){
   const kind=currency==='EUR'?'euro':currency==='USD'?'dollar':undefined;
   if(!kind)return;
   return spec?.kind===kind?mask:formatCode(kind,spec?.digits??2);
  }
  if(type==='string'||type==='boolean'||type==='float'&&spec?.kind!=='date')return mask;
 }};
}
