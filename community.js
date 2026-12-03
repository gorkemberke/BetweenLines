import {projectUrl, publishableKey} from "./account-config.js";

const status = document.querySelector("#community-status");
const posts = document.querySelector("#community-posts");
const access = document.querySelector("#publish-access");
const accessMessage = document.querySelector("#publish-message");
const panel = document.querySelector("#publish-panel");
const form = document.querySelector("#publish-form");
const submit = form.querySelector("button");
const more = document.querySelector("#more-posts");
const columns = "id,username,book,author,page,quote,note,created_at,reader_id,edited_at";
const route = new URLSearchParams(location.search);
const readerId = route.get("okur");
const profileView = readerId !== null;
const postId = route.get("gonderi");
const singlePost = !profileView && postId !== null;
const feedRoute = !profileView && !singlePost;
const followingView = feedRoute && route.get("akis") === "takip";
const savedView = feedRoute && route.get("akis") === "kayit";
const likedView = feedRoute && route.get("akis") === "begeni";
const privateCollection = savedView || likedView;
const likedEmpty = document.querySelector("#liked-empty");
const likedEmptyText = "Henüz bir alıntı beğenmedin. Bir gönderiye kalp bıraktığında burada görünecek.";
const notificationView = feedRoute && route.get("akis") === "bildirim";
const blocksView = feedRoute && route.get("akis") === "engellenen";
const transferRoute = feedRoute && !route.has("akis") && route.get("taslak") === "1";
const searchScope = feedRoute && !route.has("akis") && !transferRoute;
const featuredView = searchScope && route.get("sirala") === "hafta";
const featuredCutoff = featuredView ? new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString() : null;
const featuredEmpty = document.querySelector("#featured-empty-link");
const searchForm = document.querySelector("#community-search");
const searchInput = document.querySelector("#community-query");
const searchText = searchScope ? (route.get("ara") ?? "").slice(0, 100).trim() : "";
const searchWords = query => (query.normalize("NFC").match(/[\p{L}\p{M}\p{N}]+/gu) ?? [])
  .filter(word => /[\p{L}\p{N}]/u.test(word));
const searchPattern = searchWords(searchText).join("*");
const searching = searchPattern.length > 0;
searchForm.hidden = !searchScope;
searchInput.value = searchText;
function editionUrl(featured, keepSearch) {
  const url = new URL("community.html", location.href);
  if (featured) url.searchParams.set("sirala", "hafta");
  if (keepSearch && searchText) url.searchParams.set("ara", searchText);
  return url.href;
}
const clearSearch = document.querySelector("#clear-community-search");
clearSearch.hidden = !searchText;
clearSearch.href = editionUrl(featuredView, false);
const latestLink = document.querySelector("#edition-latest");
const featuredLink = document.querySelector("#edition-featured");
document.querySelector("#feed-editions").hidden = !searchScope;
document.querySelector("#edition-hint").hidden = !featuredView;
document.querySelector("#search-edition").disabled = !featuredView;
latestLink.href = editionUrl(false, true);
featuredLink.href = editionUrl(true, true);
featuredEmpty.href = latestLink.href;
(featuredView ? featuredLink : latestLink).setAttribute("aria-current", "page");
searchInput.addEventListener("input", () => searchInput.setCustomValidity(""));
searchForm.addEventListener("submit", event => {
  if (searchWords(searchInput.value).length) return;
  event.preventDefault();
  searchInput.setCustomValidity("Bir kitap adı veya yazar gir.");
  searchInput.reportValidity();
});
const transferKey = "betweenlines-community-transfer-v1";
const transferFields = {book:120, author:100, page:9, quote:600, note:800};
const transferNotice = document.querySelector("#transfer-notice");
const cancelTransfer = document.querySelector("#cancel-transfer");
let transferDraft = null;
if (transferRoute) {
  try {
    const value = JSON.parse(sessionStorage.getItem(transferKey));
    if (value && ["book", "author", "quote", "note"].every(name =>
      typeof value[name] === "string" && value[name].trim())) transferDraft = value;
  } catch {}
}

function applyTransfer() {
  if (!transferDraft || panel.hidden) return;
  for (const [name, limit] of Object.entries(transferFields)) {
    const value = transferDraft[name];
    form.elements[name].value = typeof value === "string" ? value.slice(0, limit) : "";
  }
  transferNotice.hidden = false;
  cancelTransfer.hidden = false;
  panel.open = true;
}

function clearTransfer() {
  if (!transferDraft) return;
  transferDraft = null;
  try { sessionStorage.removeItem(transferKey); } catch {}
  transferNotice.hidden = true;
  cancelTransfer.hidden = true;
  const url = new URL(location.href);
  url.searchParams.delete("taslak");
  history.replaceState(history.state, "", url);
}

cancelTransfer.onclick = () => {
  if (submit.disabled) return;
  clearTransfer();
  form.reset();
  panel.open = false;
  panel.querySelector("summary").focus();
};
const blockButton = document.querySelector("#block-reader");
const markRead = document.querySelector("#mark-read");
const reportDialog = document.querySelector("#report-dialog");
const reportForm = document.querySelector("#report-form");
const reportStatus = document.querySelector("#report-status");
const reportSubmit = reportForm.querySelector("button[type=submit]");
let reportTarget;
const followButton = document.querySelector("#follow-reader");
const followStatus = document.querySelector("#follow-status");
const validReader = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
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

const actionPaths = {
  heart:"M20.8 4.8a5.4 5.4 0 0 0-7.6 0L12 6l-1.2-1.2a5.4 5.4 0 0 0-7.6 7.6l1.2 1.2L12 21l7.6-7.4 1.2-1.2a5.4 5.4 0 0 0 0-7.6Z",
  reply:"M4 5h16v12H9l-5 4zM8 9h8m-8 4h5",
  share:"M12 15V3m-4 4 4-4 4 4M5 13v7h14v-7",
  bookmark:"M7 4h10v16l-5-4-5 4z",
  more:"M5 12h.01m6.99 0h.01M19 12h.01",
  edit:"m5 16 11-11 3 3L8 19H5zm9-9 3 3",
  remove:"M5 7h14m-9 0V4h4v3M7 7l1 13h8l1-13m-7 4v5m4-5v5",
  report:"M6 21V4m0 1c4-4 8 4 12 0v10c-4 4-8-4-12 0",
};

