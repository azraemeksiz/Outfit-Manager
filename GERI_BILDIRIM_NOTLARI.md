# Geri bildirim notları (kullanıcı deneyimi ve arkadaşların önerileri)

Başlangıç: 2026-12-14. Hepsi uygulamayı kullanırken ve arkadaşlara gösterirken çıktı.
Kural: her madde tek tek ele alınır; kod değişikliği onaydan sonra, önce test yazılır.
Durum: AÇIK = konuşulmadı, ONAY BEKLİYOR = öneri hazır, YAPILDI.

## M. 2026-12-16 (deploy günü)

**Yapıldı (hepsi yayında, https://outfit-manager-chi.vercel.app):**
- Deploy: Vercel; Supabase URL ayarları; e-posta onayı şimdilik kapalı (kayıt olan doğrudan giriyor).
- Giriş yapmamış kullanıcı login sayfasına gidiyor; Settings'te hesap e-postası ve Sign out.
- Ana ekran ve sekme ikonu: yeşil askı (manifest'te eski mavi ve eski açıklama kaldırıldı).
- Alt menü daha büyük ve daha yukarıda.
- New outfit: parçalar beyaz panoya ekleniyor, × ile çıkarılıyor, emoji ve sürükle-bırak yok.
- Add to Calendar: Today / Tomorrow / önümüzdeki 7 gün tek dokunuş; "Another date" kombini kaydedip takvimi açıyor, orada güne dokunarak planlanıyor.
- Look'lar 3 sütunlu ızgarada (yana kaydırma yok).
- Kırpma ekranı uzun fotoğrafı ekrana sığdırıyor (alt kenar telefonda görünüyor).
- Ekleme sayfasında fotoğraf ipuçları (tek parça, düz zemin, mankensiz mağaza fotoğrafı, sonra kırpma).
- Sayfalarda emoji yok (çizgi ikonlar); login başlığı Outfit Manager.
- Beğenmeme sorusu: "Your answer shapes the next suggestions."
- Kullanılmayan kod ve testleri temizlendi (eski occasion etiketi puanlaması, /wardrobe/new); eski belgeler docs/archive/.

**Açık:**
- M1 **Renk öğrenmesi çok genel.** Renk adları (kutular) yerine Lab renk uzaklığıyla benzerlik; formül (3) aynı kalır, L ve D benzerlik ağırlıklarıyla sayılır. Karar bekliyor (hocaya da sorulabilir).
- M2 **"The colours" deyince hangi parçanın rengi?** "Which colour?" sorusu: tek parça seçilirse sadece onun renk ikilileri; "All together" bugünkü gibi. M1 ile birlikte.
- M3 **Geri bildirimler geri alınamıyor** (Undo sadece kart açıkken). Settings'te son geri bildirimler listesi, satır satır silme ("Start over" istenmiyor).
- M4 **Toplu yükleme:** çoklu fotoğraf seçimi + kontrol ekranı + "Add all". Onay bekliyor.
- M5 **Otomatik addan rengi çıkarmak** ("Knit", "Knit 2"); renk algılama kalır. Onay bekliyor.
- M6 **Mankenli mağaza fotoğrafı:** arka plan kaldırma kişiyi de tutuyor. Cloudinary `e_extract:prompt_<tür>` (75 dönüşüm, yükleme anında değil adres üzerinden). Hesapta tek fotoğrafla deneme onayı bekliyor.
- M7 **Türkçe dil desteği** (anne için): 1-2 günlük iş; hocaya Türkçe konuşan katılımcı sorulacak. Ara çözüm: Chrome'un çevirisi.
- M8 Cloudinary kotası: Free 25 kredi/ay, 1 kredi = 1000 dönüşüm, arka plan kaldırma 75 dönüşüm → ~330 fotoğraf/ay (depolama ve gösterim de aynı krediden). Kullanıcı çalışmasından önce panelden bakılacak.
- M9 README gerçek proje açıklamasıyla yazıldı (2026-12-16).

## A. Algoritma hataları (kullanıcıda görüldü)

1. **Kışın bot önermiyor.** YAPILDI (dal stage-v5-weather-zones, DECISIONS.md §9)
   - Ölçüm (182 parçalık sentetik gardırop, 4 bot): -5, 3 ve 10 °C'de Everyday ve Streetwear 10/10 spor ayakkabı,
     Smart ve Minimal 10/10 loafer; bot yalnızca Going out'ta (look'un sevdiği tür olduğu için).
   - Sebep: ayakkabı seçiminde look farkı (sevilen 1, nötr 0,6: fark 0,4) hava farkından (yarım ağırlık, 1 - 0,7: fark 0,15) büyük.
     Soğuk filtresi spor ayakkabı ve loafer'ı elemiyor.
   - Öneri: "gerçek soğuk" bölgesi (örneğin 5 °C ve altı): bot öne geçer, spor ayakkabı/loafer geriye düşer ama yasak değil
     (bot yoksa yine önerilir); botu yasaklayan look'ta (Formal) değişiklik yok.

2. **Baharda ince ceket kısmı garip.** YAPILDI (üç kişisel eşik, look'a göre ceket; DECISIONS.md §9). Kullanıcının ayarı: soğuk 11, sıcak 17. Ara derecede ince ceket şu an öneriliyor (çalışıyor).
   - Ayarlardaki ince ceket kaydırıcısı 9d81d2f'de kaldırıldı: sınır artık otomatik = soğuk+5 (sıcak eşiğini geçmez), ayarlarda bölgeler yazı olarak gösteriliyor.
   - 11/17 ile: 11 altı yalnız kaban/şişme mont + tişört/etek yok; 11-16 ince ceket; 16-17 ceketsiz; 17 üstü 'sıcak' (kazak/hırka-hoodie yok); kazak 13 °C'den itibaren puan kaybediyor (sıcak-4).
   - Kod: soğuk eşiğinin altında (varsayılan 15 °C) yalnızca kaban veya şişme mont sayılıyor; kot/deri ceket, hırka eleniyor;
     tişört, etek, elbise, babet, sandalet de eleniyor (kış etiketi yoksa). 12 °C'lik bahar gününde kaban önerilir.
   - Öneri: araya "serin" bölge (örneğin 5 °C ile soğuk eşiği arası): her ceket yeter, altına tişört olur;
     kaban/şişme mont yalnızca gerçek soğukta zorunlu. Madde 1 ile aynı kök: soğuk tek eşikle ayrılıyor.

2b. **Liste kısalıyor, bazen tek kombin; aynı puanlı ama başka ceketli/tişörtlü kombin kayboluyor.** İNCELENİYOR
   - Tasarım gereği: her üst+alt çifti için yalnızca EN İYİ tek ceket ve tek ayakkabı seçiliyor; aynı kombinin başka ceketli hâli ayrı öneri olmuyor.
   - Tasarım gereği: bir look seçiliyken bir üst/alt/elbise listede önce 1 kez, liste kısa kalırsa en fazla 3 kez çıkabiliyor (MAX_OUTFITS_PER_PIECE).
   - Muhtemel hata: liste seçildikten SONRA ceket/ayakkabı döndürülüyor (rotateSidePieces) ve look'a uymayan kombinler tekrar eleniyor (suitsLook),
     ama yerine yenisi konmuyor. Sentetik küçük gardıropta 10 yerine 9 kombin çıktı. Gerçek gardıropta Smart gibi çok şey eleyen look'larda tek kombine düşebilir.
   - Gerekli: kullanıcının gerçek örneği (ekran görüntüsü, sıcaklık, look).

2c. **Smart'ta blazer + tişört kombinleri kötü.** İNCELENİYOR
   - Sebep: plan v4 kararı "Smart'ta düz tişört nötr, izinli" (yasak değil); blazer Smart'ın sevdiği tür, o yüzden tişört + blazer "Smart" sayılıyor
     (bir ana parçanın sevilen tür olması yetiyor).
   - Sentetik gardıropta 17 °C Smart listesinde tişört + etek + hırka/kaban 94-ye kadar çıktı (blazer'ı tekrar üretemedim; gerçek örnek gerekli).
   - Seçenekler: tişört Smart'ta geriye itilsin (sneaker gibi: sadece başka şey yoksa), ya da tamamen dışlansın.

   - Kullanıcının isteği: hiçbir parça çok sık çıkmasın, ama bir kez çıkıp diğer kombinlerin önüne de geçmesin; diğer pantolonlar vb. de önerilsin (dengeli dağılım).

## B. Özellikler

3. **Laundry (kirli/temiz).** ONAY BEKLİYOR
   - Puanlamayı etkilemez: kirli parçalar puanlamadan önce elenir (filtre).
   - Sorun: kullanıcı temize çekmeyi unutur, parça bir daha önerilmez (arkadaş geri bildirimi).
   - Seçenekler: (a) kirli parça N gün sonra kendiliğinden temize döner (ayar, varsayılan 3 gün);
     (b) "Hepsi temiz" butonu; (c) "giydim" deyince parça varsayılan olarak kirli sayılmaz.
     Ya da laundry tamamen kaldırılır. Arkadaş fikri: 10 gün sonra bildirim (future work olabilir).

4. **Freshness (tazelik).** Karar: kalıyor (önerildi). Son giyilme tarihine bakar, laundry'den bağımsız;
   kimse "worn" demezse herkes 0,8 alır, zararı yok. Toplam puanın 10'u.

5. **İnternetten kıyafet ekleme.** İPTAL (2026-12-14 kullanıcı kararı: şimdilik dursun, future work)
   - Kolay: ürün görselinin linkini yapıştır, Cloudinary linkten yükler, arka plan silme + renk + tür tahmini aynen çalışır (~yarım gün).
   - Zor: ürün sayfası linkinden bilgileri otomatik çekmek (sunucu yok, siteler engelliyor) → future work.
   - Şimdi de mümkün: ürün görselini telefona kaydedip yüklemek.

6. **Öneri kartında renk kutuları.** AÇIK (arkadaş önerisi)
   - Kartın altında kombinin renkleri (en fazla 4) küçük kutular hâlinde, hangi renkler olduğu görünsün.

7. **Daha güçlü kişiselleştirme (yapay zekâ modeli kullanmadan ama basit de olmasın).** ÖNCELİKLİ (kullanıcı: kesinlikle lazım)
   - (2026-12-16) `outfit_feedback` tablosu Supabase'de var, RLS açık; worn/dislike kaydediliyor.
   - Yeni fikir (kullanıcı): "bu tişörtü bu kombinle beğenmedim, başka tişört öner" = kombinin tek parçasını değiştirme/beğenmeme.
   - Şu an: "worn" ve "dislike" geri bildiriminden renk çiftleri ve look içindeki türler öğreniliyor
     (büzülmeli oran, k = 3, en fazla ±10 puan; `src/lib/personal.ts`).
   - Konuşulacak: neler öğrenilsin (siluet/fit tercihi, desen, sık seçilen look, renkler, saat/mevsim),
     ne kadar hızlı, kullanıcıya "bunu öğrendim" diye gösterilsin mi.

8. **Cold start: ilk açılışta kişiselleştirme.** AÇIK
   - Fikir: ilk açılışta "hangilerini beğendin" (örnek kombinler) veya stil seçimi; birkaç kıyafet yükleyerek başla.
   - Eski plan (Aşama 7): 1-3 stil kartı + 8-12 örnek kombin beğen/beğenme, atlanabilir, 1 dakikadan kısa;
     sonuçlar madde 7'deki kişisel tercihin başlangıç değeri olur.

9. **Aksesuar.** İPTAL (kullanıcı kararı: uygulamada olmayacak).

10. **Arayüz yeniden tasarım.** YAPILDI (2026-12-15/16: sade tasarım, emojiler kaldırıldı, bkz. M)
    - Hedef: sade, Whering gibi değil, pembe/kadınsı ve "yapay zekâ yapımı" görünümden uzak.
    - Şu an: 118 yerde pembe, emojiler, çok yuvarlak köşeler, seçilmemiş yazı tipi.
    - Plan: 2-3 tarz örneği (A editoryal siyah-beyaz, B nötr + tek vurgu, C tek renk/fotoğraf öne çıkar), seçilir,
      ayrı dalda 2-3 günde uygulanır; tezin ekran görüntüleri bundan sonra alınır.

## C. Anlamam gerekenler (savunma için)

11. Renk teorisi uygulamada tam olarak nasıl işliyor (iki katman: genel kurallar %40 + look'un renk karakteri %60).
12. k-means nedir, renk tespitinde nasıl kullanılıyor.
13. Tür tahmini modeli (FashionCLIP) uygulamaya nasıl entegre edildi.
14. Öneri algoritması adım adım (filtreler, puanlar, look'lar, sınırlar).
→ Hepsi için Türkçe "uygulama nasıl çalışıyor" rehberi hazırlanacak.

## D. Tez

15. Taslak: `Desktop/Tez.docx` (okunacak, kaynak kontrol listesi istenebilir). Hoca görüşmesi: çarşamba 2026-12-16.
16. Yukarıdaki her değişiklik tezin Phases bölümüne "kullanıcı geri bildirimiyle değişen tasarım" olarak eklenecek;
    yapılmayanlar Further developments'a.

## E. Hava ve kişisel eşikler (2026-12-14 kullanıcı kararları)

17. **Eşikler tamamen kişiye özel olsun, sabit derece yok.** İnsanlar aynı sıcaklıkta aynı üşümüyor.
    - İnce ceket sınırı yine kullanıcı ayarı olsun (kaydırıcı geri gelsin); "soğuk + 5" gibi sabit bir değer kullanılmasın.
      Tezde de "C+5" yazan yerler (veri modeli / hava tablosu) buna göre düzeltilecek.
    - "Gerçek soğuk" için sabit 5 °C önerisi REDDEDİLDİ: sınırı kullanıcının kaban eşiği belirler.
18. **Mantık (kullanıcının tarifi):**
    - Bahar (~17 °C): tişört + ince ceket ya da ince kazak. Tişört üstüne kaban OLMAZ.
    - Kış (4-5 °C altı, kişiye göre): kaban/mont, altına kat (içlik), bere; bot. Soğukta spor ayakkabı önerilmemeli (ayak donar).
    - Kat/içlik ve bere uygulamada parça olarak yok (aksesuar iptal): kartta "içlik ve bere al" gibi bir not olabilir (tayt notu gibi).
19. **Saatlik tahmin:** önümüzdeki 2-3 saatte hava kullanıcının eşiğinin altına düşecekse "Hava soğuyacak, ceket almak ister misin?" notu
    ve/veya ceketi o düşük sıcaklığa göre seçmek. Open-Meteo saatlik veri zaten çekiliyor (bugünün saatlik hissedilen sıcaklığı).
20. **Erkek kullanıcılara uygun mu?** Kontrol edilecek: erkek gardırobuyla (etek/elbise/topuklu yok) her look'ta mantıklı liste çıkıyor mu,
    özellikle Going out (sevdiği türler: dressy-top, skirt, heels...). Sentetik erkek gardırobuyla ölçülecek.
21. **Look'a göre ceket.** YAPILDI (kullanıcı: Everyday'de deri ceket yok, Streetwear'de kaban hiç yok). Şu anki dış giyim türleri: blazer, uzun kaban (coat), şişme mont, kot ceket,
    deri ceket, hırka. Eksikler: trençkot/ince kaban, ince ceket (bomber/rüzgarlık/spor ceket).
    Bulgular: Sport'ta ince ceket bölgesinde izinli hiçbir ceket yok (sadece şişme mont izinli); uzun kaban "spring-fall" etiketli olduğu için
    ince ceket bölgesinde tişört üstüne çıkabiliyor (kullanıcı: tişört üstüne kaban olmaz).

## F. Kişiselleştirme tasarım taslağı (2026-12-14, konuşuluyor, onay yok)

Şu an (personal.ts): "worn" ve "dislike" → renk çiftleri + look içindeki türler; (artı - eksi) / (artı + eksi + 3); en fazla ±10 puan.
Eksikleri: zamanla eski tercihler unutulmuyor; fit, desen, sıcaklık hissi öğrenilmiyor; kullanıcı ne öğrenildiğini göremiyor;
gösterilip giyilmeyen kombinler hiç sayılmıyor; tek parça değiştirme yok; ilk gün hiçbir şey bilinmiyor.
Önerilen adımlar (her biri ayrı onay):
- K1 [YAPILDI 2026-12-14, stage-v6-personal] Öğrenmeyi güçlendir: zamanla azalan ağırlık (eski geri bildirim yavaş unutulur), kural tablosu başlangıç (önsel) değeri olur,
  fit/siluet ve desen tercihi de öğrenilir; "Senden öğrendiklerim" ekranı (açıklanabilirlik).
- K2 [YAPILDI 2026-12-14, stage-v8, beğenmeme sebebiyle birlikte] "Bu parçayı değiştir": kartta bir parçaya dokun → aynı kombin başka üst/alt ile; o parça-o eş çifti hafif eksi sayılır.
- K3 [YAPILMADI] Gösterim dengesi: her gün gösterilen kombinler kaydedilir; çok gösterilip seçilmeyen parça biraz geri, hiç gösterilmeyen biraz öne.
- K4 [YAPILMADI] Sıcaklık hissini öğren: kullanıcı sınırının üstünde sık ceket giyiyorsa "ayarını 20 °C yapalım mı?" önerisi (otomatik değiştirmez).
- K5 [YAPILMADI] Cold start: ilk ~10 parçadan sonra kendi gardırobundan 6-8 kombin çifti "hangisi daha sen?" → başlangıç tercihleri; atlanabilir.

## G. 2026-12-14 yeni notlar
- G1 [YAPILDI, stage-v7-rain] Yağmur: "Raincoat" türü; tahminde önümüzdeki 12 saatte %50+ yağmur → yağmurluk/trençkot önce,
  ceket gerekmeyen ılık günde de yağmurluk; soğukta kaban kalır. Sayfada "☔ şemsiye al" + elle "Rain today" kutusu.
  Aynı saatlik veriden "🌡️ X saatte Y°C'ye düşüyor, ceket/kaban al" uyarısı (E19 da böylece yapıldı).
- G2 [YAPILDI, stage-v8-dislike-reasons; SQL: 20261214_feedback_reason.sql] Beğenmeme sadece rengi öğreniyor (sebep bilinmediği için). Öneri: beğenmeyince tek dokunuş sebep
  (Renkler / Şu parça / Tarzı / Hava) → sadece o öğrenilir; "Şu parça" = K2 parça değiştirme. Sırada.
- G3 Desen sadece Solid/Patterned. Öneri: desen türü (düz, çizgili, ekose, çiçekli, puantiye, baskılı, hayvan), desen
  uyum kuralları, kişiselleştirmede desen türü öğrenme. DB kolonu gerekir (SQL). Sonra.
- G4 Takvimde bir güne tek kombin (aynı güne eklenen eskisinin yerine geçiyor). Kullanıcı emin değil; ör. gündüz/akşam
  iki kombin olabilir mi? Karar bekliyor.
- G5 (2026-12-14, kullanıcı denedi) "One piece" değiştirme çalışıyor ama seçim alanı küçük kalmış (küçük yazılı düğmeler).
  UI yeniden tasarımında (B10) büyütülecek: parça fotoğraflarıyla seçme, daha büyük dokunma alanı. Tekrar bakılacak.

## H. Durum özeti (2026-12-14 akşam)
Yapıldı ve tezde (Tez.docx, 49 sayfa): K1 öğrenme (unutma, fit/desen, "öğrendiklerim"), K2 + beğenmeme sebebi + tek parça değiştirme,
yağmur/şemsiye/soğuma uyarısı (G1), kartta puan yerine cümleler. Tezde: 2.1, 5.2, 6.1, 6.3, 6.10 (yeni tablo), 7.9 (yeni aşama), 8.2, 8.3, 9.1, 10.1-10.3, 11.
Kalan kişiselleştirme: K3 gösterim dengesi, K4 sıcaklık hissi önerisi, K5 cold start (tezde 10.3 "further developments" olarak yazıldı;
yapılırsa oradan 6.10/7.9'a taşınır). Diğer açık: G3 desen türleri, G4 günde birden fazla kombin, G5 parça seçimi küçük, B10 UI, deploy.

## I. 2026-12-14 gece notları
- I1 [YAPILDI] Sport'ta yağmur yokken yağmurluk geliyordu (Sport'un izin verdiği tek ceket oydu). Artık yağmurluk SADECE yağmurda.
- I2 [YAPILDI] Bilgisayarda deneme modu: /suggest?rainIn=3 ve ?colderIn=2&colderTo=8 (sadece npm run dev).
- I3 Kişiselleştirmenin nasıl çalıştığı: KISISELLESTIRME_NASIL.md. K3 için kullanıcının itirazı ("parça genelinde çok genel olmaz mı")
  → öneri: look başına, küçük etki (en fazla −3), 30 günde sıfırlanır. Karar bekliyor.
- I4 [YAPILDI 2026-12-14] Outfits sayfası: kaydedilmiş/beğenilmiş bir kombinde tek parçayı (ör. ceketi) değiştirebilmek. Öneri: kombin kartında
  parçaya dokun → aynı kategoriden uyan parçalar listelenir (öneri sayfasındaki swapPiece ile aynı mantık) → kaydet. Karar bekliyor.
- I5 [YAPILDI] Kontrol ajanının bulguları (reviewFixes.test.ts, 8 test) düzeltildi:
  1) Ayarlar'daki "öğrendiklerim" listesi stil beğenmemelerini "prefer" diye gösteriyordu → artık "do not like".
  2) Elbisede "One piece" elbiseyi her yerden siliyordu → artık sadece o ayakkabı/ceketle.
  3) Tek renk (ör. "kırmızı") eski beğenmemelerde unutulmuyordu → artık o da 60 günde yarıya iniyor.
  4) Kaban yokken kart "Right for 5°C" diyordu → artık demiyor.
  5) "X gündür giymedin" günün saatine göre 1 fazla çıkabiliyordu → takvim günü sayılıyor.
  6) "I wore this today" sonrası kart hâlâ "hiç giymedin" diyordu → düzeldi.
  7) Parça değiştirince eski kombinin notları (içlik giy, takvime kaydedildi) kalıyordu → yeni kombine göre.
  8) Yağmur/soğuma uyarısı gece yarısından sonrasına (yarına) bakıyordu → sadece bugünün kalanı.
  Ek: "Rain today" kutusuna "Use the forecast again" düğmesi.
  Açık kalan (küçük): parça değiştirmenin geri alınması yok; SQL çalışmadan önce verilen "one piece"/"weather" sebepleri
  sayfa yenilenince "renk" sayılıyordu (SQL artık çalıştırıldı, sorun yok).

