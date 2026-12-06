# Bölüm 6 — Test/QA haritası, bilinen sınırlar ve sonraki adım adayları

## GERÇEK HAVA DURUMU fazı: tasarım seçenekleri (yalnızca spec — uygulama yok)

*Durum: **spec / seçenek analizi** (kod, başlık, kural veya politika değişikliği yok) · Tarih: 6 Aralık 2026*
*Ana plan: `docs/seasonal-ambience.md` §11–§13 · Gizlilik sözleşmesi tabanı: Bölüm 5 (`05-privacy-and-paused-routes.md`)*
*Uygulama commit'i: `59fcbcc` (ambiyans); komşu coğrafi yüzey `ee1b939` (`/api/geo` ziyaret sayacı)*

> **Bu bölümün iki işi vardır.** (1) Bugünkü test/QA durumunu kodla birebir doğrulamak ve
> ana plan §11–§13 ile karşılaştırmak. (2) **Gelecekteki** "gerçek hava durumu" fazını
> uygulanabilir seçenekler olarak tasarlamak — ama hiçbirini uygulamamak. §6.5'teki
> her şey bir **öneri/sözleşme taslağıdır**; sağlayıcı fiyat/lisansı, KVKK metni ve
> ticari kullanım durumu uygulama öncesi yeniden doğrulanmadan koda çevrilemez.

---

## 6.0 Yönetici özeti

**Test tarafı (doğrulandı):** Ambiyansın saf motorunu kilitleyen **31 test bugün de
mevcuttur ve geçmektedir** (14 + 10 + 7; ana plan §11 ile birebir uyumlu). Kapsam
bilinçli olarak yalnızca saf fonksiyonlardır: mevsim/faz eşlemesi, vurgu saati matematiği
ve depolanan tercihin fail-closed çözümü. **Bileşen (component), hook ve ses testleri
yoktur** — canvas, popover davranışları, görünürlük entegrasyonu ve `AudioContext`
kapıları yalnızca ana plan §12'deki 10 maddelik manuel QA'ya emanettir. Test altyapısı
hazırdır (`@testing-library/react` bağımlılığı ve bir `.test.tsx` örneği mevcuttur),
yani bu boşluk bir araç eksikliği değil, yazılmamış test eksikliğidir.

**Gelecek hava fazı tarafı (öneri):** §6.5, beş ekseni karşılaştırır — veri kaynağı,
onam/konum modeli, motor eşlemesi (override/blend), mimari (doğrudan/proxy) ve
etiketleme. Önerilen yol özetle: **Faz 1'de elle şehir arama + Open-Meteo,
mevsim/faz motorunun üzerine blend (harman) eşleme, 45 dk önbellek ve fail-closed
mevsimsel düşüş; geolocation ayrı bir Faz 2 seçeneği; `/api/geo` ülke başlığı hava
konumu olarak kesinlikle reddedilir.** Gerekçe ve alternatifler §6.5.8'dedir.

---

## 6.1 (a) Mevcut durum — kod referanslarıyla

### 6.1.1 Test envanteri: sayıldı ve çalıştırıldı (6 Aralık 2026)

Sayım iki yöntemle doğrulandı: (i) her dosyada `it(` blokları sayıldı, (ii) hedefli
koşum yapıldı — `npm test -- <üç ambiyans dosyası>` → **3 dosya, 31 test, tamamı geçti**.
Komşu kapılar için ayrıca `visitGeo + locales + securityHeaders` koşuldu →
**3 dosya, 18 test, tamamı geçti** (5 + 6 + 7).

| Dosya | Test sayısı | `describe` yapısı | Kapsam (neyi kilitler) |
| --- | --- | --- | --- |
| `src/lib/ambience/season.test.ts` | **14** | `getSeason` ×3, `getDayPhase` ×1, `getAmbienceProfile` ×5, `isAmbiencePausedRoute` ×2, `label keys` ×3 | 12 ay kuzey mevsim tablosu, güney kayması, varsayılan kuzey; faz sınırları 05/08/17/20; parçacık/vurgu/palet eşlemesi; yoğunluk aralığı `[0.4, 1.1]` test sınırı; **duraklatılan rotalar + komşu-prefix negatifleri**; mevsim/faz/vurgu etiket anahtarlarının 4 dilde varlığı |
| `src/lib/ambience/schedule.test.ts` | **10** | `cadence constants` ×2, `jitteredGapMs` ×3, `createAccentClock` ×1, `advanceAccentClock` ×3, `msUntilAccent` ×1 | 15/27/45/45 sabitleri; ±%20 sapma ve orta-nokta determinizmi; aralık-dışı örnek kelepçesi; uzun uykudan sonra **toplu patlama yasağı**; profil değişiminde saat sıfırlama; negatif gecikme yasağı |
| `src/store/useAmbienceStore.test.ts` | **7** | `resolveStoredAmbience` ×7 (tek blok) | İlk ziyaret/boş/bozuk JSON → `calm`+`north`; açık `full+south` ve `off` onoru; **bilinmeyen modun `full`'a yükselmemesi**; bilinmeyen yarımküre → `north` |
| **Toplam (ambiyans-spesifik)** | **31** | | Ana plan §11'deki "31 yeni test (14 + 10 + 7)" ifadesiyle **birebir aynı** |
| `src/i18n/locales/locales.test.ts` (genel kapı) | **6 çalışma-anı testi** | 3 dil paritesi (loop) + 3 bağımsız | Birleştirilmiş pakette EN'deki her anahtarın TR/JA/FR'de varlığı; boş dizge yasağı; kaynakta **literal** `t('…')` anahtarlarının tamamının varlığı; admin dışı bileşenlerde sabit Türkçe UI metni yasağı. Ambiyans'a özel değildir — 38 ambiyans anahtarı bu genel kapıdan da geçer. |
| `src/lib/visitGeo.test.ts` (komşu) | **5** | tek blok | Ülke/bölge kod normalleştirme, `XX` reddi, başlık ayrıştırma (ülkesiz bölge = null), ülke özeti (bilinmeyen sonda), `Intl.DisplayNames` biçimi. Hava fazı için test deseni olarak değerlidir (§6.5). |
| `src/lib/securityHeaders.test.ts` (komşu) | **7** | tek blok | `Permissions-Policy` içinde `geolocation=()` vb. kilidi (`:46-49`). Hava fazı geolocation isterse **bu test bilinçli güncellenmelidir** — sessizce değil. |

