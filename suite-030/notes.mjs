// Keep text as the only source of truth, including for old projects and .md.
// This is a deliberately small Markdown subset. Never evaluate raw HTML,
// remote images or link targets in the preview.
const taskMark=/^- \[([ xX])\] /;
function taskList(text,start,end){
 // A selection ending at the next line's start excludes that line.
 const first=start?text.lastIndexOf('\n',start-1)+1:0;
 const stop=end>start&&text[end-1]==='\n'?end-1:text.indexOf('\n',end);
 const last=stop<0?text.length:stop;
 if(last-first>200000)throw Error('Bitte bis zu 200.000 Zeichen für die Aufgabenliste auswählen.');
 const rows=text.slice(first,last).split('\n');
 const nonempty=rows.filter(line=>line.trim());
 const remove=nonempty.length>0&&nonempty.every(line=>taskMark.test(line));
 const value=rows.map(line=>{
  if(remove)return line.replace(taskMark,'');
  if(taskMark.test(line)||(!line.trim()&&rows.length>1))return line;
  return '- [ ] '+line;
 }).join('\n');
 return {start:first,end:last,value,offset:0,length:start===end?0:value.length};
}
export function editNote(text,start,end,kind){
 if(kind==='tasks')return taskList(text,start,end);
 const selected=text.slice(start,end);
 if(kind==='bold'||kind==='italic'){
  if(!selected.trim()||/[\n*]/.test(selected))throw Error('Bitte Text ohne Sternchen in einer Zeile auswählen.');
  const mark=kind==='bold'?'**':'*';
  const remove=text.slice(0,start).endsWith(mark)&&text.slice(end).startsWith(mark);
  if(remove)return {start:start-mark.length,end:end+mark.length,value:selected,offset:0,length:selected.length};
  return {start,end,value:mark+selected+mark,offset:mark.length,length:selected.length};
 }
 if(kind==='heading'){
  const pos=start?text.lastIndexOf('\n',start-1)+1:0;
  return {start:pos,end:pos+(text.startsWith('## ',pos)?3:0),value:text.startsWith('## ',pos)?'':'## '};
 }
 if(kind!=='table')throw Error('Unbekannte Formatierung.');
 if(selected.length>100000)throw Error('Bitte einen kleineren Tabellenbereich auswählen.');
 const rows=selected?selected.split('\n').map(line=>line.split('\t')):[['Spalte 1','Spalte 2'],['Wert 1','Wert 2']];
 const width=rows[0].length;
 if(width<2||width>12||rows.length<2||rows.length>100||selected.includes('|')||rows.some(r=>r.length!==width))
  throw Error('Bitte einen rechteckigen Bereich mit Tabulatoren auswählen (2–12 Spalten, 2–100 Zeilen, ohne |) oder die Auswahl aufheben.');
 rows.splice(1,0,Array(width).fill('---'));
 const value=rows.map(row=>'| '+row.join(' | ')+' |').join('\n');
 return {start,end,value:(start&&text[start-1]!=='\n'?'\n':'')+value+(text[end]==='\n'?'':'\n')};
}

