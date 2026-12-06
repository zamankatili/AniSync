# AniSync / KÖŞE — Ürün Denetimi

> **Soru:** İnsanlar bu siteyi neden ziyaret etsin ve kalıcı kullansın?
> **Yöntem:** Salt-okunur ürün denetimi. Kod değiştirilmedi, commit atılmadı.
> Bu belge tek çıktısıdır.
> **Tarih:** 6 Aralık 2026 · **Kök:** `C:\Users\semih\Documents\Qoder\anisync\app`
> **Okunan çekirdek:** `docs/system-analysis/README.md` + `05` raporu,
> `README.md`, `TODO.md` başı, `src/pages/Home.tsx`,
> `src/components/HowItWorksModal.tsx`, `src/components/Layout.tsx`,
> `src/pages/Onboarding.tsx`, `src/App.tsx`.
> **Kanıt kuralı:** Her olgusal iddia `dosya:satır` ile verilir. Kodda
> bulunmayan şeyler "tarama bulgusu" olarak işaretlenir; ürün yargıları
> "PM yorumu" diye ayrıca etiketlenir ve bir kanıta bağlanır.

---

## Yönetici özeti

### Dürüst cevap

**Neden gelinir?** Bugün sitede üç gerçek giriş nedeni var:
(1) günlük oyunlar — günün karakteri tahmini ANISYNCDLE
(`src/data/charactersPool.ts:392-397`), günün şarkısı Müzik Quizi
(`src/data/musicQuizData.ts:1528-1537`), günün anketi
(`src/hooks/useDailyPoll.ts:27-33`) ve haftalık meydan okuma
(`src/store/useWeeklyChallengeStore.ts:132-137`);
(2) yayın takvimi + hatırlatıcı — haftalık canlı takvim
(`src/pages/AiringCalendar.tsx:78-100`) ve ICS/Google Calendar dışa
aktarımı (`src/store/useReminderStore.ts:297-369`);
(3) topluluk — sosyal akış (`src/pages/Home.tsx:355`), KÖŞE sohbeti
(`src/components/Layout.tsx:714`) ve birlikte izleme odaları
(`src/pages/WatchParty.tsx:21-38`).

**Neden kalınır?** Kalıcılık bugün tek bir güçlü çekirdeğe dayanıyor:
listesini kurmuş kullanıcının yarım kalan bölümleri ve izleme durumu
(`src/types.ts:27-33`, `src/context/AppStore.tsx:857-869`).
Bunun dışında kalıcılık, *günlük ritmi olan küçük oyunlar + seri/XP
teşviki* kombinasyonuna yaslanıyor: günlük giriş XP'si ve seri
kilometre bonusu (`src/lib/xp.ts:57-58,78-84`; tetikleyici
`src/components/XpBridge.tsx:50-66`). PM yorumu: bu kombinasyon
"Wordle tipi günlük alışkanlık" için doğru iskelet, ama içerik
havuzları kendini yenilemediği için (bkz. Bulgu 3.7, 3.9) alışkanlık
birkaç hafta içinde tükenir.

**En zayıf halka:** Dönüş *bildirimi* yok. Sunucu push ve e-posta
kanalı kodda yok; hatırlatıcılar yalnız uygulama açıkken çalıyor
(`src/components/Layout.tsx:187-216`; dürüst metin
`src/i18n/locales/tr.ts:360`). Yani site, kullanıcıyı geri çağıramıyor;
kullanıcının kendiliğinden geri gelmesini bekliyor.

**En güçlü halka:** Dürüstlük kültürü. 05 ürün dürüstlüğü denetimi,
presence "yaklaşık" etiketinin, AI kapalıyken "küratörlü" kartının ve
sahte izleyici sayısının kaldırılmasının kodda gerçekten uygulandığını
doğruluyor (`docs/system-analysis/05-product-honesty-dead-features.md:23-27`).
PM yorumu: anime topluluğunda güven, rakiplerden (MAL/AniList) ayrışan
nadir bir değerdir; ürün bunu pazarlama dilinde henüz kullanmıyor.

### İki soruya tek tablo

| Soru | Bugünkü cevap | Kanıt |
|---|---|---|
| Yarın geri gelmek için ne var? | Günün karakteri (DLE), günün şarkısı, günün anketi, günün önerisi, günün sorusu, seri/XP | `src/data/charactersPool.ts:392-397`; `src/data/musicQuizData.ts:1528-1537`; `src/hooks/useDailyPoll.ts:29-33`; `src/hooks/useDailyPicks.ts:38-54`; `src/data/dailyPrompts.ts:185-197`; `src/lib/xp.ts:78-84` |
| Bir hafta sonra geri gelmek için ne var? | Haftalık meydan okuma (sabit 50 soru), haftalık yayın takvimi, XP continues | `src/store/useWeeklyChallengeStore.ts:183-205`; `src/pages/AiringCalendar.tsx:78-100` |
| Bir ay sonra geri gelmek için ne var? | Liste takibi + KÖŞE + Watch Party (ağ etkisi varsa) | `src/pages/MyList.tsx:63-76`; `src/components/GlobalChat.tsx:1039-1044`; `src/pages/WatchParty.tsx:100-115` |
| Kullanıcı geri çağrılabiliyor mu? | **Hayır** — yalnız uygulama açıkken tarayıcı bildirimi | `src/components/Layout.tsx:200-207`; `src/i18n/locales/tr.ts:360` |
| Dönüş ölçülebiliyor mu? | Kısmen — cihaz-gün sayacı + rıza kapılı GA4; kohort yok | `src/hooks/useSiteVisits.ts:96-105`; `src/lib/analytics.ts:104-106,215-238` |

---

## Güçlü yanlar

1. **Tek çatıda tracker + takvim + topluluk + oyun.** Ürün kendini
   "hepsi bir arada platform" diye tanımlıyor (`README.md:3-7`):
   izleme listesi, canlı sezon takvimi, sosyal akış, Watch Party,
   dört oyun ailesi ve XP sistemi aynı kabukta. PM yorumu: bu genişlik
   ilk keşifte cazip, derinlikte ise §4'teki yorgunluğu üretiyor.
