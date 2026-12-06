# AniSync / KÖŞE — Sistem Analizi, Boyut 1: Mimari + Kod Kalitesi

- **Tarih:** 6 Aralık 2026 · **HEAD:** `d60c091`
- **Kapsam:** `src/` (330 ts/tsx dosyası: 275 üretim + 55 test), `server.ts` / `server/api` ile kesişimleri
- **Yöntem:** Salt-okunur denetim. PowerShell + ripgrep (`rg`) ile satır/import/çağrı sayımları, import grafi (giriş: `src/main.tsx` + `server.ts` + testler), `npm.cmd run lint` (tsc), `npm.cmd run lint:eslint` (JSON biçiminde kural kırılımı), `npm.cmd test`, güncel `dist/assets` ölçümü (6 Ara 21:08 derlemesi). Kod değiştirilmedi, commit atılmadı.
- **Ölçülen taban:** Üretim kodu 275 dosya / 86.931 satır (ts/tsx). Test kodu 55 dosya / 7.517 satır, **588 testin tamamı yeşil** (bu denetimde koşuldu, 13,7 sn). `tsc --noEmit` temiz. ESLint: **0 hata, 453 uyarı**.

---

## Özet

1. **Kritik bulgu yok; yapı "çalışıyor ama tek dosyalarda şişiyor".** Uygulama 23 rotanın tamamını route-level `React.lazy` ile bölüyor (`src/App.tsx:17-39`), testler yeşil, tip denetimi temiz. Sorun hız değil, bakım yükünün birkaç dosyada yoğunlaşması.
2. **`AppStore.tsx` bir god-object: 1.020 satır, 32 alanlı tek context, memo'suz value.** Forum + watchlist + profil + named-list senkronu, auth (web/native/redirect) ve forum işlemlerinin tamamı tek provider'da (`src/context/AppStore.tsx:24-58`, `:1001-1008`). 53 çağrı satırı bu context'i tüketiyor; herhangi bir state değişimi tüm tüketicileri yeniden render riski taşıyor. `TODO.md:88`'deki "700 satıra iner" slice planı uygulanmamış — dosya o günden **büyümüş**.
3. **İkinci god-file: `src/lib/eventEngine.ts` — 2.608 satır, 21 export.** `generateLife` (:2050), memorial (:2432), achievements (:2512) ve 838 satırlık `createWorldUniqueEvent` (:982-1820) aynı dosyada; tamamı için yalnızca 259 satırlık test dosyası var (14 test). `TODO.md:87`'deki ayrıştırma maddesi hâlâ açık.
4. **Durum katmanı ikili: 1 god-context + 14 Zustand store.** Store'lar kendi içinde çoğunlukla iyi ayrılmış, fakat üç tutarsızlık var: (a) modal açıklığı hem `useModalStore` stack'inde hem facade store'ların kendi `isOpen` alanlarında tutuluyor (çift doğruluk kaynağı), (b) 14 store'dan yalnız biri zustand `persist` kullanıyor, öbürleri el yazısı `localStorage` zarfları yazıyor, (c) `useWatchPartyStore` Firestore aboneliklerini store içinde kuruyor — öbür store'lar ve hook'lar bu işi katmanlarda farklı yapıyor.
5. **Modal sistemi yarı-merkezi.** `useModalStore` (11 `ModalId`, stack + günlük kuyruk) var ve 20 modal dosyası da a11y için tek hook (`useDialogA11y`) kullanıyor — bu iyi. Ama aynı modal bazen iki ayrı mount yolundan açılabiliyor: ör. `DailyPollModal`, ana sayfada lokal `useState` ile (`src/pages/Home.tsx:641-644`) **ve** `Layout`'taki `DailyModalManager` üzerinden (`src/components/Layout.tsx:659`, `DailyModalManager.tsx:149`) render ediliyor. Global kilitler (Ctrl+K, engagement erteleme) bu yüzden stack + DOM probu ikilisiyle çalışmak zorunda (`src/hooks/useEngagementPopup.ts:75`).
6. **Fetch deseninde 4 ayrı timeout/abort implementasyonu var.** `lib/api/http.ts`'deki `fetchJson` (timeout+retry+rate-limit) yalnız 4 api istemcisinde kullanılıyor; `useAnimeData`, `newsService`, `airingService` kendi `AbortController`'larını yazmış; bileşenlerde sinyalsiz ham `fetch` çağrıları duruyor (`MemeZone.tsx:30`, `SocialFeedSection.tsx:109`).
7. **Hata yüzeyi üçe bölünmüş ve çoğu yerde sessiz.** 139 `console.*` çağrısı; `AppStore` listener'ları yalnız `console.warn` yapıyor (kullanıcı bayat veriyi fark etmeden görüyor); `useErrorStore.logError`'un üretimde yalnız 2 çağrı noktası var; Sentry'ye giden ikinci, ayrı kanal (`lib/errorReporting.ts`) çoğu catch'ten hiç çağrılmıyor. Üstüne `useAnimeData.ts:414`'te sabit İngilizce hata metni ("Failed to fetch anime by ID") i18n'i baypas ediyor.
8. **Ölü kod şaşırtıcı derecede az; ölü *export yüzeyi* çok.** Import grafi, üretimden erişilemeyen tek gerçek dosyayı buldu: `components/Badges/BadgeShowcase.tsx`. Kullanıcının notundaki `WeeklyChallengeWidget` gerçekten silinmiş (rg: 0 sonuç). Buna karşın 972 named export'un 249'u hiçbir import listesinde yok — çoğu dosya-içi kullanılan tip olduğu için zararsız, ama spot-doğrulanan ölü **değer** exportları da var (aşağıda liste). ESLint'teki 453 uyarının 218'i `no-unused-vars`.

---

## 1. Klasör yapısı ve katmanlama

### 1.1 Ölçüm (ts/tsx, testler dahil)

