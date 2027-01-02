import {test} from 'node:test';
import assert from 'node:assert/strict';
import {wordColumns,singleColumn,wordRow} from './word-table.mjs';

const cell=(width,colSpan=1,rowSpan=1)=>({style:{width},colSpan,rowSpan});
const table=(...rows)=>({rows:rows.map(cells=>({cells}))});

test('column operations follow vertical spans and exclude horizontally shared cells',()=>{
 const left=cell('2.54cm',1,2),right=cell('5.08cm'),lower=cell('5.08cm');
 const grid=table([left,right],[lower]);
 assert.deepEqual(wordColumns(grid),[1440,2880]);
 assert.deepEqual(singleColumn(grid,lower),[right,lower]);
 grid.rows.push({cells:[cell('7.62cm',2)]});
 assert.equal(singleColumn(grid,left),undefined);
 assert.deepEqual(wordColumns(grid),[1440,2880]);
});

test('ambiguous and malformed grids do not yield column widths',()=>{
 for(const grid of [
  table([cell('4cm',2)]),
  table([cell('2cm')],[cell('2cm'),cell('2cm')]),
  table([cell('2cm'),cell('2cm',1,2)],[cell('4cm',2)]),
  table([cell('2cm',1,0)]),
  table([cell('2cm',1,2)]),
  table([cell('4cm',251)])
 ])assert.equal(wordColumns(grid),undefined);
});

test('DOCX continuation consumes grid columns without consuming HTML cells',()=>{
 const nodes=[{tcPr:{vMerge:{}}},{tcPr:{gridSpan:{val:'2'}}}];
 const row={cells:[cell('',2)]};
 const read=()=>wordRow(nodes,row,[1000,1200,1600],(n,k)=>n[k],(n,k,a)=>n[k]?.[a]);
 assert.deepEqual(read(),[{ci:1,pr:nodes[1].tcPr,cell:row.cells[0],tw:2800}]);
 nodes[0].tcPr.vMerge.val='continue';
 assert.equal(read()[0].tw,2800);
 row.cells[0].colSpan=1;
 assert.deepEqual(read(),[]);
});
