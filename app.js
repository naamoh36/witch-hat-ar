import { ACTORS, CONFIG, HAT, SCENES } from './config.js?v=261228003255';
import { loadVision, resetTracking, track, handUp } from './vision.js?v=261228003255';
import { dressed, setDressed } from './costume.js?v=261228003255';
import { measureLight, changeLight, STEPS } from './portrait.js?v=261228003255';
import { renderScene, FRAME, frameRatio, artReady, hitDino, getDino, knobOf, setDino, keepLayout, resetLayout, customised, usesMask, pickScene, isChosen, toggleActor, hatCount, setHats, freshStart, dropHat, hideActors } from './scene.js?v=261228003255';

const $ = (s) => document.querySelector(s);
const pages = ['home', 'scenes', 'play', 'result'];
const video = $('#video'), view = $('#view'), stage = $('#stage');
const src = document.createElement('canvas');
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
const cam = new URLSearchParams(location.search).get('cam');

let page = 'home', stream = null, request = 0;
let facing = cam === 'back' ? 'environment' : cam === 'front' ? 'user' : CONFIG.camera;
let charge = 0, last = 0, lastFrame = -1, scene = null, counting = 0, url = null, file = null, idle = 0;

function go(next) { if (location.hash === `#/${next}`) show(next); else location.hash = `#/${next}`; }
function show(next) {
  if (!pages.includes(next) || (next === 'result' && !file)) next = 'home';
  page = next;
  if (next === 'home') { freshStart(); hideActors(); setDressed(false); showCast(); }
  pages.forEach((id) => { $(`#${id}`).hidden = id !== next; });
  clearTimeout(idle);
  counting = 0; $('#count').textContent = '';
  if (next === 'play') { charge = 0; startCamera(); } else stopCamera();
  armIdle();
}
addEventListener('hashchange', () => show(location.hash.slice(2)));
$('#back').onclick = $('#home-link').onclick = () => go('home');
$('#start').onclick = $('#scenes-back').onclick = () => go('play');
$('#scene').onclick = $('#other').onclick = () => { if (!counting) go('scenes'); };
$('#again').onclick = () => go('play');
$('#switch').onclick = () => { if (counting) return; facing = facing === 'user' ? 'environment' : 'user'; startCamera(); };
$('#retry').onclick = startCamera;

// ข้อความสั้น ๆ แทนคำแนะนำชั่วคราว
let told = '', toldUntil = 0;
const tell = (text) => { told = text; toldUntil = performance.now() + 1600; };
function light(by) {
  const s = changeLight(by);
  if (by) tell(`ความสว่าง ${s > 0 ? '+' : ''}${s}`);
  $('#darker').disabled = s <= -STEPS; $('#brighter').disabled = s >= STEPS;
}
$('#darker').onclick = () => light(-1);
$('#brighter').onclick = () => light(1);
light(0);

function armIdle() {
  clearTimeout(idle);
  if ((page === 'result' || page === 'scenes') && CONFIG.idleResetSeconds) idle = setTimeout(() => go('home'), CONFIG.idleResetSeconds * 1000);
}
addEventListener('pointerdown', armIdle);

/* ---------- เลือกฉาก ---------- */
let chosen = SCENES[0].id, sceneReady = artReady;
$('#cards').append(...SCENES.map((s) => {
  const b = document.createElement('button'), pic = new Image(), name = document.createElement('span');
  pic.src = `./assets/${s.thumb}`; pic.alt = ''; name.textContent = s.name; b.append(pic, name);
  b.onclick = () => { choose(s.id); go('play'); };
  b.dataset.id = s.id; return b;
}));
function choose(id) {
  chosen = id; sceneReady = pickScene(id);
  sceneReady.catch(() => {});
  for (const b of $('#cards').children) b.setAttribute('aria-pressed', b.dataset.id === id);
}

