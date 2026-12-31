import assert from 'node:assert/strict';

// Only answer the discard prompt produced by this one action.
export async function discardPrompt(page,action,accept){
 const messages=[];
 const handle=async dialog=>{
  messages.push([dialog.type(),dialog.message()]);
  if(accept&&dialog.type()==='confirm'&&dialog.message().startsWith('Offenen Textentwurf verwerfen?'))await dialog.accept();
  else await dialog.dismiss();
 };
 page.on('dialog',handle);
 try{await action();}
 finally{page.off('dialog',handle);}
 assert.equal(messages.length,1);
 assert.equal(messages[0][0],'confirm');
 assert.match(messages[0][1],/^Offenen Textentwurf verwerfen\?/);
}
