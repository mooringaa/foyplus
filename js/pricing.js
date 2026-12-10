/* FöyPlus — fiyatlandırma: hedef marj, marj uyarısı ve toplu fiyat güncelleme
 *   settings/main.marginMin  en düşük kabul edilen brüt marj (0–1, varsayılan 0,6 = %60)
 * Marj = (satış fiyatı − reçete maliyeti) / satış fiyatı. Maliyet, malzemelerin ağırlıklı ortalama alış fiyatından gelir;
 * alım girildiğinde maliyet değişir, bu modül marjı hedefin altına düşen ürünleri bildirir.
 */
window.Pricing = (() => {
  const { S, esc, tl, pct, toast, save, costOf, products } = Store;
  const r2 = x => Math.round(x * 100) / 100;
  const minMargin = () => { const m = +S.settings.marginMin; return m > 0 && m < 1 ? m : 0.6; };
  const marginOf = (p, price = +p.price || 0) => { if (!(p.recipe || []).length || !price) return null; return (price - costOf(p)) / price; };
  const low = () => products().filter(p => { const m = marginOf(p); return m != null && m < minMargin(); });
  const owner = () => Auth.role !== 'staff';

  /* Menü sayfasının üstündeki uyarı */
  function noteHtml() {
    if (!owner()) return '';
    const l = low(); if (!l.length) return '';
    return `<div class="note warn marg-note"><span class="grow"><b>${l.length} ürünün marjı hedefin (%${Math.round(minMargin() * 100)}) altında:</b> ${l.slice(0, 4).map(p => `${esc(p.name)} <span class="muted">${pct(marginOf(p))}</span>`).join(', ')}${l.length > 4 ? ` ve ${l.length - 4} ürün daha` : ''}</span><button class="btn sm" data-act="bulk-low">Fiyatları düzelt</button></div>`;
  }

  /* alım öncesi/sonrası karşılaştırma: maliyet artışıyla hedefin altına yeni düşenler */
  const snapshot = () => new Map(products().map(p => [p.id, marginOf(p)]));
  function afterCostChange(before) {
    if (!owner()) return;
    const min = minMargin();
    const fell = products().filter(p => { const a = before.get(p.id), b = marginOf(p); return b != null && b < min && (a == null || a >= min || b < a - 0.005); });
    if (!fell.length) return;
    const b = App.sheet('Maliyet arttı', `
      <p style="margin:0">Bu maliyet değişikliğiyle <b>${fell.length} ürünün</b> marjı %${Math.round(min * 100)} hedefinin altına düştü ya da daha da düştü:</p>
      <table class="stack"><thead><tr><th>Ürün</th><th class="r">Maliyet</th><th class="r">Fiyat</th><th class="r">Marj</th></tr></thead><tbody>
      ${fell.map(p => `<tr><td><b>${esc(p.name)}</b></td><td class="r money">${tl(costOf(p))}</td><td class="r money">${tl(p.price)}</td><td class="r"><span class="marg lo">${before.get(p.id) != null ? pct(before.get(p.id)) + ' → ' : ''}${pct(marginOf(p))}</span></td></tr>`).join('')}</tbody></table>
      <div class="sheet-foot"><button class="btn" data-close>Sonra</button><button class="btn primary" id="pf-go">Fiyatları güncelle</button></div>`, { wide: true });
    b.querySelector('#pf-go').onclick = () => bulkSheet({ ids: fell.map(p => p.id), mode: 'target' });
  }

  /* ---------- toplu fiyat güncelleme ---------- */
  function bulkSheet({ ids = null, mode = 'pct' } = {}) {
    const cats = [...new Set(products().map(p => p.cat || 'Diğer'))];
    const st = { mode, val: mode === 'target' ? Math.round(minMargin() * 100) : mode === 'pct' ? 10 : 5, round: 5, cats: [], onlyLow: false, variants: false, skip: new Set(), ids, target: Math.round(minMargin() * 100) };
    const b = App.sheet('Toplu fiyat güncelleme', '<div id="bulk"></div>', { wide: true });
    const box = b.querySelector('#bulk');

    const roundUp = v => st.round ? Math.ceil(v / st.round - 1e-9) * st.round : r2(v);
    const scope = () => products().filter(p => (st.ids ? st.ids.includes(p.id) : true)
      && (!st.cats.length || st.cats.includes(p.cat || 'Diğer'))
      && (!st.onlyLow || (marginOf(p) ?? 1) < minMargin()));
    function newPrice(p) {
      const old = +p.price || 0, v = +st.val || 0;
      if (st.mode === 'pct') return roundUp(old * (1 + v / 100));
      if (st.mode === 'add') return roundUp(old + v);
      const c = costOf(p), m = Math.min(95, Math.max(1, v)) / 100;                 // hedef marj: fiyat = maliyet / (1 − marj)
      if (!(p.recipe || []).length || !c) return old;
      const t = roundUp(c / (1 - m)); return t > old ? t : old;                    // hedef marja çekerken fiyat düşürülmez
    }
    function rows() {
      return scope().map(p => { const np = newPrice(p); return { p, old: +p.price || 0, np, om: marginOf(p), nm: marginOf(p, np), same: Math.abs(np - (+p.price || 0)) < 0.005 }; });
    }
    function draw() {
      const rs = rows(), chg = rs.filter(r => !r.same && !st.skip.has(r.p.id));
      box.innerHTML = `
        <div class="seg" role="group" aria-label="Yöntem">
          <button data-m="pct" aria-pressed="${st.mode === 'pct'}">% zam</button><button data-m="add" aria-pressed="${st.mode === 'add'}">₺ ekle</button><button data-m="target" aria-pressed="${st.mode === 'target'}">Hedef marja çek</button></div>
        <div class="row">
          <label class="f"><span>${st.mode === 'pct' ? 'Zam oranı (%)' : st.mode === 'add' ? 'Eklenecek tutar (₺)' : 'Hedef marj (%)'}</span><input id="b-val" type="number" inputmode="decimal" step="any" value="${esc(st.val)}"></label>
          <label class="f"><span>Yukarı yuvarla</span><select id="b-round">${[[0, 'Yuvarlama yok'], [0.5, '0,50 ₺'], [1, '1 ₺'], [5, '5 ₺'], [10, '10 ₺']].map(([v, l]) => `<option value="${v}" ${+st.round === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
          <label class="f"><span>Hedef en düşük marj (%)</span><input id="b-min" type="number" min="1" max="95" inputmode="numeric" value="${Math.round(minMargin() * 100)}"></label>
        </div>
        ${st.ids ? `<p class="small muted" style="margin:0">${st.ids.length} seçili ürün · <button class="linkish" data-all>Tüm menüyü göster</button></p>`
          : `<div class="chips b-cats">${cats.map(c => `<label class="chip-chk"><input type="checkbox" value="${esc(c)}" ${st.cats.includes(c) ? 'checked' : ''}><span>${esc(c)}</span></label>`).join('')}</div>
          <label class="chk"><input type="checkbox" id="b-low" ${st.onlyLow ? 'checked' : ''}> <span>Sadece marjı hedefin altındaki ürünler</span></label>`}
        ${st.mode === 'pct' ? `<label class="chk"><input type="checkbox" id="b-var" ${st.variants ? 'checked' : ''}> <span>Seçenek fiyat farklarını da aynı oranda artır (ör. Double +₺20 → +₺22)</span></label>` : ''}
        ${rs.length ? `<table class="stack bulk-t"><thead><tr><th></th><th>Ürün</th><th class="r">Maliyet</th><th class="r">Fiyat</th><th class="r">Marj</th></tr></thead><tbody>
          ${rs.map(r => `<tr class="${r.same ? 'muted' : ''}"><td><input type="checkbox" data-sk="${esc(r.p.id)}" ${r.same ? 'disabled' : st.skip.has(r.p.id) ? '' : 'checked'} aria-label="${esc(r.p.name)} güncellensin"></td>
            <td><b>${esc(r.p.name)}</b> <span class="small muted">${esc(r.p.cat || '')}</span></td>
            <td class="r money">${(r.p.recipe || []).length ? tl(costOf(r.p)) : '<span class="muted small">reçete yok</span>'}</td>
            <td class="r money">${r.same ? tl(r.old) : `<s class="muted">${tl(r.old)}</s> <b>${tl(r.np)}</b>`}</td>
            <td class="r">${r.om == null ? '' : r.same ? `<span class="marg ${r.om < minMargin() ? 'lo' : ''}">${pct(r.om)}</span>` : `<span class="muted small">${pct(r.om)} →</span> <span class="marg ${r.nm < minMargin() ? 'lo' : ''}">${pct(r.nm)}</span>`}</td></tr>`).join('')}
          </tbody></table>` : '<div class="empty small">Bu seçimde ürün yok.</div>'}
        <p class="small muted" style="margin:0">Masalarda açık siparişlerin fiyatı değişmez; yeni eklenen ürünler yeni fiyatla girer. QR menü hemen güncellenir.</p>
        <div class="sheet-foot"><button class="btn" data-close>Vazgeç</button><button class="btn primary" id="b-go" ${chg.length ? '' : 'disabled'}>${chg.length ? `${chg.length} ürünü güncelle` : 'Değişiklik yok'}</button></div>`;
    }
    box.oninput = box.onchange = e => {
      const t = e.target;
      if (t.id === 'b-val') st.val = t.value;
      else if (t.id === 'b-round') st.round = +t.value;
      else if (t.id === 'b-min') { const m = Math.round(+t.value); if (m >= 1 && m <= 95) { save('settings', { ...S.settings, id: 'main', marginMin: m / 100 }); if (st.mode === 'target') st.val = m; } }
      else if (t.id === 'b-low') st.onlyLow = t.checked;
      else if (t.id === 'b-var') st.variants = t.checked;
      else if (t.closest('.b-cats')) st.cats = [...box.querySelectorAll('.b-cats input:checked')].map(i => i.value);
      else if (t.dataset.sk) { t.checked ? st.skip.delete(t.dataset.sk) : st.skip.add(t.dataset.sk); }
      else return;
      if (e.type === 'input' && (t.id === 'b-val' || t.id === 'b-min')) { const pos = t.selectionStart; draw(); const n = box.querySelector('#' + t.id); n?.focus(); try { n.setSelectionRange(pos, pos); } catch { } return; }
      draw();
    };
    box.onclick = e => {
      const m = e.target.closest('[data-m]'); if (m) { st.mode = m.dataset.m; st.val = st.mode === 'target' ? Math.round(minMargin() * 100) : st.mode === 'pct' ? 10 : 5; return draw(); }
      if (e.target.closest('[data-all]')) { st.ids = null; return draw(); }
      if (e.target.id === 'b-go') {
        const chg = rows().filter(r => !r.same && !st.skip.has(r.p.id)), now = Date.now();
        for (const r of chg) {
          const p = { ...r.p, price: r.np, priceChangedAt: now, prevPrice: r.old };
          if (st.mode === 'pct' && st.variants) p.variants = (p.variants || []).map(v => ({ ...v, priceDelta: v.priceDelta ? Math.ceil(v.priceDelta * (1 + (+st.val || 0) / 100) - 1e-9) : v.priceDelta }));
          save('products', p);
        }
        App.closeSheet(); toast(`${chg.length} ürünün fiyatı güncellendi`);
      }
    };
    draw();
  }

  return { minMargin, marginOf, low, noteHtml, snapshot, afterCostChange, bulkSheet };
})();
