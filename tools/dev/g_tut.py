import asyncio
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); pg = await b.new_page(viewport={'width':390,'height':844})
        errs=[]; pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto('http://localhost:8767/?nosw=1'); await pg.wait_for_timeout(1500)
        await pg.click('#lwTry'); await pg.wait_for_timeout(400)
        print('pour visible:', await pg.is_visible('#learnPour')); await pg.click('#learnPour'); await pg.wait_for_timeout(2800)
        print('1:', await pg.inner_text('#learnSay'), '| pour visible:', await pg.is_visible('#learnPour'))
        await pg.click('#learnBoard .cell[data-i="1"]'); await pg.wait_for_timeout(400)
        await pg.click('#learnPour'); await pg.wait_for_timeout(3800)
        print('3:', await pg.inner_text('#learnSay')); await pg.click('#learnSkip'); await pg.wait_for_timeout(1200)
        print('in game:', await pg.is_visible('#pourGo'), errs)
        await b.close()
asyncio.run(main())
