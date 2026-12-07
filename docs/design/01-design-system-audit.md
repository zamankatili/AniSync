# AniSync Tasarım Sistemi Denetimi (01)

- **Kapsam:** `src/index.css` (tamamı), `src/**/*.tsx` içindeki sınıf kullanımları
  (test dosyaları hariç), paylaşılan bileşenler (`AnimeCard` başta), tema
  altyapısı (`src/store/useThemeStore.ts`, `SeasonalAmbience`, `AmbienceControl`)
  ve `docs/system-analysis/04-accessibility-i18n.md` bulgularıyla (A5–A7)
  çapraz kontrol.
- **Sahiplik sınırları:** Bu geçişte yalnız `src/index.css`,
  `src/components/**` altında sınıf (className) satırları ve bu rapor
  değiştirildi. Sayfa düzenlerine (`src/pages/**`) dokunulmadı — sayfalar
  başka bir ajanın kapsamıdır. Çalışma ağacındaki eşzamanlı sayfa/Layout
  değişiklikleri bu denetimin parçası değildir.
- **Yöntem:** Sayımlar iki katmanda alındı: (a) **statik className taraması** —
  enterpolasyonsuz (`${}` içermeyen) 4.646 className dizisi, 124 `.tsx` dosyası;
  (b) **ham metin taraması** — dosyaların tamamında alt-dizgi sayımı (template /
  `cn()` / ternary içindeki diziler dahil). İki yöntemin sayıları birbirinden
  farklıdır; tablolarda hangi yöntem kullanıldığı belirtilir. 04 raporundaki
  sayılar (örn. `text-[10px]` 509) tüm-metinden sayılıdır; burada statik
  yöntemle 463'tür — fark yöntemden gelir, bulgulardan değil.
- **Seviye skalası:** 04 raporuyla aynı — Kritik = temel akış kullanılamaz ·
  Yüksek = belirgin işlev/tema uyumsuzluğu · Orta = kısmi tutarsızlık ·
  Düşük = küçük kusur / bakım riski.
- **Doğrulama:** Yapılan her değişiklik sonrası `npm run lint` (tsc),
  dokunulan 54 dosyada ESLint ve tam test seti koşuldu; üretim CSS'i
  (`vite build`, geçici çıktı klasörüne) incelendi. Sonuçlar §8'dedir.
  Commit/push yapılmadı.

---

## Yönetici Özeti

Tasarım sistemi, dokümante edilmiş bir token katmanından çok, **güçlü bir
görsel geleneğin** üzerinde yaşıyor: neo-brutalist sert gölge, keskin köşe,
siyah/beyaz yüzeyler, amber–rose vurgular ve her yerde `font-black uppercase`.
Bu gelenek şaşırtıcı ölçüde disiplinli (renk kullanımlarının %90'ı üç ailede:
neutral + amber + rose; keyfî hex sınıfı yalnızca 3 kez). Buna karşılık
**zaman-tema sistemi bu geleneğin üzerinden geçemiyor**: `--theme-accent`
değişkeni TSX'te yalnızca 3 yerde tüketiliyor, sabit `rose-600`/`amber-400`
sınıfları temayı izlemiyor ve "açık tema" pratikte açık tema değil. Desenler
(kart, buton, çip, bölüm başlığı) kodda ortak sınıf/bileşen olarak
yaşamıyor; her biri onlarca varyasyonla yerinde yazılmış.

Bu geçişte, **piksel-birebir** (görsel çıktısı değişmeyen) 3 desen aynı
kurala çekildi ve 1 ölü sınıf kaldırıldı:

| Desen çekmesi | Kapsam | Öğe |
|---|---|---|
| Mikro neo-gölge (`neo-shadow-2-black`, `neo-shadow-2-white`, `neo-shadow-3-black`) | `src/components/**` | 44 |
| Yüzey (`neo-surface-dark`, `neo-surface-light`) | `src/components/**` | 48 |
| Bölüm etiketi (`neo-eyebrow`) | `src/components/**` | 37 |
| Ölü sınıf temizliği (`neo-shadow-sm` kaldırma) | `RecentActivityFeed.tsx` | 1 |

Ayrıntı §8. Bilerek bırakılanlar ve gerekçeleri §9'dadır (sayfalar, buton
bileşeni, açık temanın çevirimi, border kalınlık normalizasyonu,
9px/neutral-500 etiketlerin kontrast düzeltmesi).

---

## 1. Token Envanteri

### 1.1 Renk paleti (statik className taraması, 4.646 dizi)

| Aile | Kullanım | Not |
|---|---|---|
| neutral | 1.255 | Zemin/metin gri skalasının tamamı; en baskın aile |
| amber | 664 | Vurgu (buton zemini `bg-amber-400` 147, `text-amber-400` 211) |
| rose | 426 | Birincil eylem (`bg-rose-600` 89) + odak/hover |
| emerald | 121 | Başarı/bildirim durumları |
| cyan | 94 | İkincil vurgu; "midnight" temasının rengi |
| orange / red / purple | 16 / 10 / 8 | Durum ve tekil kullanımlar |
| sky / blue / yellow / teal | 3 / 3 / 2 / 1 | Artık kullanım |

- **Farklı renk değeri:** aile+ton birleşimi düzeyinde **68**, varyant önekleri
  (hover:, focus:, group-hover:) ile birlikte **246 farklı token**. 68 tonun
  büyük kısmı kuyruktadır (örn. `text-blue-600` tek kullanım,
  `MonthlyActivityChart.tsx:356`).
- **Üç ailenin payı:** neutral+amber+rose = 2.345 / 2.603 renk token'ı = **%90**.
  Palet fiilen budur; rose/amber/cyan "baskınlığı" sorusunun cevabı: amber
  ve rose birlikte baskın, cyan ikincil; fuchsia (twilight vurgusu) pratikte
  sınıf olarak yaşamıyor (yalnız `useThemeStore.ts` rozet tanımında 1 kez).
- **Siyah/beyaz ekseni** paletin ikinci omurgasıdır:

| Token | Kullanım / dosya |
|---|---|
| `border-white` | 913 / 95 |
| `text-white` | 790 / 106 |
| `text-black` | 495 / 94 |
| `border-black` | 489 / 76 |
| `bg-black` | 408 / 99 |
| `bg-white` | 277 / 81 |

