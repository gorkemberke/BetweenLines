"""Browser regression coverage for restored sessions and the reader profile."""
import os
import sys
from playwright.sync_api import expect, sync_playwright

base = (sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8143/readerprofile/").rstrip("/") + "/"

sdk = """
window.supabase = { createClient() {
  const user = { id:"00000000-0000-0000-0000-000000000001", email:"test@example.invalid" };
  const active = () => sessionStorage.getItem("mock-session") === "yes" ? {user} : null;
  const person = {username:"beta_reader",public_id:"00000000-0000-0000-0001-000000000001",
                  bio:sessionStorage.getItem("mock-bio") || "",
                  favorite_genre:sessionStorage.getItem("mock-genre") || ""};
  let subscription;
  const table = name => ({
    select(_fields, options){this.counted = options?.head;return this;},
    upsert(row){
      person.username=row.username; person.bio=row.bio; person.favorite_genre=row.favorite_genre;
      sessionStorage.setItem("mock-bio",row.bio); sessionStorage.setItem("mock-genre",row.favorite_genre);
      return this;
    },
    order(){return this;},
    eq(key,value){
      if (this.counted) return Promise.resolve({count:1,error:null});
      return this;
    },
    range:async()=>({data:name==="community_posts"? [{
      id:"00000000-0000-0000-0001-000000000005",book:"Beta kitabı",author:"Test Yazarı",
      quote:"Yalnızca test verisi.",note:"Bir not.",username:"beta_reader"
    }]: name==="reader_follows" ? [{reader_id:"00000000-0000-0000-0001-000000000002"}] : []}),
    in:async()=>({data:[]}),
    maybeSingle:async()=>({data:person}),single:async()=>({data:person}),
  });
  return { from:table, auth:{
    onAuthStateChange(callback) {
      subscription=callback;
      const isAccount=location.pathname.endsWith("account.html");
      callback("INITIAL_SESSION",isAccount?null:active());
    },
    async getSession() {
      await new Promise(resolve=>setTimeout(resolve,180));
      return {data:{session:active()},error:null};
    },
    async signInWithPassword() {
      sessionStorage.setItem("mock-session","yes");
      subscription("SIGNED_IN",active());
      return {data:{session:active()}};
    },
    async signOut() {
      sessionStorage.removeItem("mock-session");
      subscription("SIGNED_OUT",null);
      return {error:null};
    }
  }, async rpc(name,args) {
    if(name==="get_public_reader") return {data:"beta_following"};
    if(name==="get_reader_card") return {data:[{username:person.username,bio:person.bio,favorite_genre:person.favorite_genre}]};
    if (sessionStorage.getItem("mock-no-migration")==="yes") return {error:{code:"PGRST202"}};
    if (name==="my_reader_counts") return {data:[{followers:1,following:1}]};
    const followers=args.direction==="followers";
    return {data:[{reader_id:"00000000-0000-0000-0001-000000000002",
                   username:followers?"beta_follower":"beta_following"}]};
  }};
}};
"""

with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path=os.getenv("CHROMIUM"))
    context = browser.new_context(viewport={"width":390,"height":844}, is_mobile=True, has_touch=True)
    context.route("https://cdn.jsdelivr.net/npm/@supabase/**",
                  lambda route: route.fulfill(content_type="application/javascript", body=sdk))
    page = context.new_page()
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.goto(base + "betwen-lines.html")
    page.evaluate('sessionStorage.setItem("mock-session","yes")')
    page.get_by_role("link", name="Hesabım", exact=True).click()
    expect(page.get_by_role("button", name="Giriş yap", exact=True)).to_have_count(0)
    expect(page.get_by_role("heading", name="@beta_reader")).to_be_visible()
    expect(page.get_by_role("link", name="Beta kitabı", exact=False)).to_be_visible()
    expect(page.get_by_role("heading", name="Gönderilerin")).to_be_visible()
    expect(page.locator(".profile-post q")).to_have_text("Yalnızca test verisi.")
    expect(page.locator(".reading-intro")).not_to_be_visible()
    for width in [320, 390, 768, 1440]:
        page.set_viewport_size({"width":width,"height":850})
        assert page.evaluate("document.documentElement.scrollWidth === innerWidth")
    page.set_viewport_size({"width":390,"height":850})
    expect(page.locator("#profile-followers-count")).to_have_text("1")
    expect(page.locator("#profile-following-count")).to_have_text("1")
    page.get_by_role("button", name="Takipçiler").click()
    expect(page.get_by_role("heading", name="Takipçilerin")).to_be_visible()
    expect(page.get_by_role("link", name="@beta_follower")).to_be_visible()
    page.get_by_role("button", name="Takip Edilenler").click()
    expect(page.get_by_role("link", name="@beta_following")).to_be_visible()
    expect(page.get_by_text("test@example.invalid")).not_to_be_visible()
    page.get_by_role("link", name="Profili düzenle", exact=True).click()
    expect(page.locator("#profile-settings summary")).to_be_focused()
    expect(page.get_by_text("test@example.invalid")).to_be_visible()
    expect(page.get_by_text("E-postan ve takip listelerin gizli kalır.", exact=False)).to_be_visible()
    page.get_by_label("Okur biyografisi").fill("Kitaplardan satır toplarım.")
    page.get_by_label("Favori tür").fill("Bilim kurgu")
    page.get_by_role("button", name="Profili kaydet").click()
    expect(page.locator("#profile-bio")).to_have_text("Kitaplardan satır toplarım.")
    expect(page.locator("#profile-genre")).to_have_text("Favori tür: Bilim kurgu")
    if os.getenv("BL_PROFILE_PREVIEWS"):
        page.get_by_role("button", name="Gönderiler").click()
        expect(page.locator(".profile-post q")).to_be_visible()
        page.screenshot(path="/tmp/betweenlines-okur-portresi-telefon.png", full_page=True)
        page.set_viewport_size({"width":1240,"height":840})
        page.screenshot(path="/tmp/betweenlines-okur-portresi-masaustu.png", full_page=True)
        page.set_viewport_size({"width":390,"height":850})
    page.get_by_role("link", name="Açık profili gör").click()
    expect(page.get_by_role("heading", name="@beta_reader")).to_be_visible()
    expect(page.locator("#public-reader-monogram")).to_have_text("BE")
    expect(page.locator("#community-hero")).to_be_hidden()
    expect(page.get_by_role("heading", name="Yayımlanan alıntılar")).to_be_visible()
    expect(page.locator("#reader-bio")).to_have_text("Kitaplardan satır toplarım.")
    expect(page.locator("#reader-genre")).to_have_text("Favori tür: Bilim kurgu")
    expect(page.get_by_text("test@example.invalid")).to_have_count(0)
    page.evaluate('sessionStorage.removeItem("mock-session")')
    page.reload()
    expect(page.get_by_role("heading", name="@beta_reader")).to_be_visible()
    expect(page.locator("#public-reader-monogram")).to_have_text("BE")
    expect(page.locator("#community-hero")).to_be_hidden()
    expect(page.get_by_role("heading", name="Yayımlanan alıntılar")).to_be_visible()
    expect(page.locator("#reader-bio")).to_have_text("Kitaplardan satır toplarım.")
    expect(page.get_by_text("test@example.invalid")).to_have_count(0)
    page.evaluate('sessionStorage.setItem("mock-session","yes")')
    page.goto(base + "account.html?profil=1")
    expect(page.locator("#profile-bio")).to_have_text("Kitaplardan satır toplarım.")
    page.get_by_role("link", name="Profili düzenle", exact=True).click()
    expect(page.locator("#profile-settings summary")).to_be_focused()
    page.get_by_label("Okur biyografisi").fill("")
    page.get_by_label("Favori tür").fill("")
    page.get_by_role("button", name="Profili kaydet").click()
    expect(page.locator("#profile-bio")).to_be_hidden()
    expect(page.locator("#profile-genre")).to_be_hidden()

    page.get_by_role("link", name="Topluluk", exact=True).click()
    page.get_by_role("link", name="Hesabım", exact=True).click()
    expect(page.get_by_role("heading", name="@beta_reader")).to_be_visible()
    expect(page.get_by_role("button", name="Giriş yap", exact=True)).not_to_be_visible()

    page.evaluate('sessionStorage.setItem("mock-no-migration","yes")')
    page.reload()
    page.get_by_role("button", name="Takipçiler").click()
    expect(page.get_by_role("heading", name="Takipçilerin")).to_be_visible()
    expect(page.get_by_text("Takipçi listesi henüz kullanıma açılmadı.")).to_be_visible()
    expect(page.locator("#profile-followers-count")).to_have_text("—")
    page.get_by_role("button", name="Takip Edilenler").click()
    expect(page.get_by_role("link", name="@beta_following")).to_be_visible()

    page.get_by_role("link", name="Profili düzenle", exact=True).click()
    expect(page.locator("#profile-settings summary")).to_be_focused()
    page.get_by_role("button", name="Çıkış yap", exact=True).click()
    expect(page.get_by_role("button", name="Giriş yap", exact=True)).to_be_visible()
    expect(page.get_by_role("heading", name="@beta_reader")).not_to_be_visible()
    page.get_by_label("E-posta").fill("test@example.invalid")
    page.get_by_label("Şifre", exact=True).fill("dummyPassword")
    page.get_by_role("button", name="Giriş yap", exact=True).click()
    expect(page.get_by_role("heading", name="@beta_reader")).to_be_visible()
    assert "/account.html?profil=1" in page.url

    page.goto(base + "account.html")
    expect(page.get_by_role("heading", name="@beta_reader")).to_be_visible()
    page.evaluate('sessionStorage.setItem("betweenlines-recovery-user","00000000-0000-0000-0000-000000000001")')
    page.reload()
    expect(page.get_by_role("heading", name="Yeni şifre")).to_be_visible()
    expect(page.get_by_role("heading", name="@beta_reader")).not_to_be_visible()
    page.evaluate('sessionStorage.removeItem("mock-session")')
    page.goto(base + "community.html?okur=00000000-0000-0000-0001-000000000001")
    expect(page.get_by_role("heading", name="@beta_reader")).to_be_visible()
    expect(page.get_by_role("button", name="Takip et", exact=True)).to_be_hidden()
    expect(page.get_by_text("Bu okuru takip etmek için giriş yap.")).to_be_visible()
    for width in [320, 390, 768, 1440]:
        page.set_viewport_size({"width":width,"height":850})
        assert page.evaluate("document.documentElement.scrollWidth === innerWidth")
    page.get_by_role("link", name="← Topluluk").click()
    expect(page.get_by_role("heading", name="Topluluk")).to_be_visible()
    expect(page.locator("#public-reader")).to_be_hidden()
    page.goto(base + "community.html?okur=gecersiz")
    expect(page.get_by_text("Okur profili bulunamadı.")).to_be_visible()
    expect(page.get_by_role("heading", name="Yayımlanan alıntılar")).to_be_hidden()
    assert not errors, errors
    print("PASS: profile, public bio/genre, email private, saving/clearing, sign-out/in, password recovery")
