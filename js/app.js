/* FöyPlus — uygulama kabuğu: yönlendirme, alt sayfa (sheet), onay penceresi */
window.App = (() => {
  const { S, on, esc } = Store;
  const views = {};           // name -> {render(el), live?:bool, enter?()}
  const ORDER = ['masalar', 'menu', 'stok', 'kasa', 'paket', 'analiz', 'fisler', 'ayarlar'];
  const OWNER_ONLY = ['analiz', 'fisler'];        // çalışan göremez: ciro, kâr, geçmiş fişler
  let current = null;

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];

  function register(name, view) { views[name] = view; if (current === name) render(true); }

  function route() {
    const h = location.hash.replace('#', '');
    let name = ORDER.includes(h.split('-')[0]) ? h.split('-')[0] : 'masalar';
    if (OWNER_ONLY.includes(name) && window.Auth?.role === 'staff') { name = 'masalar'; history.replaceState(null, '', '#masalar'); }
    const changed = name !== current; current = name;
    $$('#nav a').forEach(a => a.dataset.v === name ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
    if (changed) { views[name]?.enter?.(); window.scrollTo(0, 0); }
    render(true);
  }

  function render(force) {
    const boot = $('#boot');
    if (S.status !== 'ready') {
      ORDER.forEach(n => $('#v-' + n).hidden = true);
      boot.hidden = false;
      boot.innerHTML = S.status === 'loading'
        ? '<div class="spin"></div><p>Veriler yükleniyor…</p>'
        : S.status === 'nodb'
          ? '<h2>Veritabanına ulaşılamadı</h2><p>Sayfayı yenileyip tekrar giriş yapın.</p>'
          : '<h2>Bağlantı çok uzun sürdü</h2><p>İnternet bağlantınızı kontrol edip sayfayı yenileyin.</p>';
      return;
    }
    boot.hidden = true;
    ORDER.forEach(n => $('#v-' + n).hidden = n !== current);
    const v = views[current], el = $('#v-' + current);
    if (!v) { el.innerHTML = '<div class="empty">Bu bölüm henüz hazır değil.</div>'; return; }
    if (force || v.live) { v.render(el); window.Art?.decorate(el, current); }
  }

  /* ---------- alt sayfa (mobilde alttan açılan, masaüstünde ortada pencere) ---------- */
  let sheetClose = null;
  function sheet(title, html, { wide = false, onClose } = {}) {
    const w = $('#sheet');
    $('#sheet-title').textContent = title;
    $('#sheet-body').innerHTML = html;
    $('.sheet', w).classList.toggle('wide', wide);
    w.hidden = false; sheetClose = onClose || null;
    document.body.style.overflow = 'hidden';
    setTimeout(() => $('#sheet-body input:not([type=hidden]):not([readonly]), #sheet-body select')?.focus({ preventScroll: true }), 60);
    return $('#sheet-body');
  }
  function closeSheet() {
    const w = $('#sheet'); if (w.hidden) return;
    w.hidden = true; document.body.style.overflow = '';
    const f = sheetClose; sheetClose = null; f && f();
  }
  /* sayfa içi onay penceresi (confirm() bu çerçevede çalışmaz) */
  function ask(title, text, okLabel = 'Evet', danger = false) {
    return new Promise(res => {
      const b = sheet(title, `<p style="margin:0">${esc(text)}</p><div class="sheet-foot"><button class="btn" data-no>Vazgeç</button><button class="btn ${danger ? 'danger' : 'primary'}" data-yes>${esc(okLabel)}</button></div>`,
        { onClose: () => res(false) });
      b.querySelector('[data-yes]').onclick = () => { sheetClose = null; closeSheet(); res(true); };
      b.querySelector('[data-no]').onclick = () => closeSheet();
    });
  }

  /* telefonda .stack tablolarında her hücreye sütun başlığını etiket olarak yaz */
  new MutationObserver(() => {
    for (const c of document.querySelectorAll('.stack td:not([data-l])')) {
      let i = 0, p = c; while ((p = p.previousElementSibling)) i += p.colSpan;
      c.dataset.l = c.closest('table').rows[0].cells[i]?.textContent || '';
    }
  }).observe(document.getElementById('main'), { childList: true, subtree: true });

  document.addEventListener('click', e => { if (e.target.closest('[data-close]')) closeSheet(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closeSheet(); });
  window.addEventListener('hashchange', route);

  const d = new Date();
  $('#today').textContent = d.toLocaleDateString('tr-TR', { weekday: 'long', day: 'numeric', month: 'long' });

  let wasReady = false;
  on(() => {
    window.Media?.applyBrand();
    if (S.status === 'ready' && !wasReady) { wasReady = true; views[current]?.enter?.(); render(true); }
    else render(false);
  });
  route();
  Auth.start();

  /* yeni sürümler hemen gelsin (sw.js). Desteklemeyen ortamlarda (ör. önizleme çerçevesi) sessizce atlanır. */
  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    navigator.serviceWorker.register('sw.js').then(reg => {
      reg.addEventListener('updatefound', () => {
        const w = reg.installing;
        w?.addEventListener('statechange', () => { if (w.state === 'activated' && navigator.serviceWorker.controller) Store.toast('FöyPlus güncellendi'); });
      });
    }).catch(() => {});
  }

  return { register, sheet, closeSheet, ask, render, route, $, $$, get current() { return current; } };
})();
