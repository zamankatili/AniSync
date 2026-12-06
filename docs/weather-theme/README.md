# Hava durumuna göre tema — detaylı plan bölümleri

> **Durum güncellemesi:** Uygulama `e554f82` ile tamamlandı; bu klasördeki spekler
> tarihsel referans olarak korunmaktadır.

*Durum: **plan detaylandırma tamamlandı; uygulama bilinçli olarak beklemede.**
Kaynak plan: [`docs/seasonal-ambience.md`](../seasonal-ambience.md) (mevsimsel ambiyans,
17 Kasım 2026'da `59fcbcc` ile uygulanıp yayınlandı). Bu klasör, o planın bölümlerinin
kodla doğrulanarak detaylandırılmış hâlidir; **kod değişikliği içermez.**

## Önemli başlangıç notu

Bulunan plan aslında **zaten yayında**: mevsim + gün fazına göre sabit ton,
parçacıklar (kar/taç yaprağı/yaprak/toz/ateş böceği) ve seyrek sentetik ses
vurguları (15/27/45 dk) çalışıyor; konum izni, IP tabanlı konum ve hava durumu
servisi bilinçli olarak yok. Dolayısıyla bu detaylandırma iki amaçlı:

1. Mevcut uygulamanın plan-belge ↔ kod uyuşmazlıklarını tespit etmek.
2. Bir sonraki faz olan **gerçek hava durumuna göre tema** için uygulama öncesi
   hazır bir spek sunmak (karar ve uygulama onayı ayrıca verilecek).

## Bölüm haritası

| Bölüm | Dosya | Kapsam |
| --- | --- | --- |
| 1 | [01-season-engine.md](./01-season-engine.md) | Mevsim/faz motoru: 16 hücreli mevsim×faz matrisi, 5 palet (tam hex/RGBA), yoğunluk kümesi `{0.45, 0.6, 0.85, 0.9, 1.1}` |
| 2 | [02-visual-layer.md](./02-visual-layer.md) | Görsel katman: mod kapısı, sabit ton, canvas parçacık yaşam döngüsü, DPR/parçacık formülü, performans bütçesi |
| 3 | [03-audio-and-schedule.md](./03-audio-and-schedule.md) | Sentetik ses + vurgu saati: 15/27/45 dk taban, ±%20 sapma, uyku telafisi, ses tavanları, ses kilidi kapı matrisi |
| 4 | [04-store-and-control-ui.md](./04-store-and-control-ui.md) | Tercih deposu (fail-closed) + kontrol paneli UX + i18n: 38 anahtarın tamamının kullanım envanteri (21 literal + 17 dinamik genişleme) |
| 5 | [05-privacy-and-paused-routes.md](./05-privacy-and-paused-routes.md) | Gizlilik/dürüstlük sözleşmeleri, duraklatılan rotalar, görünürlük, erişilebilirlik, kenar durumları |
| 6 | [06-tests-qa-and-next-steps.md](./06-tests-qa-and-next-steps.md) | Test/QA haritası (31 test doğrulandı), boşluklar, **gerçek hava durumu fazı seçenek analizi ve önerisi** |
| 7 | [07-audio-effects.md](./07-audio-effects.md) | **Hava sesi efektleri:** yağmur/rüzgâr/deniz dalgası yatakları, cırcır/kuş/martı vurguları, sentez tarifleri, karışım kuralları |
| 8 | [08-visual-effects.md](./08-visual-effects.md) | **Dinamik görsel efektler:** kar/yağmur/yaprak/ateş böceği modelleri, sis katmanı, esinti (`GustState`) arayüzü, uyarlanır kalite |
| 9 | [09-effect-orchestration.md](./09-effect-orchestration.md) | **Orkestrasyon:** koşul matrisi (kural zinciri), `WeatherSnapshot` arayüzü, blend sınırı, tek-saat kuralı, fazlı yol haritası |

Her bölüm aynı yapıda: (a) mevcut durum (kod referanslarıyla), (b) sözleşmeler/sabitler,
(c) kenar durumları, (d) riskler, (e) genişletme adayları, (f) kabul kriterleri.

## Tespit edilen belge ↔ kod uyuşmazlıkları (özet)

Ana plan metni §2/§4/§6/§8/§9'daki bazı ifadeler kodla birebir örtüşmüyor.
Bölüm belgelerindeki `D…` numaralarıyla:

| # | Konu | Durum |
| --- | --- | --- |
| D2-1 | Parçacık aralığı belgede 14–110; gerçek formül 6–121 üretiyor (kısılama çarpımdan önce) | B2 §d |
| D1-1/D5-6 | Yoğunluk alt sınırı yorum/testte 0.4, fonksiyonda 0.45 | B1, B5 |
| D2-2/D5-1 | `calm` modda ses: plan §2 metni "ses yok" diyor; tablo/§13 ve kod çalıyor | B2, B5 |
| D2-3/D5-3 | "Katman hiç monte edilmez" ifadesi yanlış: bileşen `Layout`'ta koşulsuz monte; duraklatma `return null` + 60 sn profil aralığı sürüyor | B2, B5 |
| D2-4/D5-2 | `data-ambience` özniteliğinde `-reduced` eki var; plan §9 yazmıyor | B2, B5 |
| D3-1 | Sekme dönüşünde "tek vurgu" planı gerçekleşmiyor: saat gizlenmede atıldığı için dönüşte tam aralık başlıyor; uyku telafisi kod yolu pratikte gizli-sekme durumunda çalışmıyor | B3 |
| D3-2 | "Profil değişince sıfırlama" yalnızca vurgu değişince; aynı vurguda mevsim değişimi saati sıfırlamıyor | B3 |
| D3-3 | 120 ms fade planlı ama senkron `disconnectVoice` sebebiyle muhtemelen duyulmuyor (ölçüm gerekli) | B3 |
| D3-5/D3-7 | "Sıfır zamanlayıcı" iddiası 60 sn profil aralığını kapsamıyor; `audio.ts`'nin hiç testi yok | B3 |
| D4-1 | Popover kapanıp aynı rotaya dönülünce `openPath` korunduğu için kendiliğinden yeniden açılabilir | B4 |
| D4-2/D4-8 | Sıklık/ses notları `off` modunda ve duraklatılan rotada da koşulsuz gösteriliyor ("X dakikada bir" `off`'ta yanıltıcı) | B4 |
| D4-6/D5-7 | `TODO.md` 37 anahtar diyor; gerçek 38 (plan doğru) | B4, B5 |
| D5-5 | §9'daki "IP tabanlı tahmin yok" kapsamı belirsiz: ambiyans için doğru; uygulama genelinde `/api/geo` ve GA4 artık var | B5 |
| D6-2 | §11, `locales.test.ts` kapsamını eksik anlatıyor (boş-string + hardcoded-TR kapıları da var) | B6 |

Bunların hiçbiri çalışmayı bozmuyor; düzeltmeler uygulama fazında küçük belge/kod
düzeltmeleri olarak ele alınabilir.

## Efekt spekleri (07–09) — ek istek: hava sesleri + dinamik görseller

Kullanıcının eklediği istek (yağmur/rüzgâr sesleri, yaz gecesi cırcırları, sabah
kuşları, deniz dalgası ve martı sesleri; kar yağışı, rüzgârda savrulan yapraklar,
ateş böceği gibi dinamik görseller) üç bölümde detaylandırıldı. Öne çıkan kararlar:

- **Yatak sesleri kendiliğinden başlamaz (B7):** Yağmur ve deniz dalgası gibi
  sürekli yataklar üç kapıyı birden ister — genel ses açık (fail-closed),
  yatağa özel ayrı opt-in (varsayılan kapalı) ve kullanıcı aktivasyonu +
  görünür sekme + duraklatılmayan rota. Hava/mevsim/sahil yalnızca *hangi
  sahnenin hazır olacağını* seçer. Önce yataksız Kademe 1 vurgular
  (`rainfront`, `waveswell`, geliştirilmiş kuş/cırcır), sonra ayrı ürün
  kararıyla Kademe 2 yatak (dikişsiz prosedürel döngü, tek yatak + tek vurgu,
  ducking, `BED_CEILING=0,03`).
- **Martı prototip kapılı (B7):** Sentezle inandırıcılığı yüksek riskli;
  ilk sürümde yok, yakından/alçak geçmeyen uzak çağrılarla kulak testinden
  geçmeden yayınlanmaz. Gök gürültüsü bilinçli olarak kapsam dışı.
- **Tek tuval, tek birincil efekt (B8):** Yağmur çizgileri, savrulan yaprak,
  ateş böceği ve kar modelleri parametreleriyle speklendi; birleşik tavan
  110 entity / 160 birim. Bunun ön koşulu **D2-1 düzeltmesi** (kısılamanın
  çarpım sonrasına alınması; gerçek aralık 14–110 değil 6–121). Sis canvas
  dışı CSS degrade olarak bütçe dışıdır.
- **Blend sınırı ve tek saat (B9):** Hava girdisi yalnız parçacık/vurgu/
  yoğunluğu ezer; mevsim etiketi ve palet takvime aittir. 15/27/45 saati tek
  zamanlayıcı kalır; hava güncellemesi anında ses üretmez. Önerilen sıra:
  Faz 0 uyuşmazlık/test altyapısı → Faz 1 saf `orchestrate()` + `WeatherSnapshot`
  → Faz 2 görsel önce → Faz 3 ses genişlemesi → Faz 4 deniz bağlamı/geolocation (ayrı kapılar).

## Sonraki adım önerisi (Bölüm 6 özeti — uygulama onayı bekler)

Gerçek hava durumu fazı için önerilen yol:

1. **Faz 1 — manuel şehir arama + Open-Meteo** (anahtarsız, tarayıcıdan doğrudan;
   ticari olmayan kullanım şartı doğrulanacak). Mevsim/faz/palet otoritesini
   korur; hava yalnız parçacığı (yeni `rain` tipi dahil), vurguyu ve yoğunluğu
   mevcut [0.45, 1.1] aralığında modüle eder.
2. **Veri tazeliği:** 45 dk taze TTL; 3 saate kadar "bayat ama etiketli"
   kullanım; sonrası mevcut dekoratif katmana fail-closed düşüş.
3. **Dürüstlük etiketi:** hava gerçekten gösterildiğinde rozet "Tahmini hava
   durumu" + sağlayıcı atfı + güncelleme yaşı.
4. **Faz 2 (opsiyonel) — tarayıcı geolocation:** ayrı açık rıza + `Permissions-Policy`
   değişikliği gerektirir; mevcut `/api/geo` ülke başlığı konum kaynağı olarak
   **kullanılmaz** (koordinat vermez; ziyaret sayacı verisini amaç dışı kullanmak olur).

## Karar listesi (uygulama öncesi kullanıcıdan)

1. Uyuşmazlık düzeltmeleri (D2-1 kısılama kararı, D3-1 uyku semantiği, fade ölçümü vb.)
   uygulama fazına dahil edilsin mi?
2. Gerçek hava durumu Faz 1 (manuel şehir + Open-Meteo) onaylanıyor mu, yoksa
   dekoratif mevsim motoru olduğu gibi mi kalacak?
3. Bölüm 3'teki "örnek çal" önizleme düğmesi ve Bölüm 4'teki "etkin durum satırı"
   gibi küçük UX iyileştirmeleri isteniyor mu?
4. Efekt genişlemesi (07–09): yatak seslerine ayrı opt-in (varsayılan kapalı)
   kabul ediliyor mu; "deniz kenarı" tercihi manuel bağlam olarak isteniyor mu;
   martı sesi prototip kapılı ilk sürüm dışı kalsın mı?

*Bu klasördeki belgeler spektir; kod değişikliği yapılmadı. Uygulama, yukarıdaki
kararlar verildikten sonra bölümler sırasıyla ele alınarak yapılacaktır.*