/* ---------- แถบตัวละคร หมวก และชุดในหน้ากล้อง ---------- */
const actorButton = (a) => {
  const b = document.createElement('button'), pic = new Image();
  pic.src = `./assets/${a.img}`; pic.alt = a.name; b.append(pic);
  b.dataset.id = a.id;
  b.onclick = () => { if (counting) return; toggleActor(a.id); tell(isChosen(a.id) ? `${a.name} มาแล้ว` : `${a.name} ออกไปแล้ว`); picked = null; showCast(); showReset(); };
  return b;
};
$('#mini').append(...ACTORS.map(actorButton));
function showCast() {
  for (const b of document.querySelectorAll('#mini button')) b.setAttribute('aria-pressed', isChosen(b.dataset.id));
  $('#gown').setAttribute('aria-pressed', dressed());
  const n = hatCount();
  $('#hats').textContent = `หมวก ${n}`; $('#hat-less').disabled = !n; $('#hat-more').disabled = n >= HAT.max;
}
const hatsBy = (d) => { if (counting) return; setHats(hatCount() + d); picked = null; showCast(); showReset(); };
$('#gown').onclick = () => { if (counting) return; setDressed(!dressed()); showCast(); tell(dressed() ? 'ใส่ชุดแม่มดแล้ว' : 'ถอดชุดแล้ว'); };
$('#hat-less').onclick = () => hatsBy(-1);
$('#hat-more').onclick = () => hatsBy(1);

/* ---------- กล้อง ---------- */
function notify(text, retry = false) {
  $('#notice').hidden = !text; $('#notice p').textContent = text || ''; $('#retry').hidden = !retry;
}
function stopCamera() {
  request++; stream?.getTracks().forEach((t) => t.stop());
  stream = null; video.srcObject = null; scene = null; lastFrame = -1;
}
async function startCamera() {
  stopCamera(); resetTracking(); fit();
  const mine = request;
  $('#shoot').disabled = true;
  view.getContext('2d').clearRect(0, 0, view.width, view.height);
  if (!navigator.mediaDevices?.getUserMedia) return notify('เปิดกล้องไม่ได้ ลองเปิดลิงก์นี้ใน Safari หรือ Chrome');
  notify('กำลังเปิดกล้อง กดอนุญาตเมื่อเครื่องถาม');
  loadVision().catch((e) => console.warn(e)); // โหลดไม่ได้ก็ยังถ่ายด้วยปุ่มได้
  try {
    const s = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: facing }, width: { ideal: 1920 }, height: { ideal: 1440 }, aspectRatio: { ideal: 4 / 3 } } });
    if (mine !== request) return s.getTracks().forEach((t) => t.stop());
    stream = s; video.srcObject = s;
    await video.play();
    if (mine !== request) return;
    notify('กำลังเปิดฉาก');
    try { await sceneReady; } catch { if (mine === request) { stopCamera(); choose(chosen); notify('โหลดฉากไม่ได้ ตรวจอินเทอร์เน็ตแล้วลองอีกครั้ง', true); } return; }
    if (mine !== request) return;
    notify(''); $('#shoot').disabled = false;
  } catch (e) {
    if (mine !== request) return;
    notify(e.name === 'NotAllowedError' ? 'ยังไม่ได้รับอนุญาตให้ใช้กล้อง เปิดสิทธิ์กล้องให้เว็บนี้ในการตั้งค่า แล้วลองอีกครั้ง'
      : e.name === 'NotReadableError' ? 'แอปอื่นกำลังใช้กล้องอยู่ ปิดแอปนั้นแล้วลองอีกครั้ง'
      : 'เปิดกล้องไม่ได้ ตรวจกล้องแล้วลองอีกครั้ง', true);
  }
}

/* ---------- ขนาดภาพ: เริ่มตามแนวของจอ แล้วเลือกแนวตั้งหรือแนวนอนเองได้ ---------- */
const sideways = matchMedia('(orientation:landscape)');
let wide = sideways.matches;
function shape(next) {
  if (counting) return;
  if (next !== wide) { wide = next; charge = 0; }
  $('#tall').setAttribute('aria-pressed', !wide); $('#wide').setAttribute('aria-pressed', wide);
  fit();
}
$('#tall').onclick = () => shape(false);
$('#wide').onclick = () => shape(true);
sideways.addEventListener('change', () => shape(sideways.matches)); // หมุนเครื่อง: เปลี่ยนตามเครื่อง
function fit() {
  const box = $('#space'), w = box.clientWidth, h = box.clientHeight;
  if (!w || !h) return;
  const ratio = frameRatio(wide, video.videoWidth ? video.videoWidth / video.videoHeight : 3 / 4);
  const width = Math.min(w, h * ratio);
  stage.style.width = `${width}px`; stage.style.height = `${width / ratio}px`;
  const long = Math.min(1280, Math.max(width, width / ratio) * Math.min(2, devicePixelRatio));
  view.width = Math.round(ratio > 1 ? long : long * ratio); view.height = Math.round(view.width / ratio);
  touches.clear(); held = picked = null; showReset();
}

