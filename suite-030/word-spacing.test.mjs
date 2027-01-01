import test from 'node:test';
import assert from 'node:assert/strict';
import {wordPadding,odtPadding,bandInset} from './word-spacing.mjs';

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

test('PDF baselines respect explicit Word distances and available space',()=>{
 assert.equal(bandInset(0,96,12,true),12);
 assert.equal(bandInset(0,96,12,false),4);
 assert.equal(bandInset(720,96,12,true),60);
 assert.equal(bandInset(375,96,12,false),29);
 assert.equal(bandInset(31680,96,12,true),92);
 assert.equal(bandInset(31680,96,12,false),84);
 for(const value of [undefined,null,'0',-1,2.5,31681]){
  assert.equal(bandInset(value,100,12,true),65);
  assert.equal(bandInset(value,100,12,false),35);
 }
});

import {paragraphKey,simpleWordRun} from './word-spacing.mjs';

test('paragraph style matching keeps adjacent and trailing manual line breaks distinct',()=>{
 const keys=['A B','AB','A\nB','A\n\nB','A\nB\n'].map(paragraphKey);
 assert.equal(new Set(keys).size,keys.length);
 assert.equal(paragraphKey(' A  \t B  '),keys[0]);
});

test('only plain Word text and line breaks allow reconstruction of formatted spans',()=>{
 const ns='http://schemas.openxmlformats.org/wordprocessingml/2006/main';
 const node=(localName,props={})=>({localName,namespaceURI:ns,getAttributeNS:(_,key)=>props[key]});
 const allowed=(...children)=>simpleWordRun({children});
 assert.ok(allowed(node('t'),node('br'),node('br',{type:'textWrapping'}),node('t')));
 for(const type of ['page','column','other'])assert.ok(!allowed(node('br',{type})));
 assert.ok(!allowed(node('br',{clear:'all'})));
 assert.ok(!allowed({...node('t'),namespaceURI:'other'}));
 assert.ok(!allowed(node('drawing')));
});
