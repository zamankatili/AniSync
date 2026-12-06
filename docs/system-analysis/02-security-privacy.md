# Boyut 2 — Güvenlik + Gizlilik Denetimi (AniSync/KÖŞE)

- **Kapsam:** `firestore.rules` (539 satır, tamamı), auth akışları (`src/context/AppStore.tsx`, `src/lib/authMethods.ts`, `src/lib/authErrors.ts`, `src/lib/adminConfig.ts`), XSS/iframe yüzeyleri, `vercel.json` başlıkları, GA4/`siteVisits`/Sentry gizlilik akışları, `package.json` + `npm audit`.
- **Yöntem:** Salt-okunur statik denetim. Kural/istemci payload uyumu, koleksiyon koleksiyon örneklenerek incelendi; `tests/rules/firestore.rules.test.ts` (605 satır) emülatör testleri kanıt olarak okundu (bu denetimde çalıştırılmadı). Bağımlılıklar için `npm.cmd audit --omit=dev` çalıştırıldı.
- **Seviye ölçeği:** Kritik > Yüksek > Orta > Düşük > Bilgi. "Kanıt" her bulguda `dosya:satır` olarak verilmiştir.
- **Genel hüküm:** Yetki yükseltme (rol/ban alanları) ve kimlik taklidi desenleri alışılmadık ölçüde sıkı; asıl riskler **istemciye güvenilen sayaç/özet alanlarında** (anket, puan, karma, XP, mum, oda özeti), **`users` koleksiyonunun toplu okunabilirliğinde** ve **anonim `siteVisits` yazımında** yoğunlaşıyor. Kritik bulgu yok; Yüksek bulgular çoğunlukla "bütünlük" (gösterilen sayıların sahtelenmesi) sınıfında, gizlilik bulguları tasarım kararı gerektiriyor.

**En önemli üç düzeltme (sırasıyla):** (1) `users` koleksiyonunda halka açık izdüşümü özel alanlardan ayırmak — `handle` (e-posta öneki), `lastSeen` ve ban bilgisi şu an anonime bile açık; (2) anket/puan sayaçlarına beğeni desenindeki delta kilidini uygulamak — tek imzalı hesap gösterilen sonuçları keyfi şişirebiliyor; (3) oda karma eşiğini istemci beyanı olmaktan çıkarıp kuralda `users` dokümanından okumak. Bunların üçü de kod tabanında zaten var olan desenlerin (delta kilidi, `get()` ile doküman okuma, çıkışta temizlik) yeniden uygulanmasıdır; yeni mimari gerektirmezler.

## Bulgu özeti

| ID | Seviye | Başlık |
|---|---|---|
| G-01 | Yüksek | `users` dokümanları herkese açık: toplu PII taraması (handle = e-posta öneki, lastSeen, ban durumu, XP) |
| G-02 | Yüksek | `polls/{id}.votes` haritası keyfi değerlerle yazılabilir (delta kontrolü yok) |
| G-03 | Yüksek | `animeRatings/{animeId}` özeti (`averageRating/totalRatings/sumRatings`) tutarsız/sahte yazılabilir |
| G-04 | Yüksek | Oda karma eşiği istemciye güveniliyor: `karmaAtCreation >= 500` herkes tarafından geçilebilir |
| G-05 | Orta | `chatRoomSummaries` "-1 kolu" kimliksiz: herkes sayacı düşürüp son mesaj önizlemesini sahteleyebilir |
| G-06 | Orta | `sharedLives` mum sayacı: aynı kullanıcı sınırsız +1 yapabilir (kişi başına kayıt yok) |
| G-07 | Orta | XP liderliği istemci yazımına açık (`users.xpTotal` sınırsız) |
| G-08 | Orta (koşullu Yüksek) | Watch Party liste-sorgu kaçağı: legacy `isPrivate:true` dokümanlar listede sızıyor (create kapatıldı) |
| G-09 | Orta | `siteVisits`: anonim sınırsız yazım → maliyet/flood + sahte coğrafya; okuma herkese açık |
| G-10 | Orta | Doğrulamasız yazım yüzeyleri: `suggestedPolls` (hiç), `dataRequests.contact` (sınırsız), `reports` (oran sınırı yok) |
| G-11 | Orta | İzleme geçmişi herkese açık: `users/{uid}/watchlist` + oy/RSVP dökümleri `read: if true` |
| G-12 | Orta | Paylaşılan cihazda `namedLists` çıkış/hesap geçişinde temizlenmiyor → hesaplar arası sızıntı |
| G-13 | Orta | GA4 rızası geri çekilemiyor; `denied` sonrası yüklü script etkisizleştirilemiyor |
| G-14 | Düşük-Orta | CSP başlığı yok (derinlemesine savunma eksik; hızlandırıcılar hazır) |
| G-15 | Orta | Ban kapsamı tutarsızlığı: bazı sahip-güncelleme yollarında `canWrite()` yok |
| G-16 | Düşük | `email_verified` istemci tanımı kuralla ayrışıyor (`undefined` = doğrulanmış sayılıyor) |
| G-17 | Düşük | E-posta/şifre kaydında doğrulama kapısı yok: doğrulanmamış hesap tam yazma yetkisine sahip |
| G-18 | Düşük | YouTube embed kimliği kurallarda doğrulanmıyor; embed URL'lerinde `encodeURIComponent` yok |
| G-19 | Düşük | `postMessage` hedefi `'*'` (Watch Party) |
| G-20 | Düşük | `data:image/`avatar dalı sınırsız uzunluk kabul ediyor (`\|\|` deseni) |
| G-21 | Düşük | Watch Party mesajında `isHost` istemci beyanı (host rozeti sahteciliği) |
| G-22 | Düşük | Tek `dangerouslySetInnerHTML`: i18n metni ama yine de HTML yüzeyi |
| G-23 | Düşük | Sentry `scrubEvent` hata mesajı/`extra` alanlarını temizlemiyor |
| G-24 | Bilgi | Ham hata mesajları kısmen UI/consol'a sızıyor |
| G-25 | Düşük | Bootstrap admin e-postası repoda açık (4 yerde) |
| G-26 | Orta | Bağımlılıklar: prod audit 13 açık (2 kritik, 7 yüksek, 4 orta) |
| G-27 | Bilgi | Native Apple akışı yapılandırmayla uyumsuz (plugin yalnız Google) |
| G-28 | Düşük | `config` koleksiyonu herkese açık okunuyor (şu an gizli bilgi yok) |
| G-29 | Düşük | `adminActions.details` tip/boyut sınırsız (admin-only olduğu için etki düşük) |

---

## 1. Firestore kuralları — koleksiyon koleksiyon

### 1.0 Güçlü desenler (önce bunlar)

Bunlar gerçekten iyi; yeni kurallar yazılırken desen olarak korunmalı:

- **Rol/ban alanları kullanıcıya kapalı.** `firestore.rules:118-122`: create'te `role/banUntil/banReason` yasak; sahip güncellemesinde `affectedKeys()` bu alanlara dokunamaz. Moderatör yalnız ban alanlarını (`:124-125`), admin-only her şeyi değiştirebilir (`:127`). Emülatörde test edilmiş (`tests/rules/firestore.rules.test.ts:72-96`).
- **`canWrite()` + `isBanned()` deseni.** `firestore.rules:35-43`: `users/{uid}.banUntil` (epoch ms) gelecekteyse topluluk yazıları kapalı; kişisel yazılar (liste, veri talebi) bilinçli olarak açık (`:33-34` yorumu). Test: `firestore.rules.test.ts:98-111`.
- **Bootstrap admin `email_verified` ister.** `firestore.rules:6-11`: yalnız doğrulanmış e-posta + sabit liste. (İstemci tarafındaki gevşeklik için bkz. G-16.)
- **Beğeni desenleri tam ±1 kilitli.** `forumPosts` (`:180-189`), `socialFeed` (`:320-329`), `customLists` (`:292-304`), `animeReviews` (`:267-276`): `likedBy/votedBy` içinde uid yokluğu + `concat` eşitliği + boyut farkı tam −1 zorlanıyor. Yani aynı desen anket/puan özetlerine de uygulanabilir durumda (bkz. G-02/G-03 — orada uygulanmamış).
- **Chat alan doğrulaması sıkı.** `isValidGlobalChat` (`:60-74`): uid eşleşmesi, metin ≤500, `createdAt == request.time`, `hasOnly` alan listesi, `replyTo` iç şeması. Testleri var (`firestore.rules.test.ts:119-153`).
- **Rapor şeması.** `isValidReport` (`:46-57`): hedef yol koleksiyon önek allowlist'inden, sebep enum'ından, `reportedBy == uid`. Keyfi yol şişirme ve spoof engellenmiş.
- **Varsayılan ret.** `:535-537` — bilinmeyen her yol kapalı. Test: `firestore.rules.test.ts:597-604`.
- **Kural testleri emülatörle koşuyor** (`npm run test:rules`, `package.json:19`) ve Watch Party kaçağı gibi bilinen kaçakları *pinliyor* (bkz. G-08) — dürüst bir regresyon disiplini.

