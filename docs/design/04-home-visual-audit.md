# 04 — Home Görsel/UX Denetimi + Güvenli Sadeleştirme Düzeltmeleri

**Kapsam:** `Home.tsx` ana sütun + sidebar bileşenleri: `OnlineNow`, `TodayAiringWidget`, `RecentActivityFeed`, `CommunityPulse`, `AnimeNewsFeed`, `DailyQuestsPanel` (yalnız görsel), `WelcomeBackCard` (yalnız görsel). Önceki tur: `docs/design/02-page-ux-audit.md` Home bölümü + §3 borç 1.
**Sınır:** `Home.tsx` / `Layout.tsx` / locale dosyalarına **dokunulmadı** (paralel ajan Home modal mantığını düzenliyor; yapı/sıra/mount değiştirilmedi). Düzenlemeler yalnız yukarıdaki alt bileşenlerin kendi iç görselliği: başlık düzeyi, 44px dokunma hedefleri, boş/yükleniyor durum dengesi, çerçeve kalınlığı hizası. İşlevsel mantık değişmedi, yeni i18n anahtarı gerekmedi.
**05 raporu notu:** Görevde çaprazlanması istenen 05 raporu `docs/design/` altında yok (01–03 var). Rozet/sayaç dürüstlüğü bu yüzden `src/lib/presence.ts`, `src/hooks/usePresence.ts`, `src/lib/newsService.ts`, `fetchLiveScheduleForDay` ve ilgili bileşen kodundan **kendim doğrulandı** (§3).
**Ölçüm notu:** Aşağıdaki px yükseklikler ekran görüntüsü ölçümü değil, kod sınıflarından (padding + satır + border) türetilen yaklaşık değerlerdir.

---

## 1. Bölüm Envanteri (bölüm × ilk-ekran ağırlığı × bulgu)

Ana sütun DOM sırası: h1/sekme çubuğu → mobil widget şeridi → OnlineNow (mobil) → WelcomeBackCard → DailyQuestsPanel → sekme paneli.
Görsel sıra `order-*` ile masaüstünden ayrılıyor (`Home.tsx:246-397`):
- **Mobil görsel sıra:** h1/sekmeler (1) → sekme paneli (2) → widget şeridi (3) → OnlineNow compact (4) → WelcomeBack (5) → DailyQuests (6).
- **Masaüstü görsel sıra (ana sütun):** h1/sekmeler (1) → WelcomeBack (4) → DailyQuests (5) → sekme paneli (6). Sidebar yalnız `lg` ekranda.

