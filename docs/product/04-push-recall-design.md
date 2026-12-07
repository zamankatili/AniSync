# Geri çağırma kanalı tasarımı — Web Push (uygulama kapalıyken ulaşma)

> **Durum:** TASARIM spekidir. Kod yazılmadı, commit atılmadı; uygulama fazları (§10) ayrıca onaylanır.
> **Tarih:** 7 Aralık 2026 · **Kök:** `C:\Users\semih\Documents\Qoder\anisync\app` · **Çıktı:** bu dosya
> **Kaynaklar:** `docs/product/01-product-audit.md`, `03-retention-flow-design.md` (§5.7, §7.7), `src/lib/analytics.ts`, `public/sw.js` + `src/main.tsx`, `src/lib/rateLimit.ts`, `server/api/*` + `scripts/build-api.mjs`, `vercel.json`.
> **Sözleşme:** 03 §5.7.3 "kaçırılan günde ceza yok" + §7.7 gürültülü geri çağırma reddi. Bu spek §7.7'yi kaldırmaz; izinli, tavanlı, tek-türlü bir kanalla daraltır (§6.4).

---

## 1. Bağlam: en büyük eksik bir kanal eksikliği

01 denetimi: "Dönüş *bildirimi* yok. Sunucu push ve e-posta kanalı kodda yok; hatırlatıcılar yalnız uygulama açıkken çalıyor" (`01:45-49`); bulgu E1 🔴, fırsat P0-1 (`01:526,543-548`).

| Olgu | Kanıt |
|---|---|
| SW yalnız kabuk+kapak önbelleği; `push`/`notificationclick` dinleyicisi yok | `public/sw.js:31-51` |
| SW kaydı yalnız web prod'da, `load` sonrası; native'de atlanır | `src/main.tsx:40-49` |
| `Notification.requestPermission()` yalnız uygulama açıkken çalışan yayın hatırlatıcısında; kapalıyken hiçbir şey gönderilemiyor | `src/store/useReminderStore.ts:132-143` |
| Web-push aboneliği/FCM/pazarlama e-postası yok (tarama) | `01:237-243` |
| Sunucunun Firestore'u okuma yolu yok: Admin SDK/servis hesabı kullanılmıyor; kimlik, servis hesabısız `verifyFirebaseIdToken` ile | `src/lib/verifyIdToken.ts:1-6` |
| Upstash REST deseni hazır (env varsa dağıtık, yoksa bellek içi; fail-open) | `src/lib/rateLimit.ts:150-181,205-211` |
| Vercel cron Hobby'de günde bir: `/api/refresh-news` 05:00 UTC | `vercel.json:35-40`; `README.md:132-133` |
| TR'de yaz saati yok (UTC+3); günlük içerik TR gün anahtarıyla | `src/lib/dailyDate.ts:5-18` |
| Analitik rıza kapılı, ret kalıcı; parametre allowlist + ≤40 kr | `src/lib/analytics.ts:6-12,27-36,104-106` |

**Soru:** Servis hesabı olmadan, Vercel+Upstash desenleriyle, uygulama kapalıyken *bir* sakin bildirim gönderen kanal nasıl kurulur — 03 §7.7'yi ihlal etmeden?

---

## 2. Karar özeti (önerilen mimari)

> Abonelikler **Upstash Redis'te** saklanır; gönderim Vercel Cron'lu `server/api/push/send-due`'dan `web-push` paketiyle yapılır; izin oyun başarısı sonrası in-app ön-açıklama kartıyla istenir; MVP tetikleyicisi **akşam seri-riski**, sıklık tavanı günde ≤1 sunucudadır.

