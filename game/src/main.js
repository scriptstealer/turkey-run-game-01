// TURKEY RUN — Escape Thanksgiving
// A 2D canvas runner: a turkey flees the farm on Thanksgiving morning,
// chased by the farmer, dodging ovens and carving knives, grabbing corn
// and pumpkins, racing 1500 m to the forest gate. Original code, art and
// sound; no network, no loaded assets — everything is drawn and
// synthesised here. Deterministic: ?seed=N fixes the run; ?shot=start|
// play|danger|end stages a screenshot scene; ?autopilot=1 plays itself.
'use strict';

const cv = document.getElementById('game');
const ctx = cv.getContext('2d');
const W = 1280, H = 800, GROUND = 648, GOAL_M = 1500;

const params = new URLSearchParams(location.search);
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
let seed = Number(params.get('seed') || '7') >>> 0;
let rng = mulberry32(seed);
function reseed(s) { seed = s >>> 0; rng = mulberry32(seed); }

// ---------- tiny storage helper, defensive: never crash on storage ----------
function loadBest() {
  try { return Number(localStorage.getItem('turkeyrun.best') || '0') || 0; }
  catch (e) { return 0; }
}
function saveBest(v) {
  try { localStorage.setItem('turkeyrun.best', String(v)); } catch (e) { /* offline-safe */ }
}

// ---------- audio: WebAudio synth, created lazily on first gesture ----------
let AC = null, muted = false;
function audio() {
  if (!AC) {
    try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { AC = null; }
  }
  if (AC && AC.state === 'suspended') AC.resume().catch(() => {});
  return AC;
}
function tone(freq, dur, type, vol, slideTo) {
  if (muted) return;
  const ac = audio(); if (!ac) return;
  try {
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = type || 'sine'; o.frequency.setValueAtTime(freq, ac.currentTime);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, ac.currentTime + dur);
    g.gain.setValueAtTime(vol || 0.12, ac.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + dur);
    o.connect(g); g.connect(ac.destination);
    o.start(); o.stop(ac.currentTime + dur + 0.02);
  } catch (e) { /* sound is optional */ }
}
const sfx = {
  flap()   { tone(420, 0.12, 'triangle', 0.14, 760); },
  pickup() { tone(880, 0.09, 'sine', 0.14, 1320); setTimeout(() => tone(1320, 0.1, 'sine', 0.1, 1760), 70); },
  thud()   { tone(140, 0.25, 'sawtooth', 0.2, 55); },
  jump()   { tone(300, 0.14, 'square', 0.06, 520); },
  fanfare(){ [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone(f, 0.22, 'triangle', 0.14), i * 120)); },
  caught() { [392, 330, 262, 196].forEach((f, i) => setTimeout(() => tone(f, 0.25, 'sawtooth', 0.12), i * 140)); },
};

// ---------- game state ----------
const S = {
  state: 'title',           // title | play | pause | caught | escaped
  t: 0,                     // global clock (s)
  runT: 0,                  // time in current run
  distM: 0, speed: 420,     // metres, px/s
  score: 0, best: loadBest(),
  lives: 3, farmerGap: 0.25, // 0 = far behind, 1 = caught
  turkey: { x: 300, y: GROUND, vy: 0, jumping: false, ducking: false, leg: 0, flap: 0 },
  obstacles: [], pickups: [], clouds: [], birds: [],
  spawnX: 1500, nextGap: 500,
  flash: 0, shake: 0, msg: '', msgT: 0, invuln: 0,
  nearMiss: false, nearMissT: 0,
};
const TURKEY_W = 92, TURKEY_H = 96;

function resetRun() {
  reseed(seed);
  S.state = 'play'; S.runT = 0; S.distM = 0; S.speed = 420;
  S.score = 0; S.lives = 3; S.farmerGap = 0.25;
  S.turkey = { x: 300, y: GROUND, vy: 0, jumping: false, ducking: false, leg: 0, flap: 0 };
  S.obstacles = []; S.pickups = []; S.spawnX = 1500; S.nextGap = 520;
  S.flash = 0; S.shake = 0; S.msg = ''; S.msgT = 0; S.nearMiss = false; S.invuln = 0;
  S.clouds = []; S.birds = [];
  for (let i = 0; i < 6; i++) S.clouds.push({ x: rng() * W, y: 40 + rng() * 160, s: 0.6 + rng() * 0.9, v: 12 + rng() * 18 });
  for (let i = 0; i < 3; i++) S.birds.push({ x: rng() * W, y: 90 + rng() * 140, v: 60 + rng() * 40, ph: rng() * 6 });
}

