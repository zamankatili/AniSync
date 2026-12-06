# Bölüm 9 — Efekt orkestrasyonu: ses + görselin koşula göre birleşimi

> **Durum:** *spec* — kod değiştirmez, commit içermez. Tarih: 6 Aralık 2026.
> **Kapsam:** Hava sesi ve görsel efektlerin **birlikte** hangi koşulda, hangi
> kombinasyonla, hangi yoğunlukta ve hangi zamanlamada devreye gireceği; hava
> girdisinin saf mevsim motoruyla birleşme kuralı; tercihler, panel sunumu,
> gizlilik/dürüstlük güncellemesi ve fazlı uygulama sıralaması.
> **Kapsam dışı (kardeş spekler):** Ses sentezinin ayrıntısı Bölüm 07'de
> (`07-audio-weather.md`, paralel yazılıyor), parçacık/ton çiziminin ayrıntısı
> Bölüm 08'dedir (`08-visual-weather.md`, paralel yazılıyor). Bu belge onları
> **tekrar etmez**; bunun yerine ikisinin de uymak zorunda olduğu arayüzleri,
> karar tablolarını ve zamanlama sözleşmesini burada sabitler. Bölümlerdeki
> kurucu/draw parametreleri (frekanslar, hız aralıkları, degrade alfaları)
> buraya taşınmaz.
> **Dayanaklar:** [01-season-engine.md](./01-season-engine.md) (saf motor),
> [03-audio-and-schedule.md](./03-audio-and-schedule.md) (15/27/45 saati),
> [05-privacy-and-paused-routes.md](./05-privacy-and-paused-routes.md)
> (P/H/A sözleşmeleri), [04-store-and-control-ui.md](./04-store-and-control-ui.md)
> (depo zarfı + panel desenleri), [06-tests-qa-and-next-steps.md](./06-tests-qa-and-next-steps.md)
> §6.5 (hava fazı seçenek analizi; 45 dk / 3 sa bayatlık önerisi oradan gelir).
> Kod tabanı: `src/lib/ambience/season.ts`, `src/lib/ambience/schedule.ts`,
> `src/store/useAmbienceStore.ts`, `src/components/AmbienceControl.tsx`,
> `src/hooks/useSeasonalAmbience.ts` (+ tüketici `SeasonalAmbience.tsx`).

---

## 9.0 Yönetici özeti — bu belgenin verdiği beş karar

| # | Karar | Özet |
| --- | --- | --- |
| O1 | **Birleşme kuralı** | Hava, mevsim varsayılanını **kısmen ezer** (blend, Bölüm 6 §6.5.3-M2): mevsim/faz *etiketi ve palet kimliği* takvimden kalır; parçacık, ses ve yoğunluk hava > mevsim önceliğiyle seçilir. |
| O2 | **Tek saat** | 15/27/45 tabanlı vurgu saati orkestrasyonun **tek** zamanlayıcısıdır. Hava yenilemesi, şehir seçimi, koşul değişimi **anında ses/esinti üretmez**; bir sonraki planlı atış yeni efektle çıkar. Yatak sesleri (Bölüm 07 tanımlarsa) saatten bağımsız yaşam döngüsüne sahiptir ve aktifken vurgu saatini **bastırır** (üst üste binme yok). |
| O3 | **Bayatlık** | Taze ≤45 dk tam etki; 45 dk–3 sa "bayat ama etiketli" **azaltılmış** etki; >3 sa veya girdisiz → mevcut dekoratif mevsim davranışı (fail-closed). |
| O4 | **Arayüzler** | Orkestratör tek saf fonksiyon üretir (`EffectiveAmbience`); ses tarafı `audio` alanını, görsel taraf `visual` alanını tüketir. İki taraf da **zamanlayıcı, ağ ve depo okuması yapamaz** — yaşam döngüsü hook'a aittir. |
| O5 | **Sıralama** | Önce uyuşmazlık/test altyapısı (Faz 0), sonra saf orkestrasyon (Faz 1), sonra **görsel** (Faz 2), en son **ses genişlemesi** (Faz 3). Gerekçe §9.6'dadır. |

Tasarım ilkeleri Bölüm 5'ten devralınır ve bu belge boyunca değişmez:
opt-in + fail-closed varsayılan, duraklatılan-rota/reduced-motion/genel-ses
kapılarının aynen sürmesi, konumun varsayılan olarak cihazda kalması,
[`/api/geo`'nun](#94-gizlilikdürüstlük-güncellemesi) hava kaynağı olarak
kullanılmaması (Bölüm 5 §5.1.4, Bölüm 6 §6.5.2-L3 reddi).

---

## 9.1 Koşul matrisi — kural-tabanlı eşleme (96 hücre yazılmadan)

### 9.1.1 Neden matris tablosu değil, kural zinciri

Ham uzay 4 mevsim × 4 faz × 6 hava koşulu = **96 hücre**dir. Bunların
tümünü tek tek yazmak hem belgeyi şişirir hem de testin "tabloyu aynen
kopyala" yarışına dönüşmesine yol açar (Bölüm 01 §e.3-6 aynı uyarıyı yapar).
Motorun mevcut yapısı zaten çarpımsal değil **öncelikli**dir
(`particleFor`/`accentFor`/`densityFor`, `season.ts:89-108`): fazların
`dawn/day/dusk` üçlüsü motor için tek davranış sınıfıdır (ayrım yalnızca
etiket ve `data-ambience` özniteliğindedir — Bölüm 01 §a.6). Orkestrasyon
aynı deseni sürdürür; **etkin davranış uzayı 4 mevsim × 2 faz-sınıfı × 6 hava
= 48**dir ve bu 48 bile aşağıdaki üç katmanlı kural zincirinden üretilir,
ayrı ayrı listelenmez.

### 9.1.2 Kural zinciri (uygulama sırası)

```
1. KAPILAR (etkiyi tamamen keser; hava bunları aşamaz)
   mode=off  ·  duraklatılan rota  ·  sekme gizli  ·  (ses için) genel ses
   kapalı / kullanıcı aktivasyonu yok  ·  (parçacık için) reduced-motion
        ↓ kapalıysa: bugünkü davranış (ton/null, sessizlik, saat yok)
2. TAKVİM VARSAYILANI (Bölüm 01 matrisi; hava yokken aynen geçerli)
   getAmbienceProfile(date, hemisphere) → {particle, accent, density, palette}
        ↓
3. HAVA EZME (§9.1.4 tablosu; yalnızca taze/bayat-etiketli WeatherSnapshot
   varken ve hava tercihi açıksa uygulanır; şiddet bantları §9.1.5)
        ↓
4. BAĞLAM DEĞİŞTİRİCİ (§9.4.3'teki deniz-kenarı gibi kullanıcı bildirimli
   bağlamlar; yalnızca hava etkisi aktifken ve koşul uyumluysa ince ayar)
        ↓
5. SINIRLAR: density ∈ [0.45, 1.1]; gustStrength ∈ [0,1];
   ses tavanı ACCENT_CEILING (0.05) Bölüm 03'teki gibi aynen.
```

Öncelik cümlesi: **kapılar > hava > bağlam > takvim varsayılanı**, mevsim/faz
*etiketi* ise hava kuralından etkilenmez (O1). Palet kimliği de takvimindir;
hava yalnızca Bölüm 08'in belirleyeceği bir *ton kısıcı* (`tintModifier`,
örn. sis/fırtınada azaltma) isteyebilir, paleti değiştiremez.

### 9.1.3 Katman 2 — takvim varsayılanları (mevcut motor, tekrar özeti)

Bölüm 01 §a.6'daki 16 hücre, fazlar davranış sınıfına indirgenerek:

| Mevsim | Gündüz sınıfı (`dawn/day/dusk`): parçacık / vurgu / yoğunluk | Gece (`night`): parçacık / vurgu / yoğunluk |
| --- | --- | --- |
| ilkbahar | petal / birds (15 dk) / 0.85 | petal / crickets (27 dk) / 0.85 |
| yaz | mote / birds (15 dk) / 0.45 | firefly / crickets (27 dk) / 0.6 (+ yaz-gecesi paleti) |
| sonbahar | leaf / wind (45 dk) / 0.9 | leaf / crickets (27 dk) / 0.9 |
| kış | snow / hush (45 dk) / 1.1 | snow / wind (45 dk) / 1.1 |

Bu tablo **değiştirilmez**; hava girdisi yokken (veya §9.2.4'teki bayatlık
düşüşünde) orkestratör çıktısı bu tablonun bire bir aynısıdır ve mevcut
31 testin (Bölüm 06 §6.1.1) kilitlediği davranış korunur.

### 9.1.4 Katman 3 — hava ezme tablosu

`clear` açık · `rain` yağmur · `snow` kar · `wind` rüzgâr · `storm` fırtına ·
`fog` sis. Ses ve görsel alan adları Bölüm 07/08'deki kayıt defterlerine
atıfla yazılır; orkestrasyonun ürettiği **soyut karar** sabittir, somut
sentez/çizim o belgelerindir.

| Hava | Görsel karar (Bölüm 08'e arayüz) | Ses kararı (Bölüm 07'ye arayüz) | Vurgu aralığı | Yoğunluk | Kategori |
| --- | --- | --- | --- | --- | --- |
| `clear` | Takvim parçacığı korunur | Takvim vurgusu korunur | Takvimdeki | ×1.0 | **A** (çıktı mevcut; yalnız girdinin taze olması gerekir) |
| `rain` | Yeni `rain` parçacığı (08) | Faz 1: mevcut `wind` vurgusu; yağmur yatağı yalnızca 07 ayrıca tanımlarsa ve ürün onayı verirse (§9.3.3) | 45 dk (`wind` kovası) | ×1.0, bantla ölçekli (§9.1.5) | **B** (yeni görsel girdi şart; ses mevcutla karşılanabilir) |
| `snow` | Mevsim kış olmasa da `snow` | Kış kuralı: gündüz `hush`, gece `wind` | 45 dk | ×1.1 → tavan 1.1 | **B** girdi ister; kışta **A** ile çakışır |
| `wind` | Takvim parçacığı korunur; esinti şiddeti rüzgâr şiddetinden beslenir (§9.3.2) | `wind` vurgusu | 45 dk | ×1.05 → tavan | **B** (mevsim vurgusu `wind` değilse değişir) |
| `storm` | `rain` parçacığı + opsiyonel ton kısıcı (08); **şimşek parlaması Faz 1'de yok** (§9.1.4, C kategorisi) | Mevcut `wind`; **gök gürültüsü sesi Faz 1'de yok** (07 ayrı kararı) | 45 dk | ×1.1 → tavan | **B** görsel; şimşek/gürültü **C** |
| `fog` | Faz 1: yeni parçacık **yok**; takvim parçacığı korunur, ton kısıcı (08 tanımlarsa sis perdesi) | Değişiklik yok (07 boğma parametresi tanımlamazsa) | Takvimdeki | ×0.8 (alt sınır 0.45) | **A** çıktı + B koşullu ton; ayrı `fog` parçacığı **C** |

Hücre kategorilerinin toplu okunuşu (48 etkin hücre):

- **A — mevcut motorun ürettikleri:** Hava yok/bayat düşmüş (tüm hücreler
  takvimde), `clear`'ın tümü, `snow`+kış, `wind`+sonbahar-gündüz/kış-gece
  çakışmaları, `fog`'un ses tarafı. Bu hücrelerde orkestratör yeni hiçbir
  şey üretmez; Bölüm 07/08 sözleşmesine yazılacak tek şey "takvim çıktısını
  olduğu gibi al" kuralıdır.
- **B — yeni hava girdisi gerektirenler:** `rain` (her mevsim), `snow`
  (kış dışı), `storm` (her mevsim), `wind` (mevsim vurgusu `wind` değilken),
  `fog` ton kısıcı (08 tanımlarsa). Bunlar §9.2'deki `WeatherSnapshot`
  olmadan **hiçbir koşulda** üretilemez; yoğunluk/gösterim asla uydurulmaz.
