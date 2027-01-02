import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {rectangle} from './delimited.mjs';
import {checkVisibility,aggregate030,directedRound030,rankValue030,calendar030,text030,logical030,conditional030,lookup030,xlookup030,calculate030,tokens030,qualified030,translate030,duplicateSheet,renameReferences,checkRemoval,nextName030,shiftAxis,movedCells,copiedFormulas} from './references.mjs';

// Exercise exactly the formula grammar shipped in the generated web build.
const dir=new URL('./dist/assets/',import.meta.url);
const file=(await readdir(dir)).find(name=>/^index-.*-0213\.js$/.test(name));
const code=await readFile(new URL(file,dir),'utf8');
const start=code.indexOf('var C=`ABCDEFGHIJKLMNOPQRSTUVWXYZ`'),end=code.indexOf('function ae(e,t=',start);
assert.ok(start>0&&end>start);
const evaluate=Function('aggregate030','directedRound030','rankValue030','calendar030','text030','logical030','conditional030','lookup030','xlookup030','calculate030','tokens030','qualified030',code.slice(start,end)+';return j')(aggregate030,directedRound030,rankValue030,calendar030,text030,logical030,conditional030,lookup030,xlookup030,calculate030,tokens030,qualified030);
function sample(){
 const sheets=[{name:'Bericht',cells:{}},{name:"O'Brien & Co",cells:{A1:'3',A2:'5'}},{name:'Büro',cells:{A1:'7'}}];
 const read=expr=>{
  sheets[0].cells.D1=expr;
  return evaluate(sheets[0].cells,'D1',{},sheets);
 };
 return {sheets,read};
}
test('local and external cells share arithmetic, ranges and lazy conditions',()=>{
 const {read,sheets}=sample();
 assert.equal(read("=SUMME('O''Brien & Co'!$A$1:A2)+Büro!A1"),15);
 assert.equal(read('=WENN(1=1;BÜRO!A1;Fehlt!Z1)'),7);
 assert.equal(read('=WENNFEHLER(Fehlt!A1;17)'),17);
 assert.equal(read('=Büro!A201'),'#BEZUG!');
 assert.equal(read('=Fehlt!A1'),'#BEZUG!');
 assert.equal(read('="Büro!A1"'),'Büro!A1');
 sheets[2].cells.A1='=Bericht!D1';
 assert.equal(read('=Büro!A1'),'#KREIS!');
 assert.equal(read('=WENNFEHLER(Büro!A1;0)'),'#KREIS!');
});
test('rename preserves strings, apostrophes, typed text and dependencies',()=>{
 const {read,sheets}=sample();
 sheets[0].cells={A1:'=Büro!A1',A2:'="Büro!A1"',A3:'=Büro!A1'};
 sheets[0].textCells={A3:true};
 assert.throws(()=>checkRemoval(sheets,2),/Bericht · A1/);
 renameReferences(sheets,2,"Büro's Zahlen");
 assert.equal(sheets[0].cells.A1,"='Büro''s Zahlen'!A1");
 assert.equal(sheets[0].cells.A2,'="Büro!A1"');
 assert.equal(sheets[0].cells.A3,'=Büro!A1');
 assert.equal(read('=A1'),7);
 delete sheets[0].cells.A1;
 checkRemoval(sheets,2);
 assert.equal(nextName030([{name:'Tabelle 2'}],'Tabelle '),'Tabelle 3');
});
test('translated Excel names are insulated from formula and constant mapping',()=>{
 assert.equal(translate030('SUM(SUM!A1)',s=>s.replaceAll('SUM','SUMME')),"SUMME('SUM'!A1)");
 assert.throws(()=>translate030("'[other.xlsx]Sheet'!A1",s=>s),/BEZUG/);
});

test('INDEX, VERGLEICH and exact SVERWEIS use two-dimensional ranges and the first match',()=>{
 const {sheets,read}=sample();
 Object.assign(sheets[0].cells,{A1:'Wien',A2:'Graz',A3:'Graz',B1:'11',B2:'22',B3:'33'});
 assert.equal(read('=SVERWEIS("graz";A1:B3;2;FALSCH)'),22);
 assert.equal(read('=SVERWEIS("G*";A1:B3;2;0)'),22);
 assert.equal(read('=INDEX(A1:B3;VERGLEICH("Graz";A1:A3;0);2)'),22);
 assert.equal(read('=VERGLEICH(22;A2:B2;0)'),2);
 assert.equal(read('=INDEX(A2:B2;2)'),22);
 assert.equal(read('=INDEX(B3:A1;3;2)'),33);
 assert.equal(read("=VERGLEICH(5;'O''Brien & Co'!A1:A2;0)"),2);
 assert.equal(read('=SVERWEIS("Graz";A1:B3;3;0)'),'#BEZUG!');
 assert.equal(read('=SVERWEIS("Graz";A1:B3;2;1)'),'#WERT!');
 assert.equal(read('=VERGLEICH(1;A1:B3;0)'),'#NV');
 assert.equal(read('=VERGLEICH("22";B1:B3;0)'),'#NV');
 assert.equal(read('=WENNFEHLER(SVERWEIS("Salzburg";A1:B3;2;0);9)'),9);
 assert.equal(read('=INDEX(A1:B3;4;1)'),'#BEZUG!');
});

test('conditional totals, wildcard criteria, lookups and nested logic',()=>{
 const {sheets,read}=sample();
 Object.assign(sheets[0].cells,{A1:'Wien',A2:'Graz',A3:'Graz',B1:'11',B2:'22',B3:'33'});
 assert.equal(read('=SUMMEWENN(A1:A3;"Graz";B1:B3)'),55);
 assert.equal(read('=ZÄHLENWENN(A1:A3;"G*")'),2);
 assert.equal(read('=ZÄHLENWENN(B1:B3;">=22")'),2);
 assert.equal(read('=XVERWEIS("Graz";A1:A3;B1:B3)'),22);
 assert.equal(read('=XVERWEIS("Wels";A1:A3;B1:B3;77)'),77);
 assert.equal(read('=WENN(UND(B1>0;ODER(B2=22;B3=0));1;0)'),1);
 assert.equal(read('=WENN(ODER(B1<0;B2=0);1;0)'),0);
 assert.equal(read('=WENN(UND(B1>0;B2=0);1;0)'),0);
});

test('logical references ignore blanks and text but propagate errors',()=>{
 const {sheets,read}=sample();
 Object.assign(sheets[0].cells,{A1:'Wien',A3:'=WAHR()',B1:'=FALSCH()',B3:'Graz'});
 assert.equal(read('=UND(A1:A3)'),true);
 assert.equal(read('=ODER(B1:B3)'),false);
 assert.equal(read('=ODER(B1;A1)'),false);
 assert.equal(read('=UND(A2;Büro!B2;A3)'),true);
 assert.equal(read('=ODER(A1:A2)'),'#WERT!');
 assert.equal(read('=UND("Text";1)'),'#WERT!');
 assert.equal(read('=ODER(1;1/0)'),'#DIV/0!');
});

test('row and column edits adjust qualified ranges, literal cells, formats and absolute references',()=>{
 const {sheets}=sample();
 const source=sheets[1];
 source.cells.B2='=A2';
 source.textCells={B2:true};source.formats={A2:'0.00'};
 source.typography={B2:{weight:'bold'}};
 source.cells.C2='=$A2+A$1';
 sheets[0].cells.A1="=SUMME('O''Brien & Co'!$A$1:A2)+Büro!A1";
 sheets[0].cells.B1='=WENN(A1>0;"A2 ""B2""";"")';
 const before=structuredClone(sheets);
 shiftAxis(sheets,1,'A2','row',1);
 shiftAxis(sheets,1,'A1','column',1);
 assert.equal(sheets[0].cells.A1,"=SUMME('O''Brien & Co'!$B$1:B3)+Büro!A1");
 assert.equal(sheets[0].cells.B1,before[0].cells.B1);
 assert.equal(evaluate(sheets[0].cells,'A1',{},sheets),15);
 assert.equal(sheets[1].cells.D3,'=$B3+B$1');
 assert.equal(sheets[1].cells.C3,'=A2');
 assert.deepEqual(sheets[1].textCells,{C3:true});
 assert.deepEqual(sheets[1].formats,{B3:'0.00'});
 assert.deepEqual(sheets[1].typography,{C3:{weight:'bold'}});
 shiftAxis(sheets,1,'A1','column',-1);
 shiftAxis(sheets,1,'A2','row',-1);
 assert.deepEqual(sheets,before);
});

