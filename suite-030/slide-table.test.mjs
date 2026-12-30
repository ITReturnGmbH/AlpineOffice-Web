import test from 'node:test';
import assert from 'node:assert/strict';
import {tableRows,validTable} from './slide-table.mjs';

test('slide tables preserve empty values, literal markup and leading zeroes',()=>{
 const text='Ort\tWert\n<Ort>\t01\nA\t';
 assert.deepEqual(tableRows(text),[['Ort','Wert'],['<Ort>','01'],['A','']]);
 assert.ok(validTable({text,table:true}));
 assert.ok(validTable({text:'legacy'}));
 assert.ok(!validTable({text,table:true,picture:{}}));
 assert.ok(!validTable({text,table:'yes'}));
 for(const invalid of ['a','\tb\nc\td','a\tb\nc','a\tb\nc\t\x00',text+'x'.repeat(19),text+'\na\tb'.repeat(4)])
  assert.equal(tableRows(invalid),null);
});