// ---------- spawning ----------
const OB_KINDS = ['fence', 'hay', 'oven', 'knife'];
function spawnThing(x) {
  const r = rng();
  if (r < 0.62) {
    const kind = OB_KINDS[Math.floor(rng() * OB_KINDS.length)];
    const w = kind === 'hay' ? 110 : kind === 'oven' ? 96 : kind === 'knife' ? 120 : 70;
    const h = kind === 'hay' ? 84 : kind === 'oven' ? 92 : kind === 'knife' ? 46 : 78;
    S.obstacles.push({ kind, x, w, h, y: GROUND - h, passed: false, bob: rng() * 6 });
  } else {
    const kind = rng() < 0.65 ? 'corn' : 'pumpkin';
    const y = kind === 'corn' ? GROUND - 150 - rng() * 120 : GROUND - 52;
    S.pickups.push({ kind, x, y, taken: false, ph: rng() * 6 });
  }
}
function maybeSpawn(dt) {
  S.spawnX -= S.speed * dt;
  if (S.spawnX <= 0) {
    spawnThing(W + 80 + rng() * 160);
    const gap = Math.max(500, 800 - S.distM * 0.08) + rng() * 300;
    S.spawnX = gap; S.nextGap = gap;
  }
}

// ---------- input ----------
const keys = {};
function jump() {
  const tk = S.turkey;
  if (S.state === 'title') { resetRun(); sfx.flap(); return; }
  if (S.state === 'caught' || S.state === 'escaped') { S.state = 'title'; S.best = loadBest(); return; }
  if (S.state === 'pause') { S.state = 'play'; return; }
  if (S.state !== 'play') return;
  if (!tk.jumping) { tk.vy = -950; tk.jumping = true; tk.flap = 1; sfx.jump(); }
}
addEventListener('keydown', (e) => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault();
  keys[e.key.toLowerCase()] = true;
  if (e.key === ' ' || e.key === 'ArrowUp' || e.key.toLowerCase() === 'w') jump();
  if (e.key.toLowerCase() === 'p') {
    if (S.state === 'play') S.state = 'pause';
    else if (S.state === 'pause') S.state = 'play';
  }
  if (e.key.toLowerCase() === 'm') muted = !muted;
  if (e.key.toLowerCase() === 'r' && (S.state === 'caught' || S.state === 'escaped' || S.state === 'pause')) {
    if (S.state === 'pause') resetRun(); else S.state = 'title';
  }
  if (e.key === 'Enter' && S.state === 'title') { resetRun(); sfx.flap(); }
});
addEventListener('keyup', (e) => { keys[e.key.toLowerCase()] = false; });
cv.addEventListener('pointerdown', () => { audio(); jump(); });

// ---------- update ----------
function update(dt) {
  S.t += dt;
  for (const c of S.clouds) { c.x -= c.v * dt; if (c.x < -180) { c.x = W + 120; c.y = 40 + rng() * 160; } }
  for (const b of S.birds) { b.x -= b.v * dt; if (b.x < -60) { b.x = W + 80; b.y = 90 + rng() * 140; } }
  if (S.flash > 0) S.flash -= dt * 3;
  if (S.invuln > 0) S.invuln -= dt;
  if (S.shake > 0) S.shake -= dt * 4;
  if (S.msgT > 0) S.msgT -= dt;
  if (S.nearMissT > 0) S.nearMissT -= dt;
  if (S.state !== 'play') return;

  S.runT += dt;
  const tk = S.turkey;
  tk.ducking = !!(keys['arrowdown'] || keys['s']);
  // speed ramps with distance; milestones cheer
  const target = Math.min(880, 420 + S.distM * 0.32);
  S.speed += (target - S.speed) * Math.min(1, dt * 0.5);
  const dM = (S.speed * dt) / 50;
  S.distM += dM;
  S.score += dM * 2;
  const miles = [250, 500, 750, 1000, 1250];
  for (const m of miles) {
    if (S.distM - dM < m && S.distM >= m) { S.msg = m + ' m — keep running!'; S.msgT = 1.8; sfx.pickup(); }
  }
  // physics
  if (tk.jumping) {
    tk.vy += 2100 * dt; tk.y += tk.vy * dt;
    if (tk.y >= GROUND) { tk.y = GROUND; tk.vy = 0; tk.jumping = false; }
  }
  tk.leg += dt * (S.speed / 40);
  if (tk.flap > 0) tk.flap -= dt * 3;

  maybeSpawn(dt);
  // obstacles move & collide
  const tBox = turkeyBox();
  for (const o of S.obstacles) {
    o.x -= S.speed * dt;
    if (!o.passed && o.x + o.w < tk.x - TURKEY_W / 2) { o.passed = true; S.score += 25; }
    if (!o.passed && hitBox(tBox, { x: o.x, y: o.y + (o.kind === 'knife' ? 8 : 0), w: o.w, h: o.h - (o.kind === 'knife' ? 8 : 0) })) {
      o.passed = true; hurt(o.kind);
    }
  }
  S.obstacles = S.obstacles.filter((o) => o.x + o.w > -80);
  for (const p of S.pickups) {
    p.x -= S.speed * dt;
    if (!p.taken && hitBox(tBox, { x: p.x - 22, y: p.y - 22, w: 44, h: 44 })) {
      p.taken = true;
      if (p.kind === 'corn') { S.score += 50; S.farmerGap = Math.max(0.05, S.farmerGap - 0.12); S.msg = 'Corn! The farmer falls back'; }
      else { S.score += 120; if (S.lives < 3) { S.lives += 1; S.msg = 'Pumpkin! +1 heart'; } else S.msg = 'Pumpkin! +120'; }
      S.msgT = 1.4; sfx.pickup();
    }
  }
  S.pickups = S.pickups.filter((p) => !p.taken && p.x > -80);
  // farmer creeps closer over time, faster when you dawdle
  S.farmerGap = Math.min(1, S.farmerGap + dt * 0.0022);
  if (S.farmerGap >= 1) return endRun(false, 'The farmer caught you!');
  if (S.distM >= GOAL_M) return endRun(true, '');
  // near-miss: cleared an obstacle by a whisker
  for (const o of S.obstacles) {
    if (!o.passed && Math.abs(o.x + o.w - (tk.x - TURKEY_W / 2)) < 26 && tk.y < GROUND - 40) {
      if (S.nearMissT <= 0) { S.nearMiss = true; S.nearMissT = 1.2; S.score += 15; S.msg = 'So close! +15'; S.msgT = 1.0; }
    }
  }
  // autopilot: jump when an obstacle is near
  if (params.get('autopilot') === '1') {
    for (const o of S.obstacles) {
      if (!o.passed && o.x - (tk.x + TURKEY_W / 2) < 150 && o.x > tk.x && !tk.jumping) { jump(); break; }
    }
  }
}
function turkeyBox() {
  const tk = S.turkey;
  const h = tk.ducking ? 62 : TURKEY_H;
  return { x: tk.x - TURKEY_W / 2 + 10, y: tk.y - h + 6, w: TURKEY_W - 20, h: h - 6 };
}
function hitBox(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}
function hurt(kind) {
  if (S.invuln > 0) return;
  S.invuln = 1.2;
  S.lives -= 1; S.farmerGap = Math.min(1, S.farmerGap + 0.22);
  S.flash = 1; S.shake = 1; sfx.thud();
  S.msg = kind === 'oven' ? 'Ouch! The oven singed you!' : kind === 'knife' ? 'The carving knife nicked you!' : 'Crash! The farmer gains on you!';
  S.msgT = 1.6;
  if (S.lives <= 0) endRun(false, 'The farmer caught you!');
}
function endRun(escaped, why) {
  if (escaped) { S.state = 'escaped'; sfx.fanfare(); }
  else { S.state = 'caught'; sfx.caught(); }
  S.score = Math.round(S.score);
  if (S.score > S.best) { S.best = S.score; saveBest(S.score); }
  S.endWhy = why;
}

