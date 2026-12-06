# Usta Yolu — Demo Günü İşletme Kılavuzu (Runbook)

## Zaman Çizelgesi

### T-7 Gün (Altyapı ve Veritabanı Kontrolü)
- [ ] Supabase projesinin uyanık olduğunu kontrol et; gerekirse panelden uyandır.
- [ ] `health` uç noktasını çağır (`{"ok":true}` dönmeli).
- [ ] `supabase/migrations/002_hardening.sql`, `003_mentor_approve.sql`, `004_events_rate_limits.sql`, `005_admin_stats.sql` geçişlerinin uygulandığını doğrula.
- [ ] `supabase/tests/rls_test.sql` testinin tüm adımlarda `OK` verdiğini doğrula.

### T-3 Gün (Doğrulama, Yük ve Cihaz Testi)
- [ ] `npm run verify` ve `npm run check:secrets` çalıştır.
- [ ] Kendi Supabase projeniz üzerinde onay vererek `node scripts/load-test.mjs --url=<SUPABASE_URL>` çalıştır (`docs/YUK-TESTI-SONUCU.md` eşiklerini doğrula).
- [ ] İki ayrı telefonla (Operatör + Mentor) baştan sona mentor onay akışını dene.
- [ ] iPhone Safari ve Android Chrome üzerinde `docs/TEST-MATRISI.md` kutucuklarını tamamla.

### T-1 Gün (Yedekleme ve Donanım Hazırlığı)
- [ ] Demo cihazlarını ve yedek telefonu %100 şarj et; mobil hotspot testini yap.
- [ ] `/demo` adresini bir kez çevrimiçi açarak PWA önbelleğini doldur (uçak modunda açıldığını doğrula).
- [ ] `/demo/yedek` yolunu test et (ağ çağrısı olmadan çalıştığını doğrula).
- [ ] Kısa ekran kaydı videosunu (Plan D) cihazda çevrimdışı oynatılabilir hazır tut.
- [ ] Mentor QR kodunu farklı salon ışığında ve ekran parlaklığında okutarak test et.

### Demo Sabahı (Sahneye Çıkmadan 1 Saat Önce)
- [ ] Mekân Wi-Fi / hotspot hızını kontrol et.
- [ ] `npm run preflight` çalıştır ve yeşil `DEMOYA HAZIR` çıktısını gör.
- [ ] Jüri modu (`?mod=jüri`) ile hızlı sunum akışını bir kez dene.
- [ ] Takım sayacını sıfırlamak istersen Supabase **SQL Editor**'da şunu çalıştır:
  ```sql
  truncate table public.completions, public.approvals, public.events, public.rate_limits;
  ```
  *(Not: Demo sırasında temiz bir sayaçla başlamak için yalnızca demo öncesi kullanın.)*

---

## Sahnede Yedek Planlar (Belirti → Plan Tablosu)

| Plan | Açıklama | Ne Zaman Geçilir? |
| --- | --- | --- |
| **Plan A** | Canlı Supabase + iki telefonlu gerçek zamanlı mentor onayı | Varsayılan ana akış. |
| **Plan B** | Yerel mod / cihazda uçak modu (`/demo`) | Mentor onayı **10 sn içinde** gelmezse veya Wi-Fi koparsa → **Plan B**. |
| **Plan C** | Sıfır ağ çağrılı yedek rota (`/demo/yedek`) | Tarayıcı önbelleği veya ağ isteği takılırsa → **Plan C**. |
| **Plan D** | Önceden alınmış ekran kaydı videosu | Cihaz/projeksiyon bağlantısı tamamen kesilirse → **Plan D**. |

---

## Jüri Soruları İçin Hazır Cevap Taslakları

1. **"Mentor PIN'i neden güvenli?"**
   - PIN istemci kodunda veya tarayıcıda tutulmaz; yalnızca tuzlanmış SHA-256 özeti (`MENTOR_PIN_HASH` / `ADMIN_PIN_HASH`) sunucu tarafındaki Supabase Edge Function gizli alanında saklanır. 10 dakikada 5 hatalı denemeden sonra cihaz/IP özeti bazında 15 dakika kilit (`429`) devreye girer. Bu demo düzeyinde bir paylaşımlı PIN korumasıdır; gerçek fabrika pilotunda kurumsal SSO/kişisel mentor kimliği ile değiştirilir.

2. **"Veriler kime ait? Kişisel veri tutuluyor mu?"**
   - İsim, e-posta, sicil numarası veya ham IP adresi saklanmaz; yalnızca rastgele cihaz UUID'si üzerinden anonim olay ve tamamlama sayıları tutulur. Yönetim ekranında 5'ten az farklı cihaza dayanan kart istatistikleri gizlilik eşiği gereği gösterilmez ("Yeterli veri yok"). Oyuncunun yazdığı opsiyonel ad yalnızca kendi telefonunun `localStorage` alanında kalır.

3. **"İçeriği kim onaylıyor?"**
   - Şu an tüm senaryo kartları arayüzde **"Taslak: Ford onaylı prosedürle doğrulanacak"** etiketi taşır ve `SURUM.md` ile `/demo/hakkinda` ekranında onay durumu görünürdür. Her içerik değişikliği otomatik olarak Zod şema, graf (yetim/çıkmaz yol), güvenlik kavramı ve yasaklı ifade kontrolünden geçmeden derlenmez. Pilot öncesi Ford Otosan İSG ve üretim mühendisliği onayıyla `taslak: false` durumuna alınacaktır.

4. **"Hücreye kim girer? Bu eğitim çalışma yetkisi verir mi?"**
   - Hayır; dijital simülasyon yalnızca dikkat ve durup sorma alışkanlığını pekiştirmek içindir, çalışma yetkisi değildir. Hücreye müdahale ve yeniden başlatma yalnızca saha yetkisine sahip, onaylı kilit/sıfır enerji/çıkış kontrolü adımlarını doğrulamış yetkili operatör ve mentor gözetimiyle yapılır.
