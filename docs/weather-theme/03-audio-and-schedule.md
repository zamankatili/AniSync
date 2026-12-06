# Bölüm 3 — Sentetik ses ve vurgu saati (15 / 27 / 45)

> **Durum:** Uygulanmış davranışın implementation-ready spesifikasyonu. Ana plan:
> `docs/seasonal-ambience.md` §4–§5 (özellik commit `59fcbcc`). Bu belge kod
> değiştirmez; ana plandaki iddiaları güncel kodla karşılaştırır ve farkları
> **D3-x** olarak işaretler.
>
> **Kapsam dışı:** mevsim/faz/palet hesabı (Bölüm 1), parçacık çizimi (Bölüm 2),
> tercih deposu ve panelin ayrıntılı UX/i18n sözleşmesi (Bölüm 4:
> `04-store-and-control-ui.md`). Burada yalnızca bunlarla kesişen ses/zamanlama
> kapıları tanımlanır.

Bu bölüm beş katmandan oluşur:

1. `src/lib/ambience/season.ts` — hangi vurgunun seçileceği (salt hesap).
2. `src/lib/ambience/schedule.ts` — vurgunun **ne zaman** çalacağı (salt hesap).
3. `src/lib/ambience/audio.ts` — vurgunun **nasıl** sentezleneceği (Web Audio).
4. `src/hooks/useSeasonalAmbience.ts` — katmanlar arası orkestrasyon, ses kilidi
   ve tek zamanlayıcı.
5. `src/store/useSoundStore.ts` — tüm uygulamanın tek genel ses tercihi
   (ambiyansa özgü ikinci ses anahtarı yoktur).

---

## (a) Mevcut durum

### A.1 Dosya haritası ve sorumluluklar

| Dosya | Satır aralığı | Sorumluluk |
| --- | --- | --- |
| `src/lib/ambience/season.ts` | 96–101 (`accentFor`), 110–128 (`getAmbienceProfile`) | Mevsim + fazdan tek bir `AmbientAccent` seçer. Ağ/saat yorumu yoktur; girdi `Date`, çıktı saf profildir. |
| `src/lib/ambience/schedule.ts` | tamamı (1–102) | 15/27/45 taban aralıkları, ±%20 sapma, saat kurma/ilerletme, kaçırılan vurguyu atlama. |
| `src/lib/ambience/audio.ts` | tamamı (1–282) | Dört tek-seferlik sentetik vurgu (`birds`, `crickets`, `wind`, `hush`), `ACCENT_CEILING`, aktif seslerin kaydı ve `stopAmbientAudio`. |
| `src/hooks/useSeasonalAmbience.ts` | 44–63 (kullanıcı aktivasyonu), 78–163 (orkestrasyon) | Profil tazeleme, görünürlük/rota kapıları, ses kilidi (`audioActive`), tek vurgu zamanlayıcısı, `gust` darbesi. |
| `src/store/useSoundStore.ts` | tamamı (1–97) | `enabled` + `volume` tercihi; `currentSfxLevel()` buradan okunur. |
| `src/lib/gentleAudio.ts` | 16–27 (`getSoundContext`), 43–44, 95–98 | Paylaşılan tekil `AudioContext` ve UI çanının tavanı (`MASTER_CEILING = 0.085`, `playUiTap`). |
| `src/lib/ambience/schedule.test.ts` | tamamı | 10 test: sabitler, sapma sınırları, deterministik örnek, uzun uykuda toplu patlama yasağı, profil değişiminde sıfırlama, negatif gecikme yasağı. |
| `src/lib/ambience/season.test.ts` | 81–87 | Vurgu eşlemesinin 5 durumu. |
| `src/components/AmbienceControl.tsx` | 326–337 | Ses açma/kapama anında `stopAmbientAudio()` / `getSoundContext()` + `playUiTap()` çağrıları (ayrıntı: Bölüm 4). |

`audio.ts` için dedicated test dosyası **yoktur** (bkz. D3-7).

### A.2 Vurgu seçimi (mevsim/faz → ses)

`accentFor` (`season.ts:96–101`) yalnızca mevsimi ve fazın gece olup olmadığını
kullanır:

| Koşul | Vurgu (`AmbientAccent`) | Panel etiketi (TR) |
| --- | --- | --- |
| Gece + kış | `wind` | Rüzgâr |
| Gece + ilkbahar/yaz/sonbahar | `crickets` | Cırcır böceği |
| Gece değil + kış | `hush` | Kar sessizliği |
| Gece değil + sonbahar | `wind` | Rüzgâr |
| Gece değil + ilkbahar/yaz | `birds` | Kuş cıvıltısı |

Gece dışı = şafak (05:00–07:59), gündüz (08:00–16:59), akşamüstü
(17:00–19:59); gece = 20:00–04:59 (`season.ts:81–87`). Yani yaz akşamüstünde
hâlâ "kuş", kış şafağında "kar sessizliği" seçilir.

### A.3 Zamanlayıcının kurulumu (hook)

`useSeasonalAmbience.ts:123–153`:

- Etki (effect), yalnızca **tüketici varsa** zamanlayıcı kurar:
  `if (!particlesActive && !audioActive) return;` (satır 126). En yaygın durum
  olan `calm` + ses kapalıda vurgu zamanlayıcısı hiç kurulmaz.
- Saat effect içinde yereldir (`let clock = createAccentClock(accent, Date.now())`,
  satır 128) ve bileşen durumuna (state) **kaldırılmaz**; yeniden çizimlerde
  (re-render) korunur, effect bağımlılıkları değişince efektin temizlenmesiyle
  birlikte sıfırdan kurulur.
- `schedule()` iç içe bir geri çağrı zinciridir: `setTimeout` ateşlenince
  (i) ses için son kontrol yapılır, (ii) `gust` artırılır, (iii) saat
  `advanceAccentClock` ile ilerletilir, (iv) yeniden planlanır
  (satır 131–145).
- Bekleme süresi `Math.max(5_000, msUntilAccent(clock, Date.now()))` ile
  **en az 5 saniye** tabanına sahiptir (satır 144). Saf katmandaki
  `msUntilAccent` 0 döndürebilir; 5 sn'lik taban yalnızca hook katmanındadır.
