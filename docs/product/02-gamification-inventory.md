# 02 — Oynanış / İlerleme Envanteri (AniSync / KÖŞE)

*Tür: salt-okunur kod denetimi (kod değişikliği yok). Tarih: 6 Aralık 2026. Kapsam: XP, karma/seviye, rozetler, seriler (streak), günlük/haftalık döngüler, kimlik profili, sosyal geri dönüş ve analytics ölçümü. Tüm iddialar `dosya:satır` kanıtlıdır.*

## 0. Yönetici özeti

- Sitede **tek ilerleme sayısı yok; dört ayrı "XP" görünümlü sayı** var: türetilmiş
  izleme karması, etkileşim XP defteri, haftalık meydan okuma XP'si ve rozetlerdeki
  (hesaba hiç geçmeyen) `karmaReward` etiketi. Bunların yalnızca adı birbirine bağlı.
- En güçlü omurga **etkileşim XP defteri** (`src/lib/xp.ts` + `useXpStore`): idempotent,
  günlük tavanlı, misafir→hesap birleşmeli ve Firestore'a senkronlanıyor. Ancak
  **XP'nin harcandığı hiçbir yer yok** (sink yok); tek kullanımı seviye + liderlik
  tablosu + 500 XP'de doğrudan sohbet odası açma ayrıcalığı.
- **Hiçbir seride dondurma/grace koruması yok.** XP serisi bir gün atlarsa 1'e düşer;
  müzik quiz serisi yenilgide 0'lanır; haftalık seri ardışık gün şartı arar.
- Kullanıcı günde **7–9 tamamlanabilir döngü** görür ama bunların hiçbirini tek panelde
  toplayan bir "görev listesi" yoktur; otomatik modallar günde en fazla 1 görevi açar.
- Ölçüm yalnızca **zevk döngüsüne** (taste_saved vb.) ve 3 aktivasyon dönüşümüne bağlı;
  XP kazanımı, seviye atlama, seri, anket oyu, haftalık ilerleme ve rozetlerin hiçbiri
  analytics'e gitmez.

---

## 1. Mekanizma envanter tablosu

`Kalıcılık`: `C` = cihaz (localStorage), `F` = Firestore, `F+C` = ikisi.

