/*
 Direct WebGL cabin test against Vite DEV. Requires isolated Puppeteer/Chromium packages:
 QA_DEPS=/tmp/nd-qa-tools node scripts/cockpit-render-smoke.mjs http://127.0.0.1:5173/
*/
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

const requireQA=createRequire(resolve(process.env.QA_DEPS??'/tmp/nd-qa-tools','package.json'));
const use=async name=>(await import(pathToFileURL(requireQA.resolve(name)).href)).default;
const [puppeteer,chromium]=await Promise.all(['puppeteer-core','@sparticuz/chromium'].map(use));
const origin=new URL(process.argv[2]??'http://127.0.0.1:5173/'),fixture=new URL('__ndqa_cabin.html',origin).href;
const browser=await puppeteer.launch({executablePath:await chromium.executablePath(),args:[...chromium.args,'--enable-unsafe-swiftshader']});
const rgbDelta=(a,b)=>a.reduce((n,x,i)=>n+Math.abs(x-b[i]),0);
try{
  for(const mobile of [false,true]){
    const page=await browser.newPage();
    await page.setViewport({width:700,height:400,deviceScaleFactor:1,hasTouch:mobile,isMobile:mobile,isLandscape:true});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',e=>{if(e.type()==='error')errors.push(e.text());});
    await page.setRequestInterception(true);
    page.on('request',r=>r.url()===fixture?r.respond({
      status:200,contentType:'text/html',
      body:'<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><canvas width="680" height="376"></canvas>'
    }):r.continue());
    await page.goto(fixture,{waitUntil:'domcontentloaded'});
    const results=await page.evaluate(async ()=>{
      const source=await(await fetch('./src/render.js')).text();
      const resolved=source.match(/from\s+["']([^"']*\/three\.js(?:\?[^"']*)?)["']/);
      if(!resolved)throw Error('Three debug import not found');
      const {PerspectiveCamera}=await import(resolved[1]);
      let eye=null;
      const updateCamera=PerspectiveCamera.prototype.updateMatrixWorld;
      PerspectiveCamera.prototype.updateMatrixWorld=function(...args){
        eye=[this.position.x,this.position.y,this.position.z];
        return updateCamera.apply(this,args);
      };
      const [{createView},{createCar},{VEHICLES},{sampleRoad,worldPoint}]=await Promise.all([
        import('./src/render.js'),import('./src/physics.js'),import('./src/vehicles.js'),import('./src/road.js')
      ]);
      const scene=document.querySelector('canvas'),view=createView(scene,{quality:'balanced',reducedMotion:true});
      const gl=scene.getContext('webgl2');
      if(!gl)throw Error('Missing actual WebGL context');
      const sample=()=>{
        const pixel=new Uint8Array(4),result=[];
        for(let u=.16;u<.88;u+=.045){
          for(let v=.05;v<.64;v+=.038){
            gl.readPixels(Math.floor(u*gl.drawingBufferWidth),Math.floor(v*gl.drawingBufferHeight),1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
            result.push(pixel[0],pixel[1],pixel[2]);
          }
        }
        return result;
      };
      let elapsed=0;
      const capture=(car,mode)=>{
        elapsed+=.1;
        view.frame(car,mode,elapsed,.1,false);
        const diagnostic=view.getDiagnostics();
        const point=worldPoint(car.s,car.offset), yaw=sampleRoad(car.s).heading-car.yaw;
        const eyeLateral=(eye[0]-point[0])*Math.cos(yaw)-(eye[2]-point[2])*Math.sin(yaw);
        return {...diagnostic,eyeLateral,pixels:sample()};
      };
      return VEHICLES.map(v=>{
        view.setVehicle(v.id,0x86959b,'mesh');
        const car=createCar(v.id);
        const chase=capture(car,'chase'), idle=capture(car,'cockpit');
        Object.assign(car,{speed:72.4,rpm:4150,gear:3,steer:.67});
        const moving=capture(car,'cockpit');
        Object.assign(car,{speed:8.5,rpm:1440,gear:-1,steer:-.5});
        const reverse=capture(car,'cockpit'), back=capture(car,'chase');
        return {id:v.id,idleRpm:v.idleRpm,chase,idle,moving,reverse,back};
      });
    });
    const types=new Set();
    for(const result of results){
      const {id,idleRpm,chase,idle,moving,reverse,back}=result;
      assert.equal(chase.vehicle,id);
      assert.equal(chase.wheelStyle,'mesh');
      assert.ok(!chase.cockpit && !back.cockpit,'chase does not show interior geometry');
      assert.equal(idle.cockpit.vehicle,id);
      assert.equal(idle.cockpit.speed,0);
      assert.equal(idle.cockpit.rpm,idleRpm);
      assert.equal(idle.cockpit.gear,1);
      assert.ok(Math.abs(idle.cockpit.steeringAngle)<.00001);
      assert.equal(idle.cockpit.driverSide,id==='jzx100'?'right':'left');
      assert.ok(id==='jzx100' ? idle.eyeLateral>.29 : idle.eyeLateral<-.29,'real camera mount is on the driver side: '+id);
      assert.equal(moving.cockpit.speed,72.4);
      assert.equal(moving.cockpit.rpm,4150);
      assert.equal(moving.cockpit.gear,3);
      assert.ok(moving.cockpit.steeringAngle<-.7);
      assert.equal(reverse.cockpit.speed,8.5);
      assert.equal(reverse.cockpit.rpm,1440);
      assert.equal(reverse.cockpit.gear,-1);
      assert.ok(reverse.cockpit.steeringAngle>.7);
      assert.ok(rgbDelta(idle.pixels,moving.pixels)>500,'actual cockpit framebuffer changes with instrument readings / steering: '+id);
      assert.ok(rgbDelta(chase.pixels,idle.pixels)>4000,'camera switches to an actual separate view: '+id);
      assert.ok(rgbDelta(moving.pixels,reverse.pixels)>250,'changing state affects actual rendered pixels');
      assert.ok(back.drawCalls>20&&back.chunks.length>=4,'chase renderer restores streamed road');
      types.add(idle.cockpit.cluster);
    }
    assert.equal(types.size,5);
    for(let i=0;i<results.length;i++)for(let j=i+1;j<results.length;j++){
      assert.ok(rgbDelta(results[i].idle.pixels,results[j].idle.pixels)>600,
        results[i].id+' and '+results[j].id+' cabin silhouettes differ');
    }
    assert.deepEqual(errors.filter(s=>!s.includes('404')),[]);
    console.log(JSON.stringify({profile:mobile?'mobile':'desktop',vehicles:results.map(({id,idle,moving,reverse})=>({id,driverSide:idle.cockpit.driverSide,eyeLateral:idle.eyeLateral,cluster:idle.cockpit.cluster,drawCalls:idle.drawCalls,speed:moving.cockpit.speed,rpm:moving.cockpit.rpm,gear:moving.cockpit.gear,forwardTurn:moving.cockpit.steeringAngle,reverseTurn:reverse.cockpit.steeringAngle,pixelChange:rgbDelta(idle.pixels,moving.pixels)}))}));
    await page.close();
  }
}finally{await browser.close();}
