# UI/UX denetimleri — durum özeti

*Üç tasarım ajanının denetimleri ve güvenli düzeltmeleri. Kod değişiklikleri
uygulandı; büyük redesign işleri aşağıdaki borç listesinde bekliyor.*

| Belge | Kapsam | Öne çıkan sonuç |
| --- | --- | --- |
| [01 Tasarım sistemi](./01-design-system-audit.md) | Tokenlar, desenler, tema | Palet aslında disiplinli (%90 üç aile); 130 öğe ortak sınıflara çekildi (`.neo-surface-*`, `.neo-eyebrow`, mikro gölgeler). Açık tema (`data-time-theme=light`) pratikte çalışmıyor — gövde çevirimi ürün kararı ister. |
| [02 Sayfa UX](./02-page-ux-audit.md) | Home/Discover/Profile/Lists/MyList/Online/Legal | Discover'a h1, mobil 44px hedefleri, iskelet/boş durum tutarlılığı düzeltildi. En kritik 5 borç: Home hiyerarşisi, Discover sonsuz akışı, MyList kart hedefleri, Lists kaydırma kutuları, ortak iskelet standardı. |
| [03 Etkileşim + mobil](./03-interaction-motion-mobile.md) | Hareket, alt nav, sheet, mobil başlık | **`MotionConfig reducedMotion="user"` eklendi** — JS animasyonları da artık OS tercihine uyuyor (önceki en büyük hareket açığı kapandı). Alt nav 320px taşması ve çift kaydırma giderildi. |

## Genel hüküm

Site, neo-brutalist kimliği olan, tutarlı görünümlü ama **yerinde monte edilmiş**
bir desenler bütünü: ortak buton/kart bileşeni yok, her sayfa kendi varyasyonunu
taşıyor. Bu turda tekrarlanan 130 öğe ortak sınıflara çekildi; gerisi (buton
bileşeni, çip gövdesi, bölüm başlığı) görsel karar gerektirdiği için bilinçli
bırakıldı — bkz. 01 §9.

## Kalan UX borçları (öncelik sırasıyla)

1. **Açık tema çevirimi** — `data-time-theme=light` gövdeyi çevirmeden çalışmıyor;
   çevirmek `text-white` başlıkları görünmez yapacağı için ürün kararı + toplu
   tarama ister (01 T1).
2. **Home ilk-ekran hiyerarşisi** — ana eylem (gönderi) mobilde widget şeridi ve
   OnlineNow arkasında; sidebar `h2` enflasyonu.
3. **Discover sonsuz akışı** — 9 bölüm tek akış; bölüm gezgini/atlanabilirlik yok.
4. **MyList kart içi dokunma hedefleri** — yoğunluk nedeniyle 32px'de kaldı;
   kart mimarisi değişikliği gerekir.
5. **Ortak iskelet/boş-durum standardı** — sayfalar arası görünüm farkı sürüyor.
6. **Modal geçiş token'ı + toast kuyruğu/süresi** — geçişler standarda bağlanabilir.
7. **PWA kurulum rehberi + iOS splash** — manifest sağlıklı, `beforeinstallprompt` akışı yok.
8. **9px/neutral-500 kontrastı** — AA altında kalan mikro metinler toplu yükseltme ister.

*Bu tur dokunulanlar: index.css token sınıfları, 54 dosyada className çekmeleri,
7 sayfada UX düzeltmeleri, Layout mobil etkileşimleri, MotionConfig.*
