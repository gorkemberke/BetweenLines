"""Exercise the private notebook, its foil preview and offline draft recovery."""
import os
import sys
from playwright.sync_api import expect, sync_playwright

base = (sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8183/").rstrip("/") + "/"
with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path=os.getenv("CHROMIUM"))
    context = browser.new_context(viewport={"width":390, "height":850})
    page = context.new_page()
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.goto(base + "betwen-lines.html")
    page.get_by_role("button", name="Alıntı ekle", exact=True).click()
    preview = page.locator("#compose-preview")
    expect(preview.locator("blockquote")).to_have_text("Alıntını yazınca burada görünecek.")
    page.get_by_label("Kitap adı").fill("Gece Kütüphanesi")
    page.get_by_label("Yazar", exact=True).fill("Test Yazarı")
    page.get_by_label("Sayfa numarası").fill("42")
    page.get_by_label("Alıntı", exact=True).fill("<b>Bir ışık kaldı.</b>")
    page.get_by_label("Bu satırlar senin için neden anlamlı?").fill("Özel notum")
    expect(preview.locator(".preview-book-title")).to_have_text("Gece Kütüphanesi")
    expect(preview.locator(".cover-plate")).to_have_text("G")
    expect(preview.locator(".card-book small")).to_have_text("Test Yazarı · Sayfa 42")
    expect(preview.locator("blockquote")).to_have_text("<b>Bir ışık kaldı.</b>")
    expect(preview.locator("blockquote b")).to_have_count(0)
    expect(preview.get_by_text("Özel notum")).to_have_count(0)
    for width in (320, 390, 768, 1440):
        page.set_viewport_size({"width":width,"height":850})
        assert page.evaluate("document.documentElement.scrollWidth === innerWidth")
    page.set_viewport_size({"width":390,"height":850})
    if os.getenv("BL_COMPOSE_SCREEN"):
        page.screenshot(path="/tmp/bl-compose-mobile.png", full_page=True)
    page.wait_for_function("Boolean(navigator.serviceWorker.controller)")
    context.set_offline(True)
    page.reload(wait_until="domcontentloaded")
    page.get_by_role("button", name="Alıntı ekle", exact=True).click()
    expect(preview.locator("blockquote")).to_have_text("<b>Bir ışık kaldı.</b>")
    expect(page.get_by_label("Bu satırlar senin için neden anlamlı?")).to_have_value("Özel notum")
    assert page.locator(".notebook-grid").evaluate("(el) => getComputedStyle(el).display") == "grid"
    page.get_by_role("button", name="Akışa ekle").click()
    card = page.locator("#posts article").filter(has_text="Gece Kütüphanesi")
    expect(card.locator("blockquote")).to_have_text("<b>Bir ışık kaldı.</b>")
    page.get_by_role("button", name="Alıntı ekle", exact=True).click()
    page.get_by_label("Kitap adı").fill("Başka taslak")
    page.get_by_role("button", name="Akış", exact=True).click()
    card.get_by_role("button", name="Düzenle").click()
    expect(preview.locator(".preview-book-title")).to_have_text("Gece Kütüphanesi")
    page.get_by_label("Alıntı", exact=True).fill("Düzenleme önizlemesi")
    expect(preview.locator("blockquote")).to_have_text("Düzenleme önizlemesi")
    page.get_by_role("button", name="Vazgeç").click()
    page.get_by_role("button", name="Alıntı ekle", exact=True).click()
    expect(preview.locator(".preview-book-title")).to_have_text("Başka taslak")
    expect(preview.locator("blockquote")).to_have_text("Alıntını yazınca burada görünecek.")
    page.once("dialog", lambda dialog: dialog.accept())
    page.get_by_role("button", name="Taslağı sil").click()
    expect(preview.locator(".preview-book-title")).to_have_text("Kitap adı")
    assert not errors, errors
    print("PASS: mobile/desktop notebook, live foil, privacy, offline draft, edit and discard")
