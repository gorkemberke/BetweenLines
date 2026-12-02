import {projectUrl, publishableKey} from "./account-config.js";

const status = document.querySelector("#community-status");
const posts = document.querySelector("#community-posts");
const access = document.querySelector("#publish-access");
const accessMessage = document.querySelector("#publish-message");
const panel = document.querySelector("#publish-panel");
const form = document.querySelector("#publish-form");
const submit = form.querySelector("button");
const more = document.querySelector("#more-posts");
const columns = "id,username,book,author,page,quote,note,created_at";
const pageSize = 20;
let client;
let userId;
let username;
let position = 0;
let revision = 0;

function node(tag, text) {
  const element = document.createElement(tag);
  element.textContent = text;
  return element;
}

const postDate = new Intl.DateTimeFormat("tr", {dateStyle:"medium", timeStyle:"short"});

function cardFor(post) {
  const card = node("article", "");
  const avatar = node("span", post.username.slice(0, 2).toUpperCase());
  avatar.className = "avatar";
  avatar.setAttribute("aria-hidden", "true");
  const content = node("div", "");
  const byline = node("div", "");
  byline.className = "byline";
  byline.append(node("strong", "@" + post.username));
  const date = new Date(post.created_at);
  if (Number.isFinite(date.getTime())) {
    const time = node("time", postDate.format(date));
    time.dateTime = date.toISOString();
    byline.append(time);
  }
  const book = node("div", "");
  book.className = "book-info";
  book.append(node("h2", post.book), node("small", post.author + (post.page ? " · Sayfa " + post.page : "")));
  content.append(byline, book, node("blockquote", post.quote), node("p", post.note));
  card.append(avatar, content);
  if (userId && post.owner_id === userId) {
    const actions = node("p", "");
    actions.className = "post-actions";
    const remove = node("button", "Topluluktan kaldır");
    remove.type = "button";
    remove.onclick = async () => {
      if (!window.confirm("Bu alıntı herkese açık akıştan kaldırılsın mı?")) return;
      remove.disabled = true;
      try {
        const {data, error} = await client.from("community_posts").delete().eq("id", post.id).select("id");
        if (error || !data?.length) throw error ?? new Error("Post not removed");
        await loadPosts(true);
        status.textContent = "Alıntı topluluk akışından kaldırıldı.";
      } catch {
        status.textContent = "Alıntı kaldırılamadı. Tekrar dene.";
        remove.disabled = false;
      }
    };
    actions.append(remove);
    content.append(actions);
  }
  return card;
}

async function loadPosts(reset = false) {
  const request = ++revision;
  const start = reset ? 0 : position;
  more.disabled = true;
  try {
    const {data, error} = await client.from("community_posts")
      .select(userId ? columns + ",owner_id" : columns)
      .order("created_at", {ascending:false}).order("id", {ascending:false})
      .range(start, start + pageSize - 1);
    if (request !== revision) return;
    if (error) throw error;
    if (reset) posts.replaceChildren();
    for (const post of data) posts.append(cardFor(post));
    position = start + data.length;
    more.hidden = data.length < pageSize;
    status.textContent = position ? "" : "Henüz toplulukta yayımlanmış alıntı yok.";
  } catch {
    if (request === revision) status.textContent = "Topluluk akışı yüklenemedi. Sayfayı yenileyip tekrar dene.";
  } finally {
    if (request === revision) more.disabled = false;
  }
}

async function sessionChanged(session) {
  const id = session?.user?.id ?? null;
  if (id === userId) return;
  userId = id;
  username = null;
  panel.hidden = true;
  access.hidden = true;
  form.reset();
  void loadPosts(true);
  if (!id) {
    access.hidden = false;
    accessMessage.textContent = "Alıntı yayımlamak için giriş yap.";
    return;
  }
  try {
    const {data, error} = await client.from("profiles").select("username").eq("id", id).maybeSingle();
    if (userId !== id) return;
    if (error) throw error;
    username = data?.username ?? null;
    panel.hidden = !username;
    access.hidden = Boolean(username);
    accessMessage.textContent = "Alıntı yayımlamak için önce kullanıcı adını kaydet.";
  } catch {
    if (userId !== id) return;
    access.hidden = false;
    accessMessage.textContent = "Profil yüklenemedi. Hesap ayarlarını kontrol et.";
  }
}

form.onsubmit = async event => {
  event.preventDefault();
  if (!userId || !username || submit.disabled) return;
  const fields = new FormData(form);
  const entry = {};
  for (const name of ["book", "author", "quote", "note"]) {
    entry[name] = fields.get(name).trim();
    if (!entry[name]) {
      status.textContent = "Kitap adı, yazar, alıntı ve not alanlarını doldur.";
      form.elements[name].focus();
      return;
    }
  }
  const page = fields.get("page");
  if (page && !/^[1-9][0-9]{0,8}$/.test(page)) return;
  submit.disabled = true;
  try {
    const {error} = await client.from("community_posts").insert({
      ...entry, page:page ? Number(page) : null, owner_id:userId, username
    });
    if (error) throw error;
    form.reset();
    panel.open = false;
    await loadPosts(true);
    if (!status.textContent) status.textContent = "Alıntı topluluk akışında yayımlandı.";
  } catch {
    status.textContent = "Alıntı yayımlanamadı. Tekrar dene.";
  } finally {
    submit.disabled = false;
  }
};

more.onclick = () => loadPosts();
window.addEventListener("DOMContentLoaded", () => {
  try {
    client = window.supabase.createClient(projectUrl, publishableKey);
    client.auth.onAuthStateChange((_event, session) => setTimeout(() => sessionChanged(session), 0));
  } catch {
    status.textContent = "Topluluk akışı şu anda kullanılamıyor.";
  }
});
