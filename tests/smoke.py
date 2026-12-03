"""Browser smoke test: python tests/smoke.py [base URL]; requires Playwright + Chromium."""
import os
import sys
import struct
from pathlib import Path
from playwright.sync_api import expect, sync_playwright

base = (sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8124/app/").rstrip("/") + "/"
def check_png(download):
    header = Path(download.path()).read_bytes()[:24]
    assert header.startswith(b"\x89PNG\r\n\x1a\n")
    width, height = struct.unpack(">II", header[16:24])
    assert width == 1080 and height >= 1350, (width, height)
    assert download.suggested_filename.endswith(".png")
    return height


def record_canvas(context):
    context.add_init_script("""(() => {
      window.paintedText = [];
      const fill = CanvasRenderingContext2D.prototype.fillText;
      CanvasRenderingContext2D.prototype.fillText = function(text, ...args) {
        window.paintedText.push(String(text));
        return fill.call(this, text, ...args);
      };
    })()""")


with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path=os.getenv("CHROMIUM"))
    context = browser.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True)
    record_canvas(context)
    page = context.new_page()
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.goto(base, wait_until="domcontentloaded")
    expect(page.get_by_role("heading", name="BetweenLines")).to_be_visible()
    shelf = page.get_by_role("region", name="Alıntı Rafı")
    expect(shelf).to_be_visible()
    expect(shelf.get_by_role("button", name="Gurur ve Önyargı kitabını aç", exact=False)).to_be_visible()
    expect(page.locator("#personal-hero")).to_be_visible()
    assert page.locator("#personal-hero").evaluate("(node) => getComputedStyle(node).backgroundImage").startswith("radial-gradient")
    expect(page.locator("article .cover-plate").first).to_be_visible()
    page.get_by_role("button", name="Alıntı ekle", exact=True).click()
    page.get_by_label("Kitap adı").fill("Gece Kütüphanesi")
    page.get_by_label("Yazar", exact=True).fill("Test Yazarı")
    page.get_by_label("Sayfa numarası").fill("12")
    page.get_by_label("Alıntı", exact=True).fill("Bir ışık kaldı.")
    page.get_by_label("Bu satırlar").fill("Unutma dedi.")
    page.get_by_role("button", name="Akış", exact=True).click()
    page.reload()
    page.get_by_role("button", name="Alıntı ekle", exact=True).click()
    expect(page.get_by_label("Kitap adı")).to_have_value("Gece Kütüphanesi")
    expect(page.get_by_label("Sayfa numarası")).to_have_value("12")
    expect(page.get_by_label("Bu satırlar")).to_have_value("Unutma dedi.")
    expect(page.locator("#draft-status")).to_contain_text("Henüz paylaşılmadı")
    page.get_by_role("button", name="Akışa ekle").click()
    card = page.locator("article").filter(has_text="Gece Kütüphanesi")
    expect(card).to_be_visible()
    expect(card.get_by_text("Okur baskısı", exact=True)).to_be_visible()
    card.locator(".foil-paper").tap()
    assert card.locator(".foil-shine").evaluate("(node) => getComputedStyle(node).animationName") == "foil-sweep"
    card.get_by_role("button", name="Kaydet", exact=True).click()
    page.get_by_role("button", name="Kaydedilenler").click()
    search = page.get_by_role("searchbox", name="Alıntı ara")
    search.fill("isik")
    expect(card.get_by_text("Okur baskısı", exact=True)).to_be_visible()
    search.fill("unutma")
    expect(card).to_be_visible()
    search.fill("bulunmayacak")
    expect(page.get_by_text("Aramana uygun kaydedilmiş alıntı yok.")).to_be_visible()
    page.get_by_role("button", name="Keşfet").click()
    expect(search).to_have_value("")
    search.fill("kutuphanesi")
    expect(page.get_by_role("heading", name="Gece Kütüphanesi")).to_be_visible()
    expect(page.locator(".book-group .foil-label")).to_have_text("Okur baskısı")
    page.locator(".book-group").get_by_role("button", name="Paylaş", exact=True).click()
    personal_share_url = page.get_by_label("Paylaşım bağlantısı").input_value()
    page.get_by_role("button", name="Kapat", exact=True).click()
    shared_personal = context.new_page()
    shared_personal.goto(personal_share_url, wait_until="domcontentloaded")
    expect(shared_personal.locator("#shared-post .foil-label")).to_have_text("Okur baskısı")
    shared_personal.close()
    page.get_by_role("button", name="Alıntı ekle", exact=True).click()
    expect(page.get_by_label("Kitap adı")).to_have_value("")
    page.get_by_label("Kitap adı").fill("Silinecek taslak")
    page.once("dialog", lambda dialog: dialog.dismiss())
    page.get_by_role("button", name="Taslağı sil").click()
    expect(page.get_by_label("Kitap adı")).to_have_value("Silinecek taslak")
    page.once("dialog", lambda dialog: dialog.accept())
    page.get_by_role("button", name="Taslağı sil").click()
    expect(page.get_by_label("Kitap adı")).to_have_value("")
    page.get_by_label("Kitap adı").fill("Kişisel taslak")
    page.get_by_role("button", name="Akış", exact=True).click()
    card.get_by_role("button", name="Düzenle").click()
    page.get_by_label("Kitap adı").fill("Düzenleme taslak değildir")
    page.get_by_role("button", name="Vazgeç").click()
    page.get_by_role("button", name="Alıntı ekle", exact=True).click()
    expect(page.get_by_label("Kitap adı")).to_have_value("Kişisel taslak")
    page.wait_for_function("Boolean(navigator.serviceWorker.controller)")
    context.set_offline(True)
    page.get_by_role("link", name="Topluluk").click()
    expect(page.get_by_role("heading", name="Şu an çevrimdışısın")).to_be_visible()
    page.get_by_role("link", name="Kişisel akışa dön").click()
    expect(card.get_by_text("Okur baskısı", exact=True)).to_be_visible()
    card.get_by_role("button", name="Paylaş", exact=True).click()
    with page.expect_download() as offline_png:
        page.get_by_role("button", name="Kartı PNG indir").click()
    assert check_png(offline_png.value) == 1350
    painted = " ".join(page.evaluate("window.paintedText"))
    assert all(value in painted for value in ("Gece Kütüphanesi", "Test Yazarı", "Bir ışık kaldı."))
    assert "Unutma dedi." not in painted
    page.get_by_role("button", name="Kapat", exact=True).click()
    assert card.locator(".foil-paper").evaluate("(node) => getComputedStyle(node).backgroundImage").startswith("linear-gradient")
    page.get_by_role("link", name="Hesabım").click()
    expect(page.get_by_role("heading", name="Şu an çevrimdışısın")).to_be_visible()
    context.set_offline(False)
    page.get_by_role("button", name="Tekrar dene").click()
    expect(page.get_by_role("heading", name="Şu an çevrimdışısın")).to_have_count(0)
    assert not errors, errors
    desktop = browser.new_page(viewport={"width": 1440, "height": 900})
    desktop.goto(base, wait_until="domcontentloaded")
    desktop.get_by_role("button", name="Keşfet").click()
    expect(desktop.get_by_role("heading", name="Gurur ve Önyargı")).to_be_visible()
    desktop.get_by_role("button", name="Akış", exact=True).click()
    desktop.get_by_role("button", name="Gurur ve Önyargı kitabını aç", exact=False).click()
    expect(desktop.locator("#shelf-selection-title")).to_have_text("Gurur ve Önyargı")
    expect(desktop.locator(".book-group")).to_have_count(1)
    expect(desktop.locator(".book-group").get_by_role("heading", name="Gurur ve Önyargı")).to_be_visible()
    expect(desktop.locator(".book-group").get_by_role("heading", name="Jane Eyre")).to_have_count(0)
    desktop.get_by_role("button", name="Rafa dön").click()
    expect(desktop.get_by_role("region", name="Alıntı Rafı")).to_be_visible()
    desktop.get_by_role("button", name="Rastgele aç").click()
    expect(desktop.locator("#shelf-selection-title")).not_to_be_empty()
    desktop.get_by_role("button", name="Rafa dön").click()
    desktop.get_by_role("button", name="Rafa alıntı ekle").click()
    expect(desktop.get_by_label("Kitap adı")).to_be_focused()
    desktop.get_by_role("button", name="Akış", exact=True).click()
    for number, quote in [("3", "Üçüncü sayfa."), ("12", "On ikinci sayfa.")]:
        desktop.get_by_role("button", name="Gurur ve Önyargı kitabını aç", exact=False).click()
        expect(desktop.locator("#folio-author")).to_have_text("Jane Austen")
        expect(desktop.locator("#folio-community-link")).to_have_attribute("href", base + "community.html?ara=Gurur+ve+%C3%96nyarg%C4%B1")
        desktop.get_by_role("button", name="Bu kitaba alıntı ekle").click()
        expect(desktop.get_by_label("Kitap adı")).to_have_value("Gurur ve Önyargı")
        expect(desktop.get_by_label("Yazar", exact=True)).to_have_value("Jane Austen")
        desktop.get_by_label("Alıntı", exact=True).fill(quote)
        desktop.get_by_label("Sayfa numarası").fill(number)
        desktop.get_by_label("Bu satırlar").fill("Bir not.")
        desktop.get_by_role("button", name="Akışa ekle").click()

    desktop.get_by_role("button", name="Gurur ve Önyargı kitabını aç", exact=False).click()
    expect(desktop.locator("#folio-stats")).to_contain_text("3 alıntı")
    expect(desktop.locator("#folio-stats")).to_contain_text("2 not alınan sayfa")
    desktop.get_by_label("Sıralama", exact=True).select_option("page")
    expect(desktop.locator(".book-group blockquote").first).to_have_text("Üçüncü sayfa.")
    expect(desktop.locator(".book-group blockquote").nth(1)).to_have_text("On ikinci sayfa.")
    desktop.get_by_role("button", name="Alıntı ekle", exact=True).click()
    desktop.get_by_label("Kitap adı").fill("Başka taslak")
    desktop.get_by_label("Alıntı", exact=True).fill("Bu taslağı koru.")
    desktop.get_by_role("button", name="Akış", exact=True).click()
    desktop.get_by_role("button", name="Gurur ve Önyargı kitabını aç", exact=False).click()
    desktop.get_by_role("button", name="Bu kitaba alıntı ekle").click()
    expect(desktop.get_by_label("Kitap adı")).to_have_value("Başka taslak")
    expect(desktop.get_by_label("Alıntı", exact=True)).to_have_value("Bu taslağı koru.")
    expect(desktop.get_by_text("yazdıklarını değiştirmedim", exact=False)).to_be_visible()
    print("PASS: mobile shelf, book folio, stats and sort, new quote prefill, existing draft preserved")

    # The public publish button is exercised against a fake backend only.
    community = browser.new_context(viewport={"width": 390, "height": 844}, is_mobile=True)
    record_canvas(community)
    community.route("https://cdn.jsdelivr.net/npm/@supabase/**", lambda route: route.fulfill(
        content_type="application/javascript", body="""
        window.supabase = {createClient() {
          const query = table => ({select(){return this;}, eq(){return this;}, order(){return this;},
            or(filter){this.search = filter; sessionStorage.setItem("test-search", filter); return this;},
            maybeSingle:async()=>({data:{username:"beta-reader"}}),
            async range(start, end) {
              const sample = {id:"4c5788c9-a66e-4fcd-9b0c-f19124c2e34c", username:"beta-reader",
                book:"Örnek kitabı", author:"Bir yazar", page:12, quote:"Örnek cümle", note:"Okur notu",
                created_at:"2026-12-02T16:00:00Z"};
              if (table !== "community_posts") return {data:[]};
              if (!this.search) return {data:[sample]};
              if (this.search.includes("Örnek*kitabı")) return {data:[sample]};
              if (this.search.includes("Bir*yazar")) {
                return {data:Array.from({length:21}, (_, index)=>({
                  ...sample, id:`4c5788c9-a66e-4fcd-9b0c-${String(index).padStart(12,"0")}`,
                  book:"Arama sonucu " + (index + 1)
                })).slice(start,end+1)};
              }
              return {data:[]};
            }, in:async()=>({data:[]}), insert:async entry=>{
              sessionStorage.setItem("test-published", JSON.stringify(entry));
              return {error:null};
            }});
          return {from:query, auth:{onAuthStateChange(callback) {
            const user = sessionStorage.getItem("test-signed-in") ? {id:"test-account"} : null;
            callback("INITIAL_SESSION", user ? {user} : null);
          }}};
        }};
        """
    ))
    public = community.new_page()
    public.goto(base, wait_until="domcontentloaded")
    public.get_by_role("button", name="Alıntı ekle", exact=True).click()
    for label, value in [
        ("Kitap adı", "Kişisel kitap"), ("Yazar", "Bir yazar"), ("Sayfa numarası", "42"),
        ("Alıntı", "Bir cümle"), ("Bu satırlar", "Kişisel not"),
    ]:
        public.get_by_label(label, exact=label == "Alıntı").fill(value)
    public.get_by_role("button", name="Akışa ekle").click()
    private_card = public.locator("article").filter(has_text="Kişisel kitap")
    private_card.get_by_role("button", name="Toplulukta paylaş").click()
    expect(public.get_by_text("Taslağını yayımlamak için giriş yap.", exact=False)).to_be_visible()
    assert public.evaluate('sessionStorage.getItem("test-published")') is None

    # Simulate a successful sign-in returning to the personal home page.
    public.evaluate('sessionStorage.setItem("test-signed-in", "1")')
    public.get_by_role("link", name="Kişisel akış", exact=True).click()
    public.get_by_role("link", name="Topluluk paylaşım taslağına dön").click()
    expect(public.locator("#publish-form").get_by_label("Sayfa numarası")).to_have_value("42")
    expect(public.locator("#publish-form").get_by_label("Bu satırlar")).to_have_value("Kişisel not")
    expect(public.locator("#transfer-notice")).to_contain_text("henüz yayımlanmadı")
    assert public.evaluate('sessionStorage.getItem("test-published")') is None
    public.get_by_role("button", name="Taslağı kaldır").click()
    expect(public.locator("#transfer-notice")).to_be_hidden()
    public.get_by_role("link", name="Kişisel akış", exact=True).click()
    expect(private_card).to_be_visible()

    private_card.get_by_role("button", name="Toplulukta paylaş").click()
    public.locator("#publish-form").get_by_label("Bu satırlar").fill("Paylaşmak istediğim not")
    public.get_by_role("button", name="Herkese açık yayımla").click()
    public.wait_for_function('sessionStorage.getItem("test-published") !== null')
    assert public.evaluate('JSON.parse(sessionStorage.getItem("test-published")).note') == "Paylaşmak istediğim not"
    assert public.evaluate('sessionStorage.getItem("betweenlines-community-transfer-v1")') is None
    public.get_by_role("link", name="Kişisel akış", exact=True).click()
    expect(private_card.get_by_text("Kişisel not")).to_be_visible()
    print("PASS: signed-out handoff, draft preview/discard, explicit publish with mocked backend, original stays private")

    shared = community.new_page()
    shared.goto(base + "community.html")
    assert shared.locator("#community-hero").evaluate("(node) => getComputedStyle(node).backgroundImage").startswith("radial-gradient")
    expect(shared.locator("article .cover-plate").first).to_be_visible()
    share_button = shared.get_by_role("button", name="Topluluk alıntısını paylaş: Örnek kitabı")
    share_button.click()
    dialog = shared.get_by_role("dialog", name="Topluluk alıntısını paylaş")
    expect(dialog.get_by_label("Topluluk bağlantısı")).to_have_value(
        base + "community.html?gonderi=4c5788c9-a66e-4fcd-9b0c-f19124c2e34c"
    )
    dialog.get_by_role("button", name="Bağlantıyı kopyala").click()
    expect(dialog.locator("#share-post-status")).not_to_be_empty()
    with shared.expect_download() as public_png:
        dialog.get_by_role("button", name="Kartı PNG indir").click()
    check_png(public_png.value)
    painted = " ".join(shared.evaluate("window.paintedText"))
    assert "Örnek cümle" in painted and "Okur notu" not in painted and "beta-reader" not in painted
    dialog.get_by_role("button", name="Kapat").click()
    shared.get_by_role("link", name="Alıntıyı aç: Örnek kitabı").click()
    expect(shared.get_by_role("heading", name="Alıntı", exact=True)).to_be_visible()
    expect(shared.get_by_role("heading", name="Örnek kitabı")).to_be_visible()
    expect(shared.get_by_text("Yanıtlamak için giriş yap")).to_be_visible()
    print("PASS: public share preview, copy or fallback, direct link opens the thread while signed out")
    foil = shared.locator(".foil-card")
    expect(foil.get_by_text("Okur baskısı", exact=True)).to_be_visible()
    assert foil.locator(".foil-shine").evaluate("(node) => getComputedStyle(node).animationName") == "foil-sweep"
    shared.emulate_media(reduced_motion="reduce")
    assert foil.locator(".foil-shine").evaluate("(node) => getComputedStyle(node).animationName") == "none"
    expect(foil.get_by_role("heading", name="Örnek kitabı")).to_be_visible()
    expect(foil.get_by_role("button", name="Topluluk alıntısını paylaş: Örnek kitabı")).to_be_visible()
    print("PASS: foil by default, no sweep with reduced motion, reading and sharing unaffected")

    discovery = community.new_page()
    discovery.goto(base)
    discovery.get_by_role("button", name="Keşfet").click()
    discovery.get_by_role("link", name="Topluluk alıntılarında ara").click()
    field = discovery.get_by_role("searchbox", name="Kitap veya yazar ara")
    expect(field).to_be_visible()
    discovery.get_by_role("link", name="Örnek kitabı", exact=True).click()
    expect(discovery.get_by_role("heading", name="Arama sonuçları")).to_be_visible()
    expect(field).to_have_value("Örnek kitabı")
    expect(discovery.locator("#community-status")).to_have_text("1 alıntı bulundu.")
    field.fill("Bir, yazar!")
    discovery.get_by_role("button", name="Ara", exact=True).click()
    expect(discovery.locator("#community-status")).to_have_text("20 alıntı gösteriliyor.")
    assert discovery.evaluate('sessionStorage.getItem("test-search")') == "book.ilike.*Bir*yazar*,author.ilike.*Bir*yazar*"
    discovery.get_by_role("button", name="Daha fazla göster").click()
    expect(discovery.get_by_role("heading", name="Arama sonucu 21")).to_be_visible()
    expect(discovery.locator("#community-status")).to_have_text("21 alıntı bulundu.")
    field.fill("Bulunmayacak")
    discovery.get_by_role("button", name="Ara", exact=True).click()
    expect(discovery.locator("#community-status")).to_have_text("Bu kitap veya yazar için alıntı bulunamadı.")
    discovery.get_by_role("link", name="Temizle").click()
    expect(discovery.get_by_role("heading", name="Topluluk", exact=True)).to_be_visible()
    expect(field).to_have_value("")
    print("PASS: anonymous search by title/author, punctuation, persistent URL, pagination, no results, and reset")

    long_page = context.new_page()
    long_page.goto(base, wait_until="domcontentloaded")
    long_page.get_by_role("button", name="Alıntı ekle", exact=True).click()
    long_page.get_by_label("Kitap adı").fill("An Owl in the Library")
    long_page.get_by_label("Yazar", exact=True).fill("Test author")
    long_quote = ("界" * 590) + " SON SATIR"
    long_page.get_by_label("Alıntı", exact=True).fill(long_quote)
    long_page.get_by_label("Bu satırlar").fill("NEVER EXPORT THIS")
    long_page.get_by_role("button", name="Akışa ekle").click()
    long_page.locator("article").filter(has_text="An Owl in the Library").get_by_role("button", name="Paylaş", exact=True).click()
    with long_page.expect_download() as long_png:
        long_page.get_by_role("button", name="Kartı PNG indir").click()
    assert check_png(long_png.value) == 1350
    painted = " ".join(long_page.evaluate("window.paintedText"))
    assert painted.count("界") == 590 and "SON SATIR" in painted and "NEVER EXPORT THIS" not in painted
    print("PASS: PNG export offline and online, notes omitted, long quote retained, valid dimensions")
