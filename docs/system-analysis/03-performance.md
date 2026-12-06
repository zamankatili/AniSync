# AniSync/KÖŞE — Sistem Analizi Boyut 3: Performans

- **Tarih:** 2026-12-06
- **Kök:** `C:\Users\semih\Documents\Qoder\anisync\app`
- **Tip:** Salt-okunur denetim (kod değiştirilmedi, commit yok). Bu dosya tek çıktısıdır.
- **Build:** `npm.cmd run build` — `✓ built in 24.14s`, 3405 modül dönüştürüldü, 73 JS chunk.
  Uyarı: `Some chunks are larger than 700 kB after minification` (firebase + entry).
- **Kapsam:** Bundle/chunk haritası, locale yükleme, route code-splitting, görsel yükleme,
  Firestore `onSnapshot`/`getDocs`/`getCountFromServer` envanteri, limitsiz sorgular, N+1,
  render (context/zustand/memo/virtualization/motion), boot zinciri, font/PWA/SW.

## Yönetici özeti

Uygulamanın performans profili "iyi ayrıştırılmış kenarlar, şişkin merkez" özetiyle
tanımlanabilir: rotalar %100 `lazy()`, locale'ler dil bazında bölünmüş, API katmanında
TTL önbellekler, Firestore'da sayfalanmış forum ve özet-bazlı sohbet tasarımı var.
Buna karşın **ilk yükleme (ana sayfa, EN algılanan) ≈ 2.983 kB ham / 848 kB gzip JS+CSS**
tutar; TR algılanan kullanıcıda iki locale birden indiği için ≈ **890 kB gzip**.
Bunun ~%15'i (123 kB gzip) hiç grafik kullanılmayan sayfalarda bile inen **recharts**;
sebebi, `cn()` yardımcısının kullandığı `clsx`'in charts chunk'ına düşmesi ve entry'nin
tek bir sembol için tüm chunk'ı statik import etmesi (P-01). Entry chunk'ının kendisi
1.156 kB ham / 369 kB gzip (P-02); içinde her ziyaretçiye inen, 4 dilin tamamını içeren
yan i18n paketleri (admin + product-pass + lifesim, 108,8 kB kaynak) da var (P-03).

Firestore tarafında canlı dinleyicilerin çoğu limitli ve/veya açıkken dinliyor; ancak
panel kapalıyken bile her oturumda 200 mesajlık tek seferlik "tohum" taraması (P-06),
limitsiz yorum dinleyicisi (P-07), limitsiz RSVP koleksiyon dinleyicisi (P-09) ve her
ziyaretçide çalışan 100'lük anket dinleyicisi (P-10) kalıcı maliyet üretiyor.

Render tarafında en geniş çarpan: `AppStore` context değeri `useMemo`'suz inline obje
olarak yayınlanıyor ve **53 dosya** tüm store'a abone; `React.memo` kullanımı **sıfır**;
zustand selector'suz (tüm store) abonelik ~110 çağrı yerinde. Sonuç: bir forum
snapshot'ı, bir watchlist değişimi veya bir toast bile onlarca bileşeni yeniden
render edebiliyor (P-04). Büyük listelerde virtualization yok; MyList O(n²) `find`
deseni + sınırsız render üretiyor (P-05).

Güçlü yanlar Bölüm 6'da kanıtlarıyla verilmektedir: route lazy kapsama %100, forum
sayfalama deseni, `chatRoomSummaries` kazancı (canlı 200 mesaj → oda başı 1 özet
doküman), agregasyon sorgularının doğru kullanımı, API önbellekleri, `LazyMount`
deseni, görsellerin %95'inde `loading="lazy"` ve tam alt-etiket `decoding="async"`,
SW imaj önbelleği ve `/assets/*` için immutable cache başlıkları.

### En yüksek öncelikli 5 bulgu

| # | Bulgu | Seviye | Ölçülen/tahmini etki |
|---|-------|--------|----------------------|
| P-01 | charts chunk'ı her açılışta iniyor (clsx sızıntısı) | Yüksek | +425,7 kB ham / +123,0 kB gzip, her rota |
| P-02 | 1.156 kB entry: Layout'un tüm modalları + GlobalChat statik | Yüksek | entry'nin kendisi ilk yüklemenin %39'u (gzip) |
| P-04 | `useMemo`'suz context + 53 tüketici + 0 `memo()` | Yüksek | her store değişiminde onlarca bileşen render |
| P-06 | GlobalChat "tohum" taraması: kapalı panelde 200 okuma/oturum | Orta-Yüksek | 200 doküman okuma × her ziyaretçi/oturum |
| P-03 | Yan i18n paketleri (4 dil) entry'de; TR kullanıcı 2 locale indiriyor | Orta-Yüksek | ~109 kB kaynak entry'de + TR'de 111 kB fazla |

---

## 1. Yöntem ve ölçüm sınırları

- **Build çıktısı:** `npm.cmd run build` (vite 6.4.5). Tüm kB değerleri aksi belirtilmedikçe
  vite'ın raporladığı ham (minify edilmiş) / gzip boyutlarıdır. Toplam JS: 73 dosya, 4,98 MB ham.
- **Chunk kimliği:** `dist/assets` içinde dosya başlıkları ve string işaretleri ile doğrulandı
  (ör. `index-BlOZw7Ir.js` başındaki `__SENTRY__` / `10.78.0` → Sentry chunk'ı;
  entry'nin charts'tan ithal ettiği tek sembol ve kullanımı).
- **Grep envanterleri (regex; `*.test.*` hariç):** `onSnapshot(` 20 çağrı / 11 dosya,
  `getDocs(` 14, `getDoc(` 11, `getCountFromServer` 3 çağrı + 2 import,
  `useMemo(` 65, `useCallback(` 38, `<img` 78 etiket, `useAppStore()` 53 dosya,
  `React.memo`/`memo(` **0**, `AnimatePresence` 36 dosya, `<motion.` 43 dosya.
- **Ölçülmeyenler:** Lighthouse / saha (field) verisi, cihaz profili ve gerçek Firestore
  fatura dökümü bu denetimde yok. "ms" etkileri yapısal çarpanlardan (bileşen sayısı,
  doküman sayısı) türetilmiş **tahminlerdir** ve öyle işaretlenmiştir; KB/sorgu sayıları
  ise build ve kod envanterinden doğrudan ölçülmüştür.
- Bu build'de `.env` içinde `VITE_SENTRY_DSN`, `VITE_RECAPTCHA_SITE_KEY` ve GA anahtarı
  **tanımlı değil** (yalnızca varlık kontrolü yapıldı, değer okunmadı); ilgili bölümler
  davranışın env-kapılı olduğunu kod üzerinden söyler.

---

## 2. Bundle ve ilk yükleme

### 2.1 İlk yükleme chunk haritası (`dist/index.html:71-77`)

Sayfa, aşağıdaki 6 JS chunk'ını `modulepreload` ile ilk boyama öncesi indirir:

| Chunk | Ham (kB) | gzip (kB) | Rol |
|---|---:|---:|---|
| `index-BNLK76rV.js` (entry) | 1.156,09 | 368,93 | main + App + Layout grafı (aşağıda) |
| `firebase-Dg8HUdWf.js` | 792,72 | 192,84 | app+auth+firestore+storage (tek chunk) |
| `charts-CMovqZ2z.js` | 425,71 | 123,04 | recharts — **bkz. P-01** |
| `motion-DuP8cGxF.js` | 129,50 | 42,69 | framer-motion/motion |
| `i18n-BECxAiy7.js` | 61,90 | 20,44 | i18next + react-i18next + detector |
| `react-CDDsUrFk.js` | 43,55 | 15,58 | react-dom + router (bir kısmı i18n chunk'ında) |
| **Ön yükleme toplamı** | **2.609,47** | **763,52** | |
| `index-BWSKJQzs.css` | 148,54 | 20,60 | Tailwind çıktısı |
| `Home-*.js` (rota `/`) | 113,39 | 24,60 | ilk rota |
| Locale: `en-*.js` | 111,34 | 38,96 | algılanan dil EN ise |

İlk yükleme senaryosu (`/`, EN): **2.982,7 kB ham / 847,7 kB gzip**. TR algılanan
kullanıcı `tr` + `en` ikilisini indirdiği için **3.100,8 kB ham / 890,1 kB gzip**
(P-03). Fontlar (Google Fonts CSS + 3 aile) ve kapak görselleri bunun dışındadır.

Rota bazlı bölme çalıştığı için oyun/sayfa chunk'ları ilk yüklemeye dahil değil; ancak
büyüklükleri kayda değer: `AnimeLifeSim-*.js` 405,70 / 124,63, `VoiceDuel-*.js`
122,38 / 50,82, `TextAdventure-*.js` 64,46 / 23,11, `FanLore-*.js` 62,58 / 26,45,
`WatchParty-*.js` 57,09 / 14,95, `Discover-*.js` 63,32 / 16,86. Bunlar yalnızca ilgili
rotaya girilince iner (doğru desen; iç bölme önerisi P-20).

İkinci büyük `index-*.js` (**468,21 kB ham / 154,74 kB gzip**, `index-BlOZw7Ir.js`)
**Sentry'dir**: dosya başı `__SENTRY_DEBUG__` ve sürüm `10.78.0` taşır; entry'den
dinamik import edilir ve yalnızca ilk yakalanan hatada (ve DSN tanımlıysa) iner
(`src/lib/errorReporting.ts`, `ensureClient` içinde `await import('@sentry/browser')`;
DSN yoksa `initErrorReporting` erken döner). Bu, desen olarak doğrudur ve övülmelidir;
ancak ilk hatada 154 kB gzip'lik ani indirme+parse, hata anında ana iş parçacığında
gerçekleşir — kabul edilebilir takas, bulgu değil nottur.

#### P-01 [Yüksek] charts (recharts) chunk'ı, kullanılmayan her sayfada iniyor

- **Kanıt:** `dist/index.html:76` — `<link rel="modulepreload" href="/assets/charts-CMovqZ2z.js">`.
  Entry chunk'ı charts'tan **tek sembol** ithal eder: `import{j as sw}from"./charts-CMovqZ2z.js"`,
  kullanım `function ge(...a){return cT(sw(a))}`. `ge`, `src/lib/utils.ts:5-7`'deki
  `cn(...inputs){ return twMerge(clsx(inputs)) }` yardımcısıdır; charts chunk'ında
  `q as j` diye export edilen `q`, clsx'in gövdesidir (argümanları boşlukla birleştiren
  fonksiyon). Yani Rollup, `clsx` modülünü (yalnızca `utils.ts` ithal eder; src'de başka
  clsx ithalatı yoktur) `manualChunks: { charts: ['recharts'] }` (`vite.config.ts:26`)
  nedeniyle recharts ile aynı chunk'a koymuştur. Recharts'ın gerçek kullanıcıları yalnızca
  5 dosyadır ve hepsi lazy rotalardadır: `GenreTrendingVisualization.tsx:17` (Discover),
  `MonthlyActivityChart.tsx:14` ve `ProfileAnalyticsDashboard.tsx:5` (Profile içinde
  ayrıca `lazy()`, `Profile.tsx:13-17`), `MyListStatusDonutChart.tsx:8` (MyList),
  `Profile.tsx:24` (lazy rota).
- **Etki:** Her ilk yüklemede **+425,71 kB ham / +123,04 kB gzip indirme ve parse**
  (EN senaryosunun ~%15'i), grafik olmayan sayfalarda bile. Mobil cihazda ayrıca
  ~123 KB gzip'in çözülmesi ana iş parçacığında onlarca ms sınıfında ek iş demektir
  (tahmin).
- **Öneri:** `manualChunks`'i fonksiyon formuna çevirip `clsx`'i küçük bir vendor chunk'ına
  ayırmak (ör. `if (id.includes('node_modules/clsx')) return 'vendor-utils'`) veya
  `clsx`'i `i18n`/`react` chunk'larından birine bilinçli yerleştirmek. Kazanç:
  ~123 kB gzip'in tamamı ilk yüklemeden düşer; charts yalnızca Discover/Profile/MyList'e
  girilince iner. Tek satırlık config değişikliğidir.

#### P-02 [Yüksek] Entry chunk'ı (1.156 kB) Layout'un tüm statik grafını taşıyor

- **Kanıt:** `src/App.tsx:4` `Layout` statik; `Layout.tsx:11-33` şu bileşenleri statik
  ithal eder ve hepsi her açılışta mount olur (`Layout.tsx:657-672`):
  `AuthModal`, `DailyModalManager` (+ içindeki `DailyPollModal`, `DailyChallengeModal`,
  `TasteProfileSurveyModal` — `DailyModalManager.tsx:6,149-155`), `HowItWorksModal`,
  `AiringScheduleModal`, `GlobalChat`, `AnimeRadioPlayer`, `GlobalSearchModal`,
  `ErrorConsoleModal`, `EngagementPopup`, `Footer`.
  Boyut işaretleri: `GlobalChat.tsx` 1.166 satır / 43,6 kB kaynak ve içinde
  `chatRoomSummaries` stringi entry chunk'ında bulundu; `SeasonalAmbience.tsx`
  931 satır / 33,5 kB kaynak (`Layout.tsx:19`, her sayfada mount `:280`) entry grafındadır.
  Ayrıca yan i18n paketleri entry'de (P-03). Toplam src: 329 dosya / 4,47 MB; entry tek
  başına 1.156 kB ham ile tüm JS'in %23'üdür.
- **Etki:** Modal/open bileşenlerinin kodu, kullanıcı hiç açmadan indirilir ve parse
  edilir. Entry'nin gzip'li 368,9 kB'si ilk yüklemenin en büyük kalemidir.
- **Öneri:** (a) Modalları `React.lazy` ile yalnız ilk açılışta yüklemek
  (`AuthModal`, `AiringScheduleModal`, `GlobalSearchModal`, `HowItWorksModal`,
  `DailyModalManager` zinciri); (b) `GlobalChat`'i iki parçaya bölmek: her zaman mount
  olan hafif özet/FAB bileşeni + panel `lazy` (`ChatCafe` zaten iç lazy deseni taşıyor mu
  kontrol edilmeli); (c) `SeasonalAmbience`'ı `requestIdleCallback`/dinamik import ile
  boyama sonrasına ertelemek. Taşınabilir payın kaba tahmini 150-250 kB ham /
  50-80 kB gzip'tir (ölçülmedi; doğrulama için `rollup-plugin-visualizer` önerilir).

#### P-03 [Orta-Yüksek] Yan i18n paketleri 4 dil birden entry'de; TR boot'unda 2 locale iniyor

- **Kanıt:** `src/i18n.ts:4-6` `i18nAnimeLifeSim` (36,5 kB kaynak), `i18nAdmin` (16,4 kB),
  `i18nProductPass` (55,9 kB) statik ithal edilir; `loadLocale` içinde `:31-36` ile
  **algılanan dilin dilimine** spread edilir. Ancak üç dosya da `Record<Lang, ...>` —
  dolayısıyla 4 dilin tamamı (~108,8 kB kaynak) entry chunk'ına girer. Doğrulama:
  `maintenance_title`, `admin_panel_title`, `consent_title`, `als_page_title`
  anahtarları `index-BNLK76rV.js` içinde bulundu (admin anahtarları yalnızca admin
  sayfasında kullanılmasına rağmen her ziyaretçiye iner). Locale yüklemesinin kendisi
  doğru lazy'dir (`i18n.ts:13-18`, `tr/en/ja/fr` dinamik import; ilk chunk'lar:
  en 111,34 / tr 118,10 / fr 123,83 / ja 134,52 kB ham). Sorun: `:71`
  `Promise.all([loadLocale(detected), loadLocale('en')])` — EN fallback'i her zaman
  indirilir; TR/JA/FR kullanıcı açılışta **iki** ana locale (~230 kB ham / ~81 kB gzip)
  çeker. Ayrıca `src/main.tsx:29-31` ilk render'ı `i18nReady`'ye bloklar; yani bu
  indirmeler ilk boyamayı geciktirir.