## J. 2026-12-14 gece kararları
- J1 K3 (gösterilip seçilmeyen parça) ŞİMDİLİK ATLANDI. Kullanıcı: "belki giymeye fırsat olmadı". Sonra bakılacak.
- J2 Sırada K4 (sıcaklık hissi önerisi). Onaylandı.
- J3 [YAPILDI] Yağmur: önümüzdeki 7 saat, gece yarısını geçse de (23:00'te 02:00'deki yağmur görünür). Kutu: "Rain in the next hours".
- J4 [YAPILDI] Parça değiştirmede "Undo" düğmesi.
- J5 [YAPILDI] Outfits sayfasında "Edit": parçaya dokun → aynı türden uyanlar en iyi eşleşme önce (Everyday gibi değerlendirilir,
  hava yok) → değiştir / ceket-ayakkabı çıkar → Save. Çamaşırdakiler en sonda, işaretli.
- J6 Kart notları (içlik, katman, kaban vb.) tekrar gözden geçirilecek.
- J7 İkinci ajan: uygulamayı yeni kullanıcı gibi baştan kullanıp algoritmayı inceliyor (kadın, erkek, küçük gardırop; Aralık ve Nisan).
- Renk beğenmeme sorusu (kullanıcı): sadece o kombin gizlenir; aynı/benzer renkler (aynı renk adı, ör. tüm kırmızılar) puan kaybeder ama yasaklanmaz.

