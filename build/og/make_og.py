"""Link preview cards (shared/og/*.jpg, 1200x630) from the live menus and pictures: one per restaurant
(its signature dish, so the picture matches the tagline) and one for the app's home page (site.json "name").
Never anything about a shared kitchen.
Run from the repo folder: python3 build/og/make_og.py (it serves the repo itself, see qa/local_server.py).
Uses each menu.json's name, tagline, color, mark and hero, and the opening time in shared/site.json.
No closing or last-orders time anywhere a customer looks (Victor, 9 Oct 2026): the cards say "from 10 PM".
A picture hidden on the site ("hidePhoto": it doesn't match its words) is never on a card either."""
import asyncio, json, os, sys
from playwright.async_api import async_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.join(ROOT, "qa"))
from local_server import start
BASE = start()
site = json.load(open(os.path.join(ROOT, "shared/site.json"), encoding="utf-8"))
ids = [b["id"] for b in site["brands"] if b.get("status", "open") == "open"] + [b["id"] for b in site["brands"] if b.get("status") == "soon"]   # orderable first
menus = {b: json.load(open(os.path.join(ROOT, b, "menu.json"), encoding="utf-8")) for b in ids}

def t12(hhmm):
    h, m = map(int, hhmm.split(":")); ap = "PM" if h >= 12 else "AM"; h = h % 12 or 12
    return f"{h}{':%02d' % m if m else ''} {ap}"
o, c = site["hours"]["mon"]
HOURS = f"From {t12(o)}"
FEE = "ƒ%g" % (site["deliveryFee"] / 100)
NAME = site["name"]

def ink(hex_):
    h = hex_.lstrip("#"); r, g, b = (int(h[i:i + 2], 16) for i in (0, 2, 4))
    return "#0B1D3A" if (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.5 else "#FFFFFF"

HEAD = f"""<!doctype html><html><head><meta charset="utf-8"><base href="{BASE}">
<link rel="stylesheet" href="shared/order.css"><style>
html,body{{margin:0;width:1200px;height:630px;overflow:hidden;background:#0B1D3A}}
.c{{position:relative;display:flex;width:1200px;height:630px}}
.ph{{flex:none;width:690px;height:630px;object-fit:cover}}
.side{{flex:1;display:flex;flex-direction:column;padding:44px 40px 36px}}
.mk{{width:96px;height:96px;border-radius:22px;object-fit:cover;box-shadow:0 8px 22px rgba(0,0,0,.22)}}
.nm{{margin:30px 0 0;font:900 92px/.88 var(--font);font-stretch:62%;text-transform:uppercase}}
.tg{{margin:16px 0 0;font:500 25px/1.3 var(--font)}}
.solo .side{{padding:64px 72px 44px}}.solo .nm{{font-size:128px}}.solo .tg{{font-size:32px;max-width:820px}}
.ft{{margin-top:auto;display:flex;justify-content:space-between;font:800 19px/1 var(--font);text-transform:uppercase;letter-spacing:.03em}}
.hm{{display:grid;grid-template-columns:560px 1fr;width:1200px;height:630px;background:#100E0C}}
.hl{{display:flex;flex-direction:column;padding:48px 44px 44px 52px;color:#FFF4DF}}
.lg{{font:900 30px/1 var(--display);text-transform:uppercase;color:#FFC93C;letter-spacing:.04em}}.lg b{{color:#FFC93C}}
.h1{{margin:40px 0 0;font:900 112px/.9 var(--display);text-transform:uppercase;white-space:nowrap;color:#F5EDE0}}
.sub{{margin:26px 0 0;font:500 29px/1.3 var(--font);color:#B8AC9C}}.sub b{{color:#F5EDE0}}
.sg{{margin-top:auto;align-self:flex-start;display:flex;align-items:center;gap:14px;padding:10px 16px;border:3px solid #FFC93C;border-radius:12px;color:#FFC93C;text-transform:uppercase;box-shadow:0 0 26px rgba(255,201,60,.3)}}
.sg b{{font:900 40px/.9 var(--font);font-stretch:62%;letter-spacing:.05em;text-shadow:0 0 8px rgba(255,201,60,.8)}}.sg span{{font:800 16px/1.15 var(--font);font-stretch:75%;letter-spacing:.08em}}
.sl{{display:flex;align-items:center;padding:40px 48px 40px 0}}
.sl ul{{list-style:none;margin:0;padding:14px 34px;width:100%;background:#F2E9D8;color:#1B1611;border-radius:8px}}
.sl li{{display:flex;justify-content:space-between;align-items:baseline;gap:20px;padding:20px 0 20px 18px;border-left:5px solid var(--c);margin:6px 0;font:800 30px/1.15 var(--font)}}
.sl li+li{{box-shadow:0 -1px 0 #CBBFA8}}.sl i{{display:block;margin-top:6px;font:500 21px/1 var(--font);font-style:normal;color:#6B5F50}}
</style></head><body>"""

def brand_html(b):
    m = menus[b]; col = m["color"]; fg = ink(col)
    sig = next((i for i in m["items"] if i.get("style") == "signature"), None)   # the tagline is about this dish
    pic = sig["img"] if sig and not sig.get("hidePhoto") else ""   # no true picture of that dish: the card is the name alone
    photo = f'<img class="ph" src="{pic}">' if pic else ""
    return HEAD + f"""<div class="c{'' if pic else ' solo'}">{photo}<div class="side" style="background:{col};color:{fg}">
<img class="mk" src="{m['mark']}"><h1 class="nm">{m['name']}</h1><p class="tg">{m['tagline']}</p>
<div class="ft"><span>{NAME}</span><span>{HOURS}</span></div></div></div></body></html>"""

def home_html():
    # no dish pictures on the home card (they are illustrations): tonight's signature dishes as a printed slip
    rows = []
    for b in ids:
        if next((x for x in site["brands"] if x["id"] == b), {}).get("status", "open") != "open": continue
        sig = next((i for i in menus[b]["items"] if i.get("style") == "signature"), None)
        if sig: rows.append(f'<li style="--c:{menus[b]["color"]}"><span>{sig["name"]}<i>{menus[b]["name"]}</i></span><b>ƒ{sig["price"] / 100:.2f}</b></li>')
    return HEAD + f"""<div class="hm"><div class="hl"><div class="lg">{NAME}</div>
<div class="h1">Late-night<br>food,<br>delivered.</div><p class="sub"><b>{FEE} delivery, late night from {t12(o)}.</b></p></div>
<div class="sl"><ul>{''.join(rows)}</ul></div></div></body></html>"""

async def main():
    async with async_playwright() as p:
        br = await p.chromium.launch()
        pg = await br.new_page(viewport={"width": 1200, "height": 630})
        await pg.goto(BASE + "404.html")   # same origin as the fonts, or the browser blocks them
        for name, html in [("home", home_html())] + [(b, brand_html(b)) for b in ids]:
            await pg.set_content(html, wait_until="networkidle")
            await pg.evaluate("Promise.all([document.fonts.load('900 92px Archivo'), document.fonts.load('900 92px \"Big Shoulders Display\"')]).then(() => document.fonts.ready)")
            out = os.path.join(ROOT, "shared/og", name + ".jpg")
            await pg.screenshot(path=out, type="jpeg", quality=84)
            print(out, os.path.getsize(out) // 1024, "KB")
        await br.close()
asyncio.run(main())
