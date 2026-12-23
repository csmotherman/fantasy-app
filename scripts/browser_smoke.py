"""Real browser QA for the static fantasy archive, including narrow WebKit.
Run: python -m pip install playwright; python -m playwright install chromium webkit
     python scripts/browser_smoke.py --browser chromium
"""
import argparse
import functools
import http.server
import pathlib
import threading

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parents[1]
ROUTES = [
    ("home", None), ("seasons", "Seasons"), ("managers", "Managers"),
    ("hall", "Trophy Room"), ("hall/seasons", "Trophy Room"),
    ("goat", "GOAT Debate"), ("records", "Record Book"),
    ("finder", "Stat Finder"), ("moves", "Trades and pickups"), ("teams/2025/carter-s", "Plantation"), ("seasons/2025/teams", "2025 season"), ("moves/managers", "Trades and pickups"), ("moves/trade/2021-5cbbe150", "Preston H."), ("managers/carter-s", "Carter S."),
]
WIDTHS = [320, 375, 390, 430, 768, 1024, 1440]


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *_):
        pass


def run(browser, base, folder, widths):
    for width in widths:
        context = browser.new_context(
            viewport={"width": width, "height": 844},
            is_mobile=width < 500,
            has_touch=width < 500,
            device_scale_factor=1,
        )
        page = context.new_page()
        # External fonts must not make the test network dependent.
        context.route("https://fonts.googleapis.com/**", lambda route: route.abort())
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        for route, heading in ROUTES:
            page.goto(base + "/#" + route, wait_until="domcontentloaded")
            page.locator("#main h1").wait_for()
            if heading:
                page.wait_for_function(
                    "heading => document.querySelector('#main h1')?.textContent.includes(heading)",
                    arg=heading,
                )
            assert not page.locator("#main > .na").count(), (width, route, "page error")
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1"), (width, route, "page overflow")
            # A table must scroll internally, with its row identity opaque and fixed.
            if width < 1080 and route in ("seasons", "hall", "goat"):
                table = page.locator(".data-table").first
                table.wait_for()
                measurement = table.evaluate("""t=>{
                    const wrap=t.parentElement, cell=t.querySelector('tbody th'), head=t.querySelector('thead th');
                    if(!cell||!head) return null;
                    const x=cell.getBoundingClientRect().left;
                    wrap.scrollLeft=wrap.scrollWidth-wrap.clientWidth;
                    const after=cell.getBoundingClientRect().left, style=getComputedStyle(cell);
                    return {scroll:wrap.scrollWidth>wrap.clientWidth, before:x, after,
                      sticky:style.position, bg:style.backgroundColor,
                      header:head.textContent.trim(), width:cell.getBoundingClientRect().width,
                      rowHeight:cell.getBoundingClientRect().height};
                }""")
                assert measurement and measurement["sticky"] == "sticky", (width, route, measurement)
                assert measurement["bg"] not in ("transparent", "rgba(0, 0, 0, 0)"), (width, route, measurement)
                if measurement["scroll"]:
                    assert abs(measurement["before"] - measurement["after"]) <= 2, (width, route, measurement)
                assert measurement["rowHeight"] < 130, (width, route, "identity wrapping", measurement)
                assert measurement["width"] >= 100, (width, route, measurement)
                assert measurement["header"] == ("Manager" if route == "goat" else "Champion"), (width, route, measurement)
                table.evaluate("t=>t.parentElement.scrollLeft=0")
            if width == 390 and route in ("home", "seasons", "hall", "goat", "managers/carter-s"):
                page.screenshot(path=folder / (route.replace("/", "-") + ".png"), full_page=True)
        if width in (390, 1440):
            page.goto(base + "/#goat")
            page.locator(".goat-rankings table").wait_for()
            share = page.locator(".goat-rankings .visual-share-icon").first
            share.click()
            page.locator("#shareBox[open]").wait_for()
            page.wait_for_function("document.querySelector('#shImg').naturalWidth > 0")
            assert page.locator("#shImg").get_attribute("src").startswith("data:image/png")
            page.locator("#shareBox [data-close]").click()
            page.locator(".goat-weights .visual-share-icon").first.click()
            page.locator("#shareBox[open]").wait_for()
            page.wait_for_function("document.querySelector('#shImg').naturalWidth > 0")
            page.locator("#shareBox [data-close]").click()
            page.locator("[data-find]").click()
            page.locator("#findIn").fill("Carter championships")
            page.locator("#findOut a").first.wait_for()
            assert page.locator("#findOut a").first.get_attribute("href") == "#managers/carter-s/trophies"
            page.locator("#findOut a").first.click()
            page.wait_for_function("location.hash==='#managers/carter-s/trophies'")
            page.locator("#main").get_by_text("Trophy collection", exact=True).wait_for()
        assert not errors, (width, errors)
        print(f"{width}px: {len(ROUTES)} pages passed", flush=True)
        context.close()


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--browser", choices=["chromium", "webkit"], default="chromium")
    parser.add_argument("--widths", nargs="+", type=int, default=WIDTHS)
    args = parser.parse_args()
    handler = functools.partial(Quiet, directory=str(ROOT))
    server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    folder = ROOT / "browser-artifacts" / args.browser
    folder.mkdir(parents=True, exist_ok=True)
    try:
        with sync_playwright() as p:
            browser = getattr(p, args.browser).launch()
            run(browser, f"http://127.0.0.1:{server.server_port}", folder, args.widths)
            browser.close()
    finally:
        server.shutdown()


if __name__ == "__main__":
    main()
