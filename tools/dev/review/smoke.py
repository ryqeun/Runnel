import asyncio
from playwright.async_api import async_playwright
O='/tmp/smoke/'
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome')
        ctx = await b.new_context(viewport={'width':390,'height':844}, device_scale_factor=2, is_mobile=True, has_touch=True)
        pg = await ctx.new_page(); errs=[]
        pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.add_init_script("localStorage.setItem('runnel:v1:seenHelp','true');localStorage.setItem('runnel:v1:learned','1')")
        await pg.goto('http://localhost:8771/?nosw=1'); await pg.wait_for_timeout(1500)
        if await pg.is_visible('#spPlay'): await pg.click('#spPlay'); await pg.wait_for_timeout(800)
        await pg.click('#btnDiff'); await pg.wait_for_timeout(400); await pg.screenshot(path=O+'1picker.png')
        await pg.click('[data-mode="rush"]'); await pg.wait_for_timeout(300); await pg.screenshot(path=O+'2count.png'); await pg.wait_for_timeout(2600)
        # watch #par while placing and lifting a stone
        cells = await pg.query_selector_all('#board .cell:not(.spring):not(.flower):not(.rock)')
        await pg.wait_for_timeout(10)
        snaps=[]
        await cells[3].click()
        for k in range(8): snaps.append(await pg.inner_text('#par')); await pg.wait_for_timeout(25)
        print('par during lift:', set(snaps))
        await pg.screenshot(path=O+'2rush.png')
        await pg.click('#btnDiff'); await pg.wait_for_timeout(400); await pg.screenshot(path=O+'3picker-rush.png')
        await pg.click('[data-mode="practice"]'); await pg.wait_for_timeout(1200)
        # solve practice with engine
        st = await pg.evaluate("(function(){var P=Runnel.makePractice(+localStorage.getItem('runnel:v1:practiceN'),5);return P.stones})()")
        for s in st: await pg.click(f'#board .cell[data-i="{s}"]'); await pg.wait_for_timeout(200)
        await pg.click('#pourGo'); await pg.wait_for_timeout(700); await pg.screenshot(path=O+'4win.png')
        await pg.wait_for_timeout(3500); await pg.screenshot(path=O+'5practice-after.png')
        print('next practice visible:', await pg.is_visible('#nextPractice'))
        if await pg.is_visible('#nextPractice'): await pg.click('#nextPractice'); await pg.wait_for_timeout(900); print('new practice map:', await pg.inner_text('#hint'))
        await pg.click('#btnMenu') if await pg.query_selector('#btnMenu') else None
        await pg.wait_for_timeout(400); await pg.screenshot(path=O+'6menu.png')
        if await pg.is_visible('#menuStats'): await pg.click('#menuStats'); await pg.wait_for_timeout(500); await pg.screenshot(path=O+'7stats.png', full_page=False)
        await pg.keyboard.press('Escape'); await pg.keyboard.press('Escape'); await pg.wait_for_timeout(300)
        await pg.click('#btnMenu'); await pg.wait_for_timeout(400); await pg.click('#menuBadges'); await pg.wait_for_timeout(700)
        await pg.click('.medal'); await pg.wait_for_timeout(200)
        await pg.wait_for_timeout(900); await pg.screenshot(path=O+'8board.png')
        print('errors', errs)
        await b.close()
asyncio.run(main())
