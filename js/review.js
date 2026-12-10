/* FöyPlus — Google yorum isteme
 *   settings/main.review  {url: Google yorum bağlantısı, menu: QR menüde göster}
 * Bağlantı QR menünün altında ve sipariş sonrasında çıkar; kasaya konacak bir "Bizi değerlendirin" QR kartı yazdırılabilir;
 * sadakat kartı olan müşterilere WhatsApp'tan tek dokunuşla yorum isteği gönderilebilir.
 */
window.Review = (() => {
  const { S, esc, toast, save } = Store;
  const cfg = () => ({ url: '', menu: true, ...(S.settings.review || {}) });
  const valid = u => /^https:\/\/[^\s]+\.[^\s]+/.test(String(u || '').trim());
  const url = () => valid(cfg().url) ? cfg().url.trim() : '';

  function message(name) {
    const biz = Auth.business?.name || 'kafemiz';
    return `Merhaba${name ? ' ' + name : ''}! ${biz}'i tercih ettiğiniz için teşekkür ederiz ☕\nDeneyiminizi Google'da birkaç kelimeyle paylaşırsanız çok seviniriz:\n${url()}`;
  }
  /* sadakat müşterisine WhatsApp ile yorum isteği */
  function ask(cust) {
    if (!url()) { toast('Önce Ayarlar → Google yorumları bölümüne bağlantıyı girin'); return false; }
    window.open(`https://wa.me/90${cust.phone}?text=${encodeURIComponent(message(cust.name))}`, '_blank', 'noopener');
    save('customers', { ...cust, reviewAskedAt: Date.now() });
    return true;
  }

  async function printCard() {
    if (!url()) return toast('Önce bağlantıyı girip kaydedin');
    if (!window.qrcode) await new Promise((res, rej) => { const s = document.createElement('script'); s.src = 'js/vendor/qrcode.js'; s.onload = res; s.onerror = rej; document.head.append(s); }).catch(() => null);
    if (!window.qrcode) return toast('QR kütüphanesi yüklenemedi');
    const q = qrcode(0, 'M'); q.addData(url()); q.make();
    const wrap = document.createElement('div'); wrap.id = 'print-qr';
    const card = `<div class="pq-card pq-review"><b class="pq-biz">${esc(Auth.business?.name || '')}</b><span class="pq-stars">★★★★★</span>${q.createSvgTag({ cellSize: 6, margin: 2, scalable: true })}<b class="pq-table">Bizi değerlendirin</b><span class="pq-cta">Kameranızla okutun, Google'da yorum yazın</span></div>`;
    wrap.innerHTML = card.repeat(6);
    document.body.append(wrap); document.body.classList.add('printing-qr');
    const done = () => { document.body.classList.remove('printing-qr'); wrap.remove(); window.removeEventListener('afterprint', done); };
    window.addEventListener('afterprint', done); setTimeout(() => window.print(), 50);
  }

  function settingsHtml() {
    if (Auth.role === 'staff') return '';
    const c = cfg();
    return `<section class="set" id="s-yorum">
      <div class="set-h"><h2>Google yorumları</h2><p>Memnun müşterileri Google'da yorum yazmaya yönlendirin: QR menünün altında ve masadan sipariş sonrasında "Bizi değerlendirin" çıkar, kasaya koyacağınız QR kartı yazdırılır, sadakat kartı olan müşterilere WhatsApp'tan rica gönderilir.</p></div>
      <form class="set-form" id="f-rev" novalidate>
        <label class="f"><span>Google yorum bağlantınız</span><input id="rv-url" type="url" inputmode="url" value="${esc(c.url)}" placeholder="https://g.page/r/…/review"></label>
        <details class="small"><summary>Bağlantıyı nereden bulurum?</summary>
          <ol class="dr-steps" style="margin-top:6px"><li>Google'da işletmenizin adını aratın (işletme hesabınızla giriş yapmış olun) ya da Google Haritalar'da işletmenizi açın.</li>
          <li>İşletme panelinde <b>Yorum iste</b> / <b>Daha fazla yorum alın</b>'a dokunun.</li><li>Çıkan bağlantıyı kopyalayıp buraya yapıştırın.</li></ol></details>
        <label class="chk"><input type="checkbox" id="rv-menu" ${c.menu ? 'checked' : ''}> <span>QR menüde ve sipariş sonrasında göster</span></label>
        <p class="auth-err" id="rv-err" role="alert"></p>
        <div class="set-actions"><button class="btn primary" type="submit">Kaydet</button>${url() ? `<a class="btn ghost" href="${esc(url())}" target="_blank" rel="noopener">Bağlantıyı dene</a><button class="btn" type="button" data-act="rev-print">Yorum QR kartı yazdır</button>` : ''}</div>
      </form>
    </section>`;
  }
  function bindSettings(el) {
    const f = el.querySelector('#f-rev'); if (!f) return;
    f.onsubmit = e => {
      e.preventDefault();
      const u = f.querySelector('#rv-url').value.trim(), err = f.querySelector('#rv-err');
      if (u && !valid(u)) return err.textContent = 'Bağlantı https:// ile başlamalı.';
      save('settings', { ...S.settings, id: 'main', review: { url: u, menu: f.querySelector('#rv-menu').checked } });
      toast(u ? 'Google yorum bağlantısı kaydedildi' : 'Yorum bağlantısı kaldırıldı'); App.render(true);
    };
  }
  return { url, ask, printCard, settingsHtml, bindSettings, message };
})();
