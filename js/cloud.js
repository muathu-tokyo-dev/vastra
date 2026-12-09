/* Vastra — kết nối Supabase cho Owner: đăng nhập, đồng bộ hoạt động, ảnh, mục tiêu.
   Gọi thẳng REST API bằng fetch, không cần thư viện supabase-js (giống Giai Điệu).

   Bảo mật: app chỉ có KHÓA CÔNG KHAI (supabase/config.json). Bảng vastra_activities và kho ảnh "vastra"
   đều riêng tư: chỉ tài khoản đã đăng nhập mới đọc / ghi được dữ liệu của chính mình (supabase/setup.sql).
   Lưu ý: Vastra và Giai Điệu cùng tên miền github.io nên dùng chung localStorage — khóa ở đây
   có tiền tố "vastra_" để không đụng nhau. */
'use strict';
const Cloud = (() => {
  const SESSION_KEY = 'vastra_session';
  let cfg = null, session = null, refreshing = null;

  class CloudError extends Error {
    constructor(status, message, code = '') { super(message); this.status = status; this.code = code; }
  }

  function loadSession() {
    try { session = JSON.parse(localStorage.getItem(SESSION_KEY) || 'null'); } catch (e) { session = null; }
  }
  function setSession(s) {
    if (s) {
      const exp = s.expires_at ? s.expires_at * 1000 : Date.now() + (s.expires_in || 3600) * 1000;
      session = { access: s.access_token, refresh: s.refresh_token, exp,
        user: { id: s.user && s.user.id, email: s.user && s.user.email } };
      localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    } else {
      session = null; localStorage.removeItem(SESSION_KEY);
    }
  }

  // Chỉ nhận Supabase qua HTTPS và khóa CÔNG KHAI; lỡ dán khóa bí mật thì từ chối dùng.
  function safeConfig(c) {
    if (!c || typeof c.url !== 'string' || typeof c.publishableKey !== 'string') return false;
    let u; try { u = new URL(c.url); } catch (e) { return false; }
    const local = u.hostname === '127.0.0.1' || u.hostname === 'localhost';
    if (u.protocol !== 'https:' && !(u.protocol === 'http:' && local)) return false;
    if (/^sb_secret_/i.test(c.publishableKey) || jwtRole(c.publishableKey) === 'service_role') return false;
    if (c.bucket != null && !/^[a-z0-9_-]{1,63}$/.test(c.bucket)) return false;
    return true;
  }
  function jwtRole(k) {
    try { return JSON.parse(atob(k.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).role; } catch (e) { return null; }
  }

  async function init(url = 'supabase/config.json') {
    loadSession();
    try {
      const r = await fetch(url, { cache: 'no-cache' });
      if (r.ok) { const c = await r.json(); if (safeConfig(c)) cfg = { bucket: 'vastra', ...c, url: c.url.replace(/\/$/, '') }; }
    } catch (e) { /* offline, chưa có bản lưu: vẫn dùng được dữ liệu trên máy */ }
    return !!cfg;
  }

  async function parseError(res) {
    let msg = res.statusText || ('HTTP ' + res.status), code = '';
    try {
      const j = await res.json();
      msg = j.msg || j.message || j.error_description || j.error || msg;
      code = String(j.code || j.error_code || j.error || '');
    } catch (e) {}
    return new CloudError(res.status, msg, code);
  }

  async function call(method, path, { body, blob, headers = {}, auth = true, raw = false, retry = true } = {}) {
    if (!cfg) throw new CloudError(0, 'no-config', 'no_config');
    const h = { apikey: cfg.publishableKey, ...headers };
    if (auth) h.Authorization = 'Bearer ' + await accessToken();
    let payload = blob;
    if (body !== undefined) { h['Content-Type'] = 'application/json'; payload = JSON.stringify(body); }
    let res;
    try { res = await fetch(cfg.url + path, { method, headers: h, body: payload, cache: 'no-store' }); }
    catch (e) { throw new CloudError(0, 'offline', 'offline'); }
    if (!res.ok) {
      const err = await parseError(res);
      if (auth && retry && session && (err.status === 401 || (err.status < 500 && /jwt|token/i.test(err.message)))) {
        await refresh(true);
        return call(method, path, { body, blob, headers, auth, raw, retry: false });
      }
      throw err;
    }
    if (raw) return res;
    const txt = await res.text();
    return txt ? JSON.parse(txt) : null;
  }

  async function accessToken() {
    if (!session) throw new CloudError(401, 'not-logged-in', 'not_logged_in');
    if (Date.now() > session.exp - 60000) await refresh();
    return session.access;
  }

  // Refresh token chỉ dùng được một lần: không cho hai yêu cầu xin token mới cùng lúc.
  function refresh(force) {
    if (refreshing) return refreshing;
    if (!force && session && Date.now() <= session.exp - 60000) return Promise.resolve();
    refreshing = (async () => {
      try {
        if (!session) throw new CloudError(401, 'not-logged-in', 'not_logged_in');
        setSession(await call('POST', '/auth/v1/token?grant_type=refresh_token',
          { body: { refresh_token: session.refresh }, auth: false }));
      } catch (e) {
        if (e.status === 400 || e.status === 401 || e.status === 403) {
          setSession(null);
          throw new CloudError(401, 'session-expired', 'session_expired');
        }
        throw e; // lỗi mạng: giữ phiên, thử lại sau
      } finally { refreshing = null; }
    })();
    return refreshing;
  }

  async function login(email, password) {
    try {
      setSession(await call('POST', '/auth/v1/token?grant_type=password', { body: { email, password }, auth: false }));
    } catch (e) {
      if (e.status === 400 || e.status === 401) throw new CloudError(e.status, 'bad-credentials', 'invalid_credentials');
      throw e;
    }
    return session.user;
  }
  async function logout() {
    try { if (session) await call('POST', '/auth/v1/logout?scope=local', { retry: false }); } catch (e) {}
    setSession(null);
  }

  /* ---------- Hoạt động ----------
     Mỗi dòng: id, owner, data (toàn bộ hoạt động dạng JSON), deleted, server_at (máy chủ tự ghi giờ mỗi lần sửa).
     Kéo về: chỉ các dòng có server_at mới hơn lần đồng bộ trước. */
  async function pullActivities(since) {
    const out = [], page = 200;
    for (;;) {
      const q = `/rest/v1/vastra_activities?select=id,data,deleted,server_at&order=server_at.asc,id.asc&limit=${page}&offset=${out.length}`
        + (since ? `&server_at=gt.${encodeURIComponent(since)}` : '');
      const batch = await call('GET', q);
      out.push(...batch);
      if (batch.length < page) return out;
    }
  }
  async function pushActivities(rows) {
    if (!rows.length) return;
    await call('POST', '/rest/v1/vastra_activities?on_conflict=id', {
      body: rows.map(r => ({ id: r.id, data: r.data, deleted: !!r.deleted })),
      headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
    });
  }

  /* ---------- Ảnh: kho riêng tư "vastra", đường dẫn <owner>/photos/<hoạt động>/<ảnh>.jpg ---------- */
  const objectPath = p => p.split('/').map(encodeURIComponent).join('/');
  const photoPath = (activityId, photoId) => `${session.user.id}/photos/${activityId}/${photoId}.jpg`;
  async function uploadPhoto(activityId, photoId, blob) {
    const path = photoPath(activityId, photoId);
    await call('POST', `/storage/v1/object/${cfg.bucket}/${objectPath(path)}`,
      { blob, headers: { 'Content-Type': 'image/jpeg', 'x-upsert': 'true', 'cache-control': '3600' } });
    return path;
  }
  async function downloadPhoto(path) {
    const res = await call('GET', `/storage/v1/object/authenticated/${cfg.bucket}/${objectPath(path)}`, { raw: true });
    return res.blob();
  }
  // Trả về số file thực sự bị xóa (Supabase trả 200 kèm danh sách rỗng nếu không xóa được gì, không báo lỗi).
  async function removePhotos(paths) {
    const ps = paths.filter(Boolean);
    if (!ps.length) return 0;
    const r = await call('DELETE', `/storage/v1/object/${cfg.bucket}`, { body: { prefixes: ps } });
    return Array.isArray(r) ? r.length : 0;
  }
  // Danh sách ảnh của một hoạt động trên kho (đọc từ database của kho, không qua CDN).
  async function listPhotos(activityId) {
    const r = await call('POST', `/storage/v1/object/list/${cfg.bucket}`,
      { body: { prefix: `${session.user.id}/photos/${activityId}/`, limit: 100, offset: 0 } });
    return (r || []).filter(o => o && o.id).map(o => `${session.user.id}/photos/${activityId}/${o.name}`);
  }

  // Mục tiêu (km mỗi tuần / tháng) lưu trong user_metadata để máy nào cũng thấy.
  async function getMeta() {
    const u = await call('GET', '/auth/v1/user');
    return ((u && u.user_metadata) || {}).vastra || null;
  }
  async function setMeta(value) {
    await call('PUT', '/auth/v1/user', { body: { data: { vastra: value } } });
  }

  return {
    init, login, logout, pullActivities, pushActivities, uploadPhoto, downloadPhoto, removePhotos, listPhotos, getMeta, setMeta,
    CloudError,
    get ready() { return !!cfg; },
    get user() { return session && session.user; },
    get loggedIn() { return !!session; },
  };
})();
