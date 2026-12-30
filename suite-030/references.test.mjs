import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {logical030,lookup030,calculate030,tokens030,qualified030,translate030,renameReferences,checkRemoval,nextName030} from './references.mjs';

// Exercise exactly the formula grammar shipped in the generated web build.
const dir=new URL('./dist/assets/',import.meta.url);
const file=(await readdir(dir)).find(name=>/^index-.*-0213\.js$/.test(name));
const code=await readFile(new URL(file,dir),'utf8');
const start=code.indexOf('var C=`ABCDEFGHIJKLMNOPQRSTUVWXYZ`'),end=code.indexOf('function ae(e,t=',start);
assert.ok(start>0&&end>start);
const evaluate=Function('logical030','lookup030','calculate030','tokens030','qualified030',code.slice(start,end)+';return j')(logical030,lookup030,calculate030,tokens030,qualified030);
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
