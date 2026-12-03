"""Test the guest and signed-in heart controls with a fake backend."""
import os
import sys
from playwright.sync_api import expect, sync_playwright

base = (sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8187/").rstrip("/") + "/"
sdk = r"""
const post = {id:"00000000-0000-0000-0001-000000000001",owner_id:"author",username:"beta_reader",
  reader_id:"00000000-0000-0000-0001-000000000002", book:"Deneme kitabı",author:"Yazar",
  quote:"Deneme alıntısı.",note:"Not.",created_at:"2026-12-02T13:00:00Z"};
const state = () => sessionStorage.getItem("mock-like") === "yes";
const result = () => ({data:[{id:post.id,like_count:3+Number(state())}]});
const user = () => new URLSearchParams(location.search).has("guest") ? null : {user:{id:"liker"}};
window.supabase = {createClient() {
  const table = name => ({
    select(fields){this.fields=fields; return this;},
    eq(key,value){this.filter=[key,value]; return this;},
    order(key){(this.sort ??= []).push(key); return this;}, or(){return this;},
    async range(){
      if(name==="community_post_likes") {
        if(!user() || this.filter?.join(":")!=="user_id:liker" ||
           this.sort?.join(":")!=="liked_at:post_id" || !this.fields.includes("community_posts!inner(")) {
          throw Error("Invalid private likes request");
        }
        if(location.search.includes("offline-likes")) return {error:{code:"PGRST205"}};
        return {data:state()?[{post_id:post.id,community_posts:post}]:[]};
      }
      return {data:name==="community_posts"?[post]:[]};
    },
    async maybeSingle(){return {data:{username:"test_li",public_id:post.reader_id}};},
    async in() {
      if (name==="community_posts") return location.search.includes("older") ? {error:{code:"42703"}} : result();
      if (name==="community_post_likes") return {data:state()?[{post_id:post.id}]:[]};
      return {data:[]};
    },
    async insert(value) {
      if(name!=="community_post_likes" || value.post_id!==post.id || !user()) throw Error("Invalid mutation");
      window.likeWrites = (window.likeWrites || 0) + 1;
      await new Promise(resolve => setTimeout(resolve, 220));
      if (window.rejectLike) return {error:{code:"42501"}};
      sessionStorage.setItem("mock-like", "yes");
      return {};
    },
    delete() {
      window.likeWrites = (window.likeWrites || 0) + 1;
      return {eq(k,v) {
        if(k==="post_id" && v===post.id) return this;
        if(k!=="user_id" || v!==user()?.user.id) throw Error("Invalid removal");
        sessionStorage.removeItem("mock-like");
        return Promise.resolve({});
      }};
    }
  });
  return {from:table, rpc(name) {
    if (name==="get_reader_card") return Promise.resolve({data:[{username:post.username}]});
    return table("community_posts");
  }, auth:{onAuthStateChange(callback){callback("INITIAL_SESSION",user());}}};
}};
"""
with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path=os.getenv("CHROMIUM"))
    context = browser.new_context(viewport={"width":390,"height":850}, has_touch=True)
    context.route("https://cdn.jsdelivr.net/npm/@supabase/**",
                  lambda route: route.fulfill(content_type="application/javascript", body=sdk))
    page = context.new_page()
    page.goto(base + "community.html")
    heart = page.get_by_role("button", name="Beğeni: Deneme kitabı", exact=False)
    expect(heart).to_have_attribute("aria-pressed", "false")
    expect(heart).to_have_text("3beğeni")
    page.evaluate("const heart = document.querySelector('.post-like'); heart.click(); heart.click()")
    expect(heart).to_have_attribute("aria-pressed", "true")
    expect(heart).to_have_text("4beğeni")
    assert page.evaluate("window.likeWrites") == 1
    for query in ["?gonderi=00000000-0000-0000-0001-000000000001",
                  "?okur=00000000-0000-0000-0001-000000000002",
                  "?ara=Deneme", "?akis=takip", "?akis=kayit"]:
        page.goto(base + "community.html" + query)
        expect(heart).to_have_attribute("aria-pressed", "true")
        expect(heart).to_have_text("4beğeni")
    page.get_by_role("link", name="Beğendiklerim", exact=True).click()
    expect(page.get_by_role("heading", name="Beğendiklerim", exact=True)).to_be_visible()
    expect(page.get_by_role("link", name="Beğendiklerim", exact=True)).to_have_attribute("aria-current", "page")
    expect(page.get_by_text("Bu listeleri yalnızca sen görebilirsin.")).to_be_visible()
    expect(heart).to_have_attribute("aria-pressed", "true")
    page.reload()
    expect(heart).to_have_attribute("aria-pressed", "true")
    page.goto(base + "community.html?akis=begeni&guest=1")
    expect(page.get_by_text("Beğendiğin alıntıları görmek için giriş yap.")).to_be_visible()
    expect(page.get_by_role("heading", name="Deneme kitabı")).to_have_count(0)
    page.goto(base + "community.html?guest=1")
    guest = page.get_by_role("link", name="Beğenmek için giriş yap", exact=False)
    expect(guest).to_have_text("4beğeni")
    expect(guest).to_have_attribute("href", "account.html?profil=1")
    page.goto(base + "community.html?akis=begeni")
    heart.focus()
    heart.press("Enter")
    expect(page.get_by_text("Henüz bir alıntı beğenmedin.", exact=False)).to_be_visible()
    expect(heart).to_have_count(0)
    expect(page.get_by_role("link", name="Topluluğu keşfet", exact=False)).to_be_focused()
    page.get_by_role("link", name="Topluluğu keşfet", exact=False).click()
    expect(heart).to_have_attribute("aria-pressed", "false")
    expect(heart).to_have_text("3beğeni")
    page.evaluate("window.rejectLike = true")
    heart.click()
    expect(page.get_by_text("Beğeni güncellenemedi. Tekrar dene.")).to_be_visible()
    expect(heart).to_have_attribute("aria-pressed", "false")
    expect(heart).to_have_text("3beğeni")
    page.goto(base + "community.html?akis=begeni&offline-likes=1")
    expect(page.get_by_text("Beğendiklerin yüklenemedi.", exact=False)).to_be_visible()
    expect(page.get_by_role("link", name="Topluluğu keşfet", exact=False)).to_be_hidden()
    page.goto(base + "community.html?older=1")
    expect(page.get_by_role("heading", name="Deneme kitabı")).to_be_visible()
    expect(heart).to_have_count(0)
    print("PASS: real shared number on all views, guest prompt, like/unlike, duplicate tap, failure and old schema")