test('deletion shrinks forward and reverse ranges and removes cells on that axis',()=>{
 const sheets=[{name:'T',cells:{A1:'1',A2:'2',A3:'3',B3:'=SUMME(A1:A3)+SUMME(A3:A1)'}}];
 shiftAxis(sheets,0,'A1','row',-1);
 assert.deepEqual(sheets[0].cells,{A1:'2',A2:'3',B2:'=SUMME(A1:A2)+SUMME(A2:A1)'});
 shiftAxis(sheets,0,'A1','column',1);
 shiftAxis(sheets,0,'C1','column',-1);
 assert.deepEqual(sheets[0].cells,{B1:'2',B2:'3'});
});

test('blocked axis edits are atomic, including references in other sheets and empty formatted cells',()=>{
 for(const [fields,axis,delta] of [
  [{cells:{A1:'1',Z1:'2'}},'column',1],
  [{formats:{A200:'0%'}},'row',1],
  [{cells:{A1:'=INDIREKT("B2")'}},'column',1],
  [{cells:{A1:'=SUMME(A:A)'}},'row',1],
  [{cells:{A1:'=AA1'}},'column',1],
  [{cells:{A1:'=A200'}},'row',1],
  [{cells:{A1:'1'}},'row',-1]
 ]){
  const sheets=[{name:'X',cells:{},...fields},{name:'Y',cells:{A1:'=X!A1'}}];
  const before=structuredClone(sheets);
  assert.throws(()=>shiftAxis(sheets,0,'A1',axis,delta));
  assert.deepEqual(sheets,before);
 }
});

test('inserting and removing an empty axis restores every range boundary',()=>{
 for(const axis of ['row','column']){
  for(const active of ['A1','B2','C3','D4','E5','Z200']){
   const {sheets}=sample();
   sheets[0].cells.D1="=SUMME('O''Brien & Co'!$A$2 : D$4)+'O''Brien & Co'!C3";
   sheets[1].cells.D4='=SUMME($C3:A$1)+WENN(1=2;"A1";B2)';
   const before=structuredClone(sheets);
   shiftAxis(sheets,1,active,axis,1);
   shiftAxis(sheets,1,active,axis,-1);
   assert.deepEqual(sheets,before,axis+' '+active);
  }
 }
});

test('cut moves literals, formulas, flags and styles and retargets absolute and sheet references',()=>{
 const original=[{name:"Graz' Süd",cells:{A1:'7',B1:'=A1+$F$7',A2:'=A1',B2:'012',C1:'=SUMME($A1 : B$2)',C2:'="A1"'},
  formats:{A1:'0.00'},typography:{A1:{weight:'bold'}},textCells:{A2:true,B2:true}},
  {name:'Andere',cells:{A1:"='Graz'' Süd'!$A$1+C7",A2:'=SUMME(A1:B2)'}}];
 const before=structuredClone(original);
 const next=movedCells(original,0,rectangle('B2:A1'),rectangle('C4'));
 assert.deepEqual(original,before);
 assert.deepEqual(next[0].cells,{C4:'7',D4:'=C4+$F$7',C5:'=A1',D5:'012',C1:'=SUMME($C4 : D$5)',C2:'="A1"'});
 assert.deepEqual(next[0].formats,{C4:'0.00'});
 assert.deepEqual(next[0].typography,{C4:{weight:'bold'}});
 assert.deepEqual(next[0].textCells,{C5:true,D5:true});
 assert.deepEqual(next[1].cells,{A1:"='Graz'' Süd'!$C$4+C7",A2:'=SUMME(A1:B2)'});
 assert.deepEqual(movedCells(next,0,rectangle('C4:D5'),rectangle('A1')),before);
});

test('overlapping move reads the whole source before relocating any cell',()=>{
 const sheets=[{name:'Tabelle',cells:{A1:'1',B1:'2',C1:'=A1+B1',F1:'=SUMME(C1:A1)'}}];
 const next=movedCells(sheets,0,rectangle('A1:C1'),rectangle('B1'));
 assert.deepEqual(next[0].cells,{B1:'1',C1:'2',D1:'=B1+C1',F1:'=SUMME(D1:B1)'});
});

test('cut rejects collisions, partial dependencies, dynamic references and out-of-grid targets atomically',()=>{
 for(const extra of [{cells:{A1:'1',D2:'x'}},{formats:{D2:'0.00'}},{typography:{D2:{weight:'bold'}}},
  ...['=SUMME(A1:C3)','=SUMME(A2:B3)','=SUMME(C2:E2)','=INDIREKT("A1")','=Unbekannt!A1','=A201'].map(f=>({cells:{A1:'1',H1:f}}))]){
  const sheets=[{name:'Start',cells:{A1:'1'},...extra}];
  const before=structuredClone(sheets);
  assert.throws(()=>movedCells(sheets,0,rectangle('A1:B2'),rectangle('D2')));
  assert.deepEqual(sheets,before);
 }
 for(const dest of ['A1','Z1','A200']){
  assert.throws(()=>movedCells([{name:'Start',cells:{A1:'1'}}],0,rectangle('A1:B2'),rectangle(dest)));
 }
});

test('copy shifts mixed anchors and both range ends on local and explicitly named sheets',()=>{
 const {sheets}=sample();
 const source=rectangle('E4:D3'),destination=rectangle('F6');
 const entries=[
  {key:'F6',value:'=$A$1+$A2+B$1+B2',literal:false},
  {key:'G6',value:"=SUMME('O''Brien & Co'!b2 : $C$5)+Büro!$A2",literal:false},
  {key:'F7',value:'=WENN(A1="A1 ""B2""";D4;1,25)',literal:false},
  {key:'G7',value:'=A1',literal:true}
 ];
 const before=structuredClone(entries);
 const moved=copiedFormulas(sheets,2,source,destination,entries);
 assert.deepEqual(entries,before);
 assert.deepEqual(moved.map(e=>e.value),[
  '=$A$1+$A5+D$1+D5',"=SUMME('O''Brien & Co'!D5 : $C$5)+Büro!$A5",
  '=WENN(C4="A1 ""B2""";F7;1,25)','=A1'
 ]);
 assert.equal(moved[3].literal,true);
 assert.deepEqual(copiedFormulas(sheets,0,destination,source,moved).map(e=>e.value),
  before.map(e=>e.value.replace('!b2','!B2')));
});
test('copy aborts the whole batch for unresolved, dynamic or out-of-bounds references',()=>{
 const {sheets}=sample();
 for(const formula of ['=Z200','=SUMME(A1:Z3)','=A200','=Z$1','=Büro!Z1','=Fehlt!A1',
  '=INDIREKT("A1")','=OFFSET(A1;1;2)','=A201','=AA1','="open']){
  const entries=[{key:'B2',value:'=A1'},{key:'C2',value:formula}];
  const before=structuredClone(entries);
  assert.throws(()=>copiedFormulas(sheets,0,rectangle('A1:B1'),rectangle('B2'),entries),formula);
  assert.deepEqual(entries,before);
 }
 const entries=[{key:'B2',value:'=$Z$200'},{key:'C2',value:'=Z200',literal:true},{key:'D2',value:undefined}];
 assert.deepEqual(copiedFormulas(sheets,1,rectangle('A1:C1'),rectangle('B2'),entries).map(e=>e.value),
  ['=$Z$200','=Z200',undefined]);
});

