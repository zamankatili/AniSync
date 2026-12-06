# 02 — Görsel katman: sabit ton + parçacık canvas + performans

> **Kapsam:** Bölüm 2 (sabit mevsim tonu, parçacık tuvali, hareket azaltma/görünürlük/rota kapıları ve performans bütçesi) için uygulama hazır şartname.
> **Durum:** Mevcut davranışın koddan doğrulanmış dökümü. Bu belge yalnızca dokümantasyondur; kod değişikliği içermez.
> **Ana plan:** `docs/seasonal-ambience.md` §2 (modlar), §6 (duraklatılan rotalar), §7 (erişilebilirlik — görsel kısmı), §8 (performans), §9 (`data-ambience` özniteliği).
> **Kod doğrulama tabanı:** `59fcbcc` ile gelen uygulama; sayısal değerler ve satır referansları güncel çalışma ağacıyla karşılaştırılmıştır.
> **İlgili bölümler:** Profilin nasıl hesaplandığı için [01-season-engine.md](./01-season-engine.md). Ses vurgularının zamanlaması (`schedule.ts`, `audio.ts`) başka bölümlerin konusudur; burada yalnızca görseli etkileyen esinti (gust) bağlantısı speklenir.

---

## 0. Amaç ve sınırlar

Görsel katman iki parçadan oluşur (`SeasonalAmbience.tsx:9-17`):

1. **Sabit ton:** Her modda (`calm` ve `full`) var olan, durgun, düşük alfalı degrade. Animasyon ve zamanlayıcı gerektirmez.
2. **Parçacık tuvali:** Yalnızca `full` modda, hareket azaltma kapalıyken, sekme görünürken ve uygun rotada çizilen `<canvas>` katmanı.

İkisi de içeriğin **arkasında** (`-z-10`), etkileşimi engellemeden (`pointer-events-none`) ve yardımcı teknolojilere kapalı (`aria-hidden`) durur. Katman sayfa düzenine girmez; kaydırma ve yerleşimi etkilemez (ana plan §8).

**Kapsam dışı:** Profil hesabı (Bölüm 1), mod/yarımküre deposu (`useAmbienceStore`), panelin kendisinin yerleşimi ve metinleri. Burada yalnızca bu katmanın tükettiği sözleşmeler ve ürettiği görsel/DOM sonuçları sabitlenir.

---

## (a) Mevcut durum — kodla doğrulanmış davranış

### a.1 Bileşen haritası ve montaj

| Dosya | Rol |
| --- | --- |
| `src/components/SeasonalAmbience.tsx` | Ton + canvas bileşeni; parçacık üretimi/güncelleme/çizimi bu dosyada (dosya-içi, dışa kapalı yardımcılarla) |
| `src/hooks/useSeasonalAmbience.ts` | Tek orkestratör: profil tazeleme, görünürlük durumu, `particlesActive` kapısı, esinti sayacı |
| `src/components/Layout.tsx:19, 280` | Bileşenin tek montaj noktası: `<SeasonalAmbience />`, koşulsuz |
| `src/lib/useMediaQuery.ts:4-22` | `prefers-reduced-motion` dinleyicisi (yeni/deprecated API yedeğiyle) |
| `src/lib/ambience/season.ts:142-152` | `isAmbiencePausedRoute` — rota kapısının tek kaynağı |
| `src/store/useAmbienceStore.ts:23-39` | Mod ve yarımküre tercihi; varsayılanlar ve `anisync_ambience` anahtarı (a.2) |

Montaj koşulsuzdur: `Layout` bileşeni her zaman çağırır; "kapalı" sonucu bileşen içindeki erken dönüşlerle üretilir (a.2). Bileşenin prop'u yoktur (`React.FC`, `SeasonalAmbience.tsx:177`); tüm girdisi hook ve store'dandır.

Aynı `Layout` içinde ambiyanstan **önce** ikinci bir sabit parlama katmanı vardır (`Layout.tsx:272-277`: `activeConfig.glowColor` ile üst merkezli radyal degrade, `transition-all duration-700`). İkisi de `-z-10` sabit katmandır; DOM sırasında ambiyans sonra geldiği için aynı z bağlamında onun üstüne çizilir. Efektleri bileşiktir (bkz. riskler).

### a.2 Mod matrisi ve tüm görsel kapılar

Girdi sinyalleri: `mode` (`off|calm|full`, `useAmbienceStore.ts:25-26`), `paused` (rota), `reducedMotion` (OS tercihi), `visible` (sekme).

`particlesActive` tek kapı ifadesidir (`useSeasonalAmbience.ts:118`):

```ts
const particlesActive = mode === 'full' && !reducedMotion && !paused && visible;
```

| Durum | Sabit ton | Canvas/DOM | Parçacık çizimi | `html[data-ambience]` | Dayanak |
| --- | --- | --- | --- | --- | --- |
| `off` (herhangi) | Yok — bileşen `null` döner | Yok | Yok | Silinir | `SeasonalAmbience.tsx:189-191, 283` |
| `calm` | Var | Yok (`particlesActive` yanlış; canvas koşullu render) | Yok | `<mevsim>-<faz>-calm` | `useSeasonalAmbience.ts:118`; `SeasonalAmbience.tsx:293-295` |
| `full`, kapılar açık | Var | Var | Var | `<mevsim>-<faz>-full` | `SeasonalAmbience.tsx:293-294` |
| `full` + `prefers-reduced-motion` | Var | Yok | Yok | `<mevsim>-<faz>-full-reduced` | `useSeasonalAmbience.ts:118`; `SeasonalAmbience.tsx:193-195` |
| Duraklatılan rota (her modda) | Yok — bileşen `null` döner | Yok | Yok | Silinir | `SeasonalAmbience.tsx:189-191, 283`; rota kuralı a.8 |
| Sekme gizli (`full`) | DOM'da kalır (tarayıcı boyamaz) | Yok (effect temizliği) | Yok | Değişmez (ton hâlâ "aktif" sayılır) | `useSeasonalAmbience.ts:85, 100-103, 118` |

