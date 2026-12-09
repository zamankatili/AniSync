# AniSync — Z Raporu (9 Aralık 2026 Kapanışı + 10 Aralık Performans Eki)

*9-10 Aralık 2026 · Kapsam: `anisync-tau.vercel.app` (üretim) + yerel `master`/`main` · HEAD: `25a6a54` · Önceki Z raporu: 14 Kasım 2026 (bu dosyanın altında arşivde)*

---

## 0. Özet (TL;DR)

14 Kasım Z raporundan bugüne **104+ commit** atıldı (toplam tarihçe: 221+ commit). Dönemin ana eksenleri: kalıcılık/retention Faz 1-3, güvenlik/kurallar sertleştirme, performans P0/P1, sohbet derinleştirme, içerik genişletme (Xianxia/Donghua, MusicQuiz 96, DLE 43), bölgeye göre otomatik dil, birleşik ses ikonu seti, ses+haptik+görsel mikro geri bildirim katmanı (`24f66af`) ve 10 Aralık performans turu (`fb2226a`, `a8dcde3`, `25a6a54`; canlı deploy `Last-Modified 22:12 GMT`).

| Ölçüm | 14 Kasım Z | 9 Aralık (bugün, taze ölçüm) |
|---|---|---|
| Test dosyası / test | 23 dosya / 204 | **91 dosya / 931** (`npm run verify` exit 0, 10 Aralık'ta tekrar koşuldu) |
| ESLint | 0 hata / 485 uyarı | **0 hata / 424 uyarı** |
| Giriş chunk'ı (`index-*.js`, yerel build) | ~776,7 kB | **960,31 kB** (gzip 307,49) — 10 Aralık perf turunda 1.023,27 → 960,31 kB |
| `firebase-*.js` | 741,2 kB | **793,37 kB** (gzip 192,87) |
| `charts-*.js` (recharts) | 415,7 kB | **425,39 kB** (gzip 122,93) |
| `AnimeLifeSim-*.js` (lazy rota) | 324,1 kB | **405,65 kB** (gzip 124,66) |
| `index-*.css` | 133,9 kB | **158,26 kB** |
| Lighthouse (a11y/BP/SEO) | 21 rota → 1.00 | **4 rota örneklemi: 1.00** (BP'deki 96 ara durumu font inline `onload` CSP raporuydu; `25a6a54` ile 100 — §2.4) |
| Lighthouse Performance | ölçülemedi | **ölçüldü (lab): 57-89** (home 57; music-quiz 89 — §2.4) |

## 1. Dönem özeti (15 Kasım → 9 Aralık, temalar)

Temsilî commit'ler; tam liste `git log --since="2026-11-14"` (104 commit).

### Kalıcılık / retention (Faz 1-3)
- Faz 1 (`8779c85`): tek XP defteri (haftalık havuz tek-seferlik taşındı), tek yerel gün kaynağı (`dayKey`), rozet ödülleri gerçekten ödeniyor, seri dondurma (ayda 1 hak).
- Faz 2 (`d6815cc`): `/expeditions` — AniList ile doğrulanmış 3 Keşif Seferi, Tür Ustalığı, Keşif haritası, DNA uygarlık kimliği.
- Faz 3 (`fb25103`, `055b7e5`): 4 meteorolojik sezon + milestone yolculuğu/arşiv, Hoş Geldin Dönüşü kartı (≥7 gün), `civId`/`seasonBadgeIds` public aynası.

### Güvenlik / kurallar
- `usersPublic` aynası ayrımı (`ae9fe56`), `users` okuma owner+admin'e kısıtlandı (`0fa12f7`), polls/ratings delta kuralları, presence heartbeat kuralları, CSP **report-only**, `/api/health` ucu.
- `siteVisits` ziyaret sayacı, `/api/geo` ile kaba ülke/bölge (IP saklanmaz), `/online`'da ülke kırılımı (`ee1b939` ve sonrası).

### Performans (P0/P1)
- AppStore domain-split context'leri + selector hook'ları, 14 tüketici göçtü (`8a35e4d`); `charts` entry preload'undan çıkarıldı — commit mesajı **-123 KB gzip ölçümlü** diyor (`7748856`); ağır modallar lazy-mount (**-14 KB gzip entry**, commit mesajı); GlobalChat seed'i ilk açılışa kapılandı.

### Sohbet / KÖŞE
- Tek durum iki kabuk (panel + tam sayfa Cafe), yanıt/spoiler/arama/okunmamış (`21 Kas` turu, TODO'da kayıtlı); `chatRoomSummaries` denormalizasyonu + 24 emülatör senaryosu (`0596c9a`).

### İçerik genişletme
- Xianxia/Donghua: ülke filtresi, `/lore` sözlüğü (6 kayıt × 4 dil), Discover küratörlü raf (12 kayıt), Life Sim `xianxia_cultivation` evreni.
- İkonik Sahneler 15/15 resmî embed; Voice Duel 33 klip / 8 seri; DLE havuzu 20→**43**, MusicQuiz 74→**96** şarkı (`1ebd7a9`, 7 Ara).
- Günlük Öneriler yalnız bitmiş eserler (`3caf2e0`); benzer-anime arama kök-neden düzeltmeleri (`92c88c2`, `4fb9095`).

### Mevsim / hava durumu ambiyansı
- 3 mod (`off/calm/full`), tamamen sentetik ses; hava durumu teması faz 0-3: `orchestrate()` + Open-Meteo beslemesi (45 dk taze / 3 sa stale fail-closed), yağmur/sis/kuş/cırcır sentezi (`e554f82`).

### Dil / i18n
- hreflang/canonical düzeltmeleri; Weekly Challenge sorularının JA+FR çevirileri tamamlandı; **bölgeye göre otomatik dil seçimi** (`1b03b83` + düzeltme `ca98647`, 8 Ara): `/api/geo` ilk ziyarette, kayıtlı açık tercih ezilmez.

### Tasarım / UX (6-7 Ara turları)
- UI/UX denetim geçişi (`ce4c159`): reduced-motion, 44px dokunma hedefleri kapatıldı, 130 öğe ortak neo sınıflarına toplandı; utility-flip açık tema (`69f0bef`); ana sayfa sadeleştirmeleri (`4757db1`, `b2f77bd`, `352f316`).

### Son iki gün (8-9 Ara)
- `c42775d` (8 Ara): birleşik `SoundStateIcon` seti 9 yüzeyde; Maarif takvimi DST-güvenli gün hesabı + epoch-tabanlı alıntı rotasyonu + veri bütünlüğü kapıları. Doğrulama o gün: 89 dosya / 918 test.
- `24f66af` (9 Ara): **birleşik mikro geri bildirim katmanı** — `src/lib/feedback.ts` (haptik + ses + `fb-*` görsel; yalnız gerçek kullanıcı jestinde; `toggleOn`'da duyulabilir onay, `toggleOff` sessiz). Yüzeyler: Layout zili/arama/giriş, GlobalChat FAB+arama+cafe, hatırlatıcı akışları (widget/takvim/modal), global arama, oda isteği/kuyruğu. + `feedback.test.ts` (9 test).

## 2. Ölçüm detayı (9 Aralık, taze — dürüst)

### 2.1 Doğrulama kapıları (`npm run verify`, bugün yeniden koşuldu)
| Kapı | Sonuç |
|---|---|
| `npm run lint` (tsc --noEmit) | temiz |
| `npm run lint:eslint` | **0 hata / 424 uyarı** (14 Kasım: 485) |
| `npm run test` (vitest) | **90 dosya / 927 test geçti** |
| `npm run verify:api` | exit 0 (`api/` diff yok) |
| `npm run build` | ✓ (vite "built in 18.91s" + `dist/server.cjs` 63,3 kb) |
| Dağıtım | `origin/master` = `origin/main` = `24f66af` (`git ls-remote` ile doğrulandı); çalışma ağacı rapor öncesi temizdi |

### 2.2 Bundle (yerel build, 9 Ara — vite çıktısı)
| Parça | Boyut (gzip) |
|---|---|
| `index-DeIh39-y.js` (giriş) | 1.023,27 kB (327,45) ⚠️ >700 kB uyarısı |
| `firebase-BV55eJ7l.js` | 793,37 kB (192,87) ⚠️ >700 kB uyarısı |
| `index-BlOZw7Ir.js` (ikincil giriş) | 468,21 kB (154,74) |
| `charts-D2voPwqo.js` | 425,39 kB (122,93) |
| `AnimeLifeSim-*.js` (lazy rota) | 405,65 kB (124,66) |
| `VoiceDuel-*.js` / `Home-*.js` | 122,42 / 126,30 kB |
| `motion-*.js` | 129,83 kB (42,80) |
| Dil chunk'ları | ja 135,76 · fr 125,29 · tr 119,14 · en 112,69 kB |
| `index-BSLWkUPt.css` | 158,26 kB |

**Dürüst not:** Giriş chunk'ı 14 Kasım'a göre ~%32 büyüdü (776,7 → 1.023,3 kB). Büyüme tek başına "regresyon" değildir — arada 104 commit'lik özellik/i18n/içerik genişlemesi var ve ağır rotalar (Life Sim, Voice Duel, charts) lazy chunk'larda — ama girişin 1 MB'ı aşması ve `>700 kB` uyarısının geri dönmesi, sıradaki performans turunun ilk işi olmalıdır. Commit mesajlarındaki "-123 KB gzip" / "-14 KB gzip" kazançları o commit'lerin kendi ölçümleridir; bugün yeniden ölçülmediler.

### 2.3 Canlı (üretim, 9 Ara HEAD kontrolü)
- `Last-Modified: Wed, 09 Dec 2026 19:52:25 GMT` — `24f66af` push'undan ~1 dk sonra Vercel build'i canlıda. Canlı giriş: `/assets/index-CwfXPbH5.js` (Vercel build hash'i, yerel `DeIh39-y`'den farklı — bake ortamı farkı); CSS hash'i yerel ile aynı (`index-BSLWkUPt.css`).
- Güvenlik başlıkları canlıda doğrulandı: HSTS (1 yıl), `nosniff`, `SAMEORIGIN`, `Referrer-Policy: strict-origin-when-cross-origin`, `COOP: same-origin-allow-popups`, `Permissions-Policy` (camera/mic/payment kapalı; `geolocation=(self)`), CSP **report-only** (henüz enforced değil), `X-Vercel-Cache: HIT`.

### 2.4 Lighthouse — 9-10 Aralık örneklem ölçümü (4 rota)
Z kapanışının ardından aynı gece `npx lighthouse` (13.7.0, mobil + simüle edilmiş yavaşlatma) ile `/`, `/calendar`, `/discover`, `/music-quiz` yeniden tarandı. İlk koşularda bulunan 3 sorun kapatılıp deploy sonrası doğrulandı:
- **`heading-order`** (home, a11y 99): `OnlineNow` h3 → h2.
- **`color-contrast` 4,42:1** (calendar/discover mobil alt nav, a11y 96): pasif öğeler `text-neutral-500` → `text-neutral-400` (#737373 → #a3a3a3, siyah üstünde AA üstü).
- **Konsol 404'leri** (home BP 96): MAL CDN'de ölen kapaklar — src'deki 238 tekil MAL URL'si tarandı, 87'si ölü bulundu; AniList ile doğrulanmış kapaklarla değiştirildi (airingSchedule arşivi, MusicQuiz, fallback listeleri, polls, GridMaker + başlıkla uyumsuz MAL id düzeltmeleri) ve Jikan kapak seçimi jpg-öncelikli yapıldı (`be13645`, `dd35ea3`, `9f7fde4`).

Son koşular (deploy `9f7fde4` sonrası; BP/a11y/SEO her koşuda 100):

| Rota | Perf | A11y | BP | SEO | LCP | FCP | TBT | CLS |
|---|---|---|---|---|---|---|---|---|
| `/` | 59-60 | 100 | 100 | 100 | 8,5-8,6 sn | 1,8 sn | 520-540 ms | 0 |
| `/calendar` | 56 | 100 | 100 | 100 | 7,5 sn | 1,7 sn | 550 ms | 0 |
| `/discover` | 46 | 100 | 100 | 100 | 5,5 sn | 1,8 sn | 3.050 ms* | 0,003 |
| `/music-quiz` | 82 | 100 | 100 | 100 | 1,8 sn | 1,8 sn | 420 ms | 0 |

*Discover TBT'si tek koşuda şişti (önceki koşu 560 ms); lab değerlerinin koşu varyansı yüksektir — home'un ilk tekrar koşusu da trace hatası (`NO_NAVSTART`) verdi, geçerli koşu tekrarlandı.

**Dürüst sınırlar:** Bu, 21 rotanın tamamı değil 4 rotalık bir örneklemdir; değerler simüle edilmiş yavaşlatmalı **lab** ölçümleridir (saha verisi/RUM yok). Home LCP (~8,5 sn simüle) hâlâ zayıf halka — giriş bundle'ı 1 MB (§2.2); music-quiz rotası hafif ilk yüküyle 82'ye çıkıyor. 14 Kasım'ın "21 rota × 1.00" sonucu tarihseldir, bugünkü iddia yalnızca bu 4 rota içindir.

#### 10 Aralık performans turu (HEAD `25a6a54`)

Trace + bundle attribution ile üç gerçek darboğaz bulundu ve kapatıldı:

1. **`/api/geo` ilk render'ı blokluyordu** (1200 ms timeout'a kadar). Dil tespiti `i18nReady` dışına alındı; `countryLanguage` arka planda çalışır, sonuç farklıysa `changeLanguage` uygular (`fb2226a`).
2. **Google Fonts CSS'i render-blocking'ti** (873 ms). `preload as=style` + `media="print"` ile indirilip ilk boyamadan sonra `media="all"` yapılıyor; JS kapalıysa `<noscript>` yedeği var. İlk sürümdeki inline `onload`, Vercel'deki CSP Report-Only politikasınca ihlal olarak raporlandı ve Lighthouse `inspector-issues` üzerinden BP'yi 100→96 düşürdü; geçiş `main.tsx`'e taşındı (`25a6a54`).
3. **Dekoratif ambiyans entry'deydi** (~74 kB ham): `SeasonalAmbience` + `AmbienceControl` + `lib/ambience` lazy chunk'a alındı (`fb2226a`).
4. **Kalıcı 60 fps stil hesabı (asıl CPU katili):** `html, body { animation: subtleRgbGlow 28s infinite }` bir CSS değişkenini (`--theme-glow`) değiştiriyordu; değişken `background-image: radial-gradient(...)` içinde kullanıldığı için tarayıcı **tüm sayfa arka planını saniyede 60 kez** yeniden hesaplıyordu. 45 sn'lik trace'te kesintisiz 60/s `UpdateLayoutTree` (~2.700) ve **Style & Layout 5,36 sn** ölçüldü. Animasyon + keyframes kaldırıldı, tema rengi statik kaldı (`a8dcde3`) → Style & Layout **0,45 sn**, ana iş parçacığı **~13 → ~3,8 sn**, TBT **~880 → ~550-680 ms**.
5. **LCP öğesi hero değil, ilk ziyaret rehberi modalı:** modal 1,2 sn'de açılınca en büyük metin bloğu olarak LCP'yi belirliyor. Gecikmeyi 2,4 sn'ye çıkarmak denendi; modal yine LCP olduğu için sonuç **daha kötü** (9,3 sn) çıktı ve geri alındı. Bu yüzden modal zamanlaması "optimizasyon" adına değiştirilmedi; gerçek çözüm ürün kararı (rehberi küçültmek/kaldırmak) gerektirir.

Deploy `25a6a54` sonrası canlı ölçüm (Lighthouse 13.8.0, mobil + simülasyon; tek koşu):

| Rota | Perf | A11y | BP | SEO | Gözlenen FCP | Gözlenen LCP | Simüle LCP | Simüle TBT | CLS |
|---|---|---|---|---|---|---|---|---|---|
| `/` | 57 | 100 | 100 | 100 | 1,1 sn | 2,8 sn | 8,7 sn | 680 ms | 0 |
| `/music-quiz` | 89 | 100 | 100 | 100 | 0,6 sn | 0,6 sn | 1,0 sn | 430 ms | 0 |
| `/calendar` | 61 | 100 | 100 | 100 | 0,6 sn | 1,0 sn | 7,4 sn | 610 ms | 0 |
| `/discover` | 60 | 100 | 100 | 100 | 0,6 sn | 1,1 sn | 7,4 sn | 640 ms | 0 |

**Önce/sonra:** giriş chunk'ı **1.023,27 → 960,31 kB** (gzip 327,45 → **307,49**), simüle FCP (home) **1,8 → 1,1 sn**, Style & Layout **5,36 → 0,45 sn**, TBT **~880 → ~680 ms**, BP **96 → 100**. Calendar 56→61, discover 46→60, music-quiz 82→89; home 57 (önceki 59-60, koşu varyansı içinde).

**Dürüst sınır:** Skor **simüle** LCP'ye dayanır (Lantern, yavaş 4G). Home'un gözlenen LCP'si 2,8 sn; bunun yaklaşık 1,8 sn'si ilk ziyaret rehberi modalının açılmasıdır — modal kapalıyken/tekrar ziyarette sayfa ~1,0 sn'de LCP verir (calendar/discover/music-quiz: 0,6-1,1 sn). Simüle LCP'nin 7-9 sn kalması, 960 kB giriş JS'inin modeldeki maliyetidir; saha (RUM) verisi yok ve tek koşu "kesin kazanç" olarak sunulmuyor. Kalan iş: `musicQuizData`/`weeklyChallengeBank`/GlobalChat'i girişten çıkarmak (store ayrıştırması gerekir) ve i18n split 2. aşaması.

## 3. Bilinen sınırlar ve dürüst notlar

1. **Giriş bundle'ı 960 kB** (10 Aralık perf turu: 1.023 → 960; gzip 307,49). `>700 kB` uyarısı sürüyor; sıradaki adaylar: `musicQuizData` (~36 kB) + `weeklyChallengeBank` (~19 kB) + GlobalChat (~45 kB) girişten çıkarılsın (bunun için AppStore → `useQuizStore` bağımlılığı ayrıştırılmalı), i18n split 2. aşama (Life Sim yerelleştirmeleri), charts'ın profil-dışı yüklenmemesi, font subset.
2. **Lighthouse kapsamı örneklemle sınırlı** (§2.4) — 4 rota taze ve a11y/BP/SEO 100 (BP'deki 96 ara durumu font inline `onload` CSP raporuydu; `25a6a54` ile 100); 21 rotanın tamamı + CI izlemesi hâlâ açık. Lab perf koşu varyansı yüksek; saha (RUM) verisi yok.
3. **ESLint 424 uyarı** kaldı (0 hata). Çoğunluğu eski `no-unused-vars` + a11y kalıpları; bu dönem 485 → 424'e indi.
4. **Maarif takvimi UI'da hâlâ yok:** `getDailyMaarif` yalnız `src/lib/maarif.ts` + testinde kullanılıyor (bugün grep ile doğrulandı) — hesaplar düzeltildi ama yüzeye çıkarma kararı kullanıcıda bekliyor (4 seçenek: Home kartı / Discover şeridi / Profil "bugün" / ölü-kod temizliği).
5. **Web Push yok:** tasarım dokümanı hazır (`docs/product/04-push-recall-design.md`); kapsam kararı (seri riski / sabah hatırlatma / yok) + VAPID `mailto:` adresi kullanıcıda bekliyor.
6. **Ortam değişkenleri:** `GEMINI_API_KEY` Vercel env'de yok (kullanıcı kararı: "şimdilik ekleme") — AI önerileri fail-closed/editör modu. `FIREBASE_TOKEN` repo secret'ı yok — kurallar CI ile değil elle deploy edilir.
7. **Console işleri (TODO'da açık):** Firestore kurallarının yayını (`siteVisits` kuralı dahil), `firestore.indexes.json` yayını, `users/{uid}` admin rolü.
8. **Haptik cihaza bağlı:** native/Capacitor veya `navigator.vibrate` destekleyen tarayıcıda çalışır; destek yoksa sessiz no-op. Ses varsayılanı kapalı kaldı — geri bildirim katmanı da bu tercihe saygılı.
9. **TODO.md:** 9 Aralık'ta güncellendi; bu kapanışın Lighthouse/kapak işleri de ayrıca işlendi (yeni madde). Açık/kapalı sayımı o günkü haliyle 26/42 idi.

## 4. Kullanıcı kararı bekleyenler (kapanışta açık)

1. **Maarif yüzeyi** — 4 seçenekten biri (yukarıda §3.4).
2. **Web Push kapsamı** — akşam seri-riski / sabah hatırlatma / yok + VAPID `mailto:`.
3. **Ops**: Firestore rules + indexes yayını; `GEMINI_API_KEY` eklenip eklenmeyeceği; Play App Signing SHA-1 + `google-services.json` yenileme; Apple Sign-In provider/Service ID; Firebase service account.

## 5. Sonraki adımlar (öneri)

1. **Lighthouse kapsamını genişlet**: 21 rotanın tamamını tara + mümkünse CI'a bağla; saha verisi (web-vitals/RUM) henüz yok — özellikle home LCP için gerçek kullanıcı ölçümü al. İlk ziyaret rehberi modalının LCP'ye etkisi ürün kararı olarak değerlendirilsin (küçültme/kaldırma/ertesi ziyaret).
2. **İkinci perf turu**: `musicQuizData` + `weeklyChallengeBank` + GlobalChat'i girişten çıkar (AppStore → `useQuizStore` ayrıştırması), i18n split 2. aşama; hedef girişi <800 kB'a indirmek ve home simüle LCP'yi düşürmek.
3. **TODO.md'yi güncelle** (10 Aralık perf maddesi + sıradaki adaylar) ve bu Z raporunu commit'le.
4. Karar gelirse: Maarif yüzeyi **veya** Web Push MVP (her biri ayrı oturum).

## 6. Bu dönemden seçili commit günlüğü

| Commit | İçerik |
|---|---|
| `8779c85` | retention Faz 1: tek XP defteri, `dayKey`, seri dondurma |
| `d6815cc` / `fb25103` | retention Faz 2-3: seferler, sezon yolculuğu, dönüş kartı |
| `ae9fe56` / `0fa12f7` | güvenlik: `usersPublic` aynası, okuma kısıtı, CSP report-only, `/api/health` |
| `8a35e4d` / `7748856` | perf P0/P1: context split, charts preload dışı |
| `0596c9a` | sohbet: `chatRoomSummaries` denormalizasyonu |
| `e554f82` | ambiyans faz 0-3: hava durumu teması + sentez ses |
| `1ebd7a9` | içerik: DLE 20→43, MusicQuiz 74→96 |
| `1b03b83` + `ca98647` | i18n: bölgeye göre otomatik dil |
| `c42775d` | tasarım: `SoundStateIcon` seti (9 yüzey) + Maarif düzeltmeleri |
| `24f66af` | feedback: ses+haptik+görsel mikro geri bildirim katmanı (canlıda) |
| `be13645` | fix(a11y+data): mobil nav kontrastı, OnlineNow başlık sırası, ilk ölü MAL kapakları |
| `dd35ea3` | fix(images): Jikan jpg-öncelikli kapak (+üretilmiş `api/og.js`), airingSchedule 13 kayıt AniList kapak/id düzeltmesi |
| `9f7fde4` | fix(images): Stage B ölü kapak taraması (87 URL) — MusicQuiz/fallback/polls/GridMaker AniList kapakları + id düzeltmeleri |
| `fb2226a` | perf(critical-path): `/api/geo` ilk render dışı, Google Fonts non-blocking, ambiyans lazy (giriş 1.025→960 kB) |
| `a8dcde3` | perf(css): kalıcı 60 fps `subtleRgbGlow` stil hesabı kaldırıldı (Style & Layout 5,4→0,46 sn) |
| `25a6a54` | fix(csp): font `media="all"` geçişi inline `onload` yerine `main.tsx`'te (BP 96→100) |

**Durum: yayında.** `master` = `main` = `25a6a54`; canlıda Lighthouse örneklemi 4 rotada a11y/BP/SEO 100, perf 57-89 (§2.4).

---
---

## Arşiv: 14 Kasım 2026 Z Raporu

# AniSync — Z Raporu (Kapanış / Performans Raporu)

*14 Kasım 2026 · Hazırlayan: optimizasyon oturumu sonu özeti · Kapsam: `anisync-tau.vercel.app` (üretim) ve yerel `master` / `main`*

---

## 0. Özet (TL;DR)

Bu oturumda uygulamanın **performans yolu** (görseller, service worker, kod bölme, yığılım/bundle sağlığı) ve **erişilebilirlik** (Lighthouse a11y 0.87 → **1.00**) birlikte çalışıldı. Üretim sitesi ölçümlü ve dürüst şekilde iyileşti; uydurma metrikler sunulmadı.

| Ölçüm | Önce (üretim) | Sonra (üretim) |
|---|---|---|
| Lighthouse Accessibility **21 rota** | 0.87–1.00 | **1.00 (hepsi)** |
| Lighthouse Best Practices ×21 | 1.00 | 1.00 |
| Lighthouse SEO ×21 | 0.8–1.00 | **1.00 (hepsi)** |
| Lighthouse **Performance** | **ölçülemedi** | **ölçülemedi** |
| Test | 202/202 | **204/204** |

"Performance" kategorisi bu ortamdaki araç tarafından hiç raporlanmıyor (aşağıda "Bilinen Sınırlar" maddesine bak). Bu yüzden perf iyileştirmeleri *dolaylı ama ölçülebilir vekâletler* ile kanıtlanmıştır: bundle boyutları, lazy görsel oranı, SW cache stratejisi, ağ sayımı.

---

## 1. Değişenler (bu oturumun iki commit'i)

### `7457fa7` — perf: image lazy-loading, SW image cache, a11y pass
- **76/78 `<img>`** `loading="lazy" decoding="async"` oldu. Bilinçli 2 istisna:
  - DLE afişi (`BlurredImage` posteri) — MVP görülü oynanışında anında görünmeli;
  - Ana sayfa "günün seçimi" kapağı — LCP/above-the-fold görseli, eager bırakıldı.
- **`public/sw.js` v2 → v3**: kabuk (`anisync-shell-v3`) olduğu gibi korundu (navigate network-first, statik varlıklar cache-first, `/api/` ve Firebase dokümomundan uzak). Yeni `anisync-images-v1`: MAL/AniList/YouTube/Unsplash CDN görselleri için cross-origin cache, **~300 girişlik yaklaşık FIFO** sınırıyla (aşırı dolumda en eski anahtarlar silinir). Opaque yanıtlar (no-cors kapaklar) önbelleğe alınır; hata fırlatılsa bile uygulama etkilenmez.
- **A11y (1. dalga)**: Home composer ikon butonlarına `aria-label`; sidebar metin `text-neutral-400 → 300` (kontrast); Home + `OtakuLevelBadge` başlıkları `<h3> → <h2>`; dil dropdown'unun erişilebilir adı artık görünür kısaltmayı içeriyor (`Language: TR` — WCAG 2.5.3 Label in Name); GlobalChat göndere/ile mesaj inputu ve gönder butonuna erişilebilir ad.
- Docs senkronu: Iconic Scenes sayfaları **15 sahne / 10 seri** (önceki 14/9 metni güncellendi).

### `f1fb5cb` — a11y: readable ink on accent surfaces, heading order on Home
- **`getReadableTextColor(hex)`** (`src/lib/utils.ts`): WCAG luminance karşılaştırmasıyla siyah/beyaz metin seçer. Dawn amber `#f59e0b`, twilight fuchsia `#d946ef`, midnight cyan `#06b6d4` üstünde beyaz metin **~2.1–3.5:1** (AA başarısız); rose `#e11d48` üstünde beyaz (4.75:1) doğru. Kullanım yerleri:
  - Desktop sidebar logo kutusu ("A") ve aktif nav öğesi (accent arka plan + beyaz metin → okunabilir mürekkep),
  - Mobil alt barda aktif öğe ikonu/etiketi ve mobil logo kutusu,
  - ThemeSwitcher "KİLİTLİ" rozeti ve "check" işareti (elle yazılmış `id === 'dawn' || id === 'midnight'` ternerleri bu yardımcı ile değiştirildi),
  - Birim testleriyle kilitlendi (2 yeni test; toplam **204**).
- **Başlık sırası (2. dalga)**: Home'a komşu bileşenlerin bölüm başlıkları (`QuickContinueWatching`, `DailyPromptCard`, `TodayAiringWidget`) ve `RecentActivityFeed` satır başlıkları sekanslı seviyelere taşındı (`<h2>` bölümler; sıra atlama yok).

---

## 2. Ölçüm detayı (dürüst)

### 2.1 Lighthouse (üretim, tek koşu)
**`/` (ana sayfa):**
- **0.87 (önce)**: hatalar → `button-name` ×2 (Home composer ikon butonları), `color-contrast` ×1 (sidebar nav rozeti), `heading-order` ×1, `label-content-name-mismatch` ×1 (dil dropdown).
- **0.94 (1. dalga sonrası)**: kalanlar → `color-contrast` (accent üstünde beyaz metin), `heading-order` (QuickContinueWatching başlığı).
- **1.00 (2. dalga sonrası, `f1fb5cb` deploy'u, prod SW v3 canlı doğrulandı)**: **sıfır hata**.

**Diğer taranan sayfalar (aynı gün):**
- `/` 0.87 → **1.00**
- `/discover` 0.93 → **1.00** (`SimilarAnimeFinder` submit butonu)
- `/calendar` 0.87 → **1.00** (ikon-only `goToAnime` butonu `aria-label={anime.title}`; seçili gün hücresinde `neutral-400 → neutral-700` kontrast; `h1→h3` atlama düzeltmesi — section h2'ler, grid kart başlığı h3)
- `/lore` 0.95 → **1.00** (`neutral-500 → neutral-400` küçük metinler)
- `/dle` 0.94 → **1.00** (kilitli ipucu metni `neutral-600 → neutral-400`; `ChallengeInviteBox` h4 → h2)
- `/challenge` 0.92 → **1.00** (`neutral-500 → neutral-400`; `ChallengeInviteBox` h4 → h2; rozet başlığı h4 → h2)
- `/music-quiz` 0.95 → **1.00** (günlük açılım çipleri: sayı metni duruma göre `text-black/white`, `opacity-40 → border-white/10`)
- `/voice-duel` 0.95 → **1.00** (`neutral-500 → neutral-400`)
- `/text-adventure` 0.89 → **1.00** (`<dl>` yeniden yapılandırıldı: `progressbar` dl dışına alındı; `definition-list`/`dlitem` temizlendi; `neutral-500 → neutral-400`)
- `/list` 0.98 → **1.00** (`MyListStatusDonutChart` h3 → h2, kart başlığı h4 → h3; MyList başlıkları h2/h3 hiyerarşisiyle h1 altına dizildi)
- `/media/1` SEO 0.80 → **1.00** (detay sayfaları artık loading/error dallarında da `<PageMeta>` ile geçici açıklama basar — `MediaDetail` ve `AnimeDetail`)
- `/profile`, `/watch-party`, `/lists`, `/scenes`, `/arcade`, `/anime-life-sim`, `/privacy`, `/terms`, `/guidelines`, `/grid-maker`, `/anime/1`: tarandı, hata yok — zaten **1.00**.

**Toplam: 21 rota × (a11y + BP + SEO) → hepsi 1.00.**

> Not: Lighthouse skorları koşudan koşuya oynar; 0.87 → 0.94 → 1.00 tek koşuluk değerlerdir, "her zaman 1.00" iddiası değildir.

### 2.2 Lighthouse **Performance kategorisi yok**
Bu oturumda kullanılan Lighthouse aracı `performance` kategorisini ve perf auditlerini (FCP/LCP/speed-index/TTI vb.) hiç raporlamıyor — `categories` çıktısı yalnızca `accessibility`, `best-practices`, `seo` içeriyor. Bu yüzden gerçek kullanıcı deneyim metrikleri (özellikle LCP) **bu raporun ölçümleri arasında yoktur**. Performans etkisi, aşağıda sayfaları/asset'leri ve kod yolundan doğrulanır.

### 2.3 Bundle (yerel build, `vite build` — 2026-11-14)
| Parça | Boyut |
|---|---|
| `index-*.js` (uygulama) | ~776.7 kB (önceki ölçümle +0.8 kB; a11y etiket maliyeti) |
| `firebase-*.js` | 741.2 kB |
| `charts-*.js` (recharts) | 415.7 kB |
| `AnimeLifeSim-*.js` (rota) | 324.1 kB (yalnızca `/anime-life-sim` ziyaretinde) |
| `index-*.css` | 133.9 kB |
| `motion-*.js` | 126.4 kB |
| Dil chunk'ları | ja 110.4 · fr 101.9 · tr 97.6 · en 91.7 kB |

Yapı: `manualChunks` (react/firebase/motion/charts/i18n) + **22 rota `React.lazy`** üzerinden kod bölünür; ilk boyda yalnızca shell + gerekli chunk'lar iner. Üretim hash'leri yerelleşmeye göre farklıdır (Vercel bake ortam değişkenleri), boyutlar aynı mertebededir.

### 2.4 Ağ / yükleme yolu
- `index.html`: fontlar ve MAL CDN için `preconnect` (ANA sayfa kapakları hemen paralel iner).
- Kapak görselleri: artık lazy + async decode; 2 izinli eager görsel dışında görsel ağda blokçu değil.
- SW v3 `anisync-images-v1`: tekrar ziyaretlerde kapaklar **cache-first** → mobilde görünür kazanç (kapaklar ~200–300 sorumlu asset).

---

## 3. Doğrulama kapıları (hepsi yeşil)

| Kapı | Sonuç |
|---|---|
| `npm run lint` (tsc --noEmit) | temiz |
| `npm run lint:eslint` | **0 hata** (485 uyarı — tümü eski/izinli `react-hooks/exhaustive-deps` kalıpları) |
| `npm run test` (vitest) | **204/204** (23 test dosyası) |
| `npm run build` | ✓ (API bundle + vite + server.cjs) |
| `npm run verify:api` | `api/` diff **yok** (yalnızca committed bundle'lar) |
| CI (GitHub Actions) | `7457fa7`: `43633490622` (main) / `43633487089` (master) **success**; `f1fb5cb`: `43634341467` (main) / `43634337356` (master) **success** |
| Üretim deploy | Vercel auto-deploy; `Last-Modified 19:53:33Z`; `sw.js` içeriğinde `anisync-shell-v3` + `anisync-images-v1` doğrulandı |

---

## 4. Bu tur dışında bırakılanlar (bilinçli)

- **`api/` dokunulmadı** — verify:api değişiklik yok (build hash'leri committed bundle ile uyumlu).
- DLE afiş deneyimi (skeleton/poster) ve `BlurredImage` primitifinin kendisi; yalnızca `loading` davranışı korundu.
- `AniSync-main/` klasörü bu raporun kapsamı dışında (kullanıcı direktifi: yalnızca `app/`).

---

## 5. Bilinen sınırlar ve dürüst notlar

1. **Performance kategorisi ölçülemedi** (araç çıktısında yok). Gerçek LCP/FCP/INP değerleri ölçülmedi; "2.3s mobil" gibi iddialar yoktur — yalnızca bundle/asset/cache vekâletleri.
2. **Lighthouse sürebilirliği**: tek koşu. 0.87→1.00 iyileşmesi gerçek düzeltmelere dayanır (liste §1); skorun kalıcılığı CI'de izlenmiyor (Lighthouse CI kurulmadı).
3. **Bundle hâlâ ağır**: `firebase` 741 kB + ana chunk ~777 kB. İlerisi: `firebase/app` → modüler seçilmiş importlar (`auth`/`firestore` zaten), haber feed'i gibi sayfalarda daha ince bölme, `recharts`'ı yalnızca profil analizinde dinamik import, font subset'leri, lucide ikon tree-shake doğrulaması. Tahmini ek kazanç 150–250 kB; bu turda risk/etki dengesi nedeniyle dokunulmadı.
4. **SW görsel cache'i yaklaşık FIFO**: `cache.keys()` sırası spesifikasyon garantisi olmayan implementasyona bağlı; "yaklaşık 300 giriş" davranışı iyi niyetlidir. Depolama kotası aşımında `.put()` reddedilirse sessizce yutulur.
5. **Opaque (no-cors) yanıtlar cache'lenir**; boyutları ve `status 0` olmaları sorun değil ama `Content-Type` doğrulaması yapılamaz — yanlış ana bilgisayardan gönderilen her şey görsel sayılır (host allowlist daraltır, risk düşük).
6. **XP liderlik tablosu client-yazarıdır**: Firestore kuralları `xpTotal`'ın harici doğrulanmasını engellemez; "cheat-proof" değildir (mevcut durum `docs/xp.md`'de belgelendi). Gerçek çözüm Admin SDK + `dataRequests` hattı; bu oturumda mümkün değildi.
7. **Yapılandırılmamış ortamlar**: `GEMINI_API_KEY` (Vercel) yok — AI önerileri fail-closed; App Check reCAPTCHA anahtarı yok; `FIREBASE_TOKEN` olmadan kurallar CI ile deploy edilemiyor (elle deploy hâlâ mümkün).
8. **Gerçek kullanıcı izleme yok**: GA4 consent-gated ve env-gated; `web-vitals` paketi entegre değil. LCP şikâyetleri ancak RUM ile görülürdü — önerilen ileriki adım.
9. **a11y 1.00 axe-tarzı sezgisel taramadır**; ekran okuyucu ile manuel görev testi bu oturumda yapılmadı.
10. **Duygusal/performans işlek yollar**: ana sayfada hâlâ 10+ ağır bileşen aynı anda mount olabilir (`MultiMediaHub`, `CommunityPulse` vb.) — sanal listeleme (`Virtuoso`) gibi yapısal iyileştirmeler scope dışı kaldı.

---

## 6. Sonraki adımlar (öneri)

1. **Lighthouse CI** ekle (`@lhci/cli` tüm PR'larda a11y < 0.95 ise fail) — skor geri kaymasın.
2. **web-vitals** (INP/LCP) gönderimi GA4 consent ardına; özellikle mobil 3G'de hero LCP ölçümü.
3. **Büyük paket refaktoru**: recharts'ı profil sayfasında lazy'e al (+~400 kB rota dışı), i18n chunk'larını sadece ziyaret dilini yükleyecek şekilde işaretlemeyi doğrula.
4. **SW cache monitörü**: storage kullanımını telemetriye logla (kota aşımı erken uyarısı).
5. **XP anti-cheat**: Firebase Admin SDK sidecar'ı (`/api/award-xp`) — client'ın `users/{uid}.xpTotal`'a doğrudan yazmasını kapat; kurallarda `xpTotal` yaz-engeli.
6. **Smoke testi genişlet**: üretim için sentetik akış (ev → filtre → XP kazan → `/scenes` modal → geri) — şu an elle doğrulandı, otomasyon yok.
7. **Tarama kapsamı tamamlandı**: 21 rota × (a11y + BP + SEO) hepsi **1.00** (2026-11-14, deploy `cbd3a12`). Yine de bu axe-tarzı sezgisel bir taramadır; ekran okuyucuyla manuel görev testi yapılmadı ve dinamik alt sayfaların tamamı (örn. tüm `/anime/:id`) örneklemlendi.

---

## 7. Değişiklik günlüğü (bu oturum)

| Commit | İçerik |
|---|---|
| `f743121` | Iconic Scenes: resmî kanallardan 15 video embed, 15/15 kart, oEmbed doğrulamalı (bu raporun hemen öncesi) |
| `7457fa7` | perf: image lazy-loading, SW v3 + görsel cache, a11y 1. dalga, docs 15 sahne senkronu |
| `f1fb5cb` | a11y: okunabilir mürekkep (accent), Home başlık sırası, `getReadableTextColor` + testler |
| `90f63e4` | a11y: SimilarAnimeFinder canlı arama `submit` butonu erişilebilir ad (Discover 0.93 → 1.00) |
| `e7fed2b` | docs: bu Z raporu |
| `ca45526` | docs: Z raporu 4 sayfa a11y 1.00 senkronu |
| `cbd3a12` | a11y: full-page pass — calendar/lore/challenge/DLE/music-quiz/voice-duel/text-adventure/MyList/`/media/*` ve `/anime/*` hata ve loading dallarına `<PageMeta>` fallback (21 rota × 3 kategori → 1.00) |

**Durum: yayında.** Üretim SW `anisync-shell-v3` + a11y 1.00 doğrulandı (19:53Z deploy).
