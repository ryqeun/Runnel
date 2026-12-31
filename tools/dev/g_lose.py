import asyncio
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); pg = await b.new_page(viewport={'width':390,'height':844}, device_scale_factor=2)
        logs=[]; pg.on('pageerror', lambda e: logs.append(str(e)))
        await pg.add_init_script("localStorage.setItem('runnel:v1:seenHelp','true');localStorage.setItem('runnel:v1:learned','1')")
        await pg.goto('http://localhost:8767/?nosw=1'); await pg.wait_for_timeout(1500)
        if await pg.is_visible('#spPlay'): await pg.click('#spPlay'); await pg.wait_for_timeout(800)
        for t, s in enumerate([None, 0, 1, 2]):
            if s is not None:
                st = await pg.query_selector_all('.board .cell.stone')
                for c in st: await c.click(); await pg.wait_for_timeout(100)
                await pg.click(f'.board .cell[data-i="{s}"]'); await pg.wait_for_timeout(150)
            await pg.click('#pourGo'); await pg.wait_for_timeout(4500)
        print('after 4 misses:', await pg.inner_text('#hint'))
        nx = await pg.query_selector('#nextMap'); print('next button:', bool(nx) and await nx.inner_text())
        if nx: await nx.click(); await pg.wait_for_timeout(1500); print('now on', await pg.inner_text('#diffName'))
        await pg.screenshot(path='/tmp/lose.png'); print(logs)
        await b.close()
asyncio.run(main())
