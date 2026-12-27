// ชุดแม่มด: วางตามไหล่ สะโพก และแขนของแต่ละคน โดยใบหน้า ลำคอ และมืออยู่หน้าชุด
import { COSTUME as C } from './config.js?v=261228003255';

const load = (src) => { const i = new Image(); i.src = `./assets/${src}`; return i; };
export const gown = load(C.gown), sleeve = load(C.sleeve);
let on = false;
export const dressed = () => on;
export const setDressed = (v) => { on = Boolean(v); };

const layer = document.createElement('canvas'), palm = document.createElement('canvas');
const PATCH = 48, skin = document.createElement('canvas'), key = document.createElement('canvas');
skin.width = PATCH * 3; skin.height = key.width = key.height = PATCH;
const sctx = skin.getContext('2d', { willReadFrequently: true });
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), mix = (a, b, t) => a + (b - a) * t;
const ease = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y), mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
const swing = (a, b) => Math.atan2(a.x - b.x, b.y - a.y); // มุมของแขน: 0 = ห้อยลง
const turn = (x, y, a) => ({ x: x * Math.cos(a) - y * Math.sin(a), y: x * Math.sin(a) + y * Math.cos(a) });
const lerp = (a, b, t) => ({ x: mix(a.x, b.x, t), y: mix(a.y, b.y, t) });

/* ---------- ท่าทาง ---------- */
export function body(m) {
  const flip = m.p[11].x > m.p[12].x, arm = (s, e, w, i) => ({ s: m.p[s], e: m.p[e], w: m.p[w], f: m.p[i] });
  const raw = flip ? [arm(12, 14, 16, 20), arm(11, 13, 15, 19)] : [arm(11, 13, 15, 19), arm(12, 14, 16, 20)]; // [ซ้ายของภาพ, ขวาของภาพ]
  const [a, b] = raw.map((k) => k.s), wide = Math.max(dist(a, b), m.head * 1.7), W = gown.width, H = gown.height;
  const k = wide / ((C.right.x - C.left.x) * W) * C.fit, o = mid(a, b), r = Math.atan2(b.y - a.y, b.x - a.x);
  const seen = m.p[23].v > .5 && m.p[24].v > .5, hips = mid(m.p[23], m.p[24]);
  const ky = clamp(seen ? dist(o, hips) / ((C.hip - C.left.y) * H) : k * 1.05, k * .82, k * 1.2);
  const lean = clamp(seen ? Math.atan2(o.x - hips.x, hips.y - o.y) : r * .5, -.6, .6);
  // เส้นกลางแขน: เริ่มจากไหล่ของชุดเสมอ ผ้าจึงไม่หลุดจากบ่า จุดที่กล้องไม่เห็นใช้ท่าแขนห้อย
  const arms = raw.map((q, i) => {
    const side = i ? 1 : -1, w = wide * C.fit, d = turn(side * (C.right.x - C.left.x) / 2 * W * k, 0, r), at = { x: o.x + d.x, y: o.y + d.y };
    const e = lerp({ x: at.x + side * w * .14, y: at.y + w * .78 }, q.e, ease(.1, .35, q.e.v));
    const v = ease(.1, .35, Math.min(q.e.v, q.w.v)), hand = lerp({ x: e.x + (e.x - at.x) * .5, y: e.y + w * .62 }, q.w, v);
    return { side, w, at, e, hand, f: q.f, wrist: q.w, line: armLine(at, e, hand, w) };
  });
  return { arms, k, ky, o, r, lean };
}
// เส้นโค้งไหล่-ศอก-ข้อมือ พร้อมครึ่งความกว้างของแขนเสื้อ (s: 0 = ไหล่, .5 = ศอก, 1 = ข้อมือ)
function armLine(a, e, w, wide) {
  const pts = [], U = 9, B = 8, cut = .38, p = lerp(e, a, cut), q = lerp(e, w, cut);
  for (let i = 0; i < U; i++) pts.push({ ...lerp(a, p, i / U), s: (1 - cut) * .5 * i / U });
  for (let i = 0; i <= B; i++) { const t = i / B; pts.push({ ...lerp(lerp(p, e, t), lerp(e, q, t), t), s: .5 + cut * (t - .5) }); }
  for (let i = 1; i <= U; i++) pts.push({ ...lerp(q, w, i / U), s: .5 + cut * .5 + (1 - cut) * .5 * i / U });
  pts.forEach((n, i) => {
    const b = pts[Math.max(0, i - 1)], c = pts[Math.min(pts.length - 1, i + 1)], l = Math.hypot(c.x - b.x, c.y - b.y);
    const old = pts[i - 1]; n.dx = l > .5 ? (c.x - b.x) / l : old?.dx ?? 0; n.dy = l > .5 ? (c.y - b.y) / l : old?.dy ?? 1;
    n.half = wide * C.sleeveWide * (n.s < .5 ? mix(.185, .155, n.s * 2) : mix(.155, .13, n.s * 2 - 1));
  });
  pts.forEach((n, i) => { // ด้านในของข้อพับกว้างได้ไม่เกินรัศมีโค้ง ผ้าจึงไม่พับทับเป็นมุม
    const b = pts[Math.max(0, i - 1)], c = pts[Math.min(pts.length - 1, i + 1)], bend = Math.atan2(b.dx * c.dy - b.dy * c.dx, b.dx * c.dx + b.dy * c.dy);
    const room = Math.hypot(c.x - b.x, c.y - b.y) / Math.max(.001, Math.abs(bend)) * .95, inner = Math.min(n.half, room);
    n.plus = bend > 0 ? inner : n.half; n.minus = bend < 0 ? inner : n.half;
  });
  return pts;
}

