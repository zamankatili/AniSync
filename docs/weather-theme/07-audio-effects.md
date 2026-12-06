# Bölüm 7 — Mevsime / hava durumuna göre ses efektleri (sentez speki)

> **Durum: SPEK — kod değişikliği yok, uygulama onayı bekler.** Tarih: 6 Aralık 2026
> Ana plan: `docs/seasonal-ambience.md` §5 · Ses/zamanlama tabanı: Bölüm 3
> (`03-audio-and-schedule.md`) · Gerçek hava durumu fazı: Bölüm 6 §6.5
> (`06-tests-qa-and-next-steps.md`) · Bu belge yalnızca **ses** katmanını detaylandırır;
> mevsim/faz/palet motoru (Bölüm 1), görsel katman (Bölüm 2), depo/panelin genel
> sözleşmesi (Bölüm 4) ve gizlilik/duraklatma ilkeleri (Bölüm 5) değişmez, buradan devralınır.
>
> **Kaba kullanıcı isteği:** yağmur sesi, rüzgâr, yaz gecesi cırcır böceği,
> sabah erken kuş sesleri, deniz dalga sesi, martı sesleri — mevsime/hava durumuna göre.

---

## 7.0 Yönetici özeti ve en kritik mimari karar

**Öneri, iki kademeli bir hibrit modeldir:**

| Kademe | Model | Varsayılan | Ne zaman gelir |
| --- | --- | --- | --- |
| **Kademe 1 — Seyrek vurgu (mevcut felsefenin genişlemesi)** | Mevcut tek-seferlik vurgu saati (15/27/45 dk) aynen sürer; yeni tek-seferlik kurucular eklenir: yağmur cephesi geçişleri, tek dalga kabarması, geliştirilmiş kuş/cırcır desenleri. | Mevcut davranış (genel ses kapalı) | Önce bu. Felsefe değişikliği yok, risk düşük. |
| **Kademe 2 — Sürekli yatak (bed)** | Dikişsiz prosedürel döngüyle üretilen **tek** sürekli yatak (yağmur / rüzgâr / dalga) + üzerine seyrek vurgular. | **Kapalı** (ayrı, açık opt-in) | Kademe 1'den sonra, ayrı ürün kararıyla. |

> ### ★ En kritik mimari karar (onaylanmadan hiçbir yatak kodu yazılmamalı)
>
> **Hiçbir sürekli yatak, hava verisinden, mevsimden, konumdan veya genel ses
> anahtarının `enabled=true` olmasından *kendiliğinden* başlamaz.** Yatak üç
> kapıyı birden ister: (1) genel ses açık (`useSoundStore`, fail-closed,
> varsayılan kapalı), (2) **yatağa özel ayrı opt-in** (varsayılan kapalı,
> kullanıcı panelden bilerek açar), (3) kullanıcı aktivasyonu görülmüş +
> sekme görünür + duraklatılmayan rota. Hava durumu / mevsim / sahil tercihi
> yalnızca **hangi sahnenin hazır olacağını** seçer; başlatma kararı hep
> kullanıcının açık tercihidir.
>
> Gerekçesi: mevcut ürün kuralı "kısa, döngüsüz, düşük ses" (`audio.ts:8–12`)
> ve tek genel ses anahtarıydı. Sürekli yatak bu kuralın **bilerek ve sınırlı
> istisnasıdır**: yağmur ve dalga gibi olaylar algısal olarak yataktır, 3 saniyelik
> bir "şakırdatıp susma" yağmur hissi vermez. Ama yatağı genel ses anahtarına
> bağlamak, feed çanını açan kullanıcının birdenbire sürekli yağmur sesi
> duyması demektir — sürpriz ses, pil ve dikkat maliyeti. Bu yüzden yatak için
> ayrı anahtar bir "ikinci ayar" keyfi değil, kategorik risk farkının gereğidir
> (ayrıntı §7.2).

**Martı kararı (ikinci kritik karar):** Martı çağrısı sentezle en riskli
efekttir (§7.4.6). İlk sürüme **dahil değildir**; yalnızca "uzak, alçak,
filtrelenmiş" bir prototip olarak kulak testinden geçerse, dalga sahnesinin
seyrek alt-vurgusu olarak eklenebilir. Geçemezse dalga sahnesi martısız ship olur.

**Gök gürültüsü kararı:** Bu spek kapsamında **yoktur** (Bölüm 6 §6.5.3'ün
"Faz 1'de gök gürültüsü sesi yok" hükmü sürer; ani başlangıçlı ses
ürkütme riski taşır). İleride yalnızca uzak, çatırtsız gümbürtü
olarak ayrı kararla ele alınabilir (§7.4.7).

---

## 7.1 (a) Mevcut durum ve değişmezler

Kod referansları Bölüm 3'te doğrulanmıştır; özet taban şudur:

| Konu | Mevcut sözleşme | Kaynak |
| --- | --- | --- |
| Ses dosyası / sample | **Yok.** Yalnızca Web Audio osilatörleri + tarayıcıda üretilen kahverengi gürültü. Lisans borcu ve atıf yükümlülüğü **sıfır**. | `audio.ts:14–15, 102–115`; ana plan §5 |
| Vurgu tipleri | 4 tek-seferlik vurgu: `birds`, `crickets`, `wind`, `hush`; kayıt defteri `ACCENT_BUILDERS` | `audio.ts:240–248` |
| Döngü | **Yok** (`loop: false`); gerekçe: dikiş tıkı, sürekli pil/dikkat tüketimi, "kısa, döngüsüz, düşük ses" ürün kuralı | `audio.ts:5–12, 191` |
| Tavan | `ACCENT_CEILING = 0.05`; etkin master = `0.05 × currentSfxLevel()`. Limiter **yok** (Bölüm 3 E.3'te önerilen). | `audio.ts:23, 263` |
| Süre güvenlik ağı | `MAX_ACCENT_SECONDS = 6` (temizlik zaman aşımı üst sınırı) | `audio.ts:26, 274` |
| Genel ses tercihi | Tek anahtar `anisync_sfx_settings`; **varsayılan kapalı**, bozuk/kayıtsız kayıt → `{enabled:false, volume:0.5}` (fail-closed); `currentSfxLevel()` her çalmada canlı okunur | `useSoundStore.ts:17, 40–51, 94–97` |
| Paylaşılan context | Tekil `AudioContext` (`getSoundContext`); ambiyans ve UI motifleri aynı context'i paylaşır, UI tavanı ayrıca `0.085` | `gentleAudio.ts:16–27, 44, 97` |
| Zamanlama | 15/27/45 dk taban, ±%20 sapma; ilk vurgu asla anında değil (en erken 12 dk); kaçırılan vurgular toplu patlatılmaz | `schedule.ts:14–32` (Bölüm 3 B.1–B.2) |
| Ses kilidi | `audioActive = mode!=='off' && !paused && visible && soundEnabled && audioUnlocked`; `calm` modda ses **çalabilir** (parçacıkla ilişkisiz) | `useSeasonalAmbience.ts:118–119` |
| Duraklatılan rotalar | `/watch-party` (video), `/music-quiz` (cevabı maskeler), `/voice-duel` (mikrofona karışır), `/anime-life-sim` (kendi sesi var) + alt yolları | `season.ts:142–152` |
| Görünürlük | Sekme gizlenince zamanlayıcı + çalan ses durur; saat atılır; dönüşte tam aralık başlar (**D3-1**) | `useSeasonalAmbience.ts:126, 149–152` |
| Mevsim×faz vurgusu | Gece+kış→`wind`; gece diğer→`crickets`; gündüz kış→`hush`; gündüz sonbahar→`wind`; gündüz ilkbahar/yaz→`birds` | `season.ts:96–101` |
| Fade uyarısı | 120 ms fade planlı ama senkron `disconnectVoice` sebebiyle muhtemelen duyulmuyor (**D3-3**) | `audio.ts:74–99` (Bölüm 3) |
| Test durumu | `audio.ts`'nin **hiç testi yok** (**D3-7**); sahte-context kapısı Bölüm 3 F3.6'da önerili | Bölüm 6 §6.1.2 |

Bu spekin devraldığı **değişmezler** (pazarlık edilemez):

1. **Ses dosyası yok.** Bütün yeni efektler osilatör + üretilmiş gürültü ile
   sentezlenir; hiçbir kayıt, sample, CDN sesi girmez. Alan kaydı eklenirse bu
   belge geçersizleşir (Bölüm 3 E.4).
2. **Genel ses tek kapı sürer.** `useSoundStore` kapalıysa ne vurgu ne yatak
   tek düğüm kurar; seviye 0 iken `AudioContext` bile oluşturulmaz.
3. **Fail-closed.** Bozuk/eksik tercih asla sesi veya yatağı açmaz; bilinmeyen
   değer "kapalı / seyrek"e düşer.
4. **Konum yok.** Sahil bağlamı konumdan/IP'den/geolocation'dan **türetilmez**
   (§7.6.3). Konum izni istenmez; `/api/geo` başlığı hava/sahil kaynağı olarak
   kullanılamaz (Bölüm 6 §6.5.2-L3 hükmü aynen).
5. **Duraklatılan rotalar + gizli sekme her şeyi durdurur** — yatak dahil.
6. **`prefers-reduced-motion` sesi kapatmaz** (mevcut kural; ses harekete bağlı değildir).

---

## 7.2 (b) Çelişki: sürekli yatak gerekli mi? Yatak mı, vurgu mı?

Mevcut felsefe ("döngüsüz, kısa, seyrek") ile istenen efektlerin bir kısmı
doğası gereği **süreklidir**. Bu çelişkiyi görmezden gelmek iki kötü sonuç
doğurur: (i) yağmuru 3 saniye çalıp 45 dk susmak "bozuk hışırtı" gibi duyulur;
(ii) yatağı felsefeyi sessizce çiğneyerek eklemek pil/dikkat/sürpriz risklerini
denetimsiz açar. Bu bölüm çelişkiyi açık kararla çözer.

### 7.2.1 Efekt başına karar: yatak / vurgu / her ikisi

| Efekt | Tip kararı | Gerekçe (kısa) |
| --- | --- | --- |
| Yağmur | **Yatak** (birinci sınıf) + Kademe 1'de kısa "yağmur cephesi" vurgusu | Yağmur algısı süreklilik + geniş bant hışırtıdır. Tekil damla vurguları yağmur değil "tıklama" duyulur. |
| Rüzgâr | **Her ikisi**: mevcut vurgu sürer; yatak varyantı fırtına/sonbahar gecesi için | Mevcut 3,6 sn'lik kabarma zaten inandırıcı bir *esinti*dir; sürekli hâli ancak şiddetli havada anlamlı. |
| Deniz dalgası | **Yatak** (yalnızca sahil modu) + Kademe 1'de tek dalga kabarması vurgusu | Dalga periyodu 6–12 sn'dir; 3 sn'lik kesit dalgayı değil "gürültü swell"i duyurur. |
| Cırcır böceği | **Vurgu** (mevcut, geliştirilmiş); yatak yalnızca çok alçak uzak katman olarak sonra | Sürekli 4–5 kHz nabız, tinnitus-benzeri tekdüze bir düdüğe dönüşür (§7.4.4). |
| Kuş (şafak) | **Vurgu** — asla yatak değil | Kuş ötüşü dikkat çeken bir *olaydır*; sürekli ötüş kafes hissi verir ve bildirime benzer. |
| Martı | **Vurgu (prototip kapılı)** — asla yatak değil | Bkz. §7.4.6. Sürekli sentez martı felaket olur. |
| Kar sessizliği (`hush`) | **Vurgu** (mevcut, aynen) | "Sessizlik"in yatak hâli paradoksaldır; mevcut soluk ton vurgu olarak çalışır. |
| Gök gürültüsü | **Yok** (ertelendi) | §7.0, §7.4.7. |

### 7.2.2 Yatak gerçekten gerekli mi? — dürüst cevap

Kullanıcının istediği altı sesin **üçü** (yağmur, rüzgâr, dalga) için yatak
algısal olarak gereklidir; diğer üçü (cırcır, kuş, martı) için **değildir** ve
zaten vurgu olarak çalışırlar. Yani yatak "her şeye sürekli ses" demek değil;
yalnızca gürültü-temelli, zamansal dalgalanmalı üç efekt için, o da ayrı
opt-in ile. Kademe 1 (yeni vurgular) yataksız da değer üretir ve yatak
kararını erteleyebilir; Kademe 2 ancak Kademe 1'in kulak testleri ve
fade/limiter düzeltmeleri (D3-3, Bölüm 3 E.3) yapıldıktan sonra anlamlıdır.

### 7.2.3 Yatak opt-in'inin sözleşmesi

- Yatak tercihi varsayılanı **kapalı**; yalnızca kullanıcının panelden açtığı
  açık eylemle açılır (bu eylem aynı zamanda kullanıcı aktivasyonudur;
  context o tıklamayla `resume` edilir — autoplay politikasıyla uyumlu).
- Yatak tercihi açık olsa bile yatak **anında çalmaz**: mevcut vurgu
  disipliniyle uyumlu olarak ilk yatak, tercih açıldıktan sonra kısa bir
  giriş gecikmesiyle (öneri: 1,5–3 sn fade-in, zamanlayıcı yok) başlar.
  "Tıkladım, anında yağmur başladı" sürprizi istenmez; ama 15 dk beklemek de
  yatak için anlamsızdır — yatak bir *saat* değil, bir *durumdur*.
- Sekme gizlenme / duraklatılan rota / ses kapatma yatağı durdurur;
  dönüşte (görünür + uygun rota + kapılar hâlâ sağlanıyorsa) yatak **taze
  fade-in ile yeniden başlar**. Bu, vurgu saatinin dönüş davranışından
  (D3-1: tam aralık) bilinçli olarak farklıdır: vurgu bir *olay* takvimi,
  yatak kullanıcının açık bıraktığı bir *durum*dur. Fark panel durum
  satırında yazılır (§7.6.4) ki kullanıcı "sekme dönüşü = saat sıfırlandı"
  ile "yatak duruma döndü" arasındaki farkı görsün.
- İlk sayfa yüklenmesinde yatak **asla** otomatik başlamaz (aktivasyon +
  açık tercih + görünür sekme üçü de gerekir; tercih kayıtlı olsa bile
  yükleme anı bir kullanıcı hareketi değildir).

---

## 7.3 Dikişsiz prosedürel döngü tekniği, CPU/pil ve sekme gizlenmesi

### 7.3.1 Gürültü kaynakları (üç tip, hepsi tarayıcıda üretilir)

| Tip | Algoritma (spek) | Kullanım | Not |
| --- | --- | --- | --- |
| Beyaz (white) | `Math.random()*2-1` | Yağmur hışırtısı üst katmanı, köpük, damla patlamaları | En parlak; tek başına "TV statik" duyulur, hep filtrelenir. |
| Pembe (pink) | Paul Kellett yaklaşıklığı: 6 kutuplu filtre dizisi; geçiş katsayıları `b0..b5 = 0,99886 / 0,99332 / 0,96900 / 0,86650 / 0,55000 / −0,7616`, çıkış `(b0+…+b5+white·0,5362)·0,11` | Yağmur gövdesi, dalga gövdesi | Kahverengiden parlak, beyazdan doğal; dalga/yağmur için ana gövde. |
| Kahverengi (brown) | **Mevcut formül korunur**: `last=(last+0.02*white)/1.02`, çıkış `last*3.2` | Rüzgâr, alçak gümbürtü katmanı | `audio.ts:111–112` aynen; mevcut `wind` vurucusu ile tutarlı. |

Önerilen arayüz (spek düzeyi, imza taslağı):

```ts
type NoiseKind = 'white' | 'pink' | 'brown';
createNoiseBuffer(
  audio: AudioContext,
  opts: {
    kind: NoiseKind;
    seconds: number;            // yatak için 24, vurgu için mevcut değerler
    seamless?: boolean;         // true ise §7.3.2 crossfade pişirme
    fadeSeconds?: number;       // dikiş crossfade uzunluğu (s), varsayılan türe göre
    random?: () => number;      // varsayılan Math.random; testte tohumlu (bkz. §7.7)
  },
): AudioBuffer
```

Parametre tablosu (tür × süre × dikiş):

| Kullanım | Tip | Süre | Dikiş crossfade |
| --- | --- | --- | --- |
| Yağmur gövde+hışır | pink + white | 24 sn | 2,0 sn |
| Rüzgâr (vurgu mevcut 3,6 sn hariç) | brown | 24 sn | 2,5 sn |
| Dalga gövde + köpük | pink (+ white köpük) | 24 sn | 3,0–4,0 sn |

Bellek hesabı: 24 sn × 48 kHz × 4 byte ≈ **4,6 MB** (mono Float32); 44,1 kHz'te
≈4,2 MB. Tamponlar **tür bazında önbelleklenir** (en çok 3 tampon; yalnızca
gereken tür ilk kullanımda üretilir — tembel). Yağmur ve dalga aynı `pink`
tamponunu paylaştığı için ikinci bir kopya üretilmez. Toplam üst sınır
≈14 MB; bu, sayfa yaşamı boyunca tutulur, sekme kapanınca GC'ye gider.

Üretim maliyeti: 24 sn pembe ≈ 1,06M örnek × ~6 çarpım ≈ 10–30 ms (cihaza
bağımlı). Bu maliyet yalnızca **kullanıcının yatağı açtığı tıklama anında**
bir kez ödenir (fade-in sırasında duyulmaz); vurgu yolunda mevcut 3,6 sn'lik
kahverengi üretimi (§7.1) zaten kabul edilmiş maliyettir. İlk üretimden önce
60 fps kilidi için **öneri:** tamponu, fade-in başlamadan hemen önce senkron
üretmek yeterlidir; worker/async üretim bu spek kapsamı dışıdır.

### 7.3.2 Dikişsiz döngü algoritması (pişirilmiş crossfade)

Canlı iki-kaynak crossfade (aynı tamponun iki `AudioBufferSourceNode`
ile kaydırılıp karıştırılması) kaynak ve düğüm sayısını iki katına çıkarır;
**önerilmez**. Onun yerine dikiş, tampon üretilirken **bir kez pişirilir**:

```
L = seconds * sampleRate              // hedef döngü uzunluğu (örnek)
F = fadeSeconds * sampleRate          // crossfade uzunluğu
üret: L + F örnek ham gürültü
her k ∈ [0, F) için (equal-power crossfade):
    wIn  = sin( (k/F) * π/2 )
    wOut = cos( (k/F) * π/2 )
    data[k] = data[k] * wIn + data[L + k] * wOut
sonucu ilk L örneğe kırp
kaynak: loop = true
```

Kurallar:

- Equal-power (sin/cos) kullanılır; doğrusal crossfade ortada −3 dB çukur
  yapar, equal-power toplam enerjiyi korur (±~0,5 dB). Her iki durumda da
  crossfade bölgesi RMS'i, tamponun geri kalan RMS'inden **±1,5 dB** içinde
  kalmalıdır (test edilebilir, §7.7.4).
- Kahverengi gürültüde entegratör durumu (`last`) döngü başında/sonunda
  farklı olduğundan ham döngüde tık kaçınılmazdır; crossfade pişirme bunu
  çözer. Başlangıç `last=0` sapması da aynı pişirmeyle yumuşar.
- Dikiş noktası duyulabilirliği türe göre değişir: yağmur/beyazda 2 sn yeter;
  dalgada, döngü uzunluğu (24 sn) dalga periyodunun (6–12 sn) tam katları
  civarında seçildiğinden (24 = 2×12 = 3×8) kabarma ritmi kırılmaz (§7.4.3).
- Kaynak `loop=true` ve `playbackRate=1` sabit; yoğunluk değişimi hızla
  değil filtre/kazançla yapılır (hız değişimi gürültü rengini kaydırır).
- Kabul ölçüsü: sarma noktasında komşu örnek farkı,
  `|data[0] − data[L−1]| ≤ 4 × medyan(|Δdata|)` ve mutlak ≤ 0,35
  (normalize çıkışlar). Aksi hâlde crossfade uzunluğu artırılır.

### 7.3.3 CPU / pil maliyeti (dürüst bütçe)

| Durum | Maliyet | Açıklama |
| --- | --- | --- |
| Kademe 1 (yalnız vurgu) | ~0 (mevcutla aynı) | Vurgu başına ≤6 sn düğüm; aralıklar 12–54 dk. |
| Yatak açık, sekme görünür | Düşük ama **sürekli** | ~6–9 düğümlük graf: 2 kaynak + 2–3 filtre + 2–4 kazanç + 1–2 LFO osilatörü. Örnek hızında sürekli DSP; masaüstünde ihmal edilebilir, mobilde pil/ısı payı vardır. Bu yüzden yatak varsayılanı kapalı ve tek yatak sınırı (§7.5). |
| Sekme gizli / duraklatılan rota | **0** | Yatak durdurulur: kaynaklar `stop()` + `disconnect()`; context açık kalabilir ama graf boştur. |
| Tampon üretimi | Tek seferlik, tıklama anı | §7.3.1; önbellek sayesinde tekrarı yok. |

Ek pil kuralları:

- **Asla** `setInterval` ile örnek örnek kazanç güncelleme yapılmaz; tüm
  sürekli hareket LFO osilatörleri ve `AudioParam` otomasyonlarıyla
  (`setTargetAtTime` / `linearRampToValueAtTime`) DSP içinde üretilir.
  Ana iş parçacığı uyuyabilir.
- Dalga/damla "olayları" (köpük çakılması, tekil damlalar) ana iş parçacığında
  önceden *planlanır* (zamanlayıcıyla `at` zamanlarına düğüm koyma), örnek
  başına değil. Planlama penceresi ≤ 15 sn ileriye; dizi bir sonraki olayda
  uzatılır.
- Sekme gizlenince yatak durdurulur (§7.3.4) — arka planda sessizce sürmesi
  **yasaktır** (mevcut görünürlük sözleşmesinin yatak karşılığı).

### 7.3.4 Sekme gizlenince / duraklatılan rotada durdurma

Mevcut kapı aynen genişletilir:

```
bedActive = mode !== 'off' && !paused && visible
            && soundEnabled && audioUnlocked && bedEnabled
```

- `visible→false` veya `paused→true` geçişinde: yatak **zorunlu fade-out**
  (0,4–0,8 sn, §7.5.4) ile durdurulur, kaynaklar planlı `stop()` edilir,
  bağlantılar **fade bitince** koparılır (D3-3 düzeltmesinin yatak hâli).
- Dönüşte yatak, kısa taze fade-in (2–4 sn) ile yeniden başlar (§7.2.3);
  kaçırılan süre için telafi/sıçrama yoktur (süreklilik zaten koptu).
- İşletim sistemi uykusu / context `interrupted`: sonraki uygun anda
  (görünürlük dönüşü) context durumu kontrol edilir; `running` değilse
  yatak kurulmaz, sessiz düşüş (mevcut vurgu davranışıyla aynı, Bölüm 3 C.4).

---

## 7.4 (c) Efekt tarifleri

> Okuma notu: aşağıdaki kazançlar, tavan çarpımından **önceki** iç göreli
> değerlerdir (mevcut kurucu zarfları gibi). Her tarifte "zarf" = kazanç
> düğümünün zaman çizelgesi; "LFO" = sürekli modülasyon osilatörü.
> Ters kare / üstel rampalarda 0 yerine **0,0001** epsilonu kullanılır
> (mevcut desen, `audio.ts:134–136`). Tüm kurucu parametreleri enjekte
> edilebilir `random` ile üretilmelidir (test edilebilirlik, §7.7).

### 7.4.0 Özet tablo

| # | Efekt | Tip | Sentez özeti | Yoğunluklar | Risk |
| --- | --- | --- | --- | --- | --- |
| E1 | Yağmur | Yatak (+ Kademe 1 vurgusu) | pink gövde (LP) + white hışır (HP→LP) + düzensiz damla patlamaları (BP darbeleri, pan) + yavaş genlik LFO | çisenti / orta / sağanak | **Düşük–orta.** En inandırıcı sentez; risk "statik hışırtı" ve tiz yorgunluğu. |
| E2 | Rüzgâr | Vurgu + yatak varyantı | brown → bandpass (Q≈0,8, frekans süpürmesi/LFO) + alçak LP gümbürtü katmanı | esinti / sert / fırtına | **Düşük.** Mevcut vurgu zaten çalışıyor; yatak varyantı aynı tarifin uzatması. |
| E3 | Deniz dalgası | Yatak (yalnız sahil) + Kademe 1 tek kabarma | pink → LP; kabarma kazancı + LP frekansı 6–12 sn periyotta senkron salınır; white köpük katmanı gecikmeli; rastgele çakılma patlaması | sakin / orta / fırtınalı deniz | **Orta.** Mekanik periyot "çamaşır makinesi" riskini doğurur; jitter şart. |
| E4 | Cırcır böceği | Vurgu (mevcut+) / sonra uzak yatak katmanı | sine 3,9–4,5 kHz nabız serileri (mevcut), geliştirilmiş: 2–3 uzak ses, AM LFO'lu taşıyıcı | — (vurguda adet/seri) | Vurguda **düşük–orta**, yatakta **orta–yüksek** (düdük/tekdüzelik, 4–5 kHz erişilebilirlik). |
| E5 | Kuş (şafak) | Vurgu | sine cıvıltı aileleri (süpürme/tril/savaş), 2–3 "birey", StereoPanner; ikinci harmonik ≤0,15 | — (desen seçimi) | **Orta.** Saf sine "telefon düdüğü" riski; pan + düzensizlik azaltır. |
| E6 | Martı | Vurgu (**prototip kapılı, ilk sürüm dışı**) | sawtooth alçalan iki heceli çağrı + formant BP + AM pürüzlülüğü; yalnız uzak/alçak/LP'li | — | **Yüksek.** Sentez martı kolayca oyuncak/alarm duyulur. |
| E7 | Gök gürültüsü | **Yok** (ertelendi) | (ileride: LP brown gümbürtüsü, çatırtsız) | — | **Yüksek** (ürkütme). Bkz. §7.4.7. |
| — | Kar sessizliği (`hush`) | Vurgu, **değişmez** | mevcut triangle iki notası | — | Düşük (mevcut). |

### 7.4.1 E1 — Yağmur (yatak birinci sınıf; Kademe 1 vurgusu: "yağmur cephesi")

**Düğüm grafiği (yatak):**

```
pinkSrc(loop) ─► lowpass(800–1800 Hz) ─► bodyGain ──────────────┐
whiteSrc(loop) ─► highpass(1200 Hz) ─► lowpass(6500 Hz) ─► hissGain ┤
damla patlamaları (planlı, kısa) ─► bandpass ─► pan ─► dropsGain ─┤
                                                    └► bedVoiceGain ─► duckGain ─► bus
LFO-A (0,05–0,09 Hz) ─► scaler ─► bodyGain.gain (±%15)
LFO-B (0,04 Hz, farklı faz) ─► scaler ─► lowpass.frequency (±%10)
```

| Öğe | Çisenti (1) | Orta (2) | Sağanak (3) |
| --- | --- | --- | --- |
| pink gövde LP frekansı | 800 Hz | 1300 Hz | 1800 Hz |
| bodyGain (iç) | 0,55 | 0,75 | 0,90 |
| white hışır HP / LP | 1800 / 5500 Hz | 1400 / 6500 Hz | 1100 / 7000 Hz |
| hissGain (iç) | 0,12 | 0,30 | 0,45 |
| Damla yoğunluğu (Poisson aralığı ort.) | ~1,6 sn | ~0,6 sn | ~0,25 sn (neredeyse doku) |
| Damla bandpass Q / frekans | Q 1,8 / 2200–3800 Hz rastgele | aynı | aynı, kazanç düşük |
| Genel göreli seviye | 0,5 | 0,8 | 1,0 |

**Damla davranışı (doğal davranış notları):** Tekil damlalar kesinlikle
düzenli aralıklarla gelmez. Aralıklar üstel dağılımdan çekilir:
`dt = -ln(1 - 0,999·r) · ort` (r: `random()`), alt sınır 0,04 sn.
Her damla: 0,02–0,05 sn'lik `white` kesiti (tamponun rastgele ofsetten
`AudioBufferSourceNode` + `stop`) → bandpass → kazanç zarfı
(saldırı 3–5 ms, sönüm üstel 40–90 ms, tepe 0,10–0,28) →
`StereoPannerNode` (−0,65…+0,65). Sağanakta damlalar tekil duyulmaz,
dokunun parçası olur — o yüzden sağanakta damla kazancı *düşürülür*.

