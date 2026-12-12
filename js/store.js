/* FöyPlus — veri katmanı
 * Tüm veriler kafenin Supabase veritabanında durur (bkz. db-supabase.js); telefon ve bilgisayar aynı veriyi görür.
 * Koleksiyonlar:
 *   ingredients/{id}  malzeme: {id,name,unit:'ml'|'g'|'adet',stock,cost(birim başı ₺),pack:{name,size},lastPackPrice,min}
 *   products/{id}     ürün:    {id,name,cat,price,recipe:[{ing,qty}],variants:[{name,priceDelta,changes:[{type:'swap',from,to}|{type:'add',ing,qty}]}],sort}
 *   tables/{tN}       açık masa: {id,no,state:'empty'|'open'|'paused',items:[...],openedAt,updatedAt}
 *   orders/{id}       kapanmış hesap (fiş): {id,ts,table,items,total,cost,discount,payment,historical,source}
 *   purchases/{id}    malzeme alımı: {id,ts,lines:[{ing,name,packs,packPrice,qty,total}],total}
 *   expenses/{id}     diğer gider: {id,ts,cat,amount,note}
 *   settings/main     {id,tableCount,sampleNote}
 *   registers/current açık kasa: {openedAt,openedBy,openingCash,movements:[...]};  registers/r_<ms> kapanmış kasalar
 */