| Klasör | Dosya | Satır | Not |
|---|---:|---:|---|
| `components/` | 91 | 24.335 | En kalabalık katman |
| `lib/` | 111 | 20.959 | 94 dosya kökte düz + `api/` (9) + `ambience/` (8) |
| `data/` | 49 | 16.364 | Düz + `lore/` alt klasörü |
| `pages/` | 24 | 13.567 | `admin/` tek alt klasör |
| `i18n/` | 5 | 8.936 | 4 locale × 2.201 + test |
| `store/` | 16 | 2.842 | 14 store + 2 test |
| `hooks/` | 15 | 2.059 | 13 hook + 2 test |
| `games/` | 6 | 1.318 | 3 oyun + `gameDevB` + `useHighScore` |
| `context/` | 2 | 1.057 | Yalnız `AppStore.tsx` (1.020) + testi |
| `types/` | 1 | 184 | `types/unified.ts` |
| `src/` kökü | 9 ts/tsx | 2.571 | `App`, `main`, `firebase`, `i18n*` ×4, `types.ts` |

### 1.2 Katman sağlığı

- **`pages/` sunum katmanı olmaktan çıkmış.** Sayfalar feature-bileşimi yapmak yerine iş mantığını da taşıyor: `AnimeLifeSim.tsx` 1.929 satır, `MusicQuiz.tsx` 1.331 satır (arama/suggestion mantığı sayfanın içinde, :419-456), `AnimeGridMaker.tsx` 904 satır. Buna karşılık motorların bazıları düzgünce `lib/`'e çıkarılmış (`textAdventureEngine`, `eventEngine`, chat saf mantığı) ve testli.
- **`components/` hem sunum hem veri katmanı.** `GlobalChat.tsx` (1.166 satır) 5 ayrı `onSnapshot` aboneliği kuruyor (:167, :384, :403, :430, :499); `SocialFeedSection.tsx:109` ve `MemeZone.tsx:30` bileşenin içinden doğrudan harici API çağırıyor. Sunum bileşenleri (`AnimeCard`, modal gövdeleri) ile container'lar aynı klasörde ve aynı düzende.
- **`lib/` fiilen "her şey kovası".** 94 dosya kökte düz duruyor: API istemcileri, saf motorlar, SEO yardımcıları, ses sentezi, oyun mantığı aynı rafta. Alt klasör yalnız `api/` ve `ambience/`. Somut tutarsızlık: oyun geliştirme modülleri ikiye bölünmüş — `games/gameDevB.ts` ile `lib/gameDevAQuiz.ts` ve `lib/gameDevC.ts` farklı klasörlerde.
- **Tip tanımları iki evde.** `src/types.ts` (189 satır, legacy `Anime`/`ForumPost`…) ve `src/types/unified.ts` (184 satır, 16 içe-aktarım) ayrı; üstüne `src/lib/api/unified.ts` aynı "unified" adını API istemcisine vermiş (yalnız 2 içe-aktarım: `MediaDetail`, `GlobalSearchModal`). İsim çakışması küçük ama yeni başlayan için tuzaklı.
- **`context/` tek dosyalık klasör.** İçinde yalnız god-context ve onun sayfalama testi var; klasörün varlığı katmanlama değil, tek dosyanın adresi.
- **i18n dosyaları bölünmüş ama kökte yarım kalmış.** Locale'ler `i18n/locales/` + dinamik loader'a taşınmış (`src/i18n.ts:12-17`) — iyi. Fakat çeviri *pass* dosyalarının üçü (`i18nAdmin.ts` 333, `i18nAnimeLifeSim.ts` 691, `i18nProductPass.ts` 1.037) hâlâ `src/` kökünde ve statik import ediliyor (`src/i18n.ts:4-6`).
- **Path alias tanımlı ama kullanılmıyor.** `@/*` hem `tsconfig.json:19-23` hem `vite.config.ts:10-11`'de var; kodda `@/` ile import **0**, göreli import 1.119. Ölü config; derin göreli yollar (`../../../server/api`…) alışılmış hâle gelmiş.

### 1.3 En büyük dosyalar (üretim, test hariç) — ilk 15

| # | Satır | Dosya | Tür |
|---:|---:|---|---|
| 1 | 2.608 | `src/lib/eventEngine.ts` | Mantık (Life Sim motoru) |
| 2-5 | 2.201 ×4 | `src/i18n/locales/{tr,en,ja,fr}.ts` | i18n verisi (parite testle kilitli) |
| 6 | 1.929 | `src/pages/AnimeLifeSim.tsx` | Sayfa (UI + mantık) |
| 7 | 1.706 | `src/data/characterGuessData.ts` | Veri |
| 8 | 1.541 | `src/data/musicQuizData.ts` | Veri |
| 9 | 1.331 | `src/pages/MusicQuiz.tsx` | Sayfa |
| 10 | 1.329 | `src/lib/ambience/audio.ts` | Mantık (Web Audio sentezi) |
| 11 | 1.166 | `src/components/GlobalChat.tsx` | Bileşen (5 Firestore aboneliği) |
| 12 | 1.042 | `src/data/weeklyChallengeBank.ts` | Veri |
| 13 | 1.037 | `src/i18nProductPass.ts` | i18n verisi (kökte) |
| 14 | 1.020 | `src/context/AppStore.tsx` | God-context |
| 15 | 931 | `src/components/SeasonalAmbience.tsx` | Bileşen (canvas katmanı) |

Sıradakiler de şişkin: `AnimeGridMaker.tsx` 904, `Layout.tsx` 843, `AmbienceControl.tsx` 786, `AiringScheduleModal.tsx` 777, `lib/api/anilist.ts` 771, `MultiMediaHub.tsx` 751. Veri dosyalarının büyüklüğü içerik kaynaklı ve kabul edilebilir; sorun **mantık/UI dosyalarının** 1.000 satırı aşması.

---

## 2. Store envanteri

14 Zustand store (`src/store/`, 2.554 satır) + 1 React context (`AppStore`). Tüketici sayıları `rg -l` ile ölçüldü (store klasörü hariç).