**Zarf (yatak ADSR karşılığı):** Attack: 2,5–4 sn `setTargetAtTime`
(τ = attack/3). Sustain: yoğunluk tablosundaki iç kazançlar ±%15 LFO.
Release: kasıtlı kapatmada 1,5–2 sn; zorunlu durdurmada 0,4–0,8 sn (§7.5.4).
Yoğunluk geçişi: filtre frekansı ve kazançlar 4–8 sn boyunca
`linearRampToValueAtTime` (asla ani basamak).

**Kademe 1 vurgu varyantı ("yağmur cephesi geçiyor"):** Aynı grafın
döngüsüz, 5,5 sn'lik kesiti: pink gövde + hışır, zarf attack 0,8 sn →
tepe (1,2 sn) → release 3,3 sn; LP frekansı 900→1600 Hz yukarı süpürür
(yaklaşan cephe). `MAX_ACCENT_SECONDS=6` tavanı korunur. Bu, gerçek hava
fazında yağmurlu kodlarda mevcut `wind` vurgusunun *yerine geçebilecek*
adaydır; Bölüm 6 §6.5.3'teki "yağmur sesi ayrı ürün kararı" notunun karşılığıdır.

**Gerçekçilik sınırı:** Yağmur, sentezle **en inandırıcı** efekttir (geniş
bantlı, rastgele, mekânsal detay gerektirmez). Riskler: HP çok açık olursa
"statik/şelale hışırtısı", çok yüksek olursa tiz yorgunluğu. Tavan
(`0,03 × level` yatak) + LP üst sınırı (7 kHz) bunu sınırlar. Kulak testi:
2 dakika dinlemede "arka plan"a karışmalıdır; öne çıkan her damla/desen
hata sayılır.

### 7.4.2 E2 — Rüzgâr (mevcut vurgu + yatak/fırtına varyantı)

Mevcut tek-seferlik `wind` (`audio.ts:185–210`: brown, bandpass Q=0,8,
420→820→360 Hz, 3,6 sn) **aynen korunur**; yatak varyantı aynı tarifin
süreklileştirilmiş hâlidir:

```
brownSrc(loop, 24 sn) ─► bandpass(Q 0,7–1,2) ─► windGain ─────┐
brownSrc(loop, aynı tampon, ofsetsiz) ─► lowpass(320 Hz) ─► rumbleGain(0,25) ┤
                                                    └► bedVoiceGain ─► duckGain ─► bus
LFO (0,07–0,13 Hz) ─► scaler ─► bandpass.frequency (500–950 Hz salınım)
LFO ─► scaler(farklı derinlik, ~±%30) ─► windGain.gain
```

| Öğe | Esinti (1) | Sert rüzgâr (2) | Fırtına (3) |
| --- | --- | --- | --- |
| BP merkez salınımı | 350–600 Hz | 450–850 Hz | 550–1100 Hz |
| Q | 1,0 | 0,8 | 0,6 |
| windGain taban / LFO derinliği | 0,45 / ±%20 | 0,65 / ±%30 | 0,85 / ±%40 |
| Gümbürtü (LP 320 Hz) | 0,10 | 0,22 | 0,35 |
| Ani esinti kırılması | yok | 9–18 sn'de bir yumuşak tepe | 5–11 sn'de bir, kazanç ×1,6'ya kadar |

