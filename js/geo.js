/* Vastra — tính toán thuần (không đụng giao diện, không đụng mạng): khoảng cách, thời gian di chuyển,
   độ cao, split theo km, thành tích tốt nhất (1K, 5K…), đọc / ghi file GPX và TCX.

   Một điểm GPS lưu gọn dạng mảng: [vĩ độ, kinh độ, giây kể từ lúc bắt đầu, độ cao (m) hoặc null, cờ]
     cờ 0: điểm bình thường
     cờ 1: điểm đầu tiên sau khi TẠM DỪNG — không tính quãng đường / thời gian từ điểm trước tới điểm này
     cờ 2: điểm đầu tiên sau khi MẤT TÍN HIỆU (khóa máy, chuyển app…) — vẫn tính quãng đường theo đường thẳng,
           vẽ nét đứt trên bản đồ, đánh dấu "ước lượng". */
'use strict';
const Geo = (() => {
  const R = 6371008.8; // bán kính Trái Đất trung bình (m)
  const rad = d => d * Math.PI / 180;

  function dist(a, b) {
    const dLat = rad(b[0] - a[0]), dLon = rad(b[1] - a[1]);
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[0])) * Math.cos(rad(b[0])) * Math.sin(dLon / 2) ** 2;
    return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
  }

  const SPORTS = {
    run:  { pace: true,  minSpeed: 0.6, maxSpeed: 12, split: 1000 },
    walk: { pace: true,  minSpeed: 0.3, maxSpeed: 6,  split: 1000 },
    hike: { pace: true,  minSpeed: 0.2, maxSpeed: 6,  split: 1000 },
    ride: { pace: false, minSpeed: 1.0, maxSpeed: 30, split: 5000 },
  };
  const sport = type => SPORTS[type] || SPORTS.run;

  // Các mốc "thành tích tốt nhất" (best effort), tính trên từng hoạt động.
  const EFFORTS = {
    run:  [[1000, '1K'], [5000, '5K'], [10000, '10K'], [21097.5, 'HM'], [42195, 'FM']],
    walk: [[1000, '1K'], [5000, '5K'], [10000, '10K']],
    hike: [[1000, '1K'], [5000, '5K'], [10000, '10K']],
    ride: [[5000, '5K'], [10000, '10K'], [20000, '20K'], [40000, '40K'], [100000, '100K']],
  };

  /* Dòng thời gian của hoạt động: quãng đường cộng dồn D[i] và thời gian hoạt động cộng dồn T[i]
     (không tính lúc tạm dừng) tại mỗi điểm. Dùng cho split, best effort, biểu đồ. */
  function timeline(points) {
    const n = points.length, D = new Float64Array(n), T = new Float64Array(n);
    for (let i = 1; i < n; i++) {
      const p = points[i], q = points[i - 1];
      if (p[4] === 1) { D[i] = D[i - 1]; T[i] = T[i - 1]; continue; }
      D[i] = D[i - 1] + dist(q, p);
      T[i] = T[i - 1] + Math.max(0, p[2] - q[2]);
    }
    return { D, T };
  }

  // Độ cao tăng: bỏ dao động nhỏ hơn ngưỡng (GPS đo độ cao rất nhiễu).
  function elevation(points, threshold = 4) {
    let gain = 0, loss = 0, ref = null, min = Infinity, max = -Infinity;
    for (const p of points) {
      const e = p[3];
      if (e == null || !isFinite(e)) continue;
      if (e < min) min = e;
      if (e > max) max = e;
      if (ref == null) { ref = e; continue; }
      if (e - ref >= threshold) { gain += e - ref; ref = e; }
      else if (ref - e >= threshold) { loss += ref - e; ref = e; }
    }
    return { gain, loss, min: isFinite(min) ? min : null, max: isFinite(max) ? max : null };
  }

  /* Tóm tắt một hoạt động từ các điểm GPS.
     moving: thời gian thực sự di chuyển (bỏ lúc đứng yên) — như cách các app chạy bộ tính pace. */
  function summarize(points, type) {
    const sp = sport(type);
    let distance = 0, active = 0, moving = 0, maxSpeed = 0, estimated = 0;
    for (let i = 1; i < points.length; i++) {
      const p = points[i], q = points[i - 1];
      if (p[4] === 1) continue;
      const dt = Math.max(0, p[2] - q[2]), dd = dist(q, p);
      distance += dd; active += dt;
      if (p[4] === 2) estimated += dd;
      if (dt > 0) {
        const v = dd / dt;
        if (v >= sp.minSpeed || p[4] === 2) moving += dt;
        if (p[4] !== 2 && dt >= 2 && v <= sp.maxSpeed && v > maxSpeed) maxSpeed = v;
      }
    }
    const el = elevation(points);
    return {
      distance: Math.round(distance * 10) / 10,
      moving: Math.round(moving), active: Math.round(active),
      elapsed: points.length ? Math.round(points[points.length - 1][2] - points[0][2]) : 0,
      maxSpeed: Math.round(maxSpeed * 100) / 100,
      gain: Math.round(el.gain), elevMin: el.min, elevMax: el.max,
      estimated: Math.round(estimated),
    };
  }

  // Thời gian (nội suy) khi quãng đường cộng dồn đạt mốc d, tìm từ chỉ số j trở đi.
  function timeAt(D, T, d, j) {
    while (j < D.length && D[j] < d) j++;
    if (j >= D.length) return null;
    if (j === 0) return { t: T[0], j };
    const span = D[j] - D[j - 1], f = span > 0 ? (d - D[j - 1]) / span : 0;
    return { t: T[j - 1] + f * (T[j] - T[j - 1]), j };
  }

  // Split theo mỗi `size` mét (chạy bộ: mỗi km). Split cuối có thể ngắn hơn.
  function splits(points, type, size) {
    size = size || sport(type).split;
    if (points.length < 2) return [];
    const { D, T } = timeline(points), total = D[D.length - 1], out = [];
    let prevT = 0, prevD = 0, j = 0, prevE = elevAt(points, 0);
    for (let k = 1; k * size <= total + 1e-6; k++) {
      const r = timeAt(D, T, k * size, j); if (!r) break;
      j = r.j;
      const e = elevAt(points, j);
      out.push({ distance: size, time: r.t - prevT, elev: e != null && prevE != null ? e - prevE : null });
      prevT = r.t; prevD = k * size; prevE = e;
    }
    const rest = total - prevD;
    if (rest >= 50) {
      const e = elevAt(points, points.length - 1);
      out.push({ distance: rest, time: T[T.length - 1] - prevT, elev: e != null && prevE != null ? e - prevE : null });
    }
    return out;
  }
  function elevAt(points, i) {
    for (let k = i; k >= 0; k--) if (points[k][3] != null) return points[k][3];
    for (let k = i + 1; k < points.length; k++) if (points[k][3] != null) return points[k][3];
    return null;
  }

  /* Thời gian nhanh nhất để đi hết quãng d trong một hoạt động (cửa sổ trượt, O(n)).
     Trả về giây, hoặc null nếu hoạt động ngắn hơn d. */
  function bestEffort(points, d) {
    if (points.length < 2) return null;
    const { D, T } = timeline(points), n = D.length;
    if (D[n - 1] < d) return null;
    let best = Infinity, j = 0;
    for (let i = 0; i < n; i++) {
      const target = D[i] + d;
      if (target > D[n - 1]) break;
      if (j < i) j = i;
      while (j < n && D[j] < target) j++;
      if (j >= n) break;
      const span = D[j] - D[j - 1], f = span > 0 ? (target - D[j - 1]) / span : 0;
      const t = T[j - 1] + f * (T[j] - T[j - 1]) - T[i];
      if (t > 0 && t < best) best = t;
    }
    return isFinite(best) ? Math.round(best) : null;
  }
  function efforts(points, type) {
    const out = {};
    for (const [d, label] of EFFORTS[type] || []) {
      const t = bestEffort(points, d);
      if (t != null) out[label] = t;
    }
    return out;
  }

  // Giảm số điểm để vẽ nhanh (Douglas–Peucker xấp xỉ theo mét). Giữ nguyên các điểm có cờ.
  function simplify(points, tol = 3) {
    if (points.length <= 2) return points.slice();
    const keep = new Uint8Array(points.length); keep[0] = keep[points.length - 1] = 1;
    points.forEach((p, i) => { if (p[4]) { keep[i] = 1; if (i) keep[i - 1] = 1; } });
    const k = Math.cos(rad(points[0][0])) * 111320, m = 110540;
    const xy = p => [p[1] * k, p[0] * m];
    const stack = [[0, points.length - 1]];
    while (stack.length) {
      const [a, b] = stack.pop();
      if (b - a < 2) continue;
      const A = xy(points[a]), B = xy(points[b]), dx = B[0] - A[0], dy = B[1] - A[1], L = Math.hypot(dx, dy);
      let worst = -1, idx = -1;
      for (let i = a + 1; i < b; i++) {
        const P = xy(points[i]);
        // Đầu và cuối trùng nhau (tuyến vòng): đo khoảng cách tới điểm đầu thay vì tới đường thẳng.
        const dd = L < 1e-6 ? Math.hypot(P[0] - A[0], P[1] - A[1]) : Math.abs(dy * P[0] - dx * P[1] + B[0] * A[1] - B[1] * A[0]) / L;
        if (dd > worst) { worst = dd; idx = i; }
      }
      if (worst > tol) { keep[idx] = 1; stack.push([a, idx], [idx, b]); }
    }
    return points.filter((_, i) => keep[i]);
  }

  /* ---------- Đọc file GPX / TCX ---------- */
  // Strava ghi loại hoạt động trong GPX bằng số: 1 đạp xe, 4 leo núi, 9 chạy bộ, 10 đi bộ.
  const TYPE_CODES = { 1: 'ride', 4: 'hike', 9: 'run', 10: 'walk' };
  const TYPE_WORDS = [
    [/run|chạy|jog/i, 'run'], [/bik|cycl|ride|đạp/i, 'ride'],
    [/hik|leo|trek/i, 'hike'], [/walk|đi bộ|đi-bo/i, 'walk'],
  ];
  function guessType(s, fallback = 'run') {
    s = String(s || '').trim();
    if (!s) return fallback;
    if (/^\d+$/.test(s)) return TYPE_CODES[s] || fallback;
    for (const [re, t] of TYPE_WORDS) if (re.test(s)) return t;
    return fallback;
  }
  const num = s => { const v = parseFloat(s); return isFinite(v) ? v : null; };
  const childText = (el, name) => {
    for (const c of el.children) if (c.localName === name) return c.textContent;
    return null;
  };
  const byName = (root, name) => Array.from(root.getElementsByTagNameNS('*', name));

  function parseTrackFile(text, filename = '') {
    const doc = new DOMParser().parseFromString(text, 'application/xml');
    if (doc.getElementsByTagName('parsererror').length) throw new Error('bad-xml');
    const root = doc.documentElement.localName.toLowerCase();
    let raw = [], name = '', type = '';
    if (root === 'gpx') {
      const trk = byName(doc, 'trk')[0];
      name = trk ? childText(trk, 'name') || '' : '';
      type = trk ? childText(trk, 'type') || '' : '';
      const segs = byName(doc, 'trkseg');
      const lists = segs.length ? segs.map(s => byName(s, 'trkpt')) : [byName(doc, 'rtept')];
      lists.forEach((pts, si) => pts.forEach((pt, i) => raw.push({
        lat: num(pt.getAttribute('lat')), lon: num(pt.getAttribute('lon')),
        ele: num(childText(pt, 'ele')), time: childText(pt, 'time'), seg: si > 0 && i === 0,
      })));
      if (!name) { const md = byName(doc, 'metadata')[0]; if (md) name = childText(md, 'name') || ''; }
    } else if (root === 'trainingcenterdatabase') {
      const act = byName(doc, 'Activity')[0];
      type = act ? act.getAttribute('Sport') || '' : '';
      const notes = act && childText(act, 'Notes'); if (notes) name = notes;
      byName(doc, 'Lap').forEach(lap => byName(lap, 'Track').forEach((trk, ti) => byName(trk, 'Trackpoint').forEach((tp, i) => {
        const pos = byName(tp, 'Position')[0];
        if (!pos) return;
        raw.push({ lat: num(childText(pos, 'LatitudeDegrees')), lon: num(childText(pos, 'LongitudeDegrees')),
          ele: num(childText(tp, 'AltitudeMeters')), time: childText(tp, 'Time'), seg: raw.length > 0 && i === 0 && ti > 0 });
      })));
    } else throw new Error('unknown-format');

    raw = raw.filter(p => p.lat != null && p.lon != null && Math.abs(p.lat) <= 90 && Math.abs(p.lon) <= 180);
    if (raw.length < 2) throw new Error('no-points');
    const t0 = raw[0].time ? Date.parse(raw[0].time) : NaN;
    const timed = isFinite(t0);
    const points = raw.map((p, i) => {
      const t = timed && p.time ? (Date.parse(p.time) - t0) / 1000 : (timed ? null : i);
      return [round6(p.lat), round6(p.lon), t, p.ele == null ? null : Math.round(p.ele * 10) / 10, p.seg ? 1 : 0];
    }).filter(p => p[2] != null);
    // GPX thường có khoảng trống khi đồng hồ tự tạm dừng: khoảng > 60 giây coi như tạm dừng.
    for (let i = 1; i < points.length; i++) if (!points[i][4] && points[i][2] - points[i - 1][2] > 60) points[i][4] = 1;
    const base = filename.replace(/\.[^.]+$/, '');
    return { points, name: (name || '').trim() || base, type: guessType(type, guessType(base)), start: timed ? new Date(t0).toISOString() : null, timed };
  }
  const round6 = v => Math.round(v * 1e6) / 1e6;

  /* ---------- Ghi file GPX (để mở bằng app khác hoặc tải lên nơi khác) ---------- */
  const esc = s => String(s).replace(/[<>&"']/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' })[c]);
  const GPX_TYPE = { run: 'running', ride: 'cycling', walk: 'walking', hike: 'hiking' };
  function toGPX(a) {
    const t0 = Date.parse(a.start);
    const segs = [];
    for (const p of a.points || []) {
      if (!segs.length || p[4] === 1) segs.push([]);
      segs[segs.length - 1].push(p);
    }
    const pt = p => `      <trkpt lat="${p[0]}" lon="${p[1]}">${p[3] != null ? `<ele>${p[3]}</ele>` : ''}<time>${new Date(t0 + p[2] * 1000).toISOString()}</time></trkpt>`;
    return `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="Vastra" xmlns="http://www.topografix.com/GPX/1/1">
  <metadata><name>${esc(a.name || '')}</name><time>${new Date(t0).toISOString()}</time></metadata>
  <trk>
    <name>${esc(a.name || '')}</name>
    <type>${GPX_TYPE[a.type] || 'running'}</type>
${segs.map(s => `    <trkseg>\n${s.map(pt).join('\n')}\n    </trkseg>`).join('\n')}
  </trk>
</gpx>
`;
  }

  return { dist, sport, SPORTS, EFFORTS, timeline, elevation, summarize, splits, bestEffort, efforts, simplify, parseTrackFile, guessType, toGPX };
})();
if (typeof module !== 'undefined') module.exports = Geo;
