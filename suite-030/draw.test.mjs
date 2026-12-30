import assert from 'node:assert/strict';
import test from 'node:test';
import {extendStroke,shapeHistory,validCaptions,readObjects,storeObjects} from './draw.mjs';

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

test('layer order survives mixed moves and strokes, with safe undo branching',()=>{
 const shapes=['a','b','c'],changes=[];
 const stack=shapeHistory(shapes,i=>changes.push(i));
 stack.move(1,2);
 stack.move(2,2);
 stack.move(-1,0);
 stack.move(0,3);
 assert.deepEqual(changes,[2]);
 assert.deepEqual(shapes,['a','c','b']);
 stack.add('d');
 stack.move(3,0);
 assert.deepEqual(shapes,['d','a','c','b']);
 stack.undo();stack.undo();stack.undo();
 assert.deepEqual(shapes,['a','b','c']);
 stack.redo();stack.redo();stack.redo();
 assert.deepEqual(shapes,['d','a','c','b']);
 stack.undo();stack.add('e');stack.redo();
 assert.deepEqual(shapes,['a','c','b','d','e']);
});

test('captions preserve old shape arrays and ordering with reversible text edits',()=>{
 const first={tool:'line'},last={tool:'rect'},data={shapes:[first,last]};
 const text={tool:'text',x:10,y:30,size:18,text:'Grüße',color:'#123abc',index:1};
 assert.ok(validCaptions([text]));
 for(const patch of [{text:'\n'},{text:''},{x:-1},{color:'url(a)'},{size:100},{index:0.1},{y:3}]){
  assert.ok(!validCaptions([{...text,...patch}]));
 }
 assert.ok(!validCaptions([text,text]));
 const objects=[first,text,last];
 const stack=shapeHistory(objects,()=>storeObjects(data,objects));
 stack.replace(1,{...text,text:'Neu'});
 assert.deepEqual(data.shapes,[first,last]);
 assert.equal(readObjects(data)[1].text,'Neu');
 stack.undo();assert.deepEqual(readObjects(data),[first,text,last]);
 stack.redo();stack.move(1,0);assert.equal(readObjects(data)[0].text,'Neu');
 stack.undo();stack.undo();assert.deepEqual(readObjects(data),[first,text,last]);
});