test('text formulas preserve zeros, empty results and whole Unicode code points',()=>{
 const {read,sheets}=sample();
 sheets[0].cells.A1='Büro-042';
 assert.equal(read('=LINKS(A1;4)'),'Büro');
 assert.equal(read('=RECHTS(A1;3)'),'042');
 assert.equal(read('=TEIL(A1;2;3)'),'üro');
 assert.equal(read('=LÄNGE(A1)'),8);
 assert.equal(read('=RECHTS("Berg";0)'),'');
 assert.equal(read('=TEIL(A1;15;2)'),'');
 assert.equal(read('=LINKS("🏔Gipfel")'),'🏔');
 assert.equal(read('=LÄNGE("🏔Gipfel")'),7);
 assert.equal(read('=RECHTS("Berg")'),'g');
 assert.equal(read('=LINKS(A1;2,8)'),'Bü');
 assert.equal(read('=TEIL(A1;0;1)'),'#WERT!');
 assert.equal(read('=RECHTS(A1;-1)'),'#WERT!');
 assert.equal(read('=LÄNGE(A1:A2)'),'#WERT!');
 assert.equal(read('=TEIL(A1;1)'),'#FORMEL!');
 assert.equal(read('=WENNFEHLER(LINKS(A1;-2);"leer")'),'leer');
});

test('export distinguishes genuine calculation failures from the same label as text',()=>{
 const {read,sheets}=sample();
 const saved=()=>evaluate(sheets[0].cells,'D1',{},sheets,true);
 assert.equal(read('=1/0'),'#DIV/0!');
 assert.equal(saved(),undefined);
 assert.equal(read('="#DIV/0!"'),'#DIV/0!');
 assert.equal(saved(),'#DIV/0!');
 assert.equal(read('=WENN(1;"=1+2";1/0)'),'=1+2');
 assert.equal(saved(),'=1+2');
 assert.equal(read('=""'),'');
 assert.equal(saved(),'');
});

test('sheet duplication rebinds local ranges, keeps foreign links, literals and independent metadata',()=>{
 const sheets=[{name:"Büro's",cells:{A1:'2',A2:'3',B1:"=SUMME('BÜRO''S'!$A$1:A2)+Daten!A1",
  C1:'="Büro!A1"',D1:"='Büro''s'!A1",E1:'=A1'},textCells:{D1:true},formats:{A1:'0.00'}},
  {name:'Daten',cells:{A1:'5',B1:"='Büro''s'!A1"}},{name:'KOPIE 1',cells:{}}];
 const prior=structuredClone(sheets);
 const copy=duplicateSheet(sheets,0);
 assert.equal(copy.name,'Kopie 2');
 assert.equal(copy.cells.B1,"=SUMME('Kopie 2'!$A$1:A2)+Daten!A1");
 for(const key of ['C1','D1','E1'])assert.equal(copy.cells[key],sheets[0].cells[key]);
 copy.cells.A1='9';copy.formats.A1='0%';
 assert.equal(evaluate(copy.cells,'B1',copy.textCells,[...sheets,copy]),17);
 assert.deepEqual(sheets,prior);
});

test('sheet duplication fails atomically on oversized rewritten formulas',()=>{
 const sheets=[{name:'A',cells:{A1:'1',B1:'=A!A1',C1:'='+Array(300).fill('A!A1').join('+')}}];
 const prior=structuredClone(sheets);
 assert.throws(()=>duplicateSheet(sheets,0),/Formellänge/);
 assert.deepEqual(sheets,prior);
});

test('conditional totals compare both dimensions before matching corresponding cells',()=>{
 const {sheets,read}=sample();
 Object.assign(sheets[0].cells,{A1:'Graz',A2:'Wien',A3:'Graz',B1:'3',B2:'4',B3:'8',C1:'17'});
 assert.equal(read('=SUMMEWENN(A1:A3;"Graz";A1:C1)'),'#WERT!');
 assert.equal(read('=SUMMEWENNS(B1:B3;A1:A3;"G*";B1:B3;">3")'),8);
 assert.equal(read('=ZÄHLENWENNS(A1:A3;"graz";B1:B3;"<=8")'),2);
 assert.equal(read('=SUMMEWENNS(B1:B3;A1:A3;"Linz")'),0);
 assert.equal(read('=ZÄHLENWENNS(B1:C1;">2";A1:A2;"Graz")'),'#WERT!');
 assert.equal(read('=SUMMEWENNS(A1:A3;B1:B3;">0")'),0);
 assert.equal(read('=ZÄHLENWENNS(B1:C1;">3";B1:C1;"<18")'),1);
 assert.equal(read('=SUMMEWENNS(B1;A1;"Graz")'),3);
 assert.equal(read('=ZÄHLENWENNS(A1:A2;B1:B2)'),'#WERT!');
 assert.equal(read('=ZÄHLENWENNS(A1:A2;">0";B1:B2)'),'#FORMEL!');
 assert.equal(read('=SUMMEWENNS(A1:A2)'),'#FORMEL!');
 assert.equal(read('=ZÄHLENWENNS(1;1)'),'#WERT!');
 assert.equal(read('=ZÄHLENWENNS(A1:A3;"Wien";B1:B3;1/0)'),'#DIV/0!');
});

test('cross-sheet moves preserve external dependencies and move all cell properties',()=>{
 const sheets=[
  {name:"Nord's",cells:{A1:'7',A2:'3',B1:'=SUMME($A1:A$2)+D1+West!F1',B2:'=A1',D1:'2',E1:'=$B$1'},
   formats:{A1:'0.00'},typography:{A1:{weight:'bold'}},textCells:{B2:true}},
  {name:'West',cells:{F1:'4',B1:"='Nord''s'!A1"}},
  {name:"Süd's",cells:{A1:'90',A2:'100'}},
  {name:'Bericht',cells:{A1:"=SUMME('Nord''s'!A2:A1)",A2:'="A1"'}}];
 const before=structuredClone(sheets);
 const next=movedCells(sheets,0,rectangle('A1:B2'),rectangle('C4'),2);
 assert.deepEqual(sheets,before);
 assert.deepEqual(next[0].cells,{D1:'2',E1:"='Süd''s'!$D$4"});
 assert.deepEqual(next[2].cells,{A1:'90',A2:'100',C4:'7',C5:'3',D4:"=SUMME($C4:C$5)+'Nord''s'!D1+West!F1",D5:'=A1'});
 assert.deepEqual(next[2].textCells,{D5:true});
 assert.deepEqual(next[2].formats,{C4:'0.00'});
 assert.deepEqual(next[2].typography,{C4:{weight:'bold'}});
 assert.deepEqual(next[3].cells,{A1:"=SUMME('Süd''s'!C5:C4)",A2:'="A1"'});
 assert.equal(next[1].cells.B1,"='Süd''s'!C4");
 assert.equal(evaluate(next[0].cells,'E1',{},next),16);
 assert.equal(evaluate(next[3].cells,'A1',{},next),10);
 assert.throws(()=>checkRemoval(next,0),/D4/);
});

test('same coordinates can move to another sheet in either tab order',()=>{
 for(const index of [0,1]){
  const sheets=[{name:'Ost',cells:{}},{name:'West',cells:{}}];
  sheets[index].cells={A1:'12',B1:'=A1'};
  const next=movedCells(sheets,index,rectangle('A1'),rectangle('A1'),1-index);
  assert.equal(next[1-index].cells.A1,'12');
  assert.equal(next[index].cells.A1,undefined);
  assert.equal(evaluate(next[index].cells,'B1',{},next),12);
 }
});

