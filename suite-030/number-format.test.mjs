import {test} from 'node:test';
import assert from 'node:assert/strict';
import {showNumber,excelFormat,plainNumber,refreshGrid,validTypography,changeTypography} from './number-format.mjs';

const show=(code,value)=>showNumber({formats:{A1:code}},'A1',value,String);
test('number masks affect display only, including zero and negative values',()=>{
 assert.equal(show('0.00',0),'0,00');
 assert.equal(show('0.000',1.1254),'1,125');
 assert.match(show('0.0%',-0.123),/-12,3\s*%/);
 assert.match(show('#,##0.00 "€"',7),/€/);
 for(const text of ['=1+2','00123','#BEZUG!',''])assert.equal(show('0.00',text),text);
 assert.equal(show('0.0000000000',0.125),'0.125');
 assert.equal(excelFormat('constructor'),undefined);
});
test('date masks follow the Excel 1900 calendar without local time shifts',()=>{
 for(const [serial,expected] of [[1,'01.01.1900'],[59,'28.02.1900'],[60,'29.02.1900'],[61,'01.03.1900'],[45292.5,'01.01.2024'],[2958465,'31.12.9999']])
  assert.equal(show('dd.mm.yyyy',serial),expected);
 assert.equal(show('yyyy-mm-dd',45292),'2024-01-01');
 assert.equal(show('dd.mm.yyyy',-1),'########');
});
test('range formatting accepts reversed bounds and rejects invalid input atomically',async()=>{
 const {assignFormat,validFormats}=await import('./number-format.mjs');
 const sheet={cells:{A1:'0.3',B2:'=A1'}};
 assignFormat(sheet,' b2:a1 ','0%');
 assert.deepEqual(sheet.formats,{A1:'0%',A2:'0%',B1:'0%',B2:'0%'});
 assert.ok(validFormats(sheet.formats));
 assert.ok(!validFormats({A1:'Bad'}));
 assert.ok(!validFormats({A201:'0%'}));
 for(const invalid of ['A1:Z201','A0','B1:A1:C1','B2:AA4'])assert.throws(()=>assignFormat(sheet,invalid,'0'));
 assert.equal(sheet.formats.A1,'0%');
 assignFormat(sheet,'A1:B2',undefined);
 assert.deepEqual(sheet,{cells:{A1:'0.3',B2:'=A1'}});
});