**Doğal davranış:** Rüzgâr asla sabit frekansta kalmaz; iki LFO'nun
periyodu farklı seçilir (örn. frekans 0,09 Hz, kazanç 0,13 Hz) ki desen
tekrarı 1 dakikadan önce fark edilmesin. Fırtınada ek "esinti kırılması":
rastgele zamanda 1,2–2,5 sn'lik kazanç tepesi (`setTargetAtTime` ile
τ=0,5 sn giriş, τ=0,8 sn çıkış). Yaprak hışırtısı istenirse, yağmur
hışırının HP katmanı düşük kazançla (0,08) rüzgâr yatağına eklenebilir —
bu, ayrı bir efekt değil, aynı yatağın katmanıdır (§7.5.1 katman sayımı).

**Gerçekçilik sınırı:** Düşük risk. Kahverengi gürültünün alçak baskınlığı
hoparlör/kulaklıkta doğal esinti olarak okunur; mevcut vurgu bunu kanıtlar.

### 7.4.3 E3 — Deniz dalgası (yatak; yalnızca sahil modu; Kademe 1: tek kabarma)

```
pinkSrc(loop, 24 sn) ─► lowpass(400–1000 Hz, kabarmayla salınır) ─► swellGain ──┐
whiteSrc(loop) ─► highpass(2500 Hz) ─► foamGain (kabarmadan gecikmeli) ─────────┤
çakılma patlaması (kabarma başına olasılıklı) ─► bandpass(900–1800 Hz) ─► crashGain ┤
                                                              └► bedVoiceGain ─► duckGain ─► bus
```

**Kabarma (çekirdek davranış):** Dalga periyodu **6–12 sn** (kullanıcı
isteğindeki ve doğadaki aralık). Salt sabit LFO **yasaktır** — 8 sn'lik
kusursuz ritim 1 dakikada "çamaşır makinesi/nefes makinesi" duyulur.
Onun yerine kabarma otomasyonu, her dalgada yeniden planlanan kırılma
noktalarıyla sürülür:

| Dalga parametresi | Sakin (1) | Orta (2) | Fırtınalı deniz (3) |
| --- | --- | --- | --- |
| Periyot (her dalgada çekilir) | 9–12 sn | 7,5–10 sn | 6–8 sn |
| swellGain trough→crest | 0,25→0,55 | 0,30→0,75 | 0,35→0,95 |
| LP frekansı trough→crest | 280→520 Hz | 320→750 Hz | 400→1000 Hz |
| Köpük kazancı (crest sonrası 1–2 sn gecikme, 1,5–3 sn sönüm) | 0,08 | 0,18 | 0,32 |
| Çakılma olasılığı / dalga | %15 | %35 | %65 |
| Çakılma zarfı | 0,4–0,9 sn üstel sönüm, tepe 0,20–0,35 | 0,5–1,1 sn, 0,30–0,45 | 0,6–1,4 sn, 0,40–0,55 |

Planlama kuralı: her dalga için `period = taban · (0,85 + 0,3·r)` çekilir;
kazanç/filtre, Crest zamanında tepeye çıkacak şekilde
`setTargetAtTime(hedef, crestT, period/6)` eğrileriyle yazılır; köpük,
crest'ten **1–2 sn sonra** başlayan ayrı bir eğriyle gelir (fiziksel
hususiyet: köpük çakılmadan sonra sürer). Filtre frekansı kazançla aynı
fazda salınır — dalga yaklaşırken parlaklaşır, çekilirken boğulur.

**Kademe 1 vurgu varyantı ("tek dalga"):** 6 sn'lik kesit: yukarıdaki
grafın `loop=false` hâli, zarf attack 1,8 sn → crest (2,6 sn) → release
4,5 sn. Bir dalganın yarısı gibi duyulsa da "sahil ipucu" olarak çalışır;
asıl dalga hissi yataktadır.

**Gerçekçilik sınırı:** Orta risk. En büyük düşman düzenliliktir;
periyot/genlik jitter'ı + köpük gecikmesi + ara sıra çakılma bunu kırar.
İkinci risk: LP çok yüksek → "şelale"; çok alçak → "klima üflemesi".
24 sn'lik tamponun 8/12 sn periyotlarla hizası (§7.3.2) ritmin arada
kırılmasını engeller.

### 7.4.4 E4 — Cırcır böceği (vurgu; mevcut + geliştirme)

Mevcut `crickets` (`audio.ts:149–182`: sine 4100–4500 Hz, seri başına
4–6 darbe, darbe aralığı 55 ms, seri aralığı 0,85 sn, 2–3 seri)
**korunur**; aşağıdakiler bunu yumuşatmak ve geliştirmek içindir
(Bölüm 3 R3-4: 4,1–4,5 kHz darbelerin yaşlı/işitme cihazı kullanıcılarında
duyulmaması veya tiz rahatsızlığı):

| Öğe | Mevcut | Geliştirme önerisi (spek) |
| --- | --- | --- |
| Taşıyıcı | sine, seri başına sabit 4100–4500 Hz | sine 3900–4400 Hz (tavan 4500'ü geçmez); seri içinde ±%2 mikro sapma |
| Nabız biçimi | her darbe ayrı osilatör (attack 4 ms, sönüm 36 ms, tepe 0,55) | aynı zarf korunur; **veya** yatak katmanında AM: taşıyıcı + 18–26 Hz LFO → kazanç (düğüm ekonomisi, §7.4.4 yatak notu) |
| Bireyler | tek ses, merkez | 2–3 "birey": her birine `StereoPannerNode` (−0,5 / +0,15 / +0,55 vb.), frekansları birbirinden ≥200 Hz ayrı, senkronsuz seriler |
| Seri düzeni | 0,85 sn sabit aralıklı seriler | seri aralığı 0,7–1,4 sn rastgele; seri uzunluğu 3–7 darbe |
| Tiz yumuşatma (opsiyonel) | yok | darbeye paralel, kazancı 0,12 olan kısa bandpass'li gürültü katmanı (nefes/hışırtı) saf sine "düdüğünü" kırar — kulak testiyle seçilir |

**Türsel notlar:** Tarla cırcırı baskın frekansı ~**4–5 kHz** bandındadır;
nabız tekrarı tür sıcaklığına bağlı 15–30/sn mertebesindedir (bizim
55 ms aralığımız seri içi nabızda ~18/sn karşılığıdır, bu banda uyar).
Gerçek koroda birden çok birey senkronsuz ötüşür; doğallık en çok buradan
kazanılır.

**Yatak varyantı (sonra, isteğe bağlı):** Üç AM'li taşıyıcı (3 osilatör +
3 LFO + 3 seri-kapı kazancı ≈ 9 düğüm) çok alçak iç kazançla (her birey
≤0,14) ve seri aralıkları 2–6 sn rastgele kapılarla. **Risk: orta–yüksek.**
4–5 kHz sürekli nabız, kulak için "elektronik düdük" bölgesidir; tinnitus
benzeri rahatsızlık riski taşır. Bu yüzden cırcır yatağı
Kademe 2'nin bile **sonrasıdır** (§7.7.1) ve varsayılan yaz gecesi sahnesi
yataksız "sessiz gece + cırcır vurgusu"dur. Hiçbir zaman tek başına yüksek
kazançlı cırcır yatağı ship edilmez.

**Gerçekçilik sınırı:** Vurguda düşük–orta (mevcut kanıtlı), yatakta
orta–yüksek. Frekans tavanı 4,5 kHz bilinçli sert sınırdır (Bölüm 3 E.4:
~200 Hz altı ile ~4,5 kHz aralığı korunur).

### 7.4.5 E5 — Kuş sesleri (şafak; vurgu — asla yatak değil)

Mevcut `birds` (`audio.ts:118–146`: 3–5 sine cıvıltı, taban 2100–3200 Hz,
süre boyunca ×1,35 yukarı sonra ×0,92 aşağı, aralık 0,11–0,21 sn) çekirdek
olarak korunur; şafak korosu hissi için desen ailesi genişletilir:

| Desen | Tarif | Frekans / zarf |
| --- | --- | --- |
| Cıvıltı (mevcut) | sine, yukarı→aşağı süpürme | 2100–3200 Hz taban; attack 12 ms → 0,9 tepe, üstel sönüm (mevcut) |
| Tril | sine taşıyıcı + 12–20 Hz AM LFO, 0,15–0,30 sn | 2400–3600 Hz; AM derinliği %70 |
| Savaş (warble) | 3–5 kısa sine notanın rastgele aralıklı dizisi | nota başına 1600–3400 Hz; her biri 0,06–0,12 sn |
| Uzak cevap | yukarıdakilerden birinin ≤0,45 kazançlı, 0,8–1,8 sn gecikmeli tekrarı, farklı pan | mesafe = alçak LP (2,5 kHz) + düşük kazanç |

**"Birey" modeli:** Vurgu içinde 2–3 birey; her bireyin kendi `StereoPanner`
değeri (−0,5…+0,5) ve desen sırası bağımsız çekilir. Toplam vurgu süresi
mevcut `MAX_ACCENT_SECONDS=6` tavanının içinde kalacak şekilde
(~1–5,5 sn) sıkıştırılır; şafak korosunun 20 saniyelik hâli bu spek kapsamı
dışındadır (gerekirse tavan ayrıca tartışılır).

**Doğal davranış:** Şafak korosu tek bir kuş değil, zamana yayılmış bir
kümedir: ilk çağrı tekil, sonra cevaplar. Aynı pan'dan ard arda iki
yüksek çağrı **yasaktır** (aynı kuşun makine tekrarı hissi). Frekanslar
hiçbir zaman tam tekrarsız seçilmez — her cıvıltı çekilişinde ±%8 sapma.