function actionIcon(kind) {
  const icon = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  icon.setAttribute("viewBox", "0 0 24 24");
  icon.setAttribute("aria-hidden", "true");
  icon.setAttribute("focusable", "false");
  const path = document.createElementNS(icon.namespaceURI, "path");
  path.setAttribute("d", actionPaths[kind]);
  icon.append(path);
  return icon;
}

function actionCaption(text) {
  const label = node("span", text);
  label.className = "action-caption";
  return label;
}

let openActions = null;

function appendPostOptions(container, bar, post, entries) {
  if (!entries.length) return;
  const trigger = node("button", "");
  trigger.type = "button";
  trigger.className = "post-action-more";
  trigger.setAttribute("aria-label", "Diğer işlemler: " + post.book);
  trigger.title = "Diğer işlemler";
  trigger.append(actionIcon("more"));
  const panel = node("div", "");
  panel.className = "post-action-panel";
  panel.id = "post-options-" + post.id;
  panel.hidden = true;
  trigger.setAttribute("aria-controls", panel.id);
  trigger.setAttribute("aria-expanded", "false");

  const current = {container, close(focus = false) {
    panel.hidden = true;
    trigger.setAttribute("aria-expanded", "false");
    if (openActions === current) openActions = null;
    if (focus && trigger.isConnected) trigger.focus();
  }};
  trigger.onclick = () => {
    if (!panel.hidden) return current.close();
    openActions?.close();
    openActions = current;
    trigger.setAttribute("aria-expanded", "true");
    panel.hidden = false;
  };

  for (const [button, kind] of entries) {
    button.prepend(actionIcon(kind));
    if (kind === "remove" || kind === "report") button.classList.add("post-secondary-warning");
    const run = button.onclick;
    button.onclick = event => {
      current.close(true);
      return run?.call(button, event);
    };
    panel.append(button);
  }
  bar.append(trigger);
  container.append(panel);
}

document.addEventListener("click", event => {
  if (openActions && !openActions.container.contains(event.target)) openActions.close();
});
document.addEventListener("keydown", event => {
  if (event.key === "Escape" && openActions) {
    openActions.close(openActions.container.contains(document.activeElement));
  }
});

function reportButton(kind, id) {
  const button = node("button", "Bildir");
  button.type = "button";
  button.setAttribute("aria-label", kind === "post" ? "Alıntıyı bildir" : "Yanıtı bildir");
  button.onclick = () => {
    reportTarget = {kind, id};
    reportForm.reset();
    reportStatus.textContent = "";
    reportDialog.showModal();
  };
  return button;
}

reportForm.onsubmit = async event => {
  event.preventDefault();
  if (!userId || !reportTarget || reportSubmit.disabled) return;
  const target = reportTarget;
  const reporter = userId;
  reportSubmit.disabled = true;
  try {
    const {error} = await client.from("community_reports").insert({
      reporter_id:reporter,
      [target.kind === "post" ? "post_id" : "reply_id"]:target.id,
      reason:reportForm.elements.reason.value
    });
    if (reportTarget !== target || userId !== reporter || !reportDialog.open) return;
    if (error?.code === "23505") {
      reportStatus.textContent = "Bu içeriği daha önce bildirdin.";
      return;
    }
    if (error) throw error;
    reportDialog.close();
    status.textContent = "Bildirimin inceleme için alındı.";
  } catch {
    if (reportTarget === target && userId === reporter) {
      reportStatus.textContent = "Bildirim gönderilemedi. Tekrar dene.";
    }
  } finally {
    reportSubmit.disabled = false;
  }
};

document.querySelector("#cancel-report").onclick = () => reportDialog.close();

const postDate = new Intl.DateTimeFormat("tr", {dateStyle:"medium", timeStyle:"short"});

const sharePostDialog = document.querySelector("#share-post-dialog");
const sharePostUrl = document.querySelector("#share-post-url");
const sharePostStatus = document.querySelector("#share-post-status");
const downloadCommunityQuote = document.querySelector("#download-community-quote");
let imagePost = null;
window.addEventListener("DOMContentLoaded", () => {
  if (!window.BetweenLinesImage) return;
  downloadCommunityQuote.hidden = false;
  window.BetweenLinesImage.bind(downloadCommunityQuote, sharePostStatus, () => imagePost);
});

function communityPostUrl(id) {
  const url = new URL("community.html", location.href);
  url.searchParams.set("gonderi", id);
  return url.href;
}

function sharePostButton(post) {
  const button = node("button", "");
  button.type = "button";
  button.className = "post-share";
  button.title = "Paylaş";
  button.append(actionIcon("share"), actionCaption("Paylaş"));
  button.setAttribute("aria-label", "Topluluk alıntısını paylaş: " + post.book);
  button.onclick = () => {
    imagePost = post;
    sharePostUrl.value = communityPostUrl(post.id);
    sharePostStatus.textContent = "";
    sharePostDialog.showModal();
    sharePostUrl.focus();
    sharePostUrl.select();
  };
  return button;
}

document.querySelector("#copy-post-url").onclick = async () => {
  try {
    await navigator.clipboard.writeText(sharePostUrl.value);
    sharePostStatus.textContent = "Bağlantı kopyalandı.";
  } catch {
    sharePostUrl.focus();
    sharePostUrl.select();
    sharePostStatus.textContent = "Bağlantı seçildi. Kopyalayabilirsin.";
  }
};

function bylineFor(post, linkToPost = false) {
  const byline = node("div", "");
  byline.className = "byline";
  const name = node(post.reader_id ? "a" : "strong", "@" + post.username);
  if (post.reader_id) name.href = "community.html?okur=" + encodeURIComponent(post.reader_id);
  byline.append(name);
  const date = new Date(post.created_at);
  if (Number.isFinite(date.getTime())) {
    const time = node("time", postDate.format(date));
    time.dateTime = date.toISOString();
    if (linkToPost) {
      const link = node("a", "");
      link.className = "post-link";
      link.href = communityPostUrl(post.id);
      link.setAttribute("aria-label", "Alıntıyı aç: " + post.book);
      link.append(time);
      byline.append(link);
    } else byline.append(time);
  }
  return byline;
}

