# Kişiselleştirme nasıl çalışıyor? (2026-12-14)

Kısaca: Uygulama yapay zekâ modeli kullanmıyor. Senin bastığın butonları sayıyor. Her özellik için
"ne kadar seviyorsun" diye bir değer tutuyor ve bir kombine en fazla ±10 puan ekleyip çıkarıyor.
Bu puan, kuralların verdiği puanın (0-100) üstüne ekleniyor. Yani kurallar hâlâ başlangıç noktası,
senin geri bildirimin sonucu yavaş yavaş kaydırıyor.

Kod: `src/lib/personal.ts`. Testler: `personal.test.ts`, `personalK1.test.ts`, `personalK2.test.ts`.

## Hangi butona basınca ne oluyor?

| Ne yaptın | Ne öğreniliyor | O kombine ne oluyor |
|---|---|---|
| **I wore this today** | O look'ta: renk ikilileri (ör. lacivert+bej), parça türleri, fit (bol üst + bol alt gibi), desen seviyesi (düz / 1 desenli / daha fazla) | Takvime "giyildi" yazılır; tazelik (freshness) yüzünden birkaç gün geri düşer |
| **Takvim** | Giyildi işaretli kombin tam, günü geçmiş plan yarım ağırlıkla: renkler ve favori parçalar, bütün look'larda | Bugünün ve ileriki günlerin planı sayılmaz; "I wore this today" iki kez sayılmaz |
| **Favori parça** | Yakın zamanda yaklaşık 3 kez giyilen parça | Her look'ta küçük artı puan; 3. günden sonra yeniden öne çıkabilir |
| **Don't like → The colours** | Sadece o renk ikilisi eksi alır | O kombin (aynı üst + alt) bir daha hiç önerilmez |
| **Don't like → The style** | O look'ta türler, fit ve desen seviyesi eksi alır (renkler değil) | Bir daha önerilmez |
| **Don't like → Not for today's weather → Too cold / Too warm** | Zevk öğrenilmez; o günün sıcaklığı ve kombinde ceket/kaban olup olmadığı kaydedilir (K4) | Başka bir gün yine çıkabilir |
| **Don't like → One piece** | O parça, o üst+alt ile bir daha bir araya gelmez | Kart hemen o parçayı başka bir parçayla değiştirir |
| **Don't like → Skip** | "The colours" ile aynı | Bir daha önerilmez |

### Önemli: beğenmediğin renkler tamamen yasaklanmıyor
"The colours" dediğinde **sadece o kombin** bir daha çıkmaz. Aynı renkleri taşıyan **başka kombinler** yasaklanmaz,
sadece biraz puan kaybeder ve listede aşağı iner. Örnek: kırmızı tişört + sarı pantolon beğenmedin. O tişört-pantolon
ikilisi gider. Kırmızı bir gömlek + sarı etek ise yine çıkabilir, ama kırmızı+sarı artık eksi olduğu için daha az öne çıkar.

Tek bir renk ("sarı") ancak **iki farklı ikilide** aynı tepkiyi verdiysen öğrenilir. Örneğin sarı+siyah ve sarı+beyaz,
ikisini de beğenmedin. Tek bir kombinden "sarıyı sevmiyor" sonucu çıkarılmaz.

## Sayılar (neden böyle?)

- **Bir özelliğin değeri:** (artı − eksi) / (artı + eksi + 3). −1 ile +1 arasında.
  "+3" sayesinde bir şey birkaç kez görülmeden değeri fazla değişmez, yani tek dokunuş önerileri altüst etmez.
- **Beğenmeme 1.5 kat sayılıyor:** İnsanlar temiz olanı giyer, ama bir şeyi bilerek reddeder.
  O yüzden "beğenmedim" daha güçlü bir sinyal.
- **Unutma:** Her geri bildirimin etkisi 60 günde yarıya iner. 2 ay önceki tercih yarı, 4 ay önceki çeyrek kadar sayılır.
  Tarzın değişirse uygulama da değişir.