function inline(node,line){
 for(const part of line.split(/(\*\*[^*]+\*\*|\*[^*]+\*)/g)){
  if(part.length<3||!part.startsWith('*')||!part.endsWith('*')){node.append(part);continue;}
  const bold=part.startsWith('**'),tag=document.createElement(bold?'strong':'em');
  tag.textContent=bold?part.slice(2,-2):part.slice(1,-1);node.append(tag);
 }
}
function preview(text,update){
 if(text.length>200000||text.split('\n',5002).length>5000)
  throw Error('Vorschau bis 200.000 Zeichen und 5.000 Zeilen. Der Text bleibt vollständig erhalten.');
 const panel=document.createElement('article');
 panel.className='note-preview';
 const lines=text.split('\n');
 let offset=0;
 const starts=lines.map(line=>{const start=offset;offset+=line.length+1;return start;});
 const cells=line=>line?.startsWith('|')&&line.endsWith('|')?line.slice(1,-1).split('|').map(v=>v.trim()):[];
 for(let i=0;i<lines.length;i++){
  const line=lines[i],head=cells(line),divider=cells(lines[i+1]);
  if(head.length>=2&&head.length===divider.length&&divider.every(value=>value==='---')){
   const table=document.createElement('table');
   const add=(values,tag)=>{
    const row=table.insertRow();
    for(const value of values){
     const cell=document.createElement(tag);inline(cell,value);row.append(cell);
    }
   };
   add(head,'th');i++;
   while(cells(lines[i+1]).length===head.length)add(cells(lines[++i]),'td');
   panel.append(table);continue;
  }
  const task=taskMark.exec(line);
  if(task){
   const label=document.createElement('label'),box=document.createElement('input'),body=document.createElement('span');
   label.className='note-task';
   box.type='checkbox';box.checked=task[1]!==' ';
   const title=line.slice(task[0].length);
   if(!title.trim())box.setAttribute('aria-label','Aufgabe in Zeile '+(i+1));
   inline(body,title);
   box.onchange=()=>{
    if(!update(starts[i]+3,box.checked))box.checked=!box.checked;
   };
   label.append(box,body);panel.append(label);continue;
  }
  const heading=line.startsWith('## '),block=document.createElement(heading?'h2':'div');
  inline(block,heading?line.slice(3):line);panel.append(block);
 }
 return panel;
}
export function noteTools(ctx,view,tool,endEdit){
 const field=()=>view.body.querySelector('.note textarea');
 // Large multiline insertions can stall the native per-line editing path.
 // Replace just the selection and publish one change to the page history.
 function publish(el){
  endEdit();el.dispatchEvent(new Event('input',{bubbles:true}));endEdit();
 }
 function bulkInsert(event){
  const el=field();
  if(!el||event.defaultPrevented||!event.cancelable||event.target!==el||el.readOnly||el.disabled||event.isComposing)return;
  // Do not interfere with composition, autocorrect, drag/drop or native undo.
  if(event.type==='beforeinput'&&event.inputType!=='insertText')return;
  const text=event.type==='paste'?event.clipboardData?.getData('text/plain'):event.data;
  if(!text||text.length<8192||!/[\r\n]/.test(text))return;
  const value=text.replace(/\r\n?/g,'\n');
  if(el.maxLength>=0&&el.value.length-el.selectionEnd+el.selectionStart+value.length>el.maxLength)return;
  event.preventDefault();
  el.setRangeText(value,el.selectionStart,el.selectionEnd,'end');
  publish(el);
 }
 view.body.addEventListener('paste',bulkInsert);
 view.body.addEventListener('beforeinput',bulkInsert);
 function format(kind){
  const el=field(),change=editNote(el.value,el.selectionStart,el.selectionEnd,kind);
  el.focus();
  el.setRangeText(change.value,change.start,change.end,'end');
  if(change.length){
   const start=change.start+change.offset;
   el.setSelectionRange(start,start+change.length);
  }
  publish(el);
 }
 const tools=[['Fett','bold'],['Kursiv','italic'],['Überschrift','heading'],['Aufgabenliste','tasks'],['Tabelle','table']]
  .map(([title,kind])=>tool(title,()=>format(kind)));
 tools.push(tool('Markdown-Vorschau',()=>{
  const el=field();
  let source=el.value;
  const panel=preview(source,(position,checked)=>{
   if(!el.isConnected||el!==field()||el.value!==source||el.readOnly||el.disabled){
    ctx.notice('Die Notiz hat sich geändert. Bitte die Vorschau erneut öffnen.');
    return false;
   }
   el.setRangeText(checked?'x':' ',position,position+1,'preserve');
   source=el.value;
   publish(el);
   return true;
  });
  const image=view.body.querySelector('.note .slide-image');
  if(image)panel.append(image.cloneNode());
  ctx.show('Markdown-Vorschau',panel);
 }));
 view.ribbon={Start:view.toolbar,Format:tools};
}
