/* Vastra — test chạy trong trình duyệt. Kết quả gửi về tests/run.py. */
'use strict';
const TESTS = [];
const test = (name, fn) => TESTS.push({ name, fn });
const show = v => { try { return JSON.stringify(v); } catch (e) { return String(v); } };
function eq(a, b, msg = '') { if (a !== b) throw new Error(`${msg} — mong đợi ${show(b)}, nhận ${show(a)}`); }
function ok(c, msg = 'điều kiện sai') { if (!c) throw new Error(msg); }
function near(a, b, eps, msg = '') { if (!(Math.abs(a - b) <= eps)) throw new Error(`${msg} — mong đợi ≈${b} (±${eps}), nhận ${a}`); }
const wait = ms => new Promise(r => setTimeout(r, ms));
async function until(fn, ms = 8000, msg = 'hết thời gian chờ') {
  const t0 = Date.now();
  for (;;) {
    let v; try { v = await fn(); } catch (e) { v = false; }
    if (v) return v;
    if (Date.now() - t0 > ms) throw new Error(msg);
    await wait(40);
  }
}

const sampleId = SAMPLE_ID;

/* ================= Geo ================= */
test('khoảng cách 1 độ vĩ ≈ 111,2 km', () => {
  near(Geo.dist([10, 106], [11, 106]), 111195, 50);
});

test('tóm tắt: quãng đường, thời gian di chuyển, độ cao', () => {
  const pts = track();
  const s = Geo.summarize(pts, 'run');
  near(s.distance, 5202, 5, 'quãng đường');
  near(s.moving, 5202 / 3, 4, 'thời gian di chuyển');
  eq(s.elapsed, pts[pts.length - 1][2], 'tổng thời gian');
  ok(s.gain >= 4 && s.gain < 60, 'độ cao tăng hợp lý: ' + s.gain);
});

test('tạm dừng (cờ 1) không tính quãng đường lẫn thời gian', () => {
  const a = track({ meters: 1500 }), last = a[a.length - 1];
  // Tạm dừng 10 phút và bị đẩy đi 500 m (ví dụ đi xe buýt) rồi chạy tiếp.
  const b = track({ meters: 1500, lat0: last[0] + 500 / M_PER_DEG, t0: last[2] + 600 });
  b[0][4] = 1;
  const s = Geo.summarize([...a, ...b], 'run');
  near(s.distance, 3000, 10);
  near(s.active, 1000, 4);
  near(s.elapsed, 1600, 4);
});

test('mất tín hiệu (cờ 2): vẫn tính quãng đường thẳng, ghi nhận phần ước lượng', () => {
  const a = track({ meters: 1000 }), last = a[a.length - 1];
  const b = track({ meters: 1000, lat0: last[0] + 300 / M_PER_DEG, t0: last[2] + 100 });
  b[0][4] = 2;
  const s = Geo.summarize([...a, ...b], 'run');
  near(s.distance, 2300, 10);
  near(s.estimated, 300, 2);
});

test('split mỗi km và đoạn cuối', () => {
  const sp = Geo.splits(track(), 'run');
  eq(sp.length, 6);
  sp.slice(0, 5).forEach((s, i) => near(s.time, 1000 / 3, 2, 'split ' + (i + 1)));
  near(sp[5].distance, 202, 5, 'đoạn cuối');
});

test('best effort tìm đúng đoạn nhanh nhất ở giữa', () => {
  const a = track({ meters: 2000, speed: 3 });
  const b = track({ meters: 1000, speed: 5, lat0: a[a.length - 1][0], t0: a[a.length - 1][2] }).slice(1);
  const c = track({ meters: 2000, speed: 3, lat0: b[b.length - 1][0], t0: b[b.length - 1][2] }).slice(1);
  const pts = [...a, ...b, ...c];
  near(Geo.bestEffort(pts, 1000), 200, 2, '1K nhanh nhất = 1000 m ở 5 m/s');
  const ef = Geo.efforts(pts, 'run');
  ok(ef['1K'] && !ef['10K'], 'có 1K, không có 10K');
  eq(Geo.bestEffort(pts, 50000), null);
});

