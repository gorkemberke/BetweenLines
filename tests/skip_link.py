"""Check the first keyboard stop and the main-content destination."""
import os
import sys
from urllib.parse import urlencode, urlparse

from playwright.sync_api import expect, sync_playwright

base = sys.argv[1].rstrip("/") + "/"
shared_hash = "#" + urlencode({"alinti":'{"book":"Bir kitap","author":"Okur","quote":"Bir satır","note":"Bir not"}'})
proxy = {"server": os.environ["HTTPS_PROXY"]} if urlparse(base).scheme == "https" and "HTTPS_PROXY" in os.environ else None
with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path=os.getenv("CHROMIUM"), proxy=proxy)
    for width in (390, 1440):
        for path in ("betwen-lines.html", "community.html", "account.html", "betwen-lines.html" + shared_hash):
            page = browser.new_page(ignore_https_errors=True, viewport={"width": width, "height": 850})
            if path == "account.html" and not proxy:
                page.route("https://cdn.jsdelivr.net/npm/@supabase/**", lambda route: route.fulfill(
                    content_type="application/javascript",
                    body="window.supabase={createClient:()=>({auth:{onAuthStateChange(){},getSession:async()=>({data:{session:null}})}})};",
                ))
            page.goto(base + path, wait_until="domcontentloaded")
            if path == "account.html":
                expect(page.get_by_label("E-posta", exact=True)).to_be_visible(timeout=15000)
            skip = page.get_by_role("link", name="Ana içeriğe geç", exact=True)
            page.keyboard.press("Tab")
            expect(skip).to_be_focused()
            assert skip.bounding_box()["y"] >= 0
            page.keyboard.press("Enter")
            main = page.get_by_role("main")
            expect(main).to_be_focused()
            page.keyboard.press("Tab")
            assert main.evaluate("(main) => main.contains(document.activeElement)"), (width, path, page.evaluate("document.activeElement.outerHTML.slice(0,250)"))
            if "#" in path:
                assert page.url.endswith(shared_hash)
                expect(page.locator("#shared-post blockquote")).to_have_text("Bir satır")
            page.close()
    print("PASS: keyboard bypass on three pages and preserved share link")