2. **Günlük döngü iskeleti doğru kurulmuş.** DLE deterministik günlük
   karakter (`src/data/charactersPool.ts:392-397`), Müzik Quizi
   deterministik günlük şarkı (`src/data/musicQuizData.ts:1534-1537`),
   günün anketi gün-indeksi rotasyonu (`src/hooks/useDailyPoll.ts:29-33`),
   günün önerisi gün-kaydırmalı canlı AniList trendi
   (`src/hooks/useDailyPicks.ts:48-54`). Hepsi "herkes aynı gün aynı
   içeriği" ilkesini paylaşıyor — paylaşılabilirlik için doğru desen.
3. **Seri ekonomisi düşünülmüş.** Günlük giriş + seri kilometre
   bonusları (3/7/14/30 gün → 10/25/60/150 XP) ve idempotent defter
   (`src/lib/xp.ts:78-84,283-323`); misafir XP'si giriş yapınca hesaba
   taşınıyor (`src/store/useXpStore.ts:114-132`). PM yorumu: bu, dönüş
   ölçümü için de kullanılabilecek bir varlıktır (bkz. Bulgu 6).
4. **Keşif motoru gerçek ve sınırsız.** Rastgele seçim AniList
   POPULARITY 1–15. sayfalarından, oturum içinde tekrar etmeyen havuzla
   (`src/hooks/useAnimeData.ts:152-153,254-285`). "Bugün ne izlesem?"
   sorusuna bugün MAL/AniList'ten hızlı cevap veren bir yüzey.
5. **Bölgesel farklılaşma (CN/JP).** Discover'da ülke filtresi ve
   donghua/manhua rafı var (`src/pages/Discover.tsx:39-42,78-103`;
   `README.md:52-56` ve `TODO.md:52-56` tamamlandı kaydı). Rakiplerin
   (MAL/AniList) zayıf kaldığı xianxia/donghua rafı, niş ama gerçek
   bir ayrışma noktası.
6. **Liste aktarımı var.** MAL `animelist.xml` / AniList JSON içe
   aktarma, batch zenginleştirme ile (`README.md:19`;
   `src/pages/MyList.tsx:130-136` içe aktar düğmesi). PM yorumu:
   rakipten göç eden kullanıcı için kritik sürtünme azaltıcı.
7. **Modal orkestrasyon disiplini.** Günlük modallar birbirini
   ezmiyor (rehber bekleniyor, modal açıkken erteleniyor):
   `src/components/DailyModalManager.tsx:52-63,118-146`;
   `src/pages/Home.tsx:116-118`. Sorun çakışma değil, ilk
   oturumdaki toplam kesinti sayısı (§1.3).
8. **Haber tazeleme ritmi tanımlı.** `/api/refresh-news` cron'u günde
   bir çalışıyor (`vercel.json:35-39`).

---

## Bulgular

Seviyeler: 🔴 Yüksek (kalıcılığı/dönüşü doğrudan kırıyor) ·
🟠 Orta (sürtünme/kafa karışıklığı) · 🟡 Düşük (cilası eksik).

### 1. Değer önerisi: ilk 5 dakika

#### 1.1 🔴 İlk ekran bir değer önermiyor; bir besleme gösteriyor

- **Kanıt:** Ana sayfa başlığı yalnız bölüm adı ("home")
  (`src/pages/Home.tsx:191`); altında 5 sekmeli şerit
  (`src/pages/Home.tsx:202-267`) ve ilk içerik olarak gönderi
  bestecisi geliyor (`src/pages/Home.tsx:321-352`). Misafir bu
  besteciye yazıp gönderdiğinde işlem engelleniyor:
  `src/pages/Home.tsx:165-169`. Günün önerisi kartı akışta
  besteciden, topluluk akışından ve aktivite özetinden *sonra*
  geliyor (`src/pages/Home.tsx:354-389`).
- **Etki (PM yorumu):** İlk 5 saniyede kullanıcı "bu site bana ne
  verecek?" sorusunun cevabını görmüyor; "bir sosyal medya klonu"
  görüyor. Misafirin yapabildiği ilk anlamlı şey (okumak, keşfetmek,
  oynamak) bestecinin altında ve sekme gerisinde.
- **Öneri:** İlk karta günlük çekirdeği koy: günün karakteri +
  günün şarkısı + günün önerisi tek satırda. Besteciyi misafirde
  "giriş yapınca paylaş" ipucuyla pasifleştir ya da alta al.

#### 1.2 "Aha anı" rehberin arkasında; rehber 1,2 saniyede açılıyor

- **Kanıt:** İlk ziyarette kılavuz 1200 ms sonra otomatik açılıyor
  (`src/pages/Home.tsx:104-109`); store yalnız bir kez çalıştığını
  ve her kapanışta "görüldü" işaretlediğini söylüyor
  (`src/store/useHowItWorksStore.ts:30-51`). Kılavuz 4 adım:
  değer önerisi → Keşfet CTA → Liste CTA → topluluk
  (`src/components/HowItWorksModal.tsx:19-53`). Adım metinleri
  genel ("Her şey tek yerde", `src/i18n/locales/tr.ts:767`).
- **Etki (PM yorumu):** Kılavuz doğru tasarlanmış (doğrudan CTA'lar
  var, `src/components/HowItWorksModal.tsx:73-77,143-151`) ama
  *zamanlaması* değerden önce geliyor: kullanıcı hiçbir şeyi
  denemeden anlatımı dinliyor. Atlasa bile puan/öğe kazanmıyor;
  ilk somut ödül ancak Discover veya bir oyuna tıklayınca başlıyor.
- **Ölçüm boşluğu:** Kılavuz dosyasında olay takibi yok (tarama:
  `src/components/HowItWorksModal.tsx` içinde `trackEvent` çağrısı
  bulunamadı; import listesi `:1-7`). "Kılavuzu bitiren kaldı mı?"
  sorusu bugün cevaplanamaz.
