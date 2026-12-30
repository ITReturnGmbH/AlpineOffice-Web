// A static SVG snapshot of a selected label/value range. No links, events,
// embedded markup or references to other workbook data in the download.
export function series(range,read){
 const {width,height,left,top}=range;
 if(width!==2||height<2||height>16)throw Error('Bitte 2 bis 16 Zeilen in zwei Spalten ohne Kopfzeile markieren. Links stehen Namen und rechts Zahlen.');
 const rows=[];
 for(let i=0;i<height;i++){
  const address=String.fromCharCode(left+1)+(top+i);
  const label=String(read(String.fromCharCode(left)+(top+i))).trim(),value=read(address);
  if(!label||label.length>36||/[\u0000-\u001f]/.test(label))
   throw Error('Bitte einzeilige Beschriftungen mit 1 bis 36 Zeichen verwenden.');
  if(!Number.isFinite(value)||Math.abs(value)>1e15)throw Error(address+' benötigt einen Zahlenwert bis ±10¹⁵.');
  rows.push({label,value});
 }
 const low=Math.min(0,...rows.map(r=>r.value)),high=Math.max(0,...rows.map(r=>r.value));
 const fraction=value=>(value-low)/(high-low||1);
 return {rows:rows.map(r=>({...r,ratio:fraction(r.value)})),zero:fraction(0)};
}

export function chartDialog(ctx,data,range,download){
 const panel=document.createElement('div'),select=document.createElement('select');
 const save=document.createElement('button'),note=document.createElement('p');
 panel.className='chart-dialog';
 select.setAttribute('aria-label','Diagrammtyp');
 select.add(new Option('Balken','bar'));select.add(new Option('Linie','line'));
 note.textContent='Aktuelle Zahlenwerte ohne Zellformatierung. Das Diagramm wird separat als SVG gespeichert.';
 save.textContent='Diagramm als SVG';save.type='button';save.className='primary';
 const {rows,zero}=data;
 const root=document.createElementNS('http://www.w3.org/2000/svg','svg');
 root.setAttribute('role','img');
 const fmt=n=>n.toLocaleString('de-AT',{maximumSignificantDigits:15,
  notation:n!==0&&(Math.abs(n)<0.0001||Math.abs(n)>1e12)?'scientific':'standard'});
 const measure=document.createElement('canvas').getContext('2d');
 measure.font='16px sans-serif';
 function fit(text,max){
  return measure.measureText(text).width>max?{textLength:max,lengthAdjust:'spacingAndGlyphs'}:{};
 }
 function draw(){
  root.replaceChildren();
  const bar=select.value==='bar',y0=bar?74:288,height=y0+rows.length*36+12;
  root.setAttribute('viewBox','0 0 960 '+height);
  root.setAttribute('width',960);root.setAttribute('height',height);
  function node(tag,attrs,text){
   const el=document.createElementNS(root.namespaceURI,tag);
   for(const [key,value] of Object.entries(attrs))el.setAttribute(key,value);
   if(text!==undefined)el.textContent=text;
   root.append(el);
  }
  const title=(bar?'Balken':'Linie')+' · '+range;
  node('title',{},title);
  node('desc',{},rows.map(r=>r.label+' '+fmt(r.value)).join(', '));
  node('rect',{width:960,height,fill:'#fff'});
  const label=(x,y,text,attrs={})=>node('text',{x,y,fill:'#163049','font-size':16,'font-family':'sans-serif',...attrs},text);
  label(24,36,title,{'font-weight':'bold','font-size':22});
  if(bar){
   node('line',{x1:440+280*zero,x2:440+280*zero,y1:54,y2:height-16,stroke:'#60768a'});
  }else{
   const points=rows.map(({ratio},i)=>[40+880*i/(rows.length-1),222-155*ratio]);
   node('line',{x1:30,x2:930,y1:222-155*zero,y2:222-155*zero,stroke:'#60768a'});
   node('polyline',{points:points.map(p=>p.join(',')).join(' '),fill:'none',stroke:'#164e85','stroke-width':3});
   points.forEach(([cx,cy],i)=>{
    node('circle',{cx,cy,r:6,fill:'#164e85'});label(cx,251,i+1,{'text-anchor':'middle'});
   });
  }
  rows.forEach(({label:name,value,ratio},i)=>{
   const y=y0+36*i;
   node('line',{x1:24,x2:936,y1:y+17,y2:y+17,stroke:'#dae4ec'});
   const key=(i+1)+'. '+name,number=fmt(value);
   label(24,y+5,key,fit(key,395));
   label(936,y+5,number,{'text-anchor':'end',...fit(number,200)});
   if(bar)node('rect',{x:440+280*Math.min(zero,ratio),y:y-10,width:280*Math.abs(zero-ratio),height:20,fill:value<0?'#9b3240':'#164e85'});
  });
 }
 select.onchange=draw;draw();
 save.onclick=()=>download('Diagramm-'+select.value+'.svg',new Blob([new XMLSerializer().serializeToString(root)],{type:'image/svg+xml'}));
 panel.append(select,note,root,save);ctx.show('Diagramm aus Auswahl',panel);
}
