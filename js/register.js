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
        countedCash: r2(c), leftInDrawer: r2(l), takenOut: r2(c - l), openTables: ot, closeNote: b.querySelector('#c-note').value.trim() };
      save('registers', rec);
      Store.remove('registers', 'current');
      App.closeSheet();
      if (isOwner()) resultSheet(rec); else toast('Kasa kapatıldı ✓');
    };
  }

  /* yöneticiye kapanış sonucu: beklenen nakit = açılış + nakit satış + giriş − çıkış */
  async function cashSales(rec) {
    const orders = await Store.range('orders', rec.openedAt, rec.closedAt + 1);
    return orders.filter(o => !o.historical && o.payment === 'nakit').reduce((a, o) => a + (+o.total || 0), 0);
  }
  async function resultSheet(rec) {
    let sales = null; try { sales = await cashSales(rec); } catch (e) { console.warn(e); }
    const inn = sumMv(rec, 'in'), out = sumMv(rec, 'out');
    const exp = sales == null ? null : Math.round(((+rec.openingCash || 0) + sales + inn - out) * 100) / 100;
    const diff = exp == null ? null : Math.round((rec.countedCash - exp) * 100) / 100;
    const row = (k, v, cls = '') => `<div class="rs-row ${cls}"><span>${k}</span><b class="money">${v}</b></div>`;
    App.sheet('Kasa kapatıldı', `
      <div class="rs">
        ${row('Açılış nakdi', tl(rec.openingCash))}
        ${row('Nakit satış', sales == null ? '—' : tl(sales))}
        ${row('Para girişi', '+' + tl(inn))}
        ${row('Para çıkışı', '−' + tl(out))}
        ${row('Beklenen nakit', exp == null ? '—' : tl(exp), 'sum')}
        ${row('Sayılan nakit', tl(rec.countedCash), 'sum')}
        ${diff == null ? '' : row('Fark', (diff > 0 ? '+' : diff < 0 ? '−' : '') + tl(Math.abs(diff)), 'diff ' + (Math.abs(diff) < 0.01 ? 'ok' : diff < 0 ? 'short' : 'over'))}
      </div>
      ${diff != null && Math.abs(diff) >= 0.01 ? `<p class="small muted" style="margin:0">${diff < 0 ? 'Kasada beklenenden az para var (açık).' : 'Kasada beklenenden fazla para var.'}</p>` : ''}
      <p class="small muted" style="margin:0">Kasadan alınan ${tl(rec.takenOut)} · yarına ${tl(rec.leftInDrawer)} bırakıldı${rec.openTables?.length ? ` · ${rec.openTables.length} masa açık kaldı` : ''}.</p>
      <div class="sheet-foot"><button class="btn primary" data-close>Tamam</button></div>`);
  }

  /* masaya ilk ürün girilirken kasa kapalıysa: önce aç, sonra devam */
  async function ensureOpen() {
    if (S.register) return true;
    return openSheet({ reason: 'Kasa kapalı. Sipariş girmeden önce kasayı açın.' });
  }

  /* Masalar başlığındaki durum rozeti */
  function chip() {
    const r = S.register;
    return r ? `<a class="kasa-chip on" href="#kasa"><i></i>Kasa açık · ${hm(r.openedAt)}</a>` : '<a class="kasa-chip" href="#kasa"><i></i>Kasa kapalı</a>';
  }

  /* ---------- Kasa ekranı ---------- */
  function render(el) {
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
      </section>`}`;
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

  App.register('kasa', { live: true, render });
  return { ensureOpen, openSheet, chip };
})();
