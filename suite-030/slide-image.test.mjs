import test from 'node:test';
import assert from 'node:assert/strict';
import {noteImageMarkup,validPicture,pictureBox,rasterSize} from './slide-image.mjs';

test('reject unsupported image bytes, oversized dimensions and false metadata',()=>{
 const png=Buffer.from('89504e470d0a1a0a0000000d494844520000040000000200','hex');
 assert.deepEqual(rasterSize(png),{type:'image/png',width:1024,height:512});
 assert.throws(()=>rasterSize(png.subarray(0,23)));
 assert.throws(()=>rasterSize(Buffer.from('<svg></svg>')));
 assert.throws(()=>rasterSize(Buffer.from('ffd8ffe00000','hex')));
 const jpeg=Buffer.from('ffd8ffe00004aabbffc00008080100020003','hex');
 assert.deepEqual(rasterSize(jpeg),{type:'image/jpeg',width:512,height:256});
 png.writeUInt32BE(20000,16);
 assert.throws(()=>rasterSize(png));
 for(const data of ['https://example.invalid/pic.png','data:image/png;base64,abc"','data:image/png;base64,'+'a'.repeat(1200000)]){
  assert.equal(validPicture({data,width:1,height:1,alt:'Titel'}),false);
 }
});
test('fit slide image without distortion to the right of text',()=>{
 const pic={data:'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',width:1,height:1,alt:'Punkt'};
 const label=noteImageMarkup({picture:{...pic,alt:'Berg ](Ziel) <b> &\n#'}});
 assert.ok(label.includes('Berg &#93;&#40;Ziel&#41; &#60;b&#62; &#38;&#10;&#35;'));
 assert.ok(label.endsWith(']('+pic.data+')'));
 assert.throws(()=>noteImageMarkup({picture:{...pic,data:'https://example.invalid'}}));
 assert.deepEqual(pictureBox(pic),{x:549,y:163,width:334,height:334});
 assert.deepEqual(pictureBox({...pic,side:'left',percent:50}),{x:160.5,y:246.5,width:167,height:167});
 assert.deepEqual(pictureBox({...pic,x:626,y:206}),{x:626,y:206,width:334,height:334});
 assert.equal(validPicture({...pic,x:0,y:0},false),false);
 for(const position of [{x:627,y:0},{x:0,y:207},{x:10},{y:10},{x:1.5,y:1},{x:0,y:-1},{x:null,y:0}]){
  assert.throws(()=>pictureBox({...pic,...position}));
 }
 assert.throws(()=>pictureBox({...pic,percent:'50'}));
 assert.throws(()=>pictureBox({...pic,side:'center'}));
 assert.throws(()=>pictureBox({...pic,width:2}));
 assert.throws(()=>pictureBox({...pic,alt:'x'.repeat(251)}));
});

test('slide shapes use a single validated slot and bounded geometry',async()=>{
 const {validShape,shapeBox}=await import('./slide-image.mjs');
 const shape={kind:'ellipse',side:'left',color:'127456',percent:75};
 assert.ok(validShape({}));
 assert.deepEqual(shapeBox({shape}),{x:106,y:226.5,width:276,height:207});
 for(const page of [{shape:null},{shape,picture:{}},{shape,table:true},
  ...[{kind:'path'},{side:'center'},{color:'FFFFFF'},{percent:0},{percent:'75'}].map(change=>({shape:{...shape,...change}}))]){
  assert.equal(validShape(page),false);
  assert.throws(()=>shapeBox(page));
 }
});

test('free shape coordinates must fit both dimensions at the chosen size',async()=>{
 const {validShape,shapeBox}=await import('./slide-image.mjs');
 const shape={kind:'triangle',color:'B54708',side:'right',percent:50,x:776,y:402};
 assert.deepEqual(shapeBox({shape}),{x:776,y:402,width:184,height:138});
 for(const change of [{x:777},{y:403},{x:-1},{y:0.1},{y:null},{x:'0'},{x:undefined},{percent:75}]){
  assert.equal(validShape({shape:{...shape,...change}}),false);
 }
});

test('free portrait pictures preserve fractional height and reject coordinates beyond the slide',()=>{
 const png=Buffer.from('89504e470d0a1a0a0000000d494844520000000100000002','hex');
 const pic={data:'data:image/png;base64,'+Buffer.concat([png,Buffer.alloc(16)]).toString('base64'),
  width:1,height:2,percent:75,alt:'Hochformat',x:834,y:289};
 assert.deepEqual(pictureBox(pic),{x:834,y:289,width:125.25,height:250.5});
 for(const change of [{x:835},{y:290},{width:{}},{height:'2'}])assert.equal(validPicture({...pic,...change}),false);
});

test('resize snaps at half steps and stays within the slide without moving its anchor',async()=>{
 const {fittingPercent}=await import('./slide-image.mjs');
 const size=percent=>({width:368*percent/100,height:276*percent/100});
 const snap=(requested,x=0,y=0)=>fittingPercent({x,y},size,requested);
 assert.deepEqual([-50,62.49,62.5,87.49,87.5,200].map(value=>snap(value)),[50,50,75,75,100,100]);
 assert.equal(snap(100,592,264),100);
 assert.equal(snap(100,593,264),75);
 assert.equal(snap(100,684,333),75);
 assert.equal(snap(100,684,334),50);
 assert.equal(snap(100,776,402),50);
});
