# Testler rehberi (tez ve savunma için)

Toplam: 814 test, 68 dosya (2026-12-16). Çalıştırmak: proje klasöründe `npm test`.

## Test nedir, neden var?

Bir test, kodun belirli bir durumda ne yapması gerektiğini yazan küçük bir programdır. Örnek:
"−5 °C'de Everyday seçiliyse ve gardıropta bot varsa, önerilen 10 kombinin hepsinde bot olmalı."
Test bu durumu kurar (sahte bir gardırop, sıcaklık, look), algoritmayı çalıştırır ve sonucu kontrol eder.
Sonuç beklenenle aynıysa test geçer (yeşil), değilse kalır (kırmızı).

Neden önemli:
- Bir kuralı değiştirince başka bir şeyin bozulup bozulmadığını saniyeler içinde görürsün.
- Her hata önce bir testle "yakalandı", sonra düzeltildi. Test kaldığı sürece o hata geri gelemez.
- Tezde: "her değişiklik önce başarısız bir testle tanımlandı, sonra kod düzeltildi" diyebilirsin (Chapter 9.1).

Araç: **Vitest** (JavaScript/TypeScript test aracı). Sayfa testleri **jsdom** ile çalışır: gerçek tarayıcı açmadan sayfayı
sahte bir tarayıcıda açıp butonlara basar ve ekrandaki yazıları kontrol eder.

## Test türleri (bu projede)

1. **Birim testleri (unit tests):** tek bir fonksiyonu kontrol eder. Örnek: bir rengin hangi aileye girdiği, bir kıyafetin desen yükü.
2. **Senaryo testleri:** bütün öneri algoritmasını küçük bir gardıropla çalıştırır ve sonucu kontrol eder. Örnek: "30 °C'de kazak önerilmez."
3. **Sayfa testleri:** bir sayfayı sahte tarayıcıda açar, butonlara basar ve sonucu kontrol eder. Örnek: öneri sayfasında sıcaklığı değiştirip listeyi kontrol etmek, takvimde bir güne dokunup kombinin o güne yazıldığını görmek.
4. **Ölçüm/performans testleri:** hız ve liste kalitesi. Örnek: büyük gardıropta öneri hızlı mı, hızlandırma sonuçları değiştirdi mi.

## Dosyalar (konuya göre)

| Konu | Dosyalar (test sayısı) | Ne kontrol ediliyor |
|---|---|---|
| **Hava** | recommender (67), weatherFixes (26), weatherZones (18), rain (16), comfortAdvice (10), layering (6), comfortZones (6), dayWeather (5) | Sıcakta kazak yok, soğukta kaban zorunlu, bot, ince ceket bölgesi, yağmur ve gün içinde soğuma, kazağın üstüne ceket gerekmez, kullanıcının kendi sınırları, saatlik hava |
| **Renk** | colorHarmony (40), lookColors (27), colorExtraction (26), colorStyle (26), colorRules (17), palette (8), pickColor (6), colourGraded (5), formalStyle (5), colorLab (3) | Fotoğraftan renk bulma (k-means), renk aileleri, uyum türleri, zıt renk kuralı, açık-koyu kontrastı, look'un sevdiği renkler, pipetle renk seçme |
| **Look'lar ve türler** | userReport (48), looks (24), pairRules (18), reviewFixes (18), lookSelection (17), lookRules (13), statementRules (10), smartStyle (9), streetwearEveryday (7), goingOutMen (5), jorts (4) | Her look neyi yasaklıyor/seviyor, birlikte olmayan türler (eşofman + topuklu), dikkat çeken parça kuralı, senin ve arkadaşlarının bildirdiği durumlar (userReport) |
| **Puan** | patternLoad (22), styles (18), balance (13), explain (10), scoreLabel (8), silhouette (8), offStyle (7), styleSeparation (5), minimalCasual (4), occasions (4) | Puanların dağılımı (toplam 100), stile uymayan kombinin "Good" olamaması, desen yükü, fit/siluet, stillerin gerçekten farklı listeler vermesi, puanın açıklaması, eski spor/resmi etiket kuralı |
| **Çeşitlilik ve tazelik** | freshness (9), variety (8), rotation (7), shownMemory (4) | Uzun süredir giyilmeyen öne çıkar, aynı ceket/ayakkabı her kombinde olmaz, günden güne farklı liste, 14 günlük simülasyon |
| **Kişiselleştirme** | personal (21), personalK2 (12), personalK1 (11), dislikeScope (6) | "Worn"/"dislike"tan ne öğreniliyor, beğenmeme sebebinin neyi etkilediği, tek dokunuşun önerileri altüst etmemesi |
| **Fotoğraf ve tür** | typeGuess (23), photoCrop (10), tags (8), PhotoCrop (3), autoName (2) | Fotoğraftan tür tahmini kuralları (%70 eşiği), kırpma ekranı, zorunlu alanlar, otomatik ad |
| **Hız** | performance (7), cache (3) | Büyük gardıropta hız, hızlandırmanın sonucu değiştirmemesi, hava durumunun tekrar yüklenmemesi |
| **Sayfalar ve ekran** | suggest/page (40), noEmoji (23), outfits/create (4), outfitEdit (4), OutfitBoard (3), authGuard (3), laundry/page (3), outfits/page (3), calendar/page (2), register/page (2), laundry (1), settings/page (1), LookPicker (1), PhotoTips (1) | Öneri sayfası (hava, look, takvime ekleme), yeni kombin panosu, takvimde gün seçme, giriş kontrolü, kayıt, çıkış, çamaşır, sayfalarda emoji olmaması |

## Tezde nasıl anlatılır (kısa)

- Chapter 9.1'de: test türleri (yukarıdaki 4 madde), sayı, araç (Vitest, jsdom) ve 3-4 örnek senaryo.
- Önemli olan sayı değil, yöntem: "kural → önce başarısız test → kod → test geçer" ve "her kullanıcı bildirimi bir teste dönüştü".
- Savunmada sorulursa: bir test dosyasını açıp tek bir testi gösterebilirsin, örneğin `src/lib/weatherZones.test.ts` içindeki
  "everyday at -5 C picks boots over sneakers and loafers".
