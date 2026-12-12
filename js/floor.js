/* FöyPlus — Kat planı: masaları kafedeki gerçek yerlerine göre dizme.
   Her alan (İç mekân, Teras…) 16×10 hücrelik bir zemin. Masa yerleri ayarlarda tutulur:
   settings.floor = { t: { "3": {x, y, s:'kare'|'yuvarlak'|'uzun'|'tabure', r:0|90} }, d: [{id, a, x, y, w, h, label}] }
   Düzenleme modunda masalar ve etiketler sürüklenir; dokununca ayar penceresi açılır. */
window.Floor = (() => {
  const COLS = 16, ROWS = 10;          // ROWS: en az yükseklik; zemin masa sayısına göre aşağı uzar
  /* masa tipleri: zemindeki boyut (hücre), kişi sayısı ve üstten çizim. Çizim döndürülmemiş hâliyle yapılır. */
  const C = (x, y, v) => v ? `<rect x="${x - 4}" y="${y - 9}" width="8" height="18" rx="4"/>` : `<rect x="${x - 9}" y="${y - 4}" width="18" height="8" rx="4"/>`;
  const line = (n, from, to, f) => Array.from({ length: n }, (_, i) => f(from + ((to - from) / (n + 1)) * (i + 1))).join('');
  const box = (W, H, { t = 0, b = 0, l = 0, r = 0, round = false } = {}) =>
    line(t, 0, W, x => C(x, 6)) + line(b, 0, W, x => C(x, H - 6)) + line(l, 0, H, y => C(6, y, 1)) + line(r, 0, H, y => C(W - 6, y, 1)) +
    (round ? `<ellipse class="top" cx="${W / 2}" cy="${H / 2}" rx="${W / 2 - 14}" ry="${H / 2 - 14}"/>` : `<rect class="top" x="14" y="14" width="${W - 28}" height="${H - 28}" rx="9"/>`);
  const sofa = (x, y, w, h) => `<rect class="sofa" x="${x}" y="${y}" width="${w}" height="${h}" rx="7"/>`;
  const TYPES = {
    bistro:   { label: 'Bistro', seats: 2, w: 2, h: 1, draw: () => C(10, 25, 1) + C(90, 25, 1) + '<circle class="top" cx="50" cy="25" r="17"/>' },
    kare2:    { label: 'Kare', seats: 2, w: 2, h: 2, draw: (W, H) => box(W, H, { t: 1, b: 1 }) },
    kare:     { label: 'Kare', seats: 4, w: 2, h: 2, draw: (W, H) => box(W, H, { t: 1, b: 1, l: 1, r: 1 }) },
    yuvarlak: { label: 'Yuvarlak', seats: 4, w: 2, h: 2, draw: (W, H) => box(W, H, { t: 1, b: 1, l: 1, r: 1, round: true }) },
    yuv6:     { label: 'Büyük yuvarlak', seats: 6, w: 3, h: 3, draw: () => Array.from({ length: 6 }, (_, i) => { const a = i * Math.PI / 3 - Math.PI / 2, x = 75 + 66 * Math.cos(a), y = 75 + 66 * Math.sin(a);
                return `<rect x="${x - 9}" y="${y - 4}" width="18" height="8" rx="4" transform="rotate(${(a * 180 / Math.PI) + 90} ${x} ${y})"/>`; }).join('') + '<circle class="top" cx="75" cy="75" r="52"/>' },
    uzun:     { label: 'Uzun', seats: 6, w: 3, h: 2, draw: (W, H) => box(W, H, { t: 2, b: 2, l: 1, r: 1 }) },
    uzun8:    { label: 'Uzun', seats: 8, w: 4, h: 2, draw: (W, H) => box(W, H, { t: 3, b: 3, l: 1, r: 1 }) },
    grup:     { label: 'Grup masası', seats: 12, w: 6, h: 2, draw: (W, H) => box(W, H, { t: 5, b: 5, l: 1, r: 1 }) },
    kanepe:   { label: 'Kanepeli', seats: 4, w: 3, h: 2, draw: (W, H) => sofa(6, 3, W - 12, 18) + line(2, 0, W, x => C(x, H - 6)) + `<rect class="top" x="22" y="30" width="${W - 44}" height="${H - 46}" rx="9"/>` },
    kose:     { label: 'Köşe koltuk', seats: 6, w: 3, h: 3, draw: (W, H) => sofa(3, 3, W - 6, 18) + sofa(3, 3, 18, H - 6) + C(W - 6, 90, 1) + C(90, H - 6) + `<rect class="top" x="34" y="34" width="${W - 62}" height="${H - 62}" rx="10"/>` },
    bar:      { label: 'Bar tezgâhı', seats: 4, w: 4, h: 1, draw: (W, H) => `<rect class="top" x="4" y="4" width="${W - 8}" height="20" rx="6"/>` + line(4, 0, W, x => `<circle cx="${x}" cy="37" r="8"/>`) },
    tabure:   { label: 'Tabure', seats: 1, w: 1, h: 1, draw: () => '<circle class="top" cx="25" cy="25" r="16"/>' },
  };
  const typeOf = p => TYPES[p.s] || TYPES.kare;
  const LABELS = ['Bar', 'Kasa', 'Giriş', 'Pencere', 'Mutfak', 'WC', 'Bitki'];
  let editing = false, drag = null;
  const AKEY = 'foyplus-farea';
  let area = (() => { try { return localStorage.getItem(AKEY) || ''; } catch (e) { return ''; } })();
  const setArea = id => { area = id; try { localStorage.setItem(AKEY, id); } catch (e) {} };

  const S = () => Store.S;
  const esc = s => Store.esc(s);
  const aid = a => typeof a === 'number' ? 'a' + a : a || 'a0';      // eski kayıtlarda alan sıra numarasıydı
  const floor = () => { const f = S().settings.floor || {};
    return { t: Object.fromEntries(Object.entries(f.t || {}).map(([k, v]) => [k, { ...v, a: aid(v.a) }])), d: (f.d || []).map(x => ({ ...x, a: aid(x.a) })) }; };
  const persist = f => Store.save('settings', { ...S().settings, id: 'main', floor: f });

  const size = p => { const t = typeOf(p); return (p.r || 0) % 180 ? [t.h, t.w] : [t.w, t.h]; };
  const overlaps = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  const boxOf = (no, p) => { const [w, h] = size(p); return { no, x: p.x, y: p.y, w, h }; };

  const bottomOf = placed => placed.reduce((m, o) => Math.max(m, o.y + o.h), 0);
  /* w×h büyüklüğünde boş yer bul: önce mevcut zeminde çevresi boş, sonra bitişik; yer yoksa zemini aşağı uzatır */
  function freeSpot(placed, w, h) {
    const limit = Math.max(ROWS, bottomOf(placed));
    const scan = (gap, maxY) => {
      for (let y = gap; y <= maxY - h; y += gap ? h + gap : 1)
        for (let x = gap; x <= COLS - w; x += gap ? w + gap : 1) {
          const b = { x: x - gap, y: y - gap, w: w + 2 * gap, h: h + 2 * gap };
          if (!placed.some(o => overlaps(b, o))) return { x, y };
        }
      return null;
    };
    return scan(1, limit) || scan(0, limit) || scan(1, limit + 400) || { x: 0, y: limit };
  }
  /* alanında yeri olmayan ya da başka masanın üstüne binmiş masalara boş yer ver */
  function layout(groups) {
    const f = floor(); let changed = false;
    groups.forEach(g => {
      const placed = [], todo = [];
      for (const no of g.nos) {
        const p = f.t[no];
        if (p && p.a === g.id) {
          const b = boxOf(no, p);
          if (b.x >= 0 && b.y >= 0 && b.x + b.w <= COLS && !placed.some(o => overlaps(b, o))) { placed.push(b); continue; }
        }
        todo.push(no);
      }
      for (const no of todo) {
        const p = { s: f.t[no]?.s || 'kare', r: f.t[no]?.r || 0, a: g.id };
        const [w, h] = size(p);
        f.t[no] = { ...p, ...freeSpot(placed, w, h) }; placed.push(boxOf(no, f.t[no])); changed = true;
      }
    });
    return { f, changed };
  }

  /* üstten görünüm: tipin çizimi, gerekirse döndürülmüş */
  function art(p) {
    const t = typeOf(p), W = t.w * 50, H = t.h * 50, r = (p.r || 0) % 360;
    const tr = r === 90 ? `translate(${H} 0) rotate(90)` : r === 180 ? `translate(${W} ${H}) rotate(180)` : r === 270 ? `translate(0 ${W}) rotate(270)` : '';
    const [vw, vh] = r % 180 ? [H, W] : [W, H];
    return `<svg viewBox="0 0 ${vw} ${vh}" aria-hidden="true"><g${tr ? ` transform="${tr}"` : ''}>${t.draw(W, H)}</g></svg>`;
  }
  const seatsOf = p => typeOf(p).seats;

  /* düzenlerken tam zemin; normalde boş alt kısım kesilir */
  function rowsOf(f, g) {
    let bottom = 0;
    g.nos.forEach(no => { const p = f.t[no]; if (p) bottom = Math.max(bottom, p.y + size(p)[1]); });
    f.d.filter(d => d.a === g.id).forEach(d => bottom = Math.max(bottom, d.y + d.h));
    return editing ? Math.max(ROWS, bottom + 3) : Math.max(4, bottom + 1);   // düzenlerken altta boşluk: masayı aşağı sürükleyince zemin uzar
  }

  /* masalar ekranı için plan: üstte alan sekmeleri, altta seçili alanın zemini.
     groups = [{id, name, nos}], info(t) => {cls, label, total, meta, unpaid, qr} */
  let lastGroups = [];
  function html(groups, getTable, info) {
    lastGroups = groups;
    const { f, changed } = layout(groups);
    if (changed && Auth.role !== 'staff') setTimeout(() => persist(f), 0);
    if (!groups.some(g => g.id === area)) area = groups[0].id;
    const g = groups.find(x => x.id === area), AC = Tables.AC;
    const seats = g.nos.reduce((a, no) => a + seatsOf(f.t[no]), 0);
    return `<div class="fp-tabs" role="tablist" aria-label="Alanlar">${groups.map((x, i) => {
        const open = x.nos.filter(no => info(getTable(no)).unpaid).length;
        return `<button role="tab" aria-selected="${x.id === area}" data-fp-area="${x.id}"><i class="ar-dot" style="--ac:${AC[i % AC.length]}"></i>${esc(x.name)}<span class="fp-tab-n">${open ? `${open} açık` : `${x.nos.length} masa`}</span></button>`;
      }).join('')}${Auth.role !== 'staff' ? '<button class="fp-tab-add" data-fp="new-area">+ Alan</button>' : ''}${editing ? '<button class="fp-tab-add" data-fp="areas">Alanları düzenle</button>' : ''}</div>
      ${editing ? `<div class="fp-tools note"><span class="grow"><b>${esc(g.name)}</b> düzenleniyor. Masaları sürükleyin; tipini, alanını değiştirmek için masaya dokunun.</span>
        <button class="btn sm" data-fp="table">+ Masa</button><button class="btn sm" data-fp="add">+ Etiket</button><button class="btn sm primary" data-fp="done">Bitti</button></div>` : ''}
      <p class="fp-sub muted small">${g.nos.length} masa · ${seats} kişilik</p>
      <div class="fp-wrap"><div class="fp-board ${editing ? 'is-edit' : ''}" data-area="${g.id}" style="--cols:${COLS};--rows:${rowsOf(f, g)}">
        ${f.d.filter(d => d.a === g.id).map(d => `<div class="fp-item fp-dec" data-dec="${esc(d.id)}" style="--x:${d.x};--y:${d.y};--w:${d.w};--h:${d.h}"><span>${esc(d.label)}</span></div>`).join('')}
        ${g.nos.map(no => {
          const p = f.t[no], [w, h] = size(p), x = info(getTable(no)), tag = editing ? 'div' : 'a', tiny = Math.min(w, h) === 1;
          return `<${tag} class="fp-item fp-t ${x.cls} ${tiny ? 'is-tiny' : ''}" ${editing ? `data-no="${no}" role="button" tabindex="0"` : `href="#masalar-${no}"`} aria-label="Masa ${no}, ${esc(x.label)}"
              style="--x:${p.x};--y:${p.y};--w:${w};--h:${h}">${art(p)}
            <span class="fp-in"><b>${no}</b>${x.total ? `<span class="fp-sum money">${x.total}</span>` : ''}${x.meta && !tiny ? `<small>${esc(x.meta)}</small>` : ''}</span>
            ${x.qr ? '<i class="fp-qr">QR</i>' : ''}${x.unpaid ? '<i class="fp-dot" title="Hesap alınmadı"></i>' : ''}</${tag}>`;
        }).join('')}
        ${!g.nos.length ? `<div class="fp-empty">${editing ? 'Bu alanda masa yok. <b>+ Masa</b> ile ekleyin ya da başka alandaki bir masayı buraya alın.' : `<span>Bu alanda henüz masa yok.${Auth.role !== 'staff' ? '<br><button class="btn sm" data-act="floor-edit" style="margin-top:10px">Masa ekle</button>' : ''}</span>`}</div>` : ''}
      </div></div>`;
  }

  /* ---------- düzenleme ---------- */
  function tableSheet(no) {
    const f = floor(), p = f.t[no]; if (!p) return;
    const b = App.sheet(`Masa ${no}`, `
      <div class="fp-types">${Object.entries(TYPES).map(([k, t]) => `<button class="fp-type" aria-pressed="${typeOf(p) === t}" data-s="${k}">
        <span class="fp-type-art">${art({ s: k })}</span><b>${t.label}</b><small>${t.seats} kişilik</small></button>`).join('')}</div>
      ${lastGroups.length > 1 ? `<h3 class="sh-h">Alan</h3><div class="seg ar-seg">${lastGroups.map((g, i) => `<button aria-pressed="${g.id === p.a}" data-area="${g.id}"><i class="ar-dot" style="--ac:${Tables.AC[i % Tables.AC.length]}"></i>${esc(g.name)}</button>`).join('')}</div>` : ''}
      <div class="sheet-foot">${no === (S().settings.tableCount || 10) ? '<button class="btn danger" data-rm>Masayı kaldır</button>' : ''}<button class="btn" data-rot>Döndür</button><button class="btn primary" data-close>Tamam</button></div>`, { wide: true });
    b.querySelectorAll('[data-area]').forEach(x => x.onclick = () => { if (x.dataset.area === p.a) return; Tables.setArea(no, x.dataset.area); App.closeSheet(); Store.toast(`Masa ${no} → ${lastGroups.find(g => g.id === x.dataset.area).name}`); });
    b.querySelector('[data-rm]')?.addEventListener('click', async () => { App.closeSheet(); if (await App.ask(`Masa ${no} kaldırılsın mı?`, 'Bu masanın QR kodu artık çalışmaz.', 'Kaldır', true)) Tables.removeLast(); });
    const apply = np => {
      const g = floor(); const [w, h] = size(np);
      const box = { x: Math.min(np.x, COLS - w), y: Math.max(0, np.y), w, h };
      const hit = Object.entries(g.t).some(([n, o]) => +n !== no && o.a === np.a && overlaps(box, boxOf(n, o)));
      if (hit) return Store.toast('Yan tarafta başka masa var; önce masayı boş bir yere taşıyın');
      g.t[no] = { ...np, x: box.x, y: box.y }; persist(g); App.closeSheet();
    };
    b.querySelectorAll('[data-s]').forEach(x => x.onclick = () => apply({ ...p, s: x.dataset.s, r: 0 }));
    b.querySelector('[data-rot]').onclick = () => apply({ ...p, r: ((p.r || 0) + 90) % 360 });
  }

  function decSheet(id) {
    const f = floor(), d = id ? f.d.find(x => x.id === id) : { id: 'd' + Date.now().toString(36), a: area, x: 0, y: 0, w: 3, h: 1, label: '', isNew: true };
    if (!d) return;
    const b = App.sheet(id ? 'Etiket' : 'Etiket ekle', `
      <div class="pchips">${LABELS.map(l => `<button class="btn sm" data-l="${l}">${l}</button>`).join('')}</div>
      <label class="f"><span>Yazı</span><input id="fd-l" maxlength="20" value="${esc(d.label)}" placeholder="Örn. Bar"></label>
      <div class="row"><label class="f"><span>Genişlik</span><input id="fd-w" type="number" min="1" max="${COLS}" inputmode="numeric" value="${d.w}"></label>
        <label class="f"><span>Yükseklik</span><input id="fd-h" type="number" min="1" max="20" inputmode="numeric" value="${d.h}"></label></div>
      <p class="small muted" style="margin:0">Zemin ${COLS} kare genişliğinde; masa ekledikçe aşağı doğru uzar. Bir masa 2 × 2 kare yer kaplar.</p>
      <div class="sheet-foot">${id ? '<button class="btn danger" data-del>Sil</button>' : ''}<button class="btn" data-close>Vazgeç</button><button class="btn primary" data-ok>${id ? 'Kaydet' : 'Ekle'}</button></div>`);
    const L = b.querySelector('#fd-l');
    b.querySelectorAll('[data-l]').forEach(x => x.onclick = () => { L.value = x.dataset.l; });
    b.querySelector('[data-ok]').onclick = () => {
      const label = L.value.trim(); if (!label) return Store.toast('Bir yazı girin');
      const w = Math.max(1, Math.min(COLS, Math.round(+b.querySelector('#fd-w').value || 1)));
      const h = Math.max(1, Math.min(20, Math.round(+b.querySelector('#fd-h').value || 1)));
      let { x, y } = d;
      if (d.isNew) {   // yeni etiket: alandaki masaların ve etiketlerin üstüne binmeyen ilk yer
        const g = lastGroups.find(k => k.id === d.a), placed = [...(g ? g.nos.filter(no => f.t[no]).map(no => boxOf(no, f.t[no])) : []), ...f.d.filter(k => k.a === d.a)];
        ({ x, y } = freeSpot(placed, w, h));
      }
      const { isNew, ...base } = d;
      const nd = { ...base, label, w, h, x: Math.min(x, COLS - w), y };
      const g = floor(); const i = g.d.findIndex(x => x.id === d.id);
      if (i >= 0) g.d[i] = nd; else g.d.push(nd);
      persist(g); App.closeSheet();
    };
    b.querySelector('[data-del]')?.addEventListener('click', () => { const g = floor(); g.d = g.d.filter(x => x.id !== d.id); persist(g); App.closeSheet(); });
  }

  function bind(el) {
    el.querySelectorAll('[data-fp]').forEach(x => x.onclick = e => {
      e.stopPropagation();
      const k = x.dataset.fp;
      if (k === 'done') { editing = false; App.render(true); }
      else if (k === 'add') decSheet(null);
      else if (k === 'table') Tables.addTable(area);
      else if (k === 'areas') Tables.editAreas();
      else if (k === 'new-area') Tables.newArea();
    });
    el.querySelectorAll('[data-fp-area]').forEach(x => x.onclick = e => { e.stopPropagation(); setArea(x.dataset.fpArea); App.render(true); });
    if (!editing) return;
    el.querySelectorAll('.fp-board .fp-item').forEach(it => {
      it.onpointerdown = e => {
        if (e.button > 0) return;
        const board = it.closest('.fp-board'), r = board.getBoundingClientRect();
        drag = { it, board, cell: r.width / COLS, rows: +board.style.getPropertyValue('--rows') || ROWS, sx: e.clientX, sy: e.clientY, moved: false,
          x: +it.style.getPropertyValue('--x'), y: +it.style.getPropertyValue('--y'),
          w: +it.style.getPropertyValue('--w'), h: +it.style.getPropertyValue('--h') };
        it.setPointerCapture(e.pointerId); it.classList.add('is-drag');
      };
      it.onpointermove = e => {
        if (!drag || drag.it !== it) return;
        const dx = e.clientX - drag.sx, dy = e.clientY - drag.sy;
        if (Math.abs(dx) + Math.abs(dy) > 6) drag.moved = true;
        const nx = Math.max(0, Math.min(COLS - drag.w, Math.round(drag.x + dx / drag.cell)));
        const ny = Math.max(0, Math.min(drag.rows - drag.h, Math.round(drag.y + dy / drag.cell)));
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
      it.onkeydown = e => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); it.dataset.no ? tableSheet(+it.dataset.no) : decSheet(it.dataset.dec); return; }
        const dir = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (!dir) return;
        e.preventDefault();   // ok tuşları: bir kare taşı
        const v = k => +it.style.getPropertyValue(k), rows = +it.closest('.fp-board').style.getPropertyValue('--rows') || ROWS;
        const nx = Math.max(0, Math.min(COLS - v('--w'), v('--x') + dir[0])), ny = Math.max(0, Math.min(rows - v('--h'), v('--y') + dir[1]));
        if (nx === v('--x') && ny === v('--y')) return;
        if (it.dataset.no && clash(it, nx, ny)) return Store.toast('Orada başka bir masa var');
        const f = floor();
        if (it.dataset.no) f.t[it.dataset.no] = { ...f.t[it.dataset.no], x: nx, y: ny };
        else { const k = f.d.find(x => x.id === it.dataset.dec); if (k) Object.assign(k, { x: nx, y: ny }); }
        it.style.setProperty('--x', nx); it.style.setProperty('--y', ny);
        persist(f);
      };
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
    show(id) { setArea(id); App.render(true); },
  };
})();
