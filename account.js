import {projectUrl, publishableKey} from "./account-config.js";

const status = document.querySelector("#account-status");
const authPanel = document.querySelector("#auth-panel");
const profilePanel = document.querySelector("#profile-panel");
const authForm = document.querySelector("#auth-form");
const profileForm = document.querySelector("#profile-form");
const authSubmit = authForm.querySelector("button[type=submit]");
const profileSubmit = profileForm.querySelector("button[type=submit]");
const signOut = document.querySelector("#sign-out");
const modes = document.querySelectorAll("[data-mode]");
let mode = "login";
let userId = null;

function loadSdk() {
  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.89.0";
    script.onload = () => resolve(window.supabase);
    script.onerror = reject;
    document.head.append(script);
  });
}

async function initialize() {
  if (!projectUrl || !publishableKey) {
    status.textContent = "Hesaplar henüz kullanıma açılmadı.";
    return;
  }
  if (!publishableKey.startsWith("sb_publishable_")) {
    status.textContent = "Hesap bağlantısı yapılandırılamadı.";
    return;
  }
  try {
    const sdk = await loadSdk();
    const client = sdk.createClient(projectUrl, publishableKey);
    setupAccount(client);
  } catch {
    status.textContent = "Hesap hizmetine ulaşılamadı. Sayfayı yenileyip tekrar dene.";
  }
}

function setupAccount(client) {
  async function renderSession(session) {
    const user = session?.user;
    if (!user) {
      userId = null;
      authPanel.hidden = false;
      profilePanel.hidden = true;
      profileForm.reset();
      document.querySelector("#profile-email").textContent = "";
      return;
    }
    authPanel.hidden = true;
    profilePanel.hidden = false;
    document.querySelector("#profile-email").textContent = user.email ?? "";
    if (user.id === userId) return;
    userId = user.id;
    profileForm.reset();
    profileSubmit.disabled = true;
    status.textContent = "Profil yükleniyor.";
    try {
      const {data, error} = await client.from("profiles").select("username").eq("id", user.id).maybeSingle();
      if (userId !== user.id) return;
      if (error) throw error;
      profileForm.elements.username.value = data?.username ?? "";
      status.textContent = data ? "" : "Profilini tamamlamak için bir kullanıcı adı seç.";
    } catch {
      if (userId === user.id) status.textContent = "Profil yüklenemedi. Sayfayı yenileyip tekrar dene.";
    } finally {
      if (userId === user.id) profileSubmit.disabled = false;
    }
  }

  status.textContent = "";
  client.auth.onAuthStateChange((_event, session) => {
    setTimeout(() => renderSession(session), 0);
  });

  for (const button of modes) {
    button.onclick = () => {
      mode = button.dataset.mode;
      for (const choice of modes) choice.setAttribute("aria-pressed", choice === button);
      authForm.elements.password.value = "";
      authForm.elements.password.minLength = mode === "signup" ? 8 : 1;
      authForm.elements.password.autocomplete = mode === "signup" ? "new-password" : "current-password";
      authSubmit.textContent = button.textContent;
      status.textContent = "";
    };
  }

  authForm.onsubmit = async event => {
    event.preventDefault();
    authSubmit.disabled = true;
    for (const button of modes) button.disabled = true;
    const registering = mode === "signup";
    const email = authForm.elements.email.value.trim();
    const password = authForm.elements.password.value;
    status.textContent = "İşleniyor.";
    try {
      const result = registering
        ? await client.auth.signUp({email, password, options:{
            emailRedirectTo:new URL("account.html", location.href).href
          }})
        : await client.auth.signInWithPassword({email, password});
      if (result.error) throw result.error;
      if (!result.data.session) {
        status.textContent = "Kayıt işlemini tamamlamak için e-postandaki doğrulama bağlantısını aç.";
      }
      authForm.elements.password.value = "";
    } catch {
      status.textContent = registering
        ? "Kayıt tamamlanamadı. Bilgilerini kontrol edip tekrar dene."
        : "Giriş yapılamadı. E-posta adresini, şifreni ve e-posta doğrulamasını kontrol et.";
    } finally {
      authSubmit.disabled = false;
      for (const button of modes) button.disabled = false;
    }
  };

  profileForm.onsubmit = async event => {
    event.preventDefault();
    if (!userId) return;
    const id = userId;
    profileSubmit.disabled = true;
    try {
      const username = profileForm.elements.username.value;
      const {error} = await client.from("profiles").upsert({id, username});
      if (error) throw error;
      if (userId === id) status.textContent = "Profil kaydedildi.";
    } catch (error) {
      if (userId === id) status.textContent = error.code === "23505"
        ? "Bu kullanıcı adı alınmış. Başka bir ad seç."
        : "Profil kaydedilemedi. Tekrar dene.";
    } finally {
      if (userId === id) profileSubmit.disabled = false;
    }
  };

  signOut.onclick = async () => {
    signOut.disabled = true;
    try {
      const {error} = await client.auth.signOut({scope:"local"});
      if (error) throw error;
      status.textContent = "Çıkış yapıldı.";
    } catch {
      status.textContent = "Çıkış yapılamadı. Tekrar dene.";
    } finally {
      signOut.disabled = false;
    }
  };
}

initialize();
