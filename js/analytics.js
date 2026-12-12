/* FöyPlus — Analiz: günlük / haftalık / aylık / yıllık ciro, ürün kârlılığı, ödeme, giderler, fiş listesi */
(() => {
  const { S, tl, num, pct, esc, dayKey, parseDay, toast } = Store;
  const P = { day: 'Gün', week: 'Hafta', month: 'Ay', year: 'Yıl' };
  const DOW = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'];
  const MON = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'];
  const EXP_CATS = ['Kira', 'Elektrik / su / doğalgaz', 'Maaş', 'Vergi / SGK', 'Bakım / tamir', 'Diğer'];
  let period = 'day', anchor = new Date(), sortBy = 'profit';
  let data = { key: '', loading: false, orders: [], prev: [], expenses: [], purchases: [] };
  let ro;

  /* ---------- dönem hesapları ---------- */
  function bounds(p, a, shift = 0) {
    const d = new Date(a); d.setHours(0, 0, 0, 0);
    if (p === 'day') { d.setDate(d.getDate() + shift); const e = new Date(d); e.setDate(e.getDate() + 1); return [d, e]; }
    if (p === 'week') { d.setDate(d.getDate() - ((d.getDay() + 6) % 7) + 7 * shift); const e = new Date(d); e.setDate(e.getDate() + 7); return [d, e]; }
    if (p === 'month') { d.setDate(1); d.setMonth(d.getMonth() + shift); const e = new Date(d); e.setMonth(e.getMonth() + 1); return [d, e]; }
    d.setMonth(0, 1); d.setFullYear(d.getFullYear() + shift); const e = new Date(d); e.setFullYear(e.getFullYear() + 1); return [d, e];
  }
  function label(p, a) {
    const [s, e] = bounds(p, a); const last = new Date(e - 1);
    if (p === 'day') return s.toLocaleDateString('tr-TR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    if (p === 'week') return `${s.toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' })} – ${last.toLocaleDateString('tr-TR', { day: 'numeric', month: 'short', year: 'numeric' })}`;
    if (p === 'month') return s.toLocaleDateString('tr-TR', { month: 'long', year: 'numeric' });
    return String(s.getFullYear());
  }
  const PREV = { day: 'düne', week: 'geçen haftaya', month: 'geçen aya', year: 'geçen yıla' };

  async function load() {
    const [s, e] = bounds(period, anchor), [ps] = bounds(period, anchor, -1);
    const key = period + s.getTime();
    data = { ...data, key, loading: true }; App.render(true);
    try {
      const [orders, expenses, purchases] = await Promise.all([
        Store.range('orders', ps.getTime(), e.getTime()), Store.range('expenses', s.getTime(), e.getTime()), Store.range('purchases', s.getTime(), e.getTime()),
      ]);
      if (data.key !== key) return;
      data = { key, loading: false, orders: orders.filter(o => o.ts >= s.getTime()).sort((a, b) => b.ts - a.ts), prev: orders.filter(o => o.ts < s.getTime()), expenses: expenses.sort((a, b) => b.ts - a.ts), purchases };
    } catch (err) { console.error(err); data = { ...data, loading: false, error: true }; }
    if (App.current === 'analiz') App.render(true);
  }

  /* ---------- hesaplar ---------- */
  function summarize(orders) {
    const r = { rev: 0, cost: 0, n: orders.length, disc: 0, cash: 0, card: 0, online: 0 };
    for (const o of orders) { r.rev += o.total || 0; r.cost += o.cost || 0; r.disc += o.discount || 0; const k = Store.payOf(o, 'kart'), w = Store.payOf(o, 'online'); r.card += k; r.online += w; r.cash += (o.total || 0) - k - w; }
    r.gross = r.rev - r.cost; return r;
  }
  function byProduct(orders) {
    const m = new Map();
    for (const o of orders) {
      const f = o.subtotal ? (o.total || 0) / o.subtotal : 1;          // indirim satırlara oranla dağıtılır
      for (const l of o.items || []) {
        const k = l.name + (l.variant ? ' · ' + l.variant : '');
        const x = m.get(k) || { name: l.name, variant: l.variant, qty: 0, rev: 0, cost: 0 };
        x.qty += l.qty; x.rev += l.price * l.qty * f; x.cost += (l.cost || 0) * l.qty; m.set(k, x);
      }
    }
    return [...m.values()].map(x => ({ ...x, profit: x.rev - x.cost }));
  }
  function buckets(orders) {
    const [s, e] = bounds(period, anchor);
    let keys, idx;
    if (period === 'day') {
      const hrs = orders.map(o => new Date(o.ts).getHours());
      const lo = Math.min(8, ...hrs), hi = Math.max(22, ...hrs);
      keys = Array.from({ length: hi - lo + 1 }, (_, i) => ({ k: lo + i, l: Store.pad(lo + i) + ':00', short: String(lo + i) }));
      idx = o => new Date(o.ts).getHours() - lo;
    } else if (period === 'week') {
      keys = DOW.map((l, i) => { const d = new Date(s); d.setDate(d.getDate() + i); return { l: `${l} ${d.getDate()}`, short: l[0] }; });
      idx = o => (new Date(o.ts).getDay() + 6) % 7;
    } else if (period === 'month') {
      const nd = Math.round((e - s) / 864e5);
      keys = Array.from({ length: nd }, (_, i) => ({ l: `${i + 1} ${MON[s.getMonth()]}`, short: String(i + 1) }));
      idx = o => new Date(o.ts).getDate() - 1;
    } else {
      keys = MON.map(l => ({ l, short: l[0] }));
      idx = o => new Date(o.ts).getMonth();
    }
    const vals = keys.map(k => ({ ...k, rev: 0, n: 0 }));
    for (const o of orders) { const v = vals[idx(o)]; if (v) { v.rev += o.total || 0; v.n++; } }
    return vals;
  }
  function hourly(orders) {
    const h = Array.from({ length: 24 }, (_, i) => ({ h: i, rev: 0, n: 0 }));
    orders.forEach(o => { const x = h[new Date(o.ts).getHours()]; x.rev += o.total || 0; x.n++; });
    const used = h.filter(x => x.n); if (!used.length) return [];
    const lo = Math.min(...used.map(x => x.h)), hi = Math.max(...used.map(x => x.h));
    return h.slice(lo, hi + 1);
  }

  /* ---------- görünüm ---------- */
  function render(el) {
    const [s] = bounds(period, anchor);
    const isNow = bounds(period, new Date())[0].getTime() === s.getTime();
    const head = `
      <div class="view-head">
        <div class="grow"><h1>Analiz</h1><p>${esc(label(period, anchor))}</p></div>
        <div class="seg" role="group" aria-label="Dönem">${Object.entries(P).map(([k, v]) => `<button data-p="${k}" aria-pressed="${period === k}">${v}</button>`).join('')}</div>
        <div class="navp"><button class="icon-btn" data-shift="-1" aria-label="Önceki dönem">‹</button><button class="btn sm" data-today ${isNow ? 'disabled' : ''}>Bugün</button><button class="icon-btn" data-shift="1" aria-label="Sonraki dönem" ${isNow ? 'disabled' : ''}>›</button></div>
      </div>`;
    if (data.loading || data.key !== period + s.getTime()) { el.innerHTML = head + '<div class="boot"><div class="spin"></div><p>Hesaplanıyor…</p></div>'; bind(el); return; }
    if (data.error) { el.innerHTML = head + '<div class="empty">Veriler okunamadı. Bağlantıyı kontrol edip tekrar deneyin. <button class="btn sm" data-retry>Tekrar dene</button></div>'; bind(el); return; }

    const cur = summarize(data.orders), prev = summarize(data.prev);
    const exp = data.expenses.reduce((a, x) => a + (+x.amount || 0), 0);
    /* ikram (fişlerde ₺0 satırlar) ve fire (Fire giderleri) */
    const comp = { n: 0, val: 0, cost: 0 };
    for (const o of data.orders) for (const l of o.items || []) if (l.comp) { comp.n += +l.qty || 0; comp.val += (+l.compFrom || 0) * (+l.qty || 0); comp.cost += (+l.cost || 0) * (+l.qty || 0); }
    const fires = data.expenses.filter(x => x.kind === 'fire' || x.cat === 'Fire'), fire = fires.reduce((a, x) => a + (+x.amount || 0), 0);
    const byReason = [...fires.reduce((m, x) => m.set(x.reason || 'Diğer', (m.get(x.reason || 'Diğer') || 0) + (+x.amount || 0)), new Map())].sort((a, b) => b[1] - a[1]);
    const bought = data.purchases.reduce((a, x) => a + (+x.total || 0), 0);
    const net = cur.gross - exp;
    const ch = prev.rev ? (cur.rev - prev.rev) / prev.rev : null;
    const prods = byProduct(data.orders).sort((a, b) => b[sortBy] - a[sortBy]);
    const maxP = Math.max(1, ...prods.map(p => Math.abs(p[sortBy])));
    const hist = data.orders.filter(o => o.historical).length;
    const hrs = period === 'day' ? [] : hourly(data.orders), maxH = Math.max(1, ...hrs.map(x => x.rev));

    el.innerHTML = head + `
      ${hist ? `<p class="small muted" style="margin:-8px 0 14px">${hist} fiş eski fişlerden aktarıldı; maliyetleri aktarım anındaki reçeteden hesaplandı.</p>` : ''}
      <div class="kpis">
        <div class="kpi main"><small>Ciro</small><b class="money">${tl(cur.rev)}</b><span class="${ch == null ? 'muted' : ch >= 0 ? 'up' : 'down'}">${ch == null ? (prev.n ? '' : 'Önceki dönemde satış yok') : `${ch >= 0 ? '▲' : '▼'} ${pct(Math.abs(ch))} ${PREV[period]} göre`}</span></div>
        <div class="kpi"><small>Brüt kâr</small><b class="money">${tl(cur.gross)}</b><span class="muted">marj ${cur.rev ? pct(cur.gross / cur.rev) : '—'} · maliyet ${tl(cur.cost)}</span></div>
        <div class="kpi"><small>Fiş</small><b class="num">${cur.n}</b><span class="muted">ortalama ${cur.n ? tl(cur.rev / cur.n) : '—'}</span></div>
        <div class="kpi"><small>Net kâr</small><b class="money ${net < 0 ? 'neg' : ''}">${tl(net)}</b><span class="muted">brüt kâr − ${tl(exp)} gider</span></div>
      </div>

      ${comp.n || fires.length ? `<section class="panel cf-panel"><div class="ph"><h2>İkram ve fire</h2><span class="muted small">kârdan düşen kayıplar</span></div>
        <div class="cf-grid">
          <div><small>İkram</small><b class="money">${tl(comp.cost)}</b><span class="muted small">${num(comp.n)} ürün · menü fiyatıyla ${tl(comp.val)}</span></div>
          <div><small>Fire</small><b class="money">${tl(fire)}</b><span class="muted small">${fires.length} kayıt${byReason.length ? ' · en çok: ' + esc(byReason[0][0]) : ''}</span></div>
          <div><small>Toplam kayıp</small><b class="money">${tl(comp.cost + fire)}</b><span class="muted small">cironun %${cur.rev ? Math.round((comp.cost + fire) / cur.rev * 1000) / 10 : 0}'i</span></div>
        </div>
        ${fires.length ? `<details><summary class="small">Fire kayıtları</summary><div class="elist">${fires.map(x => `<div class="el"><div><b>${esc(x.note || x.cat)}</b><div class="small muted">${new Date(x.ts).toLocaleString('tr-TR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</div></div><b class="money">${tl(x.amount)}</b></div>`).join('')}</div></details>` : ''}
      </section>` : ''}
      <section class="panel" id="quiet-panel"></section>
      <section class="panel">
        <div class="ph"><h2>${period === 'day' ? 'Saat saat ciro' : period === 'year' ? 'Ay ay ciro' : 'Gün gün ciro'}</h2><span class="muted small">${cur.n ? `en yoğun: ${esc(peak(buckets(data.orders)))}` : ''}</span></div>
        ${cur.n ? '<div class="fig" id="rev-fig"><svg role="img" aria-label="Ciro grafiği"></svg><div class="tip" id="rev-tip" hidden></div></div><p class="fig-hint small muted"><span class="h-touch">Tutarı görmek için çubuklara dokunun.</span><span class="h-mouse">Tutarı görmek için çubukların üzerine gelin.</span></p>' : '<div class="empty">Bu dönemde satış yok.</div>'}
      </section>

      <div class="cols">
        <section class="panel wide">
          <div class="ph"><h2>Hangi ürün ne kazandırdı</h2>
            <div class="seg sm" role="group" aria-label="Sırala">${[['profit', 'Kâr'], ['rev', 'Ciro'], ['qty', 'Adet']].map(([k, v]) => `<button data-sort="${k}" aria-pressed="${sortBy === k}">${v}</button>`).join('')}</div></div>
          ${prods.length ? `<table class="stack ptab"><thead><tr><th>Ürün</th><th class="r">Adet</th><th class="r">Ciro</th><th class="r">Maliyet</th><th class="r">Kâr</th><th class="r">Marj</th></tr></thead><tbody>
            ${prods.map(p => `<tr>
              <td><b>${esc(p.name)}</b>${p.variant ? ` <span class="muted small">${esc(p.variant)}</span>` : ''}<div class="hbar"><i style="width:${Math.max(1, Math.abs(p[sortBy]) / maxP * 100)}%"></i></div></td>
              <td class="r num">${num(p.qty, 0)}</td><td class="r money">${tl(p.rev)}</td><td class="r money muted">${tl(p.cost)}</td>
              <td class="r money"><b>${tl(p.profit)}</b></td><td class="r">${p.rev ? pct(p.profit / p.rev) : '—'}</td></tr>`).join('')}
          </tbody></table>` : '<div class="empty">Satış yok.</div>'}
        </section>

        <div class="side">
          <section class="panel">
            <div class="ph"><h2>Ödeme</h2></div>
            ${cur.rev ? `<div class="split"><i class="c1" style="flex:${cur.cash || 0.0001}"></i><i class="c2" style="flex:${cur.card || 0.0001}"></i>${cur.online ? `<i class="c3" style="flex:${cur.online}"></i>` : ''}</div>
              <div class="leg"><span><i class="sw c1"></i>Nakit <b class="money">${tl(cur.cash)}</b> <span class="muted">${pct(cur.cash / cur.rev)}</span></span>
              <span><i class="sw c2"></i>Kart <b class="money">${tl(cur.card)}</b> <span class="muted">${pct(cur.card / cur.rev)}</span></span>
              ${cur.online ? `<span><i class="sw c3"></i>Online platform <b class="money">${tl(cur.online)}</b> <span class="muted">${pct(cur.online / cur.rev)}</span></span>` : ''}</div>
              ${cur.disc ? `<p class="small muted" style="margin:8px 0 0">Toplam indirim: <span class="money">${tl(cur.disc)}</span></p>` : ''}` : '<p class="muted">Satış yok.</p>'}
          </section>
          ${hrs.length ? `<section class="panel"><div class="ph"><h2>Saatlik yoğunluk</h2></div>
            <div class="hours">${hrs.map(x => `<div class="hr"><span class="num">${Store.pad(x.h)}:00</span><div class="hbar"><i style="width:${x.rev / maxH * 100}%"></i></div><span class="money small">${tl(x.rev)}</span></div>`).join('')}</div></section>` : ''}
          <section class="panel">
            <div class="ph"><h2>Giderler</h2><button class="btn sm" data-addexp>+ Gider</button></div>
            ${data.expenses.length ? `<div class="elist">${data.expenses.map(x => `<div class="el"><div><b>${esc(x.cat)}</b><div class="small muted">${new Date(x.ts).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' })}${x.note ? ' · ' + esc(x.note) : ''}</div></div><b class="money">${tl(x.amount)}</b><button class="icon-btn" data-delexp="${esc(x.id)}" aria-label="Gideri sil">✕</button></div>`).join('')}</div>`
              : '<p class="muted small" style="margin:0">Kira, fatura, maaş gibi giderleri ekleyin; net kâra yansır.</p>'}
            <p class="small muted" style="margin:10px 0 0">Bu dönemde malzeme alımı: <b class="money">${tl(bought)}</b> (nakit çıkışı; maliyeti satıldıkça brüt kâra yansır, nete ayrıca eklenmez)</p>
          </section>
        </div>
      </div>


      <a class="panel rec-link" href="#fisler"><span class="grow"><b>Fişler (${cur.n})</b><small class="muted">Her fişi tek tek görün, paylaşın ya da iptal edin</small></span><span aria-hidden="true">→</span></a>`;
    bind(el);
    if (cur.n) drawChart(buckets(data.orders));
    const qp = el.querySelector('#quiet-panel'); if (qp && window.Quiet) Quiet.render(qp);
  }
  const peak = b => { const m = b.reduce((a, x) => x.rev > a.rev ? x : a, b[0]); return m.l; };

  function drawChart(vals) {
    const fig = document.getElementById('rev-fig'); if (!fig) return;
    const svg = fig.querySelector('svg'), tip = fig.querySelector('#rev-tip');
    ro?.disconnect();
    const draw = () => {
      const W = svg.clientWidth, H = svg.clientHeight; if (!W) return;
      const small = W < 520, padL = small ? 8 : 64, padB = 28, padT = 12;
      const max = Math.max(1, ...vals.map(v => v.rev));
      const step = niceStep(max), top = Math.ceil(max / step) * step;
      const bw = (W - padL - 8) / vals.length, gap = Math.min(2 + bw * 0.25, 10);
      const y = v => H - padB - (v / top) * (H - padB - padT);
      let g = '';
      for (let t = 0; t <= top + 1e-9; t += step) g += `<line x1="${padL}" x2="${W - 4}" y1="${y(t)}" y2="${y(t)}" class="grid"/>` + (small ? '' : `<text x="${padL - 8}" y="${y(t) + 4}" class="ax" text-anchor="end">${esc(short(t))}</text>`);
      const every = Math.ceil(vals.length / Math.max(1, Math.floor((W - padL) / (small ? 26 : 40))));
      const bars = vals.map((v, i) => {
        const x = padL + i * bw + gap / 2, w = Math.max(1, bw - gap), yy = y(v.rev), h = H - padB - yy;
        const r = Math.min(4, w / 2, h);
        const path = v.rev ? `M${x},${H - padB}V${yy + r}Q${x},${yy} ${x + r},${yy}H${x + w - r}Q${x + w},${yy} ${x + w},${yy + r}V${H - padB}Z` : '';
        return `<g data-i="${i}"><rect x="${padL + i * bw}" y="${padT}" width="${bw}" height="${H - padT}" fill="transparent"/>${path ? `<path d="${path}" class="bar"/>` : ''}${i % every === 0 ? `<text x="${x + w / 2}" y="${H - 8}" class="ax" text-anchor="middle">${esc(small ? v.short : v.l.split(' ')[0])}</text>` : ''}</g>`;
      }).join('');
      svg.innerHTML = g + bars;
    };
    const show = e => {
      const gEl = e.target.closest('g[data-i]'); if (!gEl) { tip.hidden = true; svg.querySelectorAll('.bar.on').forEach(b => b.classList.remove('on')); return; }
      const v = vals[+gEl.dataset.i];
      svg.querySelectorAll('.bar.on').forEach(b => b.classList.remove('on')); gEl.querySelector('.bar')?.classList.add('on');
      tip.innerHTML = `<b>${esc(v.l)}</b><span class="money">${tl(v.rev)}</span><small>${v.n} fiş</small>`;
      tip.hidden = false;
      const fr = fig.getBoundingClientRect(), br = gEl.querySelector('rect').getBoundingClientRect();
      tip.style.left = Math.min(fr.width - tip.offsetWidth - 4, Math.max(4, br.left - fr.left + br.width / 2 - tip.offsetWidth / 2)) + 'px';
    };
    svg.onpointermove = show; svg.onpointerdown = show; svg.onpointerleave = () => { tip.hidden = true; svg.querySelectorAll('.bar.on').forEach(b => b.classList.remove('on')); };
    ro = new ResizeObserver(draw); ro.observe(svg);
  }
  const niceStep = m => { const raw = m / 4, p = 10 ** Math.floor(Math.log10(raw)), f = raw / p; return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * p; };
  const short = v => v >= 1e6 ? '₺' + num(v / 1e6, 1) + ' Mn' : v >= 1e3 ? '₺' + num(v / 1e3, 1) + ' B' : '₺' + num(v, 0);

  function addExpense() {
    const b = App.sheet('Gider ekle', `
      <div class="row">
        <label class="f"><span>Tarih</span><input id="x-date" type="date" value="${dayKey(new Date())}"></label>
        <label class="f"><span>Kategori</span><select id="x-cat">${EXP_CATS.map(c => `<option>${c}</option>`).join('')}</select></label>
      </div>
      <div class="row">
        <label class="f"><span>Tutar (₺)</span><input id="x-amt" type="number" inputmode="decimal" min="0" step="any"></label>
        <label class="f" style="flex:2 1 200px"><span>Not</span><input id="x-note" placeholder="ör. Aralık kirası"></label>
      </div>
      <div class="sheet-foot"><button class="btn" data-close>Vazgeç</button><button class="btn primary" id="x-save">Kaydet</button></div>`);
    b.querySelector('#x-save').onclick = async e => {
      const amount = parseFloat(b.querySelector('#x-amt').value);
      if (!(amount > 0)) return toast('Tutar girin');
      e.target.disabled = true;
      try {
        await Store.addDoc('expenses', { ts: parseDay(b.querySelector('#x-date').value || dayKey(new Date())), cat: b.querySelector('#x-cat').value, amount, note: b.querySelector('#x-note').value.trim() });
        App.closeSheet(); toast('Gider eklendi'); load();
      } catch (err) { e.target.disabled = false; toast('Kaydedilemedi'); }
    };
  }

  function bind(el) {
    el.onclick = async e => {
      const t = e.target.closest('button'); if (!t) return;
      if (t.dataset.p) { period = t.dataset.p; return load(); }
      if (t.dataset.shift) { anchor = bounds(period, anchor, +t.dataset.shift)[0]; return load(); }
      if ('today' in t.dataset) { anchor = new Date(); return load(); }
      if ('retry' in t.dataset) return load();
      if (t.dataset.sort) { sortBy = t.dataset.sort; return App.render(true); }
      if ('addexp' in t.dataset) return addExpense();
      if (t.dataset.delexp) {
        if (!await App.ask('Gider silinsin mi?', 'Bu gider kaydı kalıcı olarak silinir.', 'Sil', true)) return;
        try { await Store.delDoc('expenses', t.dataset.delexp); load(); } catch { toast('Silinemedi'); }
      }
      if (t.dataset.delord) {
        const o = data.orders.find(x => x.id === t.dataset.delord);
        if (!await App.ask('Fiş silinsin mi?', `${tl(o?.total)} tutarındaki fiş cirodan çıkarılır. Kullanılan malzemeler stoğa geri eklenmez.`, 'Sil', true)) return;
        try { await Store.delDoc('orders', t.dataset.delord); toast('Fiş silindi'); load(); } catch { toast('Silinemedi'); }
      }
    };
  }

  App.register('analiz', { live: false, enter: load, render });
  window.Analytics = { reload: () => { data.key = ''; } };
})();