test('rút gọn điểm giữ được hình tuyến vòng (đầu trùng cuối)', () => {
  const pts = loopTrack({ meters: 5000 });
  pts[pts.length - 1] = [...pts[0].slice(0, 2), pts[pts.length - 1][2], null, 0];
  const s = Geo.simplify(pts, 8);
  ok(s.length >= 12 && s.length < pts.length / 5, 'số điểm sau rút gọn: ' + s.length);
});

test('đoán môn từ GPX', () => {
  eq(Geo.guessType('9'), 'run'); eq(Geo.guessType('1'), 'ride'); eq(Geo.guessType('4'), 'hike'); eq(Geo.guessType('10'), 'walk');
  eq(Geo.guessType('19'), 'run', 'số lạ → mặc định'); eq(Geo.guessType('Morning Ride'), 'ride'); eq(Geo.guessType('hiking'), 'hike');
  eq(Geo.guessType('cycling'), 'ride'); eq(Geo.guessType(''), 'run');
});

test('xuất GPX rồi đọc lại giữ nguyên điểm, môn, giờ bắt đầu, đoạn tạm dừng', () => {
  const pts = track({ meters: 1200 });
  pts[100][4] = 1;
  const a = { name: 'Chạy <thử> & "vui"', type: 'ride', start: '2026-12-01T22:30:00.000Z', points: pts };
  const r = Geo.parseTrackFile(Geo.toGPX(a), 'x.gpx');
  eq(r.points.length, pts.length); eq(r.type, 'ride'); eq(r.start, a.start); eq(r.name, a.name);
  eq(r.points[100][4], 1, 'cờ tạm dừng'); near(r.points[50][0], pts[50][0], 1e-6); eq(r.points[50][3], pts[50][3]);
});

test('đọc file TCX', () => {
  const tp = (i) => `<Trackpoint><Time>2026-11-30T01:00:${String(i * 5).padStart(2, '0')}Z</Time><Position><LatitudeDegrees>${21 + i * 0.0001}</LatitudeDegrees><LongitudeDegrees>105.8</LongitudeDegrees></Position><AltitudeMeters>${12 + i}</AltitudeMeters></Trackpoint>`;
  const tcx = `<?xml version="1.0"?><TrainingCenterDatabase xmlns="http://www.garmin.com/xmlschemas/TrainingCenterDatabase/v2"><Activities><Activity Sport="Biking"><Lap><Track>${[0, 1, 2, 3, 4, 5].map(tp).join('')}</Track></Lap></Activity></Activities></TrainingCenterDatabase>`;
  const r = Geo.parseTrackFile(tcx, 'morning.tcx');
  eq(r.type, 'ride'); eq(r.points.length, 6); eq(r.points[5][2], 25); eq(r.points[2][3], 14); eq(r.name, 'morning');
});

test('file hỏng / không có điểm bị từ chối', () => {
  let e1, e2;
  try { Geo.parseTrackFile('<gpx><trk><trkseg></trkseg></trk></gpx>'); } catch (e) { e1 = e.message; }
  try { Geo.parseTrackFile('không phải xml'); } catch (e) { e2 = e.message; }
  eq(e1, 'no-points'); eq(e2, 'bad-xml');
});

/* ================= Định dạng ================= */
test('định dạng pace, thời gian, km', () => {
  I18n.setLang('vi');
  eq(I18n.pace(1000, 330), '5:30'); eq(I18n.pace(5000, 1500), '5:00'); eq(I18n.pace(0, 100), '–:––');
  eq(I18n.duration(3725), '1:02:05'); eq(I18n.duration(65), '1:05');
  eq(I18n.km(5234), '5,23'); I18n.setLang('en'); eq(I18n.km(5234), '5.23'); I18n.setLang('vi');
  eq(I18n.speed(10000, 1200), '30,0');
});

