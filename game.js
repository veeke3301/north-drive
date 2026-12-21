(() => {
  'use strict';
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  const $ = (selector) => document.querySelector(selector);
  const scene = new Image();
  scene.src = 'assets/summer-cabin.jpg';
  const cabin = document.createElement('canvas');
  const cabinCtx = cabin.getContext('2d');

  let W = 0, H = 0, dpr = 1;
  let active = false, paused = false, last = performance.now(), elapsed = 0;
  let speed = 0, distance = 0, gear = 1, rpm = 900;
  let roadPosition = 0, playerX = 0, steer = 0, drifting = 0;
  let throttle = 0, braking = 0, handbrake = 0, spawnTimer = 1.4;
  let traffic = [], weather = 'clear', timeOfDay = 'night', difficulty = 'normal';
  let sound = true, audio = null, toastTimer = 0;
  const keys = Object.create(null);
  const lanes = [-0.66, 0, 0.66];
  const trafficColors = ['#a3453b', '#465f76', '#c9c4b1', '#9a744f', '#485c4b'];

  function resize() {
    const rect = canvas.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = rect.width; H = rect.height;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  new ResizeObserver(resize).observe(canvas);
  resize();

  // Keep the photographic cabin as a transparent frame; the windshield itself is rendered live.
  function prepareCabin() {
    if (!scene.naturalWidth) return;
    cabin.width = scene.naturalWidth; cabin.height = scene.naturalHeight;
    cabinCtx.clearRect(0, 0, cabin.width, cabin.height);
    cabinCtx.globalCompositeOperation = 'source-over';
    cabinCtx.drawImage(scene, 0, 0);
    cabinCtx.globalCompositeOperation = 'destination-out';
    cabinCtx.beginPath();
    cabinCtx.moveTo(429, 151); cabinCtx.lineTo(1000, 145);
    cabinCtx.lineTo(1062, 397); cabinCtx.lineTo(403, 407);
    cabinCtx.closePath(); cabinCtx.fill();
    // Retain the mirror mounted over the glass.
    cabinCtx.globalCompositeOperation = 'source-over';
    cabinCtx.save(); cabinCtx.beginPath(); cabinCtx.roundRect(895, 159, 279, 76, 16); cabinCtx.clip();
    cabinCtx.drawImage(scene, 0, 0); cabinCtx.restore();
  }
  scene.onload = prepareCabin;
  if (scene.complete) prepareCabin();

  const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
  const mix = (a, b, t) => a + (b - a) * t;
  const curveAt = (z) => Math.sin(z * 0.00022) * 0.68 + Math.sin(z * 0.000071 + 1.1) * 0.38 + Math.sin(z * 0.00047) * 0.12;
  const polygon = (points, color) => {
    ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(points[0][0], points[0][1]);
    for (let i = 1; i < points.length; i++) ctx.lineTo(points[i][0], points[i][1]);
    ctx.closePath(); ctx.fill();
  };

  function update(dt) {
    if (!active || paused) return;
    elapsed += dt;
    const maxSpeed = difficulty === 'sport' ? 185 : difficulty === 'easy' ? 115 : 150;
    const acceleration = gear === 1 ? 15 : gear === 2 ? 12 : gear >= 3 ? 9 : 0;
    if (throttle && gear > 0) speed += acceleration * dt;
    if (!throttle) speed -= (speed > 55 ? 2.7 : 6) * dt;
    if (braking) speed -= 38 * dt;
    if (handbrake) { speed -= 7 * dt; drifting = clamp(drifting + dt * 1.6, 0, 1); }
    else drifting = Math.max(0, drifting - dt * 0.5);
    speed = clamp(speed, 0, maxSpeed);

    const steerInput = (keys.arrowleft || keys.a ? -1 : 0) + (keys.arrowright || keys.d ? 1 : 0);
    steer = mix(steer, steerInput, Math.min(1, dt * 7));
    playerX = clamp(playerX + steerInput * dt * (0.52 + speed / 160) + steer * drifting * dt * 0.16, -0.92, 0.92);
    roadPosition += speed * dt * 3.1;
    distance += speed * dt / 3600;
    rpm = gear === 0 ? 850 : clamp(900 + speed * (gear === 1 ? 44 : 28) + (throttle ? 900 : 0), 900, 6800);

    $('#speed').textContent = Math.round(speed);
    $('#distance').textContent = distance.toFixed(1);
    $('#gear').textContent = gear === 0 ? 'N' : gear;
    $('#rpm').textContent = Math.round(rpm);
    $('#rpmBar').style.width = `${clamp((rpm - 800) / 6000 * 100, 3, 100)}%`;

    spawnTimer -= dt;
    if (spawnTimer <= 0 && speed > 18) {
      const lane = lanes[Math.floor(Math.random() * lanes.length)];
      traffic.push({ lane, z: 0.02, color: trafficColors[Math.floor(Math.random() * trafficColors.length)], passed: false });
      spawnTimer = 2.7 + Math.random() * 2.1;
    }
    traffic.forEach(car => {
      car.z += dt * (0.08 + speed * 0.001);
      if (!car.passed && car.z > 0.77) {
        car.passed = true;
        if (Math.abs(car.lane - playerX) < 0.36) finishRun();
      }
    });
    traffic = traffic.filter(car => car.z < 1.12);
    if (Math.abs(playerX) > 0.82 && speed > 20) {
      speed = Math.max(0, speed - 11 * dt);
      showToast('ОБОЧИНА · ВЕРНИСЬ НА ДОРОГУ');
    }
  }

  function drawSky(horizon) {
    let top, mid, low;
    if (timeOfDay === 'day') [top, mid, low] = ['#6c9ab1', '#b8c9b9', '#d8c89b'];
    else if (timeOfDay === 'sunset') [top, mid, low] = ['#28364f', '#d07b58', '#bea17a'];
    else [top, mid, low] = ['#081522', '#1d3540', '#526047'];
    const sky = ctx.createLinearGradient(0, 0, 0, horizon + H * 0.12);
    sky.addColorStop(0, top); sky.addColorStop(0.72, mid); sky.addColorStop(1, low);
    ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
    if (timeOfDay === 'night') {
      ctx.fillStyle = '#f4ebc7'; ctx.shadowColor = '#fff0bd'; ctx.shadowBlur = 22;
      ctx.beginPath(); ctx.arc(W * 0.76, horizon * 0.49, Math.max(5, W * 0.009), 0, Math.PI * 2); ctx.fill(); ctx.shadowBlur = 0;
      for (let i = 0; i < 28; i++) { ctx.fillStyle = `rgba(240,239,216,${0.2 + (i % 4) * 0.1})`; ctx.fillRect((i * 137) % W, (i * 53) % Math.max(1, horizon * 0.55), 1.5, 1.5); }
    } else {
      ctx.fillStyle = timeOfDay === 'day' ? '#ffe9a5' : '#ffbf87'; ctx.shadowColor = '#ffc47d'; ctx.shadowBlur = 32;
      ctx.beginPath(); ctx.arc(W * 0.78, horizon * 0.56, Math.max(12, W * 0.027), 0, Math.PI * 2); ctx.fill(); ctx.shadowBlur = 0;
    }
  }

  function drawTrees(horizon) {
    const scroll = roadPosition * 0.035;
    for (let i = -2; i < 24; i++) {
      const x = ((i * W / 17 - scroll % (W / 17) + W * 2) % (W * 1.35)) - W * 0.17;
      const size = 0.55 + (Math.sin(i * 12.3) + 1) * 0.25;
      const height = H * (0.08 + size * 0.13);
      const trunk = timeOfDay === 'night' ? '#202821' : '#594d38';
      ctx.fillStyle = trunk; ctx.fillRect(x - 2, horizon - height * 0.55, 4, height * 0.58);
      const greens = timeOfDay === 'night' ? ['#17231b', '#1e3021', '#293c28'] : ['#315739', '#416b40', '#507b47'];
      for (let k = 0; k < 6; k++) {
        const cx = x + (k - 2.5) * height * 0.12;
        const cy = horizon - height * (0.54 + Math.cos(k * 1.13) * 0.15);
        ctx.fillStyle = greens[(i + k + 20) % greens.length];
        ctx.beginPath(); ctx.ellipse(cx, cy, height * 0.19, height * 0.14, 0, 0, Math.PI * 2); ctx.fill();
      }
    }
  }

  function roadPoint(t, horizon) {
    const p = t * t;
    const y = horizon + p * (H * 0.68 - horizon);
    const curve = curveAt(roadPosition + (1 - t) * 840);
    const current = curveAt(roadPosition + 840);
    const center = W * 0.5 + (current - curve) * W * 0.27 - playerX * W * 0.12;
    const half = W * (0.012 + p * 0.49);
    return { y, p, center, half };
  }

  function drawRoad(horizon) {
    const count = 88;
    const points = Array.from({ length: count + 1 }, (_, i) => roadPoint(i / count, horizon));
    for (let i = 0; i < count; i++) {
      const a = points[i], b = points[i + 1], band = (Math.floor(roadPosition * 0.08 + b.p * 100) % 2);
      ctx.fillStyle = timeOfDay === 'night' ? (band ? '#17251d' : '#203026') : (band ? '#3e6042' : '#496b45');
      ctx.fillRect(0, a.y, W, Math.max(1, b.y - a.y + 1));
      const shoulder = 2 + b.p * 9;
      polygon([[a.center - a.half - shoulder, a.y], [a.center + a.half + shoulder, a.y], [b.center + b.half + shoulder, b.y], [b.center - b.half - shoulder, b.y]], band ? '#b8a888' : '#a65043');
      polygon([[a.center - a.half, a.y], [a.center + a.half, a.y], [b.center + b.half, b.y], [b.center - b.half, b.y]], weather === 'rain' ? '#30393a' : '#353a39');
      // Fine texture and edge reflectors grow toward the driver.
      if (b.p > 0.08 && Math.floor(roadPosition * 0.04 + b.p * 95) % 13 === 0) {
        const poleH = 2 + b.p * 19;
        for (const side of [-1, 1]) {
          const x = b.center + side * (b.half + shoulder * 1.8);
          ctx.fillStyle = '#ddd4bc'; ctx.fillRect(x - 1, b.y - poleH, 2 + b.p * 2, poleH);
          ctx.fillStyle = '#e05d4d'; ctx.fillRect(x - 1, b.y - poleH * 0.72, 2 + b.p * 2, 2 + b.p * 2);
        }
      }
    }
    // Three broken centre lines flow toward the windshield as the car advances.
    const phase = (roadPosition * 0.0014) % 1;
    for (let i = 0; i < 18; i++) {
      const t = (i / 18 + phase) % 1, q = roadPoint(t, horizon), width = 1 + q.p * 7, length = 2 + q.p * 25;
      ctx.fillStyle = weather === 'rain' ? '#d6dfd5' : '#e3dfcb';
      ctx.globalAlpha = 0.42 + q.p * 0.5;
      ctx.fillRect(q.center - width / 2, q.y, width, length);
    }
    ctx.globalAlpha = 1;
  }

  function drawTraffic(horizon) {
    traffic.slice().sort((a, b) => a.z - b.z).forEach(car => {
      const p = car.z * car.z;
      const y = horizon + p * (H * 0.68 - horizon);
      const curve = curveAt(roadPosition + (1 - car.z) * 840), current = curveAt(roadPosition + 840);
      const roadCenter = W * 0.5 + (current - curve) * W * 0.27 - playerX * W * 0.12;
      const roadHalf = W * (0.012 + p * 0.49);
      const x = roadCenter + car.lane * roadHalf * 0.72;
      const w = W * (0.009 + p * 0.1), h = w * 0.58;
      ctx.save(); ctx.translate(x, y); ctx.shadowColor = '#080b0b'; ctx.shadowBlur = 8 * car.z;
      polygon([[-w * .56, h * .42], [-w * .48, -h * .12], [-w * .3, -h * .48], [w * .3, -h * .48], [w * .48, -h * .12], [w * .56, h * .42]], car.color);
      ctx.shadowBlur = 0; polygon([[-w * .31, -h * .17], [-w * .22, -h * .39], [w * .22, -h * .39], [w * .31, -h * .17]], '#27363a');
      ctx.fillStyle = '#ff5146'; ctx.fillRect(-w * .43, h * .23, w * .18, h * .11); ctx.fillRect(w * .25, h * .23, w * .18, h * .11);
      ctx.fillStyle = '#111514'; ctx.fillRect(-w * .56, h * .15, w * .1, h * .3); ctx.fillRect(w * .46, h * .15, w * .1, h * .3);
      ctx.restore();
    });
  }

  function drawWorld() {
    const horizon = H * 0.32;
    drawSky(horizon);
    drawTrees(horizon);
    drawRoad(horizon);
    if (timeOfDay === 'night') {
      const glow = ctx.createLinearGradient(0, horizon, 0, H * 0.63);
      glow.addColorStop(0, 'rgba(255,211,143,0)'); glow.addColorStop(0.55, 'rgba(255,218,157,.045)'); glow.addColorStop(1, 'rgba(255,229,180,.15)');
      ctx.fillStyle = glow; ctx.fillRect(0, horizon, W, H * 0.35);
    }
    if (weather === 'fog') { const fog = ctx.createLinearGradient(0, horizon - 20, 0, H * 0.66); fog.addColorStop(0, '#d6d4c855'); fog.addColorStop(1, 'transparent'); ctx.fillStyle = fog; ctx.fillRect(0, horizon - 20, W, H * 0.4); }
    drawTraffic(horizon);
    if (weather === 'rain' && active) {
      ctx.strokeStyle = '#e2edf044'; ctx.lineWidth = 1;
      for (let i = 0; i < 55; i++) { const x = (i * 97 + elapsed * 180) % W, y = (i * 61 + elapsed * 270) % (H * 0.56); ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - 3, y + 10); ctx.stroke(); }
    }
  }

  function draw() {
    if (!W || !H) return;
    drawWorld();
    if (cabin.width && cabin.height) {
      const scale = Math.max(W / cabin.width, H / cabin.height), dw = cabin.width * scale, dh = cabin.height * scale;
      const sway = steer * W * 0.006 + drifting * steer * W * 0.008;
      ctx.save(); ctx.translate(sway, Math.sin(elapsed * 8) * Math.min(speed / 240, 1) * 1.7);
      ctx.drawImage(cabin, (W - dw) / 2, (H - dh) / 2, dw, dh); ctx.restore();
    }
    if (active && speed > 80) {
      ctx.save(); ctx.globalAlpha = Math.min((speed - 80) / 300, 0.16); ctx.strokeStyle = '#d9e5d4'; ctx.lineWidth = 1;
      for (let i = 0; i < 14; i++) { const side = i % 2 ? 1 : -1, x = side < 0 ? W * (0.08 + i * 0.012) : W * (0.92 - i * 0.012), y = (i * 67 + roadPosition * 2) % (H * 0.46); ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + side * 4, y + 13); ctx.stroke(); }
      ctx.restore();
    }
  }

  function showToast(text) {
    const el = $('#toast'); el.textContent = text; el.classList.add('show');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('show'), 1600);
  }
  function beep(freq, duration) {
    if (!sound) return;
    try {
      audio = audio || new (window.AudioContext || window.webkitAudioContext)();
      const osc = audio.createOscillator(), gain = audio.createGain();
      osc.type = 'triangle'; osc.frequency.value = freq; gain.gain.value = 0.025;
      osc.connect(gain); gain.connect(audio.destination); osc.start();
      gain.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + duration); osc.stop(audio.currentTime + duration);
    } catch (_) {}
  }
  function start() {
    gear = 1; active = true; paused = false; $('#mainMenu').classList.remove('active'); $('#pauseModal').classList.remove('active');
    last = performance.now(); showToast('ПЕРВАЯ ПЕРЕДАЧА · ПОЕХАЛИ'); beep(170, 0.12);
  }
  function finishRun() {
    if (!active) return;
    active = false; paused = true; speed = 0; throttle = braking = handbrake = 0;
    $('.pause-card .menu-kicker').textContent = 'ЗАЕЗД ЗАВЕРШЁН';
    $('.pause-card h2').textContent = 'Столкновение';
    $('#resumeBtn').classList.add('hidden'); $('#restartBtn').textContent = 'ЕЩЁ РАЗ  ↻';
    $('#pauseModal').classList.add('active'); beep(100, 0.22);
  }
  function resume() {
    if (!active && paused) { resetRun(); return; }
    paused = false; $('#pauseModal').classList.remove('active'); last = performance.now();
    $('.pause-card .menu-kicker').textContent = 'МОТОР РАБОТАЕТ'; $('.pause-card h2').textContent = 'Пауза'; $('#resumeBtn').classList.remove('hidden'); $('#restartBtn').textContent = 'НАЧАТЬ ЗАНОВО  ↻';
  }
  function resetRun() {
    speed = 0; distance = 0; roadPosition = 0; playerX = 0; steer = 0; drifting = 0; traffic = []; spawnTimer = 1.4; gear = 1;
    $('.pause-card .menu-kicker').textContent = 'МОТОР РАБОТАЕТ'; $('.pause-card h2').textContent = 'Пауза'; $('#resumeBtn').classList.remove('hidden'); $('#restartBtn').textContent = 'НАЧАТЬ ЗАНОВО  ↻'; start();
  }
  function setSettings() { weather = $('#weatherSelect').value; timeOfDay = $('#timeSelect').value; difficulty = $('#difficulty').value; }

  $('#startBtn').onclick = () => { setSettings(); start(); };
  $('#settingsBtn').onclick = () => $('#settingsModal').classList.add('active');
  document.querySelectorAll('[data-close]').forEach(button => button.onclick = () => {
    const modal = button.closest('.modal'); modal.classList.remove('active'); setSettings();
    if (modal.id === 'settingsModal' && active && paused) $('#pauseModal').classList.add('active');
  });
  $('#menuBtn').onclick = () => active ? togglePause() : $('#settingsModal').classList.add('active');
  function togglePause() {
    if (!active) return;
    paused = !paused; $('#pauseModal').classList.toggle('active', paused); if (!paused) last = performance.now();
  }
  $('#resumeBtn').onclick = () => { if (active) togglePause(); else resetRun(); };
  $('#restartBtn').onclick = resetRun;
  $('#pauseSettings').onclick = () => { $('#pauseModal').classList.remove('active'); $('#settingsModal').classList.add('active'); };
  $('#soundToggle').onchange = e => { sound = e.target.checked; };
  $('#timeSelect').onchange = setSettings; $('#weatherSelect').onchange = setSettings; $('#difficulty').onchange = setSettings;

  function pressAction(action, on) {
    if (action === 'gas') throttle = on ? 1 : 0;
    if (action === 'brake') braking = on ? 1 : 0;
    if (action === 'handbrake') handbrake = on ? 1 : 0;
  }
  let pointerActions = new Map();
  document.querySelectorAll('.drive:not(.steer-btn)').forEach(button => {
    button.addEventListener('pointerdown', event => {
      event.preventDefault(); if (!active && !paused) { setSettings(); start(); } if (!active || paused) return;
      button.setPointerCapture(event.pointerId); pointerActions.set(event.pointerId, button.dataset.action);
      button.classList.add('active'); pressAction(button.dataset.action, true);
    });
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(type => button.addEventListener(type, event => {
      const action = pointerActions.get(event.pointerId); if (!action) return;
      pressAction(action, false); button.classList.remove('active'); pointerActions.delete(event.pointerId);
    }));
  });
  document.querySelectorAll('[data-steer]').forEach(button => {
    const key = button.dataset.steer === '-1' ? 'a' : 'd';
    const set = value => { keys[key] = value; button.classList.toggle('active', value); };
    button.addEventListener('pointerdown', event => { event.preventDefault(); if (!active && !paused) { setSettings(); start(); } if (!active || paused) return; button.setPointerCapture(event.pointerId); set(true); });
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(type => button.addEventListener(type, () => set(false)));
  });

  document.addEventListener('keydown', event => {
    const key = event.key.toLowerCase();
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) event.preventDefault();
    keys[key] = true;
    if (key === 'w' || key === 'arrowup') throttle = 1;
    if (key === 's' || key === 'arrowdown') braking = 1;
    if (key === ' ') handbrake = 1;
    if (key === 'q' && gear > 1) gear--;
    if (key === 'e' && gear < 5) gear++;
    if (key === 'escape' && active) togglePause();
    if (key === 'enter' && !active && !paused) start();
  });
  document.addEventListener('keyup', event => {
    const key = event.key.toLowerCase(); keys[key] = false;
    if (key === 'w' || key === 'arrowup') throttle = 0;
    if (key === 's' || key === 'arrowdown') braking = 0;
    if (key === ' ') handbrake = 0;
  });
  window.addEventListener('blur', () => { throttle = braking = handbrake = 0; Object.keys(keys).forEach(key => keys[key] = false); });
  document.addEventListener('visibilitychange', () => { if (document.hidden && active && !paused) togglePause(); });

  function frame(now) {
    const dt = Math.min((now - last) / 1000, 0.04); last = now;
    update(dt); draw(); requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();
