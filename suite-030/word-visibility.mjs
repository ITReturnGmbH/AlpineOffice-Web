// Work only on verified XML, before the HTML importer can flatten hidden text.
// Do not modify the source File, field instructions or structural markers.
const word='http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const strict='http://purl.oclc.org/ooxml/wordprocessingml/main';
const style='urn:oasis:names:tc:opendocument:xmlns:style:1.0';
const text='urn:oasis:names:tc:opendocument:xmlns:text:1.0';
const child=(node,ns,name)=>{
 for(const item of node?.children||[])if(item.namespaceURI===ns&&item.localName===name)return item;
};

export function resolveVisibility(styles,name,toggle=false){
 let state;
 const seen=new Set();
 while(name&&styles.has(name)){
  if(seen.has(name)||seen.size>=64)throw Error('Ausgeblendeter Text kann wegen einer ungültigen Formatvorlage nicht geprüft werden.');
  seen.add(name);
  const item=styles.get(name);
  if(toggle){
   if(item.hidden)state=!state;
  }else if(item.hidden!==undefined)return item.hidden;
  name=item.parent;
 }
 return state;
}

function wordFilter(styles,ns){
 const get=(node,name)=>child(node,ns,name);
 const value=node=>node?.getAttributeNS(ns,'val');
 const hidden=props=>{
  const flag=get(props,'vanish');
  if(flag)return !['0','false','off'].includes(value(flag)?.trim().toLowerCase());
 };
 const definitions=new Map();
 let normal;
 for(const node of styles?.getElementsByTagNameNS(ns,'style')||[]){
  const id=node.getAttributeNS(ns,'styleId');
  if(node.getAttributeNS(ns,'type')==='paragraph'&&['1','true','on'].includes(node.getAttributeNS(ns,'default')))normal=id;
  definitions.set(id,{parent:value(get(node,'basedOn')),hidden:hidden(get(node,'rPr'))});
 }
 const defaults=get(styles?.documentElement,'docDefaults');
 const base=!!hidden(get(get(defaults,'rPrDefault'),'rPr'));
 const toggles=name=>!!resolveVisibility(definitions,name,true);
 const hasHiddenStyles=!!styles?.getElementsByTagNameNS(ns,'vanish').length;
 return xml=>{
  let changed=false;
  if(!hasHiddenStyles&&!xml.getElementsByTagNameNS(ns,'vanish').length)return false;
  const paragraphs=new Map();
  // Snapshot before clearing text to avoid rescanning a live collection.
  for(const run of Array.from(xml.getElementsByTagNameNS(ns,'r'))){
   const props=get(run,'rPr');
   let hide=hidden(props);
   if(hide===undefined){
    const paragraph=run.closest('p');
    if(!paragraphs.has(paragraph)){
     const paragraphStyle=value(get(get(paragraph,'pPr'),'pStyle'))||normal;
     paragraphs.set(paragraph,base!==toggles(paragraphStyle));
    }
    hide=paragraphs.get(paragraph)!==toggles(value(get(props,'rStyle')));
   }
   if(!hide)continue;
   for(const node of run.children){
    if(node.namespaceURI===ns&&['t','delText'].includes(node.localName)&&node.textContent){
     node.textContent='';
     changed=true;
    }
   }
  }
  return changed;
 };
}

function odtFilter(styles,content){
 const families={text:new Map(),paragraph:new Map()};
 for(const doc of [styles,content]){
  for(const node of doc?.getElementsByTagNameNS(style,'style')||[]){
   const family=node.getAttributeNS(style,'family');
   if(!Object.hasOwn(families,family))continue;
   const display=child(node,style,'text-properties')?.getAttributeNS(text,'display');
   families[family].set(node.getAttributeNS(style,'name'),{
    hidden:display?display==='none':undefined,parent:node.getAttributeNS(style,'parent-style-name')
   });
  }
 }
 return xml=>{
  let changed=false;
  // A field may occur after the text it hides, even inside a span.
  // Collect its nearest paragraph before changing the live XML tree.
  const removed=new Set();
  const isHidden=node=>['true','1'].includes(node.getAttributeNS(text,'is-hidden')?.trim());
  function visit(node,inherited,depth,paragraph){
   if(depth>100)throw Error('ODT enthält zu viele verschachtelte Elemente.');
   let hidden=inherited;
   if(node.namespaceURI===text){
    const attr=name=>node.getAttributeNS(text,name);
    const name=node.localName;
    if(name==='p'||name==='h')paragraph=node;
    if(name==='hidden-paragraph'&&paragraph&&isHidden(node))removed.add(paragraph);
    if((name==='section'&&(attr('display')==='none'||isHidden(node)))||
       (name==='hidden-text'&&isHidden(node))){
     node.replaceChildren();
     changed=true;
     return;
    }
    const family=['p','h'].includes(name)?families.paragraph:families.text;
    hidden=resolveVisibility(family,attr('style-name'))??hidden;
   }
   for(const part of node.childNodes){
    if(part.nodeType===1)visit(part,hidden,depth+1,paragraph);
    else if(hidden&&(part.nodeType===3||part.nodeType===4)&&part.data){
     part.data='';
     changed=true;
    }
   }
  }
  visit(xml.documentElement,false,0);
  for(const p of removed)p.remove();
  return changed||removed.size>0;
 };
}

export async function visibleWriterCopy(zip,part,xml,parseXml){
 const odt=part==='content.xml';
 const stylePart=odt?'styles.xml':'word/styles.xml';
 const read=async name=>parseXml(await zip.file(name).async('text'));
 const styles=zip.file(stylePart)?await read(stylePart):null;
 const ns=xml.documentElement.namespaceURI===strict?strict:word;
 const filter=odt?odtFilter(styles,xml):wordFilter(styles,ns);
 let changed=false;
 const clean=(path,doc)=>{
  if(!filter(doc))return;
  zip.file(path,new XMLSerializer().serializeToString(doc),{createFolders:false});
  changed=true;
 };
 clean(part,xml);
 if(odt&&styles)clean(stylePart,styles);
 if(!odt){
  for(const path of Object.keys(zip.files)){
   if(/^word\/(?:header\d*|footer\d*|comments|footnotes|endnotes)\.xml$/i.test(path))clean(path,await read(path));
  }
 }
 return changed;
}