| Parça | Seçim | Bölüm |
|---|---|---|
| Depo | Upstash tek kaynak (hibrit P1'de yok) | §3 |
| VAPID | `npx web-push generate-vapid-keys`; public `VITE_` env, private yalnız sunucu | §4 |
| İzin UX | Ön-açıklama kartı → tarayıcı izni; asla ilk açılışta | §5 |
| MVP tetik | Akşam seri-riski (yerel ≥19:00); sabah P2 | §6 |
| Sunucu | `server/api/push/*` + günlük/saatlik cron; 410 → sil | §7 |
| Frontend | `sw.js`'e iki dinleyici; precache'e dokunma | §8 |
| Ölçüm | GA4 `push_*` olayları + sunucu sayaçları | §10, Ek A |

---

## 3. Abonelik saklama seçenekleri ve öneri

### 3.1 (a) Firestore koleksiyonu — sunucu okuyamaz, tek başına ölü

Taslak: istemci `pushSubscriptions/{subKey}` belgesine yazar; kurallar sahip-yazma/okuma-kapalı olur. Yazma ayağı kurulur ama **gönderim anında okuyacak taraf okuyamaz**: cron bir Vercel fonksiyonudur; sunucudan Firestore okumak Admin SDK/OAuth belirteci ister ve servis hesabı bilerek yoktur (`verifyIdToken.ts:4-5` bunun için var). İstemci-fan-out varyantı (listeyi istemciye açmak) daha kötüdür: herkesin endpoint'i herkese açık olur, herhangi biri başkasının cihazına keyfi bildirim atar ve private key istemciye gitmek zorunda kalır. **Red.** Servis hesabı başka bir kararla gelirse kayıt biçimi (§3.5) belgeye taşınabilir; o göç varsayılmaz.

### 3.2 (b) Upstash Redis — önerilen

Mevcut desen birebir: `rateLimit.ts:150-171` REST `EVAL`; env `UPSTASH_REDIS_REST_URL/TOKEN` (`.env.example:67-68`). Sunucu fetch ile okur/yazar — ek SDK/kimlik gerekmez; tavan atomik `SET NX` ile uygulanır; 410 silme aynı depoda; bölge önerisi mevcut: `eu-central-1` (`docs/observability.md:148`).

**Kritik fark — fail-closed:** Rate-limit env yoksa bellek içi sayaca düşer (`rateLimit.ts:175-181`); abonelik bunu yapamaz (örnek ölür, kayıt uçar). Env yoksa uçlar `503 push_not_configured`, UI kartı hiç görünmez (GA4 env-kapalı no-op deseni: `analytics.ts:19`).

### 3.3 (c) Hibrit — P1'de reddedildi

Firestore ayna + Upstash kaynak: iki silme yüzeyi (KVKK iddiası yarım kalır), 410 ile istemci-yazımı arası drift/hayalet kayıt, P1'de ek değeri yok (durum tarayıcıdan okunur, §8.4). Göç yolu hazır: ileride servis hesabı çıkarsa `push:subs:all` taranıp belgeye yazılır; ayrı spek ister.

### 3.4 Gizlilik: push endpoint'i hassas URL'dir

Endpoint tahmin edilemez ama sahiplidir; bilen, o cihaza şifreli yük gönderebilir — kişisel veri muamelesi görür. (b)'de endpoint+anahtarlar yalnız REST-token arkasında sunucuda durur; loglara tam endpoint **yazılmaz**. KVKK: aydınlatma metni (`/privacy`, `src/App.tsx:88`) güncellenmeden özellik açılmaz; push servisleri (Google/Mozilla/Apple) işleyicidir, Upstash AB bölgesi, silme §9.3.

### 3.5 Upstash biçimi

| Anahtar | Tip | İçerik |
|---|---|---|
| `push:sub:{subKey}` | STRING JSON | Kayıt (aşağıda) |
| `push:subs:all` | SET | Tüm subKey'ler (cron taraması) |
| `push:sent:{subKey}:{yerelGün}` | STRING | Tavan kilidi `SET NX EX` |
| `push:stats:{gün}` | HASH | `sent/stale_410/failed/pruned` sayaçları |
| `push:cronCursor` | STRING | Batch tarama imleci |

`subKey` = SHA-256(endpoint) hex ilk 32 kr (sunucu hesaplar). Kayıt: `endpoint`, `keys{p256dh,auth}`, `locale` (tr/en/ja/fr), `tz` (IANA, istemciden), `createdAt/updatedAt`, `lastSeenDay`, `doneDay` (heartbeat, §6.1), `uid` (yalnız token doğrulandıysa), `vapidVersion`, `exp` (varsa), `lastSentDay/lastSentKind`. **Saklanmaz:** düz IP (desen `rateLimit.ts:14` FNV), kullanıcı adı/e-posta, tam UA.

---

## 4. VAPID

Web Push gönderen kimliğini VAPID ile kanıtlar: abonelik anındaki `applicationServerKey` (public key) ile imzalanmayan gönderimi tarayıcı reddeder.

### 4.1 Üretim — kim, nasıl

Deploy sahibi, repo dışında, yerelde üretir (anahtarlar sohbete/repoya/belgeye girmez):

```
npx web-push generate-vapid-keys --json
```

`publicKey` → `VITE_VAPID_PUBLIC_KEY` (Production+Preview; build'de istemciye gömülmesi güvenli, GA4 deseni `analytics.ts:19`). `privateKey` → `VAPID_PRIVATE_KEY` yalnız sunucu env'i, sensitive. Private key'de **`VITE_` öneki kesinlikle yok** — önekli değişken pakete gömülür. `.env.example`'a yalnız isim+yorum girer (`.env.example:43-45,67-68` deseni). Subject (`VAPID_SUBJECT`, `mailto:` adresi) push servislerinin ulaşacağı iletişimdir; adres §11 K5.

### 4.2 Env'ler

| Değişken | Taraf | Yoksa |
|---|---|---|
| `VITE_VAPID_PUBLIC_KEY` | İstemci | Kart/anahtar görünmez |
| `VAPID_PRIVATE_KEY` (+ rotasyonda `_V2`) | Sunucu | Uçlar 503, gönderim durur |
| `VAPID_SUBJECT` | Sunucu | Gönderim durur |
| `PUSH_ENABLED` | Sunucu | `0` = kill-switch (§9.1) |
| `UPSTASH_*`, `CRON_SECRET` | Sunucu (mevcut) | bkz. §3.2, §7.3 |

### 4.3 Rotasyon

Abonelikler abone olunduğu key çiftine bağlıdır; rotasyon göçtür, env değişimi değil:

1. Tetik: private key sızıntı şüphesi → derhal; normalde yılda bir gözden geçirme (çalınmadıkça rotasyonun faydası yok, maliyeti var).
2. Çift-key dönemi: v2 üretilir, `VITE_VAPID_PUBLIC_KEY` yenilenir, sunucu iki private key tutar; gönderim kaydın `vapidVersion`'ına göre key seçer.
3. Göç: izni `granted` eski aboneler ilk açılışta sessizce yeniden abone edilir (`unsubscribe` + yeni key ile `subscribe`).
4. Kesim: v1 <%5 ve 30 gün geçti → v1 env'den kaldırılır; kalanlar tek kart gösterimiyle yeni aboneliğe çağrılır; tutmayanlar 410 ile silinir.

---

## 5. İzin UX akışı

### 5.1 Ne zaman — asla ilk açılışta

01 §1.3 kesinti bütçesi + 03 §3.1 modal disiplini: izin istemi ilk oturumda/ilk açılışta/onboarding'de AnalyticsConsent bandıyla yan yana çıkmaz. İki meşru an (ilki denk gelen):

- **A (birincil):** İlk oyun başarısı — ANISYNCDLE/Müzik günlük tur ilk kez bitince (`first_game_finish` noktası deseni, `analytics.ts:44-50`).
- **B (ikincil):** 2. ardışık gün ziyareti (seri ≥2), A hiç çıkmadıysa.

Biçim modal değil, günlük panel altında satır-içi karttır (§8.4); modal zincirine (`DailyModalManager`) binmez.

### 5.2 İki aşamalı ön-açıklama (soft prompt)

Tarayıcı kutusu bir kez reddedilirse çoğu tarayıcıda tekrar açılamaz. Önce uygulama kartı sorar; "aç" tıklaması aynı kullanıcı hareketiyle tarayıcı iznini ister:

```
🌙 Akşam hatırlatması ister misin?
Bugünün görevini akşam olmadan bitirmede sakin bir hatırlatma
gönderebiliriz. Günde en fazla 1, gece 22.00–08.00 arası hiç.
İstediğin an kapatabilirsin.   [Bildirimleri aç] [Şimdilik hayır]
```

Kopya kuralları (03 §5.7.3/§7.7): suçlama/FOMO/sayı yok ("serin kırılacak!" yasak); sıklık+sessiz saat sayıda yazılıp sunucuda uygulanır; `/privacy` bağlantısı var (`AnalyticsConsent.tsx:47-52` deseni). Akış: kart → `push_prompt_shown`; "hayır" → `push_prompt_declined` + kalıcılık (§5.3); "aç" → `Notification.requestPermission()` aynı tıklamada: `granted` → abide ol + kaydet → `push_opted_in`; `denied` → kalıcı ret, tarayıcı-yönergesi metni; `default` (kutu kapatıldı) → soft-ret muamelesi.

### 5.3 Reddetme kalıcılığı

Analytics deseni aynen (`analytics.ts:6-7,134-143`): karar `localStorage: anisync_push_prompt`.

| Kaynak | Kalıcılık |
|---|---|
| Karta "hayır" | 30 gün soğuma; sonra en fazla 1 kez daha (A/B şartlarıyla); toplam uygulama-içi gösterim ≤2, sonrası yalnız profil anahtarı |
| Tarayıcı reddi `denied` | Kalıcı; uygulama bir daha sormaz |
| Anahtardan kapatma | Kalıcı işaret; kart çıkmaz, profil anahtarı açar |

Dürüst sınır: `localStorage` temizlenirse kart geri gelebilir (`analytics.ts:263-264` deseni) — kabul edilmiş sınırdır.

### 5.4 İzin durumları

İzin (`Notification.permission`) ve abonelik (`PushManager`) ayrı eksenlerdir:

| permission | Abonelik | UI |
|---|---|---|
| `unsupported` | — | Kart/anahtar hiç yok (§5.5 hariç) |
| `default` | — | Ön-kart gösterilebilir |
| `denied` | — | Kart yok; profil anahtarı tarayıcı-yönergesi gösterir |
| `granted` | yok | Sessiz abonelik olabilir (rotasyon göçü) |
| `granted` | var | Anahtar açık; kapat = `unsubscribe` + sunucu sil |
| `denied/default` | var (eski) | Açılışta uyuşmazlık görülürse kayıt sunucudan silinir (§8.3) |

Kesişim: yayın hatırlatıcısı aynı tarayıcı iznini istiyor (`useReminderStore.ts:132-143`). İzin önceden `granted` ise kart tarayıcı kutusunu atlayıp doğrudan aboneliğe geçer. Tek izin kavramı, iki özellik.

### 5.5 iOS/Safari — dürüst kısıt

Web Push iOS/iPadOS 16.4+'ta yalnız **ana ekrana eklenmiş PWA** (standalone) iken çalışır; Safari sekmesinde `subscribe()` çalışmaz. Manifest zaten standalone (`public/manifest.webmanifest:8-14`) ama kurulum istemi (`beforeinstallprompt`) yok (01:443-446) — kurulum akışı bu spekin dışı. iOS'ta standalone değilken kart izin düğmesi yerine tek satır gösterir ("Bildirim için: Paylaş → Ana Ekrana Ekle"); olay `push_prompt_shown (result=ios_not_installed)` — "reddetti" sayılmaz. Native (Capacitor) kapsam dışı: SW kaydı native'de zaten atlanır (`main.tsx:42-43`); native push ayrı spektir, burada no-op.

### 5.6 Kart durum makinesi

Kart, tek bir bileşen ama altı durumu vardır; yanlış durum en sık
"reddedilen kullanıcıya tekrar sorma" hatasını üretir, o yüzden
durum geçişleri bu tabloda kilitlidir:

| Durum | Koşul | Kart |
|---|---|---|
| `hidden` | Destek yok / A-B anı gelmedi / soğuma sürüyor | Render edilmez |
| `offered` | A veya B anı, izin `default` | §5.2 kartı |
| `subscribed` | Abonelik var | Tek satır onay + kapatma kısayolu |
| `soft_declined` | Karta hayır | Render edilmez (30 gün) |
| `browser_denied` | İzin `denied` | Render edilmez; profil anahtarı yönerge gösterir |
| `ios_guide` | iOS + standalone değil | Ana-ekran metni (§5.5) |

`unsubscribed` (kullanıcı anahtardan kapattı) durumu `browser_denied`
değildir: izin `granted` kalabilir ama uygulama kartı bir daha
çıkarmaz (§5.3); profil anahtarı yeniden açabilir.

### 5.7 Destek tespiti

Kart öncesi: güvenli bağlam, `serviceWorker`, `PushManager`, `Notification`, `VITE_VAPID_PUBLIC_KEY`, native-değil. Biri yoksa özellik sessizce yoktur (hata kartı/yarım girişim yok).

---

## 6. Tetikleyiciler ve payload

### 6.1 Heartbeat: sunucu "bugün yapıldı mı"yı nasıl bilecek?

Sunucu günlük görev durumunu bilmez: defter istemcidedir, sunucu kopyası yalnız hesap XP toplamı (`src/lib/xpSync.ts:38-47`) ve cron onu okuyamaz (§1). Çözüm: uygulama açılışında istemci aboneliğe iki tarih bildirir (`POST /api/push/heartbeat`, fire-and-forget): `doneDay` (günlük ziyaret işaretlendiği gün; işaret noktası `applyDailyVisit`, `src/lib/xp.ts:285-304`) ve `lastSeenDay`. Kimlik: cihaz üçlüsü eşleşmesi veya hesap token'ı (§7.2).

Dürüst sınır: heartbeat istemci beyanıdır, sunucu doğrulayamaz. Bu yüzden bildirim metni sayıda dayanmaz ("7 günlük serin!" yazılmaz, §6.5); yanlış beyannın zararı yanlış hatırlatmadır, ödül/sıralama üretilmez (§9.2).

### 6.2 Tetikleyiciler

| # | Tetik | Koşul | Pencere | Faz |
|---|---|---|---|---|
| T1 | Seri-riski akşamı | `doneDay≠bugün` **ve** `lastSeenDay=dün` ve kayıt ≥1 gün eski | yerel 19:00–22:00 | ✅ MVP |
| T2 | Sabah hatırlatma | Abone, günün gönderimi yok | 09:00–11:00 | P2 |
| T3 | Yeni anket | Yeni poll | — | ❌ |
| T4 | Bölüm hatırlatma | Kullanıcı reminder'ı | bölüm −15dk | ayrı spek |

T1 neden MVP: kişisel (yalnız dün gelip bugün gelmeyene), 03 §5.7.2 sakin dilinde, `lastSeenDay=dün` şartı uyuyan aboneye nag'i engeller. T2 neden P2: herkese her gün gider, T1 ile çakışmada öncelik kararı ister, hafta-içi/sonu değeri eşitsiz. T3 neden yok: anket havuzu operasyon-bağımlı (boşsa kart gizli, 01 §4.5/`useDailyPoll.ts:19-22`) — bekçisiz tetik speke giremez, her gün = yağmur. T4 ayrı spek: eser adı payload'a sızma riski ve reminder desenine bağlanma ister (§9.2).

### 6.3 Tavan, sessiz saatler, TTL (sunucuda)

1. **Günde ≤1/abonelik:** gönderimden önce `SET push:sent:{subKey}:{yerelGün} 1 NX EX 129600` (36sa). Başarısızsa atla. Çakışan tetiklerde öncelik T1>T2 (P2'de kullanıcı tercihi).
2. **Sessiz saatler:** yerel 22:00–08:00 arası hiçbir tür gitmez; kaçırılan pencere ertesi güne taşınmaz.
3. **TTL:** T1 2 saat, T2 1 saat — eskimiş hatırlatma sonradan gösterilmez.
4. **Kill-switch:** `PUSH_ENABLED=0` her şeyi durdurur.

### 6.4 03 §7.7 ile uzlaşma

03 gürültülü nag'i reddedip "özet yalnız açıldığında" dedi. Bu spek onayı *daraltılmış* hâliyle ister: kanal yalnız opt-in ile açılır, tek türle başlar, tavan+sessiz saat sunucuda kilitli, kapatma tek dokunuş, dil suçlamasız (§6.5), uyuyana seslenilmez (§6.2). 01 E1'i 🔴 ve P0-1 işaretledi (`01:543-548`); ICS bölüm ritmine cevap verir, günlük alışkanlığa vermez. **Bu uzlaşma ürün onayı olmadan uygulanmaz** (§11 K2).

### 6.5 Payload, locale, deep-link

Şablonlar sunucuda sabittir (`src/lib/pushTemplates.ts`); istemci metin gönderemez (§9.2). Payload: `title/body` (locale şablon, sayı/kişi eseri yok; örn. tr başlık "Bugünün görevi seni bekliyor", gövde "Birkaç dakikalık oyun için uğra — günün görevi panelde duruyor."), `icon/badge` (`/icons/icon-192.png`, `icon-512.png`), `tag: anisync-{kind}-{yerelGün}`, `data.url`, `data.kind`. Locale abonelikte yazılır (`i18next.language`; tarayıcı dili 4 dil: tr/en/ja/fr — `src/i18n/locales/`), heartbeat ile güncellenir; bilinmeyen → `tr`.

Deep-link yalnız aynı-origin `/...` yolu (SW §8.1'de doğrular): T1/T2 → `/` (günün görevleri paneli ana sayfada, 03 D8), T3 → `/challenge` (`src/App.tsx:71`). Hedefe `?push_open={kind}` eklenir; uygulama bir kez okuyup `push_opened`e çevirir, sorguyu temizler. Kişisel parametre URL'e girmez.

### 6.6 Örnek gün izleri (uygunluğun elle doğrulaması)

| Senaryo | `doneDay` | `lastSeenDay` | 19:00'da T1? |
|---|---|---|---|
| Dün oynadı, bugün uygulamayı açmadı | dün | dün | ✅ gider |
| Dün oynadı, bugün sabah girdi | bugün | bugün | ❌ (görev işaretli) |
| Üç gündür yok | 3 gün önce | 3 gün önce | ❌ (uyuyan aboneye nag yok) |
| Yeni abone (bugün), hiç oynamadı | yok | bugün | ❌ (kayıt ≥1 gün şartı) |
| Dün girdi, bugün akşam girdi ama görev bitirmedi | dün | bugün | ❌ — dürüst sınır: `doneDay` istemci beyanıdır; kullanıcı ziyaret ettiği için heartbeat `lastSeenDay`'i günceller ama `doneDay` yalnızca günlük ziyaret işaretlenirse güncellenir. Bu senaryoda koşul `doneDay≠bugün` doğru kalır ama `lastSeenDay=dün` sağlamaz → gitmez. Kabul edilmiş kayıp: yanlış-pozitif yerine yanlış-negatif tercih edilir (nag korkusu < kaçırılan hatırlatma) |

Son satırdaki tercih ilkeseldir: 03 §7.7'nin ruhu, "kesin emin
olmadığın kullanıcıya seslenme"dir. Karşıt tercih (aynı akşam
giren ama görevi bitirmeyene de git) heartbeat'e görev-bitti
ayrımı ister ve P2'de `prefs` ile yeniden değerlendirilir.

---

## 7. Sunucu tarafı

### 7.1 Dosya deseni, build, kütüphane

Desen aynen: kaynak `server/api/push/*.ts` → `api/push/*.js`; `scripts/build-api.mjs:30-56` özyineli gezer, her `.ts` fonksiyon olur. Sonuç: **`server/api/` altında yardımcı dosya barındırılamaz**; ortak kod `src/lib/`'de yaşar (`refresh-news.ts:9` rssIngest importu deseni).

| Dosya | Rol |
|---|---|
| `src/lib/pushStore.ts` | Upstash REST: kayıt oku/yaz/sil, küme tarama, tavan kilidi, sayaçlar |
| `src/lib/pushTemplates.ts` | Şablonlar + saf uygunluk (`isDue`) fonksiyonu |
| `src/lib/pushServer.ts` | VAPID kurulumu, gönderim döngüsü, hata sınıflandırma |
| `server/api/push/subscribe.ts` | `POST` kaydet/güncelle |
| `server/api/push/unsubscribe.ts` | `POST` sil |
| `server/api/push/heartbeat.ts` | `POST` doneDay/lastSeenDay/locale/tz |
| `server/api/push/send-due.ts` | Cron gönderim turu |

Kütüphane: **`web-push` npm** (`dependencies`). VAPID+şifreleme referans uygulaması; elle ECDSA/şifreleme yazmak hata yüzeyi büyütür. FCM servis hesabı ister (kısıt dışı). Build: `packages:'external'` (`build-api.mjs:49`) → paket Vercel'de kurulur, `verify:api` kapısı yeni uçları da kapsar.

### 7.2 Uç sözleşmeleri

Ortak: ~2 KB gövde üst sınırı (`413`), `Cache-Control: no-store`, hata yalnız sabit kod. Kimlik iki yoldan: (i) **hesap** — Bearer Firebase ID token, `verifyFirebaseIdToken` (`verifyIdToken.ts:40-77`) ile doğrulanır; yanlışsa `401`, cihaz yoluna sessiz düşüş yok; (ii) **cihaz** — üçlü (`endpoint/keys`) kayıtla eşleşirse kabul, değilse `403`. Üçlüyü bilen zaten o cihazdadır.

| Uç | İş | Kural |
|---|---|---|
| `POST /api/push/subscribe` | Upsert + SET'e ekle; endpoint doğrula: `https:`, ≤512 kr, host allowlist (§9.2) | `push-subscribe` 10/saat/IP |
| `POST /api/push/unsubscribe` | Kayıt+SET girdisini sil | `push-unsubscribe` 20/saat/IP |
| `POST /api/push/heartbeat` | Tarih/locale/tz güncelle; kayıt yoksa `404` | `push-heartbeat` 60/gün/IP |
| `GET /api/push/send-due` | Cron turu; `CRON_SECRET` guard'ı (`refresh-news.ts:13-20`) | `push-cron` 6/dk |

Subscribe yanıtı, sunucudaki public key parmak izini (kısa hash) döner; istemci env key ile karşılaştırır — uyuşmazlık VAPID yanlış-eşleşmesini sessiz kalmadan yakalar (§10.2 risk).

Uç istek/yanıt özeti (sözleşme):

| Uç | İstek (özet) | Başarı | Hata kodları |
|---|---|---|---|
| subscribe | `subscription{endpoint,keys}`, `locale`, `tz`, ops. Bearer token | `200 {ok, vapidFingerprint}` | 401 yanlış token · 403 cihaz eşleşmez · 413 gövde · 422 endpoint geçersiz/allowlist dışı · 429 · 503 env yok |
| unsubscribe | Cihaz üçlüsü veya token | `200 {ok}` (kayıt yoksa da 200 — idempotent) | 401/403 · 429 · 503 |
| heartbeat | Üçlü/token + `doneDay,lastSeenDay,locale,tz` | `200 {ok}` | 404 kayıt yok · 422 tarih biçimi bozuk · 429 · 503 |
| send-due | Başlıkta `CRON_SECRET` | `200 {candidates,sent,stale,failed,skipped}` | 401 sır yanlış · 429 |

İdempotency notu: subscribe aynı endpoint ile tekrar çağrılsa
kayıt güncellenir, ikinci kayıt oluşmaz (`subKey` anahtarı bunu
yapısallaştırır); unsubscribe ikinci kez de `200` döner — istemci
ağ hatasında güvenle tekrar deneyebilir.

### 7.3 Cron ve gönderim turu

**Plan kısıtı dürüstçe:** Hobby günde bir cron (`README.md:132-133`). Uygunluk tz-duyarlı yazılırsa plan değişimi yalnız `vercel.json` satırıdır:

| Durum | Schedule | Kapsam |
|---|---|---|
| Hobby (bugün) | `0 16 * * *` = 19:00 TR (UTC+3 sabit) | T1 yalnız `Europe/Istanbul` abonelerine; öbür tz kayıt olur ama P1 tetik işlemez — sınır sürüm notunda yazılır (§11 K1) |
| Pro (P2) | `0 * * * *` saatlik | Her abone kendi yerel penceresinde |

Tur (`send-due`): env eksikse sessiz `200 {skipped}` (alarm gürültüsü yok, `push:stats`'a işlenir) → `SSCAN` ile parti (100) tarama, tur başına üst sınır (örn. 500; kalan ertesi tura — kayıt büyürse saatlik tur gereklilik olur) → kayıt başına `isDue` → `SET NX` tavan → 20'şerli `sendNotification` → sınıflandırma (§7.4) → özet log+`push:stats` (`candidates/sent/stale_410/failed/skipped`). Endpoint loglanmaz; yalnız subKey önekleri.

### 7.4 Hata sınıflandırma ve teslim raporlama

| Yanıt | Anlam | Eylem |
|---|---|---|
| 2xx | Servis kabul etti (gösterim garantisi değil) | `lastSent*` işle, `sent++` |
| 404/410 | Abonelik ölü | Kaydı+SET girdisini sil, `stale_410++` |
| 403 | VAPID uyuşmazlığı | Silme; `failed++`, özet görünür (rotasyon kesiminde eski kayıtlar böyle temizlenir) |
| 429 | Servis rate-limit | `Retry-After`'a saygı, o turda o servise ara; silme yok |
| 400 | Bozuk yük/anahtar | Karantina (`broken`), 3 turda sil |
| 5xx/ağ | Geçici | `failed++`, sonraki tur |

### 7.5 Temizlik

Ana temizlik 410'dır; ek süpürme cron'da: `exp` geçmiş + 180 gün heartbeat görmemiş kayıtlar silinir (§11 K6), sayı `pruned` sayacına işlenir. Silinen kayıt geri gelmez; yeniden abonelik kullanıcı eylemi ister.

### 7.6 Rate limit

`RATE_LIMITS` (`rateLimit.ts:44-53`) tablosuna yukarıdaki kurallar eklenir, her uç ilk satırda `enforceRateLimit` uygular (`refresh-news.ts:21` deseni). İstek limiti ile bildirim tavanı ayrıdır; ikisi de sunucudadır.

---

## 8. Frontend

### 8.1 Service worker'a ekleme (precache bozulmaz)

`sw.js` disiplini: `CACHE_NAME` v3→v4 (dosyanın kendi yorumu, `sw.js:3-4`), `PRECACHE_URLS` ve `fetch` değişmez. Eklenen iki dinleyici:

| Dinleyici | Davranış |
|---|---|
| `push` | Güvenli JSON parse; hatada jenerik `showNotification` (tarayıcı görünmez push'u cezalandırır); `tag` birleştirir; `waitUntil` ile bağlanır |
| `notificationclick` | `data.url` aynı-origin allowlist; açık istemci varsa `focus`+`postMessage(push-open,kind)`, yoksa `openWindow(url)` |

SW düz JS'tir (bundler dışı); otomatik SW testi desenlerde yok — kabul manuel senaryoyla kilitlenir (Ek B).

### 8.2 Kod haritası

| Dosya | Rol |
|---|---|
| `src/lib/push.ts` (yeni) | Destek tespiti, izin/abonelik durumu, subscribe/unsubscribe, heartbeat, kart kalıcılığı |
| `src/components/PushOptInCard.tsx` (yeni) | §5.2 kartı (satır-içi) |
| `src/components/PushSettings.tsx` (yeni) | Profil anahtarı + durum metinleri |
| `src/components/DailyQuestsPanel.tsx` | Kart yerleşimi (panel altı) |
| `src/pages/Profile.tsx` | Anahtar bölümü (rota private, `App.tsx:98`; misafir §11 K3) |
| Günlük ziyaret köprüsü (`XpBridge` deseni) | `applyDailyVisit` sonrası heartbeat (`xp.ts:285-304`) |
| `src/App.tsx` | `?push_open` okuma → `push_opened`; yeni rota yok |
| `src/main.tsx` | Değişmez (kayıt koşulları doğru: `:43-49`) |
| `public/sw.js` | §8.1 + cache v4 |
| `src/lib/analytics.ts` | `PUSH_EVENTS` (`PROGRESS_EVENTS` deseni `:83-101`) |
| i18n 4 dil, `.env.example`, `docs/observability.md` | Metinler, env satırları, uç/sayaç tablosu |

### 8.3 Abonelik akışı (istemci)

1. Açılışta desteklenirse `getSubscription()`; varsa heartbeat. İzin `granted` ama abonelik yoksa sessiz adaylık (rotasyon göçü buraya bağlanır).
2. Kart kabulü: izin → `subscribe({userVisibleOnly:true, applicationServerKey})` → `POST subscribe` → 2xx ise `push_opted_in`. Sunucu hatasında tarayıcı aboneliği geri alınır (`unsubscribe`), dürüst hata metni gösterilir, kart sonraki uygun ana döner.
3. Kapatma: önce sunucu sil, sonra tarayıcı iptal (sunucu kalırsa kullanıcı tekrar deneyebilir; ölü kayıt 410 ile düşer).
4. Native/dev/`PROD` dışı tamamen no-op.

### 8.4 UI: kart + profil anahtarı, zil değil

| Yüzey | Rol |
|---|---|
| Panel kartı | İlk opt-in (§5.1 anları); aboneyken tek satır onay + kapatma kısayolu |
| Profil | Kalıcı anahtar + durum: `denied`→tarayıcı yönergesi, iOS→ana-ekran metni, destek yoksa bölüm render edilmez |
| Zil simgesi | Değişmez (yayın hatırlatıcısı, 01:413-415); iki kavram tek simgede birleşmez |

Giriş yapınca mevcut cihaz kaydı yeni abonelik yaratmadan `uid` ile bağlanır (§7.2).

### 8.5 Hata durumları UI'da (sessiz yutma yok, korkutma da yok)

| Durum | Kullanıcıya gösterilen | Olay |
|---|---|---|
| Sunucu 503 (env yok) | Kart hiç çıkmaz (özellik yok sayılır) | yok |
| Subscribe 422/403 | "Bildirim şu an açılamadı, sonra tekrar dene" tek satır dürüst metin | `push_opted_in` yok |
| Tarayıcı `subscribe` throw | Aynı dürüst metin; kart A/B anında tekrar çıkabilir | yok |
| Heartbeat 404 | Hiçbir şey (kayıt zaten öldü; sonraki açılışta sessiz abonelik denenir) | yok |
| İzin sonradan tarayıcıdan kapatıldı | Profil anahtarı "tarayıcıda kapalı" durumuna düşer | yok (istemci durumu) |

Hiçbir hata durumunda uydurma başarı metni ("Bildirimler açık!")
yazılmaz; abonelik yalnız sunucu `200`'üyle başarılı sayılır
(§8.3 adım 2 geri-alma kuralı).

---

## 9. Güvenlik, kötüye kullanım, KVKK

### 9.1 Korumalar

| Risk | Koruma |
|---|---|
| Bildirim spam'i | Günde ≤1 `SET NX` kilidi, sessiz saatler, T1 "dün aktif" koşulu (§6) |
| Kullanıcı metni enjekte etme | Şablonlar sunucuda sabit; istemci başlık/gövde veremez |
| Incident anahtarı | `PUSH_ENABLED=0` tek env ile durdurur |
| Sahte kayıt/Forged istek | Endpoint host allowlist'i, gövde sınırı, rate-limit, hesapta token doğrulama (§7.2) |
| Başkasının kaydını silme | Cihaz üçlüsü eşleşmesi veya hesap token'ı |
| Kötü cron tetikleme | `CRON_SECRET` + rate-limit |
| Key sızıntısı | Private yalnız sunucu; rotasyon §4.3 |

### 9.2 Sahtecilik ve "payload'da kişisel veri yok"

Üçlüyü çalan biri `doneDay` oynatabilir — zararı yanlış hatırlatmadır (ödül yok, §6.1). Endpoint doğrulaması: `https:`, ≤512 kr, host allowlist'i (`*.googleapis.com`, `updates.push.services.mozilla.com`, `web.push.apple.com`, `*.notify.windows.com`); dışı reddedilir — kayıt genel POST relay'ine çevrilemez. **Kural:** şablonlara `uid`/ad/e-posta/eser adı/sayı giremez (push servisi yükü görür, kilit ekranı omuzdan okunur, minimizasyon ister); kod incelemesinde denetlenir, şablon testi kilitler. T4'ün ayrı spek istemesinin sebebi budur. Log: tam endpoint yok, subKey öneki + sayaçlar; hata raporlama mevcut PII-temizleme deseniyle (`docs/observability.md:71-75`) uyumlu.

### 9.3 KVKK

1. Endpoint+anahtarlar+opsiyonel `uid` kişisel veridir; amaç kullanıcının istediği hatırlatma.
2. `/privacy` aydınlatması (alanlar, AB bölgesi, Google/Mozilla/Apple işleyicileri, süre, iptal yolu) prod açılışının şartıdır.
3. Silme: iptal/410/180g ile kayıt düşer. Hesap silme talebi (`README.md:135` manuel kuyruğu) adımına "`uid`'li push kayıtları `push:subs:all` taranarak silinir" yazılır; "sildik" denmeden düşmüş olur.
4. Push izni analytics rızasından ayrıdır; biri diğerini açmaz. `push_opened` yalnız analytics `granted` ise ölçülür (§10.3).
5. IP düz saklanmaz, UA tam tutulmaz (§3.5).

### 9.4 Veri yaşam döngüsü (tek tablo)

| Olay | Upstash etkisi | İstemci etkisi |
|---|---|---|
| Abone ol | Kayıt+SET oluşur | `anisync_push_prompt=subscribed` |
| İptal | Kayıt+SET silinir | `unsubscribed` işareti, kart durur |
| 410 (tur) | Kayıt+SET silinir | Sonraki açılışta sessiz dönüşüm yok (izin hâlâ granted ise yeniden abone denenir, §8.3) |
| 180g hareketsizlik | Kayıt+SET süpürme (§7.5) | Kart yeniden çıkabilir (kullanıcı hâlâ abone sanabilir — profil anahtarı gerçek durumu gösterir) |
| Hesap silme talebi | `uid` eşleşen kayıtlar silinir (§9.3.3) | — |
| Kill-switch | Kayıtlar durur, gönderim durur | UI değişmez; açıldığında gönderim sürer |

Son satır özellikle: kill-switch bir **durdurma** anahtarıdır,
silme anahtarı değildir. Kalıcı kapatma kararı çıkarsa kayıtlar
ayrı bir temizlik turuyla (`PUSH_ENABLED=delete-all` benzeri,
bu spekin dışı) silinir; env tek başına kayıt silmez.

---

## 10. Fazlı uygulama planı

Disiplin 03 §8 ile aynı: kapsam / kabul / risk / dosyalar / ölçüm. Önceki faz kapanmadan sonraki başlamaz.

### 10.1 Faz 0 — önkoşullar (kod yok)

- [ ] VAPID sahibi tarafından üretilir, env'ler girilir (§4.1). [ ] Upstash env'lerinin Vercel'de **gerçekten** tanımlı olduğu doğrulanır (kod deseni hazır; prod durumu belgede kanıtlanamaz — `docs/observability.md:15` aynı belirsizliği yazar); yoksa özellik kapalı, kart yok. [ ] `CRON_SECRET` set doğrulanır. [ ] `/privacy` push metni onaylanır. [ ] §11 kararları K1/K2/K5 kapatılır.

### 10.2 Faz P1 — altyapı + tek tetikleyici (T1)

**Kapsam:** (1) `pushStore/pushTemplates/pushServer` + 4 uç + `web-push` + rate-limit kuralları; `build:api`/`verify:api` yeni `api/push/*.js`'i kapsar. (2) `vercel.json` cron (§7.3). (3) `sw.js` dinleyicileri + cache v4. (4) `push.ts`, kart, profil anahtarı, heartbeat kancası, `?push_open`. (5) `PUSH_EVENTS`, i18n, `.env.example`, `observability.md`.

**Kabul:** destek yokken UI izsiz ve sessiz; §5.2 iki aşaması ve §5.1 zamanlama testle kilitli; ret kalıcılığı §5.3; kayıt `locale/tz/doneDay` ile, hesapta `uid` bağlı; akşam turunda şartlı aboneye tek bildirim, aynı gün ikincisi kilitle engelli; 410 tur içinde silinir + `push:stats` özeti; tıklama doğru rotada, harici URL açılmaz; kopya 03 §5.7.3'ten geçer, şablon PII testi yeşil; rıza yokken `push_*` olayı yok; `npm run verify` yeşil.

**Geri alma planı:** P1 canlıda sorun çıkarırsa sıra: (1)
`PUSH_ENABLED=0` — gönderim anında durur, kayıtlar ve UI korunur;
(2) sorun sürerse Vercel env'lerinden `VITE_VAPID_PUBLIC_KEY`
kaldırılıp yeniden deploy — kart/anahtar kaybolur, mevcut
abonelikler artık beslenemez ve 410 ile kendiliğinden ölür;
(3) veri kaybı kabul edilen tek durumda `push:*` anahtarları
Upstash konsolundan silinir (geri dönüş yok, silme §9.4 ile aynı
prosedür). Geri alma, Firestore'a ve SW precache'ine dokunmaz;
uygulama kabuğu etkilenmez.

**Riskler:** Hobby tz sınırı (§7.3, belgelenir/gizlenmez). VAPID çift uyumsuzluğu sessiz abonelik hatası verebilir → subscribe yanıtındaki parmak-izi karşılaştırması (§7.2) P1'e dahildir. Eski sekmeler v3 SW ile kalır; `skipWaiting` (`sw.js:36-37`) bir sonraki yüklemede devreye girer, precache sabit olduğu için kabuk kırılmaz.

**Dosyalar:** §8.2 tablosundaki her şey + `package.json`(+lock), `api/push/*.js` (üretilen), `vercel.json`.

### 10.3 Faz P2 — zenginleştirme ve ölçüm

Her madde ayrıca onaylanır: T2 sabah türü + tür tercihleri (`prefs.kind`); Pro saatlik cron → tam tz (UTC+14/−10 gün testi); bildirim aksiyonları ("Görevlere git"/"Sonra", `mode` ile ölçülür, "Sonra" link açmaz); iOS rehber kartı iyileştirme; `push:stats` admin özeti tercihen yok (yüzey çoğaltma gerekçesiz — varsayılan log/sayaç).

| Olay | Tetik | Parametre |
|---|---|---|
| `push_prompt_shown` | Kart | `result=game_finish/streak_day/ios_not_installed` |
| `push_prompt_declined` | Red | `result=soft/browser_denied` |
| `push_opted_in` | Kayıt oluştu | `surface=panel/profile` |
| `push_opted_out` | Kullanıcı kapattı | `surface` |
| `push_opened` | Bildirimle açılış | `result=streak_risk`, `mode` |

**Dürüst boşluklar:** rıza vermeyenin sayıları GA'da yok (asıl sayı `push:stats`'ta, ayrı raporlanır); "gönderildi" ≠ "gösterildi" (§7.4); uydurma açılma oranı yazılmaz.

---

## 11. Açık kararlar (kullanıcıdan bekleyenler)

| # | Karar | Öneri | Alternatif |
|---|---|---|---|
| K1 | Hobby günlük mü, Pro saatlik mi? | P1 Hobby/TR ile başla; büyüme Pro'yu gerektirir | Başlangıçta Pro |
| K2 | MVP tetik + §7.7 uzlaşma onayı | T1 akşam (§6.2/6.4) | T2 sabah herkese |
| K3 | Misafir aboneliği | Serbest, cihaz tabanlı (§8.4) | Yalnız hesaplı |
| K4 | Saatler 19–22 akşam, 22–08 sessiz, 09:00 sabah | Varsayılanlar (§6) | P2'de kullanıcı tercihi |
| K5 | VAPID `mailto:` adresi | Deploy sahibi söyler | `https:` site adresi |
| K6 | Hareketsizlik silme | 180 gün (§7.5) | 90/365 |
| K7 | `uid` düz mü hash'li mi | Düz (silme eşleşmesi pratik, §9.3) | SHA-256 hash |
| K8 | Kart yerleşimi | Panel altı satır-içi | Modal (03 §3.1 ile çelişir) |

K1/K2/K5 kapanmadan Faz 0 bitmez; P1 onayı ayrıca verilir.

---

## Ek A — Olay şeması

`PUSH_EVENTS` sabiti `PROGRESS_EVENTS` deseninde (`analytics.ts:83-101`); parametreler allowlist içi (`:27-36`). Sunucu sayaçları GA4'e gitmez.

| Olay | Not |
|---|---|
| `push_prompt_shown` | Oturumda bir kez; `result`≤40 kr |
| `push_prompt_declined` | `soft`/`browser_denied` ayrışır |
| `push_opted_in` / `push_opted_out` | `surface` ile kaynak |
| `push_opened` | `?push_open` bir kez okunur; `result`=tür |

## Ek B — Test haritası

| Dosya | Kapsam |
|---|---|
| `src/lib/pushTemplates.test.ts` | tz sınırları (19:00/22:00), `doneDay/lastSeenDay`, sessiz saat, tavan anahtarı, şablonda PII yok |
| `src/lib/push.test.ts` | Destek dalları, soğuma+tavan, denied kalıcılığı |
| `src/lib/pushStore.test.ts` | Mock REST ile upsert/sil/`SET NX`; env yoksa fail-closed |
| Uç testleri (src/lib altında) | Host allowlist, kimlik ayrımı, heartbeat 404 |
| Manuel SW senaryosu | Gerçek cihaz: abone ol, kapat, tek test bildirimi (kabul turu), tıkla→doğru rota, offline regresyonsuz |
| i18n + `verify:api` (mevcut kapılar) | 4 dil paritesi; bayat `api/*.js` kapısı |

## Ek C — Env'ler

```
VITE_VAPID_PUBLIC_KEY="B..."        # istemci (build); generate-vapid-keys çıktısı
VAPID_PRIVATE_KEY="..."             # sunucu; asla VITE_ önekiyle
VAPID_SUBJECT="mailto:..."          # push servislerine iletişim
PUSH_ENABLED="1"                    # 0 = kill-switch
# mevcut: UPSTASH_REDIS_REST_URL/TOKEN, CRON_SECRET
```

---

*Salt-okunur tasarım: kod değişmedi, commit atılmadı, env girilmedi. §11 K2 (03 §7.7 uzlaşması) onayı yoksa kanal açılmaz.*