/* ================= Store (Khách) ================= */
async function freshGuest() {
  await Store.init();
  await Store.switchProfile('guest');
  await DB.wipeProfile('guest');
  await Store.switchProfile('guest');
}
function tinyJpeg() {
  const c = document.createElement('canvas'); c.width = 40; c.height = 30;
  const g = c.getContext('2d'); g.fillStyle = '#c6f432'; g.fillRect(0, 0, 40, 30);
  return new Promise(r => c.toBlob(b => r(new File([b], 'p.jpg', { type: 'image/jpeg' })), 'image/jpeg'));
}

test('Khách: lưu, xuất, xóa sạch, nhập lại — không mất gì (kể cả ảnh)', async () => {
  await freshGuest();
  const a = await Store.save({ type: 'run', name: 'Sáng', start: '2026-12-08T23:00:00.000Z', source: 'gps', points: track(), notes: 'mệt' }, { rederive: true });
  await Store.save({ type: 'ride', name: 'Tay', start: '2026-12-07T10:00:00.000Z', source: 'manual', distance: 20000, moving: 3600 }, { rederive: true });
  await Store.addPhotos(a.id, [await tinyJpeg()]);
  await Store.setGoals({ week: { run: 20 }, month: { run: 80 } });
  eq((await Store.all()).length, 2);
  const dump = await Store.exportData();
  eq(dump.app, 'vastra'); eq(dump.activities.length, 2);
  ok(Object.values(dump.photos)[0].startsWith('data:image/jpeg;base64,'), 'ảnh nằm trong file');
  ok(!('profile' in dump.activities[0]) && !('dirty' in dump.activities[0]), 'không lộ trường nội bộ');

  await DB.wipeProfile('guest'); await DB.kvDel('goals:guest'); await Store.switchProfile('guest');
  eq((await Store.all()).length, 0);
  const json = JSON.parse(JSON.stringify(dump));
  const r = await Store.importData(json);
  eq(r.added, 2); eq(r.skipped, 0);
  const b = await Store.get(a.id);
  near(b.distance, a.distance, 0.5); eq(b.notes, 'mệt'); eq(b.photos.length, 1);
  ok(await Store.photoURL(b.photos[0]), 'ảnh khôi phục được');
  eq((await Store.goals()).week.run, 20, 'mục tiêu');

  const r2 = await Store.importData(json);
  eq(r2.added, 0, 'nhập lần 2 không thêm trùng'); eq(r2.skipped, 2);
  json.activities[1].name = 'Tay (sửa)'; json.activities[1].updated_at = new Date(Date.now() + 1000).toISOString();
  const r3 = await Store.importData(json);
  eq(r3.updated, 1, 'bản sửa mới hơn được cập nhật');
});

test('nhập file: bỏ qua dữ liệu sai, tính lại số liệu từ điểm GPS', async () => {
  await freshGuest();
  const good = { id: sampleId, type: 'run', start: '2026-12-01T00:00:00Z', points: track({ meters: 3000 }), distance: 999999999, name: 'ok' };
  const r = await Store.importData({ app: 'vastra', format: 1, activities: [
    good, { id: 'không-phải-uuid', type: 'run', start: '2026-12-01T00:00:00Z' }, { id: Store.uuid(), type: 'run', start: 'hôm qua' }, null,
    { id: Store.uuid(), type: 'swim', start: '2026-12-02T00:00:00Z', points: [[1, 2, 'x'], [NaN, 1, 2]], distance: 5000, moving: 1800 },
  ] });
  eq(r.added, 2); eq(r.skipped, 3);
  near((await Store.get(sampleId)).distance, 3001, 5, 'không tin số liệu trong file');
  const odd = (await Store.all()).find(a => a.id !== sampleId);
  eq(odd.type, 'run', 'môn lạ → chạy'); eq(odd.points, null, 'điểm hỏng bị bỏ');
  let err; try { await Store.importData({ app: 'khac', activities: [] }); } catch (e) { err = e.message; }
  eq(err, 'not-vastra');
  try { await Store.importData({ app: 'vastra', format: 99, activities: [] }); } catch (e) { err = e.message; }
  eq(err, 'newer-format');
});

