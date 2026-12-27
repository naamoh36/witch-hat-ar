// หมวกที่สวมอยู่: เกาะศีรษะ หมุนและย่อขยายตามคน แล้วแทรกหัวไว้ระหว่างปีกหลังกับขอบหน้าของหมวก
import { HAT } from './config.js?v=261227235959';

const pic = new Image(); pic.src = `./assets/${HAT.img}`;
export const hatPic = pic;
const worn = {}; // id -> { at: ตำแหน่งหัวล่าสุด, adj: ส่วนที่ผู้ใช้ปรับเอง, seen }
const FREE = () => ({ x: 0, y: 0, k: 1, r: 0 });
const turn = (x, y, r) => ({ x: x * Math.cos(r) - y * Math.sin(r), y: x * Math.sin(r) + y * Math.cos(r) });
const angle = (r) => Math.atan2(Math.sin(r), Math.cos(r));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export const isWorn = (id) => Boolean(worn[id]);
export const adjusted = () => Object.values(worn).some((w) => w.touched);
export function takeOff(id) { if (id) delete worn[id]; else for (const k of Object.keys(worn)) delete worn[k]; }

// จุดที่ช่องสวมของหมวกควรอยู่บนหัวนี้ หน่วยเป็นพิกเซลของภาพกล้อง
function seat(m) {
  const eyes = m.guessed ? m.center : { x: (m.p[2].x + m.p[5].x) / 2, y: (m.p[2].y + m.p[5].y) / 2 };
  return { x: (eyes.x + m.center.x) / 2 + m.up.x * m.head * HAT.lift, y: eyes.y + m.up.y * m.head * HAT.lift, head: m.head, roll: m.roll };
}
const gap = (a, b) => Math.hypot(a.x - b.x, a.y - b.y) / b.head;

/* view = แปลงพิกัดกล้องเป็นพิกัดภาพ { x, y, k }: ภาพ = กล้อง * k + (x, y) */
export const toView = (p, v) => ({ x: p.x * v.k + v.x, y: p.y * v.k + v.y });
// กรอบของหมวกใบที่สวมอยู่ เป็นพิกเซลของภาพ: x, y = กึ่งกลางรูปหมวก
export function wornBox(id, v) {
  const { at, adj } = worn[id], w = at.head * HAT.fit * adj.k * v.k, h = w * pic.height / pic.width, r = at.roll + adj.r;
  const o = toView(at, v), move = turn(adj.x, adj.y, at.roll), off = turn((HAT.hole.x - .5) * w, (HAT.hole.y - .5) * h, r);
  return { w, h, r, x: o.x + move.x * at.head * v.k - off.x, y: o.y + move.y * at.head * v.k - off.y };
}
// ผู้ใช้ลาก หมุน หรือย่อขยายขณะสวม: จำเป็นส่วนต่างจากหัว หมวกจึงยังตามคนต่อ
export function adjustWorn(id, box, v) {
  const { at } = worn[id], w = box.h * pic.width / pic.height, off = turn((HAT.hole.x - .5) * w, (HAT.hole.y - .5) * box.h, box.r);
  const o = toView(at, v), d = turn((box.x + off.x - o.x) / (at.head * v.k), (box.y + off.y - o.y) / (at.head * v.k), -at.roll);
  const r = angle(box.r - at.roll);
  worn[id].adj = { x: d.x, y: d.y, k: clamp(w / (at.head * HAT.fit * v.k), .5, 2), r };
  worn[id].touched = true;
}
export const pulledOff = (id) => { const a = worn[id]?.adj; return Boolean(a) && Math.hypot(a.x, a.y) > HAT.letGo; };

// เรียกทุกเฟรม: floating = หมวกที่ยังลอยอยู่ พร้อมจุดกึ่งกลางช่องสวมในพิกัดกล้อง
export function followHeads(people, floating, held, exact) {
  const now = performance.now(), free = people.map(seat);
  const take = (from, reach) => {
    let best = -1;
    free.forEach((s, i) => { if (gap(from, s) < reach && (best < 0 || gap(from, s) < gap(from, free[best]))) best = i; });
    return best < 0 ? null : free.splice(best, 1)[0];
  };
  for (const [id, w] of Object.entries(worn)) {
    const to = take(w.at, 1.5);
    if (!to) { if (now - w.seen > 900 && id !== held) delete worn[id]; continue; } // คนเดินออก: หมวกกลับไปลอยที่เดิม
    // ขยับน้อยกรองแรงกันสั่น ขยับเร็วตามทันที ภาพที่บันทึกใช้ตำแหน่งจริงของเฟรมนั้น
    const speed = gap(w.at, to), f = exact ? 1 : clamp(1 - Math.exp(-(now - w.seen) / 1000 * (10 + speed * 160)), 0, 1);
    w.seen = now;
    for (const k of ['x', 'y', 'head']) w.at[k] += (to[k] - w.at[k]) * f;
    w.at.roll += angle(to.roll - w.at.roll) * f;
  }
  if (exact) return; // กำลังบันทึกภาพ: ไม่เปลี่ยนว่าใครสวมใบไหน
  for (const c of floating) {
    if (c.id === held) continue;
    const to = take(c, HAT.reach);
    if (to) worn[c.id] = { at: { ...to }, adj: FREE(), seen: now };
  }
}

