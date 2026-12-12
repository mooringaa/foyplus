/* FöyPlus — Kafe sayfası ayarları (Ayarlar → Kafe sayfası). Sayfanın kendisi kafe.html + js/kafe.js. */
window.CafePage = (() => {
  const { S, esc, toast } = Store;
  const DN = ['Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi', 'Pazar'];
  const url = () => location.origin + location.pathname.replace(/[^/]*$/, '') + 'kafe.html?b=' + encodeURIComponent(Auth.business?.id || '');
  const cfg = () => {
    const p = S.settings.page || {}, h = p.hours || {};
    const hours = {}; for (let i = 1; i <= 7; i++) hours[i] = { open: true, from: '08:00', to: '23:00', ...(h[i] || {}) };
    return { on: false, about: '', address: '', maps: '', phone: '', instagram: '', ...p, hours };
  };
  const on = () => !!S.settings.page?.on;

  function settingsHtml() {
    if (Auth.role === 'staff') return '';
    const c = cfg();
    return `<section class="set" id="s-sayfa">
      <div class="set-h"><h2>Kafe sayfası</h2><p>Kafenin herkese açık tek sayfası: kapak, logo, şu an açık mı, yol tarifi, menü, kampanya ve sadakat daveti. Bağlantıyı Instagram profiline ve Google Haritalar'daki işletme profiline ("Web sitesi") koyun.</p></div>
      <form class="set-form" id="f-page" novalidate>
        <label class="chk"><input type="checkbox" id="pg-on" ${c.on ? 'checked' : ''}> <span>Kafe sayfası yayında</span></label>
        <label class="f"><span>Hakkımızda <small class="muted">(isteğe bağlı)</small></span><textarea id="pg-about" rows="3" maxlength="600" placeholder="ör. 2019'dan beri Çankaya'da; kendi kavurduğumuz çekirdekler, ev yapımı tatlılar.">${esc(c.about)}</textarea></label>
        <label class="f"><span>Adres</span><input id="pg-addr" maxlength="200" value="${esc(c.address)}" placeholder="Mahalle, cadde, no, ilçe/il"></label>
        <div class="row">
          <label class="f" style="flex:2 1 260px"><span>Google Haritalar bağlantısı <small class="muted">(isteğe bağlı; boşsa adresten aranır)</small></span><input id="pg-maps" maxlength="300" inputmode="url" value="${esc(c.maps)}" placeholder="https://maps.app.goo.gl/…"></label>
          <label class="f"><span>Telefon</span><input id="pg-phone" type="tel" maxlength="20" value="${esc(c.phone)}" placeholder="0312 …"></label>
          <label class="f"><span>Instagram kullanıcı adı</span><input id="pg-ig" maxlength="40" value="${esc(c.instagram)}" placeholder="kafeadi"></label>
        </div>
        <div class="f"><span>Çalışma saatleri <small class="muted">(gece yarısını geçiyorsa ör. 10:00 – 02:00 yazın)</small></span>
          <div class="pg-hours">${DN.map((d, i) => { const h = c.hours[i + 1]; return `<div class="pg-h" data-d="${i + 1}"><label class="chk"><input type="checkbox" class="pg-open" ${h.open ? 'checked' : ''}> <span>${d}</span></label>
            <input type="time" class="pg-from" value="${esc(h.from)}" aria-label="${d} açılış"><span class="muted">–</span><input type="time" class="pg-to" value="${esc(h.to)}" aria-label="${d} kapanış"></div>`; }).join('')}</div>
          <button type="button" class="linkish small" data-pg-copy>Pazartesi saatlerini her güne uygula</button></div>
        <p class="small muted" style="margin:0">Logo ve kapak fotoğrafı İşletme bilgileri bölümünden, happy hour ve sadakat kartı kendi bölümlerinden otomatik gelir. Öne çıkanlarda fotoğraflı ürünler görünür.</p>
        <div class="set-actions"><button class="btn primary" type="submit">Kaydet</button>
          ${c.on ? `<a class="btn" href="${esc(url())}" target="_blank" rel="noopener">Sayfayı aç</a><button type="button" class="btn" data-pg-link>Bağlantıyı kopyala</button>` : ''}</div>
      </form>
    </section>`;
  }
  function bindSettings(el) {
    const f = el.querySelector('#f-page'); if (!f) return;
    f.querySelector('[data-pg-copy]').onclick = () => {
      const m = f.querySelector('.pg-h[data-d="1"]');
      f.querySelectorAll('.pg-h').forEach(r => { r.querySelector('.pg-open').checked = m.querySelector('.pg-open').checked; r.querySelector('.pg-from').value = m.querySelector('.pg-from').value; r.querySelector('.pg-to').value = m.querySelector('.pg-to').value; });
      toast('Pazartesi saatleri her güne uygulandı; kaydetmeyi unutmayın');
    };
    f.querySelector('[data-pg-link]')?.addEventListener('click', async () => { try { await navigator.clipboard.writeText(url()); toast('Bağlantı kopyalandı'); } catch (e) { prompt('Bağlantı:', url()); } });
    f.onsubmit = e => {
      e.preventDefault();
      const maps = f.querySelector('#pg-maps').value.trim();
      if (maps && !/^https:\/\//.test(maps)) return toast('Harita bağlantısı https:// ile başlamalı');
      const hours = {};
      f.querySelectorAll('.pg-h').forEach(r => { hours[r.dataset.d] = { open: r.querySelector('.pg-open').checked, from: r.querySelector('.pg-from').value || '08:00', to: r.querySelector('.pg-to').value || '23:00' }; });
      const page = { on: f.querySelector('#pg-on').checked, about: f.querySelector('#pg-about').value.trim(), address: f.querySelector('#pg-addr').value.trim(), maps,
        phone: f.querySelector('#pg-phone').value.trim(), instagram: f.querySelector('#pg-ig').value.trim().replace(/^@/, '').replace(/^https?:\/\/(www\.)?instagram\.com\//, '').replace(/\/.*$/, ''), hours };
      Store.save('settings', { ...S.settings, id: 'main', page });
      toast(page.on ? 'Kafe sayfası yayında' : 'Kafe sayfası kaydedildi (yayında değil)'); App.render(true);
    };
  }
  return { settingsHtml, bindSettings, url, on };
})();
