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
test('quoted criteria stay opaque to OpenFormula reference and number translation',()=>{
 const calc='=WENNFEHLER(SUMMEWENN(A1:A3;"Büro!A1, ""1,2""; [.B2]";B1:B3);ZÄHLENWENN(A1:A3;""))';
 const odf='of:=IFERROR(SUMIF([.A1:.A3];"Büro!A1, ""1,2""; [.B2]";[.B1:.B3]);COUNTIF([.A1:.A3];""))';
 assert.equal(formula(calc,true),odf);
 assert.equal(formula(odf,false),calc);
 for(const token of ['"open','"a""','"a\tb"','"a\nb"','"a\rb"','""+WEBSERVICE("url")']){
  assert.throws(()=>formula('='+token,true));
  assert.throws(()=>formula('of:='+token,false));
 }
});

test('text functions keep one-based arguments and text branches in OpenFormula',()=>{
 const calc='=WENN(LÄNGE(A1)=8;TEIL(LINKS(A1;4);2;3);RECHTS(A1;3))';
 const ods='of:=IF(LEN([.A1])=8;MID(LEFT([.A1];4);2;3);RIGHT([.A1];3))';
 assert.equal(formula(calc,true),ods);
 assert.equal(formula(ods,false),calc);
});

test('scientific literals never turn into E-column references',()=>{
 const calc='=1E3+E3+2,5e-2*$E$3+3E+4+"1E3"';
 const ods='of:=1E3+[.E3]+2.5e-2*[.$E$3]+3E+4+"1E3"';
 assert.equal(formula(calc,true),ods);
 assert.equal(formula(ods,false),calc.replace(',','.'));
 assert.throws(()=>formula('of:=1,25E3',false));
 for(const invalid of ['=1E','=1E+','=1e-'])assert.throws(()=>formula(invalid,true));
});

test('nested math functions retain argument order and range anchors',()=>{
 const calc='=POTENZ(WURZEL(A1);GANZZAHL(MEDIAN($A$1:A4)))';
 const ods='of:=POWER(SQRT([.A1]);INT(MEDIAN([.$A$1:.A4])))';
 assert.equal(formula(calc,true),ods);
 assert.equal(formula(ods,false),calc);
});
test('calendar functions preserve date components, quoted literals and references',()=>{
 const calc='=DATUM(JAHR($A1);MONAT(B$2);TAG(C3))';
 const ods='of:=DATE(YEAR([.$A1]);MONTH([.B$2]);DAY([.C3]))';
 assert.equal(formula(calc,true),ods);
 assert.equal(formula(ods,false),calc);
 assert.equal(formula('="DATUM(2024;1;1)"',true),'of:="DATUM(2024;1;1)"');
});
test('clock components and nested time formulas survive both translations',()=>{
 const calc='=ZEIT(STUNDE($A1);MINUTE(B$2);SEKUNDE(C3))';
 const ods='of:=TIME(HOUR([.$A1]);MINUTE([.B$2]);SECOND([.C3]))';
 assert.equal(formula(calc,true),ods);
 assert.equal(formula(ods,false),calc);
});
test('rank functions with umlauts round-trip without rewriting text',()=>{
 const expr='=KGRÖSSTE($A1:B3;C1)+KKLEINSTE(A1:B3;1)';
 const of='of:=LARGE([.$A1:.B3];[.C1])+SMALL([.A1:.B3];1)';
 assert.equal(formula(expr,true),of);
 assert.equal(formula(of,false),expr);
 assert.equal(formula('="KGRÖSSTE"',true),'of:="KGRÖSSTE"');
});

test('case and whitespace functions preserve literal names in OpenFormula',()=>{
 const calc='=GROSS(KLEIN(GLÄTTEN(SÄUBERN("TRIM  CLEAN"))))';
 const ods='of:=UPPER(LOWER(TRIM(CLEAN("TRIM  CLEAN"))))';
 assert.equal(formula(calc,true),ods);
 assert.equal(formula(ods,false),calc);
});

test('positional and literal replacement keep function names in quoted text',()=>{
 const calc='=ERSETZEN(WECHSELN(A1;"FIND";"B";2);FINDEN("-";A1);1;"REPLACE")';
 const ods='of:=REPLACE(SUBSTITUTE([.A1];"FIND";"B";2);FIND("-";[.A1]);1;"REPLACE")';
 assert.equal(formula(calc,true),ods);
 assert.equal(formula(ods,false),calc);
});

