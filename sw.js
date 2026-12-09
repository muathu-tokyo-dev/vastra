// Vastra — lưu giao diện app để mở được khi không có mạng, và lưu tạm ô bản đồ đã xem.
// Khi sửa code: tăng VERSION ở đây VÀ số ?v=… trong index.html (+ APP_VERSION) để máy tải bản mới.
//
// Lưu ý: Vastra và Giai Điệu cùng tên miền github.io nên DÙNG CHUNG bộ nhớ đệm (Cache Storage).
// Vì vậy chỉ xóa các bộ đệm có tiền tố "vastra-", và nếu bộ đệm bị app khác xóa mất thì tự nạp lại khi có mạng.
const VERSION = 2;
const CACHE = 'vastra-v' + VERSION;
const TILES = 'vastra-tiles';
const TILE_LIMIT = 1500;
const ASSETS = ['./', 'index.html', 'manifest.json', 'supabase/config.json',
  ...['style.css', 'vendor/leaflet/leaflet.css', 'vendor/leaflet/leaflet.js',
    ...['i18n', 'geo', 'db', 'cloud', 'store', 'charts', 'recorder', 'app'].map(f => `js/${f}.js`)].map(f => `${f}?v=${VERSION}`),
  'icons/logo.svg', 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS)));
});
self.addEventListener('message', e => { if (e.data === 'skip') self.skipWaiting(); });

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith('vastra-v') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // Ô bản đồ: dùng bản đã lưu nếu có (xem lại tuyến đường khi offline), không thì tải và lưu lại.
  if (url.hostname === 'tile.openstreetmap.org') {
    e.respondWith(caches.open(TILES).then(async c => {
      const hit = await c.match(req);
      if (hit) return hit;
      const res = await fetch(req);
      if (res.ok && res.type === 'cors') { c.put(req, res.clone()); trim(c); }
      return res;
    }).catch(() => fetch(req)));
    return;
  }
  if (url.origin !== location.origin) return;

  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).then(res => { putCopy('index.html', res); return res; })
      .catch(() => caches.match('index.html').then(r => r || caches.match('./'))));
    return;
  }
  // Cấu hình Supabase: mạng trước, mất mạng thì bản đã lưu.
  if (url.pathname.endsWith('/supabase/config.json')) {
    e.respondWith(fetch(req).then(res => { putCopy('supabase/config.json', res); return res; })
      .catch(() => caches.match('supabase/config.json')));
    return;
  }
  // File của app: bộ đệm trước; nếu thiếu (bị xóa) thì tải và lưu lại.
  e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(res => {
    if (res.ok && ASSETS.some(a => url.pathname.endsWith('/' + a.split('?')[0]) && url.search === (a.split('?')[1] ? '?' + a.split('?')[1] : ''))) putCopy(req, res);
    return res;
  })));
});

function putCopy(key, res) {
  if (!res || !res.ok) return;
  const copy = res.clone();
  caches.open(CACHE).then(c => c.put(key, copy)).catch(() => {});
}

let trimming = false;
async function trim(c) {
  if (trimming) return;
  trimming = true;
  try {
    const keys = await c.keys();
    for (let i = 0; i < keys.length - TILE_LIMIT; i++) await c.delete(keys[i]);
  } finally { trimming = false; }
}