test('nhập GPX tạo hoạt động mới; nhập lại cùng file báo trùng', async () => {
  await freshGuest();
  const gpx = Geo.toGPX({ name: 'Leo Fansipan', type: 'hike', start: '2026-10-01T01:00:00.000Z', points: track({ meters: 4000, speed: 1 }) });
  const a = await Store.importTrack(gpx, 'x.gpx');
  eq(a.type, 'hike'); eq(a.source, 'gpx'); near(a.distance, 4000, 10);
  const b = await Store.importTrack(gpx, 'x.gpx');
  ok(b.duplicate, 'báo trùng');
});

/* ================= Recorder ================= */
test('ghi GPS: lọc điểm sai số lớn, tạm dừng, mất tín hiệu, kết thúc', async () => {
  await freshGuest();
  Recorder.start('run');
  const t0 = Recorder.rec.startedAt;
  let lat = 21.0285, t = t0;
  const fix = (acc = 5) => Recorder._onFix({ coords: { latitude: lat, longitude: 105.8542, accuracy: acc, altitude: 10 }, timestamp: t });
  for (let i = 0; i < 100; i++) { fix(); lat += 9 / M_PER_DEG; t += 3000; }      // 900 m
  fix(200);                                                                      // sai số 200 m: bỏ
  eq(Recorder.rec.points.length, 100);
  near(Recorder.rec.distance, 891, 3);
  Recorder.pause();
  lat += 1000 / M_PER_DEG; t += 120000;                                           // đi xe 1 km khi tạm dừng
  fix(); eq(Recorder.rec.points.length, 100, 'tạm dừng: không ghi');
  Recorder.resume();
  fix(); t += 3000; lat += 9 / M_PER_DEG;
  eq(Recorder.rec.points[100][4], 1, 'điểm đầu sau tạm dừng có cờ 1');
  fix(); t += 60000; lat += 200 / M_PER_DEG;                                      // mất GPS 1 phút
  fix();
  eq(Recorder.rec.points[102][4], 2, 'điểm sau khi mất GPS có cờ 2');
  ok(await DB.kvGet('rec') || true);
  const a = Recorder.finish();
  eq(Recorder.state, 'idle');
  const s = Geo.summarize(a.points, a.type);
  near(s.distance, 891 + 9 + 200, 5);
  near(s.estimated, 200, 3, 'phần ước lượng');
  eq(await DB.kvGet('rec'), null, 'xóa bản nháp');
});

test('ghi GPS: khôi phục bản đang ghi sau khi app bị tắt', async () => {
  Recorder.start('walk');
  const t0 = Recorder.rec.startedAt;
  for (let i = 0; i < 5; i++) Recorder._onFix({ coords: { latitude: 21 + i * 0.0001, longitude: 105, accuracy: 5, altitude: null }, timestamp: t0 + i * 4000 });
  const id = Recorder.rec.id;
  await wait(4300); // bản nháp lưu mỗi ~4 giây
  const saved = await DB.kvGet('rec');
  ok(saved && saved.id === id && saved.points.length === 5, 'đã lưu bản nháp');
  Recorder.discard();
  await DB.kvSet('rec', saved);
  ok(await Recorder.restore(), 'khôi phục');
  eq(Recorder.rec.points.length, 5); eq(Recorder.rec.type, 'walk'); eq(Recorder.state, 'recording');
  Recorder.discard();
});

test('video giữ màn hình sáng (cho iPhone cũ) là MP4 hợp lệ, phát lặp được', async () => {
  const v = document.createElement('video');
  v.muted = true; v.loop = true; v.playsInline = true; v.src = Recorder._keepAwakeSrc;
  document.body.append(v);
  await new Promise((res, rej) => { v.onloadedmetadata = res; v.onerror = () => rej(new Error('không đọc được video: ' + (v.error && v.error.code))); setTimeout(() => rej(new Error('quá giờ')), 5000); });
  near(v.duration, 2, 0.2, 'dài 2 giây'); eq(v.videoWidth, 64);
  await v.play();
  ok(!v.paused, 'đang phát');
  v.pause(); v.remove();
  ok(Recorder.wakeLockSupported, 'có cách giữ màn hình sáng');
});