| Bölüm | Mobil ilk ekran (~390px) | Masaüstü ilk ekranı | Bulgu |
|---|---|---|---|
| h1 "ANA SAYFA" + How-it-works + 5 sekme (`Home.tsx:251-330`) | ~120–150px: h1 satırı + tam genişlik sekme şeridi | ~60–90px, tek blok | Sekmeler 44px doğru. Activity sekmesindeki kırmızı ping noktası **duruma bağlı değil**, her zaman `animate-ping` (§3, §5.4). |
| Mobil widget şeridi — 5 hızlı düğme (`Home.tsx:333-366`) | Sekme panelinden **sonra**; composer+Pulse başlığı geçilmeden görünmez (kaydırılabilir şerit) | Gizli (`lg:hidden`) | 44px doğru. İçerik sidebar kartlarıyla ve DailyQuests satırlarıyla üç kez tekrar (§4.2). |
| OnlineNow compact (mobil) / card (sidebar) | Sekme panelinin **tamamından sonra** (panel order-2, bu order-4) — feed uzunsa ilk ekranda yok | Sidebar'da 2. kart; Live promo altında ~170px'ten başlar, ~220–280px yer kaplar, yarısı ilk ekranda | Başlık `text-sm`/`text-[11px]` h2 idi → **h3 yapıldı**. Sayı dürüst (§3). Görünür boş/yükleniyor metni tek satır çıplaktı → ikona kavuştu (§2). |
| WelcomeBackCard (koşullu, ≥7 gün) | Panelden sonra | Ana sütunda DQ üstünde ~180px | 44px kaçak yok (kapat + CTA). Ana sütun paneli olarak h2 korundu (§2 gerekçe). |
| DailyQuestsPanel (ana sütun, iki ekran) | Panelden sonra (order-6) — feed'in arkasında | Composer'ın **üstünde**: açıkken ~350–420px (4 görev satırı), kapalı ~110px | Ana eylem composer'ı masaüstünde katlıyor (02 §3.1 hâlâ geçerli). 44px kaçak yok; dürüst XP türetimi (§3). Başlık `text-sm` h2 — ana sütun paneli olduğu için düzey korundu. |
| Composer (gönderi kutusu) | İlk ekranın ana eylemi (~170–200px) | DQ/Welcome altında; ikisi de açıksa ilk ekran dışında | İkon düğmeleri 44px (önceki tur). Mobilde ilk ekrana çekme önceki turda yapılmış; masaüstü hâlâ geride → §5.5. |
| CommunityPulse (feed sekmesi başlığı + filtre + gönderiler) | Composer altında: başlık kartı ~190–230px (mobilde CTA altında tam genişlik), filtre şeridi 44px, sonra gönderiler | Composer altında başlık ~140px + gönderiler | Çift rozet (rose "Topluluk Nabzı" + amber "canlı topluluk akışı") aynı iddiayı iki kez söylüyor (§5.7d). Filtre hapları ~40px idi → 44. Boş-card çerçevesi `border-2` idi → başlık kartıyla aynı `border-4` (§2). |
| RecentActivityFeed compact (feed sekmesi) | Pulse gönderilerinden sonra, derin katlanmış | Aynı şekilde ilk ekran dışı (~180px gövde) | **Başlığı yoktu** (rozetli span + sahipsiz h3 kart başlıkları) → şerit başlığı gerçek `h2` oldu (sınıflar aynı). Yükleniyor/boş halde **tamamen boş grid** kalıyordu → durum satırı eklendi. Ses/kapat düğmeleri ~18–22px idi → 44. Kart içi hızlı-ekle ~22px → 32px (aşağıda gerekçe). |
| Günün Önerisi inline kartı (`Home.tsx:447-472`, sahiplik dışı) | Feed'in derinlerinde | Aynı | Günlük öneri aynı gün hem otomatik modal hem bu kartla iki yüzeyde (§4.4). |
| UnifiedRecommendationHub + TasteMatchSection (sahiplik dışı) | Derin katlanmış | Derin katlanmış | Kendi h2'leri var; bu turun konusu değil, envanterde not edildi. |
| RecentActivityFeed tam (activity sekmesi) | Sekme içeriği; hero başlık `text-2xl/3xl` h2 doğru | Aynı | Filtre hapları ~28px idi → 44 (5 hap). Uyarı kapat ~26px → 44. Kart aksiyonları ~36px → 44. Sayaç fetch penceresi=25 ile sınırlı (§3). |
| AnimeNewsFeed (news sekmesi; FanLore'da da) | Sekme içeriği | Aynı | Başlık h2 korundu (sekme bölümü; FanLore'da da h2 altında) — gerekçe §2. Yenileme ~36px, kategori hapları ~30px, "okumaya devam" ~32px, kaydet/paylaş ~27px idi → hepsi 44. |
| Sidebar Live promo kartı (`Home.tsx:531-549`, sahiplik dışı) | Yok | Sidebar 1. kart ~170px |border-2 white/30`, `text-sm` h2, LIVE rozeti: düğme yalnız activity sekmesine geçiyor; rozet yeni canlı olay ima ediyor (§5.3). |
| Sidebar Poll kartı (dolu/boş) (sahiplik dışı) | Yok (mobilde şerit var) | ~150px; boş hâli eylemsiz metin kartı | Dolu kart düğmesinde `min-h` yok (~44 sınırda ama garanti değil) → §5.8. Boş kart h2 `text-lg` ile dolu kartla aynı boyda (önceki turda hizalanmıştı). |
| Sidebar Music Quiz / Watch Party (sahiplik dışı) | Yok | Quiz ~180px, WatchParty ~190px | Quiz `border-4 amber`, WatchParty `border-2 amber` — aynı ailede kalınlık tutarsız (§5). WatchParty'deki LIVE + `live_synced` ping statik, kartta oda verisi fetch'i yok (§3). |
| Sidebar TodayAiringWidget | Yok (yalnız `isLargeScreen`) | ~330–380px (3 satır + 2 düğme) | `text-sm` h2 → **h3**, kart başlıkları h3→**h4**. Kök çerçeve `border-2` → `border-4` (dış kart kuralı). "Takvimi aç" ~20px, alt iki düğme ~36px idi → 44. Boş durum çıplak metindi → ikon + `role=status`. |
| Sidebar Challenge / Taste Survey (sahiplik dışı) | Yok | ~180px ve aynı | Challenge kartı `border-4 rose`, Taste `border-4 amber`: kalınlık vurgu rengiyle yarışıyor (§5.2). Challenge'ın iki düğmesi `py-2` ~36px → §5.8. |
| OtakuLevelBadge + DailyPromptCard (sahiplik dışı) | Yok | XP kartı + soru kartı sidebar sonunda | İkisi de `text-xs` h2 — sidebar h2 enflasyonunun kalan kısmı, ana ajanın dosyaları (§5.1). |

**İlk ekran özeti:** Mobilde ilk ekran = h1/sekmeler + composer + Pulse başlığı/gönderi başı. OnlineNow, WelcomeBack ve DailyQuests mobilde sekme panelinin **tüm içeriğinin arkasında** (panel tek flex öğesi olduğundan order, panel içeriğini bölmeden onları feed sonrasına atıyor). Masaüstünde ilk ekran = h1/sekmeler + (Welcome) + DailyQuests + composer'ın bir kısmı; sidebar ilk ekranı Live promo + OnlineNow'un yarısı.

### h2 enflasyonu (sayısal)

Masaüstü feed sekmesinde, düzeltme öncesi render edilen başlıklar: h1 ×1, **h2 ×17–18** (Welcome?, DailyQuests, Pulse, DailyPick, UnifiedHub, TasteMatch + sidebar 10 kart: Live, OnlineNow, Poll, Quiz, WatchParty, TodayAiring, Challenge, Taste, Otaku, DailyPrompt), h3'ler bu h2'lerin altında/tamamı sahipsiz (compact kartlar). Görsel boyları `text-xs` (Otaku/DailyPrompt) ile `text-3xl` (activity hero) arasında aynı düzeyi paylaşıyordu — seviye/büyüklük bağı kopuktu (02 §1 kesit bulgusu hâlâ geçerli).

---

## 2. Yapılan Görsel Düzeltmeler (bu tur)

İşlevsel mantığa dokunulmadı; değişiklikler sınıf/etiket/aria düzeyi + mevcut durumlarla koşullu mevcut-anahtarlı metin satırları.

### Başlık düzeyi

- **`OnlineNow.tsx`**: `h2 → h3` (iki varyantta da; sidebar widget'ı, içinde alt başlık yok). İkonlara `aria-hidden`. Bilinen ödünleşme: mobil DOM'da h1'den sonra ilk başlık olduğu için h1→h3 atlaması oluşur; sidebar'da önceki h2'ler (Live promo) bunu taşımıyor ama sıra geri h2'ye döndüğü için düzey atlaması yalnız mobilde. Kalıcı çözüm §5.1'deki yapısal turda (bölüm etiketi veya seviye parametresi) ana ajana.
- **`TodayAiringWidget.tsx`**: widget başlığı `h2 → h3`; anime kart başlıkları `h3 → h4` (iç içe düzen korunarak, sınıflar aynı). 
- **`RecentActivityFeed.tsx` (compact)**: başlıksız şerit rozeti (`span`) → gerçek **`h2`** (sınıflar aynı, görsel fark yok). Önceden kart başlığı h3'leri sahipsizdi; artık h2 (compact bölüm) > h3 (kartlar) zinciri var. Tam mod hero h2'si korundu.
- **Korunan h2'ler (gerekçeli):** `DailyQuestsPanel` ve `WelcomeBackCard` — ana sütun, h1'in doğrudan altında gerçek bölümler; `text-sm` olmaları düzey atlaması yaratmadan küçültülemiyor (önlerinde h2 yok). `CommunityPulse` h2 — feed sekmesinin bölüm başlığı (`text-2xl`), FeedPost h3'leri doğru altında. `AnimeNewsFeed` h2 — news sekmesinin tek bölümü; FanLore'da da `lore_news_title` h2'sinin altında kardeş bölüm olarak yine h2 doğru, kart h3'leri altında kalıyor.

### 44px dokunma hedefleri (bileşen içi kaçaklar)

- **`TodayAiringWidget`**: "Takvimi aç" (`px-2 py-0.5` ≈20px yükseklik) → `inline-flex min-h-[44px]`; alt "Hatırlatıcılar"/"Tam takvim" (`py-2` ≈36px) → `min-h-[44px]`. Çan düğmesi zaten 44px idi.
- **`RecentActivityFeed` compact**: ses düğmesi (`p-1` ≈22px), "tümü" düğmesi (`py-1` ≈24px), canlı uyarı kapat (`p-0.5` ≈18px), dipnot "tümünü aç" metin düğmesi → 44px. Kart içi hızlı-ekle düğmesi (~22px) → `min-h-[32px]`: kart satırı rozetle paylaşıldığından 44px kartı şişirir; 02'deki MyList emsaliyle kart-içi alt sınır 32px seçildi (borç §5.8 notunda).
- **`RecentActivityFeed` tam**: 5 filtre hapı (~28px) → `min-h-[44px]`; ses düğmesi (~40px) → 44; canlı uyarı kapat (~26px) → 44; kart aksiyonları (`py-2` ≈36px) → 44.
- **`CommunityPulse`**: başlık CTA'sı (~44 sınırda, garanti yoktu) → `min-h-[44px]`; 5 kategori hapı (~40px) → 44; boş durum CTA'sı (~40px) → 44; oluştur modalı Vazgeç/Yayınla (~38–40px) → 44. Modal kapat düğmesi zaten 44.
- **`AnimeNewsFeed`**: yenileme düğmesi (~36px) → 44; 5 kategori hapı (~30px) → 44; "okumaya devam et" bağlantısı (~32px) → 44; kaydet/paylaş ikon düğmeleri (`p-1.5` ≈27px) → `min-h/w-[44px]` + `aria-label`/`aria-pressed` (yalnız `title` vardı).
- **Doğrulandı, dokunulmadı:** `DailyQuestsPanel` (daralt düğmesi 44, görev satırları `min-h-[44px]`), `WelcomeBackCard` (kapat 44, görev CTA'sı 44), `OnlineNow` "tümünü gör" (zaten 44; üye avatar bağlantıları `OnlineMemberGrid`'de 44 — o dosya sahiplik dışı, doğrulandı).

### Boş / yükleniyor durum dengesi

- **`OnlineNow` boş durumu**: çıplak `text-[11px]` satırın yanına `Users` ikonu (nötr renk, `aria-hidden`) — başlıktaki amber ikondan ayrışarak "durum" olduğunu gösteriyor.
- **`TodayAiringWidget` boş durumu**: ortalanmış `Calendar` ikonu eklendi + `role="status"` (önceden düz `<p>` idi).
- **`RecentActivityFeed` compact**: yükleniyor/boş hâlde gövde **bomboş grid** kalıyordu (yalnız şerit + dipnot görünüyordu). Artık dönen ikon + mevcut `recent_activity_loading` anahtarı, boşta `Activity` ikonu + mevcut `recent_activity_no_activity_desc` anahtarı gösteriliyor. Yeni anahtar yok.
- **`CommunityPulse` boş durumu** zaten dengeli (48px ikon + h3 + açıklama + CTA); çerçevesi `border-2` → başlık kartıyla aynı `border-4 border-white/20` yapıldı, ikona `aria-hidden`.

### Çerçeve / başlık deseni tutarlılığı (bileşen içi)

- **`TodayAiringWidget` kökü**: `border-2 border-white/20` → `border-4 border-white/20` (neo-surface'ın dış-kart kalınlığı; OnlineNow ile aynı kalınlık, ton farkı korundu). Başlık ayırıcı `border-b` (1px) → `border-b-2 border-white/10` (Home sidebar Live kartındaki başlık deseniyle aynı).
- Diğer kökler dokunulmadı: `OnlineNow` zaten `border-4 white` (= `neo-surface-dark`); `DailyQuestsPanel`/`WelcomeBackCard` ana-sütun `border-2` deseni composer/DailyPick kartlarıyla uyumlu; `RecentActivityFeed` compact kökü `neo-surface-dark` (border-4) iç kartlar border-2 — hiyerarşi doğru (dış 4 / iç 2); §5.2 ana ajana Home satır içi kartlar için.

---

## 3. Rozet / Sayaç Dürüstlüğü (kendim doğruladım)

| Yüzey | İddia | Doğrulama | Sonuç |
|---|---|---|---|
| OnlineNow sayısı | "son 5 dakikada aktif N üye" | `presence.ts`: pencere `PRESENCE_WINDOW_MS=5dk`, kova sonu yaklaşık zaman (±1 kova <5dk sapma, kod yorumu da kabul ediyor); sorgu limiti 30, **`30+` gösterimi** limitte devreye giriyor (`OnlineNow.tsx:33`). Bugün sayacı: server count aggregation, 30sn cache + 60sn yenileme. | Dürüst (sınırlı olduğu etiketle belli). Küçük not: `activeDay` yazanın yerel günüyle yazılıyor, okuyucu kendi gün anahtarıyla soruyor — saat-dilimi sınırı olan üyede gün kayması olabilir. |
| TodayAiring rozeti | Sezon 2026 / "veri güncel değil" | `showingLiveSchedule = isLive && !stale && live liste dolu`; değilse her zaman stale rozeti. İkisi aynı anda yok. | Dürüst, örnek desen. |
| AnimeNewsFeed | Kaynak etiketi + stale | `sourceLabel` ve `isStale` servisten geliyor ("Yerel Önbellek (bayat)" varyantı dahil). İlk boyamada `live_news_source` etiketi + stale rozeti fetch dönene kadar yanıp sönüyor (kısa flaş). | Dürüst; flaş notu §5.9'a. |
| RecentActivityFeed | CANLI yayın / sayaç | `onSnapshot` gerçek abonelik; yeni öğe vurgusu gerçek olaydan. Tam mod başlığındaki sayı `limit(maxItems)` (varsayılan 25) pencere sayısı — metin genel "aktivite" dediği için pencere sınırı görünmüyor. | Abonelik dürüst; sayaç etiketi pencereyi söylemiyor (küçük). |
| CommunityPulse | Çift canlı rozeti | Gönderiler store aboneliğiyle geliyor; ama iki rozet ("Topluluk Nabzı" rose + "canlı topluluk akışı" amber) aynı şeyi söylüyor. Filtre şeridi tanımındaki `count: forumPosts.length` **render edilmiyor** (ölü veri). | İçerik dürüst, sunum tekrarlı (§5.7d). |
| DailyQuestsPanel | İlerleme + XP ödülleri | Ödüller yalnız `XP_RULES`'ta aksiyon varsa, türetme birim testle kilitli; uydurma bonus yok (bileşen kendi yorumu + test). | Dürüst, örnek desen. |
| WelcomeBackCard | Seri/gün farkı | XP snapshot + `dayKey` farkı, Home ≥7 gün kapısıyla. | Dürüst. |
| Sidebar WatchParty (sahiplik dışı) | LIVE + `live_synced` ping | Kartta oda sayısı/presence fetch'i yok; rozet statik. | **Doğrulanamadı — dürüstlük riski.** §5.3. |
| Sidebar Live promo (sahiplik dışı) | LIVE rozeti + ping | Düğme yalnız activity sekmesine geçiyor; rozet yeni bir canlı olay göstermiyor. | İma dürüst değil; §5.3. |
| Activity sekme ping'i (sahiplik dışı) | Kırmızı `animate-ping` nokta | Herhangi bir okunmadı/yeni-aktivite state'ine bağlı değil, hep yanıyor. | §5.4. |

---

## 4. Tekrar / Yoğunluk Kanıtları

1. **OnlineNow iki yüzeyde ama eşzamanlı değil (kullanıcı tekrarı yok, kod tekrarı var).** Mobil: `{!isLargeScreen && <OnlineNow variant="compact">}` (`Home.tsx:368`); masaüstü: `{isLargeScreen && <OnlineNow/>}` sidebar'da (`Home.tsx:551`) + sidebar zaten `hidden lg:block`. `useIsLargeScreen` `(min-width: 1024px)` = `lg` breakpoint'iyle birebir (`useMediaQuery.ts:25`) ve ilk değeri senkron okuyor (`:5-6`) — çift görünme/yanıp sönme beklenmez. Üçüncü kullanım: sohbet yan çubuğu compact (`ChatCafeSidebar.tsx:182`, o sayfada başlıksız yan çubuk deseni içinde).
2. **Aynı üç giriş üç kez:** anket/meydan okuma/müzik-quiz → (a) mobil widget şeridi (`Home.tsx:333-366`), (b) masaüstü sidebar kartları, (c) her iki ekranda DailyQuestsPanel görev satırları (`openQuest`). Masaüstünde (b)+(c), mobilde (a)+(c) aynı hedeflere ikinci kez gidiyor.
3. **İki aktivite akışı arka arkaya:** feed sekmesinde CommunityPulse gönderileri (tip: watch_status / review / collection / discussion — liste güncellemeleri dahil) hemen ardından compact RecentActivity (liste eklemeleri, canlı şerit). Aynı RecentActivity'nin tam hâli activity sekmesinde; sidebar Live promo düğmesi de oraya gidiyor. Compact'ın dipnottaki "tümünü aç" çıkışı Home'da `onViewAll` verilmediği için ölü (render edilmiyor).
4. **Günün önerisi iki yüzeyde:** günün ilk ziyaretinde otomatik açılan modal + feed'de inline rose kart aynı içeriğin iki tetikleyicisi. (Modal mantığı paralel ajanın alanı; görsel çakışma olarak not edildi.)
5. **XP/seri sayıları üst üste:** DailyQuestsPanel "tümü bitti" özeti (toplam/bugün/meydan okuma XP) + sidebar OtakuLevelBadge aynı sayfada; WelcomeBack açıkken streak satırı üçüncü bir sayı kümesi olarak ekleniyor.
6. **Hareketli "canlı" işaretleri ilk ekranda (masaüstü feed):** sekme çubuğundaki daimi kırmızı ping, Live promo LIVE+ping, WatchParty LIVE ping + `live_synced` ping, (feed'de aşağıda) compact şerit kırmızı ping + dipnot emerald pulse, Pulse rozetindeki `animate-pulse` Activity ikonu — 5+ işaret; gerçekten aboneliğe bağlı olan yalnızca activity/compact iken diğerleri CSS animasyonu. Göz yorgunluğu ve "her şey canlı" sinyal gürültüsü burada.

---

## 5. Home.tsx'e Önerilen Yapısal Değişiklikler (ana ajana kesin liste)

Bu turda Home'a dokunulmadığı için aşağıdakiler öneridir; sahiplik dışı satır içi kartlar (sidebar promo/poll/quiz/watch/challenge/taste) ve `OtakuLevelBadge`, `DailyPromptCard` buralarda.

1. **[S] Kalan sidebar h2'lerini h3'e indir.** Home.tsx satır içi: Live promo, Poll (dolu+boş), Music Quiz, Watch Party, Challenge, Taste Survey başlıkları (`text-sm`/`text-lg`); sahipleri ayrı dosyalar olan `OtakuLevelBadge` ve `DailyPromptCard` (`text-xs` h2). Bu turda `OnlineNow` + `TodayAiringWidget` indirildi. Aynı turda mobil h1→h3 ödünleşmesi için: OnlineNow'un üstüne ana sütunda bir h2 bölüm etiketi eklemek ya da bileşene seviye parametresi vermek (ana ajanın seçimi).
2. **[S] Sidebar kart çerçevelerini tek kurala çek: dış kart `border-4` + `neo-shadow-white`; accent yalnızca ikon kutusu/rozetten.** Şu an: Live `border-2 white/30`, Poll `border-2 white(/20)`, Quiz `border-4 amber-400`, WatchParty `border-2 amber-400`, Challenge `border-4 rose-600`, Taste `border-4 amber-400`. Kalınlık şu an vurgu renginin şiddetiyle korelasyon kuruyor; dördü de beyaz border-4'e çekilip amber/rose vurgusu zaten var olan ikon kutularına taşınınca hiyerarşi sakinleşir.
3. **[S] Statik LIVE işaretlerini ya gerçek veriye bağla ya kaldır:** WatchParty kartındaki LIVE rozeti + `live_synced` ping (kartta oda fetch'i yok), Live promo kartındaki LIVE rozeti (düğme sekme değiştiriyor). Öneri: ikisini de kaldır; WatchParty'de gerçek oda sayısı varsa ona bağla.
4. **[S] Activity sekmesindeki daimi ping noktasını** ya önceki ziyaret sonrası yeni aktivite state'ine bağla ya kaldır.
5. **[M] Masaüstü ilk ekran sırası:** DailyQuestsPanel'i sekme panelinin altına al (`lg:` order takası) ya da ilk ziyarette varsayılanı daraltılmış getir (tercih saklama zaten var). Hedef sıra: h1/sekmeler → WelcomeBack (varsa) → composer → DailyQuests → Pulse akışı. Böylece ana eylem ilk ekranda.
6. **[M] Mobil derinlik sorunu:** OnlineNow + DailyQuestsPanel, sekme paneli tek flex öğesi olduğu için feed'in **tamamının** arkasında. Order değiştirmek yetersiz; kalıcı çözüm ayrı turda: feed sekmesi içeriğini composer+Pulse-ilk-blok / kalanlar diye bölmek **veya** mobilde OnlineNow/DQ'yu kaldırıp özetlerini widget şeridine indirmek (aşağıdaki sadeleştirme ile aynı iş). Bu turda karar verilmedi.
7. **[S] Sadeleştirme — kaldır/birleştir adayları:**
   - (a) Sidebar Live promo kartı: tek düğme, hedefi zaten sekme çubuğundaki Activity sekmesi → **kaldır** (bölümün LIVE rozeti §3'te dürüst değil).
   - (b) Sidebar Poll **boş durumu** kartı: eylemsiz metin kartı, mobilde karşılığı yok → tek satır not veya kaldır.
   - (c) Feed sekmesindeki **compact RecentActivityFeed**: Pulse ile arka arkaya ikinci aktivite akışı, `onViewAll`'suz ölü dipnot, kendi canlı şeridi var → **kaldır** (tam hâli activity sekmesinde kalsın). Ürün kararı gerektirir; kanıt §4.3.
   - (d) CommunityPulse çift rozeti → birine indir.
8. **[S] Home satır içi 44px eksikleri:** Poll "Katıl" düğmesi (min-h yok), Challenge kartının iki düğmesi (`py-2` ≈36px). Bu turda sahipli bileşenlerdeki tüm bağımsız düğmeler 44 yapıldı; kart-içi hızlı-ekle 32px emsali ana ajanın onayıyla korunabilir.
9. **[S] AnimeNewsFeed ilk-boyama flaşı:** başlangıç `isStale=true` + `live_news_source` etiketi, fetch dönene kadar "canlı + bayat" rozetini gösteriyor. Başlangıçta rozetleri gizlemek ya da iskelet göstermek (mantık değişikliği, ana ajanın/bileşen turunun işi).

**Yeni metin gereksinimi:** Bu turda yok — eklenen tüm durum metinleri mevcut anahtarlarla (`close`, `recent_activity_loading`, `recent_activity_no_activity_desc`). §5'teki önerilerin uygulanması da mevcut anahtarlarla yapılabilir; gerekirse (örn. WatchParty gerçek oda sayısı etiketi) yeni anahtar ana ajanın locale turunda açılmalı.

**Sahiplik dışı kalan küçük kaçaklar (not):** `FeedPost` çevir düğmesi (~28px, `FeedPost.tsx:192-199`), CommunityPulse modalındaki anime-seçim `<div onClick>` kartları (yükseklik ~56px yeterli ama klavye/rol yok — görsel değil a11y borcu), haber/Pulse modal form girdileri (~32–38px; bu tur "yalnız butonlar" kapsamıyla bırakıldı).

---

## 6. Değişen Dosyalar

| Dosya | Değişiklik |
|---|---|
| `src/components/OnlineNow.tsx` | Başlık h2→h3, ikon aria-hidden, boş duruma ikon |
| `src/components/TodayAiringWidget.tsx` | Başlık h2→h3, kart başlığı h3→h4, kök border-4, ayırıcı border-b-2, 3 düğme 44px, boş duruma ikon + role=status |
| `src/components/RecentActivityFeed.tsx` | Compact şerit span→h2, compact yükleniyor/boş durumu (mevcut anahtarlar), compact+tam modda 44px kaçakları (hızlı-ekle kart içi 32px) |
| `src/components/CommunityPulse.tsx` | 4 küme düğmede 44px, boş kart border-4, ikon aria-hidden |
| `src/components/AnimeNewsFeed.tsx` | Yenileme/kategori/"okumaya devam" 44px, kaydet/paylaş 44px + aria-label/pressed |
| `src/components/DailyQuestsPanel.tsx` | **Değişiklik yok** — doğrulandı: 44px kaçak yok, dürüst sayaç (§3), h2 gerekçeli (§2) |
| `src/components/WelcomeBackCard.tsx` | **Değişiklik yok** — doğrulandı: 44px kaçak yok, h2 gerekçeli (§2) |
| `docs/design/04-home-visual-audit.md` | Bu rapor |

`Home.tsx`, `Layout.tsx`, locale dosyalarına dokunulmadı. Commit/push yok.

## 7. Test Sonuçları

- `npm.cmd run lint` (tsc --noEmit): **temiz**.
- İlgili vitestler (`DailyQuestsPanel.test.tsx`, `homeTabs.test.ts`, `presence.test.ts`, `seasonJourney.test.ts`, `locales.test.ts`): **5 dosya, 75/75 geçti**.
- Notlar: Düzenlenen 5 bileşenin kendi birim testi yok (grep ile doğrulandı — tek dokunan saf fonksiyonlar `DailyQuestsPanel`'de, o dosyaya dokunulmadı). Testler, paralel ajanın o anki çalışma ağacındaki (Home modal turu dahil) hâliyle koşuldu; lint de aynı ağaçta temiz.
