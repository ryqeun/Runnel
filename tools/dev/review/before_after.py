"""Before/after screenshots + layout-shift numbers. Usage: python3 shots.py PORT OUTDIR"""
import asyncio, sys, json
from playwright.async_api import async_playwright

PORT, OUT = sys.argv[1], sys.argv[2]
URL = f'http://localhost:{PORT}/?nosw=1'
CLS = """
window.__cls = 0; window.__shifts = [];
new PerformanceObserver(l => { for (const e of l.getEntries()) if (!e.hadRecentInput) { window.__cls += e.value;
  window.__shifts.push([Math.round(performance.now()), +e.value.toFixed(4), (e.sources||[]).map(s => s.node && (s.node.id || s.node.className || s.node.nodeName)).slice(0,3)]); } })
 .observe({ type: 'layout-shift', buffered: true });
"""
SKIP = "try{localStorage.setItem('runnel:v1:seenHelp','true');localStorage.setItem('runnel:v1:learned','1')}catch(e){}"

async def run(p, name, vp, touch=True, skip=True):
    b = await p.chromium.launch(executable_path='/usr/bin/google-chrome')
    ctx = await b.new_context(viewport=vp, device_scale_factor=2, is_mobile=touch, has_touch=touch)
    pg = await ctx.new_page()
    errs = []
    pg.on('pageerror', lambda e: errs.append('ERR ' + str(e)))
    pg.on('console', lambda m: m.type == 'error' and errs.append('CONSOLE ' + m.text))
    await pg.add_init_script(CLS)
    if skip: await pg.add_init_script(SKIP)
    await pg.goto(URL); await pg.wait_for_timeout(1800)
    await pg.screenshot(path=f'{OUT}/{name}-0start.png')
    if await pg.is_visible('#spPlay'):
        await pg.click('#spPlay'); await pg.wait_for_timeout(900)
    await pg.screenshot(path=f'{OUT}/{name}-1board.png')
    # place a stone on a wet-ish cell: pick a mid cell
    cells = await pg.query_selector_all('.board .cell')
    if cells:
        mid = cells[len(cells) // 2 + 1]
        await mid.click(); await pg.wait_for_timeout(500)
        await pg.screenshot(path=f'{OUT}/{name}-2stone.png')
        if await pg.is_visible('#pourGo'):
            await pg.click('#pourGo')
            await pg.wait_for_timeout(700); await pg.screenshot(path=f'{OUT}/{name}-3pour.png')
            await pg.wait_for_timeout(3500); await pg.screenshot(path=f'{OUT}/{name}-4after.png')
    cls = await pg.evaluate('[window.__cls, window.__shifts]')
    await b.close()
    return {'cls': round(cls[0], 4), 'shifts': cls[1][:8], 'errors': errs[:6]}

async def main():
    async with async_playwright() as p:
        res = {}
        res['phone'] = await run(p, 'phone', {'width': 390, 'height': 844})
        res['small'] = await run(p, 'small', {'width': 360, 'height': 640})
        res['land'] = await run(p, 'land', {'width': 844, 'height': 390})
        res['tablet'] = await run(p, 'tablet', {'width': 768, 'height': 1024})
        res['tabland'] = await run(p, 'tabland', {'width': 1024, 'height': 768})
        print(json.dumps(res, indent=1))
asyncio.run(main())
