// แก้ข้อความและค่าของงานได้ที่ไฟล์นี้
export const CONFIG = {
  brand: 'หมวกแม่มดวิวี่ NLP Wonder Brain',
  camera: 'user',         // 'user' = กล้องหน้า, 'environment' = กล้องหลัง (หรือเปิดลิงก์ด้วย ?cam=back)
  autoShoot: true,        // ยกมือค้างแล้วนับถอยหลังถ่ายให้เอง
  countdown: 3,
  maxPeople: 4,           // คนที่หมวกตามศีรษะและยกมือสั่งถ่ายได้พร้อมกัน ส่วนในภาพถ่ายได้มากกว่านี้ (ดู group.js)
  faceLight: .66,         // ความสว่างใบหน้าที่ต้องการ (0-1) ระบบปรับให้เองตามแสงจริง
  maxLight: 3,            // เพิ่มแสงได้มากสุดกี่เท่าเมื่อห้องมืด (ปรับทั้งภาพ มากไปห้องจะขาว)
  smoothSkin: .4,         // ผิวเนียน (0 = ไม่แต่ง, 1 = มากสุด)
  crisp: 1,               // ความคมของตัวคน (0 = ไม่เพิ่ม, 1.5 = คมมาก)
  vivid: 1.14,            // ความสดของสี (1 = เท่าเดิม)
  idleResetSeconds: 90,   // หน้าภาพกลับหน้าแรกเองเมื่อไม่มีใครแตะ (0 = ปิด)
  visionBase: 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14',
  // lite = 5.8 MB โหลดเร็ว / full = 9.4 MB (เปลี่ยนคำว่า lite เป็น full ทั้งสองจุด)
  groupModel: 'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite',
  poseModel: 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task',
};

// ฉากให้เลือกก่อนถ่าย: เปลี่ยนรูปได้โดยวางไฟล์ใน assets แล้วแก้ชื่อ (แนะนำ 2000x1125 .webp)
// thumb = รูปเล็กในหน้าเลือก, center = จุดกึ่งกลางที่ใช้ครอป (0-1)
// logo = ตำแหน่งโลโก้ที่ฝังในรูป [ซ้าย, บน, กว้าง, สูง] เป็นสัดส่วน ไม่ต้องใส่ถ้ารูปไม่มีโลโก้
export const SCENES = [
  { id: 'crystal', name: 'ถ้ำคริสตัล', img: 'cave.webp', thumb: 'thumb-crystal.webp', center: .57, logo: [.435, 0, .29, .5] },
  { id: 'lava', name: 'ถ้ำลาวา', img: 'scene-lava.webp', thumb: 'thumb-lava.webp', center: .57, logo: [.435, 0, .29, .5] },
  { id: 'jungle', name: 'ถ้ำมรกต', img: 'scene-jungle.webp', thumb: 'thumb-jungle.webp', center: .57, logo: [.435, 0, .29, .5] },
  { id: 'candy', name: 'ถ้ำกุหลาบ', img: 'scene-candy.webp', thumb: 'thumb-candy.webp', center: .57, logo: [.435, 0, .29, .5] },
];

// ตัวละครที่เลือกได้ (id ตรงกับ CAST) start = เลือกไว้ให้ตั้งแต่แรก
export const ACTORS = [
  { id: 'blue', name: 'Buga Buga', img: 'dino-blue.webp', start: true },
  { id: 'pink', name: 'Kimby', img: 'dino-pink.webp', start: true },
  { id: 'orange', name: 'Koco', img: 'dino-orange.webp', start: true },
  { id: 'grey', name: 'Johnny', img: 'dino-grey.webp', start: true },
];