Komutlar (`package.json`): `test` = `vitest run`; `test:rules` ayrı config; üst kapı
`verify` = `lint && lint:eslint && test && verify:api && build`. Ambiyansa özel bir
test script'i yoktur; hedefli koşum yukarıdaki gibi dosya adıyla yapılır.

### 6.1.2 Olmayan testler (gap) — ayrıntılı

Aşağıdakiler için **test dosyası yoktur** (glob ile doğrulandı: `src/**/*Seasonal*.test.*`,
`src/**/*audio*.test.*` bulunamadı; ambiyans `*.test.ts` dosyaları yalnızca yukarıdaki
ikidir + store testi):

| Yüzey | Dosya | Test edilmeyen davranış | Risk |
| --- | --- | --- | --- |
| Bileşen: katman | `src/components/SeasonalAmbience.tsx` | `paused`/`off` → `null`; `data-ambience` yazma/silme + `-reduced` eki; canvas DPR ≤2 ve 14–110 parçacık formülü; `document.hidden` erken dönüşü; resize/orientation dinleyicileri ve cleanup | Rota duraklatma ve reduced-motion görsel kanıtı yalnızca manuel QA'da (§5.3-E3/E6) |
| Bileşen: panel | `src/components/AmbienceControl.tsx` | Popover Escape/dış tık/rota kapanışı (ve E4 geri-dönüş kenarı); `aria-pressed`/`aria-expanded` DOM durumu; reduced/paused notlarının koşullu görünürlüğü; ses aç/kapat düğmesinin `useSoundStore` + `stopAmbientAudio` entegrasyonu | Erişilebilirlik sözleşmesi A4–A5 test dışı |
| Hook | `src/hooks/useSeasonalAmbience.ts` | Görünürlük geçişlerinde saatin kurulması/sökülmesi; 60 sn + görünür-ol tick'i; `userActivation` yedek yolu (Firefox/Safari); timer tetiklenince son-kontrol (`!document.hidden && soundEnabled`) | Zamanlama entegrasyonu schedule matematiğinden fazladır |
| Ses | `src/lib/ambience/audio.ts` | `playAmbientAccent` kapıları (seviye 0, context `running` değil); `stopAmbientAudio` 120 ms fade; dört builder'ın süre tavanı (6 sn) | Sessiz bozulma: vurgu hiç çalmayabilir veya fazla çalabilir |
| Store yan etkileri | `src/store/useAmbienceStore.ts` | `loadInitial`/`persist` (localStorage kapalı durumu); `setMode`/`setHemisphere` geçersiz değeri yoksayma | Saf çözümleyici testli, I/O kapısı testsiz |
| Metin dürüstlüğü | `src/i18nProductPass.ts:100-143` | "Dekoratif/hava yok" metinlerinin içeriği; anahtar **varlığı** testli, iddiası testsiz | Yanlışlıkla "canlı hava" diline kayan bir düzenleme kapıdan geçer |
| Uçtan uca | — | Ana plan §12'deki 10 maddelik manuel liste | Otomatik e2e yoktur; `data-ambience` özniteliği bunun için hazır bir kancadır |

İyi haber: engel yok. `@testing-library/react@^16.3.3` ve `@testing-library/dom@^10.4.2`
(`package.json:64-65`) mevcut; `src/components/AuthModal.test.tsx` aynı desende bir
component test örneğidir. Bileşen/hook test adayları §6.5.9'daki sıralamayla verilmiştir.

### 6.1.3 Manuel QA (ana plan §12, özet + bu bölümün ekleri)

Ana plan §12'deki 10 madde aynen geçerlidir (özet): (1) ilk ziyaret boş depo → ton var
parçacık/ses yok; (2) "Hareketli" kalıcı; (3) "Kapalı" → öznitelik silinir; (4) güney
→ mevsim etiketi değişir; (5) genel ses tek tıkla açılır, vurgu yalnızca saatinde;
(6) reduced-motion → parçacık yok + panel gerekçesi; (7) dört rota → katman yok, ses kesilir;
(8) sekme arkası → durma, dönüşte tek vurgu; (9) 390 px → taşma yok, 44 px, inline panel;
(10) TR/EN/JA/FR tam, konsol temiz.

Bu bölüm, §12'ye aşağıdaki **ek kontrolleri** önerir (kod değişikliği gerektirmez, QA
notu olarak Bölüm 5'ten gelir): tetik düğmesinin gerçek piksel ölçümü (D5-8); popover'ın
aynı pathname'e dönüşte yeniden açılıp açılmadığı (D5-9/E4); iki sekmede mod uyumsuzluğu
(E9); duraklatılan rotada inline panelden mod değiştirilebilirliğinin kabulü (R4);
`data-ambience` değerinde `-reduced` ekinin görünürlüğü (D5-2); Firefox/Safari'de ilk
tuş basımından sonra ses kilidinin açılması (E11).

---

## 6.2 (b) Sözleşmeler ve sınırlar (test/QA + devralınan taban)

**Test sözleşmesi (bugün için tanım):**

- T1 — Saf motor değişiklikleri, ilgili `it` sayısı azalacaksa veya sınır değerler
  kayacaksa **bilinçli test güncellemesiyle** gelmelidir; sessiz sayı değişimi kabul edilemez.
- T2 — Fail-closed kuralı (`party` → asla `full`) gevşetilemez; bu bir ürün/gizlilik
  kuralıdır, test tercihi değildir.
- T3 — Yeni `describe` eklemek serbesttir; ancak 31 sayısı bu dokümanlardaki kanıt
  zincirinin parçası olduğundan, sayı değişirse §6.1.1 tablosu ve ana plan §11 birlikte
  güncellenir.
- T4 — `locales.test.ts` genel kapısı ambiyans anahtarlarını da kapsar; yeni anahtar
  **4 dilde birden** eklenmeden panelde kullanılamaz.

**Devralınan değişmezler (hava fazı dahil her gelecek iş için):** Bölüm 5'teki P1–P6,
H1–H6, rota/görünürlük/erişilebilirlik sözleşmeleri. Değerli sonuç: hava fazı bu
sözleşmeyi **iptal edemez**; yalnızca H-sınıfı metinleri bilinçli revizyonla
"tahmini hava" diline evirebilir (§6.5.7). P-sınıfı maddeler (ağ yokluğu hariç — hava
fazında kontrollü istisna) aynen sürer.

---

## 6.3 (c) Kenar durumları (test/QA gözüyle)

