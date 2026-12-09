/* Vastra — giao diện: các trang Hoạt động, Ghi, Thống kê, Bạn, Chi tiết; Khóa túi; đồng bộ; xuất / nhập. */
'use strict';
(() => {
  /* ================= Tiện ích DOM ================= */
  function h(tag, props, ...kids) {
    const e = document.createElement(tag);
    for (const k in props || {}) {
      const v = props[k];
      if (v == null || v === false) continue;
      if (k === 'class') e.className = v;
      else if (k === 'html') e.innerHTML = v;            // CHỈ dùng cho icon SVG cố định, không bao giờ cho dữ liệu người dùng
      else if (k === 'style' && typeof v === 'object') Object.assign(e.style, v);
      else if (k.startsWith('on') && typeof v === 'function') e.addEventListener(k.slice(2), v);
      else if (k in e && typeof v !== 'string') e[k] = v;
      else e.setAttribute(k, v === true ? '' : v);
    }
    for (const c of kids.flat(Infinity)) if (c != null && c !== false) e.append(c instanceof Node ? c : String(c));
    return e;
  }
  const P = d => `<svg viewBox="0 0 24 24" class="i" aria-hidden="true">${d}</svg>`;
  const ICONS = {
    plus: P('<path d="M12 5v14M5 12h14"/>'),
    back: P('<path d="M15 5l-7 7 7 7"/>'),
    more: P('<circle cx="5" cy="12" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="19" cy="12" r="1.4"/>'),
    lock: P('<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>'),
    play: P('<path d="M7 5l12 7-12 7z" fill="currentColor"/>'),
    pause: P('<path d="M8 5v14M16 5v14" stroke-width="3"/>'),
    stop: P('<rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor"/>'),
    trash: P('<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>'),
    edit: P('<path d="M4 20h4L19 9l-4-4L4 16z"/>'),
    download: P('<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>'),
    upload: P('<path d="M12 20V9M7 14l5-5 5 5M5 4h14"/>'),
    camera: P('<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>'),
    sync: P('<path d="M20 12a8 8 0 0 1-14 5M4 12a8 8 0 0 1 14-5M18 3v4h-4M6 21v-4h4"/>'),
    feed: P('<path d="M4 6h16M4 12h16M4 18h10"/>'),
    rec: P('<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3.5" fill="currentColor"/>'),
    stats: P('<path d="M5 20V11M12 20V4M19 20v-6"/>'),
    me: P('<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>'),
    expand: P('<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>'),
    x: P('<path d="M6 6l12 12M18 6L6 18"/>'),
    locate: P('<circle cx="12" cy="12" r="3"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4"/><circle cx="12" cy="12" r="7"/>'),
    file: P('<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4"/>'),
    pen: P('<path d="M12 20h8M4 20l1-4L16 5l3 3L8 19z"/>'),
    chevL: P('<path d="M15 6l-6 6 6 6"/>'),
    chevR: P('<path d="M9 6l6 6-6 6"/>'),
    cloud: P('<path d="M7 18h10a4 4 0 0 0 0-8 6 6 0 0 0-11.5 1.5A3.5 3.5 0 0 0 7 18z"/>'),
    trophy: P('<path d="M8 4h8v5a4 4 0 0 1-8 0zM8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8 21h8M9 17h6v4H9z"/>'),
  };
  const ic = (name, cls = '') => h('span', { class: 'ic ' + cls, html: ICONS[name] });
  const SPORT_EMOJI = { run: '🏃', ride: '🚴', walk: '🚶', hike: '🥾' };
  const SPORT_LIST = ['run', 'ride', 'walk', 'hike'];

  const view = document.getElementById('view');
  const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

  /* ================= Toast, hộp thoại, bảng trượt ================= */
  let toastTimer = 0;
  function toast(msg, { ms = 3500, action, onAction } = {}) {
    const box = document.getElementById('toast');
    box.replaceChildren(h('span', {}, msg));
    if (action) box.append(h('button', { class: 'link', onclick: () => { box.classList.remove('show'); onAction(); } }, action));
    box.classList.add('show');
    clearTimeout(toastTimer);
    if (ms) toastTimer = setTimeout(() => box.classList.remove('show'), ms);
  }

  function sheet(build, { onClose } = {}) {
    const root = document.getElementById('sheets');
    const back = h('div', { class: 'sheet-back' });
    const panel = h('div', { class: 'sheet', role: 'dialog', 'aria-modal': 'true' });
    const close = () => {
      back.classList.remove('show');
      setTimeout(() => back.remove(), 220);
      document.removeEventListener('keydown', onKey);
      onClose && onClose();
    };
    const onKey = e => { if (e.key === 'Escape') close(); };
    back.addEventListener('click', e => { if (e.target === back) close(); });
    document.addEventListener('keydown', onKey);
    panel.append(h('div', { class: 'grip' }), build(close));
    back.append(panel);
    root.append(back);
    requestAnimationFrame(() => back.classList.add('show'));
    return close;
  }

  function confirmBox(msg, { ok = t('common.ok'), danger = false } = {}) {
    return new Promise(resolve => {
      let answered = false;
      const close = sheet(c => h('div', { class: 'confirm' },
        h('p', {}, msg),
        h('div', { class: 'row-btns' },
          h('button', { class: 'btn ghost', onclick: () => { answered = true; c(); resolve(false); } }, t('edit.cancel')),
          h('button', { class: 'btn ' + (danger ? 'danger' : 'primary'), onclick: () => { answered = true; c(); resolve(true); } }, ok))),
      { onClose: () => { if (!answered) resolve(false); } });
      return close;
    });
  }

  /* ================= Định dạng theo môn ================= */
  const paceOrSpeed = (type, m, s) => Geo.sport(type).pace
    ? { label: t('stat.pace'), value: I18n.pace(m, s), unit: t('unit.perkm') }
    : { label: t('stat.speed'), value: I18n.speed(m, s), unit: t('unit.kmh') };

  function autoName(type, iso) {
    const hr = new Date(iso).getHours();
    const part = hr >= 4 && hr < 11 ? 'morning' : hr < 14 ? 'noon' : hr < 18 ? 'afternoon' : hr < 22 ? 'evening' : 'night';
    return t('name.' + part, t('sport.' + type));
  }

  function weekStart(d = new Date()) {
    const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    x.setDate(x.getDate() - (x.getDay() + 6) % 7);
    return x;
  }
  const sum = (arr, f) => arr.reduce((s, x) => s + (f(x) || 0), 0);
  const inRange = (a, s, e) => { const t0 = Date.parse(a.start); return t0 >= s.getTime() && t0 < e.getTime(); };

  /* ================= Router ================= */
  // renderId: mỗi lần vẽ trang có một số. Trang nào tải dữ liệu xong mà đã có lượt vẽ mới hơn thì bỏ, không đè lên trang mới.
  let cleanup = null, renderId = 0;
  const stale = id => id !== renderId;
  function go(hash) { if (location.hash !== hash) location.hash = hash; else render(); }
  async function render() {
    const id = ++renderId;
    if (cleanup) { try { cleanup(); } catch (e) {} cleanup = null; }
    const [route, arg] = (location.hash.replace(/^#\/?/, '') || 'feed').split('/');
    document.querySelectorAll('.tabbar a').forEach(a => a.classList.toggle('on', a.dataset.tab === (route === 'a' ? 'feed' : route)));
    document.body.dataset.route = route;
    view.scrollTop = 0;
    window.scrollTo(0, 0);
    const pages = { feed: renderFeed, record: renderRecord, stats: renderStats, me: renderMe, a: () => renderDetail(arg) };
    const fn = pages[route] || renderFeed;
    try {
      const c = (await fn()) || null;
      if (stale(id)) { if (c) try { c(); } catch (e) {} } else cleanup = c;
    }
    catch (e) { console.error(e); view.replaceChildren(h('div', { class: 'empty' }, t('err.generic', e.message))); }
  }
  window.addEventListener('hashchange', render);

  function header(title, { left, right } = {}) {
    return h('header', { class: 'top' }, left || h('span', { class: 'top-gap' }), h('h1', {}, title), h('div', { class: 'top-right' }, right || null));
  }
  function syncDot() {
    if (!Store.isOwner()) return null;
    const b = h('button', { class: 'icon-btn sync-dot', title: t('me.syncNow'), onclick: () => doSync(true) }, ic('cloud'));
    b.classList.toggle('busy', Store.syncing);
    return b;
  }

  /* ================= Trang: Hoạt động ================= */
  async function renderFeed() {
    const rid = renderId;
    const acts = await Store.all();
    const ws = weekStart(), we = new Date(ws.getTime() + 7 * 86400000);
    const week = acts.filter(a => inRange(a, ws, we));
    const days = Array.from({ length: 7 }, (_, i) => {
      const d0 = new Date(ws.getTime() + i * 86400000), d1 = new Date(d0.getTime() + 86400000);
      return { label: d0.toLocaleDateString(I18n.lang === 'vi' ? 'vi-VN' : 'en-US', { weekday: 'narrow' }),
        value: sum(week.filter(a => inRange(a, d0, d1)), a => a.distance) / 1000, highlight: d0.toDateString() === new Date().toDateString() };
    });
    const top = header('Vastra', { right: [syncDot(), h('button', { class: 'icon-btn', 'aria-label': t('add.title'), onclick: openAdd }, ic('plus'))] });
    const nodes = [top];
    if (isIOS && !standalone && !sessionStorage.getItem('vastra_ios_hint')) {
      nodes.push(h('div', { class: 'banner' }, h('span', {}, t('ios.install')),
        h('button', { class: 'icon-btn', onclick: e => { sessionStorage.setItem('vastra_ios_hint', '1'); e.currentTarget.parentNode.remove(); } }, ic('x'))));
    }
    if (!Store.isOwner() && acts.length) {
      nodes.push(h('div', { class: 'banner soft' }, h('span', {}, t('feed.guest')), h('a', { class: 'link', href: '#/me' }, t('feed.backup'))));
    }
    nodes.push(h('section', { class: 'card week' },
      h('div', { class: 'card-title' }, t('feed.thisWeek')),
      h('div', { class: 'big-stats' },
        bigStat(I18n.km(sum(week, a => a.distance)), t('unit.km')),
        bigStat(I18n.duration(sum(week, a => a.moving), { short: true }), ''),
        bigStat(String(week.length), t('stat.count').toLowerCase())),
      Charts.bars(days, { height: 110, format: v => I18n.nf(1).format(v) + ' km' })));
    if (!acts.length) {
      nodes.push(h('div', { class: 'empty' }, h('div', { class: 'empty-emoji' }, '🏃'), h('h2', {}, t('feed.empty')), h('p', {}, t('feed.emptyHint')),
        h('a', { class: 'btn primary', href: '#/record' }, t('rec.start'))));
    } else {
      nodes.push(h('div', { class: 'list' }, acts.map(activityCard)));
    }
    if (stale(rid)) return null;
    view.replaceChildren(...nodes);
    const off = Store.on(w => { if (w === 'activities') render(); if (typeof w === 'string' && w.startsWith('sync')) refreshSyncDot(); });
    return off;
  }
  function refreshSyncDot() { document.querySelectorAll('.sync-dot').forEach(b => b.classList.toggle('busy', Store.syncing)); }
  const bigStat = (v, u) => h('div', { class: 'bs' }, h('b', {}, v), u ? h('small', {}, u) : null);

  function activityCard(a) {
    const ps = paceOrSpeed(a.type, a.distance, a.moving);
    return h('a', { class: 'act card', href: '#/a/' + a.id },
      h('div', { class: 'act-main' },
        h('div', { class: 'act-head' }, h('span', { class: 'sport-emoji' }, SPORT_EMOJI[a.type]),
          h('div', {}, h('div', { class: 'act-name' }, a.name || autoName(a.type, a.start)), h('div', { class: 'act-date' }, I18n.relDay(a.start)))),
        h('div', { class: 'act-stats' },
          stat(t('stat.distance'), I18n.km(a.distance), t('unit.km')),
          stat(ps.label, ps.value, ps.unit),
          stat(t('stat.time'), I18n.duration(a.moving)),
          a.gain ? stat(t('stat.gain'), I18n.int(a.gain), t('unit.m')) : null),
        (a.photos || []).length ? h('div', { class: 'act-photos' }, ic('camera'), ' ' + a.photos.length) : null),
      a.points ? Charts.route(Geo.simplify(a.points, 8)) : h('div', { class: 'route-thumb manual' }, ic('pen')));
  }
  const stat = (label, value, unit) => h('div', { class: 'stat' }, h('small', {}, label), h('b', {}, value, unit ? h('i', {}, ' ' + unit) : null));

  function openAdd() {
    sheet(close => h('div', { class: 'menu' },
      h('h3', {}, t('add.title')),
      menuItem('file', t('add.file'), t('add.fileHint'), () => { close(); pickImport(); }),
      menuItem('pen', t('add.manual'), t('add.manualHint'), () => { close(); openEdit(null); })));
  }
  const menuItem = (icon, title, hint, onclick, cls = '') => h('button', { class: 'menu-item ' + cls, onclick }, ic(icon),
    h('span', {}, h('b', {}, title), hint ? h('small', {}, hint) : null));

  /* ================= Sửa / nhập tay ================= */
  function toLocalInput(iso) {
    const d = new Date(iso), p = n => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
  }
  async function openEdit(a) {
    const isNew = !a, manual = isNew || a.source === 'manual';
    const startIso = a ? a.start : new Date().toISOString();
    const f = {
      name: h('input', { type: 'text', value: a ? a.name : '', placeholder: autoName((a && a.type) || Store.settings.sport, startIso), maxlength: 200 }),
      type: h('select', {}, SPORT_LIST.map(s => h('option', { value: s, selected: (a ? a.type : Store.settings.sport) === s }, `${SPORT_EMOJI[s]} ${t('sport.' + s)}`))),
      date: h('input', { type: 'datetime-local', value: toLocalInput(startIso) }),
    };
    if (manual) {
      const s = a ? a.moving : 0;
      Object.assign(f, {
        dist: h('input', { type: 'number', inputmode: 'decimal', min: 0, step: '0.01', value: a ? (a.distance / 1000).toFixed(2) : '' }),
        hh: h('input', { type: 'number', inputmode: 'numeric', min: 0, placeholder: '0', value: s ? Math.floor(s / 3600) : '' }),
        mm: h('input', { type: 'number', inputmode: 'numeric', min: 0, max: 59, placeholder: '00', value: s ? Math.floor(s % 3600 / 60) : '' }),
        ss: h('input', { type: 'number', inputmode: 'numeric', min: 0, max: 59, placeholder: '00', value: s ? s % 60 : '' }),
        gain: h('input', { type: 'number', inputmode: 'numeric', min: 0, value: a && a.gain ? a.gain : '' }),
      });
    }
    sheet(close => h('form', { class: 'form', onsubmit: async e => {
      e.preventDefault();
      const start = new Date(f.date.value);
      const rec = a ? { ...a } : { source: 'manual', points: null, notes: '' };
      rec.type = f.type.value;
      rec.start = isFinite(start) ? start.toISOString() : startIso;
      rec.name = f.name.value.trim();
      if (manual) {
        const dist = Math.max(0, parseFloat(String(f.dist.value).replace(',', '.')) || 0) * 1000;
        const dur = (+f.hh.value || 0) * 3600 + (+f.mm.value || 0) * 60 + (+f.ss.value || 0);
        if (!dist && !dur) { toast(t('edit.invalid')); return; }
        Object.assign(rec, { distance: Math.round(dist), moving: dur, elapsed: dur, gain: Math.max(0, +f.gain.value || 0) });
      }
      if (!rec.name) rec.name = autoName(rec.type, rec.start);
      const saved = await Store.save(rec, { rederive: true });
      close();
      if (isNew) go('#/a/' + saved.id); else render();
    } },
      h('h3', {}, isNew ? t('edit.newTitle') : t('edit.title')),
      field(t('edit.name'), f.name), field(t('edit.type'), f.type), field(t('edit.date'), f.date),
      manual ? [field(t('edit.distance'), f.dist),
        field(t('edit.duration'), h('div', { class: 'hms' }, f.hh, h('span', {}, ':'), f.mm, h('span', {}, ':'), f.ss)),
        field(t('edit.gain'), f.gain)] : null,
      h('div', { class: 'row-btns' },
        h('button', { type: 'button', class: 'btn ghost', onclick: close }, t('edit.cancel')),
        h('button', { type: 'submit', class: 'btn primary' }, t('edit.save')))));
  }
  const field = (label, input) => h('label', { class: 'field' }, h('span', {}, label), input);

  /* ================= Trang: Ghi ================= */
  let recMap = null;
  async function renderRecord() {
    const rid = renderId;
    const state = Recorder.state;
    const type = Recorder.rec ? Recorder.rec.type : Store.settings.sport;
    const mapBox = h('div', { class: 'rec-map' });
    const gps = h('div', { class: 'gps-chip' }, t('rec.gpsWait'));
    const els = {
      time: h('b', { class: 'rec-time' }, '0:00'),
      dist: h('b', {}, I18n.km(0)),
      avg: h('b', {}, '–:––'), avgL: h('small', {}, ''),
      cur: h('b', {}, '–:––'), curL: h('small', {}, ''),
    };
    const sportChips = h('div', { class: 'chips' }, SPORT_LIST.map(s => h('button', {
      class: 'chip' + (s === type ? ' on' : ''), onclick: e => {
        Store.setSetting('sport', s); Recorder.setType(s);
        e.currentTarget.parentNode.querySelectorAll('.chip').forEach(c => c.classList.toggle('on', c === e.currentTarget));
        updateStats();
      },
    }, SPORT_EMOJI[s] + ' ' + t('sport.' + s))));
    const controls = h('div', { class: 'rec-controls' });
    const notice = h('p', { class: 'hint' }, Recorder.wakeLockSupported ? t('rec.keepOn') : t('rec.noWake'));

    function buildControls() {
      const st = Recorder.state;
      controls.replaceChildren();
      if (st === 'idle') {
        controls.append(h('button', { class: 'round-btn start', onclick: onStart }, ic('play'), h('span', {}, t('rec.start'))));
      } else if (st === 'recording') {
        controls.append(
          h('button', { class: 'round-btn small', onclick: () => showLock() }, ic('lock'), h('span', {}, t('rec.lock'))),
          h('button', { class: 'round-btn pause', onclick: () => Recorder.pause() }, ic('pause'), h('span', {}, t('rec.pause'))));
      } else {
        controls.append(
          h('button', { class: 'round-btn small danger', onclick: onDiscard }, ic('trash'), h('span', {}, t('rec.discard'))),
          h('button', { class: 'round-btn resume', onclick: () => Recorder.resume() }, ic('play'), h('span', {}, t('rec.resume'))),
          h('button', { class: 'round-btn small finish', onclick: onFinish }, ic('stop'), h('span', {}, t('rec.finish'))));
      }
      sportChips.hidden = st !== 'idle';
      document.body.classList.toggle('recording', st !== 'idle');
    }
    function onStart() {
      primeVoice();
      Recorder.start(Store.settings.sport);
      armAutoLock();
    }
    async function onDiscard() {
      if (await confirmBox(t('rec.confirmDiscard'), { ok: t('rec.discard'), danger: true })) Recorder.discard();
    }
    async function onFinish() {
      if (!(await confirmBox(t('rec.confirmFinish'), { ok: t('rec.finish') }))) return;
      const a = Recorder.finish();
      if (!a) { toast(t('rec.tooShort')); return; }
      a.name = autoName(a.type, a.start);
      const saved = await Store.save(a, { rederive: true });
      go('#/a/' + saved.id);
    }

    function updateStats() {
      const r = Recorder.rec, tp = r ? r.type : Store.settings.sport;
      const secs = Recorder.activeSeconds(), dist = r ? r.distance : 0;
      const pace = Geo.sport(tp).pace;
      els.time.textContent = I18n.duration(secs);
      els.dist.textContent = I18n.km(dist);
      els.avgL.textContent = pace ? t('stat.pace') : t('stat.speed');
      els.avg.textContent = pace ? I18n.pace(dist, secs) : I18n.speed(dist, secs);
      els.curL.textContent = t('stat.now') + (pace ? ' ' + t('unit.perkm') : ' ' + t('unit.kmh'));
      const v = Recorder.currentSpeed();
      els.cur.textContent = pace ? (v > 0.3 ? I18n.pace(1000, 1000 / v) : '–:––') : I18n.nf(1).format(v * 3.6);
      const status = document.querySelector('.rec-status');
      if (status) status.textContent = Recorder.state === 'paused' ? t('rec.paused') : Recorder.state === 'recording' ? '● ' + t('rec.recording') : '';
    }
    function updateGPS(f) {
      if (!f) return;
      const good = f.acc <= Store.settings.accuracy;
      gps.className = 'gps-chip ' + (good ? 'good' : 'weak');
      gps.textContent = (good ? t('rec.gpsOk') : t('rec.gpsWeak')) + ' · ' + t('rec.gpsAcc', Math.round(f.acc));
    }

    if (stale(rid)) return null;
    view.replaceChildren(
      h('div', { class: 'rec' },
        mapBox, gps,
        h('div', { class: 'rec-panel' },
          h('div', { class: 'rec-status' }),
          sportChips,
          h('div', { class: 'rec-big' }, els.time, h('small', {}, t('stat.time'))),
          h('div', { class: 'rec-grid' },
            h('div', {}, els.dist, h('small', {}, t('stat.distance') + ' (' + t('unit.km') + ')')),
            h('div', {}, els.avg, els.avgL),
            h('div', {}, els.cur, els.curL)),
          controls, notice)));

    // Bản đồ
    const map = L.map(mapBox, { zoomControl: false, attributionControl: true }).setView([16.05, 108.2], 5);
    recMap = map;
    tiles().addTo(map);
    const line = L.polyline([], { color: accent(), weight: 5, opacity: 0.9 }).addTo(map);
    const me = L.circleMarker([0, 0], { radius: 8, color: '#fff', weight: 3, fillColor: accent(), fillOpacity: 1 });
    let follow = true, placed = false;
    map.on('dragstart', () => { follow = false; });
    const locate = h('button', { class: 'map-btn', 'aria-label': 'locate', onclick: () => { follow = true; const f = Recorder.lastFix; if (f) map.setView([f.lat, f.lon], Math.max(map.getZoom(), 16)); } }, ic('locate'));
    mapBox.append(locate);
    function drawTrack() {
      const r = Recorder.rec;
      line.setLatLngs(r ? r.points.map(p => [p[0], p[1]]) : []);
    }
    function onFixMap(f) {
      const ll = [f.lat, f.lon];
      me.setLatLng(ll);
      if (!placed) { me.addTo(map); placed = true; map.setView(ll, 16); }
      else if (follow) map.panTo(ll, { animate: true });
    }
    drawTrack();
    if (Recorder.lastFix) { onFixMap(Recorder.lastFix); updateGPS(Recorder.lastFix); }

    if (!('geolocation' in navigator)) gps.textContent = t('rec.gpsUnsupported');
    Recorder.watch();
    buildControls(); updateStats();

    const off = Recorder.on((what, data) => {
      if (what === 'fix') { onFixMap(data); updateGPS(data); }
      else if (what === 'point') { const r = Recorder.rec; if (r) line.addLatLng([data[0], data[1]]); if (data[4] === 1) drawTrack(); }
      else if (what === 'tick') updateStats();
      else if (what === 'state') { buildControls(); updateStats(); if (data === 'idle') drawTrack(); }
      else if (what === 'gps-error' && data === 1) { gps.className = 'gps-chip weak'; gps.textContent = t('rec.gpsNoPerm'); toast(t('rec.gpsDenied'), { ms: 8000 }); }
    });
    return () => { off(); map.remove(); recMap = null; Recorder.unwatch(); };
  }

  // Sự kiện ghi dùng chung mọi trang: thông báo mỗi km, mất GPS, chấm đỏ trên thanh tab.
  Recorder.on((what, data) => {
    if (what === 'state') {
      document.body.classList.toggle('recording', data !== 'idle');
      document.body.classList.toggle('rec-paused', data === 'paused');
      if (data === 'recording') armAutoLock(); else disarmAutoLock();
      if (data === 'idle') hideLock();
    } else if (what === 'gap') {
      toast(t('rec.gap', I18n.duration(data, { short: true })), { ms: 6000 });
    } else if (what === 'split' && Store.settings.voice) {
      const r = Recorder.rec, tp = r ? r.type : 'run', size = Geo.sport(tp).split;
      const lap = speakDur(data.lapTime);
      speak(Geo.sport(tp).pace
        ? t('voice.split', I18n.nf(0).format(data.km), speakDur(data.total), lap)
        : t('voice.splitRide', I18n.nf(0).format(data.km), speakDur(data.total), I18n.nf(1).format(size / data.lapTime * 3.6)));
    }
  });
  function speakDur(s) {
    s = Math.round(s); const hh = Math.floor(s / 3600), mm = Math.floor(s % 3600 / 60), ss = s % 60;
    const vi = I18n.lang === 'vi';
    return [hh ? `${hh} ${vi ? 'giờ' : 'hours'}` : '', mm ? `${mm} ${vi ? 'phút' : 'minutes'}` : '', `${ss} ${vi ? 'giây' : 'seconds'}`].filter(Boolean).join(' ');
  }
  // iOS chỉ cho đọc giọng nói nếu lần đầu được gọi ngay trong một lần chạm của người dùng.
  function primeVoice() {
    if (!Store.settings.voice || !('speechSynthesis' in window)) return;
    try { const u = new SpeechSynthesisUtterance(' '); u.volume = 0; speechSynthesis.speak(u); } catch (e) {}
  }
  function speak(text) {
    if (!('speechSynthesis' in window)) return;
    try {
      const u = new SpeechSynthesisUtterance(text);
      u.lang = I18n.lang === 'vi' ? 'vi-VN' : 'en-US';
      speechSynthesis.speak(u);
    } catch (e) {}
  }

  /* ================= Khóa túi =================
     Màn đen phủ toàn bộ, bỏ qua mọi chạm. Mở khóa: đặt ngón tay lên núm rồi kéo hết sang phải bằng MỘT ngón —
     vải quần / đùi chạm vào màn hình gần như không thể làm đúng thao tác này. */
  const lockEl = document.getElementById('lock');
  const knob = lockEl.querySelector('.knob'), track = lockEl.querySelector('.slider');
  const lockStats = lockEl.querySelector('.lock-stats');
  let lockTick = 0, drag = null, activePointers = new Set(), autoTimer = 0;
  function showLock() {
    if (!lockEl.hidden) return;
    lockEl.hidden = false;
    document.body.classList.add('locked');
    updateLock();
    clearInterval(lockTick);
    lockTick = setInterval(updateLock, 1000);
    disarmAutoLock();
  }
  function hideLock() {
    if (lockEl.hidden) return;
    lockEl.hidden = true;
    document.body.classList.remove('locked');
    clearInterval(lockTick);
    resetKnob();
    if (Recorder.state === 'recording') armAutoLock();
  }
  function updateLock() {
    const r = Recorder.rec;
    if (!r) { hideLock(); return; }
    const secs = Recorder.activeSeconds(), pace = Geo.sport(r.type).pace;
    lockStats.querySelector('.l-time').textContent = I18n.duration(secs);
    lockStats.querySelector('.l-dist').textContent = I18n.km(r.distance) + ' km';
    lockStats.querySelector('.l-pace').textContent = (pace ? I18n.pace(r.distance, secs) + ' /km' : I18n.speed(r.distance, secs) + ' km/h')
      + (r.state === 'paused' ? ' · ' + t('rec.paused') : '');
    // Dịch chữ một chút mỗi phút để màn OLED không bị lưu ảnh.
    if (Math.floor(Date.now() / 1000) % 60 === 0) lockStats.style.transform = `translate(${Math.round(Math.random() * 40 - 20)}px, ${Math.round(Math.random() * 60 - 30)}px)`;
  }
  const maxX = () => track.clientWidth - knob.offsetWidth - 8;
  function resetKnob() { drag = null; knob.style.transition = 'transform .25s'; knob.style.transform = 'translateX(0)'; track.style.setProperty('--p', 0); }
  ['touchstart', 'touchmove', 'touchend', 'gesturestart', 'contextmenu', 'dblclick'].forEach(ev =>
    lockEl.addEventListener(ev, e => { if (e.cancelable) e.preventDefault(); }, { passive: false }));
  lockEl.addEventListener('pointerdown', e => { activePointers.add(e.pointerId); if (activePointers.size > 1) resetKnob(); });
  const endPointer = e => {
    activePointers.delete(e.pointerId);
    if (drag && drag.id === e.pointerId) {
      const x = Math.max(0, e.clientX - drag.x0);
      if (x >= maxX() * 0.92) hideLock(); else resetKnob();
    }
  };
  lockEl.addEventListener('pointerup', endPointer);
  lockEl.addEventListener('pointercancel', endPointer);
  knob.addEventListener('pointerdown', e => {
    if (activePointers.size > 1) return;
    drag = { id: e.pointerId, x0: e.clientX };
    knob.style.transition = 'none';
    try { knob.setPointerCapture(e.pointerId); } catch (err) {}
  });
  knob.addEventListener('pointermove', e => {
    if (!drag || drag.id !== e.pointerId || activePointers.size > 1) return;
    const x = Math.min(maxX(), Math.max(0, e.clientX - drag.x0));
    knob.style.transform = `translateX(${x}px)`;
    track.style.setProperty('--p', (x / maxX()).toFixed(3));
  });
  knob.addEventListener('pointerup', endPointer);
  knob.addEventListener('pointercancel', endPointer);

  // Tự khóa sau N giây không chạm khi đang ghi.
  function armAutoLock() {
    disarmAutoLock();
    const s = Store.settings.autoLock;
    if (!s || Recorder.state !== 'recording' || !lockEl.hidden) return;
    autoTimer = setTimeout(showLock, s * 1000);
  }
  function disarmAutoLock() { clearTimeout(autoTimer); autoTimer = 0; }
  ['pointerdown', 'keydown'].forEach(ev => document.addEventListener(ev, () => { if (autoTimer) armAutoLock(); }, { passive: true }));

  /* ================= Bản đồ ================= */
  const accent = () => getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#c6f432';
  // Ô bản đồ OpenStreetMap: miễn phí, không cần API key. Giao diện Tối: đảo màu bằng CSS (style.css, .leaflet-tile-pane).
  function tiles() {
    return L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19, crossOrigin: 'anonymous',
      attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    });
  }
  function routeLayers(points) {
    const group = L.featureGroup(), color = accent();
    let cur = [];
    const flush = () => { if (cur.length > 1) L.polyline(cur, { color, weight: 4, opacity: 0.95 }).addTo(group); cur = []; };
    points.forEach((p, i) => {
      const ll = [p[0], p[1]];
      if (p[4] === 1) { flush(); cur.push(ll); return; }
      if (p[4] === 2 && i) {
        flush();
        L.polyline([[points[i - 1][0], points[i - 1][1]], ll], { color, weight: 3, opacity: 0.8, dashArray: '6 8' }).addTo(group);
      }
      cur.push(ll);
    });
    flush();
    const first = points[0], last = points[points.length - 1];
    L.circleMarker([first[0], first[1]], { radius: 7, color: '#fff', weight: 2, fillColor: '#22c55e', fillOpacity: 1 }).addTo(group);
    L.circleMarker([last[0], last[1]], { radius: 7, color: '#fff', weight: 2, fillColor: '#ef4444', fillOpacity: 1 }).addTo(group);
    return group;
  }

  /* ================= Trang: Chi tiết ================= */
  async function renderDetail(id) {
    const rid = renderId;
    const a = await Store.get(id);
    if (!a) {
      if (!stale(rid)) view.replaceChildren(header('', { left: backBtn() }), h('div', { class: 'empty' }, t('detail.notFound')));
      return null;
    }
    const all = await Store.all();
    const ps = paceOrSpeed(a.type, a.distance, a.moving);
    const nodes = [header(a.name || autoName(a.type, a.start), { left: backBtn(), right: h('button', { class: 'icon-btn', 'aria-label': 'more', onclick: () => openMore(a) }, ic('more')) })];
    nodes.push(h('div', { class: 'detail-sub' }, SPORT_EMOJI[a.type] + ' ' + t('sport.' + a.type) + ' · ' + I18n.relDay(a.start) + (a.source === 'manual' ? ' · ' + t('detail.manual') : '')));

    let map = null;
    if (a.points) {
      const box = h('div', { class: 'detail-map' });
      const full = h('button', { class: 'map-btn', 'aria-label': 'fullscreen', onclick: () => {
        box.classList.toggle('full');
        document.body.classList.toggle('map-full', box.classList.contains('full'));
        setTimeout(() => { map.invalidateSize(); map.fitBounds(layer.getBounds(), { padding: [24, 24] }); box.classList.contains('full') ? map.dragging.enable() : touchDevice && map.dragging.disable(); }, 50);
      } }, ic('expand'));
      box.append(full);
      nodes.push(box);
      var touchDevice = matchMedia('(pointer: coarse)').matches, layer = null;
      requestAnimationFrame(() => {
        map = L.map(box, { zoomControl: false, dragging: !touchDevice, tap: false, scrollWheelZoom: false });
        tiles().addTo(map);
        layer = routeLayers(a.points).addTo(map);
        map.fitBounds(layer.getBounds(), { padding: [24, 24] });
      });
    }

    nodes.push(h('div', { class: 'detail-stats' },
      stat(t('stat.distance'), I18n.km(a.distance), t('unit.km')),
      stat(ps.label, ps.value, ps.unit),
      stat(t('stat.moving'), I18n.duration(a.moving)),
      a.points ? stat(t('stat.gain'), I18n.int(a.gain), t('unit.m')) : (a.gain ? stat(t('stat.gain'), I18n.int(a.gain), t('unit.m')) : null),
      a.elapsed > a.moving + 5 ? stat(t('stat.elapsed'), I18n.duration(a.elapsed)) : null,
      a.maxSpeed ? (Geo.sport(a.type).pace ? stat(t('stat.bestPace'), I18n.pace(1000, 1000 / a.maxSpeed), t('unit.perkm')) : stat(t('stat.maxSpeed'), I18n.nf(1).format(a.maxSpeed * 3.6), t('unit.kmh'))) : null));

    if (a.estimated > 0) nodes.push(h('p', { class: 'hint warn' }, t('detail.estimated', I18n.km(a.estimated) + ' km')));

    // Kỷ lục cá nhân trong hoạt động này
    const recs = computeRecords(all, a.type);
    const prs = Object.entries(a.efforts || {}).filter(([k]) => recs.efforts[k] && recs.efforts[k].a.id === a.id);
    if (prs.length) nodes.push(h('div', { class: 'prs' }, prs.map(([k, s]) => h('span', { class: 'pr' }, ic('trophy'), `${k} · ${I18n.duration(s)}`))));

    // Split
    if (a.points) {
      const sp = Geo.splits(a.points, a.type);
      if (sp.length > 1) {
        const pace = Geo.sport(a.type).pace, size = Geo.sport(a.type).split;
        const speeds = sp.map(s => s.distance / s.time), vmax = Math.max(...speeds), vmin = Math.min(...speeds);
        nodes.push(h('section', { class: 'card' }, h('div', { class: 'card-title' }, t('detail.splits')),
          h('table', { class: 'splits' },
            h('thead', {}, h('tr', {}, h('th', {}, t('detail.km')), h('th', {}, pace ? t('detail.paceCol') : t('detail.speedCol')), h('th', {}, ''), h('th', {}, t('detail.elevCol')))),
            h('tbody', {}, sp.map((s, i) => {
              const v = s.distance / s.time, w = vmax > vmin ? 35 + 65 * (v - vmin) / (vmax - vmin) : 100;
              const label = s.distance < size - 1 ? I18n.nf(2).format((i * size + s.distance) / 1000) : String((i + 1) * size / 1000);
              return h('tr', {},
                h('td', {}, label),
                h('td', {}, pace ? I18n.pace(s.distance, s.time) : I18n.speed(s.distance, s.time)),
                h('td', { class: 'bar-cell' }, h('div', { class: 'split-bar' + (v === vmax ? ' best' : ''), style: { width: w + '%' } })),
                h('td', {}, s.elev == null ? '' : (s.elev > 0 ? '+' : '') + Math.round(s.elev)));
            })))));
      }
      // Độ cao
      if (a.points.some(p => p[3] != null)) {
        const { D } = Geo.timeline(a.points);
        nodes.push(h('section', { class: 'card' }, h('div', { class: 'card-title' }, t('detail.elev')),
          Charts.area(Array.from(D), a.points.map(p => p[3]), { fmtX: v => I18n.km(v, 1) + ' km', fmtY: v => Math.round(v) + ' m' })));
      }
    }

    // Ảnh
    const grid = h('div', { class: 'photos' });
    const fileIn = h('input', { type: 'file', accept: 'image/*', multiple: true, hidden: true, onchange: async e => {
      const files = Array.from(e.target.files || []);
      e.target.value = '';
      if (!files.length) return;
      try { await Store.addPhotos(a.id, files); render(); } catch (err) { toast(t('err.generic', err.message)); }
    } });
    (a.photos || []).forEach(ph => {
      const img = h('img', { alt: '', loading: 'lazy' });
      const cell = h('button', { class: 'photo', onclick: () => openPhoto(a, ph, img.src) }, img);
      Store.photoURL(ph).then(u => { if (u) img.src = u; else cell.classList.add('missing'); }).catch(() => cell.classList.add('missing'));
      grid.append(cell);
    });
    grid.append(h('button', { class: 'photo add', onclick: () => fileIn.click() }, ic('camera'), h('small', {}, t('detail.addPhoto'))), fileIn);
    nodes.push(h('section', { class: 'card' }, h('div', { class: 'card-title' }, t('detail.photos')), grid));

    // Ghi chú (tự lưu)
    let noteTimer = 0;
    const notes = h('textarea', { rows: 3, placeholder: t('detail.notesPh'), maxlength: 5000, oninput: () => {
      clearTimeout(noteTimer);
      noteTimer = setTimeout(async () => { const cur = await Store.get(a.id); if (cur) { cur.notes = notes.value; await Store.save(cur); } }, 800);
    } });
    notes.value = a.notes || '';
    nodes.push(h('section', { class: 'card' }, h('div', { class: 'card-title' }, t('detail.notes')), notes));

    if (stale(rid)) return null;
    view.replaceChildren(...nodes);
    return () => {
      if (noteTimer) { clearTimeout(noteTimer); Store.get(a.id).then(cur => { if (cur && cur.notes !== notes.value) { cur.notes = notes.value; Store.save(cur); } }); }
      if (map) map.remove();
      document.body.classList.remove('map-full');
    };
  }
  const backBtn = () => h('button', { class: 'icon-btn', 'aria-label': 'back', onclick: () => (history.length > 1 ? history.back() : go('#/feed')) }, ic('back'));

  function openMore(a) {
    sheet(close => h('div', { class: 'menu' },
      menuItem('edit', t('detail.edit'), '', () => { close(); openEdit(a); }),
      a.points ? menuItem('download', t('detail.gpx'), '', () => {
        close();
        saveFile(new Blob([Geo.toGPX(a)], { type: 'application/gpx+xml' }), `${(a.name || 'vastra').replace(/[\\/:*?"<>|]+/g, '_')}.gpx`);
      }) : null,
      menuItem('trash', t('detail.delete'), '', async () => {
        close();
        if (await confirmBox(t('detail.confirmDelete'), { ok: t('detail.delete'), danger: true })) { await Store.remove(a.id); go('#/feed'); }
      }, 'danger')));
  }

  function openPhoto(a, ph, src) {
    if (!src) return;
    const box = h('div', { class: 'viewer', onclick: e => { if (e.target === box || e.target.tagName === 'IMG') box.remove(); } },
      h('img', { src, alt: '' }),
      h('div', { class: 'viewer-bar' },
        h('button', { class: 'icon-btn', onclick: () => box.remove() }, ic('x')),
        h('button', { class: 'icon-btn danger', onclick: async () => {
          if (!(await confirmBox(t('detail.delete') + '?', { ok: t('detail.delete'), danger: true }))) return;
          box.remove(); await Store.removePhoto(a.id, ph.id); render();
        } }, ic('trash'))));
    document.body.append(box);
  }

  /* ================= Thống kê & kỷ lục ================= */
  function computeRecords(acts, type) {
    const list = acts.filter(a => a.type === type);
    const efforts = {};
    for (const a of list) for (const [k, s] of Object.entries(a.efforts || {})) {
      if (!efforts[k] || s < efforts[k].s) efforts[k] = { s, a };
    }
    const maxBy = f => list.reduce((b, a) => (f(a) > (b ? f(b) : 0) ? a : b), null);
    return { efforts, longest: maxBy(a => a.distance), climb: maxBy(a => a.gain), time: maxBy(a => a.moving) };
  }

  const statsState = { sport: 'all', period: 'week', offset: 0 };
  async function renderStats() {
    const rid = renderId;
    const acts = await Store.all();
    const st = statsState, now = new Date(), locale = I18n.lang === 'vi' ? 'vi-VN' : 'en-US';
    let start, end, buckets, title, labelEvery = 1;
    if (st.period === 'week') {
      start = new Date(weekStart(now).getTime() + st.offset * 7 * 86400000); end = new Date(start.getTime() + 7 * 86400000);
      buckets = Array.from({ length: 7 }, (_, i) => { const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i); return { s: d, e: new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1), label: d.toLocaleDateString(locale, { weekday: 'narrow' }) }; });
      const last = new Date(end.getTime() - 86400000);
      title = `${start.toLocaleDateString(locale, { day: 'numeric', month: 'short' })} – ${last.toLocaleDateString(locale, { day: 'numeric', month: 'short', year: 'numeric' })}`;
    } else if (st.period === 'month') {
      start = new Date(now.getFullYear(), now.getMonth() + st.offset, 1); end = new Date(start.getFullYear(), start.getMonth() + 1, 1);
      const n = Math.round((end - start) / 86400000);
      buckets = Array.from({ length: n }, (_, i) => { const d = new Date(start.getFullYear(), start.getMonth(), i + 1); return { s: d, e: new Date(d.getFullYear(), d.getMonth(), i + 2), label: String(i + 1) }; });
      labelEvery = 5;
      title = start.toLocaleDateString(locale, { month: 'long', year: 'numeric' });
    } else {
      start = new Date(now.getFullYear() + st.offset, 0, 1); end = new Date(start.getFullYear() + 1, 0, 1);
      buckets = Array.from({ length: 12 }, (_, i) => ({ s: new Date(start.getFullYear(), i, 1), e: new Date(start.getFullYear(), i + 1, 1), label: new Date(2000, i, 1).toLocaleDateString(locale, { month: 'narrow' }) }));
      title = String(start.getFullYear());
    }
    const sel = acts.filter(a => (st.sport === 'all' || a.type === st.sport) && inRange(a, start, end));
    const data = buckets.map(b => { const v = sum(sel.filter(a => inRange(a, b.s, b.e)), a => a.distance) / 1000; return { label: b.label, value: v, highlight: now >= b.s && now < b.e }; });

    const set = (k, v) => { st[k] = v; if (k !== 'offset') st.offset = 0; render(); };
    const nodes = [header(t('tab.stats'), { right: syncDot() })];
    nodes.push(h('div', { class: 'chips scroll' }, ['all', ...SPORT_LIST].map(s =>
      h('button', { class: 'chip' + (st.sport === s ? ' on' : ''), onclick: () => set('sport', s) }, (SPORT_EMOJI[s] ? SPORT_EMOJI[s] + ' ' : '') + t('sport.' + s)))));

    // Mục tiêu (luôn theo tuần / tháng hiện tại)
    const g = await Store.goals();
    const ws = weekStart(now), we = new Date(ws.getTime() + 7 * 86400000);
    const ms = new Date(now.getFullYear(), now.getMonth(), 1), me = new Date(now.getFullYear(), now.getMonth() + 1, 1);
    const goalRows = [];
    for (const s of SPORT_LIST) {
      if (st.sport !== 'all' && st.sport !== s) continue;
      for (const [per, s0, e0, label] of [['week', ws, we, t('stats.goalWeek')], ['month', ms, me, t('stats.goalMonth')]]) {
        const target = g[per][s];
        if (!target) continue;
        const done = sum(acts.filter(a => a.type === s && inRange(a, s0, e0)), a => a.distance) / 1000;
        const pct = Math.min(100, done / target * 100);
        goalRows.push(h('div', { class: 'goal' },
          h('div', { class: 'goal-top' }, h('span', {}, `${SPORT_EMOJI[s]} ${label}`), h('b', {}, `${I18n.nf(1).format(done)} / ${I18n.nf(0).format(target)} km`)),
          h('div', { class: 'progress' + (pct >= 100 ? ' done' : '') }, h('div', { style: { width: pct + '%' } }))));
      }
    }
    nodes.push(h('section', { class: 'card' }, h('div', { class: 'card-title' }, t('stats.goals')),
      goalRows.length ? goalRows : h('p', { class: 'hint' }, h('a', { href: '#/me', class: 'link' }, t('stats.noGoals')))));

    nodes.push(h('section', { class: 'card' },
      h('div', { class: 'seg' }, ['week', 'month', 'year'].map(p => h('button', { class: st.period === p ? 'on' : '', onclick: () => set('period', p) }, t('stats.' + p)))),
      h('div', { class: 'period-nav' },
        h('button', { class: 'icon-btn', 'aria-label': 'prev', onclick: () => set('offset', st.offset - 1) }, ic('chevL')),
        h('b', {}, title),
        h('button', { class: 'icon-btn', 'aria-label': 'next', disabled: st.offset >= 0, onclick: () => set('offset', st.offset + 1) }, ic('chevR'))),
      h('div', { class: 'big-stats' },
        bigStat(I18n.km(sum(sel, a => a.distance), 1), t('unit.km')),
        bigStat(I18n.duration(sum(sel, a => a.moving), { short: true }), ''),
        bigStat(I18n.int(sum(sel, a => a.gain)), 'm ↑'),
        bigStat(String(sel.length), t('stat.count').toLowerCase())),
      Charts.bars(data, { height: 150, labelEvery, format: v => I18n.nf(1).format(v) + ' km' })));

    // Kỷ lục
    const types = st.sport === 'all' ? SPORT_LIST.filter(s => acts.some(a => a.type === s)) : [st.sport];
    const recBlocks = types.map(s => {
      const r = computeRecords(acts, s);
      const rows = [];
      for (const [d, label] of Geo.EFFORTS[s]) {
        const e = r.efforts[label];
        if (e) rows.push(recRow(label, I18n.duration(e.s), Geo.sport(s).pace ? I18n.pace(d, e.s) + ' /km' : I18n.speed(d, e.s) + ' km/h', e.a));
      }
      if (r.longest && r.longest.distance) rows.push(recRow(t('stats.longest'), I18n.km(r.longest.distance) + ' km', '', r.longest));
      if (r.time && r.time.moving) rows.push(recRow(t('stats.longestTime'), I18n.duration(r.time.moving), '', r.time));
      if (r.climb && r.climb.gain) rows.push(recRow(t('stats.biggestClimb'), I18n.int(r.climb.gain) + ' m', '', r.climb));
      return rows.length ? h('div', { class: 'rec-block' }, h('h4', {}, SPORT_EMOJI[s] + ' ' + t('sport.' + s)), rows) : null;
    }).filter(Boolean);
    nodes.push(h('section', { class: 'card' }, h('div', { class: 'card-title' }, ic('trophy'), ' ', t('stats.records')),
      recBlocks.length ? recBlocks : h('p', { class: 'hint' }, t('stats.noRecords'))));

    if (stale(rid)) return null;
    view.replaceChildren(...nodes);
    return Store.on(w => { if (w === 'activities' || w === 'goals') render(); });
  }
  const recRow = (label, value, sub, a) => h('a', { class: 'rec-row', href: '#/a/' + a.id },
    h('span', {}, label), h('span', { class: 'rec-val' }, h('b', {}, value), sub ? h('small', {}, sub) : null),
    h('small', { class: 'rec-date' }, I18n.date(a.start, { day: 'numeric', month: 'short', year: 'numeric' })));

  /* ================= Trang: Bạn ================= */
  async function renderMe() {
    const rid = renderId;
    const s = Store.settings, owner = Store.isOwner();
    const acts = await Store.all();
    const nodes = [header(t('tab.me'), { right: syncDot() })];

    // Tài khoản
    const acc = h('section', { class: 'card' }, h('div', { class: 'card-title' }, t('me.account')));
    if (owner) {
      const syncedAt = await DB.kvGet('syncedAt:' + Store.profile, null);
      const status = h('p', { class: 'hint sync-status' }, Store.syncing ? t('me.syncing') : t('me.syncedAt', syncedAt ? I18n.relDay(syncedAt) : t('me.never')));
      acc.append(
        h('div', { class: 'who' }, h('span', { class: 'badge owner' }, t('me.owner')), h('b', {}, Cloud.user.email || '')),
        h('p', { class: 'hint' }, t('me.ownerDesc')), status,
        h('div', { class: 'row-btns' },
          h('button', { class: 'btn ghost', onclick: doLogout }, t('me.logout')),
          h('button', { class: 'btn primary', onclick: () => doSync(true) }, ic('sync'), ' ', t('me.syncNow'))));
    } else {
      acc.append(h('div', { class: 'who' }, h('span', { class: 'badge' }, t('me.guest'))), h('p', { class: 'hint' }, t('me.guestDesc')));
      if (Cloud.ready) {
        const email = h('input', { type: 'email', autocomplete: 'username', required: true, placeholder: t('me.email') });
        const pass = h('input', { type: 'password', autocomplete: 'current-password', required: true, placeholder: t('me.password') });
        const btn = h('button', { type: 'submit', class: 'btn primary' }, t('me.login'));
        acc.append(h('details', { class: 'login' }, h('summary', {}, t('me.login')),
          h('form', { class: 'form', onsubmit: async e => {
            e.preventDefault(); btn.disabled = true;
            try { await doLogin(email.value.trim(), pass.value); }
            catch (err) { toast(errText(err)); }
            finally { btn.disabled = false; }
          } }, email, pass, btn)));
      } else acc.append(h('p', { class: 'hint' }, t('me.noCloud')));
    }
    nodes.push(acc);

    // Mục tiêu
    const g = await Store.goals();
    const goalInputs = {};
    const goalForm = h('form', { class: 'goals', onsubmit: async e => {
      e.preventDefault();
      const ng = { week: {}, month: {} };
      for (const sp of SPORT_LIST) for (const per of ['week', 'month']) ng[per][sp] = Math.max(0, parseFloat(String(goalInputs[per + sp].value).replace(',', '.')) || 0);
      await Store.setGoals(ng); toast(t('me.saved'));
    } },
      h('div', { class: 'goal-grid' }, h('span', {}), h('small', {}, t('me.perWeek')), h('small', {}, t('me.perMonth')),
        SPORT_LIST.map(sp => [h('span', {}, SPORT_EMOJI[sp] + ' ' + t('sport.' + sp)),
          ...['week', 'month'].map(per => (goalInputs[per + sp] = h('input', { type: 'number', inputmode: 'decimal', min: 0, step: 'any', placeholder: '0', value: g[per][sp] || '' })))])),
      h('button', { type: 'submit', class: 'btn primary block' }, t('edit.save')));
    nodes.push(h('section', { class: 'card' }, h('div', { class: 'card-title' }, t('me.goals')), goalForm));

    // Dữ liệu
    const storage = h('p', { class: 'hint' });
    if (navigator.storage && navigator.storage.estimate) navigator.storage.estimate().then(e => { storage.textContent = t('me.storage', I18n.bytes(e.usage || 0)); }).catch(() => {});
    nodes.push(h('section', { class: 'card' }, h('div', { class: 'card-title' }, t('me.data')),
      menuItem('download', t('me.export'), t('me.exportHint', acts.length), doExport),
      menuItem('upload', t('me.import'), t('me.importHint'), pickImport),
      storage));

    // Cài đặt
    const select = (value, options, onchange) => h('select', { onchange: e => onchange(e.target.value) },
      options.map(([v, label]) => h('option', { value: v, selected: String(value) === String(v) }, label)));
    nodes.push(h('section', { class: 'card settings' }, h('div', { class: 'card-title' }, t('me.settings')),
      setRow(t('me.lang'), select(I18n.lang, [['vi', 'Tiếng Việt'], ['en', 'English']], async v => { await Store.setSetting('lang', v); I18n.setLang(v); applyChrome(); render(); })),
      setRow(t('me.theme'), select(s.theme, [['dark', t('me.dark')], ['light', t('me.light')]], async v => { await Store.setSetting('theme', v); applyTheme(); render(); })),
      setRow(t('me.autoLock'), select(s.autoLock, [[0, t('me.off')], [10, t('me.after', 10)], [15, t('me.after', 15)], [30, t('me.after', 30)], [60, t('me.after', 60)]], v => Store.setSetting('autoLock', +v))),
      setRow(t('me.voice'), h('input', { type: 'checkbox', class: 'switch', checked: !!s.voice, onchange: e => { Store.setSetting('voice', e.target.checked); if (e.target.checked) { primeVoice(); } } })),
      setRow(t('me.accuracy'), select(s.accuracy, [[20, '20 m'], [30, '30 m'], [50, '50 m']], v => Store.setSetting('accuracy', +v)))));

    nodes.push(h('section', { class: 'card help' }, h('div', { class: 'card-title' }, t('me.help')),
      h('p', {}, t('me.helpIos')), h('p', {}, t('me.helpAndroid')), h('p', { class: 'hint' }, t('me.helpGps'))));
    nodes.push(h('p', { class: 'version' }, 'Vastra · v' + APP_VERSION));

    if (stale(rid)) return null;
    view.replaceChildren(...nodes);
    return Store.on(w => {
      if (w === 'sync:start' || w === 'sync:ok') {
        refreshSyncDot();
        const el = document.querySelector('.sync-status');
        if (el && w === 'sync:start') el.textContent = t('me.syncing');
        if (el && w === 'sync:ok') el.textContent = t('me.syncedAt', I18n.relDay(new Date().toISOString()));
      } else if (w && w.type === 'sync:error') {
        refreshSyncDot();
        const el = document.querySelector('.sync-status');
        if (el) el.textContent = t('me.syncErr', errText(w.error));
      } else if (w === 'profile') render();
    });
  }
  const setRow = (label, control) => h('label', { class: 'set-row' }, h('span', {}, label), control);

  /* ================= Đăng nhập / đồng bộ ================= */
  function errText(e) {
    if (!e) return '';
    if (e.code === 'offline') return t('err.offline');
    if (e.code === 'invalid_credentials') return t('err.badCred');
    if (e.code === 'session_expired') return t('err.expired');
    return e.message || String(e);
  }
  async function doLogin(email, password) {
    if (Recorder.state !== 'idle') return;
    const user = await Cloud.login(email, password);
    await Store.switchProfile(user.id);
    render();
    try { await Store.sync(); } catch (e) { toast(t('me.syncErr', errText(e))); }
    const n = await Store.guestCount();
    if (n && await confirmBox(t('me.adopt', n))) { const k = await Store.adoptGuest(); toast(t('me.adopted', k)); }
  }
  async function doLogout() {
    if (Recorder.state !== 'idle') return;
    const me = Store.profile;
    try { await Store.sync(); } catch (e) {}
    const pending = (await DB.byIndex('activities', 'profile', me)).filter(a => a.dirty).length;
    if (pending && !(await confirmBox(t('me.pending', pending), { ok: t('me.logout'), danger: true }))) return;
    await Cloud.logout();
    // Xóa bản sao dữ liệu của Owner trên máy này (dữ liệu vẫn còn nguyên trên Supabase).
    await DB.wipeProfile(me);
    for (const k of ['pulledAt:', 'syncedAt:', 'goals:', 'goalsDirty:', 'photoDeletes:']) await DB.kvDel(k + me);
    await Store.switchProfile('guest');
    render();
  }
  let lastAutoSync = 0;
  async function doSync(manual = false) {
    if (!Store.isOwner()) return;
    if (!manual && Date.now() - lastAutoSync < 60000) return;
    lastAutoSync = Date.now();
    try { await Store.sync(); if (manual) toast('✓ ' + t('me.syncedAt', I18n.relDay(new Date().toISOString()))); }
    catch (e) {
      if (e.code === 'session_expired') { toast(t('err.expired'), { ms: 6000 }); }
      else if (manual) toast(t('me.syncErr', errText(e)));
    }
  }
  window.addEventListener('online', () => doSync());
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') doSync(); });

  /* ================= Xuất / nhập file ================= */
  async function saveFile(blob, name) {
    // iPhone (đặc biệt khi đã cài lên màn hình chính): dùng bảng Chia sẻ → Lưu vào Tệp. Nơi khác: tải về bình thường.
    if (isIOS && navigator.canShare) {
      const file = new File([blob], name, { type: blob.type });
      if (navigator.canShare({ files: [file] })) {
        try { await navigator.share({ files: [file] }); return; } catch (e) { if (e.name === 'AbortError') return; }
      }
    }
    const u = URL.createObjectURL(blob);
    const a = h('a', { href: u, download: name });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(u), 10000);
  }
  async function doExport() {
    toast('…', { ms: 0 });
    try {
      const data = await Store.exportData();
      const d = new Date(), p = n => String(n).padStart(2, '0');
      await saveFile(new Blob([JSON.stringify(data)], { type: 'application/json' }), `vastra-${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}.json`);
      document.getElementById('toast').classList.remove('show');
    } catch (e) { toast(t('err.generic', e.message)); }
  }
  // Không đặt accept=".gpx…": iPhone sẽ làm mờ các file GPX vì không nhận ra đuôi này.
  const importInput = document.getElementById('file-import');
  function pickImport() { importInput.click(); }
  importInput.addEventListener('change', async () => {
    const files = Array.from(importInput.files || []);
    importInput.value = '';
    let lastId = null, msgs = [];
    for (const f of files) {
      try {
        const name = f.name.toLowerCase();
        if (name.endsWith('.fit')) { msgs.push(t('imp.fit')); continue; }
        const text = await f.text();
        if (name.endsWith('.json') || /^\s*\{/.test(text)) {
          let json; try { json = JSON.parse(text); } catch (e) { throw new Error('JSON'); }
          const r = await Store.importData(json);
          msgs.push(t('imp.done', r.added, r.updated, r.skipped));
        } else {
          const r = await Store.importTrack(text, f.name);
          if (r.duplicate) msgs.push(t('imp.dup', r.duplicate.name));
          else { msgs.push(t('imp.track', r.name)); lastId = r.id; }
        }
      } catch (e) {
        const m = e.message;
        msgs.push(m === 'not-vastra' ? t('imp.notVastra') : m === 'newer-format' ? t('imp.newer') : m === 'no-points' ? t('imp.noPoints') : t('imp.bad', f.name));
      }
    }
    if (msgs.length) toast(msgs.join(' '), { ms: 6000 });
    if (files.length === 1 && lastId) go('#/a/' + lastId); else render();
  });

  /* ================= Giao diện chung ================= */
  function applyTheme() {
    const th = Store.settings.theme === 'light' ? 'light' : 'dark';
    document.documentElement.dataset.theme = th;
    try { localStorage.setItem('vastra_theme', th); } catch (e) {}
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = th === 'light' ? '#f6f7f4' : '#0b0c0e';
  }
  function applyChrome() {
    document.querySelectorAll('[data-t]').forEach(e => { e.textContent = t(e.dataset.t); });
  }

  /* ================= Service worker: offline + báo bản mới ================= */
  function registerSW() {
    if (!('serviceWorker' in navigator) || location.protocol === 'file:') return;
    // Lần mở đầu tiên chưa có service worker: khi nó vừa nhận quản lý trang thì KHÔNG tải lại (chỉ tải lại khi là bản cập nhật).
    const hadController = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.register('sw.js').then(reg => {
      const ask = w => w && w.addEventListener('statechange', () => {
        if (w.state === 'installed' && navigator.serviceWorker.controller)
          toast(t('common.update'), { ms: 0, action: '↻', onAction: () => { w.postMessage('skip'); } });
      });
      ask(reg.installing);
      reg.addEventListener('updatefound', () => ask(reg.installing));
    }).catch(() => {});
    let reloaded = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadController || reloaded || Recorder.state !== 'idle') return; // đang ghi thì không tải lại
      reloaded = true; location.reload();
    });
  }

  /* ================= Khởi động ================= */
  async function boot() {
    await Promise.all([Cloud.init(), DB.open()]);
    await Store.init();
    I18n.setLang(Store.settings.lang);
    applyTheme(); applyChrome();
    Store.on(w => { if (w === 'sync:start' || w === 'sync:ok' || (w && w.type === 'sync:error')) refreshSyncDot(); });
    if (await Recorder.restore()) { toast(t('rec.restored')); if (!location.hash.startsWith('#/record')) location.hash = '#/record'; }
    await render();
    registerSW();
    if (Store.isOwner()) doSync();
  }
  boot().catch(e => { console.error(e); view.replaceChildren(h('div', { class: 'empty' }, t('err.generic', e.message))); });

  // Cho test truy cập vài hàm nội bộ.
  window.VastraUI = { render, go, showLock, hideLock, autoName, computeRecords };
})();
