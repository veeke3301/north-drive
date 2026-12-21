/* Run after npm run build. QA_DEPS locates puppeteer-core and @sparticuz/chromium. */
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile,mkdir} from 'node:fs/promises';
import {resolve,extname,sep} from 'node:path';
import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';

const from=createRequire(resolve(process.env.QA_DEPS??'/tmp/nd-qa-tools','package.json'));
const use=async name=>(await import(pathToFileURL(from.resolve(name)).href)).default;
const [puppeteer,chromium]=await Promise.all([use('puppeteer-core'),use('@sparticuz/chromium')]);
const root=resolve('dist');
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.webmanifest':'application/manifest+json','.png':'image/png','.svg':'image/svg+xml'};
const server=createServer(async(req,res)=>{
  const raw=new URL(req.url,'http://127.0.0.1').pathname;
  if(!raw.startsWith('/north-drive/'))return res.writeHead(404).end();
  const file=resolve(root,raw.slice('/north-drive/'.length)||'index.html');
  if(!file.startsWith(root+sep))return res.writeHead(404).end();
  try{res.writeHead(200,{'Content-Type':types[extname(file)]||'application/octet-stream'}).end(await readFile(file));}
  catch{res.end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const url='http://127.0.0.1:'+server.address().port+'/north-drive/';
const browser=await puppeteer.launch({executablePath:await chromium.executablePath(),args:[...chromium.args,'--enable-unsafe-swiftshader']});
const photo=async(p,name)=>{
  if(!process.env.QA_SCREENSHOTS)return;
  await mkdir(process.env.QA_SCREENSHOTS,{recursive:true});
  await p.screenshot({path:resolve(process.env.QA_SCREENSHOTS,name+'.png')});
};
const state=async(p,value)=>p.waitForFunction(v=>Boolean(document.fullscreenElement||document.webkitFullscreenElement)===v,{timeout:15000,polling:100},value);
try{
  for(const mobile of process.env.QA_FULLSCREEN_MOBILE_ONLY?[true]:[false,true]){
    const p=await browser.newPage(),errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    await p.setViewport({width:mobile?740:1100,height:mobile?390:640,deviceScaleFactor:1,hasTouch:mobile,isMobile:mobile,isLandscape:mobile});
    const press=sel=>mobile?p.tap(sel):p.click(sel);
    console.log(mobile?'Connecting mobile':'Connecting desktop');
    await p.goto(url,{waitUntil:'domcontentloaded'});
    await p.waitForSelector('#menu [data-fullscreen-toggle]',{visible:true});
    await press('#menu [data-fullscreen-toggle]');
    await state(p,true);
    console.log('Entered menu fullscreen');
    assert.equal(await p.$eval('#menu [data-fullscreen-toggle]',e=>e.getAttribute('aria-pressed')),'true');
    assert.match(await p.$eval('#menu [data-fullscreen-label]',e=>e.textContent),/Выйти/);
    await photo(p,mobile?'mobile-menu-fullscreen':'desktop-menu-fullscreen');
    await press('#menu [data-fullscreen-toggle]');
    await state(p,false);
    console.log('Exited menu fullscreen');
    await press('#start');
    await p.waitForFunction(()=>document.querySelector('#drive').dataset.state==='driving');
    await press('#hud [data-fullscreen-toggle]');
    await state(p,true);
    assert.equal(await p.$eval('#hud [data-fullscreen-toggle]',e=>e.getAttribute('aria-pressed')),'true');
    await photo(p,mobile?'mobile-drive-fullscreen':'desktop-drive-fullscreen');
    await press('#hud [data-fullscreen-toggle]');
    await state(p,false);
    assert.equal(await p.$eval('#drive',e=>e.dataset.state),'driving');
    assert.deepEqual(errors,[]);
    console.log((mobile?'Mobile':'Desktop')+': native fullscreen enter/exit in both menu and driving.');
    await p.close();
  }
  const p=await browser.newPage();
  await p.evaluateOnNewDocument(()=>{
    Object.defineProperty(Document.prototype,'fullscreenEnabled',{get:()=>false});
    Object.defineProperty(Document.prototype,'webkitFullscreenEnabled',{get:()=>false});
  });
  await p.goto(url,{waitUntil:'domcontentloaded'});
  await p.click('#menu [data-fullscreen-toggle]');
  await p.waitForSelector('#fullscreen-status',{visible:true});
  assert.match(await p.$eval('#fullscreen-status',e=>e.textContent),/не поддерживает/);
  assert.equal(await p.$eval('#menu [data-fullscreen-toggle]',e=>e.getAttribute('aria-pressed')),'false');
  console.log('Unsupported fullscreen: actionable guidance, no false state.');
}finally{await browser.close();server.closeAllConnections();server.close();}
