import {projectUrl, publishableKey} from "./account-config.js";
import {readerProfile} from "./reader-profile.js?v=2";

const status = document.querySelector("#account-status");
const authPanel = document.querySelector("#auth-panel");
const profilePanel = document.querySelector("#profile-panel");
const recoveryPanel = document.querySelector("#recovery-panel");
const recoveryForm = document.querySelector("#recovery-form");
const recoverySubmit = recoveryForm.querySelector("button[type=submit]");
const cancelRecovery = document.querySelector("#cancel-recovery");
const passwordLabel = document.querySelector("#login-password");
const passwordReset = document.querySelector("#request-reset");
const recoveryKey = "betweenlines-recovery-user";
const callback = new URLSearchParams(location.hash.slice(1));
const openedFromProfileLink = new URLSearchParams(location.search).get("profil") === "1";
const confirmingSignup = callback.get("type") === "signup" && callback.has("access_token") && !callback.has("error");
let leavingAccount = false;

function goHome(notice) {
  if (leavingAccount) return;
  leavingAccount = true;
  const url = new URL("betwen-lines.html", location.href);
  if (notice) url.searchParams.set("hesap", notice);
  location.replace(url.href);
}
const authForm = document.querySelector("#auth-form");
const profileForm = document.querySelector("#profile-form");
const authSubmit = authForm.querySelector("button[type=submit]");
const profileSubmit = profileForm.querySelector("button[type=submit]");
const profileColumns = "username,public_id,bio,favorite_genre";
const signOut = document.querySelector("#sign-out");
const modes = document.querySelectorAll("[data-mode]");
let mode = "login";
let userId = null;
let sessionUser = null;
let recoveryUserId = null;
try {
  recoveryUserId = sessionStorage.getItem(recoveryKey);
} catch {}

function setRecoveryUser(id) {
  recoveryUserId = id;
  try {
    if (id) sessionStorage.setItem(recoveryKey, id);
    else sessionStorage.removeItem(recoveryKey);
  } catch {}
}

