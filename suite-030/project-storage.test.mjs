import test from 'node:test';
import assert from 'node:assert/strict';
import {checkImportSize030} from './project-storage.mjs';

function boundary(name,kind,mib){
 const size=mib*1024*1024;
 assert.doesNotThrow(()=>checkImportSize030({name,size},kind));
 assert.throws(()=>checkImportSize030({name,size:size+1},kind),new RegExp(mib+' MiB'));
}

test('generic and module-specific project containers accept exactly 85 MiB',()=>{
 boundary('Dokument.ALPINE',null,85);
 for(const kind of ['writer','calc','slides','draw','notes','pdf'])boundary('Dokument.a'+kind,kind,85);
});
test('Office files and misleading extensions retain the ordinary limit',()=>{
 for(const ext of ['docx','xlsx','pptx','odt','ods','csv','awriter.txt','alpine.json','pdf.zip']){
  boundary('Test.'+ext,null,25);
 }
});
test('PDF documents retain the separate 60 MiB limit',()=>{
 boundary('Test.PDF',null,60);
});
