# 03 — Etkileşim / Hareket / Mobil UX Denetimi

- **Kapsam:** `src/` hareket envanteri (framer-motion/motion + CSS), `main.tsx`
  kök sarmalayıcısı, `Layout.tsx` navigasyon/mobil etkileşim yüzeyleri, geri
  bildirim anları (buton basışı, yükleniyor, toast), PWA/mobil kurulum durumu.
- **Bağlam:** `docs/system-analysis/04-accessibility-i18n.md` A9 (reduced-motion
  JS katmanı açık) + A6 (dokunma hedefleri) bölümleri. O raporun hareket
  bulguları bu turda kodla kapatıldı; sayılar aşağıda yeniden ölçüldü
  (tanımlı grep desenleriyle; kör noktalar §1 notunda).
- **Sahiplik sınırları:** `src/main.tsx`, `src/components/Layout.tsx` (yalnız
  navigasyon/mobil yüzeyler), `src/index.css` (yalnız reduced-motion bloğu).
  Toast/bileşen içleri ve sayfalar sahiplik dışıydı: bulgular raporlandı,
  kodlarına dokunulmadı. Yeni locale anahtarı **açılmadı** (mevcut
  `close/profile/reminders/search_placeholder` anahtarları yeniden kullanıldı;
  sayfa ajanıyla `dsn_*` çakışması yok — bkz. 02 raporu §sınır).
- **Yapılmayanlar:** Tarayıcı/cihaz oturumu yok — OS reduced-motion
  simülasyonu, 320px taşma ve klavye davranışı kod katmanından çıkarıldı,
  cihaz doğrulaması borç olarak bırakıldı (§7). Commit/push yok.

---

## Yönetici Özeti

En kritik açık kapandı: `main.tsx`'e `<MotionConfig reducedMotion="user">`
eklendi — artık işletim sistemi "hareketi azalt" tercihi hem CSS katmanını
(`index.css` bloğu) hem JS motion katmanını (transform/layout animasyonları)
kapsıyor. Mobil başlıktaki 30–36px dokunma hedefleri 44px standardına çekildi,
alt navigasyonun 320px ekran taşması giderildi, "Daha fazla" çekmecesindeki
iç içe çift kaydırma tek kaydırıcıya indi. Hareket dilinde ise tablo hâlâ
dağınık ama risksiz: açık süreler yalnız ~9 yüzeyde tanımlı, gerisi motion
varsayılanına yaslanıyor; sayfa geçişi hiç yok; modal açılışları iki katmanlı
(backdrop fade + panel scale/y) desende ama ölçek/y oranları dosyadan dosyaya
değişiyor. Toast süresi/pause, ortak yükleniyor bileşeni, PWA kurulum rehberi
ve iOS splash ekranları kalan borçlar (§7).

---

## 1. Hareket Envanteri (sayılar)

Ölçüm deseni: `src/**/*.tsx` üzerinde sayım; "dosya" = eşleşme içeren dosya
sayısı. 04 raporundaki sayılarla uyumlu (motion paketi değişmemiş), bu turda
süre/spring dağılımı eklendi.

