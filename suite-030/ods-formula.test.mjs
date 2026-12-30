import {test} from 'node:test';
import assert from 'node:assert/strict';
import {formula} from './ods-formula.mjs';
test('OpenFormula references retain quoted names, mixed anchors and range boundaries',()=>{
 const calc="=SUMME('O''Brien & Co'!$A$1:A2)+'Büro''s Zahlen'!A1";
 const odf="of:=SUM([$'O''Brien & Co'.$A$1:.A2])+[$'Büro''s Zahlen'.A1]";
 assert.equal(formula(calc,true),odf);
 assert.equal(formula(odf,false),calc);
 assert.equal(formula('of:=IF([.$A1]=1;[Büro.A$2];0)',false),"=WENN($A1=1;'Büro'!A$2;0)");
 assert.equal(formula('=SUMME(A1:B2)+1,25',true),'of:=SUM([.A1:.B2])+1.25');
});
test('unsupported references and syntax fail without silently losing qualifiers',()=>{
 for(const bad of ["of:=['file:///tmp/x.ods'#$T.A1]",'of:=[.A1:Other.B1]','of:=[.A201]','of:=[.A1]+@','of:=A1','of:='])
  assert.throws(()=>formula(bad,false));
 for(const bad of ['=X!A201',"='[Book.xlsx]Sheet'!B1",'=SUMME([.A1])'])
  assert.throws(()=>formula(bad,true));
});
