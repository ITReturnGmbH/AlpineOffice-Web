import test from 'node:test';
import assert from 'node:assert/strict';
import {wordPadding,odtPadding} from './word-spacing.mjs';

test('Word table padding preserves zero, units and asymmetric margins',()=>{
 const values={left:108,top:0,right:90,bottom:1};
 assert.deepEqual(wordPadding({...values,untrusted:'extra'}),values);
 assert.deepEqual(Object.fromEntries(odtPadding(values)),{
  'fo:padding-top':'0pt','fo:padding-right':'4.5pt','fo:padding-bottom':'0.05pt','fo:padding-left':'5.4pt'
 });
});
test('incomplete or invalid project values retain the original export defaults',()=>{
 for(const bad of [null,undefined,NaN,-1,'0',3.4,31681,{}]){
  const values={left:108,top:bad,right:90,bottom:1};
  assert.equal(wordPadding(values),undefined);
  assert.deepEqual(odtPadding(values),[['fo:padding','0.1cm']]);
 }
 assert.deepEqual(odtPadding(),[['fo:padding','0.1cm']]);
});
