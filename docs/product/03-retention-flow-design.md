# Kalıcılık akışı tasarımı — Age of Empires ilhamı, AniSync bağlamı

> **Durum:** SALT-OKUNUR tasarım belgesidir. Kod değişikliği yapılmadı, commit atılmadı. **Tarih:** 6 Aralık 2026 **Kök:** `C:\Users\semih\Documents\Qoder\anisync\app` **Çıktı:** bu dosya (`docs/product/03-retention-flow-design.md`) **Kaynak envanteri:** `README.md` (sistem envanteri), `docs/xp.md`, `docs/system-analysis/README.md` (P0–P2 yol haritası) ve `05-product-honesty-dead-features.md` (ürün dürüstlüğü), `docs/weather-theme/README.md` (fazlı plan disiplini örneği), `docs/seasonal-ambience.md` (mevsim teması). **Not:** `docs/product/01-product-audit.md` ve `02-gamification-inventory.md` bu tasarımın başında mevcut değildi (paralel üretim sürüyordu); belge yukarıdaki kaynaklardan + kod doğrulamasından ilerledi. 02 üretim sırasında tamamlandı ve §2 özeti onun bulgularıyla çelişkisizdir (tek ek: XP'nin tek ayrıcalık karşılığı, §2.1). 01 hazır olduğunda §2 envanteri onunla da mutabık kılınmalıdır.

---

## 1. Yönetici özeti

Age of Empires (AoE) döngüsü güçlüdür çünkü her katman bir sonrakini besler:

- kampanya → ne izleyeceğini söyler,
- teknoloji ağacı → uzmanlaşmayı görünür kılar,
- uygarlık → bunu kimliğe çevirir,
- harita → ilerlemeyi mekânsal olarak gösterir,
- günlük görev → bugün için küçük, bitirilebilir hedef verir,
- sezon → üç aylık ortak bir hikâye anlatır,
- geri dönüş mekanikleri → oyuncuyu suçlamadan geri çağırır.

AniSync'te bu katmanların **ham malzemesi zaten var** ama dağınık:

- XP defteri + seri + günlük tavanlar (`src/lib/xp.ts`),
- 30 seviye / 6 rütbe (`src/lib/level.ts`),
- 12 rozet (`src/data/badgeData.ts`),
- Günün Anketi (Firestore `polls`, `src/hooks/useDailyPoll.ts`),
- Haftalık Meydan Okuma / Challenge (50 soru, `useWeeklyChallengeStore`),
- ANISYNCDLE + Müzik Quiz + Voice Duel (günlük oyunlar, XP'ye bağlı),
- Otaku DNA anketi + zevk profili (`TasteProfileSurveyModal`, `src/lib/tasteProfile.ts`),
- mevsimsel ambiyans motoru (`src/lib/ambience/season.ts`, yayında).

Sorun mekanik yokluğu değil; **dağınıklık ve gün tanımı uyumsuzluğu**:

1. Her sistem kendi gününü hesaplıyor (bkz. §3.2).
2. Challenge'ın XP'si ayrı bir defterde sayılıyor (`totalChallengeXp`), ana XP defterine köprü yok.
3. Günlük giriş bir kez ödüllendiriliyor ama günün *görevleri* tek panelde görünmüyor; `DailyModalManager` üç modalı art arda dayatıyor.
4. Seri tek kaçırılan günde 1'e düşüyor (`applyDailyVisit`) — bu, ürün dürüstlüğü ilkesiyle ve bu belgenin "ceza yok" kararıyla gerilimde; dondurma hakkı bu gerilimi yönetim altına alıyor (§5.7).

Bu tasarım, yeni bir ekonomi icat etmeden bu parçaları **tek akışta** birleştirir: panel (Faz 1) → seferler + ustalık (Faz 2) → sezon + sosyal (Faz 3).

---

## 2. Mevcut envanter (koda doğrulanmış taban)

| Sistem | Nerede | Durum | Kalıcılıkta rolü |
| --- | --- | --- | --- |
| XP defteri (tavansız değil) | `src/lib/xp.ts:22-84` | `DAILY_GOAL_XP=100`, global tavan `300`, aksiyon tavanları var | Ödül kapısı (tek kaynak kalacak) |
| Seri + kilometre bonusu | `src/lib/xp.ts:79-84,290-333` | 3/7/14/30 gün → +10/+25/+60/+150; boşlukta seri 1'e düşer | Dondurma bu fonksiyonu genişletecek |
| Seviye/rütbe eğrisi | `src/lib/level.ts:10-74` | `25·(L−1)·L`, 30 seviye, 6 rütbe | Uygarlık kimliğiyle çakışmayı önleyecek (§5.3) |
| Uzak XP senkronu | `src/lib/xpSync.ts:38-62` | `users/{uid}.xpTotal/xpStreak/xpBestStreak` + `usersPublic.xpTotal` aynası | İstemci-yazılabilir; dürüstlük etiketi zorunlu |
| Günün Anketi | `src/hooks/useDailyPoll.ts:27-33` | Gün-indeksi rotasyonu; oy `polls/{id}/votes/{uid}` | Panel görevi 1 |
| Haftalık Challenge | `src/store/useWeeklyChallengeStore.ts:90-147` | 50 soru, ilk cevap +10/15, gün bitirme +50, ayrı `totalChallengeXp` | Panel görevi 2; XP köprüsü Faz 1 işi |
| ANISYNCDLE / Quiz / Voice Duel | `/dle`, `/music-quiz`, `/voice-duel` | `game_finish` / `quiz_finish` ile XP'ye bağlı | Panel görev havuzu |
| Otaku DNA anketi | `src/components/TasteProfileSurveyModal.tsx:41-63,157-213` | 8 tür + tempo + 4 arketip; `favoriteGenres` + bio öneki yazar | Uygarlık kimliğinin tohumu |
| Zevk profili ağırlıkları | `src/lib/tasteProfile.ts:28-55` | `completed=2, watching=1, 8+ puan bonusu`; niyet (`plan_to_watch`) sayılmaz | Ustalık kanıtı aynı ilkeyle türetilecek |
| Rozetler | `src/data/badgeData.ts:50-345` | 12 rozet, watchlist/quiz'den türetilir, karma ödüllü | Sefer/ustalık rozetleri aynı desen |
| Günlük öneri | `src/hooks/useDailyPicks.ts:38-58` | Canlı AniList trendi + zevk sıralaması | Panel "bugünün önerisi" halkası |
| Mevsimsel ambiyans | `src/lib/ambience/season.ts:76-131` | Meteorolojik mevsim×faz, kuzey/güney, dekoratif | Sezon yolculuğu aynı `getSeason`'ı kullanacak |
| Analitik | `src/lib/analytics.ts:27-50,196-265` | GA4 rıza kapılı; izinli parametre: `route,surface,mode,difficulty,lang,result,source,count` | Yeni olaylar bu allowlist'e uymak zorunda |
| Günlük modal orkestratörü | `src/components/DailyModalManager.tsx:13-21` | Poll → Challenge → DNA sırasıyla, ~4,5 sn sonra, günde 1 kez | Panel bu akışın yerine geçecek |

### 2.1 XP ekonomisinin mevcut karakteri (tasarımın uyacağı sınırlar)

- Kazanımlar idempotent anahtarlarla korunur (`daily_login:<gün>`, `forum_post:<id>` vb.; `src/lib/xp.ts:86-94,230-232`). Aynı anahtar ikinci kez ödenmez; StrictMode çift çağrısı şişirme yapmaz.
- Global günlük tavan 300 XP; yeni ödüller bu tavanın *içinde* kalmalı, tavanı büyütmemeli (büyüütmek farm ROI'sini artırır, §6).
- Toplam XP = türetilmiş izleme karması + etkileşim XP'si (`docs/xp.md:22-29`); seviye tek sayı üzerinden hesaplanır. Kalıcılık akışı **ikinci bir para birimi icat etmeyecek**; yeni ilerlemeler ya XP (mevcut kapıdan) ya da XP-dışı kozmetik ilerleme olacak (§8, D2).
- Bilinen dürüst sınır: `xpTotal` istemciden yazılabilir; liderlik tablosu "adalet garantisi değildir" diliyle durur (`src/lib/xpSync.ts:4-12`). Bu tasarım bu sınırı derinleştirmeyecek, yeni hiçbir ödülü sıralama/yarışma iddiasına bağlamayacak (§6.3).
- Tek ayrıcalık istisnası (mevcut, bu tasarımın icadı değil): toplam ≥500 XP, doğrudan sohbet odası açma ayrıcalığı verir (`src/lib/rooms.ts:31-34`; kural tarafı `karmaAtCreation ≥ 500`, `firestore.rules:548-550`). XP'nin harcandığı bir sink yoktur; bu ayrıcalık ve liderlik tablosu tek "karşılık"tır (02 envanteri §0–1). Yeni görev XP'si tavan içinde kaldığı sürece bu ayrıcalığa hız kazandırmaz; kazandırırsa bile değer istemci-yazılabilir toplamın mevcut sınırlarından büyümez (§6.3).

---

## 3. Gözlemler — tasarımın dayandığı kod gerçekleri

### 3.1 Dağınık günlük yüzeyler

- `DailyModalManager` günde bir kez, sayfa oturduktan ~4,5 sn sonra anket → challenge → DNA sırasıyla modal açar (`src/components/DailyModalManager.tsx:60-116`).
- Engelli rotalar (`/admin`, oyun ekranları) ve açıkken başka modal varsa kuyruğa alır (`:52-70`).
- Bu, "günün görevleri" ihtiyacının zaten fark edildiğini gösterir; eksik olan, modal zincirinin yerine **geçici olmayan bir panel**: kullanıcı görevi kendi zamanında görür, panel kaçırılan görevi "kırmızı alarm"a çevirmez.

### 3.2 Üç farklı gün tanımı (Faz 1 ön koşulu)

| Yüzey | Gün anahtarı kaynağı | Kanıt |
| --- | --- | --- |
| XP defteri / günlük oyunlar | `getDailyDateKey()` (Europe/Istanbul) | `src/lib/xp.ts:11-12`, `src/lib/dailyDate.ts:8-18` |
| Günlük modal orkestratörü | Yerel saatten el yapımı anahtar | `src/components/DailyModalManager.tsx:160-175` |
| Haftalık Challenge serisi | UTC (`toISOString`) | `src/store/useWeeklyChallengeStore.ts:110-112` |

Aynı gece yarısı civarında bu üçü farklı gün söyleyebilir: panel "tamamlandı" derken defter "bugün değil" diyebilir. **Karar (D3):** Faz 1'de tüm günlük görev gün anahtarları `getDailyDateKey()` tek kaynağına iner; yerel/UTC hesaplar kaldırılır, testler kilitlenir.

### 3.3 Anket havuzu dürüstlük borcu (P0-4 bağımlılığı)

Sistem analizi P0-4: admin seed'i "50 anket" derken 62 kayıt yazıyor, 8'i yinelenen soru (`docs/system-analysis/05:394-409`, `AdminPage.tsx:201,225`). Panel görevi anketi "günün görevi" yapacağı için yinelenen soru kullanıcıya iki kez görev olarak gelebilir. **Karar:** Faz 1, P0-4 düzeltmesini (gerçek sayı ya da dedupe) ön koşul sayar; panel yinelenen soruyu görev diye sunmaz.

### 3.4 Seri semantiğinin gerilimi

`applyDailyVisit`, son ziyaret dünden bir önceki gün değilse seriyi 1'e düşürür (`src/lib/xp.ts:297-298`). Kazanılmış XP geri alınmaz — ceza yalnız "güncel seri" sayacındadır; `bestStreak` korunur (`:302-303`). Bu belge §5.7'de dondurma hakkıyla bu gerilimi açıkça yönetir ve "kaçırılan günde ceza yok" ilkesini **geri alma yokluğu** olarak tanımlar (XP/level/rozet silinmez, içerik kilitlenmez).
### 3.5 Mimari yer: AppStore'a gömme, ayrı saf katmanlar

- Sistem analizi (B1) AppStore'un ~1.020 satır olduğunu ve değer memoizasyonu olmadığını işaretler (`docs/system-analysis/README.md` boyut özeti). Kalıcılık kodu bu dosyaya büyütülmemelidir.
- Yerleşim kuralı: karar mantığı saf fonksiyon (`src/lib/dailyQuests.ts`, `src/lib/mastery.ts`, `src/lib/seasonJourney.ts`), durum ayrı Zustand store'u veya mevcut `useXpStore` genişlemesi, sunum bileşeni yalnızca seçiciyi okur.
- AppStore'a dokunuş yalnız köprü düzeyinde kalır (mevcut `namedLists` senkron deseni, §8.2); yeni türetmeler store selector'larıyla okunur (`selectActiveSnapshot` deseni, `useXpStore.ts:157-159`).
- Bu, P1-1 (AppStore memoize + selector göçü) ile çakışmaz; aksine yeni yüzeyler en baştan selector desenine doğar.


---

## 4. AoE eşleme tablosu (açık çeviri, kopya değil)

| AoE mekaniği | AniSync çevirisi | Neden uyar | Neden kopya değil |
| --- | --- | --- | --- |
| Kampanya (Campaign) | **Keşif Seferi** (§5.1) | Kullanıcıya "sıradaki adım" verir; keşif yükünü azaltır | Görev zinciri izleme/puanlama/quiz adımlarından oluşur; savaş yok, sıralı senaryo metni yok |
| Teknoloji ağacı (Tech Tree) | **Tür Ustalığı ağacı** (§5.2) | Uzmanlaşmayı görünür aşamalara böler | Açılış kaynağı gerçek izleme kaydıdır; oyun içi kaynak toplama yoktur |
| Uygarlık (Civilization) | **Zevk DNA kimliği** (§5.3) | Profil + sohbet + paylaşımda "ben kimim" sorusunu cevaplar | Kimlik kullanıcı zevkinden türetilir; önceden hazır ırk seçilmez, değiştirilebilir |
| Harita (Map / fog of war) | **Keşif haritası** (§5.4) | Bölge bölge ilerleme hissi verir | "Sis" ceza değildir; açılmamış bölge kilit değil, öneri listesidir |
| Günlük görev | **Günün Görevleri paneli** (§5.5) | Bugün için 3–4 bitirilebilir hedef | Görevler mevcut poll/challenge/quiz'e bağlanır; yeni grind uydurulmaz |
| Sezon (Season pass) | **Sezon yolculuğu** (§5.6) | 3 aylık ortak tema; ambiyansla kesişir | Ücretli geçiş değildir; kaçırılan sezon kazanımı silmez |
| Geri dönüş | **Dondurma + Hoş Geldin Dönüşü** (§5.7) | Ara veren kullanıcıyı suçlamadan geri çağırır | Kayıp telafi satışı yoktur (dondurma ücretsiz haktır, para birimi değildir) |

**Çeviri ilkesi:** AoE'den alınan şey *yapı* (zincir, ağaç, harita, sezon); alınmayan şeyler *ekonomi* (süre baskısı, ücretli hızlandırma, rastgele ödül). Gerekçeler §7'de ayrıca savunulur.

---

## 5. Mekanizmalar (her biri: hedef / ilişki / şema / kötüye kullanım / ölçüm)

### 5.1 Kampanya → Keşif Seferi

**Fikir:** Tür ve/veya era bazlı, sıralı adımlardan oluşan yönlendirilmiş izleme yolu. Örnekler:

- "90'lar Klasikleri Seferi" (era: 1990–1999),
- "Seinen Seferi" (tür: Seinen seyrine uygun olgun temalar),
- "İlk 50 Bölüm Seferi" (yeni kullanıcıya kısa zafer hissi),
- "Kış Geceleri Seferi" (sezon halkası, §5.6 ile kesişir).

Her sefer bir **görev zinciri**dir; adım türleri mevcut fiillerden gelir:

- izlendi işaretle / listeye ekle (`watchlist` durumu),
- puanla (`animeRatings`, en az 5 farklı anime rozet deseni),
- ilgili anket/quiz'i bitir (Challenge günleri, Müzik Quiz),
- lore/sahne oku (`lore_read`, `scene_view` XP aksiyonları).

| Boyut | Tasarım |
| --- | --- |
| Oyuncu davranışı hedefi | "Ne izlesem?" kararsızlığını zincirin sıradaki adımına devreder; keşif → listeye ekleme → tamamlama dönüşümünü artırır |
| Mevcut sistemle ilişki | **Genişlet.** Adım kontrolü watchlist + `evaluateBadges` türetme deseninden (`src/data/badgeData.ts:235-345`); sefer tanımları yeni statik veri dosyası (`src/data/campaigns.ts`, `badgeData`/`weeklyChallengeBank` deseni) |
| Firestore şema etkisi | Faz 2: ilerleme `users/{uid}/customData/retention` dokümanında (mevcut `namedLists` deseni, `AppStore.tsx:667-725`). Tanımlar kodda; koleksiyon eklenmez. Yeni koleksiyon **önerilmez** |
| Kötüye kullanım | Zincir adımları yalnız gerçek watchlist/poll/quiz fiilleriyle ilerler; adım başına tek anahtar (`campaign:<id>:<step>:<mal_id>`); **tekrar izleme yalnızca planlanmamışsa** — aynı eseri on kez işaretleyip zincir domine etme kapalıdır |
| Ölçüm olayı | `expedition_started`, `expedition_step_done`, `expedition_completed` (parametreler: `surface`, `mode`, `count` — allowlist içi; sefer id'si serbest metin olmadığı için `result` ≤40 karaktere sığar) |

**Dürüstlük kuralı:** Adım hedefi canlı veriyle doğrulanır (AniList/Jikan kaydı). Kaynak bulunamazsa adım "kaynak alınamadı" boş durumuna düşer, uydurma anime yazılmaz (README veri kuralı; `useAnimeData` yedek zinciri deseni). Sefer parçası statik katalogdan gelirse kartta köken etiketi korunur.
#### Örnek zincir taslağı (içerik iddiası değildir)

Aşağıdaki tablo zincirin *şeklini* gösterir; eser adları bu belgede uydurulmaz, Faz 2'de canlı kayıtla doğrulanarak seçilir.

| Adım | Fiil | Kanıt | Ödül kapısı |
| --- | --- | --- | --- |
| 1. Tanışma | Hedef eseri listeye ekle | `watchlist` kaydı (`plan_to_watch`) | XP yok (niyet, kanıt değildir — `tasteProfile.ts:31`) |
| 2. Başlangıç | İlk bölümü izlendi işaretle | `episodesWatched ≥ 1` | `list_add` tavanı içinde |
| 3. Tamamlama | Sezonu bitir | durum `completed` | Türetilmiş ilerleme (§5.2 ile aynı kanıt) |
| 4. Ses | Puan ver | `userScore > 0` | Rozet deseni (`elite_critic`) |
| 5. Bilgi halkası | İlgili challenge/quiz gününü bitir | store kaydı | `quiz_finish` tavanı içinde |


**Karar (D4):** Sefer adımları *sıralıdır ama kilitleyici değildir* — sonraki adım öncekinin bitirilmesiyle "önerilen" olur, dönemeyen adım geri atılamaz; kullanıcı zinciri atlayıp geç adımla başlayamaz (bütünlük), ama zinciri sonsuza dek açık kalır (süre sınırı yok, bu FOMO değilüğünün bilerek dışlanmasıdır, §7).

### 5.2 Teknoloji ağacı → Tür Ustalığı ağacı

**Fikir:** Her ana tür için 3 kademeli ustalılık kolu:

- **Kademe 1 — Temel:** türde 3 tamamlanmış eser,
- **Kademe 2 — Usta:** türde 8 tamamlanmış + en az 3 puanlanmış eser,
- **Kademe 3 — Efsane:** türde 15 tamamlanmış + ilgili quiz/challenge kolunu bitirme.

Era kolları (90'lar, 2000'ler, 2010'lar, güncel sezon) aynı ağaca ikinci eksen olarak bağlanır. Ağaçta "araştırma" maliyeti yoktur; kademe, kanıt tamamlanınca **türetilir**.

| Boyut | Tasarım |
| --- | --- |
| Oyuncu davranışı hedefi | Uzun vadeli uzmanlaşma hedefi verir; tamamlanmış eser sayısını (kanıtlanmış zevk) artırır, niyet şişirmesini ödüllendirmez |
| Mevcut sistemle ilişki | **Yeniden kullan + genişlet.** Kanıt kuralı `tasteProfile.ts:28-33` ile aynı: `completed` ve puan≥8 sprayı sayılır, `plan_to_watch` sayılmaz. Kademeler `badgeData.evaluateBadges` türetme desenine eklenir |
| Firestore şema etkisi | Yok (Faz 2 hedefi). Kademeler watchlist'ten türetilir; saklanan tek şey rozet anı (`retention` dokümanında `masteryUnlocked: string[]` + tarih). Türetilmiş olduğu için cihaz değişse de yeniden hesaplanır |
| Kötüye kullanım | Enflasyon yolu: aynı eseri tamamlandı işaretle → çıkar → tekrarla. Savunma: eser başı tek sayım (mal_id kümesi), kademeler *farklı eser* sayar. Puan şişirme (hep 5 yıldız) kanıtı güçlendirmez; kademe 3 ayrıca quiz kolu ister |
| Ölçüm olayı | `mastery_tier_unlocked` (`result`=tür anahtarı, ≤40 kr; `mode`=kademe) — yeni allowlist parametresi gerekmez |

**Quiz kapısı kararı (D5):** Ustalık kademe 3, ilgili kolun bilgi kanıtını ister (örn. Seinen kolu ↔ Salı Seinen challenge günü; Müzik kolu ↔ Müzik Quiz bitirme). Bu, "anketler/quiz'lerle açılan uzmanlık" çevirisinin karşılığıdır; kanıtı olmayan kademe **açıkça "kanıt bekleniyor"** yazar, sahte tamamlama iddiası taşımaz.

### 5.3 Uygarlık → Zevk DNA'sının kimliğe dönüşmesi

**Fikir:** Mevcut Otaku DNA sonucu (4 arketip: strategist/grit/antihero/sage) bir "uygarlık" kimliğine büyür: unvan + ikon + bayrak rengi. Örnek: Strategist → "Kütüphane Uygarlığı" (mavi, 🧠); Grit → "Kor Ateşi Uygarlığı" (turuncu, 🔥). Kimlik üç kaynaktan beslenir:

1. DNA anketi arketipi (mevcut, `TasteProfileSurveyModal:58-63,159-164`),
2. ustalık ağacında baskın kol (§5.2),
3. tempo tercihi (mevcut `preferredPacing`: fast/deep/chill).

| Boyut | Tasarım |
| --- | --- |
| Oyuncu davranışı hedefi | Kimlik/sahiplenme hissi; profilde ve paylaşım kartında kendini ifade → profil tamamlama ve geri dönüş |
| Mevcut sistemle ilişki | **Genişlet.** Arketip→unvan eşlemesi DNA modalındaki tabloya eklenir; bio öneki deseni (`taste_bio_prefix`, `TasteProfileSurveyModal:195-200`) aynen korunur. Rütbe (`RANK_TIERS`) ile çakışmaması için uygarlık ayrı eksendir: rütbe = ne kadar süredir/aktif, uygarlık = ne tarz |
| Firestore şema etkisi | Faz 2: kimlik türetilir, saklanmaz. Faz 3 (sosyal gösterim isterse): `usersPublic` aynasına `civId` alanı — **mevcut `isValidPublicProfile` `hasOnly` listesini bozar** (`firestore.rules:130-155`), kural değişikliği + emülatör testi onayı gerekir (bkz. §8, Kapı K2). Onay yoksa kimlik yalnız özel profilde gösterilir |
| Kötüye kullanım | Kimlik kozmetiktir, yetki vermez. İstismar yüzeyi: başkasını taklit eden unvan — unvanlar sistem tanımlı sabit listeden gelir, serbest metin unvan yok |
| Ölçüm olayı | `civilization_viewed`, `civilization_changed` (`result`=civId, `surface`=profil/paylaşım) |

**Değiştirilebilirlik kararı (D6):** Kimlik kilitli değildir; kullanıcı DNA anketini tekrar çalıştırarak veya ustalık baskın kolu değişince türetilmiş kimlik güncellenir. AoE'deki ırk seçiminden farkı budur: kimlik *seçim* değil, *türetme*dir; "yanlış uygarlık seçtim" pişmanlığı üretilmez.

### 5.4 Harita ilerlemesi → Keşif haritası

**Fikir:** Tür × era matrisi bölge bölge açılır. Bölge "fethedilmiş" sayılmaz; durumları dürüst etiketlerle gösterilir:

- **Keşfedildi:** türde/era'da en az 1 tamamlanmış eser,
- **Yerleşildi:** kademe 1+ (§5.2),
- **Bilinmiyor:** hiç kanıt yok → bölge bu etiketle gösterilir, kilit ikonu yok.

| Boyut | Tasarım |
| --- | --- |
| Oyuncu davranışı hedefi | Eksik bölgeleri merak uyandıracak şekilde gösterir; yeni tür/era denemesini (keşif → ekleme dönüşümü) tetikler |
| Mevcut sistemle ilişki | **Yeni görselleştirme, türetilmiş veri.** Matris `buildTasteWeights` + ustalık türetmelerinden hesaplanır; harita bileşeni Discover'daki tür filtreleriyle aynı kanonik anahtarları (`normalizeGenreKey`) kullanır |
| Firestore şema etkisi | Yok. Matris türetilir, saklanmaz. Harita görünümü Faz 2 sayfasının bir bölümüdür (§8) |
| Kötüye kullanım | Yüzey türetildiği için istemci kurcalaması yalnız kendi ekranını etkiler; herkese açık sayaç iddiası üretilmez ("bölgelerin %63'ü" gibi uydurma kesinlik yok — hesaplanan oran bile olsa etiket üzerinde "kendi listen üzerinden" yazar) |
| Ölçüm olayı | `exploration_map_opened`, `exploration_region_opened` (`result`=bölge anahtarı, `source`=harita) |

**Karar (D7):** Harita görsel bir ızgara/matristir; arazi animasyonu, "fetih" dili veya sis efekti yoktur. AoE haritasının gerilimi burada kopyalanmaz; merak, eksik bilginin dürüst gösteriminden gelir.

### 5.5 Günlük görevler → "Günün Görevleri" paneli

**Fikir:** Poll + Challenge + Quiz'i (ve 1 keşif adımı) tek panelde toplar. Panel, `DailyModalManager`'ın yerine geçer: modal zinciri değil, açılınca görülen sakin bir kart.

Görev seti (gün başına 3 + 1 isteğe bağlı):

1. **Günün Anketi'ne oy ver** — mevcut `polls/{id}/votes/{uid}` kaydı.
2. **Bugünün Challenge sorularından 3'ünü yanıtla** (günün 6 sorusunun tamamı istenmez — §7.1'deki zorunlu-gün baskısından kaçış).
3. **Bir kısa oyun bitir** — ANISYNCDLE günlük veya Müzik Quiz turu (mevcut `quiz_finish`/`game_finish` anahtarları).
4. *(İsteğe bağlı)* **Keşif adımı:** zevk profiline en yakın tamamlanmamış sefer adımını göster (`useDailyPicks` türetmesi).

Ödül: panel tamamlama başına küçük sabit XP **mevcut defter kapısından** (`awardXp` + yeni aksiyon, §8 Faz 1), görev başına XP görev fiilinin kendi aksiyonundan (poll oyununun kendi kompoziti Faz 1'de eklenecek: `poll_vote`, günde 1, +10 önerisi — tavan tablosuna eklenir).

| Boyut | Tasarım |
| --- | --- |
| Oyuncu davranışı hedefi | Günlük dönüşte "3 küçük bitiriş" hissi; poll katılım oranı ve challenge gün tamamlama oranını suçlama olmadan artırır |
| Mevcut sistemle ilişki | **Birleştir (yeniden kullan).** Durum sezgiseldir: poll oyu (Firestore `votes/{uid}` varlığı), challenge ilerleme (`useWeeklyChallengeStore.getDayProgress`), XP defteri (oyun anahtarları). Panel yeni durum tutmaz; `src/lib/dailyQuests.ts` saf seçici türetir |
| Firestore şema etkisi | **Faz 1'de yok** (görev tablosu). Panel durumu tamamen mevcut kayıtlara bakılarak türetilir. Misafirde poll varlığı `localStorage`'daki mevcut kayıttan okunur (`DailyModalManager:182-196` deseni) |
| Kötüye kullanım | Görev XP'si 300'lük global tavanın içinde kalır; anahtarlar `panel:<gün>:<görevId>` idempotent. Challenge'ı cevap anahtarını ezberleyip hızlı geçmek yeni risk değildir (mevcut `game_finish` ile aynı yüzey) ve ödül tavanlıdır; çoklu hesap yalnız kendi hesabına XP üretir, aktarılamaz |
| Ölçüm olayı | `daily_panel_viewed`, `daily_quest_completed` (`result`=görev anahtarı, `count`=günün tamamlanma adedi), `daily_panel_all_done` |

**Panel yerleşimi kararı (D8):** Faz 1'de yeni rota yok. Panel ana sayfada XP kartının altına ve `/challenge` sayfasının üstüne konur; yeni bir rota gerekecekse `Layout.NAV_GROUPS` tek kaynak ilkesiyle eklenir (sistem analizi B5: rota↔menü tek kaynak). Modal orkestratörü panel hakkında tek satırlık hatırlatmayla zayıflatılır veya kaldırılır — karar Faz 1 kabul kriteridir (§8.1).

**Gün tanımı:** Tüm görevler `getDailyDateKey()` (TR) gününe göre hesaplanır (§3.2). Misafir kapsamı (`guest`) aynı seçiciyle çalışır; misafir paneli XP defterinin misafir kapsamına yazar (mevcut `XpBridge` akışı bozulmaz).

### 5.6 Sezon → 3 aylık temalı yolculuk

**Fikir:** Meteorolojik takvimle hizalı 3 aylık dönem (Mar–May vb. — ambiyans motorundaki `getSeason` ile aynı tanım). Sezonun bir teması olur:

- **Kış Seferi Sezonu** (Ara–Şub): 90'lar klasikleri + kış görselleri,
- **Bahar Premierleri Sezonu** (Mar–May): güncel sezon prömiyerleri,
- **Yaz Maratonu Sezonu** (Haz–Ağu): uzun seriler / tamamlanmış maraton,
- **Sonbahar Ustalık Sezonu** (Eyl–Kas): ustalık kollarını derinleştirme.

Sezon bir **yolculuk**tur: bir uzun sefer (§5.1) + 3 aylık milestones (ara rozetler) + sezon sonu rozeti. Ambiyans kesişimi: sezon bileşenleri mevsim adını ve `--ambience` tonunu okur (`AmbienceProfile`, `seasonLabelKey`); hava katmanına dokunmaz — sezon iddiası takvimseldir, hava durumu iddiası değildir (`docs/seasonal-ambience.md §9` disiplini).

| Boyut | Tasarım |
| --- | --- |
| Oyuncu davranışı hedefi | 3 aylık orta vadeli bağlılık; sezonluk keşif (yeni premierler / klasiklere dönüş) |
| Mevcut sistemle ilişki | **Genişlet.** Sezon motoru `src/lib/ambience/season.ts`den içe alınır (yeni tarih hesabı yazılmaz); sezon tanımları statik veri (`src/data/seasons.ts`); rozetler `badgeData` desenine `sezon` kategorisiyle eklenir |
| Firestore şema etkisi | Faz 3 hedefi: `retention` dokümanında `seasonProgress: { seasonId, milestones: string[], completedAt? }`. Herkese açık gösterim istenirse `usersPublic`'e sınırlandırılmış alan — Kapı K2 onayı gerekir (bkz. §8). Alternatif: sezon rozeti yalnız özel profilde (kural değişikliği yok) |
| Kötüye kullanım | Sezon XP'si panel kapısından geçer, tavan aşımı yok. "Sezon bitmeden bitirme" baskısı tasarlanmaz: sezon kapanınca kazanılmış milestone rozetleri kalır, tamamlanmamış olanlar **silinmez**, bir sonraki sezonda aynı sefer "arşiv" olarak gösterilir (§7.4) |
| Ölçüm olayı | `season_viewed`, `season_milestone_done`, `season_completed` (`result`=sezonId kısa anahtarı, `mode`=yolculuk türü) |

**Yarımküre kararı:** Sezon id'si takvim yıl çeyreğine göre üretilir (`2026-Q4`), güney yarımküre kullanıcısı ambiyans tercihinden etkilenmez. Gerekçe: sezon bir topluluk takvimidir (prömiyerler dahil), kişisel mevsim hissi ayrıdır (ambiyans). İki kavramın karıştırılması dürüst etiketi bozar; panelde sezon adı takvimsel olarak yazılır ("Ara–Şub sezonu").

**Geçmiş sezon kararı (D9):** Kaçırdığı sezonun rozeti *sonradan* kazanılamaz ve bu, **kayıp olarak çerçevelenmez**. Rozet arşivde "tarihsel" etiketiyle durur; kullanıcıya "şu rozet gitti" mesajı üretilmez. Bu, §7.4'teki FOMO cezasının reddinin sonucudur.
#### Milestone şekli (örnek, değerler Faz 3'te sabitlenir)

| Milestone | Kanıt | Etiket |
| --- | --- | --- |
| Sezon başlangıcı | Sezon kartını açma (isteğe bağlı DNA/zevk güncelleme) | "Sezon başladı" — baskı dili yok |
| Orta nokta | Aktif seferin yarı adımları | Ara rozet (kalıcı) |
| Final | Sefer zincirinin tamamı | Sezon rozeti (kalıcı, arşivde tarihsel etiketle durur) |
| Topluluk halkası | Aynı dönemde bir Watch Party'ye katılma veya ankete oy verme | Yeni sayaç yok; mevcut fiil sayılır |


### 5.7 Geri dönüş mekanikleri

Üç parça:

#### 5.7.1 Seri dondurma (1 hak/ay)

Seri, tek kaçırılan günü hakla köprüler. Hak, her ayın ilk ziyaretinde yenilenir ve **en fazla 2 birikir** (kullanılmayan hak sessizce silinmez; birikim tavanı yalnız şişirmeyi sınırlar).

| Boyut | Tasarım |
| --- | --- |
| Oyuncu davranışı hedefi | Hayatın normal akışında (tatil, hastalık) serinin korunması; "bir gün kaçırdım, zincir koptu" pes edişini önler |
| Mevcut sistemle ilişki | **Genişlet.** `applyDailyVisit` saf fonksiyonu genişler: `gap==2` ve uygun hak varsa hak tüketilir, seri sanki gün atlamamış gibi +1 olur; hak yoksa mevcut davranış (`streak=1`) korunur, `bestStreak` her hâlükârda saklanır. Karar `lib/xp.ts` içinde test edilebilir kalır |
| Firestore şema etkisi | Faz 1: hak durumu XP anlık görüntüsünde (yerel defter): `freezeStock`, `freezeMonth` (YYYY-MM), `freezeUsedLog` (anahtarlar). Anlık görüntü sürümü `SNAPSHOT_VERSION` artışı + `sanitizeSnapshot` göçü gerekir. Uzak senkron: `xpStreak` yanına `xpFreezeStock` alanı eklenebilir — `users/{uid}` sahibi güncelleyebilir (rol/ban kilidi `affectedKeys` kontrolünde, kurallar değişikliği gerekmez ama liderlik aynasına girerse Kapı K2) |
| Kötüye kullanım | Hak parayla/satılabilir değildir, hesaptan hesaba geçmez; çoklu hesap yalnız kendi serisini korur. Misafir→hesap birleştirmede dondurma tüketimi anahtar bazlı birleşir (`mergeSnapshots` deseni): aynı günün tüketimi iki kez sayılmaz. Cihaz saati kurcalama: gün anahtarı TR takviminden türetilir; istemci saati ileri/geri oynatmak `daily_login` idempotency'sini aşamaz (aynı gün anahtarı aynı kilidi gösterir) |
| Ölçüm olayı | `streak_freeze_used` (`result`=`gap2`, `count`=kalan hak) — "hak kullandım" bilgisi reklam baskısı için kullanılmaz; yalnız ürün sağlığı (tasarımın işe yarayıp yaramadığını ölçmek) için |

**Dürüstlük:** Panelde hak durumu açık yazar: "Bu ay 1 dondurma hakkın var." Hak bittiğinde yazı değişir: "Bu ayın dondurma hakkı kullanıldı, yenisi 1 ayın başında." Sessiz silme yok, hak birikimi tavanı kullanıcıya söylenir.

#### 5.7.2 "Hoş geldin dönüşü" özeti

Kullanıcı ≥7 gün aradan sonra döndüğünde panelin üstünde tek seferlik sakin bir özet kartı: yazılı kopya suçlamasızdır ("Tekrar hoş geldin"), içeriği mevcut veriden türetilir:

- en iyi seri (`bestStreak`) — "güncel seri durakladı" etiketiyle,
- devam eden seferin kaldığı adım,
- o dönemin sezonunda hâlâ aktif kısımlar (varsa),
- 1 isteğe bağlı "dönüş görevi" (tek soruluk quiz veya 1 anket).

| Boyut | Tasarım |
| --- | --- |
| Oyuncu davranışı hedefi | Dönüşü kutlamak (cezalandırmak değil); kaldığı yerden devam hissi |
| Mevcut sistemle ilişki | **Yeni bileşen, türetilmiş veri.** Tetik: `applyDailyVisit` boşluk bilgisi (`diffDateKeys ≥ 7`) — saf fonksiyona `gapDays` çıktısı eklenir, UI kararı ondan okur. Bildirim izni istenmez; özet yalnız açıldığında görünür |
| Firestore şema etkisi | Yok. Özet ekranda türetilir; "gösterildi" işareti istemci depolamasında tutulur (mevcut modal "gösterildi" deseni). Dönüş görevi mevcut görev kapılarından geçer |
| Kötüye kullanım | Ödül yalnız mevcut tavanlar içinde; dönüş görevi tek seferliktir, günde birden fazla "dönüş" üretilemez (ziyaret anahtarı idempotent) |
| Ölçüm olayı | `welcome_back_shown`, `welcome_back_quest_done` |

#### 5.7.3 "Kaçırılan günde ceza yok" ilkesi (sözleşme)

Bu bir mekanizma değil, tüm tasarımı bağlayan üründür; panel kopyası ve fiyatlandırma kararları buna tabiidir:

1. Kazanılmış hiçbir şey geri alınmaz: XP, seviye, rozet, ustalık kademesi, tamamlanmış sefer adımları kalır.
2. Kaçırılan gün içerik kilitlemez: anket/challenge/quiz yarın da açıktır.
3. Sayaçlar "kaybetti" dili kullanmaz: `bestStreak` her zaman kalıcı gösterilir; güncel seri ancak yeni bir ardışık başlangıçta artar.
4. Dondurma hakkı dışında telafi satışı, "serini kurtar" teklifi veya ücretli hızlandırma yoktur.

Mevcut gerilim (§3.4) bu sözleşmeyle açıkça yazılır: `streak=1`'e düşüş bir *sayaç tanımıdır*, geri alma değildir; ama kullanıcıya "sıfırlandı" kelimesiyle sunulmayacaktır. Faz 2 kabul kriterinde panel kopyası bu sözleşmeyle denetlenir.

---

## 6. Kötüye kullanım — çapraz riskler

### 6.1 XP farming (sistematik)

| Yüzey | Risk | Savunma (mevcut + yeni) |
| --- | --- | --- |
| Görev XP'si | Paneli tıklayarak tavan doldurma | 300 global tavan korunur; görev başı anahtar idempotent; görev XP'si fiilin kendi tavanından düşer |
| Challenge cevapları | Ezberle hızlı bitirme | Ödül mevcut `quiz_finish` tavanında; panel yalnız *katılımı* sayar, doğru sayısı istemez (görev 2: "3 yanıtla") |
| Sefer adımları | Aynı eseri tekrar tekrar işaretleme | mal_id+kategori bazlı tek sayım; adım ilerletme farklı eser ister (§5.1) |
| Ustalık | Listeyi doldur/boşalt dalgalanması | Kademe *farklı tamamlanmış eser* sayar; çıkarılan eser kademeyi düşürmez — ama yeni eser ekleyemeden şişirilemez (çarpışma kilidi: aynı mal_id bir kez sayılır) |
| Cihaz saati | Gün atlama hilesi | TR gün anahtarı takvim saatiyle hesaplanır; anahtar tekrarı XP vermez; ileri tarih yazımı defteri bozar, `sanitizeSnapshot` tarih anahtarını doğrular (`xp.ts:123-125`) |

### 6.2 Çoklu hesap

- Ödüllerin **piyasa değeri yoktur**: aktarılamaz, satılamaz, yetki vermez. Çoklu hesabın getirisi yalnız sahibinin ekranındaki sayıyı büyütmektir.
- Misafir→hesap birleştirme tek seferlik ve anahtar çakışması tek sayılı kalır (`mergeSnapshots`, `xp.ts:336-378`). Yeni akış aynı birleştirme kapısından geçer; paralel "misafir defteri" icat edilmez.
- Topluluk yüzeyleri (poll oyu, forum) mevcut kurallarla korunur (poll: ±1 kuralı ve `votes/{uid}`; forum: yazar kilidi). Panel bu kuralları gevşetmez, yalnız okur.

### 6.3 İstemci-yazılabilir XP sınırı (kabul edilmiş, derinleştirilmeyecek)

`xpTotal` istemciden yazılabilir (`docs/xp.md:85-95`; `docs/system-analysis/05` C12 doğruladı). Bu tasarım:

- yeni hiçbir sıralamayı XP'ye bağlamaz (keşif haritası ve sefer ilerlemesi liderlik tablosuna girmez),
- liderlik tablosu etiketini ("sıralama rekabet sinyalidir, adalet garantisi değildir") korumayı kabul kriteri yapar,
- sunucu doğrulamasını (Admin SDK) P1-4 kararına bırakır (`docs/system-analysis/README.md:57-59`) — bu tasarımın önkoşulu değildir, çünkü hiçbir mekanizması sunucu tarafından doğrulanmış ödül vaadi taşımaz.
- Mevcut tek ayrıcalık (§2.1, ≥500 XP oda açma) bu sınıra dahildir: eşiğin hesabı istemci karmasına dayandığı için varlık bugün de "dürüst istemci" varsayımıyla çalışır. Kalıcılık akışı yeni ayrıcalık eşiği **eklemez**; panel/sezon ödülleri yalnız kozmetik ilerleme ve mevcut tavanlı XP üretir, ayrıcalık kapısını genişletmez.

---

## 7. Dark-pattern reddi — neyin tasarıma NEDEN girmediği

Bu bölüm karşı çıkıştır: aşağıdaki desenler AoE/live-service dilinde yaygındır ve kalıcılığı kısa vadede artırır. AniSync hepsini **bilerek reddeder**. Gerekçe tek cümlede: ürünün en değerli varlığı dürüstlük sermayesidir (`docs/system-analysis/05`); bu desenler o sermayeyi yakar.

### 7.1 Zorunlu seri baskısı — REDDEDİLDİ

- **Desen:** Her gün gelmezsen zincir kırılır, kayıp büyür, geri dönüş maliyeti artar.
- **Neden girmedi:** Mevcut seri zaten kırılgandır (§3.4); üzerine dondurma satışı veya ceza dili eklemek, dürüstlük denetimindeki "etiket kayması" sorununu davranış düzeyine taşır. Kullanıcı *korktuğu için* dönen topluluk, dürüst hata durumunu gömen bir topluluğa dönüşür.
- **Yerine:** Dondurma hakkı (§5.7.1) + `bestStreak` kalıcılığı + "görev 2 = 3 yanıtla" (6'nın tamamı değil). Seri bir *hatıra*dır, bir *ipotek* değil.

### 7.2 Loot-box / belirsiz rastgele ödül — REDDEDİLDİ

- **Desen:** Belirsiz olasılıkla ödül açma ("sürpriz kutu"), nadirlik avı.
- **Neden girmedi:** Ödül tablosu ve olasılıkları açıklanmadan rastgele ödül vermek, ürün dürüstlüğü dokümanındaki "kaynak değişince başlık aynı kalıyor" kaymasının ödül biçimine taşınmasıdır. AniSync'in keşif motorundaki rastgelelik *keşif* amaçlıdır (hangi anime geleceği sürpriz), *değer* amaçlı değildir; ikisi karışırsa kullanıcı rastgeleliği sömürü sanır.
- **Yerine:** Tüm ödüller sabit tablodadır (`XP_RULES`); sefer/ustalık kademeleri türetilmiş kanıta bağlıdır, zar atmaz.

### 7.3 Sahte aciliyet / FOMO — REDDEDİLDİ

- **Desen:** "SON DAKİKA", "bugün bitiyor, kaçırma!", sayaçlar.
- **Neden girmedi:** Dürüstlük denetimi zaten Jikan yedeğinde uydurma `isHot` bandını sorun işaretledi (`05:139-143`). Panelde geri sayım, kırmızı rozet veya "dün yapmadın" dili aynı hatanın büyüğüdür.
- **Yerine:** Görevler gün içinde sessizce durur; gün bittiğinde görev "yarının görevi" olur, kayıp listesi tutulmaz. Sezon kapanışı arşiv diliyle anlatılır (§5.6, D9).

### 7.4 Kaçırılan sezon ödülünün kalıcı kaybı — REDDEDİLDİ

- **Desen:** Sezon bileti bitince kazanılmamış her şey silinir, bir daha gelmez.
- **Neden girmedi:** Bu, ceza yok sözleşmesinin (§5.7.3) doğrudan ihlalidir ve arşiv dürüstlüğüyle çelişir: kazanılmış rozet kalıcıdır, kazanılmamış ise "kayıp" diye çerçevelenemez çünkü kullanıcıya hiç verilmiş bir vaat yoktur.
- **Yerine:** Seferler süresiz açık; sezon rozeti tarihsel etiketiyle arşivde durur; aynı sefer yeni sezonda tema değişikliğiyle geri dönebilir.

### 7.5 Ücretli hızlandırma / enerji — REDDEDİLDİ (kapsam dışı)

- **Desen:** XP iksiri, anında tamamlama, enerji dolumu için ödeme.
- **Neden girmedi:** AniSync'te ücretli ekonomi yoktur; tanıtmak ayrıca tasarım onayı gerektirir ve bu belgenin kapsamı dışındadır. Dondurma hakkı bu yüzden **parayla değil, takvimle** yenilenir (§5.7.1).

### 7.6 Sahte sosyal kanıt — REDDEDİLDİ

- **Desen:** "Şu an 1.284 kişi izliyor", uydurma çevrimiçi sayıları.
- **Neden girmedi:** Ürün zaten bu çizgiyi bilinçli çekti: presence "yaklaşık" etiketli (`05:48-65`), Watch Party sahte izleyici sayısını kaldırdı (`05:115-127`). Kalıcılık akışı bu çizginin geri alınması pahasına sosyal baskı üretemez.
- **Yerine:** Sosyal gösterim Faz 3'te yalnız gerçek türetmelerden (aynı zevkteki kullanıcılar, motion paylaşım kartı) beslenir.

### 7.7 Gürültülü geri çağırma (push/nag) — REDDEDİLDİ

- **Desen:** "Geri gel!" bildirimleri, e-posta yağmuru.
- **Neden girmedi:** AniSync'te bildirim izni akışı bu amaçla yoktur ve sormak ayrıca ürün kararıdır. Ambiyans disiplini de aynı yönde: kullanıcı aktivasyonu olmadan ses/hareket yok (`seasonal-ambience §2`).
- **Yerine:** Hoş geldin özeti yalnız kullanıcı uygulamayı açtığında görünür (§5.7.2); geri çağırma, yayın takvimi hatırlatıcısı gibi kullanıcının kurduğu gerçek bir hatırlatıcıya bağlanırsa o ayrı bir karardır.

### 7.8 Karşılaştırma özeti

| Desen | Kısa vadeli kazancı | Uzun vadeli bedeli | AniSync kararı |
| --- | --- | --- | --- |
| Zorunlu seri baskısı | Günlük aktif kullanıcı ↑ | Suçlama hissi, dürüstlük erozyonu | Dondurma + kabul edilebilir ara |
| Loot-box | Merak ↑ | Belirsiz değer şüphesi | Sabit, açıklanmış ödül tablosu |
| FOMO / geri sayım | Aynı gün dönüş ↑ | Yorgunluk, alarm körlüğü | Sessiz görev listesi |
| Sezon kalıcı kaybı | "Şimdi al" baskısı | Kaçırana ceza, arşiv yalanı | Süresiz seferler, arşiv etiketi |
| Ücretli hızlandırma | Gelir (hipotetik) | Kapsam dışı, ayrı onay | Yok; hak takvimle yenilenir |
| Sahte sosyal kanıt | Kalabalık hissi | Dürüstlük denetimi ihlali | Yalnız gerçek türetmeler |
| Push/nag | Geri dönüş ↑ (hipotetik) | İzin yıpranması | Yalnız açıldığında özet |

---

## 8. Fazlı uygulama planı

Disiplin `docs/weather-theme/README.md` örneğinden alınır: her faz aynı yapıda — (a) kapsam, (b) kabul kriterleri, (c) riskler, (d) dokunulan dosyalar, (e) şema/onay kapısı. **Hiçbir faz, önceki fazın kabul kriterleri kapanmadan başlamaz.**

### 8.1 Faz 1 — Panel + birleştirme (yeni koleksiyon YOK)

**Kapsam**

1. `src/lib/dailyQuests.ts`: saf seçici. Girdi: gün anahtarı, poll oy durumu, challenge gün ilerlemesi, XP defteri anahtarları, sefer (Faz 2 öncesi keşif halkası kapalı/sonraki güne erteli). Çıktı: görev listesi + tamamlanma durumu + ödül anahtarları.
2. Gün tanımı tek kaynağa iner (D3): `DailyModalManager` yerel anahtarı ve Challenge UTC anahtarı kaldırılır, hepsi `getDailyDateKey()`.
3. Panel bileşeni (`DailyQuestPanel`): ana sayfa XP kartı altı + `/challenge` üstü. Modal zinciri panel hatırlatmasına iner veya kaldırılır (aşağıdaki kabul kriteri bunu kilitler).
4. XP defteri genişlemesi: yeni aksiyon(lar) `poll_vote` (+10, günde 1) ve gerekirse `daily_panel` (tamamlama, +15 önerisi — tutar Faz 1'de tabloyla sabitlenir). `XP_ACTIONS` listesine eklenmezse `sanitizeSnapshot` bilinmeyen aksiyonu düşürür (`xp.ts:137`) — bu, Faz 1'in sessiz hata riskidir, açıkça yazılır.
5. Seri dondurma (§5.7.1): `applyDailyVisit` genişlemesi + anlık görüntü göçü (`SNAPSHOT_VERSION` 3→4; eski kayıtlar varsayılan hakla açılır).
6. Hoş geldin dönüşü özeti (§5.7.2): bileşen + `gapDays` çıktısı.
7. Ön koşul: P0-4 anket seed dürüstlüğü (yinelenen soru panel görevi olamaz).

**Kabul kriterleri**

- [ ] Panel her görev için durumu doğru gösterir; birim testleri: gün sınırında (gece yarısı TR) panel/defter/challenge aynı günü söyler.
- [ ] Poll oyu panelde 1 kez işaretlenir; misafir kapsamı çalışır.
- [ ] Dondurma: `gap==2` + hak → seri korunur, hak düşer; hak yok → mevcut davranış; hak ay başında yenilenir, tavan 2'de durur.
- [ ] Eski XP anlık görüntüleri (v3) kayıpsız açılır; misafir→hesap birleştirme dondurma tüketimini iki kez saymaz.
- [ ] Panel kopyası §5.7.3 sözleşmesinden geçer ("kaybetti/sıfırlandı/ kaçırdın" dili yok). Modal zinciri ya tek satır hatırlatma ya hiçtir; ard arda 3 modal açılmaz.
- [ ] Yeni analiz olayları allowlist içinde kalır; rıza yokken olay gitmez.
- [ ] `npm run verify` yeşil; yeni saf fonksiyonların testi vardır (weather-theme §6 test disiplini).

**Riskler**

- `sanitizeSnapshot` göç hatası eski defterleri sıfırlayabilir — migrasyon testi zorunlu, yedek anahtar korunur.
- Challenge gün anahtarı değişimi eski `answeredAt` kayıtlarının gün hesabını etkileyebilir; göçte yalnız yeni cevaplar yeni anahtarla yazılır, eski kayıt olduğu gibi kalır (tarihsel dürüstlük).
- Panel modal zincirini kaldırırsa poll/challenge keşfi düşebilir — Faz 1 çıkış ölçümü bunu izler (§8.4).

**Tahmini dokunulan dosyalar**

`src/lib/dailyQuests.ts` (yeni), `src/lib/dailyQuests.test.ts` (yeni), `src/lib/xp.ts`, `src/lib/xp.test.ts`, `src/store/useXpStore.ts`, `src/components/DailyQuestPanel.tsx` (yeni), `src/components/DailyModalManager.tsx`, `src/components/XpBridge.tsx`, `src/pages/Home.tsx`, `src/pages/WeeklyChallengePage.tsx`, `src/store/useWeeklyChallengeStore.ts` (gün anahtarı), `src/lib/analytics.ts`, `src/i18n/locales/{tr,en,ja,fr}.ts`.

**Şema/onay kapısı:** Yeni koleksiyon yok, kural değişikliği yok. `users/{uid}`'a yazılacaksa yalnız mevcut XP alan desenine eklenir (Kapı K1 gerekmez, mevcut sahip-güncelleme kuralı kapsar — emülatörde doğrulanır).

### 8.2 Faz 2 — Seferler + ustalık ağacı + harita

**Kapsam**

1. `src/data/campaigns.ts`: en az 2 sefer tanımı (90'lar, Seinen) + 1 kısa başlangıç seferi. Adımlar `mal_id` listeleri ve fiil türleriyle.
2. `src/lib/mastery.ts`: kademe türetme (watchlist + quiz kanıtı).
3. İlerleme kaydı: `users/{uid}/customData/retention` dokümanı (mevcut `namedLists` senkron deseni: debounce, kullanıcı değişiminde sıfırlama, `AppStore.tsx:652-725`).
4. Sayfa: `/expeditions` (lazy rota + `NAV_GROUPS` girdisi — tek kaynak). Bölümler: Seferler, Ustalık ağacı, Keşif haritası.
5. DNA kimliği genişlemesi (özel profil gösterimi): uygarlık unvan/ikon/renk.

**Kabul kriterleri**

- [ ] Her sefer adımının hedefi canlı veriyle doğrulanır; kaynak yoksa adım boş durum gösterir (uydurma başlık/puan yok).
- [ ] Ustalık kademe hesabı `plan_to_watch`'ı saymaz; aynı eser iki kez sayılmaz; birim testleri §5.2 kurallarını kilitler.
- [ ] İlerleme cihazlar arası taşınır; misafirde yalnız cihazda olduğu dürüstçe etiketlenir (misafir XP deseni).
- [ ] Harita "bilinmiyor" bölgesini kilit gibi göstermez; yüzde iddiası varsa kaynağı etikettedir.
- [ ] Yeni rota `NAV_GROUPS` üzerinden menüde görünür; SEO listesi (`seoRoutes`) Faz 2'de ayrıca kararlaştırılır (varsayılan: ekle, `lastmod` bug'ı P2'de).

**Riskler**

- Sefer içeriği bayatlar (eserler yayından kalkar, tür etiketleri değişir): tanımlar `mal_id` + son kontrol tarihi taşır (donghua rafı deseni, `05 §3.4`); bayat tanım panelde "son kontrol" etiketiyle görünür.
- `customData/retention` dokümanı büyürse tek doküman okuma yükü artar; sınır: yalnız kimlikler + zamanlar, eser listesi tutulmaz (watchlist zaten kaynak).

**Tahmini dokunulan dosyalar**

`src/data/campaigns.ts` (yeni), `src/lib/mastery.ts` (yeni + test), `src/lib/retentionProgress.ts` (yeni), `src/pages/Expeditions.tsx` (yeni), `src/components/{CampaignCard,MasteryTree,ExplorationMap}.tsx` (yeni), `src/context/AppStore.tsx` (retention senkronu), `src/App.tsx`, `src/components/Layout.tsx` (NAV_GROUPS), `src/lib/analytics.ts`, i18n (4 dil).

**Şema/onay kapısı:** Yeni koleksiyon yok; `customData/{id}` mevcut kuralı sahip-okuma/yazmayı kapsar (`firestore.rules:189-191`). Yine de emülatör testi bu dokümanın okunabildiğini kilitler — varsayım değil, kanıt.

### 8.3 Faz 3 — Sezon + sosyal

**Kapsam**

1. `src/data/seasons.ts` + `src/lib/seasonJourney.ts`: sezon tanımı, milestone'lar, `getSeason` bağlantısı (ambiyans motorundan içe alma).
2. Sezon yolculuğu bileşeni: aktif sezon kartı, milestone'lar, arşiv.
3. Sosyal: uygarlık kimliği paylaşılabilir (mevcut paylaşım kartı deseni), sezon rozeti özel profilde.
4. İsteğe bağlı herkese açık gösterim: `usersPublic`'e `civId` ve sınırlı `seasonBadgeIds` (alan adı/liste sınırı kuralda).

**Kabul kriterleri**

- [ ] Sezon geçişi takvim gününde doğru id üretir; geçmiş sezon rozetleri arşivde tarihsel etiketle durur, silinmez.
- [ ] Sezon bitimi kullanıcıya kayıp mesajı üretmez (§7.4 politikası testle değil, kopya denetimiyle kilitlenir — panel metinleri gözden geçirilir).
- [ ] Herkese açık alanlar yalnız Kapı K2 onayıyla yazılır; onay yoksa sosyal özellik özel profille sınırlı kalır (Faz 3a).
- [ ] Ambiyans duraklatılan rotalarına (`/music-quiz` vb.) sezon paneli ses/hareket getirmez; panel `calm` varsayılanına saygılıdır.

**Riskler**

- Sezon içeriği her 3 ayda elden geçmelidir — sahip atanmazsa bayat sezon tanımları kalır. Bakım yükü Faz 3 onayının parçasıdır.
- `usersPublic` alan genişlemesi, G-01 aynasının "yalnız açık alanlar" sözleşmesini büyütür; her yeni alan gizlilik gözden geçirmesi ister.

**Tahmini dokunulan dosyalar**

`src/data/seasons.ts` (yeni), `src/lib/seasonJourney.ts` (yeni + test), `src/components/SeasonJourneyCard.tsx` (yeni), `src/pages/Profile.tsx`, ilgili paylaşım bileşenleri, `src/lib/xpSync.ts` (ayna alanları, yalnız K2 onayıyla), `firestore.rules` + kural testleri (yalnız K2 onayıyla), `src/lib/analytics.ts`, i18n (4 dil).

**Şema/onay kapıları**

| Kapı | İçerik | Onay |
| --- | --- | --- |
| K1 | `users/{uid}`'a XP-benzeri alan ekleme | Mevcut kural kapsar; emülatör kanıtı yeterli |
| K2 | `usersPublic` alan listesi genişletme (`isValidPublicProfile`) | Kural değişikliği + kural testleri + gizlilik gözden geçirmesi |
| K3 | Yeni üst düzey koleksiyon (bu tasarımda **kullanılmaz**) | Tasarım dışı; gerekirse ayrı belge |

### 8.4 Ölçüm ve faz çıkış kapıları

Ölçüm, GA4 rıza kapılıyken çalışır (`analytics.ts`); rıza vermeyen kullanıcı hiçbir kohorta girmez ve bu, raporlarda açıkça yazılır (dürüst boşluk). Her fazın çıkışı sayısal eşiğe değil, **aşağıdaki sıralamalara + kopya denetimine** dayanır:

| Faz | İzlenecek ana olaylar | Çıkış sorusu |
| --- | --- | --- |
| Öncesi (2 hafta taban) | `daily_login` oranı (mevcut), poll katılım (`polls/{id}/votes` sayısı), challenge gün tamamlama | Taban ölçüsüz Faz 1 başlatılmaz |
| Faz 1 | `daily_panel_viewed`, `daily_quest_completed`, `streak_freeze_used`, `welcome_back_shown` | Panel keşfi modal zincirinin altına düşürdü mü? Dondurma pes edişi azalttı mı? |
| Faz 2 | `expedition_started`, `expedition_step_done`, `mastery_tier_unlocked`, `exploration_map_opened` | Sefer adımları keşif → ekleme dönüşümü üretiyor mu? |
| Faz 3 | `season_viewed`, `season_milestone_done`, `season_completed` | Sezon yolculuğu 3 aylık bağlılık üretiyor mu, yoksa yalnız görüntülenme mi? |

Eşik değerleri Faz 1 tabanı ölçülünce, bu belgenin güncellemesi olarak sabitlenir. Uydurma hedef yüzde bu belgede **yazılmaz** (§7.6 ilkesi).
### 8.5 Sistem analizi yol haritasıyla hizalama

| Sistem analizi maddesi | Kalıcılık akışıyla ilişkisi |
| --- | --- |
| P0-4 anket seed sayacı/dedupe | Faz 1 ön koşulu (§3.3) |
| P1-1 AppStore memoize + selector göçü | Faz 1 yeni kod bu desene doğar (§3.5); göçün ön koşulu değildir |
| P1-3 `usersPublic` alan ayrımı tasarımı | Faz 3 K2 girdisi; tasarım onayı aynı süreçten geçer |
| P1-4 oy/puan bütünlüğü (sunucu kararı) | Ön koşul değil (§6.3); karar çıkarsa panel kanıtları güçlenir |
| P1-7 kritik bileşen testleri | Panel ve seçici testleri aynı dalga disiplininde yazılır |
| P2 ölü i18n anahtarları | Yeni kopya eklenirken ölçek ayrı temizlikte tutulur (4 dil paritesi kapısı) |


---

## 9. Karar tablosu (özet)

| # | Karar | Seçenekler | Seçilen | Gerekçe |
| --- | --- | --- | --- | --- |
| D1 | Ödül para birimi | Yeni para / mevcut XP | **Mevcut XP kapısı** | İkinci ekonomi bakım + farm yüzeyi; tavanlar hazır |
| D2 | İlerleme türü | Hepsi XP / türetilmiş kozmetik | **Karışım:** günlük ödül XP, sefer/ustalık/harita türetilmiş kozmetik | Sıralama iddiası taşımayan ilerleme istemci sınırına dayanıklı (§6.3) |
| D3 | Gün tanımı | Her yüzey kendi hesabı / tek kaynak | **`getDailyDateKey()`** | §3.2 uyumsuzluğu paneli bozar |
| D4 | Sefer kilidi | Katı sıra / serbest | **Sıralı ama süresiz**, atlayamaz, geri atılamaz | Bütünlük + FOMO reddi dengesi |
| D5 | Ustalık kademe 3 kapısı | Sayı-only / quiz kanıtı | **Quiz kolu kanıtı** | "Anketle açılan uzmanlık" çevirisi; kanıtsız kademe sahte olur |
| D6 | Uygarlık seçimi | Hazır ırk seç / türet | **Türet** (DNA + ustalık + tempo) | Seçim pişmanlığı yok, kimlik dürüst |
| D7 | Harita dili | Fetih/sis / matris | **Matris, "bilinmiyor" etiketi** | Ceza dili yok (§5.4) |
| D8 | Panel yüzeyi | Yeni rota / mevcut sayfalar | **Mevcut sayfalar** (sonra rota kararı) | Rota↔menü tek kaynak; Faz 1 yüzeyi büyütmez |
| D9 | Kaçırılan sezon | Kalıcı kayıp / arşiv | **Arşiv etiketi, kayıp dili yok** | §7.4 reddi |
| D10 | Seri semantiği | Sıfırla / dondur / duraklat | **Dondurma hakkı + bestStreak kalıcı** | Mevcut davranışla uyumlu en küçük değişim; duraklat (pause) semantiği Faz 3'te veri görürse yeniden tartışılır |
| D11 | İlerleme kaydı | Yeni koleksiyon / `customData` | **`users/{uid}/customData/retention`** | Kural değişikliği yok; `namedLists` deseni kanıtlı |
| D12 | Herkese açık kimlik | Hemen / K2 kapılı | **K2 kapılı, yoksa özel profil** | G-01 aynası sözleşmesi (§8.3) |

### 9.1 Açık sorular (uygulama öncesi kullanıcı kararı)

1. Panel modal zincirini tamamen mi kaldırır, tek satır hatırlatma mı kalır? (§8.1)
2. `poll_vote` ve `daily_panel` XP tutarları (öneri: +10 / +15) onayla sabitlensin mi?
3. Sefer başlangıç seti: 90'lar + Seinen yeterli mi, era kolu (2000'ler) de ilk dalgada mı?
4. Dondurma birikim tavanı 2 mi, 1 mi? (§5.7.1 önerisi: 2)
5. Faz 3'te `usersPublic` alanları (K2) isteniyor mu, yoksa kimlik özel profille mi sınırlı?

---

## 10. Risk özeti ve sonraki adım

| Risk | Faz | Azaltma |
| --- | --- | --- |
| Gün tanımı göçü eski kayıtları bozar | 1 | Yalnız yeni cevaplar yeni anahtar; birim testleri |
| XP anlık görüntü göçü (v3→v4) | 1 | `sanitizeSnapshot` migrasyonu + eski kayıt testi |
| Panel keşfi düşürür (modal kaldırma) | 1 | Taban ölçümü + çıkış kapısı (§8.4) |
| Sefer içeriği bayatlar | 2–3 | `mal_id` + son-kontrol tarihi etiketi |
| `usersPublic` genişlemesi gizlilik borcu | 3 | K2 kapısı; onay yoksa özel profil |
| Kopya cezalandırıcı dile kayar | 1–3 | §5.7.3 sözleşmesi, her fazda kopya denetimi kabul kriteri |

**Sonraki adım önerisi:** Bu belgenin §9.1 sorularına karar verilmesi, ardından Faz 1'in `dailyQuests` saf seçicisi ve dondurma mantığının testleriyle birlikte uygulanması. Bu belge tek başına kod değişikliği yetkisi değildir; weather-theme disiplininde olduğu gibi, uygulama onayı ve faz sırası ayrıca verilecektir.


---

## Ek A — Olay şeması detayı (GA4 allowlist içi)

Tüm olaylar rıza kapılıdır; parametreler yalnız izinli kümeden seçilir (`src/lib/analytics.ts:27-36`). Serbest metin, başlık, UID ve e-posta hiçbir olayda yoktur.

| Olay | Tetik | Parametreler | Not |
| --- | --- | --- | --- |
| `daily_panel_viewed` | Panel görünür olduğunda (oturumda 1 kez) | `surface`, `lang` | Modal açılışı sayılmaz; sakin görüntü |
| `daily_quest_completed` | Görev fiili tamamlandığında | `result`=görev anahtarı, `count` | Anahtar ≤40 karakter kuralına uyar |
| `daily_panel_all_done` | Günlük 3 zorunlu görev bitince | `count`=3 | "Hepsini yap" baskısı üretmez; yalnız ölçüm |
| `streak_freeze_used` | Dondurma tüketildiğinde | `result`=`gap2`, `count`=kalan hak | §5.7.1 ürün sağlığı ölçümü |
| `welcome_back_shown` | ≥7 gün dönüş özeti gösterildiğinde | `count`=boşluk günü (≤ sözleşme) | Gösterim tek seferlik |
| `expedition_started` | Sefer kabul edildiğinde | `result`=sefer anahtarı | Tanım kimliği, eser adı değil |
| `expedition_step_done` | Zincir adımı kanıtlandığında | `result`=sefer anahtarı, `mode`=fiil türü | mal_id gönderilmez |
| `expedition_completed` | Zincir bitince | `result`=sefer anahtarı | Tek seferlik |
| `mastery_tier_unlocked` | Kademe türetmesi değişince | `result`=tür anahtarı, `mode`=kademe | Yalnız artış yönü sayılır |
| `exploration_map_opened` | Harita bölümü açıldığında | `surface` | Bölge detayı ayrı olay |
| `season_milestone_done` | Milestone kanıtlandığında | `result`=sezon anahtarı | Arşiv geçişi olay üretmez |

## Ek B — Test haritası önerisi

| Dosya (öneri) | Kapsam |
| --- | --- |
| `src/lib/dailyQuests.test.ts` | Görev durumu türetme; TR gün sınırı; misafir kapsamı; yinelenen poll görev olamaz |
| `src/lib/xp.test.ts` (genişler) | Dondurma: hak var/yok, ay yenilemesi, birikim tavanı 2; v3→v4 göçü; birleştirme tek sayımı |
| `src/lib/mastery.test.ts` | `plan_to_watch` sayılmaz; aynı eser tek sayım; kademe 3 quiz kapısı |
| `src/lib/seasonJourney.test.ts` | Sezon id üretimi (takvim çeyreği); arşiv geçişinde kayıt kaybı yok |
| Kural emülatör testi | `users/{uid}/customData/retention` yalnız sahibine açık; Faz 3'te K2 alanları |
| i18n paritesi (mevcut kapı) | Yeni anahtarlar 4 dilde eksiksiz |
| `src/components/DailyQuestPanel.test.tsx` (varsa desen) | Panel durumları: yükleniyor / hazır / hata (uydurma içerik yok) |

*Bu tasarım salt-okunur üretilmiştir: kod değişmedi, commit atılmadı, Firestore kurallarına dokunulmadı. 01 ürün belgesi hazır olduğunda §2 envanteri onunla da mutabık kılınmalıdır.*
