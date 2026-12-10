/* FöyPlus — Sadakat programı (damga kartı)
 * Müşteri telefon numarasıyla tanınır. Seçili kategorilerdeki her ürün 1 damga kazandırır;
 * damga sayısı hedefe ulaşınca bir sonraki hesapta bir ürün bedava olur.
 *   settings/main.loyalty  {enabled, need, cats:[kategori adları] (boşsa tüm menü), cap (ödül üst sınırı ₺, 0 = sınırsız)}
 *   customers/{telefon}    {id, phone, name, stamps, earnedTotal, rewards, visits, spent, firstAt, lastAt, consentAt}
 */
window.Loyalty = (() => {
  const { S, esc, tl, toast, save } = Store;
  const cache = new Map();
  const r2 = x => Math.round(x * 100) / 100;

  const cfg = () => ({ enabled: false, need: 9, cats: [], cap: 0, ...(S.settings.loyalty || {}) });
  const on = () => cfg().enabled;
  /* 0532 123 45 67, +90 532…, 532-123… → 5321234567 */
  const normPhone = v => { let d = String(v || '').replace(/\D/g, ''); if (d.startsWith('90') && d.length === 12) d = d.slice(2); if (d.startsWith('0')) d = d.slice(1); return d.length === 10 ? d : ''; };
  const showPhone = p => p ? `0${p.slice(0, 3)} ${p.slice(3, 6)} ${p.slice(6, 8)} ${p.slice(8)}` : '';
  const eligible = l => { const c = cfg(); if (!c.cats.length) return true; const p = S.prod.get(l.pid); return c.cats.includes(p?.cat || 'Diğer'); };
  const ready = cust => cust && (+cust.stamps || 0) >= cfg().need;

  async function find(phone) {
    if (cache.has(phone)) return cache.get(phone);
    const s = await S.db.doc('customers/' + phone).get();
    const c = s.exists ? { ...s.data(), id: phone } : null;
    if (c) cache.set(phone, c);
    return c;
  }

  /* bu ödemede kazanılan damga ve kullanılabilecek ödül */
  function calc(st, lines) {
    const c = cfg(), units = [];
    for (const l of lines) if (eligible(l)) for (let i = 0; i < l.pay; i++) units.push(l);
    const can = ready(st.cust) && units.length > 0;
    const redeem = can && st.redeem;
    let reward = 0, rewardName = '';
    if (can) { const top = units.reduce((a, l) => l.price > a.price ? l : a, units[0]); reward = c.cap > 0 ? Math.min(c.cap, top.price) : top.price; rewardName = top.name; }
    return { earned: Math.max(0, units.length - (redeem ? 1 : 0)), can, redeem, reward: redeem ? r2(reward) : 0, offer: r2(reward), rewardName };
  }

  /* hesap ekranındaki blok */
  function html(st, lines) {
    if (!on()) return '';
    const c = cfg();
    if (!st.cust) {
      return `<div class="loy">
        <div class="loy-h"><b>Sadakat kartı</b><span class="muted small">${c.need + 1}. ürün bedava</span></div>
        <div class="row loy-find"><input id="loy-phone" type="tel" inputmode="tel" placeholder="Müşteri telefonu (05xx…)" value="${esc(st.phone || '')}" autocomplete="off"><button class="btn sm" data-loy="find">Bul</button></div>
        ${st.notFound ? `<div class="loy-new"><p class="small" style="margin:0">${esc(showPhone(st.notFound))} kayıtlı değil. Yeni kart açılsın mı?</p>
          <input id="loy-name" maxlength="40" placeholder="Ad (isteğe bağlı)">
          <label class="chk small"><input type="checkbox" id="loy-ok"> <span>Müşteri, telefon numarasının sadakat kartı için kaydedilmesini kabul etti.</span></label>
          <button class="btn sm primary" data-loy="create">Kart aç</button></div>` : ''}
        ${st.err ? `<p class="auth-err" style="margin:0">${esc(st.err)}</p>` : ''}
      </div>`;
    }
    const k = calc(st, lines), have = +st.cust.stamps || 0;
    const dots = Array.from({ length: c.need }, (_, i) => `<i class="${i < Math.min(have, c.need) ? 'on' : ''}"></i>`).join('');
    return `<div class="loy on">
      <div class="loy-h"><b>${esc(st.cust.name || showPhone(st.cust.phone))}</b><button class="linkish small" data-loy="clear">Değiştir</button></div>
      <div class="loy-dots" aria-label="${have} / ${c.need} damga">${dots}<span class="small">${have >= c.need ? 'Ödül hazır' : `${have}/${c.need}`}</span></div>
      ${k.can ? `<button class="btn ${k.redeem ? 'ok' : 'crema'} sm loy-gift" data-loy="redeem" aria-pressed="${k.redeem}">${k.redeem ? '✓ Ödül uygulandı' : 'Ödülü kullan'}: 1 ${esc(k.rewardName)} bedava (−${tl(k.offer)})</button>`
        : ready(st.cust) ? '<p class="small muted" style="margin:0">Ödül hazır; bu hesapta kampanyaya dahil ürün yok.</p>' : ''}
      <p class="small muted" style="margin:0">Bu hesapla <b>+${k.earned}</b> damga${k.redeem ? `, ödül sonrası ${have - c.need + k.earned}/${c.need}` : ` → ${Math.min(have + k.earned, 999)}/${c.need}`}</p>
    </div>`;
  }

  async function click(x, st, box, redraw) {
    const a = x.dataset.loy;
    if (a === 'clear') { Object.assign(st, { cust: null, redeem: false, notFound: null, err: '' }); return redraw(); }
    if (a === 'redeem') { st.redeem = !st.redeem; return redraw(); }
    if (a === 'find') {
      const raw = box.querySelector('#loy-phone').value, p = normPhone(raw);
      st.phone = raw; st.err = ''; st.notFound = null;
      if (!p) { st.err = 'Telefonu 10 haneli girin (ör. 0532 123 45 67).'; return redraw(); }
      x.disabled = true;
      try { const c = await find(p); if (c) st.cust = c; else st.notFound = p; }
      catch (e) { console.warn(e); st.err = 'Kart sorgulanamadı — internet bağlantısını kontrol edin.'; }
      return redraw();
    }
    if (a === 'create') {
      if (!box.querySelector('#loy-ok').checked) { st.err = 'Kart açmak için müşterinin onayını işaretleyin.'; return redraw(); }
      const now = Date.now();
      const c = { id: st.notFound, phone: st.notFound, name: box.querySelector('#loy-name').value.trim(), stamps: 0, earnedTotal: 0, rewards: 0, visits: 0, spent: 0, firstAt: now, lastAt: now, consentAt: now };
      save('customers', c); cache.set(c.id, c);
      Object.assign(st, { cust: c, notFound: null, err: '' }); toast('Sadakat kartı açıldı');
      return redraw();
    }
  }

  /* hesap alındıktan sonra karta işle */
  function commit(st, k, total) {
    if (!st.cust) return null;
    const c = cfg(), cur = cache.get(st.cust.id) || st.cust;
    const next = { ...cur, stamps: (+cur.stamps || 0) - (k.redeem ? c.need : 0) + k.earned, earnedTotal: (+cur.earnedTotal || 0) + k.earned,
      rewards: (+cur.rewards || 0) + (k.redeem ? 1 : 0), visits: (+cur.visits || 0) + 1, spent: r2((+cur.spent || 0) + total), lastAt: Date.now() };
    save('customers', next); cache.set(next.id, next);
    return { cid: next.id, name: next.name || '', earned: k.earned, redeemed: k.redeem, reward: k.reward, stampsAfter: next.stamps };
  }

  /* ---------- Ayarlar bölümü ---------- */
  function settingsHtml() {
    const c = cfg(), cats = [...new Set(Store.products().map(p => p.cat || 'Diğer'))];
    const owner = Auth.role !== 'staff';
    return `<section class="set" id="s-sadakat">
      <div class="set-h"><h2>Sadakat programı</h2><p>Damga kartı: müşteri telefon numarasıyla tanınır, seçtiğiniz ürünlerin her biri 1 damga kazandırır. Hedefe ulaşınca bir ürün bedava.</p></div>
      ${owner ? `<form class="set-form" id="f-loy" novalidate>
        <label class="chk"><input type="checkbox" id="l-on" ${c.enabled ? 'checked' : ''}> <span>Sadakat programı açık</span></label>
        <div class="row">
          <label class="f"><span>Kaç damgada ödül?</span><input id="l-need" type="number" min="2" max="50" inputmode="numeric" value="${c.need}"></label>
          <label class="f"><span>Ödül üst sınırı (₺, 0 = sınırsız)</span><input id="l-cap" type="number" min="0" step="any" inputmode="decimal" value="${c.cap || 0}"></label>
        </div>
        <div class="f"><span>Damga kazandıran kategoriler <small class="muted">(hiçbiri seçili değilse tüm menü)</small></span>
          <div class="chips loy-cats">${cats.map(k => `<label class="chip-chk"><input type="checkbox" value="${esc(k)}" ${c.cats.includes(k) ? 'checked' : ''}><span>${esc(k)}</span></label>`).join('') || '<span class="muted small">Menüde ürün yok.</span>'}</div></div>
        <p class="small muted" style="margin:0">Örnek: 9 damgada ödül → 9 kahve alan müşterinin 10. kahvesi bedava. Ödül, hesaptaki en pahalı kampanya ürünü kadar indirimdir (üst sınırla).</p>
        <div class="set-actions"><button class="btn primary" type="submit">Kaydet</button><button class="btn" type="button" data-act="loy-list">Müşteri kartları</button></div>
      </form>` : `<p class="muted small" style="margin:0">${c.enabled ? `Açık · ${c.need} damgada 1 ürün bedava.` : 'Kapalı.'} Ayarları işletme sahibi değiştirir.</p>`}
    </section>`;
  }
  function bindSettings(el) {
    const f = el.querySelector('#f-loy'); if (!f) return;
    f.onsubmit = e => {
      e.preventDefault();
      const need = Math.round(+f.querySelector('#l-need').value || 0);
      if (need < 2 || need > 50) return toast('Damga sayısı 2 ile 50 arasında olmalı');
      const loyalty = { enabled: f.querySelector('#l-on').checked, need, cap: Math.max(0, +f.querySelector('#l-cap').value || 0),
        cats: [...f.querySelectorAll('.loy-cats input:checked')].map(i => i.value) };
      save('settings', { ...S.settings, id: 'main', loyalty });
      toast(loyalty.enabled ? `Sadakat programı açık · ${need} damgada ödül` : 'Sadakat programı kapalı');
    };
  }

  /* sahip: müşteri kartları listesi */
  async function listSheet() {
    const b = App.sheet('Müşteri kartları', '<p class="muted">Yükleniyor…</p>', { wide: true });
    let list = [];
    try { list = (await S.db.collection('customers').get()).docs.map(d => ({ ...d.data(), id: d.id })); }
    catch (e) { b.innerHTML = '<div class="empty">Kartlar okunamadı. Bağlantıyı kontrol edin.</div>'; return; }
    list.forEach(c => cache.set(c.id, c));
    list.sort((a, b) => (b.lastAt || 0) - (a.lastAt || 0));
    const need = cfg().need;
    b.innerHTML = list.length ? `
      <p class="small muted" style="margin:0">${list.length} kart · ${list.filter(ready).length} müşterinin ödülü hazır · toplam ${list.reduce((a, c) => a + (+c.rewards || 0), 0)} ödül verildi</p>
      <table class="stack"><thead><tr><th>Müşteri</th><th class="r">Damga</th><th class="r">Ziyaret</th><th class="r">Harcama</th><th>Son gelişi</th><th></th></tr></thead><tbody>
      ${list.map(c => `<tr><td><b>${esc(c.name || '—')}</b><div class="small muted num">${esc(showPhone(c.phone))}</div></td>
        <td class="r num">${+c.stamps || 0}/${need}${ready(c) ? ' <span class="badge ok">Ödül</span>' : ''}</td>
        <td class="r num">${+c.visits || 0}</td><td class="r money">${tl(c.spent)}</td>
        <td class="small">${c.lastAt ? new Date(c.lastAt).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short', year: 'numeric' }) : ''}</td>
        <td class="r nowrap">${window.Review?.url() ? `<button class="btn sm" data-rev="${esc(c.id)}" title="WhatsApp'tan Google yorumu rica et">${c.reviewAskedAt ? '✓ İstendi' : 'Yorum iste'}</button> ` : ''}<button class="btn sm ghost danger" data-del="${esc(c.id)}">Sil</button></td></tr>`).join('')}
      </tbody></table>
      <p class="small muted" style="margin:0">Müşteri kartının silinmesini isterse (KVKK) buradan silebilirsiniz.</p>` : '<div class="empty">Henüz kart yok. Hesap alırken müşterinin telefonunu girerek kart açabilirsiniz.</div>';
    b.onclick = async e => {
      const rv = e.target.closest('[data-rev]');
      if (rv) { const c = cache.get(rv.dataset.rev); if (c && Review.ask(c)) { cache.set(c.id, { ...c, reviewAskedAt: Date.now() }); rv.textContent = '✓ İstendi'; } return; }
      const d = e.target.closest('[data-del]'); if (!d) return;
      const c = cache.get(d.dataset.del);
      if (!await App.ask('Kart silinsin mi?', `${c?.name || showPhone(c?.phone)} kartı ve damgaları silinecek.`, 'Sil', true)) return;
      Store.remove('customers', d.dataset.del); cache.delete(d.dataset.del); toast('Kart silindi'); listSheet();
    };
  }

  return { on, cfg, html, click, calc, commit, settingsHtml, bindSettings, listSheet, normPhone, showPhone };
})();