| # | Senaryo | Durum |
| --- | --- | --- |
| E1 | Faz sınırı 04:59→05:00, 16:59→17:00 geçişleri | `getDayPhase` saat sınırları testli; dakikalık tazeleme hook'ta (testsiz entegrasyon) |
| E2 | Güney yarımkürede yaz gecesi paleti | Boşluk: profil üzerinden test edilebilir; test yalnızca kuzey yaz gecesini yoklar (`season.test.ts:89-92`) — güneyde aynı paletin seçildiği ayrı bir `it` adayı |
| E3 | Yoğunluk alt sınırı | Test `[0.4, 1.1]` kabul eder; işlev minimi 0.45'tir (D5-6) — test daraltılırsa kapı güçlenir |
| E4 | Duraklatma: kök ve alt yol, komşu isimler | Testli (pozitif + negatif) |
| E5 | Uzun uyku / saat kayması (NTP, saat dilimi) | `advanceAccentClock` patlamayı engeller (testli); duvar saati geri sıçraması profili yanlış fazda gösterebilir — görünürlük tick'i bunu onarır |
| E6 | Bozuk/uyumsuz `localStorage` şeması (gelecekte alan eklenirse) | Bugün iki alanlı şema fail-closed; hava fazında şema genişlemesi (§6.5.5) aynı kurala uymalıdır |
| E7 | i18n: dinamik anahtarlar (`t(\`ambience_mode_${m}\`)`) | Literal-tarama bunları göremez; parite kapısı (birleştirilmiş paket) yakalar. Yeni hava anahtarları için aynı desen geçerlidir |

---

## 6.4 (d) Riskler (test/QA ve geniş kapsam)

| # | Risk | Not |
| --- | --- | --- |
| R1 | **Saf-motor kör noktası** | 31 testin tamamı saf fonksiyondur; DOM/canvas/ses entegrasyonundaki bir regresyon (ör. cleanup unutulması, `stopAmbientAudio` çağrısının düşmesi) yeşil kapılardan geçer. |
| R2 | **Manuel QA'nın insan faktörü** | §12'nin 10 maddesi değerlidir ama E4/E9/D5-8 gibi kenarlar kolayca atlanır. |
| R3 | **Sayı kanıtının çürümesi** | `it` sayıları dosya düzenlenirse kayar; bu dokümanın §6.1.1'i bir anlık fotoğraftır, canlı sayaç değildir. |
| R4 | **Hava fazında yeni risk sınıfı** | §6.5.1 ve §6.5.6: lisans/ticari durum, üçüncü tarafa koordinat gönderimi, başlık gevşetme baskısı, yanlış konumda "bu senin havan" iddiası. |

---

## 6.5 (e) İleriye dönük adaylar — odak: GERÇEK HAVA DURUMU fazı (spec)

> **Kapsam hatırlatması:** Bu alt bölüm hiçbir şeyi **uygulamaz**. Sunulan sayılar
> (TTL, yuvarlama, eşleme) onaylanmış uygulama parametreleri değil, **tartışma taslağıdır**.
> Sağlayıcı koşullarına ilişkin olgular Ekim–Kasım 2026'da yayımlanmış kaynaklardan
> özetlenmiştir; fiyat/limit/lisans uygulama tarihinde resmi sayfadan tekrar doğrulanmalıdır.
> Bu bölüm hukuki mütalaa değildir (bkz. §6.5.6).

### 6.5.0 Tasarım ilkeleri (Bölüm 5'ten devralınan, pazarlık edilemez)

1. **Opt-in ve fail-closed:** Hava özelliği varsayılan **kapalı**; veri yoksa/eskise
   ambiyans bugünkü mevsimsel davranışına döner. Yanlış konum asla uydurulmaz.
2. **Dürüstlük evrimi, istismarı değil:** Hava aktifken rozet "Dekoratif"ten
   "Tahmini hava durumu"na evrilir; kaynak, konum adı ve güncelleme yaşı yazılır.
   Model çıktısı "ölçüldü/gözlemlendi" diye sunulamaz.
3. **Rota/görünürlük/motor devralınır:** Duraklatılan rotalar (§5.2.3), sekme-gizli
   duruşu, reduced-motion kapısı ve genel ses kuralı hava katmanı için de aynen geçerlidir.
4. **Konum varsayılan olarak cihazda kalır:** Firestore'a/hesaba **yazılmaz** (Faz 1).
   Silme düğmesi zorunludur.
5. **Atfetme bir özelliktir:** Sağlayıcı bağlantılı+metinli atfetme panelde görünür;
   CC-BY/ODbL yükümlülükleri ürün kararı olarak önceden kabul edilir (bkz. kaynak tablosu).

### 6.5.1 Ekseni 1 — Aday veri kaynakları (karşılaştırma)