| Store | Satır | Tüketen dosya | Sorumluluk | Not |
|---|---:|---:|---|---|
| `useToastStore` | 27 | 61 | Toast listesi, 3 sn oto-kapanma | 59/61 çağrı selector'sız; tip union'da `warning` yok |
| `useXpStore` | 161 | 12 | Scope'lu XP defteri (saf hesap `lib/xp.ts`) | Senkron ayrı: `lib/xpSync` + `XpBridge` bileşeni |
| `useSoundStore` | 97 | 9 | Global ses tercihi (varsayılan kapalı) | El yazısı localStorage; `resolveStoredSound` saf fonksiyon (testli) |
| `useModalStore` | 52 | 8 | Modal stack + `pendingDaily` kuyruğu | Yalnız koordinasyon; render bileşenlerde |
| `useQuizStore` | 354 | 7 | MusicQuiz günlük + arcade durumu | El yazısı localStorage; `QUIZ_SONGS` import'u kullanılmıyor (ESLint) |
| `useAmbienceStore` | 211 | 4 | Mevsim ambiyansı (mod/yarımküre/hava bayrakları) | v2 zarf — kendi envelope şeması |
| `useReminderStore` | 371 | 4 | Yayın hatırlatıcıları | Modal facade'i: kendi `open/close`'sundan stack'e de yazıyor (:95, :100) |
| `useWatchPartyStore` | 359 | 4 | Odalar/mesajlar/reaksiyonlar | **Firestore IO store içinde** (:90, :122, :137, :150) |
| `useWeeklyChallengeStore` | 294 | 4 | Haftalık meydan okuma cevapları/rozetleri | **Tek `persist` middleware kullanan store** (:68-69) |
| `useWeatherStore` | 216 | 3 | Seçili yer + son hava anlık görüntüsü | Kendi zarf şeması (`anisync_weather`) |
| `useThemeStore` | 173 | 3 | Saat-temelli tema | `getAutoThemeByHour` yalnız kendi dosyasında (export ölü) |
| `useRadioStore` | 120 | 2 | Radyo istasyonları + çalar durumu | İstasyon *verisi* store dosyasında (data+state karışımı) |
| `useErrorStore` | 67 | 4 | Hata günlüğü (50 kayıt) + çevrimdışı bayrağı | Import anında `window.addEventListener` (yan etki); modal facade'i (:62-63); `get` parametresi kullanılmıyor |
| `useHowItWorksStore` | 52 | 3 | "Nasıl çalışır" görüldü/açık | Kendi `isOpen` + stack'e yazma (:28, :37, :50) |

**Çakışma/güçlü yan dengesi:** Domainler arası sert çakışma yok; XP hesabı (`lib/xp.ts` saf), ambiyans/ses/hava üçlüsünün işbölümü belgeli ve tutarlı (`useAmbienceStore.ts` başlığı: ses bilerek bu depoda tutulmaz, tek söz `useSoundStore`). Zayıflık çakışmada değil, **desen tutarsızlığında**: persistence 9 store'da el yazısı, 1 store'da middleware; abonelik kuran 3 farklı yer (hook: `usePresence`/`useDailyPoll`; store: `useWatchPartyStore`; bileşen: `GlobalChat`); modal açıklığı 2 yerde.

---

## 3. Güçlü yanlar

1. **Tip güvenliği ve kapılar:** `strict: true` (`tsconfig.json:13`), bugün `tsc --noEmit` sıfır hatayla geçiyor; `@ts-ignore` / `@ts-nocheck` / `@ts-expect-error` kodda **0** adet. eslint-disable 23 adet ve çoğu tek satırlık `exhaustive-deps` — saklama değil işaretleme kültürü.
2. **Test kültürü gerçek:** 55 dosya / 588 test / 7.517 satır, hepsi yeşil. Saf modüllere kilit testler var: ambience `season/schedule/audio`, chat `chatText/chatTimeline/chatOverview/chatDrafts`, `xp`, `level`, `anilist` sorgu üretimi, `forumPagination`, `seoUrls`, `securityHeaders`. Forum'un limitsiz listener sorunu kapanmış ve regresyon testi ile kilitlenmiş (`AppStore.tsx:161-236` limit(25)+`startAfter`; `context/forumPagination.test.ts`).
3. **Route-level code splitting eksiksiz:** 23 sayfanın tamamı `React.lazy` (`App.tsx:17-39`), `Suspense` fallback skeleton'ı var. Güncel `dist` parçalı: `Home` 113 KB, `VoiceDuel` 122 KB gibi.
4. **Modal a11y tek hook'ta birleşmiş:** 20 modal dosyası + sayfa içinden açılan diyaloglar `useDialogA11y` (113 satır) kullanıyor — Escape, focus trap, geri odak tek yerden. `fixed inset-0` kabuk kopyası 40 satırda tekrarlansa da davranışsal tutarlılık iyi.
5. **Veri istemcilerinde olgun çekirdek:** `lib/api/http.ts` `fetchJson` timeout/retry/rate-limit'i merkezîleştiriyor ve 4 API istemcisi (anilist, jikan, steam, openlibrary) gerçekten kullanıyor. `lib/weather.ts` `FetchFn` enjeksiyonuyla test ediliyor — ağsız test kültürü.
6. **Listener disiplini:** `alive` bayraklı unsubscribe deseni `AppStore`'da tutarlı uygulanmış (:168, :313), auth timeout'ı (8 sn, :246-251) ve hesap-değişimi temizliği (:260-296) bilinçli tasarlanmış.
7. **Ölü dosya oranı düşük:** Tam import grafi çıkarılınca üretimden erişilemeyen yalnız 1 bileşen dosyası çıktı; silinmesi söylenen `WeeklyChallengeWidget` gerçekten yok (yerine sayfa+modal+store üçlüsü gelmiş).

---

## 4. Bulgular

### 4.1 Seviyeli özet tablo

