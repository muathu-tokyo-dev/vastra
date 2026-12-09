/* Vastra — lưu trữ trên máy bằng IndexedDB.
   Khách và Owner đều lưu ở đây (Owner còn đồng bộ lên Supabase). Mỗi bản ghi có trường `profile`:
   'guest' cho Khách, mã tài khoản cho Owner — để hai bên không lẫn dữ liệu trên cùng một máy.

   Các kho:
     activities  { id, profile, ...hoạt động, dirty?, deleted? }
     photos      { id, profile, activityId, blob }   ảnh đã thu nhỏ (JPEG)
     kv          { key, value }                    cài đặt, bản ghi GPS đang dở, mốc đồng bộ */
'use strict';
const DB = (() => {
  const NAME = 'vastra', VERSION = 1;
  let dbp = null;

  function open() {
    if (dbp) return dbp;
    dbp = new Promise((resolve, reject) => {
      const req = indexedDB.open(NAME, VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains('activities')) {
          const s = db.createObjectStore('activities', { keyPath: 'id' });
          s.createIndex('profile', 'profile');
        }
        if (!db.objectStoreNames.contains('photos')) {
          const s = db.createObjectStore('photos', { keyPath: 'id' });
          s.createIndex('activityId', 'activityId');
          s.createIndex('profile', 'profile');
        }
        if (!db.objectStoreNames.contains('kv')) db.createObjectStore('kv', { keyPath: 'key' });
      };
      req.onsuccess = () => {
        const db = req.result;
        db.onversionchange = () => { db.close(); dbp = null; };
        resolve(db);
      };
      req.onerror = () => reject(req.error);
      req.onblocked = () => reject(new Error('db-blocked'));
    });
    return dbp;
  }

  const done = req => new Promise((res, rej) => { req.onsuccess = () => res(req.result); req.onerror = () => rej(req.error); });
  async function tx(store, mode, fn) {
    const db = await open();
    return new Promise((resolve, reject) => {
      const t = db.transaction(store, mode);
      let out;
      Promise.resolve(fn(t.objectStore(store), t)).then(v => { out = v; }, reject);
      t.oncomplete = () => resolve(out);
      t.onerror = () => reject(t.error);
      t.onabort = () => reject(t.error || new Error('tx-abort'));
    });
  }

  const get = (store, key) => tx(store, 'readonly', s => done(s.get(key)));
  const put = (store, val) => tx(store, 'readwrite', s => done(s.put(val)));
  const del = (store, key) => tx(store, 'readwrite', s => done(s.delete(key)));
  const byIndex = (store, index, value) => tx(store, 'readonly', s => done(s.index(index).getAll(value)));
  const putMany = (store, vals) => tx(store, 'readwrite', s => Promise.all(vals.map(v => done(s.put(v)))));

  /* Đọc rồi sửa một bản ghi trong CÙNG một giao dịch: không lượt ghi nào khác chen vào giữa
     (tránh việc đồng bộ ghi đè lên ảnh / ghi chú vừa lưu). fn(bản hiện tại) trả về:
     undefined = giữ nguyên, null = xóa, object = ghi bản mới. */
  const update = (store, key, fn) => tx(store, 'readwrite', s => done(s.get(key)).then(cur => {
    const next = fn(cur);
    if (next === undefined) return cur;
    if (next === null) return done(s.delete(key)).then(() => null);
    return done(s.put(next)).then(() => next);
  }));

  const kvGet = async (key, fallback = null) => { const r = await get('kv', key); return r ? r.value : fallback; };
  const kvSet = (key, value) => put('kv', { key, value });
  const kvDel = key => del('kv', key);

  // Xóa sạch dữ liệu của một hồ sơ trên máy này (không đụng tới Supabase).
  async function wipeProfile(profile) {
    for (const store of ['activities', 'photos']) {
      await tx(store, 'readwrite', s => new Promise((res, rej) => {
        const req = s.index('profile').openCursor(IDBKeyRange.only(profile));
        req.onsuccess = () => { const c = req.result; if (c) { c.delete(); c.continue(); } else res(); };
        req.onerror = () => rej(req.error);
      }));
    }
  }

  return { open, get, put, del, update, byIndex, putMany, kvGet, kvSet, kvDel, wipeProfile };
})();