## K. K4 ve ikinci ajanın bulguları (2026-12-14 gece)
- K4 [YAPILDI, SQL: 20261215_feedback_feel.sql] "Not for today's weather" → "Too cold / Too warm / Something else".
  O günün sıcaklığı ve kombinde ne vardı (ceket yok / ince ceket / kaban) birlikte kaydedilir. Son 60 günde aynı yönde 2 gün olursa
  öneri sayfasında "Take a light jacket up to 21°C (now 18°C)?" → "Yes, change it" / "Not now". Ayarı kendi kendine değiştirmez.
  (İlk plan "sınırın üstünde ceket giyiyorsan" idi; uygulama zaten kendi kuralıyla önerdiği için bu sinyal döngüsel olurdu, değiştirildi.)
- Ajan 2: uygulamayı 3 gardıropla (kadın 39, erkek 25, başlangıç 8 parça) Aralık ve Nisan'da ~3 hafta kullandı. Çökme yok.
  [DÜZELTİLDİ] Kart "Every piece suits X" bir parça sadece nötr olsa bile, ayrıca Maximalist/Indoor'da hep diyordu.
  KARAR BEKLEYENLER (kullanıcının fark edeceği sırayla):
  A1 Bir beğenmeme kombini HER look'tan ve SÜRESİZ kaldırıyor. Başlangıç gardırobunda Everyday 10 gün tek kombine düştü.
     Elbisede daha sert (anahtar sadece elbise). Kart "in this look" diyor ama tüm look'larda geçerli. Öneri: gizleme sadece o look'ta
     + birkaç haftada (ör. 30 gün) biter; elbisede "elbise + o ceket/ayakkabı". Boş liste mesajı kendi beğenmemelerini söylemeli.
  A2 Türü olmayan (eski) parçalar hiç önerilmiyor ve öneri sayfası bunu söylemiyor. Öneri: nötr say + "türünü seç" uyarısı.
  A3 Sıcak günde kazak hâlâ 1. sırada (21-22°C). Botlar ve kışlık parçalar sadece sıcak sınırının (24) üstünde eleniyor.
     Öneri: kazak/bot sıcak sınırının birkaç derece altından itibaren daha güçlü geri.
  A4 Gerekirken ceket yok: kışlık işaretli flanel gömlek "kalın üst" sayılıyor → 15°C'de ceketsiz; yağmurda kazak üstüne yağmurluk yok;
     ceketi olmayan gardıropta 11-12°C'de uyarı yok.
  A5 Soğukta topuklu: -2°C ve 6°C'de "örgü elbise + mont + topuklu"; Going out 2°C'de 10'un 4'ü topuklu. (Ayakkabı rotasyonu en fazla 4.)
  A6 Aynı parçalar dönüp duruyor: her giyim zevk olarak öğreniliyor, ~10 günde +6/+7; "Close to what you usually wear" her kartta.
     Öneri: giyimin zevk etkisini azalt / üst sınır; o cümleyi sadece güçlü olunca göster.
  A7 "Öğrendiklerim" listesi havanın zorladığı montları zevk sanıyor ("In Smart you often wear: long coat"). Bordo "kırmızı" sayılıyor.
  A8 Erkekler için Going out zayıf (favori türler çoğunlukla kadın: dressy-top, etek, topuklu); Going out'ta şort izinli;
     Streetwear her deseni seviyor (çiçekli bluz 1. sırada). Erkek için "şık üst" türü (polo, ince triko) düşünülebilir.
  A9 Kışlık etiketi olmayan elbise/etek 11°C altında hiç çıkmıyor (içlikle bile). Başlangıç gardırobunda Going out hep boş.
  A10 Denim ceket + aynı mavi jean (double denim) sık 1. sırada: kabul mü?