- Temizleme (cleanup): `clearTimeout(timer)` + `stopAmbientAudio()`
  (satır 149–152). Yani effect bağımlılıkları değiştiğinde çalan vurgu da
  susturulur.

Effect bağımlılıkları `[accent, particlesActive, audioActive]`
(satır 153). Bu üçlüden **biri bile** değişirse saat atılır ve yeni vurgu için
tam aralık baştan başlar. Profil tazeleme ayrıca dakikada bir yapılır
(satır 96–110) ve sekme görünür olunca anında tetiklenir.

### A.4 Ses kilidi (`audioActive`) ve kullanıcı aktivasyonu

```ts
// useSeasonalAmbience.ts:118-119
const particlesActive = mode === 'full' && !reducedMotion && !paused && visible;
const audioActive = mode !== 'off' && !paused && visible && soundEnabled && audioUnlocked;
```

| Kapı | Parçacığı etkiler mi? | Sesi etkiler mi? |
| --- | --- | --- |
| `mode === 'off'` | Evet (kapar) | Evet (kapar) |
| `mode === 'calm'` | Evet (parçacık yok) | Hayır (ses yine çalabilir) |
| `mode === 'full'` | Parçacık **izinli** (diğer kapılar da uygunsa) | Hayır (ses yine çalabilir) |
| `prefers-reduced-motion` | Evet (kapar) | **Hayır** (ses harekete bağlı değildir) |
| Duraklatılan rota (`paused`) | Evet (kapar) | Evet (kapar) |
| Sekme gizli (`!visible`) | Evet (kapar) | Evet (kapar) |
| Genel ses kapalı | Hayır | Evet (kapar) |
| Kullanıcı aktivasyonu yok | Hayır | Evet (kapar) |

Vurgu zamanlayıcısının var olma koşulu `particlesActive || audioActive`
olduğundan dört pratik durum ortaya çıkar:

