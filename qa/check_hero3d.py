"""Window-box hero check: python3 qa/check_hero3d.py from the repo folder (serves the repo itself, like check_site.py).
Fails if, on a 390 px phone, the 3D hero does not draw, does not move with a phone tilt, breaks the link under it,
or if reduced motion gets anything but the still photo, or if "Follow my face" cannot load its face model from this site.
SHOTS=<folder> also saves phone screenshots at three tilts and a ~10 s recording (tilt sweep) there, plus fps/LCP numbers."""
import asyncio, json, os, sys
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "qa"))
from local_server import start
BASE = start()
SHOTS = os.environ.get("SHOTS")
fails = []
PHONE = dict(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True)

TILT = "([g,b]) => dispatchEvent(new DeviceOrientationEvent('deviceorientation', {alpha: 0, beta: b, gamma: g}))"
LCP = """() => new Promise(r => new PerformanceObserver(l => { const e = l.getEntries(); r(Math.round(e[e.length - 1].startTime)); })
  .observe({type: 'largest-contentful-paint', buffered: true}))"""
FPS = """() => new Promise(r => { let n = 0, t0 = performance.now(); (function f(t) { n++; if (t - t0 < 3000) requestAnimationFrame(f); else r(Math.round(n * 1000 / (t - t0))); })(t0); })"""


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=["--use-angle=swiftshader", "--enable-unsafe-swiftshader"])
        ctx = await b.new_context(**PHONE, record_video_dir=SHOTS, record_video_size={"width": 390, "height": 844}) if SHOTS else await b.new_context(**PHONE)
        pg = await ctx.new_page(); errs = []
        pg.on("pageerror", lambda e: errs.append(str(e)))
        await pg.goto(BASE + "index.html", wait_until="load")
        try:
            await pg.wait_for_selector(".hero__fig.h3d-on", timeout=8000)
        except Exception:
            fails.append("the 3D hero never got ready (no .h3d-on on the hero)")
        await pg.evaluate(TILT, [0, 60]); await pg.wait_for_timeout(300)
        hero = pg.locator(".hero__link")
        a = await hero.screenshot()
        await pg.evaluate(TILT, [14, 60]); await pg.wait_for_timeout(700)
        c = await hero.screenshot()
        if a == c: fails.append("tilting the phone did not change the picture")
        href = await pg.get_attribute(".hero__link", "href")
        box = await pg.locator(".hero__link").bounding_box()
        el = await pg.evaluate("([x,y]) => document.elementFromPoint(x, y).closest('a') && document.elementFromPoint(x, y).closest('a').getAttribute('href')",
                               [box["x"] + box["width"] / 2, box["y"] + box["height"] / 2])
        if el != href: fails.append(f"a tap on the dish no longer opens it ({el} instead of {href})")
        if errs: fails.append("page errors: " + "; ".join(errs))
        if SHOTS:
            out = {"lcp_ms": await pg.evaluate(LCP), "fps_headless_swiftshader": None}
            for name, g in (("left", -14), ("centre", 0), ("right", 14)):
                await pg.evaluate(TILT, [g, 60]); await pg.wait_for_timeout(900)
                await pg.screenshot(path=os.path.join(SHOTS, f"tilt-{name}.png"))
            out["fps_headless_swiftshader"] = await pg.evaluate(FPS)
            for i in range(60):                           # ~9 s sweep for the recording: tilt left/right/forward like a hand would
                import math
                await pg.evaluate(TILT, [16 * math.sin(i / 6), 60 + 9 * math.sin(i / 9)]); await pg.wait_for_timeout(120)
            print(json.dumps(out))
        await ctx.close()
        # reduced motion: the still photo, no canvas
        ctx = await b.new_context(**PHONE, reduced_motion="reduce"); pg = await ctx.new_page()
        await pg.goto(BASE + "index.html", wait_until="load"); await pg.wait_for_timeout(1500)
        if await pg.locator(".h3d__cv").count(): fails.append("reduced motion still got the 3D canvas")
        if SHOTS: await pg.screenshot(path=os.path.join(SHOTS, "reduced-motion.png"))
        if SHOTS:                                         # LCP of the page without the 3D script, for comparison
            for label, block in (("with", False), ("without", True)):   # fair LCP: same plain context, 3 loads each
                v = []
                for _ in range(3):
                    cx = await b.new_context(**PHONE); pp = await cx.new_page()
                    if block: await pp.route("**/hero3d.js", lambda r: r.abort())
                    await pp.goto(BASE + "index.html", wait_until="load"); await pp.wait_for_timeout(1500)
                    v.append(await pp.evaluate(LCP)); await cx.close()
                print(json.dumps({f"lcp_ms_{label}_3d_x3": sorted(v)}))
        await b.close()
        # "Follow my face" with a fake camera: the face model loads from this site only (the CSP allows nothing else) and the button says it is on
        b = await p.chromium.launch(args=["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"])
        pg = await (await b.new_context(**PHONE, permissions=["camera"])).new_page(); hosts = set()
        pg.on("request", lambda r: hosts.add(r.url.split("/")[2]))
        await pg.goto(BASE + "index.html", wait_until="load"); await pg.wait_for_selector(".hero__fig.h3d-on", timeout=20000)
        cam = pg.get_by_role("button", name="Follow my face"); await cam.click()
        for _ in range(40):
            if await cam.get_attribute("aria-pressed") == "true": break
            await pg.wait_for_timeout(500)
        else: fails.append("Follow my face never turned on (face model did not load)")
        if len(hosts) > 1: fails.append(f"the page reached other hosts: {sorted(hosts)}")
        await b.close()

asyncio.run(main())
print("\n".join("FAIL " + f for f in fails) or "hero3d check: ok")
sys.exit(1 if fails else 0)
