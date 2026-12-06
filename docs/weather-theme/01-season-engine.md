# 01 — Mevsim & faz motoru + paletler

> **Kapsam:** Bölüm 1 (mevsim/faz hesabı, parçacık/vurgu seçimi, yoğunluk ve renk paletleri) için uygulama hazır şartname.
> **Durum:** Mevcut davranışın koddan doğrulanmış dökümü. Bu belge yalnızca dokümantasyondur; kod değişikliği içermez.
> **Ana plan:** `docs/seasonal-ambience.md` §3 (özellikle §2, §9 ve §11 ile birlikte okunmalıdır).
> **Kod doğrulama tabanı:** `59fcbcc` ile gelen ambiyans uygulaması; aşağıdaki her sayısal değer ve satır refereansı güncel çalışma ağacındaki dosyalarla bire bir karşılaştırılmıştır.
> **İlgili bölümler:** Görsel katmanın tüketimi için [02-visual-layer.md](./02-visual-layer.md); ses zamanlaması bu belgenin konusu değildir (bkz. ana plan §4–§5).

---

## 0. Amaç ve sınırlar

Bu motor tek soruyu yanıtlar: **verilen yerel tarih/saat ve kullanıcının seçtiği yarımküre için hangi dekoratif profil kullanılacak?**

| Konu | Karar | Dayanak |
| --- | --- | --- |
| Konum | İstenmez; `geolocation` çağrısı, izin istemi ve IP tahmini yoktur | `season.ts:5-7`; ana plan §2, §9 |
| Hava durumu verisi | Yoktur; ay + saat cihazın yerel takviminden okunur | `season.ts:6`; ana plan §1, §9 |
| İddia dili | Profil yalnızca dekoratif bir seçimdir; "canlı/şu an yağmur var" gibi iddia üretmez | `season.ts:4-8` |
| Girdi biçimi | Saf fonksiyonlar: `Date` geçilir, sistem saati içeride okunmaz | `season.ts:76, 81, 110-113` |
| Yan etki | Motorun kendisinde zamanlayıcı, ağ, depolama veya DOM erişimi yoktur | `season.ts` tamamı (1–152) |

**Kapsam dışı:** Mod (`off/calm/full`) ve yarımküre tercihlerinin saklanması (`useAmbienceStore`), profilin ne sıklıkla tazelenmesi (`useSeasonalAmbience`), ses sentezi ve panel metinleri. Bu belge yalnızca motorun ürettiği `AmbienceProfile` sözleşmesini ve içindeki seçim kurallarını sabitler.

---

## (a) Mevcut durum — kodla doğrulanmış davranış

### a.1 Kaynak haritası

| Dosya | Bu bölümdeki rol |
| --- | --- |
| `src/lib/ambience/season.ts` | Tipler, ay→mevsim tablosu, faz sınırları, paletler, parçacık/vurgu/yoğunluk seçimleri, etiket anahtarı üreteçleri, duraklatılan rota listesi |
| `src/lib/ambience/season.test.ts` | Motorun 14 testi: 12 ay eşlemesi, güney kayması, faz sınırları, parçacık/vurgu/palet, yoğunluk aralığı, duraklatılan rotalar, 4 dil etiket anahtarları (`season.test.ts:24-156`) |
| `docs/seasonal-ambience.md` §3 | Ürün özeti (satır 42–56). Bu şartname §3'ün satır satır genişletilmiş ve kodla mutabık hâlidir |

### a.2 Dışa açılan yüzey ve tipler

`src/lib/ambience/season.ts:10-34, 73-74, 130-131, 149-152`:

