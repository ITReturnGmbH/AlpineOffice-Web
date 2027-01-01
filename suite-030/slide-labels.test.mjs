import test from 'node:test';
import assert from 'node:assert/strict';
import {labelWidth,copyLabel,labelFace,validLabels,labelHeight,labelPosition,labelOffset,orderedLabels} from './slide-labels.mjs';

test('free slide labels fit the page and use a fixed color palette',()=>{
 const field={text:'Grüße <Tirol> & Wien',size:24,x:600,y:492,width:360,color:'127456'};
 assert.equal(labelHeight(24),48);
 assert.ok(validLabels(undefined)&&validLabels([])&&validLabels(Array(12).fill(field)));
 for(const items of [null,{},'x',[null],Array(13).fill(field)])assert.ok(!validLabels(items));
 assert.ok(validLabels([{...field,text:'i'.repeat(78)+'🌲'}]));
 for(const text of ['i'.repeat(79)+'🌲','A\rB','A\u2028B','\ud800','\udc00','\ufffe','\uffff'])
  assert.ok(!validLabels([{...field,text}]));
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

test('text fields retain legacy centering and restrict alignment and underline',()=>{
 const field={text:'Alpen',size:20,x:60,y:470,width:360,color:'175AA6'};
 for(const align of ['left','right','center',undefined]){
  assert.ok(validLabels([{...field,align,underline:true}]));
  assert.ok(validLabels([{...field,align,underline:false}]));
 }
 for(const patch of [{align:null},{align:'start'},{align:'toString'},{underline:'false'},{underline:1}])
  assert.ok(!validLabels([{...field,...patch}]));
 assert.equal(labelOffset(360,80),140);
 assert.equal(labelOffset(360,80,'center'),140);
 assert.equal(labelOffset(360,80,'left'),10);
 assert.equal(labelOffset(360,80,'right'),270);
});

test('paint order moves only the chosen label and never mutates the saved page',()=>{
 const items=Object.freeze(['a','b','c','d']);
 assert.deepEqual(orderedLabels(items,1,3,'B'),['a','c','d','B']);
 assert.deepEqual(orderedLabels(items,3,1,'D'),['a','D','b','c']);
 assert.deepEqual(orderedLabels(items,2,2,'C'),['a','b','C','d']);
 assert.deepEqual(orderedLabels(items,4,0,'E'),['E','a','b','c','d']);
 assert.deepEqual(orderedLabels([],0,0,'first'),['first']);
 for(const [from,to] of [[-1,0],[0,-1],[0,4],[4,5],[5,0],[1.5,2],[0,NaN]])
  assert.throws(()=>orderedLabels(items,from,to,'x'));
 assert.throws(()=>orderedLabels(Array(12),12,0,'extra'));
});

test('slide typefaces accept only packaged variants and keep legacy labels unchanged',()=>{
 const field={text:'Österreich',size:20,x:60,y:120,width:360,color:'175AA6'};
 assert.equal(labelFace().family,'DejaVu Sans');
 assert.equal(labelFace().file,null);
 for(const face of ['Regular','Bold','Italic','BoldItalic']){
  assert.ok(validLabels([{...field,face}]));
  const font=labelFace(face);
  assert.equal(font.family,'Liberation Sans');
  assert.equal(font.bold,face.includes('Bold'));
  assert.equal(font.italic,face.includes('Italic'));
  assert.equal(font.file,'LiberationSans-'+face+'.ttf');
 }
 for(const face of [null,1,false,'../Bold','inherit','constructor',['Bold']]){
  assert.equal(validLabels([{...field,face}]),false);
  assert.throws(()=>labelFace(face));
 }
});

test('copied labels retain their appearance and stay inside all four page edges',()=>{
 const field={text:'Wien',size:32,x:600,y:476,width:360,color:'127456',align:'right',face:'BoldItalic',underline:true};
 const occupied={...field,y:404};
 assert.equal(copyLabel(field,[field,occupied]).y,332);
 for(const [x,y,width,left,top] of [[600,476,360,600,404],[0,0,360,0,72],[0,476,960,0,404],[4,2,955,4,74]]){
  const original=Object.freeze({...field,x,y,width});
  const copy=copyLabel(original);
  assert.deepEqual(copy,{...original,x:left,y:top});
  assert.ok(validLabels([original,copy]));
 }
});

test('slide label width stays on the page and allows for text and both insets',()=>{
 const field={x:590,width:360};
 assert.equal(labelWidth(field,20,1),60);
 assert.equal(labelWidth(field,95.3,1),116);
 assert.equal(labelWidth(field,95.3,178.7),179);
 assert.equal(labelWidth(field,95.3,999),370);
 assert.equal(labelWidth(field,400,23),360);
 assert.equal(labelWidth(field,Infinity,340),360);
 assert.equal(labelWidth(field,Infinity,390),370);
});
