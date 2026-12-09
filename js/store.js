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
  const products = () => [...S.prod.values()].sort((a, b) => (a.cat || '').localeCompare(b.cat || '', 'tr') || (a.sort ?? 0) - (b.sort ?? 0) || a.name.localeCompare(b.name, 'tr'));
  const ingredients = () => [...S.ing.values()].sort((a, b) => a.name.localeCompare(b.name, 'tr'));

  /* ---------- yazma kuyruğu ----------
   * Her belge için aynı anda tek yazma; arada gelen değişiklikler birleştirilir (son hali yazılır).
   * Bekleyen yazması olan belgeler için gelen eski anlık görüntüler yok sayılır. */
  const pending = new Map(), busy = new Set();
  const dirty = path => pending.has(path) || busy.has(path);
  async function pump(path) {
    if (busy.has(path) || !pending.has(path)) return;
    const job = pending.get(path); pending.delete(path); busy.add(path); setSync();
    try {
      const ref = S.db.doc(path);
      if (job.op === 'del') await ref.delete(); else await ref.set(job.data);
    } catch (e) {
      console.error('yazma hatası', path, e);
      S.lastError = e; toast('Kaydedilemedi — bağlantıyı kontrol edin');
    } finally { busy.delete(path); setSync(); pump(path); }
  }
  function save(col, data) {
    if (!S.db) { toast('Veritabanına bağlı değil'); return; }
    const path = `${col}/${data.id}`;
    const map = mapFor(col); if (map) map.set(data.id, data);
    if (col === 'settings' && data.id === 'main') S.settings = { ...S.settings, ...data };
    if (col === 'registers' && data.id === 'current') S.register = data;
    pending.set(path, { op: 'set', data: JSON.parse(JSON.stringify(data)) }); pump(path); emit();
  }
  function remove(col, id) {
    if (!S.db) return;
    const path = `${col}/${id}`;
    mapFor(col)?.delete(id);
    if (col === 'registers' && id === 'current') S.register = null;
    pending.set(path, { op: 'del' }); pump(path); emit();
  }
  const mapFor = col => ({ ingredients: S.ing, products: S.prod, tables: S.tables })[col];

  /* stok hareketi: reçete × adet kadar düş (sign=-1) veya geri ekle (sign=+1) */
  function moveStock(recipe, times, sign = -1) {
    const touched = new Map();
    for (const x of recipe) {
      const ing = touched.get(x.ing) || (S.ing.get(x.ing) && { ...S.ing.get(x.ing) });
      if (!ing) continue;
      ing.stock = Math.round(((+ing.stock || 0) + sign * x.qty * times) * 100) / 100;
      touched.set(x.ing, ing);
    }
    touched.forEach(ing => save('ingredients', ing));
  }

  /* ---------- okuma ---------- */
  function listen(col, map) {
    return S.db.collection(col).onSnapshot(snap => {
      const seen = new Set();
      for (const d of snap.docs) {
        const v = d.data(); const id = v?.id || d.id; if (!id) continue;
        seen.add(id);
        if (!dirty(`${col}/${id}`)) map.set(id, { ...v, id });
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
    el.className = 'sync ' + (S.lastError && !S.online ? 'err' : S.online ? 'on' : '');
    el.title = busy.size || pending.size ? 'Kaydediliyor…' : S.online ? 'Senkron' : 'Bağlanıyor…';
  }

  return { S, on, emit, init, save, remove, moveStock, range, addDoc, delDoc, recipeOf, priceOf, costOf, products, ingredients,
    tl, num, pct, esc, uid, dayKey, parseDay, unitLabel, qtyFmt, pad, toast };
})();
