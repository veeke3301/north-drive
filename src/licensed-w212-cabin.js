import {LoadingManager} from 'three';
import modelURL from './assets/w212-shared-cabin-peter.glb?url';
import {verifySharedW212} from './w212-cabin-geometry.js';

export async function loadSharedW212(){
 const response=await fetch(modelURL);
 if(!response.ok)throw Error('Optional W212 shell not available');
 const bytes=await response.arrayBuffer();
 verifySharedW212(bytes);
 const {GLTFLoader}=await import('three/addons/loaders/GLTFLoader.js');
 const manager=new LoadingManager();
 manager.setURLModifier(()=>{throw Error('External data is not allowed in shared W212 shell');});
 const {scene}=await new GLTFLoader(manager).parseAsync(bytes,'');
 scene.traverse(child=>{
   if(child.isMesh){
     child.material.emissive.copy(child.material.color);
     child.material.emissiveIntensity=.1;
   }
 });
 scene.name='optional-w212-peter-shared-parts';
 return scene;
}