const replyNumber = new Intl.NumberFormat("tr-TR");
const countOrNull = value => value != null && Number.isSafeInteger(Number(value)) && Number(value) >= 0
  ? Number(value) : null;

async function readReplyCounts(entries) {
  if (!entries.length) return new Map();
  try {
    const {data, error} = await client.rpc("community_reply_counts", {post_ids:entries.map(post => post.id)});
    return !error && Array.isArray(data)
      ? new Map(data.map(row => [row.post_id, countOrNull(row.reply_count)]))
      : new Map();
  } catch {
    return new Map();
  }
}

function repliesFor(post, initialCount) {
  const postId = post.id;
  const details = node("section", "");
  details.className = "replies";
  details.id = "conversation-" + postId;
  details.hidden = true;
  const toggle = node("button", "");
  toggle.id = "replies-toggle-" + postId;
  toggle.type = "button";
  toggle.className = "post-reply-toggle";
  toggle.setAttribute("aria-controls", details.id);
  toggle.setAttribute("aria-expanded", "false");
  details.setAttribute("aria-labelledby", toggle.id);
  const number = node("span", "");
  number.className = "action-number";
  const labelText = actionCaption("Yanıtlar");
  toggle.append(actionIcon("reply"), number, labelText);

  function paintCount(value) {
    number.textContent = value === null ? "" : replyNumber.format(value);
    number.hidden = value === null;
    labelText.textContent = value === null ? "Yanıtlar" : "yanıt";
    const description = value === null ? "Yanıtlar" : number.textContent + " yanıt";
    toggle.setAttribute("aria-label", description + ": " + post.book);
    toggle.title = description;
  }
  paintCount(countOrNull(initialCount));
  const message = node("p", "");
  message.setAttribute("role", "status");
  const list = node("div", "");
  const older = node("button", "Daha eski yanıtlar");
  older.type = "button";
  older.hidden = true;
  const replyForm = node("form", "");
  const label = node("label", "Yanıtın");
  const input = node("textarea", "");
  input.required = true;
  input.maxLength = 400;
  input.placeholder = "Bu alıntı sana ne düşündürdü?";
  label.append(input);
  const send = node("button", "Yanıtla");
  send.type = "submit";
  replyForm.append(label, send);
  const signIn = node("a", "Yanıtlamak için giriş yap");
  signIn.href = "account.html?profil=1";
  replyForm.hidden = !username;
  signIn.hidden = Boolean(username);
  signIn.textContent = userId ? "Yanıtlamak için kullanıcı adı seç" : "Yanıtlamak için giriş yap";
  details.append(replyForm, signIn, message, list, older);
  let loaded = false;
  let loading = false;
  let position = 0;
  let requestId = 0;

  function replyCard(reply) {
    const item = node("div", "");
    item.className = "reply";
    item.append(bylineFor(reply), node("p", reply.body));
    if (userId && reply.owner_id === userId) {
      const remove = node("button", "Yanıtı kaldır");
      remove.type = "button";
      remove.onclick = async () => {
        if (!window.confirm("Yanıtın ortak akıştan kaldırılsın mı?")) return;
        remove.disabled = true;
        try {
          const {data, error} = await client.from("community_replies").delete().eq("id", reply.id).select("id");
          if (error || !data?.length) throw error ?? new Error("Reply not removed");
          await load(true, "Yanıtın kaldırıldı.");
        } catch {
          message.textContent = "Yanıt kaldırılamadı. Tekrar dene.";
          remove.disabled = false;
        }
      };
      item.append(remove);
    } else if (userId) {
      item.append(reportButton("reply", reply.id));
    }
    return item;
  }

  async function load(reset, success) {
    if (loading && !reset) return;
    const request = ++requestId;
    loading = true;
    older.disabled = true;
    const start = reset ? 0 : position;
    message.textContent = "Yanıtlar yükleniyor.";
    try {
      const columns = "id,username,body,created_at,reader_id" + (userId ? ",owner_id" : "");
      const {data, error, count} = await client.from("community_replies").select(columns, reset ? {count:"exact"} : undefined).eq("post_id", postId)
        .order("created_at", {ascending:false}).order("id", {ascending:false})
        .range(start, start + pageSize - 1);
      if (request !== requestId) return;
      if (error) throw error;
      if (reset) {
        list.replaceChildren();
        if (countOrNull(count) !== null) paintCount(countOrNull(count));
      }
      for (const reply of data) list.append(replyCard(reply));
      position = start + data.length;
      older.hidden = data.length < pageSize;
      loaded = true;
      message.textContent = success ?? (position ? "" : "Henüz yanıt yok.");
    } catch {
      if (request === requestId) {
        message.textContent = success
          ? success + " Yanıt listesi yüklenemedi."
          : "Yanıtlar yüklenemedi. Kapatıp tekrar açmayı dene.";
      }
    } finally {
      if (request === requestId) {
        loading = false;
        older.disabled = false;
      }
    }
  }

  older.onclick = () => load(false);
  function open(expanded) {
    details.hidden = !expanded;
    toggle.setAttribute("aria-expanded", String(expanded));
    if (expanded && !loaded && !loading) void load(true);
  }
  toggle.onclick = () => open(details.hidden);

  replyForm.onsubmit = async event => {
    event.preventDefault();
    if (!userId || !username || send.disabled) return;
    const body = input.value.trim();
    if (!body) {
      message.textContent = "Bir yanıt yaz.";
      input.focus();
      return;
    }
    send.disabled = true;
    try {
      const {error} = await client.from("community_replies").insert({
        post_id:postId, owner_id:userId, username, body
      });
      if (error) throw error;
      replyForm.reset();
      await load(true, "Yanıtın yayımlandı.");
    } catch {
      message.textContent = "Yanıt yayımlanamadı. Tekrar dene.";
    } finally {
      send.disabled = false;
    }
  };
  if (singlePost) open(true);
  return {toggle, details};
}