test('calendar shifts and weekdays survive nested OpenFormula translation',()=>{
 const local='=WOCHENTAG(MONATSENDE(EDATUM($A1;-1);B$2);2)';
 const ods='of:=WEEKDAY(EOMONTH(EDATE([.$A1];-1);[.B$2]);2)';
 assert.equal(formula(local,true),ods);
 assert.equal(formula(ods,false),local);
});

test('directional rounding with negative precision and nested expressions round trips',()=>{
 const calc='=AUFRUNDEN(-$A1/3;2)+ABRUNDEN(B1;-1)';
 const odf='of:=ROUNDUP(-[.$A1]/3;2)+ROUNDDOWN([.B1];-1)';
 assert.equal(formula(calc,true),odf);
 assert.equal(formula(odf,false),calc);
});

test('ODS uses the Microsoft extension for XLOOKUP and preserves quoted names',()=>{
 const local='=XVERWEIS("G*";Büro!$A$1:A3;Büro!B1:B3;"XVERWEIS";2;-1)';
 const odf=`of:=COM.MICROSOFT.XLOOKUP("G*";[$'Büro'.$A$1:.A3];[$'Büro'.B1:.B3];"XVERWEIS";2;-1)`;
 assert.equal(formula(local,true),odf);
 assert.equal(formula(odf,false),local.replaceAll('Büro!',"'Büro'!"));
 for(const name of ['COM.MICROSOFT.OTHER','COM.MICROSOFT.XLOOKUPX','OTHER.XLOOKUP'])
  assert.throws(()=>formula(odf.replace('COM.MICROSOFT.XLOOKUP',name),false));
});

test('LibreOffice statistical extensions import and normalize to standard OpenFormula names',()=>{
 for(const [modern,legacy,local] of [['STDEV.S','STDEV','STABW'],['STDEV.P','STDEVP','STABWN'],
                                    ['VAR.S','VAR','VARIANZ'],['VAR.P','VARP','VARIANZEN']]){
  const ods='of:='+legacy+'([.$A$1:.A5])';
  const expr='='+local+'($A$1:A5)';
  assert.equal(formula('of:=COM.MICROSOFT.'+modern+'([.$A$1:.A5])',false),expr);
  assert.equal(formula(ods,false),expr);
  assert.equal(formula(expr,true),ods);
 }
 for(const name of ['VAR.X','STDEV.PP','OTHER.VAR.S','COM.MICROSOFT.VAR.SX'])
  assert.throws(()=>formula('of:='+name+'([.A1:.A5])',false));
});

test('OpenFormula compacts spaced range separators without altering literal criteria',()=>{
 assert.equal(formula('=ZÄHLENWENN(X!$A1 : B$2;"A1 : B2")',true),
  "of:=COUNTIF([$'X'.$A1:.B$2];\"A1 : B2\")");
 assert.throws(()=>formula('=SUMME(A1 : X!A2)',true));
});
test('ODS accepts a repeated sheet at the far endpoint without dropping anchors',()=>{
 for(const [area,expected] of [
  ["$'O''Brien & Co'.$B1:$'O''Brien & Co'.B$3","'O''Brien & Co'!$B1:B$3"],
  ["Büro.A2:'Büro'.$A$1","'Büro'!A2:$A$1"],
  ["$'A.B'.A1:$'A.B'.Z200","'A.B'!A1:Z200"]
 ]){
  assert.equal(formula('of:=SUM(['+area+'])',false),'=SUMME('+expected+')');
 }
 assert.equal(formula('of:="[Nord.A1:Nord.B2]"',false),'="[Nord.A1:Nord.B2]"');
 for(const area of ['.A1:Nord.B2','Nord.A1:Süd.B2','$Nord.A1:Nord.B2','Nord.A1:$Nord.B2',
  '$Nord.A1:$Nord.B201','Nord.A1:Nord.A0','Nord.A1:Nord.B2:Nord.C3',"'a'.A1:'a''b'.B2",
  "Nord.A1:'file:///book.ods'#$Nord.B2"])
  assert.throws(()=>formula('of:=SUM(['+area+'])',false),/nicht sicher/);
});
