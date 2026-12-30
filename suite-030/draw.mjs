// Preserve the start of long pen strokes. Thin the existing samples when
// the point budget fills, leaving room for the rest of the gesture.
export function extendStroke(shape,point){
 const points=shape.points;
 if(shape.tool!=='pen'||(points.length===2&&points[0]===points[1])){points[1]=point;return;}
 if(points.length>=5000){
  let write=2;
  for(let read=3;read<points.length;read+=2)points[write++]=points[read];
  points.length=write;
 }
 points.push(point);
}