function bookmarkButton(post, initiallySaved) {
  const button = node("button", "");
  button.type = "button";
  button.className = "post-bookmark";
  const caption = actionCaption("");
  button.append(actionIcon("bookmark"), caption);
  let saved = initiallySaved;

  function update() {
    caption.textContent = saved ? "Kaydedildi" : "Kaydet";
    button.setAttribute("aria-label", caption.textContent);
    button.title = caption.textContent;
    button.setAttribute("aria-pressed", String(saved));
  }
  update();
  button.onclick = async () => {
    const id = userId;
    if (!id || button.disabled) return;
    button.disabled = true;
    try {
      const table = client.from("community_bookmarks");
      const {error} = saved
        ? await table.delete().eq("reader_id", id).eq("post_id", post.id)
        : await table.insert({reader_id:id, post_id:post.id});
      if (error && (saved || error.code !== "23505")) throw error;
      if (userId !== id) return;
      saved = !saved;
      update();
      if (savedView && !saved) {
        button.closest("article").remove();
        await loadPosts(true);
      } else {
        status.textContent = saved ? "Alıntı hesabına kaydedildi." : "Alıntı kaydedilenlerden çıkarıldı.";
      }
    } catch {
      if (userId === id) status.textContent = "Kaydetme durumu değiştirilemedi. Tekrar dene.";
    } finally {
      button.disabled = false;
    }
  };
  return button;
}

function foilLabel() {
  const label = node("p", "Okur baskısı");
  label.className = "foil-label";
  return label;
}

const editDialog = document.querySelector("#edit-post-dialog");
const editForm = document.querySelector("#edit-post-form");
const editStatus = document.querySelector("#edit-post-status");
const editSave = editForm.querySelector("button[type=submit]");
const editCancel = document.querySelector("#cancel-post-edit");
const editFields = ["book", "author", "page", "quote", "note"];
let editing = null;

function closePostEdit() {
  editing = null;
  editForm.reset();
  editStatus.textContent = "";
  editSave.disabled = false;
  editCancel.disabled = false;
  if (editDialog.open) editDialog.close();
}
editCancel.onclick = closePostEdit;
editDialog.addEventListener("cancel", event => {
  event.preventDefault();
  if (!editSave.disabled) closePostEdit();
});

function editPostButton(post) {
  const button = node("button", "Düzenle");
  button.type = "button";
  button.setAttribute("aria-label", "Gönderiyi düzenle: " + post.book);
  button.onclick = () => {
    if (!userId || userId !== post.owner_id || editDialog.open) return;
    editing = {id:post.id, owner:userId, editedAt:post.edited_at ?? null};
    for (const key of editFields) editForm.elements[key].value = post[key] ?? "";
    editStatus.textContent = "";
    editDialog.showModal();
    editForm.elements.book.focus();
  };
  return button;
}

editForm.onsubmit = async event => {
  event.preventDefault();
  const current = editing;
  if (!current || editSave.disabled || userId !== current.owner) return;
  const values = Object.fromEntries(editFields.map(field => [field, editForm.elements[field].value.trim()]));
  for (const key of editFields) {
    if (key !== "page" && !values[key]) {
      editStatus.textContent = "Kitap adı, yazar, alıntı ve not alanlarını doldur.";
      editForm.elements[key].focus();
      return;
    }
  }
  if (values.page && !/^[1-9][0-9]{0,8}$/.test(values.page)) {
    editStatus.textContent = "Geçerli bir sayfa numarası gir.";
    editForm.elements.page.focus();
    return;
  }
  values.page = values.page ? Number(values.page) : null;
  editSave.disabled = true;
  editCancel.disabled = true;
  editStatus.textContent = "Kaydediliyor.";
  try {
    let query = client.from("community_posts").update(values)
      .eq("id", current.id).eq("owner_id", current.owner);
    query = current.editedAt ? query.eq("edited_at", current.editedAt) : query.is("edited_at", null);
    const {data, error} = await query.select("id").maybeSingle();
    if (editing !== current || userId !== current.owner) return;
    if (error) throw error;
    if (!data) {
      editStatus.textContent = "Gönderi başka bir yerde değiştirilmiş veya silinmiş olabilir. Yazdıklarını kopyalayıp gönderiyi yeniden aç.";
      return;
    }
    closePostEdit();
    const refreshed = await loadPosts(true);
    if (userId !== current.owner) return;
    status.textContent = refreshed === false
      ? "Gönderi kaydedildi, ancak akış yenilenemedi. Sayfayı yenile."
      : (status.textContent && searching ? status.textContent + " " : "") + "Gönderi güncellendi.";
    status.tabIndex = -1;
    status.focus();
  } catch {
    if (editing === current) editStatus.textContent = "Değişiklikler kaydedilemedi. Tekrar dene.";
  } finally {
    if (editing === current) {
      editSave.disabled = false;
      editCancel.disabled = false;
    }
  }
};

const likeCountFormat = new Intl.NumberFormat("tr-TR");

async function readLikes(entries, viewer) {
  if (!entries.length) return new Map();
  const ids = entries.map(post => post.id);
  try {
    const [counts, mine] = await Promise.all([
      client.from("community_posts").select("id,like_count").in("id", ids),
      viewer ? client.from("community_post_likes").select("post_id").in("post_id", ids) : {data:[]}
    ]);
    if (counts.error || !Array.isArray(counts.data)) return new Map();
    const liked = !mine.error && Array.isArray(mine.data) ? new Set(mine.data.map(row => row.post_id)) : null;
    return new Map(counts.data.filter(row => Number.isSafeInteger(row.like_count) && row.like_count >= 0)
      .map(row => [row.id, {count:row.like_count, active:liked?.has(row.id) ?? null}]));
  } catch {
    // Posts still work while the database update is unavailable.
    return new Map();
  }
}

