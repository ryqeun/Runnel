import asyncio, sys
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome')
        pg = await b.new_page(viewport={'width':430,'height':900}, device_scale_factor=3)
        await pg.add_init_script("localStorage.setItem('runnel:v1:seenHelp','true');localStorage.setItem('runnel:v1:learned','1');localStorage.setItem('runnel:v1:nums','true')")
        await pg.goto('http://localhost:8771/?nosw=1'); await pg.wait_for_timeout(1500)
        if await pg.is_visible('#spPlay'): await pg.click('#spPlay'); await pg.wait_for_timeout(900)
        key = await pg.evaluate("Runnel.dateKeyLocal(new Date())")
        pz = await pg.evaluate(f"(function(){{var p=Runnel.makeDaily('{key}','b');return p.stones}})()")
        for s in pz: await pg.click(f'#board .cell[data-i="{s}"]'); await pg.wait_for_timeout(500)
        await pg.wait_for_timeout(600)
        await pg.click('#pourGo'); await pg.wait_for_timeout(6500)
        await pg.add_style_tag(content=".river circle{display:none!important}.cell.end::after,.cell.pop::after,.cell.spring::after{display:none!important}.board{box-shadow:none!important}.winban,.floaty{display:none!important}.cell.bloom .flw .fx-steam{display:none!important}")
        await pg.evaluate("document.querySelectorAll('canvas').forEach(e=>e.remove())")
        await pg.wait_for_timeout(2600)
        await pg.locator('#board').screenshot(path='/tmp/og/board3.png', omit_background=True)
        await b.close()
asyncio.run(main())
