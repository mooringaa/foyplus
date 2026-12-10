/* FöyPlus — Online siparişler (#paket): Yemeksepeti, Getir, Trendyol Yemek
 * Platform siparişleri Supabase Edge Function'ları (supabase/functions/delivery-*) tarafından
 * online_orders tablosuna yazılır; bu ekran canlı olarak dinler.
 *   online_orders/{id}  {id, ts, platform, extId, code, status:'new'|'accepted'|'ready'|'done'|'rejected'|'cancelled',
 *                        customer:{name,phone,address,note}, items:[{name,qty,price,note}], total, payment:'online'|'nakit'|'kart',
 *                        delivery:'platform'|'restoran'|'gelal', acceptedAt, readyAt, doneAt, orderId, lines:[{name,pid}]}
 *   settings/main.onlineMap  {"<platform>|<ürün adı küçük harf>": pid}  — platform ürünü ↔ menü ürünü eşleştirmesi
 */
window.Online = (() => {
  const { S, esc, tl, toast, save, uid } = Store;
  const PLAT = {
    yemeksepeti: { label: 'Yemeksepeti', cls: 'p-ys' },
    getir: { label: 'Getir', cls: 'p-getir' },
    trendyol: { label: 'Trendyol Yemek', cls: 'p-ty' },
    qr: { label: 'QR menü', cls: 'p-qr' },
    test: { label: 'Deneme', cls: 'p-test' },
  };
  const ST = { new: 'Yeni', accepted: 'Hazırlanıyor', ready: 'Hazır', done: 'Teslim edildi', rejected: 'Reddedildi', cancelled: 'İptal' };
  const ACTIVE = ['new', 'accepted', 'ready'];
  const map = new Map(); const seen = new Set();
  let tab = 'active', started = false, first = true;
  const plat = k => PLAT[k] || { label: k || 'Online', cls: 'p-test' };
  const hm = ts => new Date(ts).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
  const ago = ts => { const m = Math.max(0, Math.round((Date.now() - ts) / 60000)); return m < 60 ? m + ' dk' : Math.floor(m / 60) + ' sa ' + (m % 60) + ' dk'; };
  const key = (p, name) => p + '|' + String(name || '').trim().toLocaleLowerCase('tr-TR');
  const payText = o => o.payment === 'masada' ? 'Masada ödenecek' : o.payment === 'online' ? 'Online ödendi' : o.payment === 'kart' ? 'Kapıda kart' : o.payment === 'nakit' ? 'Kapıda nakit' : '—';

  /* ---------- canlı dinleme ---------- */
  function start() {
    if (started || !S.db) return; started = true;
    S.db.collection('online_orders').where('ts', '>=', Date.now() - 3 * 864e5).onSnapshot(snap => {
      const ids = new Set(); let fresh = 0;
      for (const d of snap.docs) {
        const v = { ...d.data(), id: d.id }; ids.add(v.id);
        const loc = map.get(v.id);
        if (loc?._local && (loc._t || 0) > Date.now() - 4000) continue;            // az önce yerelde değiştirildi
        map.set(v.id, v);
        if (v.status === 'new' && !seen.has(v.id)) { seen.add(v.id); if (!first) fresh++; }
        else seen.add(v.id);
      }
      for (const id of [...map.keys()]) if (!ids.has(id) && !map.get(id)._local) map.delete(id);
      if (fresh) alertNew(fresh);
      first = false; badge(); Store.emit();
    }, e => console.warn('online_orders', e));
  }
  Store.on(() => { if (S.status === 'ready') start(); });

  const list = () => [...map.values()].sort((a, b) => b.ts - a.ts);
  const count = () => list().filter(o => o.status === 'new').length;
  function badge() {
    const a = document.querySelector('#nav a[data-v=paket]'); if (!a) return;
    let b = a.querySelector('.nbadge'); const n = count();
    if (!n) { b?.remove(); return; }
    if (!b) { b = document.createElement('i'); b.className = 'nbadge'; a.appendChild(b); }
    b.textContent = n;
  }

  /* yeni sipariş uyarısı: ses + bildirim */
  let actx;
  function beep() {
    if (S.settings.onlineSound === false) return;
    try {
      actx ||= new (window.AudioContext || window.webkitAudioContext)();
      [0, 0.25, 0.5].forEach((t, i) => {
        const o = actx.createOscillator(), g = actx.createGain();
        o.frequency.value = i === 2 ? 1175 : 880; o.type = 'sine';
        g.gain.setValueAtTime(0.0001, actx.currentTime + t); g.gain.exponentialRampToValueAtTime(0.3, actx.currentTime + t + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, actx.currentTime + t + 0.2);
        o.connect(g).connect(actx.destination); o.start(actx.currentTime + t); o.stop(actx.currentTime + t + 0.22);
      });
    } catch { }
  }
  function alertNew(n) {
    beep(); toast(`${n} yeni online sipariş`);
    try { if (document.hidden && Notification?.permission === 'granted') new Notification('FöyPlus', { body: `${n} yeni online sipariş`, tag: 'foy-online' }); } catch { }
  }

  function put(o) { const v = { ...o, _local: true, _t: Date.now() }; map.set(o.id, v); const { _local, _t, ...clean } = v; save('online_orders', clean); badge(); Store.emit(); }

  /* ---------- ürün eşleştirme ---------- */
  function guess(platform, name) {
    const m = S.settings.onlineMap || {}, k = key(platform, name);
    if (m[k] && S.prod.has(m[k])) return m[k];
    const n = String(name || '').trim().toLocaleLowerCase('tr-TR');
    return Store.products().find(p => p.name.toLocaleLowerCase('tr-TR') === n)?.id || '';
  }

  function acceptSheet(o) {
    const opts = Store.products();
    const b = App.sheet(`${plat(o.platform).label} #${o.code || o.extId || ''}`, `
      <p class="small muted" style="margin:0">Platformdaki ürünleri menünüzdekilerle eşleştirin; eşleşen ürünlerin malzemeleri stoktan düşer ve satış kâr analizine girer. Eşleştirme bir kez yapılır, sonraki siparişlerde hatırlanır.</p>
      <div class="ol-map">${o.items.map((l, i) => `<div class="ol-mrow"><span><b>${l.qty} ×</b> ${esc(l.name)}${l.note ? ` <small class="muted">${esc(l.note)}</small>` : ''}</span>
        <select data-i="${i}" aria-label="Menü ürünü"><option value="">— Eşleştirme yok (stoktan düşmez)</option>${opts.map(p => `<option value="${esc(p.id)}" ${guess(o.platform, l.name) === p.id ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select>
        <span class="money">${tl(l.price * l.qty)}</span></div>`).join('')}</div>
      <div class="bill-total"><span>Toplam</span><b class="money">${tl(o.total)}</b></div>
      <div class="sheet-foot"><button class="btn" data-close>Vazgeç</button><button class="btn ok" id="ol-go">Kabul et</button></div>`, { wide: true });
    b.querySelector('#ol-go').onclick = () => {
      const pick = [...b.querySelectorAll('select[data-i]')].map(s => s.value);
      const m = { ...(S.settings.onlineMap || {}) }; let changed = false;
      o.items.forEach((l, i) => { const k = key(o.platform, l.name); if (pick[i] && m[k] !== pick[i]) { m[k] = pick[i]; changed = true; } });
      if (changed) save('settings', { ...S.settings, id: 'main', onlineMap: m });
      accept(o, pick); App.closeSheet();
    };
  }

  function accept(o, pick) {
    let cost = 0; const items = [];
    o.items.forEach((l, i) => {
      const p = pick[i] ? S.prod.get(pick[i]) : null;
      const c = p ? Math.round(Store.costOf(p) * 100) / 100 : 0;
      if (p) Store.moveStock(Store.recipeOf(p), l.qty, -1);
      cost += c * l.qty;
      items.push({ pid: p?.id || null, name: p?.name || l.name, variant: p && p.name !== l.name ? l.name : '', price: l.price, cost: c, qty: l.qty });
    });
    const sub = items.reduce((a, l) => a + l.price * l.qty, 0);
    const order = Store.queue('orders', {
      ts: Date.now(), openedAt: o.ts, table: null, source: o.platform, historical: false, online: o.id,
      items, subtotal: Math.round(sub * 100) / 100, discount: Math.max(0, Math.round((sub - o.total) * 100) / 100), total: o.total,
      cost: Math.round(cost * 100) / 100, payment: o.payment || 'online',
    });
    put({ ...o, status: 'accepted', acceptedAt: Date.now(), orderId: order?.id || null, lines: items.map(l => ({ name: l.name, pid: l.pid, qty: l.qty })) });
    toast(`${plat(o.platform).label} siparişi kabul edildi`);
  }

  async function cancel(o) {
    const after = o.status !== 'new';
    if (!await App.ask(after ? 'Sipariş iptal edilsin mi?' : 'Sipariş reddedilsin mi?',
      after ? 'Malzemeler stoğa geri eklenir ve satış kaydı silinir. Platformdan da iptal etmeyi unutmayın.' : 'Platform tabletinden/panelinden de reddetmeyi unutmayın.', after ? 'İptal et' : 'Reddet', true)) return;
    if (after) {
      for (const l of o.lines || []) { const p = l.pid && S.prod.get(l.pid); if (p) Store.moveStock(Store.recipeOf(p), l.qty, +1); }
      if (o.orderId) {
        if (Auth.role === 'staff') toast('Satış kaydını işletme sahibi Analiz → Fişler bölümünden silmeli');
        else Store.delDoc('orders', o.orderId).catch(() => toast('Satış kaydı silinemedi; Analiz → Fişler bölümünden silin'));
      }
    }
    put({ ...o, status: after ? 'cancelled' : 'rejected', doneAt: Date.now() });
  }

  /* QR siparişi: ürünler masanın adisyonuna eklenir (stok ve ciro masa hesabıyla işler) */
  async function toTable(o) {
    const ok = await Tables.addLines(o.table, o.items);
    if (!ok) return;
    put({ ...o, status: 'done', acceptedAt: Date.now(), doneAt: Date.now() });
    toast(`Masa ${o.table} adisyonuna eklendi`);
  }
  const pendingTable = no => list().filter(o => o.platform === 'qr' && o.status === 'new' && +o.table === +no).length;
  const pendingQr = () => list().filter(o => o.platform === 'qr' && o.status === 'new');

  /* platform, kabul edilmiş siparişi iptal ettiyse: stoğu geri ekle, satış kaydını sil */
  function refund(o) {
    for (const l of o.lines || []) { const p = l.pid && S.prod.get(l.pid); if (p) Store.moveStock(Store.recipeOf(p), l.qty, +1); }
    if (o.orderId && Auth.role !== 'staff') Store.delDoc('orders', o.orderId).catch(() => toast('Satış kaydı silinemedi; Analiz → Fişler bölümünden silin'));
    else if (o.orderId) toast('Satış kaydını işletme sahibi Analiz → Fişler bölümünden silmeli');
    put({ ...o, refunded: true }); toast('Stok iade edildi');
  }

  /* deneme siparişi: platform bağlı değilken akışı denemek için */
  function testOrder() {
    const ps = Store.products(); if (!ps.length) return toast('Önce menüye ürün ekleyin');
    const n = 1 + Math.floor(Math.random() * 3), items = [];
    for (let i = 0; i < n; i++) { const p = ps[Math.floor(Math.random() * ps.length)]; const ex = items.find(x => x.name === p.name); ex ? ex.qty++ : items.push({ name: p.name, qty: 1, price: +p.price || 0, note: '' }); }
    const total = items.reduce((a, l) => a + l.price * l.qty, 0);
    const id = uid('o'), now = Date.now();
    seen.add(id);
    put({ id, ts: now, platform: 'test', extId: id, code: String(now).slice(-4), status: 'new', items, total, payment: 'online', delivery: 'platform',
      customer: { name: 'Deneme Müşteri', address: 'Örnek Mah. Deneme Sok. No:1', note: 'Bu bir deneme siparişidir' } });
    alertNew(1);
  }

  /* ---------- ekran ---------- */
  function card(o) {
    const p = plat(o.platform), c = o.customer || {};
    const acts = o.status === 'new' && o.platform === 'qr' ? `<button class="btn ok" data-a="accept" data-id="${esc(o.id)}">Masa ${esc(o.table)} adisyonuna ekle</button><button class="btn ghost danger" data-a="cancel" data-id="${esc(o.id)}">Reddet</button>`
      : o.platform === 'qr' && o.status === 'done' ? `<a class="btn sm" href="#masalar-${esc(o.table)}">Masa ${esc(o.table)} →</a>`
      : o.status === 'new' ? `<button class="btn ok" data-a="accept" data-id="${esc(o.id)}">Kabul et</button><button class="btn ghost danger" data-a="cancel" data-id="${esc(o.id)}">Reddet</button>`
      : o.status === 'accepted' ? `<button class="btn primary" data-a="ready" data-id="${esc(o.id)}">Hazır</button><button class="btn ghost danger sm" data-a="cancel" data-id="${esc(o.id)}">İptal</button>`
      : o.status === 'ready' ? `<button class="btn ok" data-a="done" data-id="${esc(o.id)}">${o.delivery === 'gelal' ? 'Teslim edildi' : 'Kuryeye verildi'}</button>`
      : o.status === 'cancelled' && o.platformCancelled && o.lines && !o.refunded ? `<span class="small" style="color:var(--coral)">Platform iptal etti</span><button class="btn sm" data-a="refund" data-id="${esc(o.id)}">Stoğu iade et, satışı sil</button>` : '';
    return `<article class="ol-card st-${esc(o.status)}">
      <header><span class="pchip ${p.cls}">${esc(p.label)}</span>${o.table ? `<b class="ol-table">Masa ${esc(o.table)}</b>` : ''}<b>#${esc(o.code || o.extId || '')}</b><span class="badge ${o.status === 'new' ? 'unpaid' : o.status === 'ready' ? 'ok' : o.status === 'accepted' ? 'wait' : ''}">${ST[o.status] || o.status}</span>
        <span class="grow"></span><span class="muted small">${hm(o.ts)} · ${ago(o.ts)}</span></header>
      <ul class="ol-items">${(o.items || []).map(l => `<li><b>${l.qty}×</b> ${esc(l.name)}${l.note ? ` <small class="muted">— ${esc(l.note)}</small>` : ''}<span class="money">${tl(l.price * l.qty)}</span></li>`).join('')}</ul>
      <div class="ol-meta small">${c.name ? `<span>${esc(c.name)}</span>` : ''}${c.phone ? `<span class="num">${esc(c.phone)}</span>` : ''}${c.address ? `<span>${esc(c.address)}</span>` : ''}${c.note ? `<span class="ol-note">Not: ${esc(c.note)}</span>` : ''}</div>
      <footer><b class="money">${tl(o.total)}</b><span class="muted small">${payText(o)}${o.delivery === 'gelal' ? ' · Gel-al' : o.delivery === 'restoran' ? ' · Kendi kuryeniz' : ''}</span><span class="grow"></span>${acts}</footer>
    </article>`;
  }

  function render(el) {
    const all = list(), today = new Date(); today.setHours(0, 0, 0, 0);
    const act = all.filter(o => ACTIVE.includes(o.status)), past = all.filter(o => !ACTIVE.includes(o.status) && o.ts >= today.getTime());
    const shown = tab === 'active' ? act : past;
    const rev = past.filter(o => o.status === 'done').reduce((a, o) => a + (+o.total || 0), 0);
    el.innerHTML = `
      <div class="view-head"><div class="grow"><h1>Online siparişler</h1>
        <p>${act.length ? `${act.length} aktif sipariş` : 'Aktif sipariş yok'}${past.length ? ` · bugün ${past.filter(o => o.status === 'done').length} teslim${Auth.role !== 'staff' ? `, <b class="money">${tl(rev)}</b>` : ''}` : ''}</p></div>
        <button class="btn" data-a="test">Deneme siparişi</button></div>
      <div class="seg" role="group" aria-label="Liste"><button data-tab="active" aria-pressed="${tab === 'active'}">Aktif (${act.length})</button><button data-tab="past" aria-pressed="${tab === 'past'}">Bugün biten (${past.length})</button></div>
      ${shown.length ? `<div class="ol-list">${shown.map(card).join('')}</div>`
        : `<div class="empty">${tab === 'active' ? 'Yeni sipariş gelince burada görünür ve sesli uyarı çalar.' : 'Bugün tamamlanan sipariş yok.'}
           ${!S.settings.onlineConnected ? '<br><span class="small">Platform bağlantısı için <a href="#ayarlar">Ayarlar → Online sipariş</a>. Akışı görmek için <b>Deneme siparişi</b>ne basın.</span>' : ''}</div>`}`;
    el.onclick = e => {
      const t = e.target.closest('[data-tab]'); if (t) { tab = t.dataset.tab; return render(el); }
      const a = e.target.closest('[data-a]'); if (!a) return;
      try { if (Notification?.permission === 'default') Notification.requestPermission(); } catch { }
      const o = map.get(a.dataset.id);
      if (a.dataset.a === 'test') return testOrder();
      if (!o) return;
      if (a.dataset.a === 'accept' && o.platform === 'qr') return toTable(o);
      if (a.dataset.a === 'accept') acceptSheet(o);
      if (a.dataset.a === 'cancel') cancel(o);
      if (a.dataset.a === 'ready') { put({ ...o, status: 'ready', readyAt: Date.now() }); toast(`#${o.code} hazır`); }
      if (a.dataset.a === 'done') put({ ...o, status: 'done', doneAt: Date.now() });
      if (a.dataset.a === 'refund') refund(o);
    };
    clearTimeout(render.t); render.t = setTimeout(() => App.current === 'paket' && render(el), 60e3);
  }

  /* ---------- Ayarlar bölümü ---------- */
  function settingsHtml() {
    const owner = Auth.role !== 'staff', base = (window.FOY_CONFIG?.url || 'https://<proje>.supabase.co') + '/functions/v1/';
    return `<section class="set" id="s-online">
      <div class="set-h"><h2>Online sipariş</h2><p>Yemeksepeti, Getir ve Trendyol Yemek siparişleri <a href="#paket">Paket</a> ekranına düşer; kabul edince stoktan düşer ve ciroya girer.</p></div>
      <label class="chk"><input type="checkbox" id="o-sound" ${S.settings.onlineSound === false ? '' : 'checked'}> <span>Yeni siparişte sesli uyarı</span></label>
      ${owner ? `<ul class="facts small">
        <li><b>Trendyol Yemek:</b> satıcı panelinden (Hesap Bilgilerim → Entegrasyon Bilgileri) Satıcı ID, API Key ve API Secret alınır; <code>delivery-trendyol</code> fonksiyonu siparişleri her dakika çeker.</li>
        <li><b>Getir</b> ve <b>Yemeksepeti:</b> API erişimini hesap yöneticiniz verir. Sipariş bildirim adresi olarak şunu verin:<br><code class="sel">${esc(base)}delivery-webhook?p=getir&amp;k=&lt;anahtar&gt;</code><br><code class="sel">${esc(base)}delivery-webhook?p=yemeksepeti&amp;k=&lt;anahtar&gt;</code></li>
        <li>Bir entegratör (ör. tek API'den tüm platformlar) kullanırsanız <code>?p=generic</code> adresi FöyPlus'ın kendi biçimini kabul eder.</li>
        <li>Kurulum adımları: <code>supabase/README.md</code> → "Online sipariş".</li>
      </ul>
      <label class="chk"><input type="checkbox" id="o-conn" ${S.settings.onlineConnected ? 'checked' : ''}> <span>Platform bağlantısını kurdum (boş ekran ipucunu gizler)</span></label>` : ''}
    </section>`;
  }
  function bindSettings(el) {
    const s = el.querySelector('#o-sound'); if (s) s.onchange = () => save('settings', { ...S.settings, id: 'main', onlineSound: s.checked });
    const c = el.querySelector('#o-conn'); if (c) c.onchange = () => save('settings', { ...S.settings, id: 'main', onlineConnected: c.checked });
  }

  /* ---------- QR menü ayarları ve QR kodlarını yazdırma ---------- */
  const qrBase = () => location.origin + location.pathname.replace(/[^/]*$/, '') + 'qr.html?b=' + encodeURIComponent(Auth.business?.id || '');
  function qrSettingsHtml() {
    const qr = S.settings.qr || {}, owner = Auth.role !== 'staff';
    return `<section class="set" id="s-qr">
      <div class="set-h"><h2>QR menü</h2><p>Müşteri masadaki QR kodu okutunca menüyü ve fiyatları telefonunda görür. Masadan sipariş açıksa siparişi gönderir; sipariş <a href="#paket">Paket</a> ekranına düşer, siz onaylayınca masanın adisyonuna eklenir.</p></div>
      ${owner ? `<form class="set-form" id="f-qr" novalidate>
        <label class="chk"><input type="checkbox" id="q-menu" ${qr.menu ? 'checked' : ''}> <span>QR menü açık (menü ve fiyatlar herkese görünür)</span></label>
        <label class="chk"><input type="checkbox" id="q-order" ${qr.order ? 'checked' : ''}> <span>Masadan sipariş alınsın</span></label>
        <label class="f"><span>Karşılama notu (isteğe bağlı)</span><input id="q-welcome" maxlength="140" value="${esc(qr.welcome || '')}" placeholder="ör. Wi-Fi şifresi: kahve2026"></label>
        <p class="small muted" style="margin:0">Menüde görünmesini istemediğiniz ürünleri Menü → ürün → "QR menüde gizle" ile saklayabilirsiniz. Reçete ve maliyetler QR menüde asla görünmez.</p>
        <div class="set-actions"><button class="btn primary" type="submit">Kaydet</button><button class="btn" type="button" data-act="qr-print" ${qr.menu ? '' : 'disabled'}>QR kodlarını yazdır</button><a class="btn ghost" href="${esc(qrBase())}" target="_blank" rel="noopener" ${qr.menu ? '' : 'hidden'}>Menüyü önizle</a></div>
      </form>` : `<p class="muted small" style="margin:0">${qr.menu ? `QR menü açık${qr.order ? ', masadan sipariş alınıyor' : ''}.` : 'QR menü kapalı.'}</p>`}
    </section>`;
  }
  function bindQrSettings(el) {
    const f = el.querySelector('#f-qr'); if (!f) return;
    f.onsubmit = e => {
      e.preventDefault();
      const qr = { menu: f.querySelector('#q-menu').checked, order: f.querySelector('#q-menu').checked && f.querySelector('#q-order').checked, welcome: f.querySelector('#q-welcome').value.trim() };
      save('settings', { ...S.settings, id: 'main', qr });
      toast(qr.menu ? `QR menü açık${qr.order ? ' · masadan sipariş açık' : ''}` : 'QR menü kapalı'); App.render(true);
    };
  }
  async function printQr() {
    if (!window.qrcode) await new Promise((res, rej) => { const s = document.createElement('script'); s.src = 'js/vendor/qrcode.js'; s.onload = res; s.onerror = rej; document.head.append(s); }).catch(() => null);
    if (!window.qrcode) return toast('QR kütüphanesi yüklenemedi');
    const n = S.settings.tableCount || 0, biz = Auth.business?.name || '', order = S.settings.qr?.order;
    const svg = url => { const q = qrcode(0, 'M'); q.addData(url); q.make(); return q.createSvgTag({ cellSize: 6, margin: 2, scalable: true }); };
    const wrap = document.createElement('div'); wrap.id = 'print-qr';
    wrap.innerHTML = Array.from({ length: n }, (_, i) => i + 1).map(t => `<div class="pq-card"><b class="pq-biz">${esc(biz)}</b>${svg(qrBase() + '&m=' + t)}
      <span class="pq-cta">${order ? 'Menü ve sipariş için okutun' : 'Menü için okutun'}</span><b class="pq-table">Masa ${t}</b></div>`).join('');
    document.body.append(wrap); document.body.classList.add('printing-qr');
    const done = () => { document.body.classList.remove('printing-qr'); wrap.remove(); window.removeEventListener('afterprint', done); };
    window.addEventListener('afterprint', done);
    setTimeout(() => window.print(), 50);
  }

  App.register('paket', { live: true, render, enter() { start(); } });
  return { settingsHtml, bindSettings, qrSettingsHtml, bindQrSettings, count, start, pendingTable, pendingQr, printQr };
})();