test('ODS civil dates bridge the Excel leap-day gap and reject lossy conversions',async()=>{
 const {odsDate,odsSerial}=await import('./number-format.mjs');
 for(const [serial,iso] of [[1,'1900-01-01'],[59,'1900-02-28'],[61,'1900-03-01'],[45292,'2024-01-01'],[2958465,'9999-12-31']]){
  assert.equal(odsDate(serial),iso);
  assert.equal(odsSerial(iso),serial);
  assert.equal(odsSerial(iso+'T00:00:00.000'),serial);
 }
 for(const serial of [60,0,45292.5,NaN,2958466])assert.throws(()=>odsDate(serial));
 for(const iso of ['1899-12-31','1900-02-29','2023-02-29','2024-01-01T10:00:00','2024-01-01Z','2024-13-01',''])assert.throws(()=>odsSerial(iso));
});
test('plain numbers retain locale, sign and precision across language changes',()=>{
 for(const lang of ['de-AT','en-GB','de-AT'])for(const n of [-0,3422.95,1/3])
  assert.equal(plainNumber(n,lang),n.toLocaleString(lang,{useGrouping:false,maximumFractionDigits:12}));
});
test('editing skips unchanged literals and the active draft but updates formula chains',()=>{
 const sheet={cells:{A1:'2',B1:'=A1*2',C1:'=B1+1',D1:'Text'}};
 const fields=new Map(Object.keys(sheet.cells).map(k=>[k,{value:'old',rows:1}]));
 const calls=[];
 const read=k=>{calls.push(k);return {A1:2,B1:4,C1:5,D1:'Text'}[k];};
 refreshGrid(fields,sheet,'A1',read,String,true,fields.get('A1'));
 assert.deepEqual(calls,['B1','C1']);
 assert.equal(fields.get('A1').value,'old');
 assert.equal(fields.get('C1').value,'5');
 refreshGrid(fields,sheet,'A1',read,String,false,null);
 assert.equal(fields.get('A1').value,'2');
 assert.equal(fields.get('D1').value,'Text');
});
test('native text formatting is allowlisted, atomic and independent of data and number formats',()=>{
 const sheet={cells:{A1:'=B1'},formats:{A1:'0%'}},before=structuredClone(sheet);
 for(const map of [[],{A201:{weight:'bold'}},{A1:{size:'-1pt'}},{B1:{family:'url(test)'}},
  {C1:{weight:'fontWeight'}},{D2:{constructor:'x'}},{A1:null}])assert.equal(validTypography(map),false);
 assert.throws(()=>changeTypography(sheet,['A1','B201'],'slant','italic'));
 assert.throws(()=>changeTypography(sheet,['A1'],'size','1000pt'));
 assert.deepEqual(sheet,before);
 changeTypography(sheet,['A1','B1'],'weight','bold');
 changeTypography(sheet,['A1'],'size','14pt');
 assert.equal(validTypography(sheet.typography),true);
 assert.deepEqual(sheet.typography,{A1:{weight:'bold',size:'14pt'},B1:{weight:'bold'}});
 changeTypography(sheet,['A1','B1'],'weight','');
 changeTypography(sheet,['A1'],'size','');
 assert.deepEqual(sheet,before);
});
test('Calc palette preserves contrast and only accepts supported colors and borders',()=>{
 const light=hex=>{
  const [r,g,b]=hex.slice(1).match(/../g).map(pair=>parseInt(pair,16)/255)
   .map(n=>n<=0.04045?n/12.92:((n+0.055)/1.055)**2.4);
  return 0.2126*r+0.7152*g+0.0722*b;
 };
 for(const color of ['#102a43','#164e85','#155838','#822335','#502475']){
  for(const fill of ['#ffffff','#dbeafe','#dcfce7','#fef3c7','#fce7f3']){
   assert.ok(validTypography({A1:{color,fill,border:'1px solid #475569'}}));
   assert.ok((light(fill)+0.05)/(light(color)+0.05)>=4.5,[color,fill].join(' '));
  }
 }
 for(const props of [{color:'#ffffff'},{fill:'url(test)'},{border:'solid'},{fill:'#000000'}])
  assert.equal(validTypography({B1:props}),false);
});
test('returning focus to a newly wrapped cell measures its actual draft without replacing it',()=>{
 const cell={value:'Ein langer Entwurf',style:{},dataset:{},isConnected:true,rows:1,
  offsetHeight:32,clientHeight:30,scrollHeight:30};
 let measure;
 const prior=globalThis.requestAnimationFrame;
 globalThis.requestAnimationFrame=fn=>{measure=fn;};
 try{
  refreshGrid(new Map([['A1',cell]]),{cells:{A1:'old'},typography:{A1:{wrap:'pre-wrap'}}},
   'A1',()=>assert.fail('must not calculate the draft'),String,false,cell);
  measure();
  assert.equal(cell.style.height,'32px');
  cell.scrollHeight=84;
  measure();
  assert.equal(cell.value,'Ein langer Entwurf');
  assert.equal(cell.style.height,'86px');
 }finally{
  if(prior)globalThis.requestAnimationFrame=prior;
  else delete globalThis.requestAnimationFrame;
 }
});

test('civil date and time preserves seconds across the Excel leap-day gap and DST',async()=>{
 const {odsTimestamp,odsDateTime,timestampFormat}=await import('./number-format.mjs');
 for(const day of ['1900-01-01','1900-02-28','1900-03-01','2024-02-29','2024-03-31','2024-10-27','9999-12-31']){
  for(const time of ['00:00:00','00:00:01','02:30:00','12:34:56','23:59:59']){
   const iso=day+'T'+time,serial=odsTimestamp(iso);
   assert.equal(odsDateTime(serial),iso);
   assert.equal(show(timestampFormat,serial),day+' '+time);
   assert.equal(odsTimestamp(iso+'.000'),serial);
  }
 }
 for(const time of ['12:34:56.1','23:59:60','24:00:00','00:60:00','01:02:03Z','00:00:00+02:00'])
  assert.throws(()=>odsTimestamp('2024-01-01T'+time));
 for(const serial of [60.5,0.5,45292.0000001,Infinity,NaN])assert.throws(()=>odsDateTime(serial));
});

test('historical Excel date warning checks typed dates and formulas across sheets',async()=>{
 const {earlyExcelDate,timestampFormat}=await import('./number-format.mjs');
 const sheet={name:'Kalender',cells:{A1:'59',B1:'59',C1:'61',D1:'=59+1'},
  textCells:{B1:true},formats:{A1:'0',B1:'dd.mm.yyyy',C1:'yyyy-mm-dd',D1:timestampFormat}};
 const sheets=[{cells:{}},sheet];
 const evaluate=(cells,key,text,book)=>{
  assert.equal(book,sheets);
  return key==='D1'?60:Number(cells[key]);
 };
 assert.equal(earlyExcelDate(sheets,evaluate),'Kalender · D1');
 delete sheet.cells.D1;
 assert.equal(earlyExcelDate(sheets,evaluate),undefined);
 sheet.cells.C1='59.5';
 assert.equal(earlyExcelDate(sheets,evaluate),'Kalender · C1');
});