**Gerçekçilik sınırı:** Orta risk. Saf sine iyi ayarlanırsa "küçük kuş"
olarak okunur; ayar kaçarsa "telefon/alarm düdüğü". Azaltma: ikinci
harmonikte `triangle` karışımı ≤0,15 (sine'i yalnız bırakmamak), pan
çeşitliliği, 0,9 tepesinin yalnızca ilk cıvıltıda kullanılması
(sonrakiler 0,55–0,75). Yatak hâli **tasarlanmaz** (§7.2.1).

### 7.4.6 E6 — Martı (prototip kapılı vurgu; ilk sürümde YOK)

Martı çağrısı fiziksel olarak zordur: alçalan, nazal, formant'lı ve
pürüzlü (AM'li) bir çığlıktır; "kyow"un ayırt edici karakteri bunun
birleşimidir. Sentez denemesi (yalnızca prototip için tarif):

```
sawtooth osc: 1350 Hz ─(0,35 sn)► 780 Hz ─(0,25 sn)► 1050 Hz   (iki heceli iniş-çıkış)
  ─► bandpass(1100–1500 Hz, Q 1,2–1,8) [formant]
  ─► AM gain: LFO 26–38 Hz, derinlik %35          [pürüz]
  ─► lowpass(900 Hz)                            [UZAKLIK — zorunlu]
  ─► gain zarfı: attack 30 ms → 0,42 tepe → üstel sönüm 0,55 sn
  ─► StereoPanner(−0,4…+0,4)
```

Desen: tekil çağrı veya 0,5–0,7 sn arayla çift hece; sürü hissi istenirse
0,09–0,18 sn gecikmeli, %55 kazançlı, −%8 frekanslı ikinci (uzak) katman.
Asla yakın (LP'siz) ve asla 0,5 iç kazancın üstünde kullanılmaz.

**Neden ilk sürüm dışı?** Üç somut risk:

1. **Tanıma riski:** Formant/pürüz ayarı kaçarsa çağrı "elektronik ciyaklama"
   veya "oyuncak martı" duyulur; kullanıcı sahile değil *efekt düğmesine*
   götürülür.
2. **Dikkat riski:** Martı doğada bile dikkat çekicidir; sentez kusuru
   affedilmez, gerçek kayıt kusuru affedilirdi.
3. **Tekrar riski:** Aynı prosedürel çağrının her seferinde tanınabilir
   olması "kayıt çalıyor" hissini vurgudan saate yayar.

**Prototip kapısı (§7.7.5):** Dinleme testinde dinleyicilerin çoğunluğu
çağrıyı "martı" olarak tanıyıp "oyuncak/alarm" demiyorsa ve yalnızca
uzak/alçak sürümü geçiyorsa, dalga sahnesinin seyrek alt-vurgusu olarak
(ortalama 2–6 dk'da bir, §7.6.1) eklenebilir. Geçemezse dalga sahnesi
martısız kalır — bu bir başarısızlık değil, spekin öngördüğü sonuçtur.

### 7.4.7 E7 — Gök gürültüsü (kapsam dışı) ve `hush` (değişmez)

- **Gök gürültüsü:** Bu spekte tasarlanmaz. Gerekçe: yakın gök gürültüsünün
  çatırdaklı başlangıcı ürkütücü/startle riski taşır; Bölüm 6 §6.5.3 de
  Faz 1'de gök gürültüsü sesini hariç tutar. İleride tartışılırsa sınırı
  kesindir: yalnızca **uzak gümbürtü** (brown/pink → LP 120–250 Hz,
  2–4 sn üstel sönüm, ani başlangıç yok, `attack ≥ 150 ms`), asla çatırdak.
  Bu, ayrı bir ürün + erişilebilirlik kararıdır.
- **`hush` (kar sessizliği):** Mevcut triangle iki notası
  (`audio.ts:213–238`, 196 Hz + 146,83 Hz) aynen sürer. Yeni bir "kar
  yatağı" tasarlanmaz; karın sesi, sessizliğidir.

---

## 7.5 Karışım kuralları (mikser)

### 7.5.1 Katman sayımı ve sınırlar

| Kural | Değer | Gerekçe |
| --- | --- | --- |
| Aynı anda yatak sahnesi | **1** | İki ayrı yatak (örn. yağmur + dalga) "ses çorbası" olur; bileşim istenirse tek sahnenin katmanları olarak tasarlanır (örn. yağmur yatağı + alçak dalga katmanı = 1 sahne, 2 kaynak). |
| Yatak başına kaynak katmanı | ≤ 2 gürültü kaynağı + planlı dar darbeler | Düğüm/pil bütçesi §7.3.3. |
| Aynı anda vurgu | **1** (mevcut tek zamanlayıcı disiplini) | Vurgu üst üste binmesi mevcut sözleşmede de engelli (§7.1); önizleme düğmesi de bunu korur (Bölüm 3 E.2). |
| Yatak + vurgu birlikteliği | İzinli (ducking ile) | Vurgu, yatağın yanına değil **üstüne** biner; yatak kısılır (§7.5.3). |
| Martı alt-vurgusu (varsa) | Vurgu sayılır | Dalga yatağının üstüne ducking ile biner; kendi başına yatak değildir. |

### 7.5.2 Ortak bus ve tepe sınırı

Önerilen mikser grafiği (ambiyans içi; UI motifleri `gentleAudio` üzerinden
**ayrı** yoldan sürmeye devam eder):

```
bedVoiceGain ─► duckGain ─┐
accentMaster ─────────────┴─► ambienceBus(Gain) ─► DynamicsCompressor ─► destination
```

| Öğe | Öneri | Not |
| --- | --- | --- |
| `BED_CEILING` | **0,03** (vurgunun 0,05'inin altında) | Sürekli sesin algılanan enerjisi vurgudan büyüktür; yatak bilinçli olarak daha alçak tavandan başlar. Etkin yatak master'ı: `0,03 × currentSfxLevel()`. |
| `ACCENT_CEILING` | 0,05 (değişmez) | Mevcut sözleşme (Bölüm 3 B.3). |
| İç kazanç normalizasyonu | Yatak katmanlarının iç kazanç toplamı (LFO tepeleri dahil) ≤ 1,0 kabul edilir; her tarifin tablosu bu tavana göre yazılmıştır | Aksi hâlde tepe, tavanın katına çıkar (Bölüm 3 F/D3-6 nüansı). |
| `DynamicsCompressorNode` | threshold −30 dBFS, knee 6 dB, ratio 12, attack 5 ms, release 250 ms | **Güvenlik limiter'ı**dır; normal programın altında kalır, yalnızca üst üste binişlerde devreye girer. Bölüm 3 E.3 önerisinin ambiyans karşılığı. |
| UI çanı ile ilişki | Çan (`0,085 × level × 0,55 ≈ 0,047 × level`) yan yoldandır, ducking'e girmez | Çan seyrek ve kısa; yatağın üstünde duyulması kabul edilir. |

Tavan hesabı örneği (varsayılan `level=0,5`): yatak master `0,015`;
kuş vurgusu tepesi `0,05 × 0,5 × 0,9 = 0,0225`. Ducking sırasında yatak
≈`0,5 ×` düzeyi ile üst üste binse bile toplam ≈ `0,030` — compressor
eşiğinin (−30 dB ≈ 0,032 genlik) hemen altında; güvenlik ağı yalnızca
beklenmedik iç kazanç taşmalarında çalışır.

### 7.5.3 Sidechain-ducking (vurgu gelince yatağı kıs)

- Vurgu başlangıcından **0,02 sn önce**, `duckGain`, `setTargetAtTime(0,35–0,5, t, 0,06)`
  ile hedefe iner (öneri: 0,4).
- Vurgunun `duration`'unun %80'inde (kuyruk hâlâ duyulurken) yatak,
  `setTargetAtTime(1,0, t, 0,5)` ile 1,5–2,5 sn'de geri açılır.
- Üst üste vurgu olmadığı için (§7.5.1) ducking sayacı gerekmez; önizleme
  ile çakışırsa önizleme saatin yerini almaz, ducking'e aynı kural uygulanır.
- Martı alt-vurgusu yatağın *efekti* olduğu için ducking burada da geçerlidir
  (dalga, martının altından çekilir — gerçekçi: martı uzakta, dalga sakin).

### 7.5.4 Fade ve iptal süreleri

| Olay | Fade-out | Sonraki | Kaynak |
| --- | --- | --- | --- |
| Yatak kasıtlı kapatma (panel) | 1,5–2 sn `linearRamp` 0,0001'e | `stop(t+0,1)`, sonra `disconnect` (zaman aşımı) | §7.5.2 bus |
| Yatak zorunlu durma (gizli sekme / duraklatılan rota / ses kapatma) | 0,4–0,8 sn | aynı, senkron koparma **yok** | D3-3 düzeltmesi |
| Vurgu iptali (rota/sekme) | mevcut 120 ms rampası **düzeltilerek**: koparma `now+0,18`'e ertelenir | `stop(now+0,15)` + gecikmeli `disconnect` | Bölüm 3 D3-3/F3.5 |
| Yatak sahne değişimi (örn. yağmur→dalga) | eski yatak 2,5 sn release; yeni yatak 3 sn attack; toplam geçişte iki sahne ≤3 sn örtüşebilir (@§7.5.1 istisnası, yalnızca geçiş anı) | yeni yoğunluk rampa 4–8 sn | §7.6.2 geçiş kuralı |
| Yoğunluk değişimi (aynı sahne) | — | filtre frekansı + kazançlar 4–8 sn `linearRamp`; kaynak değişmez | §7.4.1 |

Tüm durdurmalar **idempotent**tir (mevcut `stopAmbientAudio` deseni):
üst üste çağrı istisna üretmez; küme temizliği zaman aşımıyla zararsızca
çalışır. Ses seviyesi canlı değişimi: yatak master kazancı, `useSoundStore`
değiştikçe `setTargetAtTime(BED_CEILING × yeniSeviye, now, 0,1)` ile
izlenir; `enabled→false` geçişi zorunlu fade-out ile durdurur. (Mevcut
vurgular her çalmada `currentSfxLevel()` okur; yatak sürekli olduğu için
canlı izleme zorunludur.)

### 7.5.5 Duraklatılan rotalarla etkileşim

Dört duraklatılan rota (`/watch-party`, `/music-quiz`, `/voice-duel`,
`/anime-life-sim` + alt yolları) yatak için de **aynı kapıdır**:

- Rotaya girince: yatak zorunlu fade-out ile durur; vurgu zamanlayıcısı
  kurulmaz (mevcut davranış). **Yatak "duraklatılıp" sonra sürdürülmez** —
  ses bağlamı değiştiği için dönüşte taze fade-in ile yeniden başlar (§7.2.3).
- Gerekçeler yatak için daha da güçlüdür: watch-party'de video sesi varken
  yağmur yatağı, music-quiz'de ipucu sesini gömer, voice-duel'de mikrofon
  kaydına karışır, life-sim'de kendi ses tasarımını bozar.
- Normal→normal rota geçişinde yatak **sürer** (mevcut vurgu saati de
  sıfırlanmaz, Bölüm 3 C.2); sahne/rotalar arası sıçrama olmaz.
- Önek tuzağı aynen korunur: `/watch` ve `/anime-life-simulator`
  duraklatılmaz; eşleşme tam yol veya `prefix/` biçimindedir.

---

## 7.6 Eşleme: hangi mevsim × faz × hava durumunda hangi ses?

### 7.6.1 Eşleme fonksiyonunun girdileri ve çıktısı (spek)

Önerilen saf fonksiyon (test edilebilir, §7.7):

```ts
type WeatherKind = 'clear' | 'cloudy' | 'fog' | 'rain' | 'snow' | 'storm' | null;
// null = hava verisi yok/bayat → mevsimsel motor (Bölüm 6 fail-closed düşüşü)

interface SoundscapeScene {
  bed: { kind: 'rain' | 'wind' | 'waves' | 'rain+waves' | 'wind+waves' | 'storm';
         intensity: 1 | 2 | 3 } | null;      // null = bu sahnede yatak yok
  accent: AmbientAccent | 'rainfront' | 'waveswell' | 'gull' | null; // gull yalnızca alt-vurgu
  accentSuppressed?: string;                  // örn. 'crickets-in-rain' (panel/test için)
}

resolveSoundscape(input: {
  season, phase, weather: WeatherKind, weatherIntensity?: 1|2|3, // WMO alt kodundan
  coastal: boolean, bedEnabled: boolean,
}): SoundscapeScene
```

**Öncelik sırası** (yukarıdan aşağıya ilk eşleşen kazanır; kapılar §7.5.5
öncesinde zaten uygulanmış kabul edilir):

1. **Hava durumu** (taze veya bayat-etiketli; Bölüm 6 §6.5.5 yaş sınırları):
   yağmur/fırtına/kar grubu mevsimsel varsayılanı bastırır.
2. **Sahil modu** (`coastal`): yağmur yokken dalga sahnesini birincil yapar;
   yağmur varken alçak ikinci katman olur.
3. **Mevsim × faz** varsayılanı (mevcut `accentFor` tablosu).

**Bastırma kuralları** (sesin mantığı):

- Yağmur / fırtına sahnesinde: `birds` ve `crickets` vurguları **bastırılır**
  (yağmurda ötüş olmaz). Yerine yağmur yatağı konuşur; Kademe 1'de
  `rainfront` vurgusu.
- Kar sahnesinde: `birds` bastırılır; `hush` vurgusu sürer, yatak **yok**
  (§7.4.7 — panel "kar sessizliği, sürekli ses yok" der).
- Gece: `birds` asla (`dawn` 05:00–07:59 hariç; mevcut faz sınırı).
- Gündüz: `crickets` asla (mevcut kural).
- Martı (varsa): yalnızca `coastal` + (`dawn|day|dusk`) + yağmur/fırtına/sis
  **yokken**; fırtınada martı alt-vurgusu da bastırılır.

### 7.6.2 Ana eşleme tablosu

`Yatak` sütunu **yalnızca `bedEnabled=true` iken** devrededir; yatak kapalıyken
Kademe 1 vurgusu konuşur. `Sahil` sütunu `coastal` açıkken eklenen değişikliği gösterir;
oradaki yatak satırları da yalnızca `bedEnabled=true` iken devrededir — yatak
kapalıyken sahil, Kademe 1'de `waveswell` vurgusunu (ve varsa martı alt-vurgusunu) ekler.

| Mevsim × faz (hava yokken mevsimsel) | Yatak kapalı (Kademe 1 vurgu) | Yatak açık | Sahil açıkken eklenen |
| --- | --- | --- | --- |
| İlkbahar şafak, açık | `birds` (geliştirilmiş şafak deseni) | yatak **yok** (şafak sahnesi vurgudur) | yatak: sakin dalga (1); vurgu: `birds` + seyrek uzak `gull` (varsa) |
| İlkbahar gündüz, açık | `birds` | yatak **yok** | yatak: sakin dalga (1); vurgu: `birds` |
| İlkbahar gece, açık | `crickets` | yatak **yok*** | yatak: sakin dalga (1); vurgu: `crickets` |
| Yaz şafak, açık | `birds` | yatak **yok** | yatak: sakin dalga (1); vurgu: `birds` + uzak `gull` |
| Yaz gündüz, açık | `birds` | yatak **yok** | yatak: orta dalga (2); vurgu: `birds` |
| Yaz akşamüstü, açık | `birds` (mevcut kural akşamüstü de `birds`) | yatak **yok** | yatak: orta dalga (2) |
| Yaz gece, açık | `crickets` | yatak **yok*** | yatak: sakin/orta dalga; vurgu: `crickets` |
| Sonbahar gündüz, açık | `wind` | yatak: esinti (1) | yatak: esinti + alçak dalga katmanı (1) |
| Sonbahar gece, açık | `crickets` | yatak: esinti (1) | yatak: sakin dalga (1) + esinti katmanı; vurgu: `crickets` |
| Kış gündüz, açık | `hush` | yatak **yok** | yatak: sakin dalga (1) — **yalnızca** sahil + yatak açıkken; panel yine `hush` vurgusunu söyler |
| Kış gece, açık | `wind` | yatak: sert rüzgâr (2) | yatak: sert rüzgâr + orta dalga (2) |

\* Yaz/ilkbahar gecesi gibi "yatak yok" sahnelerinde `bedEnabled=true` olsa
bile yatak kurulmaz; panel bunu açıkça söyler ("Bu sahnede sürekli ses yok;
seyrek cırcır vurguları çalar"). Kullanıcı "yatağı açtım ama hiçbir şey
olmuyor" şüphesine düşmez. (Cırcır yatağı ileride gelirse bu hücreler değişir.)

| Hava durumu (gerçek hava fazı; Bölüm 6 WMO grupları) | Yatak kapalı | Yatak açık | Sahil eklemesi |
| --- | --- | --- | --- |
| Açık/parçalı (0–2) | mevsimsel vurgu (yukarı tablo) | mevsimsel yatak (yukarı) | yukarıdaki gibi |
| Kapalı (3) | mevsimsel vurgu | mevsimsel yatak, yoğunluk ×0,8 | dalga yoğunluğu bir kademe düşer (gürültü hissi baskın olmasın) |
| Sis (45, 48) | mevsimsel vurgu değişmez | yatak aynı; yeni sis sesi tasarlanmaz | sahil baskılanır (sisli deniz duyulmaz); dalga varsa 1 kademe düşer |
| Çisenti (51, 53, 55) | `rainfront` (Kademe 1) veya `wind` | yağmur yatağı (1) | `rain+waves`: dalga alçak katman (−12 dB göreli) |
| Yağmur (61, 63, 65) / sağanak (80–82) | `rainfront` veya `wind` | yağmur yatağı (2) | `rain+waves` (dalga alçak katman) |
| Şiddetli yağmur (65, 82'nin üst ucu) | `rainfront` | yağmur yatağı (3) | `rain+waves` (3), dalga baskılanır |
| Kar (71–77, 85–86) — mevsim kış olmasa da | gündüz `hush` / gece `wind` (Bölüm 6 blend kuralı) | yatak **yok** (kar sessizliği) | sahil varsa dalga (1) — tartışılır, varsayılan: kar bastırır, dalga yok |
| Gök gürültülü (95–99) | `wind` (mevcut tarif; **gökgürültüsü yok**) | fırtına yatağı (yağmur 2 + rüzgâr 2 bileşimi, tek sahne) | `wind+waves` (fırtınalı deniz 3); martı bastırılır |
| Rüzgârlı (adapter `windSpeed` eşiği aşarsa) | `wind` | rüzgâr yatağı (2–3) | `wind+waves` |

Yoğunluk kaynağı notu: WMO alt kodları (51/53/55, 61/63/65, 80/81/82) şiddet
basamağını verir. Rüzgâr hızı, Bölüm 6 Faz 1'in `current` alanlarından
türetilirse adapter'da **m/s'ye normalize edilir** ve eşikler taslak olarak
kullanılır: `<3` hafif (yatak kararı mevsimden), `3–8` orta (2), `≥8` sert (3).
Bu eşikler **taslaktır**; açık hava Beaufort şiddeti, iç mekân dinleme
şiddetine birebir çevrilemez, kulak testiyle kapanır. Kendi meteorolojik
sınıflandırmamız sağlayıcı kodunun üstüne bindirilmez (Bölüm 6 §6.5.3 kuralı).

**Örnek sahneler (istekteki örnekler, çözümlenmiş hâli):**

- *Yağmurlu sonbahar gecesi:* `bed=yağmur(2)` (+`rain+waves` dalga katmanı
  yalnızca sahilde), `crickets` bastırılmış, vurgu yok (yatak konuşur).
  Kademe 1'de: `rainfront` vurgusu.
- *Fırtınalı kış (gece):* `bed=fırtına(3)` (rüzgâr+yağmur bileşimi;
  WMO 95–99 ise gökgürültüsüz), `hush` bastırılmış.
- *Sakin yaz sabahı:* yatak yok, `birds` şafak deseni; sahilde ayrıca
  sakin dalga (1) + varsa uzak martı alt-vurgusu.
- *Deniz kenarı varsayımı:* konumdan değil, kullanıcının `coastal`
  tercihi + `dawn/day` fazı + açık hava → `bed=dalga(1–2)`. Panel metni
  "konumunuz kullanılmaz" (§7.6.3).

**Geçiş disiplini:** Sahne ancak (i) hava yenilemesi (45 dk TTL, Bölüm 6)
ya da (ii) faz/mevsim değişimi (≤60 sn profil tazeleme) anında yeniden
değerlendirilir. Sahne değişimi ≤15 dk arayla iki kez yön değiştirmez
(geçici sapmaları yutmak için; Bölüm 6 §6.5.3'teki 15 dk stabilitesi kuralının
ses karşılığı). Değişim, §7.5.4 crossfade'iyle uygulanır.

### 7.6.3 Sahil ("deniz kenarı") tercihi — UX speki

Sahil bağlamı **hiçbir konum verisinden türetilmez**: ne geolocation, ne
IP/ülke başlığı, ne seçili şehrin kıyıya uzaklığı. Kullanıcı panelden
ayrıyeten açar; açmazsa sahil katmanı **asla** kurulmaz. Bu, Bölüm 5/6'nın
"konum yok, IP tahmin yok" ilkesinin ses karşılığıdır ve KVKK açısından
konum verisi **işlemez** (yalnızca cihazda saklanan bir tercih boolean'ı).

| Öğe | Spek |
| --- | --- |
| Tercih adı | `coastal: boolean`, varsayılan **false** (fail-closed: eksik/bozuk → false). Saklama: `anisync_ambience` şemasının yeni alanı (§7.6.5). |
| Panel etiketi (TR taslak) | "Deniz kenarı" — açıklama: "Açıkken dalga sesi katmanı eklenir. Konumunuz kullanılmaz; bu yalnızca bir ses sahnesidir." |
| Etki kapsamı | Yalnızca sahne seçimine (dalga katmanı/alt-vurgu). Mevsim/palet etiketi **değişmez**; panelde sahil, mevsimden ayrı satırda durur. |
| Hava ile ilişki | Gerçek hava fazı seçili şehirde fırtına/yağmur gösterirse sahil katmanı yağmurun altına iner (§7.6.2); kullanıcı şehrinin deniz kıyısında olup olmadığına **bakılmaz**. |
| Kapatma | Tek dokunuşla kapanır; yatak açıksa mevcut sahne 2,5 sn release ile mevsimsel sahneye crossfade olur. Tercih silme/gizlilik: yalnızca `localStorage`'da; hesap/sunucu senkronu yok. |

### 7.6.4 Panel durum satırı (dürüstlük)

Mevcut panel "X dakikada bir" satırına ek olarak, Kademe 2'de tek satırlık
durum gösterimi önerilir (ayrı bölümdeki panel envanterine eklenir, burası
ses karşılığıdır):

| Durum | Satır örneği (TR taslak) |
| --- | --- |
| Yatak yok, vurgu saatte | mevcut metin ("15 dakikada bir" vb.) — sapma yine söylenmez (Bölüm 3 B.1) |
| Yatak çalıyor | "Şu an: yağmur yatağı (orta) · sahil katmanı açık" |
| Yatak hazır ama sekme gizli / duraklatılan rota | "Yatak bekliyor (bu sekmede duraklatıldı)" — panel bu ekranlardan erişilebildiği için gerekli |
| Yatak tercihi açık, sahne yataksız (örn. kar) | "Sürekli ses yok — kar sessizliği vurguları çalar" |
| Yatak tercihi kapalı | satır gizlenir; yalnızca düğme görünür |

### 7.6.5 Tercih deposu ve panel düğmeleri (spek)

Mevcut sözleşmelerden bilinçli sapma: ambiyans deposuna **iki alan** eklenir.
"İkinci ses anahtarı yok" kuralı (ana plan §2) genel ses (`useSoundStore`)
için sürer; eklenenler *ses aç/kapa* değil, ambiyans *sahne* seçimidir.
Gerekçe §7.0 kutusundadır ve ürün kararıyla onaylanmalıdır.

```ts
// useAmbienceStore genişlemesi (taslak şema — mevcut kayıtlarla uyumlu)
interface AmbiencePreference {
  mode: AmbienceMode;
  hemisphere: Hemisphere;
  bedEnabled: boolean;   // yeni: sürekli yatak opt-in, varsayılan false
  coastal: boolean;      // yeni: deniz kenarı sahnesi, varsayılan false
}
```

| Kural | Açıklama |
| --- | --- |
| Geriye uyum | Eski JSON'da alanlar yoksa `false`; bozuk tipte (sayı/dizgi) `false`. Yalnızca birebir `true` kabul edilir (`useSoundStore` deseninin aynısı). |
| Fail-closed | Bozuk JSON → `calm/north + bed:false + coastal:false` (mevcut bozulma hâline aynen eklenir). Bilinmeyen değer asla `true`'ya yükselmez. |
| Panel düğmeleri | İki ayrı `aria-pressed` düğmesi (en az 44×44 px): "Sürekli doğa sesi" ve "Deniz kenarı". Her birinin altında tek satırlık açıklama. Düğmeler `mode==='off'` iken de görünür (tercih saklanabilir) ama not satırı "Kapalıyken ses çalmaz" der (Bölüm 4 D4-2 dersleri: kapalı modda yanıltıcı zamanlama metni gösterilmez). |
| Duraklatılan rota | Düğmeler panelden değiştirilebilir (mevcut politika), ancak durum satırı "bu ekranda duraklatıldı" der. |
| `locales` | Yeni anahtarlar 4 dilde eklenmeden kullanılamaz (Bölüm 6 T4 kuralı). Önerilen anahtarlar: `ambience_bed_toggle`, `ambience_bed_note`, `ambience_coastal_toggle`, `ambience_coastal_note`, `ambience_scene_rain`, `ambience_scene_wind`, `ambience_scene_waves`, `ambience_scene_storm`, `ambience_scene_none`, `ambience_bed_waiting` (±10). Tam sayı uygulama fazında Bölüm 4 envanterine işlenir. |

---

## 7.7 Uygulama faz planı, dosya haritası ve test edilebilirlik

### 7.7.1 Uygulama fazları

| Faz | İçerik | Ön şart | Çıktı |
| --- | --- | --- | --- |
| **Faz 0 — zemin düzeltmeleri** | D3-3 fade düzeltmesi (gecikmeli koparma) + ambiyans bus'una compressor (§7.5.2) + `random` enjeksiyonu ve context fabrikası bağımlılığı (Bölüm 3 E.3, F3.6) | ürün onayı | mevcut 4 vurgunun davranışı değişmeden test edilebilir hâle gelmesi |
| **Faz 1 — Kademe 1 vurgular** | `rainfront` ve `waveswell` tek-seferlik kurucuları; `birds` desen ailesi + pan; `crickets` yumuşatma (3900–4400 Hz + pan'lı bireyler); seçim §7.6.2'deki yatak-kapalı sütununa göre | Faz 0 | yataksız, felsefeyi genişleten yeni sesler; kulak testi |
| **Faz 2 — yatak altyapısı** | dikişsiz gürültü (§7.3), `pink` üretimi, tampon önbelleği; `beds.ts` (yağmur, rüzgâr, dalga kurucuları); mikser (ducking, bus, canlı seviye izleme); panel düğmeleri + `coastal/bedEnabled` | Faz 1 + ayrı ürün kararı (§7.0 kutusu) | opt-in yatak, sahil modu |
| **Faz 3 — martı prototipi** | §7.4.6 tarifi, uzak/alçak sürüm; kör dinleme kapısı | Faz 2 ship kalitesi | geçerse alt-vurgu; geçmezse kapanır |
| **Faz 4 — gerçek hava bağlama** | `resolveSoundscape`'in `WeatherKind` girdisi Bölüm 6 Faz 1 adapter'ından beslenir; WMO alt-kod → yoğunluk | Bölüm 6 Faz 1 kararı | hava-duyarlı sahne seçimi (yatak yine opt-in) |

Önerilen dosya düzenlenişi (mevcut yapıyı bozmadan):

| Dosya | Rol |
| --- | --- |
| `src/lib/ambience/noise.ts` *(yeni)* | `createNoiseBuffer` (white/pink/brown + dikiş pişirme) ve tampon önbelleği; mevcut kahverengi üretimi buraya taşınır, davranışı aynı kalır. |
| `src/lib/ambience/audio.ts` | Mevcut vurgu kurucuları + Faz 1 yeni vurgular; `playAmbientAccent` imzası korunur. |
| `src/lib/ambience/beds.ts` *(yeni)* | Yatak kurucuları (`startBed/stopBed/setBedIntensity`), `BedVoice` yaşam döngüsü. |
| `src/lib/ambience/scenes.ts` *(yeni, saf)* | `resolveSoundscape` — mevsim×faz×hava×sahil×yatak-izni → sahne; birim testi tablolu. |
| `src/lib/ambience/mixer.ts` *(yeni veya `audio.ts` içi)* | ambiyans bus + compressor + ducking durumu. |
| `src/lib/ambience/schedule.ts` | **Değişmez.** Yatak saat gerektirmez; vurgu saati Kademe 2'de de aynen sürer. |
| `src/lib/ambience/season.ts` | `accentFor` aynen; sahne çözümleme `scenes.ts`'te onun üstüne biner (motor bütünlüğü, Bölüm 6 M2 blend). |
| `src/hooks/useSeasonalAmbience.ts` | `bedActive` kapısı + sahne değişiminde crossfade orkestrasyonu; mevcut saat etkisi yanında ikinci, küçük etki. |
| `src/store/useAmbienceStore.ts` | `bedEnabled`, `coastal` alanları + fail-closed çözümleme (§7.6.5). |
| `src/components/AmbienceControl.tsx` | İki düğme + durum satırı (§7.6.3–4). |

### 7.7.2 Sahte `AudioContext` ile düğüm grafiği doğrulama (test tasarımı)

Mevcut boşluk (D3-7) kapatılmadan hiçbir yeni kurucunun ship'i önerilmez.
Önerilen sahte-context deseni (Bölüm 3 F3.6'nın genişletilmiş hâli):

```ts
// test sahte'si her düğümü kaydeder: tip, bağlantılar, AudioParam çağrı listesi
class FakeParam { setValueAtTime / linearRampToValueAtTime /
                  exponentialRampToValueAtTime / setTargetAtTime çağrılarını kaydeder }
class FakeNode  { connect(sayımı+hedefleri) / disconnect() kaydeder }
class FakeAudioContext {
  createBuffer / getChannelData (gerçek Float32Array ile), createBufferSource,
  createOscillator, createGain, createBiquadFilter, createStereoPanner,
  createDynamicsCompressor, currentTime (ilerletilebilir), state, sampleRate
}
```

Enjeksiyon: kurucular `audio` ve `random`'i parametre olarak alır
(mevcut `schedule.ts`'nin `random` deseni); `getSoundContext` fabrika
bağımlılığı olarak verilir. Böylece testler tarayıcı sesi gerektirmez.

### 7.7.3 Grafik sözleşme testleri (efekt başına)

| Efekt | Doğrulanacaklar |
| --- | --- |
| E1 yağmur yatağı | 2 loop kaynağı (`loop===true`), LP/HP frekansları yoğunluk tablosu sınırlarında, damla aralığı tohumlu `random` ile üstel dağılım sınırlarında, her damla `stop()` + pan ∈ [−0,65, +0,65] |
| E2 rüzgâr yatağı | BP Q ∈ [0,6, 1,0], LFO frekansı 0,07–0,13 Hz, gümbürtü LP = 320 Hz |
| E3 dalga | periyot çekilişleri [6,12] × jitter bandında; köpük eğrisi crest'ten sonra başlar (zaman damgaları); çakılma olasılığı tohumlu çekilişle dalga başına ≤1 |
| E4 cırcır | taşıyıcı 3900–4500 Hz **hiç aşılmaz**; darbe attack ≥3 ms (tık yok); birey frekansları ≥200 Hz ayrı |
| E5 kuş | cıvıltı frekansları 1600–3600 Hz bandında; aynı pan'da ardışık yüksek çağrı yok; toplam süre ≤ 6 sn |
| E6 martı (prototip) | LP 900 Hz zorunlu; iç tepe ≤0,5; çift hece aralığı 0,5–0,7 sn |
| Ortak | seviye 0 → context yaratılmaz; `suspended` → düğüm kurulmaz; hiçbir `exponentialRampToValueAtTime(0)`; bus compressor parametreleri §7.5.2; `stop` sonrası küme boş ve geç `disconnect`'te istisna yok |

### 7.7.4 Dikişsizlik ve mikser testleri

- **Tampon:** sarma farkı eşiği (§7.3.2) her gürültü tipinde; crossfade
  bölgesi RMS'i ±1,5 dB içinde; `|data| ≤ 1,0` (kırpma yok); uzunluk
  `round(seconds × sampleRate)` (44,1 ve 48 kHz iki örnekle).
- **Yaşam döngüsü:** `startBed` iki kez → ikinci çağrı no-op (veya sahne
  değişimi ise crossfade yolu); `stopBed` → zamanlanmış `stop` + fade sonrası
  koparma (D3-3 regresyonu); gizli-sekme / duraklatılan rota simülasyonunda
  yatak durur ve panel durumu "bekliyor" olur.
- **Ducking:** vurgu başlangıcında `duckGain` hedefi 0,35–0,5'e iner,
  süre sonunda 1,0'a τ=0,5 ile döner; çakışan ikinci vurgu kurulamaz.
- **Canlı seviye:** `useSoundStore` volume değişimi yatak master'ını
  orantılı günceller; `enabled→false` zorunlu fade-out başlatır.
- **Sahne tablosu:** `resolveSoundscape` için §7.6.2'nin her satırı bir
  `it` — özellikle bastırma kuralları (yağmurda cırcır yok, karda yatak yok,
  sahil kapalıyken dalga yok, `coastal` tek başına konum türetmez).
- **Depo:** eski JSON (alanlarsız) → `bed:false, coastal:false`; bozuk tip → false;
  mevcut 7 test (§6.1.1) yeni alanlarla birlikte genişletilerek sürer.

### 7.7.5 Kulak (manuel) testi — otomatik testin göremediği

Sahte-context grafiği doğrular, **hissi doğrulamaz**. Her fazın ship kapısına
eklenir (mevcut §12 manuel listesine ek maddeler olarak önerilir):

1. Yağmur yatağı 2 dk: "TV statik" mi "yağmur" mu? Damla desen tekrarı duyuluyor mu?
2. Dalga yatağı 2 dk: periyot mekanik mi? Köpük gecikmesi doğal mı?
3. Cırcır vurgusu kulaklıkla: tiz rahatsızlık var mı? (R3-4 kapanışı)
4. Kuş vurgusu: "düdük/alarm" mı "küçük kuş" mu?
5. Martı prototipi (Faz 3): dinleyici çoğunluğu "martı" mı diyor, "oyuncak" mı? (§7.4.6 kapısı)
6. Ducking: vurgu altında yatak çekilmesi doğal mı, pompalama (pumping) var mı?
7. Sekme gizleme/dönüş, duraklatılan rota girişi/çıkışı: tık sesi yok, ani başlangıç yok.
8. 2 saat açık sekme: sızıntı (düğüm birikimi) yok, ses düzeyi sürüklenmiyor.

---

## 7.8 Riskler

| # | Risk | Etki | Azaltma (bu spekte) |
| --- | --- | --- | --- |
| R7-1 | Sürekli yatak pil/dikkat tüketimi; kullanıcı "ses açıkken yağmur başladı" sürprizi yaşar | Yüksek | Ayrı opt-in (§7.0 kutusu), düşük `BED_CEILING`, tek yatak, gizli sekmede tam duruş, panel durum satırı |
| R7-2 | Dikiş tıkı / döngü tekrarının fark edilmesi | Orta | Pişirilmiş equal-power crossfade + ölçülebilir eşik (§7.3.2, §7.7.4) |
| R7-3 | Dalga periyodu mekanikliği ("çamaşır makinesi") | Orta | Periyot/genlik jitter'ı, köpük gecikmesi, olasılıklı çakılma (§7.4.3) |
| R7-4 | Martı sentezinin iticiliği | Yüksek (efekt bazında) | İlk sürüm dışı; uzak/alçak prototip + kulak kapısı (§7.4.6) |
| R7-5 | Cırcır 4–5 kHz: işitme cihazı / yaşlı kullanıcıda duyulamaz ya da tiz rahatsızlık; yatakta tinnitus-benzeri tekdüzelik | Orta | Frekans tavanı 4,5 kHz, pan'lı çoklu birey, cırcır yatağı en sona/isteğe bırakma (§7.4.4) |
| R7-6 | Kuş sine'lerinin düdük/alarm gibi duyulması | Orta | Desen ailesi, harmonik, pan; iç tepe yalnızca ilk çağrıda (§7.4.5) |
| R7-7 | Limiter'siz tepe aşımı (iç kazançlar üst üste binerse) | Düşük–orta | Bus compressor + iç kazanç toplamı ≤1,0 kuralı (§7.5.2) |
| R7-8 | Fade arkası senkron koparma tıkı yatakta da sürerse | Orta | D3-3 düzeltmesi Faz 0 şartı (§7.7.1–7.7.2); yatak durdurma gecikmeli koparma (§7.5.4) |
| R7-9 | Çok sekmede iki yatak üst üste duyulur (mevcut çok-sekme riskinin büyümüş hâli) | Düşük | Görünürlük kapısı yalnız görünür sekmeyi çalar; çok-sekme senkronu kapsam dışı (Bölüm 3 C.4 aynen) |
| R7-10 | Sahil tercihi "konumumu buldu" sanılır | Orta (güven) | Panel açıklaması "konum kullanılmaz" (§7.6.3); konumdan türetme kodda imkânsız mimari (sahne girdisi yalnızca boolean tercih) |
| R7-11 | Gerçek hava (Faz 4) yanlış/bayat veriyle yanlış sahne seçer | Orta | Bölüm 6 yaş sınırları (45 dk taze / 3 sa bayat-etiketli / sonrası düşüş) aynen; sahne değişimi 15 dk stabilitesi (§7.6.2) |
| R7-12 | Tampon önbelleği mobilde bellek baskısı | Düşük | Tembel üretim, en çok 3 tampon (~14 MB üst sınır), tür paylaşımı (§7.3.1) |

Gizlilik/lisans riski yoktur: ağ çağrısı, analitik olayı, ses dosyası yoktur.
Gerçek hava fazı (Faz 4) gelirse ağ yalnızca Bölüm 6'nın kontrollü
sağlayıcı çağrısıdır; ses katmanı hava verisini **okur**, üretmez/göndermez.

---

## 7.9 Kabul kriterleri

### Mevcut sözleşmelerin regresyon kilitleri

- **F7.1** Mevcut 31 ambiyans testi (14+10+7) aynen geçer; `schedule.ts`
  ve `accentFor` davranışı değişmez (Bölüm 3 F3.1–F3.3).
- **F7.2** `hush` ve mevcut `wind`/`birds`/`crickets` kurucularının duyulan
  davranışı Faz 0'da bozulmaz (compressor/fade düzeltmesi kulakla doğrulanır).

### Kademe 1 kabulü

- **F7.3** `rainfront`/`waveswell` vurguları ≤6 sn tavanında, tek seferlik,
  vurgu saatiyle uyumlu (ilk vurgu anında değil); `birds` şafak deseni ve
  geliştirilmiş `crickets` §7.7.3 grafik sınırlarında.
- **F7.4** **Faz 0 kapısı:** D3-3 fade düzeltmesi ve sahte-context test
  altyapısı (§7.7.2) yerinde olmadan Kademe 1 ship edilmez.

### Kademe 2 kabulü

- **F7.5** Yatak, §7.0 kutusundaki üç kapıdan biri eksikken tek düğüm kurmaz;
  ilk yüklemede otomatik başlamaz; genel ses anahtarı yatağı tek başına açmaz.
- **F7.6** Dikişsiz tamponlar §7.3.2 ölçüsünü her iki örnek hızında (44,1/48 kHz) sağlar.
- **F7.7** Aynı anda ≤1 yatak sahnesi + ≤1 vurgu; ducking zamanlaması
  §7.5.3'te; compressor parametreleri §7.5.2'de.
- **F7.8** Sekme gizlenme / duraklatılan rota / ses kapatma: yatak 0,4–0,8 sn
  fade-out ile durur, sessiz arka plan kalmaz; dönüşte ani başlangıç yok.
- **F7.9** Sahil tercihi konumdan türetilemez: `coastal` girdisi yalnızca
  boolean tercihtir; panel metni "konum kullanılmaz" der; sahil kapalıyken
  hiçbir dalga/martı katmanı kurulmaz (testli).
- **F7.10** Depo geriye uyumlu: alanları olmayan eski kayıt →
  `bedEnabled:false, coastal:false`; bozuk değer asla `true` olmaz.
- **F7.11** §7.6.2 tablosunun her satırı `resolveSoundscape` birim testiyle
  kilitlidir; bastırma kuralları (yağmurda cırcır/kuş, karda yatak) testlidir.
- **F7.12** Kulak testleri (§7.7.5 1–4, 6–8) kayıt altına alınır; başarısız
  efekt (özellikle martı, Faz 3) ship dışı bırakılır, spek "başarısızlık"
  sonucunu öngörür.

### Bu belge kapsamındaki doküman bakımı

- **F7.13** Kademe 2 uygulanırsa ana plan §5'teki "döngüsel yatak yok /
  kısa, döngüsüz, düşük ses" cümlesi, bu belgedeki istisna kararıyla birlikte
  revize edilir; belge ↔ kod farkı açık bırakılmaz (Bölüm 3 F3.8 deseni).
- **F7.14** Panel metinleri 4 dilde (`locales` kapısı) ve Bölüm 4'ün
  "kapalı modda yanıltıcı metin yok" ilkesiyle birlikte doğrulanır.

---

## 7.10 Açık kararlar (uygulama öncesi kullanıcıdan)

1. **Kademe 2 ilkesi:** §7.0 kutusundaki "yatak ayrı opt-in ister" kararı
   onaylanıyor mu? (Onaylanmazsa yatak hiç gelmez; Kademe 1 tek başına da
   değerlidir.)
2. **Sıra:** Faz 0 (fade/limiter/test altyapısı) → Kademe 1 → Kademe 2 sırası
   kabul mü? (Öneri: evet; Bölüm 6 N1'deki "önce ses testleri" önerisiyle aynı yön.)
3. **Martı:** Prototip kapılı Faz 3 mü, yoksa tamamen kapsam dışı mı?
4. **Gerçek hava bağı:** Bölüm 6 Faz 1 onaylanırsa `WeatherKind` eşlemesi
   §7.6.2'deki gibi mi, yoksa ses yalnızca mevsimsel sahnede mi kalsın?
5. **Cırcır yatağı:** Yaz gecesi sessizliği mi, çok alçak uzak cırcır
   katmanı mı? (Varsayılan öneri: sessizlik + vurgu.)

---

## Kaynak haritası

| Konu | Birincil kaynak |
| --- | --- |
| Mevcut sentez, tavanlar, saat, kapılar | `src/lib/ambience/audio.ts`, `schedule.ts`, `season.ts`; Bölüm 3 |
| Genel ses tercihi (tek anahtar, fail-closed) | `src/store/useSoundStore.ts`; `src/lib/gentleAudio.ts` |
| Orkestrasyon (ses kilidi, görünürlük, tek saat) | `src/hooks/useSeasonalAmbience.ts` |
| Ambiyans deposu (genişleme noktası) | `src/store/useAmbienceStore.ts` |
| Gerçek hava fazı (WMO grupları, yaş sınırları, blend) | Bölüm 6 §6.5.3, §6.5.5 |
| Duraklatılan rotalar, dürüstlük ilkeleri | Bölüm 5; `season.ts:142–152` |
| Ana plan ürün kuralları ("döngüsüz, kısa, düşük ses") | `docs/seasonal-ambience.md` §2, §5 |

*Bu belge spektir; kod değişikliği yapılmadı. Uygulama, §7.10'daki kararlar
verildikten sonra §7.7.1'deki faz sırasıyla yapılacaktır.*