- **Etki:** Entry'de fazladan ~109 kB kaynağın minified karşılığı (tahminen
  25-35 kB gzip) + TR/JA/FR için 111-135 kB ham / 39-42 kB gzip fazla locale.
- **Öneri:** Yan paketleri `loadLocale` içinde dil başına dinamik import yapmak
  (her dilimin ~4'te 1'i ilgili locale chunk'ına eklenir, diğer 3 dil hiç inmez;
  entry'den ~%75 yan-paket tasarrufu). `en` fallback'ini, eksik anahtar gerçekten
  istendiğinde lazy yükleyecek şekilde ertemek (i18next backend deseni) veya hiç
  değilse `localStorage`/oturum içinde bir kez indirildiğini garanti etmek
  (şu an sayfa yenilemesinde tekrar iner; SW cache-first bunu kısmen kurtarır, Bölüm 5).

#### P-04a [Orta] Firebase tek dev chunk: 792,72 kB ham / 192,84 kB gzip

- **Kanıt:** `vite.config.ts:24` `firebase: ['firebase/app','firebase/auth','firebase/firestore','firebase/storage']`
  tek chunk. Entry grafi auth+firestore'u zaten çektiği için (`AppStore.tsx:4,6-7`,
  `firebase.ts:1-5`) chunk'ın preload'u kaçınılmazdır; ancak `storage` (yalnızca
  `firebase.ts:62`'de `getStorage`) ve app-check (`firebase.ts:2`, anahtar yoksa
  `initializeAppCheck` çağrılmaz `:44` ama modül chunk'a girer) paylaşılmayan kısımdır.
- **Öneri:** `storage`'ı ayrı manual chunk'a almak (kullanım yerlerine ertelemek),
  app-check'i `firebase.ts` içinde dinamik import'a çevirmek. Kazanç storage
  alt-modülü kadar (onlarca kB ham sınıfında tahmin; visualizer ile ölçülmeli).

#### P-04b [Düşük] Fontlar ve CSS

`index.html:22-25`: preconnect'ler var (iyi) ama Google Fonts CSS'i senkron tek istek
(Space Grotesk 4 ağırlık + JetBrains Mono 2 + Fraunces değişken eksen);
`display=swap` FOIT'i engeller. Öneri: kritik ağırlıkları self-host/preload, Fraunces
aralığını daralt. CSS tarafı sağlıklıdır: 6 kB kaynak → 148,5 kB ham / 20,6 kB gzip
Tailwind çıktısı, `/assets/*` immutable cache'li (`vercel.json:80-87`); buna karşılık
`/sw.js` ve `/index.html` için açık `Cache-Control` yoktur (Bölüm 5 notu). 700 kB uyarı
eşiği aşılmadığından gizlenmiyor; görünürlük iyi.

### 2.2 Rota bazlı code-splitting kapsamı

`src/App.tsx:17-39` **23 `lazy()` rotası** tanımlar; `src/pages/` altındaki 22 sayfa +
`admin/AdminPage`'in tamamı lazy'dir — sayfa düzeyi kapsama **%100**. Sayfa içi lazy de
örnekleri vardır: `Profile.tsx:13-17` analitik bileşenlerini, `Profile.tsx:344,357`
`LazyMount` ile erteler. Dinamik import envanteri: App.tsx 23, i18n 4, errorReporting 2,
nativeShell 3, AppStore 1 (Capacitor auth, `AppStore.tsx:408`), Profile 2.
Buna karşın modallar/bileşen düzeyi lazy neredeyse yoktur (P-02) ve `chunkSizeWarningLimit`
aşımları (firebase 792 kB, entry 1.156 kB) iç bölme fırsatını gösterir (P-04a, P-20).

### 2.3 Görsel yükleme desenleri

Etiket bazında ölçüm (`<img ...>` blokları, çok satırlı dahil): **78 img etiketi;
74'ünde `loading="lazy"` (%95), 74'ünde `decoding="async"`, 0 `loading="eager"`,
0 `fetchPriority`**. Lazy olmayan 4 etiket:

| Dosya:satır | Etiket | Not |
|---|---|---|
| `components/BlurredImage.tsx:19` | AniSyncDle bulanık kapak | Tek kullanım (`AniSyncDle.tsx:429`); gerçekte eager davranıyor (tarayıcı varsayılanı) — muhtemelen istenen ama bileşen geneline yayılmamalı |
| `components/DailyPickModal.tsx:100` | günlük öneri kapağı | Modal hero'su; eager doğru olabilir, `fetchPriority="high"` eklenebilir |
| `components/FeedPost.tsx:87` | yazar avatarı | Küçük; liste başındaysa ilk boyamada lazım olabilir |
| `components/UnifiedRecommendationHub.tsx:160` | rastgele anime kapağı | İçerik görseli; lazy olmaması erken indirme üretebilir |

Bunların dışında desen tutarlı ve övgüye değer (ör. `AnimeCard.tsx` kapakları,
`Layout.tsx:424,524,614` avatarlar). İki not: (1) `AnimeDetail.tsx:186` hero,
`<img>` yerine CSS `backgroundImage: url(large...)` kullanır — lazy olamaz, her zaman
büyük varyantı çeker; `<img fetchPriority="high">` + küçük varyant deseni daha iyi olur.
(2) Hiçbir görselde `fetchPriority` yok; LCP görseli her sayfada aynı önceliği taşır.
Seviye **Düşük**; kazanım LCP başlığı ve bant genişliğinden gelir, mimari sorun yok.

---

## 3. Ağ / Firestore maliyeti

### 3.1 `onSnapshot` dinleyici envanteri (20 çağrı / 11 dosya)

| # | Dosya:satır | Koleksiyon / doküman | Limit | Ne zaman aktif |
|---|---|---|---|---|
| 1 | `context/AppStore.tsx:169` | `forumPosts` | 25 (canlı pencere) | Her ziyaretçi (provider) |
| 2 | `context/AppStore.tsx:325` | `users/{uid}` dokümanı | 1 doc | Yalnız girişli |
| 3 | `context/AppStore.tsx:377` | `users/{uid}/watchlist` | **yok** | Yalnız girişli (P-13) |
| 4 | `hooks/useDailyPoll.ts:15` | `polls` | 100 | Her ziyaretçi (P-10) |
| 5 | `components/GlobalChat.tsx:167` | `chatRooms` | 100 | Panel açıkken |
| 6 | `components/GlobalChat.tsx:403` | `globalChat` (oda sorgusu) | 50 / arama 200 | Panel açıkken |
| 7 | `components/GlobalChat.tsx:384` | `globalChat` fallback (tüm odalar) | 50 / 200 | Hata yolunda; istemcide oda filtresi `:364` |
| 8 | `components/GlobalChat.tsx:430` | `chatRoomSummaries` | 100 | **Her zaman** (FAB rozeti) |
| 9 | `components/GlobalChat.tsx:499` | `chatEventRsvps` | **yok** | Etkinlik görünür + panel açık (P-09) |
| 10 | RoomQueuePanel.tsx:42 | `roomRequests` (pending) | 30 | Kuyruk paneli açıkken |
| 11 | `components/AnimeComments.tsx:45` | `animeComments` (anime bazlı) | **yok** | AnimeDetail mount (P-07) |
| 12 | `AnimeCommunityReviews.tsx:54` | `animeReviews/{id}/userReviews` | 30 | AnimeDetail mount |
| 13 | `SocialFeedSection.tsx:70` | `socialFeed` (25) | 25 | Discover sayfası boyunca |
| 14 | `RecentActivityFeed.tsx:71` | `recentActivities` | 3 veya 25 | Home sekmesi boyunca |
| 15 | `hooks/usePresence.ts:94` | `users` (son 5 dk `lastSeen`) | 30 | Home `OnlineNow` / OnlinePage |
| 16 | `hooks/useRemoteConfig.ts:27` | `config/app` dokümanı | 1 doc | **×3 ayrı örnek** (P-11) |
| 17 | `store/useWatchPartyStore.ts:90` | `watchPartyRooms` | 30 | Lobi mount; cleanup doğru |
| 18 | `store/useWatchPartyStore.ts:122` | oda dokümanı | 1 doc | Oda içinde |
| 19 | `store/useWatchPartyStore.ts:137` | oda `messages` | 60 (asc) | Oda içinde |
| 20 | `store/useWatchPartyStore.ts:150` | oda `reactions` | 20 | Oda içinde |

Kapalıyken dinleyenler: #1 forum (25, bilinçli), #4 polls (100), #8 özetler (≤ oda sayısı),
#16 config (×3 kayıt). Misafir bir ziyaretçi açılışta en az #1+#4+#8+#16×3 dinleyicisiyle
başlar; buna ek olarak GlobalChat tohumu (P-06) çalışır.

#### P-06 [Orta-Yüksek] GlobalChat "tohum taraması" panel kapalıyken 200 mesaj okur

- **Kanıt:** `GlobalChat.tsx:467-493` — `getDocs(query(globalChat, orderBy desc, limit(200)))`
  tek seferlik effect; bağımlılık yalnızca `[retryNonce]`, **`isOpen` guard'ı yok**
  ve bileşen `Layout.tsx:667` ile her sayfada mount. Yorum satırı `:465-466` bile
  bunu "oturumda bir kez" diye tanımlar. Sonuçlar `seedOverviewMessages`'e yazılır;
  `overview` useMemo'su (`:301-308`) özet dokümanı olan odalarda özeti üstüne yazar —
  yani özetler doldukça tohum okuması boşa çıkar ama yine de her oturumda ödenir.
- **Etki:** Sohbete hiç dokunmayan her ziyaretçi için **200 doküman okuma + parse/sort**
  (`buildRoomOverview`, `:305`). Tüm ziyaretçi tabanında çarpıldığında (`503` benzeri
  kalıcı dinleyici kalıplarının tersine bu, her sayfa yüklemesinde tekrarlanır) en
  belirgin tekil ağ kalemlerinden biridir.
- **Öneri:** Tohumu yalnızca özetler ilk geldiğinde eksik oda tespit edilirse çalıştırın
  veya ilk panel açılışına erteleyin; `localStorage`'a gün damgası koyarak günde bir
  kezle sınırlayın. Görevde anılan "eskiden 200 mesaj dinlerdi, şimdi özetler" kazancı
  bu madde kapatılmadan tam gerçekleşmez (bkz. §3.5).

#### P-07 [Orta] `animeComments` dinleyicisinde limit yok

- **Kanıt:** `AnimeComments.tsx:39-43`: `where('animeId','==',id) + orderBy desc`,
  **limit yok**; `:45` `onSnapshot` tüm sonucu dinler, `:46-50` her snapshot'ta dizi
  yeniden kurulur, `:157-205` tüm yorumlar `AnimatePresence` + `motion.div` ile render
  edilir. Aynı sayfadaki `AnimeCommunityReviews` doğru yapar: `limit(30)` (`:52`).
  Forum tarafında da kanıtlı doğru desen var: canlı 25 + `startAfter` sayfalama
  (`AppStore.tsx:21,161-236`).
- **Etki:** Popüler animede kullanıcı başına N yorum dokümanı ilk okuma + her yeni
  yorumda snapshot maliyeti; render da N ile büyür (virtualization yok, motion giriş
  animasyonu her satırda).
- **Öneri:** `limit(50)` canlı pencere + "daha fazla" için `startAfter` `getDocs`
  (forum deseninin aynısı). Seviye Orta; yorum sayısı büyüdükçe Yüksek'e çıkar.

#### P-09 [Orta] RSVP sayısı için sınırsız koleksiyon dinleyicisi

- **Kanıt:** `GlobalChat.tsx:496-511`: `onSnapshot(collection(db,'chatEventRsvps'))`
  — sorgu/limit yok; kullanılan tek şey `snap.size` (`:502`) ve kendi UID'inin varlığı
  (`:503`). Gate durumu iyi (`eventVisible && isOpen`, `:497`), yanlış olan okuma biçimi.
- **Etki:** Etkinlik açıkken paneli açan her istemci, katılımcı sayısı kadar dokümanı
  canlı dinler; sayı 1.000'e çıkarsa oturum başına 1.000 okuma + her RSVP'de bildirim.
- **Öneri:** Aynı dosyada zaten kullanılan doğru desen: `getCountFromServer` ile sayı
  (`:198` pending sayacı gibi) + `getDoc(doc(.../currentUser.uid))` ile kendi durumu;
  sayı istenirse 60 sn'de bir yenileyen agregasyon. Kazanç, katılımcı sayısıyla doğrusal.

#### P-10 [Orta] Anket dinleyicisi her ziyaretçide, güne göre tek anket için 100'lük pencere

- **Kanıt:** `AppStore.tsx:158-159` provider kökünde `useDailyPoll()`; hook
  (`useDailyPoll.ts:14`) `polls` koleksiyonunu `orderBy('pollIndex') + limit(100)` ile
  canlı dinler, istemcide güne göre seçer (`:29-33`). Her snapshot'ta `setActivePoll(current)`
  yeni obje üretir → provider render'ı → tüm context tüketicileri (P-04 ile çarpılır).
- **Etki:** Ziyaretçi başına ≤100 doküman ilk okuma (bugün muhtemelen çok altında, yine de
  "günün anketi" için 1 doküman yeterli). Değişim sıklığı düşük olduğundan kalıcı pahalı
  değil; ama her oturumun sabit vergisi.
- **Öneri:** `where('pollIndex','==',daysSinceEpoch) + limit(1)` canlı sorgusu veya
  oturumda bir kez `getDocs` + localStorage/cache. Küçük kazanç, sıfır risk.

#### P-11 [Düşük] Aynı `config/app` dokümanına 3 ayrı canlı abonelik

- **Kanıt:** `useRemoteConfig()` şu üç her-zaman-mount bileşende ayrı çağrılır:
  `AnnouncementBanner.tsx:13`, `MaintenanceGate.tsx:14`, `GlobalChat.tsx:135`.
  Hook (`useRemoteConfig.ts:25-53`) paylaşılan önbelleksiz her örnekte kendi
  `onSnapshot`'ını kurar; 60 sn localStorage okuma önbelleği açılışı kurtarır ama
  abonelik sayısı 1 yerine 3'tür (Firestore SDK aynı sorguyu içten birleştirse bile
  3 ayrı `setState` gürültüsü sürer).
