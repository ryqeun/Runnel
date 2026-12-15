import asyncio
from playwright.async_api import async_playwright
DATE = "const off=Date.parse('2026-12-20T12:00:00')-Date.now();const D=Date;class F extends D{constructor(...a){super(...(a.length?a:[D.now()+off]))}static now(){return D.now()+off}};window.Date=F;localStorage.setItem('runnel:v1:seenHelp','true');localStorage.setItem('runnel:v1:learned','1');window.__lt=0;new PerformanceObserver(l=>l.getEntries().forEach(e=>window.__lt=Math.max(window.__lt,e.duration))).observe({type:'longtask',buffered:true});"
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        for block in [False, True]:
            pg = await b.new_page(viewport={'width':390,'height':844})
            if block: await pg.route('**/maps/*.json', lambda r: r.abort())
            await pg.add_init_script(DATE)
            await pg.goto('http://localhost:8767/?nosw=1'); await pg.wait_for_selector('#spPlay', state='visible', timeout=20000)
            await pg.wait_for_timeout(500)
            print('maps blocked' if block else 'maps ok', 'longest main-thread block ms:', round(await pg.evaluate('window.__lt')))
        await b.close()
asyncio.run(main())
