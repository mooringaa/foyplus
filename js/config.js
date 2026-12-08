/* FöyPlus — Supabase bağlantı ayarları
 * Supabase paneli → Project Settings → API
 *   url:  Project URL
 *   key:  anon / publishable key (tarayıcıya açık olması normaldir; erişimi RLS kuralları korur)
 * service_role key'i ASLA buraya yazmayın.
 *
 * ai: fiş okuma için "read-receipt" Edge Function'ı kurduysanız true yapın (bkz. supabase/README.md).
 */
window.FOY_CONFIG = {
  url: '',
  key: '',
  ai: false,
};