test('clock times round-trip every whole second without wrapping durations',async()=>{
 const {clockSerial,clockText,clockFormat}=await import('./number-format.mjs');
 for(let i=0;i<86400;i++){
  const value=i/86400;
  assert.equal(clockSerial(clockText(value,true)),value);
 }
 for(const [duration,expected] of [['PT0S','00:00:00'],['PT5H','05:00:00'],['PT7M','00:07:00'],
   ['PT1H2M3.000S','01:02:03'],['PT23H59M59S','23:59:59']])
  assert.equal(show(clockFormat,clockSerial(duration)),expected);
 for(const invalid of ['PT','PT24H','PT60M','PT60S','P1D','-PT1H','PT1.1S','12:00:00',null])
  assert.throws(()=>clockSerial(invalid));
 for(const invalid of [NaN,Infinity,-1/86400,1,1.5,0.5/86400]){
  assert.throws(()=>clockText(invalid));
  if(Number.isFinite(invalid))assert.equal(show(clockFormat,invalid),'########');
 }
});

test('desktop XLSX precision is restored only for whole-second clock values',async()=>{
 const {clockFormat,excelNumber}=await import('./number-format.mjs');
 for(let i=0;i<86400;i++){
  const value=i/86400,stored=Number(value.toPrecision(15));
  assert.equal(excelNumber(stored,clockFormat),value);
  assert.equal(excelNumber(stored,'0.000'),stored);
 }
 for(const v of [0.524259259259258,1.5,0.5/86400,-0.01,1-Number.EPSILON])
  assert.equal(excelNumber(v,clockFormat),v);
});

test('desktop ISO masks and timestamp seconds survive XLSX precision without rounding other values',async()=>{
 const {timestampFormat,importedFormat,excelNumber}=await import('./number-format.mjs');
 assert.equal(importedFormat('yyyy\\-mm\\-dd'),'yyyy-mm-dd');
 assert.equal(importedFormat('yyyy\\-mm\\-dd\\ hh:mm:ss'),timestampFormat);
 assert.equal(importedFormat('yyyy\\-mm\\-dd\\ hh:mm:ss.000'),undefined);
 for(const day of [1,45351,2958465]){
  for(let i=0;i<86400;i++){
   const value=day+i/86400,stored=Number(value.toPrecision(15));
   assert.equal(excelNumber(stored,timestampFormat),value);
   assert.equal(excelNumber(stored,'yyyy-mm-dd'),stored);
  }
 }
 for(const v of [60.123456789,45351.9999884258,45351+0.5/86400,45351.99999999999,2958466.5])
  assert.equal(excelNumber(v,timestampFormat),v);
});

test('grid discards its shared range cache before the next edit',()=>{
 const sheet={cells:{A1:'2',B1:'=A1',C1:'=A1'}};
 const fields=new Map(Object.keys(sheet.cells).map(k=>[k,{value:'',rows:1}]));
 const calls=[];
 const read=(key,cache)=>{calls.push(cache);return 2;};
 for(let i=0;i<2;i++)refreshGrid(fields,sheet,'A1',read,String,true,fields.get('A1'));
 assert.equal(calls.length,4);
 assert.equal(calls[0],calls[1]);
 assert.notEqual(calls[1],calls[2]);
 assert.equal(calls[2],calls[3]);
});

test('cell border choices reject duplicate sides, unknown CSS and noncanonical order',()=>{
 const sheet={};
 for(const border of ['left','right top','left right bottom','1px solid #475569']){
  changeTypography(sheet,['A1','B2'],'border',border);
  assert.ok(validTypography(sheet.typography));
  assert.equal(sheet.typography.B2.border,border);
 }
 const before=structuredClone(sheet);
 for(const border of ['top top','bottom left','left right top bottom','top; color:red','diagonal']){
  assert.equal(validTypography({A1:{border}}),false);
  assert.throws(()=>changeTypography(sheet,['A1'],'border',border));
  assert.deepEqual(sheet,before);
 }
 changeTypography(sheet,['A1','B2'],'border','');
 assert.equal(sheet.typography,undefined);
});
