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
4. Veritabanını sertleştirmek için sırasıyla `supabase/migrations/002_hardening.sql`, `supabase/migrations/003_mentor_approve.sql` ve `supabase/migrations/004_events_rate_limits.sql` dosyalarını SQL Editor'da çalıştırın (hepsi idempotent'tir).
5. RLS ve kısıt doğrulaması için `supabase/tests/rls_test.sql` dosyasını SQL Editor'da çalıştırın (`ROLLBACK` ile test verisi bırakmadan tüm testlerin `OK` verdiğini doğrulayın).
6. Edge Function'ları yayınlamak için:
   ```bash
   npm run prebuild
   supabase secrets set IP_HASH_SALT="$(node -e "console.log(require('crypto').randomBytes(24).toString('hex'))")" ALLOWED_ORIGINS="https://alan-adiniz.com"
   supabase functions deploy mentor-approve --no-verify-jwt
   supabase functions deploy log-event --no-verify-jwt
   ```
   (Not: `mentor-approve` için ek olarak `MENTOR_PIN_HASH` secret'ı ayarlanmalıdır.)
7. Sol menüden **Project Settings** > **API** ekranını açın.
8. Proje URL'sini ve publishable/anon anahtarını kopyalayın (`service_role` anahtarını **asla** istemci koduna veya `VITE_` değişkenlerine koymayın).
9. Proje klasöründe `.env.example` dosyasının kopyasını `.env` adıyla oluşturun. `VITE_SUPABASE_URL` ve `VITE_SUPABASE_ANON_KEY` değerlerini doldurun.
10. Geliştirme sunucusunu kapatıp `npm run dev` ile yeniden başlatın. Takım panosunda **Canlı takım panosu** etiketi görünmelidir.

### `pg_cron` yoksa elle çalıştırılacak SQL temizliği

`002_hardening.sql` içinde `pg_cron` eklentisi varsa saatlik temizlik otomatik zamanlanır. Projenizde `pg_cron` etkin değilse, SQL Editor'da periyodik olarak şu komutu çalıştırabilirsiniz:

```sql
select public.cleanup_stale_records();
```

Veya doğrudan:

```sql
delete from public.approvals
where status = 'bekliyor'
  and expires_at < now();

delete from public.events
where created_at < now() - interval '30 days';
```

## Test akışı

- Operatör: `/demo` > karakter > **Hücre durdu** > tamamla > QR ve 8 haneli kod (`0, O, 1, I, L` hariç).
- Mentor: `/mentor` > ekranda yazan **demo PIN: 1234** > 8 haneli kodu gir > üç kontrolü işaretle > **Saha gözlemini onayladım** (onay yazma işlemi Edge Function adımında etkinleştirilir).
- Yönetim özeti: `/yonetim` > demo PIN `1234`.
- Gizli anahtar taraması: `npm run check:secrets`.

## Güvenlik notu

`anon` rolü `events` ve `completions` tablolarına yalnızca doğrulanmış `INSERT` yapabilir; doğrudan tablo `SELECT`, `UPDATE` ve `DELETE` kapalıdır. Takım sayacı (`get_team_count`) ve onay durumu (`get_approval_status`) yalnızca kısıtlı `SECURITY DEFINER` RPC'ler üzerinden döner. Dijital başarı çalışma yetkisi değildir. Kişi bazlı sıralama, kullanıcı adı, e-posta, IP veya kaza sayısı tutulmaz.
