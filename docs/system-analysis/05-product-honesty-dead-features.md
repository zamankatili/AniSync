# Boyut 5 — Ürün Dürüstlüğü + Ölü Özellikler

> **Kapsam:** AniSync/KÖŞE kod tabanı, salt-okunur denetim. Kod değiştirilmedi,
> commit atılmadı. Bu belge tek çıktısıdır.
> **Tarih:** 6 Aralık 2026 · **Kök:** `C:\Users\semih\Documents\Qoder\anisync\app`
> **Yöntem:** grep desenleri (`live|CANLI|çevrimiçi|online|izleyici|viewer|%`)
> + ilgili bileşenlerin satır satır okunması; ölü kod için dosya/sembol
> referans sayımı (tüm repo, `node_modules/.git/dist` hariç, testler ayrı);
> `App.tsx` rota envanteri ↔ `Layout` sol menü/mobil nav karşılaştırması;
> `localStorage` yazma/okuma anahtar envanteri; `catch`/boş catch ve
> `console.warn/error` taraması; `TODO.md` + `docs/*.md` iddialarının kodla
> doğrulanması.
>
> Her bulgu: **seviye + kanıt (`dosya:satır`) + kullanıcıya etkisi + öneri**
> (`kaldır / düzelt / etiketle`). Seviyeler: 🔴 Yüksek (yanıltıcı iddia/sayaç),
> 🟠 Orta (etiket kayması, sessiz hata, çelişen sayı), 🟡 Düşük (kalıntı/ölü kod,
> küçük belirsizlik), ✅ Olumlu (doğrulanmış dürüst desen — regresyon kilidi adayı).

---

## Yönetici özeti

Ürünün son turlarındaki dürüstlük işi (29 Kasım ziyaret sayacı, AI kartı,
KÖŞE sohbeti, Watch Party izleyici sayacı) kodda gerçekten uygulanmış:
presence "yaklaşık" etiketli, AI kapalıyken kart "küratörlü" diyor, sahte
izleyici sayısı gösterilmiyor, hata/boş durumlar çoğu yerde uydurma içerik
yerine boş durum üretiyor.

Kalan riskler üç kümede toplanıyor:

1. **Etiket kayması:** Kaynak değiştiğinde başlık aynı kalıyor
   ("CANLI" haber başlığı altında sezon takvimi, "CANLI ANILIST" altında
   statik katalog yedeği, "BU SEZON" rozeti altında örnek veri).
2. **Sayaç/puan çelişkileri:** Aynı anime için üç farklı statik puan;
   admin anket seed'i "50" derken 62 kayıt (8'i yinelenen soru) yazıyor;
   aynı `/online` sayfasında iki farklı evrenin "bugün" sayısı yan yana.
3. **Ölü yüzeyler:** Hiçbir bileşen dosyası tamamen ölü değil, ama
   ~22 sembol repo genelinde tek geçişli (yalnız tanım), 8 i18n anahtarı
   4 dilde kullanılmadan duruyor, iki ayar (`isMiniMode`, `als_saved_schema`)
   hiç okunmuyor, müzik quiz'in synth yedek melodisi hiç çalınmıyor ve
   ≈80 yorum-only boş `catch` + ~140 `console.warn/error` satırı hataların
   bir kısmını kullanıcıya sessiz bırakıyor.

---

## 1. Sahte canlı / sayaç iddiaları

### 1.1 Presence / OnlineNow — gerçek türetme, dürüst etiket ✅→🟡

- **Kanıt:** Kalp atışı yalnız girişli üyede, sekme görünürken:
  `src/hooks/usePresence.ts:30-53` (`setDoc users/{uid} {lastSeen}`).
  Pencere sabitleri `src/lib/presence.ts:9-11` (5 dk / 60 sn / limit 30).
  Liste `where lastSeen >= cutoff, orderBy desc, limit(30)`:
  `usePresence.ts:87-92`; bayat kayıt zamanlayıcıyla düşürülür: `:117,125`.
- **Etiket:** `"online_now_desc": "Yaklaşık: son {{minutes}} dakikada görülen
  üyeler."` (`src/i18n/locales/tr.ts:2115`), başlık "Şu An Online" (`:2114`)
  ama açıklama + `online_page_approx: "Yaklaşık veri"` (`:2127`) ve gizlilik
  kartı (`OnlinePage.tsx:126-137`) sınırı söylüyor. Sayı 30'a ulaşırsa `30+`:
  `OnlineNow.tsx:33`, `OnlinePage.tsx:49`.
- **Etki:** Misafir sayılmaz/görünmez; kullanıcı bunu "Şu An Online" başlığından
  "sitedeki herkes" sanabilir ama alt metin + misafir notu
  (`OnlineNow.tsx:107-111`) düzeltiyor.
- **Öneri:** **Etiketle (koru).** Mevcut desen doğru; regresyon testi
  (`presence.test.ts` var) başlık/alt-metinden `Yaklaşık` kelimesini kilitlemeli ki yeni
  tasarım turu etiketi düşürmesin.

### 1.2 SiteVisitCounter — gerçek agregasyon; ama "yalnız timestamp" iddiası bayat 🟠

- **Kanıt (doğru kısım):** 5 periyot `getCountFromServer`:
  `src/hooks/useSiteVisits.ts:96-105`; 30 sn bellek kilidi `:81-94`;
  okunamazsa cihaz günlerinden `"bu cihaz"` kaynağı: `:152-158`;
  etiket her zaman görünür: `SiteVisitCounter.tsx:44-45,55-64`.
- **Kanıt (bayat kısım):** Kayıt artık yalnız `at` değil; `/api/geo`'dan
  ülke/bölge de ekleniyor: `useSiteVisits.ts:52-75`. Detaylı kart ülke
  dağılımını gösteriyor: `SiteVisitCounter.tsx:82-124` (90 gün, 2000 doküman:
  `useSiteVisits.ts:184-185`).
- **Çelişki:** Gizlilik metni yalnız "anonim zaman damgası" diyor:
  `tr.ts:2078` (`legal_privacy_p2`). Ülke/bölge toplandığı gizlilik metninde yok.
- **Etki:** Kullanıcı coğrafi kırılımın var olduğunu yalnız `/online` detayında
  görür; gizlilik sayfasını okuyan "ülke tutuluyor mu?" sorusuna yanlış cevap alır.
- **Öneri:** **Düzelt.** `legal_privacy_p2`'ye "kaba ülke/bölge kodu (IP yok)"
  cümlesini ekle; `TODO.md:5`'teki "yalnız `at: serverTimestamp()`" ifadesini
  "at + isteğe bağlı ülke/bölge" olarak güncelle.

