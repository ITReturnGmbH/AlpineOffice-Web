export const slidePalette=[['Bergsee','#143963'],['Firn','#eaf5fa'],['Tanne','#144639'],
  ['Salbei','#cce6d5'],['Abendrot','#7d263b'],['Sand','#fce6c8']];

// Pick the higher WCAG contrast ratio for an opaque sRGB slide background.
export function slideInk(color){
 if(!/^#[\da-f]{6}$/i.test(color))throw Error('Ungültige Folienfarbe.');
 const [r,g,b]=color.slice(1).match(/../g).map(pair=>{
  const n=parseInt(pair,16)/255;
  return n<=0.04045?n/12.92:((n+0.055)/1.055)**2.4;
 });
 const light=0.2126*r+0.7152*g+0.0722*b;
 return (light+0.05)/0.05>=1.05/(light+0.05)?'#000000':'#ffffff';
}
