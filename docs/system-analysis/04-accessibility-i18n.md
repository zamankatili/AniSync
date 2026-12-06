# BOYUT 4 — Erişilebilirlik + i18n Denetim Raporu

- **Kapsam:** `src/` (120 `.tsx` + 209 `.ts`, toplam 329 dosya / 94.192 satır) +
`index.html`, `eslint.config.js`, `server.ts` (yalnızca UI metni üreten kısımlar).
- **Yöntem:** SALT-OKUNUR örneklemeli denetim. Kod değiştirilmedi, commit yapılmadı.
Kanıtlar grep sayımları + dosya:satır alıntılarıdır; her sayı tarama desenini tarif eder, desenin kör noktaları ayrıca not edilmiştir. Ek doğrulama: `locales.test.ts` + `AuthModal.test.tsx` koşuldu (11 test geçti), `Layout/FeedPost/CommunityPulse` için ESLint koşuldu (44 uyarı / 0 hata).
- **Kapsanmayanlar:** Gerçek ekran okuyucu / tarayıcı oturumu testi yapılmadı;
Lighthouse/axe koşulmadı. Kontrast oranları WCAG bağıl parlaklık formülüyle hesaplandı (yarı saydam katmanlar gerçekte oranı daha da düşürür).
- **Seviye skalası:** Kritik = temel akış kullanılamaz · Yüksek = kullanıcı grubunu
kilitleyen/yanlış bilgi veren belirgin engel · Orta = kısmi engel / tutarsızlık · Düşük = küçük kusur / bakım riski.

---

## Yönetici Özeti

Sistemin erişilebilirlik iskeleti ortalamanın belirgin üstünde: merkezî bir dialog sözleşmesi (`useDialogA11y`), global `:focus-visible` kuralı, 44px dokunma standardı, `prefers-reduced-motion` CSS bloğu, tam alt-metni kapsama, güçlü canlı-bölge kullanımı ve tam pariteli 4 dilli locale envanteri yerinde. Sorunlar iskelette değil, sözleşmenin
**kapsama boşluklarında**: dialog yüzeylerinin %24'ü sözleşme dışında, tıklanabilir
`div` kalıbı içerik kartlarında yaygın, form label ilişkilerinin yarısı programatik olarak kurulmamış, JS animasyonları `prefers-reduced-motion`'a kapalı.

i18n tarafında parite kapısı (`locales.test.ts`) gerçekten çalışıyor ve yeşil; fakat kapının kör noktaları var: şablonla üretilen anahtarlar (83 çağrı), ASCII Türkçe yedekleri ve `defaultValue` nesnesi biçimi kapı dışı. En somut kullanıcı hatası: iki ayrı `formatRelativeTime` implementasyonundan Türkçe-sabit olanı 6 bileşende hâlâ kullanılıyor → EN/JA/FR kullanıcıları akış zamanlarını Türkçe kısaltmalarla görür.

---

## Bölüm A — Erişilebilirlik

### A1. Dialog sözleşmesi kapsama oranı — %76 yüzey / %84 modal

**Seviye: Yüksek** · **Güçlü yan + boşluk birlikte**

Kanıt:

- Sözleşme: `src/hooks/useDialogA11y.ts:3-16` — Esc (yalnızca stack üstü), Tab tuzağı,
açılışta ilk odak, kapanışta odağı geri verme, ref-count'lu body scroll-kilidi. Uygulama satırları 50-112; stack disiplini 55, ilk odak 68-71, Esc/Tab 73-101, scroll kilidi 23-36, odak geri verme 110.
- `role="dialog"` grep: 36 satır / 31 dosya; bunun 2'si sorgu satırı
(`DailyModalManager.tsx:56,126` — `querySelector('[role="dialog"]')`), 34 gerçek JSX yüzeyi / 30 dosyada. `useDialogA11y(` çağrısı: 26 çağrı / 22 bileşen dosyası (içinde `AnimeLifeSim.tsx` 5 çağrı 237-251).
- **Kapsama: 26/34 yüzey %76; `aria-modal="true"` altkümesinde 26/31 %84.**
Sözleşmesiz 8 yüzey:
- `Layout.tsx:766` mobil "Daha fazla" alt sayfası — `aria-modal="true"` olmasına
rağmen ne Esc, ne odak tuzağı, ne ilk odak, ne odak-iadesi var (yalnızca elle scroll kilidi, `Layout.tsx:220-231`). **Birincil mobil navigasyon.**
- `RoomQueuePanel.tsx:116` — modal-true; backdrop tık dışında kapatma/fokus yok
(panel `stopPropagation` 120-123).
- `AdminPage.tsx:599` silme onay dialogu — yıkıcı işlem; Esc/tuzak/ilk-odak yok.
- `DailyPickModal.tsx:67` — ilk odakta kapatma butonu + Esc var (35-43) ama tuzak,
odak-iadesi ve scroll kilidi yok; Tab arkadaki sayfaya taşar.
- `ChatCafe.tsx:262` çekmece ve `GlobalChat.tsx:1105` oda seçici — sözleşme yerine
elle yazılmış, tuzağa yakın eşdeğerler (`ChatCafe.tsx:62-95`, `GlobalChat.tsx:779-830`).
- `AmbienceControl.tsx:776` popover (`role="dialog"`, modal değil) — Esc + dış tık
var (636-646), odak yönetimi yok; modal-olmayan popover için kabul edilebilir alt sınır.
- `EngagementPopup.tsx:56` — `aria-modal="false"`, Esc var (24); sorun sayılmaz.
- Sözleşme dışı 3 ek "sahte modal" (`role="dialog"` bile yok):
`WeeklyChallengePage.tsx:566` sıfırlama onayı, `CommunityPulse.tsx:261` gönderi oluşturma modalı, `OtakuRankBadges.tsx:348` rozet detay modalı. Üçünde de odak modala taşınmıyor, Esc çalışmıyor, arka plan klavyeyle gezilebilir durumda.
- Elle Esc grep'i toplam 21 satır / 12 dosya; bunun bir kısmı dialog dışı meşru
kullanımlar (combobox `GuessInput.tsx:72,100`, arama `Layout.tsx:264`, `ChatSearchBar.tsx:36`, tema menüsü `ThemeSwitcher.tsx:28-32`). Tema menüsü elle Esc'i doğru yapıyor; kusur elle Esc'in kendisi değil, tuzaksız kalması.

Kullanıcı etkisi: Klavye/ekran okuyucu kullanıcısı mobil "Daha fazla" menüsünde, sıra panelinde ve onay dialoglarında odağı sayfada kaybeder; Esc ile çıkamaz, odak arkadaki öğelere kaçar, kapanışta eski odağa dönemez.

Öneri: 8 + 3 yüzeyi `useDialogA11y`'ye bağla (ChatCafe/GlobalChat elle implementasyonlarını silip sözleşmeye geçmek kod yinelenmesini kaldırır). Hook'a `inert` uygulama eklenmeli — şu an `inert` kullanımı kodda 0; SR sanal imleci tuzak dışını okuyabiliyor. Dialog etiket zorunluluğunu lint/test ile sabitle (hook etiketi denetlemiyor, `useDialogA11y.ts` içinde `aria-label` kontrolü yok).

