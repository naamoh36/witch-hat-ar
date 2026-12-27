import { ACTORS, CAST, ENTER, HAT, HAT_SPOTS, SCENES } from './config.js?v=261228014307';
import { hatPic, isWorn, adjusted, takeOff, wornBox, adjustWorn, pulledOff, followHeads, matchLight, drawWorn } from './hat.js?v=261228014307';
import { paintPortrait } from './portrait.js?v=261228014307';

const load = (src) => { const i = new Image(); i.src = src; return i; };
const logo = load('./assets/logo.webp');
const dino = Object.fromEntries(ACTORS.map((a) => [a.id, load(`./assets/${a.img}`)]));
const isHat = (id) => Boolean(id?.startsWith('hat'));
const picOf = (id) => isHat(id) ? hatPic : dino[id];

/* ---------- ใครอยู่ในภาพบ้าง ---------- */
let chosen = new Set(), hats = 0;
export const isChosen = (id) => chosen.has(id);
export function toggleActor(id) { if (chosen.delete(id)) leave(id); else { chosen.add(id); if (opened) enter(id); } }

/* ---------- วิ่งเข้าออก ---------- */
const moves = {}; // id -> { from: เวลาเริ่ม, into: วิ่งเข้าหรือออก }
let opened = false, waiting = 0;
const enter = (id, delay = 0) => { moves[id] = { from: performance.now() + delay * 1000, into: true }; };
const leave = (id) => { if (opened) moves[id] = { from: performance.now(), into: false }; };
// เริ่มรอบใหม่: ทุกตัวรออยู่นอกภาพจนกว่ากล้องจะเจอคน
export function hideActors() { opened = false; waiting = 0; for (const k of Object.keys(moves)) delete moves[k]; }
function callActors(found) {
  if (opened) return;
  const now = performance.now(); waiting ||= now;
  if (!found && now - waiting < ENTER.wait * 1000) return;
  opened = true; [...chosen].forEach((id, i) => enter(id, i * ENTER.gap));
}
// 0 = อยู่นอกภาพ, 1 = ถึงที่แล้ว
function arrived(id) {
  const m = moves[id]; if (!m) return opened && chosen.has(id) ? 1 : 0;
  const t = clamp((performance.now() - m.from) / 1000 / (ENTER.run * (m.into ? 1 : .7)), 0, 1);
  if (t === 1 && !m.into) delete moves[id];
  return m.into ? t : 1 - t;
}
export const hatCount = () => hats;
export function setHats(n) {
  hats = Math.max(0, Math.min(HAT.max, n));
  for (let n = hats; n < HAT.max; n++) takeOff(`hat${n}`);
  // หมวกที่ถูกเอาออก เพิ่มใหม่แล้วกลับมาลอยที่จุดตั้งต้น
  for (const mode of Object.values(layout)) for (const id of Object.keys(mode)) if (isHat(id) && +id.slice(3) >= hats) delete mode[id];
}
// แขกคนใหม่: ตัวละครและหมวกเริ่มจากค่าตั้งต้น
export function freshStart() { setHats(0); setHats(HAT.start); chosen = new Set(ACTORS.filter((a) => a.start).map((a) => a.id)); }
const basesOf = (mode) => [...CAST[mode].filter((c) => chosen.has(c.id) || moves[c.id]), ...HAT_SPOTS[mode].slice(0, hats).map((c, n) => ({ ...c, id: `hat${n}`, front: true, hat: true }))];

// ฉากโหลดเมื่อเลือก ฉากใหม่ยังไม่มาก็ใช้ฉากเดิมไปก่อน
const backs = {};
let back = null, wanted = null;
export async function pickScene(id) {
  const s = SCENES.find((c) => c.id === id) || SCENES[0];
  wanted = s.id;
  const b = backs[s.id] ||= { ...s, pic: load(`./assets/${s.img}`) };
  try { await b.pic.decode(); } catch (e) { delete backs[s.id]; throw e; }
  b.clean ||= withoutLogo(b);
  if (wanted === s.id) back = b;
}
export const artReady = Promise.all([pickScene(SCENES[0].id), logo.decode(), ...[...Object.values(dino), hatPic].map((i) => i.decode())]);

const cam = document.createElement('canvas'), cut = document.createElement('canvas');
const rnd = (n) => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };

// ลบโลโก้ที่ฝังอยู่ในภาพฉาก โดยยืมผนังถ้ำข้าง ๆ มาปิด กรอบรูปจะใช้โลโก้แยกแทน
function withoutLogo({ pic, logo: box }) {
  if (!box) return pic;
  const c = document.createElement('canvas'), p = document.createElement('canvas');
  c.width = pic.width; c.height = pic.height;
  const [x, y, w, h] = box.map((v, i) => Math.round(v * (i % 2 ? pic.height : pic.width)));
  p.width = w; p.height = h;
  const q = p.getContext('2d'); q.drawImage(pic, x - w, y, w, h, 0, 0, w, h);
  q.globalCompositeOperation = 'destination-in'; // ขอบจางสามด้าน (ด้านบนชิดขอบภาพ)
  for (const [x1, y1, stops] of [[w, 0, [[0, 0], [.1, 1], [.9, 1], [1, 0]]], [0, h, [[0, 1], [.78, 1], [1, 0]]]]) {
    const g = q.createLinearGradient(0, 0, x1, y1);
    stops.forEach(([at, a]) => g.addColorStop(at, `rgba(0,0,0,${a})`));
    q.fillStyle = g; q.fillRect(0, 0, w, h);
  }
  const o = c.getContext('2d'); o.drawImage(pic, 0, 0); o.drawImage(p, x, y);
  return c;
}
function drawBack(ctx, W, H, clean) {
  // ครอปโดยยึดกึ่งกลางโลโก้ โลโก้จึงอยู่ครบทุกขนาดจอ
  const p = clean ? back.clean : back.pic, w = Math.min(p.width, p.height * W / H), h = w * H / W;
  ctx.drawImage(p, Math.max(0, Math.min(p.width - w, back.center * p.width - w / 2)), 0, w, h, 0, 0, W, H);
}
function shadow(ctx, x, y, w, a = .6) {
  ctx.save(); ctx.translate(x, y); ctx.scale(1, .17);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, w);
  g.addColorStop(0, `rgba(6,2,26,${a})`); g.addColorStop(.6, `rgba(6,2,26,${a * .6})`); g.addColorStop(1, 'rgba(6,2,26,0)');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, w, 0, 7); ctx.fill(); ctx.restore();
}

/* ---------- จัดวางตัวละครเอง: เก็บแยกแนวตั้งและแนวนอน ---------- */
const FIELDS = ['x', 'foot', 'h'], STORE = 'witchhat-layout1'; // ชื่อไม่ซ้ำกับเว็บ Buga Buga ที่อาจอยู่โดเมนเดียวกัน
let layout = {};
try {
  const saved = JSON.parse(localStorage.getItem(STORE)) || {};
  for (const mode of ['portrait', 'landscape']) for (const { id } of CAST[mode]) {
    const c = saved[mode]?.[id];
    if (c && FIELDS.every((k) => Number.isFinite(c[k]))) (layout[mode] ||= {})[id] = c;
  }
} catch { /* โหมดส่วนตัว หรือข้อมูลเสีย: ใช้ตำแหน่งเดิม */ }
const modeOf = (W, H) => W > H ? 'landscape' : 'portrait';
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
// มุมหมุนเป็นเรเดียน อยู่ในช่วง -π ถึง π และดูดเข้าท่าตรงเมื่อเอียงไม่ถึง 4 องศา
const upright = (r) => { const a = Math.atan2(Math.sin(r), Math.cos(r)); return Math.abs(a) < .07 ? 0 : a; };
export const usesMask = (W, H) => hats > 0 || castFor(W, H).some((c) => !c.front); // หมวกหรือตัวละครอยู่หลังคน จึงต้องตัดตัวคน
export const customised = (W, H) => adjusted() || basesOf(modeOf(W, H)).some((c) => layout[modeOf(W, H)]?.[c.id]);
// เรียงตามระดับเท้า ตัวที่ยืนต่ำกว่าอยู่หน้ากว่า
const castFor = (W, H, home) => (home ? W > H ? CAST.homeWide : CAST.home : basesOf(modeOf(W, H)))
  .map((c, i) => ({ ...c, ...(home ? null : layout[modeOf(W, H)]?.[c.id]), ...(home ? null : wornSpot(c.id, W, H)), i })).sort((a, b) => Boolean(a.hat) - Boolean(b.hat) || a.foot - b.foot); // หมวกอยู่บนสุดเสมอ