### 1.3 RecentActivityFeed canlı toast — gerçek akış, sayaç penceresi belirsiz 🟡

- **Kanıt:** `recentActivities` `onSnapshot` + `limit(maxItems)`:
  `src/components/RecentActivityFeed.tsx:63-69`. İlk yüklemede toast yok
  (`isInitialLoad`, `:76,105`), ses varsayılan kapalı global tercihe bağlı
  (`:90-92`). Yorum dürüstlüğü açık: `:136` "kayıt yoksa dürüstçe boş göster".
- **Sorun 1 (sayaç):** Başlıkta `activities.length` gösteriliyor (`:459-461`,
  `:479`) ama bu toplam değil, en fazla `maxItems`'lik canlı pencere
  (tam sayfada 25, ana sayfa kompaktında 3: `Home.tsx:358`). Etiket "aktivite"
  sayısı gibi okunuyor.
- **Sorun 2 (tarih):** `createdAt` yoksa `new Date().toISOString()` uyduruluyor:
  `RecentActivityFeed.tsx:110`. Eski/bozuk kayıt "az önce" görünebilir.
- **Etki:** Küçük toplulukta pencere = toplam olduğu için bugün hissedilmez;
  büyüyünce "25 aktivite" toplam sanılır.
- **Öneri:** **Etiketle.** Sayaç metnine "son N kayıt" penceresi ekle
  (`forum_feed_window` desenini buraya da uygula); `createdAt` yoksa
  göreli zaman yerine "tarih yok" göster.

### 1.4 CommunityPulse "CANLI TOPLULUK AKIŞI" — gerçek forum akışı 🟡

- **Kanıt:** Başlık `live_community_feed`: `CommunityPulse.tsx:167-169`;
  veri `forumPosts` canlı dinleyici, `FORUM_PAGE_SIZE = 25`:
  `src/context/AppStore.tsx:21,161-166`; "Daha Fazla Göster" dürüst pencere
  notuyla: `CommunityPulse.tsx:225-239`.
