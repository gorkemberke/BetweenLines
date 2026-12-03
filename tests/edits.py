"""Community edit regression tests, with a fake backend so nothing is published."""
import os
import sys
from playwright.sync_api import expect, sync_playwright

base = (sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8147/editpost/").rstrip("/") + "/"

sdk = r"""
window.supabase = {createClient() {
  const mine = {id:"00000000-0000-0000-0001-000000000001",owner_id:"mine",username:"beta1",
    book:"Deneme kitabı",author:"Test Yazarı",quote:"Düzenlenebilir cümle.",note:"Test notu",page:9,
    created_at:"2026-12-02T13:00:00Z",edited_at:null};
  const other = {...mine,id:"00000000-0000-0000-0001-000000000002",owner_id:"other",
    book:"Başka okurun kitabı",username:"beta2"};
  let draft;
  let lock;
  const table = name => ({
    select(){return this;},
    eq(key,value){if (key==="edited_at") lock=value; return this;},
    is(key,value){if (key==="edited_at") lock=value; return this;},
    order(){return this;},
    update(values){draft=values; return this;},
    async maybeSingle() {
      if (name==="profiles") return {data:{username:"beta1"}};
      if (draft) {
        window.lastRequest = {payload:{...draft},lock};
        if (window.testConflict) return {data:null};
        Object.assign(mine,draft,{edited_at:"2026-12-03T02:20:00Z"});
      }
      return {data:{id:mine.id}};
    },
    range:async()=>({data:name==="community_posts"?[mine,other]:[]}),
    in:async()=>({data:[]})
  });
  return {from:table,auth:{onAuthStateChange(callback) {
    callback("INITIAL_SESSION",location.search.includes("guest")?null:{user:{id:"mine"}});
  }}};
}};
"""
with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path=os.getenv("CHROMIUM"))
    context = browser.new_context(viewport={"width":390,"height":844},has_touch=True)
    context.route("https://cdn.jsdelivr.net/npm/@supabase/**",
                  lambda route: route.fulfill(content_type="application/javascript",body=sdk))
    page = context.new_page()
    page.goto(base + "community.html")
    edit = page.get_by_role("button", name="Gönderiyi düzenle: Deneme kitabı")
    expect(edit).to_be_visible()
    expect(page.get_by_role("button", name="Gönderiyi düzenle: Başka okurun kitabı")).to_have_count(0)
    before = page.get_by_role("link", name="Alıntıyı aç: Deneme kitabı").get_attribute("href")
    edit.click()
    dialog = page.get_by_role("dialog", name="Gönderiyi düzenle")
    expect(dialog.get_by_label("Sayfa numarası")).to_have_value("9")
    dialog.get_by_label("Kitap adı").fill("İptal edilecek")
    dialog.get_by_role("button", name="Vazgeç").click()
    expect(dialog).to_be_hidden()
    expect(page.get_by_role("heading", name="Deneme kitabı", exact=True)).to_be_visible()
    edit.click()
    dialog.get_by_label("Alıntı", exact=True).fill("Düzeltilmiş cümle.")
    dialog.get_by_label("Sayfa numarası").fill("12")
    dialog.get_by_role("button", name="Değişiklikleri kaydet").click()
    expect(dialog).to_be_hidden()
    expect(page.get_by_text("Düzeltilmiş cümle.")).to_be_visible()
    expect(page.get_by_text("Düzenlendi", exact=True)).to_be_visible()
    expect(page.get_by_role("link", name="Alıntıyı aç: Deneme kitabı")).to_have_attribute("href", before)
    assert page.evaluate("window.lastRequest.lock") is None
    assert page.evaluate("window.lastRequest.payload.page") == 12
    edit.click()
    page.evaluate("window.testConflict = true")
    dialog.get_by_label("Alıntı", exact=True).fill("Çakışan taslak")
    dialog.get_by_role("button", name="Değişiklikleri kaydet").click()
    expect(dialog.get_by_text("Gönderi başka bir yerde değiştirilmiş", exact=False)).to_be_visible()
    expect(dialog.get_by_label("Alıntı", exact=True)).to_have_value("Çakışan taslak")
    assert page.evaluate("window.lastRequest.lock") == "2026-12-03T02:20:00Z"
    dialog.get_by_role("button", name="Vazgeç").click()
    page.goto(base + "community.html?guest=1")
    expect(page.get_by_role("heading", name="Deneme kitabı", exact=True)).to_be_visible()
    expect(page.get_by_role("button", name="Gönderiyi düzenle", exact=False)).to_have_count(0)
    print("PASS owner edit/cancel, other readers and guests excluded, permalink stable, conflict keeps draft")
