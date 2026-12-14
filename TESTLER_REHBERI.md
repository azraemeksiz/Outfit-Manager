# Testler rehberi (tez ve savunma için)

Toplam: 660 test, 41 dosya (2026-12-14). Çalıştırmak: proje klasöründe `npm test`.

## Test nedir, neden var?

Bir test, kodun belirli bir durumda ne yapması gerektiğini yazan küçük bir programdır. Örnek:
"−5 °C'de Everyday seçiliyse ve gardıropta bot varsa, önerilen 10 kombinin hepsinde bot olmalı."
Test bu durumu kurar (sahte bir gardırop, sıcaklık, look), algoritmayı çalıştırır ve sonucu kontrol eder.
Sonuç beklenenle aynıysa test geçer (yeşil), değilse kalır (kırmızı).

Neden önemli:
- Bir kuralı değiştirince başka bir şeyin bozulup bozulmadığını saniyeler içinde görürsün (660 test ~15 saniye).
- Her hata önce bir testle "yakalandı", sonra düzeltildi. Test kaldığı sürece o hata geri gelemez.
- Tezde: "her değişiklik önce başarısız bir testle tanımlandı, sonra kod düzeltildi" diyebilirsin (Chapter 9.1).

Araç: **Vitest** (JavaScript/TypeScript test aracı). Sayfa testleri **jsdom** ile çalışır: gerçek tarayıcı açmadan sayfayı
sahte bir tarayıcıda açıp butonlara basar ve ekrandaki yazıları kontrol eder.

## Test türleri (bu projede)

1. **Birim testleri (unit tests):** tek bir fonksiyonu kontrol eder. Örnek: bir rengin hangi aileye girdiği, bir kıyafetin desen yükü.
2. **Senaryo testleri:** bütün öneri algoritmasını küçük bir gardıropla çalıştırır ve sonucu kontrol eder. Örnek: "30 °C'de kazak önerilmez."
3. **Sayfa testleri:** öneri sayfasını sahte tarayıcıda açar, sıcaklığı değiştirir, butona basar, listeyi kontrol eder.
4. **Ölçüm/performans testleri:** hız ve liste kalitesi. Örnek: büyük gardıropta öneri hızlı mı, hızlandırma sonuçları değiştirdi mi.

## Dosyalar (konuya göre)

| Konu | Dosyalar (test sayısı) | Ne kontrol ediliyor |
|---|---|---|
| **Hava** | recommender (73), weatherFixes (26), weatherZones (14), layering (6), comfortZones (6) | Sıcakta kazak yok, soğukta kaban zorunlu, bot, ince ceket bölgesi, kazağın üstüne ceket gerekmez, kullanıcının kendi sınırları |
| **Renk** | colorHarmony (40), colorExtraction (26), colorStyle (18), colorRules (17), lookColors (14), colourGraded (5), formalStyle (5), colorLab (3), pickColor (6), palette (8) | Fotoğraftan renk bulma (k-means), renk aileleri, uyum türleri, zıt renk kuralı, açık-koyu kontrastı, look'un sevdiği renkler, pipetle renk seçme |
| **Look'lar ve türler** | looks (24), lookRules (13), lookSelection (17), streetwearEveryday (7), smartStyle (9), statementRules (10), pairRules (9), userReport (48) | Her look neyi yasaklıyor/seviyor, birlikte olmayan türler (eşofman + topuklu), dikkat çeken parça kuralı, senin ve arkadaşlarının bildirdiği durumlar (userReport) |
| **Puan** | balance (9), offStyle (7), scoreLabel (1), patternLoad (15), silhouette (8), styles (18), styleSeparation (5), minimalCasual (1), occasions (16), occasionLook (8) | Puanların dağılımı (toplam 100), stile uymayan kombinin "Good" olamaması, desen yükü, fit/siluet, stillerin gerçekten farklı listeler vermesi |
| **Çeşitlilik ve tazelik** | freshness (9), variety (8) | Uzun süredir giyilmeyen öne çıkar, aynı ceket/ayakkabı her kombinde olmaz, 14 günlük simülasyon |
| **Kişiselleştirme** | personal (21) | "Worn"/"dislike"tan ne öğreniliyor, tek dokunuşun önerileri altüst etmemesi |
| **Fotoğraf ve tür** | typeGuess (23), photoCrop (9), tags (8) | Fotoğraftan tür tahmini kuralları (%70 eşiği), kırpma, zorunlu alanlar |
| **Hız** | performance (7) | Büyük gardıropta hız, hızlandırmanın sonucu değiştirmemesi |
| **Sayfa** | suggest/page.test (27) | Öneri sayfası: hava, look seçimi, ayarlara göre liste, sıcaklık değişince listenin yenilenmesi |

## Tezde nasıl anlatılır (kısa)

- Chapter 9.1'de: test türleri (yukarıdaki 4 madde), sayı, araç (Vitest, jsdom) ve 3-4 örnek senaryo.
- Önemli olan sayı değil, yöntem: "kural → önce başarısız test → kod → test geçer" ve "her kullanıcı bildirimi bir teste dönüştü".
- Savunmada sorulursa: bir test dosyasını açıp tek bir testi gösterebilirsin, örneğin `src/lib/weatherZones.test.ts` içindeki
  "everyday at -5 C picks boots over sneakers and loafers".
