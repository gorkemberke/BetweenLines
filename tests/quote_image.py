"""Download both card formats, inspect dimensions/text bounds, and verify offline/privacy."""
import os
import struct
import sys
from pathlib import Path
from playwright.sync_api import expect, sync_playwright

base = (sys.argv[1] if len(sys.argv)>1 else "http://127.0.0.1:8196/").rstrip("/") + "/"
metrics = r"""
window.ink = [];
const fill = CanvasRenderingContext2D.prototype.fillText;
CanvasRenderingContext2D.prototype.fillText = function(text,x,y,...rest) {
  const m = this.measureText(text);
  window.ink.push({text, x, y, w:m.width,
    top:y-m.actualBoundingBoxAscent, bottom:y+m.actualBoundingBoxDescent});
  return fill.call(this,text,x,y,...rest);
};
"""
sdk = r"""
const posts = [{id:"00000000-0000-0000-0001-000000000001",
  book:"Kış Bahçesi",author:"Deneme Yazarı",quote:"Karla örtülen dallar göğe uzanıyordu.",
  note:"YALNIZCA-TEST-NOTU",page:28,username:"demo_author",created_at:"2026-12-03T00:00:00Z"}];
window.supabase = {createClient() {
  return {from:()=>({select(){return this},order(){return this},eq(){return this},
    async range(){return {data:posts}}, async in(){return {data:[]}}}),
    rpc:async()=>({data:[]}),auth:{onAuthStateChange(callback){callback("INITIAL_SESSION",null)}}};
}};
"""
def export(page, height, expected, target=None):
    page.evaluate("window.ink.length=0")
    with page.expect_download() as result:
        page.get_by_role("button", name="Kartı PNG indir").click()
    path = Path(result.value.path())
    header = path.read_bytes()[:24]
    assert header[:8] == b"\x89PNG\r\n\x1a\n"
    assert struct.unpack(">II", header[16:24]) == (1080,height)
    ink = page.evaluate("window.ink")
    text = " ".join(part["text"] for part in ink)
    assert "YALNIZCA-TEST-NOTU" not in text
    assert "demo_author" not in text
    for term in expected:
        assert term in text, term
    assert all(0 < line["top"] and line["bottom"] < height for line in ink)
    assert all(line["x"] + line["w"] < 1080 for line in ink)
    open_quote = next(i for i,line in enumerate(ink) if line["text"] == "“")
    book_label = next(i for i,line in enumerate(ink) if line["text"].startswith("K İ T A P"))
    assert max(line["bottom"] for line in ink[open_quote:book_label]) < ink[book_label]["top"] - 15
    if target:
        result.value.save_as(target)
    return text

with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path=os.getenv("CHROMIUM"))
    context = browser.new_context(viewport={"width":390,"height":850},accept_downloads=True)
    context.add_init_script(metrics)
    context.route("https://cdn.jsdelivr.net/npm/@supabase/**",
                  lambda route: route.fulfill(content_type="application/javascript",body=sdk))
    page = context.new_page()
    page.goto(base + "community.html")
    page.get_by_role("button",name="Topluluk alıntısını paylaş: Kış Bahçesi",exact=True).click()
    expect(page.get_by_label("PNG boyutu")).to_have_value("feed")
    export(page,1350,["Kış Bahçesi","Deneme Yazarı","Sayfa 28"],
           "/tmp/bl-okur-baskisi-feed.png" if os.getenv("BL_EXPORT_PREVIEW") else None)
    page.get_by_label("PNG boyutu").select_option("story")
    export(page,1920,["Karla örtülen", "Sayfa 28"],
           "/tmp/bl-okur-baskisi-story.png" if os.getenv("BL_EXPORT_PREVIEW") else None)
    page.goto(base + "betwen-lines.html")
    page.get_by_role("button",name="Alıntı ekle",exact=True).click()
    page.get_by_label("Kitap adı").fill("Uzun Alıntı " + "界"*102)
    page.get_by_label("Yazar",exact=True).fill("Yazar " + "界"*93)
    page.get_by_label("Alıntı",exact=True).fill("界"*590 + " SON SATIR")
    page.get_by_label("Bu satırlar").fill("YALNIZCA-TEST-NOTU")
    page.get_by_role("button",name="Akışa ekle").click()
    page.wait_for_function("Boolean(navigator.serviceWorker.controller)")
    context.set_offline(True)
    page.reload(wait_until="domcontentloaded")
    page.locator("#posts article").filter(has_text="Uzun Alıntı").get_by_role("button",name="Paylaş",exact=True).click()
    export(page,1350,["SON SATIR"])
    page.get_by_label("PNG boyutu").select_option("story")
    text = export(page,1920,["SON SATIR"])
    assert text.count("界") == 785
    print("PASS: two PNG aspect ratios on both views, Unicode bounds, private fields excluded, offline export")
