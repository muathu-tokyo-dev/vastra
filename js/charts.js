/* Vastra — biểu đồ SVG tự vẽ (cột, vùng độ cao, hình tuyến đường thu nhỏ). Không dùng thư viện. */
'use strict';
const Charts = (() => {
  const NS = 'http://www.w3.org/2000/svg';
  const el = (name, attrs = {}, parent) => {
    const e = document.createElementNS(NS, name);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  };

  /* Biểu đồ cột. data: [{ label, value, title?, highlight? }]. Chỉ ghi nhãn trục X cho một số cột để không chồng chữ. */
  function bars(data, { height = 160, format = v => v, labelEvery = 1 } = {}) {
    const W = 320, H = height, top = 18, bottom = 22, n = Math.max(1, data.length);
    const max = Math.max(1e-9, ...data.map(d => d.value));
    const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, class: 'chart bars', role: 'img' });
    const slot = W / n, bw = Math.max(2, Math.min(28, slot * 0.62));
    el('line', { x1: 0, x2: W, y1: H - bottom + 0.5, y2: H - bottom + 0.5, class: 'axis' }, svg);
    const peak = data.reduce((b, d, i) => (d.value > (data[b] || { value: -1 }).value ? i : b), 0);
    data.forEach((d, i) => {
      const h = d.value > 0 ? Math.max(2, (H - top - bottom) * d.value / max) : 0;
      const x = i * slot + (slot - bw) / 2, y = H - bottom - h;
      if (h) {
        const r = el('rect', { x, y, width: bw, height: h, rx: Math.min(4, bw / 3), class: d.highlight ? 'bar hl' : 'bar' }, svg);
        const tt = el('title', {}, r); tt.textContent = d.title || `${d.label}: ${format(d.value)}`;
      }
      if (i % labelEvery === 0 || i === n - 1) {
        const tx = el('text', { x: x + bw / 2, y: H - 6, class: 'lbl', 'text-anchor': 'middle' }, svg);
        tx.textContent = d.label;
      }
      if (i === peak && d.value > 0) {
        const tx = el('text', { x: Math.min(W - 4, Math.max(4, x + bw / 2)), y: y - 5, class: 'val', 'text-anchor': i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle' }, svg);
        tx.textContent = format(d.value);
      }
    });
    return svg;
  }

  /* Biểu đồ độ cao theo quãng đường. xs (m), ys (m). */
  function area(xs, ys, { height = 120, fmtX = v => v, fmtY = v => v } = {}) {
    const W = 320, H = height, top = 10, bottom = 20, left = 34;
    const pts = xs.map((x, i) => [x, ys[i]]).filter(p => p[1] != null);
    const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, class: 'chart area', role: 'img' });
    if (pts.length < 2) return svg;
    const x0 = pts[0][0], x1 = pts[pts.length - 1][0] || 1;
    let y0 = Math.min(...pts.map(p => p[1])), y1 = Math.max(...pts.map(p => p[1]));
    if (y1 - y0 < 20) { const m = (y0 + y1) / 2; y0 = m - 10; y1 = m + 10; }
    const X = x => left + (W - left - 4) * (x - x0) / (x1 - x0 || 1);
    const Y = y => top + (H - top - bottom) * (1 - (y - y0) / (y1 - y0));
    // Giảm số điểm khi vẽ: tối đa ~300.
    const step = Math.max(1, Math.floor(pts.length / 300));
    const ps = pts.filter((_, i) => i % step === 0 || i === pts.length - 1);
    const line = ps.map((p, i) => `${i ? 'L' : 'M'}${X(p[0]).toFixed(1)},${Y(p[1]).toFixed(1)}`).join('');
    el('path', { d: `${line}L${X(ps[ps.length - 1][0]).toFixed(1)},${H - bottom}L${X(ps[0][0]).toFixed(1)},${H - bottom}Z`, class: 'fill' }, svg);
    el('path', { d: line, class: 'stroke' }, svg);
    [[y1, Y(y1)], [y0, Y(y0)]].forEach(([v, y]) => {
      const tx = el('text', { x: left - 4, y: y + 4, class: 'lbl', 'text-anchor': 'end' }, svg);
      tx.textContent = fmtY(v);
    });
    [[x0, 'start'], [x1, 'end']].forEach(([v, anchor]) => {
      const tx = el('text', { x: X(v), y: H - 5, class: 'lbl', 'text-anchor': anchor }, svg);
      tx.textContent = fmtX(v);
    });
    return svg;
  }

  /* Hình tuyến đường thu nhỏ cho danh sách (không cần tải bản đồ). */
  function route(points, { size = 72 } = {}) {
    const svg = el('svg', { viewBox: `0 0 ${size} ${size}`, class: 'route-thumb', 'aria-hidden': 'true' });
    if (!points || points.length < 2) return svg;
    const lat0 = points[0][0], k = Math.cos(lat0 * Math.PI / 180);
    const xs = points.map(p => p[1] * k), ys = points.map(p => -p[0]);
    const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
    const span = Math.max(maxX - minX, maxY - minY) || 1e-9, pad = 6, s = (size - pad * 2) / span;
    const ox = pad + (size - pad * 2 - (maxX - minX) * s) / 2, oy = pad + (size - pad * 2 - (maxY - minY) * s) / 2;
    const step = Math.max(1, Math.floor(points.length / 200));
    let d = '';
    points.forEach((p, i) => {
      if (i % step && i !== points.length - 1 && !p[4]) return;
      d += `${!d || p[4] === 1 ? 'M' : 'L'}${(ox + (xs[i] - minX) * s).toFixed(1)},${(oy + (ys[i] - minY) * s).toFixed(1)}`;
    });
    el('path', { d, class: 'route-line' }, svg);
    return svg;
  }

  return { bars, area, route };
})();
