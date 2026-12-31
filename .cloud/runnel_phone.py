#!/usr/bin/env python3
"""runnel_phone.py : Runnel in Chrome on a simulated Android phone, played by finger like a newcomer. Runs on a GitHub machine, free (Runnel's repo is public).

  runnel_phone.py DIR            DIR is a clone of Runnel; its last commit is tested. Tutorial, then a map of an earlier day, poured and won. One sheet of pictures
  runnel_phone.py DIR --prove    the same, and once more with a fault planted (fires never go out), which has to be found

The commit and the pictures land on a branch cloud/<time> of Runnel's PUBLIC repo: nothing of another project may go in. Nothing goes live, no score is sent (the
game comes from the machine's own small server). Finds what a desktop Chrome can't: a tap that lands on something else, Android's own Chrome failing to open the game.
Seen working Dec 31 2026 (build 149): 4 minutes 17 seconds with --prove, Android itself up in 40 seconds. Android 15 with Chrome 124, one screen size, light look only.
"""
import json, os, pathlib, re, shutil, subprocess, sys, time, urllib.request

HERE = pathlib.Path(__file__).resolve(); SDK = pathlib.Path(os.environ.get('ANDROID_HOME', '/usr/local/lib/android/sdk')); AVDS = pathlib.Path(os.environ.get('ANDROID_AVD_HOME', '/tmp/avd'))
CHROME, FLAGS = 'com.android.chrome', 'chrome --disable-fre --no-default-browser-check --no-first-run --disable-gpu-watchdog --disable-hang-monitor'


def adb(*a, wait=60, raw=False):
    try: r = subprocess.run([SDK / 'platform-tools/adb', *a], capture_output=True, timeout=wait).stdout
    except subprocess.TimeoutExpired: r = b''
    return r if raw else r.decode(errors='replace').replace('\r', '').strip()


def until(what, seconds, every=.5):
    end = time.time() + seconds
    while time.time() < end:
        v = what()
        if v: return v
        time.sleep(every)
    return None


def boot(image):
    """A fresh Android of a small phone, set up the usual way Google's guides describe."""
    t, tools, env = time.time(), SDK / 'cmdline-tools/latest/bin', {**os.environ, 'ANDROID_AVD_HOME': str(AVDS)}; AVDS.mkdir(parents=True, exist_ok=True)
    subprocess.run([tools / 'sdkmanager', 'emulator', 'platform-tools', image], stdin=subprocess.DEVNULL, capture_output=True)
    made = subprocess.run([tools / 'avdmanager', 'create', 'avd', '--name', 'web', '--package', image, '--device', 'Nexus 4'], input=b'no', capture_output=True, env=env)
    conf = AVDS / 'web.avd/config.ini'
    if made.returncode or not conf.exists(): sys.exit('FAIL: no Android image: ' + (made.stderr or made.stdout).decode()[-400:])
    lines = [l for l in conf.read_text().splitlines() if 'dataPartition' not in l]; conf.write_text('\n'.join([*lines, 'disk.dataPartition.size=3G', '']))
    print(f'image ready after {time.time() - t:.0f} s', flush=True); t = time.time()
    p = subprocess.Popen([SDK / 'emulator/emulator', '@web', '-no-window', '-no-audio', '-no-boot-anim', '-no-snapshot', '-gpu', 'swiftshader_indirect'], stdout=open('/tmp/emu.log', 'w'), stderr=subprocess.STDOUT, env=env)
    up = until(lambda: p.poll() is not None or adb('shell', 'getprop sys.boot_completed', wait=10) == '1', 400, 2)
    if not up or p.poll() is not None: sys.exit('FAIL: no Android: ' + pathlib.Path('/tmp/emu.log').read_text()[-500:])
    print(f'Android is up after {time.time() - t:.0f} s', flush=True)


class Wrong(Exception): pass


