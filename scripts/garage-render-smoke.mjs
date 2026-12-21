/*
 Direct WebGL scene test, run against Vite DEV. Verifies that paint, lamps,
 orbit and vehicle choices alter actual Three objects and rendered pixels.
 QA_DEPS=/tmp/nd-qa-tools node scripts/garage-render-smoke.mjs http://127.0.0.1:5173/
*/
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

const requireQA=createRequire(resolve(process.env.QA_DEPS??'/tmp/nd-qa-tools','package.json'));
const use=async name=>(await import(pathToFileURL(requireQA.resolve(name)).href)).default;
const [puppeteer,chromium]=await Promise.all(['puppeteer-core','@sparticuz/chromium'].map(use));
const origin=new URL(process.argv[2]??'http://127.0.0.1:5173/');
const fixture=new URL('__ndqa_garage.html',origin).href;
const browser=await puppeteer.launch({executablePath:await chromium.executablePath(),args:[...chromium.args,'--enable-unsafe-swiftshader']});
try {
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
    const out=await page.evaluate(async () => {
      const [{createView},{createCar},{VEHICLES},{PAINTS,wheelOrbit,wheelZoom}]=await Promise.all([
        import('./src/render.js'),import('./src/physics.js'),import('./src/vehicles.js'),import('./src/garage.js')
      ]);
      const scene=document.querySelector('canvas'), view=createView(scene,{quality:'balanced',reducedMotion:true});
      const gl=scene.getContext('webgl2');
      if(!gl)throw Error('Missing actual WebGL context');
      const pixelSample=()=>{
        const pixel=new Uint8Array(4),result=[];
        for(let u=0.1;u<0.92;u+=0.041){
          for(let v=0.13;v<0.90;v+=0.045){
            gl.readPixels(Math.floor(u*gl.drawingBufferWidth),Math.floor(v*gl.drawingBufferHeight),1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
            result.push(pixel[0],pixel[1],pixel[2]);
          }
        }
        return result;
      };
      const regular={yaw:3.72,pitch:.23,zoom:5.7,lights:false};
      const blank= id=>{const car=createCar(id);view.frame(car,'chase',0,1/60,false);return view.getDiagnostics();};
      const garage=(id,paintKey,orbit)=>{
        view.setVehicle(id,PAINTS[paintKey].color);
        view.frame(createCar(id),'chase',0,1/60,false,orbit);
        return {...view.getDiagnostics(),pixels:pixelSample()};
      };
      const all=VEHICLES.map(v=>garage(v.id,'silver',regular));
      const base=garage('f90','graphite',regular);
      const paint=garage('f90','ruby',regular);
      const turn=wheelOrbit(regular,108,27);
      const orbit=garage('f90','ruby',turn);
      const zoom=garage('f90','ruby',wheelZoom(turn,-.85));
      const bright=garage('f90','ruby',{...regular,lights:true});
      const off=garage('f90','ruby',regular);
      const restored=garage('f90','ruby',regular);
      const drive=blank('f90');
      return {all,base,paint,orbit,zoom,bright,off,restored,drive};
    });
    const rgbDiff=(a,b)=>a.pixels.reduce((sum,v,i)=>sum+Math.abs(v-b.pixels[i]),0);
    for(const frame of out.all){
      assert.ok(frame.drawCalls>30&&frame.triangles>400,'actual 3D geometry is drawn');
      assert.ok(new Set(frame.pixels).size>30,'framebuffer is not blank');
      assert.equal(frame.garage.paintHex,0x86959b);
    }
    assert.equal(new Set(out.all.map(r=>r.garage.vehicle)).size,5);
    for(let i=0;i<out.all.length;i++)for(let j=i+1;j<out.all.length;j++){
      assert.ok(rgbDiff(out.all[i],out.all[j])>200,'models differ even with the same paint and camera');
    }
    assert.equal(out.paint.garage.paintHex,0x773438);
    assert.ok(rgbDiff(out.base,out.paint)>200);
    assert.ok(Math.abs(out.paint.garage.yaw-out.orbit.garage.yaw)>.5);
    assert.ok(rgbDiff(out.paint,out.orbit)>300);
    assert.ok(out.zoom.garage.zoom<out.orbit.garage.zoom);
    assert.ok(rgbDiff(out.orbit,out.zoom)>300);
    assert.ok(out.bright.garage.spots.every(n=>n>0));
    assert.ok(out.off.garage.spots.every(n=>n===0));
    assert.ok(rgbDiff(out.bright,out.off)>50);
    assert.equal(rgbDiff(out.off,out.restored),0,'same inputs render the same image');
    assert.ok(out.drive.chunks.length>=4 && out.drive.drawCalls>20,'the drive scene resumes its actual terrain after garage');
    assert.deepEqual(errors.filter(s=>!s.includes('404')),[]);
    console.log(JSON.stringify({profile:mobile?'mobile':'desktop', models:out.all.map(f=>f.garage.vehicle), paintDelta:rgbDiff(out.base,out.paint), orbitDelta:rgbDiff(out.paint,out.orbit), lightDelta:rgbDiff(out.bright,out.off), spots:out.bright.garage.spots, driveChunks:out.drive.chunks.length}));
    await page.close();
  }
}finally{await browser.close();}