- **Öneri:** Modül düzeyi paylaşımlı abonelik + `useSyncExternalStore` veya tek
  context/provider. Seviye Düşük (1 doküman), ama örnek desen olarak değerli.

#### P-12 [Orta] Site ziyaret sayacı: footer'da 5 agregasyon; ülke dağılımında 2.000 doküman

- **Kanıt:** `Footer.tsx:42` her sayfada `<SiteVisitCounter variant="compact">`
  mount eder; `useSiteVisits` (`useSiteVisits.ts:97-105`) 5 dönem için ayrı ayrı
  `getCountFromServer` yapar (gün/hafta/ay/yıl/toplam). Korumalar güçlüdür:
  30 sn TTL modül önbelleği (`:81-94`), 5 dk yenileme (`:165`), focus/visibility
  yenilemesi TTL'e takılır (`:166-172`). Ancak "detailed" varyant (`OnlinePage.tsx:124`)
  `useVisitCountries` ile 90 günlük pencerede `limit(2000)` `getDocs` yapar
  (`useSiteVisits.ts:184-211`) ve yalnızca ilk 8 ülke çizilir (`SiteVisitCounter.tsx:98`). Bu
  okumada TTL önbellek **yoktur**; her OnlinePage ziyareti 2.000'e kadar doküman çeker.
