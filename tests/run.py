"""Chạy test của Vastra trong trình duyệt headless (Edge hoặc Chrome), kèm máy chủ Supabase GIẢ
(chỉ trong bộ nhớ — không bao giờ đụng tới Supabase thật).

Cách dùng (từ thư mục vastra):
    py tests/run.py               # chạy test, in kết quả
    py tests/run.py --shots       # chạy test rồi chụp màn hình các trang (tests/shots/*.png, khổ iPhone)
    py tests/run.py --serve       # mở máy chủ để xem trang test / app trong trình duyệt của bạn
"""
import http.server, json, os, shutil, socket, subprocess, sys, tempfile, threading, time, urllib.parse
from datetime import datetime, timezone

for _s in (sys.stdout, sys.stderr):
    try:
        _s.reconfigure(encoding="utf-8")
    except Exception:
        pass
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TIMEOUT = 120
result, done = {}, threading.Event()

UID = '11111111-2222-4333-8444-555555555555'
FAKE = {'rows': {}, 'files': {}, 'meta': {}}


def now_iso():
    # Giống PostgREST: 6 chữ số phần giây và múi giờ +00:00 (Safari không tự đọc được dạng này).
    time.sleep(0.002)
    return datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:%M:%S.%f') + '+00:00'


class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **k):
        super().__init__(*a, directory=ROOT, **k)

    def log_message(self, *a):
        pass

    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()

    def body(self):
        n = int(self.headers.get('Content-Length') or 0)
        return self.rfile.read(n) if n else b''

    def reply(self, code, obj=None, raw=None, ctype='application/json'):
        data = raw if raw is not None else (b'' if obj is None else json.dumps(obj).encode())
        self.send_response(code)
        self.send_header('Content-Type', ctype)
        self.send_header('Content-Length', str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def authed(self):
        return self.headers.get('Authorization') == 'Bearer tok' and self.headers.get('apikey')

    # ---------------- Supabase giả ----------------
    def fake(self, method):
        u = urllib.parse.urlparse(self.path)
        path, q = u.path[len('/fake'):], urllib.parse.parse_qs(u.query)
        if path == '/config.json':
            return self.reply(200, {'url': f'http://127.0.0.1:{PORT}/fake', 'publishableKey': 'sb_publishable_test', 'bucket': 'vastra'})
        if path == '/reset':
            FAKE['rows'].clear(); FAKE['files'].clear(); FAKE['meta'].clear()
            return self.reply(200, {})
        if path == '/state':
            return self.reply(200, {'rows': FAKE['rows'], 'files': sorted(FAKE['files']), 'meta': FAKE['meta']})
        if path == '/auth/v1/token':
            b = json.loads(self.body() or b'{}')
            if q.get('grant_type') == ['password'] and b.get('password') != 'pw':
                return self.reply(400, {'error': 'invalid_grant', 'error_description': 'Invalid login credentials'})
            return self.reply(200, {'access_token': 'tok', 'refresh_token': 'r', 'expires_in': 3600,
                                    'user': {'id': UID, 'email': 'owner@example.com'}})
        if not self.authed():
            return self.reply(401, {'message': 'JWT expired'})
        if path == '/auth/v1/logout':
            return self.reply(204)
        if path == '/auth/v1/user':
            if method == 'PUT':
                FAKE['meta'].update(json.loads(self.body()).get('data', {}))
            return self.reply(200, {'id': UID, 'email': 'owner@example.com', 'user_metadata': FAKE['meta']})
        if path == '/rest/v1/vastra_activities':
            if method == 'GET':
                rows = sorted(FAKE['rows'].values(), key=lambda r: (r['server_at'], r['id']))
                gt = q.get('server_at', [None])[0]
                if gt:
                    since = gt[3:]
                    # so sánh theo thời gian thật, không theo chuỗi
                    def ts(s):
                        return datetime.fromisoformat(s.replace('Z', '+00:00'))
                    rows = [r for r in rows if ts(r['server_at']) > ts(since)]
                off, lim = int(q.get('offset', ['0'])[0]), int(q.get('limit', ['1000'])[0])
                return self.reply(200, rows[off:off + lim])
            if method == 'POST':
                for r in json.loads(self.body()):
                    FAKE['rows'][r['id']] = {'id': r['id'], 'data': r['data'], 'deleted': bool(r.get('deleted')), 'server_at': now_iso()}
                return self.reply(201)
        prefix = '/storage/v1/object/'
        if path.startswith(prefix):
            rest = urllib.parse.unquote(path[len(prefix):])
            if method == 'POST' and rest.startswith('vastra/'):
                if not rest.startswith(f'vastra/{UID}/photos/'):
                    return self.reply(403, {'message': 'new row violates row-level security policy'})
                FAKE['files'][rest[len('vastra/'):]] = self.body()
                return self.reply(200, {'Key': rest})
            if method == 'GET' and rest.startswith('authenticated/vastra/'):
                f = FAKE['files'].get(rest[len('authenticated/vastra/'):])
                return self.reply(200, raw=f, ctype='image/jpeg') if f is not None else self.reply(404, {'message': 'not found'})
            if method == 'DELETE' and rest == 'vastra':
                for p in json.loads(self.body()).get('prefixes', []):
                    FAKE['files'].pop(p, None)
                return self.reply(200, [])
        return self.reply(404, {'message': 'no route ' + path})

    def do_GET(self):
        if self.path.startswith('/fake/'):
            return self.fake('GET')
        super().do_GET()

    def do_PUT(self):
        return self.fake('PUT') if self.path.startswith('/fake/') else self.reply(405)

    def do_DELETE(self):
        return self.fake('DELETE') if self.path.startswith('/fake/') else self.reply(405)

    def do_POST(self):
        if self.path.startswith('/fake/'):
            return self.fake('POST')
        if self.path == '/__result':
            result.update(json.loads(self.body()))
            self.reply(200, {})
            done.set()
            return
        self.reply(404)


def free_port():
    s = socket.socket(); s.bind(('127.0.0.1', 0)); p = s.getsockname()[1]; s.close(); return p


def find_browser():
    cands = [r'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe',
             r'C:\Program Files\Microsoft\Edge\Application\msedge.exe',
             r'C:\Program Files\Google\Chrome\Application\chrome.exe',
             shutil.which('chrome') or '', shutil.which('chromium') or '', shutil.which('google-chrome') or '']
    return next((c for c in cands if c and os.path.exists(c)), None)


def run_browser(browser, profile, args):
    return subprocess.Popen([browser, '--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
                             f'--user-data-dir={profile}', *args], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)


PORT = free_port()


def main():
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', PORT), Handler)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    base = f'http://127.0.0.1:{PORT}'
    if '--serve' in sys.argv:
        print(f'Trang test: {base}/tests/index.html\nApp:       {base}/index.html\nCtrl+C để dừng.')
        try:
            threading.Event().wait()
        except KeyboardInterrupt:
            return 0
    browser = find_browser()
    if not browser:
        print('Không tìm thấy Edge / Chrome.'); return 2
    profile = tempfile.mkdtemp(prefix='vastra-test-')
    try:
        p = run_browser(browser, profile, ['--window-size=390,844', f'{base}/tests/index.html'])
        ok = done.wait(TIMEOUT)
        p.kill(); p.wait()
        if not ok:
            print('Hết thời gian chờ kết quả test.'); return 1
        fails = 0
        for r in result.get('results', []):
            mark = {'pass': '✓', 'fail': '✗', 'skip': '-'}[r['status']]
            print(f"{mark} {r['name']}" + (f"\n    {r['msg']}" if r.get('msg') else ''))
            fails += r['status'] == 'fail'
        print(f"\n{len(result.get('results', [])) - fails} đạt, {fails} lỗi")
        if '--shots' in sys.argv and not fails:
            sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
            import cdp
            out = os.path.join(ROOT, 'tests', 'shots'); os.makedirs(out, exist_ok=True)
            b = cdp.Browser(browser, profile, port=free_port())
            try:
                b.phone()   # iPhone 14 / 15: 390 × 844, mật độ điểm ảnh 3
                ready = "location.pathname.endsWith('/index.html') && document.querySelector('#view') && document.querySelector('#view').children.length > 0"
                for name, hash_ in [('feed', '#/feed'), ('stats', '#/stats'), ('me', '#/me'), ('detail', '#/a/sample'),
                                    ('record', '#/record'), ('lock', '#/record?lock')]:
                    for theme in ('dark', 'light'):
                        b.goto(f'{base}/tests/shot.html?theme={theme}{hash_}', ready=ready, settle=2.5 if name in ('detail', 'record', 'lock') else 1)
                        b.shot(os.path.join(out, f'{name}-{theme}.png'))
                b.goto('about:blank')
            finally:
                b.close()
            print('Ảnh chụp:', out)
        return 1 if fails else 0
    finally:
        shutil.rmtree(profile, ignore_errors=True)
        srv.shutdown()


if __name__ == '__main__':
    sys.exit(main())
