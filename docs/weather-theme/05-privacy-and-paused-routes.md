# Bölüm 5 — Gizlilik & dürüstlük sınırları, duraklatılan rotalar ve erişilebilirlik sözleşmesi

*Durum: **spec / sözleşme dokümanı** (kod değişikliği yok) · Tarih: 6 Aralık 2026*
*Ana plan: `docs/seasonal-ambience.md` (17 Kasım 2026, §6–§7 ve §9 bu bölümün birincil kaynağıdır)*
*Uygulama commit'i: `59fcbcc feat(ambience): mevsimsel ambiyans …` (saf motor + store + hook +
bileşenler aynı commit'te geldi; §11'deki 31 test de oradadır, bkz. Bölüm 6)*
*Bu bölümün kapsamı: mevsimsel ambiyans **özelliğinin** gizlilik/dürüstlük sözleşmesi,
duraklatılan rota sözleşmesi ve erişilebilirlik sözleşmesi. Gelecekteki "gerçek hava durumu"
fazının tasarım seçenekleri Bölüm 6'dadır; bu dosyadaki sınırlar o faz için de **değişmez
taban** olarak geçerlidir (bkz. §5.5).*

> **Okuma notu — satır referansları:** Bu dosyadaki `dosya:satır` atıfları yazım anındaki
> (6 Aralık 2026) çalışma ağacına göredir. Kod kayarsa davranış/sözleşme metni esas alınır,
> satır numarası değil.

---

## 5.0 Yönetici özeti

Mevsimsel ambiyans, tasarım gereği **hiçbir konum sinyali kullanmaz**:

1. **Konum izni yok** — kodda `navigator.geolocation` çağrısı yoktur; üstelik
   `vercel.json`'daki `Permissions-Policy: geolocation=()` başlığı bunu tarayıcı
   düzeyinde de kilitler (savunma derinliği).
2. **IP tabanlı tahmin yok** — ambiyans modülü hiçbir ağ isteği yapmaz; mevsim ve faz
   yalnızca cihazın **yerel saati + kullanıcının elle seçtiği yarımküre**den türetilir.
3. **Hava durumu servisi yok** — kar/çiçek/yaprak parçacıkları "o anki hava" iddiası
   taşımaz; panelde "Dekoratif" rozeti ve kapsam notu bunu açıkça yazar.
4. **Duraklatılan rotalar** (`/watch-party`, `/music-quiz`, `/voice-duel`,
   `/anime-life-sim`) katmanı, sesi ve `html[data-ambience]` özniteliğini tamamen keser.
5. **Erişilebilirlik** üç katmanlıdır: katman DOM'u `aria-hidden` + `pointer-events-none`;
   `prefers-reduced-motion` parçacıkları JS kapısıyla kapatır (panelde gerekçesi yazılır);
   panel düğmeleri ≥44 px + `aria-pressed` + grup etiketleriyle bildirilir.

Bu bölümün asıl işi, yukarıdaki beş ilkeyi **denetlenebilir sözleşme maddelerine** çevirmek
ve ana plan ile kod arasındaki küçük ama dürüstlük açısından önemli uyumsuzlukları
işaretlemektir (§5.7). En kritik nüans şudur: *"IP tabanlı tahmin yok"* ilkesi
**ambiyans özelliği için** hâlâ birebir doğrudur; ancak uygulama genelinde `ee1b939`
commit'iyle eklenen `/api/geo` ziyaret sayacı, artık Vercel kenar başlıklarından **kaba
ülke/bölge kodu** okumaktadır (§5.1.4). İkisi karıştırılırsa hem gizlilik iddiası hem de
gelecek hava fazı tasarımı yanlış kurulur.

---

## 5.1 (a) Mevcut durum — kod referanslarıyla

### 5.1.1 Veri akışı: ambiyans hiçbir yere veri göndermez

| Katman | Dosya | Ne yapar | Ne **yapmaz** |
| --- | --- | --- | --- |
| Saf motor | `src/lib/ambience/season.ts:1-8, 76-128` | `Date` + `hemisphere` → mevsim/faz/parçacık/vurgu/palet/yoğunluk | Ağ, depolama, saat okuma (girdi açıkça verilir) |
| Zamanlayıcı | `src/lib/ambience/schedule.ts` | 15/27/45 dk taban + ±%20 sapma; uyku sonrası toplu patlama yok | — |
| Ses | `src/lib/ambience/audio.ts:254-259` | Web Audio ile sentez, tavan `0.05 × kullanıcı seviyesi` | Ses dosyası, ağ, döngü |
| Tercih deposu | `src/store/useAmbienceStore.ts:23, 54-92` | Yalnızca `{mode, hemisphere}` → `localStorage` anahtarı `anisync_ambience` | Hesap/cihaz kimliği, analitik |
| Orkestrasyon | `src/hooks/useSeasonalAmbience.ts` | 60 sn profil tazeleme, görünürlük, rota, tek vurgu saati | `fetch`, beacon, telemetri |
| Katman | `src/components/SeasonalAmbience.tsx` | Sabit ton + canvas; `aria-hidden` sarmalayıcı | Tıklama alma, odak alma |
| Panel | `src/components/AmbienceControl.tsx` | Mod/yarımküre seçimi, dürüstlük notları | Konum isteme |