- **Etki:** Footer: oturum başına 5 agregasyon sorgusu (sayıma doküman inmez — agregasyon
  ücreti sorgu başına sayılır; yine de salt footer sayacı için 5 ayrı sorgu).
  Detailed: oturum başına ≤2.000 doküman okuma (asıl maliyet).
- **Öneri:** Günlük sayaç dokümanı (tek okuma ile 5 dönem türetilebilir) ve ülke
  dağılımını günlük agregat dokümanlarından üretmek; en azından `useVisitCountries`'e
  TTL önbellek. Seviye Orta (daha çok /online sayfasına özgü).

#### P-13 [Orta] Watchlist dinleyicisi: sınırsız koleksiyon + tam snapshot işleme + tam localStorage yazımı

- **Kanıt:** `AppStore.tsx:376-385`: `onSnapshot(collection(users/{uid}/watchlist))`
  limitsiz; her snapshot'ta tüm liste yeniden map+sort (`:382`,
  O(n log n) tarih parse'ı ile). Ayrıca `watchlist` değiştiğinde `:553-555`
  **tam listenin `JSON.stringify` + localStorage yazımı** koşar — girişli kullanıcıda
  bu, Firestore zaten kalıcı iken yinelenen iştir (misafir için gerekli). Aynı kalıp
  profil (`:557-559`) ve named lists için de geçerli; named lists'te ise 700 ms debounce
  + değişmemiş içerik atlama doğru uygulanmış (`:612-640`).
- **Etki:** n=1.000'lik listede her küçük değişim: snapshot dokümanları (Firestore
  SDK diff'i hafifletir) + tam sort + tam stringify + tam context yayını (P-04).
  `setWatchlist` yeni dizi ürettiği için 53 tüketicinin tamamı yeniden render olur.
- **Öneri:** `snapshot.docChanges()` ile artımlı güncelleme (ekle/değiştir/sil),
  localStorage yazımını misafire + debounce'a bağlamak. Sınırsız koleksiyonun kendisi
  kullanıcının kendi listesi için kabul edilebilir; problem tam-veri işleme zinciridir.

### 3.2 Tek seferlik okumalar (`getDocs` / `getDoc`)

`getDocs` envanteri (13 çağrı noktası, testler hariç) büyük ölçüde limitli ve yerinde:
forum sayfalama 25'lik (`AppStore.tsx:217`), öneri profilleri 30 (`useTasteMatches.ts:60`),
liderlik tablosu ≤50 (`xpSync.ts:64-69`), liste keşfi 10 (`Lists.tsx:198`), anıt panosu 20
(`MemorialBoardModal.tsx:64`), oda kodu ile katılım `limit(1)` (`WatchParty.tsx:142`),
admin listeleri 50 (`AdminPage.tsx:123,129,143,149`).
Limitsiz/koşullu olanlar:

