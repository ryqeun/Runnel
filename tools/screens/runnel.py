"""Pictures of every screen of Runnel in Chrome, and what is on them. Used by ../screens.py. What happens inside the page is in runnel.js, also the list of screens."""
import asyncio, io, os, pathlib, socket, subprocess, sys, time, urllib.request
SIZES = {'small': (320, 568), 'normal': (390, 844), 'large': (430, 932), 'short': (375, 600)}     # short: a phone with the browser's bars, where the short-screen layout starts
JS = (pathlib.Path(__file__).parent / 'runnel.js').read_text()
DONE = "if (!localStorage.getItem('sc')) { localStorage.setItem('sc', '1'); localStorage.setItem('runnel:v1:seenHelp', 'true'); localStorage.setItem('runnel:v1:learned', '1'); }"
CHROME = os.environ.get('CHROME', '/usr/bin/google-chrome')
AT_ONCE = 6


async def all_of(port, sizes, only):
    from playwright.async_api import async_playwright
    got, gate = [], asyncio.Semaphore(AT_ONCE)
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME, args=['--no-sandbox'])
        async def one(size, theme, name):
            async with gate:
                w, h = SIZES[size]; c = await b.new_context(viewport={'width': w, 'height': h}, is_mobile=True, has_touch=True, color_scheme=theme, timezone_id='Asia/Dhaka', locale='en-US', service_workers='block')
                try:
                    pg = await c.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)[:160]))
                    await pg.add_init_script(DONE + JS); await pg.goto(f'http://localhost:{port}/?nosw=1')
                    try: await pg.evaluate('n => SC.go(n)', name)
                    except Exception as e: errs.append(str(e).splitlines()[0][:160])
                    things = await pg.evaluate('SC.look()')
                    for e in errs: things.append(dict(kind='text', text='page error: ' + e, box=[0, 0, w, 30], cut=True)); print(f'   {name} {size} {theme}: {e}', file=sys.stderr)
                    got.append((size, name, theme, await pg.screenshot(animations='disabled', caret='hide'), things))
                finally: await c.close()
        pg = await b.new_page(); await pg.add_init_script(JS); await pg.goto(f'http://localhost:{port}/404.html'); names = await pg.evaluate('SC.names'); await pg.close()
        await asyncio.gather(*(one(s, t, n) for s in sizes for t in ('light', 'dark') for n in names if not only or any(o in n for o in only)))
        await b.close()
    return got


def shoot(copy, sizes, only=None):
    from PIL import Image
    if not pathlib.Path(CHROME).exists(): sys.exit(f'STOP: no Chrome at {CHROME} (set CHROME=/path)')
    with socket.socket() as s: s.bind(('', 0)); port = s.getsockname()[1]
    srv = subprocess.Popen(['node', 'tools/dev/devserver.mjs'], cwd=copy, env={**os.environ, 'ROOT': str(copy), 'PORT': str(port)}, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        for _ in range(60):
            if srv.poll() is not None: sys.exit('STOP: tools/dev/devserver.mjs did not start (it needs Node 22 or newer)')
            try: urllib.request.urlopen(f'http://localhost:{port}/sw.js', timeout=1); break
            except OSError: time.sleep(.2)
        got = asyncio.run(all_of(port, sizes, only))
    finally: srv.terminate(); srv.wait()
    for size, name, theme, png, things in sorted(got, key=lambda g: g[:3]): yield size, name, theme, Image.open(io.BytesIO(png)).convert('RGB'), things