| Kaynak | Anahtar / CORS | Lisans & ticari kullanım | Ücretsiz limit özeti* | Kapsam & veri | Bu proje için sorun | Hüküm |
| --- | --- | --- | --- | --- | --- | --- |
| **Open-Meteo** (Forecast + Geocoding) | **Anahtar yok**; tarayıcıdan doğrudan `fetch` (CORS `*`) + ayrı Geocoding API'si (konum adı → koordinat) | Veri CC BY 4.0, **atfetme zorunlu**; ücretsiz katman **ticari olmayan** kullanıma sınırlı, ticari kullanım ücretli plan ister | <10.000 çağrı/gün, 5.000/saat, 600/dk (IP + uygulama bazlı) | Küresel; ECMWF/DWD/NOAA/JMA vb. modellerinden `best_match`; `current` içinde sıcaklık, `weather_code`, `is_day`, yağış, rüzgâr, nem; saat dilimi `timezone=auto` | AniSync'in "ticari olmayan" statüsü netleşmeden ücretsiz katman kullanılamaz; paylaşılan egress IP'sinden (Vercel vb.) limitler erken dolabilir; uptime garantisi yok | **Faz 1 ana adayı** (statü teyidiyle) |
| **MET Norway** (Locationforecast 2.0) | Anahtar yok ama **kimlik zorunlu**: tanımlayıcı User-Agent ya da Origin/Referer; tarayıcının doğrudan ve yoğun kullanımı önerilmez, **önbellekli proxy kanoniktir**; CORS koşulları hâlâ gözden geçiriliyor, preflight/özel başlık desteklenmez | CC BY 4.0 — **ticari kullanım dahil** ücretsiz (atfetme + kimlik koşuluyla) | Hizmet başına kısıtlama; `20 istek/sn` üst sınırı olarak anılır; asıl kural "gereksiz trafik yok, önbellekle" | Küresel tahmin (İskandinavya'da MEPS, dünyada ECMWF); sembol kodları + parametreler | Tarayıcıdan özel User-Agent gönderilemez (yasak başlık) → **proxy şart**; proxy + önbellek + kimlik yönetimi iş yükü | **Ticari statü kesinleşirse güçlü alternatif** (proxy mimarisiyle) |
| **OpenWeatherMap** | **Anahtar (APPID) zorunlu** — istemci paketine asla gömülmez, yalnızca sunucu proxy'sinde; anahtar URL parametresidir | ODbL; atfetme zorunlu; türetilmiş veritabanında share-alike nüansı; net SLA ücretli katmanlarda | Free Weather API: 60/dk, 1M/ay (güncel + 5 gün/3 saatlik); One Call 3.0 ayrı: ilk 1.000/gün ücretsiz, sonrası çağrı başına ücret (kart istenebilir) | Küresel; güncel hava + kısa tahmin yeterli; One Call saatlik/dakikalık yağış dahil zengin | Anahtar/proxy işletimi, kart + pay-per-call faturası sürprizi riski, ODbL türetme yorumu | Yedek aday (proxy + bütçe kapısıyla) |
| **NWS** (`api.weather.gov`) | Anahtar yok; tanımlayıcı User-Agent; public domain | Kamu malı (ABD federal) | Yayınlanmış sabit limit yok, dürüst kullanım | **Yalnızca ABD**; nokta→tahmin iki adımlı akışı | TR/uluslararası kitleye tek başına uymaz | Reddedilir (tek kaynak olarak) |
| WeatherAPI.com / Visual Crossing vb. | Anahtar zorunlu | Planına göre ticari kullanım açık freemium'lar var (ör. 100k/ay, 1k kayıt/gün sınıfı) | Sağlayıcıya göre değişir | Küresel | Anahtar angaryası OpenWeatherMap ile aynı; ayırt edici avantaj yok | Değerlendirmesi ertelenir |

\* Limitler yayımlanmış koşulların özetidir; uygulama tarihinde **resmi fiyat/koşul
sayfası** esas alınır.

**Seçim notları:**

- Open-Meteo'nun "`current`" verisi bir **istasyon gözlemi değil, model tahminidir**.
  Bu ayrım §6.5.7'deki etiket dilini belirler ("tahmini güncel durum").
- Open-Meteo ücretsiz katmanı IP bazlıdır: doğrudan tarayıcı çağrısı limiti kullanıcılara
  dağıtır; kendi proxy'sinden (Vercel egress) geçerse havuz IP erken limit riski doğurur.
  Bu, "doğrudan vs proxy" ekseninin (§6.5.4) ana girdilerinden biridir.
- MET Norway'in ticari açıklığı caziptir ama onu ancak proxy ile kullanılabilir kılar;
  bu, mimari maliyeti lisans maliyetinden öne çıkarır.

### 6.5.2 Ekseni 2 — Onam ve konum modeli (karşılaştırma)

| Model | Kullanıcı eylemi | Hassas veri | Doğruluk | Sürtünme | KVKK yükü | Hüküm |
| --- | --- | --- | --- | --- | --- | --- |
| **L1 — Elle şehir arama** (önerilen Faz 1) | Panelde şehir adı yazar; Geocoding API'si (veya proxy) koordinata çevirir; aday listeden seçilir | Seçilen şehir adı + yuvarlanmış koordinat (kullanıcının **beyan ettiği** yer — hassasiyeti düşük-orta) | Seçilen şehre tam; kullanıcı yanlış yazarsa uyarı listesiyle düzeltilir | Orta (yazma + seçim) | En düşük: izin istemi yok; aydınlatma metnine "şehir tercihiniz yalnızca cihazınızda saklanır, şu sağlayıcıya sorgu gönderilir" yeterli | ✅ Faz 1 |
| **L2 — Tarayıcı geolocation** (Faz 2 adayı) | "Konumumu kullan" düğmesi → tarayıcı izin istemi → `getCurrentPosition` | **Kesin koordinat** — en hassas sınıf; yuvarlama zorunlu (§6.5.5) | En yüksek (cihaz konumu) | Düğme + izin istemi; red durumunda kurtarma akışı gerekir | En yüksek: açık rıza, amaç/süre beyanı, `Permissions-Policy: geolocation=()` gevşetme kararı, test güncellemesi | ◐ Faz 2, Faz 1'den **sonra** |
| **L3 — `/api/geo` ülke/bölge başlığı** | Eylemsiz (zaten gidilen ziyaret çağrısı) | Zaten işlenen kaba kod (ambiyansla ilişkisiz amaç) | **Hava için yetersiz**: koordinat/şehir vermez; bölge kod biçimi ülkeye göre değişir (sayısal alt-bölge kodu verebilir, koordinat vermez), ülke merkezine eşlemek yanıltıcı olur | Sıfır — bu yüzden cazip görünür | **Amaç kayması**: ziyaret sayacı amaçlı verinin hava amacına yeniden kullanımı ayrı beyan/onay ister | ❌ **Reddedilir** (hava konumu olarak). Ziyaret sayacındaki mevcut kullanımı sürer; iki amaç teknik olarak ayrı modüllerde kalır |
| L4 — IP-konum servisi (üçüncü taraf) | Eylemsiz | IP'nin üçüncü tarafa gönderimi | Düşük (VPN/mobil ağda sapma) | Sıfır | Yüksek + Bölüm 5 ilkesiyle çelişir | ❌ Reddedilir |

**Önerilen hibrit:** Faz 1 = **L1 (elle arama)**. Faz 2 (yalnızca talep kanıtlanırsa) =
L1'e ek olarak **L2 düğmesi**; L2 reddedilirse kullanıcı L1'e düşer, sessiz tahmin yapılmaz.
L3 hiçbir fazda havaya bağlanmaz — `/api/geo` mevcut ziyaret amacıyla sınırlı kalır.

> **Arayüz notu (kapsam taslağı):** L1, panelde yarımküre grubunun **altında** ayrı bir
> blok olarak durmalıdır (mevsim tercihi ile hava tercihi karışmasın): şehir arama
> kutusu (≥44 px), sonuç listesi (`role="listbox"` benzeri klavye deseni ayrı iş),
> seçili konum satırı + "Konumu kaldır" düğmesi, sağlayıcı atfı. Mevcut mobilden (inline
> panel) taşma yapmaması §6.1.3 QA'sına eklenir. Bu arayüzün i18n anahtarları 4 dilde
> eklenir (T4 kuralı); maliyet: ~8–12 yeni anahtar.

### 6.5.3 Ekseni 3 — Hava → motor eşlemesi: override vs blend (karşılaştırma)

Mevcut motor (`season.ts`) tek çıktı verir: `profile = {season, phase, hemisphere,
particle, accent, palette, density}`. Hava fazı bu profile **neyin üstüne yazacağını**
seçmelidir:

| | M1 — Tam override | **M2 — Blend / harman (önerilen)** | M3 — Etiket-only (additive) |
| --- | --- | --- | --- |
| Kural | Hava kodu profili **bastırır**: yağmur varsa parçacık=yağmur, palet değişir, mevsim etiketi gizlenir(?) | Mevsim/faz/palet **kalır**; hava yalnızca parçacığı, vurguyu ve yoğunluğu **sınırlar içinde** modüle eder | Motor hiç değişmez; panelde hava metni gösterilir |
| Avantaj | "Gerçek hissi" en yüksek | Kimlik sürekliliği; mevcut testler/motor aynen yaşar; tutarsız mevsim etiketi sorunu yok | En güvenli dürüstlük ayrımı; en az kod |
| Dezavantaj | Sonbaharda kar yağması mevsimsel hikâyeyi kırar; etiket çelişkisi; yeni paletler gerekir; ani geçişler göz yorar | Kod karmaşıklaşır; "neden kar yağıyor ama hava güneşli değil" sorusu kısmen sürer (metinle açıklanır) | Özellik kopuk hissedilir: metin başka, gökyüzü başka |
| Hüküm | ❌ | ✅ **Faz 1**: M2 motor + M3 metin birlikte | M2'nin metin yarısı olarak |

**Önerilen blend kuralları (taslak, WMO `weather_code` üzerinden — Open-Meteo varsayımı):**

| Hava grubu (kodlar) | Parçacık modülasyonu | Vurgu modülasyonu | Yoğunluk | Panel dili (örnek TR) |
| --- | --- | --- | --- | --- |
| Açık/parçalı (0–2) | Değişiklik yok | Değişiklik yok | ×0.9 | "açık / parçalı bulutlu" |
| Kapalı (3) | Değişiklik yok | Değişiklik yok | ×0.7 | "kapalı" |
| Sis (45, 48) | Değişiklik yok (Faz 1'de yeni sis parçacığı yok) | Değişiklik yok | ×1.15 (tavan 1.1) | "sisli" |
| Çisenti/yağmur/sağanak (51–67*, 80–82) | **Yeni `rain` parçacığı** (streak çizimleri; Faz 1'in tek yeni görsel işi) | `wind` (mevcut builder; yeni yağmur sesi **ayrı ürün kararı**, §6.5.3 notu) | ×1.0 | "yağmurlu" |
| Kar (71–77, 85–86) | `snow` (mevsim kış olmasa da) | Kışımsı: gündüz `hush`, gece `wind` (mevcut kurala uyum) | ×1.1 (tavan) | "karlı" |
| Gök gürültülü (95–99) | `rain` | `wind` — **gök gürültüsü sesi Faz 1'de yok** (ani/ürpertici ses riski; ayrı karar) | ×1.1 | "gök gürültülü (tahmin)" |

\* 56/57/66/67 donan çisenti/yağmur da `rain` grubuna alınır. **Kural dışı:** sıcaklık gibi
değerlerden ikinci bir meteorolojik sınıflandırma yapılmaz (ör. "0°C altına kar diyelim" —
sağlayıcı kodu zaten bunu hesaba katar; kendi tahminimizi onun üstüne bindirmeyiz).

**Geçiş kuralları (her eşlemede):** Parçacık değişimi anında sıçramamalı — mevcut canvas
yeniden-spawn mekanizması (`SeasonalAmbience.tsx:213-241`) yeni türü yumuşakça uygular;
ek olarak en az 15 dk hava durumu stabilitesi beklenmeden ikinci kez yön değişikliği
panelde metinle bile olsa ötelenebilir (taslak). Yoğunluk her durumda `[0.45, 1.1]`
bandına kelepçelenir (D5-6'daki yorum gevşekliğine dikkat).

**Faz (dawn/day/dusk/night) kararı:** Faz 1'de faz **cihaz saatiyle** hesaplanmaya devam
eder (`getDayPhase` değişmez). Seçilen şehrin yerel saati farklı olabilir; bu çelişki
panelde hava satırına şehir yerel saati eklenerek şeffaflaştırılır ("yerelde 23:10").
Seçilen konumun fazını motora almak, Faz 2'de ayrıca tartışılacak bir karardır;
Faz 1'de dokunulmaz (sürprizsiz geçiş: şehir seçilince gökyüzünün geceye dönmesi).

**Ses notu:** Yağmur/rüzgâr için yeni bir sentez builder'ı (filtreli gürültü) teknik olarak
`audio.ts` desenine uyar; ancak hangi kod gruplarında hangi sesin çıkacağı ses ürün
kararıyla birlikte tasarlanmalıdır. Faz 1 güvenli varsayılanı: yalnızca mevcut
`wind`/`hush` builder'ları, tavan `0.05` aynen.

### 6.5.4 Ekseni 4 — Mimari: doğrudan istemci çağrısı vs kendi proxy'si (BFF)

| | Doğrudan (tarayıcı → sağlayıcı) | Proxy (`server/api/weather.ts` deseni, `geo.ts` gibi) |
| --- | --- | --- |
| Anahtar | Anahtarsız sağlayıcılarda (Open-Meteo) sorun yok; anahtarlıda **kullanılamaz** | Anahtar sunucuda; OpenWeatherMap/MET üye kimliği burada yönetilir |
| Limit | Limit kullanıcı IP'sine dağılır (Open-Meteo'da avantaj) | Ortak egress IP limitleri erken dolabilir; karşılığında **paylaşılan önbellek** ile çağrı sayısı dramatik düşer |
| Gizlilik | Koordinat/sorgu yalnızca sağlayıcıya gider; kendi sunucumuz log'a dokunmaz | Koordinat kendi sunucumuzdan (log riski — log'suz tasarım + yuvarlanmış anahtar şart) |
| Atfetme/monitoring | İstemci kodu atfı yapar | Sunucu yanıtında atfetme meta'sı taşıyabilir |
| İşletim | Sıfır sunucu kodu | Yeni endpoint + `verify:api` derleme kapısı (`api/*.js` üretilir); hata/ölçek sorumluluğu bizde |
| Uygun olduğu durum | Open-Meteo Faz 1, ticari statü uygun, kullanıcı hacmi düşük | MET/OWM seçilirse **zorunlu**; Open-Meteo'da hacim büyürse |

**Öneri:** Faz 1 Open-Meteo ise **doğrudan çağrı** ile başla; çağrı hacmi veya ticari
statü proxy'yi gerektirirse `server/api/weather.ts` deseni (`geo.ts`'nin kardeşi olarak:
GET-only, `private`/`no-store` ayrımı, paylaşımlı önbellek anahtarının yuvarlanmış
koordinat olması) Faz 1.5 olarak eklenir. Mimari, sağlayıcı soyutlamasının arkasında
kalmalıdır: istemci kodu "hava ver" sabit sözleşmesini çağırır; hangi sağlayıcı olduğu
modül ayrıntısıdır (test edilebilir sahte sağlayıcı deseni özellikle önerilir).

### 6.5.5 Önbellek, limitler ve düşme davranışları (taslak sayılar Faz 1 için öneridir)

- **Taze TTL:** 45 dakika (model güncellemeleri saatlik olduğundan makul). Bu süre içinde
  ağ çağrısı yapılmaz; tek-uçuş (single-flight) deseni `useSiteVisits.ts:81-120`'deki
  çalışan örneğe benzer şekilde uygulanır.
- **Bayat kullanımı:** 45 dk–3 sa arası veri **etiketiyle** ("son bilinen tahmin, X dk
  önce") kullanılabilir; 3 sa sonrası sert düşüş: mevsimsel motora dönülür, hava etiketi kalkar.
- **Önbellek anahtarı:** Sağlayıcı + **2 ondalık yuvarlanmış** enlem/boylam (~1 km ızgara).
  Kesin koordinat anahtara/log'a yazılmaz. Depolama: bellek + `localStorage`'da ayrı
  `anisync_weather` anahtarı (konum tercihi + son başarılı hava); konum kaldırılınca ikisi de silinir.
- **Çağrılmayacağı hâller:** Hava kapalı, mod `off`, duraklatılan rota, sekme gizli.
  Rota/sekme dönüşünde yalnızca TTL dolmuşsa çağrılır.
- **Hata politikası:** 429/5xx'te en çok 1 yeniden deneme (varsa `Retry-After`'a uyum);
  hata durumunda toast/spam yok, panelde tek satırlık sakin açıklama ("Hava bilgisi
  alınamadı, mevsimsel görünüm sürüyor"). Kota aşımında da aynı düşüş.

**Düşme matrisi (fail-closed):**

| Senaryo | Kullanıcı görür | Motor |
| --- | --- | --- |
| Çevrimdışı / ağ hatası | Hava satırı gizlenir veya "güncellenemedi" + yaşı | Mevsimsel (dekoratif rozet) |
| Geolocation reddi (Faz 2) | "Konum paylaşılmadı" + elle arama önerisi | Mevsimsel veya L1 seçimi |
| Şehir bulunamadı | Sonuçsuz liste + yazım önerisi | Değişiklik yok |
| Sağlayıcı 429 / 5xx / zaman aşımı | "Son bilinen tahmin (…)" veya satırsız düşüş | Bayat etiketiyle hava veya mevsimsel |
| Bozuk/uyumsuz yanıt şeması | Sessiz düşüş (şema doğrulaması `visitGeo` normalleştiricileri deseninde) | Mevsimsel |
| Konum kaldırıldı | Hava bloğu başlangıç hâline döner | Mevsimsel; depolama temizlenir |

### 6.5.6 Gizlilik ve KVKK değerlendirmesi (risk envanteri — hukuki tavsiye değildir)

> Bu alt bölüm bir tasarım risk envanteridir; **yayın kararı öncesinde** güncel
> `/privacy` metni (`LegalPage kind="privacy"`, `App.tsx:86`) ve varsa aydınlatma
> metinleri gözden geçirilmelidir. Aşağıdaki satırlar avukat mütalaası yerine geçmez.

| Konu | L1 Elle arama | L2 Geolocation | Not |
| --- | --- | --- | --- |
| Kişisel veri niteliği | Kullanıcının beyan ettiği şehir; cihazda saklanırsa hesapla eşleşmez, risk düşük-orta | Kesin konum, kişisel veridir; **açık rıza** esası konuşulur | İkisinde de amaç sınırı: dekoratif ambiyans |
| Aktarım | Sorgu (şehir adı) + IP, seçilen sağlayıcıya gider; yurt dışı sunucular (Open-Meteo AB/ABD, MET Norveç) KVKK m.9 aktarım beyanını gerektirebilir | Yuvarlanmış koordinat gider; kesin koordinat gönderimi tasarımda **yasaklanır** | Aydınlatma metninde sağlayıcı + ülke yazılır |
| Saklama | `localStorage` — kullanıcı cihazında, silme düğmesiyle anında biter | Aynı; ayrıca hassas log yasağı (proxy seçilirse sunucu log'unda koordinat tutulmaz) | Firestore'a yazı **yok** (Faz 1); sahiplenme senkronu ayrı karar olurdu |
| Onama ilişkisi | Mevcut analitik onayı (`AnalyticsConsent`) hava onamıyla **karıştırılmaz**; ayrı, geri alınabilir | Aynı + tarayıcı izin isteminin kendisi | "Şehir seçtim" eylemi L1'de zımni değil, görünür bir seçimdir; yine de metinle desteklenir |
| Amaç kayması | `/api/geo` kodu havada **kullanılmaz** (§6.5.2-L3) | Aynı | Ziyaret sayacı ile hava veri akışları kodda da ayrı modüllerde kalır |
| Çocuklar/genel kitle | Özel akış tasarlanmaz; konum paylaşımı genel üründe hassas kabul edilir | Aynı | — |

**Bölüm 5'ten kalan kritik sonuç:** Hava fazı başlar başlamaz Bölüm 5'teki **P2/H2/H6**
maddeleri revize problemidir: "ağ yok" → "kontrollü tek sağlayıcı çağrısı",
"hava iddiası yok" → "tahmini hava etiketi var". Bu revizyon koddan **önce**, metin
taslağıyla yapılır. `vercel.json`'da `geolocation=()` yalnızca L2 (Faz 2) kararıyla ve
`securityHeaders.test.ts` güncellemesiyle birlikte gevşetilir; L1 bu başlığa dokunmaz.

### 6.5.7 Etiketleme ve dürüstlük dili (Faz 1 taslağı)

| Durum | Rozet | Satır örneği (TR taslak) | Atfetme |
| --- | --- | --- | --- |
| Taze tahmin (<45 dk) | `Tahmini hava durumu` | `İstanbul · 12° tahmini, parçalı bulutlu · 10 dk önce` | `Hava verisi: Open-Meteo.com` (bağlantılı) |
| Bayat (45 dk–3 sa) | `Tahmini hava durumu` | `İstanbul · son bilinen tahmin (2 sa önce)` | Aynı |
| Yok/hata/sonrası | `Dekoratif` (mevcut) | Mevcut `ambience_now` (mevsim·faz) | — |
| Kapalıyken (hava kapalı ama konum seçili) | `Dekoratif` | Konum satırı "Hava kapalıyken yalnızca mevsim görünür" notuyla | — |

Kalıcı tanım cümlesi (panel altı, `ambience_decorative_note`'un hava karşılığı):
*"Seçtiğiniz konum için güncel model tahminidir; ölçüm veya uyarı değildir.
Veri: Open-Meteo (CC BY 4.0). Konumunuz cihazınızda saklanır."*
Tüm hava metinleri 4 dilde yazılır. **Yasak kelimeler sürer:** "şu an yağıyor",
"ölçüldü", "gerçek zamanlı" — izinli kalıp: "tahmini", "model tahmini", güncelleme yaşı.

### 6.5.8 Seçeneklerin özet puanlaması ve **önerilen yol**

Ölçek: ● yüksek/iyi, ◐ orta, ○ düşük/kötü. Puanlar gizlilik ağırlıklıdır (Bölüm 5 nedeniyle).

| Yol | Gizlilik | Lisans/maliyet | Sürtünme | Karmaşıklık | Dürüstlük uyumu | Sonuç |
| --- | --- | --- | --- | --- | --- | --- |
| **A. Elle şehir + Open-Meteo doğrudan + blend (Faz 1)** | ● | ◐ (ticari statü şartı) | ◐ | ● düşük | ● | ✅ **Önerilen başlangıç** |
| B. Elle şehir + Open-Meteo **proxy** + blend | ◐ (sunucu log riski yönetilirse ●) | ◐ | ◐ | ◐ | ● | A'nın hacim/statü evrimi |
| C. Geolocation + Open-Meteo + blend | ◐ | ◐ | ● (tek dokunuş, izin hariç) | ◐ (başlık + onam) | ● | ◐ Faz 2 adayı |
| D. MET Norway proxy + blend | ● (proxy log'suz ise) | ● (ticari dahil CC BY) | ◐ | ○ (UA/proxy/önbellek disiplini) | ● | ◐ Ticari statü için kurumsal alternatif |
| E. OpenWeatherMap proxy + blend | ◐ | ○ (anahtar + pay-per-call) | ◐ | ◐ | ● | Yedek |
| F. `/api/geo` ülke başlığı | ○ (amaç kayması) | ● | ● | ● | ○ **yanıltıcı doğruluk** | ❌ Reddedilir |

**Önerilen yol (A → opsiyonel C):**

1. **Faz 0 (karar kapıları, kod yok):** AniSync'in Open-Meteo ücretsiz katmanına uygun
   ticari olmayan statüsü teyit edilir (uygun değilse Yol D/B'ye geçilir veya ücretli
   plan bütçelenir); `/privacy` ve aydınlatma metni hava akışını yazar; atfetme metni
   onaylanır; `data-ambience`'a hava durumu ekinin (`-weather` vb.) QA biçimi netleştirilir.
2. **Faz 1 (uygulama, kapalı varsayılan):** L1 arama + Open-Meteo `/forecast`
   (`current=temperature_2m,weather_code,wind_speed_10m,is_day,precipitation`,
   `timezone=auto`) + M2 blend + `rain` parçacığı + 45 dk/3 sa önbellek + §6.5.7 etiketleri.
   Duraklatma/reduced-motion/genel-ses sözleşmeleri aynen sürer; sahte tahmin üretmeyen düşüşler §6.5.5 matrisine göre.
3. **Faz 2 (yalnızca talep/kanıt varsa):** L2 geolocation düğmesi (başlık gevşetme + onam
   metni + yuvarlama ile), gerekirse seçilen konum fazı değerlendirmesi ve yağmur sesi
   builder'ı — her biri ayrı ürün kararıyla.

Bu yol, Bölüm 5'in "konum isteme" ilkesini **bozmadan** ilerler: Faz 1'de konum izni
yoktur, kullanıcı şehri kendisi yazar; IP'den tahmin yeniden doğmaz; hava iddiası ancak
tahmin olduğu etiketlendiğinde yapılır. En önemli maliyet (ticari statü teyidi) kod
öncesi, en ucuz zamanda ödenir.

**Faz 1 kabul kapıları (uygulama öncesi zorunlu):** ticari statü yazılı teyidi;
güncel `/privacy` metni; atfetme bağlantısı; konum silme düğmesi; sağlayıcı soyutlama
katmanı ve en azından eşleme/önbellek/düşme davranışları için §6.1.2'deki desenle
yazılacak yeni birimler testleri (WMO eşleme tablosu, TTL/bayat geçişleri, şema
reddi — hepsi ağsız/deterministik); 4 dil anahtar paritesi; duraklatma ve reduced-motion
mirasının manuel QA kanıtı (mevcut §6.1.3 listesine hava maddeleri eklenerek).

### 6.5.9 Hava dışı sonraki adaylar (kısa liste, öncelik sırasıyla)

| # | Aday | Gerekçe | Boyut |
| --- | --- | --- | --- |
| N1 | **Bileşen/hook/ses testleri** (§6.1.2) — önce `SeasonalAmbience` öznitelik+duraklatma, `AmbienceControl` Escape/`aria-pressed`, `useSeasonalAmbience` görünürlük, `audio` kapıları | R1 riskini kapatır; altyapı hazır | Orta |
| N2 | "Örnek çal" düğmesi (ana plan §13) | Sesin nasıl geldiğini duyma yolu yok; ürün kararı bekler | Küçük |
| N3 | Çok-sekme `storage` senkronu (E9) | İki sekme uyumsuzluğu sürprizi | Küçük |
| N4 | Popover geri-dönüş kenarını doğrulama/düzeltme (D5-9) | QA bulgusu olabilir | Çok küçük |
| N5 | Duraklatma listesi taraması (`/arcade`, `/dle` vb. oyun ekranları) | R2 (çürüme) | Karar + çok küçük |
| N6 | Dürüstlük metin kilit testleri (Bölüm 5 §5.5-6) | H1/H2 metinlerinin kaymasını yakalar | Çok küçük |
| N7 | Yoğunluk yorumu/test sınırı hizalama (`0.45`) | D5-6/D6-4 temizliği | Çok küçük |
| N8 | `TODO.md` anahtar sayısının `38`'e düzeltilmesi | D5-7/D6-3 temizliği | Çok küçük |

---

## 6.6 (f) Kabul kriterleri

**Test/QA tarafı (bu bölümün doğruluğu için):**

- [x] 31 sayısı hem `it` sayımıyla hem koşumla doğrulandı (14 + 10 + 7, tamamı geçti).
- [x] `locales.test.ts`'nin 6 çalışma-anı testi ve ayrı bir genel kapı olduğu netleşti
  (31'e dahil değildir).
- [x] Bileşen/hook/ses testlerinin **olmadığı** dosya glob'larıyla kanıtlandı;
  ana plan §12'nin 10 maddesi + ek kontroller listelendi.
- [x] Doc-vs-code uyumsuzlukları §6.7'de işaretlendi (31 sayısı uyumsuzluğu **yoktur**).

**Gelecek hava fazı tarafı (koddan önce):**

- [ ] Sağlayıcı seçimi + ticari statü/license teyidi yazılıdır (Faz 0 kapısı).
- [ ] KVKK/aydınlatma ve `/privacy` metni sağlayıcı, aktarım ülkesi, saklama ve silme
  haklarını yazar; hava onamı analitik onayından ayrıştırılmıştır.
- [ ] Konum modeli L1 (Faz 1) olarak kilitlendi; L3 (`/api/geo`) davranışı testle ve
  kod incelemesiyle "erişilemez" durumda tutulur; L2 başlık değişimi Faz 2 kapısına bırakılır.
- [ ] Eşleme tablosu (§6.5.3) ve etiket dili (§6.5.7) 4 dilde onaylıdır; tahmini/ölçüm
  ayrımı metinlerde korunur; atfetme bağlantılıdır.
- [ ] Önbellek/düşme matrisi (§6.5.5), duraklatma ve reduced-motion mirası ile birlikte
  manuel QA'da kanıtlanabilir; konum silme depolamayı gerçekten temizler.
- [ ] Yeni birim testleri (eşleme, TTL/bayat, şema reddi, fail-closed) mevcut 31 testin
  sayısını bilinçli biçimde artırır — §6.1.1 tablosu aynı değişiklikte güncellenir.

---

## 6.7 Doc-vs-code uyumsuzlukları

| # | Şiddet | Bulgu |
| --- | --- | --- |
| D6-1 | ✅ Uyumlu | Ana plan §11'deki **14 + 10 + 7 = 31** sayısı bugün de doğrudur (dosya içi `it` sayımı = koşum sonucu 31 geçti). |
| D6-2 | D | Ana plan §11, `locales.test.ts` satırını "4 dil anahtar paritesi + Literal `t()` anahtarları" olarak özetler; dosya ayrıca **boş-dizge yasağı** ve **sabit-Türkçe yasağı** kapılarını taşır (toplam 6 çalışma-anı testi). Ana plan eksik özetler, kapı eksik değildir. |
| D6-3 | D | `TODO.md:7` "37 anahtar × 4 dil" der; doğru sayı **38**'dir (ana plan §10 ve `i18nProductPass.ts:101-143` sayımı). Bkz. D5-7. |
| D6-4 | K | Yoğunluk alt sınırı: ana plan §3 `0.45–1.1` (işlevle uyumlu); `season.ts:32` yorumu `0.4–1.1`, test sınırı `>= 0.4`. Yorum/test gevşek — işlev doğru, hizalama adayı N7. |
| D6-5 | A | Ana plan §11 tablosunda `locales.test.ts` satırı, 31 testlik toplamın "dışında" olduğu açıkça yazılmasa da cümle bunu ima eder ("artı mevcut i18n parity kapısı"). Satırın ambiyans-spesifik değil repo-geneli kapı olduğu §6.1.1'de netleştirildi; sayı karmaşası yok, çerçeveleme muğlak. |
| D6-6 | A | Ana plan §10 dosya haritası test dosyalarını listelemez (ayrı §11'de var) ve `locales.test.ts`'yi haritada anmaz. Uyumsuzluk değil, harita/test-harita ayrımının izi; §6.1.1 tablosu bu boşluğu kapatır. |
| D6-7 | — | Bileşen/hook/ses testlerinin yokluğu ana planla **çelişmez**: §11 yalnızca yazılan testleri listeler ve kapsam iddiası taşımaz. Bu bir boşluk (R1), doküman hatası değil. |
| D6-8 | D | `data-ambience` biçimine `-reduced` eki (D5-2 ile aynı bulgu) §11/§12'deki QA maddelerinde anılmaz; Bölüm 5 §5.1.5 ve §6.1.3 ek kontrolleri bunu kapatır. |
| D6-9 | A | Şu an ambiyansta ağ çağrısı yoktur (Bölüm 5 §5.1.1); hava fazı bunu değiştireceğinden ana plan §9 cümlesi o gün **revize edilmeden** doğru kalamaz. §6.5.8 Faz 0 kapısı bunu koddan önceye alır. (Tarihsel uyumsuzluk değil, gelecek uyumu şartıdır.) |

---

## 6.8 Kaynak haritası

| Konu | Birincil kaynak |
| --- | --- |
| Test sayıları/kapsam | `src/lib/ambience/season.test.ts` (14), `src/lib/ambience/schedule.test.ts` (10), `src/store/useAmbienceStore.test.ts` (7) |
| Komşu kapılar | `src/i18n/locales/locales.test.ts` (6), `src/lib/visitGeo.test.ts` (5), `src/lib/securityHeaders.test.ts` (7) |
| Manuel QA | `docs/seasonal-ambience.md` §12 + Bölüm 5 §5.3 kenarları |
| Bilinen sınırlar | `docs/seasonal-ambience.md` §13 (yarımküre elle, önizleme yok, sabit parçacık hızları) |
| Hava fazı taban sözleşmesi | Bölüm 5 (P/H/A maddeleri, duraklatma, `/api/geo` ayrımı) |
| Sağlayıcı koşulları (özet) | Open-Meteo Terms/Pricing (ücretsiz: ticari olmayan, 600/dk·5.000/sa·10.000/gün, CC BY 4.0 atfetme); MET Norway Terms/FAQ (CC BY ticari dahil, kimlik + önbellek proxy disiplini); OpenWeatherMap Pricing/FAQ (anahtar zorunlu, ODbL, One Call pay-per-call) — uygulama tarihinde resmi sayfadan yeniden doğrulanır |
| KVKK risk envanteri | §6.5.6 (hukuki mütalaa değildir; `/privacy` → `LegalPage kind="privacy"`) |