export const getDino = (id, W, H) => castFor(W, H).find((c) => c.id === id);
// ภาพกล้องอยู่ตรงไหนของกรอบ: ใช้แปลงตำแหน่งหัวเป็นตำแหน่งในภาพ
let camera = null; // ขนาดภาพกล้องล่าสุด
function viewOf(W, H) {
  const f = windowOf(W, H, camera.width / camera.height), k = f.w / camera.width;
  return { k, x: f.x, y: f.y - (camera.height * k - f.h) / 2 };
}
const shrink = (W, H) => W > H ? 1 : Math.min(1, W / H / .66);
function wornSpot(id, W, H) {
  if (!camera || !isWorn(id)) return null;
  const b = wornBox(id, viewOf(W, H));
  return { x: b.x / W, foot: (b.y + b.h / 2) / H, h: b.h / H / shrink(W, H), r: b.r, worn: true };
}
// ปล่อยนิ้ว: ลากห่างจากหัวพอ หมวกจะหลุดออกมาลอยตรงนั้น
export function dropHat(id, W, H) {
  if (!isWorn(id) || !pulledOff(id)) return false;
  const now = getDino(id, W, H); takeOff(id); setDino(id, W, H, { ...now, r: 0, h: basesOf(modeOf(W, H)).find((c) => c.id === id).h }); return true;
}
export function setDino(id, W, H, change) {
  if (isWorn(id) && ['x', 'foot', 'h', 'r'].some((k) => k in change)) {
    const n = { ...getDino(id, W, H), ...change }, h = n.h * H * shrink(W, H);
    return adjustWorn(id, { x: n.x * W, y: n.foot * H - h / 2, h, r: n.r }, viewOf(W, H));
  }
  const mode = modeOf(W, H), base = basesOf(mode).find((c) => c.id === id), hat = isHat(id), now = { ...getDino(id, W, H), ...change };
  (layout[mode] ||= {})[id] = { x: clamp(now.x, .02, .98), foot: clamp(now.foot, .2, 1.12), h: clamp(now.h, base.h * (hat ? HAT.small : .45), base.h * (hat ? HAT.big : 1.9)), r: upright(now.r || 0), front: hat || Boolean(now.front), flip: Boolean(now.flip) };
}
export function keepLayout() { try { localStorage.setItem(STORE, JSON.stringify(layout, (k, v) => isHat(k) ? undefined : v)); } catch { /* โหมดส่วนตัว */ } }
export function resetLayout(W, H) { takeOff(); delete layout[modeOf(W, H)]; keepLayout(); }
function sizeOf(c, W, H, home) {
  // จอแคบ: ย่อตัวละครตามความกว้าง ไม่ให้ล้นขอบ
  const img = picOf(c.id), h = c.h * H * (home ? 1 : shrink(W, H));
  return { h, w: h * img.width / img.height };
}
// จุดหมุนอยู่กลางตัว
const middle = (c, W, H) => { const { w, h } = sizeOf(c, W, H); return { w, h, x: c.x * W, y: c.foot * H - h / 2 }; };
// ปุ่มหมุนอยู่เหนือหัวและหมุนตามตัวละคร (u = พิกเซลของภาพต่อ 1 พิกเซลบนจอ) ไม่ให้หลุดขอบภาพ
export function knobOf(id, W, H, u) {
  const c = getDino(id, W, H), m = middle(c, W, H), far = m.h / 2 + 26 * u, r = c.r || 0, edge = 20 * u;
  return { x: clamp(m.x + Math.sin(r) * far, edge, W - edge), y: clamp(m.y - Math.cos(r) * far, edge, H - edge), cx: m.x, cy: m.y };
}
function drawKnob(ctx, W, H, id, u) {
  const k = knobOf(id, W, H, u);
  ctx.save(); ctx.translate(k.x, k.y); ctx.scale(u, u);
  ctx.shadowColor = 'rgba(4,1,20,.6)'; ctx.shadowBlur = 6 * u;
  ctx.fillStyle = '#F6C04A'; ctx.beginPath(); ctx.arc(0, 0, 17, 0, 7); ctx.fill(); ctx.shadowColor = 'transparent';
  ctx.strokeStyle = ctx.fillStyle = '#3B220A'; ctx.lineWidth = 2.8; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(0, 0, 8, -.6, 4.3); ctx.stroke();
  ctx.translate(8 * Math.cos(-.6), 8 * Math.sin(-.6)); ctx.rotate(-.6);
  ctx.beginPath(); ctx.moveTo(-5.5, 1); ctx.lineTo(5.5, 1); ctx.lineTo(0, -6.5); ctx.fill();
  ctx.restore();
}
// หาตัวละครตรงจุดที่แตะ (x, y เป็นสัดส่วนของภาพ) ตัวที่อยู่หน้าสุดก่อน
export function hitDino(x, y, W, H) {
  const order = castFor(W, H).filter((c) => c.hat || chosen.has(c.id) && arrived(c.id) === 1), top = [...order.filter((c) => !c.front), ...order.filter((c) => c.front)].reverse();
  return top.find((c) => {
    const m = middle(c, W, H), dx = x * W - m.x, dy = y * H - m.y, s = Math.sin(c.r || 0), k = Math.cos(c.r || 0);
    return Math.abs(dx * k + dy * s) < Math.max(m.w * .46, 22) && Math.abs(dy * k - dx * s) < m.h * .53; // หมุนจุดแตะกลับมาเทียบกับท่าตรง
  })?.id;
}

