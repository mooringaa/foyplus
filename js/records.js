/* FöyPlus — Fişler (satış fişleri) ve Müşteriler sayfaları.
   Fişler: gün seçme, arama, fişi açıp görme/paylaşma, stoğu ve damgaları geri alarak iptal.
   Müşteriler: sadakat kartı müşterileri (Loyalty.listInto). İkisi aynı üst sekmeyi paylaşır. */
(() => {
  const { S, esc, tl, toast } = Store;
  const r2 = x => Math.round(x * 100) / 100;
  const SRC = { yemeksepeti: 'Yemeksepeti', getir: 'Getir', trendyol: 'Trendyol', test: 'Deneme', qr: 'QR' };
  let day = null, orders = [], loading = false, q = '';

  const dayStart = d => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x.getTime(); };
  const isoDay = t => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const hm = t => new Date(t).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
  const where = o => o.table ? `Masa ${o.table}` : o.online ? (SRC[o.source] || 'Online') : o.historical ? 'Eski fiş' : 'Tezgâh';
  const itemsText = o => (o.items || []).map(l => `${l.qty}× ${l.name}${l.variant ? ' (' + l.variant + ')' : ''}`).join(', ');

  function tabs(cur) {
    return `<div class="rec-tabs" role="tablist">
      <a role="tab" href="#fisler" aria-selected="${cur === 'fisler'}">Fişler</a>
      <a role="tab" href="#musteriler" aria-selected="${cur === 'musteriler'}">Müşteriler</a></div>`;
  }

  async function load() {
    loading = true; App.render(true);
    try { orders = (await Store.range('orders', day, day + 864e5)).sort((a, b) => b.ts - a.ts); }
    catch (e) { orders = null; }
    loading = false; if (App.current === 'fisler') App.render(true);
  }

  /* ---------- Fişler ---------- */
  function renderFisler(el) {
    if (day == null) { day = dayStart(Date.now()); load(); }
    const today = day === dayStart(Date.now());
    const list = orders || [], qq = q.trim().toLocaleLowerCase('tr');
    const shown = !qq ? list : list.filter(o => [where(o), itemsText(o), Store.payLabel(o), String(o.total), tl(o.total), o.loyalty?.name || '', hm(o.ts)].join(' ').toLocaleLowerCase('tr').includes(qq));
    const sum = list.reduce((a, o) => a + (+o.total || 0), 0);
    const by = k => list.reduce((a, o) => a + Store.payOf(o, k), 0);
    el.innerHTML = `
      ${tabs('fisler')}
      <div class="view-head">
        <div class="grow"><h1>Fişler</h1><p>${loading ? 'Yükleniyor…' : orders == null ? 'Fişler okunamadı; bağlantıyı kontrol edin.' : `${list.length} fiş · <b class="money">${tl(sum)}</b>${list.length ? ` · nakit ${tl(by('nakit'))} · kart ${tl(by('kart'))}` : ''}`}</p></div>
        <a class="btn" href="#fisoku">Fotoğraftan fiş oku</a>
      </div>
      <div class="rec-bar">
        <div class="rec-day"><button class="icon-btn" data-r="prev" aria-label="Önceki gün">‹</button>
          <input type="date" id="rec-date" value="${isoDay(day)}" max="${isoDay(Date.now())}" aria-label="Gün">
          <button class="icon-btn" data-r="next" aria-label="Sonraki gün" ${today ? 'disabled' : ''}>›</button>
          ${today ? '' : '<button class="btn sm" data-r="today">Bugün</button>'}</div>
        <input type="search" id="rec-q" value="${esc(q)}" placeholder="Ürün, masa, tutar ara" aria-label="Fişlerde ara">
      </div>
      ${shown.length ? `<div class="rec-list">${shown.map(o => `<button class="rec-row" data-o="${esc(o.id)}">
          <span class="rec-t num">${hm(o.ts)}</span>
          <span class="rec-w"><b>${esc(where(o))}</b>${o.share ? ` <span class="badge">${esc(o.share)}</span>` : ''}${o.loyalty ? ' <span class="badge ok">Kart</span>' : ''}<small>${esc(itemsText(o)) || '—'}</small></span>
          <span class="rec-p small">${esc(Store.payLabel(o)) || '—'}</span>
          <b class="rec-a money">${tl(o.total)}</b></button>`).join('')}</div>`
        : loading ? '' : `<div class="empty">${qq ? 'Aramaya uyan fiş yok.' : today ? 'Bugün henüz fiş yok. Masadan hesap alındıkça burada görünür.' : 'Bu günde fiş yok.'}</div>`}`;
    const di = el.querySelector('#rec-date');
    di.onchange = () => { if (di.value) { day = dayStart(di.value + 'T12:00'); load(); } };
    const qi = el.querySelector('#rec-q');
    qi.oninput = () => { q = qi.value; const pos = qi.selectionStart; App.render(true); const n = document.getElementById('rec-q'); n?.focus(); n?.setSelectionRange(pos, pos); };
    el.onclick = e => {
      const r = e.target.closest('[data-r]');
      if (r) { day = r.dataset.r === 'today' ? dayStart(Date.now()) : day + (r.dataset.r === 'prev' ? -864e5 : 864e5); day = dayStart(day + 36e5 * 3); return load(); }
      const row = e.target.closest('[data-o]'); if (row) detail(list.find(o => o.id === row.dataset.o));
    };
  }

  /* fiş: kâğıt fiş görünümü + paylaş + iptal */
  function receiptText(o) {
    const L = [Auth.business?.name || 'FöyPlus', new Date(o.ts).toLocaleString('tr-TR', { dateStyle: 'medium', timeStyle: 'short' }) + ' · ' + where(o), '—'];
    (o.items || []).forEach(l => L.push(`${l.qty} × ${l.name}${l.variant ? ' (' + l.variant + ')' : ''}  ${tl(l.price * l.qty)}`));
    L.push('—');
    if (+o.discount) L.push(`Ara toplam ${tl(o.subtotal)}`, `İndirim −${tl(o.discount)}`);
    L.push(`TOPLAM ${tl(o.total)}`, `Ödeme: ${Store.payLabel(o) || '—'}`);
    return L.join('\n');
  }
  function detail(o) {
    if (!o) return;
    const b = App.sheet(`${where(o)} · ${hm(o.ts)}`, `
      <div class="ticket rec-ticket">
        <div class="tk-head"><h2>${esc(Auth.business?.name || 'Fiş')}</h2><span class="small muted">${new Date(o.ts).toLocaleString('tr-TR', { dateStyle: 'long', timeStyle: 'short' })}</span></div>
        ${(o.items || []).map(l => `<div class="tk-l rec-l"><span><b>${l.qty} ×</b> ${esc(l.name)}${l.variant ? ` <span class="muted">(${esc(l.variant)})</span>` : ''}${l.note ? `<small class="muted"> · ${esc(l.note)}</small>` : ''}</span><span class="money">${tl(l.price * l.qty)}</span></div>`).join('')}
        ${+o.discount ? `<div class="rec-l small"><span>Ara toplam</span><span class="money">${tl(o.subtotal)}</span></div><div class="rec-l small"><span>İndirim${o.loyalty?.redeemed ? ' (sadakat ödülü)' : ''}</span><span class="money">−${tl(o.discount)}</span></div>` : ''}
        <div class="tk-total"><span>Toplam</span><b class="money">${tl(o.total)}</b></div>
        <p class="small muted" style="margin:8px 0 0">Ödeme: ${esc(Store.payLabel(o) || '—')}${o.share ? ` · ${esc(o.share)} kişi payı` : ''}${o.loyalty ? ` · ${esc(o.loyalty.name || 'kart')}: +${o.loyalty.earned} damga` : ''}</p>
      </div>
      <div class="sheet-foot"><button class="btn danger" data-x="void" style="margin-inline-end:auto">Fişi iptal et</button><button class="btn" data-x="copy">Kopyala</button><button class="btn primary" data-x="share">Paylaş</button></div>`);
    b.onclick = async e => {
      const x = e.target.closest('[data-x]')?.dataset.x; if (!x) return;
      const txt = receiptText(o);
      if (x === 'share') {
        if (navigator.share) { try { await navigator.share({ text: txt }); return; } catch (er) { if (er.name === 'AbortError') return; } }
        window.open('https://wa.me/?text=' + encodeURIComponent(txt), '_blank'); return;
      }
      if (x === 'copy') { try { await navigator.clipboard.writeText(txt); toast('Fiş kopyalandı'); } catch (er) { toast('Kopyalanamadı'); } return; }
      if (x === 'void') voidOrder(o);
    };
  }
  async function voidOrder(o) {
    const canStock = !o.historical && (o.items || []).some(l => l.pid && S.prod.get(l.pid));
    const b = App.sheet('Fiş iptal edilsin mi?', `
      <p style="margin:0">${tl(o.total)} tutarındaki fiş ciro, kasa ve raporlardan çıkarılır. Bu geri alınamaz.</p>
      ${canStock ? '<label class="chk"><input type="checkbox" id="v-stock" checked> <span>Kullanılan malzemeleri stoğa geri ekle <small class="muted">(ürün hiç hazırlanmadıysa)</small></span></label>' : ''}
      ${o.loyalty ? `<label class="chk"><input type="checkbox" id="v-loy" checked> <span>${esc(o.loyalty.name || 'Müşteri')} kartından ${o.loyalty.earned} damgayı geri al${o.loyalty.redeemed ? ', kullanılan ödülü geri ver' : ''}</span></label>` : ''}
      ${o.online ? '<p class="small muted" style="margin:0">Online siparişse platformdan da iptal etmeyi unutmayın.</p>' : ''}
      <div class="sheet-foot"><button class="btn" data-close>Vazgeç</button><button class="btn danger" id="v-ok">İptal et</button></div>`);
    b.querySelector('#v-ok').onclick = async () => {
      const stock = b.querySelector('#v-stock')?.checked, loy = b.querySelector('#v-loy')?.checked;
      try { await Store.delDoc('orders', o.id); } catch (e) { return toast('İptal edilemedi; bağlantıyı kontrol edin'); }
      if (stock) for (const l of o.items || []) { const p = l.pid && S.prod.get(l.pid); if (p) Store.moveStock(Store.recipeOf(p, l.variant), l.qty, +1); }
      if (loy) await window.Loyalty?.reverse(o);
      orders = (orders || []).filter(x => x.id !== o.id);
      App.closeSheet(); toast(`Fiş iptal edildi${stock ? ' · stok geri eklendi' : ''}${loy ? ' · damgalar geri alındı' : ''}`); App.render(true);
    };
  }

  App.register('fisler', { live: false, enter() { day = dayStart(Date.now()); q = ''; load(); }, render: renderFisler });

  /* ---------- Müşteriler ---------- */
  App.register('musteriler', {
    live: false,
    render(el) {
      const on = !!S.settings.loyalty?.enabled;
      el.innerHTML = `${tabs('musteriler')}
        <div class="view-head"><div class="grow"><h1>Müşteriler</h1><p>Sadakat kartı olan müşteriler, damgaları ve son gelişleri.</p></div>
          <a class="btn" href="#ayarlar" data-go="s-sadakat">Sadakat ayarları</a></div>
        ${on ? '' : '<div class="note"><span class="grow">Sadakat kartı şu an kapalı; yeni kart açılmaz. Ayarlar → Sadakat bölümünden açabilirsiniz.</span></div>'}
        <div class="cu-page"></div>`;
      el.querySelector('[data-go]').onclick = () => setTimeout(() => document.getElementById('s-sadakat')?.scrollIntoView({ behavior: 'smooth' }), 300);
      if (window.Loyalty?.listInto) Loyalty.listInto(el.querySelector('.cu-page'), null, true);
    },
  });
})();
