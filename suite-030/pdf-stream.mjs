// AlpineOffice modification to PDF.js: read text chunks on WebKit versions
// without ReadableStream async iteration. Leave native streams untouched.
export function alpineTextChunks(stream){
 if(typeof stream[Symbol.asyncIterator]==='function')return stream;
 return (async function*(){
  const reader=stream.getReader();
  let finished=false;
  try{
   while(true){
    const {value,done}=await reader.read();
    if(done){finished=true;return;}
    yield value;
   }
  }finally{
   try{if(!finished)await reader.cancel();}
   finally{reader.releaseLock();}
  }
 })();
}
