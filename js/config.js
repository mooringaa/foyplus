/* FöyPlus — Supabase bağlantı ayarları
 * Supabase paneli → Project Settings → API
 *   url:  Project URL
 *   key:  anon / publishable key (tarayıcıya açık olması normaldir; erişimi RLS kuralları korur)
 * service_role key'i ASLA buraya yazmayın.
 *
 * url boş bırakılırsa uygulama PROTOTİP MODUNDA açılır (js/db-demo.js): veriler yalnızca o tarayıcıda durur.
 *
 * ai: fiş okuma için "read-receipt" Edge Function'ı kurduysanız true yapın (bkz. supabase/README.md).
 */
window.FOY_CONFIG = {
  url: 'https://izxdgkweehhvqjzhdmnr.supabase.co',
  key: 'sb_publishable_eDAv_h7q58sYEpQVBaG5EQ__EdJ2ICf',
  ai: false,
};
