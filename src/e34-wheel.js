// Original mesh guided by the photographed MY1992 sport wheel. No OEM logo
// bitmap or mesh. Local +Z points towards the driver's chest.
import {BufferGeometry,Float32BufferAttribute,Group,Mesh,MeshStandardMaterial,
 CylinderGeometry,TorusGeometry} from 'three';
const TAU=2*Math.PI,grip=.018;
export const E34_RIM=Object.freeze({radius:.173,verticalScale:.965});
function latheGrid(rings,closed,mat,name,reverse=false){
 const n=rings[0].length,idx=[],geo=new BufferGeometry();
 for(let i=0;i<rings.length-(closed?0:1);i++){
   const k=(i+1)%rings.length;
   for(let j=0;j<n;j++){
     const l=(j+1)%n,a=i*n+j,b=i*n+l,c=k*n+j,d=k*n+l;
     if(reverse)idx.push(a,b,c,b,d,c);else idx.push(a,c,b,b,c,d);
   }
 }
 geo.setAttribute('position',new Float32BufferAttribute(rings.flat(2),3));
 geo.setIndex(idx);geo.computeVertexNormals();const obj=new Mesh(geo,mat);obj.name=name;return obj;
}
function ellipse(a,r,z,dy=0){
 const c=Math.cos(a),s=Math.sin(a);
 return [r*c,r*E34_RIM.verticalScale*s+dy,z+.003*Math.sin(2*a)];
}
function rimSection(a,radius=grip){
 return Array.from({length:12},(_,j)=>{
   const b=TAU*j/12;
   return ellipse(a,E34_RIM.radius+radius*Math.cos(b),radius*Math.sin(b));
 });
}
function moldedPad(mat){
 // Measured silhouette RELATIONSHIPS only. Rounded shoulders taper toward the bottom spoke.
 const pts=[[0,.055],[.033,.052],[.066,.043],[.080,.031],[.082,.008],[.078,-.004],
 [.064,-.018],[.053,-.042],[.037,-.065],[.025,-.077],[.020,-.087],[0,-.091],
 [-.020,-.087],[-.025,-.077],[-.037,-.065],[-.053,-.042],[-.064,-.018],[-.078,-.004],
 [-.082,.008],[-.080,.031],[-.066,.043],[-.033,.052]];
 const rings=[[.014,-.017],[.9,-.016],[.98,-.009],[1,.010],[.96,.024],[.81,.033],[.48,.038],[.006,.040]];
 return latheGrid(rings.map(([r,z])=>pts.map(([x,y])=>[x*r,y*r,z])),false,mat,'sculpted-horn-pad');
}
function spoke(theta,sections,mat,name){
 const c=Math.cos(theta),s=Math.sin(theta);
 const rings=sections.map(([r,side,front,zc])=>Array.from({length:12},(_,j)=>{
   const b=TAU*j/12,u=side*Math.cos(b),v=front*Math.sin(b);
   return [c*r-s*u,s*r+c*u,zc+v];
 }));
 return latheGrid(rings,false,mat,name,true);
}
export function makeE34Wheel(mats){
 const g=new Group();g.name='e34-1992-three-spoke';
 const pad=new MeshStandardMaterial({color:0x45454a,roughness:.80,metalness:.015,emissive:0x24262a,emissiveIntensity:.13});
 const leather=new MeshStandardMaterial({color:0x303036,roughness:.64,metalness:.024,emissive:0x1e2022,emissiveIntensity:.14});
 const rim=latheGrid(Array.from({length:80},(_,i)=>rimSection(i/80*TAU)),true,leather,'stitched-rim');
 g.add(rim);
 // The two joins in the lower leather wrap are narrow recessed bands,
 // not separate contrasting stitches that flicker at phone resolution.
 for(const a of [-1.12,-2.02]){
   g.add(latheGrid([rimSection(a-.009,.01803),rimSection(a,.01835),rimSection(a+.009,.01803)],false,mats.dark,'rim-wrap-joint'));
 }
 const sides=[[.062,.020,.013,.003],[.084,.018,.014,.004],[.116,.016,.014,.003],
 [.143,.017,.015,.001],[.156,.022,.015,0],[.165,.019,.016,0]];
 g.add(spoke(.122,sides,leather,'right-spoke'),spoke(Math.PI-.122,sides,leather,'left-spoke'),
   spoke(-Math.PI/2,[[.064,.022,.013,.012],[.088,.0215,.014,.005],[.118,.019,.013,.002],
   [.145,.022,.014,0],[.163,.031,.013,-.001]],leather,'lower-spoke'),moldedPad(pad));
 // A recessed, original compass medallion. This is intentionally not an OEM logo.
 const bezel=new Mesh(new TorusGeometry(.0164,.0016,7,32),mats.metal);
 bezel.position.set(0,.009,.040);g.add(bezel);
 const disc=new Mesh(new CylinderGeometry(.016,.016,.0024,32),mats.dark);
 disc.rotation.x=Math.PI/2;disc.position.set(0,.009,.0407);g.add(disc);
 const needle=new BufferGeometry();
 needle.setAttribute('position',new Float32BufferAttribute([-.006,.004,.0422,0,.019,.0422,.002,.006,.0422,
 -.006,.004,.0422,.002,.006,.0422,0,-.001,.0422],3));
 needle.setIndex([0,2,1,3,5,4]);needle.computeVertexNormals();g.add(new Mesh(needle,mats.metal));
 return g;
}