function chooseMode(nextMode) {
  mode = nextMode;
  for (const choice of modes) {
    choice.hidden = mode === "login" ? choice.dataset.mode !== "signup" : choice.dataset.mode !== "login";
  }
  const password = authForm.elements.password;
  password.value = "";
  passwordLabel.hidden = mode === "reset";
  password.disabled = mode === "reset";
  password.minLength = mode === "signup" ? 8 : 1;
  password.autocomplete = mode === "signup" ? "new-password" : "current-password";
  authSubmit.textContent = mode === "reset" ? "Sıfırlama bağlantısı gönder"
    : mode === "signup" ? "Kayıt ol" : "Giriş yap";
  passwordReset.hidden = mode !== "login";
  status.textContent = "";
}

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
  const profile = readerProfile(client);
  let authRevision = 0;
  async function renderSession(session) {
    if (leavingAccount) return;
    const user = session?.user;
    const recovering = Boolean(user && recoveryUserId === user.id);
    recoveryPanel.hidden = !recovering;
    if (recovering) {
      authPanel.hidden = true;
      profilePanel.hidden = true;
      userId = null;
      sessionUser = null;
      profile.clear();
      status.textContent = "Yeni şifreni belirle.";
      return;
    }
    if (recoveryUserId) setRecoveryUser(null);
    if (user && confirmingSignup) {
      goHome("dogrulandi");
      return;
    }
    if (!user) {
      userId = null;
      sessionUser = null;
      profile.clear();
      authPanel.hidden = false;
      profilePanel.hidden = true;
      profileForm.reset();
      document.querySelector("#profile-email").textContent = "";
      status.textContent = "";
      return;
    }
    authPanel.hidden = true;
    profilePanel.hidden = false;
    sessionUser = user;
    document.querySelector("#profile-email").textContent = user.email ?? "";
    if (user.id === userId) return;
    userId = user.id;
    profile.clear();
    profileForm.reset();
    profileSubmit.disabled = true;
    status.textContent = "Profil yükleniyor.";
    try {
      const {data, error} = await client.from("profiles").select(profileColumns).eq("id", user.id).maybeSingle();
      if (userId !== user.id) return;
      if (error) throw error;
      profileForm.elements.username.value = data?.username ?? "";
      profileForm.elements.bio.value = data?.bio ?? "";
      profileForm.elements.favorite_genre.value = data?.favorite_genre ?? "";
      profile.open(user, data);
      status.textContent = data ? "" : "Profilini tamamlamak için bir kullanıcı adı seç.";
    } catch {
      if (userId === user.id) status.textContent = "Profil yüklenemedi. Sayfayı yenileyip tekrar dene.";
    } finally {
      if (userId === user.id) profileSubmit.disabled = false;
    }
  }

  client.auth.onAuthStateChange((event, session) => {
    // Read the restored session explicitly below. A startup callback alone
    // shouldn't send the reader to the login form while the SDK initializes.
    if (event === "INITIAL_SESSION") return;
    const revision = ++authRevision;
    if (event === "PASSWORD_RECOVERY" && session?.user) setRecoveryUser(session.user.id);
    if (event === "SIGNED_OUT") {
      setRecoveryUser(null);
      chooseMode("login");
    }
    setTimeout(() => {
      if (revision === authRevision) void renderSession(session);
    }, 0);
  });

  async function restoreSession() {
    const revision = authRevision;
    try {
      const {data, error} = await client.auth.getSession();
      if (revision !== authRevision) return;
      if (error) {
        if (error.name === "AuthSessionMissingError") await renderSession(null);
        else status.textContent = "Oturum kontrol edilemedi. Sayfayı yenileyip tekrar dene.";
        return;
      }
      await renderSession(data.session);
    } catch {
      if (revision === authRevision) status.textContent = "Oturum kontrol edilemedi. Sayfayı yenileyip tekrar dene.";
    }
  }
  void restoreSession();
  window.addEventListener("pageshow", event => {
    if (event.persisted) void restoreSession();
  });

  for (const button of modes) button.onclick = () => chooseMode(button.dataset.mode);
  passwordReset.onclick = () => {
    chooseMode("reset");
    authForm.elements.email.focus();
  };

  authForm.onsubmit = async event => {
    event.preventDefault();
    if (authSubmit.disabled || leavingAccount) return;
    authSubmit.disabled = true;
    for (const button of modes) button.disabled = true;
    passwordReset.disabled = true;
    const requestingReset = mode === "reset";
    const registering = mode === "signup";
    const email = authForm.elements.email.value.trim();
    const password = authForm.elements.password.value;
    status.textContent = "İşleniyor.";
    try {
      if (requestingReset) {
        const {error} = await client.auth.resetPasswordForEmail(email, {
          redirectTo:new URL("account.html", location.href).href
        });
        if (error) throw error;
        status.textContent = "Bu adrese bağlı bir hesap varsa şifre sıfırlama bağlantısı gönderilecek.";
        return;
      }
      const result = registering
        ? await client.auth.signUp({email, password, options:{
            emailRedirectTo:new URL("account.html", location.href).href
          }})
        : await client.auth.signInWithPassword({email, password});
      if (result.error) throw result.error;
      authForm.elements.password.value = "";
      if (registering) {
        goHome(result.data.session ? "dogrulandi" : "eposta");
      } else if (result.data.session) {
        if (openedFromProfileLink) await renderSession(result.data.session);
        else goHome();
      } else {
        throw new Error("Missing session");
      }
    } catch {
      status.textContent = requestingReset ? "Sıfırlama isteği şu anda işlenemedi. Tekrar dene."
        : registering
        ? "Kayıt tamamlanamadı. Bilgilerini kontrol edip tekrar dene."
        : "Giriş yapılamadı. E-posta adresini, şifreni ve e-posta doğrulamasını kontrol et.";
    } finally {
      authSubmit.disabled = false;
      for (const button of modes) button.disabled = false;
      passwordReset.disabled = false;
    }
  };

  recoveryForm.onsubmit = async event => {
    event.preventDefault();
    if (!recoveryUserId || recoverySubmit.disabled || cancelRecovery.disabled) return;
    const password = recoveryForm.elements.newPassword.value;
    if (password !== recoveryForm.elements.confirmPassword.value) {
      status.textContent = "Şifreler eşleşmiyor.";
      recoveryForm.elements.confirmPassword.focus();
      return;
    }
    recoverySubmit.disabled = true;
    cancelRecovery.disabled = true;
    try {
      const {data, error} = await client.auth.updateUser({password});
      if (error) throw error;
      setRecoveryUser(null);
      recoveryForm.reset();
      await renderSession({user:data.user});
      status.textContent = "Şifren güncellendi.";
    } catch {
      status.textContent = "Şifre güncellenemedi. Farklı bir şifre dene veya yeni bir sıfırlama bağlantısı iste.";
    } finally {
      recoverySubmit.disabled = false;
      cancelRecovery.disabled = false;
    }
  };

  cancelRecovery.onclick = async () => {
    if (recoverySubmit.disabled || cancelRecovery.disabled) return;
    recoverySubmit.disabled = true;
    cancelRecovery.disabled = true;
    try {
      const {error} = await client.auth.signOut({scope:"local"});
      if (error) throw error;
      setRecoveryUser(null);
      recoveryForm.reset();
      chooseMode("login");
      await renderSession(null);
      status.textContent = "Şifre sıfırlama iptal edildi.";
    } catch {
      status.textContent = "Şifre sıfırlama oturumu kapatılamadı. Tekrar dene.";
    } finally {
      recoverySubmit.disabled = false;
      cancelRecovery.disabled = false;
    }
  };

  profileForm.onsubmit = async event => {
    event.preventDefault();
    if (!userId) return;
    const id = userId;
    profileSubmit.disabled = true;
    try {
      const username = profileForm.elements.username.value;
      const bio = profileForm.elements.bio.value.trim();
      const favorite_genre = profileForm.elements.favorite_genre.value.trim();
      const {data, error} = await client.from("profiles").upsert({id, username, bio, favorite_genre})
        .select(profileColumns).single();
      if (error) throw error;
      if (userId === id && sessionUser) {
        profile.open(sessionUser, data);
        status.textContent = "Profil kaydedildi.";
      }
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
