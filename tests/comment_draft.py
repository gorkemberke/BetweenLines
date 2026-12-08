"""Saving a personal quote must not clear visible, unsent comments."""
import os
import sys
from urllib.parse import urlparse

from playwright.sync_api import expect, sync_playwright

base = sys.argv[1].rstrip("/") + "/"
proxy = {"server": os.environ["HTTPS_PROXY"]} if urlparse(base).scheme == "https" and "HTTPS_PROXY" in os.environ else None

with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path=os.getenv("CHROMIUM"), proxy=proxy)
    for width in (390, 1440):
        page = browser.new_page(ignore_https_errors=True, viewport={"width": width, "height": 850})
        page.goto(base + "betwen-lines.html", wait_until="domcontentloaded")
        cards = page.locator("#posts article")
        first = cards.nth(0)
        second = cards.nth(1)
        for card, draft in ((first, "İlk taslağım."), (second, "İkinci taslağım.")):
            card.get_by_text("Yorumlar (0)", exact=True).click()
            card.get_by_label("Yorum yaz").fill(draft)
        first.get_by_role("button", name="Kaydet", exact=True).click()
        second.get_by_role("button", name="Kaydet", exact=True).click()
        first.get_by_role("button", name="Kaydedildi", exact=True).click()
        expect(first.get_by_label("Yorum yaz")).to_have_value("İlk taslağım.")
        expect(second.get_by_label("Yorum yaz")).to_have_value("İkinci taslağım.")
        assert page.evaluate("!Object.values(localStorage).some(value => value.includes('İlk taslağım.') || value.includes('İkinci taslağım.'))")
        first.get_by_role("button", name="Yorum ekle", exact=True).click()
        expect(first.get_by_text("Yorumlar (1)", exact=True)).to_be_visible()
        expect(first.locator("details p")).to_have_text("İlk taslağım.")
        expect(first.get_by_label("Yorum yaz")).to_have_value("")
        second.get_by_role("button", name="Kaydedildi", exact=True).click()
        expect(first.locator("details p")).to_have_text("İlk taslağım.")
        expect(second.get_by_label("Yorum yaz")).to_have_value("İkinci taslağım.")
        page.close()
    print("PASS: saving or removing a bookmark preserves both unsent comments without storing them")