### 1.1 `users/{uid}` — G-01 (Yüksek): `read: if true` toplu PII sızıntısı

**Kanıt:** `firestore.rules:116` (`allow read: if true;`). İstemci sorguları da bunu kullanıyor: liderlik tablosu (`src/lib/xpSync.ts:64-68`), çevrimiçi üyeler (`src/hooks/usePresence.ts:87-92`), zevk eşleşmeleri (`src/hooks/useTasteMatches.ts:54-58`), admin kullanıcı listesi (`src/pages/admin/AdminPage.tsx:143-149`).

Dokümanda fiilen neler var (istemci yazımlarından):

| Alan | Kaynak | Mahiyeti |
|---|---|---|
| `name` | `src/context/AppStore.tsx:317` | Görünen ad (bilinçli açık) |
| `handle` | `AppStore.tsx:318, 280` | **E-posta öneki** (`user.email.split('@')[0]`) — kişinin gerçek e-posta kullanıcı adı çoğu kez gerçek adını içerir |
| `photoURL` | `AppStore.tsx:319` | Google profil fotoğrafı URL'si (hesap korelasyonu) |
| `bio`, `favoriteGenres` | `AppStore.tsx:338-349` | Profil içeriği |
| `role`, `banUntil`, `banReason` | admin yazar (`AdminPage.tsx:280`) | **Ban durumu ve gerekçesi herkesçe görülebilir** — moderasyon bilgisi sızıntısı |
| `lastSeen` | `src/hooks/usePresence.ts:47` | **Son görülme zamanı** (5 dk hassasiyetinde canlı) |
| `xpTotal/xpStreak/xpBestStreak/xpUpdatedAt` | `src/lib/xpSync.ts:41-46` | Aktivite profili |
| Devralınan her alan | sahip kuralı yalnız rol/ban'ı yasaklar (`:121-122`) | Kullanıcı keyfi alan ekleyebilir; ileride eklenen hassas alan yanlışlıkla dünyaya açılır |

**Senaryo:** Kimliği doğrulanmamış (anonim) bir istemci `users` koleksiyonunu tarayarak (a) tüm kullanıcı adlarını + e-posta öneklerini, (b) kimlerin banlı olduğunu ve gerekçesini, (c) `lastSeen` ile kimlerin şu an çevrimiçi olduğunu, (d) XP sıralamasını toplar. `handle` özellikle sorunlu: e-posta öneki, e-postanın tamamını vermese de sosyal mühendislik ve hesap korelasyonu (aynı kişinin başka servislerdeki kullanıcı adı) için güçlü bir anahtar.

**Öneri:** (1) `users/{uid}` okumasını "kendi dokümanı + listede gösterilen dar izdüşüm" modeline bölün: okuma kuralında alan filtresi olmaz, bu yüzden halka açık özetleri ayrı `userPublic/{uid}` (veya `profiles`) dokümanına taşıyın; özel alanlar (`lastSeen`, `ban*`, `xp*`) orada *olmasın*. (2) En azından `handle`'ı e-posta önekinden ayırın (kullanıcı seçimi/profil adı türevi). (3) `banReason`'ı kullanıcıya gösterilecek kısa metinle sınırlı tutulduğunu varsaymayın; admin notu alanına dönüştürülürse bu kural sızdırır.

### 1.2 `users/{uid}` yazma — G-07 (Orta): XP ve keyfi alanlar

**Kanıt:** `firestore.rules:121-122` sahip güncellemesi rol/ban dışında *her alana* izin verir. İstemci zaten bunu kullanıyor: `src/lib/xpSync.ts:41-46` `xpTotal`'i doğrudan yazar; kod bunu açıkça itiraf ediyor (`xpSync.ts:4-8`: "liderlik tablosu takılgan değildir").

**Senaryo:** Kullanıcı konsoldan `xpTotal: 999999` yazarak liderlik tablosunun (`xpSync.ts:62-93`) tepesine çıkar; `handle/name` taklidi, sahte `joinedAt` vb. de mümkün.

**Öneri:** Etki düşük (yalnız oyun içi sıralama) ama desen genelleşebilir: seviye/karma gibi kapı işlevi gören değerlerde (bkz. G-04) aynı açıklık kritik. Kuralda `xpTotal` için artış sınırı (`request.resource.data.xpTotal <= resource.data.xpTotal + 300` gibi günlük tavan yalnızca istemcide — `src/lib/xp.ts:26` `DAILY_XP_CAP=300`) konulabilir; gerçek güvence Admin SDK'lı yazı yolu ister (kod yorumu da aynı sonuca varıyor).

### 1.3 `polls` + oylar — G-02 (Yüksek): sayaç keyfi yazılabilir

**Kanıt:** `firestore.rules:149-154` — imzalı kullanıcı `votes` haritasını, anahtar kümesi korunurken *herhangi bir değerle* güncelleyebilir. Değerin int olduğu, +1 arttığı veya -1 azaldığı kontrol edilmez.

Ayrıca `polls/{id}/votes/{uid}` kuralı (`:156-161`) yalnız `optionId is string` ister; `optionId`'nin ankette var olan bir seçenek olduğu denetlenmez ve **aynı kullanıcı oy dokümanını dilediği kadar güncelleyebilir** (sayaçla senkron zorunluluğu yok).

**Senaryo (sömürü):** İstemci transaction'ı (`src/components/DailyPollModal.tsx:131-136`) dürüst yolda `increment(1)` kullanıyor ama saldırgan bunu bypass eder: tek imzalı hesapla `updateDoc(polls/p1, {votes:{a:999999, b:0}})` — kural 149-154'ü geçer, sayfa sonucu (`DailyPollModal.tsx:200`) şişmiş sayıyı gösterir. Tek-oy güvencesi yalnızca dürüst istemcide var; kural tarafında "önce oy kaydı yoksa sayaç +1" atomikliği yok.

**Öneri:** Beğeni desenindeki gibi delta kilidi: her seçenek için `yeni == eski+1` veya `yeni == eski-1` (oy değiştirme), anahtar kümesi aynı; ve bunu ancak `votes/{uid}` kaydıyla tutarlı kılmak için sayacı istemcide değil kuralda da koruyun. Daha sağlam çözüm: sayaç güncellemesini istemci transaction'ından alıp Cloud Function'a taşımak.

### 1.4 `animeRatings` — G-03 (Yüksek): özet dokümanı serbestçe yazılabilir

**Kanıt:** `firestore.rules:215-222` — `canWrite()` olan herkes `averageRating` (0-5), `totalRatings` (>=0 int, üst sınır yok) ve kullanılıyorsa `sumRatings` (herhangi sayı) yazabilir. Alanlar arası tutarlılık (`average == sum/total`) denetlenmez; özetin, `ratings/{uid}` kayıtlarıyla bağı da denetlenmez (`:225-232` tekil oylar 1-5 aralığında ama özet onlardan bağımsız).

**Senaryo:** Herhangi bir kullanıcı `animeRatings/{id}`'ye `{averageRating: 5, totalRatings: 1000000, sumRatings: 5000000}` yazar — sayfa puanı saniyeler içinde zehirlenir ve geri alınması admin müdahalesi gerektirir.

**Öneri:** Yalnızca tekil oy kaydının varlığıyla orantılı artışa izin verin (üst sınır: `totalRatings` en fazla mevcut +1), veya özeti istemci yerine fonksiyonla hesaplayın. Test tarafında `firestore.rules.test.ts:257-269` yalnız aralık denetimini pinliyor; delta testi eklenmeli.

### 1.5 `globalChat` / `chatRooms` / `roomRequests` / `chatRoomSummaries`