// หมวก: ภาพต้องพื้นใสและเว้นช่องใบหน้าไว้ / small, big = ย่อขยายได้กี่เท่าของขนาดตั้งต้น
// hole = ช่องสวมศีรษะในภาพหมวก เป็นสัดส่วนของภาพ (กึ่งกลาง x, y และรัศมี rx, ry)
export const HAT = {
  img: 'hat.webp', start: 1, max: 6, small: .3, big: 4,
  hole: { x: .5, y: .7895, rx: .193, ry: .104 },
  fit: 3.2,     // ความกว้างหมวกเทียบกับความกว้างหัว (มากขึ้น = หมวกใหญ่ขึ้น)
  snug: 1.02,   // ช่องสวมเทียบกับความกว้างผมจริงที่วัดได้ (น้อยลง = หมวกรัดขึ้น)
  lift: .2,     // ความสูงของช่องสวมเหนือระดับตา (มากขึ้น = สวมสูงขึ้น)
  reach: 1.4,   // เข้าใกล้หมวกแค่ไหนจึงสวมให้เอง (เท่าของความกว้างหัว)
  letGo: 1.8,   // ลากห่างจากหัวแค่ไหนจึงถอดออก
  shade: .75,   // ความเข้มของเงาหมวกบนใบหน้า
  tint: .15,    // หมวกรับสีแสงของห้องแค่ไหน (0 = ไม่รับ)
};
// ชุดแม่มด: จุดต่าง ๆ เป็นสัดส่วนของภาพ gown (left, right = ข้อไหล่, hip = ระดับสะโพก, neck = ช่องคอ) ส่วน sleeve ใช้เป็นลายผ้าของแขน
export const COSTUME = {
  gown: 'gown.webp', sleeve: 'sleeve.webp',
  left: { x: .355, y: .079 }, right: { x: .649, y: .079 }, hip: .327,
  neck: { l: .449, r: .557, top: .008, v: .041 },
  axis: 669,       // แกนกลางของภาพชุด (พิกเซล)
  fit: 1.1,        // ความกว้างชุดเทียบกับช่วงไหล่ (มากขึ้น = คลุมเสื้อเดิมมิดขึ้น)
  waist: .28,      // ขยายเอวของชุดให้คลุมเสื้อเดิม (0 = ตามแบบ)
  sleeveWide: 1,   // ความหนาของแขนเสื้อ
  bell: .8,        // ความยาวชายแขนทรงระฆัง (0 = แขนเสื้อเข้ารูป ไม่มีชาย)
  bellWide: .7,    // ความบานของชายแขนเมื่อแขนห้อยลง
};
// ไดโนเสาร์วิ่งเข้ามาเมื่อกล้องเจอคน: gap = ห่างกันตัวละกี่วินาที, run = วิ่งนานเท่าไร, wait = ไม่เจอใครเลยก็เข้ามาเองเมื่อครบกี่วินาที
export const ENTER = { gap: .35, run: 1.3, wait: 8 };
// จุดลอยตั้งต้นของหมวกแต่ละใบ (เรียงตามลำดับที่เพิ่ม)
export const HAT_SPOTS = {
  portrait: [[.5, .5], [.25, .46], [.75, .46], [.38, .66], [.64, .66], [.5, .36]].map(([x, foot]) => ({ x, foot, h: .17 })),
  landscape: [[.5, .5], [.32, .48], [.68, .48], [.41, .72], [.59, .72], [.5, .36]].map(([x, foot]) => ({ x, foot, h: .25 })),
};

// ตำแหน่งตัวละคร เป็นสัดส่วนของภาพ: x = กึ่งกลาง, foot = ระดับเท้า, h = ความสูง, front = ยืนหน้าคน
export const CAST = {
  // ยืนเรียงที่ขอบล่างทั้งสองแนว จึงไม่บังหน้าใคร แนวนอนเว้นตรงกลางไว้
  portrait: [
    { id: 'grey', x: .865, foot: .988, h: .225, front: true },
    { id: 'orange', x: .13, foot: .988, h: .175, front: true },
    { id: 'blue', x: .385, foot: .988, h: .16, front: true },
    { id: 'pink', x: .62, foot: .988, h: .16, front: true },
  ],
  landscape: [
    { id: 'grey', x: .925, foot: .985, h: .27, front: true },
    { id: 'orange', x: .075, foot: .985, h: .215, front: true },
    { id: 'blue', x: .2, foot: .985, h: .19, front: true },
    { id: 'pink', x: .795, foot: .985, h: .19, front: true },
  ],
  homeWide: [
    { id: 'grey', x: .885, foot: .86, h: .54 },
    { id: 'orange', x: .105, foot: .85, h: .41 },
    { id: 'blue', x: .235, foot: .975, h: .38, front: true },
    { id: 'pink', x: .765, foot: .975, h: .37, front: true },
  ],
  home: [
    { id: 'grey', x: .74, foot: .74, h: .35 },
    { id: 'orange', x: .25, foot: .72, h: .26 },
    { id: 'blue', x: .27, foot: .865, h: .24, front: true },
    { id: 'pink', x: .73, foot: .865, h: .23, front: true },
  ],
};
