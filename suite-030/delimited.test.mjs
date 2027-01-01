import {test} from 'node:test';
import assert from 'node:assert/strict';
import {replacementPreview,replaceTextPlan,tableValues,readDelimited,pastePlan,pasteCells,rectangle,valueBlock,placeBlock,clipboardText} from './delimited.mjs';

const read=async(raw,name='a.csv')=>(await readDelimited(new File([raw],name))).sheets[0];
test('CSV preserves quoted punctuation, newlines and untrusted text',async()=>{
 const sheet=await read('\uFEFF"A;B",ID,Wert\r\n"Zeile 1\n""2""",0007,=1+2\r\nÖl,12345678901234567,-42\r\n');
 assert.equal(sheet.cells.A1,'A;B');
 assert.equal((await read('Artikel; Bezeichnung,ID,Text\n"Öl, ""mild""",00123,=1+2')).cells.B2,'00123');
 assert.equal(sheet.cells.A2,'Zeile 1\n"2"');
 assert.equal(sheet.cells.C2,'=1+2');
 for(const key of ['B2','C2','B3'])assert.equal(sheet.textCells[key],true);
 assert.equal(sheet.textCells.C3,undefined);
 assert.equal((await read('X;Y\n12,34;0')).textCells.A2,undefined);
 assert.equal((await read('Artikel\tPreis\nA,B;C\t3','test.TSV')).cells.A2,'A,B;C');
});
test('CSV rejects malformed, oversized or non-UTF8 inputs before opening a document',async()=>{
 for(const bad of ['"a"x','abc"','"offen','x'.repeat(32768),','.repeat(26),'x\n'.repeat(201),new Uint8Array([0xff])])
  await assert.rejects(read(bad));
 assert.equal((await read('x\n'.repeat(200))).cells.A200,'x');
});
test('CSV quote boundaries disambiguate equal separator counts',async()=>{
 for(const [raw,expected] of [
  ['"Artikel",Preis;EUR\n"Öl",3;EUR','3;EUR'],
  ['Artikel;Name,"Preis"\nÖl;Graz,"3,20"','3,20'],
  ['"Artikel";Preis,EUR\n"Öl";3,20','3,20'],
  ['"a"",b";Preis,EUR\n"Öl";3,20','3,20']
 ]){
  assert.equal((await read(raw)).cells.B2,expected);
 }
 await assert.rejects(read('"A",B\n"C";D'),/Anführungszeichen/);
});
test('TSV paste maps quoted fields, literal flags and empty cells to the destination',()=>{
 const sheet={cells:{Z199:'alt',Z200:'alt'},textCells:{Z199:true,Z200:true},formats:{Z199:'0.00'}};
 pasteCells(sheet,pastePlan('"1\t2\n3"\t4\r\n=1+2\t\r\n','Y199'));
 assert.deepEqual(sheet,{cells:{Y199:'1\t2\n3',Z199:'4',Y200:'=1+2'},textCells:{Y199:true,Y200:true},formats:{Z199:'0.00'}});
});
test('TSV paste rejects incomplete rows, broken quotes and overflow before mutation',()=>{
 for(const [text,anchor] of [['1\t2\n3','A1'],['1\t"2','A1'],['1\t2','Z1'],['1\t2\n3\t4','A200']])
  assert.throws(()=>pastePlan(text,anchor));
});

test('range snapshots retain literal identifiers, booleans and blanks when relocated',()=>{
 const source={A1:'00123',B1:'=1+2',A2:0,B2:false,A3:13};
 const block=valueBlock('b3:a1',key=>source[key]??'');
 source.A1='changed';
 const out={cells:{Z200:'clear'}};
 pasteCells(out,placeBlock(block,'Y198'));
 assert.deepEqual(out,{cells:{Y198:'00123',Z198:'=1+2',Y199:'0',Z199:'=FALSCH()',Y200:'13'},textCells:{Y198:true,Z198:true}});
 assert.throws(()=>placeBlock(block,'Y199'));
 assert.throws(()=>placeBlock(block,'Z1'));
 for(const range of ['','AA1','A201','A01','A1:B2:C3'])assert.throws(()=>rectangle(range));
});
test('clipboard TSV quotes line breaks, escapes quotes and protects formula-like text',()=>{
 const values=['=2+2','a\t"b"','\nZeile',false,-3,' @Text'];
 const block=valueBlock('A1:B3',()=>values.shift());
 assert.equal(clipboardText(block),"'=2+2\t\"a\t\"\"b\"\"\"\r\n\"\nZeile\"\tFALSCH\r\n-3\t' @Text");
});

