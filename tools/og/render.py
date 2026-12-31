import asyncio
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome')
        pg = await b.new_page(viewport={'width':1200,'height':630}, device_scale_factor=1)
        await pg.goto('http://localhost:8771/tools/og/og.html'); await pg.wait_for_timeout(1200)
        await pg.screenshot(path='/home/claude/runnel/og.jpg', type='jpeg', quality=90)
        await b.close()
asyncio.run(main())
