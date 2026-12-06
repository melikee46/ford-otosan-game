# Supabase Ücretsiz Katman Sınırları (Pilot Referansı)

> **Not:** Supabase plan kotaları zamanla güncellenebilir. Demo ve pilot öncesinde kesin rakamları **Supabase panelinden doğrula** (Project Settings > Usage / Billing).

| Kaynak | Ücretsiz (Free) Katman Yaklaşık Sınırı | Usta Yolu Etkisi ve Önlem |
| --- | --- | --- |
| **Veritabanı boyutu** | ~500 MB *(Supabase panelinden doğrula)* | Yalnızca kısa metin ve sayaçlar tutulur; 30 günden eski `events` ve süresi dolmuş kayıtlar `cleanup_stale_records()` ile silinir. |
| **Eşzamanlı Realtime bağlantısı** | ~200 eşzamanlı bağlantı *(Supabase panelinden doğrula)* | Takım panosu ham satır değil yalnızca `team-count-updates` broadcast sinyali dinler; kopunca üstel geri çekilme + 10 sn polling yedeğine geçer. |
| **Edge Function çağrıları** | Aylık ~500.000 çağrı *(Supabase panelinden doğrula)* | İstemci olayları `eventQueue.ts` üzerinden 5 sn / 10 olaylık toplu paketler (batch) halinde gönderir, çağrı sayısını ~10x azaltır. |
| **Hareketsizlikte duraklatma** | 7 gün trafik olmazsa proje duraklatılabilir *(Supabase panelinden doğrula)* | `.github/workflows/keepalive.yml` her gün `health` Edge Function'ını çağırarak projeyi uyanık tutar. |
| **Veri aktarımı (Egress)** | Aylık ~5 GB *(Supabase panelinden doğrula)* | `admin-stats` 10 sn yanıt önbelleği kullanır; PWA varlıkları statik host + service worker önbelleğinden sunulur. |
