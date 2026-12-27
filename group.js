// โหมดกลุ่ม: ตัดทุกคนในภาพโดยไม่ต้องนับหัว ใช้เมื่อเครื่องตามท่าหาคนไม่ครบ (ยืนไกลหรือหลายคน)
import { CONFIG } from './config.js?v=261228013406';

const TILE = 256, COLS = 96;
const tile = document.createElement('canvas'); tile.width = tile.height = TILE;
const part = document.createElement('canvas'), mask = document.createElement('canvas'), sweep = document.createElement('canvas');
const probe = document.createElement('canvas'); probe.width = COLS;
const pctx = probe.getContext('2d', { willReadFrequently: true });
let segmenter = null, active = false, votes = 0, checked = 0, focus = null, scan = null;

export async function loadGroup(ImageSegmenter, files) {
  segmenter = await ImageSegmenter.createFromOptions(files, {
    canvas: document.createElement('canvas'),
    baseOptions: { modelAssetPath: CONFIG.groupModel, delegate: 'GPU' },
    runningMode: 'IMAGE', outputConfidenceMasks: true, outputCategoryMask: false,
  });
}
export const grouping = () => active;
export function resetGroup() { active = false; votes = 0; checked = 0; focus = null; scan = null; }

const along = (from, to, side, step) => {
  const n = to - from <= side ? 1 : Math.ceil((to - from - side) / step) + 1;
  return Array.from({ length: n }, (_, i) => n === 1 ? (from + to - side) / 2 : from + (to - from - side) * i / (n - 1));
};
// ตัดภาพเป็นช่องจัตุรัส คนที่อยู่ไกลจึงใหญ่พอให้เห็น แล้วต่อกลับเป็นภาพเดียว
function cutTiles(src, tiles, out, k, paint) {
  const W = Math.round(src.width * k), H = Math.round(src.height * k);
  if (out.width !== W || out.height !== H) { out.width = W; out.height = H; }
  const c = out.getContext('2d'); c.clearRect(0, 0, W, H);
  for (const { x, y, side } of tiles) {
    tile.getContext('2d').drawImage(src, x, y, side, side, 0, 0, TILE, TILE);
    segmenter.segment(tile, (r) => { paint(r.confidenceMasks, part); });
    c.drawImage(part, x * k, y * k, side * k, side * k);
  }
}
function read(img) {
  pctx.globalCompositeOperation = 'copy'; pctx.drawImage(img, 0, 0, COLS, probe.height);
  const d = pctx.getImageData(0, 0, COLS, probe.height).data, a = new Uint8Array(d.length / 4);
  for (let i = 0; i < a.length; i++) a[i] = d[i * 4 + 3];
  return a;
}
// ช่องนี้หรือช่องรอบ ๆ เป็นตัวคนที่เจอแล้วหรือไม่
function covered(known, i, reach) {
  const x = i % COLS, y = Math.floor(i / COLS);
  for (let b = Math.max(0, y - reach); b <= Math.min(probe.height - 1, y + reach); b++)
    for (let a = Math.max(0, x - reach); a <= Math.min(COLS - 1, x + reach); a++) if (known[b * COLS + a] >= 60) return true;
  return false;
}
// กวาดหาคนทั่วภาพทีละช่อง ครบรอบแล้วจึงตัดสิน เครื่องจะได้ไม่กระตุก
function look(src, people, poseMask, paint, count) {
  if (!scan) {
    const short = Math.min(src.width, src.height), tiles = [];
    for (const side of [short, short * .74]) for (const y of along(0, src.height, side, side * .75)) for (const x of along(0, src.width, side, side * .75)) tiles.push({ x, y, side });
    scan = { tiles, at: 0, all: new Uint8Array(COLS * probe.height), missed: new Uint8Array(COLS * probe.height), near: new Uint8Array(COLS * probe.height) };
  }
  cutTiles(src, scan.tiles.slice(scan.at, scan.at + count), sweep, TILE / Math.max(src.width, src.height), paint);
  scan.at += count;
  const seen = read(sweep), known = poseMask ? read(poseMask) : null;
  // คนเดียวต้องไม่หลุดเข้าโหมดกลุ่ม: ขอบตัวของคนที่เจอแล้วไม่นับว่าตกหล่น
  // near = ส่วนที่โผล่พ้นตัวคนที่เจอแล้ว เช่น หัวของคนที่ยืนซ้อนข้างหลัง / missed = คนที่ยืนห่างออกไป
  const u = src.width / COLS, boxes = people.map((m) => {
    const q = m.p.filter((k) => k.v > .3), xs = q.map((k) => k.x), ys = q.map((k) => k.y), g = m.head * .9;
    return q.length ? { l: Math.min(...xs) - g, r: Math.max(...xs) + g, t: Math.min(...ys) - m.head * 1.5, b: Math.max(...ys) + g } : null;
  }).filter(Boolean);
  const head = people.length ? Math.min(...people.map((m) => m.head)) / u : 0, reach = Math.max(1, Math.min(4, Math.round(head * .25)));
  for (let i = 0; i < seen.length; i++) if (seen[i] > 128) {
    scan.all[i] = 1;
    const x = (i % COLS + .5) * u, y = (Math.floor(i / COLS) + .5) * u;
    if (known && covered(known, i, reach)) continue;
    (boxes.some((b) => x > b.l && x < b.r && y > b.t && y < b.b) ? scan.near : scan.missed)[i] = 1;
  }
  if (scan.at < scan.tiles.length) return;
  const { all } = scan, sum = (a) => a.reduce((x, y) => x + y, 0), total = sum(all), missed = sum(scan.missed), near = sum(scan.near);
  scan = null;
  const behind = head && near > Math.max(6, head * head * (active ? .2 : .35)); // โผล่มาราวครึ่งหัวขึ้นไป
  const enough = behind || total > all.length * .012 && missed > total * (active ? .12 : .25) && missed > all.length * .008;
  // ไม่มีใครถูกพบเลย หรือหายไปเกินครึ่ง: เปิดโหมดกลุ่มทันที
  votes = Math.max(0, Math.min(3, votes + (enough ? missed > total * .5 ? 2 : 1 : -1)));
  active = active ? votes > 0 : votes >= 2;
  if (!total) return;
  let l = COLS, r = 0, t = probe.height, b = 0;
  all.forEach((v, i) => { if (v) { const x = i % COLS, y = Math.floor(i / COLS); l = Math.min(l, x); r = Math.max(r, x + 1); t = Math.min(t, y); b = Math.max(b, y + 1); } });
  focus = { l: l * u, r: r * u, t: t * u, b: b * u };
}

