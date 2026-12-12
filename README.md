# FöyPlus

Kafeler için adisyon, stok ve kârlılık uygulaması. Masaya +1 ile sipariş girin, reçeteden stok otomatik düşsün, hangi ürünün ne kazandırdığını görün. Android'de ve bilgisayarda aynı veriyle çalışır.

## Bölümler

| Bölüm | Ne yapar |
|---|---|
| **Masalar** | Masaya dokun, ürünlere +1 bas; satıra not ekle (şekersiz, az buzlu…). Sipariş bitince *Duraklat*, yeni ürün girince masa kendiliğinden devam eder. *Hesap al* ile tamamı, **ürün seçerek** ya da **kişi başı eşit** bölünmüş hesap alınır; ödeme nakit, kart ya da **nakit + kart** olabilir. Kalan ürünler masada açık kalır. |
| **KVKK** | Kart açarken aydınlatma metni gösterildiği ve (ayrı, isteğe bağlı) kampanya mesajı onayı kaydedilir. Kasada damga/ödül için müşterinin kart sayfasındaki her dakika değişen 4 haneli kod istenir (KVKK İlke Kararı 2026/266). "Seni özledik" yalnızca onay verenlere gider. Müşteri kart sayfasından izni kapatabilir ve kartını silebilir; 2 yıl kullanılmayan kart silinir. Ayarlar → Sadakat → KVKK'dan veri sorumlusu bilgileri girilir. Metin şablondur, hukukçuya gözden geçirtilmelidir. |
| **İkram ve fire** | Adisyonda satıra dokun → *İkram et*: ₺0 yazılır, maliyeti kâra yansır. Stok → *Fire kaydı*: malzeme ya da ürün, miktar, neden; stoktan düşer, "Fire" gideri olarak net kârdan çıkar. Analiz'de *İkram ve fire* bölümü, gün sonu mesajında ikram satırı. |
| **Kafe sayfası** | Ayarlar → Kafe sayfası: hakkımızda, adres, harita, telefon, Instagram, çalışma saatleri. `kafe.html?b=…` herkese açık: şu an açık mı, yol tarifi, menü, o anki happy hour, sadakat daveti, fotoğraflı öne çıkanlar. Paylaşım kartlarındaki QR buraya da yönlendirilebilir. |
| **Fişler ve Müşteriler** | *Fişler*: gün seç, ara, fişi aç, paylaş/kopyala; *Fişi iptal et* ciro ve kasadan çıkarır, isteğe bağlı malzemeleri stoğa ve damgaları karttan geri alır. Fotoğraftan eski fiş okuma bu sayfadaki düğmede. *Müşteriler*: sadakat kartları, arama, ödülü hazır olanlar, seni özledik listesi. |
| **Kısayollar** | Bilgisayarda `/` ürün ara, masa no + Enter masayı aç, `H` hesap al, `D` duraklat, `Esc` geri, `?` tüm liste. Kat planı düzenlenirken ok tuşları masayı taşır. |
| **Paylaşım kartları** | Menü → *Paylaşım kartı*: Instagram hikâyesi (9:16) ya da gönderi (4:5) görseli. Şablonlar: ürün tanıtımı, happy hour, sadakat kartı, menü, serbest metin; açık/koyu renk. Logo, kafe adı ve menüye giden QR kod her kartta. Telefonda *Paylaş* doğrudan Instagram/WhatsApp'a açar, bilgisayarda PNG iner. |
| **Alerjenler** | Menü → ürün düzenle → *Alerjenler*: Türk Gıda Kodeksi'ndeki 14 alerjen ve vegan/vejetaryen işaretleri. Reçetedeki malzemelerden öneri yapılır (ör. Süt). QR menüde ürünün altında "İçerir: …" olarak, sayfa sonunda bilgilendirme notuyla görünür. |
| **Fotoğraflar** | Menü → ürün düzenle → *Ürün fotoğrafı*: telefondan çek ya da seç; uygulama 600×600'e küçültüp yükler. Adisyon ekranında küçük, QR menüde büyük görünür. Ayarlar → İşletme bilgileri: *Logo* (üst bant, QR menü, müşteri kartı, gün sonu PDF'i) ve *Kapak fotoğrafı* (QR menünün üstü). Kategoriler adından otomatik simge alır; boş ekranlarda çizimler var. |
| **Kat planı** | Masalar → *Kat planı* görünümünde masalar kafedeki yerlerinde, canlı durumlarıyla görünür. *Planı düzenle* ile masaları sürükleyip yerleştir; masaya dokunup 12 masa tipinden birini seç (bistro, kare, yuvarlak, büyük yuvarlak, uzun, grup masası, kanepeli, köşe koltuk, bar tezgâhı, tabure…) ya da döndür; her alanın toplam kişi kapasitesi görünür; bar, kasa, giriş gibi etiketler ekle. Her alan (iç salon, bahçe 1, bahçe 2…) üstte ayrı bir sekmedir; *Masa sayısı* penceresinden alan ekleyip adını değiştir, masaları alanlara dokunarak dağıt ya da plandaki masaya dokunup alanını değiştir. *+ Masa* yeni masayı o alana ekler; masa numaraları değişmediği için basılı QR kodları çalışmaya devam eder. |
| **Menü** | Ürünler, satış fiyatları, reçeteler (ör. Latte = 200 ml süt + 18 g kahve + 1 bardak) ve varyantlar (ör. laktozsuz süt). |
| **Stok** | Malzemeler, paketli alım girişi (ör. 12 kutu süt), ortalama maliyet, sayım düzeltmesi, azalan stok uyarısı. |
| **QR menü** | Masadaki QR'ı okutan müşteri menüyü görür, isterse sipariş verir (not ekleyerek). Sipariş Paket ekranına ve masa kartına düşer, onaylanınca masanın adisyonuna eklenir. Ayarlar → QR menü: aç/kapat, QR kodlarını yazdır. |
| **Sakin saatler** | Analiz'de son 4 haftanın gün × saat ısı haritası; tekrar eden en sakin aralığı bulur ve tek dokunuşla happy hour kurar. |
| **Fiyatlandırma** | Hedef marj; marjı düşen ürün uyarısı (alım sonrası da); toplu fiyat güncelleme: % zam, ₺ ekle ya da hedef marja çek, yukarı yuvarlama, önizleme. |
| **Google yorumları** | QR menüde ve sipariş sonrasında "Bizi değerlendirin", yazdırılabilir yorum QR kartı, sadakat müşterilerine WhatsApp'tan yorum ricası. |
| **Satış kuralları** | Happy hour (gün/saat/kategori/% indirim, masada ve QR menüde otomatik), tükendi işareti (Masalar → "Tükendi işaretle", Menü; isteğe bağlı stoktan otomatik). |
| **Gün sonu raporu** | Kasa kapanınca rapor PDF olarak hazırlanır; kayıtlı 1–2 kişiye WhatsApp'tan tek dokunuşla gönderilir (Ayarlar → Gün sonu raporu). |
| **Paket** | Yemeksepeti, Getir ve Trendyol Yemek siparişleri sesli uyarıyla düşer; kabul edince menü ürünüyle eşleşir, stoktan düşer ve ciroya girer. Durum: yeni → hazırlanıyor → hazır → teslim. |
| **Sadakat** | Damga kartı: müşteri telefonuyla tanınır, seçili kategorilerdeki her ürün 1 damga; hedefe ulaşınca bir ürün bedava. Müşteriye kişisel kart bağlantısı (WhatsApp), arkadaşını getir (davet kodu, iki tarafa bonus damga), "seni özledik" hatırlatması. Ayarlar → Sadakat programı. |
| **Analiz** | Günlük / haftalık / aylık / yıllık ciro, brüt kâr, ürün bazında kârlılık, ödeme dağılımı, saatlik yoğunluk, giderler. |
| **Fişler** | Eski fişlerin fotoğrafını çek, Claude okusun, kontrol edip geçmiş sipariş olarak kaydet. |

