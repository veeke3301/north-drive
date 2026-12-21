/*
 Runtime renderer smoke against Vite DEV only (imports source modules, not build output).
 npm install --prefix /tmp/nd-qa-tools puppeteer-core @sparticuz/chromium
 QA_DEPS=/tmp/nd-qa-tools node scripts/streaming-smoke.mjs http://127.0.0.1:5173/
*/
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

const requireQA = createRequire(resolve(process.env.QA_DEPS ?? '/tmp/nd-qa-tools', 'package.json'));
const use = async name => (await import(pathToFileURL(requireQA.resolve(name)).href)).default;
const [puppeteer, chromium] = await Promise.all(['puppeteer-core','@sparticuz/chromium'].map(use));
const origin = new URL(process.argv[2] ?? 'http://127.0.0.1:5173/');
const fixture = new URL('__ndqa_stream.html', origin).href;
const browser = await puppeteer.launch({
  executablePath: await chromium.executablePath(),
  args: [...chromium.args, '--enable-unsafe-swiftshader']
});
try {
  for (const mobile of [false, true]) {
    const page = await browser.newPage();
    await page.setViewport({ width: 660, height: 370, deviceScaleFactor: 1, hasTouch: mobile, isMobile: mobile, isLandscape: true });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', e => { if (e.type() === 'error') errors.push(e.text()); });
    await page.emulateMediaFeatures([{name:'prefers-reduced-motion',value:'no-preference'}]);
    await page.setRequestInterception(true);
    page.on('request', r => r.url() === fixture ? r.respond({
      status: 200, contentType: 'text/html',
      body: '<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><canvas width="620" height="340"></canvas>'
    }) : r.continue());
    const res = await page.goto(fixture, { waitUntil: 'domcontentloaded' });
    assert.equal(res.status(), 200);
    const data = await page.evaluate(async () => {
      // Import the same Vite-transformed Three instance as the game, then
      // observe the real perspective camera used by WebGLRenderer.
      const source=await (await fetch('./src/render.js')).text();
      const matched=source.match(/from\s+["']([^"']*\/three\.js(?:\?[^"']*)?)["']/);
      if(!matched)throw Error('Cannot identify the renderer’s Three.js dev import');
      const {PerspectiveCamera}=await import(matched[1]);
      let lastCamera=null;
      const updateCamera=PerspectiveCamera.prototype.updateMatrixWorld;
      PerspectiveCamera.prototype.updateMatrixWorld=function(...args){
        lastCamera=[this.position.x,this.position.y,this.position.z];
        return updateCamera.apply(this,args);
      };
      const [{createView}, {createCar}, {CHUNK, sampleRoad}] = await Promise.all([
        import('./src/render.js'), import('./src/physics.js'), import('./src/road.js')
      ]);
      const canvas = document.querySelector('canvas'), view = createView(canvas), car = createCar();
      const gl = canvas.getContext('webgl2');
      if (!gl) throw new Error('No WebGL 2 context');
      const readings = [];
      let elapsed = 0;
      const frame = (distance, velocity, label) => {
        elapsed += 1/60;
        Object.assign(car,{s:distance,v:velocity,speed:Math.abs(velocity)*3.6});
        view.frame(car, 'chase', elapsed, 1/60);
        let sampleColours;
        if (label) {
          const colors = new Set(), data = new Uint8Array(4);
          for (const v of [.15,.28,.40,.52,.65,.79,.87]) {
            for (const u of [.25,.40,.52,.68,.78]) {
              gl.readPixels(Math.floor(u*gl.drawingBufferWidth), Math.floor(v*gl.drawingBufferHeight), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, data);
              colors.add([...data.slice(0,3)].join(','));
            }
          }
          sampleColours = colors.size;
        }
        readings.push({distance,label,sampleColours,expectedOrigin:[sampleRoad(Math.floor(distance/CHUNK)*CHUNK).x,-Math.floor(distance/CHUNK)*CHUNK],...view.getDiagnostics()});
      };
      for (const distance of [0,24,46,68,79.8,80.2,79.8,80.2,101,136,157,160.4,184,218,237.4,240.1,289,314,321]) {
        frame(distance, 24, distance === 79.8 || distance === 80.2 ? 'seam' : '');
      }
      frame(1000000+79.8,24,'late-seam-before');
      frame(1000000+80.2,24,'late-seam-after');
      frame(1000000+80.5,-11,'reverse');
      frame(1000000+79.3,-11,'reverse');
      frame(-12800.1,-15,'reverse-teleport');
      frame(0,0,'return');
      let motion=null;
      if(view.setSettings){
        const angleDelta=(a,b)=>Math.max(...a.map((v,i)=>Math.abs(v-b[i])));
        const menuAt=t=>{view.frame(car,'chase',t,.08,true);if(!lastCamera)throw Error('Missing GPU view matrix');return lastCamera;};
        view.setSettings({quality:'low',reducedMotion:false});
        const motionOpen=menuAt(1), motionLater=menuAt(4);
        view.setSettings({quality:'low',reducedMotion:true});
        view.frame(car,'chase',1,.08,false);
        const quietOpen=menuAt(1), quietLater=menuAt(4);
        motion={normal:angleDelta(motionOpen,motionLater),reduced:angleDelta(quietOpen,quietLater)};
      }
      return {mobile:matchMedia('(pointer:coarse)').matches, readings,motion};
    });
    assert.equal(data.mobile, mobile);
    if(data.motion){
      assert.ok(data.motion.normal>0.01,'normal menu camera visibly orbits: '+JSON.stringify(data.motion));
      assert.ok(data.motion.reduced<0.00001,'reduced-motion toggle holds the menu camera steady: '+JSON.stringify(data.motion));
    }
    const readings = data.readings;
    for (const sample of readings) {
      assert.equal(sample.originIndex, Math.floor(sample.distance / 80));
      assert.ok(Math.abs(sample.origin[0] - sample.expectedOrigin[0]) < 0.00001);
      assert.ok(Math.abs(sample.origin[1] - sample.expectedOrigin[1]) < 0.00001);
      assert.ok(sample.chunks.length <= (mobile ? 7 : 8), 'active geometry bounded');
      assert.ok(sample.chunks.includes(sample.originIndex));
      for (let i=sample.window[0]; i<=sample.window[1]; i++) assert.ok(sample.chunks.includes(i), 'visible chunk should be loaded');
      assert.ok(sample.drawCalls > 12 && sample.triangles > 500, 'scene remains populated at seam');
      if (sample.label) assert.ok(sample.sampleColours > 6, 'canvas is not blank: ' + sample.label);
    }
    const greatest = key => Math.max(...readings.map(r => r[key]));
    assert.ok(readings.at(-1).geometries <= readings[0].geometries + 20, 'memory should return near its initial total after returning');
    assert.deepEqual(errors.filter(s => !s.includes('404')), []);
    console.log(JSON.stringify({profile:mobile?'mobile':'desktop', frames:readings.length, motion:data.motion, maxChunks:Math.max(...readings.map(r=>r.chunks.length)), maxGeometries:greatest('geometries'), maxTriangles:greatest('triangles'), sampleSeams:readings.filter(x=>x.label).map(({label,originIndex,sampleColours})=>({label,originIndex,sampleColours}))}));
    await page.close();
  }
} finally {
  await browser.close();
}