## L. 2026-12-14 — çeşitlilik ve kontrol ajanı

Yapılanlar:
- Beğenmeme sebebine göre etkili: "style" sadece o look'ta, "colours" ya da sebep verilmezse her look'ta. Hepsi 30 gün sonra biter.
- Çeşitlilik:
  - Favori kombin en fazla +5 puan alır.
  - Dün ve evvelsi gün ilk 3 kartta olan parçalar bir adım geri düşer. Bu hafıza her look için ayrı tutulur.
  - 4. karttan sonra en fazla 2 "uzun süredir giymediğin" kartı çıkar.
- Sadece kazak ve hoodie ceketsiz geçer. Flanel gömleğe ceket gelir. Yağmurda kazağın üstüne yağmurluk gelir.
- Türü eksik parçalar Suggest sayfasında listelenir.
- Öğrenmede renkler ayrıldı: bordo / kırmızı, açık mavi / mavi, hardal / sarı...
- Jort türü (denim-shorts) eklendi.
- Going out'a örgü kazak eklendi. Chino ve loafer eklenip geri çıkarıldı, ajan bunun topuklu ayakkabıyı kenara ittiğini buldu.
- Soğukta etek denendi ve geri alındı: kaban havasında yine sadece winter etiketli etek ve elbiseler çıkıyor.