/* ---------- ลากตัวละคร: นิ้วเดียวย้าย สองนิ้วย่อขยายและหมุน แตะสลับหน้าหลังคน หรือลากปุ่มหมุนเหนือหัว ---------- */
const touches = new Map();
let held = null, picked = null, pickedUntil = 0, grip = null, dragged = false, movedOnce = false;
const spot = (e) => { const r = view.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height, px: e.clientX, py: e.clientY }; };
const spread = ([a, b]) => Math.max(20, Math.hypot(a.px - b.px, a.py - b.py));
const center = ([a, b]) => b ? { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } : a;
const tilt = ([a, b]) => Math.atan2(b.py - a.py, b.px - a.px);
const turned = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
const unit = () => view.width / (view.clientWidth || view.width); // พิกเซลของภาพต่อ 1 พิกเซลบนจอ
const knob = () => knobOf(held || picked, view.width, view.height, unit());
const aim = (p) => { const k = knob(); return Math.atan2(p.y * view.height - k.cy, p.x * view.width - k.cx); };
const onKnob = (p) => { const k = knob(); return Math.hypot(p.x * view.width - k.x, p.y * view.height - k.y) < 24 * unit(); };
function hold(spin = false) {
  const pts = [...touches.values()], c = getDino(held, view.width, view.height), m = center(pts);
  grip = { x: c.x - m.x, foot: c.foot - m.y, h: c.h, r: c.r || 0, gap: pts[1] && spread(pts), angle: spin ? aim(pts[0]) : pts[1] && tilt(pts), spin, from: pts[0] };
}
const showReset = () => { $('#reset').hidden = !customised(view.width, view.height); };
view.onpointerdown = (e) => {
  if (!stream || counting || touches.size > 1) return;
  const p = spot(e);
  let spin = false;
  if (!held) {
    spin = Boolean(picked) && onKnob(p); // ปุ่มหมุนมาก่อนตัวละครที่อยู่ใต้ปุ่ม
    held = spin ? picked : hitDino(p.x, p.y, view.width, view.height) || null;
    picked = held;
    if (!held) return;
    dragged = false;
  } else dragged = true;
  e.preventDefault();
  touches.set(e.pointerId, p); view.setPointerCapture(e.pointerId); hold(spin);
};
view.onpointermove = (e) => {
  if (!touches.has(e.pointerId)) { if (e.pointerType === 'mouse') { const p = spot(e); view.style.cursor = picked && onKnob(p) || hitDino(p.x, p.y, view.width, view.height) ? 'grab' : ''; } return; }
  touches.set(e.pointerId, spot(e));
  const pts = [...touches.values()], p = pts[0];
  if (!dragged && Math.hypot(p.px - grip.from.px, p.py - grip.from.py) < 8) return; // นิ้วสั่นเล็กน้อยยังนับเป็นแตะ
  dragged = movedOnce = true;
  if (grip.spin) setDino(held, view.width, view.height, { r: grip.r + turned(aim(p), grip.angle) });
  else {
    const m = center(pts), change = { x: m.x + grip.x, foot: m.y + grip.foot };
    if (pts[1]) {
      change.h = grip.h * spread(pts) / grip.gap;
      // บิดเกินประมาณ 9 องศาจึงเริ่มหมุน ย่อขยายเฉย ๆ ตัวละครจะไม่เอียง
      if (!grip.twist && Math.abs(turned(tilt(pts), grip.angle)) > .16) { grip.twist = true; grip.angle = tilt(pts); }
      if (grip.twist) change.r = grip.r + turned(tilt(pts), grip.angle);
    }
    setDino(held, view.width, view.height, change);
  }
  showReset();
};
function release(e) {
  if (!touches.delete(e.pointerId)) return;
  if (touches.size) return hold();
  if (!dragged && grip.spin) tell('ลากปุ่มนี้เพื่อหมุน');
  else if (!dragged && e.type === 'pointerup') {
    const now = getDino(held, view.width, view.height), front = !now.front;
    if (now.hat) { setDino(held, view.width, view.height, { flip: !now.flip }); tell('กลับด้านหมวกแล้ว'); }
    else { setDino(held, view.width, view.height, { front }); tell(front ? 'ย้ายมาอยู่หน้าคน' : 'ย้ายไปอยู่หลังคน'); }
  }
  if (dropHat(held, view.width, view.height)) tell('ถอดหมวกแล้ว');
  held = null; pickedUntil = performance.now() + 10000; keepLayout(); showReset();
}
view.onpointerup = view.onpointercancel = release;
$('#reset').onclick = () => { resetLayout(view.width, view.height); showReset(); tell('กลับไปตำแหน่งเดิมแล้ว'); };

