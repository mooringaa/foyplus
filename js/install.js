/* FöyPlus — "Uygulamayı yükle" yönlendirmesi
 * Kullanıcının cihazını ve tarayıcısını anlar, ona uygun yolu gösterir:
 *  - Destekleyen tarayıcılarda (Android Chrome/Edge/Samsung/Opera, bilgisayarda Chrome/Edge) tek dokunuşla sistem penceresi
 *  - iPhone/iPad: Paylaş → Ana Ekrana Ekle   · Mac Safari: Dosya → Dock'a Ekle   · Android Firefox: ⋮ → Yükle
 *  - Instagram/WhatsApp gibi uygulama içi tarayıcılar: önce gerçek tarayıcıda aç
 * Uygulama zaten yüklüyse (yüklü uygulamanın içinden açıldıysa) hiçbir şey gösterilmez.
 * Masalar'daki kart "Daha sonra" ile 7 gün, "Bir daha gösterme" ile kalıcı olarak gizlenir; Ayarlar'daki satır hep durur.
 */
window.Install = (() => {
  const KEY = 'foyplus-install';
  const ua = navigator.userAgent;
  const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  const android = /Android/.test(ua);
  const mobile = ios || android;
  const inApp = /FBAN|FBAV|FB_IAB|Instagram|WhatsApp|Line\/|Twitter|TikTok|musical_ly|Snapchat|; wv\)/.test(ua);
  const firefox = /Firefox\/|FxiOS/.test(ua);
  const samsung = /SamsungBrowser/.test(ua);
  const macSafari = !ios && /Macintosh/.test(ua) && /Safari\//.test(ua) && !/Chrome|Chromium|CriOS|Edg|OPR|Firefox/.test(ua);
  const standalone = () => matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: window-controls-overlay)').matches || navigator.standalone === true;

  let bip = window.__foyBip || null;              // beforeinstallprompt (theme.js <head>'de erkenden yakalar)
  let installed = false;
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); bip = e; refresh(); });
  addEventListener('appinstalled', () => { installed = true; bip = null; window.Store?.toast('FöyPlus yüklendi — ana ekranınızdan açabilirsiniz'); refresh(); });

  /* hangi yol? */
  function mode() {
    if (installed || standalone()) return 'installed';
    if (inApp) return 'inapp';
    if (bip) return 'prompt';
    if (ios) return 'ios';
    if (android && firefox) return 'android-firefox';
    if (android && samsung) return 'android-samsung';
    if (android) return 'android-menu';
    if (macSafari) return 'mac-safari';
    if (firefox) return 'unsupported';
    return 'desktop-menu';                        // Chrome/Edge: yükleme penceresi henüz hazır değil ya da zaten yüklü
  }

  const ic = {
    share: '<svg class="ins-ic" viewBox="0 0 24 24" aria-label="Paylaş simgesi"><path d="M12 3v12 M8 7l4-4 4 4 M5 11v9h14v-9"/></svg>',
    plus: '<svg class="ins-ic" viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="3"/><path d="M12 8v8 M8 12h8"/></svg>',
    dots: '<span class="ins-key" aria-label="üç nokta menüsü">⋮</span>',
    burger: '<span class="ins-key" aria-label="menü">≡</span>',
    app: '<svg class="ins-app" viewBox="0 0 512 512" aria-hidden="true"><rect width="512" height="512" rx="112" fill="#2b1b14"/><path d="M136 220h200v92a92 92 0 0 1-92 92h-16a92 92 0 0 1-92-92z" fill="#fbf4ec"/><path d="M336 250h30a40 40 0 0 1 0 80h-30" fill="none" stroke="#fbf4ec" stroke-width="30"/><path d="M196 96c-20 30 20 40 0 70M256 96c-20 30 20 40 0 70" fill="none" stroke="#f0b429" stroke-width="22" stroke-linecap="round"/></svg>',
  };
  const where = mobile ? 'ana ekranınızda' : 'bilgisayarınızda';

  /* her yol için başlık, açıklama, adımlar, buton */
  function content(m) {
    switch (m) {
      case 'prompt': return { title: 'FöyPlus\'ı uygulama olarak yükleyin', text: `Tek dokunuşla ${where} kendi simgesiyle açılır; adres çubuğu olmadan tam ekran çalışır.`, button: 'Yükle' };
      case 'ios': return { title: 'FöyPlus\'ı ana ekranınıza ekleyin', text: 'Kendi simgesiyle, tam ekran açılır.', steps: [`Ekrandaki ${ic.share} <b>Paylaş</b> simgesine dokunun (Safari'de altta, Chrome'da adres çubuğunun sağında).`, `Listeyi kaydırıp ${ic.plus} <b>Ana Ekrana Ekle</b>'ye dokunun.`, 'Sağ üstte <b>Ekle</b>\'ye dokunun.'] };
      case 'android-firefox': return { title: 'FöyPlus\'ı ana ekranınıza ekleyin', text: 'Kendi simgesiyle, tam ekran açılır.', steps: [`Sağ alttaki ${ic.dots} menüsüne dokunun.`, '<b>Yükle</b> ya da <b>Ana ekrana ekle</b>\'yi seçin.', '<b>Ekle</b> ile onaylayın.'] };
      case 'android-samsung': return { title: 'FöyPlus\'ı ana ekranınıza ekleyin', text: 'Kendi simgesiyle, tam ekran açılır.', steps: [`Alttaki ${ic.burger} menüsüne dokunun.`, '<b>Sayfayı ekle</b> → <b>Ana ekran</b>\'ı seçin.', '<b>Ekle</b> ile onaylayın.'] };
      case 'android-menu': return { title: 'FöyPlus\'ı ana ekranınıza ekleyin', text: 'Kendi simgesiyle, tam ekran açılır.', steps: [`Sağ üstteki ${ic.dots} menüsüne dokunun.`, '<b>Uygulamayı yükle</b> ya da <b>Ana ekrana ekle</b>\'yi seçin.', '<b>Yükle</b> ile onaylayın.'] };
      case 'mac-safari': return { title: 'FöyPlus\'ı Dock\'a ekleyin', text: 'Kendi penceresinde, kendi simgesiyle açılır.', steps: ['Üst menüden <b>Dosya</b>\'ya tıklayın.', '<b>Dock\'a Ekle…</b>\'yi seçin.', '<b>Ekle</b> ile onaylayın.'] };
      case 'desktop-menu': return { title: 'FöyPlus\'ı bilgisayarınıza yükleyin', text: 'Kendi penceresinde, kendi simgesiyle açılır.', steps: ['Adres çubuğunun sağındaki <b>yükle</b> simgesine (ekran ve aşağı ok) tıklayın.', 'Görmüyorsanız ⋮ menüsünden <b>Yayınla, kaydet ve paylaş → Sayfayı uygulama olarak yükle</b>\'yi seçin.'], quiet: true };
      case 'inapp': return { title: 'Yüklemek için tarayıcıda açın', text: 'Şu an bir uygulamanın (Instagram, WhatsApp…) içindeki tarayıcıdasınız; buradan yükleme yapılamaz.', steps: [`Sağ üstteki ${ic.dots} ya da paylaş menüsüne dokunun.`, `<b>${ios ? 'Safari\'de aç' : 'Chrome\'da aç'}</b> / <b>Tarayıcıda aç</b>'ı seçin.`, 'Açılan sayfada bu yönlendirme tekrar çıkar.'], copy: true };
      default: return null;
    }
  }

  /* ---------- kart durumu ---------- */
  function state() { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } }
  function setState(s) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { } }
  function cardVisible() {
    const m = mode(), c = content(m), s = state();
    if (!c || c.quiet || s.never) return false;
    return !(s.until && Date.now() < s.until);
  }

  function steps(c) {
    return c.steps ? `<ol class="ins-steps">${c.steps.map(t => `<li>${t}</li>`).join('')}</ol>` : '';
  }

  /* Masalar ekranının üstündeki kart */
  function card() {
    if (!cardVisible()) return '';
    const c = content(mode());
    return `<section class="ins-card" id="ins-card" aria-label="Uygulamayı yükle">
      ${ic.app}
      <div class="ins-body"><h2>${c.title}</h2><p>${c.text}</p>${steps(c)}</div>
      <div class="ins-acts">
        ${c.button ? `<button class="btn primary" data-ins="prompt">${c.button}</button>` : ''}
        ${c.copy ? '<button class="btn" data-ins="copy">Bağlantıyı kopyala</button>' : ''}
        <button class="btn ghost sm" data-ins="later">Daha sonra</button>
        <button class="btn ghost sm" data-ins="never">Bir daha gösterme</button>
      </div>
    </section>`;
  }

  /* Ayarlar'daki kalıcı bölüm */
  function settings() {
    const m = mode(), c = content(m);
    if (m === 'installed') return '<p class="ins-ok"><span class="badge ok">✓</span> FöyPlus bu cihazda uygulama olarak açık.</p>';
    if (!c) return '<p class="muted">Bu tarayıcı uygulama olarak yüklemeyi desteklemiyor. Yüklemek için Chrome, Edge ya da Safari kullanın.</p>';
    return `<div class="ins-set">${ic.app}<div><b>${c.title}</b><p class="muted small" style="margin:2px 0 0">${c.text}</p>${steps(c)}
      <div class="set-actions">${c.button ? `<button class="btn primary" data-ins="prompt">${c.button}</button>` : ''}${c.copy ? '<button class="btn" data-ins="copy">Bağlantıyı kopyala</button>' : ''}${state().never || state().until ? '<button class="btn ghost sm" data-ins="reset">Masalar\'daki hatırlatmayı tekrar aç</button>' : ''}</div></div></div>`;
  }

  async function act(what) {
    if (what === 'prompt' && bip) {
      const e = bip; bip = null;
      try { await e.prompt(); const r = await e.userChoice; if (r?.outcome === 'accepted') installed = true; } catch { }
    } else if (what === 'prompt') { window.Store?.toast('Yükleme penceresi açılamadı; tarayıcı menüsünden yükleyin'); }
    if (what === 'later') { setState({ until: Date.now() + 7 * 864e5 }); window.Store?.toast('7 gün sonra tekrar hatırlatırız'); }
    if (what === 'never') { setState({ never: true }); window.Store?.toast('Ayarlar\'dan istediğiniz zaman yükleyebilirsiniz'); }
    if (what === 'reset') { setState({}); window.Store?.toast('Hatırlatma tekrar açıldı'); }
    if (what === 'copy') {
      try { await navigator.clipboard.writeText(location.origin + location.pathname); window.Store?.toast('Bağlantı kopyalandı; tarayıcıya yapıştırın'); }
      catch { window.Store?.toast(location.origin + location.pathname); }
    }
    refresh();
  }
  document.addEventListener('click', e => { const b = e.target.closest('[data-ins]'); if (b) act(b.dataset.ins); });

  function refresh() { if (window.App && ['masalar', 'ayarlar'].includes(App.current)) App.render(true); }

  return { card, settings, mode };
})();
