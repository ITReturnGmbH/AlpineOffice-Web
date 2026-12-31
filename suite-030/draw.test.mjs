import assert from 'node:assert/strict';
import test from 'node:test';
import {translatedObject,moveDelta,shapeBox,changeShape,extendStroke,shapeHistory,validCaptions,readObjects,storeObjects} from './draw.mjs';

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

test('object edits preserve direction, intermediate samples and undo identity',()=>{
 const style={color:'#123abc',width:4,dash:'dotted',fill:''};
 const shape={tool:'pen',points:[[60,30],[10,10],[110,90],[10,50]],color:'#000000',width:2};
 const original=structuredClone(shape);
 const edit={...style,x:100,y:150,w:200,h:40};
 const result=changeShape(shape,edit);
 assert.deepEqual(result.points,[[200,160],[100,150],[300,190],[100,170]]);
 assert.deepEqual(shape,original);
 assert.equal(changeShape(result,edit),result);
 const objects=[shape],stack=shapeHistory(objects,()=>{});
 stack.replace(0,result);stack.undo();assert.equal(objects[0],shape);
 stack.redo();assert.equal(objects[0],result);
 for(const tool of ['line','ellipse','rect']){
  const reversed={...shape,tool,points:[[80,40],[20,10]]};
  assert.deepEqual(changeShape(reversed,edit).points,[[300,190],[100,150]]);
 }
});

test('zero axes remain fixed, unsafe styles and out-of-bounds edits are rejected',()=>{
 const shape={tool:'line',points:[[200,20],[100,20]],color:'#ffffff',width:2};
 const edit={...shapeBox(shape),x:800,y:600,width:1,color:'#123456',dash:'',fill:''};
 assert.deepEqual(changeShape(shape,edit).points,[[900,600],[800,600]]);
 for(const patch of [{h:1},{w:0},{y:601},{x:801},{x:-1},{x:NaN},{width:0},{width:25},
  {color:'url(a)'},{dash:'x'},{fill:'#ff0000'}])
  assert.equal(changeShape(shape,{...edit,...patch}),undefined);
 const rect={...shape,tool:'rect',fill:'#ffffff',dash:'dashed'};
 const clear=changeShape(rect,edit);
 assert.ok(!('fill' in clear)&&!('dash' in clear));
});

test('moving an object preserves direction, style, all samples and original coordinates',()=>{
 const shape={tool:'pen',points:[[40,20],[10,50],[100,200]],width:5,color:'#112233'};
 const box=shapeBox(shape);
 assert.equal(translatedObject(shape,moveDelta(box,0,0)),shape);
 const moved=translatedObject(shape,moveDelta(box,-999,900));
 assert.deepEqual(moved,{...shape,points:[[30,420],[0,450],[90,600]]});
 assert.deepEqual(shape.points,[[40,20],[10,50],[100,200]]);
 assert.deepEqual(moveDelta(box,NaN,20),[0,0]);
 const caption={tool:'text',x:10,y:30,size:25,text:'Grüße'};
 assert.deepEqual(translatedObject(caption,moveDelta({x:8,y:5,w:90,h:30},999,999)),{...caption,x:812,y:595});
});