| ID | Seviye | Bulgu | Kanıt (dosya:satır) | Etki | Öneri |
|---|---|---|---|---|---|
| Y1 | **Yüksek** | `AppStore` god-object: 1.020 satır, 32 alan, memo'suz inline value | `context/AppStore.tsx:24-58`, `:1001-1008`; `useMemo/useCallback` 0 | Her forum snapshot'ı tüm tüketicileri re-render edebilir; değişiklik riski tek dosyada birikir | TODO:88'deki slice'lara böl (`useWatchlistSync`/`useForumSync`/`useNamedLists`); en azından value'yu `useMemo`'la, domain context'lerini ayır |
| Y2 | **Yüksek** | `eventEngine.ts` 2.608 satır tek dosya; 838 satırlık tek fonksiyon | `lib/eventEngine.ts:982` (`createWorldUniqueEvent`), `:2050`, `:2432`, `:2512` | Test/edilebilirlik zayıf (259 satır test); paralel geliştirmde çakışma odağı | TODO:87'deki gibi `generateLife`/`memorial`/`achievements`/`worldUnique` modüllerine böl |
| Y3 | **Yüksek** | Modal açıklığında çift doğruluk kaynağı: facade store'lar kendi `isOpen`'ını tutup stack'e de yazıyor | `store/useHowItWorksStore.ts:28,37,50`; `store/useErrorStore.ts:62-63`; `store/useModalStore.ts:8` | Stack'ten kapatılınca facade bayrağı eski kalabilir; `DailyModalManager` ikisini de okumak zorunda (`:28,54-55`) | Facade `isOpen` alanlarını kaldır, tek kaynak `useModalStore.isOpen(id)` |
| Y4 | **Yüksek** | Aynı modal iki mount yolundan açılabiliyor (Home lokal state + DailyModalManager) | `pages/Home.tsx:52-55,641-656`; `components/Layout.tsx:659`; `components/DailyModalManager.tsx:149-155` | Çift render/yıkım, dedupe yorumu bileşenin içinde (:48); kilit mantığı kör noktalar barındırır | Home'daki lokal modal state'lerini kaldırıp yalnız manager/stack üzerinden aç |
| Y5 | **Yüksek** | i18n 2. aşama bölme yarım: 3 pass dosyası (2.061 satır) statik import, her dil chunk'ına gömülüyor | `src/i18n.ts:4-6`; `dist/assets`: ja 134 KB, fr 124 KB, tr 118 KB; `AnimeLifeSim` chunk 406 KB | İlk yükleme ve dil değişimi şişkin; TODO:82'deki hedef tutmadı | TODO:82 — pass dosyalarını locale loader'larına taşı (`loadLocale` içine dinamik import) |
| O1 | Orta | Fetch: 4 ayrı timeout/abort implementasyonu; bileşende sinyalsiz fetch | `lib/api/http.ts:68` (yalnız 4 istemci); `hooks/useAnimeData.ts:91`; `lib/newsService.ts:95,139`; `lib/airingService.ts:220,267,317`; `components/MemeZone.tsx:30`; `components/SocialFeedSection.tsx:109` | Timeout'suz istek asılı kalabilir; hata/retry davranışı kaynağa göre değişir | `fetchJson`'u `useAnimeData`/`newsService`/`airingService`'e genişlet; ham fetch'e lint kuralı |
| O2 | Orta | Hata yüzeyi üçlü: console / `useErrorStore` / Sentry; listener hataları kullanıcıya görünmez | `context/AppStore.tsx:193,232,352,371,384`; `logError` üretim çağrısı 2 yerde (`AnimeErrorBoundary.tsx:35`, `AnimeDetail.tsx:65`); `lib/errorReporting.ts:125,159` | Bayat forum/liste verisi sessiz; Sentry'de görünmesi gereken hataların çoğu hiç gitmiyor | Tek `captureError` yardımcısı; listener catch'lerinde toast+log; TODO:98 console filtresi |
| O3 | Orta | Persistence deseni tutarsız: 1 store `persist` middleware, 9'u el yazısı localStorage zarfı | `store/useWeeklyChallengeStore.ts:2,68-69`; el yazısı: `useSoundStore.ts` (8 ref), `useAmbienceStore.ts`, `useWeatherStore.ts` | Her store kendi zarf/version/parse hatasını yeniden yazıyor; ~80 benzersiz localStorage anahtarı denetimsiz büyüyor | Ortak `createPersistedStore` yardımcısı veya hepsini middleware'e taşı |
| O4 | Orta | Katman tutarsızlığı: Firestore aboneliği 3 farklı yerde (hook / store / bileşen) | Hook: `hooks/usePresence.ts:94`, `hooks/useDailyPoll.ts:15`; Store: `store/useWatchPartyStore.ts:90,122,137,150`; Bileşen: `components/GlobalChat.tsx:167` | Test edilebilirlik ve unsubscribe disiplini yere göre değişiyor | Kural koy: abonelik = hook; store = istemci durumu; bileşen = salt tüketim |
| O5 | Orta | `AnimeLifeSim.tsx` 1.929 satır sayfa; ekstraksiyon yok | `pages/AnimeLifeSim.tsx` bütünü; `useDialogA11y` kullanan sayfalar arasında | Sayfa değişikliği = regresyon riski havuzu; chunk 406 KB | Bölümleri (başlık/aksiyonlar/panel) alt bileşenlere çıkar; motor zaten `lib/eventEngine`'de |
| O6 | Orta | 218 `no-unused-vars` uyarısı birikti; `no-explicit-any` kapalı | ESLint JSON ölçümü (bu denetim); `eslint.config.js:59-60` | Ölü değişkenler gerçek hataları gizler; any bilinçli ertelenmiş ama ratchet yok | CI'da uyarı sayısına üst sınır (ratchet); any kuralını en azından yeni dosyalarda warn yap |
| O7 | Orta | Ölü export yüzeyi: 972 named export'un 249'u import edilmiyor (tip ağırlıklı) | rg taraması (yöntem §5); değer örnekleri Y-bulgu notunda | API yüzeyi şişkin; "kullanılmayan" ile "içsel" ayrımı bakımı zorlaştırıyor | `export` yerine dosya-içi tut; doğrulanmış ölü değer exportlarını sil (bkz. §5.2) |
| D1 | Düşük | Tek ölü üretim dosyası: `BadgeShowcase` bileşeni | `components/Badges/BadgeShowcase.tsx:38` yalnız tanım (+ `lib/otakuLevel.ts:2` yorumu) | Bakım borcu, bundle'a girmiyor ama kafa karıştırıyor | Sil veya `OtakuRankBadges` ile birleştir |
| D2 | Düşük | `@/` alias tanımlı, kullanım 0 (1.119 göreli import) | `tsconfig.json:19-23`; `vite.config.ts:10-11` | Ölü config; derin göreli yollar taşınabilirliği bozuyor | Ya kademeli geç ya alias'ı kaldırıp kararı belgeley |
| D3 | Düşük | Toast: 59/61 tüketici selector'sız (tüm store'a abone), dedupe yok, tipte `warning` yok | `rg useToastStore()` = 59, `useToastStore((` = 2; `store/useToastStore.ts:17-27` | Küçük store olduğu için pratik etki az; aynı mesaj üst üste yığılabilir | Selector'lı kullanım standardı; idempotent add (aynı metin+tip tekilleştirme) |
| D4 | Düşük | `lib/` düz kovası (94 dosya) + `gameDevA/C` orada, `gameDevB` `games/`'te | `rg --files src/lib`, `src/games/gameDevB.ts` | Keşfedilebilirlik düşük; yeni dosyanın yeri yoruma kalıyor | `lib/games/` alt klasörü veya hepsini `games/`'e topla; `lib` içinde alan alt klasörleri |
| D5 | Düşük | İki "unified": tipler (`types/unified.ts`) vs API istemcisi (`lib/api/unified.ts`) | İthalatlar: tipler 16 dosya, API 2 dosya | İsim çakışması import hatası riski | API istemcisini `lib/api/media.ts` gibi yeniden adlandır |
| D6 | Düşük | `useErrorStore` import anında global listener (yan etki), `get` kullanılmıyor | `store/useErrorStore.ts:26`; ESLint `no-unused-vars` | Store import'u = global abonelik; test izolasyonu zor | Kurulumu açık `initErrorStore()` fonksiyonuna taşı |
| D7 | Düşük | `useRadioStore` istasyon verisini store dosyasında tutuyor | `store/useRadioStore.ts:14-45` (RADIO_STATIONS) | Data/store karışımı; desen başka store'larda yok | İstasyonları `data/radioStations.ts`'e al |
| D8 | Düşük | Forum listener dep dizisi `[auth.currentUser]` — reaktif olmayan erişim | `context/AppStore.tsx:199` | Auth nesnesi kimliği değişmezse listener yenilenmez; `isLikedByMe` hesabı eski credential'a kalabilir | Dep'i `uid` state'ine bağla (dosyada zaten var, :155) |