| Tanım | Değer / biçim | Not |
| --- | --- | --- |
| `Season` | `'spring' \| 'summer' \| 'autumn' \| 'winter'` | `season.ts:10` |
| `DayPhase` | `'dawn' \| 'day' \| 'dusk' \| 'night'` | `season.ts:11` |
| `Hemisphere` | `'north' \| 'south'` | `season.ts:12` |
| `AmbientParticle` | `'petal' \| 'mote' \| 'leaf' \| 'snow' \| 'firefly'` | `season.ts:13` |
| `AmbientAccent` | `'birds' \| 'crickets' \| 'wind' \| 'hush'` | `season.ts:14` — ses vurgusu tipi; görsel karşılığı Bölüm 2'deki esinti darbesidir |
| `AmbiencePalette` | `{ particle: string; tint: string; accent: string }` | `season.ts:16-23` — `particle`: parçacık rengi, `tint`: sabit ton için düşük alfalı `rgba(...)`, `accent`: kontrol paneli vurgu rengi |
| `AmbienceProfile` | `{ season, phase, hemisphere, particle, accent, palette, density }` | `season.ts:25-34` |
| `SEASONS` | `['spring','summer','autumn','winter']` (`readonly`) | `season.ts:73` — etiket testi bu sırayı kullanır |
| `DAY_PHASES` | `['dawn','day','dusk','night']` (`readonly`) | `season.ts:74` |
| `seasonLabelKey(s)` | `` `ambience_season_${s}` `` | `season.ts:130` |
| `phaseLabelKey(p)` | `` `ambience_phase_${p}` `` | `season.ts:131` |

İç karar yardımcıları (`particleFor`, `accentFor`, `densityFor`) **dışa açık değildir** (`season.ts:89, 96, 103`); testler bunlara yalnızca `getAmbienceProfile` üzerinden ulaşır. Palet tabloları (`PALETTES`, `SUMMER_NIGHT_PALETTE`) ve rota listesi (`PAUSED_ROUTE_PREFIXES`) de dışa kapalıdır (`season.ts:59, 67, 142`).

### a.3 Mevsim hesabı — meteorolojik takvim

Kuzey yarımküre için ay→mevsim tablosu `NORTH_SEASON_BY_MONTH` (`season.ts:37-50`, Ocak = dizinin 0. elemanı). Astronomik hesap (ekinoks/gün dönümü) **yoktur**; mevsim ay sınırında, yerel saat dilimine göre gece yarısı değişir.

| Ay (0-tabanlı) | Kuzey | Güney (karşıt) |
| --- | --- | --- |
| Oca (0), Şub (1) | `winter` | `summer` |
| Mar (2), Nis (3), May (4) | `spring` | `autumn` |
| Haz (5), Tem (6), Ağu (7) | `summer` | `winter` |
| Eyl (8), Eki (9), Kas (10) | `autumn` | `spring` |
| Ara (11) | `winter` | `summer` |

Güney dönüşümü önce kuzey mevsimi hesaplayıp sonra karşıtını alan sabit bir eşlemedir (`SOUTH_SEASON`, `season.ts:52-57`): `spring↔autumn`, `summer↔winter`. Yani "güney" fiilen **6 ay kaymış kuzey tablosudur**; enlem, tropik kuşak veya yerel iklim hesaba katılmaz.

Akış (`getSeason`, `season.ts:76-79`):

```ts
const north = NORTH_SEASON_BY_MONTH[date.getMonth()] ?? 'winter';
return hemisphere === 'south' ? SOUTH_SEASON[north] : north;
```

- Varsayılan yarımküre `north` (parametre verilmezse, `season.ts:76`).
- `?? 'winter'` yedeği yalnızca geçersiz dizin erişiminde devreye girer (örn. `Invalid Date` → `getMonth()` `NaN`). Uygulama içinde `new Date()` kullanıldığından pratikte erişilemez; sözleşme olarak "bilinmeyen ay kuzeyde kışa düşer" diye okunmalıdır (bkz. kenar durumları).

### a.4 Faz hesabı — sabit saat dilimleri

`getDayPhase` (`season.ts:81-87`) yalnızca `date.getHours()` okur; **dakika/saniye ve gün doğumu-batımı hesabı yoktur**. Sınırlar alt uçtan kapalı yarım açık aralıklardır:

| Faz | Saat aralığı (yerel) | Kod koşulu |
| --- | --- | --- |
| `dawn` (şafak) | 05:00 ≤ saat < 08:00 | `hour >= 5 && hour < 8` |
| `day` (gündüz) | 08:00 ≤ saat < 17:00 | `hour >= 8 && hour < 17` |
| `dusk` (akşamüstü) | 17:00 ≤ saat < 20:00 | `hour >= 17 && hour < 20` |
| `night` (gece) | 20:00–04:59 (iki parça) | yukarıdakilerin hiçbiri (son `return`) |

