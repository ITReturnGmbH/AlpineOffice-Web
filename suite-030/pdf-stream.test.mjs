import test from 'node:test';
import assert from 'node:assert/strict';
import {alpineTextChunks} from './pdf-stream.mjs';

const legacy=stream=>({getReader:()=>stream.getReader()});
test('PDF text preserves native streams',()=>{
 const stream=new ReadableStream();
 assert.equal(alpineTextChunks(stream),stream);
 assert.equal(stream.locked,false);
});
test('legacy PDF text reads all chunks and releases the reader',async()=>{
 const stream=new ReadableStream({start(c){c.enqueue('Wien');c.enqueue('Grüße');c.close();}});
 const text=[];
 for await(const part of alpineTextChunks(legacy(stream)))text.push(part);
 assert.deepEqual(text,['Wien','Grüße']);
 assert.equal(stream.locked,false);
});
test('legacy PDF text cancels interrupted reads and releases the reader',async()=>{
 let cancelled=false;
 const stream=new ReadableStream({start(c){c.enqueue(1);},cancel(){cancelled=true;}});
 for await(const part of alpineTextChunks(legacy(stream))){assert.equal(part,1);break;}
 assert.ok(cancelled);
 assert.equal(stream.locked,false);
});
test('legacy PDF text propagates stream errors and releases the reader',async()=>{
 const stream=new ReadableStream({start(c){c.error(Error('PDF read failed'));}});
 await assert.rejects(alpineTextChunks(legacy(stream)).next(),/PDF read failed/);
 assert.equal(stream.locked,false);
});
