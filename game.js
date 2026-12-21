(() => {
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  const screen = document.getElementById('screen');
  const overlay = document.getElementById('overlay');
  const card = document.getElementById('overlayCard');
  const scoreEl = document.getElementById('score');
  const speedEl = document.getElementById('speed');
  const bestEl = document.getElementById('bestScore');
  const lanes = [-1, 0, 1];
  let width=0,height=0,dpr=1,state='ready',score=0,best=Number(localStorage.getItem('night-road-best')||0),playerLane=0,playerX=0,traffic=[],roadOffset=0,last=0,spawn=0,speed=0.42,sound=true,audio;
  bestEl.textContent=String(best).padStart(5,'0');
  function resize(){const r=screen.getBoundingClientRect();dpr=Math.min(devicePixelRatio||1,2);width=r.width;height=r.height;canvas.width=Math.round(width*dpr);canvas.height=Math.round(height*dpr);ctx.setTransform(dpr,0,0,dpr,0,0)}
  new ResizeObserver(resize).observe(screen); resize();
  function roadGeometry(y){const horizon=height*.22;const p=Math.max(0,Math.min(1,(y-horizon)/(height-horizon)));const half=width*(.12+.34*p);return {p,cx:width*.5,half,left:width*.5-half,right:width*.5+half}}
  function poly(points,color){ctx.fillStyle=color;ctx.beginPath();ctx.moveTo(points[0][0],points[0][1]);for(let i=1;i<points.length;i++)ctx.lineTo(points[i][0],points[i][1]);ctx.closePath();ctx.fill()}
  function drawCar(x,y,w,h,color,player=false){ctx.save();ctx.translate(x,y);ctx.shadowColor=player?'#d9fb54':'#000';ctx.shadowBlur=player?16:5;poly([[-w*.43,h*.48],[-w*.5,h*.25],[-w*.4,-h*.32],[-w*.27,-h*.5],[w*.27,-h*.5],[w*.4,-h*.32],[w*.5,h*.25],[w*.43,h*.48]],color);ctx.shadowBlur=0;poly([[-w*.29,-h*.22],[-w*.22,-h*.42],[w*.22,-h*.42],[w*.29,-h*.22]],player?'#27333a':'#263540');poly([[-w*.31,h*.12],[-w*.27,-h*.12],[w*.27,-h*.12],[w*.31,h*.12]],player?'#526044':'#43515a');ctx.fillStyle=player?'#f3ff9b':'#ff6259';ctx.fillRect(-w*.38,h*.32,w*.19,h*.07);ctx.fillRect(w*.19,h*.32,w*.19,h*.07);ctx.fillStyle='#141a1d';ctx.fillRect(-w*.53,h*.2,w*.08,h*.22);ctx.fillRect(w*.45,h*.2,w*.08,h*.22);ctx.restore()}
  function draw(){if(!width||!height)return;const sky=ctx.createLinearGradient(0,0,0,height);sky.addColorStop(0,'#101b26');sky.addColorStop(.45,'#30403d');sky.addColorStop(1,'#52664b');ctx.fillStyle=sky;ctx.fillRect(0,0,width,height);
    const horizon=height*.22;for(let i=0;i<9;i++){const x=((i*113+37)%width);const bh=height*(.045+((i*17)%13)/180);ctx.fillStyle=i%2?'#18262b':'#1d2c30';ctx.fillRect(x,horizon-bh,width*.035,bh)}
    // Distant lights
    for(let i=0;i<26;i++){const x=(i*67+19)%width,y=horizon+((i*31)%25);ctx.fillStyle=i%3?'#efc36b55':'#dff0ad55';ctx.fillRect(x,y,2,2)}
    const top=roadGeometry(horizon),bottom=roadGeometry(height);poly([[top.left,horizon],[top.right,horizon],[bottom.right,height],[bottom.left,height]],'#252d31');
    const shoulder=width*.045;poly([[top.left-shoulder,horizon],[top.left,horizon],[bottom.left,height],[bottom.left-shoulder*1.3,height]],'#bac09c');poly([[top.right,horizon],[top.right+shoulder,horizon],[bottom.right+shoulder*1.3,height],[bottom.right,height]],'#bac09c');
    // Dash marks scroll towards player
    const phase=(roadOffset%1);for(let i=0;i<14;i++){const t=(i/14+phase/14)%1;const y=horizon+(height-horizon)*t;const g=roadGeometry(y);const dashH=2+g.p*26;for(let l=1;l<=2;l++){const x=g.left+g.half*(l/3);ctx.fillStyle='#c7c9b8';ctx.fillRect(x-1-g.p,y-dashH/2,2+g.p*3,dashH)}}
    // Road edge reflectors
    for(let i=0;i<18;i++){const t=(i/18+(roadOffset/2)%1/18)%1;const y=horizon+(height-horizon)*t,g=roadGeometry(y),s=2+g.p*4;ctx.fillStyle='#d9fb54';ctx.fillRect(g.left-7-g.p*4,y,s,s*1.8);ctx.fillRect(g.right+5+g.p*3,y,s,s*1.8)}
    traffic.sort((a,b)=>a.z-b.z).forEach(car=>{const y=horizon+(height-horizon)*car.z;const g=roadGeometry(y),x=g.cx+lanes[car.lane+1]*g.half*.56;const w=width*(.025+.057*car.z),h=w*1.55;drawCar(x,y,w,h,car.color)});
    const g=roadGeometry(height*.84);const px=g.cx+playerX*g.half*.56;drawCar(px,height*.84,width*.105,width*.165,'#c5e947',true);
    if(state==='playing'){const dt=Math.min((performance.now()-last)/16.67,3);roadOffset+=dt*speed*2.6;spawn+=dt; if(spawn>Math.max(24,56-score/550)){spawn=0;const lane=lanes[Math.floor(Math.random()*3)];traffic.push({lane,z:0,color:['#c44f46','#577b91','#d6d0b9','#8f735a','#536d59'][Math.floor(Math.random()*5)]})}traffic.forEach(c=>c.z+=dt*speed*.009);traffic=traffic.filter(c=>c.z<1.1);traffic.forEach(c=>{if(c.z>.77&&c.z<.96&&Math.abs(c.lane-playerLane)<.18)endGame()});score+=dt*(1.8+speed*2.2);speed=Math.min(.42+score/24000,.9);scoreEl.textContent=String(Math.floor(score)).padStart(5,'0');speedEl.textContent=String(Math.round(84+speed*32)).padStart(3,'0')}
    last=performance.now();requestAnimationFrame(draw)
  }
  function start(){if(state==='playing')return;state='playing';score=0;speed=.42;playerLane=0;playerX=0;traffic=[];spawn=0;last=performance.now();overlay.classList.add('hidden');if(sound)beep(440,.07)}
  function endGame(){if(state!=='playing')return;state='over';const final=Math.floor(score);if(final>best){best=final;localStorage.setItem('night-road-best',best);bestEl.textContent=String(best).padStart(5,'0')}if(sound)beep(120,.18);overlay.classList.remove('hidden');card.innerHTML=`<span class="overlay-icon">✦</span><p class="eyebrow">ЗАЕЗД ЗАВЕРШЁН</p><h2>${final>best-1?'Отличный':'Неплохой'}<br><em>заезд.</em></h2><p>Ты преодолел <strong style="color:#d9fb54">${final} м</strong>. Ещё одна попытка — и новый рекорд?</p><button class="start-btn" id="startBtn">ЕЩЁ РАЗ <span>→</span></button><small class="hint">УПРАВЛЕНИЕ: ← → &nbsp; / &nbsp; A D</small>`;document.getElementById('startBtn').onclick=start}
  function move(dir){if(state!=='playing')return;playerLane=Math.max(-1,Math.min(1,playerLane+dir));playerX=playerLane;if(sound)beep(260+playerLane*80,.035)}
  function beep(freq,duration){try{audio=audio||new(window.AudioContext||window.webkitAudioContext)();const o=audio.createOscillator(),g=audio.createGain();o.frequency.value=freq;o.type='triangle';g.gain.value=.025;o.connect(g);g.connect(audio.destination);o.start();g.gain.exponentialRampToValueAtTime(.001,audio.currentTime+duration);o.stop(audio.currentTime+duration)}catch(e){}}
  document.getElementById('startBtn').onclick=start;
  document.addEventListener('keydown',e=>{if(['ArrowLeft','ArrowRight','a','A','d','D','Escape',' '].includes(e.key))e.preventDefault();if(e.key==='ArrowLeft'||e.key.toLowerCase()==='a')move(-1);if(e.key==='ArrowRight'||e.key.toLowerCase()==='d')move(1);if(e.key==='Escape'&&state==='playing'){state='paused';overlay.classList.remove('hidden');card.innerHTML='<span class="overlay-icon">Ⅱ</span><p class="eyebrow">ПЕРЕДЫШКА</p><h2>Пауза.</h2><p>Трасса никуда не денется.</p><button class="start-btn" id="startBtn">ПРОДОЛЖИТЬ <span>→</span></button>';document.getElementById('startBtn').onclick=()=>{state='playing';last=performance.now();overlay.classList.add('hidden')}}if(e.key===' '&&(state==='ready'||state==='over'))start()});
  document.getElementById('leftBtn').addEventListener('pointerdown',()=>move(-1));document.getElementById('rightBtn').addEventListener('pointerdown',()=>move(1));
  document.getElementById('soundBtn').onclick=e=>{sound=!sound;e.currentTarget.innerHTML=`${sound?'♫':'♪'} <span>${sound?'ЗВУК':'ТИШИНА'}</span>`;e.currentTarget.setAttribute('aria-label',sound?'Звук включен':'Звук выключен')};
  let touchX=null;canvas.addEventListener('touchstart',e=>{touchX=e.touches[0].clientX},{passive:true});canvas.addEventListener('touchend',e=>{if(touchX===null)return;const dx=e.changedTouches[0].clientX-touchX;if(Math.abs(dx)>25)move(dx<0?-1:1);touchX=null},{passive:true});
  draw();
})();