## Nasıl hesaplar

- Bir ürün masaya eklendiğinde reçetesindeki malzemeler stoktan düşer; çıkarılırsa geri eklenir. Düşüm sunucuda **fark olarak** uygulanır (`adjust_stock`), böylece telefon ve bilgisayar aynı anda satış yapsa da stok bozulmaz.
- İnternet giderse girilen siparişler, hesaplar ve stok hareketleri cihazda bekler (üstteki noktada sayı görünür) ve bağlantı gelince ya da uygulama yeniden açılınca gönderilir.
- Her satır, eklendiği andaki satış fiyatını ve maliyetini saklar; analizler bu değerlerle yapılır.
- Alım girildiğinde malzemenin birim maliyeti **ağırlıklı ortalama** ile güncellenir:
  `yeni maliyet = (eldeki stok × eski maliyet + alınan miktar × alış birim fiyatı) / toplam stok`
- Fişten aktarılan geçmiş siparişler stoğu etkilemez; maliyetleri aktarım anındaki reçete maliyetinden hesaplanır.

## Kurulum

1. **Veritabanı:** `supabase/README.md` adımları — proje aç, `schema.sql`'i çalıştır (güncellemeden sonra da tekrar çalıştırın; güvenlidir), (varsa) `seed.sql` ile mevcut menüyü aktar, kullanıcıyı panelden ekle.
2. **Ayar:** `js/config.js` → Supabase Project URL + anon key.
3. **Yayın:** GitHub → repo **Settings → Pages → Source: Deploy from a branch → main / (root)**.
   Adres: `https://<kullanıcı>.github.io/foyplus/`
