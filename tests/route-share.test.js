import test from 'node:test';
import assert from 'node:assert/strict';
import {parseRouteLink,routeLink,routeLinkLabel,SHARE_ROUTES} from '../src/route-share.js';
import {roadForWetMode} from '../src/wet-road.js';

test('route links share only canonical origin, game path and allowlisted presets',()=>{
 const game='https://owner.github.io/north-drive/index.html?hidden=test#old-hash';
 const expected='https://owner.github.io/north-drive/#nd-route=1&map=summer&fog=1';
 assert.equal(routeLink(game,{route:'summer',fog:true}),expected);
 assert.equal(routeLink('https://owner.github.io/north-drive?tracking=foo',{route:'winter'}),
  'https://owner.github.io/north-drive/#nd-route=1&map=winter&fog=0');
 assert.equal(routeLink('http://127.0.0.1:5173/?session=private',{route:'winter'}),
  'http://127.0.0.1:5173/#nd-route=1&map=winter&fog=0');
 assert.equal(routeLink('https://nobody:secret@owner.github.io/north-drive/',{route:'winter'}),null);
 for(const u of ['javascript:alert(0)','file:///index.html','x'])assert.equal(routeLink(u,{route:'winter'}),null);
 assert.equal(routeLink(game,{route:['winter']}),null);
 assert.equal(routeLink(game,{route:'snowy'}),null);
 assert.equal(routeLink(game,{route:'summer-rain',fog:true}),null);
 assert.equal(routeLink(game,{route:'winter',fog:1}),null);
 for(const route of Object.keys(SHARE_ROUTES)){
  const payload={route,fog:false},url=new URL(routeLink(game,payload));
  assert.deepEqual(parseRouteLink(url.hash),payload);
  assert.equal(routeLinkLabel(payload),SHARE_ROUTES[route]);
 }
 assert.deepEqual(parseRouteLink(new URL(expected).hash),{route:'summer',fog:true});
 assert.equal(routeLinkLabel({route:'summer',fog:true}),'Русская глубинка · туман');
});

test('rejects malformed, unsupported, injected and inconsistent URL fragments',()=>{
 for(const bad of [
  '',null,'?nd-route=1&map=winter&fog=0','#nd-route=2&map=winter&fog=0',
  '#nd-route=1&map=autumn&fog=0','#nd-route=1&map=summer-rain&fog=1',
  '#nd-route=1&map=winter-dusk&fog=1','#nd-route=1&map=winter-snow&fog=1',
  '#nd-route=1&map=winter&fog=2','#nd-route=1&map=winter&fog=0\n',
  '#nd-route=1&map=summer&map=winter&fog=0','#nd-route=1&map=winter&fog=0&fog=1',
  '#nd-route=1&map=<script>&fog=0','#nd-route=1&map=https://evil.example/&fog=0',
  '#nd-route=1&map=summer%2drain&fog=0','#nd-route=1&map=winter&fog=0&token=random'
 ])assert.equal(parseRouteLink(bad),null,String(bad));
});

test('each link keeps the engine on its actual map and wet-road physics',()=>{
 for(const route of Object.keys(SHARE_ROUTES)){
  const read=parseRouteLink(new URL(routeLink('https://example.test/',{route})).hash);
  const roadFor=name=>roadForWetMode(name.startsWith('summer')?'summer':'winter',name==='summer-rain');
  for(const s of [-1,0,80,926,5120,9999])assert.deepEqual(roadFor(read.route)(s),roadFor(route)(s));
 }
 assert.notEqual(roadForWetMode('summer',false)(80).grip,roadForWetMode('summer',true)(80).grip);
});
