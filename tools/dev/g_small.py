import asyncio
from playwright.async_api import async_playwright
DATE = "const off=Date.parse('2026-12-20T12:00:00')-Date.now();const D=Date;class F extends D{constructor(...a){super(...(a.length?a:[D.now()+off]))}static now(){return D.now()+off}};window.Date=F;localStorage.setItem('runnel:v1:seenHelp','true');localStorage.setItem('runnel:v1:learned','1');"
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        for name,vw,d in [('small',(360,640),'i'),('phone',(390,844),'p')]:
            pg = await b.new_page(viewport={'width':vw[0],'height':vw[1]}, device_scale_factor=2)
            await pg.add_init_script(DATE)
            await pg.goto('http://localhost:8767/?nosw=1'); await pg.wait_for_selector('#spPlay', state='visible'); await pg.click('#spPlay'); await pg.wait_for_timeout(2500)
            await pg.screenshot(path=f'/tmp/{name}.png'); print(name, 'pour bottom', await pg.eval_on_selector('#pourGo','e=>e.getBoundingClientRect().bottom'))
        await b.close()
asyncio.run(main())