Doğrulama yöntemi (yazım anında): `src/lib/ambience/**`, `src/hooks/useSeasonalAmbience.ts`,
`src/components/SeasonalAmbience.tsx` ve `src/components/AmbienceControl.tsx` içinde
`fetch(`, `analytics`, `gtag`, `trackEvent`, `sendBeacon`, `geolocation`,
`getCurrentPosition` aramaları **sıfır eşleşme** verdi. Tek depolama yüzeyi
`useAmbienceStore`'daki `localStorage` okuma/yazma kapısından (`loadInitial`/`persist`,
`useAmbienceStore.ts:75-92`) ibarettir ve ikisi de try/catch içindedir: gizli modda veya
depolama kapalıyken uygulama çökmez, varsayılan/calm ile oturum boyu çalışır.

### 5.1.2 Dürüstlük dil sistemi (kullanıcıya görünen sözler)

Dürüstlük iddiası yalnızca koda değil **metinlere** de kilitlidir. TR karşılıkları
`src/i18nProductPass.ts:100-143` (38 anahtar × 4 dil; bkz. uyumsuzluk D5-7):

| Anahtar | TR metin | Rolü |
| --- | --- | --- |
| `ambience_badge` | `Dekoratif` | Rozet (`AmbienceControl.tsx:106-108`) |
| `ambience_subtitle` | `Dekoratif mevsim katmanı — hava durumu veya canlı veri kullanmaz.` | Başlık altı kapsam notu (`:111-113`) |
| `ambience_decorative_note` | `Tamamen dekoratif; canlı yayın, hava durumu veya içerik iddiası yoktur. Sesler tarayıcıda üretilir, üçüncü taraf kayıt kullanılmaz.` | Panel altı (en güçlü iddia) (`:257-259`) |
| `ambience_hemisphere_note` | `Konum izni istenmez; mevsimi kendin seçersin.` | Yarımküre gerekçesi (`:195-197`) |
| `ambience_paused_route` | `Bu ekranda ambiyans duraklatıldı (video, müzik veya mikrofon kullanımı).` | Duraklatmada panel notu (`:252-256`) |
| `ambience_reduced_motion` | `Hareket azaltma açık: parçacıklar kapalı, yalnızca sabit ton gösteriliyor.` | Reduced-motion notu (`:247-251`) |