new ResizeObserver(fit).observe($('#space'));
video.addEventListener('resize', fit); // รู้ขนาดภาพกล้องแล้ว หรือหมุนเครื่อง: กรอบปรับตามภาพ

function grab() {
  // ใช้ภาพกล้องเต็มเฟรมเสมอ การจัดลงกรอบอยู่ที่ windowOf ใน scene.js
  const vw = video.videoWidth, vh = video.videoHeight, k = Math.min(1, 1920 / Math.max(vw, vh)), W = Math.round(vw * k), H = Math.round(vh * k);
  if (src.width !== W || src.height !== H) { src.width = W; src.height = H; resetTracking(); }
  const c = src.getContext('2d');
  c.setTransform(...(facing === 'user' ? [-1, 0, 0, 1, W, 0] : [1, 0, 0, 1, 0, 0]));
  c.drawImage(video, 0, 0, W, H);
}

/* ---------- วงรอบหลัก ---------- */
const homeView = $('#home-view');
function drawHome(now) {
  const d = Math.min(2, devicePixelRatio), w = Math.round(homeView.clientWidth * d), h = Math.round(homeView.clientHeight * d);
  if (!w || !h) return;
  if (homeView.width !== w || homeView.height !== h) { homeView.width = w; homeView.height = h; }
  renderScene(homeView.getContext('2d'), w, h, { t: calm ? 1 : now / 1000, home: true });
}

let looked = 0, lookCost = 0;
function look() {
  let seen = { people: [], mask: null };
  try { seen = track(src, usesMask(view.width, view.height)); } catch (e) { console.error(e); }
  measureLight(src, seen.people);
  return { src, people: seen.people, mask: seen.people.length ? seen.mask : null };
}

let artOk = false;
artReady.then(() => { artOk = true; }, () => { $('#cue').textContent = 'โหลดฉากไม่ได้ ตรวจอินเทอร์เน็ตแล้วเปิดหน้านี้ใหม่'; });
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(.1, (now - last) / 1000); last = now;
  if (!artOk) return;
  if (page === 'home') return drawHome(now);
  if (page !== 'play' || !stream || video.readyState < 2 || !video.videoWidth) return;
  if (video.currentTime !== lastFrame) {
    lastFrame = video.currentTime;
    grab();
    // เครื่องช้า: หาคนเป็นระยะ ภาพสดจึงยังลื่น
    if (!scene || now - looked > lookCost * (usesMask(view.width, view.height) ? 0 : 2)) {
      const from = performance.now();
      scene = look();
      lookCost = performance.now() - from; if (lookCost < 25) lookCost = 0;
      looked = now;
    }
  }
  if (!scene) return;
  if (!held && now > pickedUntil || counting) picked = null;
  const hit = !held && scene.people.some(handUp);
  if (!counting) charge = Math.max(0, Math.min(1, charge + (hit ? dt / 1.1 : -dt / .6)));
  renderScene(view.getContext('2d'), view.width, view.height, { ...scene, joy: charge, t: now / 1000, stamp: lastFrame, held, picked, unit: unit() });
  $('#meter').style.transform = `scaleX(${charge})`;
  const cue = held ? grip.spin ? 'หมุนได้รอบตัว' : 'ลากไปวาง หรือใช้สองนิ้วย่อขยายและหมุน' : now < toldUntil ? told
    : counting ? 'มองกล้องแล้วยิ้ม' : hit ? 'ค้างมือไว้' : !movedOnce && now % 8000 > 4000 ? getDino('hat0', view.width, view.height)?.worn ? 'ลากหรือใช้สองนิ้วปรับหมวกได้' : 'ขยับหัวเข้าไปใส่หมวกได้เลย' : CONFIG.autoShoot && scene.people.some((m) => !m.guessed) ? 'ยกมือค้างไว้เพื่อถ่ายรูป' : 'กดปุ่มเพื่อถ่ายรูป';
  if ($('#cue').textContent !== cue) $('#cue').textContent = cue;
  if (CONFIG.autoShoot && charge >= 1 && !counting) countdown();
}