- **`globalChat` (`:334-339`)** güçlü: create `isValidGlobalChat` ile şemalı; update admin-only; delete sahip/admin. Zayıf halka: avatar dalı — G-20.
- **`chatRooms` — G-04 (Yüksek).** `isValidRoom` (`:378-395`) doğrudan oda (source=`direct`) için `karmaAtCreation >= 500` ister ama karma **istemciden gelen sayıdır** (`src/lib/rooms.ts:150-162`: `createRoomDirect(..., karmaAtCreation)` parametresi istemcide hesaplanır). Kural yorumu bunu itiraf ediyor (`firestore.rules:386-388`). **Senaryo:** Yeni açılmış hesap konsoldan `karmaAtCreation: 999999, source:'direct'` ile oda açar; Kalfa eşiği (500 XP) anlamsızlaşır, oda spam'i ve moderasyon yükü artar. Aynı desen `roomRequests`'te de var: `requestedBy.karma` int denetimi dışında serbest (`:401-403`) ve istemci beyanı `aiVerdict`/`aiReason` da kuralla enum'a bağlanmamış (`:418-419` yalnız `aiReason` uzunluğu); onay öncesi kuyruk paneli bu sahte karma/AI gerekçesini gösteriyor (`src/components/RoomQueuePanel.tsx:171`).
  **Öneri:** Karma değerini kuralda `users/{uid}` üzerinden okuyun (kural `get()` ile kendi dokümanını okuyabilir) ve `karmaAtCreation` beyanını yok sayın; AI verdict'ini istemci yerine uç noktadan (`src/lib/rooms.ts:130-142` zaten server'a gidiyor) imzalı/sunucu kaynaklı yazdırın.
- **`chatRoomSummaries` — G-05 (Orta).** Güncelleme kuralı (`:364-370`) iki kola izin veriyor: (a) kendi adına `messageCount+1`, (b) **kimseye ait olmayan** `messageCount-1` kolu. İkinci kolda `lastUid/lastText/lastName/lastAvatar` serbest: (b) kolunu kullanan saldırgan, özetin son mesaj önizlemesini (`src/lib/chatText.ts` oda listesinde gösterilen) sahte metin ve sahte gönderenle değiştirebilir *ve* sayacı her güncellemede 1 düşürmeye devam edebilir. Kod yorumu (`:341-345`) bu kolun silme-sonrası yeniden hesap için olduğunu söylüyor ama kural silme olayına bağlamıyor.
  **Öneri:** -1 kolunda `lastUid`'nin *önceki* özetin göndereninden farklı ve mesaj dokümanıyla tutarlı olmasını isteyin, ya da yeniden hesabı fonksiyona taşıyın. Mevcut test (`firestore.rules.test.ts:316-329`) -1 davranışını pinliyor; sahtecilik senaryosu teste eklenmeli.
- **`roomRequests` oy kolu (`:421-426`)** güçlü: `voters` concat + tek oy + durum korunumu. Create'teki zayıflıklar yukarıda.

### 1.6 `reports` / `dataRequests` / `suggestedPolls` — G-10 (Orta)

- **`reports` (`:95-99`):** şema sıkı (bkz. 1.0) ama oran sınırı yok: aynı kullanıcı aynı hedefi sınırsız raporlayıp admin kuyruğunu şişirebilir. `targetPath` regex'i (`:52`) `users/...` önekini de kabul ediyor; hedef varlığı sorgulanmadığı için hayali yollar da raporlanabilir (yalnız admin kuyruğuna gürültü).
- **`dataRequests` (`:101-110`):** `userId/type/status/createdAt` kilitli ama **`contact` ve `userName` tip/boyut denetimsiz** — 1 MiB'a kadar metin ve *başka birinin e-postası* contact olarak yazılabilir; admin paneli bunu gerçek talep sanabilir (`src/pages/Profile.tsx:88-95` dürüst istemci kendi e-postasını yazıyor ama kural bunu zorlamıyor). KVKK talebi bağlamında admin'in yanlış kişiyi silme/ihraç etme riski (manipülasyon büyürse) not edilmeli.
  **Öneri:** `contact == request.auth.token.email` zorlayın (veya doğrulanmış e-postayı boş bırakın), boyut ≤ 254; aynı `userId+type` için bekleyen tekil talep kuralı/fonksiyonu ekleyin.
- **`suggestedPolls` (`:163`):** `allow create: if canWrite()` — **hiçbir şema denetimi yok.** İstemci `{question,userId,authorName,createdAt,status}` yazıyor (`src/components/DailyPollModal.tsx:177-183`) ama kural keyfi alan/boyutu kabul eder; imzalı herkes sınırsız doküman şişirebilir (okuma admin-only olduğu için görünür zarar yok, maliyet var).
  **Öneri:** Diğer create kurallarındaki `hasOnly` + uzunluk desenini buraya da uygulayın.

### 1.7 `config` / `adminActions` — G-28 (Bilgi), G-29 (Düşük)

