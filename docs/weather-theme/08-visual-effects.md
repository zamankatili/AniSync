# 08 — Görsel efektler: canvas parçacık speki (kar, yağmur, yaprak, ateş böceği, sis)

> **Kapsam:** Kullanıcı isteği ("kar yağışı, rüzgârda savrulan yapraklar, ateş böceği gibi
> dinamizm sağlayacak efektler") için uygulanabilir, tek tuvalde birleşik bütçeli canvas
> speki. **Durum: spek/taslak — kod değişikliği yok, parametreler kalibrasyon bekler.**
> **Taban:** [02-visual-layer.md](./02-visual-layer.md) (mevcut canvas/gust/DPR sözleşmesi),
> [06-tests-qa-and-next-steps.md](./06-tests-qa-and-next-steps.md) §6.5.3 (hava→motor blend
> taslağı), `SeasonalAmbience.tsx`, `season.ts`, `useSeasonalAmbience.ts`.
> **Ses:** Gust'ın ses tarafıyla senkronu başka spekin konusudur; burada yalnızca arayüz
> (gust durumunun nereden beslendiği §5'te) tanımlanır.

---

## 0. Yönetici özeti ve kritik karar önerisi

| Efekt | Tip | Birincil parametreler (özet) | Maks. maliyet (birim/kare) |
| --- | --- | --- | --- |
| Kar (`snow`, mevcut+geliştirme) | canvas daire/lapa | 3 boyut sınıfı, derinlik `z` ile hız/boyut korelasyonu | 110 |
| Yağmur (`rain`, **yeni**) | canvas çizgi (toplu stroke) + sıçrama halkası | eğim = rüzgâr/hız oranı, 2 derinlik katmanı | ~38 (toplu çizim) |
| Yaprak/taç yaprağı (`leaf`/`petal`, mevcut+geliştirme) | canvas bezier yolu | ters-yüz taklası (`scaleX=cos`), esinti bağımlı spin/savrulma | ~158 |
| Ateş böceği (`firefly`, mevcut+geliştirme) | canvas 2 daire (hale+çekirdek) | sürü kümeleri + yavaş nabız, yumuşak kenar yönlendirme | 96 |
| Sis (`fog`, **yeni**) | **canvas dışı**, tint katmanına ek CSS degrade | durgun degrade bantları, rAF maliyeti 0 | 0 (canvas) |
| Toz/parıltı (`mote`, mevcut) | canvas daire | değişiklik yok (referans) | 50 |

> **En kritik karar önerisi (uygulama öncesi 2 karar):**
> 1. **D2-1'i kapat:** Parçacık sayısı yoğunluk×şiddet çarpımından **sonra** yeniden
>    kısılsın: `clamp(…, 14, 110)`. Bugünkü formül kısılmayı çarpımdan önce yaptığı için
>    gerçekleşen aralık 14–110 değil **6–121**'dir (Bölüm 2 §a.12). Bu spek boyunca tüm
>    sayılar bu düzeltilmiş tavana göre yazılmıştır; birleşik tavan (110 entity,
>    160 çizim birimi) ancak bu düzeltmeyle anlamlıdır.
> 2. **Tek tuval, tek birincil efekt:** Aynı anda iki canvas efekti koşulmaz. Sis, canvas
>    bütçesine girmediğinden tek istisnadır (CSS katmanı, §3.5). Yağmurun sıçrama
>    halkaları ayrı bir "efekt" değil, `rain` bütçesi içinden sayılan alt-parçacıklardır.

---

## 1. (a) Mevcut durum — spekin devraldığı sınırlar

### 1.1 Değişmez kapılar (Bölüm 2 §a.2, aynen sürer)

Canvas yalnızca şu dördü birden doğruyken çizilir/zaten DOM'dadır
(`useSeasonalAmbience.ts:118`):

```ts
particlesActive = mode === 'full' && !reducedMotion && !paused && visible
```

| Kapı | Kaynak | Sonuç |
| --- | --- | --- |
| Mod | `mode === 'full'` (varsayılan `calm`) | `calm`/`off`'ta canvas yok; ton `calm`'da kalır |
| Hareket azaltma | `prefers-reduced-motion: reduce` | Canvas sökülür; §7'deki durgun karşılık devreye girer |
| Sekme görünürlüğü | `visibilitychange` + effect temizliği | Gizlide rAF zinciri kırılır; dönüşte yeniden üretim |
| Rota | `isAmbiencePausedRoute` (`/watch-party`, `/music-quiz`, `/voice-duel`, `/anime-life-sim`) | Bileşen `null`; ton da yok |

Bunların hiçbiri bu spekle gevşetilemez. Yeni efektlerin her biri aynı kapıdan geçer;
"şiddetli hava" bile kullanıcıyı `full` moduna yükseltmez (fail-closed, Bölüm 6 §6.2-T2).

### 1.2 Katman sözleşmesi (değişmez)

- Dış kap: `fixed inset-0 -z-10 overflow-hidden pointer-events-none` + `aria-hidden`
  (`SeasonalAmbience.tsx:286`). Sayfa düzenine girmez; kaydırma/yerleşim etkisi yok.
- Ton: iki radyal degrade (`:290`), aynı `palette.tint`. Sis efekti bu tek div'in
  `backgroundImage` listesine degrade ekleyerek uygulanır (§3.5) — yeni katman yüzeyi yok.
- Canvas: `absolute inset-0 opacity-80` (`:294`). 0.80 çarpanı tüm efekt alfalarında
  geçerlidir ve bu spekteki alfa değerleri **tuval-içi** alfadır (son görünür = ×0.80).
- Tuval boyutu: `floor(CSS px × min(2, DPR))`, çizim CSS px uzayında (`setTransform`,
  `:221-226`). Bu spek DPR ≤ 2 sınırını korur (§6 piksel tavanı + kademeli kalite hariç,
  ikisi de 2'nin altına indirir, üstüne asla çıkmaz).
- `shadowBlur` yasağı sürer (mobilde pahalı; ateş böceği iki daireyle simüle edilir, `:106`).

### 1.3 Mevcut parçacık modeli (özet — Bölüm 2 §a.5)

Kayıt: `{x, y, vx, vy, size, angle, spin, alpha, sway, offset}` (`:24-35`), hızlar px/sn,
`dt ≤ 50 ms` (`:258`), yatay salınım `sin(time·0.001·sway + offset) · 14 · dt`.

| Tür | `vy` | `vx` | `size` | `alpha` | Çizim |
| --- | --- | --- | --- | --- | --- |
| `snow` | 16…42 | −8…8 | 1.8…4.2 | 0.40…0.75 | Soluk daire |
| `petal` | 12…30 | −14…14 | 3…6 | 0.35…0.60 | Dönen elips |
| `leaf` | 18…40 | −20…20 | 3…6.5 | 0.35…0.60 | Dönen elips |
| `mote` | −10…−3 | −4…4 | 1.2…2.4 | 0.20…0.40 | Soluk daire |
| `firefly` | −6…6 | −6…6 | 1.6…2.8 | 0.50…0.90 (çizimde kullanılmaz) | Hale + çekirdek, nabız |

### 1.4 ⚠️ Bilinen uyuşmazlık: parçacık sayısı 14–110 değil, 6–121 (D2-1)

Kod (`SeasonalAmbience.tsx:228-233`):

```ts
targetCount = Math.round(
  Math.min(MAX_PARTICLES /*110*/, Math.max(MIN_PARTICLES /*14*/, (width * height) / 18_000)) * density,
);
```

Kısılama çarpımdan **önce**; çarpımdan sonra ikinci kısılma yok. Sonuç (Bölüm 2 §a.12):

- Üst uç: masaüstü 1920×1080, kış yoğunluğu ×1.1 → **121** (belgelenen 110 aşılır).
- Alt uç: küçük telefon 320×568, yaz gündüzü ×0.45 → **6** (belgelenen 14'ün altına inilir).

Bu spek, bütçe hesabını düzeltilmiş forma göre kurar (§2.2). Uygulama kararı verilmeden
aşağıdaki sayıların hiçbiri kodla birebir sayılmamalıdır; kabul kriteri §10.1'de ayrıca
işaretlidir. (Yoğunluk kümesi `{0.45, 0.6, 0.85, 0.9, 1.1}`, `season.ts:103-108`.)

### 1.5 Mevcut esinti (gust) — özet

- Tetik: vurgu saati her ateşlediğinde sayaç artar (`useSeasonalAmbience.ts:140`);
  bileşen `gustAtRef = performance.now()` yazar (`SeasonalAmbience.tsx:183-185`).
- Zarfa: `gustPower = 1 − yaş/1.6sn` (doğrusal, 1.6 sn pencere, `:261-262`).
- Etki: yatay itme ateş böceğinde 18 px/sn, diğerlerinde 95 px/sn (`:150`).
- Yan davranış (D2-5): `gustAtRef` kurulumda da `performance.now()` ile başladığı için
  sayfanın ilk 1.6 sn'sinde vurgu olmasa da esinti uygulanır. §5.4 karar önerisi verir.
- Kritik not: Saat yalnızca "parçacık veya ses tüketicisi varsa" kurulur (`:126`);
  `full` modda ses kapalıyken bile görsel esinti darbeleri gelir.

---

## 2. (b) Ortak sözleşme — tüm efektlerin uyacağı çerçeve

### 2.1 Çözülmüş görsel isteği (efektlerin girdisi)

Canvas katmanı hava verisini **kendisi okumaz**. Ezberlenecek tek girdi, profil motoru /
hava adaptörünün çözdüğü bir istek nesnesidir (hangi modülün üreteceği Bölüm 1/6 konusudur;
bu spek yalnızca şekli sabitler):

```ts
interface VisualEffectRequest {
  kind: 'snow' | 'rain' | 'leaf' | 'petal' | 'firefly' | 'mote' | 'fog' | 'none';
  intensity: number;      // 0..1 — yağış/yaprak için şiddet; fog'da opaklık çarpanı
  windBasePxS: number;    // sürekli yatay rüzgâr, px/sn, işaretli; dekoratifte 0
  windRatio: number;      // eğim girdisi = windBasePxS / tipik düşey hız; -0.45..0.45 kelepçeli
  gustStrength: number;   // 0..1 — darbe şiddeti (§5); dekoratif varsayılan 1
}
```

Kurallar:

- `kind === 'none'` veya `intensity === 0` ise birincil canvas efekti yoktur; sis CSS'i
  de yoksa yalnızca ton kalır. **0 şiddette parçacık uydurulmaz** (dürüstlük: açık havada
  yağmur çizgisi çizilmez).
- Hava verisi yoksa (bugünkü dekoratif mod) istek, takvim profilinden türetilir:
  `kind = profile.particle`, `intensity = 1` (yani bugünkü yoğunluk tek başına sayıyı
  belirler, şiddet çarpanı nötrdür), `windBasePxS = 0`, gust yalnızca vurgu saati (§5).
- İstek değişimi effect yeniden kurulumunu tetikler (bugünkü snapshot semantiği,
  Bölüm 2 §a.4-2: `kind/color/density` kapanışa alınır). Tür değişiminden sonra eski
  alt-parçacıklar (sıçrama halkaları) da atılır — göç/iz-düşümü yapılmaz.
- Katman hiçbir zaman içerik veya hava iddiası taşımaz: metin, rozet, `data-ambience`
  değeri bu spekin dışındadır. `kind`'in `data-ambience`'a eklenip eklenmeyeceği Bölüm 2
  §e.3'teki QA kararıdır; eklenirse değer listesine `rain`/`fog` girer, konum içermez.

### 2.2 Birleşik bütçe formülü (önerilen, D2-1 düzeltmesiyle)

```
base    = clamp(areaCssPx / 18_000, 14, 110)              // bugünkü taban korunur
budget  = clamp(round(base × density × kindFactor × qualityFactor), 14, 110)
```

- `density` ∈ [0.45, 1.1] (mevsim kümesi; hava blend'i bu aralığı aşamaz, Bölüm 6 §6.5.3).
- `kindFactor` (§4): efektin şiddet bandına göre 0.5…1.0; dekoratif modda 1.
- `qualityFactor` (§6): uyarlanır kalite kademesinden, 1 → 0.3.
- **Her iki kısılma da uygulanır:** tabanda (bugünkü gibi) **ve çarpımdan sonra**
  (yeni). Sonuçta gerçekleşen aralık belgelenenle aynı: **14–110**.
- Bu `budget`, tek birincil efektin **toplam entity sayısıdır** (alt-parçacıklar dahil):
  yağmurda streaks + sıçrama halkası ≤ budget; ateş böceğinde ayrıca efekt tavanı 48.

Örnekler (düzeltme sonrası, `kindFactor=qualityFactor=1`):

| Ekran | Taban | Kış ×1.1 | İlkb. ×0.85 | Sonb. ×0.9 | Yaz g. ×0.45 | Yaz gece ×0.6 |
| --- | --- | --- | --- | --- | --- | --- |
| 320×568 | 14 | 15 | 14 | 14 | **14** (önceki: 6) | 14 (önceki: 8) |
| 390×844 | 18.3 | 20 | 16 | 16 | **14** (önceki: 8) | 14 (önceki: 11) |
| 1920×1080 | 110 | **110** (önceki: 121) | 94 | 99 | 50 | 66 |

Davranış notu: düzeltme küçük ekranda yaz gündüzü parçacığını 6→14'e çıkarır (alt sınır
`MIN_PARTICLES`'in zaten niyeti buydu); görsel fark küçük ekranda "biraz daha görünür
toz"dan ibarettir, performans etkisi ihmal edilebilir (14 daire).

### 2.3 Parçacık kaydı genişlemesi (geriye dönük alanlar)

Mevcut 10 alan korunur; efekt-özgü alanlar opsiyonel ve varsayılanlı eklenir
(yeni alanlar yalnızca ilgili türde anlamlıdır, diğer türler `0` yazar):

| Alan | Anlam | Kullanan |
| --- | --- | --- |
| `depth` (0…1) | Parallax derinliği; boyut/hız/alfa korelasyonunu üretir | `snow`, `rain` |
| `tumble`, `tumbleSpeed` | Ters-yüz fazı (rad) ve hızı (rad/sn) | `leaf`, `petal` |
| `clusterId` | Sürü kümesi indeksi | `firefly` |
| `life`, `maxLife` | Alt-parçacık yaşı (sıçrama halkası) | `rain` splash |

Hızlar yaşam boyunca sabit kalır (mevcut değişmez, Bölüm 2 §b.4-3); yalnız konum/açı/
faz/faz-hızı güncelenir. İstisna: `firefly`'da hız, sürü yönlendirmesiyle her kare
yeniden hesaplanır (§3.4) — bu, bugünkü sabit-hız davranışından bilinçli bir ayrılmadır
ve testte ayrı kilitlenir (§9).

### 2.4 Rastgelelik ve saat — enjeksiyon noktaları (test edilebilirlik şartı)

Bugün her üretim `Math.random()` ile tohumsuzdur (`:37`) ve yardımcılar dışa kapalıdır;
birim test kurulamaz (Bölüm 2 §a.13). Bu spek, uygulama sırasında şu iki dikişi şart koşar:

```ts
type Rng = () => number;            // [0,1) — üretimde Math.random adaptörü verilir
type Clock = () => number;          // ms — üretimde performance.now adaptörü
```

- `spawnParticle(rng, …)`, `stepParticle(…, dt, timeMs, wind)` imzaları rng/clock alır;
  çekirdek döngü doğrudan `Math.random`/`performance.now` **çağırmaz**.
- Sıfırlama/yeniden doğuş anında bile aynı rng akışı kullanılır (snapshot deterministiktir).
- Çizim doğrudan `ctx` yerine **komut kaydedici** üzerinden geçebilir (§9.2); en azından
  testte sahte `ctx` ile çağrı sayımı yapılabilmelidir.

---

## 3. Efektler — parçacık modeli ve çizim tekniği

Ortak notlar: tüm hızlar CSS px/sn; tüm alfalar tuval-içi (son görünür = ×0.80);
hız/boyut aralıkları üretim anında sabitlenir; sarma (wrap) kuralları Bölüm 2 §a.5'ten
devralınır, efekt-özgü sapma ilgili bölümde işaretlidir. `time` salınımları bugünkü
desendedir: `sin(time·0.001·frekans + offset)`.

### 3.1 Kar (`snow`) — mevcut, derinlik çeşitliliğiyle

**Sorun:** Bugünkü tek dağınıklık (`size 1.8–4.2`, `vy 16–42` bağımsız) lapaları
rastgele büyüklükte ama aynı "derinlikteymiş" gibi gösterir; büyük lapa da küçük taneyle
aynı hızda düşebilir.

**Model (derinlik `z ∈ [0,1)`, üretimde `z = rng()^1.5` — küçük taneler çoğunlukta):**

| Alan | Formül (taslak, kalibrasyon bekler) | Aralık |
| --- | --- | --- |
| Sınıf | `z<0.40` ince · `0.40–0.84` normal · `z≥0.85` lapa (~%15) | — |
| `size` | `1.1 + z·3.9` | 1.1…5.0 |
| `vy` | `14 + z·30 + (rng−0.5)·7` | ~14…47 |
| `vx` (taban) | `(rng−0.5)·16·(0.5+z)` | −12…12 |
| `alpha` | `0.34 + z·0.38` | 0.34…0.72 |
| Salınım genliği | `7 + z·15` px/sn eşdeğeri (bugünkü 14 sabitinin yerine) | 7…22 |
| `spin` | yalnız lapada ±0.35 rad/sn; diğerlerinde 0 (dairede dönme görünmez) | — |

Korelasyon kuralı (**testle kilitlenir**): `size` büyüdükçe `vy` bandı küçülmez
(yukarıdaki doğrusal bağ bunu garanti eder; jitter ±15% payı ile). Rüzgâr sürüklenmesi:
yatay hız = taban `vx` + `windBasePxS·(0.35 + 0.45z)` + salınım + gust·95·(0.4+0.3z).
Yani lapa rüzgârı daha çok "taşır", ince tane görece yerinde süzülür.

**Çizim:** Soluk daire (`arc`+`fill`), mevcut strateji aynen. **Sprite önbelleği yok:**
en fazla ~16 lapa/karede düzensiz çokgen yolu da ucuzdur; önbellek karmaşıklığı
(renk×DPR×boyut anahtarı, geçersiz kılma) kazançtan pahalıdır. Lapa isterse 6–8 köşeli
rastgele çokgen yolu doğrudan çizilir (spin uygulanır), yine önbelleksiz.

**Şiddet eşlemesi:** §4 tablosu (yağış şiddeti sayıyı ve ince/normal dağılımını kaydırır;
şiddetli karda lapa oranı `z` eşiğiyle artırılır, boyut tavanı değişmez).

### 3.2 Yağmur (`rain`) — **yeni**, çizgi + sıçrama

**Model — streak (birincil):**

| Alan | Uzak katman (%40) | Yakın katman (%60) |
| --- | --- | --- |
| `vy` | 380…520 px/sn | 560…820 px/sn |
| Boy (uzunluk) | 8…14 px | 16…26 px |
| `lineWidth` | 1.0 | 1.0…1.5 |
| `alpha` (kova) | 0.20 | 0.38…0.55 |
| `depth` | 0…0.4 | 0.4…1 |

Hızlar bugünkü dekoratif parçacıklardan (~40 px/sn) bir mertebe yüksektir; 60 fps'te
streak kare başına 6–14 px ilerler, boyuyla karşılaştırılabilir — okunabilir yağmur
ancak böyle oluşur. `dt` tavanı (50 ms) korunur; uzun karede streak'ler uzamaz
(boy hızdan bağımsız sabit aralıktan gelir), sadece konum sıçrar — şeritlenme yok.

**Eğim = rüzgâr yönü (kritik kural):**

```
windX  = windBasePxS + gustPower·gustStrengthPxS        // §5, işaretli yatay px/sn
ratio  = clamp(windX / vy_effective, −0.45, +0.45)      // ≈ ±24°
dx     = boy × ratio          // streak'in yatay kayması
çizgi  = (x, y) → (x + dx, y − boy)                     // kuyruk yukarıda
```

Her streak kendi `vy`'sine göre aynı rüzgârı farklı eğimle gösterir (yavaş uzak damla
daha eğik — fiziksel olarak da doğrudur). `ratio` **hiçbir parçacıkta** ±0.45'i aşamaz
(kabul testi §9). Rüzgâr verisi yoksa `windBasePxS=0`, eğim yalnızca gust darbesinde
(−0.15…+0.15 mertebesi) belirir.

**Sıçrama halkaları (alt-parçacık):**

- Tetik: streak `y > height − 6` olunca ölür; havuzda boş yer varsa halkayı
  `(x, height − rng·height·0.06)` konumunda doğurur. **Yalnızca alt şeritte** — sayfa
  ortasında havada halka, zeminsiz tuvalde yanıltıcıdır.
- Yaşam: 0.35 sn; yarıçap elips `rx: 2→8 px`, `ry = rx·0.38`; alfa `0.35·(1−yaş/ömür)`;
  `stroke` ile çizilir (yarım yay değil, tam elips — ucuz ve okunaklı).
- Havuz: `budget − streakCount` yer, **en çok 32**; dolunca en eski halka geri
  kazanılır (yenisine yer açmak için). Toplam entity `budget`'i aşamaz (§2.2).

**Çizim tekniği — toplu stroke (zorunlu optimizasyon):**

Per-particle `save/translate/rotate` **yapılmaz**. Streak'ler alfa kovalarına göre
3 grupta tek path'te toplanır:

```
for bucket in [0.20, 0.38, 0.55]:
  ctx.beginPath()
  for p in bucket: ctx.moveTo(p.x, p.y); ctx.lineTo(p.x+dx, p.y−boy)
  ctx.stroke()   // tek strokeStyle/lineWidth başına
```

Bu, 79 streak'i ~3 stroke çağrısına indirir; `rain`'in kare maliyeti bu yüzden
parçacık sayısına göre düşük kalır (§6). `lineWidth` kova başına sabitlenir (uzak 1.0,
yakın 1.25); kova ataması üretimde yapılır.

**Doğum/sarma:** Streak üstte `y ∈ [−30, height)` rastgele doğar; altta ölür (wrap yok,
çünkü hız yüksek ve yaşam kısa — yeniden doğuş görünmez). İlk karede tüm ekran doludur
(bugünkü spawn deseni).

### 3.3 Yaprak ve taç yaprağı (`leaf`/`petal`) — mevcut, takla + esinti bağımlılığıyla

**Model:**

| Alan | `leaf` | `petal` |
| --- | --- | --- |
| `vy` | 18…42 px/sn | 12…30 px/sn |
| `vx` (taban) | −20…20 | −14…14 |
| `size` (uzun eksen) | 3.5…7.0 | 2.5…5.5 |
| `alpha` | 0.35…0.60 | 0.35…0.60 |
| `spin` (düzlem içi) | −0.8…0.8 rad/sn (mevcut) | −0.8…0.8 |
| `tumbleSpeed` | 1.2…3.2 rad/sn | 0.8…2.2 rad/sn |

**Ters-yüz dönüşü (flip):** Düzlem içi `angle` dönmesine ek olarak sahte-3B takla:

```
tumble += tumbleSpeed · dt · (1 + 1.5·gustPower)
sx = cos(tumble)                 // −1..1; işaret değişimi = arka yüz
çizim: translate → rotate(angle) → scale(sx, 1) → yol
```

`scaleX` −1..1 arasında salınırken yaprak kenarı incelir, yön değiştirir, genişler —
"tersi düzüne dönüyor" hissi budur. Yola uygulanır (gölge/çerçeve yok), maliyeti
`scale` çağrısı kadar. `|sx| < 0.08` anlarında yaprak kenar-üzeri görünür (kısa süreli,
doğal). Geometri: elips yerine **asimetrik bezier yolu** (uçları sivri oval):

```
moveTo(−s, 0) → quadraticCurveTo(−s·0.2, −s·0.52, s, 0) → quadraticCurveTo(−s·0.2, s·0.52, −s, 0)
```

Petal'de asimetri artar (bir uç daha geniş); renk tek palet rengi kalır (çok renk
uydurulmaz — palet Bölüm 1'de kapalidir).

**Savrulma + esinti bağımlılığı:**

```
sallanma   = sin(time·0.001·sway + offset) · (10 + 14·gustPower)        // mevcut 14'ün genlikli hâli
çırpınma   = vy · (0.72 + 0.28·sin(time·0.0013·sway + offset·1.7))     // düşey hızda bob (§3.3 notu)
vx_toplam  = vx + windBasePxS·0.9 + gustPower·95·yön
spin_toplam= spin · (1 + 1.5·gustPower) + windBasePxS·0.004            // rüzgâr tork ekler
```

Bob, yaprağın düşerken yavaşlayıp hızlanmasını verir; gust hem yatay savrulmayı hem
spin+takla hızını birlikte artırır — esinti "tek dürtme" değil, kısa süreli hava
davranışı olarak okunur. Yön işareti §5'teki gust yönünden gelir (bugün hep +x).

**Çizim tekniği:** Yol doğrudan her karede çizilir; **sprite yok** (bezier yolu
3 eğriden ibaret, ~100 parçacıkta bile ucuz; §6 ölçümü aksini gösterirse sprite
yedeği Bölüm 2 §e.2'deki uyarlanır kalitenin Q3 adımı olarak eklenebilir).

### 3.4 Ateş böceği (`firefly`) — mevcut, sürü + nabız ritmiyle

**Model:**

| Alan | Aralık / kural |
| --- | --- |
| Sayı | `min(budget, 48)` (efekt tavanı; masaüstünde 66 yerine 48) |
| `size` (çekirdek) | 1.6…2.8 (mevcut) |
| Hız sınırı | 16 px/sn (sürü yönlendirmesi sonrası kelepçe) |
| Küme sayısı | ≤24 parçacıkta 3 · 25–36'da 4 · >36'da 5 |
| Nabız frekansı | parçacık başına 0.55…1.05 × taban (aşağıya bkz.) |

**Sürü davranışı (yeni adım modeli — sabit hızın yerine):**

1. Her parçacık bir kümeye atanır; kümenin gezgin merkezi
   `cx(t) = ax + sin(t·0.00021·hız_i + φ_i)·W·0.09` (y için benzeri) yolunu izler
   — merkezler tuvale çizilmez, ekranın ~%9'u içinde yavaşça gezinir.
2. Parçacık hızı her kare yumuşatılarak hedefe çekilir:

```
wander = ( sin(t·0.0011·f1+o)·9 + cos(t·0.0007·f2+o·2)·6 ,  …y bileşeni benzeri )   // px/sn
spring = (merkez − konum) · 0.06                                                      // px/sn'ye orantılı çekim
hedef  = wander + spring + rüzgâr·0.15
v     += (hedef − v) · min(1, dt·0.9)                                                  // üstel yumuşatma
hız    = clamp(|v|, …, 16)
```

Üç bileşen (gezinti + küme çekimi + yumuşatma) böceğin ne ışınlanmasına ne düz
çizgiye gitmesine izin verir; küme genel dolaşımı korurken tek tek böcekler bağımsız
gezinir. **Kenar davranışı değişir:** bugünkü karşı-kenara ışınlanma yerine, 60 px
içine giren parçacıkta spring hedefi merkeze ek olarak içe doğru 12 px/sn ekler
(yumuşak dönüş). Bu, Bölüm 2 §d'deki D2-7 yorum uyuşmazlığını da fiilen düzeltir
(yorum zaten "yumuşakça geri döner" diyordu, kod ışınlanıyordu).

**Yanıp-sönme ritmi:**

```
taban     = sin(time·0.0012 · blinkFreq_i + offset)         // mevcut 0.0012 korunur
nabız     = max(0, taban) ^ 1.5                              // kısa parlama, uzun sönüklük
kapı      = 0.55 + 0.45·sin(time·0.00013 + offset·3)          // yavaş ikinci ritim (uzun uyku evreleri)
etkin     = nabız · kapı
hale alfa = 0.05 + etkin·0.16                                // yarıçap size·3
çekirdek  = 0.28 + etkin·0.62                                // yarıçap size
```

Senkronsuzluk kasti: her böceğin `blinkFreq`'i ve `offset`'i farklıdır; tüm sürü aynı
anda yanıp sönmez (senkron sürü senaryosu bir ürün kararı olmadan eklenmez).
Frekanslar < ~1.2 Hz'de tutulur ve nabız yumuşak sinüsün kuvvetidir — **keskin
aç/kapa yanıp sönmesi yoktur** (fotosensitivite, §7).

**Parıltı çizimi:** Mevcut iki-daire tekniği aynen (hale + çekirdek, `shadowBlur` yok).
**Gradient sprite opsiyonel v2:** Radyal degrade'li tek sprite'a geçilirse anahtar
`(renk, DPR sepeti 1/1.5/2, boyut sepeti)` ile bir kez üretilip `drawImage` ile
ölçeklenir; o günkü haliyle iki daire 48 parçacıkta zaten ≤96 birimdir ve sprite
karmaşıklığını haklı çıkarmaz. Karar §6 ölçümüne bırakılır.

### 3.5 Sis (`fog`) — **yeni, canvas dışı CSS degrade**

**Karar:** Sis parçacık değildir. Canvas'ta büyük yarıçaplı soluk daireler sürmek
(gradient üretimi × parçacık × kare) enerji açısından en pahalı ve en az inandırıcı
yoldur; oysa durağan degrade, tek boyama ile aynı hissi verir.

**Model (CSS, tint div'inin `backgroundImage`'ine ek katmanlar):**

```
radial-gradient(ellipse 85% 42% at 18% 92%, {fog} 0%, transparent 70%),
radial-gradient(ellipse 70% 38% at 78% 100%, {fog} 0%, transparent 68%),
linear-gradient(180deg, transparent 52%, {fogStrong} 100%)
```

- `{fog}` / `{fogStrong}`: Bölüm 1 palet `tint` renginin desatüre türevi yerine
  **sıcak/nötr sabit** `rgba(203, 213, 225, α)` önerilir (α: 0.05…0.10 bandı, taslak).
  Gerekçe: sis her mevsimde aynı nötr renkte okunur; mevsim rengi (turuncu/pembe)
  sis olarak yanlış okunur. Nihai değer palet kararıyla sabitlenir.
- **Animasyon v1'de yok:** Tam ekran sabit katmanın `transform` animasyonu düşük
  cihazlarda sürekli kompozit yüzey yükü üretir; degrade zaten kendi başına "sis"
  olarak okunur. İstenirse v2'de yalnızca Q0 kademesinde ve 120 sn'lik tek
  `translateX(−1.5%) ↔ 0` salınımı (ölçüm şartıyla) eklenebilir — §6.4.
- `backdrop-filter` / `filter: blur` **yasak** (içerik üstüne blur pahalıdır ve
  katman içerik arkasındadır; blur uygulanacak içerik yoktur).
- Maliyet: tema/boyut değişiminde tek boyama; rAF yok, kayıt yazma yok. Tint ile
  aynı div'de olduğu için ikinci kompozit yüzey de açılmaz.

Sis + yağış birlikte olabilir (örn. çisenti+sis): sis CSS'de kalır, `rain` canvas'ta
çizilir — §0'daki "tek istisna" budur. Sis + kar da aynıdır.

### 3.6 Toz/parıltı (`mote`) — değişiklik yok

Mevcut model (yükselen soluk daireler, yaz gündüzü) referans olarak kalır; yalnız
§2.2 bütçe formülü ve §5 rüzgâr terimi (`windBasePxS·0.3`) kendisine de uygulanır.
Yeni parametre aranmaz.

---

## 4. Hava şiddeti → parametre eşlemesi

### 4.1 Şiddet kaynağı ve bantlar

`intensity ∈ [0,1]` sağlayan adaptörün işidir (Bölüm 6 §6.5.3 blend tablosu); bu spek
bandı ve çarpanları sabitler. Sağlayıcı yağış miktarı (mm/sa) gelirse taslak karşılık:
`0.1→0.15 · 2.5→0.35 · 7.6→0.55 · 25→0.80 · 50→1.0` (meteorolojik eşik iddiası değil,
kalibre edilecek taslak karşılıktır).

| Bant | `intensity` | Yağmur | Kar | Yaprak (rüzgârla) | Ateş böceği | Sis |
| --- | --- | --- | --- | --- | --- | --- |
| Yok | 0 | — (efekt yok) | — | — | — | — |
| Hafif | >0…0.33 | streak 50–65% | lapa oranı ↓ | takla hızı ×0.9 | nabız ×0.9 | α ×0.6 |
| Orta | 0.34…0.66 | streak 65–85% | lapa oranı baz | takla ×1.1, spin ×1.2 | baz | α baz |
| Şiddetli | 0.67…1 | streak 85–100%, boy ×1.15 | lapa oranı ↑, `vy` ×1.1 | takla ×1.3, savrulma ×1.4 | nabız ×1.1 | α ×1.3 (tavan 0.12) |

### 4.2 Parametre çarpanları (bantı kesikli değil, doğrusal uygula)

```
countFactor(kind, I)   = yağışta 0.50 + 0.50·I · kar 0.55 + 0.45·I · yaprakta 0.85 + 0.15·W
speedFactor            = 0.85 + 0.30·I        (yağmurda 0.80 + 0.40·I)
sizeFactor             = 0.90 + 0.20·I        (tüm aralıklar bu çarpanla kelepçelenir)
alphaFactor            = 0.80 + 0.20·I
```

`W` yaprakta rüzgâr şiddetidir (`|windBasePxS| / 160` kelepçeli). Çarpanlar üretimde
uygulanır; yaşam süresince, şiddet değişse bile parçacık hızları sabit kalır (değişim
yalnızca yeniden kurulumda — §2.1). Yoğunluk her durumda `[0.45, 1.1]` bandında kelepçeli
kalır (§2.2); `countFactor` onun üstüne biner, bandı aşamaz (son kısılma 110).

### 4.3 Dekoratif (hava verisiz) varsayılanlar — bugünkü davranışın karşılığı

| Mevsim/faz | `kind` | `countFactor` | Ek not |
| --- | --- | --- | --- |
| Kış (tümü) | `snow` | 1 (yoğunluk 1.1) | Lapa oranı baz |
| İlkbahar | `petal` | 1 (0.85) | Takla baz hız |
| Sonbahar | `leaf` | 1 (0.9) | Takla ×1.1 (`W` yok, gust artırır) |
| Yaz gece | `firefly` | 1 (0.6) | Sürü 3–5 küme |
| Yaz gündüz | `mote` | 1 (0.45) | Değişiklik yok |

Hava aktifken (Bölüm 6 blend'i) `kind` hava grubundan gelir; takvim `kind`'i yalnızca
veri yok/bayat durumunda kullanılır (fail-closed düşüş). **Bu spek hangi durumda hangi
kind'in seçileceğine karar vermez** — Bölüm 6 §6.5.3 tablosu + §6.5.5 düşme matrisi
otoritedir; burada yalnızca seçilen kind'in nasıl çizileceği sabitlenir.

---

## 5. Rüzgâr esintisi (gust) arayüzü

### 5.1 Bugünkü durum (Bölüm 2 §a.6)

Tek kaynak: vurgu saati sayaç artışı → bileşende `gustAtRef` → 1.6 sn doğrusal zarfa →
yatay itme (95 / 18 px/sn). Sürekli rüzgâr kavramı yoktur; esinti 15/27/45 dk'lık
vurgu aralığıyla çakışır (ses kapalıyken bile `full`'da görsel darbe gelir).

### 5.2 Önerilen arayüz — tek sahip, iki kaynak, iki bileşen

```ts
interface GustState {                    // hook'ta üretilir, bileşen tüketir
  seq: number;                           // monoton sayaç (bugünkü `gust` alanının karşılığı)
  startedAtPerfMs: number;               // performance.now tabanında başlangıç; yoksa -Infinity
  durationMs: number;                    // varsayılan 1600 (bugünkü pencere korunur)
  direction: +1 | -1;                    // yatay işaret; dekoratifte +1
  strengthPxS: number;                   // darbe tepe hızı; dekoratifte 95 (firefly'da ×0.19 ≈ 18)
  source: 'accent' | 'weather' | 'none';
}
```

- **Sürekli rüzgâr ≠ gust:** `windBasePxS` (§2.1) sürekli zemindir, hava verisinden
  gelir (örn. 10 m/s ≈ 36 km/sa → taslak dönüşüm `pxS = clamp(kmh·2.2, 0, 180)`;
  36·2.2 ≈ 79 px/sn). Gust bunun üstüne binen 1.6 sn'lik zarftır. Efekt adımında:
  `windX = windBasePxS + direction · strengthPxS · gustPower(t)`.
- **Kaynak önceliği:** Hava aktif ve güncelken (`source: 'weather'`) vurgu saati
  gust üretmez — çift dürtme yok. Hava yokken bugünkü davranış (`source: 'accent'`)
  aynen sürer. İki kaynak asla aynı anda `seq` artırmaz.
- **Zarf saf fonksiyonu:** `gustPowerAt(state, nowPerfMs) = clamp(1 − yaş/duration, 0, 1)`
  (yaş≥duration veya `startedAt=-Infinity` ise 0). Bileşen her kare bunu hesaplar;
  tarih damgası ref'te tutulur, React render'ı gerekmez (gust başına tek state, kare başına değil).

### 5.3 Ses senkronu sözleşmesi (ses spekine devredilen arayüz)

Ses katmanı kendi zamanlayıcısını **kurmaz**; aynı `GustState`'i abonelikle izler:

- Ses tarafı `seq` değişimini dinler ve `startedAtPerfMs`'den itibaren kendi zarfını
  (örn. 1.2–2 sn'lik fade-in/out) başlatır. Görsel zarf (1.6 sn) ile ses zarfı aynı
  başlangıçtan beslenir, aynı süreye kilitlenmek zorunda değildir.
- Görsel taraf sese bağımlı değildir: ses kapalıyken/kilitliyken bile `gust` görseli
  sürer (bugünkü davranış). Tersi de geçerlidir — ses, görselin `particlesActive`
  olmasını beklemez.
- Çift ses yasağı (Bölüm 6 / ana plan §4) aynen: tek saat, tek `seq`. Ses speki
  builder sürelerini/şiddetini kendi içinde kilitler; görsel taraf `strengthPxS`'i
  ses şiddetinden **türetmez** (iki ölçek birbirinden bağımsız sabitlenir).

### 5.4 Kurulum esintisi (D2-5) — karar önerisi

`gustAtRef`'in kurulumda `performance.now()`'a eşitlenmesi belgelenmemiş bir yan
davranıştır. **Öneri: kaldır.** `startedAtPerfMs` başlangıçta `-Infinity` olur,
ilk gerçek olayda dolar. Sayfa "açılışta bir savrulmayla" başlamaz; ilk efekt
darbesi ilk vurgu/gust olayında gelir. Yanlış çıkarsa geri dönüş tek satırdır
(kurulumda bilinçli `seq=1` üretmek, `source: 'decorative'` etiketiyle).

---

## 6. Performans bütçesi ve uyarlanır kalite

### 6.1 Maliyet modeli ve efekt başına tahmin

Birim: ~5 px CSS yarıçaplı tek `fill` yolu = **1 çizim birimi**. Tahminler planlama
değerleridir; cihaz ölçümüyle doğrulanmadan tavan sayılmaz (§9.4 ölçüm listesi).

| Efekt | Entity (maks) | Birim/entity | Maks birim/kare | Not |
| --- | --- | --- | --- | --- |
| `snow` | 110 | 1.0 | **110** | İnce/normal/lapa aynı daire yolu |
| `rain` | 79 streak + 32 halka | 0.35 (toplu) / 0.8 | **~53** | 3 toplu stroke; halkalar ortalama ~12 canlı |
| `leaf` | 99 (0.9×110) | 1.6 | **~158** | Bezier + `save/rotate/scale` |
| `petal` | 94 | 1.6 | **~150** | `leaf` ile aynı yol |
| `firefly` | 48 (tavan) | 2.0 | **96** | Hale + çekirdek |
| `mote` | 50 | 1.0 | 50 | Referans |
| `fog` | 0 (canvas) | — | **0** | Tek boyama (CSS), rAF yok |

**Birleşik tavan:** entity ≤ **110**/kare ve çizim birimi ≤ **160**/kare. İki tavandan
biri dolmadan öteki dolabilir (örn. 48 böcek = 96 birim, entity tavanının altında);
uygulama her ikisini de denetler. Hedef: orta seviye cihazda canvas adım+çizim
**≤4 ms/kare** (60 fps çerçevenin ~%25'i); bu hedef değil, ölçüm kapısıdır (§10).

Her parçacıkta `save/restore/translate/rotate` maliyeti (`snow`/`mote` dahil) bilinsin:
`rain`'de toplu çizim bunu bilinçli olarak kaldırır; diğerlerinde mevcut desen sürer
(≤110 parçacıkta kabul edilebilir, Q3 kademesinde sadeleşir §6.3).

### 6.2 Tuval bellek tavanı (yeni sertleştirme adayı)

Bugün piksel tavanı yok (2560×1440 @DPR2 ≈ 59 MB, Bölüm 2 §d.2). Öneri: arka plan
pikseli ≤ **4 MP** (`width·height·dpr²`); aşılırsa boyutlandırmada DPR önce
azaltılır (§6.3 sırasının boyutlandırma anındaki karşılığı). 1920×1080 @2 = 8.3 MP
olduğundan bu tavan masaüstünde DPR'yi ~1.4'e çeker — görsel kayıp arka plan
katmanında ayırt edilemez; bunun cihazda doğrulanması kabul şartıdır (§10).

### 6.3 Kademeli düşürme sırası (önce sayı, sonra DPR)

Kalite kademeleri, kare süresi geri beslemesiyle (§6.4) yönetilir. **Sıra sabittir:**

| Kademe | `qualityFactor` (sayı) | DPR tavanı | Alt-efekt | Tetik |
| --- | --- | --- | --- | --- |
| Q0 | 1.0 | 2 | tam | başlangıç |
| Q1 | 0.7 | 2 | tam | Adım 1: sayı ×0.7 |
| Q2 | 0.45 | 2 | tam | Adım 2: sayı ×0.45 |
| Q3 | 0.45 | 1.5 (piksel tavanı) | tam | Adım 3: önce DPR |
| Q4 | 0.30 | 1.0 | sadeleşme* | Adım 4: DPR 1 · Adım 5: alt-efekt kapat |

\* Adım 5 (son çare, sayı ve DPR'dan sonra): sıçrama halkaları kapalı, yaprak taklası
düz elipse döner, ateş böceği tek daireye (halesiz) iner. **Asla** ilk adım değildir.

Yükseltme: kademe başına en az 5 sn sakin dönem + üstel ortalama eşik altı → tek
kademe yukarı. Salınımı önlemek için her değişim arasında ≥3 sn soğuma süresi.

### 6.4 Kare süresi geri beslemesi

```
drawMsEma  = 0.9·önceki + 0.1·(adım+çizim süresi)     // performance.now() döngü etrafında
frameEma   = rAF aralığı üstel ortalaması             // 120 Hz ekranda ~8.3 ms normaldir
değerlendir: her 60 karede bir
  drawMsEma > 5 ms  → bir kademe düş
  drawMsEma < 2.5 ms ve 600 kare sakin → bir kademe çık
```

- Ölçülen şey bekleme süresi değil **iş süresi**dir; 120 Hz'de iş iki katına çıktığında
  kademe düşürme sistemi kendiliğinden devreye girer (ayrı FPS sınırı gerekmez).
  İstenirse ek önlem: >60 Hz'de her ikinci rAF'ı atlamak — bu spek bunu **önermez**
  (hareket akıcılığı kaybı, kazanç belirsiz); önce kademe sistemi ölçülür.
- Boyutlandırma: `resize` dinleyicisine ~120 ms debounce + DPR değişiminin
  `matchMedia('(resolution: …dppx)')` ile izlenmesi (Bölüm 2 §e.2). Debounce sırasında
  mevcut tuval korunur; yeniden boyutlandırma tek seferde yapılır, parçacıklar
  `slice`/serpme ile uyumlanır (bugünkü desen, §2.2 dışı davranış değişmez).
- Pil/yük sinyali (`navigator.getBattery`, `effectiveType`) bu spekte **yoktur**.
  Kare süresi tek geri besleme sinyalidir; pil kapısı ayrı ürün kararıdır.

---

## 7. Erişilebilirlik

### 7.1 Hareket azaltma — her efektin durgun karşılığı

`prefers-reduced-motion: reduce` varken canvas hiç kurulmaz (mevcut kapı aynen).
Fark, bu spekle gelen **durgun karşılığın** efekt-özgü olmasıdır:

| Efekt | Durgun karşılık (reduced-motion'da) | Gerekçe |
| --- | --- | --- |
| `snow` | Tint + sabit noktalar: 8–10 küçük radyal nokta (konumları sabit dizi, §3.1 dağılımıyla uyumlu) | Dekoratif; bilgi taşımaz, yine de "kar" hissi kalır |
| `rain` | Sabit ince diyagonal degrade: `repeating-linear-gradient` (1 px çizgi / 14 px adım), açı rüzgâr eğiminden (`105° ∓ atan(ratio)`) | Yağış hava fazında **bilgi** taşır; tamamen kaldırmak bilgi kaybıdır |
| `leaf`/`petal` | Yalnızca tint (bugünkü davranış) | Durgun yaprak silueti CSS ile okunmaz; sahte şekil yanıltır |
| `firefly` | Tint + sabit parıltı noktaları (6–8 nokta, soluk yeşil/sarı degrade) | Noktalar durgundur, nabız yoktur |
| `fog` | Aynı CSS degrade (zaten durgun) | Karşılık gerekmez; animasyon v1'de zaten yok |
| `mote` | Yalnızca tint | Bilgi taşımaz |

- Durgun desenler tint div'inin `backgroundImage` listesine eklenir (yeni katman açılmaz),
  konum dizileri modül sabiti olarak önceden tanımlıdır (render başına rastgele üretilmez).
- Uygulama notu: `snow`/`firefly` durgun noktaları v1'de **opsiyonel** işaretlidir —
  ürün kararı "yalnızca tint yeterlidir" derse tablo o satırları tint sütununa çeker.
  `rain` satırı hava fazı aktifse zorunludur; dekoratif modda `rain` zaten seçilmez.
- Panel iletisi: bugünkü davranış sürer — panel, hareket azaltma gerekçesini kendi
  sorgusuyla gösterir (Bölüm 2 §a.10). Durgun karşılığın varlığı panel metnine yansımaz.

### 7.2 Şeffaflık azaltma (`prefers-reduced-transparency`)

- Sorgu destekleniyorsa (`matchMedia('(prefers-reduced-transparency: reduce)')`)
  ikinci bir dinleyici: tint/sis alfaları **yükseltilir** (düzleşir), katmanların
  üst üste degrade sayısı azaltılır; canvas `opacity-80` çarpanı 1.0'a çekilmez,
  parçacık alfaları alt bantta tutulur (şeffaf hale üzerinde okunabilirlik zaten içerik
  yüzeylerine aittir — katman metin taşımaz, Bölüm 2 §a.10).
- Desteklenmeyen tarayıcıda hiç davranış değişmez (sorgu her zaman `false` döner,
  hata fırlatılmaz).
- Bu kapı, kullanıcı OS ayarına saygı içindir; ürün varsayılanı değildir ve
  `data-ambience`'a yansıması spek dışıdır (QA kararı).

### 7.3 Diğer erişilebilirlik notları

- **Fotosensitivite:** Nabızlar yumuşak sinüs kuvvetidir (keskin aç/kapa yok),
  tekil frekans <~1.2 Hz, senkronsuzdur. **Şimşek/ani parlama bu spekte yoktur** —
  Bölüm 2 §e.1'deki ürün/güvenlik kararı olmadan eklenemez.
- **Zorunlu renkler:** `forced-colors: active` altında canvas degrade'leri tarayıcıya
  göre kaybolabilir; katman dekoratif olduğundan yedek "düz tint veya katmanı gizle"dir
  (Bölüm 2 §e.3) — uygulama sırasında `@media (forced-colors: active)` satırıyla
  tint div'i gizleme/gizlememe kararı tek yerde alınır.
- Katman `aria-hidden`, `pointer-events-none`, odaklanabilir öğe yok — değişmez.
  Durdurma yolu: kullanıcı `full → calm/off`; ayrıca OS ayarı.

---

## 8. Kenar durumları

| # | Durum | Davranış / spek |
| --- | --- | --- |
| V1 | `intensity = 0` (açık hava) | Birincil efekt yok; uydurma parçacık yok. Sis de yoksa tint yalnız |
| V2 | Aşırı rüzgâr (`windRatio` kelepçe dışı) | `ratio` ±0.45'te kesilir; yağmur yataylaşmaz, yapraklar uçup gitmez (wrap korur) |
| V3 | Gust sırasında sekme gizleme | `startedAtPerfMs` eskir; dönüşte zarf süresi dolmuşsa `gustPower=0` (uyandırma darbesi yok) |
| V4 | Gust sırasında tür değişimi | Zarf sürer ama yeni effect yeniden kurulur; ilk karede `gustPower` uygulanır (kabul edilebilir, 1.6 sn içinde söner) |
| V5 | `calm` modda gust olayı | Sayaç artışı sürerse bile çizim yoktur (bugünkü C11); hava kaynaklı gust da aynı — tüketici yoksa zarf boşa gider |
| V6 | Çok hızlı boyutlandırma | 120 ms debounce (§6.4); streak'ler alt şerit halkalarını da düşürür, havuz boyu `budget`'e göre yeniden hesaplanır |
| V7 | DPR değişimi (monitör taşıma, zoom) | `resolution` izleyicisi küçük gecikmeyle yeniden boyutlandırır; tuval bir kare temizlenir, ses/sıçrama durumu sıfırlanır |
| V8 | Küçük pencere (200×200) | `budget` 14'te kalır (son kısılma); ateş böceği tavanı 48 uygulanmaz (14<48), yağmurda streak 10 + halka 4 |
| V9 | Sıçrama havuzu dolu | En eski halka geri kazanılır; streak kaybı yoktur, yalnızca görsel halka eksilir |
| V10 | Küme merkezi ekran dışına taşma eğilimi | Merkez gezinme genliği %9 ile sınırlı; spring ayrıca ekran kenarından 60 px içinde içe iter — böcek tuval dışına çıkmaz, ışınlanma yok |
| V11 | `devicePixelRatio = 0`/NaN, bağlam `null` | Mevcut güvenli düşüşler (Bölüm 2 §c C1–C2) aynen; sis CSS'i bu durumda bile çizilirse sorun değil (ton katmanıdır) |
| V12 | Hava verisi bayatlayıp tür eski şiddete dönerken | Adaptör `kind`'i takvimdekine çevirir (§4.3); zarf/süreç bu spekin dışındadır |

---

## 9. Deterministik test fikirleri

### 9.1 Dikişler

- **Tohumlu RNG enjeksiyonu (§2.4):** Test, sabit tohumlu (örn. mulberry32, tohum 42)
  rng ile `spawnParticle` çağırır; aynı tohum → aynı ilk N parçacığın alanları (snapshot).
  Üretim kodu `Math.random` adaptörünü enjekte eder.
- **Sayaç enjeksiyonu:** `stepParticle`'a sabit `dt` ve `timeMs` verilir; rAF/`performance.now`
  test yolunda yoktur. Gust zarfı `gustPowerAt(state, t)` saf fonksiyonudur.
- **Çizim kaydedici:** Sahte `ctx` (çağrıları kaydeden nesne) ile `draw/flush` çağrı sayıları
  ve grupları doğrulanır (örn. yağmurda stroke çağrı sayısı ≤ kova sayısı).

### 9.2 Test tablosu (önerilen `it` listesi)

| # | Test | Kilitlediği kural |
| --- | --- | --- |
| T1 | Bütçe formülü: 390×844 yaz gündüzü → 14; 1920×1080 kış → 110; şiddet ×0.5 küçük ekran → 14 (alt kısılma) | §2.2 son kısılma (D2-1) |
| T2 | Tohumlu spawn tekrarlanabilirliği (aynı tohum, aynı ilk 5 alan kümesi) | §2.4 |
| T3 | Kar: `size`–`vy` korelasyonu (büyük `z`, küçük `vy` bandı üretmez; jitter payı içinde monoton bant) | §3.1 |
| T4 | Yağmur eğimi: `windX=200, vy=600` → `ratio` 0.333; `windX=600` → 0.45 kelepçesi | §3.2 |
| T5 | Yağmur toplu çizim: 30 streak'te stroke çağrısı ≤3, `save` çağrısı 0 | §3.2 |
| T6 | Sıçrama havuzu: dolunca en eski geri kazanılır, toplam entity `budget`'i aşmaz | §3.2 |
| T7 | Yaprak taklası: `tumble` ilerledikçe `scaleX` ∈ [−1,1] ve işaret değiştirir; gust'ta `tumbleSpeed` etkin hızı artar | §3.3 |
| T8 | Ateş böceği nabzı: alfa ∈ [0.05…0.85] bandında, senkronsuz (iki böceğin `offset`'i farklı fazda), hız ≤16 px/sn | §3.4 |
| T9 | Ateş böceği sürü: 1000 sabit adım sonunda tüm parçacıklar tuval içinde, küme merkezine ortalama uzaklık başlangıçtan küçük | §3.4 |
| T10 | Gust zarfı: t=başlangıç→1.0, yarı süre→0.5, süre→0, `-Infinity` başlangıç→0 | §5.2, §5.4 |
| T11 | Sis canvas'sızdır: `kind=fog` iken canvas düğümü/çizimi yok, tint degrade'inde sis katmanı var | §3.5 |
| T12 | Uyarlanır kalite: sentetik `drawMs` dizisi >5 ms EMA → Q1 (sayı), ikinci aşamada DPR, `qualityFactor` sırası doğrulanır; sakin dönemde tek kademe çıkış | §6.3–6.4 |
| T13 | Reduced-motion: her `kind` için canvas yok; `rain`'de durgun degrade sınıfı/atanan açı, `fog`'da degrade aynen | §7.1 |
| T14 | Şiddet 0 → entity 0 (`rain`/`snow`), `fog` α=0 | §2.1, §4 |

### 9.3 Görsel regresyon (opsiyonel, ayrı iş)

Tohum + sabit adım sayısı (örn. 120 adım) ile üretilen karelerin piksel özeti
(boyut/alpha kanal ortalaması gibi kaba bir ölçüt) kilitlenebilir; GPU/
tarayıcı farkı nedeniyle tam piksel eşitliği **hedeflenmez**. Bu, Bölüm 6 §6.1.2'deki
bileşen testi boşluğunun ilk adımıdır ve bu spekin kabul şartı değildir (§10.3'te ayrı).

### 9.4 Ölçüm listesi (uygulama öncesi cihaz doğrulaması)

- [ ] Düşük cihazda (ör. giriş Android) `drawMsEma` Q0'da; eşikler (5 ms / 2.5 ms) kalibre edilir.
- [ ] 4 MP piksel tavanının masaüstünde bulanıklık yaratmadığı gözle denetlenir.
- [ ] Yaprak bezier + `scale` maliyetinin 1.6 birim varsayımını doğrulayan mikro ölçüm.
- [ ] Sis animasyonu v2 istenirse tam ekran transform maliyetinin ölçümü (v1 durgun olduğundan kapı değildir).

---

## 10. Kabul kriterleri

### 10.1 Karar ve bütçe kapıları

- [ ] D2-1 kararı yazılıdır ve §2.2 formülü (çarpım sonrası kısılma, aralık 14..110)
      T1 örnekleriyle doğrulanmıştır; aksi karar verildiyse bu belgenin tüm sayıları
      (110 tavan, §6.1) aynı değişiklikte güncellenir.
- [ ] Kurulum esintisi (§5.4) kararı uygulanmıştır: `source:'none'` başlangıcında
      ilk 1.6 sn'de itme yoktur (T10).

### 10.2 Efekt doğruluğu

- [ ] Her efekt §3 tablosundaki aralıklarla üretilir; aralık dışı değer üreten spawn yolu yoktur (T3, T7, T8).
- [ ] Yağmur eğimi ±24° kelepçesini aşmaz, toplu çizim uygulanır, `save/rotate` streak başına yoktur (T4, T5).
- [ ] Sıçrama halkaları yalnızca alt şeritte doğar; havuz tavanı ve geri kazanımı T6 ile kilitlidir.
- [ ] Yaprak taklası `scaleX=cos(tumble)` ile ters-yüz hissi verir; gust spin/takla hızını artırır (T7).
- [ ] Ateş böceği sürüsü küme çekimi + yumuşatılmış hız ile gezinir, tuval dışına çıkmaz; nabız senkronsuz ve yumuşaktır (T8, T9).
- [ ] Kar derinliği korelasyonu T3 ile kilitlidir; lapa oranı şiddet bandına uyar.
- [ ] Sis canvas kullanmaz, tint div'ine degrade ekler, `backdrop-filter`/`shadowBlur` yoktur (T11).

### 10.3 Performans ve erişilebilirlik

- [ ] Birleşik tavanlar (entity ≤110, birim ≤160) her `kind` ve her şiddet bandında denetlenir; aşım durumunda kademe düşürme sırası sayı→DPR→alt-efekt biçimindedir (T12).
- [ ] Piksel tavanı (§6.2) ve boyutlandırma debounce'u (§6.4) uygulanmıştır; §9.4 ölçümleri dosyalanmıştır.
- [ ] Reduced-motion'da §7.1 tablosundaki durgun karşılıklar vardır; canvas yoktur (T13).
- [ ] Şeffaflık azaltma ve zorunlu renkler kapıları desteklendiği ölçüde §7.2–7.3 davranışındadır (desteksiz tarayıcıda no-op).
- [ ] Hiçbir efekt metin, odak veya tıklama çalmamaktadır; 390 px'te yatay taşma yoktur (mevcut QA §12.9).

### 10.4 Dürüstlük

- [ ] Katman hâlâ yalnızca dekoratiftir: `intensity=0`'da parçacık uydurulmaz (T14),
      hava etiketi/panel dili bu belgeden **değişmez** (Bölüm 5/6 sözleşmeleri).
- [ ] Şimşek/ani parlama efekti yoktur; fotosensitivite notu §7.3'teki sınırlar içindedir.

---

## 11. Uygulama sırası önerisi (bu spek sonrası)

1. **Karar + iskelet:** D2-1 düzeltmesi, §2.4 enjeksiyon dikişleri, §5.4 kurulum esintisi
   kararı. (Diğer her şeyin üstüne bina edileceği temel; T1/T2/T10 bu adımda kilitlenir.)
2. **Mevcut türlerin derinleştirilmesi:** kar derinliği (§3.1), yaprak taklası (§3.3),
   ateş böceği sürüsü/nabzı (§3.4). Risk düşük — türler/zaman zaten yayında.
3. **Yeni türler:** `rain` (toplu çizim + sıçrama, §3.2) ve `fog` CSS'i (§3.5).
   `rain` hava fazına bağlanmadan önce dekoratif kış/sonbahar profilinde de seçilebilir
   olmamalıdır — seçim kuralı Bölüm 6 blend'inin onayı bekler (§4.3).
4. **Uyarlanır kalite:** §6.3–6.4 kademeleri + piksel tavanı, §9.4 ölçümleriyle.
   (2–3'ün maliyetleri ancak bu adımda cihazda doğrulanabilir; adım sırası bu yüzden
   "önce ölç, sonra sertleştir" değil, "sertleştirme kancasını erken koy" biçimindedir.)
5. **Durgun karşılıklar:** §7.1 — `rain` satırı hava fazı aktifse zorunlu, diğerleri
   ürün kararına tabidir.

> *Bu belge spektir; kod değişikliği içermez. Parametreler (özellikle §3 aralıkları,
> §4 çarpanları ve §6 eşikleri) uygulama öncesi kalibrasyon + cihaz ölçümü bekler;
> kalibrasyon sonucu bu belgenin aralıklarını günceller, sözleşmeleri (kapılar, tavan
> sırası, tek birincil efekt, gust arayüzü) değiştirmez.*
