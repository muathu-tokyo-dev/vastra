"""Kiểm tra Owner với Supabase THẬT, trên trang thật (GitHub Pages).

Tạo 1 hoạt động thử "[Vastra test]" kèm 1 ảnh → đồng bộ lên → giả lập máy thứ hai kéo về → xóa → kiểm tra đã xóa.
Không đụng tới dữ liệu khác của bạn, không đổi mục tiêu, chỉ đăng xuất phiên của chính lần chạy này.
Sau khi chạy, trong bảng còn lại 1 dòng "đã xóa" (deleted = true, không có nội dung) — đó là dấu để các máy khác xóa theo.

Cách dùng (từ thư mục vastra):
    py tests/owner_live.py           # thử code TRÊN MÁY này với Supabase thật; hỏi mật khẩu (gõ không hiện ký tự)
    py tests/owner_live.py --live    # thử bản đang chạy trên GitHub Pages

Email lấy từ giai-dieu/.env (SUPABASE_EMAIL). Mật khẩu: biến môi trường VASTRA_PW, SUPABASE_PASSWORD trong .env, hoặc hỏi.
"""
import getpass, json, os, sys, tempfile, time

for _s in (sys.stdout, sys.stderr):
    try:
        _s.reconfigure(encoding='utf-8')
    except Exception:
        pass
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import cdp, run  # noqa: E402

LIVE = 'https://muathu-tokyo-dev.github.io/vastra/'
URL = sys.argv[sys.argv.index('--url') + 1] if '--url' in sys.argv else (LIVE if '--live' in sys.argv else None)


def creds():
    env = {}
    p = os.path.join(HERE, '..', '..', 'giai-dieu', '.env')
    if os.path.exists(p):
        for line in open(p, encoding='utf-8'):
            if '=' in line and not line.strip().startswith('#'):
                k, v = line.split('=', 1)
                env[k.strip()] = v.strip()
    email = os.environ.get('VASTRA_EMAIL') or env.get('SUPABASE_EMAIL') or input('Email Owner: ').strip()
    pw = os.environ.get('VASTRA_PW') or env.get('SUPABASE_PASSWORD') or getpass.getpass('Mật khẩu Supabase (không hiện khi gõ): ')
    return email, pw


