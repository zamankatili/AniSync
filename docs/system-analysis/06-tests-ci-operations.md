# Boyut 6 — Test + CI + Operasyon Denetimi (AniSync/KÖŞE)

> **Kapsam:** Test haritası/boşluklar, CI/CD kapıları, Vercel/Firebase dağıtımı, gözlemlenebilirlik, dokümantasyon ve repo sağlığı.
> **Yöntem:** Salt-okunur envanter (sayım + grep) + `npm.cmd run test -- --run` fiilî koşu. Kod değiştirilmedi, commit yok.
> **Tarih:** 6 Aralık 2026 · **HEAD:** `d60c091`

## Yönetici özeti

Kalite kapıları **iyi tasarlanmış ama asimetrik**: saf mantık ve Firestore kuralları için güçlü;
kritik durumu taşıyan bileşenler (`GlobalChat`, `AppStore`, `AdminPage`, Watch Party store'u) fiilen testsiz.
CI tip+test+tazelik+build zincirini koşuyor; ama ESLint kapısı dişsiz, yerel `verify` rules testlerini içermiyor,
rules dağıtımı tek bir elle konulmuş `FIREBASE_TOKEN` secret'ına bağlı. Gözlemlenebilirlik (Sentry/GA4/App Check/hız sınırı)
kodda doğru tasarlanmış fakat **tamamı env kapılı** ve çağrı noktaları seyrek: 139 console çağrısının neredeyse hiçbiri Sentry'ye gitmiyor, alarm yok.

**En önemli üç bulgu:**

1. 🔴 **Kritik yolların kendisi test edilmiyor.** 1100 satırlık `GlobalChat`, 942 satırlık god-context `AppStore` (auth+senkron), admin ban/rol/silme ve Watch Party istemci store'u için doğrudan test yok; testler çevresindeki saf yardımcılara ve kural tarafına yığılmış (Bölüm 1.3).
2. 🔴 **Hata sinyali operatöre ulaşmıyor.** Sentry yalnızca DSN varsa çalışıyor ve `captureError`'ın elle çağrı yeri tek bileşen; 139 `console.warn/error` yalnızca kullanıcının konsoluna gidiyor. Alarm/source-map/yapısal log yok (Bölüm 3).
3. 🟠 **Dağıtım iki gizli bağımlılığa emanet:** (a) Vercel'in üretim dalı repo'dan görünmüyor; `master`+`main` aynı commit'i taşıyor, ikisi de CI/rules-deploy tetikliyor. (b) Rules deploy'u, varlığı repo'dan denetlenemeyen `FIREBASE_TOKEN`'a bağlı; yoksa kurallar sessizce eski kalır (Bölüm 2).

| Ölçüm | Değer |
| --- | --- |
| Birim test dosyası (src) | 55 (53 `.ts` + 2 `.tsx`) + 1 rules dosyası (~35 senaryo) |
| Fiilî koşu | **588/588 yeşil, 55 dosya, 19,6 sn** |
| Üretim `.tsx` / kardeş test | 118 / 1 bileşen (`AuthModal`) + 1 hook testi |
| E2E / coverage | Yok / yapılandırılmamış |
| `console.warn/error` (src, test hariç) | **139** (99 warn + 40 error; `console.log` = 0) |
| `captureError` / `captureMessage` elle çağrı | 1 (+2 global dinleyici) / **0** |
| Workflow | 2 (`ci.yml`, `deploy-rules.yml`) |
| `docs/` .md + kök .md | 25 + 11 |
| Lisans dosyası | **Yok** |

---

## 1. Test haritası

### 1.1 Dağılım: mantık güçlü, bileşen zayıf

| Konum | Dosya | Karakter |
| --- | --- | --- |
| `src/lib/**` | **37** | saf fonksiyonlar (quota, XP, SEO, rate limit, chat metni, ambiyans…) |
| `src/data/**` | 10 | küratörlü veri bütünlüğü (tekillik, 4 dil, host kilitleri) |
| `src/store/**` | 2 | yalnızca Ambience + Sound store'ları |
| `src/components/**` | 1 | yalnızca `AuthModal.test.tsx` (5 smoke vaka) |
| `src/hooks/**` | 1 | `useSeasonalAmbience.test.tsx` (jsdom) |
| `src/context/**` | 1 | `forumPagination.test.ts` (kaynak-metin regresyonu) |
| `src/pages/**` | 1 | `homeTabs.test.ts` (ARIA sözleşmesi) |
| `src/games/**`, `src/i18n/**` | 2 | oyun mantığı + locale paritesi |

Bu, bilinçli bir "saf mantığı ayıkla, orada test et" stratejisi: `chatText` (19), `chatOverview` (13), `chatTimeline` (9), `chatDrafts` (6) sohbet karar mantığını iyi kilitliyor. Sorun, stratejinin **istemci durumu ve UI akışlarını hiç kapsamaması**: 118 `.tsx`'ten yalnızca biri kardeş teste sahip.

### 1.2 Yapı: vitest.config vs vite.config (✅ güçlü yan)

- `vitest.config.ts`, `vite.config.ts`'yi fonksiyon olarak çözüp `environment:'node'` + `exclude:['tests/rules/**']` ekliyor; varsayılan koşu emülatör gerektirmiyor.
- `vitest.rules.config.ts` ayrı: yalnızca `tests/rules/**`, timeout 30/60 sn. Rules testleri `firebase emulators:exec --only firestore` ile koşuyor (`package.json:19`).
- jsdom yalnızca 2 dosyada pragma ile (`// @vitest-environment jsdom`); `setupFiles` yok — minimal ve doğru seçim.
- Maliyet: vite eklentileri (react/tailwind) test dönüşümüne de taşınıyor; Vitest koşuda `isolate:false` ile ~12 sn kazanılabileceğini uyardı (ortam kurulumu sürenin %64'ü). Şimdilik kabul edilebilir, dosya sayısı artınca ilk bakılacak yer.

### 1.3 Kapsam boşlukları — kritik yollar

#### T1 🔴 GlobalChat bileşeni doğrudan testsiz

- **Kanıt:** `GlobalChat.tsx` (~1100 satır); testlerde "GlobalChat" referansı 0. Gönderim (batch mesaj+özet), dinleyici, silmede öncül hesabı yalnızca yardımcılar üzerinden dolaylı kapsanıyor (`chatOverview/Text/Timeline/Drafts`, toplam 47 vaka).
- **Etki:** `chatRoomSummaries` yazma yolu (mesaj+sayaç atomikliği, silme sonrası öncül) bileşen seviyesinde koşulmuyor; istemci mantık hatası testten sessiz geçer.
- **Öneri:** Firestore sahteleyerek 3–5 entegrasyon vakası (batch gönderim, silme sonrası özet, misafir kotası, oda değişiminde dinleyici temizliği). `AuthModal.test.tsx`'teki mock deseni hazır.

#### T2 🔴 AppStore auth akışları testsiz (god-context)

- **Kanıt:** `AppStore.tsx` (~942 satır) auth durumu, Google/e-posta/Apple girişi, redirect tamamlama, watchlist/profil senkronu ve forum dinleyicisini taşıyor. Doğrudan testi yok: `AuthModal.test.tsx` store'u **mock'lıyor**, `forumPagination.test.ts` dosyayı metin olarak okuyor. Çevre: `authErrors.test.ts` (4), `adminConfig.test.ts` (3); `authMethods.ts`'in testi yok.
- **Etki:** En hassas geçişler — redirect sonucu (`:497`), auth zaman aşımı fallback'i (`:248`), profil senkronu hatası (`:320`) — yalnızca tip kontrolüne emanet, sessizce bozulabilir.
- **Öneri:** Sahte Auth/Firestore ile 4 akış testi (giriş, redirect, çıkış, dinleyici hatasında cache fallback); en azından redirect + zaman aşımı dalları.

#### T3 🟠 Watch Party: kural tarafı testli, istemci store'u testsiz

- **Kanıt:** `useWatchPartyStore.ts` (~324 satır) için test referansı 0. Buna karşın rules tarafında `watchPartyRooms` için 9 emülatör senaryosu var (`d60c091`): alan kümesi, host/non-host senkronu, kilit, mesaj/reaksiyon, özel oda.
- **Etki:** Sunucu sözleşmesi kilitli ama istemcinin sözleşmeye uyumu (payload kurma, sync rollback/clamp — son düzeltmenin ta kendisi) doğrulanmıyor.
- **Öneri:** Store'un Firestore çağrılarını mock'layıp payload şekli + hata geri alma davranışını kilitlemek; rules testindeki 19 alanlık küme burada da kullanılmalı.

#### T4 🔴 AdminPage yıkıcı eylemleri testsiz

- **Kanıt:** `AdminPage.tsx` (~596 satır) için test referansı 0. Ban (`:267`), rol (`:289`), silme (`:330`), poll seed (`:227`) hepsi console ile yutuluyor. Komşu: `adminConfig.test.ts` (3, yalnızca kim admin sayılır). `AdminRoute.tsx` de testsiz.
- **Etki:** En yetkili yüzey en düşük test yoğunluğuna sahip. Yanlış uid'ye rol/ban, sessiz audit logu kaybı (`:90`) ancak bildirimle fark edilir. KVKK veri talebi işleme de bu sayfada.
- **Öneri:** (1) Yetkisiz kullanıcının AdminRoute'a erişememesi, (2) ban/rol alanlarının doğruluğu, (3) audit logu yazılamazsa eylemin akıbeti kararının testle kilitlenmesi.

#### T5 🟡 Ödeme-benzeri akış yok — bu bir bulgu

- **Kanıt:** stripe/checkout/payment/subscription araması yalnızca yanlış pozitif veriyor ("buy the first tea" çevirisi vb.). Ücretli akış kodda **bulunmuyor**.
- **Etki:** Bugün risk yok; ama ilk ödeme akışı, T1–T4 boşluklarını miras alacak (mock deseni yalnızca auth modalında var).
- **Öneri:** Ödeme gündeme gelirse önce sahte sağlayıcı + entitlement doğrulamasının saf katmanda testi.

#### T6 🟡 `server/api` handler'ları doğrudan testsiz

- **Kanıt:** 9 fonksiyonun (`ai-recommendations`, `anime-news`, `geo`, `moderate-room`, `og`, `refresh-news`, `translate`, `games/*`) `server/` altında testi yok. Dolaylı kapsama yardımcılarla: `rateLimit`, `verifyIdToken` (8), `rssIngest` (6).
- **Etki:** Handler sözleşmeleri (cron yetkilendirme, `geo` başlık okuma, `og` bot ayrımı) yalnızca "derleniyor+taze" kapısından geçiyor. Günde bir kez koşan cron hatası geç fark edilir.
- **Öneri:** (req,res) sahteleyerek ilk adaylar: `refresh-news` yetkilendirme ve `geo` alan eşlemesi.

#### T7 🟡 Coverage/e2e yokluğu görünürlüğü engelliyor

- **Kanıt:** `@vitest/coverage-*` bağımlılığı/script'i ve Playwright/Cypress yok; bu raporun sayıları elle envantere dayanıyor.
- **Öneri:** `@vitest/coverage-v8`'i kapı koymadan CI artifact'ı yapmak; e2e tek kritik gezintiye ertelenebilir.

### 1.4 Rules testleri (✅ güçlü yan, bir istisna)

`tests/rules/firestore.rules.test.ts` (605 satır, ~35 senaryo) 514 satırlık `firestore.rules`'ın ana koleksiyonlarını kapsıyor: `users` rol/ban, `globalChat` alan/uzunluk/uid, `polls` sayaç sınırı, `reports` hedef yolu, `socialFeed` ±1 kuralı, `animeRatings` aralığı, `chatRoomSummaries` sayaçları, `siteVisits` biçimi, `watchPartyRooms` sözleşmesi, `config` yetkisi. Her koleksiyonda kabul+red çifti var — gerçek gerileme kilidi.

**İstisna (🟡):** `:561`'deki senaryo güncel bir kural kaçağını **pinliyor**: özel oda tekil okumada reddedilirken liste sorgusu dokümanı döndürüyor. Test bunu belgeleyerek sabitlemiş (dürüst yaklaşım) ama kaçak pinli olduğu sürece CI yeşilken gizlilik korumasız. Kural düzeltilince senaryonun tersine döneceği bir TODO ile işaretlenmeli; şu an yalnızca yorum satırında yaşıyor.

---

## 2. CI/CD

### 2.1 `ci.yml` adımları

Tetiki: `push [master, main]` + `pull_request`.
`build-test`: checkout@v4 → setup-node@v4 (Node 20, npm cache) → `npm ci` → `npm run lint` (tsc) → ESLint `--max-warnings 10000` → `npm test` → `npm run verify:api` → `npm run build`. Paralel `rules-tests` işi: Java 21 + `npm run test:rules`.

#### C1 🟠 ESLint kapısı fiilen dişsiz

- **Kanıt:** `ci.yml:26` adım adı yorumu: "errors only fail the build". `eslint.config.js` bilinçli olarak a11y kurallarını, kullanılmayan değişkenleri ve hook uyarılarının çoğunu `warn` tutuyor. Yerel `verify` de sınırsız koşsa bile ESLint varsayılanı uyarı ile 0 çıkış veriyor — iki kapı da uyarıya kör.
- **Etki:** Son 30 commit'in ana teması olan a11y sözleşmeleri (44px hedef, aria) gerilese CI kırmızı üretmez.
- **Öneri:** Ratchet: mevcut uyarı sayısı ölçülüp `--max-warnings <sayı>` ile kilitlenmeli, taban zamanla düşürülmeli.

#### C2 🟡 `verify` zinciri rules testlerini içermiyor

- **Kanıt:** `package.json:16` — `verify = lint + lint:eslint + test + verify:api + build`; `test:rules` yok. README:91 de zinciri eksik anlatıyor.
- **Etki:** "Yerel verify yeşil" kuralların sağlam olduğu anlamına gelmez; fark yalnızca CI'da çıkar.
- **Öneri:** Rules'u içeren `verify:full` ve/veya README'ye tek satır dürüst not (Java 21 gerekir).

#### C3 ✅ Güçlü yan: `verify:api` tazelik kapısı

`scripts/build-api.mjs` `server/api/**.ts → api/**.js` derliyor (canlıda yaşanan `FUNCTION_INVOCATION_FAILED` dersinin kalıcı kapısı, `build-api.mjs:4–6`); `verify:api` yeniden derleyip `git diff --exit-code -- api` yapıyor. Üretilmiş 9 dosya git'te izleniyor, `dist/` izlenmiyor. Küçük not: `build` içinde `build:api` ikinci kez koşuyor (zararsız tekrar).

#### C4 🟡 Workflow hijyeni

- **Kanıt:** Action'lar kayan `@v4` etiketi (SHA pin'i yok); `permissions:`/`timeout-minutes:`/`concurrency:` yok. `rules-tests` işi iki workflow'da birebir kopya (ci.yml:37–56 ≈ deploy-rules.yml:13–32). `.github/dependabot.yml` yok.
- **Etki:** Etiket yeniden işaretlenirse sessiz yürütme; kopya işler Node/Java yükseltmesinde ayrışır; asılı işler dakika bütçesini yer.
- **Öneri:** En azından `permissions: contents: read` (deploy hariç), tekrar eden kurulumu composite action'a almak, Dependabot eklemek.

### 2.2 `deploy-rules.yml` — kapı var, anahtar tek

Akış: `firestore.rules`/`indexes`/`firebase.json` değişince (veya elle) → emülatör testleri → `firebase deploy --only firestore:rules,firestore:indexes` (proje sabit: `folkloric-centaur-q6tp2`).

#### C5 ✅ Güçlü yan: deploy kapısı doğru yerde

`deploy` işi `needs: rules-tests` (deploy-rules.yml:35); yol filtresi de doğru — kurala dokunmayan push deploy tetiklemiyor.

#### C6 🔴 FIREBASE_TOKEN tek hata noktası

- **Kanıt:** `deploy-rules.yml:48–51` token boşsa `::error:: ... exit 1`. Varlığı/geçerliliği repo'dan denetlenemez; yönerge (`firebase login:ci`) elle konulmuş uzun ömürlü kullanıcı token'ı olduğunu gösterir.
- **Etki:** Secret yok/expired/iptal ise her kural değişikliği kırmızı üretir **ve kurallar repodaki hâliyle canlıdan sessizce ayrışır** — hata bir "başarısız deploy" değil "deploy yokluğu" olduğu için fark edilmeyebilir. Token takılıyken bile tek kişinin oturumundan türetilmiş yetki süresiz secret'ta yaşar.
- **Öneri:** Önkoşulu README "Dağıtım" bölümüne yazmak; mümkünse kısa ömürlü kimlik (Workload Identity/hizmet hesabı rotasyonu); token yenileme sorumlusu+tarihi notu; deploy'a `environment:` onay katmanı.

#### C7 🟡 Çift dallı tetik + onay yokluğu

- **Kanıt:** `branches: [master, main]` dinliyor, canlıya onaysız basıyor. `storage.rules` yok, `firebase.json` yalnızca firestore tanımlıyor — deploy storage'ı kapsamıyor (kullanılıyorsa güvenlik boyutuyla birlikte ele alınmalı).
- **Öneri:** Bölüm 2.3'teki tek-dal kararıyla hizalamak; rules deploy'unu üretim dalına bağlamak.

### 2.3 Vercel + master:main çift push deseni

#### C8 🟠 Üretim dalı repo'dan görünmüyor; çift push kırılgan

- **Kanıt:** `master`, `origin/main`, `origin/master` üçü de aynı SHA (`d60c091`); `origin/HEAD → main`. Yerel çalışma dalı `master` (yerel `main` yok). İki workflow da iki dalı tetikliyor. `vercel.json`'da build/framework ayarı yok (yalnızca rewrites/cron/başlıklar) → üretim dalı tanımı Vercel panosunda. README:9–10 tek kaynağı söylüyor ama yayın dalını değil.
- **Etki:** Desen "her commit iki dala da itilir" disipliniyle yaşıyor. Bir push unutulur/başarısız olursa üretim dalı (muhtemelen `main`) sessizce geride kalır; CI ve Vercel iki kez koşar; "hangisi canlıda?" reflog'suz cevaplanamaz. `legacy-v2` arşiv dalı da hâlâ remote'ta push alabilir duruyor.
- **Öneri:** Tek üretim dalı seçip diğerini silmek ya da korumalı ayna otomasyonuna bağlamak; kararı README'ye tek cümleyle yazmak; tetikleyicileri tek dala indirmek.

### 2.4 Diğer dağıtım notları (🟡)

- **Engines yok:** CI Node 20 sabit ama `package.json`'da `engines` alanı yok; makinede Node 22+ ile yeşil geçen `verify` CI'da kırılabilir. `engines` + `.nvmrc` ucuz sigorta.
- **Cron kısıtı:** tek cron `/api/refresh-news` günde bir (`0 5 * * *`, Hobby plan sınırı — README:133 belgeli). Daha sık tazeleme plan yükseltmesi gerektirir.
- **Health endpoint yok:** `/api/health` benzeri uç yok; dış uptime izlemesi bu repo'dan kurulamaz (Bölüm 3.3).

---

## 3. Gözlemlenebilirlik

### 3.1 Sentry — tasarım doğru, kapsama seyrek

#### O1 🟠 139 console'a karşın 1 captureError

- **Kanıt:** `errorReporting.ts` env kapılı (`VITE_SENTRY_DSN`), SDK ilk hatada tembel yüklüyor, 10 hata tamponluyor, 5 sn tekilleştiriyor, `beforeSend` kullanıcı/çerez/gövde/query temizliyor, tracing kapalı. **Fakat** elle çağrı envanteri: `captureError` yalnızca `AnimeErrorBoundary.tsx:31` (+ dosya içindeki 2 global dinleyici); `captureMessage` **0** harici çağrı; `useErrorStore.logError` ürün kodunda 2 gerçek nokta (ErrorBoundary, AnimeDetail). Üretim kodundaki **139** `console.warn/error` (components 48, AppStore 23, pages 19, store 17…) hiçbir yere bağlanmıyor.
- **Etki:** Sentry açık olsa bile operatör yalnızca render çökmesi + yakalanmamış istisna görür. Projenin tekrar eden teması olan "Firestore dinleyici izin hatası" sınıfı görünmez kalır; `captureMessage`'ın var ama kullanılmaması yarım kalmış niyeti gösterir.
- **Öneri:** Console yasağı değil, merkezî `reportFailure(surface, err)` yardımcısı (içi hem Sentry hem konsol) ve kritik 4 yüzeye bağlanması: auth, Watch Party senkronu, profil senkronu, admin eylemleri.

#### O2 🟡 Env kapısı bilinmezliği: "prod'da açık mı?"

- **Kanıt:** DSN yoksa init ve tüm yakalama no-op (`errorReporting.ts:36`, `main.tsx:38`). `.env.example` DSN'i yorumlu veriyor; izlenmeyen yerel `.env` yalnızca `GEMINI_API_KEY`+`VITE_ADMIN_EMAILS` içeriyor. Aynı belirsizlik GA4/App Check/Upstash için de geçerli; CI'da Sentry adımı yok, release elle set ediliyor.
- **Etki:** Katmanların hepsi fail-closed tasarlandığı için eksiklik sessiz: uygulama sağlıklı görünürken izleme kapalı olabilir.
- **Öneri:** `/api/health` yanıtına PII'siz yapılandırma bayrakları (`sentry: configured|off` vb.); "Sentry probe" prosedürünü (`docs/observability.md` §2) runbook'a yazmak.

#### O3 ✅ Güçlü yan: PII temizliği + tembel yükleme

`scrubEvent` (errorReporting.ts:58–80) kullanıcıyı siliyor, gövde/çerez kaldırıyor, URL ve breadcrumb query'lerini kırpıyor; `ignoreErrors` ResizeObserver/fetch gürültüsünü eliyor; SDK yalnızca ilk hatada iniyor. GA4 de aynı disiplinde: rıza kapılı, olay allowlist'i, 40 karakter sınırı, kimlik segmentleri `:id` indirimi (`docs/observability.md` §1, kodla uyumlu doğrulandı).

### 3.2 Kullanıcı görünür hata kaydı (🟡)

`useErrorStore` son 50 hatayı bellekte tutuyor, `ErrorConsoleModal` kullanıcıya kopyalanabilir kayıt sunuyor — destek talebine kanıt için iyi fikir. Sınırı: kayıtlar cihazda kalıyor, kullanıcı göndermedikçe operatöre ulaşmıyor; modalın "simüle et" düğmeleri (RateLimit/MalformedData) gerçek hatayı temsil etmiyor; `logError` yoğunluğu düşük olduğu için modal çoğu zaman yalnızca ErrorBoundary çökmesini gösteriyor.

### 3.3 Alarm ve operasyon boşlukları (🟠)

`docs/observability.md` §5 bunu dürüstçe listeliyor; kod tarafında doğrulandı:

1. **Alarm yok:** Sentry hata oranı / GA4 trafik düşüşü eşiği tanımlı değil (repo'da karşılığı yok).
2. **Source map yok:** `@sentry/vite-plugin` yok, stack trace minified; `VITE_SENTRY_RELEASE` elle set edilmezse sürüm eşlemesi de yok.
3. **Yapısal sunucu logu yok:** `server/api` kaynağında `console.*` = 0; hız sınırı Redis hatasında bile `console.warn` ile yetiniyor. Vercel logları kısa ömürlü (belgede 1 saatlik pencere notu).
4. **App Check enforcement kapalı** (kod hazır, `firebase.ts:35–36`).
5. **Health endpoint yok;** tek zamanlanmış iş günlük cron.
6. **Hız sınırı örnek-başına:** Upstash yoksa bellek içi sayaç, soğuk başlangıçta sıfırlanır (belgede dürüstçe yazılı).

Öneri sırası: (a) Sentry alarmı+source map, (b) `/api/health`+dış uptime, (c) App Check enforcement (belgedeki §3 sırası doğru), (d) kritik yüzeylere `reportFailure` (O1).

---

## 4. Dokümantasyon sağlığı

### 4.1 Envanter

- `docs/` **25** .md: 15 kök belge (automation-blueprint, bes-rapor-elestirisi, home-analiz, iconic-scenes, kantan-analiz, kose-chat, observability, rapor-denetimi, seasonal-ambience, sistem-analiz, taste-loop-metrics, text-adventure-research, voice-sources, xp, z-raporu) + `weather-theme/` 10 spek dosyası (25–66 KB, toplam ~380 KB).
- Kökte **11** .md: README, TODO, NATIVE + 8 denetim/konsept (AUDIT_2026-11, SYSTEM_AUDIT, SYSTEM_REVIEW, PRODUCT_GAP, ANALYSIS_1IN8B, ADMIN_PANEL_ANALYSIS, ANIME_LIFE_SIM_CONCEPT, LIFE_SIM_WORLD_EVENTS).
- `docs/` için dizin belgesi yok (yalnızca weather-theme README'si var); hangi denetimin güncel olduğu çapraz atıflarla (TODO) taşınıyor.

### 4.2 Bayatlama örneklemesi

#### D1 🟡 README test sayısı üç kat geride

- **Kanıt:** `README.md:74` "Vitest (194 test, 22 dosya)". Gerçek: **588 test, 55 dosya** (+35 rules). Aynı tabloda "Backend (ops)" satırı `/api/geo` ve AI uçlarını eksik listeliyor (satır 72); `verify` açıklaması (satır 91) `verify:api` adımını atlıyor.
- **Öneri:** Sayıyı kaldırıp komutu işaret etmek ("55 dosya / `npm test`") ya da sayıyı sürüm notundan üretmek.

#### D2 🟡 weather-theme spekleri "beklemede" diyor, uygulama geldi

- **Kanıt:** `docs/weather-theme/README.md:3` "uygulama bilinçli olarak beklemede." Oysa sonrasında gelen `e554f82` (5908 satır) hava durumu faz 0–3'ü uyguladı (`src/lib/weather.ts`, `ambience/orchestrate.ts` mevcut). `seasonal-ambience.md` hâlâ "yayında" diyor — iki belge kuşağı farklı statü anlatıyor.
- **Öneri:** Spek README'sine "uygulama `e554f82` ile yapıldı; tarihsel referans" üstbilgisi, seasonal-ambience'a tek satır yönlendirme.

#### D3 🟡 Kök denetim yığını vs TODO tekilliği

- **Kanıt:** Kökteki 4 büyük denetim birbirini "bayat" ilan ediyor (örn. `AUDIT_2026-11.md` → `ANALYSIS_1IN8B.md`); `docs/rapor-denetimi.md` onlarca iddiayı çürütmüş (test sayısı 67→204). `TODO.md` "tek liste" diyor ama son güncelleme 29 Kasım; 6 Aralık işleri (ambience, watch-party) yansımamış.
- **Öneri:** Kökteki 8 belgeyi `docs/archive/`'a taşıyıp her birine "yerini X aldı" üstbilgisi koymak, `docs/README.md` dizini oluşturmak; TODO'yu ya canlı tutmak ya "tarihsel günlük" etiketlemek.

#### D4 ✅ Güçlü yan: dürüst backlog geleneği

`docs/observability.md` §5 (enforcement, source map, alarm, yapısal log eksikleri) bu denetimde kodla uyumlu doğrulandı. `kose-chat.md`, `xp.md`, `voice-sources.md` (29 Kasım doğrulama tarihli) gibi belgeler tarihli ve çoğunlukla kodla eşleşen örnekler verdi. Sorun belge kalitesi değil, **statü senkronu**: kod ilerlerken "durum" satırları geride kalıyor.

### 4.3 `.env.example` kapsama (grep `import.meta.env`)

Kodun okuduğu istemci anahtarları: `VITE_FIREBASE_*` (7), `VITE_FIRESTORE_DATABASE_ID`, `VITE_RECAPTCHA_SITE_KEY`, `VITE_APPCHECK_DEBUG_TOKEN`, `VITE_ADMIN_EMAILS`, `VITE_GA4_ID`, `VITE_SENTRY_DSN/RELEASE`, `VITE_AUTH_EMAIL_PASSWORD`, `VITE_AUTH_APPLE_ENABLED`, **`VITE_API_BASE_URL`**. Sunucu: `GEMINI_API_KEY`, `FIREBASE_PROJECT_ID`, `CRON_SECRET`, `UPSTASH_REDIS_REST_URL/TOKEN`, `RATE_LIMIT_DISABLED`.

#### E1 🟡 Listede olmayan: `VITE_API_BASE_URL`

`apiBase.ts:10` okuyor, README:145 native'de verilmesini istiyor; `.env.example`'da yok. Native geliştirici örnek dosyayla ilerlerse anahtarı hiç öğrenemez.

#### E2 🟡 Listede olup kodda okunmayan: Google istemci ID'leri

`.env.example:24–26` üç `VITE_GOOGLE_*_CLIENT_ID` listeliyor; `src` içinde hiçbiri okunmuyor (Capacitor eklentisi kendi yapılandırmasını kullanıyor olmalı). Operatör set etmenin Google girişini düzelteceğini sanabilir — yanlış umut, yanlış sorun giderme.

#### E3 🔵 Küçük eksikler

`DISABLE_HMR` (`vite.config.ts:36`) örnek dosyada yok (geliştirme-only, etkisi düşük). `APP_URL` yalnızca örnek dosyada, kod karşılığı taramada bulunamadı (E2 ile aynı muamele). Dosyadaki tek etkin kişisel değer `VITE_ADMIN_EMAILS` satırındaki gerçek e-posta — yer tutucuyla değiştirmek ucuzdur. Geri kalanı örnek niteliğinde: her anahtarda Türkçe açıklama + "tanımsızsa ne olur" bilgisi var; 17 istemci anahtarından 16'sı + 6 sunucu anahtarının tümü kapsanmış.

---

## 5. Repo sağlığı

### 5.1 Commit deseni: "3-agent pass" mega-commit'leri

- **Tarih yoğunlaşması:** Son 30 commit'in 25'i tek güne (2026-12-06) yığılmış; tarih, kodun yaşını güvenilir anlatmıyor.
- **Büyük patlamalar:** `e554f82` ambience 5908 ekleme, `a75b81e` games 2313 ekleme/28 dosya, `421d5e0`+`7908c37` weather spekleri ~5360 satır belge, `d0340dc` rules altyapısı 8794 satır (çoğu lockfile), `d60c091` watch-party 929 ekleme/14 dosya.
- **Mesajlar ayrıntılı** ama kapsam çoklu: tek commit feature+a11y+i18n+rules+test paketliyor. `31feefc`→`ad5587e` radio çifti riski gösteriyor: bir günkü redesign ertesi gün revert ediliyor. Küçük commit'ler de var (`8475713` tek dosya) — disiplin sorunu değil **granülerlik** sorunu.
- **Etiket yok:** `git tag` boş; geri alma/Sentry release SHA ezberine kalıyor. `package.json` adı hâlâ `react-example`, sürüm `0.0.0` (şablon kalıntısı).

#### R1 🟠 Geri alınabilirlik ve gözden geçirme

5908 satırlık commit gözden geçirilemez; regresyonda `git revert` feature+test+belgeyi birlikte atar. Öneri: mega işi mantıksal parçalara bölmek (feat/test/rules/docs ayrı commit — `d0340dc`'nin kendisi buna en iyi örnek ve en okunabilir olandır).

### 5.2 Bağımlılık durumu (31 üretim + 25 geliştirme, caret aralıklı)

#### R2 🟠 Hayalet bağımlılık: `framer-motion`

45 dosya `from 'framer-motion'` içe aktarıyor ama paket doğrudan bağımlılık değil; `npm ls`: `motion@12.40 → framer-motion@12.40`. `vite.config.ts:25` chunk'ta ikisini de sayıyor. `motion` üst sürümü `framer-motion`'ı bırakırsa derleme sessizce kırılır. Öneri: ya doğrudan bağımlılık yapmak ya da içe aktarımları `motion/react`'e taşımak.

#### R3 🟡 Çift kayıt + kullanılmayan adaylar

- `vite` hem `dependencies` hem `devDependencies`'de (`^6.2.3` iki kez).
- `autoprefixer`: yalnızca package.json'da; PostCSS yapılandırması yok, Tailwind v4 kendi başına çalışıyor.
- `@capacitor/haptics/share/preferences`: `src` içinde içe aktarım yok (yalnızca üretilmiş `capacitor.plugins.json`/belgelerde). Native için tutuluyor olabilir; çağrılmayan eklenti ölü ağırlıktır.
- `@firebase/eslint-plugin-security-rules`: `eslint.config.js`'te kullanılmıyor.
- `react-is`: doğrudan kullanımı yok; `0e8ff89` bunu bilinçli pin olarak açıklamış (recharts akranı) — gerekçe commit mesajında yaşıyor, package.json'a bir satır yorum taşınmalı.
- Doğru kararlar: `firebase-tools` dev'de; `@google/genai` üretim bağımlılığı ama yalnızca sunucu uçlarında kullanılıyor — istemci bundle'ına sızıntısı boyut denetiminde ayrıca bakılmalı.

#### R4 🔵 Lisans yokluğu

Kökte `LICENSE` yok, `package.json`'da `license` alanı yok; repo açık (`github.com/zamankatili/AniSync`). Lisanssız açık repo = varsayılan tüm hakları saklı; katkı/yeniden kullanım hukuken belirsiz. Kararı verip dosyayla işaretlemek (örn. MIT) ya da "lisans ayrıldı" notunu README'ye yazmak gerekir.

### 5.3 Otomasyon bakımı (🔵)

`dependabot.yml` yok (action+paket güncellemeleri elle); `CODEOWNERS` yok (tek geliştiricide etkisi düşük); branch koruması repo dosyalarından denetlenemez — Bölüm 2.3'teki disiplin varsayımı tam buraya dayanıyor.

---

## 6. Öncelik matrisi

| # | İş | Seviye | Efor |
| --- | --- | --- | --- |
| 1 | AppStore auth akış testi (T2) | 🔴 | Orta |
| 2 | GlobalChat gönderim/silme entegrasyon testi (T1) | 🔴 | Orta |
| 3 | AdminPage yetki+eylem testi (T4) | 🔴 | Küçük-orta |
| 4 | FIREBASE_TOKEN runbook + rotasyon notu (C6) | 🔴 | Küçük |
| 5 | Sentry kritik yüzeyler + alarm/source-map (O1, §3.3) | 🟠 | Küçük-orta |
| 6 | Tek üretim dalı kararı + yazımı (C8) | 🟠 | Küçük |
| 7 | ESLint uyarı ratchet'ı (C1) | 🟠 | Küçük |
| 8 | COMMIT granülerliği (R1) | 🟠 | Alışkanlık |
| 9 | `verify` rules notu (C2), `.env` E1/E2 düzeltmesi, README fix'leri (D1) | 🟡 | Çok küçük |
| 10 | `framer-motion` doğrudan bağımlılık (R2), kullanılmayan deps temizliği (R3) | 🟡 | Küçük |
| 11 | WatchParty store + server handler testleri (T3, T6) | 🟡 | Orta |
| 12 | Coverage ölçümü (T7), lisans (R4), engines (§2.4), dependabot (C4) | 🔵 | Küçük |

## 7. Sonuç

Bu repo, boyutuna göre ortalamanın üzerinde kalite kapısı tasarlamış: rules testleri emülatörde koşup canlıya kapı oluyor,
üretilmiş fonksiyon tazeliği CI'da kilitli, hata raporlama PII-gizleyerek ve tembel yüklenerek yazılmış, belgeler eksiklerini
dürüstçe listeleyen bir gelenek sürdürüyor. Asimetrinin kaynağı tek cümle: kapılar **mantık ve kural** katmanında güçlü;
**durum ve arayüz** katmanında (auth akışı, sohbet UI, admin eylemleri) yazılı test yerine tip kontrolüne ve canlıya güveniliyor.
İkinci cümle: izleme kurulu ama alarmsız — sinyal üreten kod var, onu toplayan operasyon yok.
İki yöndeki düzeltmelerin maliyeti de mütevazı: bir bileşen testi, bir `reportFailure` yardımcısı, tek dal kararı ve bir secret runbook'u.

---

### Ek — Yöntem notları

- Fiilî koşu: `npm.cmd run test -- --run` → 55 dosya, 588 test, tamamı geçti (~19,6 sn). Rules emülatör testleri bu oturumda koşulmadı; sayaçlar dosya içeriğinden, kapılar workflow yapılandırmasından denetlendi.
- Vercel/Firebase panolarındaki gerçek env/secret durumları, branch protection ayarları ve canlı Sentry/GA4 projeleri repo içinden doğrulanamaz; ilgili bulgular "repo'dan görünmüyor" olarak işaretlendi.
- `console.*` sayımı `src` altında test dosyaları hariç; `server/api` kaynağında 0, üretilmiş `api/*.js`'te 11 (çoğu kütüphane kaynaklı).
- Çalışma ağacı bu denetimde değiştirilmedi; yazılan tek dosya bu rapordur.

### Ek B — Envanter detayları

**Test dosyası başına vaka yoğunluğu (en yoğunlar):**

| Dosya | `it/test` sayısı |
| --- | --- |
| `src/lib/ambience/audio.test.ts` | 26 |
| `src/lib/ogMeta.test.ts` | 27 |
| `src/lib/weather.test.ts` | 21 |
| `src/lib/chatText.test.ts` | 19 |
| `src/games/gameDevB.test.ts` | 18 |
| `src/lib/gameDevAQuiz.test.ts` | 17 |
| `src/lib/characterOrder.test.ts` | 16 |
| `src/store/useAmbienceStore.test.ts` | 16 |
| `tests/rules/firestore.rules.test.ts` | ~35 senaryo (çoklu assert'li) |

Toplam kaynak `it(` sayısı 548; fiilî 588'in farkı
`orchestrate.test.ts`'teki `it.each(CASES)` genişlemesinden geliyor.
Yoğunluk tablosu T-bölümündeki tezi destekliyor: en yoğun dosyalar
saf mantık/veridir; bileşen tarafında tek dosya (`AuthModal`, 5 vaka)
ve tek hook testi (`useSeasonalAmbience`, 5 vaka) var.

**Kritik modül ↔ doğrudan test eşleşmesi:**

| Modül | Satır | Doğrudan test | Dolaylı kapsama |
| --- | --- | --- | --- |
| `components/GlobalChat.tsx` | ~1100 | Yok | chatText/Timeline/Overview/Drafts + rules |
| `context/AppStore.tsx` | ~942 | Yok | authErrors, adminConfig, kaynak-metin kilidi |
| `store/useWatchPartyStore.ts` | ~324 | Yok | rules emülatör senaryoları |
| `pages/admin/AdminPage.tsx` | ~596 | Yok | adminConfig (3 vaka) |
| `components/AuthModal.tsx` | ~442 | **Var** (5 smoke) | authErrors/authMethods kısmi |
| `server/api/*.ts` (9 uç) | — | Yok | rateLimit, verifyIdToken, rssIngest |

**Workflow iş karşılaştırması:**

| İş | ci.yml | deploy-rules.yml |
| --- | --- | --- |
| Node kurulumu | 20 + npm cache | 20 + npm cache (iki işte de) |
| Java (emülatör) | rules-tests işinde | rules-tests + deploy öncesi |
| Tetik | push [master,main] + PR | push [master,main] (yol filtreli) + elle |
| Kapı | tsc, eslint, test, verify:api, build | rules testi → deploy (`needs`) |
| Eksik ortak | permissions, timeout, concurrency ikisinde de yok | aynı |

**Doküman envanteri (docs/ kökü):** automation-blueprint,
bes-rapor-elestirisi, home-analiz, iconic-scenes, kantan-analiz,
kose-chat, observability, rapor-denetimi, seasonal-ambience,
sistem-analiz, taste-loop-metrics, text-adventure-research,
voice-sources, xp, z-raporu (15) + weather-theme altında 01–09 ve
README (10). Kökte: README, TODO, NATIVE ve 8 denetim/konsept belgesi.