### A2. Tıklanabilir `div` kalıbı — klavyeden erişilemez içerik kartları

**Seviye: Yüksek**

Kanıt (elle doğrulanmış en kötü 10; hepsi `onClick` + `cursor-pointer`, klavye yolu yok):

| # | Konum | Öğe |
|---|-------|-----|
| 1 | `Layout.tsx:535` | Masaüstü sahte-arama kutusu → global arama açar |
| 2 | `Layout.tsx:409` | Mobil arama sonuç satırı → anime detayı |
| 3 | `Layout.tsx:519` | Mobil avatar (36px) → profil |
| 4 | `Layout.tsx:609` | Masaüstü avatar → profil |
| 5 | `FeedPost.tsx:211` | Ekli anime kartı → detay |
| 6 | `FeedPost.tsx:226` | Ekli liste kartı → listeler |
| 7 | `CommunityPulse.tsx:327,372` | Anime seçim satırları (seçim durumu yalnızca renk) |
| 8 | `CreateListModal.tsx:230`, `CreateNamedListModal.tsx:282` | Çok-seçim satırları (basıldı durumu SR'a kapalı) |
| 9 | `GlobalSearchModal.tsx:355` | Sonuç satırı |
| 10 | `OtakuRankBadges.tsx:283` | Rozet hücresi → detay modalı |

Devamı: `AiringCalendar.tsx:435,637`, `Lists.tsx:69,147`, `SocialFeedSection.tsx:311,501`, `SimilarAnimeFinder.tsx:143`, `AIRecommendationsSection.tsx:253` (kapak görseli), `ManageAnimeListsModal.tsx:114`, `RecommendedForYouCarousel.tsx:226,258` (başlık), `AnimeRadioPlayer`/`Live` kartları. Basit same-tag regex taraması 52 `div/span/li` `onClick` buldu; ok-fonksiyonlarındaki `>` nedeniyle bu sayı eksik tahmin eder. Bağımsız kanıt: ESLint koşusunda `Layout.tsx:409,472,519,535,571,609` ve `FeedPost.tsx:211,226` satırlarında `jsx-a11y/no-static-element-interactions` + `click-events-have-key-events` uyarıları üretildi — ama kural seti `eslint.config.js:51-57`'de bilinçli olarak `warn` seviyesinde, CI kırmıyor.

Doğru örneklerin de var olduğunu not edin: `BadgeShowcase.tsx:228-239` (`tabIndex=0 role=button aria-label` + Enter/Space), `WatchParty.tsx:473-484` oda kartları ve `TodayAiringWidget.tsx:111-121` aynı desenin klavyeli hâli. İronik ikilik: `OtakuRankBadges.tsx:283` aynı rozet ızgarasını klavyesiz kopyalıyor (A1'deki sözleşmesiz rozet modalıyla birlikte çift implementasyon drift'i).

Kullanıcı etkisi: Bu öğeler klavye odağı alamaz; SR kullanıcısı içerik kartını bağlantı olarak tanıyamaz, çok-seçim durumunu duyamaz. Seçim satırlarında `aria-pressed/selected` da yok; bilgi yalnızca arka-plan rengiyle kodlanmış.

Öneri: Kart/satır → gerçek `<Link>/<button>` (tercih) ya da `tabIndex+role+Enter/Space` desenine toplu geçiş; seçim satırlarına `aria-pressed`. İki kritördeki a11y kurallarını kademeli `error`'a al (önce `click-events-have-key-events`).

### A3. Form label ilişkileri — 51 label'ın 24'ü yetim, ~50 input etiketsiz

**Seviye: Yüksek**

Kanıt:

- `<label>` toplam 51 (16 dosya): açık ilişki (`htmlFor`) 12, örtük sarma
(input'u kapsayan) 15, **yetim (ne htmlFor ne sarma) 24**.
- `<input|select|textarea>` toplam 87 (same-tag regex; çok satırlı özniteliklerde
eksik sayım olabilir): `aria-label` 10, `aria-labelledby` 1, `id` 12. İlişki sezgisiyle (aria etiketi yok + htmlFor hedefi yok + label içinde değil)
  **~50 input** ilişkisiz; 2'si `type=file` (gizli dosya seçiciler — ayrıca
etiketli düğme deseni ister), kalanı gerçek metin/sayı/aralık/select alanları.
- En görünür yetimler: `AuthModal.tsx:324,347` e-posta/parola etiketleri →
inputlar `AuthModal.tsx:331,364` (görselde bitişik, programda ilişkisiz); `CommunityPulse.tsx:315,360,389,408,429,444` (6 alan); `CreateListModal.tsx:158,170`; `CreateNamedListModal.tsx:171,187`; `EditProfileModal.tsx:143,155,166`; `SocialFeedSection.tsx:266,351,388`.
- Placeholder'a yaslanan aramalar: `Layout.tsx:382` (placeholder = `search_placeholder`),
`SocialFeedSection.tsx:290,354,391`, `Home.tsx:326`, `FeedPost.tsx:310`. `GlobalSearchModal.tsx:261` ana arama inputunda placeholder'ın kendisi bile yok.
- `sr-only` kullanımı kod tabanında yalnızca 8 yer — gizli-tr-dışı etiket deseni
neredeyse hiç benimsenmemiş. Doğru örnekler: `TextAdventure.tsx:287` (`sr-only` label + htmlFor), `RoomRequestModal.tsx:139,154`, `MusicQuiz.tsx:752`, `Onboarding.tsx:182,196`, `CreateWatchPartyModal.tsx:290-428` (5 açık ilişki), `ChatComposer.tsx:138-142` (placeholder metnini `aria-label` olarak da verme, üst sarmalayıcıda `focus-within` kenarlığı 122).

Kullanıcı etkisi: Ekran okuyucu bu alanları "düzenle, boş" olarak duyurur; kullanıcı e-postayı mı parolayı mı skor alanını mı düzenlediğini bilemez. Placeholder kaybolduğunda (yazarken) gören kullanıcı için de ipucu yok.

Öneri: Yetim 24 label'a `id`+`htmlFor` (veya inputu sarmalama); aramalara `aria-label` (ChatComposer desenini genelle). Rule: placeholder asla tek etiket olmasın.

### A4. Icon-only butonlarda `aria-label` — 51 butonda %80, kalan 10'u `title`-only

**Seviye: Orta**

Kanıt: İçeriği yalnızca ikondan ibaret `<button>`lar (t()/düz metin/sr-only hariç) 51 adet: 41'inde `aria-label`, **10'unda yalnızca `title`** (tooltip SR etiketi sayılmaz), etiket hiç yoksa 0. `title`-only listesi:

- `AnimeRadioPlayer.tsx:181,189,203,263` — önceki/oynat/sonraki; üstelik
`p-2/p-2.5` (A6).
- `RecommendedForYouCarousel.tsx:184,191` — carousel okları.
- `AdminPage.tsx:474,534,566` — `p-2` yenileme ikonları (3×).
- `AnimeCard.tsx:99` — durum ikonlu ekle/+1 butonu; içerik duruma göre
`+1` / ✓ / + değişir, erişilebilir adı yok.

Ayrıca sezgisel desene girmeyen iki etiket açığı: `Layout.tsx:499` mobil zil butonu (`p-1.5`, yalnızca `title`, rozet sayısı erişilebilir adda yok) ve masaüstü karşılığı `Layout.tsx:593` (48px ama ada yalnızca `title`). Olumlu taraf: kapatma (X) butonlarının neredeyse tamamı `aria-label={t('close*')}` ile etiketli; `aria-pressed` 69 kullanım / 33 dosya (örn. `AnimeLifeSim.tsx` 8 adet), `aria-expanded` 18/13 — toggle/semantik durumu genel olarak iyi taşınıyor. Buna karşılık `aria-describedby` yalnızca 5 kullanım / 2 dosya (`CreateWatchPartyModal.tsx:306,349,381,434` + `WatchPartyChat.tsx:285`) — hata/yardım metni bağlantısı zayıf.

Kullanıcı etkisi: Radyo kontrolleri ve carousel yönü SR'da "buton" olarak duyulur, işlev anlaşılmaz; zil rozeti (hatırlatıcı sayısı) gizli kalır.

Öneri: 10 `title` → `aria-label` çevirisi birebir; zil butonuna `aria-label={... (count)}` deseni. `title` yalnızca görsel ipucu olarak kalsın.

### A5. Odak görünürlüğü — global kural güçlü, `outline-none` gerilimi çözülmemiş

**Seviye: Orta (risk) / Güçlü yan**

Kanıt: `src/index.css:252-256` — `:focus-visible { outline: 3px solid var(--theme-accent); outline-offset: 2px }`, katmansız (unlayered) tanımlı; Tailwind mission katmanındaki utility'leri cascade'de yenmesi beklenir. `focus-visible:` Tailwind varyantı yalnızca 21 kullanım / 7 dosya, `focus:` 110/35 dosya — kenarlık-renk değişimleri yerel telafi olarak yaygın. `outline-none` 104 kullanım / 51 dosya; aynı class kümesinde `focus*` içermeyen 38 küme sayıldı, bunların çoğu `tabIndex={-1}` dialog panelleri (programatik odak; görsel outline şart değil çünkü odak hemen ilk kontrole taşınıyor) ama aralarında gerçek kayıplar var: `ChatComposer.tsx:146` textarea (telafisi sarmalayıcı `focus-within:border-rose-500`, 122), `RoomRequestModal.tsx:197` sayı inputu, `AiringScheduleModal.tsx:565` select.

Kullanıcı etkisi: Çoğu yerde odak halkası mevcut; panelsiz inputlarda halkanın Tailwind `outline-none` ile bastırılıp bastırılmadığı tarayıcı/katman sırasına bağlı — görsel klavye kullanıcısı odağını kaybedebilir.

Öneri: Input/select/textarea'larda çıplak `outline-none` yasağı; panel `outline-none`'larını yorumla gerekçelendir. `:focus-visible` kuralını `outline: ... !important` yerine katman sırasını belgeleyerek sabitle ve regresyonu görsel testle doğrula (bu denetimde tarayıcı doğrulaması yok).

### A6. Dokunma hedefleri — 44px standardı yerleşmiş, kalıntılar padding'li butonlarda

**Seviye: Orta**

Kanıt (güçlü yan): `min-h-[44px]` 268 kullanım / 64 dosya; `min-h-11/min-w-11` 48/9 (chat alt sistemi sistematik), `h-11/w-11` 59/15, `touch-target` sınıfı tanımlı (`index.css:48-55`) ama yalnızca 7 kullanım / 3 dosyada. Toplam `<button>` 597/91 dosya. Açık `h-8/w-8` benzeri <44px sınıfı yalnızca 1 kullanım (`AnimeRadioPlayer.tsx:263` ikincil oynat) — sorun sınıf düzeyinde değil, **padding'+'metin/ikon** düzeyinde:

- `Layout.tsx:494` arama düğmesi p-1.5 (≈36px), `Layout.tsx:499` zil p-1.5/sm:p-2,
`Layout.tsx:510` giriş butonu `px-2 py-1.5` text-[10px] (≈30px yükseklik), `Layout.tsx:519` avatar `w-9 h-9` (36px) — hepsi mobil başlıkta, birincil yüzeyde.
- `OtakuRankBadges.tsx:350` kapat `p-1` (≈26px, etiketsiz de), `CommunityPulse.tsx:268`
kapat `p-1` (≈28px, etiketsiz), `RoomQueuePanel.tsx:136` kapat `p-1.5` (≈32px), `SimilarAnimeFinder.tsx:126` gönder p-1.5 ikon üstüne binmiş (≈28px).
- `AnimeRadioPlayer.tsx:181/189/203` (≈30-34px), `AnimeCard.tsx:102` `min-w-10 h-10`
(40px), `RecommendedForYouCarousel.tsx:184,191` `w-10 h-10` (40px), `AdminPage.tsx:474,534,566` `p-2` yenileme (≈32px).
- Metinli küçük butonlar: `FeedPost.tsx:190` çevir `px-2 py-1` text-[10px] (≈26px),
`ErrorConsoleModal.tsx:126,134,142` simülasyon butonları `py-1` (≈30px, dev-only), `AiringScheduleModal.tsx:264,575` bildirim test butonları `py-1.5` (≈32px).

Kullanıcı etkisi: Motor beceri kısıtlı kullanıcı ve mobil kullanıcı yanlış hedefe basar; başlıktaki 36px'lik avatar/zil en sık dokunulan yüzeylerde.

Öneri: `p-1*` ikon butonlarına `min-w-11 min-h-11` zorunluluğu (lint kuralı denebilir: ikon-only butonda min boyut). `touch-target` sınıfını standartlaştır ya da sil — bugün tanım var, benimsenme yok.

### A7. Renk kontrastı ve küçük metin — koyu tema gri skalasının alt bandı sınırda

**Seviye: Orta**

Hesaplanan oranlar (WCAG formülü; beden `#050505`, paneller `#0a0a0a`):

| Kombinasyon | Oran | 4.5:1 (normal metin AA) |
|---|---|---|
| neutral-400 `#a3a3a3` / `#050505` | 8.08:1 | geçer |
| **neutral-500 `#737373` / `#050505`** | **4.30:1** | **kalır** (büyük metinde geçer) |
| **neutral-600 `#525252` / `#050505`** | **2.61:1** | **kalır** (placeholder, ipucu metinleri) |
| beyaz / rose-600 `#e11d48` | 4.70:1 | geçer (sınırda) |
| beyaz / fuchsia-500 `#d946ef` (twilight accent) | 3.46:1 | kalır — `getReadableTextColor` bunu siyahla çözer (aşağıda) |
| beyaz / amber-500 `#f59e0b` | 2.15:1 | kalır — aynı çözüm geçerli |
| amber-400 metin / koyu | 12.21:1 | geçer |
| neutral-400 / beyaz (açık temalı panellerde) | 2.52:1 | kalır |

Kanıtların bağlamı: küçük boyut + gri birleşimi yaygın — `text-[9px]` 213, `text-[10px]` 509, `text-[11px]` 149 kullanım; `text-xs` 728/90 dosya. 9-11px + neutral-400/500/600 içeren class kümeleri 516 adet (örn. `AmbienceControl.tsx:91,259,267` 9px neutral-500; `FeedPost.tsx:287` 10px neutral-500). Yani sınırda kalan neutral-500 tam da en küçük metin sınıfında kullanılıyor; yarı saydam `bg-black/80` zeminler oranı 4.30'un da altına çeker.

Güçlü yanlar: `getReadableTextColor` (`src/lib/utils.ts:145-157`) accent zemininde siyah/beyaz seçimi yapar ve birim testli (`utils.test.ts:33-43`); `Layout`/`ThemeSwitcher` accent kullanımları bu fonksiyondan geçiyor. `color-scheme: dark` (`index.css:91`) ve açık tema değişkenleri (`index.css:229-239`) var; viewport'ta `maximum-scale` bilinçli kaldırılmış (`index.html:5-6`) ve mobil input fontu 16px sabiti zoom sıçramasını önlüyor (`index.css:110-114`).

Kullanıcı etkisi: Az gören kullanıcı 9-10px neutral-500 ikincil metinleri (örn. zaman damgaları, ipucu satırları) okuyamaz; placeholder neutral-600 _chat composer dışında_ bilgi taşıyorsa kaybolur.

Öneri: İkincil metin tabanını neutral-400'e çek (10px altı metinde neutral-500 yasak) — tek token değişimi 516 kümenin çoğunu düzeltir. Açık tema panellerinde neutral-400/`white` sınıfına denetim.

### A8. Canlı bölgeler — chat log deseni örnek, form hata duyurusu toast'a bağımlı değil

**Seviye: Düşük–Orta (güçlü yan ağırlıklı)**

Kanıt: `aria-live` 38 kullanım / 21 dosya; `role="alert|status"` 43/23 dosya. En iyi desen: `ChatMessageList.tsx:133-135` `role="log" aria-live="polite" aria-relevant="additions"` — mesaj yağmurunda SR'ı boğmayan doğru seçim. `Toast.tsx:13` kapsayıcı `role=status aria-live=polite`, hata toast'larında iç öğe `role=alert` (18) — iç içe canlı bölge bazı SR'larda çift duyurmaya yol açabilir (Düşük). Oyun skorları canlı: `SnakeGame.tsx:262,267`, `BreakoutGame.tsx:338,343`, `MusicQuiz.tsx` 4 bölge. Form hataları `AuthModal.tsx:220,229` `role=alert` + toast (canlı) ile duyuruluyor. Eksikler: yükleme göstergeleri genelde `aria-busy`/durum bildirimsiz (`animate-spin` 36 kullanım; örn. `PageLoadingSkeleton`); arama sonuç sayıları canlı değil (`GlobalSearchModal`); `ChatMessageList.tsx:141-155` yükleme metni `aria-hidden` iskelet içinde kalıyor.

Kullanıcı etkisi: Sohbet ve oyun akışları SR ile izlenebilir (güçlü yan); arama/loading durumlarında geri bildirim zayıf.

Öneri: Toast'ta tek katmanlı canlı bölge (kapsayıcı kalsın, iç `alert` kaldırılsın ya da tersi). Arama sonuç sayacına `aria-live=polite` özet; loading'lere `role=status` metni.

### A9. Reduced-motion — CSS katmanı tam, JS animasyon katmanı açık

**Seviye: Orta–Yüksek**

Kanıt: `index.css:240-250` `@media (prefers-reduced-motion: reduce)` tüm CSS animasyon/geçişlerini 0.01ms'e indiriyor — Tailwind `animate-*` (spin/pulse/ bounce: toplam ~94 kullanım) ve gövde ışıması (`index.css:85` 28sn glow) bu kurala tâbi, güçlü yan. Ancak framer-motion/motion JS animasyonları bu kurala tâbi değil: `from 'framer-motion'|'motion'` importu 45 dosya, `<motion.` 78 kullanım / 41 dosya, `AnimatePresence` 100/36 dosya; `MotionConfig` kullanımı **0**. Kodun kendisi de bunu itiraf ediyor: `FloatingReactionLayer.tsx:10-13` — "global CSS kuralı yalnız CSS animasyonlarını durdurur, JS motion'ı değil" yorumu + `useReducedMotion()` ile katmanı kapatıyor; ama bu tek bileşen. Diğer köprüler: canvas katmanı duyarlı (`useSeasonalAmbience.ts:119,183`; `SeasonalAmbience.tsx:896` statik katman), `AmbienceControl.tsx:593,552` media-query ile uyarı gösterir. Dialog/spring geçişleri duyarlı değil: `Layout.tsx:765` spring, `DailyPickModal.tsx:64-66` scale/y, oyun canvas döngüleri (`SnakeGame/Breakout` — oynanış gereği kabul edilebilir istisna, alternatif yok).

Kullanıcı etkisi: Vestibular hassasiyeti olan kullanıcı sayfa/modal geçişlerindeki kayma/büyüme hareketlerini durduramaz; işletim sistemi ayarı uygulamada yok sayılır.

Öneri: `main.tsx`'te tek `MotionConfig reducedMotion="user"` — 45 dosyaya yayılmadan JS katmanını da kapsar. Oyunlarda "hareketi azalt" seçeneği.

### A10. Landmark / başlık / görsel — iskelet iyi, kopya h1 ve iç içe main kusurları var

**Seviye: Düşük–Orta**

Kanıt: `<main>` yalnızca 2 (`Layout.tsx:369`, `ChatCafe.tsx:221` — KÖŞE sayfası Layout main'i **içinde** render olduğundan iç içe çift `<main>` landmark'ı oluşur); `<nav>` 4/3 dosya, `<header>` 6/5, `<footer>` 1 (`Footer.tsx:14`), `<aside>` sidebar. Skip-link yok (`Layout.tsx` içinde skip/atla araması boş). Başlıklar: `<h1>` 28/24 dosya; `Layout.tsx:292` (sidebar) + `Layout.tsx:449` (mobil başlık) responsive kopya h1 — yalnızca biri görünür olduğundan SR'da tek h1 duyulur, sorun sınırlı; asıl kopya sayfa h1'lerinde: `Arcade.tsx:126,152` ve `MediaDetail.tsx:156,276` ikişer sayfa h1'i (+ Layout h1'i = 3). h2 98/56, h3 87/48 kullanımı genel olarak semantik ve tutarlı. `<img>` 78/78 alt özniteliği taşıyor; 12'si `alt=""` (çoğu avatar/banner — yanındaki metin adı verdiği sürece doğru; örn. `ChatMessageList.tsx:243`), `AnimeGridMaker.tsx:774,814,850,880` kapakları boş alt + metinli hücre içinde — örneklemde kabul edilebilir.

