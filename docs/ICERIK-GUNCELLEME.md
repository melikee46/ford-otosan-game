# Usta Yolu — İçerik Güncelleme Rehberi

Bu rehber, teknik bilgisi olmayan ustaların, takım liderlerinin ve üretim mühendislerinin senaryo kartlarını güvenli biçimde güncellemesi için hazırlanmıştır.

## 1. Google Sheets tablosunu düzenleyin

Tablonuzun ilk satırında aşağıdaki sütun başlıkları bulunmalıdır:

| Sütun | Açıklama | Örnek |
| --- | --- | --- |
| `adim_no` | Adım sırası | `01`, `02`, `03` |
| `tur` | Kart türü (`kontrol`, `eylem`, `karar`) | `kontrol` |
| `metin` | Operatörün gördüğü durum açıklaması | `Hücre durdu. Panelde uyarı var.` |
| `dogru_secim` | Güvenli ve onaylı karar | `Arızayı okur, Takım Lideri'ne haber veririm` |
| `yanlis_secimin_sonucu` | Hatalı seçimde operatöre gösterilen geri bildirim | `Kilit olmadan uzanmak güvenli değil.` |
| `neden_onemli` | Bu adımın neden kritik olduğu | `Ortak durum resmi oluşturur.` |
| `durma_kosulu` | Hangi durumda durup yardım isteneceği | `Arıza anlaşılmadan ilerleme.` |
| `onaylayan` | Onay henüz yoksa `bekliyor`, onaylandıysa unvan/ekip adı | `bekliyor` veya `İSG / Gövde Mühendisliği` |
| `surum` | İçerik sürümü | `v0.2` |

> **Önemli kurallar:**
> - **“dijital ikiz”** yerine **“dijital simülasyon”**, **“mavi yaka”** yerine **“operatör”** yazın.
> - **“kaza sayısını azaltır”**, **“%100 güvenli”**, **“garanti”** gibi iddialı ifadeler kullanmayın (otomatik kontrol bunları engeller).
> - Kişisel isim veya sicil numarası yazmayın.

## 2. Tabloyu CSV olarak indirin

1. Google Sheets’te üst menüden **Dosya** > **İndir** > **Virgülle ayrılmış değerler (.csv)** seçin.
2. İnen dosyayı proje klasörüne koyun (örneğin `senaryo.csv`).

## 3. Tek komutla JSON’a çevirin ve doğrulayın

Terminalde proje klasörünün içinde şu komutu çalıştırın:

```bash
node scripts/sheet-to-json.mjs senaryo.csv src/content/critical.json
```

Bu komut:
1. Tablodaki satırları uygulamanın kullandığı JSON biçimine çevirir.
2. Otomatik olarak `verify:content` kontrolünü çalıştırır:
   - Eksik alan, kırık bağlantı (`sonraki_id`), yetim kart, sonsuz döngü veya yasaklı ifade varsa kırmızı hata verir.
   - Her şey temizse yeşil **“İçerik doğrulama geçti”** mesajı gösterir.

## 4. Sürüm raporunu güncelleyin ve yayına hazırlayın

```bash
npm run gen:content-report
npm run verify
```

`npm run verify` komutu temiz geçmeden yeni sürüm derlenmez ve yayınlanmaz. İçerik onay durumu uygulamadaki `/demo/hakkinda` ekranında ve `src/content/SURUM.md` dosyasında otomatik görünür.