STEPS = r"""
async (email, pw) => {
  const log = [];
  let testId = null;
  const step = (ok, msg) => { log.push((ok ? '✓ ' : '✗ ') + msg); if (!ok) throw new Error('đã ghi'); };
  try {
  if (!Cloud.ready) await Cloud.init();
  step(Cloud.ready, 'đọc supabase/config.json');
  let user;
  try { user = await Cloud.login(email, pw); } catch (e) { step(false, 'đăng nhập: ' + (e.code === 'invalid_credentials' ? 'sai email hoặc mật khẩu' : (e.code || e.message))); }
  step(!!user.id, 'đăng nhập Owner');
  await Store.switchProfile(user.id);
  const before = await Cloud.pullActivities(null);
  log.push('  (trên Supabase đang có ' + before.length + ' dòng)');
  // Dọn ảnh còn sót của các hoạt động đã xóa (ví dụ từ lần chạy trước).
  for (const r of before.filter(r => r.deleted)) {
    const left = await Cloud.listPhotos(r.id);
    if (left.length) { const n = await Cloud.removePhotos(left); log.push(`  (ảnh sót của hoạt động đã xóa ${r.id.slice(0, 8)}: ${left.length} file, xóa được ${n})`); }
  }

  // 1. Tạo hoạt động thử + ảnh, đồng bộ lên
  const pts = []; for (let i = 0; i <= 400; i++) pts.push([21.0285 + i * 0.000081, 105.8542, i * 3, 10, 0]);
  const a = await Store.save({ type: 'run', name: '[Vastra test] xóa được', start: new Date().toISOString(), source: 'gps', points: pts, notes: 'test tự động' }, { rederive: true });
  testId = a.id;
  const c = document.createElement('canvas'); c.width = 64; c.height = 48; c.getContext('2d').fillStyle = '#c6f432'; c.getContext('2d').fillRect(0, 0, 64, 48);
  const file = await new Promise(r => c.toBlob(b => r(new File([b], 't.jpg', { type: 'image/jpeg' })), 'image/jpeg'));
  await Store.addPhotos(a.id, [file]);
  await Store.sync();
  const local = await DB.get('activities', a.id);
  step(local && local.dirty === false, 'đồng bộ lên: hoạt động hết trạng thái "chưa đồng bộ"');
  step(local.photos[0] && local.photos[0].path && local.photos[0].path.startsWith(user.id + '/photos/'), 'ảnh đã lên kho riêng tư: ' + local.photos[0].path);

  // 2. Máy thứ hai: xóa sạch trên máy, kéo về từ đầu
  await DB.wipeProfile(user.id); await DB.kvDel('pulledAt:' + user.id); await Store.switchProfile(user.id);
  await Store.sync();
  const b = await Store.get(a.id);
  step(!!b, 'máy thứ hai kéo về được hoạt động');
  step(Math.abs(b.distance - a.distance) < 1 && b.notes === 'test tự động', 'số liệu và ghi chú khớp (' + (b.distance / 1000).toFixed(2) + ' km)');
  const blob = await Cloud.downloadPhoto(b.photos[0].path);
  step(blob.size > 100, 'tải ảnh từ kho về được (' + blob.size + ' byte)');

  // 3. Xóa, đồng bộ, kiểm tra trên máy chủ
  await Store.remove(a.id);
  await Store.sync();
  const rows = await Cloud.pullActivities(null);
  const row = rows.find(r => r.id === a.id);
  step(row && row.deleted === true && Object.keys(row.data).length <= 2, 'xóa đã lên máy chủ (chỉ còn dấu "đã xóa", không còn nội dung)');
  const left = await Cloud.listPhotos(a.id);
  if (left.length) {
    const n = await Cloud.removePhotos(left);
    step(false, `ảnh vẫn còn trong kho (${left.length} file); thử xóa trực tiếp: xóa được ${n} → ` + (n ? 'lệnh xóa của app không được gửi' : 'Supabase chặn lệnh xóa (quyền xóa trong setup.sql)'));
  }
  step(true, 'ảnh đã bị xóa khỏi kho (kiểm tra bằng danh sách file)');
  let cdn = false; try { await Cloud.downloadPhoto(b.photos[0].path); cdn = true; } catch (e) {}
  if (cdn) log.push('  (ghi chú: link tải ảnh cũ vẫn trả về bản lưu tạm của CDN — file thật đã xóa, bản tạm hết hạn sau ≤ 1 giờ với ảnh mới)');
  step(!(await DB.get('activities', a.id)), 'đã xóa trên máy');

  testId = null;
  } catch (e) {
    if (e.message !== 'đã ghi') log.push('✗ ' + (e.code || e.message));
    // Dừng giữa chừng: xóa hoạt động thử trên Supabase (nếu đã tạo).
    if (testId) { try { await Store.remove(testId); await Store.sync(); log.push('  (đã dọn hoạt động thử)'); } catch (e2) { log.push('  ⚠ chưa dọn được hoạt động thử "[Vastra test]" — xóa tay trong app'); } }
  }
  try { if (Cloud.loggedIn) { const uid = Cloud.user.id; await Cloud.logout(); await DB.wipeProfile(uid); } } catch (e) {}
  return log;
}
"""


def main():
    global URL
    email, pw = creds()
    if URL is None:   # mặc định: phục vụ code trên máy này (vẫn dùng Supabase THẬT theo supabase/config.json)
        import http.server, threading
        srv = http.server.ThreadingHTTPServer(('127.0.0.1', run.PORT), run.Handler)
        threading.Thread(target=srv.serve_forever, daemon=True).start()
        URL = f'http://127.0.0.1:{run.PORT}/index.html'
    print('Thử trên:', URL)
    b = cdp.Browser(run.find_browser(), tempfile.mkdtemp(prefix='vastra-owner-'), port=run.free_port())
    try:
        b.phone()
        b.goto(URL + '#/me', ready="typeof Store !== 'undefined' && document.querySelector('#view').children.length > 0", settle=1)
        expr = f'({STEPS})({json.dumps(email)}, {json.dumps(pw)}).catch(e => ["✗ " + e.message])'
        r = b.call('Runtime.evaluate', expression=expr, returnByValue=True, awaitPromise=True, timeout=120000)
        lines = r.get('result', {}).get('value') or [str(r.get('exceptionDetails', r))]
        for line in lines:
            print(line)
        ok = all(not l.startswith('✗') for l in lines)
        print('\nKẾT QUẢ:', 'ĐẠT' if ok else 'LỖI')
        return 0 if ok else 1
    finally:
        b.close()


if __name__ == '__main__':
    sys.exit(main())