class Page:
    """The page in the phone's Chrome: asked through its own door for tools, but touched only by a finger on the glass."""
    def __init__(self, port):
        import websocket
        adb('shell', f'am start -a android.intent.action.VIEW -d http://localhost:{port}/ -p {CHROME}'); adb('forward', 'tcp:9222', 'localabstract:chrome_devtools_remote')
        def find():
            try: return next((t for t in json.load(urllib.request.urlopen('http://localhost:9222/json', timeout=3)) if f':{port}/' in t['url'] and t['type'] == 'page'), None)
            except (OSError, ValueError): return None
        t = until(find, 60)
        if not t: raise Wrong('Chrome did not open the game')
        self.ws = websocket.create_connection(t['webSocketDebuggerUrl'], suppress_origin=True, timeout=30); self.n, self.errors, self.top = 0, [], 0
        self.ask('Runtime.enable')
        self.js("window.__f = null; addEventListener('pointerdown', e => { __f = { x: e.clientX, y: e.clientY, t: e.target }; }, true); 1")

    def ask(self, method, **params):
        self.n += 1; self.ws.send(json.dumps({'id': self.n, 'method': method, 'params': params}))
        while True:
            m = json.loads(self.ws.recv())
            if m.get('method') == 'Runtime.exceptionThrown': d = m['params']['exceptionDetails']; self.errors.append((d.get('exception', {}).get('description') or d['text'])[:200])
            if m.get('id') == self.n: return m.get('result', {})

    def js(self, code):
        r = self.ask('Runtime.evaluate', expression=code, returnByValue=True, awaitPromise=True)
        if 'exceptionDetails' in r: raise Wrong('in the page: ' + str(r['exceptionDetails'].get('exception', {}).get('description'))[:300])
        return r.get('result', {}).get('value')

    def place(self, sel):
        """Where it lies now, once it stands still; None if it isn't to be seen."""
        return self.js("""(async s => { const e = [...document.querySelectorAll(s)].find(k => k.checkVisibility && k.checkVisibility({ visibilityProperty: true })); if (!e || e.disabled) return null; e.scrollIntoView({ block: 'nearest' });
          const a = e.getBoundingClientRect(); await new Promise(r => setTimeout(r, 200)); const b = e.getBoundingClientRect(); if (Math.abs(a.top - b.top) + Math.abs(a.left - b.left) > 1) return null;
          const x = b.left + b.width / 2, y = b.top + b.height / 2, on = document.elementFromPoint(x, y);
          if (!on || !(e === on || e.contains(on))) { window.__over = on ? on.id || on.className || on.tagName : 'the edge of the screen'; return null; }     // a sheet still sliding away: wait. One that stays is a fault
          window.__want = e; window.__over = ''; return [x, y, devicePixelRatio]; })(%s)""" % json.dumps(sel))

    def tap(self, sel, wait=20):
        for _ in range(3):
            at = until(lambda: self.place(sel), wait)
            if not at: raise Wrong(f"can't be tapped: {sel}, " + ('under ' + str(self.js('window.__over')) if self.js("window.__over || ''") else 'not to be seen'))
            x, y, d = at; self.js('__f = null'); adb('shell', f'input tap {round(x * d)} {round(y * d + self.top)}')
            f = until(lambda: self.js("__f && { x: __f.x, y: __f.y, on: __want === __f.t || __want.contains(__f.t), what: (__f.t.id || __f.t.className || __f.t.tagName) + '' }"), 5, .2)
            if f and abs(f['y'] - y) <= 4:
                if f['on']: return
                raise Wrong(f"the finger on {sel} meets {f['what']}")
            self.top += round((y - f['y']) * d) if f else 60 if self.top == 0 else 0  # the bar of Chrome lies above the page: learnt from where the finger came down
            if f and f['on']: return
        raise Wrong(f'the finger does not reach {sel}')

    def shows(self, code, what, wait=20):
        if not until(lambda: self.js(code), wait): raise Wrong(what)


def picture(name, most=25):
    """The glass runs seconds behind the page here (no graphics card): wait until it stands still for three looks in a row."""
    end, last, same = time.time() + most, b'', 0
    while time.time() < end and same < 3:
        now = adb('exec-out', 'screencap', '-p', raw=True); same = same + 1 if now and now == last else 0; last = now or last; time.sleep(1.2)
    if same < 3: print(f'   picture {name}: something still moved after {most} s', flush=True)
    pathlib.Path(f'/tmp/shots/{name}.png').write_bytes(last)


