/* Vastra — ghi hoạt động bằng GPS của điện thoại.

   Giới hạn của PWA: khi màn hình tắt hoặc app bị ẩn, iOS (và thường cả Android) NGỪNG gửi vị trí.
   Vì vậy khi ghi, app giữ màn hình sáng (Wake Lock) và có chế độ Khóa túi (màn đen, chống chạm nhầm).
   Nếu vẫn bị mất tín hiệu (lỡ bấm nút nguồn…), khi mở lại app sẽ nối thẳng từ điểm cuối tới điểm mới
   (cờ 2, "ước lượng") và thời gian vẫn tính đủ.

   Bản ghi đang dở được lưu vào IndexedDB vài giây một lần: app bị tắt giữa chừng thì mở lại vẫn tiếp tục được. */
'use strict';
const Recorder = (() => {
  const GAP_S = 20;           // không có vị trí quá 20 giây (khi đang ghi) → coi là mất tín hiệu
  let watchId = null, rec = null, lastFix = null, wakeLock = null, saveTimer = 0, tick = 0;
  const listeners = new Set();
  const emit = (what, data) => listeners.forEach(fn => { try { fn(what, data); } catch (e) { console.error(e); } });

  /* ---------- Vị trí ---------- */
  function watch() {
    if (watchId != null || !('geolocation' in navigator)) return;
    watchId = navigator.geolocation.watchPosition(onFix, onError,
      { enableHighAccuracy: true, maximumAge: 0, timeout: 30000 });
  }
  function unwatch() {
    if (watchId != null && !rec) { navigator.geolocation.clearWatch(watchId); watchId = null; lastFix = null; }
  }
  function onError(err) {
    // code 1: bị từ chối quyền; 2: không xác định được; 3: quá thời gian chờ (chờ tiếp)
    emit('gps-error', err.code);
    if (err.code === 1) { navigator.geolocation.clearWatch(watchId); watchId = null; }
  }

  function onFix(pos) {
    const c = pos.coords;
    lastFix = { lat: c.latitude, lon: c.longitude, acc: c.accuracy, alt: c.altitude, time: pos.timestamp || Date.now() };
    emit('fix', lastFix);
    if (!rec || rec.state !== 'recording') return;
    accept(lastFix);
  }

  function accept(f) {
    const settings = Store.settings, sp = Geo.sport(rec.type);
    const pts = rec.points, last = pts[pts.length - 1];
    const t = Math.round((f.time - rec.startedAt) / 100) / 10;
    const sinceLast = last ? t - last[2] : Infinity;
    // Độ chính xác kém: bỏ. Nếu đã lâu không có điểm tốt thì nới ngưỡng gấp đôi.
    const maxAcc = sinceLast > 30 ? settings.accuracy * 2 : settings.accuracy;
    if (f.acc > maxAcc) { emit('weak', f.acc); return; }
    const p = [Math.round(f.lat * 1e6) / 1e6, Math.round(f.lon * 1e6) / 1e6, t,
      f.alt == null || !isFinite(f.alt) ? null : Math.round(f.alt * 10) / 10, 0];
    if (!last) { p[4] = rec.nextFlag === 1 && pts.length ? 1 : 0; push(p); return; }
    if (t <= last[2]) return;
    let flag = rec.nextFlag || 0;
    if (!flag && sinceLast > GAP_S) flag = 2;
    const d = Geo.dist(last, p);
    if (!flag) {
      if (d / sinceLast > sp.maxSpeed * 1.5) return;                     // nhảy vị trí bất thường
      if (d < Math.max(3, f.acc * 0.4) && sinceLast < 10) return;        // đứng yên / nhiễu nhỏ
    }
    p[4] = flag;
    if (flag !== 1) rec.distance += d;
    if (flag === 2) { rec.gaps++; emit('gap', sinceLast); }
    push(p);
  }

  function push(p) {
    rec.nextFlag = 0;
    rec.points.push(p);
    checkSplit();
    scheduleSave();
    emit('point', p);
  }

  /* ---------- Thông báo mỗi km (giọng nói + rung) ---------- */
  function checkSplit() {
    const size = Geo.sport(rec.type).split, k = Math.floor(rec.distance / size);
    if (k <= rec.splitsAnnounced) return;
    rec.splitsAnnounced = k;
    const now = activeSeconds(), lapTime = now - (rec.lastSplitAt || 0);
    rec.lastSplitAt = now;
    if (navigator.vibrate) navigator.vibrate([200, 100, 200]);
    emit('split', { km: k * size / 1000, lapTime, total: now });
  }

  /* ---------- Thời gian ---------- */
  function activeSeconds() {
    if (!rec) return 0;
    const now = Date.now();
    const paused = rec.pausedMs + (rec.state === 'paused' ? now - rec.pausedAt : 0);
    return Math.max(0, (now - rec.startedAt - paused) / 1000);
  }
  // Pace / tốc độ hiện tại: trung bình ~30 giây gần nhất.
  function currentSpeed() {
    if (!rec || rec.state !== 'recording') return 0;
    const pts = rec.points;
    let d = 0, i = pts.length - 1;
    if (i < 1) return 0;
    const tEnd = pts[i][2];
    if ((Date.now() - rec.startedAt) / 1000 - tEnd > 15) return 0; // đã lâu không có điểm mới: coi như đứng yên
    for (; i > 0 && tEnd - pts[i - 1][2] <= 30; i--) {
      if (pts[i][4] === 1) break;
      d += Geo.dist(pts[i - 1], pts[i]);
    }
    const dt = tEnd - pts[i][2];
    return dt >= 5 ? d / dt : 0;
  }

  /* ---------- Giữ màn hình sáng ----------
     1. Wake Lock API (Android Chrome 84+, Safari 16.4+).
     2. iPhone dưới iOS 18.4: Wake Lock KHÔNG chạy trong app đã cài lên màn hình chính, và máy dưới 16.4 không có
        API này → phát lặp một video câm, đen, 64×64 (1,5 KB, nhúng sẵn — không đi qua mạng / service worker),
        cách NoSleep.js vẫn dùng: iOS không tắt màn hình khi đang phát video. */
  const IOS_VER = (() => {
    const ua = navigator.userAgent;
    const m = ua.match(/OS (\d+)_(\d+)[_ ].*like Mac OS X/) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1 && ua.match(/Version\/(\d+)\.(\d+)/));
    return m ? +m[1] + +m[2] / 100 : null;
  })();
  const NEED_VIDEO = IOS_VER != null ? IOS_VER < 18.04 : !('wakeLock' in navigator);
  const KEEP_AWAKE_MP4 = 'data:video/mp4;base64,AAAAIGZ0eXBpc29tAAACAGlzb21pc28yYXZjMW1wNDEAAAMkbW9vdgAAAGxtdmhkAAAAAAAAAAAAAAAAAAAD6AAAB9AAAQAAAQAAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAgAAAk90cmFrAAAAXHRraGQAAAADAAAAAAAAAAAAAAABAAAAAAAAB9AAAAAAAAAAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAABAAAAAAEAAAABAAAAAAAAkZWR0cwAAABxlbHN0AAAAAAAAAAEAAAfQAAAAAAABAAAAAAHHbWRpYQAAACBtZGhkAAAAAAAAAAAAAAAAAABAAAAAgABVxAAAAAAALWhkbHIAAAAAAAAAAHZpZGUAAAAAAAAAAAAAAABWaWRlb0hhbmRsZXIAAAABcm1pbmYAAAAUdm1oZAAAAAEAAAAAAAAAAAAAACRkaW5mAAAAHGRyZWYAAAAAAAAAAQAAAAx1cmwgAAAAAQAAATJzdGJsAAAAqnN0c2QAAAAAAAAAAQAAAJphdmMxAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAAAAEAAQABIAAAASAAAAAAAAAABAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAGP//AAAAMGF2Y0MBQsAK/+EAF2dCwAqmERCaEAAAAwAQAAADAEDxImEYAQAGaMhCA5LIAAAAFGJ0cnQAAAAAAAAKiAAAAAAAAAAYc3R0cwAAAAAAAAABAAAABAAAIAAAAAAUc3RzcwAAAAAAAAABAAAAAQAAABxzdHNjAAAAAAAAAAEAAAABAAAABAAAAAEAAAAkc3RzegAAAAAAAAAAAAAABAAAAoIAAAAKAAAACwAAAAsAAAAUc3RjbwAAAAAAAAABAAADVAAAAGF1ZHRhAAAAWW1ldGEAAAAAAAAAIWhkbHIAAAAAAAAAAG1kaXJhcHBsAAAAAAAAAAAAAAAALGlsc3QAAAAkqXRvbwAAABxkYXRhAAAAAQAAAABMYXZmNjMuMS4xMDIAAAAIZnJlZQAAAqptZGF0AAACZAYF//9g3EXpvebZSLeWLNgg2SPu73gyNjQgLSBjb3JlIDE2NSAtIEguMjY0L01QRUctNCBBVkMgY29kZWMgLSBDb3B5bGVmdCAyMDAzLTIwMjUgLSBodHRwOi8vd3d3LnZpZGVvbGFuLm9yZy94MjY0Lmh0bWwgLSBvcHRpb25zOiBjYWJhYz0wIHJlZj0xNiBkZWJsb2NrPTE6MDowIGFuYWx5c2U9MHgxOjB4MTMxIG1lPXVtaCBzdWJtZT0xMCBwc3k9MSBwc3lfcmQ9MS4wMDowLjAwIG1peGVkX3JlZj0xIG1lX3JhbmdlPTI0IGNocm9tYV9tZT0xIHRyZWxsaXM9MiA4eDhkY3Q9MCBjcW09MCBkZWFkem9uZT0yMSwxMSBmYXN0X3Bza2lwPTEgY2hyb21hX3FwX29mZnNldD0tMiB0aHJlYWRzPTEgbG9va2FoZWFkX3RocmVhZHM9MSBzbGljZWRfdGhyZWFkcz0wIG5yPTAgZGVjaW1hdGU9MSBpbnRlcmxhY2VkPTAgYmx1cmF5X2NvbXBhdD0wIGNvbnN0cmFpbmVkX2ludHJhPTAgYmZyYW1lcz0wIHdlaWdodHA9MCBrZXlpbnQ9MjUwIGtleWludF9taW49MiBzY2VuZWN1dD00MCBpbnRyYV9yZWZyZXNoPTAgcmNfbG9va2FoZWFkPTYwIHJjPWNyZiBtYnRyZWU9MSBjcmY9NDAuMCBxY29tcD0wLjYwIHFwbWluPTAgcXBtYXg9NjkgcXBzdGVwPTQgaXBfcmF0aW89MS40MCBhcT0xOjEuMDAAgAAAABZliIICnkxQABIHvvvrrrrrrrrrrrrwAAAABkGaHAU8IwAAAAdBmioBTwjAAAAAB0GaOwEvCMA=';
  let video = null;
  function playVideo() {
    if (!NEED_VIDEO) return;
    if (!video) {
      video = document.createElement('video');
      video.muted = true; video.loop = true; video.playsInline = true;
      video.setAttribute('muted', ''); video.setAttribute('playsinline', ''); video.setAttribute('webkit-playsinline', '');
      video.setAttribute('aria-hidden', 'true');
      video.style.cssText = 'position:fixed;left:0;bottom:0;width:1px;height:1px;opacity:.01;pointer-events:none;z-index:-1';
      video.src = KEEP_AWAKE_MP4;
      // iOS cũ có lúc vẫn tắt màn hình với video "loop": tự tua lại trước khi hết.
      video.addEventListener('timeupdate', () => { if (video.currentTime > 1.5) video.currentTime = Math.random() * 0.5; });
      document.body.appendChild(video);
    }
    const p = video.play();
    if (p && p.catch) p.catch(() => {});
  }
  // Gọi đồng bộ ngay trong lần chạm (Bắt đầu / Tiếp tục): iOS chỉ cho phát video khi có thao tác của người dùng.
  function lockScreenOn() {
    if (document.visibilityState !== 'visible') return;
    playVideo();
    if (!('wakeLock' in navigator) || wakeLock) return;
    navigator.wakeLock.request('screen').then(l => {
      wakeLock = l;
      l.addEventListener('release', () => { if (wakeLock === l) wakeLock = null; });
    }).catch(() => {});
  }
  function releaseScreen() {
    if (wakeLock) { wakeLock.release().catch(() => {}); wakeLock = null; }
    if (video) video.pause();
  }

  document.addEventListener('visibilitychange', () => {
    if (!rec) return;
    if (document.visibilityState === 'hidden') { saveNow(); return; }
    if (rec.state === 'recording') lockScreenOn();
    // Mở lại app: lấy vị trí ngay, và nếu đã lâu không có điểm thì điểm kế tiếp sẽ được đánh dấu "mất tín hiệu".
    watch();
  });

  /* ---------- Lưu bản đang ghi ---------- */
  function scheduleSave() { if (!saveTimer) saveTimer = setTimeout(saveNow, 4000); }
  function saveNow() {
    clearTimeout(saveTimer); saveTimer = 0;
    if (rec) DB.kvSet('rec', rec).catch(() => {});
  }

  /* ---------- Điều khiển ---------- */
  function start(type) {
    if (rec) return;
    rec = { id: Store.uuid(), type, startedAt: Date.now(), state: 'recording', points: [], distance: 0,
      pausedMs: 0, pausedAt: 0, nextFlag: 0, gaps: 0, splitsAnnounced: 0, lastSplitAt: 0, profile: Store.profile };
    watch();
    // Có vị trí tốt vừa xong thì dùng luôn làm điểm đầu.
    if (lastFix && Math.abs(Date.now() - lastFix.time) < 5000) accept({ ...lastFix, time: rec.startedAt });
    lockScreenOn();
    startTick();
    saveNow();
    emit('state', rec.state);
  }
  function pause() {
    if (!rec || rec.state !== 'recording') return;
    rec.state = 'paused'; rec.pausedAt = Date.now(); rec.nextFlag = 1;
    saveNow(); emit('state', rec.state);
  }
  function resume() {
    if (!rec || rec.state !== 'paused') return;
    rec.pausedMs += Date.now() - rec.pausedAt; rec.pausedAt = 0;
    rec.state = 'recording'; rec.nextFlag = 1;
    lockScreenOn();
    saveNow(); emit('state', rec.state);
  }
  function setType(type) { if (rec) { rec.type = type; saveNow(); } }

  // Kết thúc: trả về hoạt động (chưa lưu) hoặc null nếu quá ngắn.
  function finish() {
    if (!rec) return null;
    if (rec.state === 'paused') { rec.pausedMs += Date.now() - rec.pausedAt; }
    const r = rec;
    stopAll();
    if (r.points.length < 2) return null;
    return { id: r.id, type: r.type, source: 'gps', start: new Date(r.startedAt).toISOString(), points: r.points, name: '', notes: '' };
  }
  function discard() { stopAll(); }
  function stopAll() {
    rec = null;
    clearTimeout(saveTimer); saveTimer = 0;
    DB.kvDel('rec').catch(() => {});
    releaseScreen();
    clearInterval(tick); tick = 0;
    unwatch();
    emit('state', 'idle');
  }
  function startTick() { clearInterval(tick); tick = setInterval(() => emit('tick'), 1000); }

  // Mở app khi đang có bản ghi dở (app bị tắt, máy khởi động lại…): khôi phục và ghi tiếp.
  async function restore() {
    const r = await DB.kvGet('rec', null);
    if (!r || !r.startedAt || !Array.isArray(r.points)) return false;
    if (r.profile && r.profile !== Store.profile) return false;
    rec = r;
    if (rec.state === 'recording') rec.nextFlag = rec.points.length ? 2 : 0;
    watch(); startTick();
    if (rec.state === 'recording') lockScreenOn();
    emit('state', rec.state);
    return true;
  }

  return {
    watch, unwatch, start, pause, resume, finish, discard, restore, setType, activeSeconds, currentSpeed,
    on: fn => { listeners.add(fn); return () => listeners.delete(fn); },
    get rec() { return rec; }, get lastFix() { return lastFix; },
    get state() { return rec ? rec.state : 'idle'; },
    get screenLocked() { return !!wakeLock; },
    get wakeLockSupported() { return 'wakeLock' in navigator || NEED_VIDEO; },
    get keepAwakeMode() { return NEED_VIDEO ? 'video' : 'wakeLock' in navigator ? 'wakelock' : 'none'; },
    _onFix: onFix, // cho test: giả lập vị trí GPS
    _keepAwakeSrc: KEEP_AWAKE_MP4,
  };
})();
