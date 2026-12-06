# Usta Yolu

Usta Yolu, operatörlerin robot kaynak hücresinde güvenli kararları dijital simülasyonla deneyimlediği, mobil öncelikli bir yarışma demosudur. Uygulama üyelik istemez; isim sunucuya gönderilmez.

## Yerelde çalıştırma

1. Bilgisayarda Node.js kurulu değilse [nodejs.org](https://nodejs.org/) üzerinden LTS sürümünü kurun.
2. Proje klasörünü açın ve Terminal'de `npm install` yazın.
3. Yerel mod için başka işlem gerekmez. `npm run dev` yazıp terminalde verilen adresi tarayıcıda açın.
4. Supabase anahtarı yoksa oyun, harita ve yerel rozetler çalışmaya devam eder; takım panosu demo verisini gösterir.

## Supabase kurulumu — ekran adımlarıyla

1. [supabase.com](https://supabase.com/) sitesinde yeni bir proje açın. Üyelik sistemi kurmayın; bu demo kullanıcı girişi kullanmaz.
2. Sol menüden **SQL Editor** > **New query** ekranını açın.
3. Projedeki `supabase/schema.sql` dosyasını tamamen kopyalayıp SQL Editor'e yapıştırın ve **Run** düğmesine basın.
4. Sol menüden **Project Settings** > **API** ekranını açın.
5. Proje URL'sini ve publishable/anon anahtarını kopyalayın.
6. Proje klasöründe `.env.example` dosyasının kopyasını `.env` adıyla oluşturun. `VITE_SUPABASE_URL` ve `VITE_SUPABASE_ANON_KEY` değerlerini kendi bilgilerinizle doldurun.
7. Geliştirme sunucusunu kapatıp `npm run dev` ile yeniden başlatın. Takım panosunda **Canlı takım panosu** etiketi görünmelidir.

`schema.sql` içinde RLS açıktır. Ham completions/events satırları istemciye okutulmaz; sayımlar ve approval durumu güvenli RPC'lerle döner. Supabase Dashboard'da Realtime ayarı kapalıysa **Database > Replication** ekranından `completions` ve `approvals` tablolarını yayın listesinde etkinleştirin.

## Test akışı

- Operatör: `/demo` > karakter > **Hücre durdu** > tamamla > QR ve 6 haneli kod.
- Mentor: `/mentor` > ekranda yazan **demo PIN: 1234** > kodu gir > üç kontrolü işaretle > **Saha gözlemini onayladım**.
- Operatör ekranı açık kaldığında approval Realtime/polling ile altın rozet açılır. İki cihaz için aynı Supabase projesi ve iki ayrı tarayıcı yeterlidir.
- Yönetim özeti: `/yonetim` > demo PIN `1234`.

## Güvenlik notu

Bu, demo güvenlik düzeyindedir. Gerçek pilotta düzgün mentor girişi, yetki kontrolü, sunucu tarafı doğrulama, rate limit ve prosedür onayı gerekir. Dijital başarı çalışma yetkisi değildir. Kişi bazlı sıralama, kullanıcı adı, e-posta, IP veya kaza sayısı tutulmaz.
