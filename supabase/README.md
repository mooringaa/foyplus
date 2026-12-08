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