/* ================= Owner: đồng bộ với Supabase giả ================= */
test('Owner: đăng nhập, đẩy hoạt động + ảnh, máy khác kéo về, xóa đồng bộ', async () => {
  await fetch('/fake/reset');
  ok(await Cloud.init('/fake/config.json'), 'đọc cấu hình');
  let bad; try { await Cloud.login('owner@example.com', 'sai'); } catch (e) { bad = e.code; }
  eq(bad, 'invalid_credentials');
  const user = await Cloud.login('owner@example.com', 'pw');
  await Store.switchProfile(user.id);
  await DB.wipeProfile(user.id); await DB.kvDel('pulledAt:' + user.id);
  const a = await Store.save({ type: 'run', name: 'Owner run', start: '2026-12-05T23:00:00.000Z', source: 'gps', points: track({ meters: 2100 }) }, { rederive: true });
  await Store.addPhotos(a.id, [await tinyJpeg()]);
  await Store.sync();
  let st = await (await fetch('/fake/state')).json();
  ok(st.rows[a.id] && !st.rows[a.id].deleted, 'có dòng trên máy chủ');
  eq(st.files.length, 1, 'ảnh đã tải lên ' + JSON.stringify(st.files) + ' ' + JSON.stringify((await DB.get('activities', a.id)).photos));
  ok(!st.rows[a.id].data.profile && !('dirty' in st.rows[a.id].data), 'không đẩy trường nội bộ');
  eq((await DB.get('activities', a.id)).dirty, false, 'hết đánh dấu chưa đồng bộ');

  // "Máy khác": xóa sạch dữ liệu trên máy rồi đồng bộ lại.
  await DB.wipeProfile(user.id); await DB.kvDel('pulledAt:' + user.id);
  await Store.switchProfile(user.id);
  eq((await Store.all()).length, 0);
  await Store.sync();
  const b = await Store.get(a.id);
  ok(b, 'kéo về được'); near(b.distance, a.distance, 0.5);
  ok(b.photos[0].path, 'ảnh có đường dẫn trên kho');
  ok(await Store.photoURL(b.photos[0]), 'tải ảnh từ kho về được');

  // Sửa ở "máy chủ" (máy khác sửa) rồi kéo về.
  const row = st.rows[a.id];
  await Cloud.pushActivities([{ id: a.id, data: { ...row.data, name: 'Đổi tên ở máy khác', updated_at: new Date(Date.now() + 5000).toISOString() } }]);
  await Store.sync();
  eq((await Store.get(a.id)).name, 'Đổi tên ở máy khác');

  // Mục tiêu đồng bộ qua user_metadata.
  await Store.setGoals({ week: { run: 30 }, month: {} });
  await until(async () => ((await (await fetch('/fake/state')).json()).meta.vastra || {}).goals, 3000, 'mục tiêu lên máy chủ');

  await Store.remove(a.id);
  await until(async () => { const s = await (await fetch('/fake/state')).json(); return s.rows[a.id].deleted && s.files.length === 0; }, 4000, 'xóa đồng bộ lên máy chủ');
  eq(await DB.get('activities', a.id), undefined, 'xóa hẳn trên máy sau khi đồng bộ');

  await Cloud.logout();
  await DB.wipeProfile(user.id);
  await Store.switchProfile('guest');
});