| Konum | Sorgu | Değerlendirme |
|---|---|---|
| `GlobalChat.tsx:471` | `globalChat` son 200, her oturum | P-06 |
| `useSiteVisits.ts:209` | `siteVisits` 90 gün, limit 2.000 | P-12 |
| `store/useReminderStore.ts:111` | `users/{uid}/reminders` tüm alt koleksiyon (Layout mount'da `initReminders`, `Layout.tsx:154`) | Kendi verisi, tipik olarak küçük; yine de limitsiz. Layout boot zincirine dahil (§5) |
| `pages/Profile.tsx:123` | Başkasının watchlist'inin tamamı `getDocs` | Profil görünümü başına tüm liste; istatistik için gerekliyse en azından sayfalama/not. Seviye Düşük-Orta |
| `pages/admin/AdminPage.tsx:205` | `polls` tüm koleksiyon | Admin'e özgü, nadir; Düşük |

`getDoc` 11 noktada ve tamamı tekil doküman bağlamında (rol, namedLists, oy durumu,
puan) — desen doğru. Mükerrer tekil okumalar (her biri ~1 okuma/oturum, birlikte not):
`GlobalChat.tsx:230` rol için `users/{uid}` okurken aynı rol `AppStore.tsx:325`
dinleyicisiyle `userProfile.role`'da zaten vardır; `AdminRoute.tsx:38` de aynı şekilde
yeniden okur; `XpBridge.tsx:77` (`fetchRemoteXp`) bir kez daha aynı dokümanı çeker.
Konsolidasyon fırsatı küçük ama nettir (bkz. Bölüm 7).

### 3.3 `getCountFromServer` kullanımı — doğru yerde, üç örnek

| Konum | Amaç | Koruma |
|---|---|---|
| `GlobalChat.tsx:198` | bekleyen oda isteği sayısı | Yalnız panel açıkken, 60 sn aralık (`:207`) |
| `hooks/usePresence.ts:144` | bugün aktif üye sayısı | 30 sn TTL + in-flight dedupe (`:129-159`), 60 sn yenileme |
| `hooks/useSiteVisits.ts:102` | 5 dönem ziyaret sayısı | 30 sn TTL + dedupe (`:81-119`) — P-12'ye rağmen desen doğru |

Sayım gerektiren hiçbir yerde doküman indirme yapılmaması güçlü yan olarak kaydedilmelidir.

### 3.4 N+1 taraması

Döngü/map içinde `await getDoc/getDocs` kalıbı **bulunmadı** (tarama: `for`, `forEach(async`,
`.map(async`, `Promise.all(` pencerelerinde await+Firestore). Bulunan sıralı ağ desenleri
doğası gereği sıralıdır: AniList sayfalama (`airingService.ts:224`, sayfa başına üst sınır 2),
müzik arama terimleri (`audioResolver.ts:28-31`, ilk eşleşmede durma varsayımı),
HTTP retry (`api/http.ts:77`). Tek iyileştirme adayı `StarRating.tsx:30,44`:
anime özeti ve kullanıcı puanı iki ayrı `getDoc` ile **sıralı** çekilir (`Promise.all`
olabilir); yalnızca AnimeDetail'de tek örnek mount edilir (`AnimeDetail.tsx:368`),
N+1 değildir. Seviye Düşük. İçe aktarma yazımı 450'lik batch'lerde (`AppStore.tsx:848-858`)
doğru ölçeklenmiştir.

### 3.5 `chatRoomSummaries` kazancının doğrulanması

Görev tanımındaki beklenti ("eskiden overview 200 mesaj dinlerdi, şimdi özetler")
kodda büyük ölçüde doğrulanır:

- Canlı mesaj dinleyicisi **yalnız panel/tam sayfa açıkken** çalışır
  (`GlobalChat.tsx:351-352` erken dönüş) ve oda sorgusu 50 (aramada 200) ile sınırlıdır (`:396-402`).
- Topluluk odaları listesi de yalnız açıkken dinlenir (`:164-166`, limit 100).
- Özet dinleyicisi her zaman açıktır ama mesaj değil **oda başına 1 doküman** okur;
  resmi oda sayısı 10'dur (`lib/rooms.ts:61-72`), üst sınır 100 ile kaplıdır (`:426-429`).
  Yeni mesajda tüm istemcilere iletilen birim, mesaj metninin kendisi yerine tek özet
  dokümanıdır — canlı trafik kabaca iki mertebe küçülmüştür (200 mesajlık canlı
  pencere → ≤15 özet dokümanı tipik ölçekte).
- Bekleyen istek sayısı listener yerine 60 sn'de bir agregasyonla alınır (`:193-212`).

Kalan delikler: (1) tohum taraması (P-06) kazancı her oturumda 200 okumayla geri alır;
(2) fallback yolu (`:382-393`) tüm odaların son 50 mesajını çekip istemcide oda filtreler
(`:364`) — hata anında bant genişliği boşa gider, ancak yalnızca hata durumunda ve yine
50 ile sınırlı; (3) özet dinleyicisi sekme gizliyken de sürer (tüm Firestore dinleyicilerinde
ortak durum; özel bulgu değil). Ayrıca her mesaj gönderimi özet dokümanını da yazar
(`:648`, `:707` civarı setDoc kalıbı) — mesaj başına 2 yazım (mesaj + özet) kabul edilebilir
bir takastır ve özetleme tasarımının bedelidir; bulgu olarak değil doğrulama notu olarak
kaydedilmiştir.

### 3.6 Heartbeat ve yazım disiplini

`usePresenceHeartbeat` görünürlük+çevrimiçi guard'lı, 60 sn aralıklı ve yarım-aralık
throttle'lı yazar (`usePresence.ts:37-50`, `lib/presence.ts:10`) — doğru desen; tek
not toplam yazımın kullanıcı × dakika ölçeğinde olmasıdır. XP yazımları da 1,5 sn
debounce + değişmemiş-atlama ile yapılır (`XpBridge.tsx:89-113`).

---

## 4. Render maliyeti

### 4.1 Context yayını: en geniş çarpan

#### P-04 [Yüksek] `AppStore` değeri her render'da yeni obje; 53 dosya tüm store'a abone; `memo()` sıfır

- **Kanıt:** `AppStore.tsx:1001-1008` — `<AppContext.Provider value={{ watchlist, ... }}>`
  inline obje; `useMemo` yok. `useAppStore()` (`:1014-1020`) tüm context'i döndürür;
  onu çağıran **53 dosya** sayıldı (bileşenler + sayfalar + 2 hook). Provider'ın kendisi
  `watchlist`, `forumPosts`, `userProfile`, `currentUser`, `activePoll` state'lerinden
  herhangi biri değişince render olur; her render'da değer kimliği değiştiğinden
  **tüm tüketiciler** yeniden render olur. `React.memo`/`memo(` kullanımı src genelinde
  **0**; `useMemo` 65 + `useCallback` 38 çağrı yalnızca 38/118 `.tsx` dosyasında.
  Zustand tarafında da tablo benzer: selector'suz tüm-store aboneliği
  (`const { addToast } = useToastStore()` kalıbı) ~110 çağrı noktasında; selector'lı
  kullanım yalnızca 61 çağrı / 15 dosyada (yeni kod — örn. `useAmbienceStore`,
  `useModalStore` — doğru desene geçmiş). Somut senaryo: ekranda 25 `FeedPost`
  varken URL'siz bir forum snapshot'ı (yeni gönderi) → provider + 25 kart + izleyen
  her `useAppStore`/`useToastStore` tüketicisi yeniden render.
- **Etki (tahmin):** Tek bir watchlist değişimi, MyList'te n kart × (kart renderı +
  satır içi `find`, P-05) işini tetikler. Ölçülen bileşen sayısı çarpanı 53 dosyadır;
  ms cinsinden çevrimi cihaza bağlıdır ama çarpan doğrusaldır.