- **Keyfî (arbitrary) renk:** toplam **3 kullanım** — `bg-[#f7f1e3]` ×2
  (kâğıt tonu; `MaarifLeafCard.tsx:57`, `EngagementPopup.tsx:60`),
  `bg-[#0b0b0b]` ×1 (`ChatCafe.tsx:99`). Disiplin iyi; bu üçü bilinçli
  tekil tonlar olarak bırakıldı.
- **Durum renkleri** kurala bağlı yaşıyor: emerald = başarı/onay, rose =
  birincil/yıkıcı/odak, amber = dikkat/ikincil eylem. Kural kodda değil,
  gelenekte.

### 1.2 Tipografi token'ları

| Token | Kullanım / dosya |
|---|---|
| `--font-sans` (Space Grotesk, `@theme`) | Kök varsayılan; açık `font-sans` yalnızca 4 / 2 dosya |
| `--font-mono` (JetBrains Mono) | 151 / 34 (süreç, skor, sayaç) |
| `font-black` | 1.409 / 110 |
| `font-bold` | 502 / 101 |
| `font-extrabold` | 6 / 3 (artık; ağırlık fiilen 700/900 ikilisi) |

### 1.3 CSS değişkenleri (`--theme-*`)

| Değişken | Tanım | Tüketim (TSX) | Not |
|---|---|---|---|
| `--theme-accent` | 5 tema × CSS + store | **3 yer** (`SnakeGame.tsx:40`, `Arcade.tsx:154`, `MediaDetail.tsx:246`) | Asıl tüketim CSS'te: `.neo-shadow`, odak halkası, gövde gradyanı |
| `--theme-secondary` | 5 tema × CSS + store | **0** | Ölü değişken; ikincil renk yalnız `Layout.tsx:366`'da store değerinden satır-içi stille kullanılıyor |
| `--theme-glow` | 5 tema × CSS + store + keyframe | **0** (CSS: gövde gradyanı) | Ayrıca `subtleRgbGlow` animasyonu eziyor (§2) |
| `--theme-shadow` | 5 tema × CSS + store | **0** | Ölü değişken; `.neo-shadow` gölgeyi accent'ten yeniden hesaplıyor |

**Çift kaynak sürüklenmesi:** Tema değerleri hem `index.css`'teki
`html[data-time-theme=...]` bloklarında hem `useThemeStore.ts`
`THEME_CONFIGS` içinde tanımlı. Vurgu hex'leri aynı; **glow alfasında
fark var**:

| Tema | CSS (`index.css`) | Store (`useThemeStore.ts`) |
|---|---|---|
| dawn | 0.35 | 0.28 |
| noon | 0.28 | 0.28 |
| twilight | 0.35 | 0.32 |
| midnight | 0.35 | 0.30 |
| light | 0.08 | 0.08 |

Satır-içi stil (store) stil sayfasını ezdiği için çalışma anında store
değerleri geçerli; CSS değerleri yalnız ilk boyamayı (JS çalışmadan önce)
belirliyor. Sayılar bugün aynı görünse de iki kaynak tek gerçeği
yaşatmıyor — yeni tema eklemek iki dosya ister.

---

## 2. Tema Sistemlerinin İlişkisi

Üç ayrı "tema/ortam" mekanizması yan yana yaşıyor; birbirleriyle temasları
neredeyse yok:

1. **`data-time-theme` + `--theme-*`** (renk vurgusu): 5 değer
   (dawn/noon/twilight/midnight/light). Store, özniteliği hem `<html>` hem
   `<body>` üzerine yazıyor (`useThemeStore.ts:104-105`), CSS değişkenlerini
   de satır-içi stille eziyor (107-110). CSS tarafında seçicilerin tamamı
   `html[data-time-theme=...]` biçiminde; `<body>`'ye özel tek kural,
   ışık temasında animasyonu kapatan satırdır (bkz. §5).
   **Etki alanı dar:** Değişkenler pratikte yalnız `.neo-shadow` gölge
   rengini, odak halkasını, gövde gradyanını ve birkaç satır-içi stili
   (Layout marka kutusu, `getReadableTextColor` deseni) değiştiriyor.
   Sabit sınıflar (`bg-rose-600` 89 statik kullanım, `bg-amber-400` 147)
   temayı izlemediği için sabah/akşam/gece CSS'inde arayüzün baskın rengi
   aynı kalıyor — zaman teması, kullanıcının gördüğü sistemde ince bir
   gölge ışımasından ibaret.
2. **`data-ambience`** (mevsim/hava): `SeasonalAmbience.tsx:596-608`,
   `<html>`'e `sezon-faz-mod[-reduced][-wx-...]` yazıyor. Yorum satırının
   kendisi söylüyor: "QA özniteliği". `src` içinde `[data-ambience]`
   seçicisiyle CSS kuralı **yok** (yalnız yazım noktaları var); değer bir
   görsel token taşımıyor, test/gözlem amaçlı. `AmbienceControl` ve
   `SeasonalAmbience` dosyalarının hiçbirinde `--theme` başvurusu yok —
   dekoratif kanvas sistemi, zaman-tema sisteminden tamamen bağımsız.
   İsim benzerliği ("ambience" vs "time-theme") yeni gelen için kafa
   karışıklığı riski taşıyor (Düşük, T8).
3. **`subtleRgbGlow` animasyonu**: Koyu temalarda gövde ışımasını 28
   saniyelik döngüde rose→purple→cyan→emerald arasında gezdiriyor
   (`index.css:128-144`, `--theme-glow` 0.22 alfa). CSS animasyonları
   satır-içi stilleri de ezdiği için tema glow'u koyu temalarda fiilen
   çalışmıyor; ortam ışıması vurgu renginden bağımsız dönüyor. Işık
   temasında animasyon kapatılıyor (146-148) — tutarlı tek nokta bu.

**Sonuç:** Token sistemi var ama tüketimi yok denecek kadar az. Sistemin
gerçek paleti Tailwind sınıflarında yaşıyor; `--theme-*` üzerine kurulu
semantik bir katman (örn. `bg-accent` eşlemesi) mevcut değil.

