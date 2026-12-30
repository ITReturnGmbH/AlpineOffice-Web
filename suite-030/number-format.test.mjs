import {test} from 'node:test';
import assert from 'node:assert/strict';
import {showNumber,excelFormat} from './number-format.mjs';

const show=(code,value)=>showNumber({formats:{A1:code}},'A1',value,String);
test('number masks affect display only, including zero and negative values',()=>{
 assert.equal(show('0.00',0),'0,00');
 assert.equal(show('0.000',1.1254),'1,125');
 assert.match(show('0.0%',-0.123),/-12,3\s*%/);
 assert.match(show('#,##0.00 "€"',7),/€/);
 for(const text of ['=1+2','00123','#BEZUG!',''])assert.equal(show('0.00',text),text);
 assert.equal(show('0.0000000000',0.125),'0.125');
 assert.equal(excelFormat('constructor'),undefined);
});
test('date masks follow the Excel 1900 calendar without local time shifts',()=>{
 for(const [serial,expected] of [[1,'01.01.1900'],[59,'28.02.1900'],[60,'29.02.1900'],[61,'01.03.1900'],[45292.5,'01.01.2024'],[2958465,'31.12.9999']])
  assert.equal(show('dd.mm.yyyy',serial),expected);
 assert.equal(show('yyyy-mm-dd',45292),'2024-01-01');
 assert.equal(show('dd.mm.yyyy',-1),'########');
});
test('range formatting accepts reversed bounds and rejects invalid input atomically',async()=>{
 const {assignFormat,validFormats}=await import('./number-format.mjs');
 const sheet={cells:{A1:'0.3',B2:'=A1'}};
 assignFormat(sheet,' b2:a1 ','0%');
 assert.deepEqual(sheet.formats,{A1:'0%',A2:'0%',B1:'0%',B2:'0%'});
 assert.ok(validFormats(sheet.formats));
 assert.ok(!validFormats({A1:'Bad'}));
 assert.ok(!validFormats({A201:'0%'}));
 for(const invalid of ['A1:Z201','A0','B1:A1:C1','B2:AA4'])assert.throws(()=>assignFormat(sheet,invalid,'0'));
 assert.equal(sheet.formats.A1,'0%');
 assignFormat(sheet,'A1:B2',undefined);
 assert.deepEqual(sheet,{cells:{A1:'0.3',B2:'=A1'}});
});