test('cross-sheet moves refuse occupied or referenced targets and partial or ambiguous ranges',()=>{
 for(const extra of [{formats:{E4:'0.00'}},{typography:{D3:{weight:'bold'}}},{cells:{E4:'7'}},
  ...['=D3','=SUMME(C3:F8)','=SUMME(Ost!A1:A3)','=SUMME(Ost!A1:West!B2)','=INDIREKT("A1")'].map(f=>({cells:{F2:f}}))]){
  const sheets=[{name:'Ost',cells:{A1:'4'}},{name:'West',cells:{},...extra}];
  const before=structuredClone(sheets);
  assert.throws(()=>movedCells(sheets,0,rectangle('A1:B2'),rectangle('D3'),1));
  assert.deepEqual(sheets,before);
 }
});

test('conditional averages count numeric matches only, including zero and negative values',()=>{
 const {sheets,read}=sample();
 Object.assign(sheets[0].cells,{A1:'Graz',A2:'Wien',A3:'Graz',A4:'Graz',A5:'Graz',A6:'Graz',
  B1:'0',B2:'4',B3:'-7',B4:'n/a',B6:'50'});
 sheets[0].textCells={B6:true};
 assert.equal(read('=MITTELWERTWENN(A1:A6;"Graz";B1:B6)'),-3.5);
 assert.equal(read('=MITTELWERTWENN(B1:B3;">=0")'),2);
 assert.equal(read('=MITTELWERTWENNS(B1:B6;A1:A6;"G*";B1:B6;"<0")'),-7);
 assert.equal(read('=MITTELWERTWENNS(B1;A1;"graz")'),0);
 assert.equal(read('=MITTELWERTWENN(A1:A6;"Linz";B1:B6)'),'#DIV/0!');
 assert.equal(read('=MITTELWERTWENNS(B4:B6;A4:A6;"Graz")'),'#DIV/0!');
 assert.equal(read('=WENNFEHLER(MITTELWERTWENN(A1:A6;"Linz";B1:B6);42)'),42);
 assert.equal(read('=MITTELWERTWENN(A1:A2;"Graz";A1:B1)'),'#WERT!');
 assert.equal(read('=MITTELWERTWENNS(A1:A2;B1:B2)'),'#FORMEL!');
 assert.equal(read('=MITTELWERTWENN(5;">2")'),'#WERT!');
});

test('one grid pass shares only literal ranges, preserving sheet identity and dimensions',()=>{
 const {sheets}=sample();
 const cells=sheets[0].cells;
 Object.assign(cells,{A1:'2',A2:'3',B1:'6',B2:'7',C1:'=SUMME(A1:B2)',C2:'=INDEX(A1:B2;2;1)',
  C3:"=SUMME('O''Brien & Co'!A1:A2)",C4:'=SUMME(Büro!A1:A2)',C5:'=SUMME(A1:A2)'});
 const cache={values:new Map(),remaining:10};
 const calc=key=>evaluate(cells,key,{},sheets,false,cache);
 assert.equal(calc('C1'),18);
 assert.equal(calc('C2'),3);
 assert.equal(cache.remaining,6);
 assert.equal(calc('C3'),8);
 assert.equal(calc('C4'),7);
 assert.equal(calc('C5'),5);
 assert.equal(cache.remaining,0);
 assert.equal(cache.values.size,4);
 cells.C6='=SUMME(A2:B2)';
 assert.equal(calc('C6'),10);
 assert.equal(cache.values.size,4);
});

test('formula ranges, repeated references and cycles never leak results across roots',()=>{
 const {sheets}=sample();
 const cells=sheets[0].cells;
 Object.assign(cells,{A1:'=B1+1',B1:'2',C1:'=A1+SUMME(A1:B1)',C2:'=SUMME(A1:B1)',
  C3:'=SUMME(C3:C4)',C4:'=WENNFEHLER(SUMME(C3:C4);42)',C5:'=SUMME(Fehlt!B1:B2)'});
 const cache={values:new Map(),remaining:40000};
 for(const [key,value] of [['C1',8],['C2',5],['C3','#KREIS!'],['C4','#KREIS!'],['C5','#BEZUG!']])
  assert.equal(evaluate(cells,key,{},sheets,false,cache),value,key);
 assert.equal(cache.values.size,0);
});

test('ranges are read once per pass even when explicit text starts with an equals sign',()=>{
 const {sheets}=sample();
 const cells=sheets[0].cells;
 Object.assign(cells,{A2:'=100',B1:'=SUMME(A1:A2)',B2:'=MITTELWERT(A1:A2)'});
 sheets[0].textCells={A2:true};
 let reads=0;
 Object.defineProperty(cells,'A1',{get(){reads++;return '9';}});
 const cache={values:new Map(),remaining:40000};
 for(const key of ['B1','B2'])assert.equal(evaluate(cells,key,{},sheets,false,cache),9);
 assert.equal(reads,1);
 assert.equal(cache.remaining,39998);
 assert.equal(evaluate(cells,'B1',{},sheets,true),9);
 assert.equal(reads,2);
});

test('long dependencies cross sheets, unwind errors and preserve lazy IF branches',()=>{
 const {sheets}=sample();
 const cells=sheets[0].cells,other=sheets[2].cells;
 const read=key=>evaluate(cells,key,{},sheets);
 cells.A1='1';
 for(let i=2;i<=200;i++)cells['A'+i]='=A'+(i-1)+'+1';
 other.A1='=Bericht!A200+1';
 for(let i=2;i<=200;i++)other['A'+i]='=A'+(i-1)+'+1';
 cells.B1='=WENNFEHLER(Büro!A200;17)';
 cells.B2='=WENN(1=1;B1;B2)';
 assert.equal(read('A101'),101);
 assert.equal(read('B2'),400);
 cells.A1='=1/0';
 assert.equal(read('B1'),17);
 assert.equal(read('A200'),'#DIV/0!');
 assert.equal(evaluate(cells,'A200',{},sheets,true),undefined);
 cells.A1='=B1';
 assert.equal(read('B2'),'#KREIS!');
 cells.A1='=WENN(1=1;5;B1)';
 assert.equal(read('B2'),404);
 other.A73='=A74';
 assert.equal(read('B2'),'#KREIS!');
});

test('dependencies at suspension boundaries keep fallback and per-path limits',()=>{
 const {sheets}=sample();
 const cells=sheets[0].cells;
 const read=key=>evaluate(cells,key,{},sheets);
 for(let i=1;i<=200;i++)for(const col of 'ABC')
  cells[col+i]='='+col+(i+1)+'+1';
 cells.A200='=B1+1';cells.B200='=C1+1';cells.C112='=1';
 assert.equal(read('A1'),512);
 cells.C112='=C113+1';cells.C113='=1';
 assert.equal(read('A1'),'#LIMIT!');
 assert.equal(read('A2'),512);
 cells.A32='=WENNFEHLER(A33;5)';cells.A33='=1/0';
 assert.equal(read('A1'),36);
 cells.A33='=A32';assert.equal(read('A1'),'#KREIS!');
 cells.A32='=SUMME(B1:B2)';cells.B1='=5';cells.B2='=6';
 assert.equal(read('A1'),42);
});

test('repeated fallbacks do not expand the same failing dependency twice',()=>{
 const {sheets}=sample(),cells=sheets[0].cells;
 let reads=0;
 Object.defineProperty(cells,'A1',{get(){
  if(++reads>2)throw Error('#LIMIT!');
  return '=1/0';
 }});
 for(let i=2;i<=200;i++)cells['A'+i]='=WENNFEHLER(A'+(i-1)+';A'+(i-1)+')';
 cells.B1='=WENNFEHLER(A200;17)';
 assert.equal(evaluate(cells,'B1',{},sheets),17);
 assert.equal(reads,1);
});