4. **Cihazlara kur:**
   - Android (Chrome): adresi aç → ⋮ → **Ana ekrana ekle / Uygulamayı yükle**
   - Mac (Safari): **Dosya → Dock'a Ekle** · Chrome: ⋮ → **Yayınla, kaydet ve paylaş → Sayfayı uygulama olarak yükle**

## Teknik

- Tek sayfa, derleme adımı yok: `index.html`, `css/app.css`, `js/*.js`
- Veritabanı ve giriş: **Supabase** (PostgreSQL + Auth). Şifreler bcrypt ile hash'lenir, kayıt olma kapalı, tüm tablolarda Row Level Security.
- Telefon ↔ bilgisayar canlı senkron: Supabase Realtime
- Fiş okuma: Supabase Edge Function → Claude API (anahtar sunucuda)
- Yüklenebilir web uygulaması (manifest + simgeler)

| Dosya | İçerik |
|---|---|
| `js/config.js` | Supabase adresi ve anon key |
| `js/auth.js` | Giriş, çıkış, şifre sıfırlama |
| `js/db-supabase.js` | Belge arayüzünü Supabase tablolarına bağlayan adaptör |
| `js/store.js` | Veri katmanı: dinleyiciler, yazma kuyruğu, reçete/maliyet hesapları |
| `js/app.js` | Kabuk: yönlendirme, alt sayfalar, onay penceresi |
| `js/tables.js` | Masalar ve sipariş ekranı |
| `js/floor.js` | Kat planı (masa yerleşimi, sürükle-bırak) |
| `js/media.js` | Fotoğraf seçme, küçültme, yükleme (ürün, logo, kapak) |
| `js/kvkk.js` | Kart kodu (dakikalık) ve aydınlatma metni şablonu |
| `js/waste.js` | Fire kaydı |
| `js/cafepage.js`, `kafe.html`, `js/kafe.js` | Kafe sayfası ayarları ve herkese açık sayfa |
| `js/records.js` | Fişler (satış fişleri, iptal) ve Müşteriler sayfaları |
| `js/keys.js` | Klavye kısayolları |
| `js/whatsnew.js` | Güncellemeden sonra bir kez çıkan Yenilikler penceresi |
| `js/share.js` | Paylaşım kartları (Instagram hikâyesi/gönderi görseli) |
| `js/allergens.js` | Alerjen listesi, reçeteden öneri, gösterim |
| `js/art.js` | Kategori simgeleri ve boş ekran çizimleri |
| `js/stock.js` | Menü, reçeteler, malzemeler ve alımlar |
| `js/analytics.js` | Analiz ve giderler |
| `js/receipts.js`, `js/ai.js` | Fiş fotoğrafından içe aktarma |
| `supabase/schema.sql` | Tablolar, güvenlik kuralları, realtime |
| `supabase/seed.sql` | Claude sürümünden taşınan menü, malzemeler, açık masa |
| `supabase/functions/read-receipt` | Fiş okuma sunucu fonksiyonu |
| `js/loyalty.js` | Sadakat programı (damga kartı) |
| `js/rules.js` | Happy hour ve otomatik tükendi ayarları |
| `js/quiet.js` | Sakin saatler ve happy hour önerisi |
| `js/pricing.js` | Hedef marj, marj uyarısı, toplu fiyat güncelleme |
| `js/review.js` | Google yorum isteme |
| `js/wareport.js` | Gün sonu raporu PDF'i ve WhatsApp gönderimi |
| `js/online.js` | Online siparişler (Paket ekranı), QR menü ayarları ve QR yazdırma |
| `qr.html`, `js/qr.js`, `css/qr.css` | Müşterinin gördüğü QR menü sayfası |
| `js/vendor/qrcode.js` | QR kod üretici (MIT, Kazuhiko Arase) |
| `supabase/functions/delivery-*` | Platform siparişlerini alan fonksiyonlar (bkz. supabase/README.md §5) |
