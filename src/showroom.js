import * as T from 'three';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';

const standard=(color,roughness,metalness=0)=>new T.MeshStandardMaterial({color,roughness,metalness});
const texture=()=>{
 const canvas=document.createElement('canvas');canvas.width=canvas.height=96;
 const ctx=canvas.getContext('2d'),g=ctx.createRadialGradient(48,48,3,48,48,47);
 g.addColorStop(0,'rgba(4,8,14,.79)');g.addColorStop(.58,'rgba(4,8,14,.54)');g.addColorStop(1,'rgba(4,8,14,0)');
 ctx.fillStyle=g;ctx.fillRect(0,0,96,96);const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;return map;
};
export function createShowroom(renderer,mobile){
 const scene=new T.Scene();scene.background=new T.Color(0x121c25);
 scene.fog=new T.Fog(0x18232c,13,28);
 const cam=new T.PerspectiveCamera(44,1,.065,42);
 const concrete=standard(0x36434a,.86,.06),painted=standard(0x293740,.76,.14),stageMat=standard(0x46525c,.66,.28);
 const stripMat=new T.MeshBasicMaterial({color:0xb8dae8});
 const highlight=new T.MeshBasicMaterial({color:0xd08b64});
 const glowMat=new T.MeshBasicMaterial({color:0x516a76});
 const box=new T.BoxGeometry(1,1,1);
 function block(w,h,d,x,y,z,mat){
   const b=new T.Mesh(box,mat);b.scale.set(w,h,d);b.position.set(x,y,z);scene.add(b);return b;
 }
 const floor=block(37,.12,37,0,-.24,0,concrete);floor.receiveShadow=true;
 const stage=new T.Mesh(new T.CylinderGeometry(3.06,3.10,.17,64),stageMat);
 stage.position.y=-.09;stage.receiveShadow=true;scene.add(stage);
 const ring=new T.Mesh(new T.RingGeometry(2.99,3.025,80),glowMat);ring.rotation.x=-Math.PI*.5;ring.position.y=.001;scene.add(ring);
 const padShadow=new T.Mesh(new T.PlaneGeometry(3.25,5.7),new T.MeshBasicMaterial({map:texture(),transparent:true,depthWrite:false,opacity:.83}));
 padShadow.rotation.x=-Math.PI*.5;padShadow.position.y=.004;scene.add(padShadow);
 for(const side of [-1,1]){
   block(.25,5.1,17,side*7.7,2.38,0,painted);
   for(let i=-3;i<=3;i++){
     block(.36,5.1,.14,side*7.57,2.39,i*2.15,concrete);
     block(.08,1.82,.024,side*7.34,2.74,i*2.15,stripMat);
   }
   block(.085,.04,15.2,side*7.36,.55,0,highlight);
   block(5.2,.055,.11,side*3.25,4.2,-4.47,stripMat);
 }
 for(let side of [-1,1]){
   block(15.8,5.2,.26,0,2.48,side*8.6,painted);
   for(let i=-2;i<=2;i++){
     block(.09,3.86,.19,i*2.65,2.05,side*8.42,concrete);
   }
   block(7.5,.04,.045,0,2.80,side*8.43,stripMat);
   block(4.0,.030,.045,0,.60,side*8.40,highlight);
 }
 for(let i=-2;i<=2;i++)block(7.8,.055,.14,0,4.55,i*2.22,stripMat);
 const hemi=new T.HemisphereLight(0xdbf0ff,0x40525e,1.55);
 const key=new T.DirectionalLight(0xf4f8ff,3.20);
 const rim=new T.DirectionalLight(0xfac19b,2.15);
 const fill=new T.DirectionalLight(0x82c4e6,1.1);
 key.position.set(-5,7,-4);rim.position.set(1,3,6);fill.position.set(5,2,-1);
 key.castShadow=!mobile;key.shadow.mapSize.set(1024,1024);key.shadow.camera.left=-4.1;key.shadow.camera.right=4.1;key.shadow.camera.top=4.1;key.shadow.camera.bottom=-4.1;key.shadow.camera.far=18;key.shadow.normalBias=.027;key.shadow.bias=-.0001;
 scene.add(hemi,key,rim,fill);
 const spots=[-1,1].map(side=>{
   const a=new T.SpotLight(0xd7e9ff,0,8.5,.31,.52,1.82);a.target.position.set(side*.78,.035,-6.5);scene.add(a,a.target);return a;
 });
 // Use a generated room map, not licensed imagery or an external dependency.
 if(renderer.extensions.has('EXT_color_buffer_float')){
   const pmrem=new T.PMREMGenerator(renderer),room=new RoomEnvironment();
   try {const environment=pmrem.fromScene(room,.05);scene.environment=environment.texture;scene.environmentIntensity=.62;}
   catch { /* the direct studio lights are sufficient without reflections */ }
   finally {room.dispose();pmrem.dispose();}
 }
 return {scene,cam,spots,setLights(on,model){
   for(let i=0;i<spots.length;i++){
     spots[i].position.set((i?1:-1)*model.lightX,model.lightY,model.lightZ-.12);
     spots[i].intensity=on?22:0;
   }
 }};
}