function drawDino(ctx, W, H, c, t, joy, home, held) {
  const img = picOf(c.id), i = c.i, { w, h } = sizeOf(c, W, H, home), x = c.x * W, y = c.foot * H;
  if (c.hat) return drawHat(ctx, W, H, c, t, w, h, held === c.id);
  const p = home ? 1 : arrived(c.id), far = c.x < .5 ? -1 : 1; // วิ่งเข้าจากขอบที่ใกล้กว่า
  if (!p) return;
  const run = p < 1, glide = 1 - (1 - p) ** 2.2, away = run ? (1 - glide) * far * ((far < 0 ? c.x : 1 - c.x) * W + w) : 0;
  if (run) { ctx.save(); ctx.translate(away, 0); }
  const step = run ? p * ENTER.run * 15 + i : 0;
  const r = (c.r || 0) + (run ? -far * .13 * (1 - p) + Math.sin(step) * .07 : 0), hop = run ? Math.abs(Math.sin(step)) * h * .13 : Math.abs(Math.sin(t * 5.5 + i * .8)) * h * .09 * joy;
  // เงาบนพื้นมีเฉพาะตอนยืน ยิ่งเอียงยิ่งจาง
  const stand = Math.max(0, Math.cos(r)) ** 3;
  if (stand > .02) shadow(ctx, x, y - h * .025, w * (.56 - hop / h), .7 * stand);
  ctx.save(); ctx.translate(x, y - h / 2 - hop); ctx.rotate(r); ctx.translate(-x, h / 2 - y);
  if (held === c.id) {
    ctx.save(); ctx.strokeStyle = '#F6C04A'; ctx.lineWidth = Math.min(W, H) * .008;
    ctx.beginPath(); ctx.ellipse(x, y - h * .025, w * .58, w * .13, 0, 0, 7); ctx.stroke(); ctx.restore();
  }
  ctx.translate(x, y);
  ctx.rotate(Math.sin(t * (c.id === 'blue' ? 2.6 : 1.5) + i * 1.7) * (.012 + .03 * joy));
  const breathe = Math.sin(t * 2 + i) * .008;
  ctx.scale(1 - breathe, 1 + breathe);
  ctx.drawImage(img, -w / 2, -h, w, h); ctx.restore();
  if (run) ctx.restore();
}
function outline(ctx, W, H, b) {
  ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(b.r);
  ctx.strokeStyle = '#F6C04A'; ctx.lineWidth = Math.min(W, H) * .005; ctx.setLineDash([ctx.lineWidth * 3, ctx.lineWidth * 2.5]);
  ctx.beginPath(); ctx.roundRect(-b.w / 2, -b.h / 2, b.w, b.h, b.h * .08); ctx.stroke(); ctx.restore();
}
// หมวกลอยขึ้นลงเบา ๆ และหยุดนิ่งตอนกำลังจับ จะได้วางตรงหัวพอดี
function drawHat(ctx, W, H, c, t, w, h, busy) {
  const bob = busy ? 0 : Math.sin(t * 1.8 + c.i) * h * .012;
  ctx.save(); ctx.translate(c.x * W, c.foot * H - h / 2 + bob); ctx.rotate(c.r || 0);
  if (busy) {
    outline(ctx, W, H, { x: 0, y: 0, r: 0, w, h });
  }
  if (c.flip) ctx.scale(-1, 1);
  ctx.shadowColor = 'rgba(20,8,30,.45)'; ctx.shadowBlur = h * .05; ctx.shadowOffsetY = h * .02;
  ctx.drawImage(hatPic, -w / 2, -h / 2, w, h); ctx.restore();
}
function sparkles(ctx, W, H, t, joy) {
  const u = Math.min(W, H);
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 34 + joy * 40; i++) {
    const life = (rnd(i) + t * (.03 + rnd(i + 7) * .05)) % 1;
    const x = (rnd(i + 20) + Math.sin(t * .6 + i) * .02) * W, y = (1.02 - life * .95) * H;
    const r = u * (.002 + rnd(i + 40) * .005) * (1 + joy * .9);
    ctx.globalAlpha = Math.sin(life * Math.PI) * (.45 + .4 * Math.sin(t * 3 + i * 2));
    if (ctx.globalAlpha <= 0) continue;
    ctx.fillStyle = i % 3 ? '#7FD8FF' : '#FFD66B';
    ctx.beginPath();
    if (i % 4) ctx.arc(x, y, r, 0, 7);
    else for (let j = 0; j < 8; j++) { const a = j * Math.PI / 4, s = j % 2 ? r * .7 : r * 3; ctx.lineTo(x + Math.cos(a) * s, y + Math.sin(a) * s); }
    ctx.fill();
  }
  ctx.restore();
}

