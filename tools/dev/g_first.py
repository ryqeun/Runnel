# First visit and second visit must show the intro / start screen with zero page errors.
import asyncio
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        for eng in ['chromium','firefox','webkit']:
            b = await getattr(p, eng).launch(); ctx = await b.new_context(viewport={'width':390,'height':844})
            errs=[]; pg = await ctx.new_page(); pg.on('pageerror', lambda e: errs.append(str(e)))
            await pg.goto('http://localhost:8767/?nosw=1'); await pg.wait_for_timeout(2000)
            intro = await pg.is_visible('#dlgLearn')
            await pg.click('#lwTry'); await pg.wait_for_timeout(500)
            await pg.reload(); await pg.wait_for_timeout(2000)
            print(eng, 'intro on first visit:', intro, '| start screen on return:', await pg.is_visible('#splash'), '| errors:', errs)
            await b.close()
asyncio.run(main())
