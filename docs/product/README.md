# Ürün analizi — neden gelinir, neden kalınır, nasıl tutarız?

*Üç bağımsız denetim belgesinin birleşik özeti. Kod değişmedi; uygulama,
alttaki Faz 1 onayı verildikten sonra yapılacak.*

**Durum (7 Aralık 2026):** Faz 1, Faz 2 ve Faz 3 uygulandı ve canlıda
(`e554f82`, `d6815cc`, `fb25103`). Sıradaki: geri çağırma kanalı tasarımı
(`04-push-recall-design.md` — onay bekliyor) ve küçük tamamlama işleri
(topluluk halkası bağlandı, kimlik tek kaynağa taşındı).

| Belge | Soru | Öne çıkan cevap |
| --- | --- | --- |
| [01 Ürün denetimi](./01-product-audit.md) | İnsanlar neden gelir/kalır? | Gelir: günlük oyunlar (DLE, günün şarkısı), yayın takvimi+hatırlatıcı, topluluk. Kalır: yalnız liste takibi güçlü; günlük oyun havuzları kendini yenilemediği için tükeniyor. En zayıf halka: **geri çağırma kanalı yok** (push/e-posta yok, bildirim yalnız uygulama açıkken). |
| [02 Oynanış envanteri](./02-gamification-inventory.md) | Mevcut ilerleme sistemleri nasıl bağlı? | **Dört ayrı "XP" görünümlü sayı** aynı sayfada farklı toplamlar gösteriyor; XP'nin harcanacağı sink yok (tek karşılık ≥500 XP oda ayrıcalığı); hiçbir seride dondurma yok; üç farklı gün tanımı (yerel/UTC/TR). |
| [03 Kalıcılık tasarımı](./03-retention-flow-design.md) | AoE tarzı akış nasıl kurulur? | Kampanya→Keşif Seferi, Tech Tree→Tür Ustalığı, Uygarlık→DNA kimliği, Harita→keşif matrisi, Sezon→3 aylık yolculuk. Dark-pattern'ler (zorunlu seri baskısı, loot-box, FOMO cezası) gerekçeli reddedildi; "kaçırılan günde ceza yok" bağlayıcı ilke. |

## Birleşik teşhis

Site bugün bir **içerik + mini oyunlar** koleksiyonu; tek güçlü kalıcılık
çekirdeği liste takibi. Geri dönüşü sağlayan günlük içerik var ama:

1. **Dağınık ödül ekonomisi:** Dört farklı XP/karma defteri, üç farklı gün
   tanımı, XP'nin harcanacağı yer yok.
2. **Birleşik hedef yok:** Kullanıcı bugün ne yapacağını tek panelden görmüyor;
   günlük modallar sırayla ve birbirinden bağımsız açılıyor.
3. **Kırılgan seriler:** Dondurma/grace yok; bir gün kaçırmak motivasyonu siliyor.
4. **Geri çağırma yok:** Uygulama kapalıyken kullanıcıya ulaşan hiçbir kanal yok.
5. **Ölçüm eksik:** İlerleme olaylarının (XP, seviye, seri, rozet) hiçbiri GA4'e
   gitmiyor; D1/D7 kohort hesabı yok (cihaz-gün sayacı var).

## Önerilen akış (03'ten özet)

**Çekirdek döngü:** Günün Görevleri paneli → görevler (anket/meydan okuma/quiz)
→ XP (tek defter) → Tür Ustalığı + Keşif Seferi ilerlemesi → DNA kimliği/rozet
→ ertesi gün yeni görevler. Haftalık meydan okuma ve sezon yolculuğu üst katman.

- **Faz 1 — Birleştirme (yeni koleksiyon yok):** XP defterlerinin tek kayda
  indirilmesi, üç gün tanımının tek kaynağa inmesi, Günün Görevleri paneli,
  seri dondurma (ayda 1 hak), ilerleme olaylarının ölçümü.
- **Faz 2 — Seferler + ustalık + harita:** Tür/era seferleri, ustalık ağacı,
  keşif matrisi; ilerleme mevcut `users/{uid}/customData/retention` deseninde.
- **Faz 3 — Sezon + sosyal:** 3 aylık sezon yolculuğu (mevsimsel ambiyansla
  kesişim), sosyal hedefler; herkese açık kimlik alanları ayrı kural onayı ister.

## Onay bekleyen kararlar (03 §9.1'den)

1. Seri dondurma hakkı: ayda 1 mi, kazanımla mı (örn. her 7 günde 1)?
2. XP tek defterde birleşirken geçmiş havuzlar nasıl taşınır (hepsi ana deftere mi)?
3. Keşif Seferi içeriklerinin kaynağı: elle kürasyon mu, AniList verisinden
   otomatik üretim mi (kalite denetimi)?
4. Sezon yolculuğu ödülleri yalnız kozmetik mi (rozet/tema) — ücretli hızlandırma yok ilkesiyle.
5. Push/e-posta geri çağırma kanalı Faz 1'e girsin mi (yeni altyapı + izin tasarımı)?

*Uygulama, Faz 1 onayı verildikten sonra bölümler sırasıyla yapılacaktır.*
