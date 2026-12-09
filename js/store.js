/* Vastra — dữ liệu của app: hoạt động, ảnh, mục tiêu, cài đặt; đồng bộ Owner ↔ Supabase; xuất / nhập file.

   Khách: mọi thứ chỉ nằm trên máy (IndexedDB). Xóa dữ liệu trình duyệt / gỡ app là mất —
   muốn giữ thì Xuất file JSON, sau này Nhập lại (gộp, không ghi đè hoạt động đang có).
   Owner: vẫn lưu trên máy trước (ghi GPS không cần mạng), rồi đồng bộ lên Supabase khi có mạng. */
'use strict';
const Store = (() => {
  const FORMAT = 1;
  let profile = 'guest', cache = null, syncing = null;
  const listeners = new Set();
  const emit = what => listeners.forEach(fn => { try { fn(what); } catch (e) { console.error(e); } });

  const uuid = () => (crypto.randomUUID ? crypto.randomUUID()
    : ([1e7] + -1e3 + -4e3 + -8e3 + -1e11).replace(/[018]/g, c => (c ^ crypto.getRandomValues(new Uint8Array(1))[0] & 15 >> c / 4).toString(16)));
  const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const nowISO = () => new Date().toISOString();

  /* ---------- Cài đặt chung của máy (không theo hồ sơ) ---------- */
  const DEFAULT_SETTINGS = { lang: null, theme: 'dark', autoLock: 15, voice: false, accuracy: 30, sport: 'run' };
  let settings = { ...DEFAULT_SETTINGS };
  async function loadSettings() { settings = { ...DEFAULT_SETTINGS, ...(await DB.kvGet('settings', {})) }; return settings; }
  async function setSetting(k, v) { settings[k] = v; await DB.kvSet('settings', settings); emit('settings'); }

  /* ---------- Hồ sơ ---------- */
  async function init() {
    await DB.open();
    await loadSettings();
    profile = Cloud.loggedIn && Cloud.user && Cloud.user.id ? Cloud.user.id : 'guest';
    cache = null;
  }
  const isOwner = () => profile !== 'guest';
  async function switchProfile(p) { profile = p; cache = null; emit('profile'); emit('activities'); }

  /* ---------- Hoạt động ---------- */
  async function all() {
    if (!cache) {
      const rows = await DB.byIndex('activities', 'profile', profile);
      cache = rows.filter(a => !a.deleted).sort((a, b) => (b.start || '').localeCompare(a.start || ''));
    }
    return cache;
  }
  async function get(id) {
    const a = await DB.get('activities', id);
    return a && a.profile === profile && !a.deleted ? a : null;
  }

  // Tính lại các số liệu từ điểm GPS (không tin số liệu trong file nhập vào).
  function derive(a) {
    if (a.points && a.points.length >= 2) {
      const s = Geo.summarize(a.points, a.type);
      Object.assign(a, { distance: s.distance, moving: s.moving, elapsed: s.elapsed, gain: s.gain,
        maxSpeed: s.maxSpeed, estimated: s.estimated, efforts: Geo.efforts(a.points, a.type) });
    } else {
      a.points = null;
      a.efforts = {};
      if (!a.elapsed || a.elapsed < a.moving) a.elapsed = a.moving;
    }
    return a;
  }

  async function save(a, { touch = true, rederive = false } = {}) {
    a.profile = profile;
    if (!a.id) a.id = uuid();
    if (!a.created_at) a.created_at = nowISO();
    if (!a.photos) a.photos = [];
    if (rederive || a.efforts == null) derive(a);
    if (touch) a.updated_at = nowISO();
    if (isOwner()) a.dirty = true;
    await DB.put('activities', a);
    cache = null; emit('activities');
    if (profile === 'guest') persistStorage();
    else sync().catch(() => {});
    return a;
  }

  async function remove(id) {
    const a = await get(id);
    if (!a) return;
    const photos = await DB.byIndex('photos', 'activityId', id);
    for (const p of photos) await DB.del('photos', p.id);
    if (isOwner()) {
      const paths = (a.photos || []).map(p => p.path).filter(Boolean);
      if (paths.length) await queuePhotoDeletes(paths);
      await DB.put('activities', { id, profile, deleted: true, dirty: true, updated_at: nowISO() });
      sync().catch(() => {});
    } else await DB.del('activities', id);
    cache = null; emit('activities');
  }

  /* ---------- Ảnh (thu nhỏ còn tối đa 1600px, JPEG) ---------- */
  function resizeImage(file, max = 1600, quality = 0.82) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file), img = new Image();
      img.onload = () => {
        const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
        const c = document.createElement('canvas');
        c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        c.toBlob(b => b ? resolve(b) : reject(new Error('encode')), 'image/jpeg', quality);
      };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('bad-image')); };
      img.src = url;
    });
  }
  async function addPhotos(activityId, files) {
    const added = [];
    for (const f of files) {
      const blob = await resizeImage(f);
      const id = uuid();
      await DB.put('photos', { id, profile, activityId, blob });
      added.push({ id });
    }
    const a = await get(activityId);
    if (!a) return;
    a.photos = [...(a.photos || []), ...added];
    await save(a);
  }
  async function removePhoto(activityId, photoId) {
    const a = await get(activityId);
    if (!a) return;
    const ph = a.photos.find(p => p.id === photoId);
    a.photos = a.photos.filter(p => p.id !== photoId);
    await DB.del('photos', photoId);
    if (ph && ph.path) await queuePhotoDeletes([ph.path]);
    await save(a);
  }
  const urlCache = new Map();
  async function photoURL(ph) {
    if (urlCache.has(ph.id)) return urlCache.get(ph.id);
    let rec = await DB.get('photos', ph.id), blob = rec && rec.blob;
    if (!blob && ph.path && isOwner()) {
      blob = await Cloud.downloadPhoto(ph.path);
      const a = (await all()).find(x => (x.photos || []).some(p => p.id === ph.id));
      await DB.put('photos', { id: ph.id, profile, activityId: a ? a.id : '', blob });
    }
    if (!blob) return null;
    const u = URL.createObjectURL(blob);
    urlCache.set(ph.id, u);
    return u;
  }
  async function queuePhotoDeletes(paths) {
    const q = await DB.kvGet('photoDeletes:' + profile, []);
    await DB.kvSet('photoDeletes:' + profile, [...new Set([...q, ...paths])]);
  }

  /* ---------- Mục tiêu (km) theo môn ---------- */
  const DEFAULT_GOALS = { week: { run: 0, ride: 0, walk: 0, hike: 0 }, month: { run: 0, ride: 0, walk: 0, hike: 0 } };
  async function goals() {
    const g = await DB.kvGet('goals:' + profile, null);
    return { week: { ...DEFAULT_GOALS.week, ...(g && g.week) }, month: { ...DEFAULT_GOALS.month, ...(g && g.month) }, updated_at: g && g.updated_at };
  }
  async function setGoals(g) {
    g.updated_at = nowISO();
    await DB.kvSet('goals:' + profile, g);
    emit('goals');
    if (isOwner()) Cloud.setMeta({ goals: g }).catch(() => DB.kvSet('goalsDirty:' + profile, true));
  }

  /* ---------- Đồng bộ Owner ↔ Supabase ---------- */
  /* Các yêu cầu đồng bộ xếp hàng: không bao giờ chạy hai lượt cùng lúc. Gọi nhiều lần trong khi một lượt
     đang chạy thì chỉ chạy thêm ĐÚNG MỘT lượt sau đó (gộp lại). */
  let queue = Promise.resolve(), next = null;
  function sync() {
    if (!isOwner() || !Cloud.ready || !Cloud.loggedIn) return Promise.resolve(false);
    if (next) return next;
    const run = queue.then(() => { next = null; return sync0(); });
    next = run;
    queue = run.catch(() => {});
    return run;
  }
  function sync0() {
    return (syncing = (async () => {
      emit('sync:start');
      try {
        const me = profile;
        // 1. Đẩy lên: ảnh mới trước, rồi các hoạt động đã sửa / xóa trên máy này.
        const rows = await DB.byIndex('activities', 'profile', me);
        const dirty = rows.filter(a => a.dirty);
        for (const a of dirty) {
          if (a.deleted) continue;
          const paths = {};
          for (const ph of a.photos || []) {
            if (ph.path) continue;
            const rec = await DB.get('photos', ph.id);
            if (!rec) continue;
            ph.path = paths[ph.id] = await Cloud.uploadPhoto(a.id, ph.id, rec.blob);
          }
          // Ghi đường dẫn ảnh vào bản MỚI NHẤT trên máy (có thể vừa được sửa trong lúc tải ảnh lên).
          if (Object.keys(paths).length) await DB.update('activities', a.id, cur => {
            if (!cur || cur.deleted) return undefined;
            return { ...cur, photos: (cur.photos || []).map(p => (paths[p.id] && !p.path ? { ...p, path: paths[p.id] } : p)) };
          });
        }
        const pushed = dirty.map(a => ({ id: a.id, deleted: !!a.deleted, data: a.deleted ? { id: a.id, updated_at: a.updated_at } : clean(a) }));
        for (let i = 0; i < pushed.length; i += 20) await Cloud.pushActivities(pushed.slice(i, i + 20));
        for (const a of dirty) {
          // Chỉ đánh dấu "đã đồng bộ" nếu không bị sửa tiếp trong lúc đang đẩy (bị sửa thì lần sau đẩy tiếp).
          await DB.update('activities', a.id, cur => {
            if (!cur || cur.updated_at !== a.updated_at) return undefined;
            return cur.deleted ? null : { ...cur, dirty: false };
          });
        }
        const pd = await DB.kvGet('photoDeletes:' + me, []);
        if (pd.length) { await Cloud.removePhotos(pd); await DB.kvSet('photoDeletes:' + me, []); }

        // 2. Kéo về: các dòng đã đổi kể từ lần trước. Bản trên máy mới hơn và chưa đẩy thì giữ bản trên máy.
        const since = await DB.kvGet('pulledAt:' + me, null);
        // Lùi mốc 10 giây để không sót dòng được ghi đúng lúc lần trước đang tải (tải lại vài dòng cũng vô hại).
        const sinceMs = since ? Date.parse(since.replace(/(\.\d{3})\d+/, '$1')) : NaN; // Safari không đọc được 6 chữ số phần giây
        const remote = await Cloud.pullActivities(isFinite(sinceMs) ? new Date(sinceMs - 10000).toISOString() : null);
        let last = since;
        for (const r of remote) {
          if (!last || r.server_at > last) last = r.server_at;
          const incoming = r.deleted ? null : sanitize(r.data);
          if (!r.deleted && !incoming) continue;
          const remoteAt = (r.data && r.data.updated_at) || '';
          let removed = false;
          await DB.update('activities', r.id, cur => {
            if (cur && cur.profile !== me) return undefined;                                 // mã trùng hồ sơ khác: bỏ
            if (cur && cur.dirty && (cur.updated_at || '') > remoteAt) return undefined;     // bản trên máy mới hơn
            if (r.deleted) { removed = !!cur; return cur ? null : undefined; }
            // Giữ ảnh đang chờ tải lên (chưa có trên máy chủ) của bản trên máy.
            const pending = cur ? (cur.photos || []).filter(p => !p.path && !incoming.photos.some(q => q.id === p.id)) : [];
            return { ...incoming, photos: [...incoming.photos, ...pending], profile: me, dirty: false };
          });
          if (removed) for (const p of await DB.byIndex('photos', 'activityId', r.id)) await DB.del('photos', p.id);
        }
        if (last !== since) await DB.kvSet('pulledAt:' + me, last);

        // 3. Mục tiêu.
        try {
          if (await DB.kvGet('goalsDirty:' + me, false)) {
            await Cloud.setMeta({ goals: await goals() }); await DB.kvDel('goalsDirty:' + me);
          } else {
            const m = await Cloud.getMeta();
            const local = await goals();
            if (m && m.goals && (m.goals.updated_at || '') > (local.updated_at || '')) { await DB.kvSet('goals:' + me, m.goals); emit('goals'); }
          }
        } catch (e) {}

        await DB.kvSet('syncedAt:' + me, nowISO());
        cache = null; emit('activities');
        emit('sync:ok');
        return true;
      } catch (e) {
        emit({ type: 'sync:error', error: e });
        throw e;
      } finally { syncing = null; }
    })());
  }

  // Bản sạch để đưa lên mạng / xuất file: bỏ các trường chỉ dùng trên máy.
  function clean(a) {
    const { profile: _p, dirty: _d, ...rest } = a;
    return { ...rest, photos: (a.photos || []).map(p => (p.path ? { id: p.id, path: p.path } : { id: p.id })) };
  }

  /* Kiểm tra và làm sạch một hoạt động đọc từ file / từ mạng. Trả về null nếu không hợp lệ. */
  function sanitize(x) {
    if (!x || typeof x !== 'object' || typeof x.id !== 'string' || !UUID_RE.test(x.id)) return null;
    const type = Geo.SPORTS[x.type] ? x.type : 'run';
    const start = typeof x.start === 'string' && isFinite(Date.parse(x.start)) ? new Date(x.start).toISOString() : null;
    if (!start) return null;
    const str = (v, n) => (typeof v === 'string' ? v.slice(0, n) : '');
    const numv = (v, max) => (typeof v === 'number' && isFinite(v) && v >= 0 ? Math.min(v, max) : 0);
    let points = null;
    if (Array.isArray(x.points) && x.points.length >= 2) {
      points = [];
      for (const p of x.points) {
        if (!Array.isArray(p) || p.length < 3) continue;
        const [lat, lon, t, e, f] = p;
        if (![lat, lon, t].every(v => typeof v === 'number' && isFinite(v))) continue;
        if (Math.abs(lat) > 90 || Math.abs(lon) > 180) continue;
        points.push([lat, lon, t, typeof e === 'number' && isFinite(e) ? e : null, f === 1 || f === 2 ? f : 0]);
      }
      if (points.length < 2) points = null;
    }
    const photos = Array.isArray(x.photos) ? x.photos.filter(p => p && typeof p.id === 'string' && UUID_RE.test(p.id))
      .map(p => (typeof p.path === 'string' && /^[0-9a-f-]{36}\/photos\/[0-9a-f-]{36}\/[0-9a-f-]{36}\.jpg$/i.test(p.path) ? { id: p.id, path: p.path } : { id: p.id })) : [];
    const a = {
      id: x.id.toLowerCase(), type, start,
      name: str(x.name, 200), notes: str(x.notes, 5000),
      source: ['gps', 'gpx', 'manual'].includes(x.source) ? x.source : (points ? 'gpx' : 'manual'),
      points, photos,
      distance: numv(x.distance, 1e7), moving: numv(x.moving, 1e7), elapsed: numv(x.elapsed, 1e7),
      gain: numv(x.gain, 1e5), maxSpeed: numv(x.maxSpeed, 100), estimated: numv(x.estimated, 1e7),
      created_at: typeof x.created_at === 'string' ? x.created_at : nowISO(),
      updated_at: typeof x.updated_at === 'string' ? x.updated_at : nowISO(),
    };
    return derive(a);
  }

  /* ---------- Xuất / nhập ---------- */
  const blobToDataURL = b => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => rej(r.error); r.readAsDataURL(b); });
  async function dataURLToBlob(u) { return (await fetch(u)).blob(); }

  async function exportData({ photos = true } = {}) {
    const acts = await all();
    const out = { app: 'vastra', format: FORMAT, exported_at: nowISO(), activities: acts.map(clean), goals: await goals(), photos: {} };
    if (photos) {
      for (const a of acts) for (const ph of a.photos || []) {
        try {
          let rec = await DB.get('photos', ph.id), blob = rec && rec.blob;
          if (!blob && ph.path && isOwner()) blob = await Cloud.downloadPhoto(ph.path);
          if (blob) out.photos[ph.id] = await blobToDataURL(blob);
        } catch (e) { /* ảnh lỗi: bỏ qua, vẫn xuất phần còn lại */ }
      }
    }
    return out;
  }

  /* Gộp dữ liệu từ file JSON đã xuất: thêm hoạt động mới; hoạt động trùng mã thì giữ bản sửa sau cùng.
     Trả về { added, updated, skipped }. */
  async function importData(json) {
    if (!json || json.app !== 'vastra' || !Array.isArray(json.activities)) throw new Error('not-vastra');
    if (json.format > FORMAT) throw new Error('newer-format');
    const res = { added: 0, updated: 0, skipped: 0 };
    const pics = json.photos && typeof json.photos === 'object' ? json.photos : {};
    for (const raw of json.activities) {
      const a = sanitize(raw);
      if (!a) { res.skipped++; continue; }
      const cur = await DB.get('activities', a.id);
      if (cur && cur.profile !== profile) { res.skipped++; continue; } // mã trùng với hồ sơ khác trên máy: bỏ qua
      if (cur && !cur.deleted && (cur.updated_at || '') >= a.updated_at) { res.skipped++; continue; }
      const keep = [];
      for (const ph of a.photos) {
        const u = pics[ph.id];
        if (typeof u === 'string' && /^data:image\/(jpeg|png|webp);base64,/.test(u)) {
          try { await DB.put('photos', { id: ph.id, profile, activityId: a.id, blob: await dataURLToBlob(u) }); } catch (e) { continue; }
          keep.push(isOwner() ? ph : { id: ph.id });
        } else if (ph.path && isOwner()) keep.push(ph);
      }
      a.photos = keep;
      a.profile = profile;
      if (isOwner()) a.dirty = true;
      await DB.put('activities', a);
      cur && !cur.deleted ? res.updated++ : res.added++;
    }
    if (json.goals && json.goals.week) {
      const g = await goals();
      if (!g.updated_at || (json.goals.updated_at || '') > g.updated_at) {
        const pick = o => Object.fromEntries(Object.keys(DEFAULT_GOALS.week).map(k => [k, Math.max(0, +((o || {})[k]) || 0)]));
        await setGoals({ week: pick(json.goals.week), month: pick(json.goals.month) });
      }
    }
    cache = null; emit('activities');
    if (isOwner()) sync().catch(() => {}); else persistStorage();
    return res;
  }

  // Tạo hoạt động mới từ file GPX / TCX.
  async function importTrack(text, filename) {
    const t = Geo.parseTrackFile(text, filename);
    const start = t.start || new Date().toISOString();
    const dup = (await all()).find(a => a.start === start && a.source === 'gpx');
    if (dup) return { duplicate: dup };
    return save({ type: t.type, name: t.name, start, source: 'gpx', points: t.points, notes: '' }, { rederive: true });
  }

  // Sau khi Owner đăng nhập: chép các hoạt động của Khách trên máy này vào tài khoản.
  async function guestCount() { return (await DB.byIndex('activities', 'profile', 'guest')).filter(a => !a.deleted).length; }
  async function adoptGuest() {
    const rows = (await DB.byIndex('activities', 'profile', 'guest')).filter(a => !a.deleted);
    for (const a of rows) {
      const photos = await DB.byIndex('photos', 'activityId', a.id);
      for (const p of photos) { p.profile = profile; await DB.put('photos', p); }
      a.profile = profile; a.dirty = true; a.updated_at = nowISO();
      await DB.put('activities', a);
    }
    cache = null; emit('activities');
    sync().catch(() => {});
    return rows.length;
  }

  // Xin trình duyệt đừng tự xóa dữ liệu của Khách khi máy thiếu bộ nhớ.
  let persisted = false;
  function persistStorage() {
    if (persisted || !navigator.storage || !navigator.storage.persist) return;
    persisted = true;
    navigator.storage.persist().catch(() => {});
  }

  return {
    init, all, get, save, remove, derive, addPhotos, removePhoto, photoURL, goals, setGoals, sync,
    exportData, importData, importTrack, guestCount, adoptGuest, switchProfile, sanitize, uuid,
    get profile() { return profile; }, isOwner,
    get settings() { return settings; }, setSetting,
    on: fn => { listeners.add(fn); return () => listeners.delete(fn); },
    get syncing() { return !!syncing; },
  };
})();