test('calendar formulas normalize leap days, month overflow and fractional times in UTC',()=>{
 const {sheets,read}=sample();
 sheets[2].cells.A1='2024';
 assert.equal(read('=DATUM(Büro!A1;3;0)'),45351);
 assert.equal(read('=TAG(DATUM(2024;2;29)+0,75)'),29);
 assert.equal(read('=MONAT(DATUM(2023;2;29))'),3);
 assert.equal(read('=JAHR(DATUM(2024;0;1))'),2023);
 assert.equal(read('=TAG(DATUM(2024;3;31)+1)'),1);
 assert.equal(read('=DATUM(1900;3;1)'),61);
 assert.equal(read('=DATUM(9999;12;31)'),2958465);
 assert.equal(read('=JAHR(2958465,9)'),9999);
 assert.equal(read('=DATUM(2024;13;1)'),45658);
 assert.equal(read('=DATUM(2024;2;29)-DATUM(2024;2;1)'),28);
});
test('calendar formulas reject ambiguous early dates and invalid arguments',()=>{
 const {read}=sample();
 for(const expr of ['TAG(60,99)','MONAT(0)','JAHR(-1)','JAHR(2958466)','DATUM(1900;2;28)','DATUM(1900;2;29)','DATUM(1900;1;61)','DATUM(24;1;1)','DATUM(9999;13;1)','DATUM(2024;1E20;1)'])
  assert.equal(read('='+expr),'#ZAHL!',expr);
 assert.equal(read('=WENNFEHLER(TAG(60);42)'),42);
 assert.equal(read('=DATUM(2024;1)'),'#FORMEL!');
 assert.equal(read('=JAHR(1;2)'),'#FORMEL!');
 assert.equal(read('=TAG(A1:A2)'),'#WERT!');
 assert.equal(read('=MONAT("2024-01-01")'),'#WERT!');
 assert.equal(read('=JAHR(D1)'),'#KREIS!');
});

test('clock functions recalculate referenced values and wrap time at midnight',()=>{
 const {read,sheets}=sample();
 assert.equal(read('=ZEIT(Büro!A1;0;0)'),7/24);
 assert.equal(read('=ZEIT(23;61;62)'),122/86400);
 assert.equal(read('=ZEIT(24;0;0)'),0);
 assert.equal(read('=ZEIT(0;0;32767)'),32767/86400);
 sheets[2].cells.A1='23';
 assert.equal(read('=STUNDE(DATUM(2024;2;29)+ZEIT(Büro!A1;59;59))'),23);
 assert.equal(read('=MINUTE(ZEIT(0;121;0))'),1);
 assert.equal(read('=SEKUNDE(45351,9999884259)'),59);
 assert.equal(read('=STUNDE(2,5)'),12);
 assert.equal(read('=SEKUNDE(D1)'),'#KREIS!');
 assert.equal(read('=ZEIT(1;0)'),'#FORMEL!');
 assert.equal(read('=SEKUNDE("12:00")'),'#WERT!');
 for(const expr of ['ZEIT(1;0;-1)','ZEIT(1;0;32768)','ZEIT(1,5;0;0)','STUNDE(-1)','MINUTE(2958466)','SEKUNDE(0,5/86400)'])
  assert.equal(read('='+expr),'#ZAHL!',expr);
});

test('each second of the day round-trips alone and in a timestamp',()=>{
 for(let tick=0;tick<86400;tick++){
  const h=Math.floor(tick/3600),m=Math.floor(tick/60)%60,s=tick%60;
  const time=calendar030('ZEIT',[h,m,s]);
  assert.equal(time,tick/86400);
  for(const serial of [time,45351+time,2958465+time]){
   assert.equal(calendar030('STUNDE',[serial]),h);
   assert.equal(calendar030('MINUTE',[serial]),m);
   assert.equal(calendar030('SEKUNDE',[serial]),s);
  }
 }
});

test('ranked values count duplicates, ignore non-numbers and respect references',()=>{
 const {read,sheets}=sample();
 Object.assign(sheets[0].cells,{A1:'-5',B1:'9',A2:'9',B2:'0',A3:'90',A4:'=WAHR()',B4:'=1+1'});
 sheets[0].textCells={A3:true};
 assert.equal(read('=kgrößte(A1:B4;B4)'),9);
 assert.equal(read('=KKLEINSTE(A1:B4;2)'),0);
 assert.equal(read('=KGRÖSSTE(A1:B4;5)'),-5);
 assert.equal(read('=KGRÖSSTE(A1:B4;6)'),'#ZAHL!');
 assert.equal(read("=KKLEINSTE('O''Brien & Co'!A1:A2;2)"),5);
 assert.equal(read('=KGRÖSSTE(A1;1)'),-5);
 assert.equal(read('=KKLEINSTE(A3;1)'),'#ZAHL!');
 assert.equal(read('=WENNFEHLER(KKLEINSTE(A1:B4;0);7)'),7);
 assert.equal(read('=KGRÖSSTE(A1:B4;1,5)'),'#ZAHL!');
 assert.equal(read('=KKLEINSTE(A1:B4;"2")'),'#WERT!');
 assert.equal(read('=KKLEINSTE(A1:B4)'),'#FORMEL!');
 assert.equal(read('=KGRÖSSTE(A1:D4;1)'),'#KREIS!');
});

test('case conversion and whitespace functions distinguish spaces and controls',()=>{
 const {read,sheets}=sample();
 sheets[0].cells.A1='  Straße   Süd\t\n\u00a0  ';
 assert.equal(read('=GROSS("Straße Süd")'),'STRASSE SÜD');
 assert.equal(read('=KLEIN("ÜBER")'),'über');
 assert.equal(read('=GLÄTTEN(A1)'),'Straße Süd\t\n\u00a0');
 assert.equal(read('=SÄUBERN(A1)'),'  Straße   Süd\u00a0  ');
 assert.equal(read('=KLEIN(GLÄTTEN(SÄUBERN(A1)))'),'straße süd\u00a0');
 assert.equal(read('=GLÄTTEN("    ")'),'');
 assert.equal(read('=GROSS(12,5)'),'12,5');
 assert.equal(read('=KLEIN(A1:A2)'),'#WERT!');
 assert.equal(read('=SÄUBERN(A1;1)'),'#FORMEL!');
 assert.equal(read('=WENNFEHLER(GROSS(1/0);"Fehler")'),'Fehler');
});

test('FINDEN returns one-based literal positions and honours start and case',()=>{
 const {read,sheets}=sample();
 sheets[0].cells.A1='A😀Ö.Ö';
 assert.equal(read('=FINDEN("Ö";A1)'),3);
 assert.equal(read('=FINDEN("Ö";A1;4)'),5);
 assert.equal(read('=FINDEN(".";A1)'),4);
 assert.equal(read('=WENNFEHLER(FINDEN("ö";A1);0)'),0);
 for(const expr of ['FINDEN("";A1)','FINDEN("A";A1;0)','FINDEN("Ö";A1;6)','FINDEN("A";A1:A2)'])
  assert.equal(read('='+expr),'#WERT!',expr);
 assert.equal(read('=FINDEN("x")'),'#FORMEL!');
});

test('ERSETZEN inserts or deletes at character boundaries without splitting emoji',()=>{
 const {read}=sample();
 assert.equal(read('=ERSETZEN("A😀B";2;1;"Ö")'),'AÖB');
 assert.equal(read('=ERSETZEN("ABC";2;0;"x")'),'AxBC');
 assert.equal(read('=ERSETZEN("ABC";2;5;"")'),'A');
 assert.equal(read('=ERSETZEN("ABC";9;1;"x")'),'ABCx');
 assert.equal(read('=ERSETZEN("ABC";1;-1;"x")'),'#WERT!');
 assert.equal(read('=ERSETZEN("ABC";1;2)'),'#FORMEL!');
});

