/* Vastra — ngôn ngữ (Tiếng Việt / English) và định dạng số, thời gian, pace. */
'use strict';
const I18n = (() => {
  const S = {
    vi: {
      'tab.feed': 'Hoạt động', 'tab.record': 'Ghi', 'tab.stats': 'Thống kê', 'tab.me': 'Bạn',
      'sport.run': 'Chạy bộ', 'sport.ride': 'Đạp xe', 'sport.walk': 'Đi bộ', 'sport.hike': 'Leo núi', 'sport.all': 'Tất cả',
      'unit.km': 'km', 'unit.m': 'm', 'unit.kmh': 'km/h', 'unit.perkm': '/km',
      'stat.distance': 'Quãng đường', 'stat.moving': 'Thời gian di chuyển', 'stat.elapsed': 'Tổng thời gian',
      'stat.pace': 'Pace TB', 'stat.speed': 'Tốc độ TB', 'stat.gain': 'Độ cao tăng', 'stat.maxSpeed': 'Tốc độ tối đa',
      'stat.time': 'Thời gian', 'stat.count': 'Hoạt động', 'stat.now': 'Hiện tại', 'stat.bestPace': 'Pace nhanh nhất',
      'feed.title': 'Hoạt động', 'feed.empty': 'Chưa có hoạt động nào', 'feed.emptyHint': 'Bấm Ghi để bắt đầu, hoặc + để nhập file GPX / nhập tay.',
      'feed.thisWeek': 'Tuần này', 'feed.guest': 'Chế độ Khách: dữ liệu chỉ nằm trên máy này. Xuất file để sao lưu.', 'feed.backup': 'Sao lưu',
      'add.title': 'Thêm hoạt động', 'add.file': 'Nhập file GPX / TCX', 'add.fileHint': 'Từ đồng hồ, app khác hoặc file đã xuất',
      'add.manual': 'Nhập tay', 'add.manualHint': 'Quãng đường, thời gian — không có bản đồ',
      'rec.start': 'Bắt đầu', 'rec.pause': 'Tạm dừng', 'rec.resume': 'Tiếp tục', 'rec.finish': 'Kết thúc', 'rec.discard': 'Bỏ',
      'rec.lock': 'Khóa túi', 'rec.gpsWait': 'Đang tìm GPS…', 'rec.gpsOk': 'GPS tốt', 'rec.gpsWeak': 'GPS yếu', 'rec.gpsAcc': '±{0} m',
      'rec.gpsDenied': 'Vastra chưa được phép dùng vị trí. Vào Cài đặt của máy → Quyền riêng tư → Dịch vụ định vị để bật cho trình duyệt.',
      'rec.gpsUnsupported': 'Trình duyệt này không hỗ trợ GPS.', 'rec.gpsNoPerm': 'Chưa có quyền vị trí',
      'rec.paused': 'Đã tạm dừng', 'rec.recording': 'Đang ghi',
      'rec.noWake': 'Máy không tự giữ màn hình sáng được: hãy đặt Tự động khóa = Không bao giờ khi chạy (Cài đặt → Màn hình).',
      'rec.keepOn': 'Giữ màn hình sáng khi ghi — nếu màn hình tắt, GPS sẽ ngừng. Dùng Khóa túi để chống chạm nhầm.',
      'rec.gap': 'Mất GPS {0} — đã nối thẳng (ước lượng).',
      'rec.tooShort': 'Hoạt động quá ngắn, chưa có đủ điểm GPS để lưu.',
      'rec.confirmDiscard': 'Bỏ hoạt động đang ghi? Không khôi phục được.',
      'rec.confirmFinish': 'Kết thúc và lưu hoạt động?',
      'rec.restored': 'Đã khôi phục hoạt động đang ghi dở.',
      'lock.slide': 'Kéo để mở khóa', 'lock.hint': 'Màn hình đã khóa — chạm sẽ không có tác dụng',
      'voice.split': '{0} ki lô mét. Thời gian {1}. Pace {2}.', 'voice.splitRide': '{0} ki lô mét. Thời gian {1}. Tốc độ {2} ki lô mét giờ.',
      'detail.splits': 'Split', 'detail.elev': 'Độ cao', 'detail.photos': 'Ảnh', 'detail.notes': 'Ghi chú',
      'detail.notesPh': 'Cảm nhận, thời tiết, giày…', 'detail.addPhoto': 'Thêm ảnh', 'detail.edit': 'Sửa', 'detail.delete': 'Xóa',
      'detail.gpx': 'Xuất GPX', 'detail.estimated': '{0} được ước lượng do mất GPS (nét đứt trên bản đồ).',
      'detail.confirmDelete': 'Xóa hoạt động này? Không khôi phục được.', 'detail.pr': 'Kỷ lục', 'detail.notFound': 'Không tìm thấy hoạt động.',
      'detail.manual': 'Nhập tay', 'detail.km': 'Km', 'detail.paceCol': 'Pace', 'detail.speedCol': 'Tốc độ', 'detail.elevCol': 'Độ cao',
      'edit.title': 'Sửa hoạt động', 'edit.newTitle': 'Nhập tay', 'edit.name': 'Tên', 'edit.type': 'Môn', 'edit.date': 'Ngày giờ',
      'edit.distance': 'Quãng đường (km)', 'edit.duration': 'Thời gian (giờ : phút : giây)', 'edit.gain': 'Độ cao tăng (m)',
      'edit.save': 'Lưu', 'edit.cancel': 'Hủy', 'edit.invalid': 'Hãy nhập quãng đường hoặc thời gian.',
      'name.morning': '{0} buổi sáng', 'name.noon': '{0} buổi trưa', 'name.afternoon': '{0} buổi chiều', 'name.evening': '{0} buổi tối', 'name.night': '{0} ban đêm',
      'stats.week': 'Tuần', 'stats.month': 'Tháng', 'stats.year': 'Năm', 'stats.goals': 'Mục tiêu', 'stats.records': 'Kỷ lục cá nhân',
      'stats.longest': 'Xa nhất', 'stats.biggestClimb': 'Leo cao nhất', 'stats.longestTime': 'Lâu nhất', 'stats.noRecords': 'Chưa có kỷ lục — hãy ghi vài hoạt động có GPS.',
      'stats.goalWeek': 'Tuần này', 'stats.goalMonth': 'Tháng này', 'stats.noGoals': 'Chưa đặt mục tiêu. Vào Bạn → Mục tiêu.',
      'me.account': 'Tài khoản', 'me.guest': 'Khách', 'me.guestDesc': 'Dữ liệu chỉ lưu trên máy này. Xóa dữ liệu trình duyệt hoặc gỡ app là mất — hãy Xuất file để sao lưu.',
      'me.owner': 'Owner', 'me.ownerDesc': 'Dữ liệu đồng bộ lên Supabase, có trên mọi máy bạn đăng nhập.',
      'me.pending': '{0} hoạt động chưa đồng bộ được sẽ mất khỏi máy này (chưa lên Supabase). Vẫn đăng xuất?',
      'me.login': 'Đăng nhập Owner', 'me.email': 'Email', 'me.password': 'Mật khẩu', 'me.logout': 'Đăng xuất', 'me.syncNow': 'Đồng bộ ngay',
      'me.syncedAt': 'Đồng bộ lần cuối: {0}', 'me.never': 'chưa', 'me.syncing': 'Đang đồng bộ…', 'me.syncErr': 'Chưa đồng bộ được: {0}',
      'me.noCloud': 'Chưa cấu hình Supabase (supabase/config.json).',
      'me.adopt': 'Máy này có {0} hoạt động của Khách. Chép vào tài khoản Owner?', 'me.adopted': 'Đã chép {0} hoạt động vào tài khoản.',
      'me.goals': 'Mục tiêu (km)', 'me.perWeek': 'Mỗi tuần', 'me.perMonth': 'Mỗi tháng', 'me.saved': 'Đã lưu',
      'me.data': 'Dữ liệu', 'me.export': 'Xuất file sao lưu (JSON)', 'me.exportHint': '{0} hoạt động, kèm ảnh',
      'me.import': 'Nhập file', 'me.importHint': 'JSON đã xuất (gộp, không mất gì) hoặc GPX / TCX',
      'me.settings': 'Cài đặt', 'me.lang': 'Ngôn ngữ', 'me.theme': 'Giao diện', 'me.dark': 'Tối', 'me.light': 'Sáng',
      'me.autoLock': 'Tự Khóa túi khi đang ghi', 'me.off': 'Tắt', 'me.after': 'Sau {0} giây',
      'me.voice': 'Đọc thông báo mỗi km', 'me.accuracy': 'Bỏ điểm GPS sai số lớn hơn',
      'me.help': 'Cài lên màn hình chính', 'me.helpIos': 'iPhone / iPad: mở bằng Safari → nút Chia sẻ → Thêm vào MH chính.',
      'me.helpAndroid': 'Android: mở bằng Chrome → menu ⋮ → Cài đặt ứng dụng (hoặc Thêm vào màn hình chính).',
      'me.helpGps': 'Mẹo GPS: đứng ngoài trời 10–20 giây trước khi bấm Bắt đầu. Trên iPhone có thể bật Truy cập được hướng dẫn (Cài đặt → Trợ năng) để khóa cảm ứng hoàn toàn khi bỏ túi.',
      'me.storage': 'Đang dùng {0} bộ nhớ trên máy',
      'imp.done': 'Đã nhập: {0} mới, {1} cập nhật, {2} bỏ qua.', 'imp.track': 'Đã nhập "{0}".', 'imp.dup': 'Hoạt động này đã có ("{0}").',
      'imp.bad': 'Không đọc được file: {0}', 'imp.notVastra': 'Đây không phải file Vastra.', 'imp.newer': 'File được xuất từ bản Vastra mới hơn — hãy cập nhật app.',
      'imp.noPoints': 'File không có điểm GPS.', 'imp.fit': 'File .FIT chưa được hỗ trợ — hãy xuất GPX từ đồng hồ / app.',
      'err.offline': 'Không có mạng', 'err.badCred': 'Sai email hoặc mật khẩu', 'err.expired': 'Phiên đăng nhập hết hạn, hãy đăng nhập lại',
      'err.generic': 'Có lỗi: {0}',
      'ios.install': 'Cài Vastra lên màn hình chính để dùng như app: nút Chia sẻ → Thêm vào MH chính.',
      'common.ok': 'OK', 'common.close': 'Đóng', 'common.today': 'Hôm nay', 'common.yesterday': 'Hôm qua', 'common.update': 'Có bản mới — chạm để tải lại',
    },
    en: {
      'tab.feed': 'Activities', 'tab.record': 'Record', 'tab.stats': 'Stats', 'tab.me': 'You',
      'sport.run': 'Run', 'sport.ride': 'Ride', 'sport.walk': 'Walk', 'sport.hike': 'Hike', 'sport.all': 'All',
      'unit.km': 'km', 'unit.m': 'm', 'unit.kmh': 'km/h', 'unit.perkm': '/km',
      'stat.distance': 'Distance', 'stat.moving': 'Moving time', 'stat.elapsed': 'Elapsed time',
      'stat.pace': 'Avg pace', 'stat.speed': 'Avg speed', 'stat.gain': 'Elevation gain', 'stat.maxSpeed': 'Max speed',
      'stat.time': 'Time', 'stat.count': 'Activities', 'stat.now': 'Current', 'stat.bestPace': 'Best pace',
      'feed.title': 'Activities', 'feed.empty': 'No activities yet', 'feed.emptyHint': 'Tap Record to start, or + to import a GPX file / add one manually.',
      'feed.thisWeek': 'This week', 'feed.guest': 'Guest mode: data stays on this device only. Export a file to back it up.', 'feed.backup': 'Back up',
      'add.title': 'Add activity', 'add.file': 'Import GPX / TCX file', 'add.fileHint': 'From a watch, another app or an exported file',
      'add.manual': 'Manual entry', 'add.manualHint': 'Distance and time — no map',
      'rec.start': 'Start', 'rec.pause': 'Pause', 'rec.resume': 'Resume', 'rec.finish': 'Finish', 'rec.discard': 'Discard',
      'rec.lock': 'Pocket lock', 'rec.gpsWait': 'Finding GPS…', 'rec.gpsOk': 'GPS good', 'rec.gpsWeak': 'GPS weak', 'rec.gpsAcc': '±{0} m',
      'rec.gpsDenied': 'Vastra is not allowed to use your location. Open the device Settings → Privacy → Location Services and allow it for the browser.',
      'rec.gpsUnsupported': 'This browser does not support GPS.', 'rec.gpsNoPerm': 'No location permission',
      'rec.paused': 'Paused', 'rec.recording': 'Recording',
      'rec.noWake': 'This device cannot keep the screen on automatically: set Auto-Lock to Never while you run (Settings → Display).',
      'rec.keepOn': 'The screen stays on while recording — if it turns off, GPS stops. Use Pocket lock to avoid accidental taps.',
      'rec.gap': 'GPS lost for {0} — joined with a straight line (estimated).',
      'rec.tooShort': 'Activity too short — not enough GPS points to save.',
      'rec.confirmDiscard': 'Discard the current recording? This cannot be undone.',
      'rec.confirmFinish': 'Finish and save this activity?',
      'rec.restored': 'Restored the recording in progress.',
      'lock.slide': 'Slide to unlock', 'lock.hint': 'Screen locked — taps are ignored',
      'voice.split': '{0} kilometers. Time {1}. Pace {2}.', 'voice.splitRide': '{0} kilometers. Time {1}. Speed {2} kilometers per hour.',
      'detail.splits': 'Splits', 'detail.elev': 'Elevation', 'detail.photos': 'Photos', 'detail.notes': 'Notes',
      'detail.notesPh': 'How it felt, weather, shoes…', 'detail.addPhoto': 'Add photo', 'detail.edit': 'Edit', 'detail.delete': 'Delete',
      'detail.gpx': 'Export GPX', 'detail.estimated': '{0} estimated because GPS was lost (dashed on the map).',
      'detail.confirmDelete': 'Delete this activity? This cannot be undone.', 'detail.pr': 'Record', 'detail.notFound': 'Activity not found.',
      'detail.manual': 'Manual', 'detail.km': 'Km', 'detail.paceCol': 'Pace', 'detail.speedCol': 'Speed', 'detail.elevCol': 'Elev',
      'edit.title': 'Edit activity', 'edit.newTitle': 'Manual entry', 'edit.name': 'Name', 'edit.type': 'Sport', 'edit.date': 'Date & time',
      'edit.distance': 'Distance (km)', 'edit.duration': 'Duration (h : m : s)', 'edit.gain': 'Elevation gain (m)',
      'edit.save': 'Save', 'edit.cancel': 'Cancel', 'edit.invalid': 'Enter a distance or a duration.',
      'name.morning': 'Morning {0}', 'name.noon': 'Lunch {0}', 'name.afternoon': 'Afternoon {0}', 'name.evening': 'Evening {0}', 'name.night': 'Night {0}',
      'stats.week': 'Week', 'stats.month': 'Month', 'stats.year': 'Year', 'stats.goals': 'Goals', 'stats.records': 'Personal records',
      'stats.longest': 'Longest', 'stats.biggestClimb': 'Biggest climb', 'stats.longestTime': 'Longest time', 'stats.noRecords': 'No records yet — record a few GPS activities.',
      'stats.goalWeek': 'This week', 'stats.goalMonth': 'This month', 'stats.noGoals': 'No goals set. Go to You → Goals.',
      'me.account': 'Account', 'me.guest': 'Guest', 'me.guestDesc': 'Data is stored on this device only. Clearing browser data or removing the app deletes it — Export a file to back it up.',
      'me.owner': 'Owner', 'me.ownerDesc': 'Data syncs to Supabase and is available on every device you sign in on.',
      'me.pending': '{0} activities have not synced yet and will be lost from this device. Sign out anyway?',
      'me.login': 'Owner sign in', 'me.email': 'Email', 'me.password': 'Password', 'me.logout': 'Sign out', 'me.syncNow': 'Sync now',
      'me.syncedAt': 'Last synced: {0}', 'me.never': 'never', 'me.syncing': 'Syncing…', 'me.syncErr': 'Not synced: {0}',
      'me.noCloud': 'Supabase is not configured (supabase/config.json).',
      'me.adopt': 'This device has {0} Guest activities. Copy them into the Owner account?', 'me.adopted': 'Copied {0} activities into the account.',
      'me.goals': 'Goals (km)', 'me.perWeek': 'Per week', 'me.perMonth': 'Per month', 'me.saved': 'Saved',
      'me.data': 'Data', 'me.export': 'Export backup file (JSON)', 'me.exportHint': '{0} activities, with photos',
      'me.import': 'Import file', 'me.importHint': 'An exported JSON (merged, nothing lost) or GPX / TCX',
      'me.settings': 'Settings', 'me.lang': 'Language', 'me.theme': 'Theme', 'me.dark': 'Dark', 'me.light': 'Light',
      'me.autoLock': 'Auto pocket lock while recording', 'me.off': 'Off', 'me.after': 'After {0} s',
      'me.voice': 'Announce every km', 'me.accuracy': 'Drop GPS points less accurate than',
      'me.help': 'Install on your home screen', 'me.helpIos': 'iPhone / iPad: open in Safari → Share → Add to Home Screen.',
      'me.helpAndroid': 'Android: open in Chrome → ⋮ menu → Install app (or Add to Home screen).',
      'me.helpGps': 'GPS tip: stand outside for 10–20 seconds before tapping Start. On iPhone you can turn on Guided Access (Settings → Accessibility) to disable touch completely while it is in your pocket.',
      'me.storage': 'Using {0} of storage on this device',
      'imp.done': 'Imported: {0} new, {1} updated, {2} skipped.', 'imp.track': 'Imported "{0}".', 'imp.dup': 'This activity already exists ("{0}").',
      'imp.bad': 'Could not read the file: {0}', 'imp.notVastra': 'This is not a Vastra file.', 'imp.newer': 'This file comes from a newer Vastra — please update the app.',
      'imp.noPoints': 'The file has no GPS points.', 'imp.fit': '.FIT files are not supported yet — export GPX from your watch / app.',
      'err.offline': 'No connection', 'err.badCred': 'Wrong email or password', 'err.expired': 'Session expired, please sign in again',
      'err.generic': 'Error: {0}',
      'ios.install': 'Install Vastra on your home screen to use it like an app: Share → Add to Home Screen.',
      'common.ok': 'OK', 'common.close': 'Close', 'common.today': 'Today', 'common.yesterday': 'Yesterday', 'common.update': 'New version — tap to reload',
    },
  };

  let lang = 'vi';
  const detect = () => (/^vi\b/i.test(navigator.language || '') ? 'vi' : (navigator.language ? 'en' : 'vi'));
  function setLang(l) { lang = S[l] ? l : detect(); document.documentElement.lang = lang; }
  function t(key, ...args) {
    const s = (S[lang] && S[lang][key]) || S.vi[key] || key;
    return args.length ? s.replace(/\{(\d)\}/g, (_, i) => (args[i] != null ? args[i] : '')) : s;
  }

  /* ---------- Định dạng ---------- */
  const nf = (d) => new Intl.NumberFormat(lang === 'vi' ? 'vi-VN' : 'en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
  const km = (m, d = 2) => nf(m >= 100000 ? 1 : d).format((m || 0) / 1000);
  const int = v => nf(0).format(Math.round(v || 0));
  const pad = n => String(n).padStart(2, '0');
  function duration(s, { short = false } = {}) {
    s = Math.max(0, Math.round(s || 0));
    const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
    if (short) return h ? `${h}h ${pad(m)}m` : `${m}m ${pad(sec)}s`;
    return h ? `${h}:${pad(m)}:${pad(sec)}` : `${m}:${pad(sec)}`;
  }
  // Pace: số giây cho mỗi km → "5:30".
  function pace(meters, seconds) {
    if (!meters || !seconds || meters < 10) return '–:––';
    const p = seconds / (meters / 1000);
    if (p >= 3600) return '–:––';
    const r = Math.round(p);
    return `${Math.floor(r / 60)}:${pad(r % 60)}`;
  }
  const speed = (meters, seconds) => (!meters || !seconds ? nf(1).format(0) : nf(1).format(meters / seconds * 3.6));
  function date(iso, opts = { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }) {
    return new Date(iso).toLocaleDateString(lang === 'vi' ? 'vi-VN' : 'en-US', opts);
  }
  function time(iso) { return new Date(iso).toLocaleTimeString(lang === 'vi' ? 'vi-VN' : 'en-US', { hour: '2-digit', minute: '2-digit' }); }
  function relDay(iso) {
    const d = new Date(iso), now = new Date();
    const day = x => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
    const diff = Math.round((day(now) - day(d)) / 86400000);
    if (diff === 0) return t('common.today') + ' · ' + time(iso);
    if (diff === 1) return t('common.yesterday') + ' · ' + time(iso);
    return date(iso) + ' · ' + time(iso);
  }
  function bytes(n) {
    const u = ['B', 'KB', 'MB', 'GB']; let i = 0;
    while (n >= 1024 && i < u.length - 1) { n /= 1024; i++; }
    return nf(i ? 1 : 0).format(n) + ' ' + u[i];
  }

  return { t, setLang, detect, km, int, duration, pace, speed, date, time, relDay, bytes, nf, get lang() { return lang; } };
})();
const t = I18n.t;
