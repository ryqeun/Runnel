# Whole trail: on each map, one plain pour (miss), then the answer from the engine. Screens + results.
import asyncio, json, sys
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        pg = await b.new_page(viewport={'width':390,'height':844}, device_scale_factor=2)
        logs=[]; pg.on('pageerror', lambda e: logs.append(str(e))); pg.on('console', lambda m: logs.append(m.text) if m.type=='error' else None)
        await pg.add_init_script("const off=Date.parse('2026-12-14T12:00:00')-Date.now();const D=Date;class F extends D{constructor(...a){super(...(a.length?a:[D.now()+off]))}static now(){return D.now()+off}};window.Date=F;localStorage.setItem('runnel:v1:seenHelp','true');localStorage.setItem('runnel:v1:learned','1')")
        await pg.goto('http://localhost:8767/?nosw=1'); await pg.wait_for_timeout(1500)
        if await pg.is_visible('#spPlay'): await pg.click('#spPlay'); await pg.wait_for_timeout(800)
        for mp, d in enumerate('bip'):
            key = await pg.evaluate("Runnel.dateKeyLocal(new Date())")
            pz = await pg.evaluate(f"(function(){{var p=Runnel.makeDaily('{key}','{d}');return {{s:p.stones,f:p.flowers,sp:p.spring}}}})()")
            print('map', d, await pg.inner_text('#par'), pz, '|', await pg.inner_text('#hint'))
            await pg.click('#pourGo'); await pg.wait_for_timeout(5000)
            print('  miss:', await pg.inner_text('#par'), '|', await pg.inner_text('#hint'))
            for s in pz['s']:
                await pg.click(f'.board .cell[data-i="{s}"]'); await pg.wait_for_timeout(200)
            await pg.screenshot(path=f'/tmp/t{d}1.png')
            await pg.click('#pourGo'); await pg.wait_for_timeout(6000)
            await pg.screenshot(path=f'/tmp/t{d}2.png')
            print('  win:', await pg.inner_text('#par'), '|', await pg.inner_text('#hint'))
            nx = await pg.query_selector('#nextMap')
            if nx: await nx.click(); await pg.wait_for_timeout(1500)
        await pg.wait_for_timeout(2500)
        await pg.screenshot(path='/tmp/tdone.png', full_page=False)
        print('done open', await pg.is_visible('#dlgDone'))
        if await pg.is_visible('#dlgDone'):
            print(await pg.inner_text('#doneMaps'), '|', await pg.inner_text('#doneScore'), '|', await pg.inner_text('#doneSub'), '|', await pg.inner_text('#doneVerdict'))
        print(logs)
        await b.close()
asyncio.run(main())
