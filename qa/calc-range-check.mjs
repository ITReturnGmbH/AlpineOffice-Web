// Exercise the formula grammar of the local test build, as in references.test.mjs.
// Compare cached display values with independent evaluations of every formula.
import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {aggregate030,directedRound030,rankValue030,calendar030,text030,logical030,conditional030,lookup030,calculate030,tokens030,qualified030} from '../suite-030/references.mjs';
const dir=new URL('../suite-030/dist/assets/',import.meta.url);
const file=(await readdir(dir)).find(name=>/^index-.*-0213\.js$/.test(name));
const code=await readFile(new URL(file,dir),'utf8');
const start=code.indexOf('var C=`ABCDEFGHIJKLMNOPQRSTUVWXYZ`'),end=code.indexOf('function ae(e,t=',start);
assert.ok(start>0&&end>start);
const evaluate=Function('aggregate030','directedRound030','rankValue030','calendar030','text030','logical030','conditional030','lookup030','calculate030','tokens030','qualified030',
 code.slice(start,end)+';return j')(aggregate030,directedRound030,rankValue030,calendar030,text030,logical030,conditional030,lookup030,calculate030,tokens030,qualified030);
const sheets=[{name:'Nord',cells:{}},{name:"Süd's",cells:{}}];
const keys=[];
for(let i=1;i<=200;i++){
 for(const [index,sheet] of sheets.entries()){
  const source=index?'Nord!':"'Süd''s'!";
  const cells=sheet.cells;
  cells['A'+i]=String(i+index*200);
  cells['B'+i]=String(i%9-3);
  cells['C'+i]=i%4?'Graz':'Wien';
  cells['D'+i]='=A'+i+'+B'+i;
  const expressions=[
   'SUMME(A1:B200)','INDEX(A1:B200;'+i+';2)','MEDIAN(B1:B200)',
   'MITTELWERTWENNS(B1:B200;C1:C200;"Wien";A1:A200;">0")',
   'SUMMEWENN(C1:C200;"G*";B1:B200)','ZÄHLENWENN(C1:C200;"Graz")',
   'SUMME('+source+'A1:B200)','SUMME(D1:D20)','SUMME('+source+'D1:D20)',
   'WENN(1=1;MIN(A1:B200);SUMME(Fehlt!A1:B200))',
   'SVERWEIS(A'+i+';A1:B200;2;0)','WENNFEHLER(SUMME(Fehlt!A1:B200);42)',
   'SUMME(A200:B1)','SUMME(A1:B200)+SUMME('+source+'A1:B200)',
   'ANZAHL(A1:B200)','MITTELWERT(B1:B200)','SUMME(Q1:Q1)',
   'AUFRUNDEN(SUMME(A1:A200)/3;2)','ABRUNDEN(-SUMME('+source+'A1:A200)/3;2)',
   'KGRÖSSTE(A1:A200;'+i+')',
   'SUMME(B1:B200;WAHR();A'+i+'>200)','ANZAHL(C1:C200;FALSCH();A'+i+'>200)'
  ];
  for(const [n,expr] of expressions.entries()){
   const key=String.fromCharCode(69+n)+i;
   cells[key]='='+expr;
   if(!index)keys.push(key);
  }
 }
}
let count=0;
for(const step of [0,1,2]){
 if(step===1){sheets[0].cells.A3='=-1';sheets[1].cells.B2='=D2';}
 if(step===2){sheets[0].cells.A3='4';sheets[1].cells.B2='7';keys.reverse();}
 for(const {cells} of sheets){
  const ranges={values:new Map(),remaining:40000};
  for(const key of keys){
   const expected=evaluate(cells,key,{},sheets);
   const actual=evaluate(cells,key,{},sheets,false,ranges);
   assert.equal(actual,expected,step+'/'+key);
   if(key==='M1'&&step===1&&cells===sheets[0].cells)assert.equal(actual,'#KREIS!');
   if(key==='K1'&&step===0)assert.equal(actual,cells===sheets[0].cells?60295:20295);
   if(step===0){
    const north=cells===sheets[0].cells;
    if(key==='V1')assert.equal(actual,north?6700:20033.34);
    if(key==='W1')assert.equal(actual,north?-20033.33:-6700);
    if(key==='X1')assert.equal(actual,north?200:400);
    if(key==='Y1')assert.equal(actual,north?196:197);
    if(key==='Z1')assert.equal(actual,2);
   }
   if(key==='P1')assert.equal(actual,42);
   count++;
  }
  assert.ok(ranges.values.size>0);
  console.log('PASS',step,count,'comparisons, ranges',ranges.values.size);
 }
}