- **C — bilinçli tanımsız bırakılanlar:** Gök gürültüsü sesi, şimşek
  parlaması (fotosensitivite — Bölüm 02 §e.1), ayrı `fog` parçacık türü,
  yağmur/dalga **yatağı** (07 tanımlamadıkça orkestrasyon yatak varsaymaz),
  sıcaklık/soğuk renk kaydırması, seçili şehrin fazını (`is_day`) motora
  almak (Bölüm 06 §6.5.3: Faz 1'de faz cihaz saatinden hesaplanır). C
  hücreleri "unutmadır" değil, Faz 1 kapısıdır; her biri ayrı ürün
  kararıyla B'ye terfi eder.

### 9.1.5 Şiddet bantları

`WeatherSnapshot.intensity` (§9.2) 0–1 aralığına **orkestrasyon tarafında**
kıskaçlanır ve üç banda indirgenir; Bölüm 07/08 bu bantları kendi
parametrelerine çevirebilmek için `intensityBand` alanını da alır:

| Bant | Aralık | Görsel etki | Ses/esinti etkisi |
| --- | --- | --- | --- |
| zayıf | 0 – 0.19 | Ezme uygulanır, çarpan bandın altına doğru ölçeklenir | Esinti şiddeti ≤0.3; yatak hiçbir zaman |
| orta | 0.20 – 0.59 | Ezme tam | Esinti 0.3–0.7 |
| şiddetli | 0.60 – 1.0 | Ezme tam, yoğunluk tavana | Esinti ≥0.7; yatak (07 tanımlamışsa) yalnızca bu bantta ve gece/gündüz kuralına tabi |

Orta/şiddetli sınırı ürün kararı değil **orkestrasyon sözleşmesi**dir;
bant aralıkları uygulama testleriyle sabitlenir (§9.6.2). Sağlayıcının
ham değerleri (mm/sa, km/sa) bu banda **sağlayıcı normalleştiricisinde**
(§9.2.3) çevrilir; motor ham meteorolojik ölçüyü bilmez.

### 9.1.6 Birleştirme örnekleri (kural zincirinin çalışması)

| Girdi | Sonuç (etiketler takvimden kalır) | Kategori |
| --- | --- | --- |
| Yaz gündüzü + taze `rain` (orta) | Etiket "Yaz · Gündüz"; parçacık `rain`; vurgu `wind` (45 dk); yoğunluk 0.45×1.0=0.45 — görsel girdi zayıf görünebilir, bu bilinçli blend bedelidir; 08 bunu `rain` hızıyla telafi edemez, yalnızca bant çarpanıyla | B |
| Kış gecesi + `clear` | Bire bir takvim: `snow` / `wind` / 1.1, etiket "Kış · Gece" | A |
| İlkbahar gecesi + `storm` (şiddetli) | Parçacık `rain`, vurgu `wind` (takvimdeki `crickets` ezilir), yoğunluk 0.85×1.1≈0.94 | B (+C şimşek) |
| Sonbahar gündüzü + `wind` (zayıf) | Parçacık `leaf` kalır; vurgu zaten `wind` — tek değişiklik esinti şiddeti (≤0.3) | A/B sınırı |
| Herhangi + >3 sa bayat `rain` | Hava ezmesi kalkar, takvim tablosu + "Dekoratif" rozeti (§9.5) | A (fail-closed) |
| Deniz kenarı bildirimi açık + taze `wind` (şiddetli) + §9.4.3 | Ses: 07'nin dalga yatağı tanımlıysa yatak devreye girer ve vurgu saati bastırılır (§9.3.3); tanımlı değilse sonuç yalnızca `wind` vurgusu — bağlam bildirimi tek başına ses **üretmez** | B koşullu |

---

## 9.2 Hava girdisi arayüzü — `WeatherSnapshot`

### 9.2.1 Şema (öneri; sağlayıcıdan bağımsız)

```ts
// ÖNERİ (henüz yok) — motor dışı katmanda üretilir, motora zarf olarak verilir
export type WeatherCondition =
  | 'clear' | 'rain' | 'snow' | 'wind' | 'storm' | 'fog';

export interface WeatherSnapshot {
  condition: WeatherCondition;
  /** Ana koşulun sağlayıcı-normalize şiddeti; orkestrasyonda [0,1]'e kıskaçlanır. */
  intensity: number;
  /** Rüzgârın ayrı normalizasyonu (0–1); yoksa null. Yalnızca esinti için kullanılır. */
  windIntensity: number | null;
  /** Sağlayıcının veri zamanı (epoch ms). Bayatlık hesabının esası budur. */
  updatedAt: number;
  /** İstemcinin bu anlık görüntüyü aldığı an (epoch ms); önbellek TTL'i için. */
  receivedAt: number;
  /** Panelde gösterilen yer adı (kullanıcının seçtiği şehir); koordinat zarfa girmez. */
  placeLabel: string;
  /** Dürüstlük etiketi için sağlayıcı kimliği (örn. atıf bileşenininkiyle aynı kaynak). */
  source: string;
}
```

Sözleşme maddeleri:

1. **Sıfır koordinat:** Zarf kesin veya yuvarlanmış koordinat **taşımaz**.
   Koordinat yalnızca sağlayıcı normalleştiricisinin iç değişkenidir
   (§9.2.3) ve önbellek anahtarında 2 ondalığa yuvarlanmış hâliyle yaşar
   (Bölüm 06 §6.5.5). `placeLabel` kullanıcının seçtiği görüntü adıdır.
2. **`intensity` tanımsızlığı:** Sonlu olmayan (`NaN`, `Infinity`) veya
   eksik şiddet → anlık görüntü **tamamen reddedilir** (kısmi kullanım yok).
   Aralık dışı değer kıskaçlanır, reddedilmez (sağlayıcı ölçek farkına
   tolerans).
3. **`updatedAt` anomalileri:** Gelecekte zaman damgası (`updatedAt > now`)
   veya `receivedAt`'ten **önce** veri zamanı → güvenilmez sayılır, anlık
   görüntü reddedilir. Saat geri sıçraması içeren cihazlarda tek istisna:
   fark ≤2 dk ise `updatedAt = receivedAt` kabul edilir. Bu, Bölüm 03
   §C.5'teki duvar-saati notuyla uyumludur.
4. **Sıcaklık alanı yok:** Bölüm 01 §e.2 taslağındaki `temperatureC` ve
   ayrı `windSpeed` (m/s) alanları bu orkestrasyon şemasına **alınmaz**.
   Sıcaklık panelde bilgi olarak gösterilebilir (Bölüm 06 §6.5.7) ama
   efekt seçimini ikinci kez sınıflandırmaz (Bölüm 06 §6.5.3 "kural dışı"
   notu); rüzgâr hızı ham ölçü olarak değil normalize `windIntensity`
   olarak motora girer.
5. **Koşul sözlüğü kapalıdır:** Bilinmeyen koşul değeri → anlık görüntü
   reddedilir, takvim sürdürülür. Yeni koşul ancak Bölüm 07+08 kayıt
   defterleri ve §9.1.4 tablosu birlikte genişletilince eklenir.

### 9.2.2 Orkestrasyon çıktısı — Bölüm 07/08'in tüketeceği arayüz

```ts
// ÖNERİ — useSeasonalAmbience'in mevcut SeasonalAmbienceState'inin genişlemesi
export type WeatherFreshness = 'none' | 'fresh' | 'stale';

export interface EffectiveAmbience {
  profile: AmbienceProfile;             // Bölüm 01 — etiket/palet kaynağı, değişmez
  weatherFreshness: WeatherFreshness;   // rozet + ezme kararı buradan okunur
  weatherCondition: WeatherCondition | null;
  visual: {
    particleKind: AmbientParticle;     // 08'in kaydı; 'rain' yalnızca 08 tanımladıysa
    densityEffective: number;          // [0.45, 1.1] kıskaçlı
    gustStrength: number;              // [0,1], §9.3.2
    tintModifier: number;              // [0,1] çarpanı; 1 = nötr (sis/fırtına kısıcı için)
  };
  audio: {
    kind: 'accent' | 'bed' | 'none';   // 07'nin yaşam döngüsü ayrımı
    cueId: string | null;              // 'accent'te var olan/genişletilmiş AmbientAccent; 'bed'de yatak kimliği
    cadenceMinutes: number | null;     // yalnızca 'accent' için; {15,27,45} kovasından
    gainScale: number;                 // [0,1]; master tavan yine 0.05 × seviye
  };
  intensityBand: 'weak' | 'moderate' | 'strong' | null;
}
```

Arayüz kuralları (07 ve 08 için bağlayıcı):

- **07 (ses) bunu üretmez, tüketir.** Her `cueId` için bir kurucu ve
  Bölüm 03 §B.1'deki `ACCENT_GAP_MINUTES`'e **mevcut üç kovadan birine**
  kayıt gerekir; yeni aralık icadı paneldeki "X dakikada bir" dürüstlüğünü
  bozar. `bed` kimlikleri vurgu sözlüğünden ayrı tutulur; saat onlardan
  haberdar değildir (§9.3.3).
- **08 (görsel) bunu üretmez, tüketir.** `visual` alanları dışında
  (özellikle palet ve mevsim) hiçbir profilden bilgiyi ezemez.
  `tintModifier` 1'den küçük değerlerle sınırlıdır ve Bölüm 02'deki
  degrade alfalarının üzerine çarpılır.
- İki taraf da `WeatherSnapshot`'ı **doğrudan göremez**. Sağlayıcı
  değişimi (Open-Meteo → proxy, Bölüm 06 §6.5.4) yalnızca normalleştiriciyi
  etkiler; orkestrasyon ve iki tüketici değişmez.

### 9.2.3 Motorla birleşme — saf fonksiyon sözleşmesi

`getAmbienceProfile(date, hemisphere)` (Bölüm 01) **imzası ve davranışı
değişmez**. Üzerine ince bir saf katman eklenir; hook bunu çağırır:

```ts
// ÖNERİ — yeni dosya (örn. src/lib/ambience/orchestrate.ts)
// hava yok/bayat → profile bire bir; taze → §9.1.4 ezmesi; asla ağ/saat okumaz (now parametre)
orchestrate(profile, weather: WeatherSnapshot | null, prefs, now: number): EffectiveAmbience
```

- **Saf ve deterministik:** Aynı girdiler → aynı çıktı. `now` açıkça
  verilir; `Date.now()` ve `Math.random()` orkestratörün içinde yoktur
  (sapma Bölüm 03 saatinde, parçacık rastgeleliği Bölüm 08'dedir).
- **Bayatlık düşüşü (§9.2.4)** bu fonksiyonun içindedir; çağıran (hook)
  TTL/önbellek yaşam döngüsünü ayrıca yönetir ama *"bu anlık görüntü
  kullanılacak mı?"* sorusunun tek cevabı orkestratördür.
- **Override/blend sınırı:** Ezme yalnızca `visual.particleKind`,
  `audio`, `densityEffective`, `gustStrength`, `tintModifier` alanlarına
  dokunur. `profile.season`, `profile.phase`, `profile.palette` **asla**
  hava girdisiyle değişmez — Bölüm 06 M2 önerisinin ve §9.1.2'nin kapısı.
- Sağlayıcı normalleştiricisi ayrıdır: ham yanıt → `WeatherSnapshot`
  çevirisi (koşul sözlüğü eşlemesi, şiddet normalizasyonu, şema reddi)
  orkestratör dışı, kolayca sahte sağlayıcıyla test edilebilen bir
  modüldür (Bölüm 06 §6.5.4'ün "sahte sağlayıcı deseni" önerisi).

### 9.2.4 Bayat veri — 45 dk / 3 sa modeliyle uyum

Bölüm 06 §6.5.5'in önerisi, iki aşamalı ve **etki azaltmalı** olarak
orkestrasyon sözleşmesine şu biçimde girer:

| Yaş (`now − updatedAt`) | Durum | Efekt etkisi | Panel |
| --- | --- | --- | --- |
| ≤ 45 dk | `fresh` | §9.1.4 tablosu tam | "Tahmini hava durumu" + sağlayıcı + yaş |
| 45 dk – 3 sa | `stale` | Ezme **sürer** ama: yoğunluk çarpanı 1'e çekilir (şiddet artışı uygulanmaz), yatak **başlatılmaz** (varsa sürdürülür, yeni geçişte kapatılır), esinti ≤ orta bant | "Son bilinen tahmin" + yaş; rozet aynı |
| > 3 sa, yok, hata | `none` | Takvim tablosu bire bir; Bölüm 01 davranışına tam dönüş | "Dekoratif" rozeti (mevcut metinler) |

Sınır dakikalarında davranış süreksizdir (örn. 2:59'da yağmur §, 3:01'de
takvim) — kabul edilmiş basitliktir; geçişin kendisinin yumuşatılması
(ör. geçici solma) Faz 1 kapsamı değildir. Yeniden deneme/önbellek
kuralları (tek-uçuş, en çok 1 yeniden deneme, `Retry-After`) Bölüm 06
§6.5.5'te kalır; orkestratör bunlara karışmaz.

---

## 9.3 Zamanlama entegrasyonu — tek saat, tek esinti

### 9.3.1 Mevcut saatin korunması

Bölüm 03'teki sözleşme aynen sürer: `ACCENT_GAP_MINUTES` {birds:15,
crickets:27, wind:45, hush:45} + ±%20 sapma; ilk vurgu kurulum anında
**asla** gelmez; kaçırılanlar toplu patlatılmaz. Orkestrasyonun getirdiği
tek değişiklik, saatin `accent` parametresinin kaynağıdır: artık
`profile.accent` değil **`audio.cueId`** (hava ezmesi uygulanmış hâli)
saate verilir. Gap hesabı Bölüm 03 `schedule.ts`'ten değişmeden kullanılır.

### 9.3.2 Çakışma kuralları (tek vurgu ilkesi)

1. **Tek tetik noktası:** Saat her ateşlendiğinde atomik olarak
   `{ses (kapılar uygunsa), gust}` üretilir — Bölüm 02 §a.6'daki mevcut
   eşleme. Orkestrasyon `gustStrength`'i bu noktaya taşır; yeni bir
   esinti zamanlayıcısı **yasaktır**. Bölüm 02 §e.1-2'deki "rüzgâr
   verisinden gelen sürekli esinti" isteği, Faz 1'de saat atışına
   bağlanmış **genlik** olarak karşılanır; sürekli rüzgâr alanı ayrı
   görsel davranış olarak 08'in Faz 2 kararıdır.
2. **Hava güncellemesi tetik demez:** 45 dk'lık yenileme döngüsü, şehir
   seçimi veya koşul değişimi (örn. `clear→rain`) **anında** ses/esinti
   üretmez. Değişiklik bir sonraki planlı atışta görünür/duyulur. Bu,
   Bölüm 03 F3.7'nin ("hiçbir yol 'anında vurgu' üretmez") hava fazındaki
   karşılığıdır.
3. **Vurgu değişimi = saat sıfırlama:** `cueId` değişirse mevcut hook
   davranışı (effect bağımlılığı → yeni saat, tam aralık — Bölüm 03 D3-2)
   aynen uygulanır; hava kaynaklı değişim istisna değildir. Yalnızca
   yoğunluk/esinti değişimi (aynı `cueId`) saati **bozmaz**. Görsel
   tarafın parçacık yeniden üretmesi (Bölüm 02 §a.4) saatten bağımsızdır
   ve ses takvimini etkilemez.
4. **Önizleme ("örnek çal", Bölüm 04 §E.1)** etkin `cueId`'yi kullanır,
   saati ne ilerletir ne sıfırlar; yatak aktifken önizleme düğmesi
   devre dışıdır (çift ses yasağı, §9.3.3). Önizleme bir kullanıcı
   hareketidir, bu yüzden `getSoundContext`/`playUiTap` desenini
   (Bölüm 03 §E.2) aynen izler.

### 9.3.3 Yatak sesleri (07 tanımlarsa) — yaşam döngüsü sözleşmesi

Bu madde **koşulludur**: Bölüm 07 Faz 1'de yatak tanımlamazsa ölü
sözleşmedir, orkestrasyon `audio.kind`'ı yalnızca `'accent'|'none'`
üretir. Tanımlarsa bağlayıcı kurallar:

```
gir:   taze + koşul ∈ yatağın kümesi + bant ≥ orta + kapılar açık + kullanıcı
       etkileşimi kilidi açık → fade-in ile başlat (07'nin zarfları)
çık:   koşul değişimi · stale'a geçiş (§9.2.4: yeni yatak başlatılmaz) ·
       >3sa düşüş · kapı kapanması (rota/sekme/mod/ses) → fade-out + stop
çalarkan: vurgu saati KURULMAZ (particlesActive tek başına saati kurabilir
       ama atışı sesi bastırır; esinti de bastırılır — tek vuruş ilkesi)
bitince: saat sıfırdan, tam aralıkla kurulur (kaçırılanlar telafi edilmez)
```

- Yatak, vurgu **yerine** geçer; üstüne bindirme yoktur. Bu, Bölüm 03'teki
  "kısa, döngüsüz, düşük ses" ürün kuralından bilinçli bir sapmadır ve
  ancak 07'nin pil/dikkat değerlendirmesiyle birlikte onaylanır;
  orkestrasyon yalnızca çakışma kuralını sabitler.
- Yatak kazancı Bölüm 03 `ACCENT_CEILING = 0.05` tavanının **içinde**
  kalır ve `gainScale` ile orkestrasyondan beslenir; tavan aşımı
  (limiter yokluğu, Bölüm 03 R3-5) yatakla birlikte yeniden ölçülür.
- Deniz-kenarı dalga yatağı (§9.4.3) bu yaşam döngüsüne `cueId='bed…'` ile
  girer; özel zamanlama kuralı almaz.

### 9.3.4 Sekme gizleme, rota duraklatma ve saat semantiği

Mevcut kapılar (Bölüm 03 §C.1–C.2, Bölüm 05 §5.2.4) hava fazında da
baskındır; orkestrasyon bunlara **istisna üretmez**:

| Olay | Parçacık | Vurgu saati | Yatak (varsa) | Hava isteği |
| --- | --- | --- | --- | --- |
| Sekme gizlenir | Sökülür (mevcut) | Atılır (mevcut, D3-1) | Fade-out ile durur | Yapılmaz |
| Sekme görünür olur | Yeniden doğar | Tam aralıkla yeniden kurulur | Orkestrasyon yeniden değerlendirir; TTL dolmuşsa **tek** yenileme | Gerekirse tek |
| Duraklatılan rotaya girilir | `null` + öznitelik silinir | Temizlik: iptal + ses kesilir | Kesilir | Yapılmaz |
| Rotadan çıkılır | — | Yeni saat; "anında vurgu" yok | Koşul hâlâ taze/uyumluysa başlatılabilir | Gerekirse tek |
| Reduced-motion açılır | Canvas sökülür | Ses tüketicisi varsa sürer (mevcut) | Ses kapısı etkilenmez | Etkilenmez |

**Ön koşul — D3-1 kararı:** Sekme dönüşünde "tek vurgu telafisi" mi
(Seçenek B) yoksa "tam aralık yeniden başlar" mı (Seçenek A, mevcut
davranış) sorusu, hava entegrasyonundan **önce** Bölüm 03 §E.1'deki gibi
kararlaştırılmalıdır. Orkestrasyon sözleşmesi A'yı varsayar; B seçilirse
yalnızca §9.3.4 tablosunun saat satırları ve Bölüm 03 telafi algoritması
etkilenir — eşleme tabloları etkilenmez. Karar verilmeden Faz 1'e
başlanırsa, hava yenilemesinin dönüşte "ilk tetik" sanılması riski
doğar; bu, §9.3.2-2 kuralıyla (yenileme tetik demez) kapatılmıştır.

---

## 9.4 Tercih & panel UX speği

### 9.4.1 Yeni alanlar ve `anisync_ambience` zarfının sürümlenmesi

Mevcut zarf sürümsüzdür: `{"mode","hemisphere"}` (Bölüm 04 §B.1–B.2;
E.4'teki `v1` önerisi henüz uygulanmamıştır). Hava alanı eklemek sessiz
alan düşürme davranışını koruyarak şöyle sürümlenir:

```json
{"v":2,"mode":"calm","hemisphere":"north","weatherEnabled":false,"coastalContext":false}
```

| Kural | Açıklama |
| --- | --- |
| **Yeni alanlar orada, konum orada değil** | `weatherEnabled` ve bağlam düzlemleri bu zarftadır; seçili şehir + yuvarlanmış koordinat + son anlık görüntü **ayrı** anahtardadır (`anisync_weather`, Bölüm 06 §6.5.5). Gerekçe: iki verinin hassasiyet ve yaşam döngüsü farklıdır — konum silindiğinde ambiyance tercihleri (mod/yarımküre) korunmalıdır; `weatherEnabled` kapatıldığında konum tercihi panelde kalabilir ama **kullanılmaz** (§9.4.2). |
| **v1 → v2 taşıma** | `v` alanı yoksa kayıt v1 sayılır; yeni alanlara varsayılanlar (`false`) atanır ve ilk yazımda v2 zarfı yazılır. Eski alanlar aynen taşınır. Taşıma çözümleyici içinde, saf fonksiyonda yapılır. |
| **Bilinmeyen sürüm** (`v > 2` veya `v` bozuk) | Alan bazlı fail-closed: `mode→calm`, `hemisphere→north`, iki hava alanı→`false`. Geleceğin alanları bugünün sürümünde **asla** yorumlanmaz. |
| **Alan bazlı bağımsız düşüş** | Mevcut ilke sürer (Bölüm 04 §B.2): mod bozuk ama yarımküre sağlamsa yarımküre korunur; yeni alanlar aynı bağımsızlığa tabidir, biri bozuksa yalnızca o alan `false`'a düşer. |
| **Setter koruması** | Mevcut `isMode`/`isHemisphere` desenine tip korumaları eklenir; geçersiz değer sessiz no-op, kalıcılaştırmaz. |
| **Kayıt defteri ana isimleri** | Bu belge alan adlarını **sözleşme taslağı** olarak verir (`weatherEnabled`, `coastalContext`); nihai adlar uygulama spec'inde (Bölüm 04 karşılığı güncelleme) netleşir ama semantik ve varsayılanlar buradan alınır. |

### 9.4.2 Varsayılanlar ve fail-closed matrisi

| Durum | Hava etkisi | Rozet |
| --- | --- | --- |
| İlk ziyaret / kayıt yok | Yok (`weatherEnabled=false` varsayılan) | Dekoratif (mevcut) |
| `weatherEnabled=false`, konum seçili | Yok; konum saklı kalır, **kullanılmaz** | Dekoratif |
| `weatherEnabled=true`, konum yok | Yok; panel şehir aramayı öne çıkarır | Dekoratif |
| Bozuk/eksik anlık görüntü, şema reddi | Yok (sessiz düşüş, Bölüm 06 §6.5.5) | Dekoratif |
| `coastalContext=true` ama hava kapalı/bayat | Hiçbir etki (bu alan tek başına hava açmaz, ağ çağrısı yapmaz) | Dekoratif |
|>3 sa bayat | Yok (§9.2.4) | Dekoratif |

Hiçbir bozuk girdinin `full` moda, açık hava alanına veya uydurma
konuma yükselmesine izin verilmez — Bölüm 04 B.2'nin "asla `full`'a
yükseltme" kuralının hava alanlarındaki karşılığı budur.

### 9.4.3 Deniz-kenarı gibi bağlam tercihlerinin panelde sunumu

Bağlam tercihi, kullanıcının **kendi ortamını bildirdiği** bir düzlemdir
(ör. "deniz kenarındayım"); uygulama bunu konumdan **türetmez** ve
yalnızca §9.1.2 katman 4'te ince ayar yapar:

- Sunum: yarımküre grubunun altına, Bölüm 04 panel desenindeki
  **bölüm grubu** deseniyle — etiket satırı + iki durumlu seçim
  (`role="group"`, `aria-pressed`, ≥44 px; mevcut yarımküre grubu
  `AmbienceControl.tsx:166-198` deseni) + altında tek satırlık açıklama
  (yarımküre notunun karşılığı deseni). Ses bölümü deseni (kenarlıklı
  kutu, durum ikonu, tam genişlik düğme) hava bölümünün genel deseni
  olarak benimsenir (`:200-234`).
- Etkinlik koşulu: bağlam ancak (a) hava tercihi açık, (b) anlık görüntü
  taze, (c) hava koşulu bağlamın kümesiyle uyumlu (deniz-kenarı için
  `wind`/`storm` — 07'nin tanımına bağlı) ise etki üretir. Aksi hâlde
  seçim panelde görünür kalır, **sessizce etkisizdir**; bu durum panel
  notuyla söylenmez (bilgi gürültüsü), §9.1.6 örneğindeki gibi.
- Panel yerleşim sırası (mevcut akış + eklemeler): başlık+rozet →
  alt başlık → "Şu an" kartı (**altına hava satırı**, §9.5) → mod grubu →
  yarımküre grubu → **bağlam grubu** → **hava bölümü** (arama/seçim/
  kaldırma/atfetme) → ses bölümü → sıklık satırı → koşullu notlar.
  `popover` ve `inline` varyantlarının ikisi de aynı `AmbiencePanel`'i
  kullandığından (Bölüm 04 §A.2) yeni bölümler otomatik olarak her iki
  yerleşime de gelir; ayrıca mobil taşma, Bölüm 06 §6.1.3 QA maddelerine
  eklenir.
- Panelin mevcut kusurlarıyla etkileşim: sıklık satırı (`off` modda
  yanıltıcı, Bölüm 04 D4-2) hava varlığında **etkin `cueId`'nin**
  aralığını göstermelidir; koşullu gösterim düzeltmesi (Faz 0, §9.6.1)
  hava panelinden önce gelmelidir, yoksa hava satırı aynı kusuru
  büyütür.

### 9.4.4 i18n anahtar ihtiyacı listesi (anahtar uydurulmadan)

Aşağıdakiler **semantik ihtiyaç satırları**dır. Anahtar adları ve
sayıları Bölüm 04'ün adlandırma deseniyle uygulama sırasında verilir;
bu belge ad icat etmez. Her satır TR/EN/JA/FR'de karşılıksız
kullanılamaz (Bölüm 04 T4 kuralı: `locales.test.ts` parite kapısı).

| # | İhtiyaç (semantik) | Parçalı mı |
| --- | --- | --- |
| 1 | Hava bölümü başlığı | tek |
| 2 | Hava rozeti ("Tahmini hava durumu") — mevcut "Dekoratif" rozetinin hava karşılığı | tek |
| 3 | Hava açma/kapama düğme etiketi ve kapalıyken gösteren bölüm başlığı | 2 |
| 4 | Hava etkinleştirme açıklaması (opt-in gerekçesi: şehir seçeceksin, cihazda saklanır) | tek |
| 5 | Şehir arama kutusu yer tutucusu + arama düğmesi etiketi | 2 |
| 6 | Sonuçsuz arama mesajı ("şehir bulunamadı" + yazım önerisi) | tek |
| 7 | Seçili konum satırı etiketi (yer adı buraya girer) | şablon |
| 8 | Konumu kaldır düğmesi etiketi | tek |
| 9 | Sağlayıcı atıf şablonu ("Hava verisi: {{provider}}") | şablon |
| 10 | Hava durumu satırı şablonu (yer · koşul etiketi · yaş) | şablon |
| 11 | Altı hava koşulu etiketi (açık/yağmur/kar/rüzgâr/fırtına/sis) | koşul başına |
| 12 | Tazelik şablonları (dakika/saat cinsinden yaş; "son bilinen tahmin" bayat varyantı) | 2 |
| 13 | Kalıcı tanım cümlesi ("model tahminidir, ölçüm değildir; konum cihazda saklanır") | tek |
| 14 | Hava alınamadığında tek satırlık sakin açıklama | tek |
| 15 | Bağlam grubu etiketi + iki durum etiketi (örn. deniz kenarı açık/kapalı) | 3 |
| 16 | Bağlam açıklaması ("seçim yalnızca taze hava varken ve sınırlı koşullarda etki eder; konum türetilmez") | tek |
| 17 | "Hava kapalıyken yalnızca mevsim görünür" notu (konum seçiliyken) | tek |
| 18 | Seçili şehrin yerel saati notu (faz çelişkisinin şeffaflaştırılması, Bölüm 06 §6.5.3) | tek |

Koşul etiketleri (11) Bölüm 01'deki mevsim/faz/vurgu etiketi deseninin
dinamik genişlemesi olarak düşünülebilir; hangi desenin seçileceği
uygulama spec'indedir. Tahmini toplam, Bölüm 06 §6.5.2'nin 8–12 tahmininden
büyüktür çünkü bu liste bağlam ve bayatlık satırlarını da kapsar — nihai
sayı, Bölüm 04 güncellenirken kilitlenir.

---

## 9.5 Gizlilik/dürüstlük güncellemesi

Bölüm 05'teki P/H/A sözleşmeleri **revize edilmeden** hava fazı
yayınlanamaz (Bölüm 05 §5.2.2-H6, §5.6). Bu bölüm, o revizyonun
orkestrasyon tarafına düşen içeriğini sabitler; hukuki metin taslağı
değildir (Bölüm 06 §6.5.6 uyarısı geçerlidir).

### 9.5.1 Rozet ve etiket evrimi

| Durum | Rozet | Panel hava satırı | Kapsam notu |
| --- | --- | --- | --- |
| Hava yok / kapalı / >3 sa | `Dekoratif` (mevcut, koşulsuz) | Yok | Mevcut iki not aynen |
| Taze (≤45 dk) | Tahmini hava durumu | `{{yer}} · {{koşul}} · {{yaş}}` | Kalıcı tanım cümlesi + sağlayıcı atfı aktif |
| Bayat (45 dk–3 sa) | Tahmini hava durumu | "Son bilinen tahmin" + yaş | Aynı; tanım cümlesi sürer |
| Hata / şema reddi | `Dekoratif` | Tek sakin satır ("alınamadı, mevsimsel görünüm sürüyor") | Mevcut notlara döner |

Kurallar: yasak kelimeler sürer ("canlı", "gerçek zamanlı", "şu an
yağıyor", "ölçüldü" — Bölüm 05 §5.2.2-H2); izinli dil "tahmini / son
bilinen tahmin" + güncelleme yaşıdır. `ambience_now` (mevsim·faz)
değişmez; hava bilgisi **ayrı satır**da durur — "Şu an" kelimesinin hava
iddiasına kayması (Bölüm 05 §5.1.2 uyarısı) böyle engellenir. Sıcaklık
gösterilirse "tahmini" nitelemesiyle, ayrı veri değeri olarak yazılır;
efekt seçimini etkilemez (§9.2.1-4).

### 9.5.2 Konumsuz akış ve KVKK notları

- **Faz 1 akışı konumsuzdur:** Kullanıcı şehri yazar ve listeden seçer
  (L1, Bölüm 06 §6.5.2). `navigator.geolocation` çağrılmaz;
  `Permissions-Policy: geolocation=()` başlığı **değişmez** ve
  `securityHeaders.test.ts` kilidi sürer. Geolocation ancak Faz 2 ayrı
  kararıyla (başlık gevşetme + açık rıza) gelir; orkestrasyon şeması
  (§9.2) her iki kaynağı da aynı zarfa normalleştirir — kaynak farkı
  motorun görmediği katmandadır.
- **Kişisel veri envanteri:** şehir görüntü adı (kullanıcı beyanı) +
  2 ondalığa yuvarlanmış koordinat (~1 km ızgara, Bölüm 06 §6.5.5).
  Kesin koordinat ne saklanır ne loglanır ne analitiğe gider; önbellek
  anahtarı yuvarlanmış çifttir.
- **Amaç ve saklama:** Amaç yalnızca dekoratif ambiyans modülasyonudur.
  Saklama yalnızca kullanıcı cihazındadır (`anisync_weather`); hesaba/
  Firestore'a yazma yoktur. "Konumu kaldır" eylemi cihaz deposunu,
  bellek önbelleğini ve etkin anlık görüntüyü **hemen** siler; panel
  hava bölümü varsayılan (arama) hâline döner.
- **Aktarım:** Şehir sorgusu + IP, seçilen sağlayıcıya gider. Sağlayıcı
  adı ve sunucu ülkesinin `/privacy` aydınlatma metnine yazılması,
  uygulama öncesi zorunlu kapıdır (Bölüm 06 §6.5.8 Faz 0). Hava onamı,
  mevcut analitik onayından (`AnalyticsConsent`) **ayrıdır** ve geri
  alınabilir; şehir seçme eylemi metinle desteklenir.
- **Telemetri yok:** Anlık görüntü, koşul veya hata durumu analitiğe/
  telemetriye gönderilmez (Bölüm 05-P4'ün hava fazındaki karşılığı).
  Sağlayıcı isteği dışında ağ çıkışı yoktur; hata mesajları panelde
  sakin tek satırdır, konsol spamı yoktur.

### 9.5.3 `/api/geo` amaç sınırı

Sabit kural, değişmez: `/api/geo` ziyaret sayacı, Vercel kenar
başlıklarından yalnızca ülke/bölge kodu okur ve **havada kullanılmaz**
(Bölüm 05 §5.1.4, P2; Bölüm 06 L3 reddi — koordinat vermez ve amaç
kaymasıdır). Uygulamada karşılığı: hava modülü `visitGeo`'dan veri
**import etmez**, ziyaret sayacı hava konutunu bilmez; iki akış kodda
da ayrı modüllerde kalır. İleride proxy gerekirse (Bölüm 06 §6.5.4)
hava ucu `/api/geo`'nun kardeşi olarak ayrı tanımlanır ve koordinat
sunucu log'una yazılmaz. Bölüm 05'in önerdiği kapsamlı ifade
("Ambiyans IP/konum kullanmaz…") hava fazı sonrası şu biçime evrilir:
"Ambiyans IP'den konum türetmez; hava yalnızca kullanıcının seçtiği
şehirden ve etiketli tahminle gelir; ziyaret sayacı havayla ilişkisizdir."

### 9.5.4 QA özniteliği (`data-ambience`) genişlemesi

Mevcut biçim `<mevsim>-<faz>-<mod>[-reduced]` korunur; hava aktifken
sonuna koşul eki önerilir: `-wx-<koşul>` (taze) ve `-wx-stale` (bayat
etiketli kullanım). Öznitelik yer adı, sağlayıcı veya koordinat
taşımaz (Bölüm 05-H5 sürer). Bu, Bölüm 06 §6.5.8 Faz 0'daki "hava eki
QA biçimi netleştirilir" maddesinin orkestrasyon karşılığıdır; biçimin
kesin sözdizimi Bölüm 08 ile birlikte kilitlenir çünkü görsel katman
özniteliğin tek sahibidir (Bölüm 02 §a.9).

---

## 9.6 Uygulama sıralaması (fazlı yol haritası)

### 9.6.1 Fazlar, kapılar ve gerekçe

| Faz | İçerik | Kabul kapısı |
| --- | --- | --- |
| **Faz 0 — Uyuşmazlık düzeltmeleri + test altyapısı** | D3-1 saat semantiği kararı (A/B, §9.3.4), D3-3 fade ölçümü ve gerekirse düzeltme, D2-1 parçacık kısılama kararı, D4-2/D4-8 koşullu panel satırları, D4-5 panel tazeleme, `audio.ts` için sahte `AudioContext` test kancası (Bölüm 03 F3.6) ve Bölüm 06 §6.5.9-N1 bileşen/hook testleri (en az öznitelik + görünürlük) | 31 mevcut test aynen yeşil; yeni sahte-ses testleri yeşil; D3-1 kararı yazılı. *Bu faz olmadan Faz 1'in zamanlama sözleşmesi tanımsızdır.* |
| **Faz 1 — Saf orkestrasyon + girdi zarfı (ağsız)** | `WeatherSnapshot` çözümleyicisi/normalleştiricisi (§9.2.3), `orchestrate()` saf fonksiyonu (§9.2.3), depo v2 zarfı + alan bazlı çözümleyici (§9.4.1), sahte sağlayıcı ile uçtan uca deterministik testler. Panelde henüz ağ yok; hava satırı yalnızca rozet durumu gösterir (sahte anlık görüntüyle testte) | §9.6.2'deki motor testleri; v1 kayıtları bozulmadan taşınır (v1→v2 taşıma testi); Bölüm 05 P/H revizyon taslağı yazılı |
| **Faz 2 — Görsel (08) + gerçek besleme** | Manuel şehir arama + seçili sağlayıcı (Bölüm 06 Yol A, statü teyidiyle), `rain` parçacığı, sis/fırtına ton kısıcıları, 45 dk/3 sa önbellek yaşam döngüsü, panel hava bölümü (§9.4.3) + rozet evrimi (§9.5.1), `data-ambience` hava eki | Görsel QA matrisi (§9.6.2); 390 px panel taşması yok; her dilde §9.4.4 anahtarları tam; duraklatma/reduced-motion mirası kanıtlı; konum silme depoyu gerçekten boşalıyor |
| **Faz 3 — Ses genişlemesi (07)** | Yalnızca 07'nin tanımladığı yeni kurucu/yatak (varsa) orkestrasyona `cueId`/yatak olarak bağlanır; yatak yaşam döngüsü §9.3.3; mevcut `wind`/`hush` zaten Faz 2 boyunca hava koşulunu taşımıştır, bu yüzden Faz 3 **ses yokluğu riski taşımaz** | Sahte `AudioContext` ile yatak/vurgu çakışmama testi; tavan ölçümü; tarayıcı matrisi (Bölüm 03 F3.10); "örnek çal" uygulanıyorsa §9.3.2-4 testi |
| **Faz 4 — Bağlam + opsiyonel genişlemeler** | Deniz-kenarı bağlamı üretimde (07 dalga yatağı tanımladıysa), geolocation Faz 2 (L2) ancak ayrı onam + başlık kararı + `securityHeaders.test.ts` bilinçli güncellemesiyle | Her genişleme kendi ürün kararıyla; hiçbiri Faz 2–3 kapılarını geriye dönük geçersiz kılmaz |

**Neden görsel önce, ses sonra?** (1) Görselin otomatik oynatma politikası
yoktur; ses (§9.3.3 yataklar dahil) kullanıcı-kilidi, tarayıcı farkları ve
tavan ölçümü ister — Bölüm 03'teki mevcut test boşluğu (D3-7) önce
Faz 0'da kapanmalıdır. (2) Faz 2, hava koşulunu mevcut `wind`/`hush`
kurucularıyla **zaten duyurur** (Bölüm 06 §6.5.3 ses notu); Faz 3 yeni
sentez icat etmeden orkestrasyona bağlanır. (3) Görsel taraf panelde
görünürdür; rozet/etiket evrimi (§9.5.1) ses gelmeden önce denetlenebilir.
Tersi sıra (ses önce) hem görsel geribildirimden yoksun bir ses
doğrulaması hem de `gust` eşlemesinin tanımsız kalması demek olurdu.

**Neden uyuşmazlıklar en önce?** D3-1 (saat semantiği) §9.3'ün,
D2-1 (parçacık sınırı) `densityEffective` kelepçesinin, D3-3 (fade)
rota/sekme geçişlerinin ve D4-2 (koşullu satırlar) panel hava bölümünün
ön koşuludur. Bunların her biri küçüktür; hava kodundan **sonra**
yapılırsa orkestrasyon yanlış sözleşmenin üzerine inşa edilmiş olur.

### 9.6.2 Test stratejisi (faz başına)

**Deterministik motor testleri (Faz 1'in kalbi).** `orchestrate()` saf
olduğundan 48 etkin hücre ayrı ayrı yazılmaz; kural zinciri **özellik
(ellerle türetilmiş tabloyla)** test edilir:

- Kural tablosu testi: §9.1.4'ün 6 satırı × {zayıf, orta, şiddetli} ×
  {gündüz sınıfı, gece} temsili örnekleri — her örnekte beklenen
  `visual`/`audio` alanları tablo satırından türetilir (96 hücrelik
  snapshot yerine 36 civarı hedefli durum).
- Düşüş testleri: hava yok → takvim bire bir (§9.1.3); 44:59/45:00 ve
  2:59/3:00 sınırlarında `fresh→stale→none` geçişleri; gelecek zaman
  damgası reddi; `NaN` şiddet reddi; bilinmeyen koşul reddi.
- Kelepçe özellikleri: her girdide `0.45 ≤ densityEffective ≤ 1.1`,
  `0 ≤ gustStrength ≤ 1`, `cadenceMinutes ∈ {15,27,45} ∪ {null}`,
  etiket alanları (`season/phase/palette`) girdiden bağımsız.
- Zarf testleri: v1 kaydı → v2 taşıma (alanlar korunur, yeniler `false`);
  `v:99` → alan bazlı varsayılan; kısmen bozuk zarf; `weatherEnabled`
  bozukken `mode`'un korunması (Bölüm 04 alan bağımsızlığı).

**Sahte `AudioContext` (Faz 0 kancası + Faz 3 kapısı).** Bölüm 03 F3.6
şartlarının hava genişlemesi: seviye 0 → context yok; `suspended` →
düğüm yok; her `cueId`'de master kazancı ≤ `0.05 × level`; yatak aktifken
vurgu kurucusu çağrılmaz; durdurma sonrası küme boş ve koparma sonrası
exception yok. Kurucu `random` enjeksiyonu (Bölüm 03 §E.3) bu testlerin
ön koşuludur.

**Görsel regresyon düşüncesi.** Canvas tamamen rastgeledir
(`Math.random`, Bölüm 02 §d-8); piksel-birebir regresyon kurulamaz ve
kurulmamalıdır. Bunun yerine üç katman: (1) Bölüm 08'in test dikişi
(random enjeksiyonu / üretim sayısı dışa açımı) ile parçacık **sayısı**
ve ilk-kare varlığı birim düzeyde; (2) `data-ambience` özniteliği
üzerinden durum kanıtı (mevsim·faz·mod·hava eki) bileşen testinde;
(3) temsilci 8 hücrede (yağmur-gündüz, yağmur-gece, sis, fırtına, kar-
yaz, açık-kış, bayat düşüş, deniz-kenarı+yatak) manuel ekran görüntüsü
kontrol listesi — deterministik piksel karşılaştırması değil, insan
gözüyle "doğru koşul doğru sahnede mi" denetimi. Yoğunluk kelepçesi
D2-1 kararıyla birlikte (Faz 0) test edilir; hava çarpanları ancak
sonrasında anlam kazanır.

**Panel/bileşen (Faz 2 kapısı).** `@testing-library/react` mevcuttur
(Bölüm 06 §6.1.2): popover Escape/dış tık (mevcut kusurlar D4-1 düzeltilmiş
hâliyle), hava bölümü durumları (arama boş/sonuçsuz/seçili/kaldırıldı),
`aria-pressed` bağlam grubu, ≥44 px ölçümleri, §9.4.4 anahtarlarının
4 dilde varlığı (Bölüm 04 F4.3 envanter testinin hava genişlemesi).
Manuel QA listesine Bölüm 06 §6.1.3 ek kontrolleriyle birlikte:
konum silmenin anında etkisi, bayat etiketi yaşı ilerlemesi, hata
satırı, 390 px inline panel taşmaması.

### 9.6.3 Riskler

| # | Risk | Azaltma |
| --- | --- | --- |
| R9-1 | D3-1 kararı ertelenir, hava yenilesiyle ilk atış karışır | Faz 0 kapısı; §9.3.2-2 kuralı (yenileme tetik demez) |
| R9-2 | Yaz yağmuru gibi blend çelişkileri ("yaz etiketi, yağmur sahnesi") kullanıcıda kafa karışıklığı | Rozet + tanım cümlesi (§9.5.1); etiketin takvimden kaldığı panelde görünür |
| R9-3 | Yatak pila/dikkate yük olur veya vurguyla üst üste biner | §9.3.3 tek-kaynak kuralı; Faz 3 kapısında çakışmama testi; yatak Faz 1'de varsayılan **kapalı** tasarımdır |
| R9-4 | Sağlayıcı ticari statüsü / atfı gecikirse Faz 2 bloklanır | Faz 0/1 kapıları (Bölüm 06 §6.5.8) koddan önce; orkestrasyon sağlayıcıdan bağımsız olduğundan Faz 1 beklemez |
| R9-5 | v2 zarfı eski sürümle uyumsuzluk çıkarır | Alan bazlı çözümleyici + taşıma testi; bilinmeyen sürüm fail-closed |
| R9-6 | Deniz-kenarı gibi bağlamlar konum sanılır | §9.4.3: bağlam kullanıcı beyanıdır, koordinat üretmez; panel açıklaması bunu söyler |

---

## 9.7 En kritik kararlar ve açık kapılar

**K1 — Blend sınırı (§9.1.2, §9.2.3).** Havanın ezebileceği alanlar
kapalıdır; mevsim/faz etiketi ve palet kimliği takvime aittir. Bu karar
geri alınırsa (tam override) Bölüm 01 palet sözleşmesi, Bölüm 06 etiket
dili ve 16 hücrelik takvim matrisi yeniden yazılmak zorunda kalır.
Öneri: **M2 blend aynen** (Bölüm 06 hükmüyle uyumlu).

**K2 — Tek saat + yatak ilişkisi (§9.3).** Vurgu saati tek zamanlayıcı
kalır; yatak tanımlanırsa saati bastırır, bindirmez. Ayrıca D3-1
semantiği Faz 0'da seçilmeden Faz 1 zamanlama sözleşmesi kapanamaz.
Öneri: yatak varsayımı Faz 1'de yok; tanım ancak 07'nin pil değerlendirmesi
ve çakışmama testleriyle gelir.

**K3 — Tercih/konum ayrımı ve varsayılan kapalı zarf (§9.4).** `weatherEnabled`
ve bağlam alanları `anisync_ambience` v2 zarfındadır; konum + anlık
görüntü ayrı `anisync_weather` anahtarındadır. İkisi de fail-closed
başlar. Öneri: ayrım aynen; aksi hâlde "konumu kaldır" eylemi mod/
yarımküre gibi alakasız tercihleri de silmek zorunda kalır.

Açık kapılar (bu belge kapatmaz, uygulama spec'ine bırakır): sağlayıcı
ve ticari statü (Bölüm 06 Faz 0), `/privacy` ve KVKK metni, Bölüm 07'nin
yatak tanımı ve yeni `cueId` sözlüğü, Bölüm 08'nin `rain` stratejisi ve
`data-ambience` sözdizimi, Geolocation Faz 2 onayı. Hiçbiri §9.1–§9.3
sözleşmelerini geriye dönük geçersiz kılmaz; orkestrasyon, iki kardeş
spekin bu kapıları kapatmasına göre yalnızca kayıt defterleri büyür.

---

## 9.8 Kabul kriterleri (bu belgenin)

- [ ] §9.1.4 tablosundaki 6 hava satırı ve §9.1.3 takvim tablosu, Bölüm
  07/08 kayıt defterleriyle bire bir eşlenebilir durumda; C sınıfındaki
  her öğe Faz 1'de üretilmiyor.
- [ ] `orchestrate()` saf fonksiyona dair sözleşme (§9.2.3): saat/ağ
  okumaz, etiket alanlarını ezmez, bilinmeyen koşulu reddeder;
  §9.6.2'deki deterministik test kümeleri bu sözleşmeden türetilebilir.
- [ ] Bayatlık üç aşaması (§9.2.4) 45 dk/3 sa sınırlarıyla kilitli;
  >3 sa durumunda Bölüm 01 takvim davranışı ve "Dekoratif" rozeti
  bire bir geri gelir.
- [ ] Tek saat ilkesi (§9.3.2) ve sekme/rota tablosu (§9.3.4) Bölüm 03
  sözleşmeleriyle çelişmiyor; D3-1 kararı Faz 0 kapısı olarak işaretli.
- [ ] Zarf v2 taşıma ve fail-closed kuralları (§9.4.1–9.4.2) Bölüm 04
  alan-bağımsızlığı ilkesiyle uyumlu; konum zarf dışında.
- [ ] §9.4.4 ihtiyaç listesi 4 dilde karşılanmadan panelde hava bölümü
  kullanılamaz (T4 kapısı).
- [ ] Rozet evrimi (§9.5.1) Bölüm 05 H1–H6 revizyonuna hazır; yasak
  kelime listesi değişmedi; `/api/geo` amaç sınırı (§9.5.3) korundu.