| # | Mekanizma | Kaynak (tetik) | Ödül | Görünürlük | Kalıcılık |
|---|---|---|---|---|---|
| 1 | Günlük giriş XP | `XpBridge` her gün `visit()` (`src/components/XpBridge.tsx:52-66`) | +10 XP, seri kilometre bonusu | Toast; anasayfa rütbe kartı (`OtakuLevelBadge.tsx:133-138`) | F+C (`src/lib/xpSync.ts:38-62`) |
| 2 | Seri kilometre bonusu | 3/7/14/30. gün (`src/lib/xp.ts:79-84`) | +10/+25/+60/+150 XP | Toast (`XpBridge.tsx:59-64`) | F+C |
| 3 | DLE oyun bitişi | AniSyncDle tur sonu (`src/pages/AniSyncDle.tsx:202-209`) | 20/30/40 XP (zorluk), kayıp 5 | Toast (`xp_award_toast`) | F+C |
| 4 | Voice Duel turu | tur bitirme (`src/pages/VoiceDuel.tsx:192-200`) | +10 XP, günde 3 hak | Toast | F+C |
| 5 | Liste ekleme | `addToWatchlist` (`src/context/AppStore.tsx:803`) | +5 XP (sessiz, toast yok: `:804`) | Dolaylı (karmaya da girer) | F+C |
| 6 | Forum gönderisi | `addForumPost` (`AppStore.tsx:1012`) | +15 XP, günde 2 | Toast | F+C |
| 7 | Forum yorumu | `addComment` (`AppStore.tsx:1086,1097`) | +5 XP, günde 4 | Toast | F+C |
| 8 | Fan lore açma | spoiler açma (`src/pages/FanLore.tsx:61-67`) | +5 XP, günde 6 | Toast | F+C |
| 9 | İkonik sahne açma | kart detayı (`src/pages/IconicScenes.tsx:117-125`) | +5 XP, günde 6 | Toast | F+C |
| 10 | Watch Party katılımı | odaya giriş (`src/pages/WatchParty.tsx:101-107`) | +20 XP, günde 1 | Toast | F+C |
| 11 | İzleme karması (türetilmiş) | liste/puan/bölüm/quiz skorundan hesap (`src/data/badgeData.ts:197-213`) | Seviyeye taban (taban 50) | Rütbe kartları, profil başlığı | Liste verisiyle (F/C) yeniden türetilir |
| 12 | Karma+XP toplam seviye | `computeOtakuLevel` (`src/lib/otakuLevel.ts:24-57`) | 30 kademe, 6 rütbe | Anasayfa kartı, profil, KÖŞE kenar çubuğu | Türetilir |
| 13 | Günlük XP hedefi (100) | günün etkileşim XP'si (`src/lib/xp.ts:23`) | Çubuk dolar, yeşile döner | Yalnız anasayfa rütbe kartı (`OtakuLevelBadge.tsx:113-132`) | Defterden türetilir |
| 14 | 12 ana rozet | liste/quiz/puan eşikleri (`src/data/badgeData.ts:50-195`) | Etikette "+N XP" (gerçekte verilmez, §3) | Profil rozet ızgarası (`OtakuRankBadges.tsx:292-358`) | Türetilir (koşul anlık hesap) |
| 15 | Öne çıkan rozet | rozet detayından seçim (`OtakuRankBadges.tsx:427-435`) | Profil başlığında kimlik rozeti | Profil başlığı (`Profile.tsx:240-248`) | Yalnız C (`user_featured_badge`, `Profile.tsx:53-60`) |
| 16 | Haftalık 50 soru XP'si | soru cevaplama (`src/store/useWeeklyChallengeStore.ts:90-147`) | 10/15 XP + gün bitirme +50 | Challenge sayfası/modal/widget | Yalnız C (`anisync_weekly_challenge_v2`, `:291`) |
| 17 | Haftalık 7 rozet | gün/seri/toplam eşikleri (`useWeeklyChallengeStore.ts:207-278`) | Rozet ikonu (XP'siz) | Challenge sayfası (`WeeklyChallengePage.tsx:523-575`) | C (cevaplar türetir) |
| 18 | Müzik quiz günlük seri | günlük şarkıyı bilme (`src/store/useQuizStore.ts:119-167`) | Seri sayısı, paylaşım metni | Quiz sayfası, profil istatistiği | C (`anisync_music_quiz_state`) |
| 19 | Müzik quiz arcade rekoru | arcade skoru (`useQuizStore.ts:241-321`) | `arcadeHighScore`, hedef rozetleri (`completedChallenges`) | Quiz sayfası, profil (karmaya +500'e kadar) | C |
| 20 | DLE istatistiği/serisi | günlük sonuç (`AniSyncDle.tsx:211-233`) | Oynama/kazanma/seri sayaçları | DLE sayfası | C |
| 21 | Günün anketi (poll) | oy verme (`src/components/DailyPollModal.tsx:104-163`) | Sonuç yüzdesi, paylaşım; XP/seri yok | Modal + anasayfa widget'ı | F (kayıtlı) / C (misafir) |
| 22 | Günün önerisi (DailyPick) | `useDailyPicks(1)` (`src/hooks/useDailyPicks.ts:25-72`) | Kişisel/trend öneri; ödül yok | Anasayfa kartı + günde 1 otomatik popup (`Home.tsx:111-160`) | Yok (günlük yeniden hesap) |
| 23 | Günün sorusu (prompt) | `DailyPromptCard` (`src/components/DailyPromptCard.tsx:12-64`) | Soruyu besteciye ön-doldurur; ödül yok | Anasayfa kenar çubuğu (lg) | Yok |
| 24 | Engagement popup'ları | 2 zamanlı slot (`src/lib/engagementPopup.ts:38-43,71-80`) | Maarif/bilgi/günün sorusu; ödül yok | Alt yapışkan kart, günde ≤2 (`Layout.tsx:727`) | C (görülme geçmişi) |
| 25 | Zevk DNA profili | 3 adımlı anket (`TasteProfileSurveyModal.tsx:190-213`) | DNA unvanı, öneri ağırlığı; XP yok | Biyografi öneki + öneriler + eşleşmeler | F (profil) + C (`anisync_user_taste_dna`) |
| 26 | KÖŞE sohbet seviyesi | toplam XP (`GlobalChat.tsx:154-165`) | Kenar çubuğunda seviye/ilerleme; oda açma eşiği | Tam-ekran KÖŞE sağ ray (`ChatCafeSidebar.tsx:151-179`) | Türetilir |
| 27 | Doğrudan oda açma | toplam ≥500 XP (`src/lib/rooms.ts:31-34`) | Moderasyon sonrası anında oda | Oda istek modalı (`RoomRequestModal.tsx:46,71-82`) | F |
| 28 | Forum beğenisi | `toggleLike` (`AppStore.tsx:1015-1054`) | Sayaç; yazara bildirim yok | Akış kartında beğeni sayısı | F |
| 29 | Çevrimiçi varlık | presence sorgusu (`src/lib/presence.ts`, `OnlineNow.tsx`) | "Şu an çevrimiçi" sosyal kanıt | Anasayfa + KÖŞE çubuğu | Yok (anlık) |
| 30 | Yayın hatırlatıcıları | takvimden kurulum (`src/store/useReminderStore.ts:168-211`) | Tarayıcı bildirimi/ICS/takvim; XP yok | Takvim sayfası/widget | F+C (`:35,111-125`) |
| 31 | XP liderlik tablosu | `usersPublic.xpTotal` sıralaması (`src/lib/xpSync.ts:72-103`) | İlk 10'da görünme | Profil (`XpLeaderboard.tsx:51-121`) | F |
| 32 | Seviye atlama toast'ı | seviye artışı (`OtakuLevelBadge.tsx:41-58`) | "Seviye atladın" bildirimi | Anasayfa kartı effect'i | C (`anisync_level_seen`) |

**Oyunlar ama XP defterine bağlı olmayanlar:** Anime Life Sim ve metin macerası
yalnızca `first_game_finish` dönüşümü gönderir; XP vermez
(`src/pages/AnimeLifeSim.tsx:190`, `src/pages/TextAdventure.tsx:165`).

---

## 2. XP sistemi detayı

### 2.1 İki katman, tek seviye

Toplam ilerleme = **türetilmiş izleme karması** + **etkileşim XP defteri**:

```ts
// src/lib/otakuLevel.ts:45-55
totalXp = karma + engagementXp
```

- Karma: taban 50 + liste ×15 + tamamlanan ×40 + puanlanan ×10 + bölüm ×2 (tavan 800)
  + quiz oynandıysa 80 + arcade skoru (tavan 500) — `src/data/badgeData.ts:197-213`.
- Etkileşim XP: günlük tavanlı, idempotent defter — `src/lib/xp.ts:225-269`.
  Aynı `key` ikinci kez ödemez (`:230-232`); günlük global tavan 300 (`:26`),
  aşımda kısmi ödeme yapar (`:252-257`).

### 2.2 XP kazanım olay listesi (koddan doğrulandı)

| Aksiyon | Taban | Günlük hak | Günlük tavan | Tetik yeri |
|---|---|---|---|---|
| `daily_login` | 10 | 1 | 10 | `XpBridge.tsx:54` → `xp.ts:308` |
| `streak_bonus` | 10/25/60/150 (3/7/14/30. gün) | 1 | 200 | `xp.ts:311-324` |
| `game_finish` | 20 × zorluk (1.0/1.5/2.0); kayıp 5 | 3 | 60 | `AniSyncDle.tsx:205` |
| `quiz_finish` | 10 | 3 | 30 | yalnız `VoiceDuel.tsx:197` |
| `forum_post` | 15 | 2 | 30 | `AppStore.tsx:1012` |
| `forum_comment` | 5 | 4 | 20 | `AppStore.tsx:1086,1097` |
| `lore_read` | 5 | 6 | 30 | `FanLore.tsx:63` |
| `scene_view` | 5 | 6 | 30 | `IconicScenes.tsx:121` |
| `list_add` | 5 | 5 | 25 | `AppStore.tsx:803` |
| `watch_party` | 20 | 1 | 20 | `WatchParty.tsx:104` |

Kurallar `src/lib/xp.ts:56-69` (zorluk çarpanları `:72-76`).

**Bağlı olmayan ama XP gibi görünenler:** haftalık meydan okuma XP'si (§6),
müzik quiz günlük/arcade (hiç `award` çağırmaz; yalnızca karma köprüsü var,
`OtakuRankBadges.tsx:83-84`), günün anketi oyu, günün önerisi, sohbet mesajı.

### 2.3 Seviye eğrisi ve rütbeler

- Eğri: `xpToReach(L) = 25·(L−1)·L`, üst sınır 30 seviye (`src/lib/level.ts:10-18`).
  Örnek: L2=50, L5=500, L10=2250, L15=5250, L30=21750 (yorum satırı `:4-5`).
  Not: taban karma 50 olduğu için yeni kullanıcı fiilen L2 başlar.
- Rütbeler (6): Yeni Gelen (L1) → Kitap Kurdu (L3) → Raid Lideri (L5) → Otaku (L7)
  → Lore Ustası (L10) → Final Boss (L15) — `src/lib/level.ts:59-74`; `LEVELS` eğriden üretilir (`src/data/badgeData.ts:34-48`).

### 2.4 Seviyenin gösterildiği yerler

| Yer | Hesap | Kanıt |
|---|---|---|
| Anasayfa rütbe kartı (yalnız lg kenar çubuğu) | karma + etkileşim | `Home.tsx:633` (sidebar `:442` `hidden lg:block`), `OtakuLevelBadge.tsx:33-36` |
| Profil rozet paneli | karma + etkileşim | `OtakuRankBadges.tsx:69-81` |
| Profil başlık çipi | **yalnız karma** (etkileşim hariç!) | `Profile.tsx:158-169,236-239` |
| KÖŞE tam-ekran kenar çubuğu | karma + etkileşim | `GlobalChat.tsx:154-165`, `ChatCafeSidebar.tsx:151-179` |
| Mobil anasayfa | **gösterilmez** | mobil şeritte XP kartı yok (`Home.tsx:270-304`) |

Aynı profil sayfasında başlık çipi ile rozet paneli **farklı seviye gösterebilir**
(bkz. K1, §10).

### 2.5 Harcama (sink) yok — doğrulandı

- Kod tabanında XP düşen tek yer yok: `awardXp` yalnızca toplar (`xp.ts:258-266`),
  `applyRemote` yalnızca büyüğünü benimser (`useXpStore.ts:134-154`), liderlik
  aynası `xpTotal` etkileşim toplamıdır (`xpSync.ts:40-53`).
- Tek "kullanım" eşik ayrıcalığı: toplam (karma+etkileşim) ≥ 500 ise sohbet odası
  anında açılabilir (`rooms.ts:31-34`, `RoomRequestModal.tsx:46,71-73`). XP
  harcanmaz/düşülmez; kozmetik, avatar, rozet satın alma vb. yoktur.
- Rozetlerdeki `karmaReward` bir sink değil, hayalet etikettir (§3).

### 2.6 Kalıcılık ve senkron

- Defter scope'lu: `guest` veya `uid:{uid}`; tek anahtar `anisync_xp_v1`
  (`useXpStore.ts:24-25,73-77`). Kayıt sınırı 400, toplam ayrı tutulur (`xp.ts:28-29,154,264`).
- Girişte misafir defteri hesaba bir kez birleştirilir, çakışan anahtarlar tek sayılır (`useXpStore.ts:114-132`, `xp.ts:336-378`).
- Uzak senkron: yerel kazanır; uzak toplam yalnızca büyükse benimsenir (`XpBridge.tsx:68-86`), yerel değişiklikler 1.5 sn debounce ile yazılır (`:88-113`).
- Dürüst sınır (kodun kendi notu): `xpTotal` istemci-yazılabilir; sunucu doğrulaması yok
  (`xpSync.ts:2-8`, `XpLeaderboard.tsx:5-7`).

---

## 3. Rozetler

### 3.1 Ana rozetler — 12 adet (`src/data/badgeData.ts:50-195`)

| Rozet | Koşul (requirement) | Kategori | Etiket ödülü | Değerlendirme |
|---|---|---|---|---|
| İlk Adım | Listeye ≥1 anime | izleme | 50 | `badgeData.ts:268-272` |
| Dev Avcısı | ≥3 Shounen/Aksiyon tamamla* | izleme | 120 | `:273-277` (*kod listede sayar, tamamlama şartı yok `:245-247`) |
| Maraton Canavarı | >50 bölüm bitir | izleme | 150 | `:278-282` |
| Gölge Hükümdarı | ≥10 anime listede | izleme | 200 | `:283-287` |
| OST Ustası | Müzik quizinde ≥1 oyun | quiz | 100 | `:288-292` |
| Sinema Kulübü Lideri | Watch Party odasına katıl | sosyal | 120 | **koşulsuz açık `:293-297`** |
| Seçkin Eleştirmen | ≥5 animeye puan ver | sosyal | 140 | `:298-302` |
| Korkusuz Romantik | Romantizm/Dram izle | izleme | 100 | `:303-307` |
| Koleksiyon Mimarı | 3x3 kart / liste işlemi | özel | 130 | **koşulsuz açık `:308-312`** |
| Sonsuzluk Laneti | 1000 karma | özel | 250 | `:313-317` |
| Topluluk Meşalesi | Ankete katıl / gönderi paylaş | sosyal | 110 | **koşulsuz açık `:318-322`** |
| Korsan Kralı | ≥25 anime veya 2000 karma | özel | 500 | `:323-327` |

Üç rozet kodda `currentVal = 1; isUnlocked = true` ile **hiçbir eyleme bakmadan**
açık gelir (`badgeData.ts:293-297, 308-312, 318-322`). Yani rozet ızgarası herkesin
profilinde en az 3/12 dolu başlar ve `unlockedAt` alanı gerçek tarih yerine sabit
`'Kazanıldı'` metnidir (`:342`).

**`karmaReward` hayaleti:** Rozet kartında "+120 XP" yazar
(`OtakuRankBadges.tsx:330-331,400`) ama bu değer `calculateKarma`'ya hiç eklenmez;
toplam XP formülü rozet ödüllerini içermez (`badgeData.ts:197-213`). Etiket ile
gerçek arasında kopukluk var (K3).

### 3.2 BadgeShowcase'in yerine ne var?

- `BadgeShowcase` bileşeni silindi; yerine profil sayfasındaki
  `OtakuRankBadges` geldi (proje kaydı: `TODO.md:37`, "eski `BadgeShowcase` bileşeni
  6 Ara 2026 ölü-kod turunda silindi"). Rozet ızgarası, seviye paneli, rütbe rehberi,
  kategori filtreleri ve öne çıkarma bu tek bileşendedir
  (`OtakuRankBadges.tsx:103-450`).

### 3.3 Haftalık meydan okuma rozetleri — 7 adet

`useWeeklyChallengeStore.getBadges()` (`useWeeklyChallengeStore.ts:207-278`):
İlk Kıvılcım (≥1 soru), Gün Fatihi (herhangi bir günün 6'sı), Güç Şampiyonu
(Pazartesi 6'sı), Zihin Taktisyeni (Salı 6'sı), Alevli Seri (`streakDays ≥ 3`),
Yarı Yol Otakusu (≥25 soru), 50 Soruluk Efsane (50 soru). Yalnızca challenge
sayfasında görünür (`WeeklyChallengePage.tsx:523-575`); profil rozetleriyle
birleşik bir duvar yoktur.

### 3.4 Öne çıkan (featured) rozet

- Seçim rozet detay modalından yapılır (`OtakuRankBadges.tsx:427-435`), profil
  başlığında renkli çip olarak gösterilir (`Profile.tsx:240-248`).
- **Kusur:** seçim yalnız `localStorage.user_featured_badge`'de tutulur
  (`Profile.tsx:53-60`) ve başka profili görüntüleyen herkes **kendisinin**
  seçimini görür; başkasının profili için de aynı yerel değer kullanılır
  (`Profile.tsx:170-171`). Varsayılan değer `first_step`, rozet kilitli olsa bile
  başlıkta görünebilir. Senkron/public aynası yoktur (K4).

---

## 4. Seriler (streak) ve koruma durumu

| Seri | Tanım | Kırılma kuralı | Koruma/dondurma | Görünürlük |
|---|---|---|---|---|
| XP giriş serisi | Ardışık gün girişi (`xp.ts:290-333`) | Gap ≠ 1 ise 1'e düşer (`:297-298`); `bestStreak` korunur (`:303`) | **Yok** | Anasayfa kartı alevi (`OtakuLevelBadge.tsx:133-138`); Firestore senkronu |
| Müzik quiz `dailyStreak` | Günlük şarkıyı bilme serisi (`useQuizStore.ts:132-146`) | Kaybet/pas geç → 0 (`:142-145,182-184`) | **Yok**; ayrıca tarih-gap kontrolü yüklenirken yapılmaz, eski seri bayat taşınır (`:68-74`) | Quiz sayfası (`MusicQuiz.tsx:543`), profil istatistiği |
| Haftalık `streakDays` | Günün 6 sorusunu bitirilen ardışık gün sayısı (`useWeeklyChallengeStore.ts:132-136`) | Dün değilse 1'den başlar | **Yok**; gün anahtarı UTC (`:111-112`) — TR günüyle çelişir | Challenge sayfası/widget/modal |
| DLE serisi | Ardışık günlük galibiyet (`AniSyncDle.tsx:211-233`) | Yanlışta 0; gösterimde gap>1 ise 0 ama kayıt silinmez (`:182-187`) | **Yok** | DLE sayfası |
| Günün anketi | Oy verme | Seri sayacı **yok** | — | Modal/widget |
| Zevk anketi | DNA profili | Tek seferlik kimlik; seri kavramı yok | — | Profil butonu (`Profile.tsx:262-268`) |
| Voice Duel serisi | Tur içi doğru serisi + en iyi seri | Tur sonu sıfırlanır; en iyi kalıcı | — (zaten "en iyi" vurgusu var) | Oyun ekranı (`VoiceDuel.tsx:383,438`) |

**Kod tabanında dondurma/grace kavramı bulunamadı:** `freeze|dondurma|streak.*protect|grace`
araması oyun dışına taşmıyor (yalnızca ambiyans "telafi" mantığı var,
`src/hooks/useSeasonalAmbience.ts:103-143` — oyunlaştırmayla ilgisiz).

Motivasyon açısından en kırılganlar:

1. **Müzik quiz serisi:** Bilgi yarışması olduğu için "bilmemek" seriyi yakıyor;
   sakin bir gün atlamak da (bir sonraki kayba kadar bayat sayı göstererek) tanımsızı
   uzatıyor. Üstelik bu seri profil karmasına "quiz oynandı" kapısı olarak giriyor
   (`OtakuRankBadges.tsx:77-78`).
2. **XP giriş serisi:** Oyunun en "sadakat" halkası ama matematik en acımasız:
   29. günde bir gün kaçıran, 30. günün +150 bonusunu da kaybeder (`xp.ts:79-84,297-298`).
   Telafi edici tek şey `bestStreak`'in kalıcılığı — fakat bu değer arayüzde
   öne çıkarılmaz (kart yalnızca güncel seriyi gösterir).
3. **Haftalık seri:** Gün anahtarı `toISOString()` (UTC) kullandığı için TR
   kullanıcısı gece 03:00'e kadar "dün"ü farklı yaşar (`useWeeklyChallengeStore.ts:111-112`);
   yanlışlıkla seri kırılması/zıplaması riski taşır (diğer tüm günlükler TR anahtarlı,
   `src/lib/dailyDate.ts:11-18`).

---

## 5. Günlük döngü: kullanıcı günde kaç "görev" görüyor?

### 5.1 Otomatik açılanlar (kesintiler)

`DailyModalManager` (Layout'ta her sayfada, `Layout.tsx:702`): sayfaya yerleşmeden
~4.5 sn sonra, öncelik sırasıyla **yalnız ilk** tamamlanmamış öğeyi açar:

1. Günün Anketi (oy verilmemişse) — `DailyModalManager.tsx:77-85`
2. Günün Meydan Okuması (bugünün günü bitmemişse) — `:86-97`
3. Zevk DNA anketi (profil yoksa) — `:98-109`

Kritik davranış: modal kapanınca o gün için `anisync_daily_modal_shown_<gün>` yazılır (`:45-50,174-180`) ve yönetici o gün **başka hiçbir görevi otomatik açmaz**. Yani serileştirilmiş bir akış değil; "günün ilk eksiği gösterilir, gerisi kullanıcıya kalır" tasarımı. Yönetim/oyun/onboarding sayfalarında tamamen kapalı (`:22,68-70`); başka modal açıkken kuyruğa girer (`pendingDaily`, `:118-146`).

Bunun dışında aynı gün kullanıcı şunları da görebilir:

- **DailyPick otomatik popup'ı:** anasayfaya ilk girişte günde 1 kez
  (`Home.tsx:114-131`); modal yöneticisiyle arasında koordinasyon yok, yalnızca
  rehber açıkken erteleniyor (`:118`).
- **EngagementPopup:** günde en fazla 2 zamanlı kart (ilki her zaman "Saatli
  Maarif", ikincisi bilgi/günün sorusu) (`engagementPopup.ts:38-43,71-80`);
  modal açıkken bekler (`useEngagementPopup.ts:75-78`, `Layout.tsx:727`).
  "Bugün gizle" ile gün boyu susturulabilir (`useEngagementPopup.ts:122-130`).

Günde toplam **3 otomatik kesinti kanalı** (modal yöneticisi ≤1, DailyPick ≤1,
popup ≤2) üst üste binebilir; aralarında tek bir sıralama otoritesi yoktur.

### 5.2 Kalıcı görev yüzeyleri

Anasayfada (lg): günlük anket widget'ı, müzik quiz tanıtımı, watch party widget'ı,
haftalık 50 widget'ı, zevk DNA widget'ı, rütbe kartı (XP hedefi+seri), günün sorusu
kartı — `Home.tsx:467-636`. Mobilde: 5 düğmeli şerit (`Home.tsx:270-304`).
Günün önerisi akış içinde kart olarak da durur (`Home.tsx:360-386`).

Tamamlanabilir günlük döngü sayısı (kullanıcının isteğine bağlı):

1. Giriş/seri (otomatik) 2. Günün anketi 3. Meydan okuma günü (6 soru)
4. Müzik quiz günlük (6 aşama) 5. DLE günlük 6. Günün sorusunu cevaplayıp gönderi
paylaşma 7. Watch party katılımı 8. Günün önerisini açma/tartışma (ödülsüz tüketim)

**Birleşik görev paneli yoktur.** En yakını anasayfa rütbe kartıdır ama o yalnızca
XP hedef çubuğu + giriş serisini gösterir (`OtakuLevelBadge.tsx:113-139`);
hangi görevlerin kaldığını listelemez. `OtakuLevelBadge` mobil anasayfada hiç
görünmez (K10). Görevler birbirinden bağımsızdır: anketin XP'si/serisi yok,
meydan okuma XP'si ana deftere ve günlük hedefe girmez (§6), müzik quiz XP vermez.

---

## 6. Haftalık meydan okuma (50 soru)

- İçerik sabit havuz: 7 gün × 6 soru + 8 soruluk Büyük Final = 50
  (`src/data/weeklyChallengeBank.ts:118-135,132-136`). Günler temalı
  (Pzt Shounen … Paz düello, Final efsaneler).
- **Kilit/drip yok:** Tüm günler her an açılabilir; `selectDay` 0–7 aralığını
  kabul eder (`useWeeklyChallengeStore.ts:84-88`), sayfa haritasında 8 kademe de
  tıklanabilirdir (`WeeklyChallengePage.tsx:260-307`). "Bugün" yalnız varsayılan
  seçimdir (`useWeeklyChallengeStore.ts:72-79`).
- Ödül: soru başına katılım 10 XP, doğru bilgi sorusunda 15 XP, günün 6'sını
  ilk kez bitirmeye +50 (`useWeeklyChallengeStore.ts:101-108,132-137`).
  Bu XP **ayrı bir toplamdır** (`totalChallengeXp`, `:39,141`); ana XP defterine,
  günlük 100 hedefine, liderlik tablosuna veya seviyeye hiçbir bağla girmez
  (kodda `useXpStore` ile kesişim yok).
- İlerleme görünürlüğü: challenge sayfası hero istatistikleri + çubuk
  (`WeeklyChallengePage.tsx:191-236`), gün haritası (`:249-307`), anasayfa widget'ı
  (`Home.tsx:568-605`), günlük modal sonuç kartı (`DailyChallengeModal.tsx:322-344`).
- **Hafta sıfırlama yoktur:** Store `anisync_weekly_challenge_v2` anahtarıyla
  cevapları süresiz saklar (`useWeeklyChallengeStore.ts:290-292`); hafta anahtarı
  taşıyan hiçbir mantık yoktur. Aynı 50 soru her hafta "aynı hafta" gibi durur.
  Sıfırlama yalnızca kullanıcının manuel "Sıfırla" eylemiyle olur
  (`WeeklyChallengePage.tsx:124-128,577-615`). Ayrıca `resetProgress`, seriyi
  yanlışlıkla **1**'e kurar (`useWeeklyChallengeStore.ts:280-287`) — sıfırlanan
  kullanıcı alevli "1 gün seri" ile başlar.
- Gün tamamlama bonusunun aynı takvim gününde bir kez verilmesi
  (`lastCompletedDateStr !== todayKey`, `:132`) kullanıcı aynı gün birden çok
  gün bitirirse bonusların çoğunu keser.

---

## 7. Kimlik: kullanıcı kendini nasıl görüyor?

| Kimlik öğesi | Nerede | Kaynak | Not |
|---|---|---|---|
| DNA unvanı (4 arketip) | Sonuç ekranı + biyografi öneki | `TasteProfileSurveyModal.tsx:157-200` | Sabit editör seçkisiyle birlikte; "AI değil" dürüstlüğü açıkça yazılı (`:65-69,446-448`) |
| Zevk ağırlıkları | Öneriler, DailyPick, eşleşmeler | `src/lib/tasteProfile.ts:35-82` | Favori tür ×3, izleme durumu ve 8+ puan bonusu; topluluk sinyali girmez (`:8-9`) |
| Rozetler + öne çıkan | Profil | `OtakuRankBadges.tsx`, `Profile.tsx:384-390` | §3'teki kusurlarla |
| Seviye/rütbe | Profil başlığı, panel, KÖŞE | §2.4 | İki farklı hesap aynı sayfada |
| İstatistikler | Profil kartları, grafikler | `Profile.tsx:172-188,352-443` | Toplam anime/tamamlanan/oran/bölüm |
| Liderlik sırası | Profil alt bölümü | `XpLeaderboard.tsx:51-121` | Yalnız etkileşim XP'si (§2.6) |
| Forum/kimlik | Gönderi yazarlığı, avatar | `AppStore.tsx:992-1013` | Misafir gönderisi yalnızca cihazda (`:1006`) |

**Tek merkez değerlendirmesi:** Profil; seviye (karma-only çip), rozet paneli
(karma+XP) ve liderlik tablosunu (XP-only) aynı sayfada üç farklı sayıyla sunar.
Görev ilerlemesi (haftalık %, quiz serisi, günlük hedef) profilde **hiç** yer
almaz; bunlar oyun sayfalarına ve anasayfa kartlarına dağılmıştır. Kullanıcı
"ilerlemesini tek yerden görme" sorusunu profil üzerinden cevaplayamaz.

Zevk DNA'sının döngüsel değeri yüksektir ama ölçümü zayıf: anketi bitirmek XP/rozet
vermez (`TasteProfileSurveyModal.tsx:190-213` — `award` çağrısı yok); değeri tamamen
dolaylıdır (öneriler `useTasteProfile`, kişisel DailyPick `useDailyPicks.ts:41-46`,
ortak zevk eşleşmeleri `findTasteMatches`, `tasteProfile.ts:102-131`).

---

## 8. Sosyal döngüler ve geri dönüş motivasyonu

- **KÖŞE sohbet:** Seviye kenar çubuğa taşınmış (`ChatCafeSidebar.tsx:151-179`), okunmamış sayaçları FAB ve oda rayında görünür (`GlobalChat.tsx:317`, `ChatRoomRail.tsx:86-91`). Buna karşın **mesaj göndermek XP vermez** — ödül kablosu yoktur; seviye yalnızca izleme/oyun/forum davranışından beslenir. Seviyenin tek işlevsel karşılığı ≥500 toplamda doğrudan oda açma (`rooms.ts:31-34`).
- **Watch party:** Odaya katılım günde 1 kez +20 XP (`WatchParty.tsx:101-107`);
  ancak ilişkili rozet (Sinema Kulübü Lideri) koşulsuz açık olduğu için
  "katıl → rozet" halkası sahte görünür (`badgeData.ts:293-297`). Oda içi
  sosyallik XP'ye/skora bağlanmaz.
- **Forum beğenileri:** `toggleLike` sayacı ve `likedBy` listesini günceller
  (`AppStore.tsx:1015-1054`); misafir beğenisi reddedilir (`:1019-1023`, dürüst
  sinyal). Fakat **gönderi yazarına bildirim yoktur** — kod tabanında sosyal
  bildirim sistemi bulunmaz (bildirimler yalnızca yayın hatırlatıcıları ve
  sohbet okunmamış sayacı). Beğeni/yorum alan kullanıcı bunu ancak akışa
  döndüğünde görür.
- **Paylaşım köprüsü (tek gerçek sosyal halka):** Anket sonucu, meydan okuma ve
  quiz sonuçları forum gönderisine dönüşebilir; bu gönderi `forum_post` XP'si
  verir (`DailyChallengeModal.tsx:141-163`, `WeeklyChallengePage.tsx:99-122`,
  `DailyPollModal.tsx:206-230` paylaşım metni). Dolaylı zincir çalışır ama
  uygulama içi takip/beğeni geri dönüşü bu halkayı kapatmaz.
- **Varlık:** `OnlineNow` anlık çevrimiçi kanıtı verir (`OnlineNow.tsx`);
  "kimler burada" hissi anasayfa/KÖŞE'de var, kalıcı bir sosyal skor taşımaz.
- **Hatırlatıcılar (geri dönüş kanalı):** Yayın hatırlatıcıları tarayıcı bildirimi,
  ICS ve Google Takvim üretebilir (`useReminderStore.ts:297-369`); ancak yerel
  tarayıcı bildirimi dışında arka plan bildirimi yoktur (uygulama kapalıyken
  çalışmaz; ürün metni bunu dürüstçe belirtir, `src/i18n/locales/tr.ts:360`).

Özetle sosyal motivasyon **görünürlük** düzeyinde güçlü (seviye, rozet, çevrimiçi,
okunmamış), **geri bildirim** düzeyinde zayıftır (beğeni/yorum bildirimi yok,
sohbet XP'siz, watch party rozeti bedava).

---

## 9. Ölçüm: analytics'e ne gidiyor, ne gitmiyor?

Altyapı: GA4, rıza + env kapılı (`src/lib/analytics.ts:104-132`).
Parametre allowlist'i: `route, surface, mode, difficulty, lang, result, source, count`
(`:27-36`); olay adı regex ile sınırlı (`:38,240-244`). Kimlik segmentleri
yol temizliğinde `:id` olur (`:166-177`).

### Giden olaylar (envanter)

| Olay | Tetik | Kanıt |
|---|---|---|
| `page_view` | Rota değişimi | `AnalyticsRouteTracker.tsx:17`, `analytics.ts:180-190` |
| `taste_saved` | DNA anketi / profil düzenleme | `TasteProfileSurveyModal.tsx:203-207`, `EditProfileModal.tsx:57`, `Onboarding.tsx:93` |
| `recommendation_opened` | DailyPick detay/tartışma | `Home.tsx:141-156` |
| `recommendation_added` | Öneriden listeye ekleme | `Onboarding.tsx:112`, `AIRecommendationsSection.tsx:161`, `RecommendedForYouCarousel.tsx:277` |
| `taste_match_opened` | Ortak zevk profil açma | `TasteMatchSection.tsx:45-50` |
| `taste_feedback` | Liste durumu/puan değişimi | `MyList.tsx:81-96` |
| `signup` (dönüşüm, tarayıcı başına 1 kez) | Kayıt | `AppStore.tsx:521,540,578,614` |
| `first_list_add` (dönüşüm) | İlk liste kaydı | `AppStore.tsx:812,820` |
| `first_game_finish` (dönüşüm) | İlk oyun bitirme | `AniSyncDle.tsx:280,299`, `VoiceDuel.tsx:201-205`, `AnimeLifeSim.tsx:190`, `TextAdventure.tsx:165` |

### Ölçülmeyen ilerleme olayları

Aşağıdakilerin hiçbiri `trackEvent` çağırmaz (kod taraması: `award` ve oyun
bitiş noktalarının tamamında analytics satırı yoktur):

- XP kazanımları (10 aksiyonun hiçbiri) ve günlük 100 hedefinin dolması
- Seviye atlama ve rütbe değişimi
- Hiçbir seri: XP giriş serisi, quiz `dailyStreak`, haftalık `streakDays`, DLE serisi
- Günün anketine oy verme, haftalık soru cevaplama/gün bitirme (50'lik ilerleme)
- Rozet açılması, öne çıkan rozet seçimi
- Watch party'e katılım, forum gönderi/yorum/beğeni, sohbet mesajı
- Müzik quiz günlük/arcade sonuçları, lore/sahne açma
- DailyPick/EngagementPopup gösterim ve kapatma davranışları (yalnız DailyPick'in
  tıklama sonrası aksiyonları ölçülür — `Home.tsx:141-156`)

Rıza verilmemişse veya `VITE_GA4_ID` yoksa yukarıdakiler de dahil her şey no-op'tur
(`analytics.ts:19,59-60,200-204`). Yani ilerleme ekonomisinin tamamı (XP/seri/rozet)
şu an **ölçülemez**; ürün "hangi kaldıraç çalışıyor?" sorusunu veriyle
cevaplayamaz (K8).

---

## 10. Kopukluklar (birbirine bağlanmamış sistemler)

- **K1 — Aynı sayfada üç farklı "toplam XP".** Profil başlığı yalnızca karmayı
  gösterir (`Profile.tsx:158-169`), rozet paneli karma+etkileşim toplar
  (`OtakuRankBadges.tsx:69-81`), liderlik tablosu yalnızca etkileşimi sıralar
  (`xpSync.ts:42-53`). Haftalık XP dördüncü bir "XP"dir (§6). Kullanıcıya tek
  kanonik sayı gösterilmez.
- **K2 — Ana oyunlar ana deftere bağlı değil.** Müzik quiz hiç XP vermez;
  `quiz_finish` yalnızca Voice Duel'de kabloludur (`VoiceDuel.tsx:197`).
  Haftalık meydan okuma XP'si ayrı havuzdur; günlük hedefe ve seviyeye girmez.
  Life Sim/metin macerası deftere hiç dokunmaz.
- **K3 — Rozet ödülü hayalet.** `karmaReward` etiketi gösterilir ama hesap
  formülünde yoktur (`badgeData.ts:197-213` vs `OtakuRankBadges.tsx:330-331`).
  Üç rozet koşulsuz açıktır (`badgeData.ts:293-297,308-312,318-322`);
  kullanıcı "kazandığı" rozeti eylemsiz de görebilir.
- **K4 — Öne çıkan rozet cihazdan ibaret ve başkasının profilinde kullanıcının
  kendi seçimini gösterir.** Senkron/public alan yoktur (`Profile.tsx:53-60,170`).
- **K5 — Haftalık içerik asla yenilenmez.** Hafta anahtarı olmadığı için aynı 50
  soru kalıcıdır; "haftalık" ürün vaadi ile kod davranışı ayrışır
  (`useWeeklyChallengeStore.ts:290-292`). Manuel sıfırlama seriyi 1'e kurar (`:284`).
- **K6 — Seri koruması hiçbir yerde yok; üstelik tutarsız gün tanımları.**
  XP serisi TR günü (`dailyDate.ts:11`), haftalık seri UTC günü
  (`useWeeklyChallengeStore.ts:111-112`), quiz serisi tarih kontrolsüz bayat
  sayı (`useQuizStore.ts:74`). Kırılma anı kullanıcıya göre bile farklıdır.
- **K7 — Günlük modal zinciri erken kapanır.** İlk modal kapanınca gün kilitlenir
  (`DailyModalManager.tsx:45-50`); anket ve DNA görevi ödülsüzdür, meydan okuma
  ayrı havuzdan öder. Üç görev de aynı `DAILY_GOAL_XP` hedefine birleşmez.
- **K8 — İlerleme ekonomisi ölçülmüyor.** §9'daki kör noktalar: XP, seviye, seri,
  rozet, günlük hedef, anket, haftalık, watch party, forum olaylarının hiçbiri
  analytics'e gitmez; kaldırılması düşünülen kaldıraçların etkisi görülemez.
- **K9 — Sosyal geri bildirim tek yönlü.** Beğeni/yorum bildirimi yoktur (`AppStore.tsx:1015-1054` yalnızca sayaç günceller); sohbet aktivitesi XP vermez; liderlik tablosu istemci-yazılabilir `xpTotal`'a dayanır ve sunucu doğrulaması yoktur (`xpSync.ts:2-8`).
- **K10 — İlerleme tek yerden görülemez.** Profil, günlük hedef/haftalık %/
  quiz serisini göstermez; rütbe kartı mobil anasayfada yoktur
  (`Home.tsx:442,633`). Seviye atlama toast'ı da bu karta bağlıdır
  (`OtakuLevelBadge.tsx:41-58`) — mobil kullanıcı seviye atladığını hiç duymaz.
- **K11 — Geri bildirim tutarsızlığı.** `list_add` XP'si sessizce verilir
  (`AppStore.tsx:803-804`, sonuç bilerek atılır); diğer tüm XP'ler toast'lıdır.
  Oy verme ve DNA tamamlama da sessizdir.
- **K12 — XP'nin işlevi:** Seviye + sıralama + oda eşiği dışında bir karşılığı
  yoktur; birikim hissini besleyecek harcama/özelleştirme (avatar kozmetiği,
  rozet vitrini senkronu, unvan) bulunmaz. Liderlik tablosu tam da bu yüzden
  "kesitsel sinyal" olarak tanımlanmıştır (`xpSync.ts:2-12`).

---

## 11. Çakışan / tekrar eden ödüller

1. **"XP" kelimesi dört para birimi için kullanılır:** izleme karması (toplam
   etiketi "Karma XP", `OtakuRankBadges.tsx:154`), etkileşim defteri,
   `totalChallengeXp` ("+N XP", `WeeklyChallengePage.tsx:206-210`) ve rozet
   `karmaReward` etiketi (`OtakuRankBadges.tsx:331`). Kullanıcı için çakışan
   fiyatlardır; hangisinin seviyeyi artırdığı görünür değildir.
2. **Aynı eylemin çift ödemesi:** Listeye anime eklemek hem karmaya (+15, liste
   boyutu üzerinden) hem etkileşim defterine (+5) yazar
   (`badgeData.ts:206`, `AppStore.tsx:803`).
   Müzik quiz oynamak karmaya 80 + skora kadar 500 yazarken defterden 0 alır;
   Voice Duel hem `quiz_finish` (10) hem dönüşüm ölçümü verir. Aynı oyun
   ailesi iki farklı ekonomide farklı değerlenir.
3. **Üç özdeş "seri" göstergesi:** Anasayfada XP giriş serisi alevi, quiz
   sayfasında müzik serisi, challenge'da haftalık seri. Üçü de 🔥/gün diliyle
   gösterilir ama hiçbir ortak tanım yoktur (§4).
4. **Günlük hedef yalnızca defteri sayar.** 100 XP'lik hedef
   (`OtakuLevelBadge.tsx:27-31`) meydan okuma, müzik quiz veya anket
   ilerlemesini görmez; kullanıcı "görevi yaptım ama hedef dolmadı" yaşayabilir.
5. **Rozet unvanları ile rütbe unvanları aynı sözlükten beslenir** (örn. "Korsan Kralı" rozeti vs "Final Boss" rütbesi, `badgeData.ts:184-194` vs `level.ts:59-66`) ve haftalık rozetlerin ikonu/adı profil rozetleriyle karışabilecek düzeyde benzerdir — tek rozet duvarı olmadığından ayırt etmek zordur.

---

## 12. Envanterden çıkan en güçlü 3 kaldıraç

### Kaldıraç 1 — Tek defter + birleşik günlük panel (en yüksek getiri / en düşük risk)

Mevcut altyapı (`award()` + idempotency + tavanlar, `xp.ts:225-269`) zaten
doğru çekirdektir; eksik olan yalnızca kablolamadır:

- Haftalık meydan okuma cevapları ve müzik quiz günlük/arcade bitişleri için
  idempotent anahtarlarla (`weekly:<questionId>`, `music_daily:<gün>`) deftere
  XP bağla; `totalChallengeXp`'yi görüntüleme toplamı yap, ayrı para birimini
  emekli et.
- Anasayfa rütbe kartına "bugünün görevleri" listesini ekle (anket oyu, 6 soru,
  DLE, müzik günlüğü, giriş) ve günlük hedef çubuğunu bu panelin ilerlemesi yap.
- KÖŞE mesajına küçük bir tavanlı XP (örn. anlamlı aktivite başına) eklemek,
  mevcut "seviye göster ama ödeme" asimetrisini kapatır.

Bu, K1/K2/K7/K10'u tek hamlede kapatır: kullanıcı her eylemin tek sayıya
yazıldığını ve günün ne kaldığını görür.

### Kaldıraç 2 — Rozet/kimlik dürüstlüğünü düzelt

- `karmaReward`'ı ya bir kez (rozetin ilk açılışında, idempotent) gerçek XP
  olarak ver ya etiketi kaldır; ikisi arası belirsizlik güveni aşındırır (K3).
- Koşulsuz üç rozeti gerçek koşula bağla (örn. watch party: odaya fiilen
  katılma kaydı; community_flame: ilk oy/gönderi kaydı). Rozet duvarı ancak
  "hepsi kazanılmış görünmezse" değerlidir.
- Öne çıkan rozeti `usersPublic` aynasına taşıyıp profil başlığında **sahibinin**
  seçimini göster; `unlockedAt`'a gerçek ilk-kazanım tarihini yaz
  (`badgeData.ts:342` sabit metni yerine).

Bu kaldıraç ucuzdur ve profilin kimlik değerini (K4) anında artırır.

### Kaldıraç 3 — Serileri koru ve ilerlemeyi ölç (kırılgan motivasyonun onarımı)

- Her seriye tek tip gün tanımı (TR, `dailyDate.ts:11-18`) ve tek telafi penceresi
  getir: örn. 1 günlük grace veya `bestStreak`'in arayüzde onurlandırılması.
  Quiz serisine yüklenme anında tarih-gap kontrolü ekle
  (`useQuizStore.ts:68-74` bandı); haftalık serinin UTC anahtarını TR'ye çevir
  (`useWeeklyChallengeStore.ts:111-112`) ve haftalık havuza hafta anahtarı ekle
  (aynı 50 sorunun sonsuza kalmasını bitirir, K5).
- Analytics'e ilerleme olaylarını ekle — allowlist parametreleri
  (`surface/mode/result/count`, `analytics.ts:27-36`) zaten uygundur:
  `xp_awarded` (action etiketiyle), `level_up`, `streak_day`, `poll_voted`,
  `weekly_answered` / `weekly_day_complete`, `badge_unlocked`,
  `daily_goal_done`, `watch_party_joined`, `forum_posted/liked`.
  Rıza kapısı mevcut desenle korunur (`analytics.ts:196-205`).

Bu sayede kırılma acısı azalır ve hangi kaldıracın gerçekten tuttuğu
ilk kez ölçülebilir hâle gelir (K6/K8).

---

## Ek — İncelenen ana dosyalar

- XP: `src/lib/xp.ts`, `src/lib/level.ts`, `src/lib/otakuLevel.ts`, `src/store/useXpStore.ts`,
  `src/components/XpBridge.tsx`, `src/lib/xpSync.ts`.
- Rozet/seviye: `src/data/badgeData.ts`, `src/components/OtakuRankBadges.tsx`,
  `src/components/OtakuLevelBadge.tsx`, `src/pages/Profile.tsx`.
- Seriler/günlük: `src/store/useQuizStore.ts`, `src/store/useWeeklyChallengeStore.ts`,
  `src/components/DailyModalManager.tsx`, `DailyPollModal.tsx`, `DailyChallengeModal.tsx`,
  `TasteProfileSurveyModal.tsx`, `DailyPickModal.tsx` (aynı dizin),
  `src/hooks/useDailyPicks.ts`, `src/lib/engagementPopup.ts`, `src/hooks/useEngagementPopup.ts`.
- Haftalık: `src/data/weeklyChallengeBank.ts`, `src/pages/WeeklyChallengePage.tsx`.
- Kimlik/sosyal/ölçüm: `src/lib/tasteProfile.ts`, `src/lib/rooms.ts`,
  `src/components/ChatCafeSidebar.tsx`, `src/components/XpLeaderboard.tsx`,
  `src/context/AppStore.tsx`, `src/store/useReminderStore.ts`, `src/lib/analytics.ts` (§9).
