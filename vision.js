import { CONFIG } from './config.js?v=261227235959';
import { grouping, loadGroup, resetGroup, seeGroup } from './group.js?v=261227235959';

let noMask = false, turn = 0, poseMask = false, landmarker = null, loading = null;
const small = document.createElement('canvas');
const mask = document.createElement('canvas');
let people = [];

async function retry(job, times = 3) {
  for (let n = 0; ; n++) {
    try { return await job(n); }
    catch (e) { if (n + 1 >= times) throw e; await new Promise((r) => setTimeout(r, 800 * (n + 1))); }
  }
}

// ขนาดไฟล์โดยประมาณ ใช้คิดเปอร์เซ็นต์เท่านั้น
const got = { wasm: 0, model: 0 };
export const loadProgress = () => landmarker ? 1 : Math.min(.99, got.wasm * .25 + got.model * .7);
async function download(url, key, size) {
  return retry(async () => {
    const r = await fetch(url);
    if (!r.ok) throw new Error(`${key} ${r.status}`);
    const parts = [], reader = r.body.getReader();
    for (let n = 0; ;) {
      const { done, value } = await reader.read();
      if (done) break;
      parts.push(value); n += value.length; got[key] = Math.min(1, n / size);
    }
    got[key] = 1;
    return new Blob(parts, { type: key === 'wasm' ? 'application/wasm' : '' });
  });
}

export function loadVision() {
  return loading ||= (async () => {
    // โหลดทุกไฟล์พร้อมกัน ไม่ต่อคิว
    const [{ FilesetResolver, PoseLandmarker, ImageSegmenter }, wasm, model] = await Promise.all([
      retry((n) => import(`${CONFIG.visionBase}/vision_bundle.mjs${n ? `?r=${n}` : ''}`)),
      download(`${CONFIG.visionBase}/wasm/vision_wasm_internal.wasm`, 'wasm', 9.4e6),
      download(CONFIG.poseModel, 'model', 5.8e6).then((b) => b.arrayBuffer()).then((b) => new Uint8Array(b)),
    ]);
    const files = await FilesetResolver.forVisionTasks(`${CONFIG.visionBase}/wasm`);
    if (files.wasmBinaryPath.endsWith('/vision_wasm_internal.wasm')) files.wasmBinaryPath = URL.createObjectURL(wasm); // ไม่ต้องโหลดซ้ำ
    const make = (delegate, masks) => PoseLandmarker.createFromOptions(files, {
      canvas: document.createElement('canvas'),
      baseOptions: { modelAssetBuffer: model.slice(), delegate },
      runningMode: 'VIDEO', numPoses: CONFIG.maxPeople,
      minPoseDetectionConfidence: .6, minPosePresenceConfidence: .65, minTrackingConfidence: .6, outputSegmentationMasks: masks,
    });
    try { landmarker = await make('GPU', true); loadGroup(ImageSegmenter, files).catch((e) => console.warn(e)); }
    catch { noMask = true; landmarker = await make('CPU', false); } // โหมดสำรอง: ตามท่าได้ แต่ไม่ตัดตัวคน
    // วอร์มเครื่องไว้ก่อน เฟรมแรกจากกล้องจะได้ไม่ค้าง
    small.width = 288; small.height = 512; small.getContext('2d').fillRect(0, 0, 288, 512);
    try { landmarker.detectForVideo(small, performance.now(), () => {}); } catch (e) { console.warn(e); }
  })().catch((e) => { loading = null; throw e; });
}
export const visionReady = () => Boolean(landmarker);
export function resetTracking() { people = []; resetGroup(); }

// คืนตำแหน่งคนในหน่วยพิกเซลของ src พร้อมภาพตัดตัวคน
export function track(src, needMask = true) {
  if (!landmarker) return { people: [], mask: null };
  const k = Math.min(1, 512 / Math.max(src.width, src.height));
  const w = Math.round(src.width * k), h = Math.round(src.height * k);
  if (small.width !== w || small.height !== h) { small.width = w; small.height = h; }
  small.getContext('2d').drawImage(src, 0, 0, w, h);
  // โหมดกลุ่ม: ตัวตัดภาพกลุ่มทำงานทุกเฟรม เครื่องตามท่าทำทุกสี่เฟรม ภาพจึงลื่น
  if (needMask && grouping() && turn++ % 4) return seeGroup(src, people.map(measure).filter(Boolean), poseMask ? mask : null, paintMask) || { people: people.map(measure).filter(Boolean), mask: poseMask ? mask : null };
  let found = [], hasMask = false;
  landmarker.detectForVideo(small, performance.now(), (r) => {
    found = r.landmarks.map((l) => l.map((p) => ({ x: p.x * src.width, y: p.y * src.height, v: p.visibility ?? 1 })));
    if (needMask && r.segmentationMasks?.length) { paintMask(r.segmentationMasks, mask); hasMask = true; }
  });
  poseMask = hasMask;
  const prev = people;
  people = found.map((pts) => {
    const old = prev.find((q) => Math.hypot(q[0].x - pts[0].x, q[0].y - pts[0].y) < src.width * .12);
    return old ? pts.map((p, i) => ({ x: old[i].x + (p.x - old[i].x) * .6, y: old[i].y + (p.y - old[i].y) * .6, v: p.v })) : pts;
  });
  const known = people.map(measure).filter(Boolean);
  let group = null;
  if (!noMask && needMask) try { group = seeGroup(src, known, hasMask ? mask : null, paintMask); } catch (e) { console.warn(e); }
  return group || { people: known, mask: hasMask ? mask : null };
}