function likeControl(post, like) {
  const viewer = userId;
  const editable = Boolean(viewer) && like.active !== null;
  const control = node(editable ? "button" : viewer ? "span" : "a", "");
  control.className = "post-like";
  if (editable) control.type = "button";
  else if (!viewer) control.href = "account.html?profil=1";
  const number = node("span", "");
  number.className = "like-number action-number";
  control.append(actionIcon("heart"), number, actionCaption("beğeni"));
  let busy = false;
  function paint() {
    const display = like.count === null ? "—" : likeCountFormat.format(like.count);
    number.textContent = display;
    control.title = display + " beğeni";
    if (editable) control.setAttribute("aria-pressed", String(like.active));
    if (editable || !viewer) control.setAttribute("aria-label",
      (editable ? "Beğeni" : "Beğenmek için giriş yap") + ": " + post.book +
      (like.count === null ? "; sayaç yüklenemedi" : "; " + display + " beğeni"));
  }
  paint();
  if (!editable) return control;

  control.onclick = async () => {
    if (busy || viewer !== userId) return;
    busy = true;
    control.setAttribute("aria-disabled", "true");
    status.textContent = "";
    const next = !like.active;
    try {
      const rows = client.from("community_post_likes");
      const {error} = next
        ? await rows.insert({post_id:post.id})
        : await rows.delete().eq("post_id", post.id).eq("user_id", viewer);
      if (error && !(next && error.code === "23505")) throw error;
      // Use the shared count from the database, not a guess based on a stale total.
      const refreshed = await readLikes([post], viewer);
      if (userId !== viewer || !control.isConnected) return;
      const latest = refreshed.get(post.id);
      like.count = latest?.count ?? null;
      like.active = latest?.active ?? next;
      paint();
      if (likedView && !like.active) {
        const card = control.closest("article");
        const focusWasInside = card.contains(document.activeElement);
        const sibling = card.nextElementSibling ?? card.previousElementSibling;
        card.remove();
        position = Math.max(0, position - 1);
        if (more.disabled) {
          // A page request may have used the previous offset. Reset it rather than skipping a post.
          await loadPosts(true);
        } else {
          likedEmpty.hidden = Boolean(posts.childElementCount) || !more.hidden;
          status.textContent = likedEmpty.hidden ? "Beğeni kaldırıldı." : likedEmptyText;
        }
        if (focusWasInside && userId === viewer) {
          const fallback = !likedEmpty.hidden ? likedEmpty : document.querySelector("#collection-liked");
          (sibling?.isConnected && sibling.querySelector(".post-like:not(span)") || fallback).focus();
        }
        return;
      }
      if (!latest) status.textContent = "Beğeni güncellendi; toplam sayı şu anda yüklenemedi.";
    } catch {
      if (userId === viewer && control.isConnected) status.textContent = "Beğeni güncellenemedi. Tekrar dene.";
    } finally {
      busy = false;
      control.removeAttribute("aria-disabled");
    }
  };
  return control;
}

