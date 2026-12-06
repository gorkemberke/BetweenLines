"""Check keyboard focus order when personal quote cards are saved or removed."""
import os
import sys
from urllib.parse import urlencode

from playwright.sync_api import expect, sync_playwright

base = sys.argv[1].rstrip("/") + "/betwen-lines.html"
with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path=os.getenv("CHROMIUM"))
    for width in (390, 1440):
        page = browser.new_page(viewport={"width": width, "height": 850})
        page.goto(base)
        cards = page.locator("#posts article")
        assert cards.count() >= 2
        for i in (0, 1):
            save = cards.nth(i).get_by_role("button", name="Kaydet", exact=True)
            save.focus()
            page.keyboard.press("Enter")
            saved = cards.nth(i).get_by_role("button", name="Kaydedildi", exact=True)
            expect(saved).to_be_focused()
            expect(saved).to_have_attribute("aria-pressed", "true")
        page.get_by_role("button", name="Kaydedilenler", exact=True).click()
        expect(cards).to_have_count(2)
        first = cards.first.get_by_role("button", name="Kaydedildi", exact=True)
        first.focus()
        page.keyboard.press("Space")
        expect(cards).to_have_count(1)
        expect(first).to_be_focused()
        page.keyboard.press("Enter")
        expect(cards).to_have_count(0)
        expect(page.get_by_role("button", name="Kaydedilenler", exact=True)).to_be_focused()
        share = "#"+urlencode({"alinti":'{"book":"Paylaşılan kitap","author":"Okur","quote":"Bir satır","note":"Bir not"}'})
        page.goto(base + share)
        shared = page.locator("#shared-post")
        shared.get_by_role("button", name="Kaydet", exact=True).focus()
        page.keyboard.press("Enter")
        expect(shared.get_by_role("button", name="Kaydedildi", exact=True)).to_be_focused()
        page.close()
    print("PASS: keyboard save, next saved card, empty view fallback, and shared quote")