Neden varsayılan `calm`: ilk ziyaretçiye hareket/ses dayatmamak, özelliği de görünmez kılmamak (ana plan §2). `full` açık tercih ister. Bozuk/eksik kayıt asla `full`'a yükseltilmez; varsayılan `calm + north`, anahtar `anisync_ambience` (`useAmbienceStore.ts:23, 36-39, 54-68`).

**Tabloda gizli davranış — esinti sayacı:** Vurgu saati kurulduğunda her ateşlemede `gust` artar (`useSeasonalAmbience.ts:140`); saat yalnızca "parçacık veya ses tüketicisi varsa" kurulur (`useSeasonalAmbience.ts:126`). Dolayısıyla `full` modda ve **ses kapalıyken bile** görsel esinti darbeleri vurgu aralığıyla gelir. `calm` + ses açıkken de sayaç artar ama çizilecek tuval yoktur (görünmez yan etki). Ayrıntı a.6.

### a.3 Sabit ton (tint) — kesin degrade

Render gövdesi (`SeasonalAmbience.tsx:285-296`):

```tsx
<div aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
  <div className="absolute inset-0" style={{ backgroundImage:
    `radial-gradient(ellipse at 50% -8%, ${profile.palette.tint} 0%, transparent 62%), ` +
    `radial-gradient(ellipse at 50% 108%, ${profile.palette.tint} 0%, transparent 55%)` }} />
  {particlesActive && <canvas ref={canvasRef} className="absolute inset-0 h-full w-full opacity-80" />}
</div>
```

Sözleşme noktaları:

- Dış kap: `fixed inset-0`, `overflow-hidden`, `pointer-events-none`, `-z-10`, `aria-hidden="true"`. Odaklanabilir öğe içermez.
- Ton: **aynı** `palette.tint` rengi iki radyal degrade'de kullanılır — üst merkez (`50% -8%`, şeffaflığa tam varış %62) ve alt merkez (`50% 108%`, varış %55). `tint` alfaları Bölüm 1 a.7'dedir (0.07–0.12).
- Ton mevsim/faz değiştikçe **ani** değişir; geçiş animasyonu (`transition`) yoktur. Her render'da dize yeniden kurulur ama değer aynıysa tarayıcı boyaması değişmez.
- Canvas'a ayrıca CSS sınıfı `opacity-80` uygulanır: parçacık alfaları (a.5) ek olarak **0.80** ile çarpılır. Bu çarpan, durgun ton üzerindeki canlı katmanın son görünür şiddetini belirler.

### a.4 Canvas yaşam döngüsü

Ana effect `SeasonalAmbience.tsx:201-281`; bağımlılıkları: `[particlesActive, profile.particle, profile.palette.particle, profile.density]` (satır 281).

1. **Erken çıkışlar:** `!particlesActive` ise effect hiç kurulmaz (202). Canvas düğümü yokken `canvasRef.current` boşsa (204) ve 2B bağlamı alınamazsa (206-207) sessizce vazgeçilir; ton kalır, parçacık kaybolur. Hata fırlatılmaz.
2. **Anlık görüntü (snapshot) semantiği:** `kind`, `color`, `density` effect başında kapanışa (closure) alınır (209-211). Effect yeniden kurulana kadar bu değerler sabittir; profilin bu alanları değiştirmeyen değişimleri (örn. kış içinde faz geçişi: aynı parçacık, aynı palet, aynı yoğunluk) parçacıkları **yerinde bırakır** ve yalnızca ton/etiket güncellenir.
3. **Yeniden kurulum = sıfırdan üretim:** Parçacık dizisi effect kapanışında tutulur; temizlikte `particles = []` boşaltılır ve tuval temizlenir (274-280). Tür/renk/yoğunluk değişimi veya görünürlük dönüşü, parçacıkları tüm ekrana rastgele yeniden serper (göç/iz düşümü yok → gözle görülür "yeniden doğuş").
4. **Temizlik sözleşmesi:** `cancelAnimationFrame`, `resize` ve `orientationchange` dinleyicileri kaldırılır, tuval `clearRect` ile boşaltılır (274-280). Dinleyici `passive: true` kayıtlıdır (244-245).

### a.5 Parçacık modeli — üretim, hareket, çizim

`TAU = 2π` (satır 20). Parçacık kaydı (24-35): `x, y, vx, vy, size, angle, spin, alpha, alpha, sway, offset`. Hızlar **px/sn** birimindendir ve `dt` saniye cinsinden çarpılır.

**Üretim** (`spawnParticle`, 39-91): Taban kayıt rastgele konumu (`x∈[0,width)`, `y∈[0,height)`) ve ortak alanları üretir — `angle∈[0,2π)`, `spin∈[-0.8, 0.8]` rad/sn, `sway∈[0.4, 1.3]`, `offset∈[0,2π)`. Her tür, hız/boyut/alfayı kendi aralığıyla ezer (taban `size 2–4.5`, `alpha 0.55` hiçbir türde yüzeye çıkmaz):

| Tür | `vy` (düşey) | `vx` (yatay) | `size` | `alpha` | Yön notu |
| --- | --- | --- | --- | --- | --- |
| `snow` | 16 … 42 | −8 … 8 | 1.8 … 4.2 | 0.40 … 0.75 | Aşağı süzülür |
| `petal` | 12 … 30 | −14 … 14 | 3 … 6 | 0.35 … 0.60 | Aşağı, savrulmalı |
| `leaf` | 18 … 40 | −20 … 20 | 3 … 6.5 | 0.35 … 0.60 | Aşağı, savrulmalı |
| `mote` | −10 … −3 | −4 … 4 | 1.2 … 2.4 | 0.20 … 0.40 | Yukarı yükselir (toz) |
| `firefly` | −6 … 6 | −6 … 6 | 1.6 … 2.8 | 0.50 … 0.90 | Serbest sürüklenme; `alpha` çizimde kullanılmaz (aşağıya bkz.) |

**Hareket** (`stepParticle`, 140-175), her kare `dt` ile:

```
drift = sin(time·0.001·sway + offset) · 14 · dt          // yatay salınım, sn başına ≤14 px genlik
gust  = firefly ? 18·gustPower : 95·gustPower            // esinti yatay itmesi, px/sn
x += (vx + gust)·dt + drift
y += vy·dt
angle += spin·dt
```

