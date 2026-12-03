"""Community conversation UI and reply counts, without writing to a real project."""
import os
import sys
from playwright.sync_api import expect, sync_playwright

base = (sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8192/").rstrip("/") + "/"
sdk = r"""
const post = {id:"00000000-0000-0000-0001-000000000001",owner_id:"author",username:"beta_author",
  reader_id:"00000000-0000-0000-0001-000000000002", book:"Deneme kitabı",author:"Yazar",
  quote:"Deneme alıntısı.",note:"Not.",created_at:"2026-12-02T13:00:00Z"};
const fixture = {owner_id:"author",username:"beta_author",body:"İlk yanıt.", created_at:post.created_at, reader_id:post.reader_id, id:"r1"};
const comments = [fixture];
const guest = location.search.includes("guest");
window.supabase = {createClient() {
  const table = name => ({
    select(_fields, options){this.wantCount=options?.count === "exact"; return this;},
    eq(key,value){this.filter=[key,value]; return this;}, order(){return this;},
    async range(){
      if(name==="community_replies") {
        window.replyLoads = (window.replyLoads || 0) + 1;
        if (window.failLoad) return {error:{code:"mock"}};
        return {data:comments.slice(),count:this.wantCount ? comments.length : null};
      }
      return {data:name==="community_posts"?[post]:[]};
    },
    async maybeSingle(){return {data:{username:"test_li",public_id:"p1"}};},
    async in(){return {data:name==="community_posts"?[{id:post.id,like_count:2}]:[]};},
    async insert(value) {
      if(name!=="community_replies" || value.post_id!==post.id || guest || window.failSend) return {error:{}};
      comments.unshift({...fixture,...value,id:"r2"});
      return {};
    },
    delete(){
      return {eq(key,value){return {async select(){
        if(value!=="r2") return {error:{}};
        comments.shift();
        return {data:[{id:value}]};
      }};}};
    }
  });
  return {from:table, rpc(name,args) {
    if(name==="community_reply_counts" && args.post_ids[0]===post.id && !location.search.includes("older")) {
      return Promise.resolve({data:[{post_id:post.id,reply_count:String(comments.length)}]});
    }
    return Promise.resolve({error:{code:"PGRST202"}});
  },auth:{onAuthStateChange(callback){callback("INITIAL_SESSION",guest?null:{user:{id:"liker"}});}}};
}};
"""

with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path=os.getenv("CHROMIUM"))
    context = browser.new_context(viewport={"width":390,"height":850})
    context.route("https://cdn.jsdelivr.net/npm/@supabase/**",
                  lambda route: route.fulfill(content_type="application/javascript",body=sdk))
    page = context.new_page()
    page.goto(base + "community.html")
    conversation = page.locator(".replies")
    button = page.locator(".post-reply-toggle")
    expect(button).to_have_accessible_name("1 yanıt: Deneme kitabı")
    expect(button).to_have_attribute("aria-expanded", "false")
    expect(conversation).to_be_hidden()
    assert not page.evaluate("window.replyLoads")
    expect(page.locator(".post-actions .post-like + .post-reply-toggle")).to_have_count(1)
    button.click()
    expect(button).to_have_attribute("aria-expanded", "true")
    expect(conversation.get_by_text("İlk yanıt.")).to_be_visible()
    response = conversation.get_by_role("textbox", name="Yanıtın")
    response.fill("Yeni yanıt.")
    page.evaluate("window.failSend=true")
    conversation.get_by_role("button", name="Yanıtla", exact=True).click()
    expect(conversation.get_by_text("Yanıt yayımlanamadı.",exact=False)).to_be_visible()
    expect(response).to_have_value("Yeni yanıt.")
    expect(button).to_have_accessible_name("1 yanıt: Deneme kitabı")
    page.evaluate("window.failSend=false")
    conversation.get_by_role("button", name="Yanıtla", exact=True).click()
    expect(button).to_have_accessible_name("2 yanıt: Deneme kitabı")
    expect(conversation.get_by_text("Yeni yanıt.", exact=True)).to_be_visible()
    page.once("dialog", lambda dialog: dialog.accept())
    conversation.get_by_role("button", name="Yanıtı kaldır").click()
    expect(button).to_have_accessible_name("1 yanıt: Deneme kitabı")
    expect(conversation.get_by_text("Yeni yanıt.",exact=True)).to_have_count(0)
    button.click()
    expect(conversation).to_be_hidden()
    page.goto(base + "community.html?gonderi=00000000-0000-0000-0001-000000000001&guest=1")
    expect(button).to_have_attribute("aria-expanded", "true")
    expect(conversation.get_by_role("link", name="Yanıtlamak için giriş yap")).to_be_visible()
    expect(response).to_be_hidden()
    expect(conversation.get_by_text("İlk yanıt.")).to_be_visible()
    page.goto(base + "community.html?older=1")
    expect(button).to_have_accessible_name("Yanıtlar: Deneme kitabı")
    button.click()
    expect(button).to_have_accessible_name("1 yanıt: Deneme kitabı")
    print("PASS: reply chip, lazy load, add/remove, guest permalink, and safe old schema")
