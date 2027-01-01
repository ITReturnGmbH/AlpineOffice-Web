// Independent Gregorian oracle for each month-end in the supported date range.
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {calendar030} from '../suite-030/references.mjs';

const rows=execFileSync('python3',['-c',`
from datetime import date
from calendar import monthrange
for year in range(1900,10000):
    for month in range(1,13):
        if year==1900 and month<=2:
            continue
        day=monthrange(year,month)[1]
        end=date(year,month,day)
        print(year, month, day, (end-date(1899,12,30)).days, end.weekday())
`],{encoding:'utf8',maxBuffer:4*1024*1024}).trim().split('\n');
assert.equal(rows.length,97198);
let previous;
for(const row of rows){
 const [year,month,day,serial,weekday]=row.split(' ').map(Number);
 assert.equal(calendar030('DATUM',[year,month,day]),serial,row);
 assert.equal(calendar030('DATUM',[year,month+1,0]),serial,row);
 assert.equal(calendar030('JAHR',[serial+.95]),year,row);
 assert.equal(calendar030('MONAT',[serial+.95]),month,row);
 assert.equal(calendar030('TAG',[serial+.95]),day,row);
 assert.equal(calendar030('WOCHENTAG',[serial+.95]),(weekday+1)%7+1,row);
 assert.equal(calendar030('WOCHENTAG',[serial,3]),weekday,row);
 for(let first=0;first<7;first++)
  assert.equal(calendar030('WOCHENTAG',[serial,11+first]),(weekday+7-first)%7+1,row);
 assert.equal(calendar030('MONATSENDE',[serial-day+1,0]),serial,row);
 if(previous){
  const clipped=Math.min(previous.day,day);
  assert.equal(calendar030('EDATUM',[previous.serial+.95,1]),serial-day+clipped,row);
  assert.equal(calendar030('EDATUM',[serial,-1]),previous.serial-previous.day+clipped,row);
  assert.equal(calendar030('MONATSENDE',[serial,-1]),previous.serial,row);
  assert.equal(calendar030('MONATSENDE',[previous.serial,1]),serial,row);
 }
 previous={day,serial};
}
console.log('PASS',rows.length,'calendar month ends including fractional times');