/* ---------- กรอบรูป: ฉากอยู่ชั้นหลัง ภาพกล้องจริงซ้อนด้านหน้า ---------- */
// ระยะเป็นพิกเซลของรูปที่บันทึก (กว้าง width) ขอบซ้าย ขวา ล่าง เท่ากัน / top = ช่องฉากด้านบน, logo = ความสูงโลโก้ (ต้องน้อยกว่า top โลโก้จึงไม่ล้ำกรอบ)
export const FRAME = {
  portrait: { width: 1500, edge: 60, top: 352, logo: 290 },
  landscape: { width: 2000, edge: 60, top: 220, logo: 170 },
};
// ภาพกล้องไม่ถูกตัดซ้ายขวาเลย คนริมภาพจึงไม่หลุด ตัดได้เฉพาะบนล่างเมื่อภาพสูงเกินกรอบ
const shownRatio = (wide, camera) => wide ? Math.max(camera, 4 / 3) : Math.max(camera, .68);
// ความสูงของรูปปรับตามภาพกล้อง ขอบจึงเท่าเดิมทุกเครื่อง
export function frameRatio(wide, camera) {
  const f = wide ? FRAME.landscape : FRAME.portrait;
  return Math.min(wide ? 2 : .75, f.width / (f.top + (f.width - f.edge * 2) / shownRatio(wide, camera) + f.edge));
}
export function windowOf(W, H, camera) {
  const f = FRAME[modeOf(W, H)], u = W / f.width, w = W - f.edge * 2 * u, h = w / shownRatio(W > H, camera);
  return { x: f.edge * u, y: H - f.edge * u - h, w, h }; // ชิดล่างเสมอ ที่เหลือเป็นของโลโก้
}
// โลโก้อยู่กึ่งกลางช่องฉากเหนือกรอบรูป (band = ความสูงช่อง) ใช้กับทุกฉาก
function drawLogo(ctx, W, H, band) {
  const f = FRAME[modeOf(W, H)], h = Math.min(f.logo * W / f.width, band * .86), w = h * logo.width / logo.height;
  ctx.drawImage(logo, (W - w) / 2, (band - h) / 2, w, h);
}
// หน้าแรก: ฉากที่ไม่มีโลโก้ในรูปใช้โลโก้แยก
function homeLogo(ctx, W, H) {
  const w = Math.min(W * .74, H * .36 * logo.width / logo.height), h = w * logo.height / logo.width;
  ctx.drawImage(logo, (W - w) / 2, H * .035, w, h);
}

let drawn = null;
// ภาพสดทำที่ความละเอียดพอดีจอ และทำใหม่เฉพาะเมื่อกล้องส่งเฟรมใหม่ / ภาพที่บันทึกทำเต็มความละเอียด
let pace = 0, seenAt = 0;
function develop(src, mask, scale, stamp) {
  if (stamp !== undefined && stamp === drawn) return;
  const now = performance.now(); if (stamp !== undefined) { pace += (Math.min(400, now - seenAt) - pace) * .1; seenAt = now; }
  const k = stamp === undefined ? 1 : Math.min(1, 1280 / Math.max(src.width, src.height)), w = Math.round(src.width * k), h = Math.round(src.height * k);
  for (const c of [cam, cut]) if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
  paintPortrait(cam.getContext('2d'), src, null, scale);
  if (mask) {
    const c = cut.getContext('2d');
    if (stamp === undefined || pace < 75) paintPortrait(c, src, mask, scale); // ขอบละเอียดตามเส้นผมจริง เครื่องที่ช้าใช้เฉพาะภาพที่บันทึก
    else {
      c.globalCompositeOperation = 'copy'; c.drawImage(cam, 0, 0);
      c.globalCompositeOperation = 'destination-in'; c.drawImage(mask, 0, 0, w, h);
    }
  }
  drawn = stamp ?? null;
}

