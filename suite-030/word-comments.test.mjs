import test from 'node:test';
import assert from 'node:assert/strict';
import {locateComment} from './word-comments.mjs';

test('quotes must be unique even for overlapping matches and multiple paragraphs',()=>{
 assert.deepEqual(locateComment(['See','Im Hochgebirge'],'Hochgebirge'),{index:1,offset:3});
 for(const texts of [['aaa'],['aa','aa'],['aa aa'],['a','a']])
  assert.equal(locateComment(texts,'aa'),undefined);
 const clipped='A'.repeat(500);
 assert.equal(locateComment([clipped+'B'],clipped),undefined);
});

test('point comments require unambiguous context and cannot split a surrogate pair',()=>{
 const point={left:'🏔️Berg',right:'land'};
 assert.deepEqual(locateComment(['Neu 🏔️Bergland'], '',point),{index:0,offset:11});
 for(const texts of [['Bergland'],['🏔️Bergland','🏔️Bergland'],['🏔️Berg am See']])
  assert.equal(locateComment(texts,'',point),undefined);
 assert.equal(locateComment(['🏔'],'',{left:'\ud83c',right:'\udfd4'}),undefined);
 assert.equal(locateComment(['a'],'',{left:2,right:'a'}),undefined);
});
