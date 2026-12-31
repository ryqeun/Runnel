# Sound must stop when the page is hidden: turn on music, open another tab, check the audio state.
import asyncio
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--autoplay-policy=no-user-gesture-required'])
        ctx = await b.new_context(viewport={'width':390,'height':844})
        pg = await ctx.new_page()
        await pg.add_init_script("localStorage.setItem('runnel:v1:seenHelp','true');localStorage.setItem('runnel:v1:learned','1');localStorage.setItem('runnel:v1:music','true');localStorage.setItem('runnel:v1:sound','true')")
        await pg.goto('http://localhost:8767/?nosw=1'); await pg.wait_for_timeout(1500)
        await pg.mouse.click(10,10); await pg.wait_for_timeout(500)
        # watch how many sounds are started
        await pg.evaluate("""(function(){var C=window.AudioContext;var n=0;var orig=C.prototype.createOscillator;C.prototype.createOscillator=function(){window.__osc=(window.__osc||0)+1;return orig.apply(this,arguments)};var ob=C.prototype.createBufferSource;C.prototype.createBufferSource=function(){window.__osc=(window.__osc||0)+1;return ob.apply(this,arguments)}})()""")
        await pg.wait_for_timeout(5500); a = await pg.evaluate("window.__osc||0")
        other = await ctx.new_page(); await other.goto('about:blank'); await other.bring_to_front()
        await pg.evaluate("Object.defineProperty(document,'hidden',{configurable:true,get:()=>true});Object.defineProperty(document,'visibilityState',{configurable:true,get:()=>'hidden'});document.dispatchEvent(new Event('visibilitychange'))")
        b0 = await pg.evaluate("window.__osc||0"); await pg.wait_for_timeout(8000); b1 = await pg.evaluate("window.__osc||0")
        print('sounds while visible (5.5s):', a, '| while hidden (8s):', b1-b0)
        await b.close()
asyncio.run(main())