- **Öneri:** Kılavuzu ilk değer anından *sonra* aç (ör. ilk liste
  ekleme veya ilk oyun sonrası) ya da adım 1'i tek cümlelik değer
  önerisi + "Hemen dene: günün karakteri" CTA'sı yap.

#### 1.3 Açılış kesintileri sıralı ama çok

- **Kanıt (zaman çizelgesi, koddan — PM tahmini prototip):**
  - t+0: GA4 rıza bandı (ayarlı ve kararsızsa) bağımsız görünür
    (`src/components/AnalyticsConsent.tsx:23-26,40`); modal
    deposunu kontrol etmez.
  - t+1,2 sn: HowItWorks (`src/pages/Home.tsx:105-108`).
  - Kılavuz kapanınca: günün önerisi popup'ı (günün ilk ziyareti,
    verisi hazırsa) (`src/pages/Home.tsx:116-131`).
  - ~4,5 sn sonra ve modal kalmayınca: günlük modal zincirinden
    ilki — anket → meydan okuma → Otaku DNA sırası
    (`src/components/DailyModalManager.tsx:76-114`).
  - 20 sn – 3 dk arası: ilk engagement slotu (saatli maarif)
    (`src/lib/engagementPopup.ts:40-43,71-79`), modal varken
    erteleniyor (`src/hooks/useEngagementPopup.ts:75-78`;
    `src/components/Layout.tsx:727`).
- **Etki (PM yorumu):** Orkestrasyon çakışmayı engelliyor ama ilk
  oturumda kullanıcı ardışık 3–4 kesintiyle karşılaşabiliyor.
  Kaydırmadan önce kapatma yorgunluğu, "aha"dan önce oluşuyor.
- **Öneri:** İlk oturumda kesinti bütçesi tanımla (ör. günde en
  fazla 2 otomatik yüzey); rıza bandını pratikte modal deposuna
  bağla; günlük zinciri ikinci ziyarete ertele.

#### 1.4 Misafir yetenek haritası: geniş okuma, dar yazma

- **Oku/oyna (misafir açık):** Discover (`src/App.tsx:79`),
  takvim (`src/App.tsx:78`), oyunlar (`src/App.tsx:71-77`),
  LifeSim (`src/App.tsx:77`). Liste misafirde yerelde çalışıyor ve
  giriş yapınca senkronlanacağı söyleniyor
  (`src/pages/MyList.tsx:149-157`; yerel kayıt
  `src/context/AppStore.tsx:805-814`).
- **Yaz (misafir kapalı/yumuşak duvar):** ana sayfa gönderisi
  (`src/pages/Home.tsx:165-169`), liste oylaması/oluşturma
  (`src/pages/Lists.tsx:213,303`), özet çevirisi
  (`src/pages/MediaDetail.tsx:102-106`).
- **Sohbet (sınırlı misafir):** KÖŞE'de günde 3 mesaj yalnız cihazda
  (`src/lib/anonQuota.ts:15`; uygulama
  `src/components/GlobalChat.tsx:614-627`).
