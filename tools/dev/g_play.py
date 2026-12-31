import asyncio, json
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        pg = await b.new_page(viewport={'width':390,'height':844}, device_scale_factor=2)
        logs=[]; pg.on('pageerror', lambda e: logs.append(str(e)))
        await pg.add_init_script("localStorage.setItem('runnel:v1:seenHelp','true');localStorage.setItem('runnel:v1:learned','1')")
        await pg.goto('http://localhost:8767/?nosw=1'); await pg.wait_for_timeout(1500)
        if await pg.is_visible('#spPlay'): await pg.click('#spPlay'); await pg.wait_for_timeout(800)
        sol = await pg.evaluate("(function(){var R=window.Runnel||window.R;return null})()")
        await pg.click('.board .cell[data-i="21"]'); await pg.wait_for_timeout(300)
        await pg.screenshot(path='/tmp/g2.png')
        await pg.click('#pourGo'); await pg.wait_for_timeout(4000)
        await pg.screenshot(path='/tmp/g3.png')
        print(logs, await pg.inner_text('#hint'), await pg.inner_text('#par'))
        await b.close()
asyncio.run(main())
