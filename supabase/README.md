# FöyPlus — Supabase kurulumu

## 1. Proje
1. supabase.com → **New project** → ad `foyplus`, bölge **Frankfurt (eu-central-1)**.
2. **Authentication → Sign In / Providers → Email**: açık kalsın. **Allow new users to sign up**: **kapalı**.
3. **Authentication → Users → Add user → Create new user**: e-posta + şifre, "Auto confirm user" işaretli.
   Çalışan eklemek için aynı adımı tekrarlayın; çıkarmak için kullanıcıyı silin.
4. **Authentication → URL Configuration → Site URL**: uygulamanın adresi
   (ör. `https://mooringaa.github.io/foyplus/`). Şifre sıfırlama bağlantıları buraya döner.

## 2. Şema
**SQL Editor → New query** → `schema.sql` dosyasının tamamını yapıştır → **Run**.
Tabloları, satır düzeyinde güvenlik kurallarını ve canlı senkronu kurar. Tekrar çalıştırmak güvenlidir.

## 3. Uygulama ayarı
**Project Settings → API** → `Project URL` ve `anon` / publishable key'i `js/config.js`'e yazın.
Bu iki değer tarayıcıya açıktır, normaldir: verileri RLS kuralları ve giriş korur.
**service_role key'i hiçbir dosyaya yazmayın.**

## 4. Fiş okuma (isteğe bağlı)
Fotoğraftan fiş okumak için Claude API anahtarı gerekir (console.anthropic.com, kullandıkça ücretli).

```bash
brew install supabase/tap/supabase      # Supabase CLI
supabase login
supabase link --project-ref <proje-ref>  # Project Settings → General → Reference ID
supabase secrets set ANTHROPIC_API_KEY=sk-ant-...
supabase functions deploy read-receipt
```
Sonra `js/config.js` içinde `ai: true` yapın. Kurmazsanız fişler "Elle gir" ile eklenir.

## Güvenlik özeti
- Şifreler Supabase Auth'ta bcrypt hash'i olarak saklanır; uygulama şifreyi hiçbir yere yazmaz.
- Tüm trafik HTTPS; veritabanı diskte şifreli (Supabase varsayılanı).
- Kayıt olma kapalı → yalnızca panelden eklenen kullanıcılar girebilir.
- `anon` rolün tablolarda hiçbir yetkisi yok; okuma/yazma yalnızca `authenticated`.
- Claude API anahtarı yalnızca Edge Function'da (sunucu) durur.
- Her satırda `updated_at` / `updated_by`: kim ne zaman değiştirdi.

## 5. Online sipariş (Yemeksepeti, Getir, Trendyol Yemek)
Siparişler `online_orders` tablosuna düşer ve uygulamada **Paket** ekranında sesli uyarıyla görünür.
Kabul edince ürün eşleştirmesi yapılır, malzemeler stoktan düşer, satış ciroya "Online platform" ödemesi olarak girer.
Platform bağlı değilken **Paket → Deneme siparişi** ile akışı deneyebilirsiniz.

**Ortak ayar** (bir kez):
```bash
supabase secrets set DELIVERY_WEBHOOK_KEY=$(openssl rand -hex 24)   # anahtarı bir yere not edin
supabase secrets set DELIVERY_BUSINESS_ID=<işletme kimliği>          # SQL: select id, name from businesses;
supabase functions deploy delivery-webhook --no-verify-jwt
supabase functions deploy delivery-trendyol --no-verify-jwt
```

**Trendyol Yemek** — API anahtarını kendiniz alabilirsiniz:
1. partner.trendyol.com → sağ üstte mağaza adı → Hesap Bilgilerim → Entegrasyon Bilgileri: Satıcı ID, API Key, API Secret.
2. `supabase secrets set TRENDYOL_SELLER_ID=... TRENDYOL_API_KEY=... TRENDYOL_API_SECRET=... TRENDYOL_EXECUTOR_EMAIL=<panel e-postanız>`
3. Dakikada bir çalıştırma — SQL Editor'de (Database → Extensions'tan `pg_cron` ve `pg_net` açık olmalı):
```sql
select cron.schedule('trendyol-siparis', '* * * * *', $$
  select net.http_post(
    url := 'https://<proje-ref>.supabase.co/functions/v1/delivery-trendyol?k=<DELIVERY_WEBHOOK_KEY>',
    headers := '{"Content-Type":"application/json"}'::jsonb, body := '{}'::jsonb)
$$);
```
4. Edge Functions → delivery-trendyol → Logs: ilk çalıştırmada "trendyol örnek paket" satırını kontrol edin.
   Uç nokta adresi farklıysa `TRENDYOL_PACKAGES_URL` gizli değişkeniyle değiştirin (developers.tgoapps.com).

**Getir** ve **Yemeksepeti** — API erişimini platformdaki hesap yöneticiniz açar (POS entegrasyonu başvurusu).
Sipariş bildirim (webhook) adresi olarak şunları verin:
```
https://<proje-ref>.supabase.co/functions/v1/delivery-webhook?p=getir&k=<DELIVERY_WEBHOOK_KEY>
https://<proje-ref>.supabase.co/functions/v1/delivery-webhook?p=getir&e=cancel&k=<DELIVERY_WEBHOOK_KEY>      (iptal)
https://<proje-ref>.supabase.co/functions/v1/delivery-webhook?p=yemeksepeti&k=<DELIVERY_WEBHOOK_KEY>
```
**Entegratör** (tek API'den tüm platformlar) kullanırsanız `?p=generic` adresine şu biçimde POST ettirin:
```json
{ "platform": "getir", "extId": "A1B2", "code": "4821", "items": [{"name": "Latte", "qty": 2, "price": 120, "note": "şekersiz"}],
  "total": 240, "payment": "online", "delivery": "platform",
  "customer": {"name": "Ayşe", "phone": "05xx", "address": "…", "note": "zili çalmayın"} }
```
İptal için aynı adrese `{"platform":"getir","extId":"A1B2","status":"cancelled"}`.

> Getir, Yemeksepeti ve Trendyol alan eşlemeleri herkese açık dokümanlara göre yazıldı, gerçek hesapla denenmedi.
> Erişim açılınca ilk siparişi Logs'tan kontrol edin. Kabul/hazır durumunu platforma geri bildirme henüz yok:
> platform tabletinden/panelinden de onaylayın.