- **Anket/meydan okuma:** misafirde yerel kayıt
  (`src/pages/WeeklyChallengePage.tsx:94-95` — "yerelde kaydedildi"
  toast'ı; anket `src/components/DailyPollModal.tsx:138`).
- **PM yorumu:** Duvar tasarımı olgun: sert duvar az, yumuşak duvar
  çok. Sorun duvar değil, *değerin duvarlardan önce görünmemesi*
  (bkz. 1.1). Misafir için en hızlı "aha" adayları — DLE, günün
  şarkısı, rastgele keşif — mobilde "Daha fazla" çekmecesinin
  arkasında kalıyor (§5.2).

#### 1.5 Kayıt sonrası onboarding doğru yerde, ama yalnız kayıtlıya

- **Kanıt:** `/onboarding` PrivateRoute arkasında
  (`src/App.tsx:91`); Layout, `anisync_onboarding_pending` bayrağı
  varsa yeni kullanıcıyı oraya yönlendiriyor
  (`src/components/Layout.tsx:234-244`). Akış: isim + handle +
  en az 2 tür seçmeden açılmıyor (`src/pages/Onboarding.tsx:71`);
  2+ türde canlı AniList önerileri tek dokunuşla listeye ekleniyor
  (`src/pages/Onboarding.tsx:45-63,108-120`); atla her an mümkün
  (`src/pages/Onboarding.tsx:103-106,169-174`).
- **Etki (PM yorumu):** Değer anı (kişiselleştirilmiş öneri) ancak
  kayıt + 2 tür + 550 ms debounce sonrasında geliyor. Misafir zevk
  profili ayrıca Otaku DNA ile kurulabiliyor
  (`src/components/TasteProfileSurveyModal.tsx:203`) — iki ayrı
  zevk toplama yolu, tek "beni tanı" anı yok (§4.3).

### 2. Dönüş nedenleri envanteri

| Mekanik | Doğal ritim | Kalıcılık kanıtı | Dayanıklılık riski |
|---|---|---|---|
| Günün karakteri (DLE) | Günlük | Deterministik gün (`src/data/charactersPool.ts:392-397`), streak istatistiği yerelde (`src/pages/AniSyncDle.tsx:32-51`) | 20 günlük permütasyon döngüsü (`src/lib/characterOrder.ts:6-8`); havuz yenileme boru hattı yok |
| Günün şarkısı | Günlük | Deterministik gün (`src/data/musicQuizData.ts:1528-1537`), streak (`src/store/useQuizStore.ts:66,132-146`) | Sabit küratörlü liste; synth yedek çalmıyor → ses hatası sessizliği (05 §2.4) |
| Günün anketi | Günlük | Gün rotasyonu (`src/hooks/useDailyPoll.ts:29-33`) | Koleksiyon boşsa kart gizleniyor (`src/hooks/useDailyPoll.ts:19-22`); seed'de yinelenen soru sorunu (05 §3.3) |
| Haftalık meydan okuma | Haftalık | Gün tamamlama + seri (`src/store/useWeeklyChallengeStore.ts:132-137`) | Sabit 50 soru; yalnız elle sıfırlama (`src/store/useWeeklyChallengeStore.ts:280-287`) — ikinci hafta yeni içerik yok |
| Günün önerisi | Günlük | Gün-kaydırmalı canlı trend (`src/hooks/useDailyPicks.ts:48-54`) | Aynı gün herkeste aynı içerik → kişisel değil, sinyal yoksa |
| Günün sorusu | Günlük | 12 soruluk rotasyon (`src/data/dailyPrompts.ts:185-197`; sayı `src/components/DailyPromptCard.tsx:24-26`) | 12 günde tekrar; yanıt gönderisi giriş istiyor (`src/pages/Home.tsx:165-169`) |
| Yayın hatırlatıcısı | Haftalık (bölüm günü) | Takvim + ICS/Google dışa aktarım (`src/store/useReminderStore.ts:297-369`) | Bildirim yalnız uygulama açıkken (`src/i18n/locales/tr.ts:360`) |
| XP / seri | Günlük | Günlük giriş + kilometre (`src/lib/xp.ts:57-58,78-84`) | Ödülün kendisi bir içerik değil; içerik yoksa seri boş kalır |
| KÖŞE sohbet | Sürekli | Okunmamış rozeti (`src/components/GlobalChat.tsx:317,1039-1044,1174-1178`), yanıt/anma | Soğuk başlatma: mesaj yoksa neden yok; geri çağırma kanalı yok |
| Watch Party | Eşzamanlı | Oda + senkron (`src/pages/WatchParty.tsx:100-115`) | Kimse yoksa lobi boş; giriş duvarı (`src/App.tsx:92-93`) |

- **Push/email:** Tarama bulgusu — FCM token/`getToken`, web-push
  aboneliği ve pazarlama e-postası kodda yok. Service worker yalnız
  kabuk+kapak önbelleği yapıyor, push dinleyicisi yok
  (`public/sw.js:31-51` dinleyicileri install/activate/fetch);
  kayıt `src/main.tsx:43-49`. E-posta yalnız şifre sıfırlama için
  kullanılıyor (`src/context/AppStore.tsx:624`).
  `TODO.md:85` KVKK e-posta kanalını açık madde olarak tutuyor.
- **PM yorumu:** En doğal ritim *bölüm günü* (takvim) ve *günlük
  oyun* ikilisi. İkisi de bugün "kullanıcı hatırlamazsa site de
  hatırlamıyor" durumunda. Dönüş problemi içerik değil, **erişim
  kanalı** problemi.

### 3. Bölüm bazında derinlik: tek başına dönme nedeni mi?

Sınıflar: **Güçlü** (tek başına yarın dönüşü açıklar) ·
**Koşullu** (başka koşul/altyapı varsa) · **Tek seferlik** (keşif
değeri var, ritmi yok).

| Bölüm | Sınıf | Kanıt / gerekçe |
|---|---|---|
| `/` Ana sayfa (akış) | Koşullu | Gönderi giriş istiyor (`src/pages/Home.tsx:165-169`); değer kartları akışın altında (`src/pages/Home.tsx:354-395`) |
| `/discover` Keşif | Koşullu | Rastgele motor tekrar etmiyor oturumda (`src/hooks/useAnimeData.ts:261-266`); bölge 18'lik liste (`src/pages/Discover.tsx:91`) — keşif anı güçlü, ritim yok |
| `/list` Benim listem | **Güçlü** | Bölüm sayacı + durum (`src/types.ts:27-33`); +1 bölüm otomatik tamamlama (`src/context/AppStore.tsx:857-869`); içe aktarma (`src/pages/MyList.tsx:130-136`) |
| `/lists` Topluluk listeleri | Tek seferlik | AniList listeleri + oylama (`src/pages/Lists.tsx:32-35,213`); listeye abone olma yok |
| `/calendar` Takvim | **Güçlü** (kanal kırılgan) | Haftalık canlı veri (`src/pages/AiringCalendar.tsx:78-100`); hatırlatıcı sözü uygulama-açık koşulunda (`src/i18n/locales/tr.ts:360`) |
| KÖŞE sohbet | Koşullu (ağ) | Okunmamış + yanıt/anma (`src/components/GlobalChat.tsx:1039-1044`); misafir 3/gün yerel (`src/lib/anonQuota.ts:15`) |
| `/dle` ANISYNCDLE | **Güçlü** (havuz sınırı) | Günlük determinist (`src/data/charactersPool.ts:392-397`); 20'lik döngü (`src/lib/characterOrder.ts:6-8`) |
| `/music-quiz` | **Güçlü** (ses riski) | Günlük şarkı (`src/data/musicQuizData.ts:1528-1537`); synth yedek ölü (05 §2.4) |
| `/voice-duel` | Tek seferlik+ | Rastgele 10'luk tur (`src/pages/VoiceDuel.tsx:25,86-99`), yerel rekor (`src/pages/VoiceDuel.tsx:17-24`); günlük tohumu yok |
| `/arcade` | Tek seferlik | 3 oyun (`src/pages/Arcade.tsx:21-25`), yerel rekor (`src/pages/Arcade.tsx:66,82-88`); günlük ritim/liderlik yok |
| `/anime-life-sim` | Tek seferlik (derin) | 30dk–1,5sa yaşam (`src/pages/AnimeLifeSim.tsx:104-108`), paralel yaşamlar (`src/pages/AnimeLifeSim.tsx:137-142`) — hafta sonu deneyimi |
| `/text-adventure` | Tek seferlik | Yerel kayıtla devam (`src/pages/TextAdventure.tsx:80-86`); sonlu oda/son üçlüsü verisi |
| `/watch-party` | Koşullu (eşzamanlı) | Giriş duvarı (`src/App.tsx:92-93`); odaya katılım XP 20/gün (`src/pages/WatchParty.tsx:103-107`) |
| `/challenge` | Koşullu (ilk hafta) | Seri bonusu (`src/store/useWeeklyChallengeStore.ts:132-137`); elle sıfırlama (`src/store/useWeeklyChallengeStore.ts:280-287`) |
| `/lore` | Tek seferlik | Sonlu küratörlü liste (`src/data/fanLore.ts:34`); XP tavanı (`src/lib/xp.ts:63`) |
| `/scenes` | Tek seferlik | 15 sahne sayımı 05'te doğrulandı (`docs/system-analysis/05-product-honesty-dead-features.md:418-419`); görüntülenen ilerlemesi yerel (`src/pages/IconicScenes.tsx:38-50`) |
| `/grid-maker` | Tek seferlik (üretim) | Giriş duvarı (`src/App.tsx:94`); değeri paylaşımda — akışa gönderme |
| `/online` | Tek seferlik | Bakış sayfası: presence + sayaç (`src/pages/OnlinePage.tsx:71-84,124`) |
| Haber sekmesi | Koşullu | Günlük cron (`vercel.json:35-39`); kaynak RSS/Jikan etiketi sorunu (05 §1.6) |
| Meme sekmesi | Tek seferlik | Dış API 30 meme (`src/components/MemeZone.tsx:30`); kalıcılık yok |
| `/profile` | Koşullu | Analiz grafikleri (`src/pages/Profile.tsx:13-18`); kendi profil girişe kapalı (`src/App.tsx:96`) |
| Manga/Oyun rafı (ana sayfa sekmesi) | Koşullu (zayıf) | Kütüphane yalnız localStorage (`src/components/MultiMediaHub.tsx:52,94-95`) — cihaz değişiminde kaybolur |

#### 3.1 🔴 Haftalık meydan okuma kendini yenilemiyor

- **Kanıt:** Banka sabit tanım (`src/data/weeklyChallengeBank.ts:136`);
  ilerleme `anisync_weekly_challenge_v2` anahtarıyla kalıcı
  (`src/store/useWeeklyChallengeStore.ts:290-293`); sıfırlama yalnız
  elle (`src/store/useWeeklyChallengeStore.ts:280-287`).
- **Etki:** İlk hafta güçlü bir dönüş nedeni; ikinci hafta aynı
  sorular. "Haftalık" adı, haftalık yeni içerik vaadi veriyor ama
  kodda hafta-rotasyonu yok (tarama: store'da otomatik rotasyon
  bulunamadı, yalnız `resetProgress`).
- **Öneri:** Hafta anahtarlı banka (örn. `weekKey` ile soru kaydırma)
  ya da sezonda bir yenileme. En azından isimlendirmeyi gerçeğe çek.

#### 3.2 🟠 Günlük oyun havuzları tükeniyor

- DLE: her karakter döngüde bir kez, 20 günlük periyotlar
  (`src/lib/characterOrder.ts:6-8,74-80`).
- Müzik: gün-hash % liste uzunluğu
  (`src/data/musicQuizData.ts:1534-1537`) — liste sabit ve elle
  küratörlü (başlık yorumu yok ama dosya yapısı sabit liste
  `src/data/musicQuizData.ts:28`).
- Günün sorusu: 12 soru (`src/data/dailyPrompts.ts:12`; sayaç
  `src/components/DailyPromptCard.tsx:24-26`).
- PM yorumu: Üçü de dürüst küçük havuzlar; sorun içerik operasyonunun
  ürünleşmemesi. TODO'daki otomasyon planı ("AI taslak → insan onayı
  → yayın", `TODO.md:20`) bu boru hattının taslağı zaten.

#### 3.3 🟠 İki detay sayfası, iki yarım deneyim

- **Kanıt:** `/anime/:id` ve `/media/:id` ayrı rotalar
  (`src/App.tsx:84-85`). Anime detayında puanlama/yorum/inceleme
  bileşenleri var (`src/pages/AnimeDetail.tsx:13-15`); medya
  detayında ilişkiler + dış bağlantılar var ama topluluk
  puanlaması yok (`src/pages/MediaDetail.tsx:348-395`).
  İki dosyada da karakter/seslendirmen/staff bölümü taramada yok
  (bkz. §5).
- **Etki (PM yorumu):** Kullanıcı hangi sayfada "yarım" kaldığını
  bilemez; MAL/AniList alışkanlığındaki "tek sayfa = her şey"
  beklentisi kırılır. MAL-id'li anime medya sayfasından anime
  sayfasına düğmeyle geçiliyor (`src/pages/MediaDetail.tsx:282-289`)
  — bu köprü var ama birleştirme değil.

### 4. Fazlalıklar (05 ile çapraz doğrulandı + kendi gözlemlerim)

#### 4.1 Menü kalabalığı: 18 öğe, yanlış grup etiketi 🟠

- **Kanıt:** Sol menü 4 grupta 18 öğe (`src/components/Layout.tsx:53-92`).
  "Sosyal" grubunun içinde (`src/components/Layout.tsx:64-75`)
  Watch Party ve Online'ın yanında Müzik Quizi, Voice Duel, Arcade,
  Metin Macerası, DLE ve Meydan Okuma duruyor — yani grubun yarısı
  oyun. 05 raporu rota↔menü tutarlılığını ✅ diye işaretliyor
  (`docs/system-analysis/05-product-honesty-dead-features.md:341-346`);
  tutarlılık var, **anlamsal gruplama yok** (kendi gözlemim).
- **Etki:** Yeni kullanıcı "oyunlar nerede?" sorusuna menüden cevap
  bulamıyor; oyunlar sosyalin altında saklanıyor.
- **Öneri:** Grubu ikiye böl: *Birlikte* (Watch Party, KÖŞE, Online)
  ve *Oyna* (DLE, Müzik, Voice Duel, Arcade, Metin, Meydan Okuma,
  LifeSim). Öğe sayısı aynı, zihinsel model düzelir.

#### 4.2 İki liste sistemi + tek harf farkı 🟠 (05 §4.1 ile aynı)

- **Kanıt:** Kişisel adlandırılmış listeler
  `users/{uid}/customData/namedLists`'ta
  (`src/context/AppStore.tsx:667,712`); topluluk listeleri ayrı
  koleksiyonda oylanıyor (`src/pages/Lists.tsx:197,215-224`). Rotalar: `/list` vs `/lists` (`src/App.tsx:82,95`).
- **Kendi gözlemim:** Kişisel listeden topluluğa yayın köprüsü yok;
  ikisi de "liste" kelimesiyle anılıyor. PM yorumu: `/list`'teki
  kullanıcı "listemi yayınladım" sanıp `/lists`'te arayabilir.

#### 4.3 Aynı işi yapan yüzey çoğulluğu 🟠 (05 §4.3/§4.4 ile aynı + genişletme)

- **Öneri:** `UnifiedRecommendationHub` üç sekme + günün önerisi
  kartı/popup'ı + zevk eşleşmesi + Discover tür görselleştirmesi
  (05 §4.3). Kendi eklemem: ana sayfada aktivite de üç yüzeyde —
  akış içi kompakt liste (`src/pages/Home.tsx:358`), Aktivite
  sekmesi (`src/pages/Home.tsx:405`), sağ ray "canlı akış" kartı
  (`src/pages/Home.tsx:445-463`). Takvim de üç yüzeyde (05 §4.4):
  sayfa, modal, widget.
- **Etki (PM yorumu):** Veri çakışması yok; kullanıcının "öneri/
  aktivite nerede?" arama maliyeti var. Her yüzey kendi içinde
  dürüst (05 §4.3) ama toplamı bir ürün değil, bir panayır hissi
  veriyor.

#### 4.4 Ölü/yarı-ölü yüzeyler 🟡 (05 ile aynı)

- Sahte "yakında" düğmeleri (ana sayfa resim/etiket)
  (`src/pages/Home.tsx:335-340`; 05 §2.6).
- Müzik synth yedeği çalmıyor (05 §2.4).
- `follow` i18n anahtarı 4 dilde duruyor ama UI'da
  `t('follow')` çağrısı taramada bulunamadı
  (`src/i18n/locales/tr.ts:44` — kendi tarama bulgum).
  PM yorumu: takip özelliği "varmış gibi" duran bir kelime;
  ya bağla ya kaldır.

#### 4.5 🔴 Günün anketi operasyona bağımlı, ürüne değil

- **Kanıt:** Anket koleksiyonu boşsa kart tamamen gizleniyor
  (`src/hooks/useDailyPoll.ts:19-22`); tohumlama admin panelinde.
  Seed sayısındaki "50" iddiası yanlış: 62 kayıt, 8 tekrar
  (05 §3.3, `docs/system-analysis/05-product-honesty-dead-features.md:396-405`).
- **Etki:** En görünür günlük mekaniklerden biri, bir admin
  tıklamasına bağlı. Boşsa ana sayfa sağ rayında boş durum kartı
  (`src/pages/Home.tsx:484-492`).
- **Öneri:** 05'teki P0 düzeltmesi (gerçek sayıyı yaz, tekrarları
  kaldır) + anketi kod tarafındaki statik havuza bağlayıp koleksiyonu
  yalnız oylar için kullanmak.