Sonuçlar: 04:59 → `night`, 05:00 → `dawn`, **07:59 → `dawn`** (ana plandaki "05–07 şafak" ifadesi tamsayı saatler içindir; dakika hassasiyetinde şafak 08:00'e kadar sürer), 16:59 → `day`, 19:59 → `dusk`, 20:00 → `night`. Testler bu sınırları tek tek sabitler (`season.test.ts:59-69`).

### a.5 Profil birleşimi — seçim öncelikleri

`getAmbienceProfile(date, hemisphere = 'north')` (`season.ts:110-128`) sırasıyla mevsimi, fazı hesaplar; paleti, parçacığı, vurguyu ve yoğunluğu aşağıdaki önceliklerle seçer ve profili tek nesne olarak döner:

1. **Palet:** `season === 'summer' && phase === 'night'` ise yaz gecesi paleti, değilse mevsim paleti (`season.ts:116-117`).
2. **Parçacık** (`particleFor`, `season.ts:89-94`): önce mevsim, yalnızca yazda faz kırımı:
   `winter → snow`, `spring → petal`, `autumn → leaf`, yazda `night → firefly`, yazda diğer fazlar → `mote`.
3. **Vurgu** (`accentFor`, `season.ts:96-101`): önce faz (`night`), sonra mevsim:
   gece + kış → `wind`; gece + kış dışı → `crickets`; gündüz bağlamı (`dawn/day/dusk`) kış → `hush`, sonbahar → `wind`, ilkbahar/yaz → `birds`.
4. **Yoğunluk** (`densityFor`, `season.ts:103-108`): mevsim baskın, faz yalnızca yazda:
   kış `1.1`, sonbahar `0.9`, ilkbahar `0.85`, yaz gece `0.6`, yaz diğer fazlar `0.45`.

Hemisphere, hesapta yalnızca mevsim çeviriminde kullanılır; dönen profilde istenen değer aynen taşınır (`season.ts:122`, test: `season.test.ts:104-107`).

### a.6 Mevsim × faz × parçacık × vurgu × yoğunluk × palet matrisi

Hücre biçimi: `parçacık / vurgu / yoğunluk / palet`. Palet kodları: `İlk` = ilkbahar paleti, `Yaz` = yaz paleti, `Son` = sonbahar paleti, `Kış` = kış paleti, `YazG` = yaz gecesi paleti (tam renkler a.7'de).

| Mevsim | dawn | day | dusk | night |
| --- | --- | --- | --- | --- |
| `spring` | petal / birds / 0.85 / İlk | petal / birds / 0.85 / İlk | petal / birds / 0.85 / İlk | petal / crickets / 0.85 / İlk |
| `summer` | mote / birds / 0.45 / Yaz | mote / birds / 0.45 / Yaz | mote / birds / 0.45 / Yaz | firefly / crickets / 0.6 / YazG |
| `autumn` | leaf / wind / 0.9 / Son | leaf / wind / 0.9 / Son | leaf / wind / 0.9 / Son | leaf / crickets / 0.9 / Son |
| `winter` | snow / hush / 1.1 / Kış | snow / hush / 1.1 / Kış | snow / hush / 1.1 / Kış | snow / wind / 1.1 / Kış |

Okuma notları:

- Palet değişen **tek hücre** yaz gecesidir; parçacık da yalnızca orada tür değiştirir (yaz `mote → firefly`).
- `dawn/day/dusk` üçlüsü motor için tek davranış sınıfıdır; ayrımları yalnızca panel etiketi ve `html[data-ambience]` özniteliğindedir (Bölüm 2).
- Yoğunluk kümesi kesiklidir: üretebileceği tek değerler `{0.45, 0.6, 0.85, 0.9, 1.1}`. Aralıklı enterpolasyon yoktur; sınır geçişinde değer basamak gibi sıçrar.

### a.7 Paletler — tam renk değerleri

`PALETTES` (`season.ts:59-64`) ve `SUMMER_NIGHT_PALETTE` (`season.ts:67-71`):

| Palet | `particle` | `tint` (sabit ton) | `accent` (panel) |
| --- | --- | --- | --- |
| spring | `#f9a8d4` | `rgba(244, 114, 182, 0.10)` | `#f9a8d4` |
| summer | `#fde68a` | `rgba(251, 191, 36, 0.08)` | `#fbbf24` |
| autumn | `#fb923c` | `rgba(251, 146, 60, 0.09)` | `#fb923c` |
| winter | `#e2e8f0` | `rgba(148, 163, 184, 0.12)` | `#cbd5e1` |
| summer-night | `#bef264` | `rgba(132, 204, 22, 0.07)` | `#a3e635` |

Tüketici haritası (doğrulandı): `palette.particle` ve `palette.tint` yalnızca görsel katmanda (`SeasonalAmbience.tsx:210, 290`), `palette.accent` yalnızca kontrol panelinde çerçeve rengi olarak (`AmbienceControl.tsx:91, 376, 394`) kullanılır. `tint` alfaları tekdüze değildir (0.07–0.12); kış en görünür tonda, yaz gecesi en soluktur. `particle` ile `accent` yalnızca spring/autumn'da aynıdır.

### a.8 Etiket anahtarları ve çeviriler

- `seasonLabelKey` / `phaseLabelKey` (`season.ts:130-131`) şablon dizesi üretir; dönüş tipi kasıtlı olarak geniş `string`'dir (literal `t()` anahtar denetimi çeviri katmanındadır).
- Vurgu etiketi bu dosyada üreteçle üretilmez; `ambience_accent_${accent}` kalıbı test ve panel tarafında kurulur (`season.test.ts:150`).
- Dört dilde (TR/EN/JA/FR) 4 mevsim + 4 faz + 4 vurgu = 12 anahtarın varlığı testle sabitlenir (`season.test.ts:127-156`; karşılıklar `src/i18nProductPass.ts:126-143` ve devamı).

### a.9 Duraklatılan rotalar (bu dosyadaki tanımın özeti)

`isAmbiencePausedRoute(pathname)` (`season.ts:142-152`) — görsel tarafı Bölüm 2'de ayrıntılıdır:

- Liste: `/watch-party`, `/music-quiz`, `/voice-duel`, `/anime-life-sim` (`season.ts:142-147`, dışa kapalı dizi).
- Kural: `pathname === prefix || pathname.startsWith(prefix + '/')` — alt yol duraklatılır, aynı öneki paylaşan ilgisiz rota duraklatılmaz (`/watch`, `/anime-life-simulator` → `false`). Büyük/küçük harf duyarlıdır.

### a.10 Test kapsamı ve boşluklar

| Test grubu | Satır | Sabitlediği |
| --- | --- | --- |
| 12 ay kuzey eşlemesi | `season.test.ts:25-44` | Tam ay tablosu |
| Güney çevirimi | `season.test.ts:46-51` | 4 temsili ay (Oca/Nis/Tem/Eki) |
| Varsayılan kuzey | `season.test.ts:53-55` | Parametresiz çağrı |
| Faz sınırları | `season.test.ts:59-69` | 04, 05, 07, 08, 16, 17, 19, 20, 23 saatleri |
| Parçacık eşlemesi | `season.test.ts:73-79` | 4 mevsim + yaz gece (öğlen ve 22:00) |
| Vurgu eşlemesi | `season.test.ts:81-87` | İlkbahar gündüz, yaz gece, sonbahar gündüz, kış gündüz/gece |
| Yaz gecesi paleti | `season.test.ts:89-92` | `particle` rengi üzerinden (`#bef264` / `#fde68a`) |
| Yoğunluk aralığı | `season.test.ts:94-102` | Aylar {0,3,6,9} × saatler {6,12,18,22} için 0.4–1.1 |
| Hemisphere taşıma | `season.test.ts:104-107` | Profilde alanın aynen durması |
| Duraklatılan rotalar | `season.test.ts:111-124` | Pozitif + önek benzeri negatif örnekler |
| Etiket anahtarları | `season.test.ts:130-155` | 12 anahtar × 4 dil |

**Boşluklar:** (1) Yoğunluğun *kesin* değerleri test edilmez, yalnızca aralık denetlenir — 0.85'in 0.8'e kayması testi bozmaz. (2) `dawn/dusk` altında parçacık/palet/yoğunluk ayrı test edilmez (matrisin o sütunları yalnızca öğlen örneklerinden çıkarılır). (3) İlkbahar/sonbahar *gece* vurgusu (`crickets`) örneklenmez. (4) Yaz `dawn/dusk`'ta paletinin yaz-gecesi olmadığının testi yoktur. Bunlar davranış hatası değil, sözleşmenin testle sabitlenmemiş kısmıdır.

### a.11 Belge–kod uyuşmazlıkları (bu bölüm)

| # | Kaynak | İddia | Kod gerçeği | Etki |
| --- | --- | --- | --- | --- |
| D1-1 | `season.ts:32` arayüz yorumu ve `season.test.ts:98` alt sınırı | Yoğunluk "(0.4–1.1)" | Üretilebilir en küçük değer 0.45'tir (`season.ts:107`); ana plan §3'teki "0.45–1.1" doğrudur | İşlevsel hata yok; yorum/test gevşek. Şartname değeri: **[0.45, 1.1]** |
| D1-2 | Ana plan §3 (satır 48) | "05–07 şafak, 08–16 gündüz, 17–19 akşamüstü" | Aralıklar yarım açıktır; 07:59 şafak, 16:59 gündüz, 19:59 akşamüstüdür (`season.ts:83-86`) | Yalnızca dakika hassasiyetinde yanlış okunabilir; bu belge a.4 tablosunu esas alır |
| D1-3 | Ana plan §3 (satır 51) | "gece → yaz/cırcır" | Gece vurgusu kış dışında **her mevsimde** `crickets`'tir (ilkbahar/sonbahar gece dahil; `season.ts:97`) | "yaz" sözcüğü mevsim olarak okunursa yanıltıcıdır; şartname a.5/a.6'dır |
| D1-4 | Ana plan §3 (satır 53) | "yaz gündüzü en seyrek" | 0.45 değeri yazın `dawn/day/dusk` üçünde de geçerlidir | İfadenin faz kapsamı dar okunmamalı; matris esas alınır |

---

## (b) Sözleşmeler

### b.1 İmza sözleşmesi

```ts
getSeason(date: Date, hemisphere?: Hemisphere): Season            // season.ts:76
getDayPhase(date: Date): DayPhase                                  // season.ts:81
getAmbienceProfile(date: Date, hemisphere?: Hemisphere): AmbienceProfile  // season.ts:110-113
seasonLabelKey(season: Season): string                             // season.ts:130
phaseLabelKey(phase: DayPhase): string                             // season.ts:131
isAmbiencePausedRoute(pathname: string): boolean                   // season.ts:149
```

### b.2 Sabitler tablosu (bu bölüm)

| Sabit / değer | Konum | Sözleşme |
| --- | --- | --- |
| Kuzey ay tablosu | `season.ts:37-50` | 12 eleman; meteorolojik 3'er aylık bloklar |
| Güney karşıtlığı | `season.ts:52-57` | Bire bir çevirim; 6 ay kaymaya denktir |
| Faz sınır saatleri | 5, 8, 17, 20 | Yarım açık aralıklar; dakika yoksayılır (saat kovası) |
| Yoğunluk değer kümesi | `{0.45, 0.6, 0.85, 0.9, 1.1}` | Sürekli aralık değil, 5 kesikli değer (`season.ts:103-108`) |
| Paletler | 5 kayıt (a.7) | Kopya değil **referans** döner; tüketici değiştirmemelidir (bkz. riskler) |
| Etiket öneki | `ambience_season_` / `ambience_phase_` / `ambience_accent_` | 4 dil × 12 anahtar var olmak zorundadır |
| Duraklatılan önekler | 4 rota (a.9) | `prefix` veya `prefix/` biçimi; liste dışa kapalıdır |

### b.3 Değişmezler (invariants)

1. **Saf ve deterministik:** Aynı `Date` (yerel bileşenleri) + aynı yarımküre → aynı profil. `Date` nesnesi mutasyona uğratılmaz (yalnızca `getMonth`/`getHours` okunur).
2. **Varsayılan fail-closed yönü:** Yarımküre verilmezse kuzey; mod tarafındaki başlangıç tercihi `calm + north`'dur (Bölüm 2; bu dosyada değil ama sözleşme zincirinin parçasıdır).
3. **Yoğunluk sınırları:** Her profil için `0.45 ≤ density ≤ 1.1` (D1-1 düzeltmesiyle).
4. **Palet sahipliği:** Dönen `palette` nesneleri modül içi tablolarla aynı referanstır (`season.ts:117`). Yeni tüketici eklenirse "yalnızca oku" kuralı korunmalıdır; aksi hâlde bir tüketicinin mutasyonu tüm profillere yansır.
5. **İsim çakışması uyarısı:** `AmbiencePalette.accent` (renk) ile `AmbientAccent` / `AmbienceProfile.accent` (ses vurgusu) aynı kelimeyi iki anlamda kullanır. Yeni alan eklerken bu ikisi karıştırılmamalıdır.
6. **Etiket anahtarı biçimi:** `ambience_season_<season>`, `ambience_phase_<phase>`; yeni mevsim/faz eklenirse 4 dilde karşılık olmadan motor genişletilmemelidir (test bunu zorlar).

---

## (c) Kenar durumları

| Durum | Davranış | Dayanak |
| --- | --- | --- |
| `Invalid Date` | `getMonth()` → `NaN` → kuzeyde `winter`; güneyde `summer`. Uygulamada erişilemez (`new Date()` kaynağı) | `season.ts:77-78` |
| Yarımküre parametresiz | `north` varsayılır | `season.ts:76, 112` |
| Çalışma zamanında geçersiz yarımküre dizgesi | `'south'` dışında her değer kuzey gibi davranır; ancak profilde istenen değer aynen taşınır (`hemisphere` alanı girdiyle döner). TypeScript bunu derleme zamanında engeller | `season.ts:78, 122` |
| Ay geçişi (örn. 28 Şub 23:59 → 1 Mar 00:00) | Mevsim gece yarısı keskin değişir; ara değer/yumuşatma yok. Profilin tazelenme gecikmesi Bölüm 2 konusudur (60 sn'lik aralık) | `season.ts:37-50` |
| Faz geçişi (örn. 07:59 → 08:00) | Sınır dakikası etkindir; aynı gecikme notu geçerlidir | `season.ts:83` |
| Artık yıl / Şubat sonu | Etkisiz; mevsim ay kovasına bağlıdır | `season.ts:37-50` |
| Saat dilimi değişen cihaz (seyahat) | Motor cihazın yerel saatini esas alır; yarımküre tercihi kullanıcıda elle çevrilmezse profil yanlış mevsimi gösterebilir. Konum/saat dilimi algısı **yoktur** (bilinçli) | `season.ts:81-87` |
| DST (yaz saati) geçişleri | Duvar saati (`getHours`) okunduğundan geçiş anında faz duvar saatine göre doğru kalır; mevsim etkilenmez | `season.ts:82` |
| Gece yarısını aşan aralık | Gece iki parçalıdır (20:00–23:59 ve 00:00–04:59) ve aynı profil sınıfıdır; tarih değişimi fazı değiştirmez | `season.ts:86` |
| Boş/ garip `pathname` (`''`) | `isAmbiencePausedRoute('')` → `false` | `season.ts:149-152` |

---

## (d) Riskler ve sınırlar

1. **Meteorolojik takvim vs gerçek mevsim.** Ekvatora yakın veya 4 mevsim yaşamayan bölgelerde ay→mevsim eşlemesi anlamsızlaşır; ürün bilinçli olarak bunu kabul eder (konum yok). Yeni pazar eklenirse ilk sorgulanacak varsayım budur.
2. **Sabit saat fazları güne uzamaz.** Fazlar aya/enleme göre kaymaz: kışın 17:00 hâlâ `dusk`, yazın 05:00 hâlâ `dawn`. Etiketler astronomik anlam taşımaz; panelde "canlı" dili kullanılmamalıdır.
3. **Keskin transitions.** Mevsim, faz, palet ve yoğunluk basamaklıdır; geçişte yumuşatma (interpolasyon) yoktur. Görsel şok yalnızca renk/parçacık türü değişen hücrelerde (yaz gece girişi) belirgindir — Bölüm 2'deki respawn davranışı bunu büyütür.
4. **Seçim zincirlerinin sessiz varsayılanı.** `particleFor`/`densityFor`'un son dalı yaz varsayımıdır (`season.ts:93, 107`). Yeni bir `Season` eklenirse TypeScript `Record` tablolarını zorlar fakat bu iki zincirin yeni değeri sessizce yaz gibi işlemesi derleyici engeli değildir. Genişletmede bu zincirler `switch` + `exhaustive` denetime çevrilmelidir.
5. **Paylaşılan palet referansları.** (b.3-4) Mutasyon riski bugün yalnızca sözleşmeye dayanır; `Object.freeze` veya kopya dönüşü yoktur.
6. **Adlandırma çakışması.** `accent` kelimesinin çift anlamı (b.3-5) bakım hatasına açıktır; yeni ses/görsel alanı eklenirken önekli adlandırma önerilir.
7. **Test kesinliği.** Yoğunluk değerleri ve dawn/dusk sütunları testle sabitli değildir (a.10). Regresyon ancak aralık dışına çıkarsa yakalanır.

---

## (e) İleriye dönük genişletme adayları — gerçek hava durumu fazı için bu bölüme düşen işler

> Bu bölüm **spek'tir**; önerilen tiplerin hiçbiri kodda yoktur ve bu görev kapsamında uygulanmamalıdır. Amaç, ileride Bölüm 1'e ekleneceklere sözleşme sınırı çizmektir.

### e.1 Önerilen üst seviye ilke

Motor saflığını korur: `getAmbienceProfile(date, hemisphere, weather?)` gibi **gerçek hava durumu girdisi enjekte edilebilir** bir imza; ağ çağrısı, önbellek ve izin akışı motor dışında (hook/katman tarafında) kalır. Hava durumu yokken/bayatken bugünkü takvim davranışı bire bir sürdürülmeli ve geriye dönük uyumlu olmalıdır (parametre opsiyonel).

### e.2 Öneri: hava durumu girdisi zarfı (şartname taslağı)

```ts
// ÖNERİ (henüz yok): sağlayıcıdan bağımsız zarf
type WeatherKind = 'clear' | 'cloudy' | 'rain' | 'snowfall' | 'storm' | 'fog';
interface WeatherSnapshot {
  kind: WeatherKind;
  precipitationIntensity: number; // 0..1, sağlayıcı-normalize
  windSpeed: number;              // m/s
  temperatureC: number;
  observedAt: number;             // epoch ms
  source: string;                 // dürüstlük etiketi için (örn. sağlayıcı adı)
}
```

Sözleşme maddeleri (öneri):

- **Bayatlık:** `observedAt` + azami yaş (örn. 30–60 dk; kesin değer ürün kararıyla sabitlenir) aşıldıysa profil takvime düşer. Bayat veri "şu an" diye sunulmaz.
- **Öncelik kuralı (öneri):** Canlı hava, yalnızca `particle/palette/density` alanlarını ezer; mevsim/faz etiketi takvimden kalır. Örn. yazın yağmur → parçacık `rain`; kışın açık gece → `snow` yerine soluk `mote`. Tam öncelik matrisi uygulama öncesi ayrıca sabitlenmelidir.
- **Etiket dürüstlüğü:** Hava durumu gösteriliyorsa panel kaynağı ve tazeliği belirtir; mevcut "dekoratif" rozetinin hava durumundan ne zaman ayrılacağı ürün kararıyla netleştirilir.

### e.3 Bu bölümde doğacak iş kalemleri

1. **Yeni parçacık sözlüğü:** `AmbientParticle`'a `rain` (ve olasılıkla `fog`) eklenmesi; `particleFor` zincirinin hava durumu dalıyla genişlemesi veya kayıt tablosu (strategy map) desenine geçişi. Bu, Bölüm 2'de yeni çizim stratejileri gerektirir (bkz. 02 §e).
2. **Yeni paletler:** Yağmur/fırtına/sis tonları için `PALETTES`'e paralel kayıtlar; `summer-night` benzeri tekil durum paleti deseninin genelleşmesi ("durum paleti" seçimi fonksiyona taşınabilir).
3. **Astronomik faz seçeneği:** İsteğe bağlı konum + gün doğumu/batımı verisiyle 5/8/17/20 sabitlerinin yerini alacak hesap — ancak konum izni yeni bir ürün/gizlilik kararıdır; motor tarafında yalnızca girdi zarfı genişler, izin akışı bu bölüme girmez.
4. **Vurgu eşlemesi:** `accentFor`'a `rain/storm` dalları (ses sentezi kısmı ilgili bölümde speklenir; burada yalnızca eşleme sözleşmesi).
5. **Yoğunluk haritalama:** Kesikli `{0.45..1.1}` kümesinin, yağış şiddetiyle sürekli veya genişletilmiş kesikli kümeyle eşlenmesi; alt/üst sınır değişmezlerinin yeniden beyanı ve testlerin kesin değerleri sabitleyecek şekilde güncellenmesi (a.10 boşluklarının kapatılmasıyla birlikte).
6. **Test matrisi:** 4 mevsim × 4 faz × N hava durumu kombinasyonunda patlama riski vardır; öneri, "takvim varsayılanı × hava durumu ezmesi"nin çarpımsal değil öncelik kuralıyla test edilmesidir (property testleri dahil).

---

## (f) Kabul kriterleri

### f.1 Mevcut davranışın korunması

- [ ] 12 ayın kuzey eşlemesi ve güney karşıtlığı a.3 tablosuyla aynıdır.
- [ ] Faz sınırları yarım açık aralıklarla a.4 gibidir (04:59/05:00, 07:59/08:00, 16:59/17:00, 19:59/20:00 örnekleri doğru döner).
- [ ] a.6 matrisi 16 hücrenin tamamında (parçacık, vurgu, yoğunluk, palet) kodla aynıdır.
- [ ] a.7'deki 5 paletin üç alanı da bire bir aynı dizgelerdir.
- [ ] Yoğunluk her profilde `[0.45, 1.1]` aralığındadır ve değer kümesi `{0.45, 0.6, 0.85, 0.9, 1.1}` dışına çıkmaz.
- [ ] 12 etiket anahtarı 4 dilde çözülür; `seasonLabelKey`/`phaseLabelKey` kalıpları değişmez.
- [ ] `season.ts` içinde ağ, konum veya depolama erişimi yoktur; fonksiyonlar saf kalır.
- [ ] Mevcut 14 test (`season.test.ts`) değişmeden geçer.

### f.2 Sıradaki değişiklikte kapatılması beklenenler (bilinen borç)

- [ ] Yoğunluk testleri kesin değerleri sabitler (aralık denetiminden tam eşleme tablosuna).
- [ ] `dawn/dusk` sütunları ve ilkbahar/sonbahar gece vurgusu testle örneklenir.
- [ ] D1-1: `season.ts:32` yorumundaki "(0.4–1.1)" ifadesi gerçek kümeyle eşitlenir.

### f.3 Gerçek hava durumu fazına geçiş kapısı (bu görevde uygulanmaz)

- [ ] Öncelik kuralı ve bayatlık süresi ürün kararıyla yazılıdır.
- [ ] Hava durumu zarfı sağlayıcıdan bağımsızdır; motor saf kalır.
- [ ] Yeni parçacık/palet/vurgu değerleri için Bölüm 2 çizim sözleşmesi ve çeviri anahtarları hazırdır.
- [ ] Konum izni gerekiyorsa aydınlatılmış onam, reddetme yedeği (takvim modu) ve veri saklama politikası ayrı belgeye bağlanmıştır.
