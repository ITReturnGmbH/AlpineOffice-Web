import test from 'node:test';
import assert from 'node:assert/strict';
import {resolveVisibility} from './word-visibility.mjs';

test('ODT display uses the nearest explicit style, including a visibility override',()=>{
 const styles=new Map([['base',{hidden:true}],['child',{parent:'base'}],
  ['visible',{parent:'child',hidden:false}]]);
 assert.equal(resolveVisibility(styles,'child'),true);
 assert.equal(resolveVisibility(styles,'visible'),false);
 assert.equal(resolveVisibility(styles,'unknown'),undefined);
});

test('Word vanish toggles at each enabled style level',()=>{
 const styles=new Map([['base',{hidden:true}],['child',{parent:'base',hidden:false}],
  ['toggle',{parent:'child',hidden:true}]]);
 assert.equal(resolveVisibility(styles,'child',true),true);
 assert.equal(resolveVisibility(styles,'toggle',true),false);
});

test('cyclic and excessive style chains abort instead of exposing hidden content',()=>{
 const styles=new Map([['a',{parent:'b'}],['b',{parent:'a'}]]);
 for(let i=0;i<70;i++)styles.set(String(i),{parent:String(i+1)});
 for(const toggle of [true,false]){
  for(const key of ['a','0'])assert.throws(()=>resolveVisibility(styles,key,toggle),/Formatvorlage/);
 }
});
