# Usta Yolu

Usta Yolu, operatörlerin robot kaynak hücresinde güvenli kararları dijital simülasyonla deneyimlediği, mobil öncelikli bir yarışma demosudur. Uygulama üyelik istemez; isim sunucuya gönderilmez.

## Yerelde çalıştırma

1. Bilgisayarda Node.js kurulu değilse [nodejs.org](https://nodejs.org/) üzerinden LTS sürümünü kurun.
2. Proje klasörünü açın ve Terminal'de `npm install` yazın.
3. Yerel mod için başka işlem gerekmez. `npm run dev` yazıp terminalde verilen adresi tarayıcıda açın.
4. Supabase anahtarı yoksa oyun, harita ve yerel rozetler çalışmaya devam eder; takım panosu demo verisini gösterir.

## Supabase kurulumu ve sertleştirme — ekran adımlarıyla

1. [supabase.com](https://supabase.com/) sitesinde yeni bir proje açın. Üyelik sistemi kurmayın; bu demo kullanıcı girişi kullanmaz.
2. Sol menüden **SQL Editor** > **New query** ekranını açın.
3. İlk kurulum için `supabase/schema.sql` dosyasını kopyalayıp yapıştırın ve **Run** düğmesine basın.
4. Veritabanını sertleştirmek için sırasıyla şu SQL dosyalarını çalıştırın (hepsi idempotent'tir):
   - `supabase/migrations/002_hardening.sql`
   - `supabase/migrations/003_mentor_approve.sql`
   - `supabase/migrations/004_events_rate_limits.sql`
   - `supabase/migrations/005_admin_stats.sql`
5. RLS ve kısıt doğrulaması için `supabase/tests/rls_test.sql` dosyasını SQL Editor'da çalıştırın (`ROLLBACK` ile test verisi bırakmadan tüm testlerin `OK` verdiğini doğrulayın).
6. PIN özetlerini üretip Edge Function'ları yayınlayın (PIN değerleri hiçbir zaman repoda veya istemci kodunda tutulmaz):
   ```bash
   # Mentor PIN hash (örnek PIN yerine kendi belirlediğiniz PIN'i yazın)
   MENTOR_HASH=$(node -e "const c=require('crypto'),s=c.randomBytes(16).toString('hex'),p='BURAYA_MENTOR_PIN';console.log(s+':'+c.createHash('sha256').update(s+p).digest('hex'))")
   # Yönetim PIN hash (mentor PIN'inden farklı bir PIN seçin)
   ADMIN_HASH=$(node -e "const c=require('crypto'),s=c.randomBytes(16).toString('hex'),p='BURAYA_ADMIN_PIN';console.log(s+':'+c.createHash('sha256').update(s+p).digest('hex'))")

   npm run prebuild
   supabase secrets set \
     MENTOR_PIN_HASH="$MENTOR_HASH" \
     ADMIN_PIN_HASH="$ADMIN_HASH" \
     IP_HASH_SALT="$(node -e "console.log(require('crypto').randomBytes(24).toString('hex'))")" \
     ALLOWED_ORIGINS="https://alan-adiniz.com"

   supabase functions deploy mentor-approve --no-verify-jwt
   supabase functions deploy log-event --no-verify-jwt
   supabase functions deploy admin-stats --no-verify-jwt
   supabase functions deploy health --no-verify-jwt
   ```
7. Sol menüden **Project Settings** > **API** ekranını açın.
8. Proje URL'sini ve publishable/anon anahtarını kopyalayın (`service_role` anahtarını **asla** istemci koduna veya `VITE_` değişkenlerine koymayın).
9. Proje klasöründe `.env.example` dosyasının kopyasını `.env` adıyla oluşturun. `VITE_SUPABASE_URL` ve `VITE_SUPABASE_ANON_KEY` değerlerini doldurun.
10. Geliştirme sunucusunu kapatıp `npm run dev` ile yeniden başlatın. Takım panosunda **Canlı takım panosu** etiketi görünmelidir.

### GitHub Actions Keep-Alive (Ücretsiz Supabase'i uyanık tutma)

Ücretsiz Supabase projeleri hareketsizlikte duraklatılabildiği için `.github/workflows/keepalive.yml` her gün `health` fonksiyonunu çağırır. GitHub deposunda şu adımları izleyin:

1. GitHub deponuzu açın ve üst menüden **Settings** > sol menüden **Secrets and variables** > **Actions** ekranına girin.
2. **New repository secret** düğmesine tıklayın.
3. Name alanına `SUPABASE_HEALTH_URL`, Secret alanına `https://<proje-ref>.supabase.co/functions/v1/health` yazıp **Add secret** ile kaydedin.
4. İsterseniz **Actions** > **Supabase Keep-Alive** > **Run workflow** ile hemen test edebilirsiniz.

### `pg_cron` yoksa elle çalıştırılacak SQL temizliği

`002_hardening.sql` içinde `pg_cron` eklentisi varsa saatlik temizlik otomatik zamanlanır. Projenizde `pg_cron` etkin değilse, SQL Editor'da periyodik olarak şu komutu çalıştırabilirsiniz:

```sql
select public.cleanup_stale_records();
```

### Yayında Sorun Olursa Önceki Sürüme Geri Dönme (Rollback)

Vercel veya Netlify panelinde **Deployments** (Dağıtımlar) sekmesini açıp bir önceki yeşil (çalışan) dağıtımın yanındaki **⋯** menüsünden **Promote to Production** (Vercel) veya **Publish deploy** (Netlify) düğmesine basın. Birkaç saniye içinde yeni kod yazmadan önceki sağlam sürüme dönmüş olursunuz.

## Test ve Demo Öncesi Kontroller

- Operatör: `/demo` > karakter > **Hücre durdu** > tamamla > QR ve 8 haneli kod (`0, O, 1, I, L` hariç). Yedek çevrimdışı mod: `/demo/yedek`.
- Mentor: `/mentor` > 8 haneli kodu gir > üç kontrolü işaretle > sunucu PIN'ini gir > **Saha gözlemini onayladım**.
- Yönetim özeti: `/yonetim` > sunucu PIN'i ile toplu ve 5 cihaz gizlilik eşikli görünüm.
- İçerik sürüm ve onay durumu: `/demo/hakkinda` ve `src/content/SURUM.md`.
- Tam kontrol: `npm run preflight` (gizli anahtar taraması, içerik graf doğrulaması, birim/fuzz testleri, build ve health kontrolü).
- Demo günü kılavuzu: `docs/DEMO-GUNU.md` ve `docs/LIMITLER.md`.

## Güvenlik notu

`anon` rolünün tablolara doğrudan `SELECT`, `UPDATE`, `DELETE` ve `events`/`completions` doğrudan `INSERT` yetkisi kapalıdır. Olay/tamamlama yazımları `log-event`, mentor onayları `mentor-approve` ve yönetim istatistikleri `admin-stats` Edge Function'ları üzerinden yürür; 5'ten az farklı cihaz verisine dayanan kart istatistikleri gösterilmez. Dijital başarı çalışma yetkisi değildir. Kişi bazlı sıralama, kullanıcı adı, e-posta, IP veya kaza sayısı tutulmaz.
