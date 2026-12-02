# BetweenLines hesap kurulumu

1. Supabase projesinde `supabase/migrations/001_profiles.sql` dosyasını SQL Editor üzerinden bir kez çalıştır.
2. Authentication URL Configuration bölümünde Site URL olarak `https://gorkemberke.github.io/BetweenLines/`, Redirect URLs listesine `https://gorkemberke.github.io/BetweenLines/account.html` ekle. E-posta doğrulamasını etkin tut.
3. `account-config.js` dosyasına proje URL’sini ve `sb_publishable_` ile başlayan publishable anahtarı ekle. Gizli anahtarları depoya ekleme.
4. Yayında test hesabıyla kayıt ol, e-postayı doğrula, giriş yap, kullanıcı adı kaydet ve çıkış yap. İkinci hesapla ilk hesabın profil satırının okunamadığını ve güncellenemediğini doğrula.

Alıntılar ve yorumlar bu adımda tarayıcıda saklanmaya devam eder.