### 4.2 Y1 ayrıntısı — AppStore god-object

Provider gövdesi (~900 satır) beş ayrı sorumluluk taşıyor:

- Forum senkronu + sayfalama: `AppStore.tsx:161-236`
- Auth durumu + çıkış temizliği: `:242-307`
- Profil/watchlist senkronu ve misafir→hesap taşıma: `:309-392`
- OAuth akışları (popup/redirect/native Capacitor): `:394-551`
- Named-list senkronu (700 ms debounce, id-birleştirme): `:561-676`
- WatchlistForum işlemleri: `:678-999`

Bunların üstüne XP ödülü + toast (`:110-116`), analitik dönüşümleri (`:436`, `:713`, `:721`) ve Firestore `recentActivities` yazımı (`:724-743`, `:786-801`) aynı dosyada. `activePoll: any` (:57) tek tipless alan — `useDailyPoll` dönüş tipini interface'e taşımak ucuz bir ilk adım.

İyi haber: slice'ların *sınırları* dosyada zaten belirgin (effect blokları ayrık, referanslar mevcut: `forumLiveIdsRef` :150, `previousUidRef` :152, `namedListsRef` :566). Karmaşık href'lar yok; bölme pahalı bir cerrahi değil.

### 4.3 Y3+Y4 ayrıntısı — modal sahipliği

`useModalStore` kendisi temiz tasarlanmış: stack tekilleştiriyor, `pendingDaily` kuyruğu günlük modalları sıraya sokuyor (yorum: `useModalStore.ts:3-7`). Sorun etrafındaki üç uygulama biçimi:

1. **Facade çift kaydı:** `useHowItWorksStore` ve `useErrorStore` kendi `isOpen` bayrağını tutup ayrıca stack'e yazıyor. `DailyModalManager` bu yüzden hem facade bayrağını hem stack uzunluğunu kontrol etmek zorunda (`:54-55`).
2. **Bileşen-içi self-registration:** `DailyPollModal.tsx:52-54`, `DailyChallengeModal.tsx:94-96`, `TasteProfileSurveyModal.tsx:138-140`, `GlobalChat.tsx:552-560`, `CreateWatchPartyModal.tsx:98-100` her biri mount'ta stack'e kendini yazıp unmount'ta siliyor — "render kararı bileşende kalır" (store yorumu) ile çelişiyor; stack fiilen bu effect'lerin yansıması.
3. **Sayfa lokal state'leri:** `Home.tsx:52-55`, `Profile.tsx:42-44`, `MyList.tsx:58-59`, `Lists.tsx:185`, `WatchParty.tsx:40` — bunlar stack'in görmediği modallar. Sonuç: `useEngagementPopup` ve `Layout` Ctrl+K guard'ı DOM probu (`hasBlockingModal`) ile yedeklemek zorunda kalıyor.

### 4.4 `any` / disable yoğunluğu

