/* FöyPlus — Kasa (#kasa): açılış, gün içi hareketler, kapanış, gün sonu raporu
 * Gün = kasanın açıldığı andan kapandığı ana kadar (gece yarısını geçen satışlar bölünmez).
 * Açık kasa: registers/current. Kapanınca registers/r_<açılış ms> olarak geçmişe taşınır.
 */
window.Register = (() => {
  const { S, tl, esc, save, toast } = Store;
  const n = v => { const x = parseFloat(String(v ?? '').trim().replace(',', '.')); return isFinite(x) ? x : NaN; };   // type=number değeri her zaman noktalı gelir
  const hm = ts => new Date(ts).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
  const day = ts => new Date(ts).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', weekday: 'long' });
  const me = () => Auth.user?.email || '';
  const who = e => esc(String(e || '').split('@')[0]);
  const isOwner = () => Auth.role !== 'staff';
  const UNDO_MIN = 20;                                                   // giren kişi bu kadar dakika içinde silebilir
  const live = r => (r?.movements || []).filter(m => !m.deletedAt);
  const sumMv = (r, type) => live(r).filter(m => m.type === type).reduce((a, m) => a + (+m.amount || 0), 0);
  const canDelete = m => !m.deletedAt && (isOwner() || (m.by === me() && Date.now() - m.ts < UNDO_MIN * 60e3));

  /* ---------- devir önerisi: son kapanışta kasada bırakılan tutar ---------- */
  async function lastClosed() {
    try {
      const list = await Store.range('registers', Date.now() - 90 * 864e5, Date.now() + 864e5);
      return list.filter(r => r.id !== 'current' && r.closedAt).sort((a, b) => b.closedAt - a.closedAt)[0] || null;
    } catch (e) { console.warn(e); return null; }
  }

  /* ---------- açılış penceresi ---------- */
  async function openSheet({ reason = '' } = {}) {
    return new Promise(async res => {
      const last = await lastClosed();
      const sug = last && isFinite(+last.leftInDrawer) ? +last.leftInDrawer : '';
      const b = App.sheet('Kasayı aç', `
        ${reason ? `<p class="note" style="margin:0">${esc(reason)}</p>` : ''}
        <label class="f"><span>Kasadaki açılış nakdi (₺)</span><input id="r-open" type="number" inputmode="decimal" min="0" step="any" value="${sug === '' ? '' : sug}" placeholder="ör. 500"></label>
        <p class="small muted" style="margin:0">${last ? `Son kapanışta (${esc(day(last.closedAt))} ${hm(last.closedAt)}) kasada <b class="money">${tl(last.leftInDrawer || 0)}</b> bırakılmıştı.` : 'Kasada bozuk para olarak bırakılan tutarı girin. Kasa boşsa 0 yazın.'}</p>
        <p class="auth-err" id="r-err" role="alert"></p>
        <div class="sheet-foot"><button class="btn" data-close>Vazgeç</button><button class="btn primary" id="r-go">Kasayı aç</button></div>`,
        { onClose: () => res(false) });
      const inp = b.querySelector('#r-open'), go = b.querySelector('#r-go');
      inp.select?.();
      inp.onkeydown = e => { if (e.key === 'Enter') go.click(); };
      go.onclick = () => {
        const v = n(inp.value);
        if (!isFinite(v) || v < 0) return b.querySelector('#r-err').textContent = 'Açılış nakdini girin (kasa boşsa 0).';
        if (S.register) { res(true); return App.closeSheet(); }          // başka cihaz az önce açtıysa (önce sonuç, sonra kapat: kapanış "vazgeç" sayılmasın)
        const now = Date.now();
        save('registers', { id: 'current', ts: now, openedAt: now, openedBy: me(), openingCash: Math.round(v * 100) / 100, movements: [] });
        res(true); App.closeSheet(); toast(`Kasa açıldı · ${tl(v)}`);
      };
    });
  }

  /* ---------- gün içi para girişi / çıkışı ---------- */
  function moveSheet(type) {
    const inn = type === 'in';
    const b = App.sheet(inn ? 'Para girişi' : 'Para çıkışı', `
      <label class="f"><span>Tutar (₺)</span><input id="m-amt" type="number" inputmode="decimal" min="0" step="any" placeholder="ör. 200"></label>
      <label class="f"><span>Not</span><input id="m-note" maxlength="80" placeholder="${inn ? 'ör. bozuk para eklendi' : 'ör. tedarikçiye ödeme, market'}"></label>
      <p class="auth-err" id="m-err" role="alert"></p>
      <div class="sheet-foot"><button class="btn" data-close>Vazgeç</button><button class="btn primary" id="m-go">${inn ? 'Girişi kaydet' : 'Çıkışı kaydet'}</button></div>`);
    const amt = b.querySelector('#m-amt'), note = b.querySelector('#m-note'), go = b.querySelector('#m-go');
    amt.focus();
    [amt, note].forEach(i => i.onkeydown = e => { if (e.key === 'Enter') go.click(); });
    go.onclick = () => {
      const v = n(amt.value), t = note.value.trim(), err = b.querySelector('#m-err');
      if (!isFinite(v) || v <= 0) return err.textContent = 'Tutarı girin.';
      if (!t) return err.textContent = 'Kısa bir not yazın (ne için?).';
      const r = S.register; if (!r) { App.closeSheet(); return toast('Kasa kapalı'); }
      const now = Date.now();
      const m = { id: 'm' + now.toString(36) + Math.random().toString(36).slice(2, 5), ts: now, type, amount: Math.round(v * 100) / 100, note: t, by: me() };
      save('registers', { ...r, ts: now, movements: [...(r.movements || []), m] });
      App.closeSheet(); toast(`${inn ? 'Giriş' : 'Çıkış'} kaydedildi · ${tl(v)}`);
    };
  }

  async function deleteMove(id) {
    const r = S.register, m = r?.movements?.find(x => x.id === id);
    if (!m) return;
    if (!canDelete(m)) return toast(`Sadece kendi girdiğiniz hareketi ${UNDO_MIN} dakika içinde silebilirsiniz`);
    const txt = `${m.type === 'in' ? 'Giriş' : 'Çıkış'} · ${tl(m.amount)} · ${m.note}` + (isOwner() ? '' : ' — silinen hareket yöneticiye görünür.');
    if (!await App.ask('Hareket silinsin mi?', txt, 'Sil', true)) return;
    const cur = S.register; if (!cur) return;
    const now = Date.now();
    save('registers', { ...cur, ts: now, movements: cur.movements.map(x => x.id === id ? { ...x, deletedAt: now, deletedBy: me() } : x) });
    toast('Hareket silindi');
  }

  function moveList(r) {
    const all = (r.movements || []).filter(m => isOwner() || !m.deletedAt).slice().sort((a, b) => b.ts - a.ts);
    if (!all.length) return '<p class="muted small" style="margin:0">Henüz para girişi/çıkışı yok.</p>';
    return `<ul class="mv-list">${all.map(m => `
      <li class="${m.deletedAt ? 'del' : ''}">
        <span class="mv-ico mv-${m.type}">${m.type === 'in' ? '+' : '−'}</span>
        <div class="grow"><b>${esc(m.note)}</b><small class="muted">${hm(m.ts)} · ${who(m.by)}${m.deletedAt ? ` · <span class="mv-del">${hm(m.deletedAt)}'de ${who(m.deletedBy)} sildi</span>` : ''}</small></div>
        <b class="money mv-amt mv-${m.type}">${m.type === 'in' ? '+' : '−'}${tl(m.amount)}</b>
        ${canDelete(m) ? `<button class="icon-btn mv-x" data-act="del" data-id="${esc(m.id)}" aria-label="Sil" title="Sil">×</button>` : '<span class="mv-x"></span>'}
      </li>`).join('')}</ul>`;
  }

  /* ---------- kapanış (kör sayım: beklenen tutar sayımdan önce gösterilmez) ---------- */
  const openTables = () => [...S.tables.values()].filter(t => (t.items || []).some(l => l.qty > 0))
    .sort((a, b) => a.no - b.no).map(t => ({ no: t.no, total: t.items.reduce((a, l) => a + (l.price || 0) * l.qty, 0) }));

  function closeRegister() {
    const r = S.register; if (!r) return;
    const ot = openTables();
    const b = App.sheet('Kasayı kapat', `
      ${ot.length ? `<p class="note warn" style="margin:0;display:block"><b>${ot.length} masa hâlâ açık</b> (${ot.map(t => 'Masa ' + t.no).join(', ')}). Yine de kapatabilirsiniz; açık masalar rapora yazılır.</p>` : ''}
      ${(() => { const lw = window.LowStock?.list() || []; return lw.length ? `<p class="note" style="margin:0;display:block"><b>Azalan stok:</b> ${lw.map(i => `${esc(i.name)} (${esc(i.left)})`).join(', ')}. Yarın için alım gerekebilir.</p>` : ''; })()}
      <label class="f"><span>Kasada sayılan nakit (₺)</span><input id="c-count" type="number" inputmode="decimal" min="0" step="any" placeholder="Kasadaki tüm nakdi sayın"></label>
      <label class="f"><span>Yarına kasada bırakılan (₺)</span><input id="c-left" type="number" inputmode="decimal" min="0" step="any" value="${+r.openingCash || ''}" placeholder="ör. 500"></label>
      <p class="small muted" style="margin:0" id="c-take"></p>
      <label class="f"><span>Not (isteğe bağlı)</span><input id="c-note" maxlength="120" placeholder="ör. 1 masa ertesi gün ödeyecek"></label>
      <p class="auth-err" id="c-err" role="alert"></p>
      <div class="sheet-foot"><button class="btn" data-close>Vazgeç</button><button class="btn primary" id="c-go">Kasayı kapat</button></div>`);
    const cnt = b.querySelector('#c-count'), left = b.querySelector('#c-left'), go = b.querySelector('#c-go'), take = b.querySelector('#c-take');
    const upd = () => { const c = n(cnt.value), l = n(left.value); take.innerHTML = isFinite(c) && isFinite(l) && l <= c ? `Kasadan alınacak: <b class="money">${tl(c - l)}</b>` : ''; };
    cnt.oninput = left.oninput = upd; cnt.focus();
    go.onclick = async () => {
      const c = n(cnt.value), l = n(left.value), err = b.querySelector('#c-err');
      if (!isFinite(c) || c < 0) return err.textContent = 'Kasada saydığınız nakdi girin.';
      if (!isFinite(l) || l < 0) return err.textContent = 'Kasada bırakılan tutarı girin (hiç yoksa 0).';
      if (l > c) return err.textContent = 'Bırakılan tutar sayılan nakitten fazla olamaz.';
      const cur = S.register; if (!cur) { App.closeSheet(); return toast('Kasa zaten kapatılmış'); }
      go.disabled = true;
      const now = Date.now(), r2 = x => Math.round(x * 100) / 100;
      const rec = { ...cur, id: 'r_' + cur.openedAt, ts: now, closedAt: now, closedBy: me(),
        countedCash: r2(c), leftInDrawer: r2(l), lowStock: window.LowStock?.list() || [], takenOut: r2(c - l), openTables: ot, closeNote: b.querySelector('#c-note').value.trim() };
      save('registers', rec);
      Store.remove('registers', 'current');
      App.closeSheet();
      if (isOwner()) { hist.extra = rec; hist.state = 'idle'; if (!(await window.WaReport?.afterClose(rec, { owner: true }))) resultSheet(rec); }
      else if (!(await window.WaReport?.afterClose(rec, { owner: false }))) toast('Kasa kapatıldı ✓');
    };
  }

  /* ---------- gün sonu hesapları (sadece yönetici: siparişleri okuyabilen) ---------- */
  const r2 = x => Math.round(x * 100) / 100;
  const inDay = (rec, orders) => orders.filter(o => !o.historical && o.ts >= rec.openedAt && o.ts <= rec.closedAt);
  function summary(rec, allOrders) {
    const os = allOrders ? inDay(rec, allOrders) : null;
    const by = p => os.reduce((a, o) => a + Store.payOf(o, p), 0);
    const cash = os ? by('nakit') : null, inn = sumMv(rec, 'in'), out = sumMv(rec, 'out');
    const expected = os ? r2((+rec.openingCash || 0) + cash + inn - out) : null;
    const diff = expected == null || rec.countedCash == null ? null : r2(rec.countedCash - expected);
    if (!os) return { cash, inn, out, expected, diff };
    const revenue = os.reduce((a, o) => a + (+o.total || 0), 0);
    const items = new Map(), hours = new Map(), comp = { n: 0, val: 0 };
    for (const o of os) {
      const h = new Date(o.ts).getHours(); hours.set(h, (hours.get(h) || 0) + (+o.total || 0));
      for (const l of o.items || []) {
        const k = (l.name || '?') + '|' + (l.variant || ''), x = items.get(k) || { name: l.name, variant: l.variant, qty: 0, rev: 0 };
        x.qty += l.qty || 0; x.rev += (l.price || 0) * (l.qty || 0); items.set(k, x);
        if (l.comp) { comp.n += +l.qty || 0; comp.val += (+l.compFrom || 0) * (+l.qty || 0); }
      }
    }
    const hs = [...hours.keys()];
    const hourly = hs.length ? Array.from({ length: Math.max(...hs) - Math.min(...hs) + 1 }, (_, i) => { const h = Math.min(...hs) + i; return { h, rev: hours.get(h) || 0 }; }) : [];
    return { cash, inn, out, expected, diff, revenue: r2(revenue), card: r2(by('kart')), other: r2(revenue - cash - by('kart')),
      discount: r2(os.reduce((a, o) => a + (+o.discount || 0), 0)), count: os.length, avg: os.length ? r2(revenue / os.length) : 0,
      products: [...items.values()].sort((a, b) => b.qty - a.qty || b.rev - a.rev), hourly, comp: { n: comp.n, val: r2(comp.val) } };
  }
  const sign = d => (d > 0 ? '+' : d < 0 ? '−' : '') + tl(Math.abs(d));
  const diffCls = d => Math.abs(d) < 0.01 ? 'ok' : d < 0 ? 'short' : 'over';
  const row = (k, v, cls = '') => `<div class="rs-row ${cls}"><span>${k}</span><b class="money">${v}</b></div>`;
  function cashBlock(rec, sm) {
    return `<div class="rs">
        ${row('Açılış nakdi', tl(rec.openingCash))}
        ${row('Nakit satış', sm.cash == null ? '—' : tl(sm.cash))}
        ${row('Para girişi', '+' + tl(sm.inn))}
        ${row('Para çıkışı', '−' + tl(sm.out))}
        ${row('Beklenen nakit', sm.expected == null ? '—' : tl(sm.expected), 'sum')}
        ${row('Sayılan nakit', tl(rec.countedCash), 'sum')}
        ${sm.diff == null ? '' : row('Fark', sign(sm.diff), 'diff ' + diffCls(sm.diff))}
      </div>`;
  }

  /* geçmiş kapanışlar ve o günlerin siparişleri (son 90 gün) — canlı ekran için önbellek */
  const hist = { state: 'idle', list: [], orders: [], extra: null };   // extra: az önce kapatılan (sunucuya yazılması sürerken de listede olsun)
  async function loadHist() {
    if (!isOwner() || hist.state === 'loading') return;
    hist.state = 'loading';
    try {
      const from = Date.now() - 90 * 864e5;
      const list = (await Store.range('registers', from, Date.now() + 864e5)).filter(r => r.id !== 'current' && r.closedAt).sort((a, b) => b.closedAt - a.closedAt);
      const minOpen = Math.min(Date.now(), ...list.map(r => r.openedAt), hist.extra?.openedAt ?? Infinity);
      hist.orders = list.length || hist.extra ? await Store.range('orders', minOpen, Date.now() + 1) : [];
      if (hist.extra && !list.some(r => r.id === hist.extra.id)) list.unshift(hist.extra);
      hist.list = list; hist.state = 'ok';
    } catch (e) { console.warn(e); hist.state = 'err'; }
    Store.emit();
  }

  async function resultSheet(rec) {
    let orders = null; try { orders = await Store.range('orders', rec.openedAt, rec.closedAt + 1); } catch (e) { console.warn(e); }
    const sm = summary(rec, orders);
    App.sheet('Kasa kapatıldı', `
      ${cashBlock(rec, sm)}
      ${sm.diff != null && Math.abs(sm.diff) >= 0.01 ? `<p class="small muted" style="margin:0">${sm.diff < 0 ? 'Kasada beklenenden az para var (açık).' : 'Kasada beklenenden fazla para var.'}</p>` : ''}
      <p class="small muted" style="margin:0">Kasadan alınan ${tl(rec.takenOut)} · yarına ${tl(rec.leftInDrawer)} bırakıldı${rec.openTables?.length ? ` · ${rec.openTables.length} masa açık kaldı` : ''}.</p>
      <div class="sheet-foot"><button class="btn" data-close>Tamam</button><a class="btn primary" href="#kasa-${esc(rec.id)}" data-close>Gün sonu raporu</a></div>`);
  }

  /* ---------- paylaşım metni (WhatsApp / mesaj) ---------- */
  function reportText(rec) {
    const sm = summary(rec, hist.orders), L = [];
    const biz = Auth.business?.name || 'FöyPlus';
    L.push(`*${biz} · Gün sonu raporu*`, `${day(rec.openedAt)} · ${hm(rec.openedAt)}–${hm(rec.closedAt)} (kapatan: ${String(rec.closedBy || '').split('@')[0]})`, '');
    L.push('*Ciro ve ödeme*', `Ciro: ${tl(sm.revenue)}`, `Nakit: ${tl(sm.cash)} · Kart: ${tl(sm.card)}${sm.other ? ` · Diğer: ${tl(sm.other)}` : ''}`,
      `Fiş: ${sm.count} · Ortalama: ${tl(sm.avg)}${sm.discount ? ` · İndirim: ${tl(sm.discount)}` : ''}`, '');
    L.push('*Kasa*', `Açılış: ${tl(rec.openingCash)}`, `Nakit satış: ${tl(sm.cash)}`, `Para girişi: +${tl(sm.inn)} · Para çıkışı: −${tl(sm.out)}`,
      `Beklenen: ${tl(sm.expected)} · Sayılan: ${tl(rec.countedCash)}`, `Fark: ${sm.diff == null ? '—' : sign(sm.diff)}`,
      `Kasadan alınan: ${tl(rec.takenOut)} · Yarına bırakılan: ${tl(rec.leftInDrawer)}`);
    if (rec.closeNote) L.push(`Not: ${rec.closeNote}`);
    if (sm.products.length) { L.push('', '*Ürün satışları*'); sm.products.forEach(p => L.push(`${p.qty} × ${p.name}${p.variant ? ` (${p.variant})` : ''} — ${tl(p.rev)}`)); }
    const mv = (rec.movements || []).slice().sort((a, b) => a.ts - b.ts);
    if (mv.length) {
      L.push('', '*Para girişi / çıkışı*');
      mv.forEach(m => L.push(`${m.deletedAt ? '~' : ''}${hm(m.ts)} ${m.type === 'in' ? '+' : '−'}${tl(m.amount)} ${m.note} (${String(m.by || '').split('@')[0]})${m.deletedAt ? '~ silindi' : ''}`));
    }
    if (rec.lowStock?.length) L.push('', '*Azalan stok*', ...rec.lowStock.map(i => `${i.name}: ${i.left}`));
    L.push('', rec.openTables?.length ? `*Açık kalan masalar:* ${rec.openTables.map(t => `Masa ${t.no} (${tl(t.total)})`).join(', ')}` : 'Kapanışta açık masa yoktu.');
    return L.join('\n');
  }
  async function shareReport(rec) {
    const text = reportText(rec);
    if (navigator.share && matchMedia('(pointer:coarse)').matches) {
      try { await navigator.share({ title: 'Gün sonu raporu', text }); return; } catch (e) { if (e?.name === 'AbortError') return; }
    }
    try { await navigator.clipboard.writeText(text); toast('Rapor metni kopyalandı · WhatsApp\'a yapıştırabilirsiniz'); }
    catch {
      App.sheet('Rapor metni', `<textarea class="share-txt" readonly rows="14">${esc(text)}</textarea><p class="small muted" style="margin:0">Metni seçip kopyalayın.</p><div class="sheet-foot"><button class="btn primary" data-close>Tamam</button></div>`);
      document.querySelector('.share-txt')?.select();
    }
  }

  /* ---------- gün sonu raporu (#kasa-r_<açılış>) ---------- */
  function reportHtml(rec) {
    const sm = summary(rec, hist.orders);
    const maxH = Math.max(1, ...sm.hourly.map(x => x.rev));
    const mv = (rec.movements || []).slice().sort((a, b) => a.ts - b.ts);
    const fig = (k, v) => `<div><small>${k}</small><b class="money">${v}</b></div>`;
    return `
      <div class="view-head"><div class="grow"><a class="small linkish no-print" href="#kasa">← Kasa</a><h1>Gün sonu raporu</h1><p class="print-only">${esc(Auth.business?.name || '')}</p>
        <p>${esc(day(rec.openedAt))} · ${hm(rec.openedAt)} (${who(rec.openedBy)}) → ${new Date(rec.closedAt).toDateString() !== new Date(rec.openedAt).toDateString() ? esc(day(rec.closedAt)) + ' ' : ''}${hm(rec.closedAt)} (${who(rec.closedBy)})</p></div>
        <div class="rep-acts no-print"><button class="btn" data-act="print">Yazdır / PDF</button><button class="btn primary" data-act="share">WhatsApp / PDF</button></div></div>
      <div class="rep">
        <section class="kasa-card"><h2 class="rep-h">Kasa özeti</h2>${cashBlock(rec, sm)}
          <p class="small muted" style="margin:0">Kasadan alınan <b class="money">${tl(rec.takenOut)}</b> · yarına bırakılan <b class="money">${tl(rec.leftInDrawer)}</b></p>
          ${rec.closeNote ? `<p class="note" style="margin:0;display:block"><b>Not:</b> ${esc(rec.closeNote)}</p>` : ''}</section>
        <section class="kasa-card"><h2 class="rep-h">Ciro ve ödeme</h2>
          <div class="kc-figs">${fig('Ciro', tl(sm.revenue))}${fig('Nakit', tl(sm.cash))}${fig('Kart', tl(sm.card))}${sm.other ? fig('Diğer', tl(sm.other)) : ''}</div>
          <div class="kc-figs sm">${fig('Fiş', sm.count)}${fig('Ortalama fiş', tl(sm.avg))}${fig('İndirim', tl(sm.discount))}</div></section>
        <section class="kasa-card"><h2 class="rep-h">Ürün satışları</h2>
          ${sm.products.length ? `<ul class="rep-list">${sm.products.map(p => `<li><span class="grow">${esc(p.name)}${p.variant ? ` <span class="muted small">${esc(p.variant)}</span>` : ''}</span><span class="num">${p.qty} adet</span><b class="money">${tl(p.rev)}</b></li>`).join('')}</ul>` : '<p class="muted small" style="margin:0">Bu kasa gününde satış yok.</p>'}</section>
        ${sm.hourly.length ? `<section class="kasa-card"><h2 class="rep-h">Saatlik satış</h2>
          <div class="hours">${sm.hourly.map(x => `<div class="hr"><span class="num">${Store.pad(x.h)}:00</span><div class="hbar"><i style="width:${x.rev / maxH * 100}%"></i></div><span class="money small">${tl(x.rev)}</span></div>`).join('')}</div></section>` : ''}
        <section class="kasa-card"><h2 class="rep-h">Para girişi / çıkışı</h2>
          ${mv.length ? `<ul class="rep-list">${mv.map(m => `<li class="${m.deletedAt ? 'del' : ''}"><span class="grow">${esc(m.note)} <span class="muted small">${hm(m.ts)} · ${who(m.by)}${m.deletedAt ? ` · ${who(m.deletedBy)} sildi` : ''}</span></span><b class="money mv-amt mv-${m.type}">${m.type === 'in' ? '+' : '−'}${tl(m.amount)}</b></li>`).join('')}</ul>` : '<p class="muted small" style="margin:0">Hareket yok.</p>'}</section>
        <section class="kasa-card"><h2 class="rep-h">Azalan stok (kapanışta)</h2>
          ${rec.lowStock?.length ? `<ul class="rep-list">${rec.lowStock.map(i => `<li><span class="grow">${esc(i.name)}</span><b class="${i.neg ? 'diff-short' : ''}">${esc(i.left)}</b></li>`).join('')}</ul>` : `<p class="muted small" style="margin:0">${rec.lowStock ? 'Eşiğin altında malzeme yoktu.' : 'Bu kapanışta stok bilgisi kaydedilmedi.'}</p>`}</section>
        <section class="kasa-card"><h2 class="rep-h">Açık kalan masalar</h2>
          ${rec.openTables?.length ? `<ul class="rep-list">${rec.openTables.map(t => `<li><span class="grow">Masa ${esc(t.no)}</span><b class="money">${tl(t.total)}</b></li>`).join('')}</ul>` : '<p class="muted small" style="margin:0">Kapanışta açık masa yoktu.</p>'}</section>
      </div>`;
  }

  function histList() {
    if (hist.state === 'loading' && !hist.list.length) return '<p class="muted small" style="margin:0">Yükleniyor…</p>';
    if (hist.state === 'err') return '<p class="muted small" style="margin:0">Geçmiş yüklenemedi.</p>';
    if (!hist.list.length) return '<p class="muted small" style="margin:0">Henüz kapanmış kasa yok.</p>';
    return `<ul class="rep-list hist">${hist.list.map(r => { const sm = summary(r, hist.orders); return `
      <li><a href="#kasa-${esc(r.id)}"><span class="grow"><b>${esc(day(r.openedAt))}</b><small class="muted">${hm(r.openedAt)}–${hm(r.closedAt)} · ${who(r.closedBy)} kapattı</small></span>
        <span class="hist-fig"><small class="muted">Ciro</small><b class="money">${tl(sm.revenue)}</b></span>
        <span class="hist-fig"><small class="muted">Fark</small><b class="money diff-${diffCls(sm.diff)}">${sm.diff == null ? '—' : sign(sm.diff)}</b></span></a></li>`; }).join('')}</ul>`;
  }

  /* masaya ilk ürün girilirken kasa kapalıysa: önce aç, sonra devam */
  async function ensureOpen() {
    if (S.register) return true;
    return openSheet({ reason: 'Kasa kapalı. Sipariş girmeden önce kasayı açın.' });
  }

  /* Masalar başlığındaki durum rozeti */
  function chip() {
    const r = S.register;
    return r ? `<a class="kasa-chip on" href="#kasa" title="Kasa ${hm(r.openedAt)} itibarıyla açık"><i></i>Kasa açık · açılış ${hm(r.openedAt)}</a>` : '<a class="kasa-chip" href="#kasa"><i></i>Kasa kapalı</a>';
  }

  /* ---------- Kasa ekranı ---------- */
  function render(el) {
    const rid = location.hash.startsWith('#kasa-') ? decodeURIComponent(location.hash.slice(6)) : '';
    if (rid && isOwner()) {
      const rec = hist.list.find(x => x.id === rid);
      if (rec) { el.innerHTML = reportHtml(rec); el.onclick = e => { const a = e.target.closest('[data-act]')?.dataset.act; if (a === 'print') window.print(); else if (a === 'share') (window.WaReport ? WaReport.open(rec, hist.orders) : shareReport(rec)); }; return; }
      if (hist.state === 'idle') loadHist();
      el.innerHTML = hist.state === 'ok' ? '<div class="empty">Rapor bulunamadı. <a href="#kasa">Kasa</a></div>' : '<div class="empty">Rapor yükleniyor…</div>';
      return;
    }
    if (isOwner() && hist.state === 'idle') loadHist();
    const r = S.register;
    el.innerHTML = `
      <div class="view-head"><div class="grow"><h1>Kasa</h1><p>${r ? `${esc(day(r.openedAt))} · ${hm(r.openedAt)}'den beri açık` : 'Kasa şu an kapalı.'}</p></div></div>
      ${r ? `
      <section class="kasa-card on">
        <div class="kc-head"><span class="kasa-chip on"><i></i>Kasa açık</span><span class="muted small">${hm(r.openedAt)} · ${who(r.openedBy)} açtı</span></div>
        <div class="kc-figs">
          <div><small>Açılış nakdi</small><b class="money">${tl(r.openingCash)}</b></div>
          <div><small>Para girişi</small><b class="money">${tl(sumMv(r, 'in'))}</b></div>
          <div><small>Para çıkışı</small><b class="money">${tl(sumMv(r, 'out'))}</b></div>
        </div>
        <div class="kc-acts"><button class="btn" data-act="in">+ Para girişi</button><button class="btn" data-act="out">− Para çıkışı</button><button class="btn primary kc-close" data-act="close">Kasayı kapat</button></div>
      </section>
      <section class="kasa-card">
        <div class="kc-head"><h2 style="margin:0;font-size:17px">Gün içi hareketler</h2>${isOwner() ? '' : `<span class="muted small">Yanlış girişi ${UNDO_MIN} dk içinde silebilirsiniz</span>`}</div>
        ${moveList(r)}
      </section>` : `
      <section class="kasa-card">
        <div class="kc-head"><span class="kasa-chip"><i></i>Kasa kapalı</span></div>
        <p class="muted" style="margin:0">Güne başlarken kasayı açın. Masaya ilk ürünü girdiğinizde de açılış sorulur.</p>
        <div><button class="btn primary" data-act="open">Kasayı aç</button></div>
      </section>`}
      ${isOwner() ? `<section class="kasa-card"><div class="kc-head"><h2 class="rep-h">Geçmiş kapanışlar</h2><span class="muted small">Son 90 gün</span></div>${histList()}</section>` : ''}`;
    el.onclick = e => {
      const a = e.target.closest('[data-act]'); if (!a) return;
      const act = a.dataset.act;
      if (act === 'open') openSheet();
      else if (act === 'in' || act === 'out') moveSheet(act);
      else if (act === 'del') deleteMove(a.dataset.id);
      else if (act === 'close') closeRegister();
    };
    clearTimeout(render.t);                                              // 20 dk dolunca sil düğmesi kaybolsun
    if (r && !isOwner()) render.t = setTimeout(() => App.current === 'kasa' && render(el), 60e3);
  }

  App.register('kasa', { live: true, render, enter: () => { hist.state = 'idle'; } });
  return { ensureOpen, openSheet, chip, summary };
})();
