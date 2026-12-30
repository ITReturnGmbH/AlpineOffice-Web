import assert from 'node:assert/strict';
import test from 'node:test';
import {series} from './charts.mjs';

const range={left:67,top:4,width:2,height:2};
const data=(a,b)=>series(range,key=>({C4:'Nord',C5:'Süd',D4:a,D5:b})[key]);
test('chart scaling includes zero for positive, negative, mixed and empty-magnitude ranges',()=>{
 assert.equal(data(-5,5).zero,.5);
 assert.equal(data(-5,-1).zero,1);
 assert.equal(data(2,7).zero,0);
 assert.deepEqual(data(0,0).rows.map(r=>r.ratio),[0,0]);
 assert.deepEqual(data(-5,5).rows.map(r=>r.ratio),[0,1]);
});
test('chart rejects literal numbers, empty fields, errors and invalid ranges',()=>{
 for(const bad of ['5','',null,false,'#BEZUG!',NaN,Infinity,1e16])assert.throws(()=>data(1,bad),/D5/);
 for(const invalid of [{height:17},{height:1},{width:1},{width:3}])
  assert.throws(()=>series({...range,...invalid},()=>0),/markieren/);
});
