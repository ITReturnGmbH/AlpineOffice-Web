import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {calculate030,tokens030,qualified030,translate030,renameReferences,checkRemoval,nextName030} from './references.mjs';

// Exercise exactly the formula grammar shipped in the generated web build.
const dir=new URL('./dist/assets/',import.meta.url);
const file=(await readdir(dir)).find(name=>/^index-.*-0213\.js$/.test(name));
const code=await readFile(new URL(file,dir),'utf8');
const start=code.indexOf('var C=`ABCDEFGHIJKLMNOPQRSTUVWXYZ`'),end=code.indexOf('function ae(e,t=',start);
assert.ok(start>0&&end>start);
const evaluate=Function('calculate030','tokens030','qualified030',code.slice(start,end)+';return j')(calculate030,tokens030,qualified030);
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