### 5. Eksikler: rakip beklentisi + mobil

#### 5.1 Rakip (MAL / AniList / Kitsu) beklentisi olup sitede ince/yanlış olanlar

- **Gelişmiş arama filtreleri 🟠:** Arama parametreleri yalnız
  sorgu/tür/ülke/sayfa (`src/lib/api/anilist.ts:243-257`). Yıl,
  sezon, format, skor aralığı, durum, stüdyo filtreleri UI'da yok
  (format yalnız içsel light-novel ayrımı,
  `src/lib/api/anilist.ts:330`). MAL/AniList kullanıcısının ilk
  beklentisi "yıla ve skora göre süz" dür.
- **Liste derinliği 🟠:** Kayıt modeli yalnız durum/puan/bölüm/
  eklenme tarihi (`src/types.ts:27-33`). Başlangıç-bitiş tarihi,
  yeniden izleme (rewatch) sayısı, bölüm bazlı not yok. Manga
  takibi ayrı ve yalnız cihazda (`src/components/MultiMediaHub.tsx:14-24,52`).
- **Kişi sayfaları 🟠:** İki detay dosyasında karakter/
  seslendirmen/staff bölümü bulunamadı (tarama: `src/pages/AnimeDetail.tsx`
  ve `src/pages/MediaDetail.tsx` karakter/staff desenleri boş;
  medya detayında ilişkiler var `src/pages/MediaDetail.tsx:348-372`
  ama kişiler yok). MAL/AniList'in karakter sayfası beklentisi
  karşılıksız.
