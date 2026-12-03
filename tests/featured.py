"""Verify the opt-in weekly edition and its interaction with community search."""
import os
import sys
from urllib.parse import parse_qs, urlsplit
from playwright.sync_api import expect, sync_playwright

base = (sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8194/").rstrip("/") + "/"
sdk = r"""
const day = 24*60*60*1000;
function post(id, book, age, likes) {
  return {id:"00000000-0000-0000-0001-"+id.padStart(12,"0"),book,author:"Deneme Yazar",
    username:"beta_author",quote:"Alıntı",note:"Test notu",like_count:likes,
    created_at:new Date(Date.now()-age*day).toISOString()};
}
const entries = [
  post("1","Sanat: yeni",1,4), post("2","Sanat: eski",5,4),
  post("3","Roman: en beğenilen",3,8), post("4","Roman: geçen hafta",8,44),
  post("5","Yalnız yeni, henüz beğeni yok",0,0)
];
window.supabase = {createClient() {
  const table = name => ({
    order(key,options){(this.orders??=[]).push([key,options.ascending]);return this;},
    select(){return this;},
    gte(key,value){this.since=[key,value];return this;},
    gt(key,value){this.minimum=[key,value];return this;},
    or(filter){this.word=filter.split("*")[1];return this;},
    eq(){return this;},
    async in(_field, ids){return {data:entries.filter(row=>ids.includes(row.id))};},
    async range(from,to){
      if(name!=="community_posts") return {data:[]};
      if(this.since) {
        const age = Date.now()-Date.parse(this.since[1]);
        if(this.since[0]!=="created_at" || Math.abs(age-7*day)>5*60*1000 ||
           this.minimum?.join(":")!=="like_count:0" ||
           this.orders.map(x=>x.join(":")).join(",")!=="like_count:false,created_at:false,id:false") {
          throw Error("Incorrect featured query");
        }
        if(location.search.includes("failed")) return {error:{code:"42703"}};
      } else if(this.minimum || this.orders.some(x=>x[0]==="like_count")) {
        throw Error("Unexpected sort on default feed");
      }
      const filtered=entries.filter(row=>(!this.since || row[this.since[0]]>=this.since[1]) &&
        (!this.minimum || row[this.minimum[0]]>this.minimum[1]) &&
        (!this.word || row.book.toLowerCase().includes(this.word.toLowerCase())));
      filtered.sort((a,b)=>{
        for(const [key,asc] of this.orders) {
          const result = a[key]>b[key]?1:a[key]<b[key]?-1:0;
          if(result) return asc ? result : -result;
        }
        return 0;
      });
      return {data:filtered.slice(from,to+1)};
    }
  });
  return {from:table,rpc:()=>Promise.resolve({data:[]}),
    auth:{onAuthStateChange(callback){callback("INITIAL_SESSION",null);}}};
}};
"""
with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path=os.getenv("CHROMIUM"))
    context = browser.new_context(viewport={"width":390,"height":850},has_touch=True)
    context.route("https://cdn.jsdelivr.net/npm/@supabase/**",
                  lambda route: route.fulfill(content_type="application/javascript",body=sdk))
    page = context.new_page()
    page.goto(base + "community.html")
    tab = page.get_by_role("link",name="Haftanın öne çıkanları",exact=True)
    default = page.get_by_role("link",name="En yeni",exact=True)
    titles = page.locator("#community-posts h2")
    expect(default).to_have_attribute("aria-current","page")
    expect(titles).to_have_text(["Yalnız yeni, henüz beğeni yok","Sanat: yeni","Roman: en beğenilen","Sanat: eski","Roman: geçen hafta"])
    tab.click()
    expect(tab).to_have_attribute("aria-current","page")
    expect(titles).to_have_text(["Roman: en beğenilen","Sanat: yeni","Sanat: eski"])
    for width in (320,390,768,1440):
        page.set_viewport_size({"width":width,"height":850})
        assert page.evaluate("document.documentElement.scrollWidth === innerWidth")
    page.get_by_label("Kitap veya yazar ara").fill("Sanat")
    page.get_by_role("button",name="Ara",exact=True).click()
    expect(titles).to_have_text(["Sanat: yeni","Sanat: eski"])
    assert parse_qs(urlsplit(page.url).query) == {"sirala":["hafta"],"ara":["Sanat"]}
    default.click()
    expect(default).to_have_attribute("aria-current","page")
    assert parse_qs(urlsplit(page.url).query) == {"ara":["Sanat"]}
    tab.click()
    page.get_by_role("link",name="Temizle",exact=True).click()
    expect(titles).to_have_text(["Roman: en beğenilen","Sanat: yeni","Sanat: eski"])
    page.get_by_label("Kitap veya yazar ara").fill("Bilinmeyen")
    page.get_by_role("button",name="Ara",exact=True).click()
    expect(page.get_by_text("Bu aramaya uyan öne çıkan alıntı yok.")).to_be_visible()
    expect(page.get_by_role("link",name="En yeni alıntılara dön",exact=False)).to_be_visible()
    page.goto(base + "community.html?sirala=hafta&failed=1")
    page.get_by_role("link",name="En yeni alıntılara dön",exact=False).click()
    expect(titles).to_have_count(5)
    page.goto(base + "community.html?akis=kayit")
    expect(tab).to_be_hidden()
    print("PASS: weekly filter and tie-breaks, mobile widths, search, empty and fallback states")
