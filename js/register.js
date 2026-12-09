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
        <div class="kc-figs"><div><small>Açılış nakdi</small><b class="money">${tl(r.openingCash)}</b></div></div>
      </section>` : `
      <section class="kasa-card">
        <div class="kc-head"><span class="kasa-chip"><i></i>Kasa kapalı</span></div>
        <p class="muted" style="margin:0">Güne başlarken kasayı açın. Masaya ilk ürünü girdiğinizde de açılış sorulur.</p>
        <div><button class="btn primary" data-act="open">Kasayı aç</button></div>
      </section>`}`;
    el.onclick = e => { const a = e.target.closest('[data-act]'); if (a?.dataset.act === 'open') openSheet(); };
  }

  App.register('kasa', { live: true, render });
  return { ensureOpen, openSheet, chip };
})();