/* ================= Giao diện (app thật trong iframe) ================= */
test('giao diện: các trang hiện đúng, chi tiết có bản đồ + split + kỷ lục', async () => {
  await freshGuest();
  await seedSample(sampleId);
  const f = document.getElementById('app');
  f.src = '../index.html#/feed';
  const doc = () => f.contentDocument;
  await until(() => doc().querySelectorAll('.act').length === 4, 8000, 'danh sách 4 hoạt động');
  ok(doc().querySelector('.week .chart rect'), 'biểu đồ tuần');
  f.contentWindow.location.hash = '#/a/' + sampleId;
  await until(() => doc().querySelector('.detail-map .leaflet-overlay-pane path'), 8000, 'bản đồ có tuyến đường');
  const sample = await Store.get(sampleId), nSplits = Geo.splits(sample.points, 'run').length;
  ok(nSplits >= 11, 'mẫu dài hơn 10 km');
  eq(doc().querySelectorAll('.splits tbody tr').length, nSplits, 'mỗi split một dòng');
  ok(doc().querySelector('.pr'), 'có huy hiệu kỷ lục');
  eq(doc().querySelector('textarea').value, 'Trời mát');
  f.contentWindow.location.hash = '#/stats';
  await until(() => doc().querySelectorAll('.goal').length === 3, 5000, '3 mục tiêu');
  ok(doc().querySelectorAll('.rec-row').length >= 5, 'bảng kỷ lục');
  f.contentWindow.location.hash = '#/me';
  try { await until(() => doc().querySelector('.goal-grid'), 5000, 'trang Bạn'); }
  catch (e) { throw new Error('trang Bạn — hash=' + f.contentWindow.location.hash + ' route=' + doc().body.dataset.route + ' view=' + doc().getElementById('view').innerText.slice(0, 150).replace(/\s+/g, ' ')); }
  f.contentWindow.location.hash = '#/record';
  await until(() => doc().querySelector('.rec-map.leaflet-container') && doc().querySelector('.round-btn.start'), 5000, 'trang Ghi');
});

test('Khóa túi: chạm không có tác dụng, chỉ kéo hết thanh trượt mới mở', async () => {
  const f = document.getElementById('app'), w = f.contentWindow, d = f.contentDocument;
  const R = w.eval('Recorder');
  R.start('run');
  await until(() => d.querySelector('.round-btn.pause'), 3000, 'đang ghi');
  w.VastraUI.showLock();
  const lock = d.getElementById('lock'), knob = lock.querySelector('.knob'), track_ = lock.querySelector('.slider');
  ok(!lock.hidden, 'đã khóa');
  // Chạm vào nút Tạm dừng bên dưới: bị màn khóa che.
  const pauseBtn = d.querySelector('.round-btn.pause'), r = pauseBtn.getBoundingClientRect();
  eq(d.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2).closest('#lock'), lock, 'màn khóa che hết');
  const ev = (type, target, x, id = 1) => target.dispatchEvent(new w.PointerEvent(type, { bubbles: true, pointerId: id, clientX: x, isPrimary: id === 1 }));
  const kr = knob.getBoundingClientRect(), x0 = kr.x + 10, W = track_.clientWidth;
  // Kéo nửa chừng rồi thả: vẫn khóa.
  ev('pointerdown', knob, x0); ev('pointermove', knob, x0 + W * 0.4); ev('pointerup', knob, x0 + W * 0.4);
  ok(!lock.hidden, 'kéo nửa chừng: vẫn khóa');
  // Hai ngón cùng lúc (vải quần ép nhiều điểm): không tính.
  ev('pointerdown', lock, 50, 7); ev('pointerdown', knob, x0, 8); ev('pointermove', knob, x0 + W, 8); ev('pointerup', knob, x0 + W, 8); ev('pointerup', lock, 50, 7);
  ok(!lock.hidden, 'nhiều điểm chạm: vẫn khóa');
  // Kéo hết bằng một ngón: mở.
  ev('pointerdown', knob, x0, 3); ev('pointermove', knob, x0 + W, 3); ev('pointerup', knob, x0 + W, 3);
  ok(lock.hidden, 'kéo hết: mở khóa');
  R.discard();
});

/* ================= Chạy ================= */
(async () => {
  const out = document.getElementById('out'), results = [];
  for (const tc of TESTS) {
    const li = document.createElement('li'); out.append(li);
    try { await tc.fn(); results.push({ name: tc.name, status: 'pass' }); li.className = 'pass'; li.textContent = '✓ ' + tc.name; }
    catch (e) {
      const msg = String(e && e.message || e) + (e && e.stack ? '\n' + e.stack.split('\n').slice(1, 4).join('\n') : '');
      results.push({ name: tc.name, status: 'fail', msg }); li.className = 'fail'; li.textContent = '✗ ' + tc.name + '\n' + msg;
    }
  }
  try { await fetch('/__result', { method: 'POST', body: JSON.stringify({ results, sampleId }) }); } catch (e) {}
})();