// คืน null เมื่อเครื่องตามท่าหาคนครบแล้ว
export function seeGroup(src, people, poseMask, paint) {
  if (!segmenter) return null;
  const now = performance.now(), rows = Math.max(8, Math.round(COLS * src.height / src.width));
  if (probe.height !== rows) { probe.height = rows; scan = null; }
  if (active || now - checked > 90) { checked = now; look(src, people, poseMask, paint, active ? 1 : 2); }
  if (!active || !focus) return null;

  // ตัดละเอียดเฉพาะบริเวณที่มีคน
  const short = Math.min(src.width, src.height), side = Math.max(short * .3, Math.min(short, (focus.b - focus.t) * 1.28)), pad = side * .1;
  const from = Math.max(0, focus.l - pad), to = Math.min(src.width, focus.r + pad);
  const top = Math.max(0, focus.t - pad), low = Math.min(src.height, focus.b + pad);
  const inside = (v, max) => Math.max(0, Math.min(max - side, v));
  const tiles = along(top, low, side, side * .7).flatMap((y) => along(from, to, side, side * .7).map((x) => ({ x: inside(x, src.width), y: inside(y, src.height), side })));
  cutTiles(src, tiles, mask, Math.min(TILE * 1.5 / side, 1280 / Math.max(src.width, src.height)), paint);
  const all = read(mask);

  const on = (x, y) => all[y * COLS + x] > 128;
  const cols = [];
  for (let x = 0; x < COLS; x++) {
    let top = -1, bottom = -1, n = 0;
    for (let y = 0; y < rows; y++) if (on(x, y)) { if (top < 0) top = y; bottom = y; n++; }
    cols.push(n > 2 ? { top, bottom } : null);
  }
  // คอลัมน์ที่ติดกันนับเป็นหนึ่งคนหรือหนึ่งกลุ่ม
  const runs = [];
  cols.forEach((c, x) => {
    if (!c) return;
    const r = runs.at(-1);
    if (r && r.to === x - 1) { r.to = x; r.top = Math.min(r.top, c.top); r.bottom = Math.max(r.bottom, c.bottom); }
    else runs.push({ from: x, to: x, ...c });
  });
  const u = src.width / COLS, bodies = runs.filter((r) => r.to - r.from >= 2 && r.bottom - r.top > rows * .08)
    .map((r) => ({ l: r.from * u, r: (r.to + 1) * u, top: r.top * u, bottom: (r.bottom + 1) * u }));
  if (!bodies.length) return null;
  const box = { l: Math.min(...bodies.map((b) => b.l)), r: Math.max(...bodies.map((b) => b.r)), top: Math.min(...bodies.map((b) => b.top)), bottom: Math.max(...bodies.map((b) => b.bottom)), bodies };
  // คนที่ไม่มีข้อมูลท่าทาง: ประมาณตำแหน่งหน้าไว้ใช้วัดแสง
  const extra = bodies.filter((b) => !people.some((m) => m.center.x > b.l && m.center.x < b.r)).map((b) => {
    const head = Math.min((b.r - b.l) * .45, (b.bottom - b.top) * .16), center = { x: headX(b, on, u, rows, head), y: b.top + head * .8 };
    return { p: Array.from({ length: 33 }, () => ({ ...center, v: 0 })), head, center, neck: center, hands: [], up: { x: 0, y: -1 }, roll: 0, shoulder: head * 1.6, guessed: true };
  });
  return { people: [...people, ...extra], mask, box };
}
function headX(b, on, u, rows, head) {
  const y = Math.min(rows - 1, Math.round((b.top + head * .5) / u));
  let sum = 0, n = 0;
  for (let x = Math.floor(b.l / u); x < b.r / u && x < COLS; x++) if (on(x, y)) { sum += x + .5; n++; }
  return n ? sum / n * u : (b.l + b.r) / 2;
}