---

## 3. Gölge Envanteri

| Desen | Statik kullanım / dosya | Ham metin (components+pages) |
|---|---|---|
| `neo-shadow` (4px accent) | 166 / 57 | — |
| `neo-shadow-white` (4px beyaz) | 216 / 69 | — |
| Ad-hoc `shadow-[...]` toplamı | 52 / 28 (14 farklı değer) | 91 (components 64 + pages 27) |
| ↳ `shadow-[2px_2px_0px_0px_#000]` | — | 31 (comp 25 + sayfa 6) |
| ↳ `shadow-[2px_2px_0px_0px_#fff]` | — | 20 (comp 13 + sayfa 7) |
| ↳ `shadow-[3px_3px_0px_0px_#000]` | — | 7 (comp 6 + sayfa 1) |
| ↳ 1px / 4px / 6px / 8px / renkli / rgba | — | ~28 |
| `shadow-lg` / `shadow-2xl` | 1 / 2 | 3 |
| `shadow-sm` / `md` / `xl` / `inner` | **0** | 0 |
| `hover:shadow-none` | 17 / 8 | — |
| `active:shadow-none` | 0 | 0 |
| `drop-shadow` | 2 / 2 | — |
| Satır-içi `boxShadow` | 2 (dosya metni) | 2 |

Değerlendirme:

- Yükselti skalası (sm→2xl) bilinçli olarak terk edilmiş; sert offset
  gölge tek dil. Bu tutarlı ve kimlikli — korunmalı.
- Ad-hoc gölgelerin ~%64'ü (58/91) üç mikro değerde toplanıyor; bunlar
  yeni çekilen `neo-shadow-2/3-*` sınıflarının konusu (§8). Kalanlar
  bilinçli tekil: accent renkli 2px gölgeler (sayfalarda `#e11d48` ×2,
  `#a855f7`, `#10b981`, `#ef4444` — vurguyu değişkene bağlamak tema
  davranışını değiştirirdi, bırakıldı), 6px/8px hero gölgeleri, rgba'lı
  yumuşak gölgeler.
- **Ölü çakışma:** İki popover (`AmbienceControl.tsx:778`,
  `ThemeSwitcher.tsx:94`) `shadow-2xl` + `neo-shadow-white` taşıyor.
  Üretim CSS'inde elle yazılmış `.neo-shadow-white` kuralı üretilmiş
  yardımcı sınıflardan sonra geldiği için **neo gölge kazanıyor,
  `shadow-2xl` ölü** — iki popover da yanlışlıkla doğru görünüyor.
  Bu iki öğe yüzey çekmesinin dışında bırakıldı (§8, gerekçesiyle).
- **Tanımsız sınıflar:** `neo-shadow-sm` (`RecentActivityFeed.tsx:193`)
  CSS'te hiç tanımlı değildi — gölge render edilmiyordu (bu geçişte
  kaldırıldı). `pages/TextAdventure.tsx:258`'daki `neo-shadow-rose` da
  tanımsız; sayfa kapsamı dışında olduğu için dokunulmadı (T4 notu).

---

## 4. Border Envanteri

| Kalınlık | Statik kullanım / dosya | Gözlenen rol |
|---|---|---|
| `border` (1px) | 338 / 77 | Hairline ayraçlar (`border-white/20`), yoğun liste içi öğeler, küçük çipler |
| `border-2` | 659 / 99 | Kontroller (buton, input), çipler, iç paneller |
| `border-4` | 281 / 82 | Kart/modal dış yüzeyi, hero eylemler, görsel çerçeveler |
| Yönsel yalın (`border-b` vb.) | 52 / 39 | Bölüm ayraçları |
| Yönsel `-2` / `-4` | 110 / 56 · 82 / 54 | Liste/modal iç ayraçları |
| `rounded-*` (md…full) | 32 / 19 | Avatar/nokta halkaları (`rounded-full`) istisnası dışında köşe keskin |

Kural eğilimi okunabiliyor (dış yüzey 4, kontrol 2, çizgi 1) ama aynı
rolde sapmalar var:

- **Aynı kart içinde üç kalınlık:** `AnimeCard.tsx` — kart `border-4`
  (64), görsel alt kenarı `border-b-4` (66), skor rozeti `border-2`
  (87), ekle butonu `border-2` (103), tür çipi yalın `border` (122).
  Tek bileşende kuralın tamamı aynı anda ihlal/uygulama tartışmasına açık.
- **Butonlarda ikiye bölünmüş kural:** Statik butonların 124'ü
  `border-2`, 27'si `border-4` taşıyor; `border-4` örnekleri ağırlıklı
  kimlik-doğrulama/akış sonu birincil eylemleri (`AuthModal.tsx:204,239,252,444`,
  `DailyPollModal.tsx:300,390`). Aynı hiyerarşi seviyesindeki eylem bazen
  2px bazen 4px çerçeveli.
- **Panel rolünde bölünme:** Modal dışı bilgi panelleri
  `bg-black border-2 border-white/20 p-4` desenini de (tam tekrar ×4),
  `bg-neutral-900 border-2 border-white p-3/p-5` desenini de taşıyor;
  yüzey çekmesine konu olan 4px'li kart ailesinden ayrı ikinci bir panel
  ailesi yaşıyor.
- **Çiplerde ikilik:** Aynı 10px çip rolü kimi yerde `border` kimi yerde
  `border-2` (örn. `AnimeCard` tür çipi vs `RecentActivityFeed` durum
  rozetleri). 1px fark bu ölçekte görünür; çip ailesinde bilinçli seçim
  yapılmamış görünüyor.

Değerlendirme T5 (Orta) olarak derecelendirildi. Önerilen kural
§10'dadır; görsel ritmi değiştireceği için bu geçişte uygulanmadı.

---

## 5. Tipografi

### 5.1 `font-black` + `uppercase` yoğunluğu

- `font-black`: 1.409 / 110 dosya; `uppercase`: 1.616 / 111 dosya;
  **ikisi aynı öğede: 1.228** — statik className'lerin %26'sı. Ağırlık
  fiilen ikili (700/900); `font-extrabold` 6 artık kullanım.
