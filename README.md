# FöyPlus

Kafeler için adisyon, stok ve kârlılık uygulaması. Masaya +1 ile sipariş girin, reçeteden stok otomatik düşsün, hangi ürünün ne kazandırdığını görün. Android'de ve bilgisayarda aynı veriyle çalışır.

## Bölümler

| Bölüm | Ne yapar |
|---|---|
| **Masalar** | Masaya dokun, ürünlere +1 bas. Sipariş bitince *Duraklat*, yeni ürün girince masa kendiliğinden devam eder. *Hesap al* ile nakit/kart seçilir, fiş kaydedilir. |
| **Menü** | Ürünler, satış fiyatları, reçeteler (ör. Latte = 200 ml süt + 18 g kahve + 1 bardak) ve varyantlar (ör. laktozsuz süt). |
| **Stok** | Malzemeler, paketli alım girişi (ör. 12 kutu süt), ortalama maliyet, sayım düzeltmesi, azalan stok uyarısı. |
| **Analiz** | Günlük / haftalık / aylık / yıllık ciro, brüt kâr, ürün bazında kârlılık, ödeme dağılımı, saatlik yoğunluk, giderler. |
| **Fişler** | Eski fişlerin fotoğrafını çek, Claude okusun, kontrol edip geçmiş sipariş olarak kaydet. |

## Nasıl hesaplar

- Bir ürün masaya eklendiğinde reçetesindeki malzemeler stoktan düşer; çıkarılırsa geri eklenir.
- Her satır, eklendiği andaki satış fiyatını ve maliyetini saklar; analizler bu değerlerle yapılır.
- Alım girildiğinde malzemenin birim maliyeti **ağırlıklı ortalama** ile güncellenir:
  `yeni maliyet = (eldeki stok × eski maliyet + alınan miktar × alış birim fiyatı) / toplam stok`
- Fişten aktarılan geçmiş siparişler stoğu etkilemez; maliyetleri aktarım anındaki reçete maliyetinden hesaplanır.

## Teknik

- Tek sayfa, derleme adımı yok: `index.html`, `css/app.css`, `js/*.js`
- Veriler Claude artifact veritabanında (`db` yeteneği) — cihazlar arası anlık senkron
- Fiş okuma: `sample` yeteneği (görsel destekli)

| Dosya | İçerik |
|---|---|
| `js/store.js` | Veri katmanı: dinleyiciler, yazma kuyruğu, reçete/maliyet hesapları |
| `js/app.js` | Kabuk: yönlendirme, alt sayfalar, onay penceresi |
| `js/tables.js` | Masalar ve sipariş ekranı |
| `js/stock.js` | Menü, reçeteler, malzemeler ve alımlar |
| `js/analytics.js` | Analiz ve giderler |
| `js/receipts.js` | Fiş fotoğrafından içe aktarma |