Kullanıcı etkisi: Landmark gezintisi çalışır; iç içe main ve 3 h1 bazı SR'larda "sayfa özeti" gürültüsü yaratır; skip-link olmaması klavye kullanıcısını her sayfada sidebar/nav'ı geçmeye zorlar (sayfa kısaysa etkisi küçük).

Öneri: ChatCafe'de `<main>` → `<section aria-label>`; tek h1 standardı (Layout markası h1'den p/div'e, sayfa başlığı tek h1); skip-link ekle (`main` id'li).

### A11. Klavye deseni artıları ve hover-only kalıntıları

**Seviye: Düşük–Orta**

Kanıt: `StarRating.tsx:122-141` radiogroup deseni çalışıyor (native button + `aria-checked` + 44px, `focus-visible:ring-2` 133) ama 5 ayrı Tab durağı var; ok tuşu/roving-tabindex yok (APG radio deseni eksik) — kullanılabilir, standart dışı. `ReportButton.tsx:116-121` de radiogroup. `role="slider"` 0, aralık inputları native (iyi). Canvas oyunları global keydown dinler (`SnakeGame.tsx:124,157`; `BreakoutGame.tsx:139`), canvas'lar etiketli (255, 330) ve Snake'in yön butonları `touch-target` + aria-label'lı (300-327) — oyun yüzeyi düşünülmüş. Hover-only içerik: `AnimeCard.tsx:113-127` sinopsis `opacity-0 group-hover` katmanı `pointer-events-none`; klavye odağı/odak-içinde görünürlük yok — sinopsis yalnızca fareyle okunabilir (1.4.13). `target="_blank"` 25 kullanım — yeni sekme uyarısı/rel denetimi örneklemi aşar, Düşük.

