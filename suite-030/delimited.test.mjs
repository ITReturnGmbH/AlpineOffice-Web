import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readDelimited,pastePlan,pasteCells} from './delimited.mjs';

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
