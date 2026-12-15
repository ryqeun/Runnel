"""Shared Runnel test toolkit. Usage in your scripts:
    import sys; sys.path.insert(0, '/tmp/rt'); from h import *
    async def main():
        async with session(phone=True, fresh=False, dark=False) as (pg, errs):
            await play_today(pg)                 # leave the start screen
            await solve(pg, 'b')                 # place the answer stones for a level and pour (use only when your role allows)
            await shot(pg, 'name')               # small screenshot -> OUT/name.png (Read it to look)
            await frames(pg, '#board', 'pour', n=12, every=60)   # frame strip -> one image
    run(main)
"""
import asyncio, contextlib, os
from playwright.async_api import async_playwright
URL = os.environ.get('RUNNEL_URL', 'http://localhost:8783/?nosw=1')
OUT = os.environ.get('OUT', '/tmp/rt/out'); os.makedirs(OUT, exist_ok=True)
SKIP = "localStorage.setItem('runnel:v1:seenHelp','true');localStorage.setItem('runnel:v1:learned','1')"
def fake_date(iso): return ("const off = Date.parse('%s') - Date.now(); const D = Date; class F extends D { constructor(...a){ super(...(a.length ? a : [D.now()+off])); } static now(){ return D.now()+off; } }; window.Date = F;" % iso)

@contextlib.asynccontextmanager
async def session(phone=True, fresh=False, dark=False, size=None, reduced=False, init=None, url=None):
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome')
        vp = size or ({'width': 390, 'height': 844} if phone else {'width': 1280, 'height': 860})
        ctx = await b.new_context(viewport=vp, device_scale_factor=1, is_mobile=phone, has_touch=phone,
                                  color_scheme='dark' if dark else 'light', reduced_motion='reduce' if reduced else 'no-preference', accept_downloads=True)
        pg = await ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append('PAGE ' + str(e)))
        pg.on('console', lambda m: m.type == 'error' and errs.append('CONSOLE ' + m.text[:160]))
        if not fresh: await pg.add_init_script(SKIP)
        if init: await pg.add_init_script(init)
        await pg.goto(url or URL); await pg.wait_for_timeout(1500)
        try: yield pg, errs
        finally: await b.close()

async def play_today(pg):
    if await pg.is_visible('#spPlay'): await pg.click('#spPlay'); await pg.wait_for_timeout(900)

async def answer(pg, d):
    return await pg.evaluate(f"Runnel.makeDaily(Runnel.dateKeyLocal(new Date()), '{d}').stones")

async def solve(pg, d, pour=True):
    for s in await answer(pg, d):
        await pg.click(f'#board .cell[data-i="{s}"]'); await pg.wait_for_timeout(220)
    if pour: await pg.click('#pourGo'); await pg.wait_for_timeout(4200)

async def shot(pg, name, sel=None, full=False):
    path = f'{OUT}/{name}.png'
    if sel: await pg.locator(sel).first.screenshot(path=path)
    else: await pg.screenshot(path=path, full_page=full)
    return path

async def frames(pg, sel, name, n=12, every=60, scale=0.5):
    """n clipped screenshots of sel, every ms apart, joined into one strip image."""
    from PIL import Image
    paths = []
    for k in range(n):
        p = f'{OUT}/_{name}{k:02d}.png'; await pg.locator(sel).first.screenshot(path=p); paths.append(p); await pg.wait_for_timeout(every)
    ims = [Image.open(p) for p in paths]; w, h = int(ims[0].width * scale), int(ims[0].height * scale)
    cols = min(6, n); rows = (n + cols - 1) // cols
    strip = Image.new('RGB', (cols * (w + 6), rows * (h + 6)), 'white')
    for i, im in enumerate(ims): strip.paste(im.resize((w, h)), ((i % cols) * (w + 6), (i // cols) * (h + 6)))
    out = f'{OUT}/{name}.png'; strip.save(out); [os.remove(p) for p in paths]; return out

def run(f): asyncio.run(f())