- **Sorun:** Sekme tanımındaki `count: forumPosts.length` (`:192`) hiç
  basılmıyor — ölü alan. Filtreler yalnız yüklü pencereye uygulanıyor (bilinçli
  ama UI'da "tüm inceleme yazıları" izlenimi verebilir).
- **Öneri:** **Kaldır** ölü `count` alanını; kategori sekmesine gerekirse
  "yüklenenler içinde" notu ekle.

### 1.5 Watch Party — izleyici sayısı dürüstçe kaldırılmış ✅ / lobi başlığı geneli 🟡

- **Kanıt (olumlu):** `participantCount` artık yazılmıyor ve gösterilmiyor:
  `useWatchPartyStore.ts:198-199`, `WatchParty.tsx:527-538` (yorum da bunu söylüyor).
  Reaction'lar uydurma değil, Firestore alt koleksiyonu (son 12 sn):
  `useWatchPartyStore.ts:147-163,345-353`. Oda 6 saatte bir güncellenmediyse
  kart "CANLI" yerine bayat rozeti alıyor: `WatchParty.tsx:470-471,496-499`.
- **Sorun:** Lobi başlığı her zaman "CANLI İZLEME ODALARI" +
  senkron rozeti (`WatchParty.tsx:371-377`); lobideki tüm odalar bayatsa bile
  başlık canlı iddia eder. Ölü i18n kalıntıları: `watch_party_live_viewers` /
  `watch_party_viewers` (`tr.ts:1754,1770`) — kullanılmıyor, yeniden bağlanma riski.
- **Öneri:** **Etiketle:** Lobide en az bir taze oda yoksa başlığı
  "İzleme Odaları"na düşür; **kaldır** ölü izleyici anahtarlarını.

### 1.6 AnimeNewsFeed "CANLI ANİME HABER AKIŞI" — kaynak değişince başlık kalıyor 🟠

- **Kanıt:** Üç katmanlı kaynak: `/api/anime-news` RSS (`src/lib/newsService.ts:92-133`),
  bulunamazsa Jikan sezon listesi: `:135-172`. Kaynak etiketi doğru değişiyor:
  `"Jikan — Canlı Sezon Takvimi (haber akışı değil)"` (`:167`), bayat önbellek
  `"Yerel Önbellek (bayat)", stale: true` (`:79-85`).
- **Sorun 1:** Ana başlık sabit: `live_news_header`/"CANLI ANİME HABER AKIŞI"
  (`tr.ts:1355`, `AnimeNewsFeed.tsx:94-99`). Jikan yedeğine düşüldüğünde bile
  kocaman başlık "haber" diyor; doğru etiket küçük kaynak rozetinde.
- **Sorun 2:** Jikan yedeğinde ilk 2 kart `isHot: idx < 2` (`newsService.ts:161`)
  → "SON DAKİKA" (`breaking_news`) bandı uydurma aciliyet üretiyor.
  Aynı kalıp RSS hattında da var (ilk 3): `rssIngest.ts:126` — orada ilk 3
  gerçekten en yeni haberler olduğu için daha savunulabilir.
- **Etki:** Kullanıcı sezon takvimini haber sanır; "son dakika" bandı gerçek
  olmayan aciliyet hissi verir.
- **Öneri:** **Düzelt/etiketle:** Kaynak Jikan ise başlık "Bu Sezon Yayında"
  olsun; `isHot`'u yalnız RSS hattında ve gerçek zaman yakınsa üret.

### 1.7 Anime radyosu "CANLI YAYIN • TELİFSİZ STREAM" — yayın gerçek, "telifsiz" doğrulanmamış 🟡

- **Kanıt:** İstasyonlar gerçek üçüncü taraf akışlar: `useRadioStore.ts:13-50`
  (LISTEN.moe, Radio Plaza, SomaFM Groove Salad). "CANLI" rozeti yalnız
  çalarken ve hata yokken: `AnimeRadioPlayer.tsx:133-137`; akış hatasında
  metin hata durumuna dönüyor: `:103-104`.
- **Sorun:** Üst başlık her durumda `"CANLI YAYIN • TELİFSİZ STREAM"`:
  `tr.ts:1862`. Kodda telif/lisans bilgisi yok; SomaFM/LISTEN.moe akışlarının
  AniSync'in yeniden yayın hakkı durumu doğrulanmıyor. Alt not dürüst:
  `anime_radio_footer` (`tr.ts:1870`) açık API akışı olduğunu söylüyor.
- **Öneri:** **Düzelt:** "TELİFSİZ" kelimesini kaldır; "Üçüncü taraf canlı
  akış" de. Akış URL'leri istasyon değişiminde canlı test listesinde tut.

### 1.8 Yayın takvimi — sayfa dürüst, widget çelişkili 🟠

- **Sayfa (olumlu):** `AiringCalendar` canlı kaynak yoksa bile "hiç canlı yoksa
  arşiv, varsa boş gün boş kalır" kuralını uyguluyor:
  `AiringCalendar.tsx:102-110`; bayat rozeti: `:214` + metin
  `"ÖNBELLEK / GÜNCEL DEĞİL"` (`tr.ts:1341`).
- **Widget (sorun):** `TodayAiringWidget` canlı liste boşsa sessizce statik
  `AIRING_SCHEDULE`'a düşüyor: `TodayAiringWidget.tsx:52-55`. Aynı kartta
  `"BU SEZON"` rozeti (`:84-86`, `tr.ts:1340`) ve bayat rozeti yan yana
  gelebiliyor. Statik dosyanın kendi yorumu dürüst: "örnek veri… güncel
  sezon varsaymayın" (`src/data/airingSchedule.ts:35-40`) ama widget bu
  uyarıyı taşımıyor. Ayrıca `.catch(() => {})` ile canlı hata tamamen sessiz:
  `TodayAiringWidget.tsx:48`.
- **Etki:** Kullanıcı, 2026 Sonbahar diye etiketli statik saati gerçek sanıp
  hatırlatıcı kurar (`:71`); hatırlatıcı yanlış saate çalar.
- **Öneri:** **Düzelt:** Widget'ta sayfadaki `hasAnyLive` kuralını uygula —
  canlı boşsa kartı "canlı takvim alınamadı" boş durumuna düşür; statik
  yedeği yalnız rozette "ÖRNEK VERİ" yazarak göster ya da hiç gösterme.

### 1.9 Discover "CANLI ANILIST KATALOĞU" altında etiketsiz statik yedek 🟠

- **Kanıt:** Not metni: `"CANLI ANILIST KATALOĞU — HER TIKLAYIŞTA BAŞKA BİR
  20'LİK DİLİM"` (`tr.ts:108`). Birincil yol doğru: AniList POPULARITY
  1–15. sayfa (`src/hooks/useAnimeData.ts:277-285`).
- **Sorun:** Zincirin son halkası statik katalog ve kaynak işareti taşımıyor:
  `useAnimeData.ts:314-316` (`EXTENDED_RANDOM_CATALOG`); tür filtresinde
  eşleşme yoksa türden bağımsız `evergreen_popular` dönüyor: `:369-372`.
  `Discover.handleRandomize` kaynağı ayırt etmiyor: `Discover.tsx:105-134`.
  Arama yedeği de aynı: `localAnimeSearch` evergreen listeleri karıştırıyor
  (`useAnimeData.ts:155-170`) — içlerinde "Not yet aired" statülü, sabit
  puanlı kayıtlar var (`fallbackLists.ts:69-93`).
- **Olumlu sınır:** Güncel sezon/airing yolları yedeğe düşmüyor, boş dönüyor:
  `useAnimeData.ts:136-150`. Bu kural korunmalı.
- **Etki:** Kullanıcı çevrimdışı/sınırlı anda statik 17'lik listeyi "canlı
  katalogdan rastgele" sanır; tür istemişken türsüz popüler liste gelir.
- **Öneri:** **Etiketle:** `fetchRandom/fetchByCriteria` dönüşüne `source`
  alanı ekle; hero kartında "çevrimdışı arşivden" rozeti göster. Tür
  eşleşmesi yoksa popüler listeyi tür filtresi varmış gibi sunma — boş durum ver.

### 1.10 Yüzdeler — türetilenler gerçek, ölü "+22%" kalıntısı 🟡

- **Gerçek (örnekler):** Tür payı `titles/total*100`:
  `GenreTrendingVisualization.tsx:110-114` (yorum: "never fabricated":
  `:78-82`); haftalık ilerleme `completed/total*100`:
  `useWeeklyChallengeStore.ts:174,187`; seviye ilerlemesi türetilmiş:
  `src/lib/level.ts:45`; müzik quiz doğruluğu gerçek sayımlardan:
  `MusicQuiz.tsx:564,1236`.
- **Ölü/yanıltıcı kalıntı:** `"this_week": "+22% BU HAFTA"` (`tr.ts:180`) ve
  `"market_share": "%{{share}} PAZAR PAYI"` (`tr.ts:178`) hiçbir bileşende
  kullanılmıyor (repo sayımı: yalnız 4 dil dosyası). Aynı kaderde
  `genre_badge: "CANLI ANİME TÜR ANALİZİ"` (`tr.ts:171`) — bileşen artık
  "kendi listen" dili kullanıyor (`GenreTrendingVisualization.tsx:154-165`).
- **Uydurma istatistik (içerik içi):** Haftalık soru banka açıklaması:
  "Topluluk oylamalarında insanların %50'si… %35'i…" (`weeklyChallengeBank.ts:701`,
  EN/JA/FR karşılıkları da var). Hiçbir anket verisine dayanmıyor; görüş
  sorusu (`isOpinionPoll: true`) olduğu için cevap tekilliği yok ama yüzde
  iddiası hâlâ uydurma.
- **Öneri:** **Kaldır** ölü anahtarları; **düzelt** %50/%35 açıklamasını
  görüş cümlesine çevir ("çoğu kişi…" gibi sayı iddiasız) ya da metriği sil.

### 1.11 KÖŞE sohbette "yazıyor/çevrimiçi/ping" yok — iddia doğru ✅

- **Kanıt:** `typing|yazıyor|ping` anlamsal kullanımı `GlobalChat.tsx` ve
  `ChatCafe.tsx`'te yok; bulunan `animate-ping`ler yalnız CSS rozetleri
  (ör. `WatchParty.tsx:375`, `Home.tsx:228`). Tek yüzey iddiası:
  `docs/kose-chat.md:10-35` ↔ `GlobalChat.tsx:80-86` (tek durum, iki kabuk).
- **Not:** Sohbetteki okunmamış sayısı yaklaşık ve belgeli:
  `docs/kose-chat.md:100-105` (80 mesajlık pencere). UI'da da "yaklaşık"
  olduğu söyleniyor mu diye bakılmalı; sayı rozeti kesin okunmamış gibi
  sunulursa 🟡 etiketi düşer. Bu denetimde rozetin kesin sayı olarak
  basıldığı görüldü; öneri: tooltip/alt metne "son mesajlardan yaklaşık".

---

## 2. Ölü özellikler

### 2.1 Hiç import edilmeyen bileşen/dosya yok ✅ (yanlış pozitif uyarısı)

- **Kanıt:** `src/components/**` altındaki her `.tsx` dosya adı başka bir
  dosyalarda geçiyor (referans sayımı, test hariç) — ölü bileşen listesi boş.
  Hook'larda da ölü yok. Oyunlar canlı: `Arcade.tsx` Snake/Breakout/Memory'yi
  import ediyor.
- **Yanlış pozitif:** `src/lib/geminiEndpoints.ts`, `ogRender.ts`,
  `rateLimit.ts`, `rssIngest.ts` src içinde ölü görünür ama sunucu katmanından
  canlıdır: `server.ts:4-10` importları ve `api/*.js` bundle'ları
  (`scripts/build-api.mjs` çıktısı, `npm run verify:api` ile sabit).
  **Bunları silme.**

### 2.2 Repo genelinde tek geçişli ölü export'lar (~22 sembol) 🟡

Aşağıdakiler tüm repoda (testler dahil) yalnız tanım satırında geçiyor —
ne UI, ne test, ne sunucu kullanıyor:

| Sembol | Dosya | Not |
|---|---|---|
| `getWorldsByDangerLevel` | `src/data/animeWorlds.ts` | evren listesi bu fonksiyon olmadan çalışıyor |
| `getLoreCategories` | `src/data/fanLore.ts:744` çevresi | `LORE_CATEGORIES` kullanılıyor, fonksiyon değil |
| `AI_FALLBACK_SYNOPSIS` | `src/data/localizedContent.ts:53` | `AI_FALLBACK_REASONS` canlı, bu değil |
| `getDailyChallengeQuestions` | `src/data/weeklyChallengeBank.ts` | bankanın kendisi canlı |
| `AdminRole`, `getAdminEmails` | `src/lib/adminConfig.ts` | rol kontrolü başka yolla (`AdminRoute`) |
| `purgeAnonMessages` | `src/lib/anonQuota.ts` | misafir mesajları TTL ile temizleniyor olabilir, bu fonksiyon değil |
| `nativePlatform` | `src/lib/apiBase.ts` | — |
| `getLifeDurationMinutes`, `getEventTimeline` | `src/lib/eventEngine.ts` | — |
| `formatShortDate` | `src/lib/relativeTime.ts` | `formatRelativeTime` canlı |
| `computeUserKarma`, `roomEligibility` | `src/lib/rooms.ts` | oda açılış kuralları başka fonksiyonlarda |
| `getSeasonSlug`, `buildEnvelope` | `src/lib/season.ts` | not: `lib/ambience/season.ts` ayrı ve canlı |
| `LEGACY_REDIRECTS` | `src/lib/seoRoutes.ts:65-69` | yönlendirmeler `App.tsx:70,72`'de elle; harita ölü ve bakımsız |
| `playSynthAnimeMelody` | `src/lib/synthAudioPlayer.ts:38` | bkz. §2.4 |
| `clearTranslationCache` | `src/lib/translationCache.ts` | get/set canlı (`MediaDetail.tsx:111,132`) |
| `preloadImages`, `isImageCached` | `src/lib/utils.ts` | — |
| `resolveUsableSnapshot` | `src/lib/weather.ts` | orkestratör başka yoldan kullanıyor |
| `localizeDayShortName` | `src/lib/weeklyChallengeLocalization.ts` | — |

- **Etki:** Doğrudan kullanıcı etkisi yok; bakım etkisi var — ölü fonksiyon
  "bu özellik var" yanılgısı yaratır (özellikle `LEGACY_REDIRECTS` ve
  `roomEligibility`).
- **Öneri:** **Kaldır** (veya test-only ise içe al / `@internal` işaretle).
  `LEGACY_REDIRECTS` ya `App.tsx`'ten tüketilsin ya silinsin.

### 2.3 Test-only export yüzeyi — ölü değil, belge belirsizliği 🟡

Şu semboller prod kodunda kullanılmıyor ama testlerde yoğun kullanılıyor
(repo geçişi 4–13): `REGION_COLORS`/`WORLD_COLORS`, `getShelfEntry`,
`playAmbientAccent`/`setBedIntensity`/`isBedPlaying`/`getActiveBed`
(`ambience/audio.ts`), `SEASONS`/`DAY_PHASES`, `clearChatDraft`,
`genresMatch`, `isAnnouncementActive`, `parseGeoHeaders` vb.

- **Öneri:** **Etiketle** değil, **düzelt:** Bu dosyaların başına "test
  yüzeyi bilinçli açıktır" notu ekle ya da export'ları daralt. Aksi hâlde
  bir sonraki temizlik turu bunları yanlışlıkla ölü sanıp testleri bozar.

### 2.4 Müzik Quiz synth yedek melodisi hiç çalmıyor 🟠

- **Kanıt:** Dosya başlığı: "Guarantees audio playback even if remote audio
  files fail" (`src/lib/synthAudioPlayer.ts:1-4`). `stopSynthMelody`
  `MusicQuiz.tsx`'te 10+ kez çağrılıyor (`:157,177,184,191,213,…`) ama
  `playSynthAnimeMelody` (`synthAudioPlayer.ts:38`) repoda hiç çağrılmıyor.
  Ses hatası yolu yalnız `console.warn` + sessiz devam:
  `MusicQuiz.tsx:282-284,355`.
- **Etki:** Uzaktan ses bozuk/engelliyse kullanıcı sessizlik yaşar; "yedek
  melodi çalar" beklentisi boşa çıkar. Özellik var sanılan kod ölü.
- **Öneri:** **Düzelt ya da kaldır:** Hata yoluna `playSynthAnimeMelody()`
  bağla (ve sesi `useSoundStore` kapısına tabi tut — fonksiyon zaten
  `currentSfxLevel()` kontrolü yapıyor: `:40-41`) ya da dosyayı yalnız
  `stopSynthMelody` ile bırakıp başlık yorumunu düzelt.

### 2.5 Çalışmayan/ölü ayarlar 🟡–🟠

1. **Radyo mini modu:** `isMiniMode/toggleMiniMode` store'da tanımlı
   (`useRadioStore.ts:59,67,82,117`), `AnimeRadioPlayer` destructuring
   ediyor (`:21,29`) ama hiç render koşulunda kullanılmıyor. Kullanıcı
   açısından görünmez ayar; kod açısından ölü alan.
   **Öneri:** Kaldır ya da mini/compact görünümü gerçekten bağla.
2. **`als_saved_schema` yazılıyor, hiç okunmuyor:** yazımlar
   `lifeTransfer.ts:115`, `AnimeLifeSim.tsx:404,421`; silme `:525`;
   `getItem` karşılığı yok. Şema sürümü kontrolü işlevsiz.
   **Öneri:** Okuyucu ekle (sürüm uyumsuzsa boş başlat) ya da anahtarı kaldır.
3. **Hatırlatıcı başına ses tercihi fiilen sabit `true`:** Tüm çağrılar
   `soundEnabled: true` veriyor (`AiringScheduleModal.tsx:125`,
   `TodayAiringWidget.tsx:71`, `AiringCalendar.tsx:158`; varsayılan da true:
   `useReminderStore.ts:171`). Per-reminder kapatma UI'sı yok; gerçek kapı
   global ses tercihi. Alan ölü esneklik taşıyor.
   **Öneri:** Ya modalda kapatma anahtarı ekle ya da alanı global tercihe
   indirleyip kaldır. (Olumlu: ambiyans/hava ayarları canlı —
   `weatherEnabled` 44, `coastalContext` 41, `bedEnabled` 35 geçiş; bkz §5-C4.)

### 2.6 "Yakında" vaatleri 🟠

- **Paralı canlı düğmeler:** Ana sayfa gönderi kutusundaki resim ve etiket
  düğmeleri gerçek iş yapmıyor, toast veriyor: "Resim ekleme özelliği yakında
  gelecek!" / "Gönderiye anime etiketleme yakında gelecek!"
  (`Home.tsx:335-340`, `tr.ts:263-264`). Düğmeler ikon olarak aktif görünüyor;
  tıklayınca vaat çıkıyor.
- **Ölü vaat anahtarları:** `notifications_soon` ve `coming_soon_toast`
  (`tr.ts:258,405`) kullanılmıyor — yani bildirim vaadi UI'da yok ama
  sözlükte "yakında" diye duruyor; yarın biri yanlışlıkla bağlayabilir.
- **Boş anket durumu dürüst:** `poll_empty_desc` "Topluluk yakında oylayacak"
  (`tr.ts:277`) — bu bir vaat değil, boş durum metni; sorun yok.
- **Öneri:** **Kaldır** iki sahte düğmeyi (ya da `disabled` + "yakında"
  rozetiyle gerçekten pasif göster) ve ölü vaat anahtarlarını sil.

### 2.7 Rotalar ↔ menü tutarlılığı ✅ (küçük istisnalar 🟡)

- **Envanter:** `App.tsx:66-104` — 30 rota girdisi (dinamik + yönlendirme + `*` dahil).
  Sol menü `Layout.tsx:37-76` — 18 öğe, 4 grup. Mobil alt nav aynı
  `NAV_GROUPS`'tan türetiliyor (birincil 5 + "Daha fazla": `Layout.tsx:80-85`),
  yani iki yüzey yapısal olarak ayrışamıyor. ✅
- **Menüsüz rotalar (bilinçli):** `/admin` (yetki kapılı), `/onboarding`
  (kayıt akışı), `/anime/:id`, `/media/:id`, `/profile/:uid` (dinamik),
  `/privacy|/terms|/guidelines` (footer: `Footer.tsx:16-26`), `/polls→/challenge`
  ve `/anisyncdle→/dle` yönlendirmeleri (`App.tsx:70,72`). Hepsi izah edilebilir.
- **Kafa karıştıran çift:** `/list` (kendi listen) ile `/lists` (resmi+topluluk
  listeleri) tek harf farkı — bkz §4.1. Kullanıcı yanlış sayfaya gitmeye açık.
- **SEO:** Sitemap 16 rota (`seoRoutes.ts:33-50`); `/online` bilinçli noindex
  (`:53-61`) — meta dürüst. Ama `lastmod` değerleri sabit 2026-11-13/14
  (`:34-49`): sayfalar değişince güncellenmiyor; arama motoruna "değişmedi"
  sinyali veriyor. 🟡 **Öneri:** `lastmod`'u build'de üret veya kaldır.

---

## 3. Veri dürüstlüğü: seed ve fallback veriler

### 3.1 FALLBACK_LISTS — kural iyi, etiket eksik 🟠

- **Dosya düzeyi dürüstlük:** Başlık yorumu açık: "canlı/sezon verisi DEĞİLDİR"
  (`src/data/fallbackLists.ts:3-5`).
- **İyi kural:** `getFallbackByPath` airing/season/upcoming yollarında boş
  dönüyor (`useAnimeData.ts:139-150`) — klasikler "bu sezon" diye sunulmuyor.
- **Kötü halkalar:** (a) rastgele seçim son çare etiketsiz (§1.9),
  (b) tür filtresinde popüler listeye düşme (§1.9), (c) detay fallback'i:
  `fetchById` katalogda bulursa statik kaydı detay gibi sunuyor
  (`useAnimeData.ts:408-416`) — kullanıcı puan/meta'nın canlı
  kaynaktan geldiğini sanır.
- **Öneri:** **Etiketle:** Fallback dönüş tiplerine `source: 'live'|'archive'`
  ekle; kart detayında arşiv rozeti göster. Arama sonuçları arşivden geldiyse
  sonuç başlığına "çevrimdışı arşiv" notu düş.

### 3.2 AI yedek önerileri — etiket doğru, puanlar sabit ve çelişkili 🟠

- **Etiket (olumlu):** Gemini yoksa başlık "Editör Seçkisi", rozet ve açıklama
  bunu söylüyor: `AIRecommendationsSection.tsx:197,200,206,221-229`;
  gerekçeler yerelleşmiş sabit metinlerden (`:290`). Sahte yüzde yok (`:244` yorumu).
- **Puan çelişkisi:** Aynı eser üç statik listede üç farklı puanla:
  Frieren — AI yedeği **9.32** (`AIRecommendationsSection.tsx:40`),
  evergreen **9.35** (`fallbackLists.ts:14`), grid seçici **9.38**
  (`AnimeGridMaker.tsx:29`). Solo Leveling 8.52 vs 8.51; Jujutsu Kaisen
  sezonları da benzer şekilde kayıyor.
- **Etki:** Kullanıcı aynı seriyi üç sayfada üç puan görür; "hangisi gerçek?"
  sorusunun cevabı yok çünkü hiçbiri canlı kaynaktan değil.
- **Öneri:** **Düzelt:** Statik listelerdeki puanları kaldır ya da tek
  kaynaktan (`fallbackLists`) üret; kartta puan yerine tür/yıl göster.
  AI canlıyken puan AniList'ten doğrulanıyor (`geminiEndpoints.ts:151-163`) —
  o yol doğru, yedek yol etiketli ama sayısal olarak bakımsız.

### 3.3 Anket seed'i — "50 anket" derken 62 yazıyor, 8'i yinelenen soru 🔴

- **Kanıt:** `SEED_POLLS`'ta 27 soru var (`src/data/polls.ts:1-301`, 27
  `question:` alanı). `generateMorePolls(35)` 27+8 yinelenen = 35 dönüyor
  (`polls.ts:303-313` — döngü ilk soruları `id` değiştirerek tekrar ekliyor).
  Admin akışı ikisini topluyor: `[...SEED_POLLS, ...generateMorePolls(35)]`
  = **62 kayıt** (`AdminPage.tsx:201`), ama toast "50 anket yüklendi ✓"
  (`:225`), düğme etiketi "Anketleri Seed'le (50)" (`:442`), ipucu "50 anketlik
  havuz" (`:439`).