/* ---------- ถ่ายภาพ ---------- */
$('#shoot').onclick = () => { if (!counting) countdown(); };
async function countdown() {
  const token = counting = performance.now();
  $('#shoot').disabled = true;
  const from = charge;
  // นับตามเวลาจริง เครื่องที่ช้าจึงยังนับสามวินาทีเท่าเดิม
  for (let gone = 0; gone < CONFIG.countdown; gone = (performance.now() - token) / 1000) {
    $('#count').textContent = Math.ceil(CONFIG.countdown - gone);
    charge = Math.max(charge, Math.min(1, from + (1 - from) * gone));
    await new Promise((r) => setTimeout(r, 50));
    if (counting !== token || page !== 'play') return;
  }
  $('#count').textContent = '';
  if (!scene) { counting = 0; $('#shoot').disabled = false; return; }
  $('#flash').classList.remove('on'); void $('#flash').offsetWidth; $('#flash').classList.add('on');
  try {
    const blob = await makeCard();
    if (counting !== token) return;
    if (url) URL.revokeObjectURL(url);
    file = new File([blob], `witchhat-${Date.now()}.jpg`, { type: 'image/jpeg' });
    url = URL.createObjectURL(file);
    $('#photo').src = url; $('#save').href = url; $('#save').download = file.name;
    $('#share').hidden = !navigator.canShare?.({ files: [file] });
    go('result');
  } catch (e) {
    console.error(e); counting = 0; charge = 0; $('#shoot').disabled = false;
    $('#cue').textContent = 'บันทึกภาพไม่สำเร็จ ลองถ่ายอีกครั้ง';
  }
}
$('#share').onclick = async () => {
  try { await navigator.share({ files: [file], title: CONFIG.brand }); }
  catch (e) { if (e.name !== 'AbortError') $('#tip').textContent = 'แชร์ไม่ได้ในเบราว์เซอร์นี้ ลองบันทึกภาพแทน'; }
};

async function makeCard() {
  const wide = view.width > view.height, W = FRAME[wide ? 'landscape' : 'portrait'].width, H = Math.round(W * view.height / view.width);
  // รูปที่บันทึกตรงกับภาพก่อนถ่ายทุกด้าน กล้องหน้าจึงเป็นแบบกระจกเหมือนกัน
  const s = look(); // หาคนใหม่จากเฟรมที่บันทึกจริง ขอบตัวคนจึงตรงกัน
  const card = document.createElement('canvas'); card.width = W; card.height = H;
  renderScene(card.getContext('2d'), W, H, { ...s, joy: .35, t: performance.now() / 1000 });
  return new Promise((ok, no) => card.toBlob((b) => b ? ok(b) : no(new Error('toBlob')), 'image/jpeg', .92));
}

shape(wide);
show('home');
if (location.hash && location.hash !== '#/home') location.replace('#/home');
loadVision().catch(() => {});
requestAnimationFrame(frame);
// เก็บไฟล์ใหญ่ไว้ในเครื่อง เปิดครั้งต่อไปไม่ต้องโหลดใหม่
navigator.serviceWorker?.register('./sw.js').catch(() => {});
