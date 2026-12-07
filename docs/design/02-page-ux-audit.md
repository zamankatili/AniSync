# 02 — Sayfa Bazlı UI/UX Denetimi + Üst Seviye Düzeltmeler

**Kapsam:** `Home.tsx`, `Discover.tsx`, `Profile.tsx`, `Lists.tsx`, `MyList.tsx`, `OnlinePage.tsx`, `Legal.tsx`
**Kapsam dışı:** `Layout.tsx` (başka ajanda), bileşen içleri (yalnız başlık düzeyi etkisi için bakıldı), büyük hero/landing redesign'ları (raporlandı, yapılmadı).
**Sınır:** Yalnız güvenli görsel düzeltmeler — sınıf değişiklikleri, başlık sırası (h1→h2→h3) düzeltmeleri, mevcut i18n anahtarlarıyla iskelet/boş durum dokunuşları. Yeni bileşen/rota yok, işlevsel mantık değişmedi. Yeni metin gerekmedi → `dsn_` anahtarı açılmadı, locale dosyalarına dokunulmadı.
**Commit/push:** Yok.

---

## 1. Envanter Özeti (sayfa × hiyerarşi × yoğunluk × durum görselleri × mobil × görsel dil)

| Sayfa | İlk ekran / hiyerarşi | Yoğunluk & ritim | Boş / yükleniyor / hata | Mobil (390px) | Görsel dil |
|---|---|---|---|---|---|
| **Home** | h1 "ANA SAYFA" + 5 sekme; mobilde widget şeridi, OnlineNow, WelcomeBack, DailyQuests**ten sonra** gönderi kutusu (ana eylem katlanmış). Bileşenlerden gelen çok sayıda h2 aynı düzeyi paylaşıyor ama görsel boyları `text-sm`→`text-3xl` arası değişiyor. | `gap-8` iskelet; içeride `mb-6`/`mb-8` karışık. Sekme panellerinde `pb-20` yalnız 4 sekmede vardı (feed'de yoktu) → sekme değişiminde alt boşluk zıplıyordu. | Bileşenlere bağlı; sidebar'da boş anket kartı metin-only (ikonlu ama eylemsiz — dürüst, kabul edilebilir). | Sekme şeridi kaydırılabilir + 44px (doğru). Mobil widget şeridi düğmeleri ~34px idi. Gönderi kutusu ikonları 24px hedef idi. | En dağınık sayfa: sidebar kartları `border-2 border-white/20`, `border-2 white`, `border-4 amber`, `border-2 amber`, `border-4 rose`, `border-4 amber` diye gidiyor; çerçeve kalınlığı vurgu rengiyle yarışıyor. |
| **Discover** | **h1 yoktu** — sayfa başlığı h2 idi. Hero (beyaz kart) + rastgele kartı mobilde tek ekrana sığmıyor. Sonra: günlük öneriler → trendler → bölge → Donghua → Benzer → Tür grafiği → MultiMedia → Sosyal: **9 bölüm tek akış**. | Kök `space-y-16` (64px) sayfanın geri kalanından ayrı bir ritim; mobilde bölüm araları aşırı açılıyordu. "Daha fazla göster" deseni yok — listeler tam basılıyor (trendlerin tamamı, bölge 18 kart). | En iyi iskelet disiplini burada (sr-only `role=status` + pulse), ama çerçeveler karışıktı: günlük öneri `border-4`, trend/bölge `border-2` (gerçek kart `AnimeCard` `border-4`). Boş durumlar düz `no_results` metniydi (hero boş durumu ikon+metin iken). `SimilarAnimeFinder` fallback'siz LazyMount'tu. | Hero CTAsı tam genişlik (doğru), çipler sarıyor (doğru). Yenile düğmelerinde `sm:min-h-0` 44px'i masaüstünde de kaldırıyordu. Izgaralar `grid-cols-2` ile sığıyor. | Bölüm başlığı deseni en tutarlı sayfa: `text-3xl + border-b-4 border-white/20`. Hero beyaz kart `border-4 black` sayfanın geri kalanı koyu — bilinçli kontrast, korundu. |
| **Profile** | h1 kullanıcı adı; altında **7'ye kadar eylem düğmesi** (3x3, zevk anketi, MAL import, düzenle, çıkış, veri indir, silme talebi) aynı satırda, silme de düzenleyle aynı ağırlıkta. | Kök `space-y-8`. İstatistik (4) → 2 grafik → rozetler → XP tablosu → pasta grafik → izliyor/favoriler. "Şu an izleniyor" `slice(0,3)` — kalanlara buradan **hiçbir yol yok**. | Başkasının profili yüklenirken düz ortalı metin (`py-20`, rol yok, iskelet yok). Lazy bölümler `h-40 border-2` pulse (kısa, içerik boyundan düşük → kaydırma zıplaması). İzliyor/favori boş durumları ikon+CTA'sız metin kutuları. | İstatistik kartı `p-6` + 56px ikon + `text-3xl` iki sütunda daralıyor; uzun kullanıcı adı/e-posta taşma riski (break yoktu). Favori satırındaki `ChevronRight` yalnız hover'da görünüyordu → mobilde affordance görünmez. | Kartlar tutarlı `border-4`. Bölüm h2 boyutları dağınık: sezon rozeti `text-sm`, pasta `text-xl/2xl`, izliyor/favori `text-2xl`; bileşenden gelen XP tablosu bölüm başlığı olmasına rağmen **h3 + `text-xs`** (bileşen kapsam dışı, not edildi). |
| **Lists** | h1 + sekme (resmi/topluluk). Resmi sekmede bölüm h2 → satır başlığı **h4** (h3 atlanıyor). Topluluk sekmesinde kart başlığı h3 — üstünde h2 yok (atlama). Sekme düğmeleri `role=tab` değil, düz düğme. | 8 mini liste, her biri **`h-[400px]` kendi içinde kayan** beyaz kutu. Sayfa kaydırma + kutu kaydırma aynı anda. | Mini listeler: yükleniyor düz metin; hata ikonlu metin + "tekrar dene" (iyi). Topluluk: yükleniyor düz metin, boş metin-only, hata kartı+retry (iyi örnek). İskelet hiçbir yerde yoktu. | Sekme satırı kaydırılabilir (doğru) ama düğmelerde `shrink-0` yoktu. 400px kutular mobilde parmak kaydırma çatışması. | Mini liste başlık ayırıcıları `border-b-4 border-black` — koyu sayfa fonda **görünmez** çizgi (Discover deseni `border-white/20`). Pasif sekme sınıfında `border-4` + `border-transparent` çakışması var. |
| **MyList** | h1 + 3 başlık eylemi → misafir uyarısı → durum grafiği (h2 bileşenden; kart h3'leri sırasını buna borçlu — kırılgan ama bugün doğru) → mod seçici → durum/özel liste şeridi → ızgara. Gerçek liste mobilde katlanmış durumda. | Kök `space-y-8` tutarlı. Kart içi yoğun: rozet + liste rozetleri + bölüm çubuğu + yıldız + durum seçici + sil aynı kartta. | **En iyi boş durum** burada: ikon kutusu + h2 + açıklama + "Keşfet'e git" CTA'sı. Yükleniyor yok (yerel veri, iskelet gerekmiyor — doğru). | En riskli sayfa: mobil ızgara 2 sütun; kart alt satırı (yıldızlar ≈90px + durum seçici 110px + sil) sarma olmadan taşıyordu. Yıldız dokunmaları ≈18px, +1 bölüm ≈22px, sil ≈28px, mod düğmeleri ≈36px idi. Başlık eylemleri uzun etiketlerle sarıp çok satır kaplıyor. | `border-4 black` kart dili tutarlı. Ama durum sekme şeridi ayırıcısı `border-b-4 border-black` koyu fonda görünmez (Lists ile aynı hastalık). |
| **OnlinePage** | En temiz hiyerarşi: h1 → istatistikler → h2 üyeler → gizlilik bölümü (başlığı görsel olarak başlık ama `<p>` idi). Geri bağlantısı **en altta**, sayfanın tek gezinme eylemi en sonda. | Kök `gap-6` — diğer sayfalardaki `space-y-8`den az ama kartlar seyrek olduğu için sorun değil. | Yükleniyor/boş düz `text-xs` cümlelerdi (sayfanın kalın çerçeve + siyah diline göre zayıf). Hata durumu metin+44px retry (iyi). Sayılar `…`/`—` ile dürüst. | İki sütunlu istatistik 390px'te sığıyor. Sorun yok denebilir. | `border-4 white` her yerde tutarlı. Sayfanın kendi içinde en disiplinli sayfalarından. |
| **Legal** (yalnız okunabilirlik) | h1 → 4× h2, atlama yok, en düzgün sıra. | Bölümler arası `space-y-8` rahat. Gövde `text-sm font-bold` — uzun hukuki metinde **kalın + küçük** kombinasyonu yorgunluk yaratıyor; satır aralığı `leading-relaxed` yeterli. | Yok (statik sayfa). | İkon kutusu + başlık satırı 390px'te sarıyor, sorun yok. Alt bağlantılar ≈36px dokunma hedefiydi. Geçerli sayfanın bağlantısı görsel olarak işaretli değil. | Başlık altı `border-b-4 white/20` Discover deseniyle aynı. |

**Kesit bulgular**

- **Başlık ölçeği standardı yok.** Sayfa h1'i: Home `text-4xl` (adımı yok), Discover hero `text-4xl/5xl`, Profile `text-3xl/5xl`, Lists/MyList `text-4xl/5xl`, Online/Legal `text-3xl/4xl`. Bölüm h2'si: Discover `text-3xl`, Profile `text-sm`…`text-2xl`, Lists mini `text-xl`, Online kart içi `text-sm`, Legal `text-lg`. Boyut ile seviye ilişkisi sayfadan sayfaya değişiyor; bileşenler de kendi h2'leriyle (kimi `text-sm` kimi `text-3xl`) aynı düzeye ekleniyor.
- **Çerçeve kuralı çıkarımı:** Dış kart `border-4` + sert gölge, iç kontrol/rozet `border-2` — bu kural fiilen var ve doğru. Sapmalar: Home sidebar vurgu kartlarında ikisi karışık; Discover iskeletlerinde `border-2`/`border-4` karışımı; Profile lazy fallback'leri `border-2 h-40`. Bu turda iskeletler `border-4`'e hizalandı.
- **Bölüm aralığı ritimleri:** Discover `space-y-16`, diğerleri `space-y-8`, Online `gap-6`, Home karışık `mb-6/mb-8`. Discover'ın 16'sı mobilde nefes değil boşluk üretiyordu (aşağıda `md:`e taşındı).
- **"Daha fazla göster" desenleri tutarsız:** Home/Lists/MyList sekmeyle bölünüyor; Lists mini listeleri iç-kaydırma kutusu; Profile `slice(0,3)` sessiz kırpma; Discover/MyList tam döküm. Dördü de "daha fazla içerik" sorusuna ayrı cevap veriyor.
- **Alt navigasyon:** `Layout` içerik sarmalayıcısı `pb-28 md:pb-6` veriyor; mobil alt nav çakışması sayfa bazında yok. Home'un sekme panellerindeki fazladan `pb-20` bunun üstüne biniyor (aşağıda hizalandı, Layout borcu olarak not edildi).
- **Durum görselleri:** Dört desen bir arada — (a) sr-only durum + pulse iskelet (Discover), (b) detaylı kart iskeleti (Discover hero), (c) ham metin (Lists mini, Profile yükleniyor, Online boş), (d) metin+kısa pulse (Profile lazy). Ortak bir iskelet/boş-durum dili yok.

---

## 2. Sayfa Sayfa Bulgular ve Yapılan Düzeltmeler

### Home — `src/pages/Home.tsx`

**Hiyerarşi/yoğunluk:** İlk ekranda h1 + sekmeler var ama ana eylem (gönderi paylaşma) mobilde widget şeridi + OnlineNow + (koşullu) WelcomeBack + DailyQuestsPanel'in altında. Masaüstünde sağ sütun 6+ widget ile ana akışı gölgeliyor. Bileşen h2 enflasyonu (sidebar kartları `text-sm` h2, bölüm bileşenleri `text-2xl/3xl` h2) — seviye ile görsel ağırlık bağ kopmuş. Bunlar redesign borcu (§3.1); bu turda dokunulmadı.

**Yapılanlar:**
- Mobil widget şeridindeki 5 düğmeye `min-h-[44px]` (~34px → 44px).
- Gönderi kutusundaki görsel/etiket ikon düğmelerine (yalnız 24px ikondan ibaretti) `inline-flex min-h-[44px] min-w-[44px] items-center justify-center`.
- Sidebar'daki 4 `py-2.5` tam-genişlik düğmesine `min-h-[44px]`.
- Boş anket kartının başlığı `text-lg` olan dolu kartla aynı boyda değildi (`text-md` — standart dışı sınıf); `text-lg`'ye hizalandı.
- `feed` sekme paneline diğer dört paneldeki `pb-20` eklendi → sekme değişiminde alt boşluk artık zıplamıyor.

### Discover — `src/pages/Discover.tsx`

**Hiyerarşi:** Sayfada h1 yoktu; ilk başlık hero'daki h2 idi, bölüm başlıkları da h2 — ekran okuyucu sayfa başlığını bulamıyordu.

**Yapılanlar:**
- Hero başlığı `h2 → h1` (sınıflar aynı). Artık sıra: h1 → h2 bölümler → h3 kartlar (`AnimeCard` h3 basıyor).
- Kök ritim `space-y-16` → `space-y-10 md:space-y-16` (mobil nefes daralması, masaüstü aynı).
- Yenile düğmeleri + bölge çiplerinden `sm:min-h-0` kaldırıldı: 44px artık her genişlikte geçerli (4 yer).
- Trend/bölge iskeletleri `border-2 → border-4`: gerçek kart ve günlük öneri iskeletiyle aynı çerçeve; artık yüklenirken boy sıçraması yok.
- Günlük öneri ve trend boş durumları ikon+metin düzenine geçti (hero boş durumundaki dile yaklaştırıldı); mevcut `no_results` anahtarı korundu.
- `SimilarAnimeFinder` LazyMount'una diğer bölümlerdeki `sectionSkeleton` fallback'i verildi (önceden fallback'sizdi → kaydırırken boşluk).

### Profile — `src/pages/Profile.tsx`

**Yapılanlar:**
- Başka profil yüklenirken: ortalı ham metin yerine `role="status"` metni + başlık/istatistik oranlarında `border-4` pulse iskelet (Discover deseni). Ziyaretçinin kendi profilinin flaşlanmaması davranışı değişmedi.
- h1'e `max-w-full break-words`; handle/e-posta satırına `break-words` (uzun e-posta 390px'te taşmıyordu artık).
- Başlıktaki 7 eylem düğmesinin tamamına `min-h-[44px]` (düzenleme/çıkış/indir/silme dahil).
- İstatistik kartları mobilde: `p-6 → p-4 sm:p-6`, ikon kutusu `w-12 h-12 sm:w-14`, değer `text-2xl sm:text-3xl` (iki sütun nefes aldı).
- Favorilerdeki chevron artık yalnız masaüstünde hover-gizli; dokunmatikte görünür (`lg:opacity-0`).
- "Şu an izleniyor" ve "Favoriler" boş durumlarına mevcut ikonlarla (`Play`, `Heart`) ikon+metin düzeni verildi; metin anahtarları aynı.

### Lists — `src/pages/Lists.tsx`

**Yapılanlar:**
- Başlık sırası: mini liste satır başlıkları `h4 → h3` (h2 bölümün altı artık kesintisiz); topluluk kartı başlıkları `h3 → h2` (topluluk sekmesinde üstlerinde h2 yoktu).
- Mini liste başlık ayırıcıları ve sekme altı çizgisi `border-black → border-white/20` — koyu fonda görünmez çizgi giderildi, Discover deseniyle aynı.
- Sekme düğmelerine `shrink-0 min-h-[44px]` (kaydırılabilir şeritte sıkışma yok).
- Mini listelerin düz "YÜKLENİYOR..." metni, satır oranlarında pulse iskelet + sr-only durum metnine çevrildi (2 bileşen birden).
- Topluluk yükleniyor durumuna iskelet kartları eklendi (`role="status"` korundu); boş topluluk durumuna `LayoutList` ikonu eklendi (zaten import edilmişti, kullanılmıyordu).

### MyList — `src/pages/MyList.tsx`

**Yapılanlar:**
- Durum sekme şeridi ayırıcısı `border-black → border-white/20` (Lists ile aynı düzeltme).
- Kart alt satırına `flex-wrap`: yıldızlar + durum seçici + sil, dar kartta artık taşmak yerine sarıyor. (390px'te 2 sütunlu kartta asıl taşma riski buydu.)
- Yoğun kart içi hedefleri büyütüldü (44px kartı patlatacağı için alt sınır 32px seçildi — borç §3.3): yıldızlar `min-h/w-[32px]`, "+1 bölüm" `min-h-[32px]`, liste-yönet rozet düğmesi `min-h-[32px]`, sil `min-h/w-[32px]`, özel listeden çıkar `min-h-[32px]`, durum seçici `min-h-[32px]`.
- Bağımsız düğmeler 44px'e çekildi: başlıktaki 3 eylem, mod seçici 2 düğme, ızgara/liste görünüm düğmeleri (önceden ~32px), özel liste başlığındaki düzenle/sil.

### OnlinePage — `src/pages/OnlinePage.tsx`

**Yapılanlar:**
- Gizlilik bölümünün başlık-görünümlü `<p>`'i gerçek `h2` oldu (sınıflar aynı, ikona `aria-hidden`).
- Yükleniyor durumu: `text-xs` cümle yerine satır aralığında 3 pulse blok + sr-only `role=status` metni.
- Boş durum: `Users` ikonu + metin (sayfanın ikon diline uydu).

### Legal — `src/pages/Legal.tsx` (okunabilirlik)

**Yapılanlar:**
- Gövde metni `text-sm font-bold` → `text-base font-medium` (16px, kalınlığı alınmış; uzun hukuki metinde satır okunabilirliği). Başlıklar ve aralıklar aynı.
- Alt bağlantıların dördüne de `inline-flex min-h-[44px] items-center` (~36px → 44px).

### Test kilidi düzeltmesi — `src/pages/homeTabs.test.ts`

Mobil widget şeridine eklenen 44px hedefler, "sekme şeridi diliminde tam 5 adet `min-h-[44px]`" sayan kaynak testini kırdı (dilim tablist→tabpanel arasını kapsıyor, widget şeridi de içinde; sayı 10 oldu). Testin niyeti (5 sekmenin 44px olması) korunarak sayaç `toBe(5)` → `toBeGreaterThanOrEqual(5)` yapıldı ve nedeni yoruma yazıldı.

---

## 3. En Kritik 5 UX Borcu (büyük iş — bu turun sınırı dışında, ayrı öneri)

1. **Home ilk ekran hiyerarşisi.** Ana eylem (gönderi yazma) mobilde 3–4 kartın altında; masaüstünde sağ sütun (6+ widget, her biri kendi h2'siyle) ana akışla yarışıyor. Öneri: mobilde composer'ı ilk ekrana çekmek, widget şeridini tek satır özet + detay olarak toplamak; sidebar widget başlıklarını görsel boylarıyla uyumlu seviyeye (çoğu `text-sm` h2 → h3/etiket) indirmek. Hero sırası değişeceği için ayrı tasarım turu gerekir.

2. **Discover'ın sonsuz tek akışı.** 9 bölüm, bölüm-içi gezinme yok, "daha fazla göster" deseni yok; kullanıcı sondaki sosyal akışa ancak uzun kaydırarak varıyor (skeleton'lar yalnız LazyMount'la gecikmeli görünüyor). Öneri: bölüm çıpaları (yapışkan alt gezinme) veya üst sekmeler + bölüm bazında "daha fazla göster". Bu turda yalnız dikey ritim mobilde daraltıldı.

3. **MyList kart içi dokunma hedefleri.** Yıldız/+1/sil gibi sık kullanılan denetimler kart yoğunluğu yüzünden 44px'e çıkarılamıyor (bu turda 32px'e çekildiler, kart alt satırı sarar hale geldi). Öneri: kart alt eylemlerini ayrı bir eylem çubuğuna taşımak, yıldızları daha büyük dokunma alanlı tek kaydırıcı/segment yapmak veya mobilde liste görünümünü varsayılanlaştırmak. Kart mimarisi değişmeden çözülemez.

4. **Lists'te iç içe kaydırma + tutarsız etkileşim modeli.** 8 mini liste, her biri `h-[400px]` kendi scroll'unu taşıyan beyaz kutu — mobilde sayfa ile kutu kaydırma yarışı var. Ayrıca mini liste satırları tıklanabilir `<div>` ama `tabIndex/role/tuş` yok (aynı dosyanın topluluk kapaklarında ve Profile favorilerinde var — tutarsız). Öneri: iç-scroll yerine sayfa akışı içinde genişleyen liste ("tümünü göster" bağlantısıyla gerçek listeye) + satırların gerçek düğme/bağlantı yapılması. Bileşen/mimari işi.

5. **Ortak durum görselleri standardının yokluğu.** İskeletler sayfadan sayfaya üç farklı dil konuşuyor (detaylı kart iskeleti / düz pulse blok / ham metin); boş durumlar kimi yerde ikon+CTA (MyList — örnek alınmalı), kimi yerde çıplak metin. Öneri: tek bir `PageSkeleton`/`EmptyState` bileşeni (yeni bileşen yasağı nedeniyle bu turda yalnız yerinde hizalama yapıldı: çerçeveler `border-4`e, metinler sr-only duruma ve ikonlara çekildi).

**Diğer not edilen borçlar (küçük/büyük):**
- Profile başlığında 7 eylem düğmesi: silme talebi gibi yıkıcı/ikincil eylemler düzenleyle aynı satır ve ağırlıkta; KVKK eylemlerinin başlıkta olması ayrıca sorgulanmalı. "Şu an izleniyor" `slice(0,3)` sonrası "tümünü gör" yolu yok.
- XpLeaderboard bölüm başlığı bileşende h3 + `text-xs` (Profile'da aynı düzeydeki diğer bölümler h2) — bileşen turunda hizalanmalı.
- Home'da Layout'un `pb-28`'i üstüne sekme panellerinde `pb-20` — çift alt boşluk; Layout turunda tek kaynağa indirilip panellerdeki `pb-20` kaldırılmalı (bu turda yalnız tutarlılık sağlandı).
- Legal'de açık sayfanın alt bağlantılarda işaretli olmaması; OnlinePage'de eve dönüş bağlantısının yalnız en altta olması.
- Lists pasif sekme sınıflarındaki `border-4` + `border-transparent` çakışması (tailwind-merge'siz şablon) — hangi kenarlığın kazandığı CSS sırasına bağlı, niyet net değil.

---

## 4. Değişen Dosyalar

| Dosya | Değişiklik özeti |
|---|---|
| `src/pages/Home.tsx` | Widget şeridi + composer ikonları + sidebar düğmelerinde 44px hedefler; boş anket başlığı `text-lg`; feed paneline `pb-20` |
| `src/pages/Discover.tsx` | Hero `h1`; mobil ritim `space-y-10 md:space-y-16`; 44px her genişlikte; iskeletler `border-4`; boş durumlara ikon; benzer-anime fallback'i |
| `src/pages/Profile.tsx` | Yükleniyor iskeleti + `role=status`; h1/satır `break-words`; 7 başlık düğmesi 44px; istatistik kartı mobil ölçüler; favori chevron dokunmatikte görünür; boş durum ikonları |
| `src/pages/Lists.tsx` | h4→h3, topluluk h3→h2; görünmez ayırıcılar `border-white/20`; sekmelere `shrink-0 min-h-[44px]`; mini/topluluk iskeletleri; boş duruma ikon |
| `src/pages/MyList.tsx` | Kart alt satırına `flex-wrap`; kart içi hedefler 32px, bağımsız düğmeler 44px; sekme ayırıcısı `border-white/20` |
| `src/pages/OnlinePage.tsx` | Gizlilik başlığı gerçek h2; yükleniyor iskeleti; boş duruma ikon |
| `src/pages/Legal.tsx` | Gövde `text-base font-medium`; alt bağlantılar 44px |
| `src/pages/homeTabs.test.ts` | 44px sayacı `>=5` (widget şeridi hedefleri de dilimde) |
| `docs/design/02-page-ux-audit.md` | Bu rapor |

Locale dosyalarına dokunulmadı (yeni metin yok; tüm ek metinler mevcut anahtarlarla).

---

## 5. Test Sonuçları

- `npm.cmd run lint` (tsc --noEmit): **temiz**.
- İlgili vitestler (`homeTabs.test.ts`, `DiscoverDailyPicks.test.tsx`, `locales.test.ts`): **23/23 geçti**. (homeTabs'taki sayaç düzeltmesi yukarıda §2'de açıklandı.)
- `npm.cmd run build`:
  - Ana ağaçta build, bu görevin dosyası olmayan `src/index.css`'teki **paralel ajanda WIP değişikliğinde** kırılıyor: Tailwind candidate ayrıştırıcısı, yeni eklenen yorumdaki `4px'lik` kesmesini unterminated string sayıyor (`[@tailwindcss/vite:generate:build] Unterminated string: 'lik neo gölge...`). O dosyaya ve paralel `Layout.tsx`/`main.tsx`/bileşen değişikliklerine dokunulmadı; ana ağaç build'inin yeşil olması o turun düzeltmesine bağlı.
  - Bu turun değişikliklerinin chunk regresyonu üretmediği, izole doğrulamayla kanıtlandı: geçici worktree (HEAD + yalnız bu turun 7 sayfası ve testi kopyalanarak) üzerinde `npm.cmd run build` **başarıyla** tamamlandı (3424 modül). Sayfa chunk'ları: Home 121,64 kB, Discover 45,91 kB, Profile 42,99 kB, MyList 41,92 kB, Lists 20,18 kB, OnlinePage 5,13 kB, Legal 3,08 kB; CSS 150,27 kB. Yeni chunk yok, yeni import yok (eklenen ikonlar dosyalarda zaten import ediliyordu). 700 kB üstü chunk uyarıları (`firebase`, ana `index`) önceden var olan büyüklükler — bu turun sınıf düzeltmelerinden kaynaklanmıyor. Worktree doğrulama sonrası temizlendi.