- **Etki:** Admin yanlış sayı görür; poll havuzunda ilk 8 soru iki kez
  (farklı `poll_0..7` ve `poll_27..34` kimlikleriyle) belirir, oylar bölünür.
  Kullanıcıya "günün anketi" diye yinelenen soru gelebilir.
- **Öneri:** **Düzelt:** Ya `generateMorePolls` çağrısını kaldırıp gerçek
  27'lik havuz kullan (toastu sayıya bağla: `allPolls.length`), ya havuzu
  gerçekten 50 benzersiz soruya tamamla. Toast'taki sabit "50" metnini
  kaldırıp gerçek uzunluğu yaz.

### 3.4 Küratörlü içerik doğru etiketli örnekler ✅

- **Donghua rafı:** "Elle küratörlü" + sabit son kontrol tarihi görünür;
  roman metni yok, yalnız AniList meta + NovelUpdates arama linki:
  `src/data/donghuaShelf.ts:1-10,36-37`, UI `DonghuaShelf.tsx`.
  Sınırlama: bölüm sayıları statik (`:50` "17 bölüm") — tarih etiketi bunu
  telafi ediyor ama seri devam ettikçe sayı bayatlar. 🟡
- **İkonik Sahneler:** Kaynak kuralı dosyada yazılı ("doğrulanamayan satırlar
  boş", `src/data/iconicScenes.ts:1-7`); 15 kayıt sayımı kodla doğrulandı.
- **Hava durumu:** Snapshot kuralları fail-closed (`src/lib/weather.ts:10-15`),
  bayatlık yaşıyla gösteriliyor (`AmbienceControl.tsx:187-194`). Olumlu örnek.
- **R2/dummy taraması (negatif bulgu):** Repoda R2 depolama, dummy/mock veri
  yok. Tek "Mock" kelimesi yorumda: `Profile.tsx:450` "Favorites (Mock)" —
  altında gerçek puanlanmış/tamamlanmış listen kullanılıyor (`:457-492`);
  yorum bayat, kullanıcıya yansımıyor. 🟡 **Öneri:** Yorumu düzelt.

---

## 4. Özellik çakışması / tutarsızlık

### 4.1 İki liste sistemi: `customLists` ↔ `userNamedLists` 🟠

- **Sistem A (topluluk):** Firestore `customLists` koleksiyonu, herkese açık,
  oy (`upvotes/votedBy`) mekanizmalı: `Lists.tsx:194-247`, oluşturma:
  `CreateListModal.tsx:81-90` (en az 3 anime, en fazla 20).
- **Sistem B (kişisel):** `users/{uid}/customData/namedLists` + localStorage
  `anisync_user_named_lists`: `AppStore.tsx:583,613,624`; UI:
  `CreateNamedListModal.tsx`, `ManageAnimeListsModal.tsx`, `MyList.tsx`.
- **Çakışma:** İkisi de kullanıcıya "liste" adıyla sunuluyor; B'deki kişisel
  liste A'ya yayınlanamıyor, A'daki topluluk listesi B'ye kopyalanamıyor.
  `CommunityPulse` koleksiyon paylaşımı B'yi kullanıyor (`:110,417`),
  `/lists` sayfası A'yı — aynı fiil ("listeni paylaş") iki farklı yere gidiyor.
  Rota adları da tek harf farkı: `/list` vs `/lists` (§2.7).
- **Etki:** Kullanıcı listesini "yayınladım" sanıp kişisel sekmede arar;
  destek sorusu buradan doğar.
- **Öneri:** **Düzelt/etiketle (orta vade):** B'den A'ya "toplulukta yayınla"
  köprüsü ekle; kısa vadede iki modalın başlığına kapsam etiketi
  ("kişisel listem" / "topluluk listesi") ve rota etiketlerini netleştir.

### 4.2 İki "bugün" sayacı `/online`'da yan yana 🟡

- **Kanıt:** Üye tarafı: `useActiveTodayCount` — `users.lastSeen >= yerel gün`
  sayımı (`usePresence.ts:134-159,165-176`). Ziyaret tarafı: `siteVisits`
  agregasyonu (`useSiteVisits.ts:88-120`). İkisi de `/online`'da amber
  ağırlıklı kartlarda: `OnlinePage.tsx:71-84` (üye) ve `:124` (ziyaret).
- **Etki:** İki sayı da "Bugün" diye okunur; biri üye, biri ziyaret (cihaz-gün).
  Etiketler var ama görsel ağırlık aynı; kullanıcı toplayabilir/karıştırabilir.
- **Öneri:** **Etiketle:** Ziyaret kartına "ziyaret (cihaz-gün)" birimini
  başlığa taşı; üye kartında "üye" birimini koru (zaten var) — ikisini aynı
  kart grubunda "farklı ölçümler" şeridiyle ayır.

### 4.3 Öneri yüzeyleri çoğulluğu 🟡

- **Kanıt:** `UnifiedRecommendationHub` üç sekme sunuyor: tür carousel'i,
  AI/editör kartı ve rastgele (`UnifiedRecommendationHub.tsx:64-107,112-129`).
  Buna ek olarak ana sayfada `DailyPickModal` (günün önerisi popup'ı),
  `TasteMatchSection` (benzer zevkli üyeler) ve Discover'da
  `GenreTrendingVisualization` var.
- **Değerlendirme:** Veri çakışması yok; her yüzey kendi kaynağını söylüyor
  (AI kartı §3.2, günlük öneri `useDailyPicks.ts:38-58` canlı AniList).
  Sorun yalnız keşif yükü: kullanıcı "öneri nerede?" diye üç yere bakıyor.
- **Öneri:** **Etiketle (UX):** Hub sekmelerine tek satırlık kaynak
  açıklaması ("AI / editör", "türlerine göre", "rastgele canlı") zaten
  var olan alt başlıkları koru; yeni yüzey ekleme.

### 4.4 Takvim üçlüsü: sayfa / modal / widget 🟡

- Aynı yayın verisi üç yüzeyde: takvim sayfası (`AiringCalendar`),
  hatırlatıcı modalı (`AiringScheduleModal`, Layout zil düğmesi
  `Layout.tsx:593-604`) ve ana sayfa widget'ı (`TodayAiringWidget`).
  Bayat/yedek etiketi yalnız sayfada tutarlı; widget §1.8'deki çelişkili
  durumda. Üç yüzeyde de hatırlatıcı kurma var — kurulan hatırlatıcı
  `useReminderStore` ortak, çakışma yok.
- **Öneri:** **Düzelt:** Widget etiketini sayfayla eşitle (§1.8 önerisi);
  üç yüzeye de aynı `stale` rozet bileşenini kullan.

---

## 5. Hata/boş durum dürüstlüğü

### 5.1 Boş catch'ler — çoğunluğu zararsız, birkaçı kullanıcıya sessiz 🟡–🟠

- **Sayım:** Yorum-only gövdeli boş `catch {}` ≈80 (çoğu `localStorage`
  kapalıysa sessiz devam; gerekçe yorumda yazılı, örn.
  `lib/siteVisits.ts:91`, `hooks/useAnimeData.ts:56-58`). Bunlar dürüst
  desen: depolama kapalıysa uygulama çalışmaya devam eder.
- **Gerçek boş:** Tek gerçekten boş gövde: `catch (e) {}` —
  `src/context/AppStore.tsx:130`. Bağlamı profil/JSON okuması; hata yutuluyor
  ama sonuç varsayılan profille devam. 🟡
- **İki `.catch(() => {})`:** paylaşım iptali (`AnimeNewsFeed.tsx:243` —
  kullanıcı vazgeçti/hata ayrımı yok, düşük) ve takvim widget'ı (§1.8).
- **En kritik sessizler:**
  - Watch Party senkron yazmaları geri alıyor ama toast vermiyor:
    `useWatchPartyStore.ts:239-242` (play), `:262-265` (seek), `:279-282`
    (lock), `:315-320` (mesaj), `:350-353` (reaction). Kullanıcı "senkron
    bozuldu"yu ancak görüntünün kopmasından anlar. 🟠
  - `AppStore` senkron uyarıları yalnız konsola: profil senkronu `:320`,
    namedLists senkronu `:631` — kullanıcı kaydın buluta gittiğini sanır. 🟠
  - `RecentActivityFeed` dinleyici hatası: `console.warn` + boş liste
    (`:140-144`) — hata durumu "aktivite yok" boş durumuyla karışır. 🟡
- **Öneri:** **Düzelt:** Watch Party geri-alma yollarına kısa toast
  ("senkron yazılamadı, bağlantını kontrol et") ekle; hata/boş durumları
  ayıran mevcut deseni (`WatchParty.tsx:552-563`'teki retry kartı gibi)
  RecentActivityFeed'e de uygula. `AppStore.tsx:130`'a gerekçe yorumu ekle.

### 5.2 console.warn/error — ~140 satır, iyi/kötü ayrımı 🟡

- **Olumlu desenler:** Kullanıcıya toast/boş durumla birlikte gidenler —
  `MemeZone.tsx:46-51` (hata UI + retry), `usePresence.ts:109-114`
  (hata durumu OnlineNow'da gösteriliyor), `AnimeNewsFeed.tsx:38-42`.
- **Yalnız konsola düşen kullanıcı hataları (örnekler):**
  `AIRecommendationsSection.tsx:135` (kullanıcıya küratörlü etiketiyle
  yansıyor — kabul edilebilir), `SocialFeedSection.tsx:173` (gönderi hatası,
  form korunuyor yorumu `:174`), `StarRating.tsx:53,102` (yalnız
  `console.error(e)`; UI geri bildirimi bağlı değilse puan kaybolur),
  `AdminPage.tsx` denetim/silme uyarıları (`:90,247,267,289,330`).
- **Not:** `TODO.md:98` konsol gürültüsünü bilinçli erteliyor — bu denetim
  o ertelemenin hâlâ geçerli olduğunu doğruluyor; ancak §5.1'deki senkron
  sessizlikleri erteleme kapsamında sayılmamalı, onlar ürün hatası.
- **Öneri:** **Düzelt (seçerek):** Prod'da yalnız warn/error basan
  kullanıcı-yazma yollarına toast ekle; salt-telemetri yollarında
  `import.meta.env.PROD` filtresini TODO'daki planla uygula.

---

## 6. TODO.md / docs iddiaları — kodla doğrulama örneklemi

En az 8 iddia işaretlendi; 12 örnek verildi. **Doğru** = kod bugün iddiayı
karşılıyor · **Bayat** = doğruydu, kod değişti · **Yanlış** = bugün de karşılamıyor.

| # | İddia (kaynak) | Karar | Kanıt |
|---|---|---|---|
| C1 | Ziyaret kaydı "yalnız `at: serverTimestamp()`" tutar (`TODO.md:5`) | **Bayat/yanlış** | Ülke+bölge de ekleniyor: `useSiteVisits.ts:72-75`; ülke kırılımı UI'da: `SiteVisitCounter.tsx:82-124`. Sayaç/agregasyon/etiket kısmı doğru. |
| C2 | AI kartında sahte yüzde yok; kapalıyken "küratörlü/editör" (`TODO.md:5,69`) | **Doğru** (yüzey) | `AIRecommendationsSection.tsx:197,200,222-229,244`. Kalıntı: ölü `ai_match` anahtarı (`tr.ts:409`) — yüzeyde yok ama sözlükte duruyor. |
| C3 | KÖŞE tek durum/iki kabuk; "tepki/yazıyor/çevrimiçi yok, uydurma ping kaldırıldı" (`TODO.md:6`, `docs/kose-chat.md`) | **Doğru** | `GlobalChat.tsx:80-86`; typing/ping anlamsal kullanımı yok (§1.11); forum akışı ana sayfada: `Home.tsx:355`. |
| C4 | Ambiyans: "konum izni yok", `calm` varsayılan, duraklatılan 4 rota (`TODO.md:7`, `docs/seasonal-ambience.md:36-40`) | **Kısmen bayat** | `calm` varsayılan hâlâ doğru: `useAmbienceStore.ts:59-65`; duraklatılan rotalar doğru: `ambience/season.ts:142-150`. Ama hava özelliği şehir arama + `geolocation.getCurrentPosition` ekledi: `AmbienceControl.tsx:678,687-688`. "Yok" iddiası hava katmanı için yanlış. |
| C5 | Xianxia rafı: 12 kayıt (9 donghua + 3 manhua), son kontrol 2026-11-17 (`TODO.md:8`) | **Doğru** | Sayım: donghua=9, manhua=3; `SHELF_LAST_CHECKED='2026-11-17'`: `donghuaShelf.ts:36-37`. |
| C6 | "Bugünkü gerçek: `xianxia\|donghua\|countryOfOrigin` için src'de 0 eşleşme" (`TODO.md:47-50`, 15 Kas notu) | **Bayat** | Bugün 313 geçiş: `src/data/lore/xianxia.ts`, `animeWorlds.ts:283`, `Discover.tsx:34-42` vb. Metin tarihsel not olarak kalmış; "bugünkü" kelimesi yanıltıyor. |
| C7 | Voice Duel: 33 klip, 8 seri, Fisher-Yates ile şık karıştırma (`TODO.md:63-68`) | **Doğru** | `VOICE_CLIPS` sayımı=33, seri dağılımı 8 başlık; karıştırıcı: `voiceDuelData.ts:580` çevresi, `VoiceDuel.tsx:64`. |
| C8 | `data/picks.ts` silindi; günün önerisi canlı AniList trendi (`TODO.md:39`) | **Doğru** | Dosya yok; `useDailyPicks.ts:38` `fetchSeasonalTrendingAnime(24)`. |
| C9 | Forum limitsiz dinlenmiyor; `limit(25)` + `loadMoreForumPosts` (`TODO.md:13`) | **Doğru** | `FORUM_PAGE_SIZE=25`: `AppStore.tsx:21`; canlı sorgu `:161-166`; pencere notu UI'da: `CommunityPulse.tsx:235-237`. |
| C10 | Ses varsayılan kapalı, yalnız kayıtlı `true` açar (`TODO.md:12`) | **Doğru** | `resolveStoredSound` yalnız `enabled === true`: `useSoundStore.ts:40-50`. |
| C11 | Admin panelinde "50'lik idempotent seed" anketler (`TODO.md:17` çapraz denetimi; UI metni) | **Yanlış** | 27+35=62 kayıt, 8 yinelenen soru; toast/düğme "50" diyor: `AdminPage.tsx:201,225,442` (§3.3). |
| C12 | XP liderlik tablosu istemci-yazılabilir; dürüst sınır belgeli (`docs/xp.md:81-82,87`) | **Doğru** | Kod da belge de aynı sınırı söylüyor; UI'da "adalet garantisi değildir" dili korunmalı. |

**Ek bayat notlar (tablo dışı):**
- `docs/seasonal-ambience.md` "konum izni istemiyoruz" satırı (C4 ile aynı).
- `data/polls.ts:112-113` yorumu "prototype, these 10 are strong seeds…
  repeat to reach 20" — havuz artık 27; yorum bayat.
- `Profile.tsx:450` "(Mock)" yorumu — §3.4.

---

## 7. Öncelik sırası (kaldır / düzelt / etiketle özeti)

| Öncelik | İş | Tür | Bölüm |
|---|---|---|---|
| P0 | Anket seed sayacı: gerçek uzunluğu yaz, yinelenenleri kaldır | düzelt | §3.3, C11 |
| P0 | TodayAiringWidget'ta statik yedeği "BU SEZON" ile gösterme; canlı boşsa boş durum | düzelt | §1.8 |
| P0 | Hava katmanı varken "konum izni yok" metinlerini güncelle (docs + TODO) | düzelt | C4 |
| P1 | Ziyaret sayacında ülke/bölgeyi gizlilik metnine ekle | düzelt | §1.2, C1 |
| P1 | Haber başlığını kaynağa göre değiştir; Jikan yedeğinde `isHot` bandını kaldır | etiketle | §1.6 |
| P1 | Statik puan çelişkilerini tek kaynaktan üret ya da puanları yedekten kaldır | düzelt | §3.2 |
| P1 | Watch Party senkron geri-almalarına toast; profil/namedList senkron sessizliğini gider | düzelt | §5.1 |
| P1 | Discover rastgele/tür yedeğine kaynak rozeti; türsüz popüler listeyi tür filtresi gibi sunma | etiketle | §1.9 |
| P2 | Sahte "yakında" düğmelerini kaldır/pasifleştir; ölü vaat anahtarlarını sil | kaldır | §2.6 |
| P2 | Ölü i18n anahtarları: `ai_match`, `market_share`, `this_week`, `genre_badge`, `coming_soon_toast`, `notifications_soon`, `watch_party_live_viewers`, `watch_party_viewers` | kaldır | §1.5, §1.10, §2.6 |
| P2 | Synth yedek melodisini bağla ya da başlık yorumunu düzelt | düzelt/kaldır | §2.4 |
| P2 | Ölü export'lar (~22) kaldır; test-only yüzeyi işaretle | kaldır/etiketle | §2.2–2.3 |
| P2 | `isMiniMode`, `als_saved_schema` ölü ayarlarını bağla ya da kaldır | kaldır | §2.5 |
| P2 | Haftalık sorudaki %50/%35 uydurma istatistiğini kaldır | düzelt | §1.10 |
| P3 | Sayaç penceresi etiketleri (RecentActivity "son N", KÖŞE okunmamış yaklaşık notu) | etiketle | §1.3, §1.11 |
| P3 | Sitemap `lastmod` sabitlerini üret/temizle; Profile "(Mock)" yorumunu düzelt | düzelt | §2.7, §3.4 |

---

## Ek: Negatif bulgular (sorun bulunmadı — regresyon kilidi adayı)

- **R2/dummy veri yok:** Repoda `r2|dummy|mockData|fakeData` taraması temiz
  (tek eşleşme Code Geass "R2" başlığı: `polls.ts:296`).
- **TODO/FIXME yok:** `src` içinde `TODO|FIXME|XXX` sıfır (tek eşleşme
  analytics yorumundaki "G-XXXXXXX" örnek kimliği).
- **Sahte yorum/puan toplama yok:** Yorumlar `likes: 0` ile başlıyor
  (`CommunityPulse.tsx:79,96,122,141`); topluluk puanları AniList'ten
  doğrulanıyor (`geminiEndpoints.ts:151-163`).
- **Hata durumunda uydurma içerik yok (çoğunlukla):** MemeZone boş durumu
  (`MemeZone.tsx:99-109`), Discover bölge hatası (`Discover.tsx:98-102`),
  Lists hata kartı (`Lists.tsx:54-65`) doğru desenler.
- **Kaynak göstermeyen "canlı" yok:** Discover bölge filtresi ülke yoksa
  Japon yedeğine düşmüyor (`useAnimeData.ts:331-346`) — dürüstlük kuralı
  bilinçli uygulanmış; §1.9'daki eksik yalnız son-çare katalog halkası.

*Denetim salt-okunurdu; canlı ortam (Firestore kuralları, Vercel env,
gerçek akış URL'leri) bu turda test edilmedi. Kuralların yayında olup
olmadığı `TODO.md:62`'deki açık madde olarak geçerlidir.*
