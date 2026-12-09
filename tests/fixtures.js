/* Dữ liệu mẫu dùng chung cho tests.js và shot.html. */
'use strict';
/* Tuyến đường giả: đi thẳng lên phía bắc, mỗi `step` giây một điểm, tốc độ `speed` m/s. */
const M_PER_DEG = 111194.9;
function track({ meters = 5200, speed = 3, step = 3, lat0 = 21.0285, lon0 = 105.8542, ele = true, t0 = 0 } = {}) {
  const pts = [], n = Math.round(meters / (speed * step));
  for (let i = 0; i <= n; i++) {
    pts.push([lat0 + i * speed * step / M_PER_DEG, lon0, t0 + i * step, ele ? Math.round((10 + 5 * Math.sin(i / 20)) * 10) / 10 : null, 0]);
  }
  return pts;
}
/* Tuyến đường vòng (giống chạy quanh hồ), có chút uốn lượn. */
function loopTrack({ meters = 10000, speed = 3, step = 3, lat0 = 21.0545, lon0 = 105.8195, t0 = 0 } = {}) {
  const pts = [], n = Math.round(meters / (speed * step)), r = meters / (2 * Math.PI), k = Math.cos(lat0 * Math.PI / 180);
  for (let i = 0; i <= n; i++) {
    const a = 2 * Math.PI * i / n, rr = r * (1 + 0.12 * Math.sin(5 * a));
    pts.push([lat0 + rr * Math.sin(a) / M_PER_DEG, lon0 + (rr * Math.cos(a) - r) / (M_PER_DEG * k), t0 + i * step, Math.round((8 + 6 * Math.sin(3 * a)) * 10) / 10, 0]);
  }
  return pts;
}
const SAMPLE_ID = '0f8e4f8c-1b2a-4c3d-9e8f-123456789abc';

// 4 hoạt động trong tuần này + mục tiêu, cho hồ sơ Khách (Store đã init).
async function seedSample(id = SAMPLE_ID) {
  await Store.importData({ app: 'vastra', format: 1, activities: [
    { id, type: 'run', name: 'Chạy Hồ Tây', start: new Date(Date.now() - 3600e3).toISOString(), points: loopTrack({ meters: 10300, speed: 3.1 }), notes: 'Trời mát' },
    { id: Store.uuid(), type: 'run', name: 'Chạy nhẹ', start: new Date(Date.now() - 2 * 86400e3).toISOString(), points: track({ meters: 5100, speed: 2.8, lat0: 21.05 }) },
    { id: Store.uuid(), type: 'ride', name: 'Đạp xe cuối tuần', start: new Date(Date.now() - 4 * 86400e3).toISOString(), points: loopTrack({ meters: 32000, speed: 7, step: 5, lat0: 21.03, lon0: 105.85 }) },
    { id: Store.uuid(), type: 'walk', name: 'Đi bộ', start: new Date(Date.now() - 5 * 86400e3).toISOString(), distance: 3200, moving: 2400 },
  ] });
  await Store.setGoals({ week: { run: 25, ride: 50 }, month: { run: 100 } });
}
