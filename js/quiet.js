/* FöyPlus — sakin saatler ve happy hour önerisi (Analiz sayfasındaki panel)
 * Son 4 haftanın satışlarından gün × saat ısı haritası çıkarır; açılış/kapanış saatleri dışındaki,
 * birden fazla günde tekrar eden en sakin 2–3 saatlik aralığı bulur ve tek dokunuşla o saatlere happy hour kurar.
 */
window.Quiet = (() => {
  const { S, esc, tl, toast, save } = Store;
  const DAYS = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'];
  const WEEKS = 4;
  let data = null, loading = false, pct = 15, host = null;
  const pad = n => String(n).padStart(2, '0');

  async function load() {
    if (loading) return; loading = true;
    try {
      const to = Date.now(), from = to - WEEKS * 7 * 864e5;
      const orders = (await Store.range('orders', from, to + 1)).filter(o => !o.historical);
      data = analyse(orders);
    } catch (e) { console.warn(e); data = { error: true }; }
    loading = false; if (host?.isConnected) render(host);
  }

  function analyse(orders) {
    const rev = {}, cnt = {}, dayset = {}, hours = new Set();
    for (const o of orders) {
      const d = new Date(o.ts), dow = (d.getDay() + 6) % 7 + 1, h = d.getHours(), k = dow + '_' + h;
      rev[k] = (rev[k] || 0) + (+o.total || 0); cnt[k] = (cnt[k] || 0) + 1;
      (dayset[dow] ||= new Set()).add(d.toDateString()); hours.add(h);
    }
    const days = [...new Set(orders.map(o => new Date(o.ts).toDateString()))].length;
    if (!hours.size) return { days: 0 };
    const hs = [...hours], minH = Math.min(...hs), maxH = Math.max(...hs);
    const nDays = dow => dayset[dow]?.size || 0;
    const avg = (dow, h) => nDays(dow) ? (rev[dow + '_' + h] || 0) / nDays(dow) : null;   // o gün türünün o saatindeki ortalama ciro
    const openDows = [1, 2, 3, 4, 5, 6, 7].filter(d => nDays(d));
    const cells = []; for (const d of openDows) for (let h = minH; h <= maxH; h++) cells.push(avg(d, h));
    const A = cells.reduce((a, x) => a + x, 0) / (cells.length || 1);                    // saat başı genel ortalama
    /* aday: L saatlik aralık, açılış ve kapanış saatine değmeyen; her gün için oranı (aralık ortalaması / genel ortalama) */
    let best = null;
    for (const L of [3, 2]) for (let h = minH + 1; h + L - 1 <= maxH - 1; h++) {
      const per = openDows.map(d => { let s = 0; for (let i = 0; i < L; i++) s += avg(d, h + i) || 0; return { d, r: A ? s / (A * L) : 1, s }; });
      const quiet = per.filter(x => x.r < 0.6);
      if (quiet.length < 2) continue;
      const score = quiet.reduce((a, x) => a + (1 - x.r), 0) * (L === 3 ? 1.1 : 1);
      if (!best || score > best.score) best = { h, L, days: quiet.map(x => x.d), ratio: quiet.reduce((a, x) => a + x.r, 0) / quiet.length, perDay: quiet.reduce((a, x) => a + x.s, 0) / quiet.length, score };
    }
    return { days, minH, maxH, openDows, avg, A, best, total: orders.length };
  }

  const daysLabel = ds => {
    const s = [...ds].sort((a, b) => a - b);
    const runs = []; let st = s[0], pv = s[0];
    for (const d of s.slice(1).concat([null])) { if (d === pv + 1) { pv = d; continue; } runs.push(st === pv ? DAYS[st - 1] : pv === st + 1 ? `${DAYS[st - 1]}, ${DAYS[pv - 1]}` : `${DAYS[st - 1]}–${DAYS[pv - 1]}`); st = pv = d; }
    return runs.join(', ');
  };

  function render(el) {
    host = el;
    if (!data) { el.innerHTML = '<div class="ph"><h2>Sakin saatler</h2></div><p class="muted small" style="margin:0">Son 4 hafta hesaplanıyor…</p>'; load(); return; }
    if (data.error) { el.innerHTML = '<div class="ph"><h2>Sakin saatler</h2></div><p class="muted small" style="margin:0">Satışlar okunamadı.</p>'; return; }
    if (!data.days) { el.innerHTML = '<div class="ph"><h2>Sakin saatler</h2></div><p class="muted small" style="margin:0">Henüz satış yok. Birkaç gün satış girildikten sonra en sakin saatleriniz burada görünür.</p>'; return; }
    const { minH, maxH, openDows, avg, A, best } = data;
    const max = Math.max(1, ...openDows.flatMap(d => Array.from({ length: maxH - minH + 1 }, (_, i) => avg(d, minH + i) || 0)));
    const inBest = (d, h) => best && best.days.includes(d) && h >= best.h && h < best.h + best.L;
    const exists = best && (S.settings.happy || []).some(r => r.on !== false && r.from === `${pad(best.h)}:00` && r.to === `${pad(best.h + best.L)}:00`);
    el.innerHTML = `
      <div class="ph"><h2>Sakin saatler</h2><span class="muted small">son 4 hafta · ${data.days} gün · ${data.total} fiş</span></div>
      ${data.days < 7 ? `<p class="note" style="margin:0 0 10px">Şimdilik ${data.days} günlük veri var; öneri 1–2 haftalık satıştan sonra daha güvenilir olur.</p>` : ''}
      ${best ? `<div class="quiet-best">
          <div class="grow"><small>Öneri</small><b>${esc(daysLabel(best.days))} · ${pad(best.h)}:00–${pad(best.h + best.L)}:00</b>
            <span class="small muted">Bu saatlerde ciro ortalamanın <b>%${Math.round(best.ratio * 100)}</b>'i (günde ~${tl(best.perDay)}). Happy hour bu boşluğu doldurmaya yardım edebilir.</span></div>
          ${exists ? '<span class="badge ok">Happy hour kurulu ✓</span>' : `<label class="f quiet-pct"><span>İndirim %</span><input id="q-pct" type="number" min="5" max="50" inputmode="numeric" value="${pct}"></label><button class="btn primary" data-q="apply">Happy hour kur</button>`}
        </div>` : '<p class="muted small" style="margin:0 0 10px">Belirgin bir sakin saat aralığı bulunamadı; satışlarınız gün içine dengeli dağılmış görünüyor.</p>'}
      <div class="heat" style="--cols:${maxH - minH + 1}">
        <span></span>${Array.from({ length: maxH - minH + 1 }, (_, i) => `<span class="hh">${pad(minH + i)}</span>`).join('')}
        ${openDows.map(d => `<span class="hd">${DAYS[d - 1]}</span>${Array.from({ length: maxH - minH + 1 }, (_, i) => { const h = minH + i, v = avg(d, h) || 0;
          return `<i class="${inBest(d, h) ? 'q' : ''}" style="--a:${(v / max).toFixed(3)}" title="${DAYS[d - 1]} ${pad(h)}:00 · ortalama ${tl(v)}"></i>`; }).join('')}`).join('')}
      </div>
      <p class="small muted" style="margin:8px 0 0">Koyu kare: o gün ve saatte ortalama ciro yüksek. Çerçeveli kareler önerilen sakin aralık. Genel ortalama saat başı ${tl(A)}.</p>`;
    el.onclick = e => {
      if (e.target.closest('[data-q=apply]')) {
        pct = Math.max(5, Math.min(50, Math.round(+el.querySelector('#q-pct').value || 15)));
        const rule = { name: 'Sakin saat', on: true, days: best.days, from: `${pad(best.h)}:00`, to: `${pad(best.h + best.L)}:00`, pct, cats: [] };
        save('settings', { ...S.settings, id: 'main', happy: [...(S.settings.happy || []), rule] });
        toast(`Happy hour kuruldu: ${daysLabel(best.days)} ${rule.from}–${rule.to} · %${pct}`);
        render(el);
      }
    };
  }
  return { render, reset: () => { data = null; } };
})();