- **Öneri (kademeli):** (1) Provider değerini `useMemo` ile sabitleme (fonksiyonları
  `useCallback` ref'leriyle ayırmak gerekir; en azından ilk adımda field'ları ayrı
  context'lere bölmek: `WatchlistContext`, `ForumContext`, `AuthContext`, `PollContext`);
  (2) `useAppStore()` yerine selector'lı hook (`useAppStore(s => s.watchlist)`);
  (3) `useToastStore` gibi stabil fonksiyonları `useToastStore(s => s.addToast)`
  kalıbına çekmek (dosya başına tek satır; toast anında toplu render biter);
  (4) `AnimeCard`/`FeedPost` gibi liste satırlarını `memo()` + stabil proplarla sarmak.
  Bu dördü tek başına P-02'den daha büyük render kazancı verir.

### 4.2 Büyük listeler ve virtualization yokluğu

Projede virtualization kitaplığı yok (`react-window`, `@tanstack/react-virtual`,
`virtuoso` referansı bulunmadı; `package.json`'da da yok). Liste boyutlarıyla birlikte:

| Liste | Boyut sınırı | Render | Risk |
|---|---|---|---|
| Forum feed (`CommunityPulse.tsx:222`) | 25 canlı + yüklenen eski sayfalar oturum boyu birikir | `FeedPost` tamamı, `memo` yok | Orta — "daha fazla" basıldıkça DOM büyür |
| MyList (`MyList.tsx:367`) | Kullanıcının tüm listesi | `AnimeCard` tamamı; her kart `watchlist.find` (`AnimeCard.tsx:23`) → **O(n²)** | **Orta-Yüksek (P-05)** |
| Anime yorumları | Limitsiz (P-07) | `motion.div` satır başına | Orta |
| Sohbet (`ChatMessageList` / timeline) | Dinleyici 50 ile sınırlı | Tümü DOM'da; `buildChatTimeline` her mesaj değişiminde yeniden (`GlobalChat.tsx:336-346`) | Düşük (sınırlı) |
| WatchParty mesajları | 60 (asc) | Tümü | Düşük (sınırlı) |
| Discover grid'leri | API sayfası 18-25 (`Discover.tsx:91` perPage 18) | Tümü | Düşük (sınırlı) |

#### P-05 [Orta-Yüksek] MyList: sınırsız render + kart başına O(n) `find` + context yayını

- **Kanıt:** `MyList.tsx:74-76` `filteredList` tüm watchlist'i filtreler (tembel dilimleme
  yoktur), `:367` tamamını map'ler. `AnimeCard.tsx:23` her kartta
  `watchlist.find(...)` çalıştırır (kendi watchlist genişliği n ise toplam O(n²));
  kart `memo`'suz ve tüm-context aboneliği yüzünden herhangi bir store değişiminde
  (ör. tek öğenin puan değişimi) tüm ızgara yeniden render olur.
- **Öneri:** (1) MyList'te `mal_id → item` Map'ini bir kez kurup karta boolean/prop geçmek;
  (2) `AnimeCard`'ı `memo()` ile sarmak ve karta yalnız gereken alanı prop vermek;
  (3) 60'lık parçalar halinde "daha fazla göster" veya virtualization. (1)+(2) tek başına
  en büyük kazancı verir; virtualization ikincil kalır.

### 4.3 framer-motion (motion) maliyeti

Envanter: `framer-motion` ithalatı 45 dosya, `<motion.` etiketi 78, `AnimatePresence`
36 dosyada / 100 geçiş. Gerçek `layout` animasyonu nadirdir: yalnızca mobil alt
menü göstergesi `layoutId="mobile-nav-indicator"` (`Layout.tsx:703,726`) — aynı anda tek
aktif öğede render olur, layout-thrash riski taşımaz. Bu açıdan profil sağlıklıdır:
animasyonların çoğu opacity/transform tabanlı giriş-çıkışlardır. Dikkat noktası iş
hacmidir: `ThemeSwitcher`/rozet gibi küçük tüketicilere karşın `AnimeComments`
sınırsız liste × satır animasyonu (P-07) ve Home sekmelerinde `motion.div`
geçişleri (`Home.tsx:315-437`, anahtar değişiminde tam panel giriş animasyonu) birleşik
DOM maliyetini artırır. Ayrıca motion chunk'ı (129,5 kB ham / 42,7 kB gzip) her açılışta
inmektedir — Layout grafı kullandığı için kaçınılmazdır; modalların lazy'lenmesi
(P-02) bu chunk'ı da geciktirebilir. Seviye **Düşük-Orta**; ayrı bulgu açılmıyor,
P-02/P-07 içinde izleniyor.

### 4.4 Küçük render notları

- `AppStore.tsx:199` forum dinleyicisi `[auth.currentUser]` bağımlılığına bağlı; kimlik
  değişirse 25'lik canlı pencere yeniden senkron olur (izleme notu).
- `SeasonalAmbience` varsayılan `calm`'da CPU ~0; `full`'da EMA kalite kademeleri,
  4 MP piksel + 110 parçacık tavanı, gizli sekme atlama, reduced-motion karşılığı var
  (`SeasonalAmbience.tsx:34,666,735-738,838-857,895-908`) — örnek bileşen; tek eleştiri
  statik taşınması (P-02). `watchlist` sort'undaki tarih-parse zinciri P-13'te.

---

## 5. Boot zinciri: ilk etkileşimde ne yükleniyor

Sıralama, kod zincirinden çıkarılmıştır (ağ + iş):

1. **HTML + font CSS:** `index.html:22-25` preconnect'ler hazır; fonts.googleapis.com CSS'i
   senkron istenir (P-04b). OG görseli `cdn.myanimelist.net` içindir (keşif dışı).
2. **6 JS chunk + CSS preload** (Bölüm 2.1 tablosu). Parse sırası tarayıcıya aittir;
   entry 1.156 kB ham ile en uzun parse kalemidir (tahmini onlarca ms; cihaz bağımlı).
3. **Locale kapısı:** `main.tsx:31` `i18nReady` çözülmeden render etmez; çözülme =
   algılanan dil + `en` locale chunk'larının inmesi (P-03). Bu, ilk boyamayı iki ayrı
   dosya indirmesine bağlar.
4. **Firebase init:** `firebase.ts:24` `initializeApp`; App Check yalnızca anahtar
   tanımlıysa (`:44-58`; bu build'de anahtar yok). `getFirestore/getAuth/getStorage` eager.
5. **AppProvider mount:** localStorage senkron parse'ları (`AppStore.tsx:118-142` —
   watchlist/profil/liste `JSON.parse`'ları ana iş parçacığında, büyük misafir listesinde
   ilk boyamayı uzatır); forum dinleyicisi kurulur (`:162-199`), `useDailyPoll` kurulur
   (`:159`), auth dinleyicisi (`:242-307`), `getRedirectResult` tek seferlik çağrısı
   (`:485-505`).
6. **Layout mount zinciri** (her sayfa): `usePresenceHeartbeat` anında ilk yazmayı yapar
   (girişliyse, `usePresence.ts:52`); `initReminders` reminders alt koleksiyonunu çeker
   (`useReminderStore.ts:111`, `Layout.tsx:154`); 3× `useRemoteConfig` aboneliği (P-11);
   `GlobalChat` mount → özet dinleyicisi (≤100) + 200'lük tohum taraması (P-06) + rol
   `getDoc`'u (girişliyse, `:230`); `Footer` → `SiteVisitCounter` 5 agregasyon (P-12);
   `XpBridge` → `fetchRemoteXp` tek `getDoc` (girişliyse, `XpBridge.tsx:77`);
   `SeasonalAmbience` calm modda sıfır RAF ile.
7. **Rota chunk + veri:** `/` için Home chunk + Jikan/AniList istekleri
   (30 dk TTL önbellek katmanları var — Bölüm 6). Kapak görselleri `loading=lazy`
   ile ertelenir; SW imaj önbelleği (300 giriş) ikinci ziyarette devreye girer.

### PWA / Service Worker durumu — var ve bilinçli

- **Kayıt:** `main.tsx:42-49` yalnızca production web'de (native WebView hariç),
  `window.load` sonrası `navigator.serviceWorker.register('/sw.js')`. İlk boyamayı
  bloklamaz (doğru desen).
- **SW stratejisi:** `public/sw.js` (3,7 kB) — precache yalnızca kabuk (HTML + manifest
  + 2 ikon, `sw.js:7`); navigasyon network-first + kabuk fallback (`:83-94`); statik
  varlıklar cache-first (`:96-108`, hash'li chunk'lar için uygun); çapraz-origin anime
  kapakları allowlist host'larda cache-first, 300 girişlik yaklaşık FIFO
  (`trimImageCache`, `:17-30`; her `put` sonrası `cache.keys()` taraması — Düşük not);
  `/api/*` ve Firebase çağrıları bilinçli önbelleksiz (`:80`).
- **Manifest:** `public/manifest.webmanifest` standalone + kısayollar + maskable ikon.
- **Eksik/Not [Düşük]:** `vercel.json`'da `/sw.js` ve `/index.html` için açık
  `Cache-Control` yok (varsayılana güveniliyor); `skipWaiting` + `clients.claim`
  agresif güncelleme deseninde (`sw.js:30-47`) eski SW'nin ömrü kısa — kabul edilebilir.
  JS chunk'ları precache edilmez; ilk ziyarette SW onları runtime cache-first ile
  yakalar, ikinci ziyarette ağdan kurtarır — P-03'teki çift locale indirmenin maliyeti
  bu yüzden oturum içi tekrarlarda azalır ama sayfa yenilemesinde SW dışı ilk
  yüklemede tam ödenir.

"Study/AppStore init" notu: kod tabanında ayrı bir Study store'u bulunmadı (yalnızca
metin/simülasyon içeriği). Boot yükü AppProvider + Layout zincirinden ibarettir.

