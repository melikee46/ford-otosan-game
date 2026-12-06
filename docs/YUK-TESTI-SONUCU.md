# Yük Testi Sonucu

- **Tarih:** 2026-12-06T17:43:48.112Z
- **Ortam:** YEREL SİMÜLASYON (bellek içi Edge handler + store)
- **Eşikler:** Hata (429 hariç) < %1 · p95 gecikme < 1000 ms

## Senaryo 1 — 100 eşzamanlı sanal kullanıcı (5 sn)

| Ölçüm | Değer | Durum |
| --- | --- | --- |
| Toplam istek | 22360 | — |
| Hata oranı (429 hariç) | %0 (0 hata) | GEÇTİ |
| 429 oranı | %19.94 (4458 istek) | — |
| p50 gecikme | 0.02 ms | — |
| p95 gecikme | 3.22 ms | GEÇTİ |

## Senaryo 2 — 20 eşzamanlı mentor onayı

| Ölçüm | Değer | Durum |
| --- | --- | --- |
| Başarılı onay | 20/20 | GEÇTİ |
| p95 gecikme | 2.83 ms | GEÇTİ |

## Genel Sonuç

**GEÇTİ:** Tüm yük testi eşikleri sağlandı.