Kod yorumları da aynı sınırı tekrarlar: `season.ts:4-8` ("Konum izni **istenmez** …
'Canlı' hiçbir iddia yoktur"), `AmbienceControl.tsx:42-43`, `Layout.tsx:279`
(`{/* Seasonal ambience (decorative; no weather/live data) */}`).

Dikkat noktası: paneldeki `ambience_now` — `Şu an: {{season}} · {{phase}}`
(`i18nProductPass.ts:105`, `AmbienceControl.tsx:122-127`) — "şu an" kelimesini içerir ama
iddia **mevsim/faz**adır, hava değildir. Bu, §5.2.2'deki yasak-kelime kuralının istisnası
olarak bilinçli kabul edilmelidir; gelecek hava fazında bu etiketin yanına hava metni
eklenirse "şu an" artık hava iddiasına da kayar (Bölüm 6 §6.5.7).

### 5.1.3 Konum reddinin üç katmanı

1. **Kod katmanı:** `navigator.geolocation` çağrısı yoktur (grep: sıfır eşleşme).
   Yarımküre, kullanıcının panelden elle seçtiği bir tercihtir
   (`useAmbienceStore.ts:20`, varsayılan `north`).
2. **Tarayıcı/başlık katmanı:** `vercel.json:62-63` →
   `Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=(), magnetometer=(), gyroscope=(), accelerometer=()`
   (`/(.*)` kuralı). Yani ileride biri yanlışlıkla geolocation istese bile tarayıcı
   başlığı reddeder. Bu karar `src/lib/securityHeaders.test.ts:46-49` ile testte kilitlidir
   ("denies powerful device permissions the app never uses").
3. **Fail-closed katmanı:** bozuk/eksik/bilinmeyen kayıt asla hareketli moda yükselmez;
   `resolveStoredAmbience` (`useAmbienceStore.ts:54-68`) → `calm` + `north`.

Gelecek hava fazı için sonuç: geolocation tabanlı **herhangi** bir seçenek,
`vercel.json` başlığının `geolocation=(self)` yapılmasını **ve** `securityHeaders.test.ts`'nin
bilinçli olarak güncellenmesini gerektirir — Bölüm 6 bunu ayrı bir karar kapısı olarak ele alır.

### 5.1.4 Önemli ayrım: `/api/geo` ziyaret sayacı ambiyans değildir

Uygulama genelinde, ambiyanstan **sonra** eklenen bir yüzey vardır ve Bölüm 5 bunu
ambiyansın gizlilik iddiasına yamamadan, ayrı bir satır olarak kayda geçirir:

| | Ambiyans (bu bölüm) | Ziyaret sayacı (`ee1b939`) |
| --- | --- | --- |
| Dosyalar | `src/lib/ambience/*`, `useSeasonalAmbience`, `SeasonalAmbience`, `AmbienceControl` | `server/api/geo.ts`, `src/lib/visitGeo.ts`, `src/hooks/useSiteVisits.ts`, `firestore.rules:513-527` |
| Konum sinyali | **Yok** (yerel saat + elle yarımküre) | Vercel kenar başlıkları `x-vercel-ip-country` / `-region` (`visitGeo.ts:51-57`) |
| IP | İşlenmez | Yanıta/kayda **girmez**; başlıktan yalnızca ülke/bölge kodu okunur (`server/api/geo.ts:19-24`) |
| Ağ çıkışı | Yok | `GET /api/geo` (`credentials: 'omit'`, `useSiteVisits.ts:52-65`) + Firestore `siteVisits` kaydı (`at` + isteğe bağlı kodlar) |
| Önbellek | — | `Cache-Control: private, no-store`, `X-Robots-Tag: noindex, nofollow` (`server/api/geo.ts:21-23`) |
| Amaç | Dekorasyon | Günlük ziyaret sayacı + ülke dağılımı (`/online`) |

Kurallar tarafı da aynı sınırı korur: `firestore.rules:513-527` yalnızca
`['at','country','region']` anahtarlarına, `at == request.time`'a ve kod biçimlerine izin
verir; `ip`/`uid`/`UA` yazımı reddedilir (kural testi: `tests/rules/firestore.rules.test.ts:346+`).
`api/geo.js` derlenmiş kopyadır; `npm run verify:api` (`build:api && git diff --exit-code -- api`)
kayması yakalar.

**Sözleşme sonucu:** Ana plan §9'daki *"IP tabanlı tahmin yok"* cümlesi ambiyans için
doğrudur ama kapsamı yazılı olmadığı için uygulama-geneli sanılabilir (uyumsuzluk D5-5).
Bu bölümden itibaren doğru ifade: **"Ambiyans IP/konum kullanmaz. Ziyaret sayacı, IP'yi
saklamadan yalnızca kaba ülke/bölge kodunu kullanır ve ambiyans bunu tüketmez."**
Gelecek hava fazında `/api/geo`'nun yeniden kullanılması **amaç kayması** olur; Bölüm 6 §6.5.2-L3
bunu hava konumu kaynağı olarak reddeder.

Benzer kapsam uyarısı analitik için de geçerlidir: `App.tsx:61-64`'te uygulama-geneli
`AnalyticsRouteTracker` + `AnalyticsConsent` vardır. *"Analitik olayı gönderilmez"*
(ana plan §9) ambiyans modüllerinin kendi davranışudur; uygulama genelinde analitik
yüzeyinin varlığı bu iddiayı çürütmez ama cümle kapsamı belirtilmeden okunmamalıdır.

### 5.1.5 `html[data-ambience]` QA özniteliği

`SeasonalAmbience.tsx:187-199`:

- `mode === 'off'` veya `paused` ise öznitelik **silinir** (`delete root.dataset.ambience`).
- Aksi hâlde `"<mevsim>-<faz>-<mod>"` yazılır; `prefers-reduced-motion` açıksa
  **`-reduced` eki** eklenir (ör. `winter-day-calm-reduced`).
- Effect cleanup'ı da siler; tek sahip bu bileşendir.

Öznitelik kişisel veri içermez (mevsim/faz/mod/erişilebilirlik durumu). Ana plan §9 yalnızca
üç parçalı biçimi yazar; `-reduced` eki D5-2 olarak işaretlidir. QA'da bu öznitelik,
*paneli açmadan* "parçacık gerçekten kapalı mı, rota gerçekten duraklatıldı mı" sorusunun
en ucuz kanıtıdır — Bölüm 6'daki manuel QA listesi bunu kullanır.

---

## 5.2 (b) Sözleşmeler ve sınırlar

### 5.2.1 Gizlilik sözleşmesi (normatif)

| # | Madde | Kanıt |
| --- | --- | --- |
| P1 | Ambiyans **konum izni istemez**; `navigator.geolocation` çağrılamaz. | Kod grep sıfır + `vercel.json` başlığı |
| P2 | Ambiyans **IP'den konum türetemez**; `/api/geo`, `visitGeo` ve ziyaret sayacı bu özellikle senkronize/ilişkili değildir. | Dosya ayrımı (bkz. §5.1.4) |
| P3 | Tercih yalnızca `localStorage: anisync_ambience` içinde `{mode, hemisphere}` tutulur; hesap, cihaz kimliği, zaman damgası eklenemez. | `useAmbienceStore.ts:23,85-92` |
| P4 | Ambiyans olayı **analitiğe/telemetriye gönderilmez**; modülde `fetch`/beacon yoktur. | §5.1.1 |
| P5 | Bozuk kayıt fail-closed'dır: bilinmeyen → `calm`, yarımküre bilinmezse `north`. Asla `full`'a yükseltme yok. | `resolveStoredAmbience` + testler |
| P6 | Üçüncü taraf ses/görsel kaydı yoktur; duyulan her şey tarayıcıda sentezlenir. Dolayısıyla lisans/atfetme borcu da doğmaz. | `audio.ts:14-15` |

### 5.2.2 Dürüstlük sözleşmesi (normatif)

| # | Madde |
| --- | --- |
| H1 | Panelde "Dekoratif" rozeti (`ambience_badge`) ve iki kapsam notu (`ambience_subtitle`, `ambience_decorative_note`) **koşulsuz** görünür; mod/rotalar ne olursa olsun kaldırılamaz. |
| H2 | Yasak iddialar: "canlı", "gerçek zamanlı hava", "şu an yağmur/kar var", sıcaklık/konum iddiası. Tek istisna: `ambience_now`'daki mevsim/faz bildirimi (§5.1.2). |
| H3 | Parçacık türü (kar/taç yaprağı/yaprak/toz/ateş böceği) **takvimden** gelir; hava gözlemi gibi sunulamaz. Kar parçacığı, o sırada gerçekten kar yağdığı anlamına gelmez ve metin bunu söylemez. |
| H4 | Ses vurgusu ürün kuralına tabidir: tek genel ses tercihi (`useSoundStore.enabled`), kullanıcı etkileşimi olmadan `AudioContext` yok, tavan `0.05`. Ambiyansa özel ikinci ses anahtarı açılamaz. |
| H5 | QA özniteliği (`data-ambience`) yalnızca mevsim/faz/mod/reduced bilgisi taşır; konum/tercih metni sızdırılamaz (P3 ile birlikte düşünülür). |
| H6 | Bu sözleşme gelecek hava fazında **gevşetilemez sessizce**: herhangi bir hava verisi eklenirse rozet/metin "tahmini hava durumu" diline bilinçli olarak evrilmeli, tarih/kaynak/atfetme yazılmalı ve bu bölüm revize edilmelidir (Bölüm 6 §6.5.7). |

### 5.2.3 Duraklatılan rotalar sözleşmesi

**Liste (kodla birebir doğrulandı):** `src/lib/ambience/season.ts:142-147`

```ts
const PAUSED_ROUTE_PREFIXES = [
  '/watch-party',
  '/music-quiz',
  '/voice-duel',
  '/anime-life-sim',
] as const;
```

| Rota | Gerekçe (kod yorumu `season.ts:133-141` + ana plan §6) | Alt yollar |
| --- | --- | --- |
| `/watch-party` | Video izlenirken parçacık/ses dikkat dağıtır | `/watch-party/:roomId` (`App.tsx:92-93`) prefix kuralıyla kapsanır |
| `/music-quiz` | Ambiyans sesi cevapları maskeler | — |
| `/voice-duel` | Mikrofon kaydına ortam sesi karışır | — |
| `/anime-life-sim` | Oyunun kendi ses tasarımı/atmosferi var | — |

**Eşleşme kuralı** (`season.ts:149-152`): `pathname === prefix || pathname.startsWith(prefix + '/')`.
Yani `/watch-party/room-1` duraklatılır; `/watch`, `/anime-life-simulator`, `/discover`
duraklatılmaz. Bu negatif durum testle kilitlidir (`season.test.ts:119-124`).

**Kesme mekanizması — üç katman, üçü de zorunlu:**

1. **Render katmanı:** `SeasonalAmbience.tsx:283` — `mode === 'off' || paused` ise `null`;
   ton `<div>`'i ve canvas hiç DOM'a girmez.
2. **Öznitelik katmanı:** `SeasonalAmbience.tsx:189-192` — `data-ambience` silinir
   (QA kanıtı kaybolur; katman yok demektir).
3. **Ses/zamanlayıcı katmanı:** `useSeasonalAmbience.ts:117-119` altında
   `particlesActive` ve `audioActive` `false` olur; vurgu saati effect'i cleanup'ta
   `clearTimeout` + `stopAmbientAudio()` çalıştırır (`:149-152`). Çalan vurgu 120 ms
   fade ile söner (`audio.ts:73-99`: `exponentialRampToValueAtTime(0.0001, now + 0.12)`,
   osilatörler `now + 0.15`'te durur).

**Panel davranışı duraklatmada:** `AmbienceControl` hâlâ monte edilir (masaüstü popover
`Layout.tsx:555`, mobil inline `Layout.tsx:828-832`) ve panel `ambience_paused_route`
notunu gösterir (`AmbienceControl.tsx:252-256`). Kullanıcı bu ekranda modu değiştirebilir;
değişiklik rotadan çıkınca etkisini gösterir. Bu bilinçli bir seçimdir (ayar erişilebilir
kalır) ama §5.4-R4 riskini doğurur.

**Yeni rota ekleme kuralı (ileriye dönük):** İçeriği video, müzik cevabı, mikrofon kaydı
veya kendi tam ses tasarımıyla çalışan bir ekran eklenirse bu listeye **aynı gün** eklenir;
liste `PAUSED_ROUTE_PREFIXES` dışında tanımlanamaz (tek kaynak). Aday değerlendirme ölçütleri
Bölüm 6 §6.5.9'dedir.

### 5.2.4 Görünürlük ve zaman sözleşmesi (duraklatmanın ikizi)

- Profil dakikada bir tazelenir; sekme görünür olunca anında tazelenir
  (`useSeasonalAmbience.ts:96-110`). Böylece saatler sonra eski faz görünmesi engellenir.
- Sekme gizliyken `particlesActive`/`audioActive` `false`; canvas effect'i kapanır,
  vurgu saati kurulmaz. Canvas render döngüsünde ayrıca `document.hidden` erken dönüşü
  vardır (`SeasonalAmbience.tsx:253-256`) — iki kilit birbirinin yedeğidir.
- Kullanıcı etkileşimi kilidi: `navigator.userActivation` desteklenmeyen tarayıcılarda
  (Firefox/Safari) ilk `pointerdown`/`keydown` bir kez işaretlenir
  (`useSeasonalAmbience.ts:35-63`). Etkileşim olmadan tek örnek bile çalmaz; bu, tarayıcı
  autoplay politikasıyla uyumlu bir "ses dayatılamaz" sözleşmesidir.

### 5.2.5 Erişilebilirlik sözleşmesi (normatif)

| # | Madde | Kanıt |
| --- | --- | --- |
| A1 | Dekoratif katman ekran okuyucuya ve klavye gezinmesine **görünmez**: sarmalayıcı `aria-hidden="true"`, `pointer-events-none`, `-z-10` sabit konumlu; düzen/scroll'a girmez. | `SeasonalAmbience.tsx:286` |
| A2 | `prefers-reduced-motion: reduce` → **parçacık yok**, yalnızca sabit ton; gerekçe panelde yazılır. Ses hareket olmadığı için ayrıca kapatılmaz (genel ses tercihine tabidir). | `useSeasonalAmbience.ts:75-76,118`; `AmbienceControl.tsx:247-251`; `data-ambience` `-reduced` eki |
| A3 | Global CSS bloğu (`index.css:240-250`) animasyon/geçiş sürelerini 0.01 ms'ye indirir ve **canvas'ı tek başına durduramaz**; bu yüzden A2'deki JS kapısı zorunludur, CSS yedeği yeterli sanılamaz. | İki katmanın ayrımı §5.2.5 |
| A4 | Tüm panel düğmeleri ≥44×44 px; mod/yarımküre grupları `role="group"`, düğmeler `aria-pressed`. | `AmbienceControl.tsx:139,146,149,170-184`; `.touch-target` `index.css:49-55` |
| A5 | Popover: `role="dialog"` + `aria-label`, tetikte `aria-haspopup="dialog"`/`aria-expanded`; Escape ve dış `mousedown` ile kapanır; rota değişiminde (açıldığı pathname'den çıkınca) kapanır. | `:285,296-314,371-374,390-393` |
| A6 | Odak halkası her yerde görünür: `:focus-visible` 3 px outline. | `index.css:252-256` |
| A7 | Panel metinleri TR/EN/JA/FR; anahtar paritesi testi kapıdır (Bölüm 6). | `season.test.ts:127-156` + `locales.test.ts` |

**Kapsam dışı (bilinçli boşluklar):** `prefers-reduced-transparency`,
`prefers-contrast`, `forced-colors` için özel davranış yoktur. Sabit ton düşük alfalıdır
ama yüksek kontrast/forced-colors modunda sistem tonu ezer; bu kabul edilmiş bir sınırdır,
sözleşme ihlali değildir (bkz. Bölüm 6 §6.5.9 adayları).

---

## 5.3 (c) Kenar durumları

| # | Senaryo | Mevcut davranış | Değerlendirme |
| --- | --- | --- | --- |
| E1 | `/watch-party/room-1` gibi alt yol | Prefix kuralı duraklatır | Doğru; testli (`season.test.ts:113`) |
| E2 | `/anime-life-simulator`, `/watch` | Duraklatılmaz | Doğru; testli (`:122-123`) — gelecekte benzer isimli rota açılırsa yine doğru çalışır |
| E3 | Duraklatılan rotaya vurgu çalarken giriş | Saat cleanup: timeout iptal + 120 ms fade | Doğru; bileşen/hook testi yok, manuel QA gerekli (Bölüm 6) |
| E4 | Popover açıkken rota değişimi, sonra **aynı pathname'e dönüş** | `openPath === location.pathname` yeniden `true` olabileceğinden panel kendini yeniden açmış görünebilir | **Şüpheli kenar** — D5-9; manuel QA ile doğrulanmalı |
| E5 | Sekme uyku/gizli → dönüş | Saat "kaçırılanları patlatmaz", yeni aralık başlar; profil anında tazelenir | Doğru (schedule testi + hook görünürlük) |
| E6 | `prefers-reduced-motion` oturum içinde açılır/kapanır | `useMediaQuery` change listener'ı anında günceller; canvas sökülür, öznitelik `-reduced` alır | Doğru tasarım; hook testi yok |
| E7 | `localStorage` kapalı/gizli mod | İlk yük varsayılan, yazma sessizce düşer (oturum boyu) | Doğru fail-soft; `loadInitial`/`persist` test edilmiyor |
| E8 | Bozuk kayıt (`party`, `true`, JSON değil) | `calm`/`north` | Doğru + testli (7 test, Bölüm 6) |
| E9 | İki sekmede farklı mod seçimi | **Diğer sekme senkronize olmaz** (`storage` event dinleyicisi yok); eski sekme eski modla devam eder | Bilinen sınır; kabul veya aday (§5.5) |
| E10 | `AudioContext` askıda (autoplay engeli) | `playAmbientAccent` sessizce döner (`audio.ts:259`) | Doğru; ses "kaybolmuş" hissi riski §5.4-R5 |
| E11 | Firefox/Safari (`userActivation` yok) | İlk pointer/key sonrası kilit açılır; tuşla açan kullanıcı da duyabilir | Doğru; tek odaklı test yok |
| E12 | Yanlış yarımküre seçimi (güneyde kuzey) | Mevsim etiketi yanlış hissi verir ama veri iddiası taşımaz; düzeltme tek tık | Bilinçli sınır (gizlilik bedeli) |

---

## 5.4 (d) Riskler

| # | Risk | Açıklama | Azaltma |
| --- | --- | --- | --- |
| R1 | **Dürüstlük aşınması / kapsam kayması** | `/api/geo` gibi komşu yüzeyler büyüdükçe "konum kullanmıyoruz" cümlesi yanlış okunabilir. | §5.1.4'teki kapsamlı ifade; her yeni coğrafi yüzey bu bölüme satır olarak eklenmeden yayınlanmaz. |
| R2 | **Duraklatma listesinin çürümesi** | Yeni video/müzik/mikrofon/oyun ekranları listeye eklenmezse ambiyans dikkat/yanıt çakışması yaratır. Adaylar: oyun ekranları (`/arcade`, `/dle` vb.) kendi sesleriyle yarışabilir; liste bugün yalnızca 4 rotadır. | §5.2.3 "aynı gün ekleme" kuralı + Bölüm 6 §6.5.9 taraması. |
| R3 | **Yanlış hava algısı** | Kullanıcı kar parçacığını "kar yağıyor" sanabilir; metinler bunu reddetse de görsel baskın gelebilir. | H1–H3; ileride rozet güçlendirme adayı (§5.5). |
| R4 | **Duraklatmada panel hâlâ değişebilir** | Kullanıcı bilmeden modu değiştirip ayrılabilir; zararsız ama sürprizli. | Kabul edilmiş davranış; isterse panel duraklatmada salt-okunur adayı. |
| R5 | **Sessiz ses kaybı** | `userActivation`/context kilitleri doğru çalışsa bile kullanıcı "ses hiç gelmiyor" diyebilir (15 dk taban aralık + önizleme yok, ana plan §13). | Bölüm 6: "örnek çal" adayının ürün kararı olarak ayrıca değerlendirilmesi. |
| R6 | **Erişilebilirlik regresyonu test dışı** | Canvas/hook/panel bileşen testleri yoktur; 44 px, `aria-pressed`, Escape davranışı yalnızca manuel QA'ya emanet. | Bölüm 6 §6.1.2 ve §6.5.9-N1 bileşen test adayları; `@testing-library/react` zaten mevcut. |
| R7 | **Başlık kilidinin yanlışlıkla gevşetilmesi** | Gelecekte `geolocation=()` kaldırılırsa koruma sessizce düşer. | `securityHeaders.test.ts` kapısı + Bölüm 6'daki açık karar kapısı. |

---

## 5.5 (e) İleriye dönük adaylar (bu bölümün sınırları içinde)

Bunlar hava fazı **değildir**; sözleşmeyi güçlendiren küçük adaylardır. Hava fazının tam
tasarımı Bölüm 6 §6.5'tedir ve aşağıdaki hiçbir aday o fazın yerine geçmez.

1. **Çok-sekme senkronu değerlendirmesi:** `storage` event ile `anisync_ambience`
   değişimini dinleyip store'u güncellemek (E9). Gizlilik etkisi yoktur; karmaşıklık düşüktür.
2. **`prefers-reduced-transparency` değerlendirmesi:** Destekleyen tarayıcıda sabit tonu
   azaltmak/kapatmak. Yukarıdaki kapsama-dışı boşluğunu kapatır.
3. **Popover geri-dönüş davranışı onarımı/doğrulaması:** E4 kenarı manuel QA ile kesinleşir;
   gerekirse rota değişiminde `openPath` sıfırlama.
4. **Duraklatma liste taraması:** §5.2.3 ölçütleriyle `/arcade`, `/dle`, `/scenes` gibi
   ekranların ambiyansla çakışıp çakışmadığının ürün kararı olarak gözden geçirilmesi.
5. **"Örnek çal" düğmesi (ana plan §13):** Ayrı ürün kararı; H4'e (tavan/etkileşim kilidi)
   uyarak tek seferlik önizleme. Bu bölümün gizlilik sözleşmesini etkilemez.
6. **Metin kilit testleri:** `ambience_badge`/`subtitle`/`decorative_note` içeriklerinin
   yanlışlıkla "canlı/hava" diline kaymasını yakalayan Bölüm 6 test adayı.

---

## 5.6 (f) Kabul kriterleri

Bu bölümün sözleşmesi, aşağıdaki maddelerin **tamamı** manuel QA veya test kanıtıyla
doğrulanabildiğinde sağlanmış sayılır:

- [ ] **P1–P2:** Ambiyans panelinde konum/ip istemi yoktur; tarayıcı konsolunda/ağda
  ambiyans kaynaklı istek yoktur; `Permissions-Policy` içinde `geolocation=()` hâlâ durur.
- [ ] **P3/P5:** `localStorage`'da yalnızca `anisync_ambience = {mode, hemisphere}` vardır;
  bozuk değer → `calm`+`north`.
- [ ] **H1:** Panel her modda "Dekoratif" rozeti + iki kapsam notunu gösterir (TR/EN/JA/FR).
- [ ] **Duraklatma:** Dört rotada ve `/watch-party/:roomId`'de katman `null`, canvas yok,
  `data-ambience` yok, çalan vurgu söner; `/`, `/discover`, `/watch` gibi komşu rotalarda
  katman sürer.
- [ ] **Görünürlük:** Sekme gizliyken çizim/saat durur; dönüşte tek profil tazeleme olur,
  toplu ses patlaması olmaz.
- [ ] **A1–A7:** Ekran okuyucu katmanı bulamaz; reduced-motion'da parçacık yok + panel
  notu var + öznitelikte `-reduced`; düğmeler ≥44 px (QA ölçümü, özellikle tetik düğmesi —
  bkz. D5-8); popover Escape/dış tıkla kapanır; dört dilde panel metni tamdır.
- [ ] **Kapsam ayrımı:** `/api/geo` ve analitik yüzeylerinin ambiyansla **ilişkisiz** olduğu,
  yeni bir coğrafi/telemetri yüzeyi eklenmeden önce bu bölümün güncelleneceği kabul edilir.

---

## 5.7 Doc-vs-code uyumsuzlukları (bu bölümde işaretlenenler)

Şiddet: **D** = doküman hatası/dil hassasiyeti, **K** = kod/yorum uyumu, **A** = belirsizlik,
doğrulama ister. Hiçbiri çalışma-zamanı hata kanıtı değildir; düzeltmeler Bölüm 6'daki
sonraki-adım adaylarına aittir (bu doküman düzeltme yapmaz, yalnızca kayda geçirir).

| # | Şiddet | Uyumsuzluk | Kanıt |
| --- | --- | --- | --- |
| D5-1 | D | Ana plan §2 düz yazısı "`calm` … ses yok" der; oysa §2 tablosu ve §13 doğru söyler: `calm`'da da genel ses açıksa seyrek vurgu çalar. Kod: `audioActive` koşulu `mode !== 'off'` (`useSeasonalAmbience.ts:119`). | Ana plan §2 vs §13; `useAmbienceStore.ts:8` yorumu da aynı gevşek dili taşır ("ses yok"). |
| D5-2 | D | Ana plan §9 öznitelik biçimini `<mevsim>-<faz>-<mod>` yazar; kod `-reduced` ekini de ekler. | `SeasonalAmbience.tsx:193-195` |
| D5-3 | D | Ana plan §6 "katman hiç monte edilmez" der; bileşen+hook `Layout`'ta monte kalır, `null` döner — DOM'daki ton/canvas yoktur ama 60 sn'lik profil aralığı ve dinleyiciler sürer. İfade "hiç monte edilmez" yerine "hiç çizilmez/çalıştırılmaz (vurgu saati hariç)" olmalı. | `Layout.tsx:280`; `SeasonalAmbience.tsx:283`; `useSeasonalAmbience.ts:96-110` |
| D5-4 | D | Ana plan §4 "calm + ses kapalı = sıfır zamanlayıcı" yalnızca **vurgu saatini** anlatır; profil aralığı (`setInterval 60_000`) her durumda kurulur. | `useSeasonalAmbience.ts:98,123-126` |
| D5-5 | A | Ana plan §9 "IP tabanlı tahmin yok / analitik olayı gönderilmez" cümleleri kapsam belirtmez; uygulama genelinde `/api/geo` (`ee1b939`) ve `AnalyticsRouteTracker/Consent` vardır. Ambiyans için doğru, uygulama-geneli okumada yanıltıcı. | §5.1.4 |
| D5-6 | K | Ana plan §3 yoğunluk aralığı `0.45–1.1` (doğru); `season.ts:32` yorumunda `0.4–1.1`, test sınırı `>= 0.4` (`season.test.ts:98`). Yorum/test gevşek, işlev (`densityFor` min 0.45) dar. | `season.ts:103-108` |
| D5-7 | D | `TODO.md:7` "37 anahtar × 4 dil" der; doğru sayı 38'dir (ana plan §10 ve kod sayımı). | `i18nProductPass.ts:101-143` sayımı |
| D5-8 | A | Ana plan §7 "tüm düğmeler en az 44×44 px" der. Panel düğmeleri `min-h-[44px]`; tetik düğmesinde `h-10` + `.touch-target` (min 44) birlikte vardır (`AmbienceControl.tsx:375`, `index.css:49-55`). Yükseklik niyet olarak sağlanır; genişlik mobilde içerik bağımlıdır — **QA ölçümü gerekir**, kesin ihlal iddia edilmez. | Bkz. §5.6 |
| D5-9 | A | Ana plan §7/§12 popover'ın rota değişiminde kapandığını söyler; `openPath === pathname` deseni aynı pathname'e dönüşte paneli yeniden açabilir (E4). Davranış manuel QA ile kesinleştirilmeli. | `AmbienceControl.tsx:283-285` |
| D5-10 | D | Ana plan §6 gerekçesi Voice Duel için "mikrofon kaydı" der ve bu hâlâ listedeki gerekçedir; ancak küresel `Permissions-Policy: microphone=()` başlığı güncel durumda mikrofonu zaten kapatır — Voice Duel'ün mevcut mikrofon akışı bu dokümanın dışındadır. Duraklatma kararı etkilenmez; gerekçe dili "mikrofon kullanımı" olarak genellenebilir. | `vercel.json:63`; `season.ts:139` |

---

## 5.8 Kaynak haritası

| Konu | Birincil kaynak |
| --- | --- |
| Gizlilik/dürüstlük ilkeleri | `src/lib/ambience/season.ts:1-8`; `docs/seasonal-ambience.md` §9 |
| Panel metinleri | `src/i18nProductPass.ts:100-143`; `src/components/AmbienceControl.tsx:42-43,99-262` |
| Duraklatma listesi/mekanizma | `src/lib/ambience/season.ts:133-152`; `src/hooks/useSeasonalAmbience.ts:116-153`; `src/components/SeasonalAmbience.tsx:183-199,283-286` |
| Erişilebilirlik | `src/components/AmbienceControl.tsx:139-197,296-314,368-399`; `src/index.css:48-55,240-256`; `src/lib/useMediaQuery.ts` |
| Tercih/fail-closed | `src/store/useAmbienceStore.ts:23-109` |
| Komşu coğrafi yüzey (ayrı amaç) | `server/api/geo.ts`; `src/lib/visitGeo.ts`; `src/hooks/useSiteVisits.ts:49-79`; `firestore.rules:509-527` |
| Testler | Bölüm 6 §6.1 (bu bölümdeki davranışların hangileri testlidir, hangileri yalnızca manuel QA'dır) |
