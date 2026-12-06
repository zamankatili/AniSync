# Bölüm 4 — Tercih deposu, kontrol paneli UX ve i18n

> **Durum:** Uygulanmış davranışın implementation-ready spesifikasyonu. Ana plan:
> `docs/seasonal-ambience.md` §2 (üç mod), §7 (erişilebilirlik), §9–§10
> (dürüstlük, gizlilik, dosya haritası). Özellik commit `59fcbcc`.
>
> **Kapsam dışı:** mevsim/faz motoru (Bölüm 1), parçacık çizimi (Bölüm 2),
> sentez ve vurgu saati ayrıntısı (Bölüm 3: `03-audio-and-schedule.md`).
> Bu bölüm ses kilidini yalnızca panelin gösterdiği/çağırdığı ölçüde ele alır.

Bu bölüm üç dosyayı sözleşme düzeyinde sabitler:

1. `src/store/useAmbienceStore.ts` ( (+ testi) ) — `mode` + `hemisphere`
   tercihi ve `localStorage` çözümlemesi.
2. `src/components/AmbienceControl.tsx` — masaüstü popover + mobil inline panel.
3. `src/i18nProductPass.ts` — ambiyans anahtarlarının tek kaynağı
   (38 anahtar × 4 dil).

---

## (a) Mevcut durum

### A.1 Depo (`useAmbienceStore`)

`src/store/useAmbienceStore.ts` (1–109), Zustand ile elle kalıcılaştırılan
sade bir depo uygular (zustand/persist middleware **kullanılmaz**):

- Modül yüklenirken `loadInitial()` bir kez çalışır (satır 75–94): sunucu
  ortamı (`window` yok) veya `localStorage` okuma hatası → varsayılan;
  aksi hâlde `resolveStoredAmbience` ham kaydı çözer.
- Setter'lar (`setMode`, `setHemisphere`, satır 99–108) önce
  `localStorage`'a yazar (`persist`), sonra Zustand durumunu günceller.
  Yazma hatası (gizli mod, kota) yutulur; bellek içi tercih yine geçerli olur.
- Tip korumaları (`isMode`, `isHemisphere`, satır 41–45) çalışma zamanında
  gelen geçersiz değeri sessizce reddeder (setter no-op olur).
- Depoda **ses** tutulmaz: bilinçli ürün kararı (satır 15–18) — tüm uygulama
  tek genel ses tercihine (`useSoundStore`) uyar. Paneldeki ses düğmesi bu
  nedenle doğrudan `useSoundStore`'a bağlıdır (A.3).
- Depoda rota, profil, panel açıklığı veya hareket azaltma durumu
  tutulmaz; bunların hepsi türetilir/görüntülenir.

### A.2 Panel bileşeni (`AmbienceControl`)

Dosya iki bileşenden oluşur:

- `AmbiencePanel` (satır 78–263): Sunumu yapan saf panel. Girdileri
  `PanelProps` (satır 66–76): `t` çeviri işlevi, `profile`, `mode`,
  `soundEnabled`, `reducedMotion`, `paused` ve üç geri çağırma
  (`onModeChange`, `onHemisphereChange`, `onToggleSound`).
- `AmbienceControl` (satır 265–401): Depoları okur, işleyicileri kurar,
  iki yerleşimden birini seçer.

**Yerleşimler:**

| Yerleşim | Montaj noktası | Davranış |
| --- | --- | --- |
| `popover` (varsayılan) | `src/components/Layout.tsx:555` — üst çubukta tema değiştiricisi ile dil menüsü arasında | İkon düğmesi (mevsim simgesi + xl altında gizlenen mevsim etiketi + chevron) ve sağa yaslı mutlak konumlu `role="dialog"` panel; genişlik 21rem, `max-w: calc(100vw - 1rem)`, kenarlık rengi profil vurgusundan |
| `inline` | `Layout.tsx:828–833` — mobil "Daha fazla" alt sayfasının içinde | Doğrudan `section` içinde panel; aç/kapa düğmesi yoktur |

Panel içeriği baştan sona (satır 100–260):

1. Başlık satırı: mevsim simgesi + `ambience_title` + "Dekoratif" rozeti
   (`ambience_badge`).