Sarama (wrap) kuralları:

- `firefly`: dört kenardan da ±10 px taşınca karşı kenara ışınlanır.
- Diğer türler: `y > height+12` → `y=-12` ve `x` rastgele; `y < -12` → `y=height+12` ve `x` rastgele (`mote`'un yukarı çıkışı buradan beslenir). `x` ±14 px taşınca karşı kenara sarılır (y değişmez).
- Yansıma/sektirme yoktur; hızlar yaşam boyunca korunur, yalnızca konumlar sarılır.

**Çizim** (`drawParticle`, 93-138): Her parçacık için `save → translate(x,y) → rotate(angle) → fillStyle=color` yapılır. Üç çizim stratejisi:

| Strateji | Türler | Geometri | Alfa hesabı |
| --- | --- | --- | --- |
| Nabız halkaları | `firefly` | İki daire: hale yarıçapı `size·3`, çekirdek `size`. `shadowBlur` kullanılmaz | `pulse = max(0, sin(time·0.0012 + offset))`; hale `0.12 + pulse·0.22`, çekirdek `0.35 + pulse·0.60` |
| Soluk daire | `snow`, `mote` | Daire, yarıçap `size` | `alpha · (0.75 + 0.25·sin(time·0.001 + offset))` → etken çarpan 0.50–1.00 |
| Dönen elips | `petal`, `leaf` | Elips `rx=size`, `ry=size·0.45` (yerel eksen; genel dönüş `angle` ile) | `alpha · (0.80 + 0.20·sin(time·0.0013 + offset))` → etken çarpan 0.60–1.00 |

Üç stratejinin tamamında son görünür alfa, parçacık alfası × `opacity-80` (0.80) ile çarpılır.

**Çizim döngüsü** (`render`, 250-270):

- Her kare önce bir sonrakini `requestAnimationFrame` ile kurar (251), sonra işler.
- `document.hidden` ise `last = time` güncellenip çizim atlanır (253-256); döngünün zinciri ancak effect temizliğiyle kırılır (a.7).
- Adım süresi: ilk karede `dt=0`, sonra `min(0.05, (time-last)/1000)` — **50 ms üst sınırı**, uzun aradan sonra sıçramayı önler.
- Her kare `clearRect(0, 0, width, height)` ve ardından parçacıkların tümü çizilir; döngü sonunda `globalAlpha = 1` geri yüklenir (269; pratikte her parçacığın `restore`'ı bunu sağlasa da güvenlik satırı korunur).

### a.6 Esinti (gust) bağlantısı

- `useSeasonalAmbience` vurgu saatini kurar; zamanlayıcı ateşlenince `setGust(v => v+1)` çalışır ve ardından saat ilerletilip yeniden kurulur (`useSeasonalAmbience.ts:131-145`). Zamanlayıcı aralığı `max(5_000, msUntilAccent(...))` alt sınırıyla kurulur (144) — 5 sn'lik taban, sapma hesabının kısa aralıkları için bir emniyet şerididir; asıl aralıklar 15/27/45 dk ±%20'dir (ana plan §4, bu belgenin konusu değil).
- Bileşen, `gust` değişiminde `gustAtRef.current = performance.now()` yazar (183-185).
- Çizim anında `gustAge < 1.6 sn` ise `gustPower = 1 − gustAge/1.6` (doğrusal azalma), değilse 0 (261-262). Etki a.5'teki yatay itmedir: ateş böceğinde zayıf (18 px/sn), diğerlerinde güçlü (95 px/sn).
- **Kurulum esintisi (yan davranış):** `gustAtRef` bileşen ilk kurulduğunda da `performance.now()` ile başlar; bu yüzden `full` modda sayfanın ilk **1.6 saniyesinde** hiçbir vurgu ateşlenmemişken bile esinti etkisi uygulanır. Ana planda belgelenmiş bir davranış değildir; şartname bunu "mevcut davranış" olarak kaydeder (bkz. uyuşmazlıklar D2-5).
- Etki temizliğinde `stopAmbientAudio()` çağrısı da vardır (`useSeasonalAmbience.ts:149-152`) — görsel tarafı ilgilendirmez ama aynı yaşam döngüsüne bağlıdır.

### a.7 Profil tazeleme, görünürlük ve sekme davranışı

`useSeasonalAmbience.ts:85-110, 116-119`:

- Profil kaynağı `now` durumu; ilk değer `new Date()` (91). `setInterval(tick, 60_000)` ile dakikada bir tazelenir (98). Sekme görünür olunca ayrıca hemen tazelenir (100-103) — uzun uykudan dönüşte eski fazın kalması engellenir.
- `visible` durumu `readVisibility()` ile başlar (`visibilityState !== 'hidden'`; `document` yoksa `true`, 32-33) ve `visibilitychange` ile güncellenir (104).
- `particlesActive`'e `visible` girdiği için gizlenme anında effect temizliği canvas'ı söküp döngüyü durdurur (a.4-3). Dönüşte parçacıklar yeniden üretilir.
- Aralık, sekme gizliyken de çalışmaya devam eder (temizlik yalnızca bileşen unmount'unda, 106-109); tarayıcı arka plan sekmelerinde aralığı kısabildiği için gizli sekmede tazeleme seyrekleşebilir — görsün etkisi dönüşte `tick()` ile kapatılır.
- Bu hook içindeki kullanıcı-etkileşimi kapısı (`audioUnlocked`, 86-90) görsel katmanı etkilemez; `prefers-reduced-motion` sesi kapatmaz, yalnızca parçacıkları kapatır (`useSeasonalAmbience.ts:75-76` yorumu ve 118).

### a.8 Duraklatılan rotalar (görsel taraf)

Tanım Bölüm 1 a.9'dadır (`season.ts:142-152`). Görsel sözleşmeye düşenler:

| Rota öneki | Gerekçe (kod yorumu, `season.ts:136-140`) |
| --- | --- |
| `/watch-party` | Video izlenirken parçacık/ses dikkat dağıtır |
| `/music-quiz` | Ambiyans sesi cevapları maskeler |
| `/voice-duel` | Mikrofon kaydına ortam sesi karışır |
| `/anime-life-sim` | Oyunun kendi atmosferi/ses tasarımı var |

Bu rotalarda: ton ve canvas için bileşen `null` döner, `data-ambience` silinir ve `particlesActive` yanlış olur. Hook çalışmaya devam eder (profil hesabı ve 60 sn'lik aralık durmaz); **DOM katmanı** yoktur — "hiç monte edilmez" ifadesinin doğru karşılığı budur (bkz. D2-3).

### a.9 `html[data-ambience]` özniteliği

Effect `SeasonalAmbience.tsx:187-199`:

- `off` veya `paused` ise öznitelik silinir ve temizlik kurulmaz (189-191).
- Aksi hâlde değer `${season}-${phase}-${mode}` biçimindedir; `reducedMotion` aktifse sonuna `-reduced` eklenir (193-195). Örn. `winter-night-full-reduced`.
- Bağımlılıklar: `mode, paused, profile.season, profile.phase, reducedMotion` (199). Temizlikte öznitelik silinir (196-198).
- Amaç yalnızca QA/hata ayıklamadır (ana plan §9); kişisel veri taşımaz, mevsim/faz/mod dışında bilgi sızdırmaz.

### a.10 Erişilebilirlik — görsel kısmı

| Konu | Davranış | Dayanak |
| --- | --- | --- |
| Hareket azaltma | Parçacık yok; yalnızca sabit ton kalır. Ses ayrıca kapatılmaz (hareket değildir, genel ses tercihine bağlıdır) | `useSeasonalAmbience.ts:84, 118`; ana plan §7 |
| Canlı geçiş | OS tercihi çalışma anında değişirse dinleyici ile durum güncellenir (yeni API `addEventListener`, eski Safari yedeği `addListener`) | `useMediaQuery.ts:8-19` |
| Panel açıklaması | Panel, hareket azaltmanın nedenini kendi sorgusuyla (`useMediaQuery('(prefers-reduced-motion: reduce)')`, `AmbienceControl.tsx:277`) yazılar: 247-249 aralığında `ambience_reduced_motion` iletisi koşullu gösterilir. Görsel katmanın kendisi metin taşımaz | `AmbienceControl.tsx:247-249, 277` |
| Ekran okuyucu / klavye | Katman `aria-hidden="true"` ve `pointer-events-none`; içinde odaklanabilir öğe yoktur; canvas'a rol/etiket verilmez (süsleme) | `SeasonalAmbience.tsx:286` |
| Metin kontrastı | Katman metin taşımaz; kontrast sözleşmesi içeriğe aittir. Ton, opak kart yüzeyleri tarafından doğal biçimde örtülür (`SeasonalAmbience.tsx:12-13`) | a.3 |
| Durdurma yolu | Kullanıcı `full → calm/off` seçerek hareketi durdurur; OS ayarı ayrıca parçacığı keser. Katman-içi duraklat düğmesi yoktur | a.2 |

### a.11 Performans bütçesi — mevcut kapılar

| Kapı | Uygulama | Konum |
| --- | --- | --- |
| Mod | `calm/off/paused/reduced`: canvas DOM'u hiç kurulmaz, effect işlemez | a.2 |
| Sekme gizli | `document.hidden` döngüde çizimi atlar; `visible` durumu effect'i sökerek zinciri kırar | `SeasonalAmbience.tsx:253-256`; `useSeasonalAmbience.ts:118` |
| DPR sınırı | `min(2, devicePixelRatio \|\| 1)` | `SeasonalAmbience.tsx:221` |
| Parçacık tavanı | Formül (a.12) — **belgelenenin aksine** yoğunluk çarpımından sonra yeniden kısılmadığı için üst sınır 110 değil, 121'e çıkabilir (D2-1) | `SeasonalAmbience.tsx:228-233` |
| Ölçekleme | Alan/18 000 ile hedef sayı; küçük ekranda alt sınır 14 (çarpım öncesi) | `SeasonalAmbience.tsx:228-233` |
| Adım sınırı | `dt ≤ 50 ms`; ilk kare `dt=0` | `SeasonalAmbience.tsx:258` |
| Pahalı efekt yasağı | `shadowBlur` yok; ateş böceği iki daireyle simüle edilir | `SeasonalAmbience.tsx:105-118` |
| Profil tazeleme | 60 sn aralık + görünürlükte anında tazeleme; profil değişimi render başına tek nesne | `useSeasonalAmbience.ts:96-103, 116` |
| Düzen etkisi | Sabit konumlu, `-z-10`; akış düzeni ve yatay taşmaya katkısı yok | `SeasonalAmbience.tsx:286` |

### a.12 Parçacık sayısı formülü ve hesaplanmış örnekler

```ts
targetCount = Math.round(
  Math.min(110, Math.max(14, (width * height) / 18_000)) * density,
);
```
(`SeasonalAmbience.tsx:21-22, 228-233`; `width/height = window.innerWidth/innerHeight`, satır 219-220.)

Kısılama **önce** uygulanır; yoğunluk çarpımı sonrasında ikinci kısılama yoktur. Hesaplanmış örnekler:

| Ekran (CSS px) | Alan/18 000 | Kısılmış taban | Kış ×1.1 | İlkb. ×0.85 | Sonb. ×0.9 | Yaz gündüz ×0.45 | Yaz gece ×0.6 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 320×568 (küçük telefon) | 10.1 | 14 | 15 | 12 | 13 | **6** | 8 |
| 390×844 (yaygın telefon) | 18.3 | 18.3 | 20 | 16 | 16 | **8** | 11 |
| 1920×1080 (masaüstü) | 115.2 | 110 | **121** | 94 | 99 | 50 | 66 |

Sonuç: belgelenen "14–110" aralığı kodun üretebildiği küme değildir; kuramsal uçlar `round(14×0.45)=6` ve `round(110×1.1)=121`'dir (D2-1). Boyutlandırma sonrası diziye uyum (235-240): hedef küçülürse ilk N parçacık kalır (`slice`), büyürse yenileri tüm ekrana rastgele serpilerek eklenir.

**Boyutlandırma (resize)** (218-245): arka plan tuvali `floor(width·dpr)` × `floor(height·dpr)` (en az 1×1), CSS boyutu piksel olarak yazılır (satır 224-225; sınıf tarafındaki `h-full w-full` ile çakışır, satır içi stil kazanır), dönüşüm `setTransform(dpr,0,0,dpr,0,0)` ile kurulur. Dinleyiciler: `resize` ve `orientationchange`, ikisi de `passive`. **Debounce/gecikme yoktur** — her olay canvas'ı yeniden boyutlandırır (bu, tuval içeriğini siler ama döngü aynı karede `clearRect` + yeniden çizim yaptığı için kullanıcıya yansımaz; maliyet olay sıklığındadır).

### a.13 Test ve doğrulama durumu

- Bu katmanın **birim testi yoktur**: `SeasonalAmbience.tsx` için test dosyası bulunmaz; `spawnParticle/stepParticle/drawParticle` dışa kapalı olup doğrudan sınanamaz.
- Dolaylı kapsama: duraklatılan rotalar (`season.test.ts:110-125`), palet/yoğunluk değerleri (Bölüm 1), panelin hareket-azaltma iletisi anahtar düzeyinde.
- Elle doğrulama listesi ana plan §12'dedir (satır 163-176): ilk ziyaret, `full` seçimi ve kalıcılığı, `off` temizliği, güney etiketi, hareket azaltma, duraklatılan rotalar, 390 px taşmasız panel, 4 dil.

### a.14 Belge–kod uyuşmazlıkları (bu bölüm)

| # | Kaynak | İddia | Kod gerçeği | Etki |
| --- | --- | --- | --- | --- |
| D2-1 | Ana plan §8; `SeasonalAmbience.tsx:15` başlık yorumu | Parçacık sayısı 14–110, "≤110" | Kısılama çarpımdan **önce**; gerçekleşen aralık kuramsal 6–121 (a.12 örnekleri) | Performans bütçesi ve QA beklentisi yanlış üst/alt sınırla yazılı. Karar gerekir: ya formül sonrada kısılmalı ya belgeler 6–121'e çekilmeli |
| D2-2 | Ana plan §2 gerekçe paragrafı (satır 27–29) | "`calm` … ses yok" | `calm` + genel ses açık + kullanıcı etkileşimi varsa seyrek vurgu çalar; ana plan kendi tablosu (satır 23) ve §13'ü (satır 186–187) bunu söyler. Kod: `audioActive` mode `!= off` ister (`useSeasonalAmbience.ts:119`) | Görsel karşılığı: `calm`'da esinti sayacı artar ama tuval yoktur. Belge-içi çelişki; tablo doğrudur |
| D2-3 | Ana plan §6 (satır 104) | "katman hiç monte edilmez" | Bileşen `Layout.tsx:280`'de koşulsuz monte edilir; duraklatma `return null` + effect temizliğidir. Hook ve 60 sn aralığı çalışmaya devam eder | "Monte edilme" ifadesi DOM sonucu için doğru, bileşen yaşamı için yanlıştır |
| D2-4 | Ana plan §9 (satır 136) | Öznitelik biçimi `<mevsim>-<faz>-<mod>` | Hareket azaltılırken `-reduced` eki eklenir (`SeasonalAmbience.tsx:193-195`) | QA betikleri/eşleşmeler bu eki beklemelidir |
| D2-5 | Ana plan (tamamı) | Esinti davranışı belgeli değil | Vurgu saatiyle eşlenmiş 1.6 sn'lik esinti (a.6) ayrıca kurulumda da ilk 1.6 sn uygulanır | Belgelenmemiş ama mevcut davranış; ürün kararı değilse hata adayı |
| D2-6 | Ana plan §8 (satır 125) | "Sekme gizlenince rAF çizim yapmaz" | Döngü her karede önce kendini kurup sonra `document.hidden` denetler (251–256); asıl durdurma `visible` üzerinden effect temizliğidir | Sonuç aynı, mekanizma farklı; gizli sekmede kısa süreli boş rAF zinciri mümkündür |
| D2-7 | Kod yorumu (`stepParticle`, satır 157) | Ateş böceği kenarda "yumuşakça geri döner" | Geri dönüş yoktur; karşı kenara ışınlanır (158–161) | Yorum yanıltıcı; davranış wrap'tir |

---

## (b) Sözleşmeler

### b.1 Bileşen ve hook yüzeyleri

```ts
// SeasonalAmbience — props yok (SeasonalAmbience.tsx:177)
export const SeasonalAmbience: React.FC

// useSeasonalAmbience dönüşü (useSeasonalAmbience.ts:18-28, 155-162)
interface SeasonalAmbienceState {
  profile: AmbienceProfile;      // Bölüm 1 sözleşmesi
  paused: boolean;               // isAmbiencePausedRoute(location.pathname)
  reducedMotion: boolean;        // '(prefers-reduced-motion: reduce)'
  particlesActive: boolean;      // mode==='full' && !reducedMotion && !paused && visible
  audioActive: boolean;          // görsel bölümde tüketilmez; zamanlayıcı kapısına girer
  gust: number;                  // monoton sayaç; her vurgu ateşlemesinde +1
}
```

```ts
// Parçacık kaydı — dosya-içi (SeasonalAmbience.tsx:24-35)
interface Particle { x; y; vx; vy; size; angle; spin; alpha; sway; offset }
```
`spawnParticle`, `stepParticle`, `drawParticle`, `randomBetween` ve sabitler (`TAU`, `MIN_PARTICLES=14`, `MAX_PARTICLES=110`) **dışa kapalıdır**; başka modül bunlara güvenmemelidir.

### b.2 Sabitler tablosu (bu bölüm)

| Sabit / değer | Konum | Anlam |
| --- | --- | --- |
| `TAU` | `SeasonalAmbience.tsx:20` | `2π` |
| `MAX_PARTICLES` / `MIN_PARTICLES` | `:21-22` | 110 / 14 — çarpım **öncesi** kısılama sınırları (D2-1) |
| Alan böleni | `18_000` (`:231`) | CSS px² başına parçacık ölçeği |
| DPR üst sınırı | `2` (`:221`) | `devicePixelRatio` 2 ile kısılır |
| `dt` üst sınırı | `0.05` sn (`:258`) | Adım süresi tavanı |
| Esinti süresi / şiddeti | `1.6` sn; 95 (18 ateş böceği) px/sn (`:150, 261-262`) | Doğrusal azalma |
| Canvas CSS alfası | `opacity-80` (`:294`) | Parçacıkların son çarpanı 0.80 |
| Profil tazeleme | `60_000` ms (`useSeasonalAmbience.ts:98`) | Yerel saat profili |
| Vurgu tabanı (esinti tetiği) | `max(5_000, msUntilAccent(...))` (`:144`) | Asıl aralıklar 15/27/45 dk ±%20 (ana plan §4) |
| Depolama anahtarı | `anisync_ambience` (`useAmbienceStore.ts:23`) | `{mode, hemisphere}` JSON; varsayılan `calm/north` |
| DOM özniteliği | `data-ambience` (`SeasonalAmbience.tsx:190-197`) | `<mevsim>-<faz>-<mod>[-reduced]`; `off/paused`'da yok |

### b.3 DOM ve katman sözleşmesi

- Dış kap sınıfları ve ton degrade dizgeleri a.3'teki bire bir hâlidir; değişiklik `profile.palette.tint` değerini bozmamalıdır (Bölüm 1 a.7).
- Canvas: `absolute inset-0 h-full w-full opacity-80` sınıfı + effect'in yazdığı satır içi `width/height` piksel değerleri (224-225). Boyut kaynağı ebeveyn değil `window.innerWidth/innerHeight`'tir (219-220) — katman hep tam görünüm alanıdır.
- Kök eleman üzerine hiçbir olay, başlık veya metin eklenmez; `aria-hidden` kaldırılmamalıdır (a.10).
- `data-ambience` yalnızca yukarıdaki dört durumdan birini taşır; değer listesi kapalidir: mevsim ∈ `SEASONS`, faz ∈ `DAY_PHASES`, mod ∈ `{off,calm,full}` (off değeri pratikte yazılmaz, silinir), ek ∈ `{'' , '-reduced'}`.

### b.4 Değişmezler

1. `particlesActive` yanlışken canvas düğümü ve çizim döngüsü **yoktur** (yalnızca ertelenmiş değil).
2. Arka plan tuvali boyutu `floor(CSS boyutu × kısılmış DPR)` kurallarına uyar; çizim koordinatları CSS px uzayındadır (`setTransform`).
3. Parçacık hızları üretim anında sabitlenir; yaşam döngüsünde yalnız konum/açı güncellenir, tür/renk/yoğunluk effect kapanışıyla dondurulur.
4. `off` ve duraklatılmış rotada DOM'da ambiyans öğesi ve `data-ambience` bulunmaz.
5. Hareket azaltma etkinken hiçbir karede parçacık çizilmez; ton tek başına kalır.

---

## (c) Kenar durumları

| # | Durum | Davranış / sonuç |
| --- | --- | --- |
| C1 | Canvas bağlamı alınamaz (`getContext('2d')` → `null`) veya düğüm henüz yok | Sessiz vazgeçiş; ton sürer, hata/log yok (`SeasonalAmbience.tsx:203-207`) |
| C2 | `devicePixelRatio` 0 tanımsız/NaN | `\|\| 1` ile 1'e düşer (`:221`); tuval 1×1 altına inmez (`Math.max(1, …)`, `:222-223`) |
| C3 | DPR sonradan değişir (tarayıcı yakınlaştırma, monitör taşıma) | Yeniden hesap ancak `resize/orientationchange` olayında olur; olaysız DPR değişiminde bulanıklık veya fazla çözünürlük kalıcıdır (`:244-245`) |
| C4 | Çok hızlı boyutlandırma (pencere sürükleme, mobil adres çubuğu) | Debounce yok; her olayda tuval yeniden boyutlanır ve hedef sayı hedefe kesilir/eklenir. Mobilde dikey kaydırma `innerHeight` değiştirirse tuval sık sık sıfırlanır — parçacıklar `slice`/rastgele eklemeyle uyumlanır, fırlama yoktur ama yeniden doğuş hissi oluşabilir (`:218-245`) |
| C5 | `full` → `calm/off` veya tam tersi geçiş | `calm/off`'a geçiş effect'i temizler ve diziyi boşaltır; dönüşte tüm parçacıklar rastgele konumlarla yeniden doğar (`:274-280, 238-240`) |
| C6 | Profilin türü/reni/yoğunluk değişimi (örn. yaz gündüz→gece) | Effect yeniden kurulur; eski sürü atılır, yenisi rastgele serpilip dolar (`:281` bağımlılıkları). Ton anında değiştiğinden sıçrama bileşik hissedilir |
| C7 | Yalnızca faz/etiket değişimi (aynı tür+renk+yoğunluk) | Effect kurulmuş kalır; parçacıklar kesintisiz yaşar (a.4-2). Kış/sonbahar/ilkbahar faz geçişlerinin çoğunluğu bu sınıftadır |
| C8 | Sekme gizlilik geçişinin anlık durumu | `visibilityState` ile `document.hidden` denetimi ayrı okunur; ilk karelerde her ikisi de güvenli yöne (çizmeme) çalışır. Görünürlük dönüşünde parçacıklar yeniden doğar (a.7) |
| C9 | `prefers-reduced-motion` çalışma anında açılıp kapanırsa | Dinleyici durumu günceller; `particlesActive` düşer/kalkar, canvas sökülüp takılır (a.2). Anahtar/sonuç `data-ambience`'a `-reduced` olarak yansır |
| C10 | `matchMedia` yok (eski/SSR ortamı) | Hook `false` döner; parçacıklar `full` modda izinli kalır (`useMediaQuery.ts:5`) |
| C11 | Esinti, `calm`+ses açıkken ateşlenir | Sayaç artar ama çizilecek tuval yoktur; b.1'in `gust` alanı `particlesActive` kapalıyken tüketici bulmaz (`useSeasonalAmbience.ts:126, 140`) |
| C12 | Esinti penceresinde mod/rota değişimi | `gustAtRef` kurulurken sayaç durmuşsa eski zaman damgası kalır; etki en çok 1.6 sn sürdüğü için ürün görünümü açısından zararsızdır (`SeasonalAmbience.tsx:183-185, 261-262`) |
| C13 | Çok küçük pencere (örn. 200×200) | Taban 14'e kısılır; yaz gündüzü yoğunluğuyla 6 parçacığa düşülür (D2-1) |
| C14 | Çok büyük pencere / yüksek DPR | CSS alanı 18 000'e bölününce taban 110'da kısılır; arka plan tuvali CSS×2 olabilir (bellek bkz. riskler). Parçacık üst sınırı kışta 121'dir |

---

## (d) Riskler ve sınırlar

1. **Parçacık bütçesi belgesiyle çelişiyor (D2-1).** Üst sınır aşımı özellikle kışta (121) gerçekleşir; alt sınır ihlali yaz gündüzünde (6) görsel seyrekliğe yol açar. Önce ürün kararı verilmelidir.
2. **Arka plan tuvali belleği.** Tuval `innerWidth × DPR` boyutundadır; büyük CSS alan + DPR 2 birleşimi on milyonlarca piksele ulaşır (örn. 2560×1440 CSS @2x → 5120×2880 ≈ 59 MB RGBA). Üst piksel sınırı yoktur.
3. **Yenileme hızına bağlı maliyet.** Döngü `requestAnimationFrame`'e bağlıdır; 120 Hz ekranda saniyede 120 kare işlenir (hareket `dt` ile hız-normalize olsa da CPU işi iki katına çıkar). Kare atlama/FPS sınırı veya uyarlanır kalite yoktur (ana plan §13: hızlar sabit, uyarlanma yok).
4. **Parçacık başına durum maliyeti.** Her parçacıkta `save/restore/translate/rotate` ve ayrıca `fillStyle` ataması yapılır; ≤121 parçacıkta ölçek küçük olsa da düşük uç cihazlarda ölçülebilir. Ateş böceğinde parçacık başı iki yol (halka+çekirdek) vardır.
5. **Boyutlandırma fırtınası (C4).** Debounce yok; sürekli pencere sürüklemesinde tuval boyutu her olayda yenilenir. İşlevsel maliyeti sınırlı ama pil açısından gereksizdir.
6. **Çift parlama katmanı (a.1).** `Layout` parlaması ile mevsim tonu aynı bölgeyi boyar; parlama teması değiştiğinde mevsim tonunun algılanan rengi kayar. Ton alfası düşük olduğu için etki sınırlıdır; iyi hâlde tek katmanda birleştirme adayıdır.
7. **Zincirleme.** `-z-10` katmanın görünürlüğü, ataların arka plan/stack bağlamına bağımlıdır. Bugün `Layout` kökü şeffaf olduğundan ton çalışır; ileride opak bir kök zemini eklenirse katman sessizce içerik arkasına gömülebilir. QA'da tema + rota kombinasyonlarında görsel denetim gerekir.
8. **Rastgelelik ve test edilebilirlik.** Tüm üretim `Math.random()` ile tohumlanmadan yapılır (37); parçacık fonksiyonları dışa kapalı (b.1). Birim düzeyde görsel regresyon testi kurulamaz; doğrulama elle yapılır (a.13).
9. **Ayrı hareket-azaltma sorguları.** Panel (`AmbienceControl.tsx:277`) ve katman hook'u (`useSeasonalAmbience.ts:84`) aynı sorguyu iki kez dinler. Sonuçların uyuşmaması olası değildir ama güncelleme sırası panel iletisi ile tuval arasında bir karelik fark yaratabilir.
10. **Sınırlı uyarlanabilirlik.** Pil tasarrufu, veri veya cihaz yükü sinyali kullanılmaz; `mode==='full'` ve görünürlük dışındaki her koşulda tam çizim sürer.

---

## (e) İleriye dönük genişletme adayları — gerçek hava durumu fazı için bu bölüme düşen işler

> Bu bölüm **spek'tir**; aşağıdaki yeteneklerin hiçbiri kodda yoktur. Ana ilke, Bölüm 1 §e.1 ile aynıdır: veri motor dışında hazırlanır, katman yalnızca çizer; takvim davranışı hava durumu yokken bire bir korunur.

### e.1 Önerilen görsel genişleme eksenleri

1. **Yağış çizim stratejileri.** Mevcut üç stratejiye `rain` (hız vektörü boyunca çizgi, sıçrama halkası yok) ve gerekirse `fog` (yavaş, büyük, çok soluk yarıçaplı katmanlar) eklenmesi. `drawParticle`'daki tür dallanması bir strateji tablosuna (`kind → draw/step` kaydı) taşınmalıdır ki her yeni tür dosyada dört ayrı `switch` dalı açmasın. Hız/boyut aralıkları Bölüm 1'deki hava durumu zarfıyla tek tabloda sabitlenmelidir.
2. **Rüzgâr verisinden gelen esinti.** Bugün vurgu saatiyle çakışan esinti (a.6, D2-5), gerçek hava durumu fazında profildeki açık bir `windGust` alanından beslenmelidir; etki süresi/şiddeti öznitelik olarak taşınır, sayaç hilesine olan bağımlılık kalkar. Kurulum esintisi gibi yan davranışlar genişletme sırasında gözden geçirilmelidir.
3. **Şimşek/fırtına tonu.** Kısa + yüksek alfalı bir ton parlaması istenirse bile çerçeve bütçesi korunmalıdır (ana plan §8'deki hareket azaltma ve gizli-sekme kapıları aynen geçerli). Yanıp sönen içerik fotosensitivite riskini ayrıca ürün/güvenlik kararına taşır; bu belge eşiği belirlemez.

### e.2 Performans sertleştirme (bu bölümün gerçekleşmesi için ön koşul adayı)

- **Son kısılama kararı (D2-1):** Parçacık hedefi yoğunluk çarpımından **sonra** belgelenmiş üst/alt sınırlara yeniden kısılmalı veya sınırlar a.12'deki kuramsal uçlara ([6, 121]) çekilip bütçe buna göre yeniden hesaplanmalıdır. İki seçenekten biri ürün kararıyla sabitlenir; mevcut sessiz durum korunmamalıdır.
- **Arka plan pikseli üst sınırı:** Tuval bellek üst sınırı (örn. piksel sayısı veya en uzun kenar) tanımlanmalı; aşımda DPR önce azaltılmalı, çözünürlük sonra kısılmalıdır.
- **Uyarlanır kalite:** Kare süresi ortalamasının hedefi aşması hâlinde kademeli tepki — önce parçacık sayısı, sonra DPR — ve eski kaliteye kademeli dönüş. Pil/yük sinyali entegrasyonu ayrı ürün kararıdır; ilk adım yalnızca kare süresinden beslenen kapalı çevrimdir.
- **Boyutlandırma:** `ResizeObserver` + kısa debounce veya `visualViewport` değişimleri ile; DPR değişimi `matchMedia(resolution)` ile izlenip küçük gecikmeyle yeniden boyutlandırılmalıdır (C3/C4).

### e.3 Erişilebilirlik ve dayanıklılık genişlemeleri

- **Azaltılmış harekette hava durumu:** Yağmurun hareketli temsilinin yerini alacak durgun karşılığı (örn. aynı ton + hareketsiz desen/doku) speklenmeli; bugünün "yalnız ton" davranışı hava durumu fazında bilgi kaybına dönüşebilir.
- **Zorunlu renkler / yüksek kontrast:** `forced-colors` altında canvas ve degrade'lerin tarayıcı davranışına karşı yedek (düz ton veya katmanı tamamen gizleme) tanımlanmalıdır. Bugün bu yedek yoktur; hava durumu fazında katman daha anlamlı olacağından önem kazanır.
- **Şeffaflık azaltma:** `prefers-reduced-transparency` (varsa) tonun güçlendirilmesi/düzleştirilmesi için ayrı kapı olarak speklenebilir.
- **Gözlemlenebilirlik:** `data-ambience`'a hava durumu türünün eklenmesi (konum içermeden) QA'yı kolaylaştırır; ancak "canlı" diline geçiş panelde ayrıca dürüstlük etiketleriyle birlikte tasarlanmalıdır (ana plan §9, Bölüm 1 §e.2).

---

## (f) Kabul kriterleri

### f.1 Mevcut davranışın korunması

- [ ] Mod matrisi a.2 gibidir: `off` ve duraklatılmış rotada DOM öğesi yok; `calm`'da ton var, canvas yok; `full`'da her ikisi de var ve `-reduced` durumunda tuval sökülür.
- [ ] Ton degrade dizgesi a.3 ile bire birdir; dış kap sınıfları (`fixed inset-0 -z-10 overflow-hidden pointer-events-none`) ve `aria-hidden` korunur.
- [ ] Parçacık üretim aralıkları a.5 tablosu ile aynıdır; `dt` tavanı 0.05 sn, esinti penceresi 1.6 sn ve şiddetleri 95/18 px/sn değişmez.
- [ ] DPR 2 ile sınırlıdır; arka plan boyutu `floor(CSS×DPR)` kuralındadır; çizim koordinatları CSS px uzayındadır.
- [ ] Sekme gizli ve hareket azaltma etkinken kare başına çizim yapılmaz; effect temizliği rAF zincirini ve iki boylandırma dinleyicisini kaldırır.
- [ ] `data-ambience` biçimi a.9 gibidir; `off/paused`'da öznitelik bulunmaz, azaltılmış durumda `-reduced` eki vardır.
- [ ] Duraklatılan dört rota öneki ve `prefix/` kuralı Bölüm 1 a.9 ile aynı kümedir (örn. `/watch-party/oda-1` kapalı, `/watch` açıktır).
- [ ] Katman odak, tıklama veya kaydırma çaldırmaz; 390 px genişlikte yatay taşma ve düzen kayması yoktur (ana plan §12.9).

### f.2 Bilinen uyuşmazlıkların kapatılması (sonraki değişiklik için)

- [ ] D2-1: Parçacık sınırı kararı uygulanır ve a.12 örnekleri (özellikle 390×844 yaz gündüzü ve 1920×1080 kış) yeni formülle doğrulanır.
- [ ] D2-2/D2-3: Ana plan §2 paragrafı ve §6 ifadesi kod gerçeğiyle eşitlenir ya da bu belgedeki düzeltmeler ana plana taşınır.
- [ ] D2-4: `data-ambience` biçimine `-reduced` eki ana plan §9'a işlenir.
- [ ] D2-5: Kurulum esintisinin kasten mi kazara mı olduğu ürün kararıyla netleştirilir; karar davranışa yansıtılır.
- [ ] D2-7: `stepParticle` ateş böceği yorumundaki "yumuşakça döner" ifadesi wrap davranışıyla eşitlenir.

### f.3 Gerçek hava durumu fazına geçiş kapısı (bu görevde uygulanmaz)

- [ ] Yeni parçacık stratejileri b.1'deki kayıt sözleşmesine uyar; profil zarfındaki öncelik kuralı (Bölüm 1 §e) görsel sonuçlarıyla tek tek doğrulanır.
- [ ] Esinti, profil alanından beslenir; vurgu saatiyle örtük bağlantı kaldırılır veya bilinçli olarak belgelenir.
- [ ] Performans bütçesi e.2'deki sertleştirmelerle (son kısılama, bellek tavanı, uyarlanır kalite) yeniden ölçülür ve bütçe tablosu güncellenir.
- [ ] Hareket azaltma, zorunlu renkler ve şeffaflık azaltma kapıları e.3'teki davranışlarla doğrulanır.
- [ ] Canvas/parçacık katmanı için en azından üretim-sayısı ve ilk kare çıkışı gibi birimlenebilir bir doğrulama yolu kurulur (a.13 boşluğu kapanır).