// ---------- drawing ----------
function skyColors() {
  // day -> dusk as distance grows: 0 = morning gold, 1 = purple dusk
  const t = Math.min(1, S.distM / GOAL_M);
  const lerp = (a, b) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
  return {
    top: lerp([126, 199, 245], [58, 44, 92]),
    mid: lerp([247, 200, 115], [214, 110, 88]),
    low: lerp([250, 214, 140], [140, 74, 96]),
    sun: lerp([255, 236, 160], [255, 150, 80]),
  };
}
function drawBackground() {
  const c = skyColors();
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, `rgb(${c.top})`); g.addColorStop(0.55, `rgb(${c.mid})`); g.addColorStop(1, `rgb(${c.low})`);
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  // sun / low dusk sun
  const sunY = 120 + Math.min(1, S.distM / GOAL_M) * 220;
  ctx.fillStyle = `rgb(${c.sun})`;
  ctx.beginPath(); ctx.arc(1060, sunY, 58, 0, 7); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  ctx.beginPath(); ctx.arc(1060, sunY, 74, 0, 7); ctx.fill();
  // clouds
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  for (const cl of S.clouds) {
    ctx.beginPath();
    ctx.ellipse(cl.x, cl.y, 62 * cl.s, 20 * cl.s, 0, 0, 7);
    ctx.ellipse(cl.x + 40 * cl.s, cl.y + 6 * cl.s, 44 * cl.s, 16 * cl.s, 0, 0, 7);
    ctx.ellipse(cl.x - 42 * cl.s, cl.y + 8 * cl.s, 40 * cl.s, 14 * cl.s, 0, 0, 7);
    ctx.fill();
  }
  // birds
  ctx.strokeStyle = 'rgba(60,40,30,0.8)'; ctx.lineWidth = 3; ctx.lineCap = 'round';
  for (const b of S.birds) {
    const f = Math.sin(S.t * 6 + b.ph) * 6;
    ctx.beginPath();
    ctx.moveTo(b.x - 12, b.y + f); ctx.quadraticCurveTo(b.x, b.y - 8 - f, b.x + 12, b.y + f);
    ctx.stroke();
  }
  // distant hills + farmhouse + trees (parallax, slow)
  const off = (S.distM * 50 * 0.15) % 640;
  ctx.fillStyle = '#8fae5f';
  for (let i = -1; i < 3; i++) {
    ctx.beginPath(); ctx.ellipse(i * 640 - off + 320, 640, 420, 110, 0, Math.PI, 0); ctx.fill();
  }
  drawFarmhouse(180 - ((S.distM * 50 * 0.3) % 2560));
  drawTree(560 - ((S.distM * 50 * 0.3) % 2560));
  drawTree(1150 - ((S.distM * 50 * 0.3) % 2560));
  // forest gate at the goal
  if (S.distM > GOAL_M - 260) {
    const gx = W - 120 - (GOAL_M - S.distM) * 50 * 0.0 - (S.distM - (GOAL_M - 260)) * 0;
    drawGate(Math.min(W - 40, 1280 - (GOAL_M - S.distM) * 2.2));
  }
  // ground: dirt track + grass
  ctx.fillStyle = '#7c9a4e'; ctx.fillRect(0, GROUND, W, H - GROUND);
  ctx.fillStyle = '#a9803e'; ctx.fillRect(0, GROUND + 26, W, H - GROUND - 26);
  ctx.fillStyle = '#8f6a2f';
  for (let x = -((S.distM * 50) % 90); x < W; x += 90) ctx.fillRect(x, GROUND + 44, 46, 5);
  ctx.fillStyle = '#6d8f43'; ctx.fillRect(0, GROUND, W, 10);
  // fence posts scrolling along the back
  ctx.fillStyle = '#7a5230';
  const fo = (S.distM * 50) % 140;
  for (let x = -fo; x < W; x += 140) { ctx.fillRect(x, GROUND - 46, 8, 46); }
  ctx.fillRect(0, GROUND - 46, W, 6); ctx.fillRect(0, GROUND - 26, W, 5);
}
function drawFarmhouse(x) {
  if (x < -260 || x > W + 60) return;
  ctx.fillStyle = '#b8452f'; ctx.fillRect(x, 540, 200, 108);
  ctx.fillStyle = '#7e2f1e'; ctx.beginPath(); ctx.moveTo(x - 14, 544); ctx.lineTo(x + 100, 470); ctx.lineTo(x + 214, 544); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ffe9a8'; ctx.fillRect(x + 30, 580, 34, 34); ctx.fillRect(x + 136, 580, 34, 34);
  ctx.fillStyle = '#5d2c14'; ctx.fillRect(x + 86, 590, 30, 58);
  ctx.fillStyle = '#e8e0c8'; ctx.fillRect(x + 150, 470, 26, 46);
}
function drawTree(x) {
  if (x < -120 || x > W + 120) return;
  ctx.fillStyle = '#6b4423'; ctx.fillRect(x - 10, 560, 20, 88);
  ctx.fillStyle = '#3f7a34';
  ctx.beginPath(); ctx.arc(x, 540, 52, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.arc(x - 36, 566, 34, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.arc(x + 36, 566, 34, 0, 7); ctx.fill();
  ctx.fillStyle = '#e2703a';
  for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.arc(x - 30 + i * 20, 520 + (i % 2) * 14, 6, 0, 7); ctx.fill(); }
}
function drawGate(x) {
  ctx.fillStyle = '#2f5d2a';
  ctx.fillRect(x - 70, GROUND - 190, 26, 190); ctx.fillRect(x + 44, GROUND - 190, 26, 190);
  ctx.fillStyle = '#3f7a34'; ctx.fillRect(x - 84, GROUND - 210, 168, 26);
  ctx.fillStyle = '#ffe9a8'; ctx.font = 'bold 20px sans-serif'; ctx.textAlign = 'center';
  ctx.fillText('FOREST', x, GROUND - 216);
}
function drawTurkey(x, y, opts) {
  const o = opts || {};
  const run = o.run !== undefined ? o.run : S.turkey.leg;
  const flap = o.flap !== undefined ? o.flap : S.turkey.flap;
  const duck = !!o.duck;
  const scale = o.scale || 1;
  ctx.save(); ctx.translate(x, y); ctx.scale(scale, scale);
  if (duck) ctx.scale(1.15, 0.72);
  const bob = Math.sin(run) * 3;
  // tail feathers
  ctx.fillStyle = '#8a5a2b';
  for (let i = -2; i <= 2; i++) {
    ctx.save(); ctx.translate(-34, -52 + bob); ctx.rotate(-0.5 + i * 0.32);
    ctx.beginPath(); ctx.ellipse(0, -26, 11, 30, 0, 0, 7); ctx.fill(); ctx.restore();
  }
  ctx.fillStyle = '#c98a3d';
  for (let i = -1; i <= 1; i++) {
    ctx.save(); ctx.translate(-30, -48 + bob); ctx.rotate(-0.35 + i * 0.35);
    ctx.beginPath(); ctx.ellipse(0, -22, 8, 24, 0, 0, 7); ctx.fill(); ctx.restore();
  }
  // legs
  ctx.strokeStyle = '#e2703a'; ctx.lineWidth = 6; ctx.lineCap = 'round';
  const l1 = Math.sin(run) * 10, l2 = Math.sin(run + Math.PI) * 10;
  ctx.beginPath(); ctx.moveTo(-8, -14); ctx.lineTo(-8 + l1, 0); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(10, -14); ctx.lineTo(10 + l2, 0); ctx.stroke();
  // body
  ctx.fillStyle = '#a06a32';
  ctx.beginPath(); ctx.ellipse(0, -48 + bob, 46, 40, 0, 0, 7); ctx.fill();
  ctx.fillStyle = '#c98a3d';
  ctx.beginPath(); ctx.ellipse(6, -40 + bob, 34, 28, 0, 0, 7); ctx.fill();
  // wing (flaps when jumping)
  const wAngle = flap > 0 ? -0.9 + Math.sin(S.t * 22) * 0.5 : -0.15 + Math.sin(run) * 0.08;
  ctx.save(); ctx.translate(-4, -52 + bob); ctx.rotate(wAngle);
  ctx.fillStyle = '#7a4a22';
  ctx.beginPath(); ctx.ellipse(-16, 0, 30, 15, 0, 0, 7); ctx.fill();
  ctx.fillStyle = '#a06a32';
  ctx.beginPath(); ctx.ellipse(-14, 2, 22, 10, 0, 0, 7); ctx.fill();
  ctx.restore();
  // neck + head
  ctx.fillStyle = '#a06a32';
  ctx.beginPath(); ctx.ellipse(34, -78 + bob, 12, 26, 0.25, 0, 7); ctx.fill();
  ctx.fillStyle = '#d98a6a';
  ctx.beginPath(); ctx.arc(42, -100 + bob, 17, 0, 7); ctx.fill();
  // wattle + snood
  ctx.fillStyle = '#d92323';
  ctx.beginPath(); ctx.ellipse(48, -84 + bob, 6, 12, 0.3, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.ellipse(56, -96 + bob, 4, 9, 0.5, 0, 7); ctx.fill();
  // beak
  ctx.fillStyle = '#f2a541';
  ctx.beginPath(); ctx.moveTo(54, -102 + bob); ctx.lineTo(72, -96 + bob); ctx.lineTo(54, -90 + bob); ctx.closePath(); ctx.fill();
  // eye
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(46, -104 + bob, 6, 0, 7); ctx.fill();
  ctx.fillStyle = '#1a1a1a'; ctx.beginPath(); ctx.arc(48, -104 + bob, 3, 0, 7); ctx.fill();
  ctx.restore();
}
function drawFarmer(gap) {
  // gap 0 = far left edge (small), 1 = right on the turkey's tail
  const x = 60 + gap * 175;
  const scale = 0.85 + gap * 0.45;
  const y = GROUND;
  const runPh = S.t * 11;
  ctx.save(); ctx.translate(x, y); ctx.scale(scale, scale);
  const bob = Math.abs(Math.sin(runPh)) * -6;
  // legs
  ctx.strokeStyle = '#3a3a3a'; ctx.lineWidth = 9; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-8, -46 + bob); ctx.lineTo(-8 + Math.sin(runPh) * 14, 0); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(8, -46 + bob); ctx.lineTo(8 + Math.sin(runPh + Math.PI) * 14, 0); ctx.stroke();
  // overalls
  ctx.fillStyle = '#3a5a8c'; ctx.fillRect(-20, -96 + bob, 40, 54);
  ctx.fillStyle = '#c94f2e'; ctx.fillRect(-20, -96 + bob, 40, 12);
  // shirt arms reaching forward
  ctx.strokeStyle = '#c94f2e'; ctx.lineWidth = 11;
  ctx.beginPath(); ctx.moveTo(14, -88 + bob); ctx.lineTo(38, -72 + bob + Math.sin(runPh) * 4); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(14, -80 + bob); ctx.lineTo(36, -58 + bob); ctx.stroke();
  // head + hat
  ctx.fillStyle = '#e8b88a'; ctx.beginPath(); ctx.arc(4, -112 + bob, 17, 0, 7); ctx.fill();
  ctx.fillStyle = '#8a5a2b';
  ctx.beginPath(); ctx.ellipse(4, -126 + bob, 26, 8, 0, 0, 7); ctx.fill();
  ctx.fillRect(-12, -146 + bob, 32, 22);
  // beard + angry eye
  ctx.fillStyle = '#f0f0f0'; ctx.beginPath(); ctx.ellipse(8, -98 + bob, 12, 8, 0, 0, 7); ctx.fill();
  ctx.fillStyle = '#1a1a1a'; ctx.beginPath(); ctx.arc(12, -114 + bob, 2.5, 0, 7); ctx.fill();
  ctx.restore();
  if (gap > 0.55) {
    ctx.fillStyle = '#fff'; ctx.strokeStyle = '#c0392b'; ctx.lineWidth = 3;
    ctx.font = 'bold 26px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('GET BACK HERE!', x + 40, y - 190);
  }
}
function drawObstacle(o) {
  ctx.save(); ctx.translate(o.x, o.y);
  if (o.kind === 'fence') {
    ctx.fillStyle = '#7a5230';
    ctx.fillRect(0, 8, 10, 70); ctx.fillRect(60, 8, 10, 70);
    ctx.fillRect(0, 14, 70, 9); ctx.fillRect(0, 42, 70, 9);
    ctx.fillStyle = '#a9803e'; ctx.fillRect(0, 14, 70, 3); ctx.fillRect(0, 42, 70, 3);
  } else if (o.kind === 'hay') {
    ctx.fillStyle = '#d9a441';
    ctx.beginPath(); ctx.ellipse(55, 42, 55, 42, 0, 0, 7); ctx.fill();
    ctx.strokeStyle = '#b57f1e'; ctx.lineWidth = 4;
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath(); ctx.ellipse(55, 42, 30 + Math.abs(i) * 10, 22 + Math.abs(i) * 7, 0, 0, 7); ctx.stroke();
    }
    ctx.fillStyle = '#e2703a'; ctx.beginPath(); ctx.arc(20, 18, 7, 0, 7); ctx.fill();
  } else if (o.kind === 'oven') {
    ctx.fillStyle = '#4a4a52'; ctx.fillRect(0, 0, 96, 92);
    ctx.fillStyle = '#2e2e34'; ctx.fillRect(8, 10, 80, 40);
    ctx.fillStyle = '#ff9d2e';
    ctx.beginPath(); ctx.arc(48, 30, 12, 0, 7); ctx.fill();
    ctx.fillStyle = '#ffd23e';
    ctx.beginPath(); ctx.moveTo(48, 14); ctx.lineTo(56, 30); ctx.lineTo(48, 44); ctx.lineTo(40, 30); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#c8c8d0'; ctx.fillRect(8, 60, 80, 8); ctx.fillRect(8, 74, 80, 4);
    ctx.fillStyle = '#ff5a2e'; ctx.beginPath(); ctx.arc(20, 64, 4, 0, 7); ctx.fill(); ctx.beginPath(); ctx.arc(34, 64, 4, 0, 7); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.font = 'bold 11px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('HOT!', 48, 88);
  } else if (o.kind === 'knife') {
    const wob = Math.sin(S.t * 8 + o.bob) * 4;
    ctx.save(); ctx.translate(0, wob);
    ctx.fillStyle = '#8c8c96';
    ctx.beginPath(); ctx.moveTo(0, 34); ctx.lineTo(86, 12); ctx.lineTo(120, 22); ctx.lineTo(86, 40); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#dfe3ea';
    ctx.beginPath(); ctx.moveTo(6, 32); ctx.lineTo(84, 15); ctx.lineTo(84, 36); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#5d2c14'; ctx.fillRect(0, 26, 26, 16);
    ctx.fillStyle = '#fff'; ctx.font = 'bold 13px sans-serif'; ctx.textAlign = 'left';
    ctx.fillText('SLICE!', 96, 46);
    ctx.restore();
  }
  ctx.restore();
}
function drawPickup(p) {
  const bob = Math.sin(S.t * 4 + p.ph) * 6;
  ctx.save(); ctx.translate(p.x, p.y + bob);
  if (p.kind === 'corn') {
    ctx.fillStyle = '#7a9a3a';
    ctx.beginPath(); ctx.ellipse(-12, 0, 8, 22, 0.4, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.ellipse(12, 0, 8, 22, -0.4, 0, 7); ctx.fill();
    ctx.fillStyle = '#ffd23e';
    ctx.beginPath(); ctx.ellipse(0, 0, 13, 24, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#e0a800';
    for (let r = -1; r <= 1; r++) for (let c = -1; c <= 1; c++) { ctx.beginPath(); ctx.arc(c * 6, r * 12, 2, 0, 7); ctx.fill(); }
  } else {
    ctx.fillStyle = '#e2703a';
    ctx.beginPath(); ctx.ellipse(0, 0, 24, 20, 0, 0, 7); ctx.fill();
    ctx.strokeStyle = '#b84d16'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(0, 0, 12, 20, 0, 0, 7); ctx.stroke();
    ctx.strokeStyle = '#3f7a34'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(0, -18); ctx.quadraticCurveTo(6, -30, 14, -30); ctx.stroke();
  }
  ctx.restore();
}
function drawHUD() {
  const pad = 24;
  // top bar
  ctx.fillStyle = 'rgba(43,26,18,0.72)';
  roundRect(pad, 16, 420, 96, 14); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.textAlign = 'left';
  ctx.font = 'bold 30px sans-serif';
  ctx.fillText('SCORE ' + Math.round(S.score), pad + 18, 52);
  ctx.font = 'bold 24px sans-serif'; ctx.fillStyle = '#ffd23e';
  ctx.fillText(Math.floor(S.distM) + ' m  /  ' + GOAL_M + ' m', pad + 18, 88);
  // progress bar to the forest
  ctx.fillStyle = 'rgba(43,26,18,0.72)'; roundRect(pad, 122, 420, 20, 10); ctx.fill();
  ctx.fillStyle = '#7cc24a';
  roundRect(pad + 3, 125, Math.max(8, 414 * Math.min(1, S.distM / GOAL_M)), 14, 7); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.font = 'bold 15px sans-serif';
  ctx.fillText('🌲 FOREST GATE', pad + 430, 140);
  // hearts + speed, top right
  ctx.fillStyle = 'rgba(43,26,18,0.72)';
  roundRect(W - 300, 16, 276, 96, 14); ctx.fill();
  for (let i = 0; i < 3; i++) {
    drawHeart(W - 272 + i * 52, 52, i < S.lives ? '#e63946' : 'rgba(255,255,255,0.25)');
  }
  ctx.fillStyle = '#fff'; ctx.font = 'bold 24px sans-serif'; ctx.textAlign = 'left';
  ctx.fillText(Math.round(S.speed / 10) + ' km/h', W - 272, 96);
  // farmer proximity meter, bottom left
  ctx.fillStyle = 'rgba(43,26,18,0.72)'; roundRect(pad, H - 66, 340, 42, 12); ctx.fill();
  ctx.fillStyle = '#ffd23e'; ctx.font = 'bold 17px sans-serif'; ctx.textAlign = 'left';
  ctx.fillText('FARMER', pad + 14, H - 38);
  ctx.fillStyle = '#5a3a22'; roundRect(pad + 110, H - 56, 200, 22, 11); ctx.fill();
  ctx.fillStyle = S.farmerGap > 0.7 ? '#e63946' : '#e2703a';
  roundRect(pad + 113, H - 53, Math.max(6, 194 * S.farmerGap), 16, 8); ctx.fill();
  // controls hint
  ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.font = '16px sans-serif'; ctx.textAlign = 'right';
  ctx.fillText('SPACE / click: flap-jump   ↓ duck   P pause   M mute', W - 24, H - 24);
  // message banner
  if (S.msgT > 0) {
    ctx.fillStyle = 'rgba(43,26,18,0.8)';
    const w = ctx.measureText(S.msg).width + 44;
    roundRect(W / 2 - w / 2, 170, w, 46, 12); ctx.fill();
    ctx.fillStyle = '#ffd23e'; ctx.font = 'bold 24px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(S.msg, W / 2, 202);
  }
  if (S.nearMissT > 0) {
    ctx.fillStyle = '#ff5a2e'; ctx.font = 'bold 34px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('SO CLOSE!', W / 2, 260);
  }
}
function drawHeart(x, y, color) {
  ctx.save(); ctx.translate(x, y); ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, 12);
  ctx.bezierCurveTo(-22, -6, -12, -20, 0, -8);
  ctx.bezierCurveTo(12, -20, 22, -6, 0, 12);
  ctx.fill(); ctx.restore();
}
function roundRect(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
function drawTitle() {
  ctx.fillStyle = 'rgba(43,26,18,0.45)'; ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 92px sans-serif';
  ctx.fillText('TURKEY RUN', W / 2, 210);
  ctx.fillStyle = '#ffd23e'; ctx.font = 'bold 44px sans-serif';
  ctx.fillText('— Escape Thanksgiving —', W / 2, 268);
  drawTurkey(W / 2, 470, { run: 0.6, scale: 1.7 });
  ctx.fillStyle = '#fff'; ctx.font = '26px sans-serif';
  ctx.fillText('The farmer wants you for dinner. Run 1500 m to the forest gate!', W / 2, 560);
  ctx.fillStyle = '#ffd23e'; ctx.font = 'bold 30px sans-serif';
  ctx.fillText('Press ENTER or click to run', W / 2, 616);
  ctx.fillStyle = '#fff'; ctx.font = '21px sans-serif';
  ctx.fillText('SPACE / ↑ / click — flap-jump    ↓ — duck    P — pause    M — mute', W / 2, 664);
  ctx.fillText('Grab corn to slow the farmer · pumpkins heal · dodge ovens & knives', W / 2, 696);
  if (S.best > 0) {
    ctx.fillStyle = '#ffd23e'; ctx.font = 'bold 22px sans-serif';
    ctx.fillText('Best score: ' + S.best, W / 2, 740);
  }
  ctx.fillStyle = 'rgba(255,255,255,0.65)'; ctx.font = '16px sans-serif';
  ctx.fillText('An original game · all art drawn in code · sounds synthesised · plays offline', W / 2, 776);
}
function drawEnd(escaped) {
  ctx.fillStyle = escaped ? 'rgba(31,90,43,0.78)' : 'rgba(60,10,10,0.78)';
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  if (escaped) {
    ctx.fillStyle = '#b8f29a'; ctx.font = 'bold 84px sans-serif';
    ctx.fillText('ESCAPED!', W / 2, 220);
    ctx.fillStyle = '#fff'; ctx.font = 'bold 36px sans-serif';
    ctx.fillText('Free range at last — no Thanksgiving dinner for you!', W / 2, 280);
    drawTurkey(W / 2, 470, { run: 0.6, scale: 1.7 });
  } else {
    ctx.fillStyle = '#ffb3a7'; ctx.font = 'bold 84px sans-serif';
    ctx.fillText('CAUGHT!', W / 2, 220);
    ctx.fillStyle = '#fff'; ctx.font = 'bold 36px sans-serif';
    ctx.fillText(S.endWhy || 'Thanksgiving dinner...', W / 2, 280);
    drawTurkey(W / 2, 470, { run: 0.6, scale: 1.5 });
    ctx.fillStyle = '#ffd23e'; ctx.font = 'bold 26px sans-serif';
    ctx.fillText('The farmer is already preheating the oven.', W / 2, 560);
  }
  ctx.fillStyle = '#fff'; ctx.font = 'bold 32px sans-serif';
  ctx.fillText('Score ' + Math.round(S.score) + '   ·   Distance ' + Math.floor(S.distM) + ' m   ·   Best ' + S.best, W / 2, 620);
  ctx.fillStyle = '#ffd23e'; ctx.font = 'bold 28px sans-serif';
  ctx.fillText('Press R or click to run again', W / 2, 680);
}
function drawPause() {
  ctx.fillStyle = 'rgba(43,26,18,0.6)'; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#fff'; ctx.textAlign = 'center';
  ctx.font = 'bold 72px sans-serif'; ctx.fillText('PAUSED', W / 2, 380);
  ctx.font = '28px sans-serif';
  ctx.fillText('P to resume · R to restart · M to mute', W / 2, 440);
}

function render() {
  ctx.save();
  if (S.shake > 0) ctx.translate((rng() - 0.5) * S.shake * 14, (rng() - 0.5) * S.shake * 14);
  drawBackground();
  if (S.state === 'title') { drawFarmer(0.25); drawTitle(); }
  else {
    for (const p of S.pickups) drawPickup(p);
    for (const o of S.obstacles) drawObstacle(o);
    drawFarmer(S.farmerGap);
    const tk = S.turkey;
    if (!(S.invuln > 0 && Math.floor(S.t * 12) % 2 === 0)) drawTurkey(tk.x, tk.y, { duck: tk.ducking });
    drawHUD();
    if (S.state === 'pause') drawPause();
    else if (S.state === 'caught') drawEnd(false);
    else if (S.state === 'escaped') drawEnd(true);
  }
  if (S.flash > 0) { ctx.fillStyle = `rgba(230,57,70,${S.flash * 0.35})`; ctx.fillRect(0, 0, W, H); }
  ctx.restore();
}

// ---------- screenshot staging ----------
function stageShot(kind) {
  if (kind === 'start') { S.state = 'title'; S.distM = 0; S.score = 0; S.best = Math.max(S.best, 2450); }
  else if (kind === 'play') {
    resetRun();
    S.distM = 642; S.score = 1284; S.lives = 2; S.farmerGap = 0.45; S.speed = 640;
    S.obstacles = [
      { kind: 'fence', x: 760, w: 70, h: 78, y: GROUND - 78, passed: false, bob: 1 },
      { kind: 'oven', x: 1010, w: 96, h: 92, y: GROUND - 92, passed: false, bob: 2 },
    ];
    S.pickups = [
      { kind: 'corn', x: 620, y: GROUND - 190, taken: false, ph: 0 },
      { kind: 'pumpkin', x: 900, y: GROUND - 52, taken: false, ph: 2 },
    ];
    S.turkey.y = GROUND - 90; S.turkey.jumping = true; S.turkey.vy = -320; S.turkey.flap = 0.7;
    S.msg = '640 m — keep running!'; S.msgT = 99;
  } else if (kind === 'danger') {
    resetRun();
    S.distM = 1180; S.score = 2310; S.lives = 1; S.farmerGap = 0.88; S.speed = 830;
    S.obstacles = [
      { kind: 'knife', x: 520, w: 120, h: 46, y: GROUND - 46, passed: false, bob: 3 },
      { kind: 'hay', x: 980, w: 110, h: 84, y: GROUND - 84, passed: false, bob: 1 },
    ];
    S.pickups = [{ kind: 'corn', x: 760, y: GROUND - 170, taken: false, ph: 1 }];
    S.turkey.y = GROUND - 60; S.turkey.jumping = true; S.turkey.vy = -200; S.turkey.flap = 0.8;
    S.msg = 'The farmer is right behind you!'; S.msgT = 99; S.nearMissT = 99;
  } else if (kind === 'end') {
    resetRun();
    S.distM = 947; S.score = 1894; S.lives = 0; S.farmerGap = 1; S.state = 'caught';
    S.endWhy = 'The farmer caught you!';
    S.best = Math.max(S.best, 2450);
  }
  render();
}

// ---------- main loop ----------
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000 || 0.016);
  last = now;
  update(dt);
  render();
  requestAnimationFrame(frame);
}
resetRun();
S.state = 'title';
const shot = params.get('shot');
if (shot) {
  stageShot(shot);
  // staged shots stay frozen: stop the loop from advancing gameplay
  S.state = shot === 'play' || shot === 'danger' ? 'pause-shot' : S.state;
  if (shot === 'play' || shot === 'danger') {
    // render once more with the pause-shot state behaving like play for HUD
    render();
  }
} else {
  requestAnimationFrame(frame);
}
// expose a tiny hook for headless playtests
window.__turkey = { S, resetRun, stageShot };
