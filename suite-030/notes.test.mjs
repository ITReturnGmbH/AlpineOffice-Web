import test from 'node:test';
import assert from 'node:assert/strict';
import {editNote} from './notes.mjs';

test('note markup wraps and unwraps the selected text and handles a leading empty paragraph',()=>{
 for(const [kind,mark] of [['bold','**'],['italic','*']]){
  const word='Wörter 😃';
  const edit=editNote(word,0,word.length,kind);
  assert.equal(edit.value,mark+word+mark);
  const undo=editNote(edit.value,edit.offset,edit.offset+edit.length,kind);
  assert.deepEqual([undo.start,undo.end,undo.value],[0,edit.value.length,word]);
 }
 assert.deepEqual(editNote('\nZwei',0,0,'heading'),{start:0,end:0,value:'## '});
 assert.deepEqual(editNote('A\n## Zwei',8,8,'heading'),{start:2,end:5,value:''});
 assert.throws(()=>editNote('A\nB',0,3,'italic'));
});

test('note tables preserve rectangular fields and reject unsupported input before editing',()=>{
 const text='A\tB\nÖ\t';
 assert.equal(editNote(text,0,text.length,'table').value,'| A | B |\n| --- | --- |\n| Ö |  |\n');
 for(const bad of ['A\tB\nC','A|\tB\nC\tD','A\tB\n'.repeat(101)])
  assert.throws(()=>editNote(bad,0,bad.length,'table'));
});

test('task list changes whole lines, skips blank lines and excludes an unselected next line',()=>{
 const source='Vorher\nÄpfel\n\nÖl 🏔️\nDanach';
 const edit=editNote(source,9,source.indexOf('Danach'),'tasks');
 assert.equal(edit.value,'- [ ] Äpfel\n\n- [ ] Öl 🏔️');
 assert.equal(source.slice(0,edit.start)+edit.value+source.slice(edit.end),'Vorher\n- [ ] Äpfel\n\n- [ ] Öl 🏔️\nDanach');
 assert.equal(editNote(edit.value,0,edit.value.length,'tasks').value,'Äpfel\n\nÖl 🏔️');
});

test('tasks preserve existing state and literal markers inside text',()=>{
 const source='- [X] Wien\nGraz [x]\n- [ ] Linz';
 assert.equal(editNote(source,0,source.length,'tasks').value,'- [X] Wien\n- [ ] Graz [x]\n- [ ] Linz');
 assert.equal(editNote('A\n',2,2,'tasks').value,'- [ ] ');
 assert.equal(editNote(source,5,5,'tasks').value,'Wien');
 assert.throws(()=>editNote('x'.repeat(200001),0,1,'tasks'),/Aufgabenliste/);
});