Kullanıcı etkisi: Yıldız puanı Tab+Enter ile verilebilir (engelsiz sayılır); kart sinopsisi klavye/SR kullanıcısına kapalı.

Öneri: `focus-within:opacity-100` ekle; StarRating'e ok tuşu desteği.

---

## Bölüm B — i18n

### B1. Locale envanteri ve parite — 2.666 anahtar × 4 dil, kapı yeşil

**Seviye: — (güçlü yan), tek Düşük not**

Kanıt:

| Kaynak | tr | en | ja | fr | Not |
|---|---|---|---|---|---|
| `i18n/locales/{lang}.ts` (her biri 2.201 satır) | 2.192 | 2.192 | 2.192 | 2.192 | ana UI |
| `i18nAdmin.ts` | 80 | 80 | 80 | 80 | admin+şikâyet |
| `i18nAnimeLifeSim.ts` | 169 | 169 | 169 | 169 | ALS sayfası |
| `i18nProductPass.ts` | 226 | 226 | 226 | 226 | KÖŞE/chat/XP |
| **Birleşmiş** | **2.666** | **2.666** | **2.666** | **2.666** | parite tam |

- Birleşim sırası `src/i18n.ts:31-36` (ana → ALS → admin → product). Tek çakışma:
`report` anahtarı ana locale'de de admin'de de var; admin sürümü kazanır (değerler aynı yönlü — Düşük: sessiz override, kapı çakışmayı görmez).
- Kapı: `src/i18n/locales/locales.test.ts:53-72` parite + boş değer yok;
80. satır literal `t()` kapsama; 93-131 hardcoded TR taraması. Bu denetimde koşuldu: **11 test geçti** (locales + AuthModal).
- Enterpolasyon paritesi: `{{var}}` içeren 340 anahtar (en), diller arası
yer tutucu kümesi uyuşmazlığı **0** (ayrıştırıcı ile ölçüldü).
- Yükleme deseni güçlü: yalnızca algılanan dil + `en` fallback indirilir
(`i18n.ts:13-18,71-73`), `languageChanged`'de geç yükleme + yeniden yayın hilesi belgeli (75-87), `<html lang>` senkronu (62-73). `react-i18next` kurulu ama `useTranslation` kullanımı **0**; 109 dosyada özel `useAppTranslation` (332 çağrı, `useAppTranslation.ts:9-38`) sürüm sayacıyla yeniden boyama yapıyor — çalışıyor, fakat çerçeve hook'u dışında kalan lib yardımcıları `i18n.language`'ı doğrudan okur (B5).