/* ---------- ผืนผ้า: ดัดภาพชุดตามท่าทางด้วย GPU ---------- */
const VERT = `#version 300 es
in vec2 p; in vec2 t; in vec2 c; uniform vec2 size; out vec2 uv; out vec2 k;
void main(){ uv=t/2048.; k=c; gl_Position=vec4(p.x/size.x*2.-1.,1.-p.y/size.y*2.,0.,1.); }`;
const FRAG = `#version 300 es
precision highp float; in vec2 uv; in vec2 k; uniform sampler2D art; out vec4 o;
void main(){ vec4 q=texture(art,uv); o=vec4(q.rgb*k.y,q.a)*k.x; }`;
const cloth = document.createElement('canvas');
let gpu = null;
cloth.addEventListener('webglcontextlost', (e) => { e.preventDefault(); gpu = null; });
const TUBE = { x: 1352, y: 232, w: 200, h: 430 }, GOLD = { x: 1600, y: 20, w: 60, h: 24 }, PAD = { x: 420, y: 74, w: 104, h: 186 };
const PADS = [{ x: 1350, y: 12 }, { x: 1480, y: 12 }];

// รวมภาพไว้ผืนเดียว: ตัวชุดที่ตัดบ่าออก, บ่าสองข้าง (หมุนตามแขนได้), ผ้าแขน และเส้นทอง
function atlas() {
  const a = document.createElement('canvas'); a.width = a.height = 2048;
  const c = a.getContext('2d'), axis = C.axis;
  const strap = [[516, 70], [511, 125], [507, 165], [503, 200], [499, 245], [500, 268]];
  const rim = [[424, 70], [424, 95], [432, 100], [455, 122], [472, 155], [486, 190], [495, 225], [498, 245]];
  const shape = (pts, flip, dx = 0, dy = 0) => { c.beginPath(); pts.forEach(([x, y], i) => c[i ? 'lineTo' : 'moveTo']((flip ? axis * 2 - x : x) + dx, y + dy)); c.closePath(); };
  c.drawImage(gown, 0, 0);
  c.globalCompositeOperation = 'destination-out';
  for (const flip of [false, true]) { shape([...strap, [380, 268], [380, 70]], flip); c.fill(); }
  c.globalCompositeOperation = 'source-over';
  PADS.forEach((at, i) => {
    const x = i ? axis * 2 - PAD.x - PAD.w : PAD.x;
    c.save(); shape([...rim, ...strap.slice(0, 5).reverse().map(([u, v]) => [u + 2, v])], Boolean(i), at.x - x, at.y - PAD.y); c.clip();
    c.drawImage(gown, x, PAD.y, PAD.w, PAD.h, at.x, at.y, PAD.w, PAD.h); c.restore();
  });
  for (let y = 0; y < TUBE.h; y++) { const v = y / TUBE.h, l = mix(134, 54, v) + 3, r = mix(236, 300, v) - 3; c.drawImage(sleeve, l, 206 + y, r - l, 1, TUBE.x, TUBE.y + y, TUBE.w, 1.5); }
  const g = c.createLinearGradient(0, GOLD.y, 0, GOLD.y + GOLD.h);
  g.addColorStop(0, '#8a5a17'); g.addColorStop(.35, '#f6d27a'); g.addColorStop(.6, '#d79a35'); g.addColorStop(1, '#8a5a17');
  c.fillStyle = g; c.fillRect(GOLD.x, GOLD.y, GOLD.w, GOLD.h);
  return a;
}
function setup() {
  const gl = cloth.getContext('webgl2', { alpha: true, antialias: true, depth: false, premultipliedAlpha: true });
  if (!gl) throw new Error('webgl2');
  const prog = gl.createProgram();
  for (const [type, code] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]]) { const sh = gl.createShader(type); gl.shaderSource(sh, code); gl.compileShader(sh); gl.attachShader(prog, sh); }
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
  gl.useProgram(prog); gl.bindVertexArray(gl.createVertexArray()); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  ['p', 't', 'c'].forEach((n, i) => { const l = gl.getAttribLocation(prog, n); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 2, gl.FLOAT, false, 24, i * 8); });
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, atlas()); gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  return { gl, size: gl.getUniformLocation(prog, 'size') };
}
// ตารางผืนผ้า at(u, v) -> [x, y, ภาพx, ภาพy, ทึบ, สว่าง]
function sheet(out, nu, nv, at) {
  const g = []; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) g.push(at(i / nu, j / nv, i, j));
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1; for (const q of [a, b, c, b, d, c]) out.push(...g[q]); }
}
function gownMesh(out, { k, ky, o, r, lean }, inner) {
  const W = gown.width, H = gown.height, y0 = C.left.y * H, y1 = C.hip * H, mx = (C.left.x + C.right.x) / 2 * W, N = 48, rows = [];
  let c = null;
  for (let j = 0; j <= N; j++) {
    const y = H * j / N, T = ease(y0, y1, y), dir = y < y0 ? r : y < y1 ? mix(r * .4 + lean * .6, lean, (y - y0) / (y1 - y0)) : mix(lean, 0, ease(y1, H * .8, y));
    if (!c) { const d = turn(0, -y0 * ky, r); c = { x: o.x + d.x, y: o.y + d.y }; }
    else { const d = turn(0, H / N * ky, dir); c = { x: c.x + d.x, y: c.y + d.y }; }
    const v = y / H; rows.push({ c, a: mix(r, lean * .3, T), y, f: 1 + C.waist * ease(.09, .2, v) * (1 - ease(.34, .7, v)) });
  }
  sheet(out, 2, N, (u, v, i, j) => { const q = rows[j], d = turn((W * u - mx) * k * q.f * (inner ? 1.7 : 1), 0, q.a); return [q.c.x + d.x, q.c.y + d.y, W * u, q.y, inner ? ease(110, 170, q.y) : 1, inner ? .8 : 1]; });
}
function tubeMesh(out, { line }, over, fat = 1, shade = 1) {
  const a = line[0], pts = [];
  if (!over) for (const t of [1, .95, .8, .55, .28]) pts.push({ ...a, x: a.x - a.dx * a.half * t, y: a.y - a.dy * a.half * t, plus: a.half * Math.sqrt(1 - t * t), minus: a.half * Math.sqrt(1 - t * t), s: 0 }); // หัวไหล่กลม
  pts.push(...line);
  sheet(out, 4, pts.length - 1, (u, v, i, j) => {
    const n = pts[j], h = (u - .5) * 2 * (u > .5 ? n.plus : n.minus) * (fat > 1 ? fat + Math.abs(n.dx) * .7 : 1);
    return [n.x - n.dy * h, n.y + n.dx * h, TUBE.x + 2 + (TUBE.w - 4) * u, TUBE.y + 2 + (TUBE.h - 4) * n.s, over ? ease(.04, .3, n.s) : 1, shade];
  });
}
// ชายแขนทรงระฆัง: ด้านบนเกาะไปตามแขน ด้านล่างทิ้งตัวลงตามน้ำหนักเสมอ
function bellMesh(out, { line, side, w }, shadow) {
  const from = .3, find = (s) => { let i = 1; while (i < line.length - 1 && line[i].s < s) i++; const a = line[i - 1], b = line[i], t = clamp((s - a.s) / (b.s - a.s || 1), 0, 1); return { ...lerp(a, b, t), dx: mix(a.dx, b.dx, t), half: mix(a.half, b.half, t) }; };
  // แขนแนวนอน: ผ้าห้อยจากแนวแขน / แขนแนวตั้ง: บานเป็นกรวยรอบแขน / ระหว่างนั้นค่อย ๆ เปลี่ยน
  const a1 = find(1), elbow = find(.5), X = a1.x - elbow.x, Y = a1.y - elbow.y, len = Math.hypot(X, Y) || 1;
  const level = ease(.3, .8, Math.abs(X) / len), up = ease(-.2, .5, -Y / len), way = Math.tanh((X * side + w * .16) / (w * .07)) * side;
  const neck = find(mix(.42, .6, up)), tip = Y > 0 ? a1 : elbow, long = w * C.bell;
  const NU = 20, NV = 10, top = [], bottom = [];
  for (let i = 0; i <= NU; i++) {
    const u = i / NU, n = find(mix(from, 1, u)), flat = Math.min(1, Math.abs(n.dx) * 1.2), wave = .95 + .05 * Math.cos(u * 19), x = (u - .5) * 2 * way;
    const hang = [{ x: n.x, y: n.y - n.half * flat }, { x: n.x + (u - .5) * w * .2 * way, y: n.y + n.half * flat + long * ease(-.12, .95, u) * wave }];
    const cone = [{ x: neck.x + x * neck.half * 1.02, y: neck.y - neck.half * .3 * (1 - x * x) }, { x: mix(tip.x, neck.x, .2) + x * w * C.bellWide / 2, y: tip.y + long * mix(.42, .62, up) * wave - w * .05 * x * x }];
    top.push(lerp(cone[0], hang[0], level)); bottom.push(lerp(cone[1], hang[1], level));
  }
  const at = (u, v, i) => { const f = v * v * (1.6 - .6 * v); return { x: mix(top[i].x, bottom[i].x, mix(v, f, .5)), y: mix(top[i].y, bottom[i].y, v) }; };
  const art = (u, v) => { // ใช้ผืนกระโปรงของชุดเดียวกัน ลายและชายทองจึงเข้ากัน
    const t = mix(.26, .955, u), y = mix(1120, 1968 - 118 * t * t, v);
    return [C.axis + side * t * (340 + (y - 983) * .3785), y];
  };
  const s = w * .03;
  sheet(shadow, NU, NV, (u, v, i) => { const q = at(u, v, i); return [q.x - side * s * v, q.y + s * v, ...art(u, v), .3 * ease(0, .3, v) * mix(1, ease(0, .3, u), level), 0]; }); // เงาบนชุด
  sheet(out, NU, NV, (u, v, i) => { const q = at(u, v, i); return [q.x, q.y, ...art(u, v), mix(ease(0, .22, v), ease(0, .2, u), level), 1]; });
  const e = w * .012; // ขอบทองที่ปากแขน
  sheet(out, 1, NV, (u, v) => { const q = at(1, v, NU); return [q.x + (u - .5) * 2 * e, q.y, GOLD.x + 30, GOLD.y + 1 + (GOLD.h - 2) * u, ease(.05, .3, v), 1]; });
}
function cuffMesh(out, { line, w }) { // ขอบทองที่ข้อมือ
  const n = line.at(-1), t = w * .018;
  sheet(out, 6, 1, (u, v) => { const h = (u - .5) * 2 * n.half * 1.03, d = (v - .5) * 2 * t + (1 - (u * 2 - 1) ** 2) * t * 1.6; return [n.x - n.dy * h + n.dx * d, n.y + n.dx * h + n.dy * d, GOLD.x + 30, GOLD.y + 1 + (GOLD.h - 2) * v, 1, 1]; });
}
function padMesh(out, { k, ky, o, r }, { at, e, side }, i) {
  const H = gown.height, lift = clamp(swing(at, e) - r, -3, 3), a = r + Math.sign(lift) * Math.min(1, Math.max(0, Math.abs(lift) - .3) * .5) * (Math.sign(lift) === -side ? 1 : 0);
  const px = i ? C.axis * 2 - 514 : 514, py = 96, d = turn((px - (C.left.x + C.right.x) / 2 * gown.width) * k, (py - C.left.y * H) * ky, r);
  const x0 = i ? C.axis * 2 - PAD.x - PAD.w : PAD.x;
  sheet(out, 1, 1, (u, v) => { const q = turn((x0 + PAD.w * u - px) * k, (PAD.y + PAD.h * v - py) * ky, a); return [o.x + d.x + q.x, o.y + d.y + q.y, PADS[i].x + PAD.w * u, PADS[i].y + PAD.h * v, 1, 1]; });
}
// ส่งผืนผ้าไปวาดตามลำดับ [จุด, เป็นเงาหรือไม่] เงาตกเฉพาะบนผ้า ไม่ลอยบนพื้นหลัง
function paint(w, h, z, parts) {
  gpu ||= setup();
  const { gl, size } = gpu;
  if (cloth.width !== w || cloth.height !== h) { cloth.width = w; cloth.height = h; }
  gl.viewport(0, 0, w, h); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.uniform2f(size, w / z, h / z);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(parts.flatMap((p) => p[0])), gl.DYNAMIC_DRAW);
  let at = 0;
  for (const [mesh, shadow] of parts) {
    gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, shadow ? gl.DST_ALPHA : gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.drawArrays(gl.TRIANGLES, at, mesh.length / 6); at += mesh.length / 6;
  }
}
export function drawCloth(ctx, b, z, cut) {
  const w = ctx.canvas.width, h = ctx.canvas.height;
  try {
    if (cut) { // ผ้าซับใน: เสื้อเดิมที่โผล่พ้นชุดกลายเป็นผ้าผืนเดียวกันในเงา
      const m = []; for (const a of b.arms) tubeMesh(m, a, false, 1.4, .85); gownMesh(m, b, true);
      paint(w, h, z, [[m]]); ctx.drawImage(cloth, 0, 0);
      ctx.save(); ctx.globalCompositeOperation = 'destination-in'; ctx.drawImage(cut, 0, 0); ctx.restore();
    }
    const base = [], parts = [[base]];
    for (const a of b.arms) tubeMesh(base, a, false);
    gownMesh(base, b);
    b.arms.forEach((a, i) => { const m = [], shade = [], n = []; tubeMesh(m, a, true); cuffMesh(m, a); bellMesh(n, a, shade); padMesh(n, b, a, i); parts.push([m], [shade, true], [n]); });
    paint(w, h, z, parts); ctx.drawImage(cloth, 0, 0);
    return true;
  } catch (e) { console.warn(e); gpu = null; return false; }
}
// มือ: เลือกเฉพาะสีที่ใกล้ผิวหน้า เสื้อของผู้ใช้จึงไม่ติดมาบนชุด
function drawHands(c, src, cut, z, m, arms) {
  const R = m.head * .62, seen = arms.map(({ wrist: w, f }) => w.v > .5 ? { x: w.x + (f.x - w.x) * .75, y: w.y + (f.y - w.y) * .75 } : null);
  if (!seen.some(Boolean)) return;
  sctx.clearRect(0, 0, PATCH * 3, PATCH);
  const fr = m.head * .22;
  sctx.drawImage(src, m.p[0].x - fr, m.p[0].y - fr, fr * 2, fr * 2, 0, 0, PATCH, PATCH);
  seen.forEach((h, i) => { if (h) sctx.drawImage(src, h.x - R, h.y - R, R * 2, R * 2, PATCH * (i + 1), 0, PATCH, PATCH); });
  const d = sctx.getImageData(0, 0, PATCH * 3, PATCH).data, face = [0, 0, 0], at = (x, y) => (y * PATCH * 3 + x) * 4;
  for (let y = 0; y < PATCH; y += 2) for (let x = 0; x < PATCH; x += 2) for (let j = 0; j < 3; j++) face[j] += d[at(x, y) + j];
  const total = face[0] + face[1] + face[2] || 1, fr1 = face[0] / total, fb1 = face[2] / total, fl = total / (PATCH * PATCH / 4);
  seen.forEach((h, i) => {
    if (!h) return;
    const kctx = key.getContext('2d'), img = kctx.createImageData(PATCH, PATCH);
    for (let y = 0; y < PATCH; y++) for (let x = 0; x < PATCH; x++) {
      const q = at(PATCH * (i + 1) + x, y), sum = d[q] + d[q + 1] + d[q + 2] || 1, off = Math.hypot(d[q] / sum - fr1, (d[q + 2] / sum - fb1) * .8), l = sum / fl;
      const round = Math.hypot(x - PATCH / 2 + .5, y - PATCH / 2 + .5) / (PATCH / 2);
      img.data[(y * PATCH + x) * 4 + 3] = 255 * (1 - ease(.035, .07, off)) * ease(.3, .5, l) * (1 - ease(1.7, 2.2, l)) * (1 - ease(.8, 1, round));
    }
    kctx.putImageData(img, 0, 0);
    const S = Math.max(8, Math.ceil(R * 2 * z)); if (palm.width !== S) palm.width = palm.height = S;
    const p = palm.getContext('2d'); p.imageSmoothingQuality = 'high';
    p.globalCompositeOperation = 'copy'; p.drawImage(cut, (h.x - R) * z, (h.y - R) * z, S, S, 0, 0, S, S);
    p.globalCompositeOperation = 'destination-in'; p.drawImage(key, 0, 0, S, S);
    c.drawImage(palm, (h.x - R) * z, (h.y - R) * z);
  });
}