- `as any` 38, `: any` 66, `<any>`/`any[]`/`Record<string, any>` 14 → toplam ~118 explicit any (testler dahil). En yoğun dosyalar: `pages/admin/AdminPage.tsx` (9), `hooks/useAnimeData.ts` (8), `lib/geminiEndpoints.ts` (7).
- Kritik yolda: `useAnimeData.ts:245,365,388,413` catch'leri `err: any` — bunların ikisi ağ hatasını yutup fallback'e düşüyor; tip kaybı burada sessiz veri kaybına dönüşebilir.
- `@ts-ignore` ailesi: **0**. `eslint-disable` 23 satır; 19'u `exhaustive-deps` (çoğu gerekçesiz tek satır). ESLint kural kırılımı bugün: `no-unused-vars` 218, a11y click/key 53, `set-state-in-effect` 48, a11y static 40, a11y noninteractive 33, `exhaustive-deps` 19, `purity` 11, diğer hook kuralları ~30.

---

## 5. Ölü kod taraması

### 5.1 Dosya düzeyi (import grafi)

Girişler `src/main.tsx` + `server.ts` + 55 test dosyası alınarak göreli+named+dinamik importlar çözüldü. **Üretimden erişilemeyen dosya: 1** — `src/components/Badges/BadgeShowcase.tsx` (rg ile de doğrulandı: yalnız kendi tanımı :38 ve `lib/otakuLevel.ts:2`'deki yorumda geçiyor). `src/vite-env.d.ts` ambient olduğu için istisna. Server-only dosyalar (`lib/ogMeta`, `lib/ogRender`, `lib/rateLimit`, `lib/rssIngest`, `lib/apiAuth`, `lib/geminiEndpoints`, `lib/verifyIdToken`) `server.ts`/`server/api/*` tarafından import ediliyor — ölü değiller; bu, `src/lib`'in hem tarayıcı hem sunucu kodu barındırdığını gösteriyor (ayrıca bir katman notu).

`WeeklyChallengeWidget` notu **doğrulandı**: depoda yok. Karşılığı artık `pages/WeeklyChallengePage.tsx` + `components/DailyChallengeModal.tsx` + `store/useWeeklyChallengeStore.ts` üçlüsü; üçü de `useWeeklyChallengeStore`'u paylaşıyor (çakışma yok).

### 5.2 Export düzeyi

972 named export tarandı; 249'u hiçbir import listesinde yok, 109'u yalnız testlerden import ediliyor. 249'un büyük çoğunluğu dosya-içi kullanılan **tip** exportları — zararsız ama yüzey şişkinliği. **Değer** exportlarından rg ile tek tek doğrulanan ölüler (yalnız kendi dosyasında, yalnız tanımda):

- `parseUnifiedId` — `lib/api/unified.ts:105` (iç kullanım :124)
- `mapJikanMedia` — `lib/api/jikan.ts:69` (iç kullanım :133, :163)
- `preloadImages` — `lib/utils.ts:34` (yalnız tanım)
- `playSynthAnimeMelody` — `lib/synthAudioPlayer.ts:38` (dosya `MusicQuiz`'ten import ediliyor ama bu export ölü)
- `getDailyChallengeQuestions`, `getQuestionsForDay` — `data/weeklyChallengeBank.ts:1022` (yalnız tanım)
- `getLoreCategories` — `data/fanLore.ts:746` (yalnız tanım)
- `getWorldsByDangerLevel` — `data/animeWorlds.ts:349` (yalnız tanım)
- `computeUserKarma`, `roomEligibility`, `roomsDb` — `lib/rooms.ts:95` (yalnız tanım)
- `purgeAnonMessages` — `lib/anonQuota.ts:120` (yalnız tanım)

Bunlar "ölü kod"tan çok **gereksiz export** — silmek yerine export kaldırmak yeterli; davranış riski yok.

---

## 6. TODO.md yapısal iddialarının bugün doğrulaması

| TODO iddiası | Bugün | Kanıt |
|---|---|---|
| AppStore slice'ları, "700 satırına iner" (`TODO.md:88`) | ❌ **Uygulanmadı, tersi oldu** | Dosya 1.020 satır; `useWatchlistSync`/`useForumSync`/`useNamedLists` rg: 0 sonuç; memo hâlâ yok (`AppStore.tsx:1001-1008`) |
| `eventEngine.ts` ayrıştırma (`TODO.md:87`) | ❌ **Hâlâ tek dosya** | 2.608 satır; `generateLife:2050`, memorial `:2432`, achievements `:2512`, worldUnique `:982-1820` |
| i18n split 2. aşama — AnimeLifeSim loader'a (`TODO.md:82`) | ⚠️ **Kısmen** | Locale'ler bölündü (`src/i18n.ts:12-17`) ama pass hâlâ statik (`:4-6`); `dist` AnimeLifeSim chunk'ı 406 KB |
| "ESLint 464 uyarı" (`TODO.md:101`) | ✅ **Esasen doğru** | Bugün 453 uyarı / 0 hata; dağılım iddiadaki gibi (unused-vars 218 + a11y 133) |
| "charts 424 KB, recharts yerine hafif modül?" (`TODO.md:91`) | ✅ **Doğru** | `dist/assets/charts-*.js` = 425.712 byte; recharts 5 dosyada |
| "bun.lock yok, npm tek kaynak — kalıyor" (`TODO.md:97`) | ✅ **Doğru** | `bun.lock` yok, `package-lock.json` var |
| "AppStore god-context 45 alan + memo'suz" (15 Kas, `TODO.md:19`) | ⚠️ **Kısmen bayat** | Alan 32'ye inmiş ama satır 802→1.020; memo'suzluk hâlâ geçerli |
| Hook test altyapısı (Vitest RTL) (`TODO.md:87`) | ⚠️ **Kısmen** | `@testing-library/react` devDep'te (`package.json:64`); bileşen/hook testleri azınlıkta (55 test dosyasından bileşen testi yalnız `AuthModal.test.tsx` + bir hook testi) |
| "350 test" (21 Kas kaydı, `TODO.md:6`) | ❌ **Bayat** | Bugün 588 test / 55 dosya, tamamı yeşil (bu denetimde koşuldu) |
| Forum limitsiz listener kapatıldı (16 Kas, `TODO.md:13`) | ✅ **Doğru ve kilitli** | limit(25)+`startAfter` (`AppStore.tsx:161-236`) + `forumPagination.test.ts` |

---

## 7. Önerilen sıralama

1. **AppStore'u dilimle (Y1, en yüksek getiri).** Önce değersiz riski sıfır adımlar: (a) `activePoll: any` yerine `useDailyPoll` dönüş tipini interface'e al, (b) provider value'yu `useMemo`'la sar, (c) forum listener dep'ini `uid` state'ine bağla (D8). Sonra effect bloklarını sırayla `hooks/useForumSync.ts`, `hooks/useWatchlistSync.ts`, `hooks/useNamedListsSync.ts` olarak çıkar — sınırlar dosyada hazır (`forumLiveIdsRef`, `namedListsRef` vb.). Hedef: context yalnız auth+profil bıraksın, ~400 satırın altına insin.
2. **Modal sahipliğini tekleştir (Y3+Y4).** Facade'ların `isOpen` alanlarını silip herkesi `useModalStore.isOpen(id)`'ye geçir; bileşen-içi self-registration effect'lerini kaldır (stack'e yazmayı açan taraf yapsın); `Home`/`Profile`/`MyList` lokal modal state'lerini stack'e taşı. Bu, `useEngagementPopup`'taki DOM probunu ve `DailyModalManager`'daki çift kontrolü sadeleştirir.
3. **`eventEngine`'i böl (Y2).** `lib/eventEngine/` altına `generateLife.ts`, `memorial.ts`, `achievements.ts`, `worlds/*` (worldUnique 838 satır buraya) çıkar; ana dosya orkestratör + ortak tipler kalsın. Her modüle mevcut 14 testi paydaylaştır.
4. **i18n pass'lerini loader'a taşı (Y5, TODO:82).** `loadLocale` içinde üç pass dosyasını dinamik import et; `i18n.ts:4-6` statik importları sil. Başlangıç bundle'ı ve her dil chunk'ı küçülür; `AnimeLifeSim` chunk'ının 406 KB'si nefes alır.
5. **Fetch'i tekleştir (O1).** `fetchJson`'u bir `lib/api/http` halkası olmaktan çıkarıp `useAnimeData`/`newsService`/`airingService`'deki kopyalarıyla birleştir; bileşenlerdeki sinyalsiz fetch'leri (`MemeZone`, `SocialFeedSection`) AbortSignal'lı hâle getir. İdealde ham `fetch(`e eslint kısıtı.
6. **Hata kanalını tekleştir (O2).** `reportError(err, context)` yardımcısı: Sentry varsa yakalar, yoksa `useErrorStore`'a yazar. `AppStore` listener catch'lerindeki yalnız-`console.warn`'ları (7 nokta) toast/log ile değiştir; `useAnimeData.ts:414` sabit İngilizce metni i18n anahtarına taşı. TODO:98'deki prod console filtresi bu turda.
7. **Persistence standardı (O3).** Küçük bir `createLocalStore` yardımcısı (zarf v1 + bozuk kayıtta güvenli fallback + test); 9 el yazısı store'u ona taşı veya hepsini `persist` middleware'ine geçir. Back-compat için mevcut anahtar/zarf okumaları ilk sürümde korunmalı.
8. **`AnimeLifeSim` sayfasını böl (O5).** Motor zaten lib'de; sayfadaki panel/aksiyon bölümlerini alt bileşenlere çıkar, sayfayı <700 satıra indir. `MusicQuiz`'in arama mantığını da `lib`'e almak aynı turda ucuz.
9. **Ölü yüzeyi temizle + ratchet (O6, O7, D1).** Önce `BadgeShowcase`'i ve §5.2'deki doğrulanmış ölü değer exportlarını sil/export-kaldır; tip exportlarını içsel yapmayı kademeli yap. ESLint'e CI uyarı üst sınırı (ör. 453) koyup her PR'da aşağı çek.
10. **Küçük işler (D2-D8).** `@/` alias kararını netleştir; `gameDev*` dosyalarını tek klasörde topla; `lib/api/unified.ts` adını değiştir; `useErrorStore` listener kurulumunu `init` fonksiyonuna al; radyo istasyonlarını `data/`'ya taşı; toast'ta selector standardı + dedupe.

---

### Ek A: Sayfa envanteri (satır, testler dahil)

| Sayfa | Satır | Sayfa | Satır |
|---|---:|---|---:|
| `pages/AnimeLifeSim.tsx` | 1.929 | `pages/WatchParty.tsx` | 594 |
| `pages/MusicQuiz.tsx` | 1.331 | `pages/WeeklyChallengePage.tsx` | 596 |
| `pages/AnimeGridMaker.tsx` | 904 | `pages/TextAdventure.tsx` | 547 |
| `pages/AiringCalendar.tsx` | 698 | `pages/Discover.tsx` | 531 |
| `pages/Home.tsx` | 665 | `pages/Profile.tsx` | 502 |
| `pages/VoiceDuel.tsx` | 652 | `pages/IconicScenes.tsx` | 442 |
| `pages/AniSyncDle.tsx` | 632 | `pages/Lists.tsx` | 405 |
| `pages/admin/AdminPage.tsx` | 628 | `pages/MediaDetail.tsx` | 400 |
| `pages/MyList.tsx` | 571 | `pages/AnimeDetail.tsx` | 398 |
| `pages/Onboarding.tsx` | 337 | `pages/FanLore.tsx` | 289 |
| `pages/Arcade.tsx` | 175 | `pages/OnlinePage.tsx` | 150 |
| `pages/Legal.tsx` | 80 | `pages/homeTabs.test.ts` | 111 (test) |

Gözlem: 21 rotanın 6'sı 600 satırın üstünde; en büyük üç sayfa (AnimeLifeSim + MusicQuiz + AnimeGridMaker) toplam 4.164 satır ile sayfalar toplamının ~%31'i. Sayfaların hepsi `App.tsx:17-39`'da lazy — büyüklük ilk yüklemeyi değil bakım riskini etkiliyor.

### Ek B: En büyük bileşenler (üretim, test hariç)

| Satır | Bileşen | Satır | Bileşen |
|---:|---|---:|---|
| 1.166 | `components/GlobalChat.tsx` | 495 | `components/GlobalSearchModal.tsx` |
| 931 | `components/SeasonalAmbience.tsx` | 482 | `components/MonthlyActivityChart.tsx` |
| 843 | `components/Layout.tsx` | 481 | `components/CommunityPulse.tsx` |
| 786 | `components/AmbienceControl.tsx` | 475 | `components/AuthModal.tsx` |
| 777 | `components/AiringScheduleModal.tsx` | 473 | `components/WatchParty/VideoPlayerDeck.tsx` |
| 751 | `components/MultiMediaHub.tsx` | 467 | `components/WatchParty/CreateWatchPartyModal.tsx` |
| 733 | `components/RecentActivityFeed.tsx` | 466 | `components/DailyPollModal.tsx` |
| 563 | `components/SocialFeedSection.tsx` | 449 | `components/ImportExportModal.tsx` |
| 550 | `components/TasteProfileSurveyModal.tsx` | 428 | `components/OtakuRankBadges.tsx` |

`Layout.tsx` (843) tek başına header + mobil nav + dil menüsü + auth/search/global-chat/toast mount'larını kapsıyor (`:657-670`, `:840`) — Y1'deki context ile birlikte uygulamanın ikinci "her şeyi bilen" dosyası.

### Ek C: Desen sayımları (rg ölçümleri)

| Desen | Ölçüm | Değer |
|---|---|---:|
| `useAppStore()` çağrı satırı | `rg -n "useAppStore\(\)" src` | 53 |
| `addToast(` çağrı satırı (prod) | `rg -n "addToast\(" src` (store tanımı hariç) | 284 |
| Toast tipi dağılımı | success / error / info / warning | 112 / 89 / 75 / 0 |
| `useToastStore()` selector'sız | 59 tüketim satırı | selector'lı: 2 |
| `onSnapshot(` aboneliği | üretim kodu | 20 |
| `fetch(` ham çağrı (test hariç) | 17 dosyada; bileşenlerde 5, sayfalarda 1, hook'larda 2 | ~21 çağrı |
| `api/http` `fetchJson` içe-aktarımı | 4 dosya (anilist, jikan, steam, openlibrary) |
| `apiUrl(` içe-aktarımı | 9 dosya |
| `catch` bloğu (test hariç) | 342 |
| `console.log/warn/error/info/debug` | 139 (AppStore 23, GlobalChat 11, WatchPartyStore 10) |
| `fixed inset-0` kabuk satırı | 40 satır / 27 dosya |
| `useDialogA11y` içe-aktarımı | 24 dosya (hook + testi dahil) |
| `dangerouslySetInnerHTML` | 1 gerçek kullanım (`pages/Discover.tsx:155`, i18n metni) + 2 yorumda "yok" beyanı |
| `as any` / `: any` / `<any>` ailesi | 38 / 66 / 14 (~118) |
| `@ts-ignore` ailesi | **0** |
| `eslint-disable` | 23 |
| `TODO/FIXME/XXX/HACK` (src, test hariç) | 1 yanlış-pozitif (GA4 yorumu) → gerçekte **0** |
| Göreli import / `@/` import | 1.119 / **0** |
| Benzersiz localStorage anahtarı (yaklaşık) | ~80 çağrı noktası kümesi |

### Ek E: `lib/` ve `games/` dağılımı (D4 kanıtı)

- `src/lib/` kökü: 94 dosya düz. Alt klasörler yalnız `lib/api/` (anilist, jikan, steam, openlibrary, unified, http, cache, animeBridge — 9 dosya) ve `lib/ambience/` (season, schedule, audio, orchestrate + testleri — 8 dosya).
- Oyun mantığı iki klasöre dağılmış: `games/` altında `SnakeGame.tsx`, `MemoryGame.tsx`, `BreakoutGame.tsx`, `gameDevB.ts`, `useHighScore.ts` (6 dosya, 1.318 satır); buna karşılık `lib/gameDevAQuiz.ts` ve `lib/gameDevC.ts` lib kökünde. Aynı ailenin üç üyesinden ikisi lib'de, biri games'te — yeni oyun mantığı eklenirken yer seçimi belirsiz.
- `data/lore/` (10 dosya: index + types + 8 evren) `data/` içindeki tek alt klasör ve barrel'ı (`data/lore/index.ts`) `WORLD_LORE`/`getWorldLore` ile `AnimeLifeSim.tsx:8` ve `lib/eventEngine.ts:16` tarafından kullanılıyor — bu alt klasör deseni çalışıyor; aynı desenin `lib/` köküne uygulanmaması tutarsızlığın özü.
- Bileşen alt klasörleri: `components/chat/` (8 dosya: ChatCafeSidebar, ChatMessageList, ChatMessageBody…), `components/WatchParty/` (4), `components/Badges/` (1 — ölü dosya D1 burada).

### Ek D: Bu denetimde koşulan kapılar

- `npm.cmd run lint` → `tsc --noEmit` **exit 0**
- `npm.cmd run lint:eslint` → **453 warning, 0 error** (218 unused-vars; 126 a11y; 109 hook kuralları)
- `npm.cmd test` → **55 dosya, 588 test, tamamı geçti**
- `dist/assets` (6 Ara 21:08): `index` 1.156 KB + 468 KB, `charts` 426 KB, `AnimeLifeSim` 406 KB, `ja/fr/tr` locale chunk'ları 118-135 KB
