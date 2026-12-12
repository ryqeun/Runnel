# Screenshot tour of the main screens (light + dark) on a phone.
import asyncio
from playwright.async_api import async_playwright
DATE = "const off=Date.parse('2026-12-13T12:00:00')-Date.now();const D=Date;class F extends D{constructor(...a){super(...(a.length?a:[D.now()+off]))}static now(){return D.now()+off}};window.Date=F;"
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        for scheme in ['light','dark']:
            pg = await b.new_page(viewport={'width':390,'height':844}, device_scale_factor=2, color_scheme=scheme)
            await pg.add_init_script(DATE)
            await pg.goto('http://localhost:8767/?nosw=1'); await pg.wait_for_timeout(1500)
            await pg.screenshot(path=f'/tmp/tour_{scheme}_0welcome.png')
            if scheme=='light':
                await pg.click('#lwSkip'); await pg.wait_for_timeout(2500)
                await pg.screenshot(path=f'/tmp/tour_{scheme}_1game.png')
                await pg.click('#btnMenu'); await pg.wait_for_timeout(600); await pg.screenshot(path=f'/tmp/tour_{scheme}_2menu.png', full_page=False)
                await pg.keyboard.press('Escape'); await pg.click('#btnHelp'); await pg.wait_for_timeout(600); await pg.screenshot(path=f'/tmp/tour_{scheme}_3help.png')
        await b.close()
asyncio.run(main())