window.Store = (() => {
  const S = {
    status: 'loading',            // loading | ready | nodb | error
    db: null,
    ing: new Map(), prod: new Map(), tables: new Map(),
    settings: { tableCount: 10 },
    register: null,               // açık kasa oturumu (registers/current) ya da null
    online: false,
  };
  const subs = new Set();
  let raf = 0;
  const emit = () => { if (raf) return; raf = requestAnimationFrame(() => { raf = 0; subs.forEach(f => { try { f(); } catch (e) { console.error(e); } }); }); };
  const on = f => (subs.add(f), () => subs.delete(f));

  /* ---------- biçimlendirme ---------- */
  const nf = new Intl.NumberFormat('tr-TR', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
  const tl = n => '₺' + nf.format(Math.round((+n || 0) * 100) / 100);
  const num = (n, d = 2) => new Intl.NumberFormat('tr-TR', { maximumFractionDigits: d }).format(+n || 0);
  const pct = n => (isFinite(n) ? '%' + new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 1 }).format(n * 100) : '—');
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const uid = (p = '') => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const pad = n => String(n).padStart(2, '0');
  const dayKey = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const parseDay = (s, t = '12:00') => { const [y, m, d] = s.split('-').map(Number); const [h, mi] = (t || '12:00').split(':').map(Number); return new Date(y, m - 1, d, h || 0, mi || 0).getTime(); };
  const unitLabel = u => ({ ml: 'ml', g: 'g', adet: 'adet' }[u] || u);
  const qtyFmt = (q, u) => u === 'ml' && Math.abs(q) >= 1000 ? num(q / 1000, 2) + ' L' : u === 'g' && Math.abs(q) >= 1000 ? num(q / 1000, 2) + ' kg' : num(q, 1) + ' ' + unitLabel(u);

  /* ---------- reçete ve maliyet ---------- */
  function recipeOf(p, variantName) {
    const r = (p.recipe || []).map(x => ({ ing: x.ing, qty: +x.qty || 0 }));
    const v = (p.variants || []).find(v => v.name === variantName);
    if (v) for (const c of v.changes || []) {
      if (c.type === 'swap') r.forEach(x => { if (x.ing === c.from) x.ing = c.to; });
      if (c.type === 'add' && c.ing) r.push({ ing: c.ing, qty: +c.qty || 0 });
    }
    return r;
  }
  const priceOf = (p, variantName) => (+p.price || 0) + (+((p.variants || []).find(v => v.name === variantName)?.priceDelta) || 0);
  const costOf = (p, variantName) => recipeOf(p, variantName).reduce((a, x) => a + (S.ing.get(x.ing)?.cost || 0) * x.qty, 0);
  /* tükendi: elle işaretlenmiş ya da (ayar açıksa) reçetesindeki bir malzemenin stoğu bitmiş */
  const isOut = p => !!p && (!!p.soldOut || (!!S.settings.autoSoldOut && (p.recipe || []).some(x => { const i = S.ing.get(x.ing); return i && (+i.stock || 0) <= 0; })));

  /* happy hour: settings.happy = [{name, on, days:[1..7 (Pzt=1)], from:'14:00', to:'17:00', pct, cats:[]}] */
  const toMin = s => { const [h, m] = String(s || '0:0').split(':').map(Number); return (h || 0) * 60 + (m || 0); };
  function happyRule(p, at = new Date()) {
    const dow = (at.getDay() + 6) % 7 + 1, now = at.getHours() * 60 + at.getMinutes();
    return (S.settings.happy || []).find(r => r.on !== false && +r.pct > 0
      && (!r.days?.length || r.days.includes(dow))
      && (() => { const a = toMin(r.from), b = toMin(r.to); return a <= b ? now >= a && now < b : now >= a || now < b; })()
      && (!r.cats?.length || r.cats.includes(p.cat || 'Diğer'))) || null;
  }
  function salePrice(p, variant) {
    const list = priceOf(p, variant), r = happyRule(p);
    return r ? { price: Math.round(list * (100 - +r.pct)) / 100, list, rule: r } : { price: list, list, rule: null };
  }

  /* ödeme: tek yöntemli fişte {payment}, bölünmüşte {payment:'karma', payments:[{method,amount}]} */
  const payOf = (o, m) => Array.isArray(o.payments) && o.payments.length ? o.payments.filter(p => p.method === m).reduce((a, p) => a + (+p.amount || 0), 0) : o.payment === m ? (+o.total || 0) : 0;
  const payLabel = o => Array.isArray(o.payments) && o.payments.length > 1 ? o.payments.map(p => `${p.method === 'kart' ? 'Kart' : 'Nakit'} ${tl(p.amount)}`).join(' + ') : o.payment === 'kart' ? 'Kart' : o.payment === 'nakit' ? 'Nakit' : o.payment === 'online' ? 'Online' + (o.source && o.source !== 'masa' ? ` (${o.source})` : '') : '';
  const products = () => [...S.prod.values()].sort((a, b) => (a.cat || '').localeCompare(b.cat || '', 'tr') || (a.sort ?? 0) - (b.sort ?? 0) || a.name.localeCompare(b.name, 'tr'));
  const ingredients = () => [...S.ing.values()].sort((a, b) => a.name.localeCompare(b.name, 'tr'));

  /* ---------- yazma kuyruğu (giden kutusu) ----------
   * Her belge için aynı anda tek yazma; arada gelen değişiklikler birleştirilir (son hali yazılır).
   * Bağlantı koparsa yazma KAYBOLMAZ: kuyrukta kalır, bu cihazda (localStorage) saklanır ve artan aralıklarla
   * yeniden denenir; internet gelince ya da uygulama yeniden açılınca gönderilir.
   * İşler:  set (belgenin son hali) · del · create (yeni fiş; iki kez yazılmaz)
   *         adj (stok farkı, "stock/<malzeme>" yolunda; farklar toplanır ve sunucuda atomik eklenir)
   * Bir iş gönderilirken hata alıp tekrar sıraya giren adj/create "mühürlenir": yanına yeni fark eklenmez,
   * sonraki farklar arkasına (next) dizilir — sunucuya ulaşmış ama cevabı kaybolmuş bir işlem iki kez sayılmasın. */
  const pending = new Map(), busy = new Set(), inflight = new Map();
  let retryT = 0, fails = 0, outKey = '';
  const dirty = path => pending.has(path) || busy.has(path);
  const permanent = e => /^(PGRST|22|23|42)/.test(String(e?.code || ''));        // veri/yetki hatası: tekrar denemek işe yaramaz
  const tail = j => { while (j.next) j = j.next; return j; };
  const blocker = path => path.startsWith('stock/') ? 'ingredients/' + path.slice(6) : path.startsWith('ingredients/') ? 'stock/' + path.slice(12) : null;
  const r2 = x => Math.round(x * 100) / 100;

  function persistOut() {
    if (!outKey) return;
    try {
      const all = [];
      for (const [p, j] of inflight) {
        const cur = pending.get(p);
        if (j.op === 'adj' || j.op === 'create') { const h = { ...j, sealed: true }; if (cur) tail(h).next = cur; all.push([p, h]); }
        else all.push([p, cur || j]);                                   // set/del: daha yeni hali varsa o
      }
      for (const [p, j] of pending) if (!inflight.has(p)) all.push([p, j]);
      all.length ? localStorage.setItem(outKey, JSON.stringify(all)) : localStorage.removeItem(outKey);
    } catch { /* depolama yoksa bellekte devam */ }
  }
  function restoreOut() {
    let list = []; try { list = JSON.parse(localStorage.getItem(outKey)) || []; } catch { }
    for (const [path, job] of list) {
      pending.set(path, job);
      const [col, id] = [path.slice(0, path.indexOf('/')), path.slice(path.indexOf('/') + 1)];
      if (job.op === 'set') {
        mapFor(col)?.set(id, job.data);
        if (col === 'settings' && id === 'main') S.settings = { ...S.settings, ...job.data };
        if (col === 'registers' && id === 'current') S.register = job.data;
      }
      if (job.op === 'del' && col === 'registers' && id === 'current') S.register = null;
    }
    if (list.length) setTimeout(() => toast(`${list.length} bekleyen kayıt gönderiliyor…`), 600);
  }
  function enqueue(path, job) {
    const cur = pending.get(path);
    if (job.op === 'adj' && cur?.op === 'adj') {
      const t = tail(cur);
      if (t.sealed) t.next = job; else t.delta = r2(t.delta + job.delta);
    } else pending.set(path, job);
    persistOut(); pump(path);
  }

  async function run(path, job) {
    if (job.op === 'adj') return applyAdj(path.slice(6), job);
    const ref = S.db.doc(path);
    if (job.op === 'del') return ref.delete();
    if (job.op === 'create') return ref.create ? ref.create(job.data) : ref.set(job.data);
    return ref.set(job.data);
  }
  /* stok farkını sunucuda atomik uygula (adjust_stock). Fonksiyon kurulmamışsa eski yöntem: malzemenin son halini yaz. */
  async function applyAdj(id, job) {
    if (!S.noRpc && S.db.rpc) {
      try { await S.db.rpc('adjust_stock', { p_id: id, p_delta: job.delta, p_op: job.opId }); return; }
      catch (e) {
        if (!['PGRST202', '42883'].includes(String(e.code))) throw e;
        S.noRpc = true; console.warn('adjust_stock kurulu değil; stok eski yöntemle yazılıyor (supabase/schema.sql\'i tekrar çalıştırın)');
      }
    }
    const ing = S.ing.get(id); if (ing) await S.db.doc('ingredients/' + id).set(JSON.parse(JSON.stringify(ing)));
  }

  async function pump(path) {
    if (!S.db || busy.has(path) || !pending.has(path)) return;
    const b = blocker(path); if (b && busy.has(b)) return;                     // stok farkı ile malzeme kaydı sırayla gitsin
    const job = pending.get(path); pending.delete(path); busy.add(path); inflight.set(path, job); persistOut(); setSync();
    let ok = false;
    try { await run(path, job); ok = true; }
    catch (e) {
      if (job.op === 'create' && String(e?.code) === '23505') ok = true;      // önceki deneme aslında yazılmıştı
      else if (permanent(e)) { console.error('yazma reddedildi', path, e); S.lastError = e; toast('Bir kayıt sunucu tarafından reddedildi'); }
      else {
        console.warn('yazılamadı, tekrar denenecek', path, e);
        const cur = pending.get(path);
        if (job.op === 'set' || job.op === 'del') { if (!cur) pending.set(path, job); }   // daha yeni hali varsa o gider
        else { job.sealed = true; if (cur) tail(job).next = cur; pending.set(path, job); }
        fails++; S.offline = true; scheduleRetry();
      }
    }
    if (ok) {
      if (fails || S.offline) { fails = 0; S.offline = false; }
      if (job.next) { const cur = pending.get(path); if (cur) tail(job.next).next = cur; pending.set(path, job.next); }
    }
    busy.delete(path); inflight.delete(path); persistOut(); setSync(); emit();
    if (ok) { pump(path); if (b) pump(b); if (S.offline === false && pending.size) pumpAll(); }
  }
  function pumpAll() { for (const p of [...pending.keys()]) pump(p); }
  function scheduleRetry() {
    clearTimeout(retryT);
    retryT = setTimeout(pumpAll, Math.min(30000, 1500 * 2 ** Math.min(fails, 5)));
  }
  window.addEventListener('online', () => { fails = 0; pumpAll(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden && pending.size) pumpAll(); });

  function save(col, data) {
    if (!S.db) { toast('Veritabanına bağlı değil'); return; }
    const path = `${col}/${data.id}`;
    const map = mapFor(col); if (map) map.set(data.id, data);
    if (col === 'settings' && data.id === 'main') S.settings = { ...S.settings, ...data };
    if (col === 'registers' && data.id === 'current') S.register = data;
    if (col === 'ingredients') {                       // yerel stok bekleyen farkları zaten içeriyor: mühürsüzleri tekrar gönderme
      const sp = 'stock/' + data.id; let j = pending.get(sp);
      if (j && !j.sealed) pending.delete(sp);
      else if (j) { while (j.next && !j.next.sealed) j.next = null; }
    }
    enqueue(path, { op: 'set', data: JSON.parse(JSON.stringify(data)) }); emit();
  }
  function remove(col, id) {
    if (!S.db) return;
    const path = `${col}/${id}`;
    mapFor(col)?.delete(id);
    if (col === 'registers' && id === 'current') S.register = null;
    enqueue(path, { op: 'del' }); emit();
  }
  /* yeni kayıt (fiş vb.) kuyruk üzerinden: internet yoksa da hemen döner, bağlantı gelince yazılır */
  function queue(col, data) {
    if (!S.db) { toast('Veritabanına bağlı değil'); return null; }
    const doc = { ...data, id: data.id || uid(col[0]) };
    enqueue(`${col}/${doc.id}`, { op: 'create', data: JSON.parse(JSON.stringify(doc)) });
    return doc;
  }
  const mapFor = col => ({ ingredients: S.ing, products: S.prod, tables: S.tables })[col];
  /* malzeme için henüz gönderilmemiş stok farkı (sunucudan gelen değere eklenir) */
  function pendingAdj(id) { let j = pending.get('stock/' + id), d = 0; while (j) { d += +j.delta || 0; j = j.next; } return d; }

  /* stok hareketi: reçete × adet kadar düş (sign=-1) veya geri ekle (sign=+1).
   * Ekranda hemen güncellenir; sunucuya fark olarak gider (iki cihaz aynı anda satış yapsa da kayıp olmaz). */
  function moveStock(recipe, times, sign = -1) {
    const delta = new Map();
    for (const x of recipe) if (S.ing.has(x.ing)) delta.set(x.ing, (delta.get(x.ing) || 0) + sign * x.qty * times);
    delta.forEach((d, id) => {
      d = r2(d); if (!d) return;
      const ing = S.ing.get(id);
      S.ing.set(id, { ...ing, stock: r2((+ing.stock || 0) + d) });
      enqueue('stock/' + id, { op: 'adj', delta: d, opId: uid('s') });
    });
    emit();
  }

  /* ---------- okuma ---------- */
  function listen(col, map) {
    return S.db.collection(col).onSnapshot(snap => {
      const seen = new Set();
      for (const d of snap.docs) {
        const v = d.data(); const id = v?.id || d.id; if (!id) continue;
        seen.add(id);
        if (dirty(`${col}/${id}`)) continue;
        const pd = col === 'ingredients' ? pendingAdj(id) : 0;
        map.set(id, pd ? { ...v, id, stock: r2((+v.stock || 0) + pd) } : { ...v, id });
      }
      for (const id of [...map.keys()]) if (!seen.has(id) && !dirty(`${col}/${id}`)) map.delete(id);
      loaded.add(col); S.online = !snap.metadata?.fromCache; checkReady(); emit();
    }, err => { console.error(col, err); S.lastError = err; S.online = false; setSync(); emit(); });
  }
  const loaded = new Set();
  function checkReady() {
    if (S.status !== 'ready' && ['ingredients', 'products', 'tables'].every(c => loaded.has(c))) { S.status = 'ready'; clearTimeout(bootTimer); }
    setSync();
  }

  /* belirli bir zaman aralığındaki kayıtları getir (analiz ve fiş listesi için) */
  async function range(col, from, to) {
    const keep = d => { const v = d.data(); return v && v.ts >= from && v.ts < to; };
    try {
      const snap = await S.db.collection(col).where('ts', '>=', from).where('ts', '<', to).get();
      return snap.docs.filter(keep).map(d => ({ ...d.data(), id: d.data().id || d.id }));
    } catch (e) {
      console.warn('aralık sorgusu desteklenmedi, tümü okunuyor', e);
      const snap = await S.db.collection(col).get();
      return snap.docs.filter(keep).map(d => ({ ...d.data(), id: d.data().id || d.id }));
    }
  }
  async function addDoc(col, data) {
    const id = data.id || uid(col[0]);
    const doc = { ...data, id };
    const ref = S.db.doc(`${col}/${id}`), plain = JSON.parse(JSON.stringify(doc));
    await (ref.create ? ref.create(plain) : ref.set(plain));
    return doc;
  }
  async function delDoc(col, id) { await S.db.doc(`${col}/${id}`).delete(); }

  /* ---------- açılış ---------- */
  let bootTimer;
  async function init(db) {
    bootTimer = setTimeout(() => { if (S.status === 'loading') { S.status = 'error'; emit(); } }, 20000);
    if (!db) { S.status = 'nodb'; clearTimeout(bootTimer); emit(); return; }
    S.db = db;
    outKey = 'foyplus-outbox-' + (db.businessId || 'x');
    restoreOut(); pumpAll();
    listen('ingredients', S.ing); listen('products', S.prod); listen('tables', S.tables);
    db.doc('registers/current').onSnapshot(s => {
      if (!dirty('registers/current')) S.register = s.exists ? { ...s.data(), id: 'current' } : null;
      emit();
    }, e => console.error('kasa', e));
    db.doc('settings/main').onSnapshot(s => {
      if (s.exists && !dirty('settings/main')) S.settings = { tableCount: 10, ...s.data() };
      emit();
    }, e => console.error('settings', e));
  }

  /* ---------- küçük yardımcılar ---------- */
  let toastT;
  function toast(msg) {
    const t = document.getElementById('toast'); if (!t) return;
    t.textContent = msg; t.classList.add('show');
    clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 2600);
  }
  function setSync() {
    const el = document.getElementById('sync'); if (!el) return;
    const n = pending.size + busy.size;
    const st = S.offline && n ? 'wait' : S.lastError && !S.online ? 'err' : S.online ? (n ? 'busy' : 'on') : 'conn';
    el.className = 'sync ' + st;
    el.dataset.n = S.offline && n ? n : '';
    el.title = S.offline && n ? `${n} kayıt bekliyor — internet gelince gönderilecek` : n ? 'Kaydediliyor…' : S.online ? 'Her şey kaydedildi' : 'Bağlanıyor…';
    /* sorun varsa yazıyla da göster (telefonda fareyle üzerine gelinemez) */
    const t = el.querySelector('.sync-t');
    if (t) t.textContent = { wait: `Çevrimdışı · ${n} bekliyor`, err: 'Bağlantı yok', conn: 'Bağlanıyor…', busy: '', on: '' }[st];
    el.setAttribute('aria-label', 'Bağlantı durumu: ' + el.title);
  }

  return { S, on, emit, init, save, remove, queue, moveStock, get waiting() { return pending.size + busy.size; }, range, addDoc, delDoc, recipeOf, priceOf, costOf, payOf, payLabel, isOut, happyRule, salePrice, products, ingredients,
    tl, num, pct, esc, uid, dayKey, parseDay, unitLabel, qtyFmt, pad, toast };
})();