test('WECHSELN handles nonoverlapping occurrences literally and limits expansion',()=>{
 const {read,sheets}=sample();
 assert.equal(read('=WECHSELN("aaaaa";"aa";"$&")'),'$&$&a');
 assert.equal(read('=WECHSELN("aaaaa";"aa";"X";2)'),'aaXa');
 assert.equal(read('=WECHSELN("aaaaa";"aa";"X";3)'),'aaaaa');
 assert.equal(read('=WECHSELN("ABC";"";"neu")'),'ABC');
 assert.equal(read('=WECHSELN("ABC";"B";"")'),'AC');
 assert.equal(read('=WECHSELN("ABC";"B";"neu";0)'),'#WERT!');
 assert.equal(read('=WECHSELN("AB";"A";A1:A2)'),'#WERT!');
 sheets[0].cells.A1='a'.repeat(32767);
 assert.equal(read('=WECHSELN(A1;"a";A1)'),'#WERT!');
 assert.equal(read('=ERSETZEN(A1;1;0;"b")'),'#WERT!');
 assert.equal(read('=LÄNGE(WECHSELN(A1;"a";"b"))'),32767);
 sheets[0].cells.A1='ß'.repeat(17000);
 assert.equal(read('=WECHSELN(GROSS(A1);"Q";"B")'),'#WERT!');
 assert.equal(read('=LÄNGE(WECHSELN(GROSS(A1);"SS";"B"))'),17000);
});

test('month shifts clip at month end and keep UTC dates across leap years',()=>{
 const {read}=sample();
 for(const [expr,expected] of [
  ['EDATUM(DATUM(2024;1;31);1)','2024;2;29'],
  ['EDATUM(DATUM(2024;2;29);12)','2025;2;28'],
  ['EDATUM(DATUM(2024;3;31)+0,9;-1)','2024;2;29'],
  ['EDATUM(DATUM(2024;1;17);-2)','2023;11;17'],
  ['MONATSENDE(DATUM(2024;3;1);-1)','2024;2;29'],
  ['MONATSENDE(DATUM(9999;12;1);0)','9999;12;31']
 ])assert.equal(read('='+expr),read('=DATUM('+expected+')'),expr);
 for(const expr of ['EDATUM(61;-1)','MONATSENDE(61;-1)','EDATUM(60;1)','MONATSENDE(2958465;1)','EDATUM(100;1,5)','EDATUM(100;1E20)'])
  assert.equal(read('='+expr),'#ZAHL!',expr);
 assert.equal(read('=EDATUM(61)'),'#FORMEL!');
 assert.equal(read('=MONATSENDE("März";0)'),'#WERT!');
 assert.equal(read('=EDATUM(D1;1)'),'#KREIS!');
});

test('weekday defaults to Sunday and supports Monday zero and all first days',()=>{
 const {read}=sample();
 assert.equal(read('=WOCHENTAG(DATUM(2024;3;3))'),1);
 assert.equal(read('=WOCHENTAG(61;2)'),4);
 assert.equal(read('=WOCHENTAG(DATUM(2024;3;3);3)'),6);
 for(let i=0;i<7;i++)
  assert.equal(read('=WOCHENTAG(DATUM(2024;3;4)+'+i+';'+(11+i)+')'),1);
 for(const mode of [0,4,10,18,'1,1'])assert.equal(read('=WOCHENTAG(61;'+mode+')'),'#ZAHL!');
 assert.equal(read('=WOCHENTAG(61;1;2)'),'#FORMEL!');
 assert.equal(read('=WOCHENTAG(60)'),'#ZAHL!');
});

test('directional rounding works on magnitudes and respects decimal places and dependencies',()=>{
 const {read,sheets}=sample();
 sheets[0].cells.A1='-12,341';
 assert.equal(read('=AUFRUNDEN(A1;2)'),-12.35);
 assert.equal(read('=ABRUNDEN(A1;2)'),-12.34);
 assert.equal(read('=AUFRUNDEN(44;-1)'),50);
 assert.equal(read('=ABRUNDEN(-44;-1)'),-40);
 assert.equal(read('=AUFRUNDEN(0,1+0,2;1)'),0.3);
 assert.equal(read('=ABRUNDEN(0,3-0,2;1)'),0.1);
 assert.equal(read('=AUFRUNDEN(0,00001;2)'),0.01);
 assert.equal(read('=ABRUNDEN(-0,00001;2)'),0);
 assert.equal(read('=AUFRUNDEN(-0,01;0)'),-1);
 assert.equal(read('=AUFRUNDEN(1,001;2,9)'),1.01);
 assert.equal(read('=AUFRUNDEN(1E-20;21)'),1e-20);
 assert.equal(read('=ABRUNDEN(1E15;15)'),1e15);
 assert.equal(read('=AUFRUNDEN(1;-309)'),'#ZAHL!');
 assert.equal(read('=ABRUNDEN(1;-309)'),0);
 assert.equal(read('=AUFRUNDEN(0;-1000)'),0);
 assert.equal(read('=ABRUNDEN(1;1;1)'),'#FORMEL!');
 assert.equal(read('=AUFRUNDEN(1)'),'#FORMEL!');
 assert.equal(read('=AUFRUNDEN(D1;1)'),'#KREIS!');
 assert.equal(read('=WENNFEHLER(ABRUNDEN(1/0;2);42)'),42);
});

test('ROUND corrects decimal ties after subtraction while keeping nearby values distinct',()=>{
 const {read}=sample();
 for(const [expr,expected] of [
  ['4,02-3,37;1',0.7],['3,37-4,02;1',-0.7],['0,6499999999999994;1',0.6],
  ['1,15-1;1',0.2],['1-1,15;1',-0.2],['0,35-0,2;1',0.2],
  ['0,3-0,2-0,05;1',0.1],['0,7-0,555;2',0.15],['-2,675;2',-2.68],
  ['0,149999999999999;1',0.1],['-0,149999999999999;1',-0.1],
  ['-15;-1',-20],['-0,49;0',0],['1E-20;21',1e-20],
  ['123456789012345,5;0',123456789012346],['1234567890123456;0',1234567890123456],
  ['1E308;-309',0],['1;999',1]
 ])assert.equal(read('=RUNDEN('+expr+')'),expected,expr);
 assert.equal(read('=RUNDEN(1)'),'#FORMEL!');
 assert.equal(read('=RUNDEN(1/0;2)'),'#DIV/0!');
});

test('rounding to cents, whole units and tens agrees with integer thousandths',()=>{
 for(let amount=-12345;amount<=12345;amount++){
  for(const [digits,step] of [[2,10],[0,1000],[-1,10000]]){
   const remainder=amount%step;
   const lower=amount-remainder;
   const upper=remainder?lower+Math.sign(amount)*step:amount;
   assert.equal(directedRound030(amount/1000,digits,false),lower/1000);
   assert.equal(directedRound030(amount/1000,digits,true),upper/1000);
   const closest=Math.abs(remainder)*2>=step?upper:lower;
   assert.equal(directedRound030(amount/1000,digits),closest/1000);
  }
 }
});

