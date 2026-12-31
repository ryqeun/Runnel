import asyncio
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        for name,vw in [('land',(844,390)),('tab',(768,1024))]:
            pg = await b.new_page(viewport={'width':vw[0],'height':vw[1]}, device_scale_factor=1)
            await pg.add_init_script("localStorage.setItem('runnel:v1:seenHelp','true');localStorage.setItem('runnel:v1:learned','1')")
            await pg.goto('http://localhost:8767/?nosw=1'); await pg.wait_for_timeout(1500)
            if await pg.is_visible('#spPlay'): await pg.click('#spPlay'); await pg.wait_for_timeout(2500)
            await pg.screenshot(path=f'/tmp/{name}.png')
            bb = await pg.eval_on_selector('#pourGo','e=>e.getBoundingClientRect().bottom'); print(name, 'pour bottom', bb)
        await b.close()
asyncio.run(main())