Çeviri kalitesi notu: EN ile birebir aynı değerler ana locale'de TR 49 / JA 17 / FR 86 — çoğunluğu marka/birim/kısaltma (`XP`, `MANGA`, başlıklar). Gerçek şüpheliler az: FR'da `gameDevC_poll_share_text` ve `voice_duel` HUD cümlecikleri EN kalmış (paylaşım metnine yansır). Parite "varlık" paritesi; "çevrilmişlik" paritesi değil — Düşük.

### B2. Dinamik anahtarlar test kapısı dışında — 83 çağrı / 38 dosya

**Seviye: Orta**

Kanıt: Kapı regex'i `locales.test.ts:80` yalnızca `\bt\(\s*['"]([A-Za-z0-9_]+)['"]` literal'larını toplar. Oysa değişken/şablon ` t(...)` çağrısı **83 adet / 38 dosyada**; başlıca kalıplar: `t(\`day_${key}\`)` 7, `wxVis_condition_*`, `media_status_*`, `als_focus_*`, `legal_*_h/p*` (`Legal.tsx:25-26`), `ambience_mode/hemisphere_*` (`AmbienceControl.tsx:282,311`), `chat_room_{name,topic,badge}_*` (`GlobalChat.tsx:280-285`), `shelf_kind/tag_*`, `report_reason_*`, `rec_synopsis_${mal_id}` ve onlarca `t(item.labelKey)` / `t(tab.labelKey)` / `t(nameKey)` (Layout NAV_ITEMS 309-818, TasteProfileSurvey, Arcade, FanLore…).

Kullanıcı etkisi: Dinamik anahtar eksikse `useAppTranslation.ts:29-33` anahtarın kendisini döner → kullanıcı arayüzünde `day_monday_short`, `legal_terms_h2` gibi ham anahtarlar belirir. 4 çağrı bunu `defaultValue` ile maskeliyor (GlobalChat oda adları bilinçli desen; carousel B4).

Öneri: Kapıya ikinci geçiş — şablon öneklerini tek tek genişletmek pahalı; pratik yol: dinamik çağrıların biriktirildiği yardımcıları (labelKey listeleri) dahil edip önek-temelli denetim (`day_*` ailesinin tam kümesi locale'de var mı) ve runtime'da `i18n.on('missingKey')` telemetrisi/günlüğü.

### B3. Kullanılmayan anahtarlar — 516 literal-dışı; ~200'ü src'de referanssız görünüyor

**Seviye: Düşük (bakım)**

Kanıt (2.666 anahtar üzerinden):

- Literal `t('...')` ile anılan farklı anahtar: 2.150 (2.710 çağrı).
- Literal dışı kalan 516 anahtarın 209'u src gövdesinde dizgi olarak geçiyor:
bunlar `labelKey/nameKey/titleKey` alanlarıyla beslenen veri-güdümlü anahtarlar (örn. `xp_rule_*`, `auth_error_*`, `taste_*`, `how_it_works_*`) — kullanılıyor sayılır.
- Kalan **307 anahtar src gövdesinde hiç geçmiyor**. Bunun ~106'sı şablonla
üretilen aileler: `day_*` (14), `chat_room_{name,topic,badge}_*` (10'ar), `als_focus_*` (8), `media_status_*` (7-8), `ambience_season/phase/accent/ hemisphere_*` (14; `AmbienceControl.tsx:79` + hook yardımcıları üretir), `shelf_*` (7), `report_reason_*` (5), `wxVis_condition_*` (6), `rec_synopsis_<mal_id>` (5), `legal_*` (~10).
- Geriye kalan **~200 anahtar src'de referanssız**: en belirgin küme eski
`chat_cafe_*` (~31 anahtar, `locales/tr.ts:871-913,1689-1710` — yeniden tasarım sonrası ölü), `recent_activity_sim_*` (7), `challenge_*` (~14), `xp_*` (~8), `scenes_*` (3), `voice_duel_hint_*` (2), `seo_anime_*` (2; `server.ts` içinde de yok — SEO tarafı kullanıyorsa o taranmadı). Dikkat: test dosyaları ve `server.ts/api` tarama dışı; "ölü" hükmü src ile sınırlı.

Kullanıcı etkisi: Doğrudan yok; çeviri bakım maliyeti (4 dilde ~200 ölü anahtar taşınıyor) ve gelecekte yanlışlıkla üzerine yazma riski.

Öneri: Şablon ailelerini B2'deki telemetriyle doğruladıktan sonra, doğrulanmış ölü kümeleri (`chat_cafe_*` vb.) arşivle/sil; kullanılmayan-anahtar raporunu CI'ya yalnız-uyarı olarak ekle.

### B4. Hardcoded Türkçe UI metni — kapının yakalayamadığı sınıflar

**Seviye: Orta (bir sınıf Yüksek)**

Kapı güçlü tarafı yadsınamaz: JSX metin düğümleri + öznitelik literalleri + çıplak `t('k','TR yedek')` taraması (`locales.test.ts:108-119`, admin hariç 100) şu an temiz. Ancak taramanın **kör noktaları** var ve her birinde somut örnek bulundu:

1. **ASCII Türkçe** (diyakritik yoksa regex görmez — `locales.test.ts:94,124`):
- `MonthlyActivityChart.tsx:286,294,337,347` — `t('last_6_months','Son 6 Ay')`,
`t('completed_anime','Tamamlanan')`, `t('peak_month','En Aktif Ay')`. Anahtarlar locale'de varsa yedek ölüdür; ama kapı "temiz" hükmü bu yedeklere rağmen yeşil — yarın anahtar silinse sessizce TR-yedek devreye girer.
- `Lists.tsx:343` — `t('votes','+ OY')`.
- `GlobalChat.tsx:286` — `{ defaultValue: 'TOPLULUK' }` (nesne biçimi, B4-2).
2. **`{ defaultValue: '...' }` nesne biçimi** (kapı regex'i çıplak ikinci argümanı arar, nesneyi görmez): admin-dışı 22 kullanım — `GenreTrendingVisualization.tsx` 14× (İngilizce yedekler, örn. 58-236; JA/FR'de anahtar eksikse EN belirir), `ReportButton.tsx:59,63,112,135,138,148` (TR yedekler; `report_*` anahtarları admin modülünde var olduğundan bugün ölü), `XpLeaderboard.tsx:67`. Etki bugün düşük, kırılganlık gerçek.
3. **Dizgi değişkeni olarak hardcoded TR** (JSX/metin taramasına girmez):
- `RecommendedForYouCarousel.tsx:42,72,87,102,117` — fallback sinopsisler TR;
`266` satırında `t(\`rec_synopsis_${id}\`, { defaultValue: anime.synopsis })` ile basılıyor; `rec_synopsis_*` anahtarları yalnızca 5 mal_id için var, diğer fallback girdileri EN/JA/FR kullanıcıya TR sinopsis gösterir.
- `RecentActivityFeed.tsx:128` — `listName: data.listName || 'İzleme Listesi'`
(kayıtlı kullanıcı verisine düşen TR yedek adı akışta görünür).
- `FeedPost.tsx:178` — `'Topluluk Gönderisi'` karşılaştırma sentinel'ı
(görüntülenmiyor; eski kayıtlarla çalışan kırılgan desen, Düşük).
- `store/useThemeStore.ts:22-84` tema ad/açıklamaları yalnızca TR/EN;
`ThemeSwitcher.tsx:16-18` TR değilse EN seçer → JA/FR kullanıcı temaları İngilizce görür. Ayrıca `Layout.tsx:294` kenar çubuğunda tema adının
**her zaman TR ilk sözcüğünü** basar (`nameTR.split(' ')[0]`) — tüm dillerde TR.
- `store/useRadioStore.ts:19-46` istasyon açıklamaları TR-only;
`useWeeklyChallengeStore.ts:223-272` başarı ad/açıklamaları TR-only demolar; `AppStore.tsx:66,78,90` varsayılan liste açıklamaları TR alanlarda tutulur (görünüm `nameKey/descriptionKey` üzerinden — düşük etki, veri borcu).
- `server.ts:56,73,117,210,216` — `season: 'Kış'/'Yaz'…`,
`source: 'Önbellek (bayat)'/`'Kaynak yok (çevrimdışı)'` her dilde TR (sunucu yanıtı `source/season` alanları UI'da etiket olarak basılıyor).
4. **Veri katmanı TR-kaynak deseni (tasarım, ama sessiz TR fallback'i)**: içerik `LocalizedText {tr,en,ja,fr}` + `pickLocalized → entry.tr` fallback'iyle tutulur (`localizedContent.ts:2-5,21-25`; `badgeLocalization.ts:23-27`; `weeklyChallengeLocalization.ts:4,22-25` + EN/JA/FR overlay dosyaları 7-9). Bu bilinçli mimari; risk çevirisi eksik id'de sessiz TR. 5 veri dosyasında 4-dil doluluk testi var (characterGuessData, fanLore, iconicScenes, textAdventure, universePaths testleri) ama overlay bütünlüğü (weeklyChallenge soruları ~350 soru) ve polls gibi TR-kaynak dosyalarda muadili yok. Yorumlar ve veri dosyası gövdelerindeki TR'ler bu yüzden "hardcoded kusur" değil, "kapsama denetimi eksik çeviri borcu" olarak sınıflı.

### B5. Tarih/sayı biçimi — Intl var, iki implementasyon ve localesiz çağrılar çatlak oluşturuyor

**Seviye: Yüksek (tek somut kullanıcı hatası) / gerisi Düşük–Orta**

- **Çifte implementasyon**: `src/lib/relativeTime.ts:13-26` Intl'li doğru sürüm
(`Intl.RelativeTimeFormat`, cache'li) ve `formatShortDate` (29-34); `src/lib/utils.ts:113-137` aynı isimde **Türkçe-sabit** ikinci sürüm ("Az önce", `Xd önce`, `Xh önce`, `Xa önce`). utils sürümünü import edenler: `FeedPost.tsx:7` (132,287 çağrı), `SocialFeedSection.tsx:20` (487), `RecentActivityFeed.tsx:7` (364,632), `AnimeComments.tsx:8` (175), `CommunityPulse.tsx:10`, `RoomQueuePanel.tsx:11` — akış/zaman damgaları EN/JA/FR'de de TR kısaltmayla görünür. **Yüksek.**
- Intl kullanımı toplamda ince: `Intl.DateTimeFormat` 9 vuruş
(`AnimeNewsFeed.tsx:32`, `GlobalChat.tsx:327`, `MonthlyActivityChart.tsx:76-77`, `airingService.ts:63,100`, `dailyDate.ts:12`, `relativeTime.ts:33`, `Legal.tsx:21`), `Intl.NumberFormat` yalnızca 2 (`SiteVisitCounter.tsx:41,116`), `Intl.ListFormat` 0.
- Locale'siz `toLocaleString()` kullanıcıya dönük ~11 yerde (tarayıcı dili ≠
uygulama dili): `VoiceDuel.tsx:380,429,436,501`, `AnimeLifeSim.tsx:1831`, `XpLeaderboard.tsx:114`, `BadgeShowcase.tsx:108`, `OtakuRankBadges.tsx:140,144`, `OtakuLevelBadge.tsx:94`, `SimilarAnimeFinder.tsx:298`. Binlik ayırıcı ve ondalık biçimi yanlış dilde çıkar.
- Locale'li doğru örnekler: `Layout.tsx:132` (`i18n.language` + dateStyle),
`ChatCafe.tsx:94-95` (saat/tarih), `ChatCafeSidebar.tsx:166`, `MaarifLeafCard.tsx:29-30`.
- `toFixed(1)` 25 vuruş (örn. `StarRating.tsx:116`, `GenreTrendingVisualization.tsx:64`,
`MyListStatusDonutChart` serisi): puan/yüzdelerde ondalık noktası her dilde nokta kalır (TR/FR virgülü bekler) — Düşük.
- İç anahtar amaçlı elle biçim (`padStart(2)` 20, `getFullYear` 23; örn.
`DailyModalManager.tsx:160-166` localStorage gün anahtarı) UI hatası değildir; `DailyPollModal.tsx:139`/`DailyModalManager.tsx:192` `toLocaleDateString()` eşleşmesi iki tarafta da aynı API olduğundan tutarlı (yerel saat dilimine duyarlı — kabul edilebilir, not düşüldü).
- Sert `tr-TR` zaman damgası: `useErrorStore.ts:42` (dev konsolu) ve
`RecentActivityFeed.tsx:87` (simüle aktivite saati, akışta görünür) — Düşük.

Öneri: `utils.formatRelativeTime`'ı Intl sürümüyle değiştirip sil (imzalar Date kabulü açısından birleştirilsin); `relativeTime` varsayılan dilini `'tr'` yerine `i18n.language` yap. Sayılar için tek `formatNumber(n, lang)` yardımcısı + `toFixed` gösterimlerine `Intl.NumberFormat` karşılığı.

### B6. Çoğul ve sözdizimi — enterpolasyon iyi, çoğul biçimi yok

**Seviye: Düşük–Orta**

Kanıt: `t(key, {vars})` 379 çağrı; `{{count}}` gibi yer tutucular 340 anahtarda ve diller arası tutarlı (B1). Ancak i18next çoğul önekleri (`_one/_other/_many`) anlamlı kullanımda yok — taramada takılan 6 anahtar çoğul değil isim benzerliği (`analytics_title_other`, `mylist_chart_kpi_zero`…). Çoğul, çeviri metnine gömülü: `poll_votes_count` EN "{{count}} VOTES" → 1 oyda "1 VOTES"; JA sayaç yapısı (件/回) metin içinde sabitlenemez. Sözdizimi birleştirmeleri de var: `StarRating.tsx:116-117` (`{totalRatings} {t('ratings')}`), puan+yıldız dizileri — dil sırası sabit; JA'da kabul edilebilir olsa da genellenemez desen.

Öneri: Sayı içeren anahtarlarda i18next çoğul anahtarlarına (`key_one/other`, JA için tek biçim zaten güvenli) geçiş; birleştirme yerine tam-cümle anahtarları.

### B7. Dil seçici UX — çalışıyor, menü semantiği yarım

**Seviye: Düşük–Orta**

Kanıt: Seçici iki kez yazılmış (`Layout.tsx:458-491` mobil, `557-590` masaüstü) ama durum paylaşıyor (`isLangMenuOpen`, 106). İyiler: tetikte `aria-haspopup="menu"` + `aria-expanded` + `aria-label="Dil: TR"` (464,563), öğeler 44px (480,579), uç adlar (endonym) doğru (`LANGUAGES` 87-92: Türkçe/English/日本語/Français), seçim görsel olarak belirgin (beyaz zemin). Eksikler: geçerli dilde `aria-current`/`aria-checked` yok (yalnız renk), öğe rolleri `menuitem` ama ok-tuşu gezintisi yok, Esc ile kapatma yok (kapatma yalnızca sabit overlay `div`'e fare tıkı — 472,571; klavye kullanıcısı menüden Tab ile kaçar), odak menüye taşınmaz/iade edilmez. Aynı aileden `ThemeSwitcher.tsx:62` `aria-haspopup="true"` (geçerli ama zayıf değer), `AmbienceControl.tsx:756` `aria-haspopup="dialog"` doğru seçim.

Kullanıcı etkisi: Dil seçimi fareyle sorunsuz; klavye/SR kullanıcısı geçerli dili işitemez, menüyü Esc'siz kapatır. Mobilde TR dışı dil seçen kullanıcının yanıtı (yükleme gecikmesi) sessiz — B1'deki geç-yükleme hilesi çalışırsa sorun yok.

Öneri: Tek bileşene indir; geçerli öğeye `aria-current="true"`, Esc + odak iadesi; tercihen APG menu-button deseni (ok tuşları).

### B8. Statik başlık/meta dili — JS senkronu var, ilk boyama EN

**Seviye: Düşük**

Kanıt: `index.html:2` `<html lang="en">`, `:9` EN `<title>`, `:36` `og:locale en_US` (sonrası 37-39 alternatifler), hreflang 47-51 dört dil + x-default, JSON-LD `inLanguage` (62). Yorum (8) belirtir: SEOManager istemcide dile göre günceller; `<html lang>` JS ile senkronlanır (`i18n.ts:62-73`). İlk boyama/SEO tarayıcıları (i18n.ts çok sayfada başlığı çeviriyor olmalı) için EN varsayılan kabul edilebilir strateji; ancak TR kullanıcısının ilk ekran görüntüsünde EN başlık yanıp söner ve `?lang=tr` olmadan gelen crawler TR içeriği göremez (hreflang bunu telafi eder).

Öneri: Sunucu tarafı dil başlığı çok pahalıysa dokunma; en azından TR algılamasında `document.title` değişimini ilk boyamadan önce yapmayı dene (main.tsx zaten i18nReady bekliyor). Bu, düşük öncelikli kozmetik/SEO notu.

### B9. Admin yüzeyi i18n durumu

**Seviye: Orta (bilinçli hariç tutma, ama sızıntı ihracı var)**

Kanıt: Kapı `pages/admin/` altında hardcoded TR taramasını atlar (`locales.test.ts:100`) — AdminPage, `t('k','TR yedek')` kalıbıyla gömülü onlarca TR dizesi barındırır (345-587 arası). Admin anahtarları ayrı modülde 4 dilli (`i18nAdmin.ts`, B1) ve bileşenlerin çoğu anahtar kullanır; yedekler yalnızca anahtar yoksa devreye girer. Asıl risk admin dışı bileşende: `ReportButton.tsx:59,63,112,135,138,148` TR `defaultValue`'ları herkesin gördüğü şikâyet dialogunda duruyor — bugün admin modülü anahtarları beslediği için ölü, modül yüklenmezse tüm dillerde TR fallback belirir.

Öneri: Admin'i kapıdan muaf tutmaya devam edilecekse en azından yedeksiz ` t(key)` disiplini + admin-altı TR yedek taraması (diyakritiksiz TR dâhil).

---

## Güçlü Yanlar (korunmalı)

1. **Dialog sözleşmesi tasarımı:** stack'li Esc, tuzak, odak iadesi, ref-count scroll kilidi (`useDialogA11y.ts:19-36,73-112`) — kapsama boşlukları giderilirse altın standart. `AuthModal.test.tsx:57` sözleşmeyi test ediyor.
2. **Global odak CSS'i:** `index.css:252-256` 3px accent halka; `StarRating`, `ChatComposer` gibi bileşenler bunu yerel `focus-visible`/`focus-within` ile akıllıca tamamlıyor.
3. **44px bilinci:** `min-h-[44px]` 268 kullanım; chat alt sistemi `min-h-11/w-11`'i sistematik benimsemiş; `touch-target` tanımı hazır.
4. **Canlı bölge disiplini:** `role=log + aria-relevant=additions` (`ChatMessageList.tsx:133-135`), toast, oyun skorları, auth hataları.
5. **Alt metni tamlığı:** `<img>` 78/78 öznitelikli; boş altlar bilinçli dekoratif.
6. **Tema kontrast yardımcısı:** `getReadableTextColor` WCAG hesabı + birim testleri (`utils.ts:145-157`, `utils.test.ts:33-43`).
7. **i18n lint kapısı gerçekten yeşil:** birleşmiş parite + literal kapsama + JSX metin taraması (11 test, bu denetimde koşuldu).
8. **Locale mühendisliği:** geç (lazy) dil yükleme + fallback + yeniden boyama hilesi ve `<html lang>` senkronu (`i18n.ts:13-87`); enterpolasyon paritesi tam.
9. **Veri lokalizasyonu mimarisi:** `LocalizedText` + overlay dosyaları + 5 veri dosyasında 4-dil doluluk testi — TR-kaynak deseni belgeli ve tutarlı.
10. **Mobil zoom/erişim bilinci:** `maximum-scale` kaldırma gerekçesi (`index.html:5`), input 16px (`index.css:110-114`), safe-area yardımcıları (`index.css:24-46`).

---

## Öncelik Sıralı Öneri Listesi

**P0 (kullanıcı hatası doğuranlar)**

1. `utils.formatRelativeTime`'ı sil, Intl sürümüne geç (6 bileşen) — B5.
2. Yetim 24 label'a `htmlFor/id` bağla; auth formu ilk sırada — A3.
3. Tıklanabilir div'lerin ilk 10'luk kümesini `<Link>/<button>`'a çevir — özellikle `Layout:409,535`, `FeedPost:211,226` — A2.
4. `Layout` mobil "Daha fazla" + `RoomQueuePanel` + `AdminPage` onayını `useDialogA11y`'ye al — A1.

**P1 (kapsayıcı düzeltmeler)**

5. `main.tsx`'e `MotionConfig reducedMotion="user"` — A9 (tek satır, büyük etki).
6. Dialog'suz 3 sahte modalı (`WeeklyChallengePage:566`, `CommunityPulse:261`, `OtakuRankBadges:348`) sözleşmeye al; twin rozet implementasyonlarını birleştir.
7. `title`-only 10 icon butona `aria-label`; zil butonuna sayı içeren etiket — A4.
8. Başlık aksiyonlarına `min-w-11 min-h-11` (`Layout:494,499,510,519`) ve `p-1` kapat butonlarına 44px — A6.
9. İkincil metin tabanını neutral-400'e çek (9-10px'te neutral-500 yasağı) — A7.
10. Dinamik anahtarlara `missingKey` telemetrisi + önek aile denetimi — B2.

**P2 (bakım / kalite)**

11. ASCII-TR yedekleri ve `{defaultValue}` TR/EN yedeklerini locale'e taşı (`MonthlyActivityChart`, `Lists`, `GenreTrendingVisualization`, `ReportButton`) — B4.
12. `ThemeSwitcher` tema adları + `Layout:294` TR sabitini 4 dile genişlet; `server.ts` `season/source` TR yanıtlarını dile göre üret — B4.
13. Sayı biçimini tek yardımcıda topla; locale'siz `toLocaleString()` + `toFixed` gösterimlerini Intl'e al — B5; çoğul anahtarlarına geç — B6.
14. Dil seçiciyi tek bileşen + `aria-current` + Esc — B7; iç içe `<main>` ve çoklu `<h1>` düzelt, skip-link ekle — A10.
15. Ölçülen ~200 referanssız anahtarı (`chat_cafe_*` vb.) telemetri sonrası temizle — B3.
16. `jsx-a11y` kurallarını kademeli `error`'a yükselt (`click-events-have-key-events` ve `no-static-element-interactions` önce) — A2/A5.

---

## Ek: Sayım tablosu (özet)

| Ölçüm | Değer | Kapsam |
|---|---|---|
| `useDialogA11y(` çağrısı | 26 / 22 dosya | tsx |
| `role="dialog"` JSX yüzeyi | 34 / 30 dosya | querySelector hariç |
| Elle `Escape` | 21 / 12 dosya | dialog+menü+input karışık |
| `motion` import / `<motion.` / `AnimatePresence` | 45 / 78 / 100 | 45 / 41 / 36 dosya |
| `MotionConfig` / `useReducedMotion` | 0 / 1 bileşen | tüm src |
| `prefers-reduced-motion` (CSS) | 1 blok | `index.css:241-250` |
| `aria-label` toplam | 215 / 77 dosya | tsx |
| `aria-live` / `role=alert\|status` | 38/21 · 43/23 | tsx |
| `htmlFor` / `<label>` | 12 / 51 | explicit 12, implicit 15, orphan 24 |
| `sr-only` | 8 | tüm src |
| `outline-none` / `focus-visible:` / `focus:` | 104/51 · 21/7 · 110/35 | tsx |
| `min-h-[44px]` / `touch-target` sınıfı | 268/64 · 7/3 | tsx · tsx |
| `<img>` / alt'lı | 78 / 78 | tsx |
| Birleşmiş locale anahtarı | 2.666 × 4 dil | ana+admin+ALS+product |
| Literal `t()` çağrısı / farklı anahtar | 2.710 / 2.150 | src (test hariç) |
| Dinamik `t()` çağrısı | 83 / 38 dosya | şablon+değişken |
| `Intl.DateTimeFormat` / `NumberFormat` | 9 / 2 vuruş | src |
| ESLint örneklemi (3 dosya) | 44 uyarı, 0 hata | `verify` kapısı dışında değil, warn |

*Denetim salt-okunurdu: bu rapor dışında kodda değişiklik yapılmadı.
Geçici tarama betikleri depo dışındadır (Temp/opencode).*