- **Takip grafı / kişiselleştirilmiş akış 🟠:** Kod yorumu takip
  ilişkisi uydurmadığını açıkça söylüyor
  (`src/hooks/useTasteMatches.ts:22`). Akış küresel; "takip
  ettiklerim" filtresi yok. PM yorumu: KÖŞE ve akışın ağ etkisi
  buradan beslenemiyor.
- **Bildirim merkezi 🟠:** Header'daki zil yalnız yayın
  hatırlatıcısını açıyor (`src/components/Layout.tsx:541-551,635-647`).
  Yanıt/anma bildirimleri yalnız sohbet açılınca görünüyor
  (okunmamış özeti `src/components/GlobalChat.tsx:317`).
  MAL/AniList/Kitsu'daki "bana yazıldı" kutusu yok.
- **Bölüm bazlı tartışma rotası 🟡:** Rota listesinde
  (`src/App.tsx:66-104`) bölüm/discussion rotası yok; tartışma
  genel akış ve genel odalarda. AniList'in bölüm thread'i
  alışkanlığı buraya taşınmamış.
- **Neyin var olduğu (dürüstlük için):** Topluluk puanlama ve
  inceleme var (`src/components/StarRating.tsx:43-122`;
  `src/components/AnimeCommunityReviews.tsx:51-69,106-112`),
  sezon listeleri var (`README.md:23`), MAL/AniList aktarımı var
  (`src/pages/MyList.tsx:130-136`). Eksik "hiç yok" değil,
  "dağınık ve sığ" — PM yorumu.

#### 5.2 Mobil boşluklar 🟠