// วาดชุดลงบนภาพกล้อง (cam) และภาพตัดตัวคน (cut) / z = ขนาดของสองภาพนี้เทียบกับ src
export function wearCostume(src, cam, cut, people, z, sliced) {
  const list = on ? people.filter((m) => !m.guessed).sort((a, b) => a.head - b.head) : [];
  if (!list.length || !gown.naturalWidth || !sleeve.naturalWidth) return;
  if (layer.width !== cam.width || layer.height !== cam.height) { layer.width = cam.width; layer.height = cam.height; }
  for (const m of list) { // คนที่อยู่ไกลก่อน คนใกล้ทับ
    const c = layer.getContext('2d'), b = body(m), { arms, k, ky, o, r } = b, W = gown.width, H = gown.height;
    c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, layer.width, layer.height); c.imageSmoothingQuality = 'high';
    const place = () => { c.scale(z, z); c.translate(o.x, o.y); c.rotate(r); c.scale(k, ky); c.translate(-(C.left.x + C.right.x) / 2 * W, -C.left.y * H); };
    if (!drawCloth(c, b, z, sliced ? cut : null)) return;
    const person = sliced ? cut : cam;
    // ลำคอโผล่จากคอเสื้อ แล้วใบหน้าอยู่หน้าสุด
    c.save(); place();
    c.beginPath(); const n = C.neck; c.moveTo(n.l * W, n.top * H); c.quadraticCurveTo(mix(n.l, .5, .35) * W, n.v * H * .92, .502 * W, n.v * H); c.quadraticCurveTo(mix(n.r, .5, .35) * W, n.v * H * .92, n.r * W, n.top * H);
    c.lineTo(n.r * W, -H * .1); c.lineTo(n.l * W, -H * .1); c.closePath(); c.setTransform(1, 0, 0, 1, 0, 0); c.clip();
    c.drawImage(person, 0, 0); c.restore();
    const mouth = mid(m.p[9], m.p[10]), eyes = mid(m.p[2], m.p[5]), drop = dist(eyes, mouth);
    c.save(); c.scale(z, z); c.beginPath(); c.ellipse((eyes.x + mouth.x) / 2, (eyes.y + mouth.y) / 2, m.head * .56, drop * 1.55, m.roll, 0, 7);
    c.setTransform(1, 0, 0, 1, 0, 0); c.clip(); c.drawImage(person, 0, 0); c.restore();
    drawHands(c, src, person, z, m, arms);
    for (const t of sliced ? [cam, cut] : [cam]) { const x = t.getContext('2d'); x.globalCompositeOperation = 'source-over'; x.globalAlpha = 1; x.drawImage(layer, 0, 0); }
  }
}