// วาด mask จาก texture โดยตรง: getAsFloat32Array() คืนศูนย์ทั้งภาพใน Chrome บางรุ่น
const gpus = new WeakMap();
const VERT = `#version 300 es
out vec2 uv; void main(){ vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2); uv=vec2(p.x,1.-p.y); gl_Position=vec4(p*2.-1.,0,1); }`;
const FRAG = `#version 300 es
precision highp float; in vec2 uv; out vec4 o; uniform sampler2D m;
void main(){ o=vec4(smoothstep(.5,.85,texture(m,uv).r)); }`;
function gpuFor(gl) {
  if (gpus.has(gl)) return gpus.get(gl);
  const prog = gl.createProgram();
  for (const [type, code] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]]) {
    const sh = gl.createShader(type); gl.shaderSource(sh, code); gl.compileShader(sh); gl.attachShader(prog, sh);
  }
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
  gpus.set(gl, { prog, vao: gl.createVertexArray() });
  return gpus.get(gl);
}

function paintMask(masks, mask) {
  const { width, height, canvas } = masks[0];
  if (mask.width !== width || mask.height !== height) { mask.width = width; mask.height = height; }
  const gl = canvas.getContext('webgl2');
  const { prog, vao } = gpuFor(gl);
  const old = { prog: gl.getParameter(gl.CURRENT_PROGRAM), vao: gl.getParameter(gl.VERTEX_ARRAY_BINDING), fb: gl.getParameter(gl.FRAMEBUFFER_BINDING),
    unit: gl.getParameter(gl.ACTIVE_TEXTURE), view: gl.getParameter(gl.VIEWPORT), blend: gl.isEnabled(gl.BLEND),
    eq: [gl.getParameter(gl.BLEND_EQUATION_RGB), gl.getParameter(gl.BLEND_EQUATION_ALPHA)] };
  if (canvas.width !== width || canvas.height !== height) { canvas.width = width; canvas.height = height; }
  gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, width, height);
  gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
  gl.useProgram(prog); gl.bindVertexArray(vao); gl.activeTexture(gl.TEXTURE0);
  const oldTex = gl.getParameter(gl.TEXTURE_BINDING_2D);
  gl.enable(gl.BLEND); gl.blendEquation(gl.MAX);
  for (const m of masks) {
    gl.bindTexture(gl.TEXTURE_2D, m.getAsWebGLTexture());
    for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, p, gl.NEAREST);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  const ctx = mask.getContext('2d');
  ctx.globalCompositeOperation = 'copy'; ctx.drawImage(canvas, 0, 0);
  gl.bindTexture(gl.TEXTURE_2D, oldTex); gl.activeTexture(old.unit); gl.useProgram(old.prog); gl.bindVertexArray(old.vao);
  gl.bindFramebuffer(gl.FRAMEBUFFER, old.fb); gl.viewport(...old.view); gl.blendEquationSeparate(...old.eq);
  if (!old.blend) gl.disable(gl.BLEND);
}

const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

function measure(p) {
  if (p[0].v < .6 || p[11].v < .5 || p[12].v < .5) return null;
  const eyes = mid(p[2], p[5]), mouth = mid(p[9], p[10]), neck = mid(p[11], p[12]);
  const shoulder = dist(p[11], p[12]);
  // หันข้างแล้วหูชิดกัน จึงใช้หลายสัดส่วนช่วยกันประมาณขนาดหัว
  const head = Math.max(dist(p[7], p[8]), dist(eyes, mouth) * 2.05, shoulder * .36);
  const up = { x: eyes.x - mouth.x, y: eyes.y - mouth.y }, l = Math.hypot(up.x, up.y) || 1;
  up.x /= l; up.y /= l;
  return { p, head, up, roll: Math.atan2(up.x, -up.y), shoulder: Math.max(shoulder, head * 1.4), neck,
    center: mid(p[7], p[8]), hands: [[19, 15], [20, 16]].map(([a, b]) => ({ ...p[a], v: Math.min(p[a].v, p[b].v) })) };
}

// ยกมือข้างใดข้างหนึ่งสูงกว่าระดับตา
export const handUp = ({ p, center, head }) => [15, 16].some((i) => p[i].v > .5 && p[i].y < center.y - head * .1);