---

## 6. Güçlü yanlar (kanıtlarıyla)

1. **Route splitting %100:** 23/23 rota `lazy()` (`App.tsx:17-39`); oyun chunk'ları ilk
   yüklemede değil. Sayfa içi örnekler: Profile grafik `lazy()`'leri (`Profile.tsx:13-17`),
   `LazyMount`/`useInViewOnce` (400 px margin; Discover 4 bölüm, Home TasteMatch, Profile analitik).
2. **Locale lazy-by-language:** 4 dil ayrı chunk, değişimde isteğe bağlı (`i18n.ts:13-18`);
   eleştirilen yalnızca boot çift indirmesi + yan paketler (P-03).
3. **Sentry/GA tembel ve kapılı:** Sentry ilk hatada + DSN varsa; GA4 rıza+env kapılı async script.
4. **`chatRoomSummaries` + forum deseni:** canlı 200 mesaj → oda başı 1 özet (≤100 cap);
   mesaj/oda dinleyicisi yalnız açıkken; forumda 25'lik canlı pencere + `startAfter` sayfalama.
5. **Agregasyon ve presence disiplini:** 3 sayım da `getCountFromServer`; heartbeat görünür
   sekmede 60 sn + throttle; aktif-sayım TTL+dedupe önbellekli (`usePresence.ts:129-159`).
6. **API önbellekleri:** Jikan 30 dk, AniList 15 dk TTL + dedupe, airing gün başına 30 dk;
   HTTP timeout+retry.
7. **N+1 yok; yazımlar debounce'lu:** Döngüde await-getDoc yok; içe aktarma 450'lik batch,
   XP ve named-list yazımları debounce + değişmemiş atlama ile.
8. **Kapı-gated dinleyiciler:** RoomQueuePanel yalnız açıkken; WatchParty dinleyicileri sayfa
   ömürlü ve cleanup'lı (`WatchParty.tsx:85-115`).
9. **Görsel/SW/HTTP:** 74/78 img lazy+async-decoding; SW imaj önbelleği (300 giriş);
   `/assets/*` 1 yıl immutable; `SeasonalAmbience` adaptif kalite + reduced-motion (§4.4).

---

## 7. Öncelik sıralı aksiyon planı

| Öncelik | Aksiyon | Bulgu | Kazanç (ölçülen/tahmin) | Efor |
|---|---|---|---|---|
| 1 | `clsx`'i charts'tan ayır (manualChunks fonksiyonu) | P-01 | −123 kB gzip ilk yükleme (ölçüldü) | Çok küçük |
| 2 | GlobalChat tohum taramasını özet-eksikliğine/ilkk açılışa bağla | P-06 | −200 okuma/oturum/ziyaretçi | Küçük |
| 3 | Provider değerini sabitleme + selector'lı hook + `memo()` (kartlar) | P-04/P-05 | Toplu render çarpanı biter (tahmin: bileşen sayısı ×) | Orta |
| 4 | Yan i18n paketlerini dil bazında dinamik import'a çevir | P-03 | Entry'den ~%75 yan paket (tahmin) | Küçük-Orta |
| 5 | Modalları + GlobalChat panelini lazy yükle | P-02 | Entry'den ~50-80 kB gzip (tahmin) | Orta |
| 6 | Yorumlara limit(50)+sayfalama; RSVP'ye agregasyon | P-07/P-09 | N ile doğrusal okuma tasarrufu | Küçük |
| 7 | Watchlist artımlı güncelleme (`docChanges`) + localStorage debounce | P-13 | Tam-sort/stringify kalemi biter | Orta |
| 8 | Anketi gün-bazlı tek dokümana indir; config aboneliğini paylaş | P-10/P-11 | ≤100 → 1 okuma; 3 → 1 abonelik | Küçük |
| 9 | `storage`/app-check'i geciktir; ülkelere TTL/agregat | P-04a/P-12 | Onlarca kB + ≤2.000 okuma | Küçük-Orta |
| 10 | `useVisitCountries`/footer 5-sorguyu tek sayaç dokümanına indir; LCP görselinde `fetchPriority` | P-12/§2.3 | 5 → 1 sorgu; LCP başlığı | Küçük |

Ölçüme önerilen sonraki adım: `rollup-plugin-visualizer` ile entry ağacını çıkarmak
ve P-02/P-04a tahminlerini ölçüme çevirmek; Firestore tarafında Console'daki
koleksiyon bazlı okuma/yazma sayaçlarını 7 günlük pencereyle P-06/P-07/P-12
tahminleriyle karşılaştırmak.

---

## Ek: Envanter sayıları (ölçüm özeti)

Build 3.405 modül; 73 JS chunk / 4,98 MB ham; src 329 dosya / 4,47 MB, 118 `.tsx`.
Grep (testler hariç): onSnapshot 20, getDocs 13, getDoc 11, getCountFromServer 3,
useAppStore() 53 dosya, useMemo 65, useCallback 38, memo() 0, selector'lı zustand
61/15 dosya, motion/AnimatePresence 43/36 dosya, img 78 (%95 lazy+async).
Limitsiz canlı dinleyici 3 (watchlist, RSVP, yorumlar); limitsiz tek okuma 5 kalem (§3.2).