test('aggregates distinguish direct arguments from cells, ranges and qualified references',()=>{
 const {read,sheets}=sample();
 sheets[0].cells={A1:'6',A2:'=WAHR()',A3:'007',A4:'Büro'};
 sheets[0].textCells={A3:true};
 sheets[2].cells={A1:'=FALSCH()',A2:'007',A3:'4'};
 sheets[2].textCells={A2:true};
 for(const [name,expected] of Object.entries({
  SUMME:7,MITTELWERT:3.5,MIN:1,MAX:6,ANZAHL:2,PRODUKT:6,MEDIAN:3.5
 })){
  assert.equal(read('='+name+'(A1;WAHR())'),expected,name);
  assert.equal(read('='+name+'(A1:A4;Büro!A1;Büro!A2;A1>2)'),expected,name);
  assert.equal(read('='+name+'(A1;A2;A3;A4;Büro!A1:A2)'),name==='ANZAHL'?1:6,name);
  assert.equal(read('='+name+'(A1;"Text")'),name==='ANZAHL'?1:'#WERT!',name);
 }
 assert.equal(read('=SUMME("12";A3;Büro!A2:A3)'),16);
 assert.equal(read('=MIN(A1;FALSCH())'),0);
 assert.equal(read('=MAX(-A1;WAHR())'),1);
 assert.equal(read('=PRODUKT(A1;FALSCH())'),0);
 assert.equal(read('=MITTELWERT(A1;FALSCH())'),3);
 assert.equal(read('=ANZAHL("17";"Text";FALSCH())'),2);
 assert.equal(read('=WENNFEHLER(SUMME(A1;"Text");99)'),99);
 assert.equal(read('=SUMME(WENN(A1>0;WAHR();1/0);A1)'),7);
 assert.equal(read('=SUMME(A1;1/0)'),'#DIV/0!');
});

test('MIN and MAX accept repeated numeric ranges beyond the JS argument limit',()=>{
 const {read,sheets}=sample();
 const cells=sheets[2].cells;
 for(const column of 'ABCDEFGHIJ')for(let row=1;row<=200;row++)
  cells[column+row]=String(row-100);
 const ranges=Array(80).fill('Büro!A1:J200').join(';');
 assert.equal(read('=MIN('+ranges+')'),-99);
 assert.equal(read('=MAX('+ranges+')'),100);
});

test('WVERWEIS searches only the first row and returns the first matching column',()=>{
 const {sheets,read}=sample();
 Object.assign(sheets[0].cells,{A1:'Wien',B1:'Graz',C1:'Graz',A2:'11',B2:'22',C2:'33',A3:'44',B3:'55',C3:'66'});
 assert.equal(read('=WVERWEIS("graz";A1:C3;2;FALSCH)'),22);
 assert.equal(read('=WVERWEIS("G*";A1:C3;3;0)'),55);
 assert.equal(read('=WVERWEIS("W?en";A1:C2;1;0)'),'Wien');
 assert.equal(read('=WVERWEIS(22;A2:C3;2;0)'),55);
 assert.equal(read('=WVERWEIS("22";A2:C3;2;0)'),'#NV');
 assert.equal(read('=WVERWEIS(22;A1:C3;2;0)'),'#NV');
 assert.equal(read('=WVERWEIS("Graz";A1:C2;3;0)'),'#BEZUG!');
 for(const args of ['2','2;1','0;0','1,5;0'])assert.equal(read('=WVERWEIS("Graz";A1:C2;'+args+')'),'#WERT!');
 assert.equal(read('=WENNFEHLER(WVERWEIS("Linz";A1:C3;2;0);9)'),9);
});

test('XVERWEIS distinguishes literal keys, lazy fallback, wildcard and search direction',()=>{
 const {sheets,read}=sample();
 Object.assign(sheets[0].cells,{A1:'Graz',A2:'G*',A3:'Graz',B1:'11',B2:'22',B3:'33'});
 assert.equal(read('=XVERWEIS("graz";A1:A3;B1:B3;1/0;0;-1)'),33);
 assert.equal(read('=XVERWEIS("G*";A1:A3;B1:B3)'),22);
 assert.equal(read('=XVERWEIS("G*";A1:A3;B1:B3;77;2;1)'),11);
 assert.equal(read('=XVERWEIS("G~*";A1:A3;B1:B3;77;2;-1)'),22);
 assert.equal(read('=XVERWEIS("G?az";A1:A3;B1:B3;77;2;-1)'),33);
 assert.equal(read('=XVERWEIS(11;A1:B1;A2:B2;77;0;-1)'),22);
 assert.equal(read('=XVERWEIS("11";B1:B3;A1:A3;77)'),77);
 assert.equal(read('=XVERWEIS(11;B1;A1)'),'Graz');
 assert.equal(read('=XVERWEIS("Wien";A1:A3;B1:B3)'),'#NV');
 for(const args of ['A1:B2;A2:B3','A1:B1;B1:B2','A1:A3;B1:B2','A1:A3;B1:B3;77;1','A1:A3;B1:B3;77;0;-2'])
  assert.equal(read('=XVERWEIS("Graz";'+args+')'),'#WERT!',args);
});

test('numeric XVERWEIS finds either neighbor in unsorted data and respects search order',()=>{
 const {sheets,read}=sample();
 Object.assign(sheets[0].cells,{A1:'9',A2:'-2',A3:'5',A4:'5',A5:'8',
  B1:'90',B2:'20',B3:'51',B4:'52',B5:'80'});
 const find=(key,mode,order=1,missing='1/0')=>
  read('=XVERWEIS('+key+';A1:A5;B1:B5;'+missing+';'+mode+';'+order+')');
 assert.equal(find(6,-1),51);
 assert.equal(find(6,-1,-1),52);
 assert.equal(find(6,1),80);
 assert.equal(find(0,1,-1),52);
 assert.equal(find(0,-1),20);
 assert.equal(find(5,1),51);
 assert.equal(find(5,-1,-1),52);
 assert.equal(find(-3,-1,1,'77'),77);
 assert.equal(find(10,1,1,'77'),77);
 assert.equal(find(10,1),'#DIV/0!');
 assert.equal(find(5,3),'#WERT!');
 delete sheets[0].cells.A2;
 assert.equal(find(0,-1,1,'77'),77);
 sheets[0].cells.A2='0';
 assert.equal(find(0,-1,1,'77'),20);
 sheets[0].cells.A1='Text';
 assert.equal(find(6,-1),'#WERT!');
});

test('binary XVERWEIS handles numeric boundaries and rejects ambiguous ranges',()=>{
 const {sheets,read}=sample();
 const cells=sheets[0].cells;
 Object.assign(cells,{A1:'-2',A2:'3',A3:'8',B1:'12',B2:'13',B3:'18'});
 assert.equal(read('=XVERWEIS(3;A1:A3;B1:B3;1/0;0;2)'),13);
 assert.equal(read('=XVERWEIS(4;A1:A3;B1:B3;77;0;2)'),77);
 assert.equal(read('=XVERWEIS(4;A1:A3;B1:B3;1/0;1;2)'),18);
 assert.equal(read('=XVERWEIS(4;A1:A3;B1:B3;1/0;0;2)'),'#DIV/0!');
 assert.equal(read('=XVERWEIS(3;A1:A3;B1:B3;77;0;-2)'),'#WERT!');
 assert.equal(read('=XVERWEIS(3;A1:A3;B1:B3;77;2;2)'),'#WERT!');
 for(const invalid of ['','Text','3','1']){
  cells.A3=invalid;
  assert.equal(read('=XVERWEIS(3;A1:A3;B1:B3;77;0;2)'),'#WERT!',invalid);
 }
});

test('binary lookup agrees with a linear oracle on increasing and decreasing vectors',()=>{
 for(const size of [1,2,3,7,8,31,32,127,128]){
  const sorted=Array.from({length:size},(_,i)=>i*3-20);
  for(const direction of [2,-2]){
   const keys=direction===2?[...sorted]:[...sorted].reverse();
   const values=keys.map(n=>n+90);
   for(const width of [1,size]){
    keys.width=values.width=width;
    for(let n=-23;n<=sorted.at(-1)+3;n++)for(const mode of [-1,0,1]){
     const match=mode===-1?sorted.findLast(v=>v<=n):sorted.find(v=>mode===0?v===n:v>=n);
     const args=[n,keys,values,'missing',mode,direction].map(value=>()=>value);
     assert.equal(xlookup030(args),match===undefined?'missing':match+90);
    }
   }
  }
 }
});