- **Puan iki yarıdan oluşuyor:** renkler ve tarz (tür + fit + desen). Toplam en fazla ±10 puan.
- **Geri bildirim yoksa:** kişisel puan 0'dır ve sadece kurallar karar verir (yeni kullanıcı).

## Nerede görürsün?
- Kartta, kişisel puanı artıdaysa "Close to what you usually wear." yazar.
- Kartta "Score details" → "Your taste +4" gibi.
- **Settings → What the app has learned about you:** "You like beige with navy",
  "In Streetwear you prefer loose on loose" gibi en güçlü 6 tercih.

## Henüz yapılmayanlar (karar bekliyor)

- **K3, gösterim dengesi:** Çok kez önerilip hiç seçilmeyen parçalar biraz geri düşer.
  Senin itirazın: "Parça genelinde mi? Çok genel bir kural olmaz mı?" Haklı bir soru. Önerilen çözüm şu:
  - Kural her look için ayrı uygulanır: "bu tişört Smart'ta 15 kez gösterildi, hiç seçilmedi".
  - Etkisi küçük olur (en fazla −3 puan). Parça yasaklanmaz.
  - Sayım 30 günde sıfırlanır.

  Böylece bir parça bir look'ta geri düşse bile başka look'larda etkilenmez.
- **K5, ilk gün:** Kendi gardırobundan çiftler gösterir, "hangisi daha sen?" diye sorar. Atlanabilir.

## Bilgisayarda deneme modu (sadece `npm run dev` ile, telefondaki sürümde yok)
- `http://localhost:5177/suggest?rainIn=3`: 3 saat sonra yağmur başlıyormuş gibi davranır.
  Şemsiye uyarısı ve "Rain today (from the forecast)" görünmeli. Yağmurluğun öne gelmeli.
- `http://localhost:5177/suggest?colderIn=2&colderTo=8`: 2 saat sonra hava 8°C'ye düşüyormuş gibi davranır.
  "It gets colder: 8°C at ..." uyarısı çıkmalı.
- İkisi birlikte de olur: `?rainIn=3&colderIn=2&colderTo=8`
- Not: konum izni vermen gerekir, çünkü deneme modu gerçek hava verisinin üzerine yazıyor.

## K4: sıcaklık hissin (YAPILDI)
"Too cold / Too warm" cevapların sıcak/soğuk sınırlarını değiştirme önerisine dönüşür. Kural şöyle:
- Son 60 günde **aynı yönde en az 2 gün** olmalı. Tek bir gün yetmez.
- O gün kombinde ne vardı, ona bakılır:
  - Ceketsiz ve üşüdün → ince ceket sınırı o dereceye çıksın.
  - İnce ceketle üşüdün → kaban daha erken başlasın.
  - Kabanla terledin → kaban daha geç başlasın.
  - Ceketle terledin → ince ceket sınırı aşağı insin.
  - Ceketsiz terledin → "sıcak" sınırı aşağı insin.
- Öneri sayfasında bir kutu çıkar, örneğin "2 times you said you would be cold without a jacket. Take a light jacket up to 21°C (now 18°C)?"
  "Yes, change it" ya da "Not now" dersin. **Ayar asla kendi kendine değişmez.**
- Neden "ceket giydiğin günler" değil? Giydiğin kombini zaten uygulama kendi sınırlarına göre öneriyor.
  Onu saymak uygulamanın kendi kararını ölçmek olurdu. Senin "üşürdüm / terlerdim" demen gerçek bilgi.

## Senin sorun: renk beğenmeyince ne oluyor?
Sadece o kombin (o üst + alt) bir daha çıkmaz. Aynı renk ikilisine sahip başka kombinler **yasaklanmaz**, sadece puan kaybeder.
Renkler adıyla öğrenilir: kırmızı, bordo, açık kırmızı hepsi "kırmızı" sayılır. Yani "benzer" renkler de etkilenir, ama sadece puan olarak.
