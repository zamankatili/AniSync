# Tüm-sistem analizi — 6 boyutlu denetim (Aralık 2026)

*Yöntem: 6 bağımsız denetim ajanı, salt-okunur, kanıt dosya:satır ile. Kod değişmedi;
bu klasör bulguların ve önceliklendirilmiş yol haritasının kaydıdır.*

## Boyut özeti

| # | Boyut | Belge | En ağır bulgu | Güçlü yan |
| --- | --- | --- | --- | --- |
| 1 | Mimari + kod kalitesi | [01](./01-architecture-code-quality.md) | AppStore 1.020 satır, `useMemo` yok; store persist deseni tutarsız | Tek ölü dosya; `@ts-ignore` 0; tsc temiz |
| 2 | Güvenlik + gizlilik | [02](./02-security-privacy.md) | `users read: if true` toplu sızıntı; polls/ratings istemci beyanına güveniyor | Rol/ban kilidi, ±1 deseni, emülatör testleri |
| 3 | Performans | [03](./03-performance.md) | **P-01:** `cn()` zinciri 425 KB recharts'ı her sayfaya çekiyor (~123 KB gzip) | Rota lazy %100, rota-içi LazyMount desenleri |
| 4 | Erişilebilirlik + i18n | [04](./04-accessibility-i18n.md) | `formatRelativeTime` Türkçe-sabit (6 bileşen); 24 yetim label; dialog kapsamı %76 | Dialog sözleşmesi, 44px standardı, tam locale paritesi |
| 5 | Ürün dürüstlüğü | [05](./05-product-honesty-dead-features.md) | Seed anket "50" iddiası yanlış (62 kayıt, 8 tekrar); çelişen CANLI etiketleri | Presence "yaklaşık" etiketi, rota↔menü tek kaynak |
| 6 | Test + CI + operasyon | [06](./06-tests-ci-operations.md) | GlobalChat/AppStore/AdminPage testsiz; FIREBASE_TOKEN tek hata noktası | Rules emülatör kapısı, `verify:api` tazelik kapısı |

Ölçülen taban: **588 birim testi (55 dosya) + 35 kurallı testi yeşil**, ilk yükleme
~848 KB gzip (EN), `verify` zinciri çalışır durumda.

## Önceliklendirilmiş yol haritası

### P0 — hızlı kazanımlar (küçük değişiklik, yüksek etki)

| # | İş | Kaynak |
| --- | --- | --- |
| P0-1 | Charts chunk'ının entry zincirinden çıkarılması (`manualChunks` düzeltmesi; ~123 KB gzip kazanç) | B3 P-01 |
| P0-2 | `namedLists` verisinin çıkışta temizlenmemesi (paylaşılan cihaz sızıntısı; tek satır) | B2 |
| P0-3 | `formatRelativeTime`'ın locale-duyarlı yapılması (utils; 6 bileşen EN/JA/FR'de Türkçe görüyor) | B4 |
| P0-4 | Seed anket sayısı dürüstlüğü ("50 anket" → gerçek sayı ya da dedupe) + TodayAiring çelişen rozetleri | B5 |
| P0-5 | Auth formu label ilişkileri + yetim label'ların bağlanması (örneklem) | B4 |
| P0-6 | README/doküman bayatlıkları (test sayısı 588/55, weather-theme spek durumu, `.env.example` farkları) | B6, B5 |

### P1 — yapısal iyileştirmeler

| # | İş | Kaynak |
| --- | --- | --- |
| P1-1 | AppStore değerinin memoize edilmesi + selector göçü (53 tüketim noktası; render fırtınası) | B1, B3 P-04 |
| P1-2 | GlobalChat tohum taramasının yalnız özet yokken çalışması (oturumda 200 mesaj okumayı kaldır) | B3 P-06 |
| P1-3 | `users` okuma tasarımı: herkese açık profil alanlarının ayrılması (alan düzeyi okuma Firestore'da mümkün değil; `usersPublic` alt koleksiyonu tasarımı) | B2 G-01 |
| P1-4 | Poll oyları + `animeRatings` özetinde delta doğrulaması (kısmi mitigasyon; tam çözüm sunucu transaction ister — karar gerekir) | B2 G-02/G-03 |
| P1-5 | Kalan diyalog yüzeylerinin sözleşmeye alınması (Layout mobil çekmece, RoomQueuePanel, AdminPage modalı, 3 sahte modal) | B4 |
| P1-6 | Entry chunk'ının şişkinliği: Layout'taki tüm modalların lazy mount'u | B3 P-02 |
| P1-7 | ESLint kapısının dişlendirilmesi (warn → error ratchet'i) + kritik bileşen testleri (GlobalChat, AppStore auth, AdminPage) | B6, B1 |

### P2 — temizlik ve derinleşme

- Ölü kod/anahtar temizliği: ~249 kullanılmayan export, ~200 referanssız i18n anahtarı, 22 tek-geçişli export (B1, B4, B5)
- CSP başlığı eklenmesi (etki analizi B2'de), GA4 rıza geri çekme akışı
- Presence (gerçek katılımcı) sistemi tasarımı — sahte sayaç yerine (B5, B6)
- Gözlemlenebilirlik: `captureError` kapsamı, `/api/health`, alarm (B6)
- `master:main` çift-dal deseninin sadeleştirilmesi (B6)

## Karar gerektirenler

1. **P1-3 `users` okuma tasarımı:** Alan düzeyi filtreden yoksun Firestore'da gerçek
   çözüm veri modelini bölmek (public profil alt koleksiyonu + göç). Tasarım onayı ister.
2. **P1-4 oy/puan bütünlüğü:** İstemci beyanına güvenin tam çözümü sunucu tarafı
   (service account) gerektirir — şu an makinede yok. Kısmi kural mitigasyonu mu,
   sunucu kararı mı?
3. **FIREBASE_TOKEN:** Kullanıcı eylemi (`firebase login:ci` → repo secret). Olmadan
   kural otomasyonu manuel CLI ile sürer (bugüne kadar sorun çıkarmadı).

*Bu rapor salt denetim çıktısıdır; düzeltmeler onaylanan dalga sırasıyla yapılacaktır.*