2. Alt başlık: kapsam notu (`ambience_subtitle` — "hava durumu veya canlı
   veri kullanmaz").
3. "Şu an" kartı: profil vurgu renginde örnek kutu, `ambience_now`
   (`{{season}} · {{phase}}` ara değerleriyle), altında vurgu simgesi +
   vurgu etiketi.
4. Katman seçimi: üç düğmeden oluşan grup (`off`/`calm`/`full`), altında
   seçili modun açıklaması (`ambience_mode_*_desc`).
5. Yarımküre seçimi: iki düğme (`north`/`south`), altında konum notu
   (`ambience_hemisphere_note`).
6. Ses bölümü: ses durumu simgesi ve metni (`ambience_sound_on/off`), notu
   (`ambience_sound_note`), açık/kapalı duruma göre tek geniş düğme
   ("Genel sesi aç" / "Genel sesi kapat").
7. Sıklık satırı: saat simgesi + `ambience_cadence_label` +
   `ambience_cadence_value` (sayı `accentCadenceMinutes(profile.accent)`,
   Bölüm 3'teki taban dakikasını gösterir).
8. Koşullu notlar: hareket azaltma açıkken sarı çizgili not
   (`ambience_reduced_motion`), duraklatılan rotada pembe çizgili not
   (`ambience_paused_route`) ve her zaman dekoratif kapsam notu
   (`ambience_decorative_note`).

Simgeler: mevsim başına `SEASON_ICON` (satır 48–53: ilkbahar `Flower2`,
yaz `Sun`, sonbahar `Leaf`, kış `Snowflake`); vurgu başına `ACCENT_ICON`
(satır 55–60: kuş `Bird`, cırcır `Moon`, rüzgâr `Wind`, kar sessizliği
`Snowflake`).

### A.3 Olay işleyicileri ve köprüler

- **Mod/yarımküre değişimi** (satır 316–324): depo setter'ı çağrılır,
  ardından `playUiTap()` çalınır. Genel ses kapalıysa dokunuş sesi
  `currentSfxLevel() = 0` kapısından sessizce çıkar; panelde ses kapalıyken
  mod değiştiren kullanıcı hiçbir şey duymaz (istenen davranış).
- **Ses açma** (satır 326–337): Önce mevcut durum `getState()` ile okunur,
  `setEnabled(true)` kalıcılaştırılır; sonra `getSoundContext()` ile context
  başlatılır/resume edilir ve tek bir UI dokunuşu çalınır. Bu tıklama aynı
  zamanda Bölüm 3'teki kullanıcı aktivasyonu kilidini de açar
  (pointerdown önce gelir). **Dikkat:** Ses açma bir vurgu "önizlemesi"
  çalmaz; duyulan tek ses kısa UI dokunuşudur.
- **Ses kapatma:** `setEnabled(false)` sonrası `stopAmbientAudio()` ile
  çalan vurgu kesilir. Hook tarafında `audioActive` false olacağı için
  effect temizliği de aynı durdurmayı tekrarlar (idempotent, Bölüm 3 B.5).

Yarımküre düğmeleri seçili durumu `profile.hemisphere` üzerinden çizer
(satır 176); profil bu girdiden türetildiği için sonuç depodaki değerle
aynıdır, ancak dolaylı bir okumadır (D4-6).

### A.4 Profilin paneldeki kopyası ve tazeleme

Panel, `useSeasonalAmbience` hook'unun profilini **kullanmaz**; kendi
`now` durumunu tutar (satır 280) ve `getAmbienceProfile(now, hemisphere)`
hesabını `useMemo` ile yinelenir (satır 287). Tazeleme yalnızca 60 sn'lik
bir aralıkla yapılır (satır 291–294) ve bileşen monte edildiği sürece
(popover kapalıyken de) çalışır. Hook'un aksine görünürlük dönüşünde
anında tazeleme **yoktur** (D4-5).

### A.5 Ana planla farklar (discrepancy kaydı)

#### D4-1 — Popover, rotadan dönünce kendiliğinden yeniden açılabilir

Kod (satır 279–285): `openPath` durumuna yalnızca açılış rotası yazılır;
`open = openPath === location.pathname`. A rotasında açılıp B'ye gidilirse
panel kapanmış **görünür** ama `openPath` A'da kalır; B → A dönüşünde panel
tıklamasız yeniden açılır. Ana plan §7 "rota değişiminde kendiliğinden
kapanır" der; gözlemlenen davranış "başka rotada gizlenir, aynı rotaya
dönüşte geri gelir" olur. Beklenen düzeltme (spek): rota değişiminde
`openPath`'in de sıfırlanması.

#### D4-2 — Sıklık ve ses satırları koşulsuz gösterilir

Sıklık satırı (satır 236–244) ve ses durumu metni, mod `off` iken,
duraklatılan rotada iken veya ses kilitliyken de ("kapalı" genel durumu
doğru olsa bile) gösterilir. `off` modunda panel "`{{minutes}} dakikada
bir`" der; oysa hiç zamanlayıcı kurulmaz (Bölüm 3 A.3). Bilgi **yapılandırma
değeri** olarak doğru, **etkin durum** olarak yanıltıcıdır. Benzer şekilde
ses açıkken bile `off`/duraklatılan rotada vurgu çalmaz; panel bunu ses
bölümünde söylemez (yalnızca rota notu vardır). Çözüm önerisi E.2.

#### D4-3 — Inline varyantta çift bölüm etiketi

`Layout.tsx:828–833` inline kontrolü bir `<section aria-label={ambience_title}>`
içine sarar; `AmbienceControl` inline dalı da aynı etiketi taşıyan kendi
`<section>`'ını çizer (satır 355–361). Sonuç: iç içe iki eşdeğer etiketli
landmark. Ekran okuyucuda tekrar duyulur; tek etikette birleştirilmelidir.

#### D4-4 — Tetik düğmesinin 44 px sözleşmesi dolaylıdır

Ana plan §7 "tüm düğmeler en az 44×44 px (`touch-target`/`min-h-[44px]`)".
Tetik düğmesinde `h-10` (40 px) + `md:h-12` (48 px) vardır (satır 375);
44 px alt sınırı düğmeye özgü `.touch-target { min-width/min-height: 44px }`
kuralından (`src/index.css:49–55`) gelir. Etkin yükseklik ≥44 px ve genişlik
≥44 px olsa da sözleşme kırılgan bir önceliğe (height vs min-height)
dayanır. Diğer panel düğmeleri açıkça `min-h-[44px]` taşır
(satır 149, 184, 220, 229).

#### D4-5 — Panel profili 60 sn'ye kadar bayat olabilir

Yorum satırı (satır 290) "panel açıkken bayatlamasın" der; uygulama
yalnızca 60 sn'lik aralıktır. Faz sınırında (örn. 19:59 → 20:00) panel,
sınırdan 59 sn sonraya kadar eski fazı gösterebilir. Hook tarafı dönüşte
anında tazeler ama panel bunu yapmaz. Popover her açılışta `now`'u
tazelemelidir (E.3).

#### D4-6 — TODO'daki anahtar sayısı

Ana plan §10 ve kod 38 anahtar × 4 dil ile uyumludur (B.4'te sayıldı);
ancak `TODO.md` satır 7 "37 anahtar × 4 dil" yazar. TODO güncellenmelidir.
Ayrıca panel prop tipinde yarımküre callback'i
`'north' | 'south'` literal birliğiyle yazılmıştır (satır 74);
`AmbienceHemisphere` tipi kullanılmaz. İşlevsel fark yoktur.

#### D4-7 — Literals-only i18n kapısının dinamik anahtar açığı

`src/i18n/locales/locales.test.ts:74–91`, yalnızca literal `t('...')`
çağrılarını tarar. Paneldeki 17 dinamik anahtar (B.4) bu kapıdan geçmez;
mevsim/faz/vurgu anahtarları `season.test.ts:127–156` ile ayrıca kilitlidir,
fakat **mod (3) ve yarımküre (2)** dinamik anahtarlarının varlığı hiçbir
test tarafından açıkça doğrulanmaz (parite testi yalnızca biri İngilizce'de
varsa diğer dillerde olmasını ister). Açık envanter testi önerilir (F4.3).

#### D4-8 — Notların koşulsuz birlikteliği

Hareket azaltma notu, mod `off` (hiç ton da yokken) veya `calm` (parçacık
zaten yokken) iken de gösterilir (satır 247–251). Metin "parçacıklar
kapalı, yalnızca sabit ton gösteriliyor" dediğinden `off` durumda metin
fiilen yanlıştır. Aynı şekilde duraklatılan rota notu `off` modunda da
görünür. Notlar koşula değil yalnızca bayraklara bağlanmalıdır (E.2).

---

## (b) Sözleşmeler

### B.1 Depo tipleri ve sabitleri

Kaynak: `useAmbienceStore.ts:23–69`.

| Öğe | Değer / tip | Not |
| --- | --- | --- |
| Depo anahtarı | `'anisync_ambience'` (satır 23) | Sürüm eki yoktur (bkz. Riskler) |
| `AMBIENCE_MODES` | `['off', 'calm', 'full'] as const` | Sıralama paneldeki düğme sırasıyla aynıdır |
| `AmbienceMode` | `(typeof AMBIENCE_MODES)[number]` | `'off' \| 'calm' \| 'full'` |
| `AMBIENCE_HEMISPHERES` | `['north', 'south'] as const` | |
| `AmbienceHemisphere` | `(typeof AMBIENCE_HEMISPHERES)[number]` | `season.ts`'teki `Hemisphere` tipiyle aynı literaller, ayrı tip |
| `AmbiencePreference` | `{ mode: AmbienceMode, hemisphere: AmbienceHemisphere }` | Kalıcı biçimin ta kendisi |
| `DEFAULT_AMBIENCE` | `{ mode: 'calm', hemisphere: 'north' }` | `readonly`/donuk değildir; çözümleyici kopya döndürür |
| `MODE_ORDER` (panel) | `['off', 'calm', 'full']` (AmbienceControl:64) | Depodan bağımsız ikinci bir sıralama kopyası |

Üç modun ürün anlamı (ana plan §2):

| Mod | Sabit ton | Parçacık | Vurgu sesi (genel ses açık + kilit açıksa) |
| --- | --- | --- | --- |
| `off` | Yok | Yok | Yok (zamanlayıcı da yok) |
| `calm` (varsayılan) | Var | Yok | Var |
| `full` | Var | Var (kapılar uygunsa) | Var |

### B.2 Depolama biçimi ve fail-closed çözümleme

Yazılan JSON birebir şudur (sürüm/envelope alanı yoktur):

```json
{"mode":"calm","hemisphere":"north"}
```

`resolveStoredAmbience(raw)` (satır 54–68) sözleşmesi:

| Ham girdi | Sonuç | Kural |
| --- | --- | --- |
| `null` veya `''` | `calm` + `north` | Satır 55 erken dönüşü |
| Bozuk JSON (`'{not json'`) | `calm` + `north` | Satır 65–67 catch |
| `'null'` (JSON null) | `calm` + `north` | `parsed?.mode` tanımsız → varsayılan |
| Bilinmeyen mod (`"party"`, `true`) | `mode=calm` | Asla `full`'a yükseltilmez |
| Bilinmeyen yarımküre (`"mars"`, `42`) | `hemisphere=north` | Bağımsız geri düşüş |
| Kısmen geçerli (örn. mod geçerli, yarımküre bozuk) | Geçerli alan korunur, bozuk alan varsayılana düşer | Alan bazlı bağımsız çözümleme |
| `{mode:'full', hemisphere:'south'}` | Aynen | Açık seçim her zaman saygı görür |

Setter sözleşmesi:

- Geçersiz çalışma zamanı değeri → sessiz no-op, kalıcılaştırmaz
  (satır 100, 105). UI tipli olduğundan pratikte ulaşılamaz; savunma amaçlıdır.
- Çıplak yanlış yazma (`localStorage` istisnası) → bellek durumu yine geçerli,
  yalnızca kalıcılık kaybolur (satır 85–92).

Genel ses tercihiyle (Bölüm 3 B.3) birlikte okunduğunda sistem fail-closed
çalışır: bozuk kayıt hareket (`full`) veya ses (`enabled:true`) üretmez.

### B.3 Panel bileşeni sözleşmesi

**Prop'lar:** `AmbienceControlProps { variant?: 'popover' | 'inline' }`
(satır 265–267). Varsayılan `popover`. `Layout` her iki montajda da ayrı
örnekler tutar; durum (özellikle `openPath`) örnek başına ayrıdır, tercih
durumu depolar üzerinden paylaşılır.

**Aç/kapa sözleşmesi:**

| Olay | Davranış (kod) |
| --- | --- |
| Tetik tıklaması | `openPath` ↔ `null`/pathname geçişi (satır 370) |
| Dışarıda `mousedown` | Kapatır (yalnızca popover + açıkken; satır 296–314) |
| `Escape` tuşu | Kapatır |
| Rota değişimi | Görünüşte kapanır; `openPath` korunur → aynı rotaya dönüşte yeniden açılır (D4-1) |
| Kaydırma / odak değişimi / boyut değişimi | Kapanmaz; panel mutlak konumu korur |

**ARIA sözleşmesi:**

- Tetik: `aria-haspopup="dialog"`, `aria-expanded=open`,
  `aria-label = ambience_open` (ayarlar adı), `title = ambience_title`
  (satır 371–374).
- Panel: `role="dialog"`, `aria-label = ambience_title` (satır 390–393);
  `aria-modal` yoktur (modal olmayan iletişim kutusu; odak tuzağı yok).
- Mod ve yarımküre grupları: `role="group"` + `aria-label` (satır 139, 170–174).
- Düğmeler: `aria-pressed` seçili durumda (satır 146, 181); seçili mod
  düğmesinde görsel `Check` simgesi (ekran okuyucuya kapalı, `aria-hidden`).
- Simgelerin tümü dekoratiftir (`aria-hidden="true"`); metin etiketleri
  düğme adını taşır.

**Ölçü sözleşmesi:**

- Panel düğmeleri: `min-h-[44px]` (mod/yarımküre/ses düğmeleri).
- Tetik: `.touch-target` ile ≥44×44 px; `md:` üstü 48 px yükseklik
  (`h-10`/`md:h-12`, bkz. D4-4).
- Popover genişliği 21rem (336 px), üst sınırı `calc(100vw - 1rem)`.

**Katman sözleşmesi (panelin gösterdiği durum):** Panelin kendisi
`html[data-ambience]` özniteliğini yazmaz; bunu `SeasonalAmbience` yapar:
değer `<mevsim>-<faz>-<mod>` (+ `prefers-reduced-motion` ise `-reduced`),
`off`/duraklatılan rotada öznitelik silinir
(`SeasonalAmbience.tsx:187–199`). Ürün kuralı: öznitelik yalnızca QA içindir,
panel açıkken veya kişisel veri taşırken kullanılmaz.

### B.4 i18n envanteri — 38 anahtar, AmbienceControl'ün tamamı

Kaynak: `src/i18nProductPass.ts`. Ambiyans anahtarları yalnızca bu dosyada
tanımlıdır; `src/i18n/locales/{tr,en,ja,fr}.ts` dosyalarında ambiyans
anahtarı yoktur. Dil blokları: TR satır 101–143, EN 357–399, JA 613–655,
FR 869–912. Dosyada `ambience_*:` kalıbına uyan **152 tanım = 38 × 4 dil**
vardır ve dört dilde anahtar kümeleri birebir aynıdır (ana plan §10 doğru;
`TODO.md` 37 der, bkz. D4-6). Anahtarlar `src/i18n.ts:35` üzerinden
birleştirme sırasının sonunda eklenir (diğer kaynaklarla çakışmaz).

#### B.4.1 — Literal (statik) çağrılar: 21 farklı anahtar

26 literal `t('...')` çağrı yerinde geçen 21 farklı anahtar
(tekrarlananlar: `ambience_title` 4, `ambience_mode_label` 2,
`ambience_hemisphere` 2 kez):

| # | Anahtar | Kullanım yeri (AmbienceControl) |
| --- | --- | --- |
| 1 | `ambience_title` | 104 (başlık), 356 (inline `section` etiketi), 374 (`title` özniteliği), 392 (dialog etiketi) |
| 2 | `ambience_open` | 373 (tetik `aria-label`) |
| 3 | `ambience_badge` | 107 ("Dekoratif" rozeti) |
| 4 | `ambience_subtitle` | 112 |
| 5 | `ambience_now` | 123 — ara değerler: `{{season}}`, `{{phase}}` |
| 6 | `ambience_mode_label` | 137 (bölüm etiketi), 139 (grup `aria-label`) |
| 7 | `ambience_mode_off_desc` | 94 |
| 8 | `ambience_mode_calm_desc` | 96 |
| 9 | `ambience_mode_full_desc` | 97 |
| 10 | `ambience_hemisphere` | 168 (bölüm etiketi), 173 (grup `aria-label`) |
| 11 | `ambience_hemisphere_note` | 196 |
| 12 | `ambience_sound_on` | 209 |
| 13 | `ambience_sound_off` | 209 |
| 14 | `ambience_sound_note` | 212 |
| 15 | `ambience_sound_enable` | 222 |
| 16 | `ambience_sound_disable` | 231 |
| 17 | `ambience_cadence_label` | 239 |
| 18 | `ambience_cadence_value` | 240 — ara değer: `{{minutes}}` |
| 19 | `ambience_reduced_motion` | 249 |
| 20 | `ambience_paused_route` | 254 |
| 21 | `ambience_decorative_note` | 258 |

#### B.4.2 — Dinamik şablonlar: 17 anahtara açılan 5 kalıp (6 çağrı yeri)

| Şablon (çağrı yeri) | Açılım | Sayı |
| --- | --- | --- |
| `` t(`ambience_mode_${candidate}`) `` (156), adaylar `MODE_ORDER` (64) | `ambience_mode_off`, `ambience_mode_calm`, `ambience_mode_full` | 3 |
| `` t(`ambience_hemisphere_${candidate}`) `` (190) | `ambience_hemisphere_north`, `ambience_hemisphere_south` | 2 |
| `accentLabelKey(accent)` (62 → 130) | `ambience_accent_birds`, `ambience_accent_crickets`, `ambience_accent_wind`, `ambience_accent_hush` | 4 |
| `seasonLabelKey(season)` (season.ts:130 → 124, 380) | `ambience_season_spring/summer/autumn/winter` | 4 |
| `phaseLabelKey(phase)` (season.ts:131 → 125) | `ambience_phase_dawn/day/dusk/night` | 4 |
| **Toplam dinamik** | | **17** |

**Sonuç: `AmbienceControl` katalogdaki 38 anahtarın tamamını kullanır**
(21 literal + 17 dinamik genişlemesi); tanımsız/ölü ambiyans anahtarı yoktur.
Zamanın herhangi bir anında mevsim/faz/vurgu anahtarlarının alt kümesi
görünür; tamamı yıl ve gün döngüsünde erişilebilirdir.

Tercüme sözleşmesi notları:

- Ara değerler `{{season}}`, `{{phase}}`, `{{minutes}}` her dilde aynı
  yer tutucularla yazılmıştır (örn. TR `ambience_now: 'Şu an: {{season}} · {{phase}}'`).
- `season.test.ts:127–156` mevsim (4) + faz (4) + vurgu (4) anahtarlarının
  dört dilde de boş olmadığını doğrular; mod/yarımküre anahtarları için
  benzer açık test yoktur (D4-7).
- `locales.test.ts` birleştirilmiş pakette parite ve literal anahtar
  bütünlüğünü doğrular (satır 53–91); dinamik şablonlar bu ağın dışındadır.

### B.5 Genel ses tercihi sözleşmesi (panelin kullandığı kısım)

Ayrıntı Bölüm 3 B.3. Panel açısından ilgili olanlar:

- Anahtar `anisync_sfx_settings`; varsayılan kapalı. Panel hiçbir zaman
  ambiyansa özel ses durumu tutmaz.
- "Genel sesi aç/kapat" düğmeleri global tercihi değiştirir; etki alanı
  feed çanı, hatırlatıcı, Life Sim ve ambiyansı kapsar. Etiket bunu açıkça
  söyler (`ambience_sound_on/off` metinleri).
- Ses seviyesi (volume) panelde **gösterilmez/değiştirilmez**; ambiyans
  vurguları `currentSfxLevel()` canlı okumasıyla ölçeklenir.

---

## (c) Kenar durumları

### C.1 Tercih yükleme

| Senaryo | Davranış |
| --- | --- |
| İlk ziyaret (`localStorage` boş) | `calm` + `north`; ton görünür (sayfa düzeninde), parçacık yok, ses yok. Panel `full` seçili görünmez. |
| Bozuk/kısmen geçerli kayıt | B.2 tablosu; asla `full`'a yükselme yok |
| Gizli mod / depolama kapalı | Varsayılan kalıcı olmaz; oturum boyunca seçimler bellekte yaşar, yenilemede kaybolur |
| Sunucu tarafı render | Varsayılanlar; istemci ilk yüklemesinde kayıtla değiştirilir (hidrasyon uyumsuzluğu panelde kilit davranışı üretmez) |
| İki sekme açık | Her sekme kendi bellek durumunu taşır (Bölüm 4 genelinde senkron yoktur); bir sekmede `full` seçilirse diğer sekme yenilenene dek eski modda kalır. Kalıcı anahtar ortak olduğundan yenileme uzlaştırır. |
| Depo anahtarındaki gelecek sürüm kaydı | Sürüm alanı olmadığından yeni alanlar yok sayılır; bilinmeyen mod değerleri sessizce `calm`'a düşer |

### C.2 Panel durumu ve rota etkileşimi

- Popover açıkken rota değişimi paneli gizler ancak D4-1'deki gibi dönüşte
  geri getirir. Sorgu/parça (query/hash) değişimi `pathname`'e bakılmadığından
  paneli kapatmaz.
- Duraklatılan rotada panel yine de açılabilir ve tüm kontroller çalışır;
  katman/ses üretilmez, pembe not görünür (bkz. D4-2/D4-8).
- Mod `off` iken popover tetik düğmesi hâlâ üst çubuktadır (mevsim simgesi +
  profil kenarlığı); paneldeki mod açıklaması "Hiçbir katman gösterilmez"
  olur. Ana plan §12.1–3 bu davranışı doğrular.
- Mobil "Daha fazla" sayfasında (inline) panel modal iletişim kutusunun
  (Layout `role="dialog" aria-modal="true"`) içindedir; popover'a özgü
  dış-tıklama/Escape dinleyicileri inline'da yoktur — sayfa kapatma üst
  çubuğun işidir. İki varyant aynı anda monte edilebilir (üst çubuk popover'ı
  + sayfada inline); yazımlar depolar üzerinden anında senkronlaşır,
  popover açıklığı senkronlaşmaz (örnek başına durum).
- Panel açıkken dil değiştirilirse tüm metinler canlı güncellenir
  (`useAppTranslation` re-render'ı); `now` tazelemez.

### C.3 Görünürlük, saat ve tazeleme

- Sekme gizlenirken popover açık kalırsa dönüşte açık bulunur; profil
  en geç bir sonraki 60 sn aralığında tazelenir (D4-5).
- Panel kapalıyken 60 sn aralığı üst çubukta her zaman çalışan ikinci bir
  aralığı doğurur (hook'unkinden bağımsız). Maliyeti dakikalık tek
  `setNow` + `useMemo` hesabıdır; bilinçli kabul edilebilir, ancak
  yalnızca açıkken tazeleme seçeneği E.3'tedir.

### C.4 Ses kilidiyle etkileşim (panel tarafı)

- Panel, Bölüm 3'teki kullanıcı aktivasyonu kilidinin durumunu
  **göstermez**. Ses açıkken bile kilit açılmamışsa (ör. başka uygulamadan
  ses açılmış, bu sekmede henüz tıklama/tuş yok) vurgular sessizdir; panelde
  bu durumu açıklayacak bir not yoktur (ses durumu metni yalnızca genel
  tercihe bakar).
- "Genel sesi aç" tıklaması hem kilidi açar hem UI dokunuşu çalar
  (A.3). Ses zaten açıkken tıklama olmaz; kilit ilk etkileşimde açılır.
- Volume = 0 ve ses açık ise `getSoundContext()` yine çağrılır ancak
  dokunuş sessizdir; bağlam nesnesi boşuna açılır, sesi yine de
  `currentSfxLevel() = 0` nedeniyle çıkmaz. Zararsız ama not edilir.
- Ses kapatma hem hemen susturur hem de tercih kalıcılaşır; yenileme
  sonrası da kapalıdır (sürpriz çan yok).

### C.5 Erişilebilirlik ve dar ekranlar

- **Klavye:** Tetik ve tüm panel düğmeleri doğal odaklanabilirliktedir.
  Popover odak yönetimi yoktur: açılışta odak panele taşınmaz, kapatışta
  odağın geri dönüşü yönetilmez, panel açıkken sekme arka plan içeriğine
  dolaşabilir (modal olmayan dialog için kabul edilebilir; ana plan da
  odak tuzağı vadetmez). `Escape` ve dış `mousedown` ile kapanış vardır;
  dokunmatik dış dokunuşlar `mousedown` sentezine dayanır (bkz. Riskler).
- **Ekran okuyucu:** Grup etiketleri, `aria-pressed`, dialog etiketi ve
  tetik etiketi B.3'teki gibidir. Seçili modun `Check` simgesi gizlidir —
  durum yalnızca `aria-pressed` ile iletilir.
- **Dar ekran:** Popover 336 px ve `calc(100vw − 1rem)` üst sınırıyla
  390 px'te sığar (ana plan §12.9). Çok darda (≤320 px) mod düğmeleri
  üç sütuna sıkışır; etiketler `truncate` ile budanabilir — özellikle FR/JA
  uzun karşılıkları görsel doğrulama ister (F4.4).
- **Büyük metin / yakınlaştırma:** Düğmeler en az 44 px yükseklik taşır;
  metin taşması `truncate` ile sınırlandırılır, düğme büyütülmez. Panel
  yüksekliği açıldığında ekran yüksekliğini aşarsa kendi kaydırıcısı
  yoktur; masaüstünde sayfa kaydırılabilir, mobilde inline sayfa kayar.
  Popover'da uzun içerik (tüm notlar açıkken) küçük yükseklikte
  taşma riski taşır (F4.4 ile doğrulanmalı).
- **Renk:** Seçili durum yalnızca renk + simge ile değil `aria-pressed` ile
  de bildirilir; profil vurgu rengi kenarlık/örnek kutuda kullanılır, metin
  kontrastı ana temaya emanettir.

### C.6 i18n kenar durumları

- Dil, `useAppTranslation` üzerinden oturum içi değiştirilir; tercih edilen
  dil ayrı bir depoda tutulur (bu bölümün konusu değildir). Panel metinleri
  anında yeni dile döner ama mod/yarımküre seçimleri değişmez.
- Eksik dinamik anahtar (ör. yeni bir mod eklenir ve `ambience_mode_x`
  unutulur) literal kapıda yakalanmaz (D4-7); UI ham anahtarı gösterir.
- `{{minutes}}` ara değeri sayı olarak verilir; sayısallaştırma dile göre
  değişmez (örn. JA'da da Batı rakamları).

---

## (d) Riskler

| # | Risk | Etki | Azaltma / öneri |
| --- | --- | --- | --- |
| R4-1 | D4-1 geri açılır popover | Kullanıcı dönüşte istemsiz açık panel görür | Rota değişiminde `openPath=null` (E.3) |
| R4-2 | D4-2/D4-8 koşulsuz satır/notlar | `off` modunda yanıltıcı sıklık/ses/hareket metni; güven kaybı | E.2 etkin-durum satırı |
| R4-3 | `mousedown`-only dış tıklama | Bazı dokunmatik senaryolarda gecikmeli/kapanmayan panel | `pointerdown`'a geçiş önerisi (E.3) |
| R4-4 | Odak yönetimi yokluğu | Klavye kullanıcısı arka planı dolaşır; kapatış sonrası odak belirsizliği | E.3 (odak geri dönüşü) |
| R4-5 | Depo sürümsüz anahtar | Gelecekte alan eklenirse eski kayıtlarla uyumsuzluk/sessiz düşüş | Sürüm zarfı + taşıma planı (E.4) |
| R4-6 | Sekmeler arası senkron yok | İki sekmede farklı mod/ses görünümü; tutarsızlık hissi | `storage` olayı dinleyicisi (E.4) |
| R4-7 | Dinamik i18n anahtar kapısı açığı (D4-7) | Eksik çeviri sessizce ham anahtar gösterir | Envanter testi (F4.3) |
| R4-8 | `h-10` + `min-h` dolaylılığı (D4-4) | CSS öncelik değişirse 44 px sözleşmesi bozulur | Açık `min-h-[44px]` (E.3) |
| R4-9 | Panel profili bayatlığı (D4-5) | Faz sınırında yanlış "Şu an" bilgisi | Açılışta tazeleme (E.3) |
| R4-10 | `Translate` tipinin `string` anahtar kabul etmesi | Yanlış anahtar yazımı tip denetiminden kaçar | Literal tip daraltma adayı (E.5) |
| R4-11 | Çift 60 sn aralığı (hook + panel) | Önemsiz CPU; sessiz kapalıyken de sürer | Açıkken tazeleme ile giderilebilir |

Dürüstlük/gizlilik riski yoktur: panel konum izni istemez, hava/canlılık
iddiası taşımaz, analitik göndermez. Rozet ve kapsam notları B.4 anahtarlarıyla
her dilde görünür durumdadır.

---

## (e) Genişletme adayları (spek — uygulama bu belgenin kapsamı dışındadır)

### E.1 "Örnek çal" önizleme düğmesinin panel yerleşimi

Bölüm 3 E.2'deki sözleşmeyle birlikte uygulanmalıdır:

- Ses bölümünde, "Genel sesi aç/kapat" düğmesinin altında; yalnızca genel
  ses açık ve mod `off` değilken gösterilir.
- Yeni anahtarlar (4 dil): `ambience_sound_preview`, durumu göstermek için
  gerekirse `ambience_sound_preview_playing`.
- ≥44 px, çalma sırasında devre dışı, saat değişmez (Bölüm 3 E.2 şartı),
  panel/rota/sekmdeki kesintilerde `stopAmbientAudio()`.
- Panelin ses bölümündeki metin, önizlemenin zamanlanan vurgu olmadığını
  (saati kaydırmadığını) tek satırla belirtmelidir.

### E.2 Etkin durum satırı ve koşullu notlar

Panelin "**yapılandırma**" ile "**şu an geçerli durum**"u karıştırmasını
gidermek için tek bir özet satırı/durum listesi önerilir; örnek içerik
(koşullara göre üretilir):

- Katman: `off` ise "Katman kapalı"; duraklatılan rotada "Bu ekranda
  duraklatıldı".
- Parçacık: `full` + hareket azaltma açıkken mevcut not.
- Ses: kapalıysa mevcut düğme; açık ama kilitliyse "Çalmak için sayfada
  bir kez etkileşim gerekir"; `off`/duraklatıldı ise vurgu üretilmiyor
  bilgisi.
- Sıklık: `off`/duraklatılmış durumda gösterilmez ya da "yaklaşık X dakikada
  bir (sapmayla)" biçiminde eksiltilmiş gösterilir.

İlgili anahtarlar dört dilde büyütülmelidir; D4-2/D4-8 bu değişiklikle kapanır.

### E.3 Panel sağlamlaştırmaları

- Rota değişiminde `openPath` sıfırlanır (D4-1).
- Dış tıklama `mousedown` yerine `pointerdown` ile dinlenir (R4-3);
  `Escape` korunur.
- Açılışta odak ilk etkileşimli öğeye (veya panele) taşınır, kapanışta
  tetiğe döner; odak tuzağı modal olmadığından uygulanmaz.
- Her açılışta `now` tazelenir; aralık yalnızca popover açıkken veya inline
  monte iken tutulur (D4-5, R4-11).
- Tetik düğmesine açık `min-h-[44px]` eklenir (D4-4).
- Inline'daki çift bölüm etiketi tek `section`'a indirilir (D4-3).
- Mod/yarımküre grupları için APG radyo grubu semantiği değerlendirilir:
  mevcut `aria-pressed` sözleşmesi korunacaksa gerekçe belgelenmeli,
  radyoya geçilecekse `role="radiogroup"`/`radio` + ok tuşları ve
  roving tabindex ile birlikte gelir. Bu, mevcut sözleşmenin değiştirilmesi
  olduğundan ayrı ürün/erişilebilirlik kararı gerekir.

### E.4 Depo sürümlendirme ve sekmeler arası senkron

- **Sürüm zarfı (öneri):** Yeni anahtar `anisync_ambience_v1` ile
  `{"v":1,"mode":...,"hemisphere":...}` biçimi; açılışta eski anahtar
  okunup yeni biçime taşınır, eski anahtar yalnızca taşıma tamamlanana
  dek okunur. Sessiz alan düşürme davranışı korunmalıdır.
- **Senkron:** `window.addEventListener('storage', ...)` ile diğer
  sekmedeki yazımlar `resolveStoredAmbience`/`resolveStoredSound` aynı
  fail-closed çözümleyicilerden geçerek uygulanır; panel ve katman tek
  re-render ile güncellenir. Kendi sekmesinin yazımı olayı tetiklemez
  (tarayıcı davranışı), bu yüzden geri bildirim döngüsü yoktur.

### E.5 Tip güvenliği

- Paneldeki `Translate` tipinin anahtar parametresinin
  `Record<string,string>`'in anahtar birliğine daraltılması, dinamik
  anahtarlar için şablon tipine izin verecek şekilde yeniden tasarımı.
  D4-7'deki envanter testiyle birlikte düşünülmelidir.

---

## (f) Kabul kriterleri

### F.1 Mevcut sözleşmelerin regresyon kilitleri

- **F4.1** `useAmbienceStore.test.ts` (7 test) aynen geçer: ilk ziyaret,
  boş dize, bozuk JSON, `'null'`, açık `full+south`, açık `off`,
  bilinmeyen modun `full`'a yükselmemesi, bilinmeyen yarımkürede kuzey
  geri düşüşü.
- **F4.2** Alan bazlı bağımsız düşüş (B.2) ve kısmen geçerli kayıt için
  ek testler sözleşmeyi kilitler (örn. `{"mode":"party","hemisphere":"south"}`
  → `calm` + `south`).
- **F4.3** i18n envanter testi: B.4'teki 38 anahtarın dört dilde varlığı ve
  `AmbienceControl`'ün 5 dinamik şablonunun tüm genişlemeleri. Mevcut
  `locales.test.ts` parite + literal testi ve `season.test.ts` etiket
  testleri (12 anahtar) korunur.
- **F4.4** `npm test` koşusu temiz biter (kapsam: depo, mevsim, saat,
  locale paritesi).

### F.2 Davranış kabulü

- **F4.5** İlk ziyaret: ton görünür, parçacık yok, ses yok; panel "Sakin"
  seçili gösterir. Bozuk kayıtla aynı sonuç; asla kendiliğinden `full`.
- **F4.6** Mod geçişleri: `Hareketli` seçimi parçacıkları başlatır ve
  yenileme sonrası kalır; `Kapalı` katmanı ve `data-ambience`'i kaldırır;
  yarımküre değişimi mevsim etiketini (örn. Kasım: kuzey Sonbahar, güney
  İlkbahar) panelde ve tetik simgesinde günceller.
- **F4.7** Genel ses: Kapalıyken panel vurgu çalmaz. "Genel sesi aç" tek
  tıklamada kalıcılaştırır, UI dokunuşu çalar, düğme "Genel sesi kapat"
  olur; sonraki vurgular yalnızca saat geldiğinde duyulur. Kapatma
  çalan vurguyu keser ve tercihi kalıcılaştırır.
- **F4.8** Duraklatılan rotalarda (4 rota): katman yok, ses yok,
  `data-ambience` silinir; panelde duraklatma notu görünür. Benzer önekli
  rotalarda ambiyans sürer.
- **F4.9** Hareket azaltma açıkken parçacık yoktur ve panel gerekçeyi
  yazar; ses davranışı etkilenmez (kapılar açıksa vurgu sürebilir).
- **F4.10** Popover: `Escape` ve dış tıklama ile kapanır; rota değişimi
  paneli gizler. D4-1 düzeltilmişse A→B→A dönüşünde panel **kapalı**
  kalır; düzeltilmemişse bu fark belgelenmiş kabul edilir (istenmez).
- **F4.11** Ölçüler: Mod, yarımküre ve ses düğmeleri ≥44 px yükseklikte;
  tetik ≥44×44 px (D4-4 dahil). 320/360/390 px ve masaüstünde yatay taşma
  ve budanmış etiket yoktur.
- **F4.12** Dört dilde (TR/EN/JA/FR) panel metinleri tamdır, ham anahtar
  (`ambience_...`) görünmez, konsol temizdir.

### F.3 Klavye/ekran okuyucu kabulü

- **F4.13** Yalnızca klavyeyle: tetik görünür odak halkasıyla bulunabilir,
  panel açılabilir, mod/yarımküre/ses düğmeleri `aria-pressed` durumunu
  ekran okuyucuya iletir, `Escape` paneli kapatır.
- **F4.14** `role="dialog"` + `aria-label` ilişkisi ve grup etiketleri
  (`role="group"`) denetlenir; inline varyantta tek bölüm etiketi vardır
  (D4-1/D4-3 düzeltildiyse), yoksa fark açık kabul edilir.

### F.4 Bu belge kapsamındaki doküman bakımı

- D4-1, D4-2, D4-4, D4-5, D4-8'den herhangi biri düzeltilmeden ana plan
  §7 metni bu maddeler için "uyumlu" işaretlenmemelidir.
- `TODO.md`'deki anahtar sayısı (D4-6) 38 olarak güncellenmelidir.
- E.1 "örnek çal" uygulanırsa Bölüm 3 F.3 ile birlikte doğrulanmalıdır.