def play(folder, port, tag):
    """A newcomer's first minutes. Returns what was wrong, or ''."""
    srv = subprocess.Popen(['node', 'tools/dev/devserver.mjs'], cwd=folder, env={**os.environ, 'ROOT': str(folder), 'PORT': str(port)}, stdout=subprocess.DEVNULL); p = None; t = time.time()
    try:
        until(lambda: subprocess.run(['curl', '-sfo', '/dev/null', f'http://localhost:{port}/']).returncode == 0, 15); adb('reverse', f'tcp:{port}', f'tcp:{port}')
        adb('shell', f'am force-stop {CHROME}'); p = Page(port); go = "document.querySelector('#learnPour').textContent.trim()"
        p.shows("(e => !!e && e.checkVisibility())(document.querySelector('#lwTry'))", "the first page doesn't offer the tutorial", 60); picture(tag + '1-opened')
        p.tap('#lwTry'); p.tap('#learnPour'); p.shows("!!document.querySelector('#learnBoard .cell[aria-label*=\"tap here\"]')", 'the tutorial does not show where to tap')
        p.tap('#learnBoard .cell[aria-label*="tap here"]'); p.shows("!!document.querySelector('#learnBoard .cell[aria-label*=\", stone\"]')", 'the stone did not land in the tutorial')
        p.tap('#learnPour'); p.shows(go + "==='Next'", "the tutorial's fires did not go out"); picture(tag + '2-tutorial')
        p.tap('#learnPour'); p.shows(go + "==='Pour'", 'no second lesson'); p.tap('#learnPour'); p.shows(go + "==='Continue'", 'the second lesson does not end'); p.tap('#learnPour')
        p.tap('#learnEnd [data-learn="b"]'); p.tap('#btnDiff'); p.tap('[data-mode="past"]')
        day = until(lambda: p.js("(e => e && e.dataset.pk)(document.querySelector('[data-pd=\"b\"]'))"), 20)
        if not day: raise Wrong('no earlier day to choose')
        p.tap('[data-pd="b"]'); p.shows("/\\d/.test(document.querySelector('#btnDiff').textContent) && !!document.querySelector('#board .cell.flower')", 'the earlier map did not open')
        time.sleep(2); picture(tag + '3-map')
        stones = p.js("(async () => { const m = (await (await fetch('maps/%s.json')).json())['%s'].b; return Array.from(Runnel.solveMap(Runnel.unpackMap(m))); })()" % (day[:7], day))
        for i in stones: p.tap(f'#board .cell:nth-child({i + 1})'); p.shows(f"/, stone/.test(document.querySelectorAll('#board .cell')[{i}].getAttribute('aria-label'))", f'the stone on square {i + 1} did not land', 8)
        p.tap('#pourGo'); p.shows("(f => f.length > 0 && f.every(c => c.classList.contains('bloom')))([...document.querySelectorAll('#board .cell.flower')])", 'the map was not won: a fire still burns', 30)
        time.sleep(3); picture(tag + '4-won')
        return 'faults in the page: ' + '; '.join(p.errors) if p.errors else ''
    except Wrong as e: picture(tag + '9-stopped'); return str(e) + (' | ' + '; '.join(p.errors) if p and p.errors else '')
    finally: srv.terminate(); print(f'   played for {time.time() - t:.0f} s', flush=True)


def there(what):
    pathlib.Path('/tmp/shots').mkdir(exist_ok=True); boot('system-images;android-35;google_apis;x86_64')
    adb('root'); time.sleep(3); adb('wait-for-device'); pathlib.Path('/tmp/flags').write_text(FLAGS); adb('push', '/tmp/flags', '/data/local/tmp/chrome-command-line')
    adb('shell', f'chmod 644 /data/local/tmp/chrome-command-line; am set-debug-app --persistent {CHROME}; pm grant {CHROME} android.permission.POST_NOTIFICATIONS; settings put global hide_error_dialogs 1; svc power stayon true; input keyevent KEYCODE_WAKEUP; wm dismiss-keyguard')
    print('Chrome ' + (re.search(r'versionName=([\d.]+)', adb('shell', f'dumpsys package {CHROME}')) or ['', 'is missing'])[1], flush=True); time.sleep(10)
    root, code = pathlib.Path.cwd(), 0
    wrong = play(root, 8123, ''); print('FAIL: ' + wrong if wrong else 'PASS: opened, tutorial done, an earlier map won, by finger', flush=True); code |= bool(wrong)
    if what == 'prove':
        bad = pathlib.Path('/tmp/bad'); shutil.copytree(root, bad); f = bad / 'app.js'; s = f.read_text(); f.write_text(s.replace("c.classList.toggle('bloom', bl)", "c.classList.toggle('bloom', false)"))
        if f.read_text() == s: sys.exit('FAIL: the fault could not be planted: app.js has changed')
        wrong = play(bad, 8124, 'bad-'); print('planted fault ' + ('found: ' + wrong if 'fire' in wrong else 'NOT FOUND ' + wrong), flush=True); code |= 'fire' not in wrong
    from PIL import Image
    ims = [Image.open(p).convert('RGB') for p in sorted(pathlib.Path('/tmp/shots').glob('*.png'), key=lambda p: ('bad' in p.name, p.name)) if p.stat().st_size]; ims = [i.resize((360, i.height * 360 // i.width)) for i in ims]
    sheet = Image.new('RGB', (368 * len(ims), max(i.height for i in ims))); [sheet.paste(p, (i * 368, 0)) for i, p in enumerate(ims)]; sheet.save('phone-sheet.jpg', quality=85)
    return code


if __name__ == '__main__':
    a = sys.argv[1:]
    if a[:1] == ['there']: sys.exit(there(a[1]))
    if not a or not (pathlib.Path(a[0]) / 'wrangler.jsonc').exists(): sys.exit(__doc__)
    what = 'prove' if '--prove' in a else 'play'; at = '.cloud/runnel_phone.py'
    sys.exit(subprocess.run([sys.executable, HERE.parent / 'cloud.py', 'run', a[0], f'pip install -q pillow websocket-client; python3 {at} there {what}', '--file', f'{HERE}={at}', '--get', 'phone-sheet.jpg', '--max', '15', '--to', f'/tmp/runnel-phone-{what}']).returncode)
