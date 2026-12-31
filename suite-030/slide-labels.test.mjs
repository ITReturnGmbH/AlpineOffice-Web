import test from 'node:test';
import assert from 'node:assert/strict';
import {validLabels,labelHeight,labelPosition} from './slide-labels.mjs';

test('free slide labels fit the page and use a fixed color palette',()=>{
 const field={text:'Grüße <Tirol> & Wien',size:24,x:600,y:492,width:360,color:'127456'};
 assert.equal(labelHeight(24),48);
 assert.ok(validLabels(undefined)&&validLabels([])&&validLabels(Array(12).fill(field)));
 for(const items of [null,{},'x',[null],Array(13).fill(field)])assert.ok(!validLabels(items));
 for(const patch of [{size:18},{x:-1},{x:601},{y:493},{x:1.5},{text:' '},{text:'a\nb'},
  {text:'x'.repeat(81)},{width:59},{width:361},{width:'100'},{color:'url(a)'},{color:'#fff'}])
  assert.ok(!validLabels([{...field,...patch}]));
});

test('slide label movement rounds page coordinates and keeps the full box on the slide',()=>{
 const box={x:100,y:300,size:32,width:410};
 assert.deepEqual(labelPosition(box,5.4,-12.7),{x:105,y:287});
 assert.deepEqual(labelPosition(box,-150,-450),{x:0,y:0});
 assert.deepEqual(labelPosition(box,700,400),{x:550,y:476});
 assert.deepEqual(box,{x:100,y:300,size:32,width:410});
});
