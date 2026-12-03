# BetweenLines: hesap ve beta kurulumu

## Yeni bir Supabase projesi kurarken

1. `supabase/migrations/` içindeki SQL dosyalarını `001`'den `014`'e kadar numara sırasıyla bir kez uygula. Çalışan projede uygulanmış dosyaları tekrar çalıştırma.
2. Authentication → URL Configuration'da Site URL olarak `https://gorkemberke.github.io/BetweenLines/` kullan. Redirect URLs listesine `https://gorkemberke.github.io/BetweenLines/account.html` ekle. E-posta doğrulaması açık kalmalı.
3. `account-config.js` dosyasına proje URL’sini ve yalnızca tarayıcı için üretilmiş publishable anahtarı ekle. SMTP veya yönetici anahtarlarını GitHub'a, site koduna ya da sohbetlere yapıştırma.
4. Kişisel akış, yorumları ve taslakları bu tarayıcıda tutar. Topluluk paylaşımları ile topluluktaki kaydedilenler ayrı özelliklerdir; yerel yedek dosyası hesabın sunucu verilerini içermez.

## Özel profil güncellemesi

Mevcut projede yalnızca `010_private_reader_profile.sql` dosyasını bir kez uygula. Bu adım Hesabım’daki takipçi listesini ve sayaçlarını etkinleştirir. Başka bir okurun takipçi listesini herkese açmaz. Uygulanmadan önce gönderiler ve takip edilenler mevcut verilerden çalışabilir.

## Okur biyografisi

Çalışan projeye `011_reader_bio.sql` dosyasını, önceki değişiklikler uygulandıktan sonra çalıştır. İsteğe bağlı biyografi ve favori tür herkese açık okur kartına eklenir. Mevcut profiller bu iki alanı boş olarak alır; e-posta ve takip listeleri herkese açık olmaz.

## Topluluk gönderisini düzenleme

Çalışan projeye `012_edit_community_posts.sql` dosyasını, önceki değişiklikler uygulandıktan sonra çalıştır. Gönderi sahibi içerik alanlarını güncelleyebilir. Gönderinin kimliği, sahibi, ilk yayın tarihi, yanıtları ve kaydedilenler aynı kalır.

## Topluluk beğenileri

Önce `013_community_post_likes.sql` dosyasını çalışan veritabanına bir kez uygula ve ardından beğeni arayüzünü yayımla. Her gönderideki toplam sayı herkese açıktır; tek tek beğenen hesaplar herkese açılmaz. Kullanıcı kendi beğenisini ekleyebilir, geri alabilir ve yalnızca kendi Beğendiklerim listesine erişebilir. Eski veritabanına bağlanan ön yüz, beğeni kontrolünü gizleyip gönderileri göstermeye devam eder.

Yayın kontrolü: Bir test hesabıyla beğen, sayfayı yenile ve kalbin dolu kaldığını doğrula. Ayrı bir oturumda aynı toplamı gör, ilk hesapta beğeniyi geri al ve toplamın düşmesini kontrol et.

## Yanıt sayıları

`014_community_reply_counts.sql` dosyasını yayın öncesinde bir kez uygula. Sayaç yalnızca bakan kişinin görebildiği yanıtları sayar. Veritabanı güncellenmemişse düğmede sayı yerine “Yanıtlar” görünür; sohbet yine açılır.

## İlk okurları davet etmeden önce

- [ ] [Supabase özel SMTP](https://supabase.com/docs/guides/auth/auth-smtp) ayarla. Varsayılan teslimat, proje ekibi dışındaki adreslere gitmez. [Resend entegrasyonu](https://supabase.com/partners/catalog/resend) bir seçenek; gönderici alan adını doğrulamak sitenin GitHub Pages adresini değiştirmez.
- [ ] Proje ekibinde olmayan ve test amacıyla kullanmaya yetkili olduğun bir e-posta adresiyle kayıt ol. Gelen bağlantıyı aç; ana sayfa, ardından Hesabım ve kullanıcı adı seçimi çalışmalı. Hesabı elle onaylamak bu testin yerine geçmez.
- [ ] Aynı adresle **Şifremi unuttum** akışını dene. E-postadaki bağlantı yeni şifre ekranını açmalı; yeni şifreyle tekrar giriş yapılabilmeli.
- [ ] Android Chrome ve iPhone Safari'de küçük ekrandaki formu ve paylaşım bağlantısını kontrol et. Ana ekrana ekleme sonrasında uçak modunda kişisel akışa eriş; Topluluk ve Hesabım'dan dönüşü dene.
- [ ] İki test hesabıyla topluluk gönderisi, yanıt, takip, cihazlar arası kaydedilenler ve engelleme davranışını kontrol et. [Rapor inceleme adımları](MODERATION.md).

Test kaydında yalnızca cihaz/tarayıcı, tarih ve geçti/kaldı sonucu yeterli. Şifreleri ve tek kullanımlık doğrulama bağlantılarını kaydetme.