- **Sağ ray mobilde yok:** Günün sorusu, XP kartı, bugünün yayını
  yalnız masaüstü rayında (`src/pages/Home.tsx:442` gizli lg;
  kartlar `:566,633,636`). Mobil şerit yalnız 5 kısayol taşıyor
  (`src/pages/Home.tsx:271-304`) + Online özeti (`:306`).
  PM yorumu: mobil kullanıcı günlük soruyu ve serisini raftaki
  kadar göremiyor; dönüş döngüsünün iki halkası mobilde zayıf.
- **Kılavuz metni masaüstüne yazılmış:** Adımlar "Sol menü →
  TAKİP → KEŞFET" diyor (`src/i18n/locales/tr.ts:779-781`); sol
  menü mobilde yok (alt bar + çekmece,
  `src/components/Layout.tsx:730-805,807-902`). Kendi gözlemim.
- **Mobilde 5 birincil sekme + çekmece iki katmanlı:** Birinciller
  `src/components/Layout.tsx:97-101`; kalan 13 öğe "Daha fazla"
  çekmecesinde. PM yorumu: oyunlar ve takvim dahil kritik ritimler
  ikinci dokunuşa düşüyor; manifest kısayolları
  (`public/manifest.webmanifest:43-64`) bunu ancak kurulu PWA'da
  telafi eder, kurulum istemi kodu taramada yok
  (`beforeinstallprompt` bulunamadı).
- **Üst bar kalabalığı:** Mobil header'da dil + arama + zil +
  giriş/avatar aynı satırda (`src/components/Layout.tsx:495-571`);
  tema seçici 430 px altında gizleniyor (`:496-499`).
- **KÖŞE keşfi:** Sohbetin rotası yok; yalnız FAB
  (`src/components/GlobalChat.tsx:1161-1179`; mobil konum `:939`)
  ve menüde sohbet öğesi yok (`src/components/Layout.tsx:53-92`).

### 6. Ölçülebilirlik: dönüşü bugün ölçmek mümkün mü?

#### 6.1 Var olanlar

- **Ziyaret sayacı (cihaz-gün):** Her cihaz günde bir kayıt
  (`src/hooks/useSiteVisits.ts:137-141`; kayıt yükü yalnız zaman +
  ülke/bölge `:67-79`); 5 periyot topluluk agregasyonu
  (`src/hooks/useSiteVisits.ts:96-105`); okunamazsa "bu cihaz"
  yedeği (`src/hooks/useSiteVisits.ts:152-158`); 90 gün ülke
  kırılımı (`src/hooks/useSiteVisits.ts:184-185,208-216`).
- **GA4 (rıza + env kapılı):** Kimlik yoksa tamamen kapalı
  (`src/lib/analytics.ts:19,59-60`); rıza yoksa gtag yüklenmiyor
  (`src/lib/analytics.ts:104-106`); rota görünümü kimliksiz
  sadeleştirilerek gönderiliyor
  (`src/components/AnalyticsRouteTracker.tsx:15-18`;
  `src/lib/analytics.ts:179-190`).
- **Dönüşüm olayları:** `signup`, `first_list_add`,
  `first_game_finish` tarayıcı başına bir kez
  (`src/lib/analytics.ts:215-238`; çağrılar
  `src/context/AppStore.tsx:521,812`,
  `src/pages/AniSyncDle.tsx:280,299` örnekleri).
- **Zevk döngüsü olayları:** `taste_saved`, `recommendation_opened`,
  `recommendation_added`, `taste_match_opened`, `taste_feedback`
  (`src/lib/analytics.ts:44-50`).