test('table selection bounds, literal text, typed values and unique headers',()=>{
 const sample={B2:'Name',C2:'Wert',B3:'=1+1',C3:false,B4:'012',C4:-3.5};
 assert.deepEqual(tableValues('C4:B2',key=>sample[key]),[['Name','Wert'],['=1+1',false],['012',-3.5]]);
 for(const value of ['','name',' Name','a\tb','_x0041_',5,'x'.repeat(256)])
  assert.throws(()=>tableValues('B2:C4',key=>key==='C2'?value:sample[key]));
 assert.throws(()=>tableValues('A1',()=>''),/Kopfzeile/);
});

test('replace text is case sensitive, literal, atomic and preserves numbers, formulas and styles',()=>{
 const sheet={cells:{A1:'Öl Öl',B1:'=Öl',C1:'öl',D1:'123',E1:'123'},textCells:{E1:true},formats:{A1:'0.00'}};
 const plan=(a,b,max=4000000)=>replaceTextPlan(sheet,a,b,s=>/^\d+$/.test(s),max);
 assert.throws(()=>plan('Öl','*'.repeat(17000)),/zu lang/);
 assert.throws(()=>plan('Öl','abc',4),/Verlauf/);
 assert.deepEqual(plan('Öl','Öl'),[]);
 assert.deepEqual(plan('','x'),[]);
 assert.equal(sheet.cells.A1,'Öl Öl');
 pasteCells(sheet,plan('Öl','=$&'));
 assert.equal(sheet.cells.A1,'=$& =$&');
 assert.equal(sheet.textCells.A1,true);
 assert.equal(sheet.cells.B1,'=Öl');
 assert.equal(sheet.cells.C1,'öl');
 pasteCells(sheet,plan('123',''));
 assert.equal(sheet.cells.D1,'123');
 assert.ok(!('E1' in sheet.cells)&&!('E1' in sheet.textCells));
 assert.equal(sheet.formats.A1,'0.00');
});

test('workbook replacement refuses partial graphemes and never mutates the source',()=>{
 const sheets=[{name:'Nord',cells:{A1:'A',B1:'👩‍💻',C1:'=A1',D1:'123'}},
  {name:'Süd',cells:{A1:'A A\u0308',B1:'👩‍💻🇦🇹👍🏽'},formats:{B1:'@'}}];
 const before=structuredClone(sheets);
 const plan=(find,value,all=true,limit=4000000)=>replacementPreview(sheets,0,all,find,value,s=>/^\d+$/.test(s),limit);
 const local=plan('A','X',false);
 assert.deepEqual(local.addresses,['A1']);
 assert.equal(local.updated[1],sheets[1]);
 for(const part of ['A','\u0308','🇦','👍'])assert.throws(()=>plan(part,'x'),/Süd.*Teil eines Zeichens/);
 assert.throws(()=>plan('💻',''),/Nord.*Teil eines Zeichens/);
 assert.throws(()=>plan('👩‍💻','x'.repeat(100),true,150),/Süd.*Verlauf/);
 assert.throws(()=>plan('👩‍💻','x',true,50),/Verlauf/);
 assert.equal(plan('123','Neu'),null);
 const result=plan('👩‍💻','=1');
 assert.deepEqual(result.addresses,['„Nord“!B1','„Süd“!B1']);
 assert.equal(result.updated[1].cells.B1,'=1🇦🇹👍🏽');
 assert.equal(result.updated[1].textCells.B1,true);
 assert.deepEqual(result.updated[1].formats,sheets[1].formats);
 assert.deepEqual(sheets,before);
});
