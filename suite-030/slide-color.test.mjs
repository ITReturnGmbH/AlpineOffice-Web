import test from 'node:test';
import assert from 'node:assert/strict';
import {slideInk} from './slide-color.mjs';

test('slide ink maximizes contrast at the gray boundary and for saturated colors',()=>{
 for(const background of ['#FFFFFF','#767676','#00ff00','#ff0000'])
  assert.equal(slideInk(background),'#000000');
 for(const background of ['#000000','#757575','#0000ff'])
  assert.equal(slideInk(background),'#ffffff');
 assert.throws(()=>slideInk('#fff;display:none'));
});
