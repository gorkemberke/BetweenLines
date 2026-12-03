const byId = id => document.getElementById(id);
const views = [...document.querySelectorAll("[data-profile-view]")];
const lists = byId("profile-list");
const message = byId("profile-list-status");
const more = byId("profile-more");
const viewTitle = byId("profile-view-title");
const viewNames = {posts:"Gönderilerin", followers:"Takipçilerin", following:"Takip ettiğin okurlar"};
const pageSize = 24;
const graphSize = 25;

function publicLink(param, id) {
  const url = new URL("community.html", location.href);
  url.searchParams.set(param, id);
  return url.href;
}

export function readerProfile(client) {
  const name = byId("profile-name");
  const avatar = byId("profile-avatar");
  const settings = byId("profile-settings");
  const bio = byId("profile-bio");
  const genre = byId("profile-genre");
  const publicProfile = byId("public-profile-link");
  const counts = ["posts", "followers", "following"].map(key =>
    byId("profile-" + (key === "posts" ? "post" : key) + "-count")
  );
  byId("profile-edit-link").addEventListener("click", event => {
    event.preventDefault();
    settings.open = true;
    settings.querySelector("summary").focus();
  });
  let account;
  let view = "posts";
  let offset = 0;
  let revision = 0;
  let identity = 0;

  function clear() {
    account = null;
    revision++;
    identity++;
    offset = 0;
    view = "posts";
    name.textContent = "Profilin";
    avatar.textContent = "BL";
    bio.textContent = "";
    genre.textContent = "";
    bio.hidden = true;
    genre.hidden = true;
    counts.forEach(count => { count.textContent = "—"; });
    views.forEach(button => {
      button.setAttribute("aria-pressed", button.dataset.profileView === "posts");
      button.disabled = true;
    });
    publicProfile.hidden = true;
    publicProfile.removeAttribute("href");
    settings.open = false;
    lists.replaceChildren();
    viewTitle.textContent = viewNames.posts;
    lists.dataset.kind = "posts";
    message.textContent = "";
    more.hidden = true;
    more.disabled = false;
    more.textContent = "Daha fazla göster";
  }

  function rename(username) {
    name.textContent = username ? "@" + username : "Kullanıcı adını seç";
    avatar.textContent = username ? username.slice(0, 2).toLocaleUpperCase("tr") : "BL";
  }

  async function ownFollowing(id, from) {
    const {data, error} = await client.from("reader_follows")
      .select("reader_id").eq("follower_id", id).order("reader_id")
      .range(from, from + pageSize - 1);
    if (error) throw error;
    return Promise.all(data.map(async item => {
      const {data: username, error: lookupError} = await client.rpc("get_public_reader", {reader:item.reader_id});
      if (lookupError) throw lookupError;
      return {...item, username};
    }));
  }

  function missingRpc(error) {
    return error?.code === "PGRST202" || error?.code === "42883";
  }

  async function load(initial) {
    if (!account) return;
    const request = ++revision;
    const id = account.id;
    const section = view;
    const start = initial ? 0 : offset;
    if (initial) lists.replaceChildren();
    message.textContent = "Yükleniyor.";
    more.hidden = true;
    more.disabled = true;
    try {
      let rows;
      let max = pageSize;
      if (section === "posts") {
        const {data, error} = await client.from("community_posts")
          .select("id,book,author,quote").eq("owner_id", id)
          .order("created_at", {ascending:false}).order("id", {ascending:false})
          .range(start, start + max - 1);
        if (error) throw error;
        rows = data;
      } else {
        const {data, error} = await client.rpc("my_reader_connections", {direction: section, start_at: start});
        if (!error) {
          rows = data;
          max = graphSize;
        } else if (missingRpc(error) && section === "following") {
          rows = await ownFollowing(id, start);
        } else if (missingRpc(error)) {
          if (request === revision) message.textContent = "Takipçi listesi henüz kullanıma açılmadı.";
          return;
        } else throw error;
      }
      if (request !== revision) return;
      for (const row of rows) {
        if (section !== "posts" && !row.username) continue;
        const entry = document.createElement("li");
        const link = document.createElement("a");
        if (section === "posts") {
          link.href = publicLink("gonderi", row.id);
          link.className = "profile-post";
          const title = document.createElement("strong");
          title.textContent = row.book;
          const author = document.createElement("span");
          author.className = "post-author";
          author.textContent = row.author ?? "";
          const quote = document.createElement("q");
          quote.textContent = row.quote.length > 160 ? row.quote.slice(0, 157) + "…" : row.quote;
          const excerpt = document.createElement("div");
          excerpt.append(title, author, quote);
          link.append(excerpt);
        } else {
          link.href = publicLink("okur", row.reader_id);
          link.className = "profile-reader";
          const mark = document.createElement("span");
          mark.className = "profile-reader-mark";
          mark.setAttribute("aria-hidden", "true");
          mark.textContent = row.username.slice(0, 2).toLocaleUpperCase("tr");
          const reader = document.createElement("span");
          reader.textContent = "@" + row.username;
          link.append(mark, reader);
        }
        entry.append(link);
        lists.append(entry);
      }
      offset = start + rows.length;
      more.hidden = rows.length < max;
      message.textContent = lists.childElementCount ? "" : {
        posts:"Henüz Topluluk gönderin yok.",
        followers:"Henüz takipçin yok.",
        following:"Henüz kimseyi takip etmiyorsun."
      }[section];
    } catch {
      if (request === revision) {
        message.textContent = "Bu bölüm yüklenemedi. Tekrar dene.";
        more.textContent = "Tekrar dene";
        more.hidden = false;
      }
    } finally {
      if (request === revision) more.disabled = false;
    }
  }

  async function stats(id, version) {
    try {
      const calls = await Promise.all([
        client.from("community_posts").select("id", {head:true,count:"exact"}).eq("owner_id", id),
        client.rpc("my_reader_counts")
      ]);
      if (version !== identity) return;
      const [posted, graph] = calls;
      if (!posted.error && posted.count != null) counts[0].textContent = posted.count;
      const entries = graph.data?.[0];
      if (!graph.error && entries) {
        counts[1].textContent = entries.followers;
        counts[2].textContent = entries.following;
      } else if (missingRpc(graph.error)) {
        const result = await client.from("reader_follows")
          .select("reader_id", {head:true,count:"exact"}).eq("follower_id", id);
        if (version === identity && !result.error && result.count != null) counts[2].textContent = result.count;
      }
    } catch {
      // The lists can still work; don't turn unavailable counts into zero.
    }
  }

  function open(user, profile) {
    clear();
    account = user;
    rename(profile?.username);
    bio.textContent = profile?.bio ?? "";
    genre.textContent = profile?.favorite_genre ? "Favori tür: " + profile.favorite_genre : "";
    bio.hidden = !bio.textContent;
    genre.hidden = !genre.textContent;
    if (!profile?.username) settings.open = true;
    if (profile?.public_id) {
      publicProfile.href = publicLink("okur", profile.public_id);
      publicProfile.hidden = false;
    }
    views.forEach(button => { button.disabled = false; });
    void stats(user.id, identity);
    void load(true);
  }

  for (const button of views) {
    button.onclick = () => {
      if (!account) return;
      view = button.dataset.profileView;
      offset = 0;
      viewTitle.textContent = viewNames[view];
      lists.dataset.kind = view;
      views.forEach(item => item.setAttribute("aria-pressed", item === button));
      void load(true);
    };
  }
  more.onclick = () => void load(offset === 0);
  // The same button also retries after an error; restore its label on the next request.
  more.addEventListener("click", () => { more.textContent = "Daha fazla göster"; });
  return {open, clear};
}
