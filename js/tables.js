/* FöyPlus — Masalar: +1 sipariş, duraklat/devam, hesap al, masa taşı */
(() => {
  const { S, tl, esc, num, save, moveStock, recipeOf, priceOf, costOf, products, toast, isOut, salePrice } = Store;
  let outMode = false;          // ürünlere dokununca tükendi aç/kapa
  const STATE = {
    empty: { label: 'Boş', cls: '' },
    open: { label: 'Sipariş alınıyor', cls: 'is-open' },
    paused: { label: 'Duraklatıldı', cls: 'is-paused' },
    paid: { label: 'Hesap alındı', cls: 'is-paid' },
  };
  let cat = '';                 // seçili kategori
  let pq = '';                  // ürün araması (adisyon ekranı)
  const norm = x => String(x || '').toLocaleLowerCase('tr').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ı/g, 'i');
  let today = { total: 0, count: 0, loaded: false };
  let tick;
  /* Liste mi kat planı mı: cihaza göre hatırlanır (geniş ekranda plan, telefonda liste ile başlar) */
  const VKEY = 'foyplus-tview';
  const viewMode = () => { try { const v = localStorage.getItem(VKEY); if (v) return v; } catch (e) {} return innerWidth > 760 ? 'plan' : 'list'; };
  const setView = v => { try { localStorage.setItem(VKEY, v); } catch (e) {} };

  const clone = o => JSON.parse(JSON.stringify(o));
  const tableNo = () => { const m = location.hash.match(/^#masalar-(\d+)$/); return m ? +m[1] : null; };
  const getTable = no => S.tables.get('t' + no) || { id: 't' + no, no, state: 'empty', items: [] };
  const totalOf = t => (t.items || []).reduce((a, l) => a + l.price * l.qty, 0);
  const countOf = t => (t.items || []).reduce((a, l) => a + l.qty, 0);
  const since = ts => { if (!ts) return ''; const m = Math.max(0, Math.round((Date.now() - ts) / 60000)); return m < 60 ? m + ' dk' : Math.floor(m / 60) + ' sa ' + (m % 60) + ' dk'; };

  async function loadToday() {
    if (Auth.role === 'staff') return;          // çalışan ciroyu görmez (veritabanı da izin vermez)
    const d = new Date(); d.setHours(0, 0, 0, 0);
    try {
      const rows = await Store.range('orders', d.getTime(), d.getTime() + 864e5);
      const live = rows.filter(o => !o.historical);
      today = { total: live.reduce((a, o) => a + (o.total || 0), 0), count: live.length, loaded: true };
      Store.emit();
    } catch (e) { console.warn(e); }
  }

  /* ---------- sipariş işlemleri ---------- */
  const lineKey = (pid, variant, note) => pid + '|' + (variant || '') + (note ? '|' + note : '');
  function addItem(no, p, variant = '', note = '', qty = 1) {
    if (!S.register) { Register.ensureOpen().then(ok => ok && addItem(no, p, variant, note, qty)); return; }   // kasa kapalıysa önce aç
    const t = clone(getTable(no));
    const sp = salePrice(p, variant);
    const k = lineKey(p.id, variant, note) + (sp.rule ? '|hh' : '');
    let line = t.items.find(l => l.k === k);
    if (!line) {
      line = { k, pid: p.id, name: p.name, variant, price: sp.price, cost: Math.round(costOf(p, variant) * 100) / 100, qty: 0, recipe: recipeOf(p, variant), ...(note ? { note } : {}),
        ...(sp.rule ? { hh: sp.rule.name || 'Happy hour', listPrice: sp.list } : {}) };
      t.items.push(line);
    }
    line.qty += qty;
    if (t.state === 'empty' || t.state === 'paid') { t.openedAt = Date.now(); t.items = t.items.filter(l => l.qty > 0); }
    t.state = 'open';                         // sipariş girmek duraklatmayı bırakır
    t.updatedAt = Date.now();
    save('tables', t);
    moveStock(line.recipe, qty, -1);
  }
  function changeQty(no, k, delta) {
    const t = clone(getTable(no));
    const line = t.items.find(l => l.k === k); if (!line) return;
    if (delta > 0) { const p = S.prod.get(line.pid); if (p) return addItem(no, p, line.variant, line.note || ''); line.qty++; moveStock(line.recipe || [], 1, -1); }
    else { line.qty--; moveStock(line.recipe || [], 1, +1); }
    t.items = t.items.filter(l => l.qty > 0);
    if (!t.items.length) { t.state = 'empty'; delete t.openedAt; }
    t.updatedAt = Date.now();
    save('tables', t);
  }
  function setState(no, state) {
    const t = clone(getTable(no)); t.state = state; t.updatedAt = Date.now(); save('tables', t);
  }
  async function clearTable(no, restore) {
    const t = getTable(no);
    if (restore && countOf(t)) {
      const ok = await App.ask(`Masa ${no} boşaltılsın mı?`, `${countOf(t)} ürün iptal edilecek ve malzemeleri stoğa geri eklenecek.`, 'Boşalt', true);
      if (!ok) return;
      for (const l of t.items) moveStock(l.recipe || [], l.qty, +1);
    }
    save('tables', { id: t.id, no, state: 'empty', items: [], updatedAt: Date.now() });
    if (tableNo()) location.hash = '#masalar';
  }

  /* ---------- hesap: tamamı ya da seçilen ürünler (parçalı), nakit / kart / ikisi birden (karma) ---------- */
  function checkout(no) {
    const t0 = getTable(no);
    if (!totalOf(t0)) return;
    const sel = {}; t0.items.forEach(l => sel[l.k] = l.qty);           // ödenecek adetler (varsayılan: hepsi)
    let split = false, mixed = false;
    let eq = !!t0.eq?.paid?.length, eqN = t0.eq?.n || 2;                  // kişi sayısına eşit bölme (paylar masada saklanır)
    const eqLocked = () => !!getTable(no).eq?.paid?.length;
    const r2 = x => Math.round(x * 100) / 100;
    const n = v => { const x = parseFloat(String(v ?? '').replace(',', '.')); return isFinite(x) ? x : 0; };
    const b = App.sheet(`Masa ${no} · Hesap`, '<div id="co"></div>');
    const box = b.querySelector('#co');
    let disc = '', cashPart = '';
    const loy = { cust: null, redeem: false };                          // sadakat kartı

    const lines = () => getTable(no).items || [];
    const chosen = () => lines().map(l => ({ ...l, pay: Math.min(l.qty, split ? sel[l.k] ?? 0 : l.qty) })).filter(l => l.pay > 0);
    const sub = () => r2(chosen().reduce((a, l) => a + l.price * l.pay, 0));
    const reward = () => window.Loyalty?.on() ? Loyalty.calc(loy, chosen()).reward : 0;
    const eqInfo = () => {
      const t = getTable(no), tot = r2(totalOf(t)), paid = t.eq?.paid || [];
      const nn = Math.max(paid.length + 1, eqN), paidSum = r2(paid.reduce((a, x) => a + x, 0)), remain = r2(tot - paidSum), left = nn - paid.length;
      return { tot, nn, paid, paidSum, remain, left, share: Math.max(0, left <= 1 ? remain : r2(remain / left)) };
    };
    const net = () => eq ? eqInfo().share : Math.max(0, r2(sub() - n(disc) - reward()));

    function draw() {
      const ls = lines(), all = !split || ls.every(l => (sel[l.k] ?? 0) >= l.qty);
      box.innerHTML = `
        <div class="seg co-mode" role="group" aria-label="Hesap">${eqLocked() ? '<button aria-pressed="true">Kişi başı böl</button>' : `<button data-mode="all" aria-pressed="${!split && !eq}">Tamamı</button><button data-mode="split" aria-pressed="${split}">Ürün seçerek</button><button data-mode="eq" aria-pressed="${eq}">Kişi başı</button>`}</div>
        ${split ? '<p class="small muted" style="margin:0">Bu ödemeye girecek adetleri seçin. Kalanlar masada açık kalır.</p>' : ''}
        <div class="bill">${ls.map(l => split ? `<div class="bill-l co-l">
            <span>${esc(l.name)}${l.variant ? ` <i>${esc(l.variant)}</i>` : ''}${l.note ? ` <i>· ${esc(l.note)}</i>` : ''} <small class="muted">${l.qty} adet</small></span>
            <div class="qty"><button aria-label="Azalt" data-s="-1" data-k="${esc(l.k)}">−</button><span class="num">${sel[l.k] ?? 0}</span><button aria-label="Artır" data-s="1" data-k="${esc(l.k)}">+</button></div>
            <span class="money">${tl(l.price * (sel[l.k] ?? 0))}</span></div>`
          : `<div class="bill-l"><span>${l.qty} × ${esc(l.name)}${l.variant ? ` <i>${esc(l.variant)}</i>` : ''}${l.note ? ` <i>· ${esc(l.note)}</i>` : ''}</span><span class="money">${tl(l.price * l.qty)}</span></div>`).join('')}</div>
        ${split ? `<div class="row co-quick"><button class="btn sm ghost" data-q="none">Hiçbiri</button><button class="btn sm ghost" data-q="all">Hepsi</button></div>` : ''}
        ${eq ? (() => { const e = eqInfo(); return `<div class="co-eq">
            <div class="co-eq-n"><span>Kişi sayısı</span><div class="qty"><button aria-label="Azalt" data-eqn="-1" ${e.nn <= Math.max(2, e.paid.length + 1) ? 'disabled' : ''}>−</button><span class="num">${e.nn}</span><button aria-label="Artır" data-eqn="1" ${e.nn >= 30 ? 'disabled' : ''}>+</button></div></div>
            <div class="eq-seats">${Array.from({ length: e.nn }, (_, i) => i < e.paid.length ? `<span class="paid">✓ ${tl(e.paid[i])}</span>` : i === e.paid.length ? '<span class="now">Şimdi</span>' : '<span></span>').join('')}</div>
            <p class="small muted" style="margin:0">Masa ${tl(e.tot)}${e.paid.length ? ` · ödenen ${tl(e.paidSum)} · kalan ${tl(e.remain)}` : ''} · kişi başı ${tl(e.left ? r2(e.remain / e.left) : 0)}</p></div>`; })()
          : `${window.Loyalty?.html(loy, chosen()) || ''}
        <label class="f"><span>İndirim (₺)</span><input id="disc" type="number" inputmode="decimal" min="0" step="0.5" placeholder="0" value="${esc(disc)}"></label>`}
        <div class="bill-total"><span>${eq ? `${eqInfo().paid.length + 1}. kişi` : split && !all ? 'Bu ödeme' : 'Ödenecek'}</span><b class="money" id="pay-total">${tl(net())}</b></div>
        ${split && !all ? `<p class="small muted" style="margin:0">Masada kalacak: <b class="money">${tl(totalOf(getTable(no)) - sub())}</b></p>` : ''}
        ${mixed ? `<div class="co-mix">
            <label class="f"><span>Nakit kısmı (₺)</span><input id="cash-part" type="number" inputmode="decimal" min="0" step="any" value="${esc(cashPart)}" placeholder="ör. 100"></label>
            <p class="small" style="margin:0" id="card-part"></p>
            <div class="paygrid"><button class="btn" data-mix="off">Vazgeç</button><button class="btn ok big" data-pay="karma">Nakit + kart al</button></div></div>`
          : `<div class="paygrid"><button class="btn ok big" data-pay="nakit">Nakit</button><button class="btn ok big" data-pay="kart">Kart</button></div>
            <button class="btn co-mixbtn" data-mix="on">Nakit + kart birlikte (karma ödeme)</button>`}`;
      upd();
    }
    function upd() {
      const tot = box.querySelector('#pay-total'); if (tot) tot.textContent = tl(net());
      const cp = box.querySelector('#card-part'); if (!cp) return;
      const c = n(cashPart), rest = r2(net() - c);
      cp.innerHTML = c <= 0 || rest <= 0 ? '<span class="auth-err">Nakit kısmı 0 ile toplam arasında olmalı.</span>' : `Kart ile alınacak: <b class="money">${tl(rest)}</b>`;
    }
    box.oninput = e => {
      if (e.target.id === 'disc') { disc = e.target.value; upd(); if (mixed) upd(); }
      if (e.target.id === 'cash-part') { cashPart = e.target.value; upd(); }
    };
    box.onclick = async e => {
      const x = e.target.closest('button'); if (!x) return;
      if (x.dataset.mode) { split = x.dataset.mode === 'split'; eq = x.dataset.mode === 'eq'; if (split) lines().forEach(l => sel[l.k] = 0); return draw(); }
      if (x.dataset.eqn) { eqN = Math.max(2, eqInfo().paid.length + 1, Math.min(30, eqInfo().nn + +x.dataset.eqn)); return draw(); }
      if (x.dataset.s) { const l = lines().find(l => l.k === x.dataset.k); if (l) sel[l.k] = Math.max(0, Math.min(l.qty, (sel[l.k] ?? 0) + +x.dataset.s)); return draw(); }
      if (x.dataset.q) { lines().forEach(l => sel[l.k] = x.dataset.q === 'all' ? l.qty : 0); return draw(); }
      if (x.dataset.mix) { mixed = x.dataset.mix === 'on'; return draw(); }
      if (x.dataset.loy) return Loyalty.click(x, loy, box, draw);
      if (x.dataset.pay) pay(x.dataset.pay);
    };
    box.onkeydown = e => { if (e.key === 'Enter' && e.target.id === 'loy-phone') { e.preventDefault(); box.querySelector('[data-loy=find]')?.click(); } };

    function pay(method) {
      if (eq) return payShare(method);
      const items = chosen(); if (!items.length) return toast('Ödenecek ürün seçin');
      const s = sub(), total = net();
      let payments;
      if (method === 'karma') {
        const c = r2(n(cashPart)), rest = r2(total - c);
        if (c <= 0 || rest <= 0) return upd();
        payments = [{ method: 'nakit', amount: c }, { method: 'kart', amount: rest }];
      }
      const k = window.Loyalty?.on() && loy.cust ? Loyalty.calc(loy, items) : null;
      const loyalty = k ? Loyalty.commit(loy, k, total) : null;
      const t = clone(getTable(no));
      const order = {
        ts: Date.now(), openedAt: t.openedAt || null, table: no, source: 'masa', historical: false,
        items: items.map(({ pid, name, variant, price, cost, pay, note, comp, compFrom }) => ({ pid, name, variant, price, cost, qty: pay, ...(note ? { note } : {}), ...(comp ? { comp: true, compFrom } : {}) })),
        subtotal: s, discount: r2(s - total), total, cost: r2(items.reduce((a, l) => a + (l.cost || 0) * l.pay, 0)), payment: method,
        ...(payments ? { payments } : {}),
        ...(loyalty ? { loyalty } : {}),
      };
      if (!Store.queue('orders', order)) return;                           // internet yoksa kuyrukta bekler, sonra yazılır
      const paid = new Map(items.map(l => [l.k, l.pay]));
      t.items = t.items.map(l => ({ ...l, qty: l.qty - (paid.get(l.k) || 0) })).filter(l => l.qty > 0);
      const label = method === 'karma' ? 'nakit + kart' : method === 'kart' ? 'kartla' : 'nakit';
      if (t.items.length) {                                                  // parçalı: kalanlar masada
        save('tables', { ...t, updatedAt: Date.now(), partPaid: r2((t.partPaid || 0) + total) });
        today.total += total; today.count++;
        App.closeSheet(); toast(`Masa ${no} · ${tl(total)} ${label} alındı · ${countOf(t)} ürün açık`);
        return;
      }
      save('tables', { id: t.id, no, state: 'paid', items: [], paidAt: Date.now(), lastTotal: r2(total + (t.partPaid || 0)), lastPayment: method, updatedAt: Date.now() });
      today.total += total; today.count++;
      App.closeSheet();
      toast(`Masa ${no} · ${tl(total)} ${label} alındı ✓${loyalty ? ` · ${loyalty.redeemed ? 'ödül kullanıldı, ' : ''}+${loyalty.earned} damga` : ''}`);
      location.hash = '#masalar';
    }
    /* kişi başı pay: fiş, masadaki ürünlerin pay oranı kadarını içerir (ürün analizi toplamda doğru kalır) */
    function payShare(method) {
      const e = eqInfo(), total = e.share;
      if (total <= 0) return toast('Ödenecek tutar kalmadı');
      let payments;
      if (method === 'karma') {
        const c = r2(n(cashPart)), rest = r2(total - c);
        if (c <= 0 || rest <= 0) return upd();
        payments = [{ method: 'nakit', amount: c }, { method: 'kart', amount: rest }];
      }
      const t = clone(getTable(no)), f = e.tot ? total / e.tot : 0;
      const items = t.items.map(({ pid, name, variant, price, cost, qty, note, comp, compFrom }) => ({ pid, name, variant, price, cost, qty: Math.round(qty * f * 10000) / 10000, ...(note ? { note } : {}), ...(comp ? { comp: true, compFrom } : {}) }));
      const order = {
        ts: Date.now(), openedAt: t.openedAt || null, table: no, source: 'masa', historical: false, share: `${e.paid.length + 1}/${e.nn}`,
        items, subtotal: total, discount: 0, total, cost: r2(items.reduce((a, l) => a + (l.cost || 0) * l.qty, 0)), payment: method, ...(payments ? { payments } : {}),
      };
      if (!Store.queue('orders', order)) return;
      today.total += total; today.count++;
      const label = method === 'karma' ? 'nakit + kart' : method === 'kart' ? 'kartla' : 'nakit';
      const last = r2(e.remain - total) <= 0.009;
      if (!last) {
        save('tables', { ...t, eq: { n: e.nn, paid: [...e.paid, total] }, updatedAt: Date.now() });
        cashPart = ''; mixed = false; draw();
        return toast(`${e.paid.length + 1}. kişi · ${tl(total)} ${label} alındı · ${e.nn - e.paid.length - 1} kişi kaldı`);
      }
      save('tables', { id: t.id, no, state: 'paid', items: [], paidAt: Date.now(), lastTotal: r2(e.tot + (t.partPaid || 0)), lastPayment: method, updatedAt: Date.now() });
      App.closeSheet(); toast(`Masa ${no} · ${e.nn} kişiye bölündü, hesap kapandı ✓`); location.hash = '#masalar';
    }
    draw();
  }

  /* ---------- satır notu (şekersiz, az buzlu…) ---------- */
  const PRESETS = ['Şekersiz', 'Az şekerli', 'Orta şekerli', 'Şekerli', 'Az buzlu', 'Buzsuz', 'Ekstra sıcak', 'Ilık', 'Paket', 'Önce bunu getir'];
  function noteSheet(no, k) {
    const line = getTable(no).items.find(l => l.k === k); if (!line) return;
    const presets = S.settings.notePresets?.length ? S.settings.notePresets : PRESETS;
    const b = App.sheet(`${line.name}${line.variant ? ' · ' + line.variant : ''} — not`, `
      <div class="chips note-chips">${presets.map(x => `<button type="button" data-p="${esc(x)}">${esc(x)}</button>`).join('')}</div>
      <label class="f"><span>Not</span><input id="n-txt" maxlength="80" value="${esc(line.note || '')}" placeholder="ör. şekersiz, yanında su"></label>
      ${line.qty > 1 ? `<div class="seg" role="group" aria-label="Uygula"><button data-one="1" aria-pressed="true">Sadece 1 adedine</button><button data-one="0" aria-pressed="false">${line.qty} adedin tümüne</button></div>` : ''}
      <div class="comp-box"><div class="grow"><b>${line.comp ? 'Bu satır ikram' : 'İkram'}</b><small class="muted">${line.comp ? 'Ücret alınmıyor; maliyeti kâr hesabına giriyor.' : 'Ücretsiz verilir; fişe ₺0 yazılır, maliyeti ve liste fiyatı raporda görünür.'}</small></div>
        <button class="btn sm ${line.comp ? '' : 'crema'}" data-comp>${line.comp ? 'İkramı kaldır' : line.qty > 1 ? '1 adedini ikram et' : 'İkram et'}</button></div>
      <div class="sheet-foot">${line.note ? '<button class="btn ghost danger" data-clear style="margin-inline-end:auto">Notu sil</button>' : ''}<button class="btn" data-close>Vazgeç</button><button class="btn primary" data-ok>Kaydet</button></div>`);
    const inp = b.querySelector('#n-txt'); let one = line.qty > 1;
    b.onclick = e => {
      const x = e.target.closest('button'); if (!x) return;
      if (x.dataset.p) { const v = inp.value.trim(); inp.value = v && !v.split(', ').includes(x.dataset.p) ? v + ', ' + x.dataset.p : x.dataset.p; inp.focus(); return; }
      if (x.dataset.one) { one = x.dataset.one === '1'; b.querySelectorAll('[data-one]').forEach(y => y.setAttribute('aria-pressed', y === x)); return; }
      if ('clear' in x.dataset) { setNote(no, k, '', false); return App.closeSheet(); }
      if ('comp' in x.dataset) { setComp(no, k, !line.comp); return App.closeSheet(); }
      if ('ok' in x.dataset) { setNote(no, k, inp.value.trim().slice(0, 80), one); App.closeSheet(); }
    };
    inp.onkeydown = e => { if (e.key === 'Enter') b.querySelector('[data-ok]').click(); };
  }
  /* ikram: 1 adedi (ya da tek adedi) ücretsiz satıra ayırır; kaldırınca normal satıra geri birleşir */
  function setComp(no, k, on) {
    const t = clone(getTable(no)), line = t.items.find(l => l.k === k); if (!line) return;
    if (on) {
      const nk = k + '|ik', into = t.items.find(l => l.k === nk);
      if (into) into.qty += 1;
      else t.items.splice(t.items.indexOf(line) + 1, 0, { ...line, k: nk, qty: 1, comp: true, compFrom: line.price, price: 0 });
      line.qty -= 1; if (line.qty <= 0) t.items.splice(t.items.indexOf(line), 1);
      toast(`1 ${line.name} ikram edildi`);
    } else {
      const bk = k.replace(/\|ik$/, ''), into = t.items.find(l => l.k === bk);
      if (into) into.qty += line.qty;
      else { const nl = { ...line, k: bk, price: line.compFrom ?? line.price }; delete nl.comp; delete nl.compFrom; t.items.splice(t.items.indexOf(line), 0, nl); }
      t.items.splice(t.items.indexOf(line), 1);
      toast('İkram kaldırıldı');
    }
    save('tables', t);
  }
  function setNote(no, k, note, one) {
    const t = clone(getTable(no)), line = t.items.find(l => l.k === k); if (!line) return;
    const nk = lineKey(line.pid, line.variant, note) + (line.hh ? '|hh' : '') + (line.comp ? '|ik' : '');
    if (nk === k) return;
    const into = t.items.find(l => l.k === nk);
    const moved = one && line.qty > 1 ? 1 : line.qty;
    if (into) into.qty += moved;
    else { const nl = { ...line, k: nk, qty: moved }; if (note) nl.note = note; else delete nl.note; t.items.splice(t.items.indexOf(line) + (moved < line.qty ? 1 : 0), 0, nl); }
    line.qty -= moved;
    t.items = t.items.filter(l => l.qty > 0);
    t.updatedAt = Date.now(); save('tables', t);
  }
  /* QR siparişini masaya ekle (Paket ekranından onaylanınca) */
  function addLines(no, items) {
    const go = () => { for (const l of items) { const p = S.prod.get(l.pid); if (p) addItem(no, p, l.variant || '', l.note || '', Math.max(1, l.qty | 0)); } };
    if (!S.register) return Register.ensureOpen().then(ok => { if (ok) go(); return ok; });
    go(); return Promise.resolve(true);
  }

  function moveTable(no) {
    const t = getTable(no);
    const free = Array.from({ length: S.settings.tableCount || 10 }, (_, i) => i + 1).filter(n => n !== no && !countOf(getTable(n)));
    const b = App.sheet(`Masa ${no} taşı`, free.length
      ? `<p class="muted" style="margin:0">Siparişler hangi masaya taşınsın?</p><div class="pick">${free.map(n => `<button class="btn" data-to="${n}">Masa ${n}</button>`).join('')}</div>`
      : '<div class="empty">Boş masa yok.</div>');
    b.querySelectorAll('[data-to]').forEach(x => x.onclick = () => {
      const to = +x.dataset.to;
      save('tables', { ...clone(t), id: 't' + to, no: to, updatedAt: Date.now() });
      save('tables', { id: t.id, no, state: 'empty', items: [], updatedAt: Date.now() });
      App.closeSheet(); toast(`Masa ${no} → Masa ${to} taşındı`); location.hash = '#masalar-' + to;
    });
  }

  function pickVariant(no, p) {
    const opts = [{ name: '', label: 'Standart' }, ...(p.variants || []).map(v => ({ name: v.name, label: v.name }))];
    const b = App.sheet(p.name, `<div class="pick vpick">${opts.map((o, i) => `<button class="btn big" data-i="${i}"><span>${esc(o.label)}</span><span class="money muted">${tl(salePrice(p, o.name).price)}</span></button>`).join('')}</div>`);
    b.querySelectorAll('[data-i]').forEach(x => x.onclick = () => { addItem(no, p, opts[+x.dataset.i].name); App.closeSheet(); });
  }

  /* Masa ayarları: alan adları, toplam masa ve masaların hangi alanda olduğu */
  function settings() {
    let list = areaList().map(a => ({ ...a })), map = areaMap(), n = S.settings.tableCount || 10, cur = list[0].id;
    const color = id => AC[Math.max(0, list.findIndex(a => a.id === id)) % AC.length];
    const cnt = id => Object.values(map).filter(v => v === id).length;
    const b = App.sheet('Masa ayarları', '', { wide: true });
    const draw = () => {
      b.innerHTML = `
        <h3 class="sh-h">Alanlar</h3>
        <div class="ar-rows">${list.map(a => `<div class="ar-row" data-id="${a.id}"><i class="ar-dot" style="--ac:${color(a.id)}"></i>
          <input class="a-name" maxlength="30" value="${esc(a.name)}" aria-label="Alan adı"><span class="muted small">${cnt(a.id)} masa</span>
          ${list.length > 1 ? `<button class="btn sm ghost" data-del="${a.id}" aria-label="${esc(a.name)} alanını sil">Sil</button>` : ''}</div>`).join('')}</div>
        <label class="f" style="max-width:220px;margin-top:14px"><span>Toplam masa</span><input id="tc-n" type="number" min="1" max="200" inputmode="numeric" value="${n}"></label>
        ${list.length > 1 ? `<h3 class="sh-h">Masalar hangi alanda?</h3>
        <p class="small muted" style="margin:0 0 8px">Bir alan seçin, sonra o alana almak istediğiniz masalara dokunun.</p>
        <div class="seg ar-seg">${list.map(a => `<button aria-pressed="${a.id === cur}" data-cur="${a.id}"><i class="ar-dot" style="--ac:${color(a.id)}"></i>${esc(a.name)}</button>`).join('')}</div>
        <div class="ar-nos">${Array.from({ length: n }, (_, i) => i + 1).map(no => `<button class="ar-no" data-no="${no}" aria-pressed="${map[no] === cur}" style="--ac:${color(map[no])}" title="${esc(list.find(a => a.id === map[no])?.name || '')}">${no}</button>`).join('')}</div>` : ''}
        <p class="small muted" style="margin:10px 0 0">Masa numaraları değişmez; basılı QR kodları çalışmaya devam eder. Masa sayısı azalırsa en büyük numaralar kaldırılır.</p>
        <h3 class="sh-h">Masalar için baskılar</h3>
        <div class="pchips"><button type="button" class="btn sm" data-print="qr">Masa QR kodlarını yazdır</button>${window.Review?.url() ? '<button type="button" class="btn sm" data-print="rev">Google yorum kartını yazdır</button>' : ''}</div>
        ${S.settings.qr?.menu ? '' : '<p class="small muted" style="margin:6px 0 0">QR menü şu an kapalı; kodlar basılabilir ama menü açılmaz. Ayarlar → QR menü\'den açın.</p>'}
        <div class="sheet-foot"><button class="btn" data-close>Vazgeç</button><button class="btn primary" id="tc-save">Kaydet</button></div>`;
      b.querySelectorAll('.a-name').forEach(x => x.oninput = () => { list.find(a => a.id === x.closest('[data-id]').dataset.id).name = x.value; });
      b.querySelectorAll('[data-del]').forEach(x => x.onclick = () => {
        const id = x.dataset.del, to = list.find(a => a.id !== id).id;
        Object.keys(map).forEach(no => { if (map[no] === id) map[no] = to; });
        list = list.filter(a => a.id !== id); if (cur === id) cur = list[0].id; draw();
      });
      b.querySelectorAll('[data-cur]').forEach(x => x.onclick = () => { cur = x.dataset.cur; draw(); });
      b.querySelectorAll('[data-print]').forEach(x => x.onclick = () => x.dataset.print === 'qr' ? window.Online?.printQr() : window.Review?.printCard());
      b.querySelectorAll('.ar-no').forEach(x => x.onclick = () => { map[x.dataset.no] = cur; draw(); });
      b.querySelector('#tc-n').onchange = e => {
        const v = Math.max(1, Math.min(200, Math.round(+e.target.value || 1)));
        const busy = [...S.tables.values()].filter(t => t.no > v && t.no <= n && countOf(t));
        if (busy.length) { toast(`Masa ${busy.map(t => t.no).join(', ')} açık; önce hesabını alın`); draw(); return; }
        for (let no = n + 1; no <= v; no++) map[no] = cur;
        for (let no = v + 1; no <= n; no++) delete map[no];
        n = v; draw();
      };
      b.querySelector('#tc-save').onclick = () => {
        list.forEach(a => a.name = a.name.trim() || 'Masalar');
        const busyOver = [...S.tables.values()].filter(t => t.no > n && countOf(t));
        if (busyOver.length) return toast(`Masa ${busyOver.map(t => t.no).join(', ')} açık; önce hesabını alın`);
        const fl = S.settings.floor, moved = fl ? Object.keys(fl.t || {}).filter(no => fl.t[no].a && fl.t[no].a !== map[no]) : [];
        const extra = moved.length ? { floor: { ...fl, t: Object.fromEntries(Object.entries(fl.t).filter(([no]) => !moved.includes(no))) } } : {};
        saveAreas(list, map, n, extra); App.closeSheet(); toast(`${n} masa, ${list.length} alan`);
      };
    };
    draw();
  }

  /* ürün araması: yazdıkça süzer; Enter tek sonucu ekler, Esc temizler */
  let lastNo = null;
  function bindSearch(el) {
    const i = el.querySelector('#p-search'); if (!i) return;
    if (searchFocus) { i.focus(); i.setSelectionRange(searchFocus, searchFocus); searchFocus = 0; }
    i.oninput = () => { pq = i.value; searchFocus = i.selectionStart || pq.length || -1; App.render(true); };
    i.onkeydown = e => {
      if (e.key === 'Escape') { e.stopPropagation(); if (pq) { pq = ''; searchFocus = -1; App.render(true); } else i.blur(); }
      if (e.key === 'Enter') { const b = el.querySelectorAll('.pgrid .pbtn'); if (b.length === 1) { b[0].click(); pq = ''; searchFocus = -1; App.render(true); } else if (b.length) toast(`${b.length} ürün eşleşti; biraz daha yazın`); }
    };
  }
  let searchFocus = 0;
  const focusSearch = () => { const i = document.getElementById('p-search'); if (i) { i.focus(); i.select(); return true; } return false; };

  /* ---------- görünümler ---------- */
  function sampleNote() {
    return S.settings.sampleNote ? `<div class="note"><span class="grow">Menüdeki ürünler, reçeteler ve fiyatlar başlangıç için örnektir. <a href="#menu">Menü</a> ve <a href="#stok">Stok</a> bölümünden kendi değerlerinizi girin.</span><button class="btn sm" data-act="hide-note">Tamam</button></div>` : '';
  }

  function qrStrip() {
    const qs = window.Online?.pendingQr() || []; if (!qs.length) return '';
    return `<a class="low-strip qr-strip" href="#paket"><span class="ls-ico" aria-hidden="true">QR</span><span class="grow"><b>Masadan sipariş bekliyor:</b> ${[...new Set(qs.map(o => 'Masa ' + o.table))].join(', ')}</span><span class="ls-go">Onayla →</span></a>`;
  }
  function lowStrip() {
    const low = window.LowStock?.list() || [];
    if (!low.length) return '';
    return `<a class="low-strip" href="#stok"><span class="ls-ico" aria-hidden="true">!</span><span class="grow"><b>Azalan stok:</b> ${low.slice(0, 3).map(i => `${esc(i.name)} <span class="ls-left">(${esc(i.left)})</span>`).join(', ')}${low.length > 3 ? ` ve ${low.length - 3} malzeme daha` : ''}</span><span class="ls-go">Stok →</span></a>`;
  }
  function renderGrid(el) {
    const n = S.settings.tableCount || 10;
    const tables = Array.from({ length: n }, (_, i) => getTable(i + 1));
    const openT = tables.filter(t => countOf(t));
    const waiting = openT.reduce((a, t) => a + totalOf(t), 0);
    const plan = !!window.Floor && viewMode() === 'plan';
    el.innerHTML = `
      ${window.Install?.card() || ''}
      ${sampleNote()}
      <div class="view-head">
        <div class="grow"><h1>Masalar</h1>
          <p>${openT.length ? `${openT.length} açık masa · <b class="money">${tl(waiting)}</b> hesabı alınmadı` : 'Açık masa yok'}${today.loaded && Auth.role !== 'staff' ? ` · bugün <b class="money">${tl(today.total)}</b> ciro, ${today.count} fiş` : ''}</p></div>
        <div class="head-acts">${window.Register?.chip() || ''}
          <div class="seg" role="group" aria-label="Görünüm"><button aria-pressed="${plan}" data-act="view-plan">Kat planı</button><button aria-pressed="${!plan}" data-act="view-list">Liste</button></div>
          ${plan && Auth.role !== 'staff' && !Floor.editing() ? '<button class="btn" data-act="floor-edit">Planı düzenle</button>' : ''}
          <button class="btn" data-act="settings" title="Masa ekle/çıkar, alanlar, QR kodları">Masalar ve alanlar (${n})</button></div>
      </div>
      ${lowStrip()}
      ${qrStrip()}
      <div class="legend"><span><i class="dot"></i>Boş</span><span><i class="dot is-open"></i>Sipariş alınıyor</span><span><i class="dot is-paused"></i>Duraklatıldı</span><span><i class="dot is-paid"></i>Hesap alındı</span></div>
      ${plan ? Floor.html(groups(), getTable, planInfo) : (gs => {
        if (gs.length < 2 || !gs.some(g => g.id === listArea)) listArea = gs.length < 2 ? gs[0].id : '';
        const shown = gs.filter(g => g.nos.length && (!listArea || g.id === listArea));
        return listTabs(gs) + shown.map(g => `${!listArea && gs.length > 1 ? `<h3 class="area-h">${esc(g.name)} <span class="muted small">${g.nos.length} masa</span></h3>` : ''}
      <div class="tgrid">${g.nos.map(no => card(getTable(no))).join('')}</div>`).join('') || '<div class="empty">Bu alanda masa yok. Kat planında <b>Planı düzenle → + Masa</b> ile ekleyin ya da masa ayarlarından masaları buraya alın.</div>';
      })(groups())}`;
    if (plan) Floor.bind(el);
  }
  /* kat planındaki masanın üstünde yazanlar */
  function planInfo(t) {
    const st = STATE[t.state] ? t.state : 'empty', has = countOf(t);
    return { cls: STATE[st].cls, label: has ? 'dolu, ' + tl(totalOf(t)) : STATE[st].label, total: has ? tl(totalOf(t)) : '',
      meta: has ? since(t.openedAt) : st === 'paid' ? 'Hesap alındı' : '', unpaid: !!has, qr: !!window.Online?.pendingTable(t.no) };
  }
  /* ---------- masa alanları (İç salon, Bahçe 1…) ----------
     Her alanın sabit kimliği var; her masanın alanı settings.tableArea'da ayrı tutulur.
     Eski kayıtlarda alanlar numara aralığıydı (ilk 6 masa içeride…); onlar ilk okumada aynen bu düzene çevrilir. */
  const AC = ['#e0a458', '#8fb07a', '#7fa3b8', '#d9896c', '#c99bb5', '#9c8ac4', '#b9a26a', '#6fb3a6'];
  function areaList() {
    const raw = S.settings.areas || [];
    return raw.length ? raw.map((a, i) => ({ id: a.id || 'a' + i, name: a.name || 'Masalar' })) : [{ id: 'a0', name: 'Salon' }];
  }
  function areaMap() {
    const n = S.settings.tableCount || 10, list = areaList(), ids = new Set(list.map(a => a.id)), m = S.settings.tableArea || {}, out = {};
    let from = 0; const ranges = (S.settings.areas || []).map((a, i) => { const r = [from, from + (a.count | 0), list[i].id]; from += a.count | 0; return r; });
    for (let no = 1; no <= n; no++) out[no] = ids.has(m[no]) ? m[no] : (ranges.find(r => no > r[0] && no <= r[1])?.[2] || list[list.length - 1].id);
    return out;
  }
  const areaNameOf = no => { const l = areaList(); return l.length > 1 ? l.find(a => a.id === areaMap()[no])?.name || '' : ''; };
  function groups() {
    const m = areaMap();
    return areaList().map(a => ({ id: a.id, name: a.name, nos: Object.keys(m).filter(no => m[no] === a.id).map(Number) }));
  }
  function saveAreas(list, map, n, extra = {}) {
    const clean = {}; for (let no = 1; no <= n; no++) clean[no] = map[no] || list[0].id;
    const areas = list.map(a => ({ id: a.id, name: a.name, count: Object.values(clean).filter(v => v === a.id).length }));
    save('settings', { ...S.settings, id: 'main', tableCount: n, areas, tableArea: clean, ...extra });
  }
  const floorWithout = no => { const f = S.settings.floor; if (!f) return {}; const t = { ...(f.t || {}) }; delete t[no]; return { floor: { ...f, t } }; };
  /* masayı başka alana al (plandaki yeri sıfırlanır, yeni alanda boş bir yere konur) */
  function setArea(no, id) { const m = areaMap(); m[no] = id; saveAreas(areaList(), m, S.settings.tableCount || 10, floorWithout(no)); }
  /* yeni alan: adı sorulur, boş olarak açılır; masalar + Masa ile eklenir ya da başka alandan taşınır */
  function newArea() {
    const SUG = ['İç salon', 'Bahçe', 'Teras', 'Üst kat', 'Alt kat', 'Sigara alanı', 'Bar'];
    const have = new Set(areaList().map(a => a.name.toLocaleLowerCase('tr')));
    const b = App.sheet('Yeni alan', `
      <div class="pchips">${SUG.filter(x => !have.has(x.toLocaleLowerCase('tr'))).map(x => `<button class="btn sm" data-sug="${x}">${x}</button>`).join('')}</div>
      <label class="f"><span>Alan adı</span><input id="na-name" maxlength="30" placeholder="Örn. Bahçe 2"></label>
      <p class="small muted" style="margin:0">Alan boş açılır. Sonra <b>+ Masa</b> ile masa ekleyin ya da masaya dokunup alanını değiştirerek buraya taşıyın.</p>
      <div class="sheet-foot"><button class="btn" data-close>Vazgeç</button><button class="btn primary" id="na-ok">Alanı ekle</button></div>`);
    const I = b.querySelector('#na-name');
    b.querySelectorAll('[data-sug]').forEach(x => x.onclick = () => { I.value = x.dataset.sug; I.focus(); });
    b.querySelector('#na-ok').onclick = () => {
      const name = I.value.trim(); if (!name) return toast('Alan adı girin');
      if (have.has(name.toLocaleLowerCase('tr'))) return toast('Bu adda bir alan zaten var');
      const id = 'a' + Date.now().toString(36);
      saveAreas([...areaList(), { id, name }], areaMap(), S.settings.tableCount || 10);
      App.closeSheet(); setListArea(id); window.Floor?.show(id); toast(`${name} eklendi`);
    };
  }
  /* liste görünümünde seçili alan ('' = tümü) */
  const LKEY = 'foyplus-larea';
  let listArea = (() => { try { return localStorage.getItem(LKEY) || ''; } catch (e) { return ''; } })();
  const setListArea = id => { listArea = id; try { localStorage.setItem(LKEY, id); } catch (e) {} };
  function listTabs(gs) {
    if (gs.length < 2 && Auth.role === 'staff') return '';
    const tab = (id, label, n, i) => `<button role="tab" aria-selected="${listArea === id}" data-act="larea" data-id="${id}">${i >= 0 ? `<i class="ar-dot" style="--ac:${AC[i % AC.length]}"></i>` : ''}${esc(label)}<span class="fp-tab-n">${n}</span></button>`;
    return `<div class="fp-tabs" role="tablist" aria-label="Alanlar">${gs.length > 1 ? tab('', 'Tümü', S.settings.tableCount || 10, -1) : ''}${gs.map((g, i) => tab(g.id, g.name, g.nos.length, i)).join('')}
      ${Auth.role !== 'staff' ? '<button class="fp-tab-add" data-act="new-area">+ Alan</button>' : ''}</div>`;
  }
  function addTable(id) {
    const n = (S.settings.tableCount || 10) + 1; if (n > 200) return toast('En fazla 200 masa');
    const m = areaMap(); m[n] = id; saveAreas(areaList(), m, n, floorWithout(n)); toast(`Masa ${n} eklendi`); return n;
  }
  function removeLast() {
    const n = S.settings.tableCount || 10;
    if (n <= 1) return toast('En az 1 masa olmalı');
    if (countOf(getTable(n))) return toast(`Masa ${n} açık; önce hesabını alın`);
    const m = areaMap(); delete m[n]; saveAreas(areaList(), m, n - 1, floorWithout(n)); toast(`Masa ${n} kaldırıldı`);
  }
  /* üstten görünüm masa çizimi: kare masa + 4 sandalye; iç sağ alt köşede durum ışığı */
  const tableArt = busy => `<div class="tc-art" aria-hidden="true"><svg viewBox="0 0 100 100">
      <rect x="34" y="4" width="32" height="12" rx="5"/><rect x="34" y="84" width="32" height="12" rx="5"/>
      <rect x="4" y="34" width="12" height="32" rx="5"/><rect x="84" y="34" width="12" height="32" rx="5"/>
      <rect class="top" x="21" y="21" width="58" height="58" rx="9"/></svg>
      <i class="tc-led ${busy ? 'busy' : 'free'}"></i></div>`;
  function card(t) {
        const st = STATE[t.state] ? t.state : 'empty', has = countOf(t);
        return `<a class="tcard ${STATE[st].cls}" href="#masalar-${t.no}" aria-label="Masa ${t.no}, ${has ? 'dolu' : 'boş'}">
          <div class="tc-top"><b>Masa ${t.no}</b>${window.Online?.pendingTable(t.no) ? '<span class="badge qr">QR sipariş</span>' : ''}</div>
          ${tableArt(has)}
          <div class="tc-info">${has ? `<div class="tc-total money">${tl(totalOf(t))}</div><div class="tc-meta">Dolu · ${countOf(t)} ürün · ${since(t.openedAt)}${st === 'paused' ? ' · Duraklatıldı' : ''}</div><span class="badge unpaid">Hesap alınmadı</span>`
            : st === 'paid' ? `<div class="tc-free">Boş</div><div class="tc-meta">Son hesap ${tl(t.lastTotal)} · ${t.lastPayment === 'kart' ? 'Kart' : t.lastPayment === 'karma' ? 'Nakit + kart' : 'Nakit'} · ${since(t.paidAt)} önce</div>`
            : '<div class="tc-free">Boş</div>'}</div>
        </a>`;
  }

  function renderTable(el, no) {
    const t = getTable(no), list = products();
    const cats = [...new Set(list.map(p => p.cat || 'Diğer'))];
    if (cat && !cats.includes(cat)) cat = '';
    const nq = norm(pq.trim());
    const shown = nq ? list.filter(p => norm(p.name + ' ' + (p.cat || '')).includes(nq)) : cat ? list.filter(p => (p.cat || 'Diğer') === cat) : list;
    const CC = ['#e0a458', '#8fb07a', '#d9896c', '#7fa3b8', '#c99bb5', '#b9a26a', '#9c8ac4', '#6fb3a6'];   // kategori renkleri
    const ccOf = c => CC[Math.max(0, cats.indexOf(c)) % CC.length];
    const anyImg = shown.some(p => p.img);       // biri fotoğraflıysa diğerlerine simgeli yer tutucu
    const qtyBy = {}; (t.items || []).forEach(l => qtyBy[l.pid] = (qtyBy[l.pid] || 0) + l.qty);
    const st = STATE[t.state] ? t.state : 'empty', has = countOf(t);
    el.innerHTML = `
      <div class="tview">
        <div class="tprod">
          <div class="view-head">
            <a class="icon-btn" href="#masalar" aria-label="Masalara dön">←</a>
            <div class="grow"><h1>Masa ${no}</h1><p>${areaNameOf(no) ? esc(areaNameOf(no)) + ' · ' : ''}${STATE[st].label}${has ? ' · ' + since(t.openedAt) : ''}</p></div>
            ${list.length ? `<button class="btn sm out-toggle" aria-pressed="${outMode}" data-act="outmode" title="Ürünlere dokunarak tükendi işaretleyin">${outMode ? '✓ İşaretleme bitti' : 'Tükendi işaretle'}</button>` : ''}
          </div>
          ${list.length ? `<div class="psearch"><input type="search" id="p-search" value="${esc(pq)}" placeholder="${matchMedia('(hover: none)').matches ? 'Ürün ara' : 'Ürün ara  (kısayol: /)'}" aria-label="Ürün ara" autocomplete="off"></div>` : ''}
          ${list.length ? `<div class="chips ${nq ? 'dim' : ''}"><button aria-pressed="${!cat && !nq}" data-cat="">Tümü</button>${cats.map(c => `<button aria-pressed="${cat === c}" data-cat="${esc(c)}"><span class="cic" style="--cc:${ccOf(c)}">${window.Art?.catIcon(c) || ''}</span>${esc(c)}</button>`).join('')}
</div>
          ${outMode ? '<p class="note" style="margin:0 0 10px">Tükenen ürünlere dokunun; tekrar dokunmak geri açar. Tükenen ürün QR menüde de "Tükendi" görünür.</p>' : ''}
          <div class="pgrid ${outMode ? 'outmode' : ''}">${shown.map(p => { const sp = salePrice(p, ''), out = isOut(p); return `<button class="pbtn ${out ? 'is-out' : ''} ${sp.rule ? 'is-hh' : ''} ${p.img ? 'has-img' : ''}" data-pid="${esc(p.id)}" style="--cc:${ccOf(p.cat || 'Diğer')}">
              ${qtyBy[p.id] ? `<span class="pq">${qtyBy[p.id]}</span>` : ''}
              ${p.img ? `<img class="pimg" src="${esc(p.img)}" alt="" loading="lazy" draggable="false">` : anyImg ? `<span class="pimg none" aria-hidden="true">${window.Art?.catIcon(p.cat) || ''}</span>` : ''}
              <b>${esc(p.name)}</b><span class="money">${sp.rule ? `<s>${tl(sp.list)}</s> ` : ''}${tl(sp.price)}</span>${out ? '<small class="out-tag">Tükendi</small>' : sp.rule ? `<small class="hh-tag">%${esc(sp.rule.pct)} ${esc(sp.rule.name || 'Happy hour')}</small>` : (p.variants || []).length ? '<small>seçenekli</small>' : ''}
            </button>`; }).join('')}</div>${nq && !shown.length ? `<div class="empty small">"${esc(pq)}" ile eşleşen ürün yok.</div>` : ''}`
          : '<div class="empty">Menüde ürün yok. <a href="#menu">Menü</a> bölümünden ürün ekleyin.</div>'}
        </div>
        <aside class="ticket" id="ticket">
          <div class="tk-head"><h2>Adisyon</h2>${has ? `<span class="badge ${st === 'paused' ? 'wait' : 'unpaid'}">${st === 'paused' ? 'Duraklatıldı' : 'Hesap alınmadı'}</span>` : st === 'paid' ? '<span class="badge ok">Hesap alındı ✓</span>' : ''}</div>
          ${has ? `<div class="tk-lines">${t.items.map(l => `<div class="tk-l">
              <div class="tk-n"><b>${esc(l.name)}</b>${l.variant ? `<small>${esc(l.variant)}</small>` : ''}<small class="money">${l.comp ? `<s>${tl(l.compFrom)}</s> <span class="comp-tag">İkram</span>` : `${l.hh ? `<s>${tl(l.listPrice)}</s> ` : ''}${tl(l.price)}${l.hh ? ` · ${esc(l.hh)}` : ''}`}</small>
                <button class="tk-note ${l.note ? 'has' : ''}" data-note="${esc(l.k)}">${l.note ? '✎ ' + esc(l.note) : '✎ Not / ikram'}</button></div>
              <div class="qty"><button aria-label="Azalt" data-q="-1" data-k="${esc(l.k)}">−</button><span class="num">${l.qty}</span><button aria-label="Artır" data-q="1" data-k="${esc(l.k)}">+</button></div>
              <b class="money tk-sum">${tl(l.price * l.qty)}</b></div>`).join('')}</div>`
          : `<div class="empty small">${st === 'paid' ? `Son hesap ${tl(t.lastTotal)} alındı. Yeni sipariş için ürünlere dokunun.` : 'Ürünlere dokunarak sipariş girin.'}</div>`}
          <div class="tk-total"><span>Toplam</span><b class="money">${tl(totalOf(t))}</b></div>
          ${has && t.eq?.paid?.length ? `<p class="small tk-part"><b>${t.eq.paid.length}/${t.eq.n} kişi ödedi</b> · kalan <b class="money">${tl(totalOf(t) - t.eq.paid.reduce((x, y) => x + y, 0))}</b></p>` : ''}
          ${has && t.partPaid ? `<p class="small muted tk-part">Bu masadan daha önce <b class="money">${tl(t.partPaid)}</b> alındı; toplam kalan tutardır.</p>` : ''}
          <div class="tk-acts">
            ${st === 'open' && has ? '<button class="btn crema" data-act="pause">Duraklat</button>' : ''}
            ${st === 'paused' ? '<button class="btn primary" data-act="resume">Devam et</button>' : ''}
            <button class="btn ok" data-act="pay" ${has ? '' : 'disabled'}>Hesap al</button>
          </div>
          <div class="tk-more">
            ${has ? '<button class="btn sm" data-act="move">⇄ Masa taşı</button><button class="btn sm danger-o" data-act="cancel">Masayı boşalt</button>' : st === 'paid' ? '<button class="btn sm" data-act="free">Masayı boşalt</button>' : ''}
          </div>
        </aside>
      </div>
      <div class="tbar">
        <button class="tbar-sum" data-act="ticket"><small>${countOf(t)} ürün</small><b class="money">${tl(totalOf(t))}</b></button>
        ${st === 'open' && has ? '<button class="btn crema" data-act="pause">Duraklat</button>' : ''}
        ${st === 'paused' ? '<button class="btn primary" data-act="resume">Devam et</button>' : ''}
        <button class="btn ok" data-act="pay" ${has ? '' : 'disabled'}>Hesap al</button>
      </div>`;
  }

  function onClick(e) {
    const no = tableNo();
    const nb = e.target.closest('[data-note]'); if (nb) return noteSheet(no, nb.dataset.note);
    const a = e.target.closest('[data-act],[data-pid],[data-q],[data-cat]'); if (!a) return;
    if (a.dataset.pid) {
      const p = S.prod.get(a.dataset.pid); if (!p) return;
      if (outMode) { const nxt = !p.soldOut; save('products', { ...p, soldOut: nxt }); toast(`${p.name} ${nxt ? 'tükendi' : 'tekrar satışta'}`); return; }
      if (isOut(p)) { App.ask(`${p.name} tükendi`, 'Yine de adisyona eklensin mi?', 'Ekle').then(ok => { if (ok) (p.variants || []).length ? pickVariant(no, p) : addItem(no, p); }); return; }
      if (!S.register) { Register.ensureOpen().then(ok => { if (ok) (p.variants || []).length ? pickVariant(no, p) : addItem(no, p); }); return; }
      (p.variants || []).length ? pickVariant(no, p) : addItem(no, p);
      a.classList.remove('pop'); void a.offsetWidth; a.classList.add('pop');
      return;
    }
    if (a.dataset.q) return changeQty(no, a.dataset.k, +a.dataset.q);
    if ('cat' in a.dataset) { cat = a.dataset.cat; pq = ''; return App.render(true); }
    switch (a.dataset.act) {
      case 'outmode': outMode = !outMode; App.render(true); break;
      case 'pause': setState(no, 'paused'); toast(`Masa ${no} duraklatıldı`); break;
      case 'resume': setState(no, 'open'); break;
      case 'pay': checkout(no); break;
      case 'move': moveTable(no); break;
      case 'cancel': clearTable(no, true); break;
      case 'free': clearTable(no, false); break;
      case 'settings': settings(); break;
      case 'larea': setListArea(e.target.closest('[data-id]').dataset.id); App.render(true); break;
      case 'new-area': newArea(); break;
      case 'view-plan': setView('plan'); App.render(true); break;
      case 'view-list': setView('list'); if (window.Floor?.editing()) Floor.edit(false); else App.render(true); break;
      case 'floor-edit': Floor.edit(true); break;
      case 'ticket': document.getElementById('ticket')?.scrollIntoView({ behavior: 'smooth' }); break;
      case 'hide-note': save('settings', { ...S.settings, id: 'main', sampleNote: false }); break;
    }
  }

  App.register('masalar', {
    live: true,
    enter() { loadToday(); clearInterval(tick); tick = setInterval(() => App.current === 'masalar' && App.render(true), 60000); },
    render(el) {
      if (window.Floor?.busy()) return;        // masa sürüklenirken ekranı yeniden çizme
      el.onclick = onClick;
      const no = tableNo();
      if (no !== lastNo) { pq = ''; lastNo = no; }
      if (no && no <= (S.settings.tableCount || 10) + 20) { renderTable(el, no); bindSearch(el); } else renderGrid(el);
    },
  });
  window.Tables = { getTable, totalOf, countOf, sampleNote, editAreas: settings, newArea, focusSearch, addLines, groups, setArea, addTable, removeLast, AC };
})();
