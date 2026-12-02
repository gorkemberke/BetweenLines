# Bildirimleri inceleme

Supabase Dashboard → Table Editor → `community_reports` tablosunu aç. `reviewed_at` alanı boş olan kayıtlar inceleme bekliyor.

`post_id` doluysa `community_posts`, `reply_id` doluysa `community_replies` tablosunda eşleşen içeriği aç. İnceledikten sonra raporun `reviewed_at` alanına inceleme zamanını gir. Bildirim, içeriği otomatik olarak kaldırmaz. İçerik kaldırılırsa ona bağlı raporlar da silinir.

Topluluk hesapları kendi bildirimlerini gönderebilir. İnceleme verilerine yalnızca veritabanı yetkisi olan yöneticiler erişebilir.