| Ölçüm | Değer | Not |
|---|---|---|
| `motion` paketi (`package.json`) | `^12.23.24` | `framer-motion` importu **0 dosya** |
| `from 'motion/react'` importu | 44 dosya | tek import yolu — iyi disiplin |
| `<motion.` kullanımı | 79 / 41 dosya | |
| `<AnimatePresence>` açılışı | 32 / 26 dosya | `mode`: varsayılan 26, `wait` 3, `popLayout` 3 |
| `MotionConfig` (bu tur öncesi → sonrası) | 0 → 1 merkezî (`main.tsx`) | §2 |
| `useReducedMotion` | 2 satır / 1 bileşen | `FloatingReactionLayer` (04 A9'daki tek köprü; sonrası çift koruma) |
| `transition={{...}}` özniteliği | 22 / 13 dosya | çoğu backdrop/panel süreleri |
| `whileHover` / `whileTap` / `whileInView` | 2 / 0 / 0 | hover: `AnimeCard` (y−6,x−6), `Arcade` (y−4) |
| `layoutId` | 2 / 1 dosya | ikisi de `Layout.tsx` mobil nav göstergesi (paylaşımlı öğe) |
| `layout` prop'u | 5 / 3 dosya | liste yeniden sıralamaları |
| CSS `animate-spin` / `animate-pulse` / `animate-bounce` | 36/24 · 42/22 · 5/4 | reduced-motion bloğu hepsine uygulanır |
| Tailwind `duration-*` | 300×18, 500×14, 700×4, 200×3, 100×3, 1000×1, 150×1 | CSS geçiş ritmi ~300ms bandında toplanmış |

**Süre dağılımı** (yalnız motion `transition` nesnelerindeki açık `duration`):

| Süre | Sayı | Örnek |
|---|---|---|
| `0.2s` | 3 | `AnimeComments`, `AnimeNewsFeed` (+ stagger delay), `EngagementPopup` |
| `0.1s` | 1 | `FeedPost` iç panel |
| `0.15s` | 1 (+ Toast çıkışında 1) | `GlobalSearchModal`, `Toast` exit |
| `0.25s` / `0.3s` | 1 + 1 | `MediaDetail`, `RecentActivityFeed` yükseklik |
| spring `bounce:0.4, duration:0.8` | 1 | `Discover` kart çevirme |
| `2.4s easeOut` | 1 | `FloatingReactionLayer` (reaksiyon uçuşu) |

Yani **açık süre tanımlı yüzey ~9**; ger kalan ~70 `<motion.` öğesi motion'ın
varsayılan geçişine yaslanıyor. Efektif ritim bu yüzden homojen hissediyor ama
hiçbir yerde "süre standardı" yazılı değil — biri yarın varsayılanı bozsa
hiçbir test yakalamaz.

**Spring dağılımı** (açık `type:'spring'`, toplam 5):

| Ayar | Sayı | Konum |
|---|---|---|
| `stiffness:450, damping:25` (± `delay: idx…`) | 2 | `RecentActivityFeed` liste girişleri |
| `stiffness:400, damping:25` | 1 | `RecentActivityFeed` |
| `damping:30, stiffness:300` | 1 | `Layout` "Daha fazla" sheet (aşağı kaydırma hissi) |
| `bounce:0.4, duration:0.8` | 1 | `Discover` |

`ease:` açık kullanımı 4. `type:'tween'` açık kullanımı 0.

**Giriş desenleri:** `initial={{opacity:0…}}` 64, scale içeren 28, `y` içeren
44, `x` içeren 4, `exit` opacity-0 ile başlayan 46. Desen baskın biçimde
"fade + hafif yükselme/küçülme" — vestibular yük düşük, neo-brutalist dil ile
uyumlu.

### 1.1 Modal açılış desenleri tutarlılığı

Baskın desen iki katmanlı ve tutarlı: **backdrop yalnız opacity** (0→1),
**panel opacity + scale + y**. Panel varyasyonları:

| Panel deseni | Sayı/örnek |
|---|---|
| `scale:0.95, y:15–20` | çoğunluk (Auth, DailyPoll, EditProfile, AiringSchedule…) |
| `scale:0.96, y:16` | `DailyPickModal`, `HowItWorksModal` |
| `scale:0.98` | `EngagementPopup` (y:24), `GlobalSearchModal` (y:−20, üstten) |
| yalnız `scale:0.95` | `CommunityPulse`, `ErrorConsoleModal`, `ImportExportModal` |
| `scale:0.9` | `Toast`, `MyList` kartı, `Discover` şans kartı |
| yalnız opacity (panelde) | `DailyPollModal` girişleri (0.2s'lik içerik değişimi) |

Yorum: ölçek farkı (0.95 vs 0.98) gözle güç fark ediliyor ama "hangisi doğru"
bir yerde yazmıyor. Bu turda toplu süre/scale değişimi **yapılmadı** — gerekçe:
her bileşenin `AnimatePresence` çıkış senkronu (backdrop 0.15s çıkarken panel
varsayılan sürede çıkıyor) kırılgan; toplu standart ayrı bir turda, tek token
üzerinden yapılmalı (§7 P1). Reduced-motion açıkken bu farkların hepsi zaten
kapanıyor (§2), yani standart borcu yalnız "normal mod estetiği" borcu.

### 1.2 Sayfa geçişi

**Yok.** `App.tsx` `Routes` doğrudan basılıyor; `Layout` içindeki `<Outlet/>`
`location.key` ile anahtarlanmıyor, rota sarmalayan `AnimatePresence` yok.
Lazy rota ilk yüklemede `PageLoadingSkeleton` gösteriyor (chunk cache'liyken
hiçbir geçiş). Artısı: vestibular maliyet sıfır, gerisi (MotionConfig)
opacity-only sayfa fade'ini zaten güvenli kılardı. Yön hissi istenirse ayrı
turda opacity-only desen önerilir (§7 P2) — bu turda rota davranışı
değiştirilmedi.

---

## 2. MotionConfig Kararı ve Riskleri

**Eklenen** (`src/main.tsx`): `import { MotionConfig } from 'motion/react'`
ve `<HelmetProvider>` içinde, hata sınırı + `<App/>`'i saran
`<MotionConfig reducedMotion="user">`. `index.css` reduced-motion bloğunun
başına iki katmanın birbirini tamamladığını söyleyen çapraz-referans yorumu
eklendi (kod değişikliği yok — diğer ajanın tasarım bloğuyla çakışma riski
alınmadı).

**Etki:** OS tercihi `reduce` ise motion'un transform (x/y/scale/rotate) ve
layout animasyonları kapanır, **opacity geçişleri sürer**. 44 dosyada tek
noktadan OS tercihine bağlandı — 04 raporu A9'un önerisinin birebir karşılığı.
CSS katmanı eskisi gibi `index.css:241+` bloğuna tâbi (`animate-*`, gövde
ışıması `subtleRgbGlow`, radyo şeridi vb.).

**Riskler (kabul edilenler):**

1. **Geometriye dayanan desenler anında belirir.** Örn. "Daha fazla" sheet'in
   `y:'100%'` açılışı tercih açıksa transformsuz görünür. Bunu telafi için
   sheet çıkışına `opacity:0` eklendi (`Layout.tsx`): reduced modda panel
   backdrop ile senkron fade-out yapar, normal modda kayma+fade olur.
2. **`layoutId` paylaşımlı göstergesi kaymaz.** Mobil alt nav'daki accent
   gösterge (`mobile-nav-indicator`) sekme değişiminde anında atlar —
   istenen davranış.
3. **`height` animasyonları da layout sayılıp kapanabilir.** `Discover`
   filtre açılışı ve `RecentActivityFeed` genişlemesi `height:0→auto`-benzeri
   desen kullanıyor; reduced modda anında açılır. İçerik erişilebilir kalır,
   ara yükseklik ölçümüne dayanan kod bu iki desende yok (grep ile doğrulandı).
4. **Opacity-only kalan hareket bilinçli:** backdrop fade'leri sürer. Hızlı
   yanıp sönen desen yok; WCAG tarafında kabul edilebilir alt sınır.
5. **Kapsam dışı kalanlar:** canvas oyun döngüleri (`SnakeGame`,
   `BreakoutGame` — oynanış gereği istisna, "hareketi azalt" oyun içi seçeneği
   hâlâ borç), RAF tabanlı katmanlar, ve **JS `smooth` scroll**
   (`scrollIntoView/scrollBy behavior:'smooth'` 4 nokta: `ChatMessageList`,
   `TextAdventure`, `RecommendedForYouCarousel`×2) — ne CSS bloğu ne
   MotionConfig bunları kapatır (§7 P1).
6. **`FloatingReactionLayer`** `useReducedMotion()` ile katmanı zaten
   kapatıyordu; MotionConfig sonrası çift koruma zararsız (katman yine
   render edilmiyor).

**Doğrulama:** `tsc --noEmit` temiz; tam test paketi yeşil (§6); ESLint
`Layout.tsx`+`main.tsx` 0 hata. OS reduced-motion simülasyonuyla tarayıcı
doğrulaması yapılmadı — cihazda bir kez bakılması §7'de P0'dadır.

---

## 3. Mobil Navigasyon UX Bulguları

### 3.1 Alt navigasyon (5 sekme + "Daha fazla")

Yapı: 5 birincil sekme (`/`, `/discover`, `/list`, `/calendar`, `/profile`) +
"Daha fazla" düğmesi = **6 yuva**, her biri `flex-1 min-h-[56px]`.

- **Taşma riski (düzeltildi):** eski `min-w-[56px]` ile 6×56=336px > 320px
  en küçük yaygın ekran. `min-w-[44px] sm:min-w-[56px]` yapıldı; etiketlere
  `max-w-full truncate` eklendi (uzun TR etiketler taşmak yerine kısalır).
- **Aktif durum:** `layoutId` accent dolgusu + `aria-current="page"` +
  "Daha fazla" slotunda da aynı gösterge (aktif rota MORE grubundaysa).
  Gösterge `-z-10` motion div — nav `fixed z-50` stacking context içinde
  kaldığı için görünür (doğrulandı: nav arka planının üstünde, içerik altında).
  Basış geri bildirimi yoktu → `active:opacity-70` + `transition-opacity`
  (6 yuvada). Pasif ikon/etiket `neutral-500` (kontrast borcu 04 A7'de).
- **Safe-area:** nav'da `safe-area-bottom` var; yatay (yatay telefon)
  `env(safe-area-inset-left/right)` alt navda yok — landscape'de köşe yuvalar
  çentiğe binebilir (P2 notu).

### 3.2 "Daha fazla" çekmecesi (sheet)

Önceki turda dialog sözleşmesi alındı (`useDialogA11y`, `Layout.tsx:152` —
Esc/tuzak/odak iadesi/scroll-kilidi + modal kaydına yazma). Bu tur görsel/
kullanım bulguları:

- **İç içe çift kaydırma (düzeltildi):** panel `max-h-[80dvh] overflow-y-auto`
  + iç kapsayıcı `max-h-[70dvh] overflow-y-auto` aynı anda kayıyordu; mobilde
  parmak çekişi hangi katmanın kapacağına göre takılıyordu ve yapışkan başlık
  dış kaydırıcıya göre çalışıyordu. İç katmanın `max-h/overflow` kaldırıldı,
  ince scrollbar panelin kendisine taşındı.
- **Tutamaç yoktu (düzeltildi):** panel üstüne dekoratif grab-handle
  (`aria-hidden`) eklendi.
- **Aşağı çekme ile kapatma yok:** backdrop tık + X + Esc var. Swipe-down,
  iç scroll ile çeliştiği için bu turda eklenmedi — P2'de pattern kararı ile.
- İç linkler `min-h-[56px]` 2 sütun ızgara; kilit/auth rozetleri yerinde.

### 3.3 Mobil başlık dokunma hedefleri (önce → sonra)

04 raporu A6'daki mobil başlık kümesi doğrulandı ve düzeltildi:

| Öğe | Önce | Sonra |
|---|---|---|
| Arama (büyüteç) | `p-1.5` ≈32px | `touch-target` (≥44px), `active:scale-95` |
| Zil | `p-1.5`, yalnız `title` | `touch-target`, `aria-label` (sayı dahil: "Hatırlatıcılar (3)") |
| Giriş | `px-2 py-1.5 text-[10px]` ≈30px yükseklik | `min-h-[44px]` inline-flex + neo basınç deseni (§4) |
| Avatar | 36px tıklanabilir `div` | gerçek `<button>` (`aria-label` profil), 44px vuruş alanı / 36px görsel |
| Dil | `touch-target` zaten vardı | `active:scale-95` eklendi |

Kalabalık koruması: sol küme `min-w-0` + başlık `truncate`, sağ küme
`shrink-0`, aral-argeler dar ekranda `gap-1 sm:gap-2`. 320px'de unvan
kısalabilir ama vuruş alanları küçülmez.

**Kalan:** başlık hâlâ 5 öğeli kalabalık (tema <430px'de gizli, o iyi);
masaüstü sahte-arama ve masaüstü avatar `div`'leri bu turda dönüştürülmedi
(kapsam: mobil yüzeyler) — ESLint uyarıları `Layout.tsx:579,653`'te sürüyor,
P1 borcu. Dil menüsünün fare-tık overlay modeli de sürüyor (04 B7).

### 3.4 Mobil arama girişi

- Input yalnız `placeholder` ile etiketliydi → `aria-label` eklendi (mevcut
  `search_placeholder` anahtarı). Yazı boyu `text-sm` görünse de
  `index.css`'teki katmansız `input{font-size:16px}` kuralı cascade'de
  utility sınıfını yener; iOS zoom koruması çalışıyor (yorum §04 A7 ile aynı).
- Kapat (X) butonu etiketsiz + `p-2` idi → `aria-label={close}` +
  `touch-target` + `active:scale-95`.
- Sonuç satırları tıklanabilir `div` idi → gerçek `<button w-full text-left>`
  yapıldı (klavye ile seçilebilir; Enter/Esc akışı korundu).
- Kalan: sonuç listesinde ok-tuşu gezintisi yok; `autoFocus` jsx-a11y uyarısı
  sürüyor (arama açılışı odak ister — bilinçli, warn olarak bırakıldı).

### 3.5 Klavye açılınca layout kayması

`visualViewport` kullanımı kodda **0**. Kök `h-dvh` klavyeyle küçülüyor;
üstte aradığınız giriş görünür kalıyor ama sabit alt nav görsel viewport'a
göre konumlanıyor (platform farkı) ve sohbet/tam-sayfa girişleri
(sahiplik dışı bileşenler) kayabiliyor. `AuthModal`'daki
`max-h-[calc(100vh-2rem)]` dvh yerine vh kullanıyor (tutarsızlık notu).
Klavye boşluğu/fixed öğe kaldırma cihaz testi ister — P1 borcu, bu turda
kod değişmedi.

---

## 4. Geri Bildirim Anları

### 4.1 Buton basış geri bildirimi

Envanter (`active:` 68 kullanım / 44 dosya):

| Desen | Sayı | Değerlendirme |
|---|---|---|
| `active:translate-y-0.5` | 21 | baskın neo deseni; `neo-shadow` ile birlikte gölgeye gömülme hissi — tutarlı ve doğru |
| `active:translate-x-0.5 + y-0.5` | 4 | `shadow-[2px_2px_…]` / `neo-shadow-white` ile çift eksen basınç |
| `active:scale-95` / `90` / `125` | 1 + 1 + 1 | ikon butonlarında seyrek ve büyüklük uyumsuz (125 büyüyen nadir istisna) |
| `whileTap` (motion) | 0 | JS tarafında basış deseni hiç benimsenmemiş |
| `hover:scale-105/110/125` | 15/5/2 | masaüstü ağırlıklı; dokunmatikte yapışkan hover riski düşük |

Bu turda yalnız sahip olunan yüzeyler hizalandı: mobil ikon butonlarına
`transition-transform active:scale-95` (StarRating deseni), giriş butonuna
`neo-shadow-white` ile x+y `translate` (RecentActivityFeed:701 deseni, aynen),
alt nav yuvalarına `active:opacity-70`. NavLink/button içlerine `whileTap`
eklenmedi (CSS deseniyle çifte animasyon olurdu).

### 4.2 Yükleniyor göstergeleri

Üç aile yan yana yaşıyor; ortak bileşen yok (`Skeleton` kelimesi yalnız
`PageLoadingSkeleton` içinde geçiyor):

- **Spinner:** `animate-spin` 36/24 dosya, `Loader2` 46/20 — genelde rose-500,
  tema accent'i kullanılmıyor.
- **İskelet:** `animate-pulse` 42/22 dosya. `PageLoadingSkeleton` (rota
  yüklemesi: spin+pulse kartlar+alıntı) kendi başına bir desen;
  `Discover`'ın `sectionSkeleton`'ı yerel desen.
- **Metin:** `t('loading')` 15 çağrı. En iyisi `Discover`'daki sr-only
  `role="status"` (4 yer); `SocialFeedSection` görünür + status;
  `AdminPage`×3 ve `Lists` metinleri rol'süz çıplak `<p>`.

Öneri borcu (P1): tek `Spinner` + tek iskelet bloğu deseni; her yükleniyor
metnine `role="status"`. Sahiplik dışı bileşenlere bu turda dokunulmadı,
`PageLoadingSkeleton` zaten `App.tsx` Suspense + Private/AdminRoute'da ortak
— oradan başlanması en ucuz adım.

### 4.3 Toast

- **Konum:** mobilde `bottom-20` (alt nav üstü) tam genişlik, masaüstünde sağ
  alt. Mobilde safe-area inset'i hesaba katmıyor — `bottom-20`=80px, nav
  56px+inset; büyük inset'li cihazda toast nav kenarına binebilir (küçük not).
- **Süre:** her tipte sabit 3000ms (`useToastStore`), hover/odak ile
  **pause yok**, kuyruk sınırsız (çok toast üst üste birikiyor). Uzun hata
  metni 3 saniyede kayboluyor — tip bazlı süre (hata ≥5sn) + pause-on-hover
  + en fazla 3 kuyruk önerisi P1'dir. `Toast.tsx`/`useToastStore.ts` bu
  turun sahipliğinde değildi, kod değişmedi.
- **Hareket:** giriş `y:20, scale:0.9` (süre motion varsayılanı), çıkış
  `scale:0.9, duration:0.15` — asimetrik ama kısa; MotionConfig sonrası
  reduced modda yalnız opacity kalır. Kapat butonu 44px (`min-h/w-[44px]`)
  iyi, `hover:scale-110` var `active:` yok.
- Canlı bölge notu (kapsayıcı `role=status` + hata iç öğede `role=alert`
  iç içe) 04 raporu A8'de; bu turda değişmedi.

---

## 5. PWA / Mobil Kurulum Anı (denetim; kod değişikliği yok)

**Mevcut:** `public/manifest.webmanifest` eksiksiz bir iskelet taşıyor —
`id`, `name`/`short_name`, `display:standalone` (+`minimal-ui` fallback),
`orientation:portrait-primary`, `background_color:#000000`,
`theme_color:#050505`, 4 shortcut (Keşfet/Rafım/Takvim/Arcade). İkonlar yerinde
ve geçerli dosyalar: `icon-192.png` (2,3KB), `icon-512.png` (6,1KB),
`icon-maskable-512.png` (6,0KB), `apple-touch-icon.png` (1,9KB).
`index.html`'de manifest linki, apple meta'ları, `theme-color:#000000` var.
Service worker yalnız production web'de kaydoluyor (`main.tsx:40+`),
precache: shell + manifest + iki ikon.

**Eksikler / borçlar:**

1. **Kurulum rehberi/`beforeinstallprompt` yok** (kodda 0 eşleşme). Android'de
   kullanıcı tarayıcı menüsüne, **iOS'ta hiçbir yol tarifine** sahip değil —
   "Ana ekrana ekle" adımlarını gösteren küçük bir rehber (sonraki tur,
   `dsn_` anahtarlarıyla) en büyük PWA borcu.
2. **iOS splash ekranları yok** (`apple-touch-startup-image` seti tanımsız);
   iOS standalone açılışı siyah ekran gecikmesi yaşar.
3. **Manifest dili sabit Türkçe:** `lang:"tr"`, name/description/shortcut'lar
   Türkçe — EN/JA/FR kullanıcı kurulumda Türkçe isim görür.
4. `screenshots` alanı yok (Android zengin yükleme kartı boş kalır);
   shortcut'larda `icons` yok.
5. `theme_color` uyumsuzluğu: manifest `#050505` vs `index.html` `#000000`
   (kozmetik, tek değerde birleştirilmeli).
6. Kurulum uygunluğu (Chrome) için 192+512 ikon yeterliliği sağlanıyor;
   maskable ayrı girdide tanımlı — bu kısım sağlıklı.

Asset üretimi kapsam dışı bırakıldı; bu bölüm yalnız durum tespitidir.

---

## 6. Yapılan Düzeltmeler ve Doğrulama

**Değişen dosyalar (yalnız bunlar):**

| Dosya | Değişiklik |
|---|---|
| `src/main.tsx` | `MotionConfig reducedMotion="user"` sarmalayıcısı + gerekçe yorumu |
| `src/index.css` | yalnız reduced-motion bloğu başına iki-katman çapraz referans yorumu (kural değişmedi) |
| `src/components/Layout.tsx` | mobil arama etiketi/sonuç satırı `<button>`; mobil başlık 44px hedefler + zil sayı-etiketi + avatar `<button>`; giriş butonu neo-basınç; alt nav 320px taşma + etiket kısaltma + basış opacity; "Daha fazla" tek kaydırma + tutamaç + çıkış opacity'si |

Yeni locale anahtarı eklenmedi; `docs/design/02` ile anahtar çakışması yok.
Diğer ajanların o sırada düzenlediği dosyalara (sayfalar, `index.css` tasarım
bloğu, bileşenler) dokunulmadı.

**Doğrulama sonuçları:**

- `npm.cmd run lint` (`tsc --noEmit`): **temiz**.
- `npm.cmd run test` (geniş): **87 dosya / 882 test, tamamı geçti**.
  MotionConfig için özel birim testi yok (kök sarmalayıcı; davranış
  motion'un kendi yönetiminde) — yukarıdaki risklerin cihaz doğrulaması P0.
- `npx eslint src/main.tsx src/components/Layout.tsx`: **0 hata**, 16 uyarı
  (önceden var olanlar: kullanılmayan değişkenler, effect uyarıları,
  masaüstü sahte-arama/avatar `div`'leri `Layout.tsx:579,653`, dil menüsü
  overlay `div`'leri `:516,615`, `autoFocus`). Dönüştürülen mobil avatar ve
  arama sonuç satırının jsx-a11y uyarıları kapandı.
- `npm.cmd run build`: **yeşil** (vite build + server bundle tamamlandı;
  yalnız önceden var olan chunk boyutu >700kB uyarısı var). Not: denetim
  sırasında build iki kez, paralel tasarım ajanının `src/index.css`
  bloğundaki WIP yorumundaki `4px'lik` kesmesi yüzünden kırıldı (Tailwind
  candidate ayrıştırıcısı kesmeyi unterminated string sayıyordu; 02 raporu
  da aynı kırığı bağımsız tespit etmişti). O blok düzeltildikten sonra build
  bu turda yeniden koşuldu ve geçti. `api/` çıktısında değişiklik yok.

---

## 7. Kalan UX Borçları (öncelik sırası)

**P0 — cihaz doğrulaması**

1. OS "hareketi azalt" açıkken gerçek cihazda: sheet/modal açılışları, alt
   nav gösterge atlaması, height açılımları (Discover/RecentActivityFeed)
   ve geri/çıkış senkronu gözle doğrulanmalı. MotionConfig'in animasyonları
   kırmadığı buradan başka türlü kanıtlanamaz; birim testler bu davranışı
   kapsamıyor.

**P1 — tutarlılık ve eksik geri bildirimler**

2. **Modal geçiş standardı:** backdrop + panel için tek süre/scale token'ı
   (§1.1). 26 AnimatePresence yüzeyine tek desen; çıkış senkronu birlikte
   test edilmeli.
3. **JS smooth scroll'un reduced-motion'a bağlanması:** 4 nokta (§2.5) —
   `useMediaQuery('(prefers-reduced-motion: reduce)')` ile `behavior`
   seçimi (AmbienceControl'da hazır desen var).
4. **Toast süre/pause/kuyruk:** hata ≥5sn, hover/odak pause, en fazla 3
   toast (§4.3). `Toast.tsx` + `useToastStore` o turun sahipliğinde.
5. **Ortak yükleniyor bileşenleri:** tek `Spinner` (accent renk) + iskelet
   deseni; çıplak `loading` metinlerine `role="status"` (§4.2).
6. **PWA kurulum rehberi** (`beforeinstallprompt` + iOS adım kartı,
   `dsn_` anahtarlarıyla) ve `theme_color` tek değere indirme (§5).
7. **Masaüstü tıklanabilir `div`'ler:** sahte-arama ve avatar div→button
   (mobilde yapıldı, masaüstü sürüyor; ESLint `:579,653`). Dil menüsüne
   Esc + odak iadesi (04 B7 ile birlikte).
8. **Klavye layout'u:** `visualViewport` ile sabit alt öğelerin klavye
   davranışının netleştirilmesi; `AuthModal` `100vh`→`dvh` tutarlılığı (§3.5).
   Cihaz testi gerektirir.

**P2 — iyileştirmeler**

9. iOS splash ekran seti; manifest `screenshots` + shortcut ikonları;
   manifest metinlerinin dile göre yerelleştirilmesi (§5.3).
10. "Daha fazla" sheet'de swipe-down kapatma kararı + alt navda yatay
    safe-area (§3.1–3.2).
11. Sayfa geçişi istenirse opacity-only desen (MotionConfig altyapısı hazır;
    §1.2).
12. Oyunlarda "hareketi azalt" seçeneği (canvas döngüleri MotionConfig
    dışında — 04 A9 ile aynı borç).
13. İkon butonlarda `active:scale` büyüklük standardı (95) ve Toast kapat
    butonuna `active:` eklenmesi (§4.1/4.3).