/* ---------- แสงของหมวกให้เข้ากับห้อง ---------- */
const lit = document.createElement('canvas'), dot = document.createElement('canvas'); dot.width = dot.height = 8;
const dctx = dot.getContext('2d', { willReadFrequently: true });
let tone = null, toned = 0;
export function matchLight(cam, exact) {
  const now = performance.now();
  if (tone && (exact || now - toned < 500)) return;
  toned = now;
  dctx.drawImage(cam, 0, 0, 8, 8);
  const d = dctx.getImageData(0, 0, 8, 8).data, sum = [0, 0, 0];
  for (let i = 0; i < d.length; i += 4) for (let j = 0; j < 3; j++) sum[j] += d[i + j] / 64;
  const y = Math.max(8, sum[0] * .3 + sum[1] * .59 + sum[2] * .11), level = clamp(.8 + y / 255 * .36, .82, 1);
  const want = sum.map((c) => clamp(level * (1 + (c / y - 1) * HAT.tint), .6, 1)), old = tone;
  const next = old ? old.map((c, i) => c + (want[i] - c) * .5) : want;
  if (old && next.every((c, i) => Math.abs(c - old[i]) < .012)) return;
  tone = next;
  if (lit.width !== pic.width) { lit.width = pic.width; lit.height = pic.height; }
  const c = lit.getContext('2d');
  c.globalCompositeOperation = 'copy'; c.drawImage(pic, 0, 0);
  c.globalCompositeOperation = 'multiply'; c.fillStyle = `rgb(${tone.map((v) => Math.round(v * 255))})`; c.fillRect(0, 0, lit.width, lit.height);
  c.globalCompositeOperation = 'destination-in'; c.drawImage(pic, 0, 0);
}

/* ---------- วาดหมวกที่สวมอยู่ ---------- */
const inside = document.createElement('canvas');
// person(c) วาดภาพคนที่ตัดแล้วลงบน c ในพิกัดของภาพ
export function drawWorn(ctx, id, v, flip, person) {
  const b = wornBox(id, v), side = flip ? -1 : 1;
  const place = (c) => { c.translate(b.x, b.y); c.rotate(b.r); c.scale(side, 1); };
  ctx.save(); place(ctx); ctx.drawImage(lit, -b.w / 2, -b.h / 2, b.w, b.h); ctx.restore();

  // ใบหน้าโผล่จากช่องสวม: อยู่หน้าปีกหลัง แต่อยู่ใต้ขอบหน้า
  const R = Math.ceil(Math.hypot(b.w, b.h) / 2), left = Math.floor(b.x - R), top = Math.floor(b.y - R);
  if (inside.width !== R * 2) inside.width = inside.height = R * 2;
  const c = inside.getContext('2d');
  c.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = 'source-over'; c.clearRect(0, 0, R * 2, R * 2);
  const hx = (HAT.hole.x - .5) * b.w, hy = (HAT.hole.y - .5) * b.h, rx = HAT.hole.rx * b.w, ry = HAT.hole.ry * b.h;
  c.save(); c.translate(-left, -top);
  c.save(); place(c);
  c.beginPath(); c.ellipse(hx, hy, rx, ry, 0, Math.PI, 0); // ครึ่งบนของช่องสวม
  c.lineTo(b.w / 2, hy + ry * .25); c.lineTo(b.w / 2, b.h / 2); c.lineTo(-b.w / 2, b.h / 2); c.lineTo(-b.w / 2, hy + ry * .25); c.closePath();
  c.restore(); c.clip();
  person(c, worn[id].at, v);
  c.restore();
  // เงาหมวกบนหน้าผาก เข้มชิดขอบแล้วจางลงถึงแก้ม ลงเฉพาะบนตัวคน
  c.save(); c.translate(-left, -top); place(c); c.globalCompositeOperation = 'source-atop';
  c.translate(hx, hy - ry); c.scale(1, .62);
  const g = c.createRadialGradient(0, -rx * .55, rx * .5, 0, -rx * .55, rx * 1.75);
  for (const [at, a] of [[0, 1], [.12, .8], [.3, .42], [.6, .14], [1, 0]]) g.addColorStop(at, `rgba(38,18,14,${a * HAT.shade})`);
  c.fillStyle = g; c.fillRect(-b.w, -b.h * 2, b.w * 2, b.h * 5);
  c.restore();
  ctx.drawImage(inside, left, top);
}
