/* FöyPlus — Menü (ürün, reçete, seçenek) ve Stok (malzeme, alım, sayım) */
(() => {
  const { S, tl, num, pct, esc, uid, save, remove, products, ingredients, costOf, priceOf, recipeOf, qtyFmt, unitLabel, dayKey, parseDay, toast } = Store;
  const UNITS = [['ml', 'ml (sıvı)'], ['g', 'g (katı)'], ['adet', 'adet']];
  const n = v => { const x = parseFloat(String(v ?? '').replace(',', '.')); return isFinite(x) ? x : 0; };
  const ingOptions = (sel, blank = 'Malzeme seç…') => `<option value="">${blank}</option>` + ingredients().map(i => `<option value="${esc(i.id)}" ${i.id === sel ? 'selected' : ''}>${esc(i.name)} (${unitLabel(i.unit)})</option>`).join('');
  const packs = i => (i.pack?.size ? (+i.stock || 0) / i.pack.size : null);
  const isLow = i => (+i.min || 0) > 0 && (+i.stock || 0) <= +i.min;

  /* ======================= MENÜ ======================= */
  function renderMenu(el) {
    const list = products();
    const groups = {}; list.forEach(p => (groups[p.cat || 'Diğer'] ||= []).push(p));
    el.innerHTML = `
      ${window.Tables?.sampleNote() || ''}
      <div class="view-head">
        <div class="grow"><h1>Menü</h1><p>${Auth.role === 'staff' ? 'Ürünler, satış fiyatları ve reçeteler.' : 'Satış fiyatı, reçeteden hesaplanan maliyet ve ürün başına kâr.'}</p></div>
        ${list.length && window.Share ? '<button class="btn" data-act="share">Paylaşım kartı</button>' : ''}
        ${Auth.role !== 'staff' && list.length ? '<button class="btn" data-act="bulk">Toplu fiyat</button>' : ''}
        <button class="btn primary" data-act="new">+ Yeni ürün</button>
      </div>
      ${window.Pricing?.noteHtml() || ''}
      ${list.length ? Object.entries(groups).map(([g, ps]) => `
        <h3 class="grp"><span class="grp-ic">${window.Art?.catIcon(g) || ''}</span>${esc(g)}</h3>
        <table class="stack menu-t"><thead><tr><th>Ürün</th><th class="r">Fiyat</th><th class="r cost">Maliyet</th><th class="r cost">Kâr</th><th class="r cost">Marj</th><th></th></tr></thead><tbody>
        ${ps.map(p => {
          const c = costOf(p), pr = +p.price || 0, noRec = !(p.recipe || []).length;
          return `<tr data-edit="${esc(p.id)}">
            <td><div class="m-prod">${p.img ? `<img class="m-thumb" src="${esc(p.img)}" alt="" loading="lazy">` : `<span class="m-thumb none" aria-hidden="true">${window.Art?.catIcon(p.cat) || ''}</span>`}<div><b>${esc(p.name)}</b>${Store.isOut(p) ? ' <span class="badge low">Tükendi</span>' : ''}${(p.variants || []).length ? `<div class="small muted">${p.variants.map(v => esc(v.name) + ' ' + (v.priceDelta ? (v.priceDelta > 0 ? '+' : '') + tl(v.priceDelta) : '')).join(' · ')}</div>` : ''}${Allergens.badges(p, esc)}</div></div></td>
            <td class="r money">${tl(pr)}</td>
            <td class="r money cost">${noRec ? '<span class="muted">reçete yok</span>' : tl(c)}</td>
            <td class="r money cost">${noRec ? '' : tl(pr - c)}</td>
            <td class="r cost">${noRec || !pr ? '' : `<span class="marg ${(pr - c) / pr < (window.Pricing?.minMargin() ?? .5) ? 'lo' : ''}">${pct((pr - c) / pr)}</span>`}</td>
            <td class="r nowrap"><button class="btn sm ghost" data-out="${esc(p.id)}">${p.soldOut ? 'Satışa aç' : 'Tükendi'}</button> <button class="btn sm" data-edit="${esc(p.id)}">Düzenle</button></td></tr>`;
        }).join('')}</tbody></table>`).join('')
      : '<div class="empty">Henüz ürün yok. <b>+ Yeni ürün</b> ile başlayın; önce Stok bölümünden malzemeleri eklemek reçete girmeyi kolaylaştırır.</div>'}`;
    el.onclick = e => {
      const o = e.target.closest('[data-out]'); if (o) { const p = S.prod.get(o.dataset.out); if (p) { save('products', { ...p, soldOut: !p.soldOut }); toast(`${p.name} ${p.soldOut ? 'tekrar satışta' : 'tükendi'}`); } return; }
      const a = e.target.closest('[data-act],[data-edit]'); if (!a) return;
      if (a.dataset.act === 'hide-note') return save('settings', { ...S.settings, id: 'main', sampleNote: false });
      if (a.dataset.act === 'new') return editProduct(null);
      if (a.dataset.act === 'bulk') return Pricing.bulkSheet();
      if (a.dataset.act === 'share') return Share.open();
      if (a.dataset.act === 'bulk-low') return Pricing.bulkSheet({ ids: Pricing.low().map(p => p.id), mode: 'target' });
      if (a.dataset.edit) editProduct(a.dataset.edit);
    };
  }

  function editProduct(id) {
    const orig = id ? S.prod.get(id) : null;
    const d = JSON.parse(JSON.stringify(orig || { id: uid('p'), name: '', cat: '', price: 0, recipe: [{ ing: '', qty: 0 }], variants: [], sort: S.prod.size }));
    d.variants = (d.variants || []).map(v => ({
      name: v.name, priceDelta: v.priceDelta || 0,
      swap: (v.changes || []).find(c => c.type === 'swap') || { from: '', to: '' },
      add: (v.changes || []).find(c => c.type === 'add') || { ing: '', qty: 0 },
    }));
    const cats = [...new Set(products().map(p => p.cat).filter(Boolean))];
    let body;

    const toProduct = () => ({
      id: d.id, name: d.name.trim(), cat: d.cat.trim(), price: n(d.price), sort: d.sort ?? 0,
      ...(String(d.desc || '').trim() ? { desc: String(d.desc).trim().slice(0, 140) } : {}), ...(d.img ? { img: d.img } : {}),
      ...((d.allergens || []).length ? { allergens: Allergens.clean(d.allergens) } : {}), ...((d.diet || []).length ? { diet: Allergens.clean(d.diet) } : {}), ...(d.qrHidden ? { qrHidden: true } : {}), ...(d.soldOut ? { soldOut: true } : {}),
      recipe: d.recipe.filter(r => r.ing && n(r.qty) > 0).map(r => ({ ing: r.ing, qty: n(r.qty) })),
      variants: d.variants.filter(v => v.name.trim()).map(v => ({
        name: v.name.trim(), priceDelta: n(v.priceDelta),
        changes: [
          ...(v.swap.from && v.swap.to ? [{ type: 'swap', from: v.swap.from, to: v.swap.to }] : []),
          ...(v.add.ing && n(v.add.qty) > 0 ? [{ type: 'add', ing: v.add.ing, qty: n(v.add.qty) }] : []),
        ],
      })),
    });
    function collect() {
      const q = s => body.querySelector(s);
      d.name = q('#p-name').value; d.cat = q('#p-cat').value; d.price = q('#p-price').value; d.desc = q('#p-desc').value; d.qrHidden = q('#p-qrh').checked;
      body.querySelectorAll('[data-r]').forEach(row => { const r = d.recipe[+row.dataset.r]; r.ing = row.querySelector('select').value; r.qty = row.querySelector('input').value; });
      body.querySelectorAll('[data-v]').forEach(row => {
        const v = d.variants[+row.dataset.v], g = s => row.querySelector(s).value;
        v.name = g('.v-name'); v.priceDelta = g('.v-delta'); v.swap = { from: g('.v-from'), to: g('.v-to') }; v.add = { ing: g('.v-add'), qty: g('.v-addq') };
      });
    }
    function summary() {
      const p = toProduct(), c = costOf(p), pr = p.price;
      const el = body.querySelector('#p-sum');
      if (el) el.innerHTML = `<div><small>Maliyet</small><b class="money">${tl(c)}</b></div><div><small>Kâr</small><b class="money">${tl(pr - c)}</b></div><div><small>Marj</small><b>${pr ? pct((pr - c) / pr) : '—'}</b></div>`
        + p.variants.map(v => { const vc = costOf(p, v.name), vp = priceOf(p, v.name); return `<div class="vsum"><small>${esc(v.name)}</small><b class="money">${tl(vp)} · kâr ${tl(vp - vc)}</b></div>`; }).join('');
      body.querySelectorAll('[data-r]').forEach(row => {
        const r = d.recipe[+row.dataset.r], ing = S.ing.get(r.ing);
        row.querySelector('.r-unit').textContent = ing ? unitLabel(ing.unit) : '';
        row.querySelector('.r-cost').textContent = ing ? tl((ing.cost || 0) * n(r.qty)) : '';
      });
    }
    /* alerjenler: 14 zorunlu alerjen + vegan/vejetaryen; reçetedeki malzemelerden öneri */
    const algSug = () => Allergens.suggest(d.recipe.map(r => S.ing.get(r.ing)?.name)).filter(k => !(d.allergens || []).includes(k));
    function algHtml() {
      const on = new Set([...(d.allergens || []), ...(d.diet || [])]), sug = algSug();
      const chip = a => `<button type="button" class="alg-chip ${sug.includes(a.k) ? 'sug' : ''}" aria-pressed="${on.has(a.k)}" data-alg="${a.k}"${a.hint ? ` title="${esc(a.hint)}"` : ''}>${esc(a.name)}</button>`;
      return `<div class="sub"><h3>Alerjenler</h3><p class="small muted">QR menüde ürünün altında "İçerir: …" olarak görünür. Emin olmadığınız bir alerjen varsa işaretli bırakın.</p></div>
        ${sug.length ? `<div class="note alg-sugbox"><span class="grow">Reçeteye göre bu üründe <b>${sug.map(k => esc(Allergens.name(k))).join(', ')}</b> olabilir.</span><button type="button" class="btn sm" data-alg-sug>İşaretle</button></div>` : ''}
        <div class="alg-chips" role="group" aria-label="Alerjenler">${Allergens.LIST.map(chip).join('')}</div>
        <p class="small muted" style="margin:10px 0 0">Beslenme</p>
        <div class="alg-chips alg-diets" role="group" aria-label="Beslenme">${Allergens.DIET.map(chip).join('')}</div>`;
    }
    function draw() {
      body.innerHTML = `
        <div class="row">
          <label class="f" style="flex:2 1 220px"><span>Ürün adı</span><input id="p-name" value="${esc(d.name)}" placeholder="ör. Latte"></label>
          <label class="f"><span>Kategori</span><input id="p-cat" list="cats" value="${esc(d.cat)}" placeholder="ör. Sıcak kahveler"><datalist id="cats">${cats.map(c => `<option value="${esc(c)}">`).join('')}</datalist></label>
          <label class="f"><span>Satış fiyatı (₺)</span><input id="p-price" type="number" inputmode="decimal" min="0" step="any" value="${esc(d.price)}"></label>
        </div>
        ${window.Media ? Media.field('p-img', d.img, { label: 'Ürün fotoğrafı', hint: 'QR menüde büyük, adisyon ekranında küçük görünür. Kare kırpılır.', kind: 'urun' }) : ''}
        <div class="row">
          <label class="f" style="flex:3 1 260px"><span>Açıklama <small class="muted">(QR menüde görünür, isteğe bağlı)</small></span><input id="p-desc" maxlength="140" value="${esc(d.desc || '')}" placeholder="ör. Çift shot espresso, buharlanmış süt"></label>
          <label class="chk" style="align-self:end;padding-bottom:10px"><input type="checkbox" id="p-qrh" ${d.qrHidden ? 'checked' : ''}> <span>QR menüde gizle</span></label>
        </div>
        ${algHtml()}
        <div class="sub"><h3>Reçete</h3><p class="small muted">Bir porsiyonda kullanılan malzemeler. Satışta bu miktarlar stoktan düşer.</p></div>
        <div class="rlist">${d.recipe.map((r, i) => `<div class="rrow" data-r="${i}">
            <select aria-label="Malzeme">${ingOptions(r.ing)}</select>
            <input type="number" inputmode="decimal" min="0" step="any" value="${esc(r.qty || '')}" placeholder="Miktar" aria-label="Miktar">
            <span class="r-unit muted"></span><span class="r-cost money muted cost"></span>
            <button class="icon-btn" data-del-r="${i}" aria-label="Satırı sil">✕</button></div>`).join('')}</div>
        <div><button class="btn sm" data-add-r>+ Malzeme ekle</button>${ingredients().length ? '' : ' <span class="small muted">Önce <a href="#stok">Stok</a> bölümünden malzeme ekleyin.</span>'}</div>
        <div class="sub"><h3>Seçenekler</h3><p class="small muted">ör. "Laktozsuz": normal süt yerine laktozsuz süt, fiyat farkı +₺10. Ya da "Ekstra shot": 9 g kahve ekle.</p></div>
        ${d.variants.map((v, i) => `<div class="vrow card" data-v="${i}">
            <div class="row">
              <label class="f" style="flex:2 1 160px"><span>Seçenek adı</span><input class="v-name" value="${esc(v.name)}" placeholder="ör. Laktozsuz"></label>
              <label class="f"><span>Fiyat farkı (₺)</span><input class="v-delta" type="number" inputmode="decimal" step="any" value="${esc(v.priceDelta || '')}" placeholder="0"></label>
              <button class="icon-btn" data-del-v="${i}" aria-label="Seçeneği sil">✕</button>
            </div>
            <div class="row">
              <label class="f"><span>Değiştir</span><select class="v-from">${ingOptions(v.swap.from, '—')}</select></label>
              <label class="f"><span>yerine</span><select class="v-to">${ingOptions(v.swap.to, '—')}</select></label>
            </div>
            <div class="row">
              <label class="f"><span>Ekle</span><select class="v-add">${ingOptions(v.add.ing, '—')}</select></label>
              <label class="f"><span>Miktar</span><input class="v-addq" type="number" inputmode="decimal" min="0" step="any" value="${esc(v.add.qty || '')}"></label>
            </div></div>`).join('')}
        <div><button class="btn sm" data-add-v>+ Seçenek ekle</button></div>
        <div class="psum cost" id="p-sum"></div>
        <div class="sheet-foot">
          ${orig ? '<button class="btn danger" data-del style="margin-inline-end:auto">Ürünü sil</button>' : ''}
          <button class="btn" data-close>Vazgeç</button><button class="btn primary" data-save>Kaydet</button>
        </div>`;
      summary();
      window.Media?.bindField(body, 'p-img', 'urun', url => { collect(); d.img = url; draw(); });
    }
    body = App.sheet(orig ? orig.name : 'Yeni ürün', '', { wide: true });
    draw();
    body.oninput = () => { collect(); summary(); };
    body.onchange = () => { collect(); summary(); };
    body.onclick = async e => {
      const ac = e.target.closest('[data-alg]');
      if (ac) {
        collect(); const k = ac.dataset.alg, key = Allergens.DIET.some(x => x.k === k) ? 'diet' : 'allergens';
        const set = new Set(d[key] || []); set.has(k) ? set.delete(k) : set.add(k);
        if (key === 'diet' && k === 'vegan' && set.has('vegan')) set.add('vejetaryen');
        d[key] = [...set]; draw(); return;
      }
      if (e.target.closest('[data-alg-sug]')) { collect(); d.allergens = [...new Set([...(d.allergens || []), ...algSug()])]; draw(); return; }
      const t = e.target.closest('button'); if (!t) return;
      if ('addR' in t.dataset) { collect(); d.recipe.push({ ing: '', qty: '' }); draw(); }
      else if (t.dataset.delR) { collect(); d.recipe.splice(+t.dataset.delR, 1); draw(); }
      else if ('addV' in t.dataset) { collect(); d.variants.push({ name: '', priceDelta: '', swap: { from: '', to: '' }, add: { ing: '', qty: '' } }); draw(); }
      else if (t.dataset.delV) { collect(); d.variants.splice(+t.dataset.delV, 1); draw(); }
      else if ('save' in t.dataset) {
        collect(); const p = toProduct();
        if (!p.name) { toast('Ürün adı girin'); return body.querySelector('#p-name').focus(); }
        save('products', p); App.closeSheet(); toast(`${p.name} kaydedildi`);
      } else if ('del' in t.dataset) {
        const name = orig.name;
        if (await App.ask(`${name} silinsin mi?`, 'Ürün menüden kalkar. Geçmiş fişler ve analizler etkilenmez.', 'Sil', true)) { remove('products', orig.id); toast(`${name} silindi`); }
      }
    };
  }

  /* ======================= STOK ======================= */
  let recent = [], recentLoaded = false;
  async function loadRecent() {
    try {
      recent = (await Store.range('purchases', Date.now() - 60 * 864e5, Date.now() + 864e5)).sort((a, b) => b.ts - a.ts);
      recentLoaded = true; Store.emit();
    } catch (e) { console.warn(e); }
  }

  function renderStock(el) {
    const list = ingredients(), low = list.filter(isLow);
    el.innerHTML = `
      <div class="view-head">
        <div class="grow"><h1>Stok</h1><p>Satışlar reçeteye göre stoktan düşer; alım girince stok ve maliyet güncellenir.</p></div>
        <button class="btn" data-act="new-ing">+ Yeni malzeme</button>
        ${list.length || products().length ? '<button class="btn" data-act="waste">Fire kaydı</button>' : ''}
        <button class="btn primary" data-act="buy" ${list.length ? '' : 'disabled'}>Alım gir</button>
      </div>
      ${low.length ? `<div class="note warn"><b>Azalan stok:</b><span class="grow">${low.map(i => esc(i.name) + ' (' + stockText(i) + ')').join(', ')}</span><button class="btn sm" data-act="buy">Alım gir</button></div>` : ''}
      ${list.length ? `<table class="stack"><thead><tr><th>Malzeme</th><th class="r">Eldeki stok</th><th class="r cost">Maliyet</th><th>Durum</th><th></th></tr></thead><tbody>
        ${list.map(i => `<tr>
          <td><b>${esc(i.name)}</b><div class="small muted">${i.pack?.size ? `1 ${esc(i.pack.name || 'paket')} = ${qtyFmt(i.pack.size, i.unit)}` : esc(unitLabel(i.unit))}</div></td>
          <td class="r"><span class="num">${stockText(i)}</span>${i.pack?.size ? `<div class="small muted num">${qtyFmt(+i.stock || 0, i.unit)}</div>` : ''}</td>
          <td class="r cost"><span class="money">${i.pack?.size ? tl((i.cost || 0) * i.pack.size) + ' / ' + esc(i.pack.name || 'paket') : tl(i.cost || 0) + ' / ' + unitLabel(i.unit)}</span>${i.pack?.size ? `<div class="small muted money">${costPerUnit(i)}</div>` : ''}</td>
          <td>${(+i.stock || 0) < 0 ? '<span class="badge low">Eksiye düştü</span>' : isLow(i) ? '<span class="badge low">Azaldı</span>' : '<span class="badge ok">Yeterli</span>'}</td>
          <td class="r"><button class="btn sm" data-ing="${esc(i.id)}">Düzenle</button></td></tr>`).join('')}
      </tbody></table>` : '<div class="empty">Henüz malzeme yok. <b>+ Yeni malzeme</b> ile süt, kahve çekirdeği, bardak gibi malzemeleri ekleyin.</div>'}
      <div class="owner-only"><div class="sub" style="margin-top:28px"><h2>Son alımlar</h2><p class="small muted">Son 60 gün</p></div>
      ${!recentLoaded ? '<p class="muted">Yükleniyor…</p>' : recent.length ? `<table class="stack"><thead><tr><th>Tarih</th><th>Alınanlar</th><th class="r">Tutar</th><th></th></tr></thead><tbody>
        ${recent.map(p => `<tr><td class="num">${new Date(p.ts).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short', year: 'numeric' })}</td>
          <td>${(p.lines || []).map(l => `${num(l.packs)} ${esc(l.packName || 'paket')} ${esc(l.name)}`).join(', ')}</td>
          <td class="r money"><b>${tl(p.total)}</b></td><td class="r"><button class="btn sm ghost" data-delp="${esc(p.id)}">Sil</button></td></tr>`).join('')}
      </tbody></table>` : '<div class="empty small">Bu dönemde alım yok.</div>'}</div>`;
    el.onclick = async e => {
      const a = e.target.closest('[data-act],[data-ing],[data-delp]'); if (!a) return;
      if (a.dataset.act === 'new-ing') editIng(null);
      else if (a.dataset.act === 'buy') buy();
      else if (a.dataset.act === 'waste') Waste.open();
      else if (a.dataset.ing) editIng(a.dataset.ing);
      else if (a.dataset.delp) delPurchase(a.dataset.delp);
    };
  }
  const stockText = i => i.pack?.size ? `${num(packs(i), 1)} ${i.pack.name || 'paket'}` : qtyFmt(+i.stock || 0, i.unit);
  const costPerUnit = i => i.unit === 'ml' ? tl((i.cost || 0) * 1000) + ' / L' : i.unit === 'g' ? tl((i.cost || 0) * 1000) + ' / kg' : tl(i.cost || 0) + ' / adet';

  function editIng(id) {
    const o = id ? S.ing.get(id) : null;
    const size = o?.pack?.size || '';
    const b = App.sheet(o ? o.name : 'Yeni malzeme', `
      <div class="row">
        <label class="f" style="flex:2 1 200px"><span>Malzeme adı</span><input id="i-name" value="${esc(o?.name || '')}" placeholder="ör. Normal süt"></label>
        <label class="f"><span>Birim</span><select id="i-unit">${UNITS.map(([v, l]) => `<option value="${v}" ${(o?.unit || 'ml') === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      </div>
      <div class="row">
        <label class="f"><span>Paket adı</span><input id="i-pname" value="${esc(o?.pack?.name || '')}" placeholder="ör. kutu, paket, koli"></label>
        <label class="f"><span>1 paket kaç <span class="u"></span>?</span><input id="i-psize" type="number" inputmode="decimal" min="0" step="any" value="${esc(size)}" placeholder="ör. 1000"></label>
        <label class="f cost"><span>Paket fiyatı (₺)</span><input id="i-pprice" type="number" inputmode="decimal" min="0" step="any" value="${o ? esc(Math.round((o.cost || 0) * (size || 1) * 100) / 100) : ''}"></label>
      </div>
      <div class="row">
        <label class="f"><span>Elde olan (<span class="pu">paket</span>)</span><input id="i-stock" type="number" inputmode="decimal" step="any" value="${o ? esc(Math.round((size ? (o.stock || 0) / size : o.stock || 0) * 100) / 100) : ''}" placeholder="0"></label>
        <label class="f"><span>Uyarı eşiği (<span class="pu">paket</span>)</span><input id="i-min" type="number" inputmode="decimal" min="0" step="any" value="${o?.min ? esc(Math.round((size ? o.min / size : o.min) * 100) / 100) : ''}" placeholder="ör. 3"></label>
      </div>
      <p class="small muted" style="margin:0">"Elde olan" alanını değiştirmek sayım düzeltmesidir. Yeni gelen mal için <b>Alım gir</b> kullanın; o zaman maliyet de ortalamaya katılır.</p>
      <div class="sheet-foot">${o ? '<button class="btn danger" data-del style="margin-inline-end:auto">Sil</button>' : ''}<button class="btn" data-close>Vazgeç</button><button class="btn primary" data-save>Kaydet</button></div>`);
    const q = s => b.querySelector(s);
    const labels = () => {
      const u = q('#i-unit').value, ps = n(q('#i-psize').value), pn = q('#i-pname').value.trim();
      b.querySelectorAll('.u').forEach(x => x.textContent = unitLabel(u));
      b.querySelectorAll('.pu').forEach(x => x.textContent = ps ? (pn || 'paket') : unitLabel(u));
    };
    labels(); b.oninput = labels;
    b.onclick = async e => {
      const t = e.target.closest('button'); if (!t) return;
      if ('save' in t.dataset) {
        const name = q('#i-name').value.trim(); if (!name) { toast('Malzeme adı girin'); return q('#i-name').focus(); }
        const unit = q('#i-unit').value, ps = n(q('#i-psize').value), mul = ps || 1;
        const ing = { ...(o || {}), id: o?.id || uid('i'), name, unit,
          pack: ps ? { name: q('#i-pname').value.trim() || 'paket', size: ps } : null,
          cost: n(q('#i-pprice').value) / mul, lastPackPrice: n(q('#i-pprice').value),
          stock: Math.round(n(q('#i-stock').value) * mul * 100) / 100, min: n(q('#i-min').value) * mul };
        const before = window.Pricing?.snapshot();
        save('ingredients', ing); App.closeSheet(); toast(`${name} kaydedildi`);
        if (before) setTimeout(() => Pricing.afterCostChange(before), 400);
      } else if ('del' in t.dataset) {
        const used = products().filter(p => (p.recipe || []).some(r => r.ing === o.id));
        if (await App.ask(`${o.name} silinsin mi?`, used.length ? `Bu malzeme şu ürünlerin reçetesinde: ${used.map(p => p.name).join(', ')}. Silerseniz bu ürünlerin maliyeti eksik hesaplanır.` : 'Malzeme stok listesinden kalkar.', 'Sil', true)) remove('ingredients', o.id);
      }
    };
  }

  function buy() {
    const lines = [{ ing: '', packs: '', price: '' }];
    let date = dayKey(new Date());
    const b = App.sheet('Alım gir', '', { wide: true });
    function draw() {
      b.innerHTML = `
        <label class="f" style="max-width:220px"><span>Tarih</span><input id="b-date" type="date" value="${date}"></label>
        <div class="blist">${lines.map((l, i) => { const ing = S.ing.get(l.ing); return `<div class="brow" data-b="${i}">
            <label class="f"><span>Malzeme</span><select>${ingOptions(l.ing)}</select></label>
            <label class="f"><span>Adet (${esc(ing?.pack?.name || (ing ? unitLabel(ing.unit) : 'paket'))})</span><input class="b-packs" type="number" inputmode="decimal" min="0" step="any" value="${esc(l.packs)}" placeholder="ör. 12"></label>
            <label class="f cost"><span>Birim fiyat (₺)</span><input class="b-price" type="number" inputmode="decimal" min="0" step="any" value="${esc(l.price)}"></label>
            <div class="b-sum cost"><small>Tutar</small><b class="money">${tl(n(l.packs) * n(l.price))}</b></div>
            <button class="icon-btn" data-del="${i}" aria-label="Satırı sil" ${lines.length > 1 ? '' : 'disabled'}>✕</button></div>`; }).join('')}</div>
        <div><button class="btn sm" data-add>+ Satır ekle</button></div>
        <div class="bill-total cost"><span>Toplam</span><b class="money" id="b-total">${tl(lines.reduce((a, l) => a + n(l.packs) * n(l.price), 0))}</b></div>
        <div class="sheet-foot"><button class="btn" data-close>Vazgeç</button><button class="btn primary" data-save>Kaydet</button></div>`;
    }
    const collect = () => {
      date = b.querySelector('#b-date').value || date;
      b.querySelectorAll('[data-b]').forEach(row => { const l = lines[+row.dataset.b]; l.ing = row.querySelector('select').value; l.packs = row.querySelector('.b-packs').value; l.price = row.querySelector('.b-price').value; });
    };
    draw();
    b.onchange = e => {
      collect();
      if (e.target.tagName === 'SELECT') { const row = e.target.closest('[data-b]'); const l = lines[+row.dataset.b]; const ing = S.ing.get(l.ing); if (ing && !n(l.price)) l.price = ing.lastPackPrice || Math.round((ing.cost || 0) * (ing.pack?.size || 1) * 100) / 100 || ''; draw(); }
    };
    b.oninput = () => { collect(); b.querySelectorAll('[data-b]').forEach(row => { const l = lines[+row.dataset.b]; row.querySelector('.b-sum b').textContent = tl(n(l.packs) * n(l.price)); }); b.querySelector('#b-total').textContent = tl(lines.reduce((a, l) => a + n(l.packs) * n(l.price), 0)); };
    b.onclick = async e => {
      const t = e.target.closest('button'); if (!t) return;
      if ('add' in t.dataset) { collect(); lines.push({ ing: '', packs: '', price: '' }); draw(); }
      else if (t.dataset.del) { collect(); lines.splice(+t.dataset.del, 1); draw(); }
      else if ('save' in t.dataset) {
        collect();
        const ok = lines.filter(l => l.ing && n(l.packs) > 0);
        if (!ok.length) return toast('En az bir malzeme ve adet girin');
        t.disabled = true;
        const rec = { ts: parseDay(date, new Date().toTimeString().slice(0, 5)), lines: [], total: 0 };
        const touched = new Map();
        for (const l of ok) {
          const ing = touched.get(l.ing) || { ...S.ing.get(l.ing) };
          const size = ing.pack?.size || 1, qty = n(l.packs) * size;
          const unitPrice = n(l.price) ? n(l.price) / size : (ing.cost || 0);   // fiyat girilmediyse ortalama maliyet bozulmasın
          const have = Math.max(0, +ing.stock || 0);
          ing.cost = have + qty > 0 ? (have * (ing.cost || 0) + qty * unitPrice) / (have + qty) : unitPrice;   // ağırlıklı ortalama
          ing.stock = Math.round(((+ing.stock || 0) + qty) * 100) / 100;
          if (n(l.price)) ing.lastPackPrice = n(l.price);
          touched.set(l.ing, ing);
          const lineTotal = Math.round(qty * unitPrice * 100) / 100;
          rec.lines.push({ ing: ing.id, name: ing.name, packName: ing.pack?.name || unitLabel(ing.unit), packs: n(l.packs), packPrice: unitPrice * size, qty, total: lineTotal });
          rec.total += lineTotal;
        }
        const before = window.Pricing?.snapshot();
        try { const saved = await Store.addDoc('purchases', rec); recent.unshift(saved); }
        catch (err) { console.error(err); t.disabled = false; return toast('Alım kaydedilemedi'); }
        touched.forEach(ing => save('ingredients', ing));
        App.closeSheet(); toast(`Alım kaydedildi · ${tl(rec.total)}`);
        if (before) setTimeout(() => Pricing.afterCostChange(before), 400);
      }
    };
  }

  async function delPurchase(id) {
    const p = recent.find(x => x.id === id); if (!p) return;
    if (!await App.ask('Alım silinsin mi?', `${tl(p.total)} tutarındaki alım silinecek ve miktarları stoktan düşülecek. Ortalama maliyet geri alınmaz.`, 'Sil', true)) return;
    try { await Store.delDoc('purchases', id); } catch (e) { return toast('Silinemedi'); }
    const touched = new Map();
    for (const l of p.lines || []) { const ing = touched.get(l.ing) || (S.ing.get(l.ing) && { ...S.ing.get(l.ing) }); if (!ing) continue; ing.stock = Math.round(((+ing.stock || 0) - l.qty) * 100) / 100; touched.set(l.ing, ing); }
    touched.forEach(ing => save('ingredients', ing));
    recent = recent.filter(x => x.id !== id); Store.emit(); toast('Alım silindi');
  }

  /* azalan stok: Masalar şeridi ve kasa kapanışı için (maliyet içermez) */
  window.LowStock = { list: () => ingredients().filter(isLow).sort((a, b) => (+a.stock || 0) / a.min - (+b.stock || 0) / b.min)
    .map(i => ({ name: i.name, left: (+i.stock || 0) <= 0 ? 'bitti' : stockText(i) + ' kaldı', neg: (+i.stock || 0) <= 0 })) };

  App.register('menu', { live: true, render: renderMenu });
  App.register('stok', { live: true, enter: () => { if (Auth.role !== 'staff') loadRecent(); }, render: renderStock });
})();