test('XVERWEIS export reports only evaluated approximate lookups with missing keys',()=>{
 const {sheets}=sample();
 const sheet=sheets[0],gaps=[];
 const run=expr=>{
  sheet.cells.C1=expr;
  return evaluate(sheet.cells,'C1',{},sheets,true,undefined,(name,key)=>gaps.push([name,key]));
 };
 const lookup=mode=>"XVERWEIS(4;'O''Brien & Co'!A1:A3;B1:B3;77;"+mode+")";
 Object.assign(sheet.cells,{B1:'30',B2:'50',B3:'90'});
 assert.equal(run('=WENN(1=1;7;'+lookup(-1)+')'),7);
 assert.equal(run('='+lookup(0)),77);
 assert.equal(run('='+lookup(2)),77);
 assert.deepEqual(gaps,[]);
 sheet.cells.D1='='+lookup(-1);
 assert.equal(run('=D1'),30);
 assert.equal(run('='+lookup(1)),50);
 assert.deepEqual(gaps,[['Bericht','D1'],['Bericht','C1']]);
 sheets[1].cells.A3='0';
 assert.equal(run('='+lookup(-1)),30);
 assert.equal(gaps.length,2);
});

test('Visibility travels with axes, is detached on duplication and cannot leave every sheet hidden',()=>{
 const sheets=[{name:'Tag',cells:{},hiddenColumns:[2,4],hiddenRows:[1,3]},{name:'Nacht',cells:{},hiddenState:'veryHidden'}];
 assert.throws(()=>checkRemoval(sheets,0),/sichtbar/);
 checkRemoval(sheets,1);
 const copy=duplicateSheet(sheets,0);
 shiftAxis(sheets,0,'B2','row',1);
 shiftAxis(sheets,0,'B2','column',-1);
 assert.deepEqual(sheets[0].hiddenRows,[1,4]);
 assert.deepEqual(sheets[0].hiddenColumns,[3]);
 assert.deepEqual(copy.hiddenRows,[1,3]);
 assert.deepEqual(copy.hiddenColumns,[2,4]);
 sheets[0].hiddenRows=[200];
 const prior=structuredClone(sheets);
 assert.throws(()=>shiftAxis(sheets,0,'A1','row',1),/außerhalb/);
 assert.deepEqual(sheets,prior);
});

test('Reject invalid imported visibility settings before writing XML',()=>{
 for(const bad of [{hiddenState:'hidden" bad="yes'},{hiddenColumns:[0]},{hiddenColumns:[27]},
   {hiddenRows:[201]},{hiddenRows:[1,1]},{hiddenRows:[2,1]},{hiddenRows:'1'}]){
  assert.throws(()=>checkVisibility([bad]),/Ungültige/);
 }
 assert.throws(()=>checkVisibility([{hiddenState:'veryHidden'}]),/sichtbar/);
 checkVisibility([{}, {hiddenState:'hidden',hiddenRows:[1,200],hiddenColumns:[1,26]}]);
});

test('dispersion distinguishes samples, populations, numeric ranges and large offsets',()=>{
 const {read,sheets}=sample();
 sheets[0].cells={A1:'2',A2:'Text',A3:'4',A4:'=WAHR()',A5:'6'};
 assert.equal(read('=VARIANZ(A1:A6)'),4);
 assert.equal(read('=STABW(A1:A6)'),2);
 assert.equal(read('=VARIANZEN(A1:A6)'),8/3);
 assert.equal(read('=STABWN(A1:A6)'),Math.sqrt(8/3));
 assert.equal(read('=VARIANZ("2";4;6)'),4);
 assert.equal(read("=VARIANZ('O''Brien & Co'!A1:A2)"),2);
 assert.equal(read('=VARIANZEN(3;WAHR())'),1);
 assert.equal(read('=STABW(A1)'),'#DIV/0!');
 assert.equal(read('=WENNFEHLER(VARIANZ(A1);77)'),77);
 assert.equal(read('=VARIANZEN(A1)'),0);
 assert.equal(read('=STABWN(A2)'),'#DIV/0!');
 assert.equal(read('=STABW(2;"nein")'),'#WERT!');
 assert.equal(read('=VARIANZEN(D1)'),'#KREIS!');
 assert.equal(read('=VARIANZ(100000000000001;100000000000002;100000000000003)'),1);
 assert.equal(read('=STABWN(1E200;-1E200)'),1e200);
 assert.equal(read('=STABWN(1E-200;-1E-200)'),1e-200);
 assert.equal(read('=STABWN(1E308;-1E308)'),1e308);
 assert.equal(read('=VARIANZEN(1E200;-1E200)'),'#ZAHL!');
});

test('ten cents ten times reach the threshold without rounding up a shortfall',()=>{
 const {read,sheets}=sample(),cells=sheets[0].cells;
 for(let i=1;i<=10;i++)Object.assign(cells,{['A'+i]:'0,1',['B'+i]:'ja'});
 for(const expr of ['SUMME(A1:A10)','MITTELWERT(A1:A10)*10',
  'SUMMEWENN(B1:B10;"ja";A1:A10)','MITTELWERTWENN(B1:B10;"ja";A1:A10)*10',
  'SUMMEWENNS(A1:A10;B1:B10;"ja")','MITTELWERTWENNS(A1:A10;B1:B10;"ja")*10']){
  cells.A10='0,1';
  assert.equal(read('='+expr),1,expr);
  cells.A10='0,09999999999';
  assert.equal(read('=WENN('+expr+'>=1;1;0)'),0,expr);
 }
 assert.equal(read('=SUMME(100000000000000;0,01;-100000000000000)'),0.01);
 assert.equal(read('=SUMME(0,01;100000000000000;-100000000000000)'),0.01);
});

test('identical scope at both endpoints survives evaluation, copy and structural edits',()=>{
 const {sheets,read}=sample();
 const expr="=SUMME('O''Brien & Co'! $A1 : 'O''BRIEN & CO'! A$2)";
 assert.equal(read(expr),8);
 assert.equal(read("=SUMME(Büro! A1 : 'büro'! A1)"),7);
 assert.equal(read('="Büro! A1 : Büro! A2"'),'Büro! A1 : Büro! A2');
 assert.equal(read(expr),8);
 const [item]=copiedFormulas(sheets,0,rectangle('D1'),rectangle('E2'),[{key:'E2',value:expr}]);
 assert.equal(item.value,"=SUMME('O''Brien & Co'!$A2 : B$2)");
 shiftAxis(sheets,1,'A2','row',1);
 assert.equal(sheets[0].cells.D1,"=SUMME('O''Brien & Co'!$A1 : A$3)");
 assert.equal(translate030('SUM(Büro! A1:BÜRO! A2)+"Büro! A1:Büro! A2"',s=>s),
  "SUM('Büro'!A1:A2)+\"Büro! A1:Büro! A2\"");
});

test('different range endpoint sheets remain unsupported and edits are atomic',()=>{
 const {sheets,read}=sample();
 assert.equal(read("=SUMME(Büro!A1:'O''Brien & Co'!A2)"),'#BEZUG!');
 const before=structuredClone(sheets);
 assert.throws(()=>shiftAxis(sheets,1,'A2','row',1),/Zellbezug/);
 assert.deepEqual(sheets,before);
});

test('cross-sheet move retargets a complete range with the same sheet at both ends',()=>{
 const sheets=[{name:'Ost',cells:{A1:'4'}},{name:'West',cells:{F2:'=SUMME(Ost!A1:Ost!B2)'}}];
 const next=movedCells(sheets,0,rectangle('A1:B2'),rectangle('D3'),1);
 assert.equal(next[1].cells.F2,"=SUMME('West'!D3:E4)");
 assert.equal(evaluate(next[1].cells,'F2',{},next),4);
 assert.equal(sheets[1].cells.F2,'=SUMME(Ost!A1:Ost!B2)');
});
