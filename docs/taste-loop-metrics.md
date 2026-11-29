# Zevk döngüsü ölçümü (P3)

Bu doküman `zevk seçimi → öneri → ortak zevkli üye → geri bildirim` döngüsünün
hangi gerçek kullanıcı eylemlerinin ölçüldüğünü tarif eder.

## Kurallar

- Olaylar yalnızca `VITE_GA4_ID` tanımlıysa ve kullanıcı analiz rızası verdiyse gönderilir.
- Başlık, UID, e-posta, serbest metin veya profil içeriği gönderilmez.
- Parametreler `src/lib/analytics.ts` içindeki allowlist ile sınırlıdır.
- Rıza yoksa olaylar tamamen no-op'tur; yerel sayaç veya tahmini oran üretilmez.

## Olaylar

| Olay | Tetikleyici | Parametreler |
| --- | --- | --- |
| `taste_saved` | Onboarding, DNA anketi veya profil tür kaydı | `surface`, `count`, `result` |
| `recommendation_opened` | Günün önerisinde detay/tartışma açılması | `surface`, `source`, `result` |
| `recommendation_added` | Öneriden listeye ekleme | `surface`, `source`, `result`, `count` |
| `taste_match_opened` | Ortak tür eşleşmesinden profil açılması | `surface`, `source`, `count`, `result` |
| `taste_feedback` | Listede durum veya puan güncellemesi | `surface`, `mode`, `result`, `count` |

`source` değerleri `taste`, `trending`, `popular`, `ai`, `curated` veya
`shared_genre` olabilir; öneri kaynağını gösterir, başarı iddiası taşımaz.

## Yorumlama

- `taste_saved → recommendation_added`: seçilen zevkin öneriye dönüşüp dönüşmediği.
- `recommendation_opened → taste_feedback`: önerinin incelenip listede puan/durumla geri beslenip beslenmediği.
- `taste_match_opened`: ortak zevk profillerinin gerçekten ziyaret edilip edilmediği.

Sayılar tarayıcı ve rıza bazlıdır; rıza geri alınırsa yeni olay gönderilmez.
`VITE_GA4_ID` olmadan hiçbir olay ağa çıkmaz.