// ลำดับชั้น: ฉาก > โลโก้ > กรอบและภาพกล้องจริง > ไดโนเสาร์แถวหลัง > คน > หมวกและไดโนเสาร์แถวหน้า
export function renderScene(ctx, W, H, { src, mask, people = [], joy = 0, t, home, stamp, held, picked, unit = 1 }) {
  if (!home) {
    camera = { width: src.width, height: src.height };
    const v = viewOf(W, H);
    followHeads(people, castFor(W, H).filter((c) => c.hat && !c.worn).map((c) => {
      const m = middle(c, W, H), dx = (HAT.hole.x - .5) * m.w, dy = (HAT.hole.y - .5) * m.h, s = Math.sin(c.r || 0), q = Math.cos(c.r || 0);
      return { id: c.id, x: (m.x + dx * q - dy * s - v.x) / v.k, y: (m.y + dx * s + dy * q - v.y) / v.k };
    }), held, stamp === undefined, mask, src);
    callActors(people.length > 0);
  }
  const all = castFor(W, H, home), cast = all.filter((c) => !c.worn);
  const dinos = (front) => cast.forEach((c) => { if (Boolean(c.front) === front) drawDino(ctx, W, H, c, t, joy, home, held); });
  ctx.save(); ctx.imageSmoothingQuality = 'high';
  drawBack(ctx, W, H, !home);
  sparkles(ctx, W, H, t, joy);
  if (home) { if (!back.logo) homeLogo(ctx, W, H); dinos(false); dinos(true); ctx.restore(); return; }

  const f = windowOf(W, H, src.width / src.height), line = Math.min(W, H) * .007, r = Math.min(W, H) * .022;
  const onHead = all.filter((c) => c.worn), behind = mask && cast.some((c) => !c.front), sliced = mask && (behind || onHead.length);
  develop(src, sliced ? mask : null, f.w / src.width, stamp);
  const shot = (pic) => {
    const h = pic.width * f.h / f.w;
    ctx.save(); ctx.beginPath(); ctx.roundRect(f.x, f.y, f.w, f.h, r); ctx.clip();
    ctx.drawImage(pic, 0, (pic.height - h) / 2, pic.width, h, f.x, f.y, f.w, f.h); ctx.restore();
  };
  drawLogo(ctx, W, H, f.y - line);
  ctx.save(); ctx.shadowColor = 'rgba(4,1,20,.75)'; ctx.shadowBlur = line * 5; ctx.shadowOffsetY = line * 1.5;
  ctx.fillStyle = '#F6C04A'; ctx.beginPath(); ctx.roundRect(f.x - line, f.y - line, f.w + line * 2, f.h + line * 2, r + line); ctx.fill(); ctx.restore();
  shot(cam);
  dinos(false);
  if (behind) shot(cut);
  if (onHead.length) {
    matchLight(cam, stamp === undefined);
    const v = viewOf(W, H);
    for (const c of onHead) {
      drawWorn(ctx, c.id, v, c.flip, (o, at) => {
        o.beginPath(); o.rect(f.x, f.y, f.w, f.h); o.clip();
        if (!sliced) { // เครื่องตัดตัวคนไม่ได้: ใช้รูปทรงหัวโดยประมาณ
          o.beginPath(); o.ellipse(at.x * v.k + v.x, at.y * v.k + v.y + at.head * v.k * .25, at.head * v.k * .56, at.head * v.k * .85, at.roll, 0, 7); o.clip();
        }
        o.drawImage(sliced ? cut : cam, v.x, v.y, camera.width * v.k, camera.height * v.k);
      });
      if (held === c.id) outline(ctx, W, H, wornBox(c.id, v));
    }
  }
  dinos(true);
  if (picked) drawKnob(ctx, W, H, picked, unit); // เฉพาะภาพสด ไม่ติดในรูปที่บันทึก
  ctx.restore();
}