| Durum | Zamanlayıcı | Ateşlenince olan |
| --- | --- | --- |
| `calm` + ses kapalı/kilitli | Yok | — (sıfır vurgu zamanı; 60 sn'lik profil aralığı hariç, bkz. D3-5) |
| `calm` + ses açık + kilit açık | Var | Ses + `gust` artışı (tuval olmadığından `gust` görünmez) |
| `full` + ses kapalı/kilitli | Var | Yalnızca `gust` artışı (parçacık darbesi) |
| `full` + ses açık + kilit açık | Var | Ses + `gust` artışı |

**Kilit mekanizması** (`useSeasonalAmbience.ts:35–63`):

- Modül düzeyinde `let activationSeen = false` (satır 49). Oturum (SPA yaşamı)
  boyunca bir kez `true` olunca geri alınmaz.
- `subscribeUserActivation`, `window` üzerinde `pointerdown` (passive) ve
  `keydown` dinler; ilk olayda `activationSeen = true` yapar ve
  `useSyncExternalStore` abonelerini bilgilendirir.
- `readUserActivation` önce bu bayrağa, sonra
  `navigator.userActivation?.hasBeenActive` özelliğine bakar (Firefox/Safari
  gibi özelliği olmayan tarayıcılarda yalnızca ilk pointer/key olayı sayılır).
- Sunucu anlık görüntüsü (`getServerSnapshot`) `false` döner.

### A.5 Sentez (audio.ts)

Hiçbir ses dosyası yoktur; tüm örnekler çalma anında Web Audio düğümleriyle
üretilir (`audio.ts:117–248`). Dört kurucu (builder), `ACCENT_BUILDERS`
kayıt defteri üzerinden `AmbientAccent` tipiyle bire bir eşlenir
(satır 240–248); yeni vurgu eklemek tip düzeyinde yeni kayıt gerektirir.

Ortak akış (`playAmbientAccent`, satır 254–282):

1. `currentSfxLevel()` 0 ise hiçbir şey yapılmaz — `AudioContext` bile
   oluşturulmaz (satır 255–256).
2. `getSoundContext()` paylaşılan tekil context'i döndürür/oluşturur
   (`gentleAudio.ts:18–27`; `webkitAudioContext` yedeği vardır, `suspended`
   ise `resume()` ateşlenir ama beklenmez).
3. Context yoksa veya `state !== 'running'` ise sessizce çıkılır
   (satır 259) — düğüm kurulmaz.
4. Master gain `ACCENT_CEILING * level` olarak ayarlanır (satır 263),
   kurucu düğümleri bu master'a bağlar.
5. Ses, `activeVoices` kümesine eklenir (satır 272); süre hesabı
   `min(6 sn, max(0.5 sn, built.duration))` + 250 ms sonra zaman aşımı
   (timeout) ile düğüm bağlantıları koparılır (satır 274–281).
   `MAX_ACCENT_SECONDS = 6` (satır 26) bir güvenlik ağıdır.

Her kurucu kendi iç kazanç zarflarına sahiptir; master tavan bunlara
**çarpılır**, sıkıştırma/limitasyon (compressor/limiter) yoktur.

### A.6 Ana planla farklar (discrepancy kaydı)

#### D3-1 — Sekme dönüşünde davranış: ana plan ↔ hook (en önemli fark)

Ana plan §4 "sekme uykuya dalıp saatler sonra döndüğünde … saat ileri
sıçratılır ve **tek vurgu çalar**", §12.8 "geri dönünce tek vurgu" der.
Saf fonksiyon `advanceAccentClock` bunu gerçekten yapar (bkz. B.2). Ancak
**hook katmanında saat, sekme gizlenince atılır**: `visible` false olunca
`particlesActive` ve `audioActive` ikisi de false olur, effect temizlenir ve
saat yok olur (`useSeasonalAmbience.ts:126,149–152`). Sekme geri dönünce
effect yeniden kurulur ve `createAccentClock` ile **yeni tam aralık** başlar;
kaçırılan vurgunun "tek seferlik telafisi" çalınmaz.

Gözlemlenen gerçek davranış: sekmeden dönüş → ilk vurgu, dönüşten
12–54 dakika sonra. `advanceAccentClock`'un uyku-telafisi yalnızca zamanlayıcının
hayatta kaldığı durumlarda (ör. sekme görünürken işletim sistemi uykusu,
tarayıcı zamanlayıcı kısıtlaması) devreye girer.

#### D3-2 — "Profil değişince saat sıfırlanır" ifadesinin kesinleşmesi

Ana plan §4 genel konuşur. Kodda iki ayrı mekanizma vardır:

- **Hook tarafı (gözlemlenebilir):** effect bağımlılıklarından biri
  (`accent`, `particlesActive`, `audioActive`) değişirse saat sıfırlanır.
  Mevsim değişip vurgulama **aynı kalırsa** (ör. ilkbahar gündüz `birds` →
  yaz gündüz `birds`) profile rağmen saat sıfırlanmaz; aralık kaldığı yerden
  sürer.
- **Saf taraf (savunmacı):** `advanceAccentClock` içindeki
  `previous.accent !== accent` dalı (satır 78–80) mevcut hook akışında
  **ulaşılamazdır**; çünkü hook saati hep aynı effect içindeki `accent`
  kapanışıyla (closure) ilerletir ve vurgu değiştiğinde effect zaten yeniden
  kurulup yeni saat oluşturur. Dal, birim testiyle sabitlenmiş bir
  sözleşmedir; canlı yol değildir.

#### D3-3 — 120 ms fade'in fiilen duyulmayışı (şüpheli)

Ana plan §5 "120 ms'lik fade ile susturulur" der. `stopAmbientAudio`
(`audio.ts:74–99`) master kazancını `now + 0.12`'de 0.0001'e ramplar ve
osilatör/kaynakları `now + 0.15`'te durdurur; **ancak aynı döngüde hemen
ardından `disconnectVoice(voice)` senkron çağrılır** (satır 96). Bağlantıların
anında koparılması, planlanmış rampanın duyulmasını büyük olasılıkla engeller
ve susturma pratikte ani kesilme olur. Kesin hüküm tarayıcı ölçümü
gerektirir; kabul kriteri F3.5 bunu doğrulanacak/ düzeltilecek madde olarak
sabitler.

#### D3-4 — Ana plan §5 süre aralığı ve `duration` alanları

Ana plan "≈0.5–3.6 sn" der. Kurucu `duration` alanları temizlik zaman aşımının
üst sınırıdır; duyulan bitişten biraz uzundur (bkz. B.4 tablosu). Aralık
iddiası yaklaşık olarak doğru kalır; hassas bitişler tabloda verilmiştir.

#### D3-5 — "Sıfır zamanlayıcı" iddiasının kapsamı

Ana plan §4 "`calm` + ses kapalı = sıfır zamanlayıcı, sıfır CPU" der. Doğru
kapsam **vurgu zamanlayıcısı**dır. Hook'un 60 sn'lik profil aralığı
(`useSeasonalAmbience.ts:98`) ve panelin kendi 60 sn'lik aralığı (Bölüm 4)
`off` modunda bile çalışır (görünür olmayan sekmede tarayıcı kısıtlar).
İddia "vurgu zamanlayıcısı yok" olarak okunmalıdır.

#### D3-6 — Tavan karşılaştırmasının nüansı

Ana plan §5 "Tavan `0.05 × kullanıcı ses seviyesi`; UI çanının (0.085) belirgin
altında" der. `0.085`, `gentleAudio.ts` içindeki `MASTER_CEILING` sabitidir;
gerçek UI dokunuşu (`playUiTap`) bunu `strength 0.55` ile çarpar:
etkin master kazancı `0.085 × level × 0.55 ≈ 0.0468 × level`. Öte yandan kuş
kurucusunun iç kazancı 0.9'a kadar çıkar; kuşun tepe kazancı
`0.05 × 0.9 = 0.045 × level` olup dokunuşunkine yakındır. "Belirgin altında"
ifadesi sabitler arası karşılaştırma için doğru, duyulan tepe sesler arası
karşılaştırma için abartılıdır. B.3 tablosu iki düzeyi ayrı gösterir.

#### D3-7 — Ses için test boşluğu

`schedule.ts` ve `season.ts` birim testleriyle kilitlidir; `audio.ts`'nin
hiçbir testi yoktur. Kapılar (seviye 0, context `running` değil, vb.) ve
kurucu parametreleri yalnızca kod denetimiyle doğrulanabilir. Bu bir
uyumsuzluk değil, kabul/test borcudur (F3.6).

#### D3-8 — Yoğunluk aralığı yorumu (ufak)

`season.ts:32` arayüz yorumu yoğunluğu "0.4–1.1" olarak yazar; gerçek
`densityFor` çıktısı 0.45–1.1 aralığındadır ve ana plan §3 "0.45–1.1" der.
Test alt sınırı 0.4 olarak kilitler (`season.test.ts:98`). Ses/zamanlamayı
doğrudan etkilemez; Bölüm 1/2 belgesinde de işaretlenmelidir.

---

## (b) Sözleşmeler

### B.1 Sabitler — 15 / 27 / 45 ve sapma ±%20

Kaynak: `schedule.ts:14–32`.

| Vurgu | Taban (dk) | Taban (ms) | Sapmalı aralık (dk) | Sapmalı aralık (ms) | Panelde gösterilen |
| --- | --- | --- | --- | --- | --- |
| `birds` (kuş) | 15 | 900.000 | 12 – 18 | 720.000 – 1.080.000 | `{{minutes}} dakikada bir` (sayı = 15) |
| `crickets` (cırcır) | 27 | 1.620.000 | 21,6 – 32,4 | 1.296.000 – 1.944.000 | aynı biçim (sayı = 27) |
| `wind` (rüzgâr) | 45 | 2.700.000 | 36 – 54 | 2.160.000 – 3.240.000 | aynı biçim (sayı = 45) |
| `hush` (kar sessizliği) | 45 | 2.700.000 | 36 – 54 | 2.160.000 – 3.240.000 | aynı biçim (sayı = 45) |

Sözleşme kuralları:

- Değerler `ACCENT_GAP_MINUTES: Record<AmbientAccent, number>` içinde sabitli
  tam sayı dakikalardır; **üç değer, dört vurgu** (`wind` ve `hush` 45'i
  paylaşır). Değiştirilirse `schedule.test.ts:27–32` ilk testi kırılmalıdır.
- `ACCENT_JITTER_RATIO = 0.2` (satır 28). Sapma formülü
  (`jitteredGapMs`, satır 37–45):
  `round(base − spread + clamp01(random()) × 2 × spread)`,
  `spread = base × 0.2`.
- `random` enjekte edilebilir; varsayılan `Math.random`. Örnek 0.5 tam tabanı
  verir; örnek −5 → alt sınır, 5 → üst sınır olarak kıskaçlanır, negatif
  gecikme üretilemez (satır 43).
- Panel yalnızca taban aralığı gösterir (`accentCadenceMinutes`, satır
  101–102); sapma kullanıcıya **söylenmez**. Bu bilinçli davranıştır; dürüstlük
  notu Bölüm 4'teki D4 kaydında ele alınır.
- En büyük bekleme 54 dk = 3,24 milyon ms ile `setTimeout`'un 2³¹−1
  (yaklaşık 24,8 gün) taşma sınırının çok altındadır.
- İlk vurgu hiçbir zaman anında gelmez: kurulum anına en az
  12 dk (kuş) eklenir. Hook'un 5 sn'lik tabanı normal akışta etkisizdir.

### B.2 Saat sözleşmesi

Tipler (`schedule.ts:47–52`): `AccentClock = { accent, nextAt }`.

| Fonksiyon | Sözleşme | Kenar |
| --- | --- | --- |
| `accentGapMs(accent)` | `ACCENT_GAP_MINUTES[accent] × 60.000` | — |
| `jitteredGapMs(accent, random?)` | [0.8·base, 1.2·base] aralığında tamsayı ms | Örnek kıskaçlanır (satır 43) |
| `createAccentClock(accent, now, random?)` | `nextAt = now + jitteredGapMs(accent)` | İlk vurgu asla "şimdi" değildir |
| `advanceAccentClock(prev, accent, firedAt, random?)` | Aynı vurgu: `nextAt = prev.nextAt + jitteredGapMs`, sonra uyku telafisi (aşağıda). Vurgu değişmişse `createAccentClock(accent, firedAt)` | Değişim dalı hook'ta ulaşılamaz (D3-2) |
| `msUntilAccent(clock, now)` | `max(0, nextAt − now)` | Asla negatif dönmez |
| `accentCadenceMinutes(accent)` | Panel gösterimi için taban dk | Sapma gizlenir |

Uyku telafisi algoritması (`schedule.ts:85–88`):

```
nextAt = previous.nextAt + jitteredGapMs(accent)   // sapmalı tek adım
if (nextAt <= firedAt) {
  missed = floor((firedAt − nextAt) / base) + 1    // base = sapmasız taban
  nextAt += missed × base                          // sapmasız adımlarla ileri sıçra
}
```

Sonuç: `firedAt < nextAt ≤ firedAt + base`. Kaçırılan vurgular üst üste
çalınmaz; ancak adım adımları ilk sapmalı adımdan sonra **sapmasız taban
ızgarasına** döner. Test bu sonucu kilitler
(`schedule.test.ts:81–89`: 3 taban + 5 sn gecikmede `0 < nextAt − firedAt ≤ base`).

### B.3 Ses tavanları ve genel ses tercihi

| Sabit / değer | Konum | Etkin formül |
| --- | --- | --- |
| `ACCENT_CEILING = 0.05` | `audio.ts:23` | Vurgu master kazancı: `0.05 × currentSfxLevel()` |
| `MAX_ACCENT_SECONDS = 6` | `audio.ts:26` | Temizlik zaman aşımı üst sınırı |
| `MASTER_CEILING = 0.085` | `gentleAudio.ts:44` | UI motifleri master'ı: `0.085 × level × strength` |
| `playUiTap` strength 0.55 | `gentleAudio.ts:97` | Dokunuş etkin tepe: ≈ `0.0468 × level` |
| Varsayılan kullanıcı sesi 0.5 | `useSoundStore.ts:41` | Varsayılan vurgu master'ı: `0.025` (ses açık seçilirse) |

`useSoundStore` sözleşmesi (özet; ayrıntı Bölüm 4):

- Depolama anahtarı: `anisync_sfx_settings`,
  biçim: `{"enabled": boolean, "volume": number}` (`useSoundStore.ts:17,66`).
- Çözümleyici `resolveStoredSound` (satır 40–51): kayıt yok/bozuk JSON →
  `{enabled: false, volume: 0.5}` (fail-closed); `enabled` yalnızca tam
  `true` ise açılır; `volume` sayı değilse 0.5, sayıysa `clamp01`.
- `clamp01` (satır 28–31): sonlu olmayan değer → 0.5; aksi halde [0, 1]
  kıskaç.
- `currentSfxLevel()` (satır 94–97): kapalıysa 0, açıksa kıskaçlanmış
  volume. `audio.ts` bunu her çalma anında **canlı** okur; panelden ses
  kapatılırsa çalma denemesi anında sessizleşir.
- Setter'lar önce `localStorage`'a yazar, sonra durumu günceller; yazma
  hatası yutulur, bellek içi durum yine geçerli olur (satır 77–90).

Önemli nüans: tavan bir **kazanç ölçeğidir**, sert üst sınır değildir
(limiter yok). Kurucu iç kazançları 0.5–0.9 aralığındadır; üst üste binen
`hush` notaları gibi durumlarda toplam tepe, master kazancının iç kazanç
toplamı katına çıkabilir (pratikte ≤ ~`0.05 × level`).

### B.4 Kurucu parametreleri (sentezin sınırları)

| Vurgu | Dalga / kaynak | Frekans / filtre | Adet ve zamanlama | İç kazanç zarfı | `duration` alanı | Duyulan bitiş (yaklaşık) |
| --- | --- | --- | --- | --- | --- | --- |
| `birds` | `sine` osilatörleri | Taban 2100–3200 Hz; süre boyunca ×1.35 yukarı, sonra ×0.92 aşağı rampası | 3–5 cıvıltı; aralık 0,11–0,21 sn; cıvıltı süresi 0,09–0,15 sn | 12 ms'de 0.9 tepe, sonra sönüm | `n×0.22 + 0.4` (1,06–1,5 sn) | ≈0,5–1,0 sn |
| `crickets` | `sine` osilatörleri | Seri başına sabit 4100–4500 Hz | 2–3 seri; seri aralığı 0,85 sn; seri başına 4–6 darbe, darbe aralığı 55 ms | 4 ms saldırı, 36 ms'de sönüm (0.55 tepe) | `seri×0.85 + 0.5` (2,2–3,05 sn) | ≈1,2–2,1 sn |
| `wind` | Tarayıcıda üretilen kahverengi gürültü tamponu, `loop = false` | Bant geçiren filtre, Q=0.8; 420→820 Hz (1,4 sn) →360 Hz (3,3 sn) | Tek seferlik 3,6 sn tampon | 1,1 sn'de 0.55 tepe, 3,4 sn'de sönüm | 3,6 sn | ≈3,4–3,5 sn |
| `hush` | `triangle` osilatörleri | 196 Hz ve 146,83 Hz; ikinci nota boyunca frekans ×0.985 | İki nota; ikinci 0,55 sn sonra; her biri 2,45 sn çalınır | 0,85 sn'de 0.5 tepe, 2,4 sn'de sönüm | 3,1 sn | ≈3,0 sn |

Gürültü üretimi (`audio.ts:102–115`): tek kanal tampon,
`last = (last + 0.02 × white) / 1.02`, çıkış `last × 3.2`. Her `wind`
çalmasında 44,1 kHz'de yaklaşık 159 bin örnek (≈0,6 MB Float32) ayrılır;
seyrek çalma nedeniyle kabul edilebilir geçici bir maliyettir.

Tüm kurucular `Math.random` kullanır (tohumlanamaz); yalnızca aralık
zamanlamasındaki sapma enjekte edilebilir durumdadır.

### B.5 `playAmbientAccent` / `stopAmbientAudio` sözleşmesi

`playAmbientAccent(accent)` (`audio.ts:254–282`):

- Sıralı kapılar: seviye > 0 → context var → context `running`.
  Herhangi biri sağlanmazsa **sessiz no-op**; hata fırlatılmaz, void döner.
- Çakışma koruması (concurrency guard) yoktur: art arda çağrılar birden çok
  sesi üst üste bindirebilir. Mevcut tek zamanlayıcı bunu engeller, ancak
  genel API sözleşmesi tekil çalmayı garanti etmez.
- Kurucu sırasında istisna çıkarsa yakalanmaz; kısmen başlamış osilatörler
  zaman aşımı temizliğine kalır. Pratikte kurulumlar istisna üretmez.

`stopAmbientAudio()` (`audio.ts:74–99`):

- Aktif ses yoksa erken döner ve `getSoundContext()` çağrılmaz.
- Her ses için kazanç rampası + 150 ms'de durdurma planlanır, ardından
  bağlantılar koparılır ve küme temizlenir (D3-3'e bkz.).
- İdempotenttir: panel kapatma + effect temizliği üst üste güvenle çağırır.
- Kalan temizlik zaman aşımları zararsızdır; `delete` + tekrar koparma
  `try/catch` ile korunur.

Çağıranlar: hook effect temizliği (`useSeasonalAmbience.ts:151`) ve
panelden genel sesi kapatma (`AmbienceControl.tsx:330`, Bölüm 4).

### B.6 Saklanan durum (zaman/sesle ilgili)

Vurgu saati **hiçbir yere kalıcı yazılmaz** (ne `localStorage` ne sunucu).
Oturum yenilenirse saat sıfırlanır ve ilk vurgu yine tam aralık sonrasına
planlanır. `audio.ts` içindeki `activeVoices` ve `gentleAudio.ts` içindeki
tekil context modül düzeyindedir; sayfa yaşamıyla sınırlıdır.
`activationSeen` de aynı şekilde modül düzeyindedir ve SPA ömrü boyunca
kalır.

---

## (c) Kenar durumları

### C.1 Sekme gizleme, uyku ve tarayıcı kısıtlamaları

| Senaryo | Gözlemlenen davranış |
| --- | --- |
| Sekme arkaya alınır | `visibilitychange` → `visible=false` → `audioActive`/`particlesActive` false → effect temizlenir: zaman aşımı iptal, çalan ses durdurulur, **saat atılır**. |
| Sekmeye dönülür | Profil anında tazelenir (satır 100–103); effect yeni saatle kurulur; ilk vurgu dönüşten tam sapmalı aralık sonra gelir (D3-1). |
| Sekme görünürken işletim sistemi uyur | Tarayıcı zaman aşımı gecikir; ateşlendiğinde `advanceAccentClock` kaçırılanları atlayıp ileri sıçrar (B.2); hook'un 5 sn tabanı, kalan süre <5 sn ise çalmayı 5 sn'ye öteler. |
| Gizli sekmede tarayıcı zamanlayıcıyı kısıtlar (dakikalar) | Saat zaten atıldığı için telafi gerekmez; dönüş, C.1 ikinci satırdaki gibi davranır. |
| Zamanlayıcı ateşlenirken sayfa gizlenmişse | Ateşleme anı kontrolü (`!document.hidden`, satır 137) sesi bastırır; `gust` yine artar ve saat ilerler. (Pratikte effect temizliği zaman aşımını önce iptal eder; bu kontrol yarışa karşı ikinci savunmadır.) |

### C.2 Rota değişimi

- Duraklatılan rotaya (`/watch-party`, `/music-quiz`, `/voice-duel`,
  `/anime-life-sim` ve bunların `/…` alt yolları; `season.ts:142–152`)
  girilince: `paused=true`, iki etkinlik de false, effect temizlenir — saat
  atılır, ses kesilir. Dönüşte tam aralık başlar.
- Normal → normal rota değişiminde effect bağımlılıkları değişmez; saat ve
  kalan süre **korunur**. Örneğin `calm` + ses açıkken sayfalar arası
  gezinme vurgu takvimini sıfırlamaz.
- Önek benzerliği tuzağı: `/watch` ve `/anime-life-simulator`
  duraklatılmaz; eşleşme tam yol veya `prefix/` biçimine bakılır.

### C.3 Profil / vurgu / mod değişimi

| Değişim | Saat etkisi |
| --- | --- |
| Faz değişir, vurgu aynı (örn. şafak `birds` → gündüz `birds`) | Sıfırlanmaz (D3-2) |
| Vurgu değişir (örn. gündüz `birds` → gece `crickets`) | Effect yeniden kurulur; yeni vurgu için **tam aralık**; "anında kuş/cırcır" olmaz |
| Yarımküre değişir, vurgulama değişir | Aynı: tam sıfırlama |
| Yarımküre değişir, vurgulama aynı kalırsa | Sıfırlanmaz |
| Mod `calm`→`full` veya tersi (ses aynı) | `particlesActive` değiştiği için effect yeniden kurulur; saat sıfırlanır, çalan ses kesilir |
| Mod `off`→`calm/full` | Varsa yeni saat kurulur; ilk vurgu tam aralık sonra |
| Ses kapalı→açık (kilit açıksa) | `audioActive` false→true; effect yeniden kurulur; **anında vurgu çalmaz** (panel yalnızca UI dokunuşu çalar) |
| Ses açık→kapalı | Temizlik: zaman aşımı iptal + çalan ses durdurulur |
| İlk kullanıcı aktivasyonu (pointer/key) ses açıkken gerçekleşirse | `audioUnlocked` false→true; effect yeniden kurulur; saat o andan itibaren başlar |
| `reducedMotion` değişir | Yalnızca `particlesActive` üzerinden etki; ses saati, parçacık tüketici kalktığı için (ses kapalıyken) atılabilir |

### C.4 AudioContext kilidi ve tarayıcı farkları

- **Otomatik oynatma:** Ses yalnızca `running` durumunda çalar. Context
  oluşturma ile `resume()` aynı anda ateşlenir ancak `resume` beklenmeden
  durum hemen kontrol edilir (`audio.ts:258–259`); ilk deneme tipik olarak
  `suspended` görüp çıkar. Kullanıcı hareketi (pointerdown/keydown) panelden
  ses açma gibi bir tıklama bağlamında gerçekleştiğinde `playUiTap` context'i
  çalışır duruma getirir.
- **WebKit önekleri:** `webkitAudioContext` yedeği vardır
  (`gentleAudio.ts:20`). iOS Safari'de context'in kullanıcı hareketiyle
  oluşturulması/resume edilmesi gerekir; paneldeki "Genel sesi aç" tıklaması
  bu hareketi sağlar.
- **`userActivation` yokluğu:** Firefox/Safari'de olay dinleyicisi yolu
  (pointerdown/keydown) kilidi açar; bu dal `useSyncExternalStore` aboneliğiyle
  re-render tetikler. Aktivasyon bayrağı modül düzeyinde kaldığından, bir kez
  işaretlenen tıklama tüm SPA oturumunda geçerlidir.
- **Uzun boşta kalma:** İşletim sistemi/tarayıcı context'i `interrupted`/
  `suspended` duruma düşürürse, sonraki vurgu denemesi sessizce başarısız
  olur; yeniden deneme, bir sonraki vurgu ateşlemesine (12–54 dk sonra) veya
  bir UI dokunuşuna kadar gerçekleşmez. `statechange` dinleyicisi yoktur.
- **Context yokluğu:** Sunucu tarafı render veya çok eski tarayıcıda
  `getSoundContext()` null döner; çalma ve durdurma sessiz no-op olur.
- **Çok sekmeli kullanım:** Her sekme kendi saati, kilidi ve context'ine
  sahiptir; iki açık sekme aynı anda ayrı vurgular çalabilir. Tercihler
  sekmeler arası senkronize edilmez (Bölüm 4).

### C.5 Saat ve takvim kenar durumları

- Sistem saati ileri alınırsa: zaman aşımı hemen ateşlenir, ses canlı
  kapılara takılmazsa çalınır ve saat `advance` ile ileri sıçrar. Geri
  alınırsa: kalan süre uzar; en kötü durumda vurgu, saat sıçraması kadar
  gecikir. Saatin geri sıçramasına karşı üst sınır yoktur.
- Saat dilimi / yaz saati değişimi: profil yerel `Date` üzerinden
  okunduğu için fazlar yeni yerel saate göre hesaplanır; saat, duvar
  saatiyle tutarlı kalır. Vurgu zamanı `Date.now()` tabanlı olduğundan
  saat dilimi değişiminde mutlak an korunur.
- Profil 60 sn'de bir tazelenir; faz sınırına (örn. 20:00) en geç 60 sn
  gecikmeyle yansır. Sekme dönüşünde anında tazeleme vardır; panel tarafı
  için bkz. Bölüm 4 (D4 kaydı).

### C.6 Eşzamanlılık ve yarışlar

- Ateşleme anında hook yalnızca `document.hidden` ve canlı
  `useSoundStore.getState().enabled` değerine bakar (satır 137); rota/mod/
  kilit durumu effect temizliğine emanettir. Temizlik, zaman aşımı geri
  çağrısı kuyruğa girdikten **sonra** çalışırsa teorik olarak tek bir
  kaçak çalma mümkündür; `playAmbientAccent`'in kendi kapıları (seviye,
  `running`) bunu pratikte sınırlar ancak rota kapısını bilmez.
- İki bileşen (panel + hook) aynı anda `stopAmbientAudio()` çağırabilir;
  fonksiyon idempotent olduğundan sorun yoktur.
- `activeVoices` kümesine eklenen her sesin temizlik zaman aşımı vardır;
  durdurma zaman aşımı iptal etmez (kapatıcı saklanmaz) ama geç ateşleme
  zararsızdır (B.5).

---

## (d) Riskler

| # | Risk | Etki | Azaltma durumu |
| --- | --- | --- | --- |
| R3-1 | D3-3'teki fade arkası erken koparma | Rota/sekme geçişinde tıklama hissi veren ani kesilme | Ölçülmeli; koparma rampadan sonraya ertelenirse düzelir (F3.5) |
| R3-2 | D3-1'deki uyku sonrası tam-aralık beklentisi | Kullanıcı, ana plandaki "tek vurgu" vaadini göremez; uzun aralıklarla özelliği "bozuk" sanabilir | Ürün kararı gerekir: ya plan metni düzeltilecek ya saat görünürlükte korunacak (E.1) |
| R3-3 | `audio.ts` testlerinin yokluğu | Kurucu/kapı değişiklikleri sessizce bozabilir | Sözde-`AudioContext` test kancası önerilir (F3.6) |
| R3-4 | `crickets` 4100–4500 Hz saf `sine` darbeleri: yaşlı/işitme cihazı kullanıcılarında duyulamaz ya da tiz rahatsız edici olabilir | Algısal; düşük ses bunu azaltır | Frekans tavanı/gürültü katmanı önerisi E.3 |
| R3-5 | Limiter olmaması; üst üste binen iç kazançlar master tavanı aşabilir | Teorik tepe aşımı; pratikte ≤ ~0,05 × seviye | `DynamicsCompressor` önerisi E.3 |
| R3-6 | Public çalma API'sinde çakışma koruması yok (ileride "örnek çal" eklenirse üst üste binme) | Çift ses | E.2'deki koruma şartı |
| R3-7 | Context'in uzun boşta `suspended` kalması ve yalnız sonraki vurguda denenmesi | Sessizlik; kullanıcıya açıklama yok | Panelde kilit durumu gösterimi önerisi (Bölüm 4, E) |
| R3-8 | `Math.random` ile üretilen kurucu parametreleri test edilemez (aralıklar dışında) | Regresyon görünmezliği | Enjekte edilebilir `random` önerisi (F3.6) |
| R3-9 | `getSoundContext()` çağrısının yan etkisi: seviye > 0 iken çalma denemesi context oluşturur (ses çıkarmasa da) | Kurulum denemesinde bağlam oluşumu; pil değil, yalnızca nesne maliyeti | Kabul edilebilir; sözleşmede açıkça yazılı |
| R3-10 | Çok sekmede eşzamanlı vurgular | Çift ses hissi | Düşük olasılık; Bölüm 4 iletişim notu |

Gizlilik/lisans açısından risk yoktur: ağ çağrısı yoktur, analitik
gönderilmez, sesler yalnızca tarayıcıda üretilir (B.4).

---

## (e) Genişletme adayları (spek — uygulama bu belgenin kapsamı dışındadır)

### E.1 Uyku/görünürlük saat semantiğini netleştirme (öncelikli)

İki tutarlı seçenekten birinin seçilip hem kodun hem ana plan §4/§12'nin
ona göre yazılması gerekir:

- **Seçenek A (mevcut davranış):** gizlenmede saat atılır. Ana plan metni
  "dönüşte tek vurgu" yerine "dönüşte tam aralık yeniden başlar" diye
  düzeltilir. En sessiz, en öngörülebilir davranış.
- **Seçenek B (planlanan davranış):** saat `AccentClock` olarak hook
  durumunda/refs'te saklanır; görünürlükte zamanlayıcı durdurulur ancak
  saat korunur. Dönüşte `msUntilAccent` ≤ 0 ise **tek** vurgu çalınır ve
  `advanceAccentClock` ile ileri sıçranır; > 0 ise kalan süreye devam
  edilir. Gerekli değişiklikler: saatin effect dışına taşınması, temizlikte
  `stopAmbientAudio` korunarak saatin saklanması, görünürlük dönüşünde
  yeniden planlama.

### E.2 Tek seferlik "örnek çal" önizleme düğmesi

Ana plan §13 bunu ayrı ürün kararı olarak bırakır. Panelde (Bölüm 4) ses
bölümünün altında tek bir düğme olarak speklenir:

- **Görünürlük:** Yalnızca genel ses açıkken ve `mode !== 'off'` iken; ses
  kapalıyken düğme yerine mevcut "Genel sesi aç" eylemi kalır.
- **Davranış:** Tıklama bir kullanıcı hareketidir; önce
  `getSoundContext()` ile context çalışır duruma getirilir, sonra geçerli
  profil vurgusu bir kez `playAmbientAccent(profile.accent)` ile çalınır.
- **Saatle etkileşim:** Önizleme **vurgu saatini ilerletmemeli ve
  sıfırlamamalıdır**; planlanan sonraki vurgu değişmez. Bu, ürün kararı
  olarak açıkça yazılmalıdır (aksi hâlde kullanıcı "15 dk beklemeden
  duydum" deneyimini saatin kaymasıyla yaşar).
- **Çakışma koruması:** Önizleme çalarken düğme devre dışı (veya "çalınıyor"
  durumu); ikinci tıklama üst üste ses bindirmez. Rota değişimi, sekme
  gizleme veya panel kapanışı önizlemeyi `stopAmbientAudio()` ile keser
  (mevcut durdurma sözleşmesi yeterli olmalıdır; D3-3 düzeltmesiyle fade).
- **Soğuma süresi (öneri):** Aynı panel oturumunda tekrar tekrar tıklamaya
  karşı kısa bir kilit (ör. 3–5 sn) veya çalma bitene kadar devre dışı
  tutma.
- **Erişilebilirlik/i18n:** En az 44 px hedef; yeni anahtarlar
  `ambience_sound_preview` ve gerekirse `ambience_sound_preview_playing`
  dört dilde; `aria-live` ile "örnek çalınıyor" duyurusu opsiyonel.
- **Dürüstlük:** Önizleme, zamanlanan vurguyla birebir aynı sentezi
  kullanmalı; farklı (daha yüksek/daha uzun) bir "tanıtım" sesi yanıltıcı olur.

### E.3 Sentez iyileştirmeleri (lisans sınırında kalarak)

- **Gerçek tepe sınırı:** Zincire `DynamicsCompressorNode` (ör.
  threshold −24 dB, ratio 12) eklenmesi; `ACCENT_CEILING` ölçeği korunur.
- **Fade düzeltmesi:** `disconnectVoice`'un rampadan sonra (~150 ms)
  zaman aşımıyla çağrılması (D3-3).
- **Cırcır yumuşatma:** Saf 4100–4500 Hz `sine` yerine kısa bant-geçiren
  gürültü katmanı veya frekansın 3,8 kHz altına çekilmesi seçenekleri;
  kulak testi şarttır.
- **Stereo alan:** `birds` cıvıltılarına hafif rastgele `StereoPannerNode`
  (ör. −0,4…+0,4) canlılık katabilir; rahatsız edici kaymalardan kaçınılmalıdır.
- **Test edilebilirlik:** Kuruculara `random` enjeksiyonu ve
  `AudioContext` fabrikasının bağımlılık olarak verilmesi (F3.6).

### E.4 Lisans ve sentez sınırları

- Mevcut kurallar (ana plan §5) korunmalıdır: **kayıt/samples yok**; yalnızca
  osilatör + tarayıcıda üretilen gürültü. Böylece üçüncü taraf lisans ve
  atıf yükümlülüğü doğmaz.
- Alan kaydı eklenirse bu belge geçersizleşir; kaynak, lisans (ör. CC0/CC-BY
  ayrımı), loop dikişi ve sıkıştırma maliyeti ayrıca kararlaştırılmalıdır.
- Döngüsel yatak (loop) geri eklenirse pil/dikkat maliyeti ve dikiş tıkı
  sorunları ( `audio.ts:8–12` gerekçesi ) yeniden değerlendirilmelidir;
  mevcut ürün kuralı "kısa, döngüsüz, düşük ses"tir.
- Frekans sınırları: ~200 Hz altı (hush) ile ~4,5 kHz (cırcır) aralığı
  korunmalı; tiz sınırın yükseltilmesi algısal risk (R3-4) yaratır.

### E.5 Ertelenen diğer adaylar

- **Kalan süre göstergesi:** Saatin hook dışına çıkarılması ve panelde
  "sonraki vurguya yaklaşık X dk" gösterimi (Kişisel veri içermez). Sapma
  ±%20 olduğundan gösterim aralıklı/yaklaşık olmalıdır.
- **Vurgu başına kapatma/genel sıklık ayarı:** Tek genel ses tercihi
  felsefesiyle çelişir (ana plan §2). Önerilmez; yapılırsa ayrı ürün kararı
  ve Bölüm 4 depo sözleşmesi değişikliği gerekir.

---

## (f) Kabul kriterleri

### F.1 Mevcut sözleşmelerin regresyon kilitleri

- **F3.1** `schedule.test.ts` (10 test) aynen geçer: 15/27/45 sabitleri, ±%20
  sınırları, 0,5 örnekte tam taban, kıskaçlama, `createAccentClock`,
  zamanında ateşlemede ızgara sürekliliği, 3 taban gecikmede toplu patlama
  yasağı, vurgu değişiminde tam sıfırlama, negatif gecikme yasağı.
- **F3.2** `season.test.ts` vurgu eşlemesi (5 durum) geçer.
- **F3.3** `useSoundStore` çözümleyicisi: bozuk/kayıtsız → kapalı + 0,5;
  `enabled` yalnızca birebir `true` ise açık; hacim kıskaçları.

### F.2 Davranış kabulü

- **F3.4** Zamanlayıcı yalnızca tüketici varken kurulur; `calm` + ses kapalı
  durumda sekme açıkken bile vurgu ateşlemesi olmaz (60 sn profil aralığı
  bu kriterin dışındadır, D3-5).
- **F3.5** Rota/sekme değişiminde çalan sesin susturulması ölçülür: Analyser
  veya kulakla 120 ms fade'in duyulduğu doğrulanır; duyulmuyorsa D3-3
  düzeltmesi (koparmanın ertelenmesi) uygulanır ve bu test tekrarlanır.
- **F3.6** `audio.ts` için sahte `AudioContext` testleri eklenirse:
  seviye 0 → context oluşmaz; `suspended` → düğüm kurulmaz; her vurguda
  düğüm sayıları ve master kazancı `0.05 × level` ile sınırlı; `wind`
  tamponu `loop=false`; durdurma sonrası küme boş ve koparma sonrası
  istisna yok.
- **F3.7** İlk vurgu, kurulumdan en erken 12 dk (kuş) sonra; hiçbir yol
  "anında vurgu" üretmez (kullanıcı aktivasyonu, ses açma, sekme dönüşü,
  rota dönüşü dahil).
- **F3.8** Uyku sonrası: görünürken uyuyan sekmede tek vurgu + ileri
  sıçrama (B.2); gizlenen sekmede E.1'de seçilen semantik (A veya B)
  birebir uygulanır ve ana plan §4/§12 metniyle uyumlu hâle getirilir.
- **F3.9** Duraklatılan rotalarda (4 rota + alt yollar) ses kesilir ve
  yeni saat kurulmaz; benzer önekli rotalar (`/watch`) etkilenmez.
- **F3.10** Tarayıcı matrisi: Chrome/Edge, Firefox (userActivation yok),
  Safari/WebKit mobil (webkit önekli, dokunma ile kilit açma) — hepsinde
  ses yalnızca kullanıcı aktivasyonu sonrası ve yalnızca genel ses açıkken
  duyulur.
- **F3.11** Uzun oturumda (örn. 48 saat açık sekme) sapma birikmesiyle
  `setTimeout` taşması veya kaçırılan vurgu yağmuru olmaz; saat her zaman
  gelecekte bir ana işaret eder (B.2 sonucu).

### F.3 Bu belge kapsamındaki doküman bakımı

- D3-1 ve D3-3, ilgili düzeltme uygulanana dek ana plan §4/§5/§12
  karşısında **açık fark** olarak kalmalıdır; ana plan metni düzeltilmeden
  bu belge "uyumlu" işaretlenmemelidir.
- E.2 "örnek çal" uygulanırsa: saatin değişmediği,
  çakışma korumasının çalıştığı ve yeni i18n anahtarlarının dört dilde
  olduğu Bölüm 4 kabul kriterleriyle birlikte doğrulanmalıdır.
