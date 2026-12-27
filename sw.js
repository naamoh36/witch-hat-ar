// ไฟล์ใหญ่ที่ไม่เปลี่ยน: ใช้จากเครื่องก่อน / โค้ดของเว็บ: ใช้ของใหม่จากเน็ตก่อน เน็ตหลุดค่อยใช้ที่เก็บไว้
const CACHE = 'witchhat-v6'; // เปลี่ยนเลขเมื่อเปลี่ยนรูปใน assets
const HEAVY = ['https://cdn.jsdelivr.net/npm/@mediapipe/', 'https://storage.googleapis.com/mediapipe-models/', 'https://fonts.gstatic.com/', new URL('assets/', self.registration.scope).href];
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('witchhat-') && k !== CACHE) await caches.delete(k);
  await self.clients.claim();
})()));
const keep = async (req, res) => {
  if (res.ok) { try { await (await caches.open(CACHE)).put(req, res); } catch { /* พื้นที่เต็ม: ใช้จากเน็ตต่อไป */ } }
};
self.addEventListener('fetch', (e) => {
  const { request: req } = e, url = req.url;
  if (req.method !== 'GET') return;
  const heavy = HEAVY.some((h) => url.startsWith(h));
  if (!heavy && !url.startsWith(self.registration.scope) && !url.startsWith('https://fonts.googleapis.com/')) return;
  e.respondWith((async () => {
    const saved = await (await caches.open(CACHE)).match(req);
    if (heavy && saved) return saved;
    try {
      // โค้ดของเว็บ: ถามเซิร์ฟเวอร์เสมอ อัปเดตแล้วเห็นทันที
      const own = !heavy && url.startsWith(self.registration.scope);
      const res = own ? await fetch(url, { cache: 'no-cache' }) : await fetch(req);
      e.waitUntil(keep(req, res.clone()));
      return res;
    } catch (err) { if (saved) return saved; throw err; }
  })());
});
