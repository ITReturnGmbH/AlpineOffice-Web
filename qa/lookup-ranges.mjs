// Exercise all result positions in rectangular lookup tables, independently
// of the spreadsheet parser. Cross-check horizontal and vertical indexes.
import assert from 'node:assert/strict';
import {lookup030} from '../suite-030/references.mjs';

let checked=0;
for(const width of [1,2,3,7,26]){
 for(const height of [1,2,5,11,200]){
  const rows=Array.from({length:height},(_,row)=>
   Array.from({length:width},(_,col)=>row*100+col));
  const table=Object.assign(rows.flat(),{width});
  for(const [row,values] of rows.entries()){
   for(const [col,expected] of values.entries()){
    assert.equal(lookup030('WVERWEIS',[rows[0][col],table,row+1,false]),expected);
    assert.equal(lookup030('SVERWEIS',[values[0],table,col+1,0]),expected);
    checked+=2;
   }
  }
  for(const [fn,n] of [['WVERWEIS',height],['SVERWEIS',width]]){
   assert.throws(()=>lookup030(fn,[0,table,n+1,0]),/#BEZUG!/);
   assert.throws(()=>lookup030(fn,[-1,table,n,0]),/#NV/);
  }
 }
}
console.log('PASS',checked,'horizontal and vertical lookup results in 25 table shapes');
