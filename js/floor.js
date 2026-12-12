/* FöyPlus — Kat planı: masaları kafedeki gerçek yerlerine göre dizme.
   Her alan (İç mekân, Teras…) 16×10 hücrelik bir zemin. Masa yerleri ayarlarda tutulur:
   settings.floor = { t: { "3": {x, y, s:'kare'|'yuvarlak'|'uzun'|'tabure', r:0|90} }, d: [{id, a, x, y, w, h, label}] }
   Düzenleme modunda masalar ve etiketler sürüklenir; dokununca ayar penceresi açılır. */
window.Floor = (() => {
  const COLS = 16, ROWS = 10;
  const SHAPES = { kare: 'Kare (4 kişilik)', yuvarlak: 'Yuvarlak (4 kişilik)', uzun: 'Uzun (6 kişilik)', tabure: 'Bar taburesi (1 kişilik)' };
  const LABELS = ['Bar', 'Kasa', 'Giriş', 'Pencere', 'Mutfak', 'WC', 'Bitki'];
  let editing = false, drag = null;

  const S = () => Store.S;
  const esc = s => Store.esc(s);
  const floor = () => { const f = S().settings.floor || {}; return { t: { ...(f.t || {}) }, d: (f.d || []).map(x => ({ ...x })) }; };
  const persist = f => Store.save('settings', { ...S().settings, id: 'main', floor: f });

  const size = p => {
    const base = p.s === 'uzun' ? [3, 2] : p.s === 'tabure' ? [1, 1] : [2, 2];
    return p.r === 90 ? [base[1], base[0]] : base;
  };
  const overlaps = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  const boxOf = (no, p) => { const [w, h] = size(p); return { no, x: p.x, y: p.y, w, h }; };

  /* yeri olmayan masalara boş bir yer bul (önce aralıklı, sığmazsa bitişik) */
  function layout(groups) {
    const f = floor(); let changed = false;
    groups.forEach((g, ai) => {
      const nos = Array.from({ length: g.count }, (_, i) => g.from + i + 1);
      const placed = nos.filter(n => f.t[n] && f.t[n].a === ai).map(n => boxOf(n, f.t[n]));
      for (const no of nos) {
        if (f.t[no] && f.t[no].a === ai) continue;
        const p = { s: f.t[no]?.s || 'kare', r: f.t[no]?.r || 0, a: ai };
        const [w, h] = size(p);
        let spot = null;
        for (const gap of [1, 0]) {
          for (let y = gap; y <= ROWS - h && !spot; y += gap ? h + gap : 1)
            for (let x = gap; x <= COLS - w && !spot; x += gap ? w + gap : 1) {
              const b = { x: x - gap, y: y - gap, w: w + 2 * gap, h: h + 2 * gap };
              if (!placed.some(o => overlaps(b, o))) spot = { x, y };
            }
          if (spot) break;
        }
        spot = spot || { x: 0, y: 0 };
        f.t[no] = { ...p, ...spot }; placed.push(boxOf(no, f.t[no])); changed = true;
      }
    });
    return { f, changed };
  }

  /* üstten görünüm: masa + kenarlarda sandalyeler */
  function art(w, h, round) {
    const W = w * 50, H = h * 50, ch = [];
    const tb = w >= 3 ? 2 : w === 1 ? 0 : 1, lr = h >= 3 ? 2 : h === 1 ? 0 : 1;
    for (let i = 0; i < tb; i++) { const cx = (W / (tb + 1)) * (i + 1); ch.push(`<rect x="${cx - 9}" y="2" width="18" height="8" rx="4"/>`, `<rect x="${cx - 9}" y="${H - 10}" width="18" height="8" rx="4"/>`); }
    for (let i = 0; i < lr; i++) { const cy = (H / (lr + 1)) * (i + 1); ch.push(`<rect x="2" y="${cy - 9}" width="8" height="18" rx="4"/>`, `<rect x="${W - 10}" y="${cy - 9}" width="8" height="18" rx="4"/>`); }
    const top = w === 1 ? `<circle class="top" cx="25" cy="25" r="17"/>`
      : round ? `<ellipse class="top" cx="${W / 2}" cy="${H / 2}" rx="${W / 2 - 13}" ry="${H / 2 - 13}"/>`
        : `<rect class="top" x="13" y="13" width="${W - 26}" height="${H - 26}" rx="10"/>`;
    return `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true">${ch.join('')}${top}</svg>`;
  }

  /* düzenlerken tam zemin; normalde boş alt kısım kesilir */
  function rowsOf(f, g, ai) {
    if (editing) return ROWS;
    let bottom = 0;
    for (let i = 0; i < g.count; i++) { const p = f.t[g.from + i + 1]; if (p) bottom = Math.max(bottom, p.y + size(p)[1]); }
    f.d.filter(d => (d.a || 0) === ai).forEach(d => bottom = Math.max(bottom, d.y + d.h));
    return Math.min(ROWS, Math.max(4, bottom + 1));
  }

  /* masalar ekranı için plan; info(t) => {cls, label, total, meta, qr} */
  function html(groups, getTable, info) {
    const { f, changed } = layout(groups);
    if (changed && Auth.role !== 'staff') setTimeout(() => persist(f), 0);
    const multi = groups.length > 1;
    return `${editing ? `<div class="fp-tools note"><span class="grow">Masaları sürükleyip yerleştirin. Şeklini değiştirmek için masaya dokunun.</span>
        <button class="btn sm" data-fp="add">+ Etiket</button><button class="btn sm primary" data-fp="done">Bitti</button></div>` : ''}
      ${groups.map((g, ai) => `${multi ? `<h3 class="area-h">${esc(g.name)} <span class="muted small">${g.count} masa</span></h3>` : ''}
      <div class="fp-wrap"><div class="fp-board ${editing ? 'is-edit' : ''}" data-area="${ai}" style="--cols:${COLS};--rows:${rowsOf(f, g, ai)}">
        ${f.d.filter(d => (d.a || 0) === ai).map(d => `<div class="fp-item fp-dec" data-dec="${esc(d.id)}" style="--x:${d.x};--y:${d.y};--w:${d.w};--h:${d.h}"><span>${esc(d.label)}</span></div>`).join('')}
        ${Array.from({ length: g.count }, (_, i) => {
          const no = g.from + i + 1, p = f.t[no], [w, h] = size(p), t = getTable(no), x = info(t);
          const tag = editing ? 'div' : 'a';
          return `<${tag} class="fp-item fp-t ${x.cls} ${w === 1 ? 'is-tiny' : ''}" ${editing ? `data-no="${no}" role="button" tabindex="0"` : `href="#masalar-${no}"`} aria-label="Masa ${no}, ${esc(x.label)}"
              style="--x:${p.x};--y:${p.y};--w:${w};--h:${h}">${art(w, h, p.s === 'yuvarlak')}
            <span class="fp-in"><b>${no}</b>${x.total ? `<span class="fp-sum money">${x.total}</span>` : ''}${x.meta && w > 1 ? `<small>${esc(x.meta)}</small>` : ''}</span>
            ${x.qr ? '<i class="fp-qr">QR</i>' : ''}${x.unpaid ? '<i class="fp-dot" title="Hesap alınmadı"></i>' : ''}</${tag}>`;
        }).join('')}
      </div></div>`).join('')}`;
  }

  /* ---------- düzenleme ---------- */
  function tableSheet(no) {
    const f = floor(), p = f.t[no]; if (!p) return;
    const b = App.sheet(`Masa ${no}`, `
      <div class="fp-shapes">${Object.entries(SHAPES).map(([k, v]) => `<button class="btn ${p.s === k ? 'primary' : ''}" data-s="${k}">${v}</button>`).join('')}</div>
      <div class="sheet-foot"><button class="btn" data-rot>Döndür</button><button class="btn primary" data-close>Tamam</button></div>`);
    const apply = np => {
      const g = floor(); const [w, h] = size(np);
      const box = { x: Math.min(np.x, COLS - w), y: Math.min(np.y, ROWS - h), w, h };
      const hit = Object.entries(g.t).some(([n, o]) => +n !== no && (o.a || 0) === (np.a || 0) && overlaps(box, boxOf(n, o)));
      if (hit) return Store.toast('Yan tarafta başka masa var; önce masayı boş bir yere taşıyın');
      g.t[no] = { ...np, x: box.x, y: box.y }; persist(g); App.closeSheet();
    };
    b.querySelectorAll('[data-s]').forEach(x => x.onclick = () => apply({ ...p, s: x.dataset.s, r: x.dataset.s === 'uzun' ? p.r : 0 }));
    b.querySelector('[data-rot]').onclick = () => apply({ ...p, r: p.r === 90 ? 0 : 90 });
  }

  function decSheet(id, area = 0) {
    const f = floor(), d = id ? f.d.find(x => x.id === id) : { id: 'd' + Date.now().toString(36), a: area, x: 0, y: 0, w: 3, h: 1, label: '' };
    if (!d) return;
    const b = App.sheet(id ? 'Etiket' : 'Etiket ekle', `
      <div class="pchips">${LABELS.map(l => `<button class="btn sm" data-l="${l}">${l}</button>`).join('')}</div>
      <label class="f"><span>Yazı</span><input id="fd-l" maxlength="20" value="${esc(d.label)}" placeholder="Örn. Bar"></label>
      <div class="row"><label class="f"><span>Genişlik</span><input id="fd-w" type="number" min="1" max="${COLS}" inputmode="numeric" value="${d.w}"></label>
        <label class="f"><span>Yükseklik</span><input id="fd-h" type="number" min="1" max="${ROWS}" inputmode="numeric" value="${d.h}"></label></div>
      <p class="small muted" style="margin:0">Zemin ${COLS} × ${ROWS} kare. Bir masa 2 × 2 kare yer kaplar.</p>
      <div class="sheet-foot">${id ? '<button class="btn danger" data-del>Sil</button>' : ''}<button class="btn" data-close>Vazgeç</button><button class="btn primary" data-ok>${id ? 'Kaydet' : 'Ekle'}</button></div>`);
    const L = b.querySelector('#fd-l');
    b.querySelectorAll('[data-l]').forEach(x => x.onclick = () => { L.value = x.dataset.l; });
    b.querySelector('[data-ok]').onclick = () => {
      const label = L.value.trim(); if (!label) return Store.toast('Bir yazı girin');
      const w = Math.max(1, Math.min(COLS, Math.round(+b.querySelector('#fd-w').value || 1)));
      const h = Math.max(1, Math.min(ROWS, Math.round(+b.querySelector('#fd-h').value || 1)));
      const nd = { ...d, label, w, h, x: Math.min(d.x, COLS - w), y: Math.min(d.y, ROWS - h) };
      const g = floor(); const i = g.d.findIndex(x => x.id === d.id);
      if (i >= 0) g.d[i] = nd; else g.d.push(nd);
      persist(g); App.closeSheet();
    };
    b.querySelector('[data-del]')?.addEventListener('click', () => { const g = floor(); g.d = g.d.filter(x => x.id !== d.id); persist(g); App.closeSheet(); });
  }

  function addSheet(el) {
    const boards = [...el.querySelectorAll('.fp-board')];
    if (boards.length < 2) return decSheet(null, 0);
    const names = [...el.querySelectorAll('.area-h')].map(h => h.firstChild.textContent.trim());
    const b = App.sheet('Hangi alana?', `<div class="pick">${names.map((n, i) => `<button class="btn big" data-a="${i}">${esc(n)}</button>`).join('')}</div>`);
    b.querySelectorAll('[data-a]').forEach(x => x.onclick = () => decSheet(null, +x.dataset.a));
  }

  function bind(el) {
    el.querySelectorAll('[data-fp]').forEach(x => x.onclick = e => {
      e.stopPropagation();
      if (x.dataset.fp === 'done') { editing = false; App.render(true); }
      else if (x.dataset.fp === 'add') addSheet(el);
    });
    if (!editing) return;
    el.querySelectorAll('.fp-board .fp-item').forEach(it => {
      it.onpointerdown = e => {
        if (e.button > 0) return;
        const board = it.closest('.fp-board'), r = board.getBoundingClientRect();
        drag = { it, board, cell: r.width / COLS, sx: e.clientX, sy: e.clientY, moved: false,
          x: +it.style.getPropertyValue('--x'), y: +it.style.getPropertyValue('--y'),
          w: +it.style.getPropertyValue('--w'), h: +it.style.getPropertyValue('--h') };
        it.setPointerCapture(e.pointerId); it.classList.add('is-drag');
      };
      it.onpointermove = e => {
        if (!drag || drag.it !== it) return;
        const dx = e.clientX - drag.sx, dy = e.clientY - drag.sy;
        if (Math.abs(dx) + Math.abs(dy) > 6) drag.moved = true;
        const nx = Math.max(0, Math.min(COLS - drag.w, Math.round(drag.x + dx / drag.cell)));
        const ny = Math.max(0, Math.min(ROWS - drag.h, Math.round(drag.y + dy / drag.cell)));
        it.style.transform = `translate(${dx}px,${dy}px)`;
        drag.nx = nx; drag.ny = ny;
        const ghost = drag.board.querySelector('.fp-ghost') || drag.board.appendChild(Object.assign(document.createElement('div'), { className: 'fp-ghost' }));
        ghost.style.cssText = `--x:${nx};--y:${ny};--w:${drag.w};--h:${drag.h}`;
        ghost.classList.toggle('bad', !!it.dataset.no && clash(it, nx, ny));
      };
      const end = () => {
        if (!drag || drag.it !== it) return;
        const d = drag; drag = null;
        it.classList.remove('is-drag'); it.style.transform = '';
        d.board.querySelector('.fp-ghost')?.remove();
        if (!d.moved) return it.dataset.no ? tableSheet(+it.dataset.no) : decSheet(it.dataset.dec);
        if (d.nx == null || (d.nx === d.x && d.ny === d.y)) return;
        if (it.dataset.no && clash(it, d.nx, d.ny)) return Store.toast('Orada başka bir masa var');
        const f = floor();
        if (it.dataset.no) f.t[it.dataset.no] = { ...f.t[it.dataset.no], x: d.nx, y: d.ny };
        else { const k = f.d.find(x => x.id === it.dataset.dec); if (k) Object.assign(k, { x: d.nx, y: d.ny }); }
        it.style.setProperty('--x', d.nx); it.style.setProperty('--y', d.ny);
        persist(f);
      };
      it.onpointerup = end; it.onpointercancel = end;
      it.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); it.dataset.no ? tableSheet(+it.dataset.no) : decSheet(it.dataset.dec); } };
    });
  }
  function clash(it, x, y) {
    const w = +it.style.getPropertyValue('--w'), h = +it.style.getPropertyValue('--h');
    return [...it.closest('.fp-board').querySelectorAll('.fp-t')].some(o => o !== it &&
      overlaps({ x, y, w, h }, { x: +o.style.getPropertyValue('--x'), y: +o.style.getPropertyValue('--y'), w: +o.style.getPropertyValue('--w'), h: +o.style.getPropertyValue('--h') }));
  }

  return {
    html, bind,
    busy: () => !!drag,
    editing: () => editing,
    edit(on) { editing = on; App.render(true); },
  };
})();
