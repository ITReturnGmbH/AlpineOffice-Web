import test from 'node:test';
import assert from 'node:assert/strict';
import {validLabels,labelHeight} from './slide-labels.mjs';

test('free slide labels fit the page and use a fixed color palette',()=>{
 const field={text:'Grüße <Tirol> & Wien',size:24,x:600,y:492,width:360,color:'127456'};
 assert.equal(labelHeight(24),48);
 assert.ok(validLabels(undefined)&&validLabels([])&&validLabels(Array(12).fill(field)));
 for(const items of [null,{},'x',[null],Array(13).fill(field)])assert.ok(!validLabels(items));
 for(const patch of [{size:18},{x:-1},{x:601},{y:493},{x:1.5},{text:' '},{text:'a\nb'},
  {text:'x'.repeat(81)},{width:59},{width:361},{width:'100'},{color:'url(a)'},{color:'#fff'}])
  assert.ok(!validLabels([{...field,...patch}]));
});