- **Presence:** Son 5 dk üye listesi + bugün aktif üye
  (`src/pages/OnlinePage.tsx:46-49`; pencere 05 §1.1'de belgeli).
- **Ürün içi seri:** XP defterinde günlük seri tutuluyor
  (`src/lib/xp.ts:101-106`) ve hesapta uzak kopyası var
  (`src/lib/xpSync.ts:29-31,44`).

#### 6.2 Yok olanlar 🔴

- **D1/D7 kohortu yok:** Repoda kohort/retention hesabı bulunamadı
  (tarama: `cohort|retention|D1|D7` desenleri sonuçsuz). Ziyaret
  kaydı kimliksiz zaman damgası olduğu için
  (`src/hooks/useSiteVisits.ts:72-75`) cihazdan kişi kohortu
  üretilemez. PM yorumu: "kaç kişi yarın döndü?" sorusu bugün
  sorulamıyor.
- **Kullanıcı kimliği GA4'e bağlanmıyor:** `set_user_id` çağrısı
  taramada yok. Rıza vermeyen kullanıcının tamamı örneklem dışı
  (`src/lib/analytics.ts:200` kapısı) — ölçüm yanlı ve eksik.
- **Kılavuz/misafir hunisi görünmez:** HowItWorks dosyasında olay
  takibi yok (§1.2); misafir→kayıt dönüşümü yalnız tarayıcı-bazlı
  tek seferlik bayrakla (`src/lib/analytics.ts:207-213` yorumu
  dürüst sınırı yazıyor).
- **İçerik tükenmesi ölçülmüyor:** Haftalık bankanın bitip
  bitmediği, DLE havuzunun tekrarı gibi "içerik sağlığı"
  metrikleri olay şemasında yok.
- **Öneri (P0):** (1) İlk kayıt tarihini `users` belgesine yazıp
  (varsa) seri/zaman damgasından basit D1/D7 agregasyonu üreten
  bir okuma işi; (2) rızalı kullanıcıda `set_user_id`;
  (3) kılavuz adım olayları; (4) cihaz-gün sayacını pazarlama
  metriklerinden ayırıp "tahmini tekil kullanıcı" diye etiketle.
  Hepsi mevcut KVKK desenini (allowlist, `src/lib/analytics.ts:27-36`)
  bozmadan eklenebilir.

---

## Eksik / fazla tablosu (özet)

| # | Fazla (yalnızlaştır/çıkar) | Kanıt | Seviye |
|---|---|---|---|
| F1 | Ana sayfa sağ rayındaki 3 aktivite yüzeyi → 1 | `src/pages/Home.tsx:358,405,445-463` | 🟠 |
| F2 | İki liste rotası `/list` vs `/lists` | `src/App.tsx:82,95` | 🟠 |
| F3 | İki detay sayfası (`/anime/:id`, `/media/:id`) | `src/App.tsx:84-85` | 🟠 |
| F4 | Öneri yüzeyleri (hub + kart + popup + eşleşme) | `src/pages/Home.tsx:361-394` | 🟡 |
| F5 | "Sosyal" grubunda oyunlar | `src/components/Layout.tsx:64-75` | 🟠 |
| F6 | Ölü "yakında" düğmeleri + `follow` anahtarı | `src/pages/Home.tsx:335-340`; `src/i18n/locales/tr.ts:44` | 🟡 |
| F7 | İki zevk toplama yolu (onboarding + Otaku DNA) | `src/pages/Onboarding.tsx:71`; `src/components/TasteProfileSurveyModal.tsx:203` | 🟡 |

| # | Eksik (ekle/güçlendir) | Kanıt (bugünkü sınır) | Seviye |
|---|---|---|---|
| E1 | Sunucu push / e-posta dönüş kanalı | yalnız açık-uygulama bildirimi `src/i18n/locales/tr.ts:360` | 🔴 |
| E2 | D1/D7 kohort ölçümü | tarama: kohort kodu yok; kayıt kimliksiz `src/hooks/useSiteVisits.ts:72-75` | 🔴 |
| E3 | Haftalık bankanın otomatik yenilenmesi | yalnız elle sıfırlama `src/store/useWeeklyChallengeStore.ts:280-287` | 🔴 |
| E4 | Bildirim merkezi (yanıt/anma) | zil yalnız hatırlatıcı `src/components/Layout.tsx:541-551` | 🟠 |
| E5 | Takip grafı + kişiselleştirilmiş akış | uydurulmuyor `src/hooks/useTasteMatches.ts:22` | 🟠 |
| E6 | Gelişmiş filtre (yıl/skor/format) | parametreler `src/lib/api/anilist.ts:243-257` | 🟠 |
| E7 | Liste alanları (tarih, rewatch, bölüm notu) | model `src/types.ts:27-33` | 🟠 |
| E8 | Kişi (karakter/VA) sayfaları | iki detay dosyasında yok (tarama §5.1) | 🟠 |
| E9 | Mobil ana sayfada günlük soru/seri/takvim kartları | ray gizli `src/pages/Home.tsx:442` | 🟠 |
| E10 | Sohbet rotası/keşfedilebilirliği | yalnız FAB `src/components/GlobalChat.tsx:1161-1179` | 🟡 |

---

## Fırsatlar (öncelik sırasıyla)

### P0 — kalıcılığı doğrudan açar

1. **Geri çağırma kanalını kapat.** Web push (SW'e push dinleyicisi
   + abonelik) ya da en ucuzu: ICS/Google Calendar'ı hatırlatıcıda
   varsayılan eylem yapmak (hazır:
   `src/store/useReminderStore.ts:297-369`). Bugün bildirim yalnız
   uygulama açıkken (`src/i18n/locales/tr.ts:360`;
   `src/components/Layout.tsx:187-216`) — takvim ritmi yarım.
2. **Dönüşü ölç.**
   - Ne: D1/D7 kohortu (kayıt tarihi + seri/zaman damgası),
     rızalı `set_user_id`, kılavuz olayları.
   - Kanıt: bugünkü sınırlar §6.2; kullanılabilecek varlık XP
     serisi (`src/lib/xpSync.ts:29-31`).
3. **İlk ekranı günlük çekirdeğe çevir.**
   - Ne: Akışın üstüne günün karakteri + şarkısı + önerisi kartı;
     besteciyi misafirde pasifleştir.
   - Kanıt: bugünkü sıra `src/pages/Home.tsx:321-395`;
     engel `:165-169`.
4. **İçerik yenileme operasyonu kur.**
   - Ne: Hafta anahtarlı meydan okuma rotasyonu; DLE/müzik havuz
     genişletme; anket seed düzeltmesi (05 P0).
   - Kanıt: §3.1, §3.2, §4.5.

### P1 — sürtünmeyi azaltır

5. **IA'yı sadeleştir:** menü gruplarını *Birlikte / Oyna / Keşfet /
   Hesabım* yap; `/list`–`/lists` adlandırma çakışmasını çöz
   (05 §4.1 köprü önerisi dahil); iki detay sayfasını tek
   sayfada birleştir (ilişkiler + puanlama + kişiler aynı sayfada).
6. **KÖŞE'yi rota yap:** menüde öğe + mobilde etiketli giriş;
   yanıt/anma bildirimlerini zil merkezinde topla (E4+E10).
7. **Mobil ana sayfayı pariteye çek:** günlük soru + seri kartı +
   bugün yayında şeridini mobil şeride ekle (§5.2).
8. **Kılavuz zamanlaması:** ilk değer anından sonraya ertele;
   mobil metinleri düzelt (`src/i18n/locales/tr.ts:779-781`).

### P2 — derinleştirme

9. **Gelişmiş filtreler:** yıl/sezon/format/skor aralığı
   (`src/lib/api/anilist.ts:243-257` genişletmesi).
10. **Liste derinliği:** başlangıç-bitiş tarihi, rewatch sayısı,
    manga bölüm takibini hesap senkronuna al
    (`src/components/MultiMediaHub.tsx:52` cihazdan buluta).
11. **Kişi sayfaları:** karakter/seslendirmen/staff bölümü
    (iki detay dosyasına da).
12. **Takip grafı:** `follow` anahtarını gerçekten bağla;
    akışa "takip ettiklerim" filtresi (E5).

---

## Yöntem notu ve sınırlar

- Kod okumaya dayalıdır; canlı ortam test edilmedi (05 aynı sınırı
  bildirir:
  `docs/system-analysis/05-product-honesty-dead-features.md:603-605`).
  "Tahmini" zaman çizelgesi kod zamanlayıcılarından türetilmiştir;
  ölçüm boşluğu §6.2.
- "Tarama bulgusu" yoklukları desen aramasına dayalıdır; mutlak
  yokluk iddiası değildir. Boyut çaprazları:
  `docs/system-analysis/README.md:8-15`.
