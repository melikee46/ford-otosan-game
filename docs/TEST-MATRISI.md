# Usta Yolu tarayıcı test matrisi

Her testte ekranın beyaz kalmadığını, metinlerin görünür olduğunu, butonların eldivenle basılacak boyutta kaldığını ve ilerlemenin korunabildiğini kontrol edin.

## Cihaz ve tarayıcılar

- [ ] iPhone Safari — normal bağlantı
- [ ] iPhone Safari — uçak modu (ilk ziyaretten sonra `/demo` açılır)
- [ ] iPhone Safari — gizli sekme (bellek yedeği ile oyun çalışır)
- [ ] Android Chrome — normal bağlantı
- [ ] Android Chrome — uçak modu (ilk ziyaretten sonra `/demo` açılır)
- [ ] Android Chrome — gizli sekme (bellek yedeği ile oyun çalışır)
- [ ] Masaüstü Chrome
- [ ] Masaüstü Edge
- [ ] Masaüstü Safari

## Ağ, depolama ve hata dayanıklılığı

- [ ] Yavaş 3G ile `/demo` açılır
- [ ] Bağlantı kesilince köşede “Yerel mod (bağlantı yok, oyun çalışır)” göstergesi görünür
- [ ] Çevrimdışıyken mentor/canlı pano ekranlarında nazik bilgilendirme mesajı görünür, oyun çalışmayı sürdürür
- [ ] Yeni sürüm yayınlanınca “Yeni sürüm hazır, yenile” bildirimi görünür; oyun ortasında otomatik yenilenmez
- [ ] DevTools ile bozuk `localStorage` verisi yazılır (`usta-yolu-state`), uygulama çökmeden sıfırlanır ve bozuk veri `usta_yolu_bozuk_yedek` anahtarına yedeklenir
- [ ] Kasıtlı bileşen hatası sonrası “Bir şey ters gitti. Baştan başla” ekranı görünür; `window.onerror` / `unhandledrejection` ekranı bozmaz
- [ ] Geçersiz kart ID’si ile (`/demo?kart=yok`) güvenli “Ana ekrana dön” ekranı görünür

## Ekran, ses ve erişilebilirlik

- [ ] Ekran dikey ve yatay döndürülür, yatay taşma olmaz
- [ ] Uygulama ana ekrana eklenir (`standalone` görünüm) ve açılır
- [ ] İlk kullanıcı dokunuşuna kadar ses kilitlidir; “Sesi aç” butonu ile açılır
- [ ] `speechSynthesis` veya `tr-TR` sesi yokken uygulama sessizce yazılı metne düşer
- [ ] `navigator.vibrate` yokken (iPhone Safari) görsel/sesli geri bildirim çalışır
- [ ] `prefers-reduced-motion` ile geri sarma animasyonu yerine sade geçiş uygulanır
- [ ] Klavye (`Tab`) ile tüm butonlara odaklanılır, odak halkaları görünür