- **`config/{doc}` (`:77-80`):** `read: if true`, `write: isAdminOnly()`. Şu anki içerik (`src/lib/adminConfig.ts:28-34`: maintenanceMode, featureFlags, announcement, limits) gizli değil; ama kural "config'e gizli bilgi konulursa dünyaya açılır" tuzağını barındırıyor. Bilgilendirme yeterli; istenirse okumayı `isSignedIn()` ile daraltmak küçük kazanç.
- **`adminActions` (`:81-94`):** create kendi adına + alan listesi + `actorEmail == token.email` güzel; ancak `details` alanı tip/boyut denetimsiz (`:85-92` içinde `details` için koşul yok) ve güncelleme/silme `isAdminOnly()` olsa da *create* moderatöre de açık (isAdmin ⊃ moderator, `:25`). Denetim izinin bozulması için moderatör hesabının ele geçirilmesi gerekir — etki düşük. `AdminPage.tsx:76-98` denetim kaydı başarısız olursa işlemi geri almıyor (uyarı toast'ı); iz bütünlüğü açısından "önce log, sonra işlem" sırası tartışılabilir ama mevcut davranış belgelenmiş.

### 1.8 `siteVisits` — G-09 (Orta)

**Kanıt:** `firestore.rules:518-532`: herkes okuyabilir; anonim create, `at == request.time`, ülke `^[A-Z]{2}$` (`XX` hariç), bölge `^[A-Z0-9-]+$` ≤24 ve ülke ile birlikte._update/delete` kapalı. İstemci: cihaz başına günde bir kayıt (`src/hooks/useSiteVisits.ts:67-79`), coğrafya `/api/geo`'dan (`api/geo.js:28-37`: yalnız Vercel kenar başlıklarından ülke/bölge, IP yanıta girmiyor; `Cache-Control: private, no-store`).

**Zayıflıklar:**
1. **Flood/maliyet:** Kural anonim yazıma izin veriyor; "günde bir" sınırı yalnız istemci `localStorage` anahtarında (`useSiteVisits.ts:46,140-141`). Saldırgan script'i saniyede binlerce `addDoc` yapar → Firestore yazma maliyeti + istatistik zehirleme. Backend kota (App Check) yok.
2. **Sahte coğrafya:** Ülke/bölge biçimi doğrulanıyor ama *doğruluğu* doğrulanmıyor; doğrudan Firestore yazan istemci `country:'US'` diyebilir. Dağılım sayfası (`useSiteVisits.ts:200-227`) bunu olduğu gibi gösterir.
3. **Gizlilik:** Kayıtlar herkese açık listelenebilir (`read:true`); zaman damgası + bölge (örn. `34` = İstanbul) kombinasyonu, az nüfuslu bölgelerde bireyi tanımlamaya yaklaşır. Okuma `limit(2000)` ile istemcide sınırlı ama kuralda sınır yok.

**Öneri:** Okumayı imzalı/admin ile sınırlandırın (sayımlar `getCountFromServer` ile çalışıyor — `useSiteVisits.ts:102`); anonim create'i kaldırıp yazımı `/api/geo` benzeri sunucu ucuna taşıyın (sunucu kenar başlığını kendi yazar, istemci beyanını kabul etmez). Kısa vadede en azından okuma daraltması.

### 1.9 Watch Party ve liste-sorgu kaçakları — G-08 (ciddi desen incelemesi)

Watch Party'de bulunan desen şuydu: kural `resource.data.isPrivate != true` koşuluna bağlı **belge bazlı** okuma içeriyordu; Firestore liste sorgularında kural, sorgu koşulları kanıtlanamadığında dokümanı *eleme* yerine döndürme eğilimindedir → özel oda liste sorgusuyla (`where('roomCode','==',...)` veya düz koleksiyon taraması) sızıyordu. Emülatör testi bunu pinliyor: `tests/rules/firestore.rules.test.ts:561-575` ("GÜNCEL KURAL KAÇIĞI pinlenir").

**Mevcut durum:** Kural create'te `isPrivate == false` zorluyor (`firestore.rules:444`) ve yorumda gerekçe yazıyor (`:434-437`). Yani kaçak, *yeni* dokümanlar için kapalı; ancak (a) veritabanında eskiden kalma `isPrivate:true` doküman varsa liste sorgusuyla sızmaya devam eder, (b) admin/host güncellemesiyle `isPrivate` sonradan `true` yapılabilir (`:451-452` host herkesin alanını güncelleyebilir; isPrivate'a özel kısıt yok), (c) alt koleksiyonlar `messages`/`reactions` okuması ebeveyni `get()` ile okuyor (`:462-477`); tekil okumada reddediliyor (test `:541-559`) ama **liste sorgularında `get()` tabanlı kuralın davranışı ayrıca pinlenmemiş** — aynı desenin alt koleksiyonda sürüp sürmediği belirsiz.

**Aynı desen başka koleksiyonlarda var mı?** Tarama sonucu: belge alanına bağlı koşullu okuma (`resource.data.get(...)`) yalnız `watchPartyRooms` ve alt koleksiyonlarında var. Diğer tüm `read: if true` kuralları koşulsuz olduğundan liste kaçağı kavramı orada "tasarım gereği herkese açık" anlamına gelir (bkz. G-01, G-11). Yani Watch Party deseni başka koleksiyona *yayılmış değil*; ancak desenin dersi şudur: **koşullu okuma + liste sorgusu = sızıntı** — ileride `isPrivate` benzeri bir alan eklenirse (ör. özel liste, gizli profil) aynı tuzak kurulur. Korunma: ya üyelik modelini kuralın sorguda kanıtlayabildiği forma sokmak (doküman kimliği = uid deseni, `reminders/customData`'da olduğu gibi `:134-140`), ya da özel dokümanı ayrı koleksiyonda tutmak.

**Öneri:** (1) Veritabanında `isPrivate:true` doküman kalmışsa temizleyin; host güncellemesinde `isPrivate`'i `affectedKeys` dışında bırakın. (2) Alt koleksiyon liste sorgularını emülatörde ayrıca test edin. (3) Pinleyen testi (`:561-575`) düzeltme geldiğinde güncelleyin — testin varlığı iyi bir işaret.

Diğer Watch Party notları:
- Create şeması (`:441-448`) yalnız 19 alan + uzunluk denetimi var; **`youtubeId` ve `videoUrl` biçimi denetlenmiyor** (bkz. G-18). `participantCount` serbest (test `:429-437` bunu belgelenmiş gevşetme olarak pinliyor).
- Mesajda `isHost` istemci beyanı — G-21.
- Reaksiyonlarda `emoji/label/color` boyutsuz — düşük (yalnız görüntü alanı).
- Non-host senkron kolu (`:453-458`) sıkı: yalnız `isPlaying/currentTime/updatedAt`, `currentTime` int 0-86400. Kilitliyken kapalı. Güçlü.

### 1.10 Diğer koleksiyonlar — hızlı tarama

- **`users/{uid}/watchlist` (`:130-133`):** `read: if true` → izleme geçmişi herkese açık (G-11). Yazma sahip-only ama şemasız (kendi kotası; düşük).
- **`users/{uid}/reminders`, `customData` (`:134-140`):** sahip-only okuma/yazma — doğru desen. `customData/namedLists` buradan yazılıyor (`AppStore.tsx:624`).
- **`forumPosts` (`:166-196`):** şema güçlü; yazar güncellemesi `canWrite()` ister ama yazar *kendi* `likes`'ını keyfi yükseltebilir (sahip kolunda delta yok, `:179`). Kendi gönderisinde şişirme — düşük.
- **`animeComments` (`:241-252`):** create sıkı; update/delete sahip kolu `isSignedIn()` — **`canWrite()` yok** (G-15: banlı kullanıcı kendi yorumunu düzenleyebilir/silebilir; kabul edilebilir politika ama tutarsız).
- **`customLists` (`:281-305`):** create sıkı; sahip update/delete kolu `:290` `isSignedIn()` — banlı sahip liste içeriğini değiştirmeye devam eder (G-15). Oy kolu güçlü.
- **`socialFeed` (`:308-331`) / `recentActivities` (`:199-208`):** create şemalı; `recentActivities`'te alanların çoğu tip denetimsiz (örn. `animeImage`, skorlar) — saklama boyutu dışında etki düşük. Kullanıcı adı her kayıtta istemciden (`userName <= 80` denetleniyor ama gerçek adla bağı yok) — başkasının adıyla *kendi uid'iyle* yazmak mümkün (taklit riski düşük-orta; uid alanı doğru olduğu için UI'da doğrulanabilir).
- **`chatEventRsvps/{uid}` (`:236-239`):** doc kimliği = uid, yazma sahip-only; **okuma herkese açık** — kimlerin etkinliğe RSVP yaptığı sızar (G-11 ailesi). Alan şeması yok; kendi dokümanı olduğu için etki düşük.
- **`animeReviews/{animeId}/userReviews/{uid}` (`:255-278`):** create/update sıkı, beğeni kolu ±1 kilitli. Güçlü.
- **`sharedLives` (`:489-506`) — G-06:** create şemalı, mum artışı yalnız `candles+1` (`:501-504`) ama **aynı kullanıcı tekrar tekrar artırabilir** — mum kaydı/kişi bazlı defter yok. Sembolik ekonomi; etkisi görünüm düzeyinde.
- **`polls/{id}/votes/{uid}` okuma (`:157`) `if true`:** kimin hangi seçeneğe oy verdiği açık (G-11).
- **`animeNews` (`:509-512`):** yazma admin-only, okuma açık — doğru.
- **Ban kapsamı genel notu (G-15):** `canWrite()` kullanılmayan sahip-yazma yolları: `customLists:290`, `animeComments:251` (update/delete), `forumPosts:195` (delete), `globalChat:338` (delete). Silme yollarının banlı kullanıcıya açık olması makul bir politika; düzenleme yolları (`customLists`, `animeComments` update) politika kararıyla netleştirilmeli.

---

## 2. Auth akışları

### 2.1 Akışlar (`src/context/AppStore.tsx`)

- **Google/Apple (web):** popup → başarısızsa redirect (`:447-478`). Redirectable kodlar (`popup-blocked`, `operation-not-supported...`, `web-storage-unsupported`, `internal-error`) sınırlandırılmış; kullanıcı popup'ı kapatırsa redirect başlatılmıyor (doğru). Redirect sonucu `getRedirectResult` ile tek seferde tamamlanıyor (`:485-505`).
- **Native (Capacitor):** `Capacitor.isNativePlatform()` ise plugin'den token alınıp JS SDK'ya `signInWithCredential` (`:407-439`). `capacitor.config.ts:33-36` `skipNativeAuth: true` + `providers: ['google.com']` — asıl oturumu Firebase sunucusu token'ı doğrulayarak açıyor; bu, önerilen desen. **Uyumsuzluk (G-27, Bilgi):** Kod Apple native'i de destekliyor (`:414, 429-432`) ama plugin yapılandırması ve iOS SPM özellikleri yalnız Google içeriyor (`capacitor.config.ts:35, 43`). Apple butonu native'de çalışmayabilir; güvenlik etkisi yok, işlevsel borç. Ayrıca web'de Apple varsayılan kapalı (`src/lib/authMethods.ts:25`, `VITE_AUTH_APPLE_ENABLED=false` isteniyor) — doğru temkin.
- **E-posta/şifre:** `registerWithEmail` doğrulama mailini hemen gönderiyor (`:516-534`) ama **doğrulanmamış kullanıcı giriş yapıp uygulamayı tam kullanabiliyor** — `loginWithEmail` (`:507-514`) `emailVerified` kapısı uygulamıyor; kurallar da yalnız bootstrap admin'de doğrulama istiyor (bkz. G-17). Spam hesap + ban atlatma (yeni hesap) zaten auth'un doğası; ancak minimum parola politikası Firebase tarafında (varsayılan 6) — istemci ek denetim yapmıyor.
- **Oturum temizliği (güçlü yan):** Çıkışta profil state'i, watchlist ve forum state'i sıfırlanıyor; `anisync_profile` siliniyor (`:283-296`), hesap değişiminde zevk DNA'sı siliniyor (`:260-266`). Eski "logout'ta profil kalıyordu" bulgusu (bkz. `SYSTEM_AUDIT_2026-11-10.md:211`) kapatılmış. İstisna: `namedLists` — G-12.

### 2.2 `email_verified` tutarlılığı — G-16 (Düşük)

Üç farklı tanım yan yana yaşıyor:

1. **Kural:** `request.auth.token.email_verified == true` zorunlu (`firestore.rules:9`).
2. **İstemci:** `isBootstrapAdminEmail` yalnız `emailVerified === false` ise reddediyor; `undefined` geçiyor (`src/lib/adminConfig.ts:62-66`). Firebase'de `currentUser.emailVerified` normalde boolean döndüğü için pratik fark küçük; ama kural "doğrulanmış olduğunu kanıtla" derken istemci "reddedilmiş değilse kabul et" diyor — savunma derinliği istemcide zayıf. Neyse ki yazma yetkisi kuralda; istemci yalnız UI'ı açar, işlemler reddedilir (kullanıcı deneyimi bozukluğu, güvenlik açığı değil).
3. **Liste kaynağı:** İstemci listesi `VITE_ADMIN_EMAILS` env'sinden geliyor ve **env doluysa sabit listeyi tamamen değiştiriyor** (`adminConfig.ts:50-55`); kural listesi kaynakta sabit tek e-posta (`firestore.rules:10`). Env ile kural ayrışırsa "panel açık ama yazamıyor" veya tersi durumu oluşur. `.env.example` bu senkronu elle yapmayı söylüyor — kırılgan süreç.

**Öneri:** İstemcide `emailVerified === true` zorunlu kılın (kurala denk); admin listesini tek kaynaktan üretin (build-time'da rules'lardan türetme veya dokümante senkron kontrolü + CI'da eşleşme testi).

### 2.3 İstemci rol kontrolleri

- **`AdminRoute`** (`src/components/AdminRoute.tsx:16-64`) rolü **Firestore'dan doğrudan okuyor** ve yorumu gerekçelendiriyor (`:12-15`: localStorage'daki rol güvenilmez). Doğru desen.
- **`GlobalChat`** rolü yine Firestore `getDoc` ile çözüyor (`src/components/GlobalChat.tsx:229-235`) — localStorage'a güvenmiyor. Güzel.
- **`MaintenanceGate`/`AdminPage`** ise `userProfile.role` (localStorage'dan hidre olan state) kullanıyor (`src/components/MaintenanceGate.tsx:18`, `src/pages/admin/AdminPage.tsx:60`). Kurallar gerçek kapı olduğu için istismar edilemez; ama saldırgan localStorage'ı kurcalayıp admin UI'ını *görünür* kılabilir — bilgi sızıntısı yalnız kendi tarayıcısında. Düşük.
- **Auth hata mesajları:** `src/lib/authErrors.ts:10-34` kod→i18n eşlemesi; ham Firebase mesajı UI'a basılmıyor; `user-not-found/wrong-password/invalid-credential` tek mesaja indirgenmiş (`:17-21`) — hesap varlığı oracle'ı kapatılmış. İptal edilen popup'lar sessiz yutuluyor (`:48-51`). Güçlü yan.

### 2.4 G-12 (Orta): `namedLists` hesap geçişinde temizlenmiyor

Çıkış kolu watchlist/profil/forum'u sıfırlıyor (`AppStore.tsx:283-292`) ama `userNamedLists` state'ine dokunmuyor; `localStorage`'a da koşulsuz yazılıyor (`:613`). Ardından başka kullanıcı aynı oturumda giriş yaparsa: uzak listeler çekilip *yerel (önceki kişinin) listelerle birleştiriliyor* ve yerel kazanıyor (`:591-596`), sonuç yeni kullanıcının `customData`'sına yazılıyor (`:624-627`).

**Senaryo:** Ortak cihazda A çıkış yapar, B giriş yapar → A'nın özel listeleri B'nin hesabına kopyalanır ve B'nin ekranında görünür. Gizlilik (A'nın liste adları/içeriği) + bütünlük (B'nin verisi kirlenir) sorunu.

**Öneri:** Çıkış/hesap-değişimi kolunda `setUserNamedLists([])` + `localStorage.removeItem('anisync_user_named_lists')` ekleyin (watchlist deseninin aynısı). Benzer şekilde XP store kapsam anahtarlı (`src/store/useXpStore.ts:24-30`, `uid:...`/`guest`) — eski kapsamlar blob'da kalıyor ama başka kullanıcıya karışmıyor; kabul edilebilir, istenirse çıkışta temizlenebilir.

---

## 3. XSS / imperatif yüzeyler / URL parametreleri

### 3.1 `dangerouslySetInnerHTML` — G-22 (Düşük)

Tüm kod tabanında tek kullanım: `src/pages/Discover.tsx:155` — i18n dizesine `replace('<br>', ...)` uygulanıp HTML olarak basılıyor. Çeviriler paketle gelen statik dosyalar (kullanıcı girdisi değil), bu yüzden sömürülebilir XSS değil; ancak desen, ileride kullanıcı verisi içeren bir dizeye uygulanırsa açık kapı olur. Mevcut `docs/sistem-analiz.md:146` da `Trans` bileşenine geçişi önermiş.

Tersi güçlü yönler:
- Sohbet gövdesi tamamen React düğümleriyle basılıyor, HTML üretilmiyor (`src/components/chat/ChatMessageBody.tsx:45-49`, `src/lib/chatText.ts:16-18`).
- Bağlantılar yalnız http/https: regex + `isSafeHttpUrl` çift kontrol (`chatText.ts:25, 57-64, 76`); render `rel="noopener noreferrer nofollow"` (`ChatMessageBody.tsx:97`).

### 3.2 Iframe'ler (YouTube)

| Konum | Kaynak | Değerlendirme |
|---|---|---|
| `src/components/WatchParty/VideoPlayerDeck.tsx:88-91, 291-299` | `room.youtubeId` (Firestore, kullanıcı yazımı) | Host `www.youtube.com` sabit; `origin` parametresi `encodeURIComponent` ile (`:89`). Ama **`youtubeId` ne istemcide embed anında ne kuralda 11-karakter kimlik desenine bağlanıyor** — istemci oluşturma akışında `extractYouTubeId` host+ID doğrulaması yapıyor (`src/data/watchPartySeed.ts:63-92`) fakat doğrudan Firestore yazan host `youtubeId: "x?autoplay=1&evil=..."` veya `../` içeren değer verebilir; izleyicilerin tarayıcısı saldırganın seçtiği youtube.com yolunu çeker. Etki: izleyici tarafında istenmeyen video/otomatik oynatma; youtube.com dışına çıkılamaz (önek sabit). G-18. |
| `src/pages/VoiceDuel.tsx:292-294, 514-520` | Statik veri dosyasındaki `videoId` | `encodeURIComponent` yok ama kaynak derleme zamanı statik liste; risk yalnız veri dosyası ele geçirilirse. Yine de ID desenine bağlamak ucuz. |
| `src/pages/IconicScenes.tsx:399-407` | Statik veri | `youtube-nocookie.com` + `referrerPolicy` — en temizi. Aynı encode notu geçerli. |

- **Gelen `postMessage`:** Watch Party origin denetimi yapıyor (`VideoPlayerDeck.tsx:96`: `event.origin !== 'https://www.youtube.com'` ise düş) — doğru.
- **Giden `postMessage`:** Hedef `'*'` (`:77-80`) — G-19. Komutlar yalnız kendi iframe'ine gidiyor ama hedef köken sabitlenirse (YouTube) savunma tamamlanır; iframe bir şekilde başka içeriğe yönlendirilirse komutlar ona da gider. Düşük.
- `allow` öznitelikleri geniş (`clipboard-write` vb., `:297`) — YouTube embed için olağan; `sandbox` yok. COEP bilinçli yokluğu başlık bölümünde.

### 3.3 URL parametreleri ve dinamik href/src'ler

- **Watch Party deep-link** (`src/pages/WatchParty.tsx:49-57`): `anime` sayısı doğrulanıyor (`Number.isFinite && >0`), `title/img` metin olarak React'tan geçiyor; `img` `src` olarak kullanılıyor (`:307,490`) — `<img src>` bağlamında `javascript:` çalışmaz; en kötü ihtimal istenmeyen görsel/tracker. Düşük kabul edilebilir ama `img`'e `getSafeImageUrl` uygulanması tutarlılık için iyi olur (başka yerlerde uygulanıyor).
- **`getSafeImageUrl`** (`src/lib/utils.ts:57-77`): `http://`→`https://` yükseltmesi iyi; ancak **`data:` URI'leri olduğu gibi geçiriyor** (`:69-71`). `<img>` bağlamında SVG data URI betiği çalıştırmaz; buna karşın avatar alanları Firestore'dan geldiği için saldırgan kurbanın tarayıcısına keyfi `data:image/svg+xml` yükletebilir — img olarak pasif. Risk düşük; not olarak kaydedildi (G-20 ile birlikte).
- **Dinamik dış href'ler:** `MediaDetail.tsx:382-384` (AniList harici bağlantıları), `FanLore.tsx:246`, `AnimeNewsFeed.tsx:219` — kaynaklar API/statik veri, `rel="noopener noreferrer"` var. Şema denetimi (`javascript:`) yok; kaynak veri zehirlenirse tıklama-XSS teorik. En azından şema allowlist'i (`https:`) ucuz sigorta.
- **Paylaşım `window.open`:** `ChallengeInviteBox.tsx:68-74` ve `AnimeGridMaker.tsx:401-402` metni `encodeURIComponent` ile veriyor — doğru. Yeni sekme `noopener`'sız açılıyor ama modern tarayıcılar `_blank`'ta bunu varsayılan sayıyor.
- **Arama parametresi `q`** (`GlobalSearchModal.tsx:99`) metin olarak state'e giriyor; React kaçışı koruyor.

---

## 4. Güvenlik başlıkları (`vercel.json:41-88`)

**Var olanlar (güçlü):** HSTS 1 yıl + includeSubDomains (`:46-48`), `X-Content-Type-Options: nosniff` (`:50`), `X-Frame-Options: SAMEORIGIN` (`:54`), `Referrer-Policy: strict-origin-when-cross-origin` (`:58`), `Permissions-Policy` (`:62-64`), `Cross-Origin-Opener-Policy: same-origin-allow-popups` (`:66-68`, Google popup'ı için doğru ödün), `X-Permitted-Cross-Domain-Policies: none` (`:74-76`). Testle kilitli: `src/lib/securityHeaders.test.ts` (7 test) — başlıkların sessizce silinmesi engelleniyor.

**Permissions-Policy güncel durum:** `camera=(), microphone=(), geolocation=(self), payment=(), usb=(), magnetometer=(), gyroscope=(), accelerometer=()` — uygulamanın kullanmadığı güçlü API'ler kapalı, geolocation hava durumu için self'e açık (test `:46-54` bunu kilitliyor). Eksik adaylar: `interest-cohort=()` (reklam hedefleme kapatma — GA var, tutarlılık için düşünülebilir), `publickey-credentials` vb. — önemsiz. Genel hüküm: iyi durumda.

**Eksikler:**
- **CSP yok (G-14, Düşük-Orta).** Etki analizi: (1) XSS gerçekleşirse saldırgan betiği kısıtlayan ikinci hat yok — ne script-src allowlist'i ne `object-src 'none'`; (2) Veri sızdırma kanalları (connect-src) sınırsız; (3) Clickjacking `X-Frame-Options` ile korunuyor ama `frame-ancestors` (CSP tarafı) yok — modern tarayıcılarda XFO yeterli, eski/edge durumlarda fark var; (4) `base-uri`/`form-action` kısıtı yok. Uygulama dinamik script enjekte ediyor (GA4 gtag — `src/lib/analytics.ts:110-114`), çok sayıda harici görsel/API kökeni var; bu yüzden CSP `Report-Only` ile başlayıp sıkılaştırılmalı. `localhost`/native (Capacitor) kökenleri ayrıca düşünülmeli.
- **COEP bilinçli yok** (test `:20-23, 56-59` kilitliyor: YouTube iframe'leri COEP ile yüklenmez). Doğru ödün; dokümante edilmiş.
- `/assets/(.*)` immutable cache (`:80-87`) var; `index.html` için explicit no-cache kuralı yok (Vercel varsayılanı) — incelenmeye değer ama bulgu değil.
- HSTS'te `preload` yok — bilinçli olabilir; not.

---

## 5. Gizlilik

### 5.1 GA4 rıza akışı — G-13 (Orta)

**Güçlü tasarım** (`src/lib/analytics.ts`): `VITE_GA4_ID` yoksa tamamen no-op (`:19, 59-60`); gtag yalnız `granted` sonrası enjekte ediliyor (`:104-132`); varsayılan consent reklam tarafını kapatıyor, `allow_google_signals/ad_personalization` kapalı (`:121-131`); yol sadeleştirme query/hash atıp kimlik segmentlerini `:id` yapıyor (`:138-149`); olay parametreleri allowlist + ≤40 karakter (`:27-36, 222-237`); sayfa başlığı gidiyor (`:157-161`) — içinde anime adı dışında kişisel veri yok. Rıza bandı (`src/components/AnalyticsConsent.tsx:23-34`) yalnız `unset` ise görünüyor.

**Eksikler:**
1. **Geri çekme yolu yok:** `setAnalyticsConsent` çağrıları yalnız bantta (`AnalyticsConsent.tsx:30-34`); ayarlar/gizlilik sayfasında "ölçümü kapat" düğmesi bulunamadı. KVKK/GDPR açısından rızanın geri alınabilir olması beklenir.
2. **`denied` sonrası script etkisizleştirilemiyor:** Kod bunu dürüstçe yazıyor — "script kaldırma tarayıcı tarafında garanti değildir" (`analytics.ts:78-82`). Kabul sonrası görüş değiştiren kullanıcıda gtag yüklü kalır; `trackPageView/trackEvent` gönderimi rıza kontrolüyle durdurur (`:98, 153, 172`) ama Google etiketi üçüncü taraf isteği yapmaya devam edebilir.
3. **Sayfa başlığı:** `page_title` gönderiliyor (`:160`); başlıklar sayfa şablonlarından geliyor ancak ileride kullanıcı adı içeren bir başlık eklenirse PII GA4'e sızar. Allowlist desenine uygun olarak başlığı da sadeleştirmek düşünülmeli.

### 5.2 `siteVisits` / geo tutarlılığı (bkz. G-09)

Sunucu tarafı örnek düzeyde gizlilikçi: `/api/geo` yalnız ülke/bölge dönüyor, IP yok, `private, no-store` + `noindex` (`api/geo.js:33-36`); istemci tarafı da aynı normalizasyonu tekrarlıyor (`src/lib/visitGeo.ts:24-57`). Sorunlar sunucu tasarımı değil, **yazımın istemci elinde olması** (sahtecilik/flood) ve **okumanın herkese açık olması**. Ayrıca `siteVisits` kaydı rıza durumundan bağımsız yazılıyor — GA4 kapılıyken "sayacı" (ki ölçümün hafif hâli) çalışıyor. Bu, ziyaret sayacının ürün kararı olduğunu gösterir ama gizlilik metninde açıkça anılmalı; idealde analitik rızasıyla aynı karara bağlanır veya en azından bant metninde sayılır. Not: `useVisitCountries` veriyi 2000 dokümanlık pencereyle okuyor; mahremiyet açısından agregasyon sunucuda olursa okuma yüzeyi kapanır.

### 5.3 `localStorage` envanteri

Hassas kabul edilebilir veri açısından tarama:

| Anahtar | İçerik | Yorum |
|---|---|---|
| `anisync_profile` | `userProfile` (ad, handle, bio, rol, ban bilgisi) — `AppStore.tsx:558` | Çıkışta siliniyor (`:292`) fakat state effect'i genel profili yeniden yazıyor — zararsız. Kurcalanabilir; rol burada güvenlik kararı için kullanılmamalı (bazı yerlerde kullanılıyor, bkz. 2.3). |
| `anisync_watchlist` | İzleme listesi (`:554`) | Çıkışta `[]` yazılıyor; paylaşılan cihazda önceki liste kalıntı riski düşük. |
| `anisync_user_named_lists` | Özel listeler (`:613`) | **Çıkışta temizlenmiyor — G-12.** |
| `anisync_xp_v1` | Kapsam anahtarlı XP (`useXpStore.ts:24-30`) | Eski uid kapsamları blob'da kalır; bulaşma yok. |
| `anisync_analytics_consent` | `granted/denied` (`analytics.ts:16`) | Rıza kaydı; kullanıcı silebilirse bant tekrar çıkar — dürüst sınır dokümante (`:183-185`). |
| `anisync_remote_config_v1` | Config cache (`adminConfig.ts:82`) | 60 sn TTL'li; hassas değil. |
| Firebase Auth kalıcılığı | SDK varsayılanı (IndexedDB/localStorage) | Standart; `web-storage-unsupported` durumu redirect yedeğiyle ele alınıyor. |

Token/parola saklanmıyor. Misafir oyun skorları vb. zararsız. Keepers: taslaklar (sohbet) cihazda — hassas sayılmaz.

### 5.4 Sentry / hata raporlama — G-23 (Düşük)

**Güçlü tasarım** (`src/lib/errorReporting.ts`): DSN yoksa no-op (`:36, 98-100`); SDK tembel yükleniyor, ilk hatada; `sendDefaultPii: false`, tracing kapalı (`tracesSampleRate: 0`, `:109-110`); `scrubEvent` kullanıcıyı, istek gövdesini ve çerezleri siliyor, URL query/hash'ini kırpıyor (`:58-80`); gürültü dedupe + ignore listesi (`:43-55, 111-118`).

**Artık risk:** `scrubEvent` yalnız `user`/`request`/`breadcrumbs[].data.url` temizliyor. Hata **mesajının kendisi** ve `captureError` ile gönderilen `extra` bağlamı temizlenmiyor — örn. `AnimeErrorBoundary` `componentStack` gönderiyor (`src/components/AnimeErrorBoundary.tsx:31-34`; bileşen adları, props değil — düşük risk) ve Firebase hataları mesajlarında e-posta içerebilir. Ayrıca uygulama genelinde `console.*` ile hata nesneleri basılıyor (`AppStore.tsx:300, 320, 511, 531...`); Sentry tarayıcı SDK'sı varsayılan bütünleşmelerinde console/breadcrumb topladığı için bu kayıtlar dolaylı yoldan Sentry'ye girebilir. Pratikte alıcının kendi konsolu olduğundan sızıntı "kendi verin kendine" düzeyinde; yine de e-posta içeren auth hatalarının merkezi log'a gitmesi istenmez. **Öneri:** `scrubEvent`e hata mesajı için e-posta desen temizliği + `extra` değerlerini allowlist'e bağlama; auth hatalarında yalnız kodu loglayın.

### 5.5 Hata mesajlarında bilgi sızıntısı — G-24 (Bilgi)

- Auth mesajları eşlenmiş ve genelleştirilmiş (güçlü, bkz. 2.3).
- `usePresence` ham `listenerError.message`'ı state'e taşıyor (`src/hooks/usePresence.ts:113, 200`); tüketen bileşen bunu gösterirse Firebase iç mesajı UI'da görünür. Düşük ama kod→metin desenine geçilmeli.
- ErrorBoundary ham `error.message` basıyor (`AnimeErrorBoundary.tsx:56`) — kullanıcının kendi hatası; harici API hata metinleri teknik ayrıntı sızdırabilir.
- `console.warn/error` yaygın (auth dahil) — geliştirme ortamı dışında da açık; hassas nesne basılmamalı.

### 5.6 Repodaki açık bilgiler

- **Bootstrap admin e-postası** 4 yerde açık: `firestore.rules:10`, `src/lib/adminConfig.ts:49`, `tests/rules/firestore.rules.test.ts:37`, `.env.example` (`VITE_ADMIN_EMAILS`). Hedefleme/fishing için anahtar bilgi; e-posta adresinin kendisi gizli tutulmak isteniyorsa repo dışına taşınmalı (zorunluluk değil — adres kamusal ise sorun yok; yine de not edildi, G-25).
- **`firebase-applet-config.json`** repoda ve izleniyor (web apiKey'i) — Firebase web yapılandırması doğası gereği herkese açıktır; güvenlik kurallara dayanır. `.env` izlenmiyor (gitignore'da; `git ls-files` doğruladı). Doğru.

---

## 6. Bağımlılıklar — G-26 (Orta)

`npm.cmd audit --omit=dev` (6 Ara 2026): **13 açık — 2 kritik, 7 yüksek, 4 orta.**

| Paket | Seviye | Yol | Not |
|---|---|---|---|
| `cross-spawn` | kritik | transitive (Capacitor CLI zinciri) | Windows komut enjeksiyonu; derleme/native araç zinciri |
| `websocket-driver` | kritik | transitive (`@grpc/grpc-js` altı) | Bellek tükenmesi/çökme; sunucu tarafı |
| `@grpc/grpc-js` | yüksek | `firebase` → `@firebase/firestore` (Node ucu) | Belirli yapılandırmalarda yetkisiz sertifika; bu projede tarayıcı SDK'sı asıl kullanım — sömürülebilirlik düşük görünüyor |
| `firebase` (zincir) | yüksek | üstteki yoluyla | Direkt güncelleme `audit fix --force` ile kırıcı (firebase 9'a düşürme önerisi) — dikkatli aşamalı yükseltme gerekir |
| `minimatch` / `glob` | yüksek/orta | transitive | Desen/yığın tükenmesi; derleme araçları |
| `tar` | yüksek | transitive | Arşiv açma kaçışları; native/derleme zinciri |
| `qs` (express üzerinden) | orta | `express@4.21.2` (`package.json:42`) | DoS desenleri; sunucu tarafı `server.ts` |
| `i18next <26.3.4` | orta | **direkt bağımlılık** (`package.json:44`, kurulu ^26.3.0) | `deepExtend` ile paylaşılan nesne bozulması (DoS) — en kolay kazanç: patch yükseltmesi |

**Yorum:** Çoğu açık üretim tarayıcı paketinde değil, native/derleme zincirinde ve `@capacitor/cli`'nin `dependencies`'de tutulması (`package.json:28`) denetim yüzeyini şişiriyor — CLI `devDependencies`'e taşınırsa prod kurulum yüzeyi daralır. Tarayıcıya giden ana yüzey (`react 19`, `firebase 12`, `@sentry/browser 10`) güncel majörlerde. Öncelik sırası: (1) `i18next` patch, (2) `express` 4.x güncellemesi, (3) firebase zinciri için aşamalı testli yükseltme, (4) CLI'ı dev'e taşıma.

---

### 5.7 Majör sürüm tablosu (`package.json`)

| Paket | Sürüm (package.json) | Not |
|---|---|---|
| `react` / `react-dom` | ^19.0.1 (`:48-49`) | Güncel majör; React 19'da bilinen kritik XSS deseni yok |
| `firebase` | ^12.14.0 (`:43`) | Zincir audit'i yüksek gösteriyor (bkz. tablo) ama tarayıcı SDK'sı güncel |
| `@sentry/browser` | ^10.78.0 (`:37`) | Güncel |
| `@google/genai` | ^2.4.0 (`:36`) | Sunucu/istemci AI çağrıları; anahtar istemcide tutulmamalı (env tasarımı `.env.example`'da sunucu tarafı — denetim dışı ama not) |
| `@capacitor/*` | ^8.x (`:25-35`) | Native zincir audit açıklarının çoğu buradan |
| `express` | ^4.21.2 (`:42`) | 4.x güncellemesi qs açıklarını kapatır |
| `vite` | ^6.2.3 (`:56`) | 7.x güncel; kritik değil |
| `i18next` | ^26.3.0 (`:44`) | <26.3.4 orta açık — patch hazır |

Tüm bağımlılıklar caret ile kilitli; lockfile repoda. Düzenli `npm audit`'in CI'a eklenmesi (yalnızca prod, eşik: kritik+yüksek) önerilir — şu anki 13 açık sessiz birikimin göstergesi. Ayrıca `@capacitor/cli`'nin `dependencies` altında olması (`package.json:28`) üretim kurulumunda bile araç zincirini taşıyor; `devDependencies`'e alınması hem audit gürültüsünü hem saldırı yüzeyini azaltır.

Denetimin sınırı: `npm audit` çıktısı 6 Ara 2026 anlık görüntüsüdür; transitive zincirler lockfile güncellemesiyle hızla değişir, bu yüzden tablo "bugün müdahale edilecekler" listesidir.

### 5.8 Oran sınırı ve maliyet istismarı (genel)

Kurallarda **hiçbir koleksiyonda** yazma hızı sınırı yok (Firestore kuralları bunu tek başına veremez; uygulama katmanı da sınırlamıyor). İmzalı kullanıcı başına sömürülebilir yüzeyler: `globalChat` create (mesaj başına batch ile özet), `reports`, `suggestedPolls`, `dataRequests`, `siteVisits` (anonim!). Misafir sohbet limiti yalnız cihazda (`TODO.md:40` — "yerel kota, Firestore'a yazılmaz"); imzalı spam için dosdoğru savunma moderatör banı (`canWrite` deseni çalışıyor) — yani maliyet istismarı ancak ban müdahalesiyle durur. Cloud Function/App Check olmadan otomatik fren yoktur. Etki: Firestore yazma faturası + moderasyon kuyruğu şişmesi. Öneri: en azından pahalı/yönetici kuyruğuna giden yollar (`reports`, `dataRequests`, `suggestedPolls`) için bekleyen-tekil-kayıt kuralı; genel çözüm App Check.

### 2.5 Yöntem kapıları, MFA ve oturum notları

- **Yöntem görünürlüğü build-time env ile** (`src/lib/authMethods.ts:22-26`): e-posta/şifre varsayılan açık, Apple varsayılan kapalı. Env bayrakları yalnız UI'ı gizler — Firebase Console'da sağlayıcı açıksa saldırgan SDK ile o yöntemi her zaman kullanabilir. Bu kabul edilebilir bir tasarım (asıl kapı Console + kurallar) ama "formu gizledik" güvencesi verilmemeli; `.env.example` da bunu doğru anlatıyor.
- **MFA yok:** Yönetici hesapları dahil ikinci faktör istenmiyor. Bootstrap admin tek e-posta/parola (veya Google) hesabına emanet; e-postanın ele geçirilmesi = tam yetki (kural `email_verified` ister, ele geçiren de doğrulanmış oturum açar). Admin için donanım anahtarı/TOTP önerilir (Firebase Auth MFA desteği mevcut).
- **Parola sıfırlama** (`AppStore.tsx:536-543`) standart akış; doğrulama maili gönderilemezse kayıt geri alınmıyor (`:521-525`) — kullanılabilirlik kararı, güvenlik etkisi düşük.
- **Hesap bağlama:** `account-exists-with-different-credential` yalnız mesaja çevriliyor (`authErrors.ts:29`); otomatik bağlama yok — doğru (sessiz bağlama riskli olurdu).
- **Oturum süresi:** Firebase varsayılan kalıcı oturum; hatırlatma/yeniden doğrulama yalnız `requires-recent-login` hatasında (`authErrors.ts:27`). Rol değişimi gibi hassas işlemlerde taze oturum istemek (örn. rol/ban öncesi) ek sigorta olurdu; mevcutta AdminPage onay adımı var (`AdminPage.tsx:100-106`) ama yeniden kimlik doğrulama yok.

### 5.9 Saklama (retention) ve silme

- **`dataRequests`** silme talebi admin kuyruğunda manuel işleniyor (`AdminPage.tsx:189`); ama talebin kendisi (e-posta dahil contact) ve kullanıcının Firestore izi — isteğin işleniş süresi ve izlerin silinmesi için belgelenmiş bir süreç bu denetimde bulunamadı. KVKK/GDPR "30 gün" taahhüdü UI'da geçiyor (`Profile.tsx:82` yorumu); arkada otomatik silme/anonimleştirme job'ı tanımlı değil.
- **`siteVisits`** süresiz birikiyor; 90 günlük pencerede okunuyor (`useSiteVisits.ts:184`) ama eski kayıtlar silinmiyor.
- **`lastSeen`** her kullanıcıda güncel tutuluyor; hesap silinirse alan da gider — kabul edilebilir.
- **`reports/adminActions`** denetim amaçlı saklama makul; süre politikası dokümante edilmeli.

Bu başlıklar "bulgu"dan çok yol haritası kalemi: saklama sürelerini gizlilik politikasında sayısallaştırmak ve `siteVisits` için TTL (Firestore TTL veya periyodik silme) tanımlamak yeterli.

---

## Ek A — Kural kapsama matrisi (koleksiyon × okuma/yazma)

| Koleksiyon | read | create | update | delete | Değerlendirme |
|---|---|---|---|---|---|
| `config/{doc}` | `true` (`:78`) | admin-only | admin-only | admin-only | Yazma güçlü; okuma açık (G-28) |
| `adminActions` | isAdmin (`:82`) | isAdmin + şema (`:84-92`) | admin-only | admin-only | `details` sınırsız (G-29) |
| `reports` | isAdmin (`:96`) | canWrite + şema (`:97`) | isAdmin | isAdmin | Oran sınırı yok (G-10) |
| `dataRequests` | isAdmin (`:102`) | isSignedIn + kısmi şema (`:103-108`) | isAdmin | isAdmin | `contact` denetimsiz (G-10) |
| `users/{uid}` | `true` (`:116`) | sahip, rol/ban yasak (`:118-119`) | sahip (alan kısıtlı)/mod/admin (`:121-127`) | admin-only | G-01, G-07 |
| `users/{uid}/watchlist` | `true` (`:131`) | sahip (`:132`) | sahip | sahip | G-11 (gizlilik) |
| `users/{uid}/reminders` | sahip (`:135`) | sahip | sahip | sahip | Doğru desen |
| `users/{uid}/customData` | sahip (`:139`) | sahip | sahip | sahip | Doğru desen |
| `polls/{id}` | `true` (`:145`) | admin-only | a
...[truncated 6150 chars]

| # | İş | Bulgu | Çaba |
|---|---|---|---|
| 1 | `users` halka açık izdüşümü ayrımı (`userPublic`) + `handle`'ı e-posta önekinden koparma | G-01 | Orta |
| 2 | `polls.votes` ve `animeRatings` özetine delta/tutarlılık kilidi (beğeni deseni) | G-02, G-03 | Düşük-Orta |
| 3 | Karma doğrulamasını kuralda `get(users/{uid})` ile yapma; `karmaAtCreation` beyanını kaldırma | G-04 | Düşük |
| 4 | `chatRoomSummaries` -1 kolunu mesaj dokümanına bağlama | G-05 | Düşük |
| 5 | `siteVisits` okumasını daraltma + yazımı sunucuya taşıma (en azından okuma) | G-09 | Orta |
| 6 | `namedLists` çıkış temizliği (tek satırlık düzeltme) | G-12 | Çok düşük |
| 7 | Şema denetimi: `suggestedPolls`, `dataRequests.contact`, `reports` oran sınırı | G-10 | Düşük |
| 8 | CSP `Report-Only` → oyun ekleme | G-14 | Orta |
| 9 | GA4 rıza geri çekme düğmesi (gizlilik sayfası/ayarlar) | G-13 | Düşük |
| 10 | `youtubeId` kural deseni (11 karakter) + embed encode + `postMessage` hedef sabitleme | G-18, G-19 | Düşük |
| 11 | Ban kapsamı politikasını netleştirme (`customLists/animeComments` sahip yollarına `canWrite`) | G-15 | Düşük |
| 12 | `email_verified` istemci tanımını kurala eşitleme + admin listesi tek kaynak | G-16 | Düşük |
| 13 | Bağımlılık bakımı: `i18next`, `express`, firebase zinciri; CLI → devDependencies | G-26 | Orta |
| 14 | Watch Party alt koleksiyon liste sorgularını emülatörde ayrıca test etme; `isPrivate`'i host güncellemesinden çıkarma | G-08 | Düşük |

**Güçlü yanların özeti (korunmalı):** rol/ban koruması ve tamamı `affectedKeys` ile kilitli beğeni desenleri; şemalı chat/rapor kuralları; rıza kapılı ve allowlist'li GA4; PII temizleyici Sentry; başlıkları testle kilitli `vercel.json`; emülatörlü kural testleri ve bilinen kaçağı pinleyen dürüst test disiplini; çıkışta kişisel durumu temizleyen auth yaşam döngüsü. Riskler çoğunlukla "istemcinin doğru sayı yazdığına inanmak" sınıfında — desenler zaten kodda var, sayaç/özet kurallarına uygulanması yeterli.

Son söz: Bu denetim kodun bugünkü hâlini yansıtıyor; `firestore.rules` sık sık değiştiği için (Watch Party düzeltmeleri, siteVisits coğrafyası gibi) yol haritasındaki her madde uygulandığında ilgili emülatör testinin de güncellenmesi gerekir — ki pinli testler (`firestore.rules.test.ts:561-575` örneği) tam da bunu sağlayacak düzendedir. Güvenlik duruşu olgunluk eğrisinde "kural disiplini yüksek, bütünlük sayaçları ve toplu-okuma gizliliği geriden geliyor" noktasındadır.
