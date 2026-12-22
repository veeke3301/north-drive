// The old E34 window trim describes the hooked side opening, not a solid
// C-pillar. Fill only between its trailing edge and the *outside* edge of the
// existing rear glass. World/camera/physical dimensions remain untouched.
export function makeE34QuarterPillar(c,side,paint,{windowEdge,rearUpper,rearFoot,zAt,topPoint,shell}){
 const base=c.width*.5;
 // Matches the exact end column (|u|=1) of garage-models' rear windshield.
 const glass=(v)=>[side*base*(rearUpper[1]+(rearFoot[1]-rearUpper[1])*v),
   (rearUpper[2]-.047)*(1-v)+(rearFoot[2]-.040)*v,
   zAt(c,rearUpper[0]+(rearFoot[0]-rearUpper[0])*v)];
 const A=glass(0),B=glass(1),pos=[],idx=[],rows=[];
 const mix=(a,b,u)=>a.map((v,k)=>v+(b[k]-v)*u);
 // Gentle outward roll follows the old side-glass silhouette. Never displace
 // the attachment rails; they already coincide with the glass/seal vertices.
 for(const a of windowEdge){
   const b=glass(Math.max(0,Math.min(1,(a[1]-A[1])/(B[1]-A[1]))));
   rows.push([a,mix(a,b,.36),mix(a,b,.72),b]);
 }
 const bel=windowEdge.at(-1),step=rows.at(-1);
 const sill=step.map((_,j)=>mix(bel,B,j/(step.length-1)));
 rows.push(sill);
 const foot=sill.map(q=>{
   const garageZ=q[2],bodyTop=topPoint(c,garageZ,Math.min(.995,Math.abs(q[0])/(base*.977)));
   return [q[0],Math.min(q[1]-.001,bodyTop[1]-.003),q[2]];
 });
 rows.push(foot);
 // Between the two moderately convex planes the normal turns continuously;
 // use a millimetre-scale crown, not an enlarged floating exterior overlay.
 rows.forEach((row,i)=>row.forEach((p,j)=>{
   const v=i/(rows.length-1),u=j/(row.length-1),g=.003*Math.sin(Math.PI*v)*Math.sin(Math.PI*u);
   pos.push(p[0]+side*g,p[1],p[2]);
   if(i&&j){const q=i*row.length+j,l=q-row.length;
     const a=[l-1,l,q],b=[l-1,q,q-1];idx.push(...(side>0?a:a.reverse()));
     // The first point on the small sill is shared by the previous row.
     if(i!==rows.length-2||j!==1)idx.push(...(side>0?b:b.reverse()));}
 }));
 return shell(pos,idx,paint,'e34-stamped-lower-c-pillar');
}
