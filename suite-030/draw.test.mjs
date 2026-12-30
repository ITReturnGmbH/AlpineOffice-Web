import assert from 'node:assert/strict';
import test from 'node:test';
import {extendStroke} from './draw.mjs';

test('long pen gestures retain the start, original direction, sample order and final tip',()=>{
 const start=[0,0],shape={tool:'pen',points:[start,start]};
 extendStroke(shape,[1,1]);
 for(let i=2;i<25000;i++)extendStroke(shape,[i,i%37]);
 assert.deepEqual(shape.points.slice(0,2),[[0,0],[1,1]]);
 assert.ok(shape.points.length<=5000);
 assert.deepEqual(shape.points.at(-1),[24999,24999%37]);
 assert.ok(shape.points.every(([x],i)=>!i||x>shape.points[i-1][0]));
 const rect={tool:'rect',points:[[1,2],[4,4]]};
 extendStroke(rect,[99,100]);
 assert.deepEqual(rect.points,[[1,2],[99,100]]);
});
