/* FöyPlus — temalar
 * <head> içinde, sayfa çizilmeden önce yüklenir: renk yanıp sönmesi olmaz.
 * Seçim bu cihazda (localStorage) ve hesapta (Supabase user_metadata.theme) saklanır;
 * aynı hesapla açılan diğer cihazlar da aynı temaya geçer.
 * Tema seçilmemişse Latte açılır; 'auto' seçilirse cihazın açık/koyu ayarı izlenir.
 */
/* Yükleme penceresi olayı sayfa açılır açılmaz gelebilir: burada (head) yakalanır, install.js kullanır */
addEventListener('beforeinstallprompt', e => { e.preventDefault(); window.__foyBip = e; });

window.Theme = (() => {
  const THEMES = {
    latte:    { label: 'Latte',    desc: 'Açık kahve tonları, karamel vurgular', dark: false, band: '#f1e3d1', bg: '#fbf7f2', panel: '#f3e9dd', accent: '#e0a458', ink: '#3b2618' },
    espresso: { label: 'Espresso', desc: 'Klasik koyu kahve bant, krema vurgular', dark: false, band: '#2b1b14', bg: '#ffffff', panel: '#f5f2ee', accent: '#f0b429', ink: '#1d1410' },
    adacayi:  { label: 'Adaçayı',  desc: 'Yumuşak yeşil, sakin ve ferah',       dark: false, band: '#2f4a3a', bg: '#fbfcf9', panel: '#eef2ea', accent: '#e0b04a', ink: '#17221b' },
    lacivert: { label: 'Lacivert', desc: 'Koyu mavi, turuncu vurgular',         dark: false, band: '#1d2c4c', bg: '#fbfcfe', panel: '#eef1f7', accent: '#f2994a', ink: '#141b2b' },
    gece:     { label: 'Gece',     desc: 'Koyu tema; akşam servisinde göz yormaz', dark: true, band: '#1c1c1e', bg: '#121212', panel: '#26262a', accent: '#f0b429', ink: '#f2f2f3' },
  };
  const KEY = 'foyplus-theme', DEFAULT = 'latte';
  let current = null;
  try { current = localStorage.getItem(KEY); } catch { }
  if (!current || (current !== 'auto' && !THEMES[current])) current = DEFAULT;

  function apply(k) {
    const r = document.documentElement, t = THEMES[k];
    if (!t) { delete r.dataset.skin; delete r.dataset.theme; current = 'auto'; }   // cihaz ayarını izle
    else { r.dataset.skin = k; r.dataset.theme = t.dark ? 'dark' : 'light'; current = k; }
    const m = document.querySelector('meta[name=theme-color]');
    if (m) m.content = t ? t.band : '#f1e3d1';
  }
  apply(current);

  /* kullanıcı seçimi: cihaza ve (girişliyse) hesaba yaz */
  async function set(k) {
    apply(k);
    try { localStorage.setItem(KEY, k || 'auto'); } catch { }
    try { await window.FOY_SB?.auth.updateUser({ data: { theme: k || 'auto' } }); } catch { }
  }
  /* girişten sonra hesaptaki tercihi uygula */
  function fromUser(u) {
    const k = u?.user_metadata?.theme;
    if (k && (THEMES[k] || k === 'auto') && k !== current) { apply(k === 'auto' ? null : k); try { localStorage.setItem(KEY, k); } catch { } }
  }
  return { THEMES, apply, set, fromUser, get current() { return current; } };
})();