- Bu yoğunluk kimliğin parçası (neo-brutalist ses) ama **vurgu kanallarını
  tekleştiriyor**: bölüm başlığı, buton etiketi, çip, istatistik değeri,
  zaman damgası aynı ağırlık ve aynı harf biçimiyle yazılıyor; fark yalnız
  boyut + renkten geliyor. `tracking-widest` 368, `tracking-wider` 343,
  `tracking-tight` 108 kullanım da aynı düzleştirici etkiyi büyütüyor.

### 5.2 Başlık ölçekleri

Statik taramada yakalanan başlık etiketleri:

| Etiket | Sayı | Baskın boyut kalıpları |
|---|---|---|
| `<h1>` | 28 | `text-3xl` (11, tamamı `text-white`), `text-4xl` (6), `text-2xl` (3), `text-5xl` (2), `text-6xl` (1) |
| `<h2>` | 102 | `text-2xl` (12), `text-lg` (12), `text-xl` (10), `text-3xl` (10), `text-sm` (23'e yakın toplam), `text-[10px]` (5) |
| `<h3>` | 91 | `text-xl` (16), `text-lg` (10), `text-sm` (15'e yakın), `text-xs` (6) |

Okuma:

- **Sayfa `<h1>`'lerinde baskın kahraman deseni tutarlı:**
  `text-3xl md:text-5xl font-black ... uppercase` kalıbı
  (`AiringCalendar.tsx:208`, `AniSyncDle.tsx:355`, `IconicScenes.tsx:141`,
  `MusicQuiz.tsx:488`, `AnimeLifeSim.tsx:792` …). Sapmalar tekil sayfalarda:
  `Home.tsx:250` düz `text-4xl`, `Onboarding.tsx:146` `text-6xl xl:text-7xl`
  (hero sayfası, kabul edilebilir istisna), Layout marka başlığı
  `text-2xl` / mobilde `text-lg sm:text-xl`.
- **Asıl düzleşme `<h2>`/`<h3>`'te:** Aynı anlamsal seviye 30px başlığa da
  10px etikete de kullanılıyor (`text-[10px]`'li `<h2>` ×5 — bunlar görsel
  eyebrow rolünün semantik etikete yüklenmesi). Boyut, anlamsal seviyeden
  çok karta/moda konumuna göre seçiliyor; ölçek tablosu olarak okunacak
  bir sistem yok. (Marka/medya başlıklarındaki çoklu h1 sorunu ayrıca
  04 raporu A10'da.)

### 5.3 Mikro metin (9–11px) yoğunluğu

| Boyut | Statik kullanım / dosya |
|---|---|
| `text-[9px]` | 187 / 56 |
| `text-[10px]` | 463 / 95 |
| `text-[11px]` | 149 / 64 |
| **Toplam 9–11px** | **799** (statik dizilerin %17'si) |
| … + `text-neutral-500` | 124 öğe |
| … + neutral/gray/zinc/slate 400–600 | 338 öğe |

04 raporu A7 ile aynı köke işaret ediyor: 9–10px + `neutral-500`
birleşimi WCAG normal metin oranında (4.30:1, zemin `#050505`) sınırda
kalıyor; yarı saydam `bg-black/80` zeminler oranı daha da düşürüyor.
Sayfalarda en belirgin tam-tekrar desen
`text-[9px] font-black text-neutral-500 uppercase block` (×11, eyebrow
rolünde) — kontrastı en zayıf kombinasyonun en standart etiket olması
ayrı bir bulgu (T3). Bu geçişte renkler değiştirilmedi; gerekçesi §8/§9.

---

## 6. Desen Envanteri (varyasyon sayıları)

Desen = anlamlı sınıf alt-kümesi. "Varyasyon" = farklı tam className
dizisi sayısı. Sayılar statik taramadandır (aksi belirtilmedikçe).

### 6.1 Kart / yüzey

| Yüzey ailesi | Tanım | components | pages |
|---|---|---|---|
| Koyu kart | `{bg-black, border-4, border-white, neo-shadow-white}` alt-kümesi | 20 | 21 |
| Açık kart | `{bg-white, border-4, border-black}` alt-kümesi | 38 | 28 |
| 4px + `neo-shadow-white` | herhangi zemin | 55 | 75 |
| 4px + `neo-shadow` | herhangi zemin | 58 | 39 |

Koyu/açık yüzey çifti kuralı görsel olarak tutarlı: koyu yüzeyde beyaz
çerçeve + beyaz gölge, açık yüzeyde siyah çerçeve + accent gölge. Ancak
aynı rolün soluk varyantları da yaşıyor (`bg-neutral-950/900`,
`border-white/20`'li paneller, §4). Modal iç panellerinin çekirdeği bu
geçişte `neo-surface-*` oldu (§8); sayfalar ve soluk varyantlar kaldı.

### 6.2 Buton

- Statik sınıflı `<button>`: **198**, farklı tam dizi: **178** (%90
  benzersiz; ≥2 kez tekrarlanan yalnız 18 dizi / 38 öğe). En sık tam
  tekrar 3 kez (beyaz zeminli bir birincil desen).
- Ortak taban token'ları: `font-black` 147/198, `uppercase` 139,
  `border-2` 124, `min-h-[44px]` 100, `bg-black` 39, `neo-shadow-white`
  39, `bg-white` 33, `bg-amber-400` 28, `border-4` 27, `neo-shadow` 18,
  `bg-rose-600` **yalnız 12**.
- Yorum: Buton sistemi bileşen ya da ortak sınıf olarak **yaşamıyor**;
  her buton yerinde monte edilmiş. Ortaya çıkan konvansiyon (44px taban,
  2px çerçeve, black+uppercase etiket, yüzey rengine göre beyaz/siyah
  gölge) tutarlı sayılabilir ama varyant API'si (birincil/ikincil/hayalet)
  yok — birincil eylemin rengi rose, amber, beyaz ve siyah arasında
  bağlama göre değişiyor (örn. `bg-rose-600` butonlarda 12/198).

### 6.3 Rozet / çip

- `border-2 + font-black + px-*` (çip gövdesi): **218 öğe, 206 farklı
  dizi** — neredeyse sıfır birebir tekrar.
- Tipografi çekirdeği `{text-[10px], font-black, uppercase, px-2,
  py-0.5}`: components 38, pages 15 (katı alt-küme; başka boyut/padding
  token'ı içermeyenler).
- **Gizli kural var:** Çip, ev sahibi yüzeye göre karşıt kenarlık/gölge
  alıyor — koyu zeminde `border-white` + 2px beyaz gölge roz zeminde
  `border-black` + 2px siyah gölge (örn. `AnimeCard.tsx:122` tür çipi,
  `AIRecommendationsSection.tsx:199/246` çifti). Kural görsel olarak
  tutarlı; kod yok. Gölge kısmı bu geçişte çekildi; çipin tamamı
  (zemin/kenarlık varyantlarıyla) sonraki geçişin adayı (§9).

### 6.4 Bölüm başlığı ve modal

- Bölüm başlığı çekirdeği (`font-black + uppercase + text-2xl/3xl/4xl`):
  **73 öğe, 49 farklı dizi.** İkon+başlık+eyebrow bileşimi her sayfada
  yeniden monte ediliyor; sayfa kapsamı nedeniyle dokunulmadı.
- Modal zarfı (`fixed inset-0 … items-center justify-center`):
  **29 öğe, 19 farklı dizi.** En sık iki tam desen (`...p-4` ve
  `...p-4 bg-black/80 backdrop-blur-sm animate-in fade-in`) dörder kez;
  kayan kısım z-indeksi (z-50/z-[70]) ve animasyon varyantları. İç panel
  ise §6.1'deki yüzey kurallarına uyuyor (bu geçişte çekildi).

### 6.5 Etiket (eyebrow)

- `{text-[10px], uppercase, text-neutral-400}` alt-kümesi: components 60,
  pages 54. Bunun `font-bold`'lı katı biçimi: components 37 (bu geçişte
  `neo-eyebrow` oldu), kalanı `font-black`'li ya da 9px/`neutral-500`'lü
  varyantlar. Tam-tekrar şampiyonları parçalı: sayfalarda
  `text-[9px] font-black text-neutral-500 uppercase block` ×11.

---

## 7. Karanlık / Açık Tema Tutarlılığı

`html[data-time-theme="light"]` kurallarının kapsamı toplam **3 seçici**:

1. `color-scheme: light` (satır 124–126),
2. Açık tema bloğu (229–239): `<html>` zeminini `!important` ile beyaza,
   metni `#0f172a`'ya boyar; `--theme-accent`'i siyah yapar,
3. Animasyon kapatma (146–148): `html` **ve `body`** için.

**Sorun:** Koyu gövde kuralı `html, body { background-color:#050505 }`
satır 76–92'de ikisini birden boyuyor; açık tema bloğu yalnız `<html>`
öğesini hedefliyor. `<body>`'nin kendi `#050505` zemini (ve gradyanı)
öğenin kutusunu — `min-height:100dvh` ile görünümün tamamını — kapladığı
için sayfa zemini pratikte **koyu kalıyor**; beyaz yalnız taşma/overscroll
bölgesinde görünür. Ayrıca:

- **Bütün yüzeyler literal koyu:** `bg-black` 408, `bg-neutral-900/950`
  262 (statik, bileşen+sayfa ham) kullanım; Layout iskeleti tamamen koyu
  (`bg-black/85` kenar çubuğu `Layout.tsx:327`, `bg-black/90` üst barlar
  423/578, `bg-black` mobil nav 731). Açık temada da aynı — yüzeyler
  inversiyon görmüyor.
- **Sayfa düzeyi metinler koyu varsayıyor:** `text-white` 790 statik
  öğe; sayfa başlıklarının 18'i `<h1 class="... text-white">`
  (`Home.tsx:250`, `AiringCalendar.tsx:208`, `Lists.tsx:266` …) doğrudan
  gövde zemini üzerinde. Bu başlıklar bugün yalnızca gövde koyu kaldığı
  için okunabiliyor.
- **Beyaz gölge/çizgiler açık zeminde kaybolur:** `bg-white` +
  `neo-shadow-white` öğeleri 17 (components; örn. `AnimeCard.tsx:87,103`,
  `EditProfileModal.tsx:112`, `FeedPost.tsx:215,230`);
  `border-white/20` components'ta 178 statik öğe. Açık tema gerçekte
  uygulansa bunların hiçbiri görünmez olurdu.
- **Kırılgan denge:** `<body>`'yi beyaza çeviren tek satırlık CSS
  "düzeltmesi" tek başına uygulanırsa yukarıdaki 18 h1 ve yüzlerce
  `text-white` öğesi beyaz üzerinde beyaz kalırdı. Bu yüzden açık tema
  bu geçişte **bilerek çevirilmedi** (§9) — önce semantik yüzey/metin
  token'larına geçiş gerekir; `neo-surface-*` sınıfları bu yolun ilk
  adımıdır ancak tek başına yeterli değildir.

Özetle bugünkü durum: "Yüksek Kontrast Işık" seçimi, koyu arayüz +
siyah vurgu + beyaz overscroll sunuyor. Kullanıcı hatası doğurmuyor
(çünkü gövde koyu kaldı) ama tema adı ile işlevi uyumsuz (T1, Yüksek).

---

## 8. Yapılan Tutarlılık Düzeltmeleri

İlke: **Yalnızca piksel-birebir sınıf çekmeleri.** Her yeni sınıf eski
token grubunun hesaplanan değerleriyle aynı CSS'i üretiyor; davranış,
veri akışı ve yerleşim değişmiyor. Kapsam yalnız `src/components/**` +
`src/index.css`; sayfalara dokunulmadı.

### 8.1 Yeni CSS sınıfları (`src/index.css`, `.neo-shadow`'un hemen öncesi)

```css
.neo-shadow-2-black  { box-shadow: 2px 2px 0px 0px #000; }
.neo-shadow-2-white  { box-shadow: 2px 2px 0px 0px #fff; }
.neo-shadow-3-black  { box-shadow: 3px 3px 0px 0px #000; }
.neo-surface-dark    { background-color:#000; border:4px solid #fff;
                       box-shadow:4px 4px 0px 0px #fff; }
.neo-surface-light   { background-color:#fff; border:4px solid #000;
                       box-shadow:4px 4px 0px 0px var(--theme-accent,#e11d48); }
.neo-eyebrow         { font-size:10px; font-weight:700;
                       color:var(--color-neutral-400,#a3a3a3);
                       text-transform:uppercase; }
```

**Sıralama kararı (önemli):** Mikro-gölge kuralları bilinçli olarak
`.neo-shadow`/`.neo-shadow-white` kurallarından **önce** tanımlandı.
Bazı öğeler eskiden hem `neo-shadow(-white)` hem ad-hoc mikro gölge
taşıyordu (örn. `UnifiedRecommendationHub.tsx:151`,
`AnimeCommunityReviews.tsx:257`, `TasteProfileSurveyModal.tsx:538`,
`AIRecommendationsSection.tsx:214`); üretim CSS'inde elle yazılmış neo
kuralları üretilmiş yardımcı sınıflardan sonra geldiği için 4px'lik neo
gölge kazanıyordu. Yeni sınıfların sırası bu davranışı koruyor —
değiştirilen öğelerde görsel çıktı aynı. (Üretim CSS'inde doğrulandı:
`.neo-shadow-2-black` … `.neo-eyebrow` … `.neo-shadow` …
`.neo-shadow-white` sırası.)

### 8.2 Önce / sonra

| # | Öğe | Önce | Sonra | Sayı |
|---|---|---|---|---|
| F1 | Mikro gölge (çip/buton içi) | `shadow-[2px_2px_0px_0px_#000]` | `neo-shadow-2-black` | 25 |
| F1 | Mikro gölge (koyu zemin) | `shadow-[2px_2px_0px_0px_#fff]` | `neo-shadow-2-white` | 13 |
| F1 | Mikro gölge (kart içi) | `shadow-[3px_3px_0px_0px_#000]` | `neo-shadow-3-black` | 6 |
| F2 | Koyu yüzey (modal/kart/input) | `bg-black border-4 border-white neo-shadow-white` | `neo-surface-dark` | 18 |
| F2 | Açık yüzey (modal/kart/input/buton) | `bg-white border-4 border-black neo-shadow` | `neo-surface-light` | 30 |
| F3 | Bölüm etiketi | `text-[10px] font-bold text-neutral-400 uppercase` | `neo-eyebrow` | 37 |
| F4 | Ölü sınıf | `neo-shadow-sm` (tanımsız) | kaldırıldı | 1 |

- **F1 (44):** Yalnız aynı dizi içinde başka bir gölge yardımcı sınıfı
  (`shadow-2xl` vb.) taşıyan öğeler dışlandı; `cn()`/ternary içindeki
  diziler dahil tüm örnekler kapsandı. 1px/4px/6px/8px/accent-renkli
  ad-hoc gölgeler bilinçli olarak bırakıldı (tekil ölçüler/renkler).
- **F2 (48):** Kriter katı tutuldu: dizi, dört token'ın aynen
  üst-kümesi olmalı; aynı dizide başka bir **temel** `bg-*`/`border*`/
  `shadow*` token'ı ya da duyarlı (sm:/md:…) zemin/kenarlık/gölge token'ı
  bulunmamalı. `hover:`/`focus:`/`group-hover:` varyantları (özel
  özgüllükleri gereği taban değerini ancak kendi durumunda ezer) engel
  sayılmadı. İki aday dışlandı: `AmbienceControl.tsx:778` ve
  `ThemeSwitcher.tsx:94` (`shadow-2xl` aynı öğede; hangisinin kazandığı
  sıralamaya bağlı — piksel-birebir ilkesini bozmak istemedik).
- **F3 (37):** Katı alt-küme: dizide başka boyut, ağırlık ya da metin
  rengi token'ı bulunmayan öğeler. `tracking-wider/widest`, `mt-*`,
  `leading-*` gibi zararsız token'lar yerinde kaldı. `font-black`'li ve
  9px/`neutral-500`'lü etiket varyantları (renk/boyut değişimi gerektirdi)
  bırakıldı — §9.
- **F4 (1):** `neo-shadow-sm` tanımsız olduğu için öğe zaten gölgesiz
  render ediliyordu; kardeş rozetlerin beşinde de gölge sınıfı yok
  (`RecentActivityFeed.tsx:193-230`). Token kaldırıldı; render çıktısı
  birebir aynı, ölü referans gitti.

### 8.3 Doğrulama sonuçları

- `npm run lint` (tsc --noEmit): **temiz**.
- Test seti (`vitest run`): **87 dosya, 882 test, tamamı geçti**.
- ESLint (dokunulan 54 bileşen dosyası): **0 hata**, 218 uyarı — uyarılar
  sınıf satırları dışındaki önceden var olan kalıplar (refs/a11y/unused
  vars).
- `vite build`: başarılı. İlk derlemede yeni CSS yorumunun içindeki
  `*/` dizisinin yorumu erken kapattığı yakalandı; yorum düzeltildi ve
  derleme tekrarlanıp üretim CSS'inde yeni sınıfların varlığı/sırası
  doğrulandı (bkz. §8.1).

---

## 9. Bilerek Bırakılanlar ve Gerekçeleri

| Konu | Durum | Gerekçe / sonraki adım |
|---|---|---|
| Sayfalardaki aynı desenler (yüzey koyu 21 / açık 28; mikro gölge 14; 9px/500 etiket ×11 tam tekrar; çevrelenmiş bölüm başlıkları) | Bırakıldı | Sahiplik: sayfalar başka ajanın alanı. Yeni sınıflar hazır; sayfa geçişi aynı kriterle mekanik tekrarlanabilir. |
| Buton bileşeni / ortak buton sınıfı | Bırakıldı | 198 butonda 178 benzersiz dizi; ortak sınıf padding/radius/durum birleşimlerini değiştirebilirdi. Önce varyant API'si kararı (birincil/ikincil/hayalet) gerekir — sınıf çekmesi değil, bileşen tasarımı. Ortaya çıkan konvansiyon §6.2'de dokümante edildi. |
| Çip gövdesi (`neo-chip` tabanı) | Bırakıldı | Tipografi çekirdeğinin katı alt-kümesi components'ta 38 öğede hazır. Bu geçişte 3 desen sınırı içinde eyebrow öncelendi; çip tabanı bir sonraki geçişin ilk adayı (zemin/kenarlık, ev sahibi yüzeyden geldiği için ayrı bırakılmalı). |
| Açık temanın gerçekten açılması (gövde beyaza çevirme) | Bırakıldı | Tek başına çevirmek `text-white` başlıkları (18 h1 dahil, 790 öğe) görünmez yapar. Önce semantik yüzey/metin token'larına geçiş (§10-2) gerekir. |
| 9px / `neutral-500` etiketlerin `neutral-400`'e yükseltilmesi (04-A7) | Bırakıldı | Görseli değiştirir (renk açılır, 9→10px, black→bold). Piksel-birebir ilkesi gereği bu geçişte yapılmadı; `neo-eyebrow` göç yolu hazır, erişilebilirlik geçişi olarak ayrıca onaylanmalı. |
| Border kalınlığı normalizasyonu (1/2/4) | Bırakıldı | Önerilen kural §10-3'te; her öğede görsel ritim değişimi yaratır, ürün kararı gerekir. |
| Vurgu renginin token'a bağlanması (`bg-rose-600` → accent) | Bırakıldı | Kontrast çözümü (`getReadableTextColor` deseni) sınıf katmanında yok; yanlış yapılırsa metin okunabilirliği bozulur. Tasarım kararı gerekir (§10-1). |
| `neo-shadow-rose` (sayfa, `TextAdventure.tsx:258`) | Bırakıldı | Tanımsız sınıf; sayfa sahipliği. Noon temasında `.neo-shadow` zaten rose accent üretiyor — sayfa geçişinde silinmeli ya da tanımlanmalı. |
| `shadow-2xl` + `neo-shadow-white` popoverları (2 öğe) | Bırakıldı | Kazanan sıralamaya bağlı; F2 dışı tutuldu. Karar: popover `neo-shadow-white` tek gölgeyle yaşayacaksa `shadow-2xl` silinmeli (görsel değişmez); tersi isteniyorsa sınıf sırası değişmeli. |
| Accent-renkli ad-hoc gölgeler (`2px #f59e0b/#e11d48/...`, 6px/8px hero gölgeleri, 1px gölgeler) | Bırakıldı | Renkleri tema değişkenine bağlamak görsel davranışı değiştirirdi; tekil ölçüler standartlaşmaya aday değil. |
| `touch-target` sınıfının standartlaştırılması (04-A6) | Bırakıldı | Yerleşim/davranışa dokunur, ölçüm gerektirir; bu geçişin piksel-birebir ilkesi dışında. |
| Keyfî renkler (`bg-[#f7f1e3]` ×2, `bg-[#0b0b0b]` ×1) | Bırakıldı | Bilinçli tekil tonlar; token'a taşımak bu aşamada değer üretmez. |
| Ölü CSS değişkenleri (`--theme-secondary`, `--theme-shadow`) | Bırakıldı | Silmek başka dosyaların (store) yazımlarıyla birlikte koordinasyon ister; zararsız, yalnız bakım borcu (T8). |

---

## 10. Bulgular (seviyeli) ve Sonraki Geçiş Önerileri

### T1 — Yüksek: Açık tema işlevsiz (bkz. §7)

"Light" seçimi koyu arayüzü koruyor; gövde zemini çevirilmediği için
kullanıcı açık tema beklerken koyu tema görüyor. Bugün erişilebilirlik
kırılmıyor — kırılmama sebebi gövdenin yanlışlıkla koyu kalması.

**Öneri (faz 2):** Önce yüzey/metin token'ları semantikleştirilmeli
(`neo-surface-*` bu adımın çekirdeği; sayfa yüzeyleri ve `text-white`
başlık desenleri dahil), ancak ondan sonra gövde beyaza çevrilmeli.
Ara adım olarak tema adı/vaadi dürüstleştirilebilir.

### T2 — Orta-Yüksek: Vurgu token'ı baypas, çift kaynak drift (bkz. §1.3, §2)

`--theme-accent` TSX'te 3 tüketim; sabit rose/amber/cyan sınıfları
temayı izlemiyor — 5 temanın ayırt edilebilir etkisi yalnız gölge/ışıma.
Glow alfalarında CSS/store farkı (0.35'e karşı 0.28…) iki kaynağın
sürüklenmekte olduğunu gösteriyor.

**Öneri:** Tek kaynak (`useThemeStore` CSS değişkenlerini de yazıyor —
CSS blokları yalnız ilk-boyama yedeği kalmalı ya da tamamen silinmeli);
ikincil adımda birincil eylem rengi için accent eşlemesi (Tailwind
`@theme` renk değişkeni ya da `bg-(--theme-accent)` sözdizimi) + mevcut
`getReadableTextColor` deseninin sınıf katmanına taşınması.

### T3 — Orta: Mikro metin + neutral-500 kontrastı (04-A7 ile aynı kök)

9–11px 799 statik öğe; `neutral-500`'lü 124 öğede oran 4.30:1 (AA normal
metinde kalır). En standart sayfa etiketi deseni (`text-[9px] …
text-neutral-500` ×11) tam bu kombinasyonda.

**Öneri:** 10px altı metinde `neutral-500`'ü yasakla, tabanı
`neutral-400`'e çek. `neo-eyebrow` bu göçün aracı; `font-black`'li ve
9px'li varyantlar için boyut/ağırlık kararı verip tek etikete indir.

### T4 — Orta: Gölge sisteminde üç katman + ölü/tanımsız sınıflar

Neo sınıfları (382), ad-hoc değerler (91 ham) ve ölü `shadow-2xl`
çakışması (2) yan yana yaşıyor; `neo-shadow-sm` bu geçişte kaldırıldı,
`neo-shadow-rose` sayfada tanımsız duruyor.

**Öneri:** Bu geçiş sonrası components'ta kalan ad-hoc gölgeler için
karar tablosu (1px/6px/8px/accent-renkli tekiller korunacak mı?).
Popover'larda ölü `shadow-2xl` silinmeli.

### T5 — Orta: Border kalınlığı yarı-disiplinli (bkz. §4)

Dış yüzey 4 / kontrol 2 / çizgi 1 eğilimi var; aynı rolde sapmalar
(buton 124'e 27, çip 1px/2px ikiliği, `AnimeCard` içi üçlü karışım)
ritmi bozuyor.

**Öneri (kural önerisi):** Dış yüzey ve birincil akış sonu eylemi = 4;
ikincil kontrol, çip, iç panel = 2; ayraç = 1 (yalnız `white/20`
ailesinde). Çiplerde tek kalınlık seçilmeli (2 önerilir; 10px metinde
1px çerçeve gürültü üretiyor).

### T6 — Düşük-Orta: Başlık hiyerarşisi düzleşmiş (bkz. §5)

Sayfa `<h1>` kahraman deseni tutarlı; sorun `<h2>`/`<h3>`'ün 10px etikete
kadar inmesi ve `font-black uppercase` yoğunluğunun (1.228 öğe) vurguyu
tek kanala indirmesi.

**Öneri:** Eyebrow rolü anlamsal başlıktan ayrılmalı (div/span +
`neo-eyebrow`); h2/h3 için ikişer kademelik boyut tavanı tanımlanmalı.

### T7 — Düşük: Buton sistemi yok, konvansiyon var (bkz. §6.2)

198 butonda 178 benzersiz dizi. Ortak taban token'ları yüksek oranda
aynı; fark, zemin/kenarlık/gölge üçlüsünde (ev sahibi yüzeye göre
değişiyor — çip kuralındaki gibi inmeli kural aslında tutarlı, kod yok).

**Öneri:** Varyantlı `<Button>` bileşeni (birincil=accent, ikincil=beyaz
yüzey, hayalet=yalnız kenarlık) + mevcut `neo-surface-*`/`neo-eyebrow`
sınıflarıyla aynı faydanın butona uzatılması. Bu, sınıf çekmesinden
büyük bir iş; ayrı görev olarak açılmalı.

### T8 — Düşük: Ortam sistemleri ve ölü değişkenler

`data-ambience` görsel token taşımıyor (doğru kullanım, ama isim
tema sanılabilir); `subtleRgbGlow` tema glow'unu eziyor; `--theme-secondary`
ve `--theme-shadow` CSS garantisi görmeden tanımlı, tüketicisiz.
Ayrıca `touch-target` tanımı duruyor ama benimsenmesi düşük (04-A6:
7 kullanım / 3 dosya) — ya standartlaştırılmalı ya da silinmeli.

**Öneri:** Ölü değişkenler store yazımlarıyla birlikte temizlensin;
glow animasyonunun tema vurgusuyla ilişkisi dokümante edilsin (bilinçli
"ortam döngüsü" mü, yoksa tema glow'u mu kazanmalı?).

### Güçlü yanlar (korunmalı)

1. **Palet disiplini:** Renklerin %90'ı üç ailede; keyfî hex sınıfı 3.
2. **Neo gölge dili:** Yükselti skalası yok, sert offset her yüzeyde aynı
   dilde — `hover:shadow-none` basma hissiyle birlikte (17 kullanım) ve
   `translate` eşleşmesiyle (`AuthModal` deseni).
3. **Yüzey karşıtlığı kuralı:** Koyu zeminde beyaz kenarlık/gölge, açık
   zeminde siyah kenarlık + accent gölge — çip ve kartlarda tutarlı.
4. **Keskin köşe:** `rounded-*` yalnız avatar/nokta halkalarında (32);
   brutalist karakter sınıf düzeyinde korunmuş.
5. **Tipografi token'ları:** Font ikilisi `@theme`'de tanımlı, `font-mono`
   kullanımı yapılandırılmış (151).
6. **Erişilebilirlik iskeleti:** `:focus-visible` global kuralı accent
   token'ından besleniyor; `prefers-reduced-motion` CSS bloğu yerinde;
   `getReadableTextColor` kontrast çözümü tekilleştirilmiş — token
   katmanı güçlendirilirse üzerinde yükselecek bir zemin var.

---

## Ek: Sayım Tablosu (özet)

| Ölçüm | Değer | Yöntem |
|---|---|---|
| Statik className dizisi (testsiz tsx) | 4.646 / 124 dosya | enterpolasyonsuz dizi |
| components / pages statik dizi | 2.778 / 1.808 | aynı |
| Renk ailesi+ton / varyantlı token | 68 / 246 | statik |
| neutral / amber / rose / emerald / cyan | 1.255 / 664 / 426 / 121 / 94 | statik |
| `neo-shadow` / `neo-shadow-white` | 166 / 57 dosya · 216 / 69 dosya | statik |
| Ad-hoc `shadow-[...]` | 52 statik · 91 ham (comp 64 + sayfa 27) | iki yöntem |
| `border` / `border-2` / `border-4` | 338 · 659 · 281 | statik |
| `font-black`+`uppercase` aynı öğe | 1.228 (%26) | statik |
| 9–11px mikro metin | 799 (187+463+149) | statik |
| … + `text-neutral-500` | 124 | statik |
| `<h1>` / `<h2>` / `<h3>` (statik sınıf) | 28 / 102 / 91 | statik |
| Statik buton / farklı dizi | 198 / 178 | statik |
| Çip gövde deseni / farklı dizi | 218 / 206 | statik |
| Bölüm başlığı çekirdeği / farklı dizi | 73 / 49 | statik |
| Modal zarfı / farklı dizi | 29 / 19 | statik |
| `--theme-accent` TSX tüketimi | 3 yer | dosya metni |
| `--theme-secondary` / `--theme-shadow` / `--theme-glow` TSX tüketimi | 0 / 0 / 0 | dosya metni |
| `[data-ambience]` CSS seçicisi | 0 | src taraması |
| Bu geçişte çekilen öğe | 130 (44+48+37+1), 54 dosya + index.css | §8 |
| Doğrulama | tsc temiz · 882/882 test · ESLint 0 hata · vite build OK | §8.3 |

*Bu rapor `docs/design/01-design-system-audit.md` kanıt dosyasıdır; kod
değişiklikleri yalnız `src/index.css` ve `src/components/**` sınıf
satırlarında, davranışa dokunulmadan yapılmıştır. Sayımlar yukarıdaki
yöntem notlarıyla birlikte okunmalıdır.*