function cardFor(post, bookmarkState, like, replyCount) {
  const card = node("article", "");
  card.className = "foil-card";
  // Same finish for every reader; the tint is decorative and doesn't track popularity.
  const tint = parseInt(String(post.id).slice(-2), 16);
  card.dataset.tint = ["gold", "sage", "rose"][(Number.isFinite(tint) ? tint : 0) % 3];
  if (singlePost) card.classList.add("foil-featured");
  const avatar = node("span", post.username.slice(0, 2).toUpperCase());
  avatar.className = "avatar";
  avatar.setAttribute("aria-hidden", "true");
  const content = node("div", "");
  const byline = bylineFor(post, !singlePost);
  if (post.edited_at) {
    const date = new Date(post.edited_at);
    if (Number.isFinite(date.getTime())) {
      const edited = node("time", "Düzenlendi");
      edited.className = "edited-tag";
      edited.dateTime = date.toISOString();
      edited.title = "Son düzenleme: " + postDate.format(date);
      byline.append(edited);
    }
  }
  const book = node("div", "");
  book.className = "book-info";
  const bookTitle = node("h2", "");
  const findBook = node("a", post.book);
  findBook.className = "book-search";
  const bookUrl = new URL("community.html", location.href);
  bookUrl.searchParams.set("ara", post.book.slice(0, 100));
  findBook.href = bookUrl.href;
  bookTitle.append(findBook);
  const cover = node("span", [...post.book.trim()][0]?.toLocaleUpperCase("tr") ?? "B");
  cover.className = "book-stamp cover-plate";
  cover.setAttribute("aria-hidden", "true");
  const details = node("div", "");
  details.append(bookTitle, node("small", post.author + (post.page ? " · Sayfa " + post.page : "")));
  book.append(cover, details);
  const foil = node("div", "");
  foil.className = "foil-paper";
  const shine = node("span", "");
  shine.className = "foil-shine";
  shine.setAttribute("aria-hidden", "true");
  foil.append(foilLabel(), node("blockquote", post.quote), shine);
  foil.onclick = () => {
    if (matchMedia("(hover: none) and (prefers-reduced-motion: no-preference)").matches) {
      foil.classList.add("foil-tapped");
    }
  };
  shine.addEventListener("animationend", () => foil.classList.remove("foil-tapped"));
  content.append(byline, book, foil, node("p", post.note));
  card.append(avatar, content);
  const controls = node("div", "");
  controls.className = "post-controls";
  const actions = node("div", "");
  actions.className = "post-actions";
  actions.setAttribute("role", "group");
  actions.setAttribute("aria-label", "Gönderi etkileşimleri");
  controls.append(actions);
  const extra = [];
  if (like) actions.append(likeControl(post, like));
  const replies = repliesFor(post, replyCount);
  actions.append(replies.toggle, sharePostButton(post));
  if (userId && bookmarkState) actions.append(bookmarkButton(post, bookmarkState.has(post.id)));
  if (userId && post.owner_id === userId) {
    extra.push([editPostButton(post), "edit"]);
    const remove = node("button", "Topluluktan kaldır");
    remove.type = "button";
    remove.onclick = async () => {
      if (!window.confirm("Bu alıntı ve altındaki yanıtlar ortak akıştan kaldırılsın mı?")) return;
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
    extra.push([remove, "remove"]);
  } else if (userId) {
    extra.push([reportButton("post", post.id), "report"]);
  }
  appendPostOptions(controls, actions, post, extra);
  card.append(controls);
  card.append(replies.details);
  return card;
}

async function loadPosts(reset = false) {
  const request = ++revision;
  const start = reset ? 0 : position;
  more.disabled = true;
  if (searching) status.textContent = "Alıntılar aranıyor.";
  try {
    let data;
    if (likedView) {
      // The likes table can only return the signed-in reader's rows. The inner join
      // applies the existing post visibility rules before sorting and paginating.
      if (!userId) return false;
      const result = await client.from("community_post_likes")
        .select("post_id,community_posts!inner(" + columns + ",owner_id)")
        .eq("user_id", userId)
        .order("liked_at", {ascending:false}).order("post_id", {ascending:false})
        .range(start, start + pageSize - 1);
      if (result.error) throw result.error;
      data = result.data.map(row => row.community_posts);
    } else {
      const source = savedView ? client.rpc("saved_community_feed")
        : followingView ? client.rpc("following_feed")
        : client.from("community_posts");
      let query = source.select(userId ? columns + ",owner_id" : columns);
      if (profileView) query = query.eq("reader_id", readerId);
      if (singlePost) query = query.eq("id", postId);
      // Only letters, marks and digits from the query enter this raw filter.
      if (searching) query = query.or(`book.ilike.*${searchPattern}*,author.ilike.*${searchPattern}*`);
      if (featuredView) query = query.gte("created_at", featuredCutoff).gt("like_count", 0)
        .order("like_count", {ascending:false});
      const result = await query.order("created_at", {ascending:false}).order("id", {ascending:false})
        .range(start, start + pageSize - 1);
      if (result.error) throw result.error;
      data = result.data;
    }
    if (request !== revision) return;
    const likesRequest = readLikes(data, userId);
    const countsRequest = readReplyCounts(data);
    let bookmarkState = savedView ? new Set(data.map(post => post.id)) : null;
    let bookmarkReadError = false;
    if (userId && !savedView && data.length) {
      try {
        const {data:bookmarks, error} = await client.from("community_bookmarks").select("post_id")
          .eq("reader_id", userId).in("post_id", data.map(post => post.id));
        if (error) throw error;
        bookmarkState = new Set(bookmarks.map(bookmark => bookmark.post_id));
      } catch {
        bookmarkReadError = true;
      }
    }
    const [likes, counts] = await Promise.all([likesRequest, countsRequest]);
    if (request !== revision) return;
    if (reset) {
      openActions?.close();
      posts.replaceChildren();
    }
    const seen = featuredView ? new Set([...posts.children].map(card => card.dataset.postId)) : null;
    for (const post of data) {
      if (seen?.has(post.id)) continue;
      const card = cardFor(post, bookmarkState, likes.get(post.id), counts.get(post.id));
      card.dataset.postId = post.id;
      posts.append(card);
    }
    position = start + data.length;
    more.hidden = data.length < pageSize;
    featuredEmpty.hidden = !featuredView || Boolean(posts.childElementCount) || !more.hidden;
    likedEmpty.hidden = !likedView || Boolean(posts.childElementCount) || !more.hidden;
    status.textContent = !likedEmpty.hidden ? likedEmptyText : bookmarkReadError ? "Kaydetme durumu yüklenemedi. Sayfayı yenileyip tekrar dene."
      : position ? (searching ? (more.hidden ? position + " alıntı bulundu." : position + " alıntı gösteriliyor.") : "")
      : featuredView ? (searching ? "Bu aramaya uyan öne çıkan alıntı yok." : "Son 7 günde öne çıkan alıntı yok.")
      : searching ? "Bu kitap veya yazar için alıntı bulunamadı." : singlePost ? "Bu alıntı bulunamadı." : savedView ? "Henüz hesabına kaydettiğin topluluk alıntısı yok." : profileView
      ? "Bu okur henüz alıntı yayımlamadı."
      : followingView ? "Takip ettiğin okurlardan henüz alıntı yok."
      : "Henüz toplulukta yayımlanmış alıntı yok.";
    return true;
  } catch {
    if (request === revision) {
      likedEmpty.hidden = true;
      featuredEmpty.hidden = !featuredView;
      status.textContent = featuredView ? "Öne çıkanlar yüklenemedi. En yeni alıntılara dönebilirsin." : likedView ? "Beğendiklerin yüklenemedi. Sayfayı yenileyip tekrar dene."
        : "Topluluk akışı yüklenemedi. Sayfayı yenileyip tekrar dene.";
    }
    return false;
  } finally {
    if (request === revision) more.disabled = false;
  }
}

async function loadNotifications(reset = false) {
  const id = userId;
  if (!id) return;
  const request = ++revision;
  const start = reset ? 0 : position;
  more.disabled = true;
  try {
    const {data, error} = await client.from("reader_notifications")
      .select("id,kind,actor_reader_id,actor_name,post_id,created_at,read_at")
      .eq("recipient_id", id)
      .order("created_at", {ascending:false}).order("id", {ascending:false})
      .range(start, start + pageSize - 1);
    if (request !== revision) return;
    if (error) throw error;
    if (reset) posts.replaceChildren();
    for (const item of data) {
      const row = node("div", "");
      row.className = "notification";
      const from = node("a", "@" + item.actor_name);
      from.href = "community.html?okur=" + encodeURIComponent(item.actor_reader_id);
      row.append(from);
      if (item.kind === "reply") {
        row.append(node("span", " alıntına yanıt verdi. "));
        const link = node("a", "Alıntıyı aç");
        link.href = "community.html?gonderi=" + encodeURIComponent(item.post_id);
        row.append(link);
      } else {
        row.append(node("span", " seni takip etti."));
      }
      const time = node("small", postDate.format(new Date(item.created_at)));
      if (!item.read_at) row.setAttribute("data-unread", "true");
      row.append(time);
      if (!item.read_at) row.append(node("small", "Okunmadı"));
      posts.append(row);
    }
    position = start + data.length;
    more.hidden = data.length < pageSize;
    status.textContent = position ? "" : "Henüz bildirimin yok.";
  } catch {
    if (request === revision) status.textContent = "Bildirimler yüklenemedi. Tekrar dene.";
  } finally {
    if (request === revision) more.disabled = false;
  }
}

markRead.onclick = async () => {
  const id = userId;
  if (!id || markRead.disabled) return;
  markRead.disabled = true;
  try {
    const {error} = await client.from("reader_notifications").update({read_at:new Date().toISOString()})
      .eq("recipient_id", id).is("read_at", null);
    if (error) throw error;
    if (userId === id) await loadNotifications(true);
  } catch {
    if (userId === id) status.textContent = "Bildirimler okundu olarak işaretlenemedi.";
  } finally {
    markRead.disabled = false;
  }
};

async function loadBlocks() {
  const id = userId;
  const request = ++revision;
  try {
    const {data, error} = await client.rpc("blocked_readers");
    if (request !== revision) return;
    if (error) throw error;
    posts.replaceChildren();
    for (const reader of data) {
      const row = node("div", "");
      row.className = "notification blocked-reader";
      const name = node("a", "@" + reader.username);
      name.href = "community.html?okur=" + encodeURIComponent(reader.reader_id);
      const unblock = node("button", "Engeli kaldır");
      unblock.type = "button";
      unblock.onclick = async () => {
        unblock.disabled = true;
        try {
          await changeBlock(id, reader.reader_id, true);
          if (userId === id) await loadBlocks();
        } catch {
          if (userId === id) status.textContent = "Engel kaldırılamadı. Tekrar dene.";
          unblock.disabled = false;
        }
      };
      row.append(name, unblock);
      posts.append(row);
    }
    status.textContent = data.length ? "" : "Henüz engellediğin okur yok.";
  } catch {
    if (request === revision) status.textContent = "Engellenen okurlar yüklenemedi.";
  }
}

async function changeBlock(id, target, blocked) {
  const table = client.from("reader_blocks");
  const {error} = blocked
    ? await table.delete().eq("blocker_id", id).eq("reader_id", target)
    : await table.insert({blocker_id:id, reader_id:target});
  if (error && (blocked || error.code !== "23505")) throw error;
}

function setBlock(blocked) {
  blockButton.textContent = blocked ? "Engeli kaldır" : "Engelle";
  blockButton.setAttribute("aria-pressed", String(blocked));
}

blockButton.onclick = async () => {
  const id = userId;
  if (!id || blockButton.hidden || blockButton.disabled) return;
  const blocked = blockButton.getAttribute("aria-pressed") === "true";
  if (!blocked && !window.confirm("Bu okurla olan karşılıklı takipler kaldırılacak. Okuru engellemek istiyor musun?")) return;
  blockButton.disabled = true;
  followButton.disabled = true;
  followStatus.textContent = "";
  try {
    await changeBlock(id, readerId, blocked);
    if (userId !== id) return;
    setBlock(!blocked);
    followButton.hidden = true;
    if (blocked) await loadFollow(id);
    if (userId !== id) return;
    await loadPosts(true);
    if (userId === id) followStatus.textContent = blocked ? "Engel kaldırıldı." : "Okur engellendi.";
  } catch {
    if (userId === id) followStatus.textContent = "Engel durumu değiştirilemedi. Tekrar dene.";
  } finally {
    blockButton.disabled = false;
    followButton.disabled = false;
  }
};

async function loadFollow(id, publicId) {
  if (publicId === readerId) return;
  try {
    const [ownBlock, visibility] = await Promise.all([
      client.from("reader_blocks").select("reader_id").eq("blocker_id", id).eq("reader_id", readerId).maybeSingle(),
      client.rpc("reader_visible", {other_reader:readerId})
    ]);
    if (userId !== id) return;
    if (ownBlock.error) throw ownBlock.error;
    setBlock(Boolean(ownBlock.data));
    blockButton.hidden = false;
    followButton.hidden = true;
    if (visibility.error) throw visibility.error;
    if (!visibility.data) return;
    const {data, error} = await client.from("reader_follows").select("reader_id")
      .eq("follower_id", id).eq("reader_id", readerId).maybeSingle();
    if (userId !== id) return;
    if (error) throw error;
    setFollow(Boolean(data));
    followButton.hidden = false;
  } catch {
    if (userId === id) followStatus.textContent = "Takip durumu yüklenemedi.";
  }
}

function setFollow(active) {
  followButton.textContent = active ? "Takibi bırak" : "Takip et";
  followButton.setAttribute("aria-pressed", String(active));
}

followButton.onclick = async () => {
  const id = userId;
  if (!id || followButton.disabled || followButton.hidden) return;
  followButton.disabled = true;
  followStatus.textContent = "";
  const following = followButton.getAttribute("aria-pressed") === "true";
  try {
    const table = client.from("reader_follows");
    const {error} = following
      ? await table.delete().eq("follower_id", id).eq("reader_id", readerId)
      : await table.insert({follower_id:id, reader_id:readerId});
    if (error && (following || error.code !== "23505")) throw error;
    if (userId === id) {
      setFollow(!following);
      followStatus.textContent = following ? "Takipten çıkarıldı." : "Takip ettiklerine eklendi.";
    }
  } catch {
    if (userId === id) followStatus.textContent = "Takip durumu değiştirilemedi. Tekrar dene.";
  } finally {
    followButton.disabled = false;
  }
};

let readerCardRevision = 0;
async function loadReaderCard() {
  const request = ++readerCardRevision;
  const title = document.querySelector("#public-reader-title");
  const monogram = document.querySelector("#public-reader-monogram");
  const heading = document.querySelector("#reader-post-heading");
  const bio = document.querySelector("#reader-bio");
  const genre = document.querySelector("#reader-genre");
  title.textContent = "Okur profili";
  monogram.textContent = "BL";
  heading.hidden = true;
  bio.hidden = true;
  genre.hidden = true;
  bio.textContent = "";
  genre.textContent = "";
  document.title = "Okur profili · BetweenLines";
  status.textContent = "Okur profili yükleniyor.";
  try {
    const {data, error} = await client.rpc("get_reader_card", {reader:readerId});
    if (request !== readerCardRevision) return false;
    if (error) throw error;
    const reader = data?.[0];
    if (!reader) {
      status.textContent = "Okur profili bulunamadı.";
      return false;
    }
    title.textContent = "@" + reader.username;
    monogram.textContent = [...reader.username].slice(0, 2).join("").toLocaleUpperCase("tr");
    heading.hidden = false;
    bio.textContent = reader.bio ?? "";
    genre.textContent = reader.favorite_genre ? "Favori tür: " + reader.favorite_genre : "";
    bio.hidden = !bio.textContent;
    genre.hidden = !genre.textContent;
    document.title = "@" + reader.username + " · BetweenLines";
    status.textContent = "Akış yükleniyor.";
    return true;
  } catch {
    if (request === readerCardRevision) status.textContent = "Okur profili yüklenemedi. Sayfayı yenileyip tekrar dene.";
    return false;
  }
}

async function sessionChanged(session) {
  const id = session?.user?.id ?? null;
  if (id === userId) return;
  userId = id;
  closePostEdit();
  openActions?.close();
  reportTarget = null;
  if (reportDialog.open) reportDialog.close();
  username = null;
  revision++;
  posts.replaceChildren();
  position = 0;
  more.hidden = true;
  panel.hidden = true;
  panel.open = false;
  transferNotice.hidden = true;
  cancelTransfer.hidden = true;
  access.hidden = true;
  followButton.hidden = true;
  blockButton.hidden = true;
  followStatus.textContent = "";
  form.reset();
  markRead.hidden = !notificationView || !id;
  likedEmpty.hidden = true;
  featuredEmpty.hidden = true;
  if (blocksView && id) {
    void loadBlocks();
    return;
  }
  if (notificationView && id) {
    void loadNotifications(true);
    return;
  }
  if (profileView) {
    const visible = await loadReaderCard();
    if (!visible || userId !== id) return;
  }
  if (!id) {
    if (!followingView && !privateCollection && !notificationView && !blocksView) void loadPosts(true);
    else status.textContent = "";
    if (searching || featuredView) return;
    access.hidden = false;
    accessMessage.textContent = blocksView ? "Engellenen okurlarını görmek için giriş yap."
      : notificationView ? "Bildirimlerini görmek için giriş yap."
      : profileView ? "Bu okuru takip etmek için giriş yap."
      : likedView ? "Beğendiğin alıntıları görmek için giriş yap."
      : savedView ? "Hesabına kaydettiğin alıntıları görmek için giriş yap."
      : followingView ? "Takip ettiklerinin akışını görmek için giriş yap."
      : transferDraft ? "Taslağını yayımlamak için giriş yap. Girişten sonra kişisel akıştan taslağa dönebilirsin."
      : "Alıntı yayımlamak için giriş yap.";
    return;
  }
  try {
    const {data, error} = await client.from("profiles").select("username,public_id").eq("id", id).maybeSingle();
    if (userId !== id) return;
    if (error) throw error;
    username = data?.username ?? null;
    panel.hidden = featuredView || searching || profileView || singlePost || followingView || privateCollection || !username;
    access.hidden = featuredView || searching || Boolean(username) || followingView || privateCollection;
    accessMessage.textContent = profileView
      ? "Okurları takip etmek için önce kullanıcı adını kaydet."
      : transferDraft ? "Önce kullanıcı adını kaydet, ardından kişisel akıştan taslağa dön."
      : "Alıntı yayımlamak için önce kullanıcı adını kaydet.";
    applyTransfer();
    if (profileView && data) void loadFollow(id, data.public_id);
  } catch {
    if (userId !== id) return;
    access.hidden = false;
    accessMessage.textContent = "Profil yüklenemedi. Hesap ayarlarını kontrol et.";
  } finally {
    if (userId === id) void loadPosts(true);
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
  cancelTransfer.disabled = true;
  const publishingUser = userId;
  try {
    const {error} = await client.from("community_posts").insert({
      ...entry, page:page ? Number(page) : null, owner_id:userId, username
    });
    if (error) throw error;
    clearTransfer();
    if (publishingUser !== userId) return;
    form.reset();
    panel.open = false;
    await loadPosts(true);
    if (!status.textContent) status.textContent = "Alıntı topluluk akışında yayımlandı.";
  } catch {
    if (publishingUser === userId) status.textContent = "Alıntı yayımlanamadı. Tekrar dene.";
  } finally {
    submit.disabled = false;
    cancelTransfer.disabled = false;
  }
};

more.onclick = () => notificationView ? loadNotifications() : loadPosts();
window.addEventListener("DOMContentLoaded", async () => {
  try {
    client = window.supabase.createClient(projectUrl, publishableKey);
    document.querySelector("#community-hero").dataset.viewMode =
      (featuredView || searching || profileView || !feedRoute || route.has("akis")) ? "compact" : "feed";
    if (featuredView || searching) {
      const title = featuredView ? "Haftanın öne çıkanları" : "Arama sonuçları";
      document.querySelector("#timeline-title").textContent = title;
      document.querySelector("#timeline-subtitle").textContent = searching
        ? "Toplulukta: " + searchText : "Bu hafta okurların kalp bıraktığı satırlar.";
      document.title = title + " · BetweenLines";
    }
    if (notificationView || singlePost || blocksView) {
      const title = blocksView ? "Engellenenler" : notificationView ? "Bildirimler" : "Alıntı";
      document.querySelector("#timeline-title").textContent = title;
      document.querySelector("#timeline-subtitle").hidden = true;
      document.querySelector(".timeline-nav [aria-current]").removeAttribute("aria-current");
      if (notificationView) document.querySelector("#notifications-nav").setAttribute("aria-current", "page");
      document.title = title + " · BetweenLines";
      if (singlePost && !validReader.test(postId)) {
        status.textContent = "Bu alıntı bulunamadı.";
        return;
      }
    }
    if (followingView || privateCollection) {
      const title = likedView ? "Beğendiklerim" : savedView ? "Kaydedilenler" : "Takip Ettiklerim";
      document.querySelector("#timeline-title").textContent = title;
      document.querySelector("#timeline-subtitle").textContent = likedView ? "Kalp bıraktığın alıntılar, en yeniden başlayarak." : savedView
        ? "Hesabına kaydettiğin topluluk alıntıları"
        : "Takip ettiğin okurların en yeni alıntıları";
      document.querySelector(".timeline-nav [aria-current]").removeAttribute("aria-current");
      document.querySelector(privateCollection ? "#bookmarks-nav" : "#following-nav").setAttribute("aria-current", "page");
      if (privateCollection) {
        document.querySelector("#collection-switch").hidden = false;
        document.querySelector(likedView ? "#collection-liked" : "#collection-saved").setAttribute("aria-current", "page");
      }
      document.title = title + " · BetweenLines";
    }
    if (profileView) {
      document.querySelector("#community-hero").hidden = true;
      document.querySelector("#public-reader").hidden = false;
      document.querySelector("#reader-back").hidden = false;
      posts.setAttribute("aria-labelledby", "reader-post-heading");
      posts.removeAttribute("aria-label");
      posts.closest("main").setAttribute("data-reader-page", "");
      document.title = "Okur profili · BetweenLines";
      document.querySelector(".timeline-nav [aria-current]").removeAttribute("aria-current");
      if (!validReader.test(readerId)) {
        status.textContent = "Okur profili bulunamadı.";
        return;
      }
    }
    client.auth.onAuthStateChange((_event, session) => setTimeout(() => sessionChanged(session), 0));
  } catch {
    status.textContent = "Topluluk akışı şu anda kullanılamıyor.";
  }
});