Kontrol ajanı, 60 günlük simülasyon, önce → sonra:
- 30 günde kart 1'de farklı parça sayısı: kadın 15 → 20, erkek 11 → 16.
- Kart 1'in bir önceki günle aynı parçayı paylaştığı günler: kadın 14/59 → yaklaşık 1/59, erkek 23/59 → yaklaşık 4/59.
- Hiç ilk 3'e girmeyen parçalar: kadın 7–10 → 5–7 (33 parçadan), erkek 3 → 1 (20 parçadan).
- Favori parça hâlâ 3–7 günde bir geri geliyor.
- Etkinin çoğu "dün öndeydi, bugün geri düşer" kuralından geliyor.

Açık kalanlar (düşük öncelik):
- Eklenen kartlar bir parçanın 3 kombin sınırını aşabilir.
- Külotlu çorap yazısı −5 °C'de de "Cool day" diyor.
- Jort Indoor'da yok.
- Türü eksik parçalar sayılırken kirli parçalar sayılmıyor.

Bekleyen karar:
- Hava durumu gelmezse ne olacak? Şu an hava kuralları tamamen kapanıyor. Öneri: "Soğuk / Serin / Ilık / Sıcak" diye tek dokunuşla sormak; sıcaklığı elle sayı olarak girme alanı sadece test modunda kalır.
