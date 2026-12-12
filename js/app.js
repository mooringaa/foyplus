/* FöyPlus — uygulama kabuğu: yönlendirme, alt sayfa (sheet), onay penceresi */
window.App = (() => {
  const { S, on, esc } = Store;
  const views = {};           // name -> {render(el), live?:bool, enter?()}
  const ORDER = ['masalar', 'menu', 'stok', 'kasa', 'paket', 'analiz', 'fisler', 'musteriler', 'fisoku', 'ayarlar'];
  const NAV_OF = { musteriler: 'fisler', fisoku: 'fisler' };     // alt menüde hangi sekme yanar
  const OWNER_ONLY = ['analiz', 'fisler', 'musteriler', 'fisoku'];        // çalışan göremez: ciro, kâr, geçmiş fişler
  let current = null;

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];

  function register(name, view) { views[name] = view; if (current === name) render(true); }

  function route() {
    const h = location.hash.replace('#', '');
    let name = ORDER.includes(h.split('-')[0]) ? h.split('-')[0] : 'masalar';
    if (OWNER_ONLY.includes(name) && window.Auth?.role === 'staff') { name = 'masalar'; history.replaceState(null, '', '#masalar'); }
    const changed = name !== current; current = name;
    $$('#nav a').forEach(a => a.dataset.v === (NAV_OF[name] || name) ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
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
  /* bağlantı durumu: dokununca ne olduğunu anlat */
  $('#sync')?.addEventListener('click', () => {
    const n = Store.waiting, off = S.offline || !navigator.onLine;
    sheet('Bağlantı durumu', `
      <div class="sync-info ${off ? 'off' : S.online ? 'ok' : ''}"><b>${off ? 'İnternet yok' : S.online ? 'Bağlı' : 'Bağlanıyor…'}</b>
        <span>${n ? `${n} kayıt henüz sunucuya gönderilmedi.` : 'Bütün satışlar ve değişiklikler kaydedildi.'}</span></div>
      <p class="small" style="margin:0">${off
        ? 'Çalışmaya devam edebilirsiniz: siparişler, hesaplar ve stok bu cihazda saklanır, internet gelince kendiliğinden gönderilir. <b>Bu sırada sayfayı kapatmayın ve tarayıcı verilerini silmeyin.</b>'
        : n ? 'Kayıtlar arka planda gönderiliyor; birkaç saniye içinde tamamlanır.' : 'Diğer cihazlardaki (telefon, tablet) değişiklikler buraya anında gelir.'}</p>
      <ul class="sync-legend small muted"><li><i class="sync on"></i> Yeşil: her şey kaydedildi</li><li><i class="sync wait"></i> Sarı: internet yok, kayıtlar bekliyor</li><li><i class="sync err"></i> Kırmızı: sunucuya ulaşılamıyor</li></ul>
      <div class="sheet-foot"><button class="btn primary" data-close>Tamam</button></div>`);
  });
  window.addEventListener('hashchange', route);

  const d = new Date();
  $('#today').textContent = d.toLocaleDateString('tr-TR', { weekday: 'long', day: 'numeric', month: 'long' });

  let wasReady = false;
  on(() => {
    window.Media?.applyBrand();
    if (S.status === 'ready' && !wasReady) { wasReady = true; views[current]?.enter?.(); render(true); window.WhatsNew?.maybe(); }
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
