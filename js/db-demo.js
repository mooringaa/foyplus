/* FöyPlus — prototip modu
 * config.js'de Supabase adresi yokken uygulamanın tamamını denemek için tarayıcı içi sahte sunucu.
 * Supabase istemcisinin uygulamada kullanılan kısmını taklit eder: kayıt/giriş, tablolar, create_business, canlı kanal.
 * Veriler yalnızca bu tarayıcıda durur (localStorage); şifreler SHA-256 ile hash'lenerek saklanır.
 * GERÇEK KULLANIM İÇİN DEĞİLDİR — Supabase kurulunca otomatik olarak devre dışı kalır.
 */
window.DemoSupabase = () => {
  const KEY = 'foyplus-demo-v1';
  let mem = null;
  const load = () => { if (mem) return mem; try { mem = JSON.parse(localStorage.getItem(KEY)) || null; } catch { mem = null; } return (mem ||= { users: [], session: null, t: {} }); };
  const persist = () => { try { localStorage.setItem(KEY, JSON.stringify(mem)); } catch { /* bellekte devam */ } };
  const T = n => (load().t[n] ||= []);
  const uuid = () => crypto.randomUUID ? crypto.randomUUID() : 'x' + Date.now().toString(16) + Math.random().toString(16).slice(2);
  const hash = async s => { try { const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)); return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join(''); } catch { return 'plain:' + s; } };
  const wait = (ms = 120) => new Promise(r => setTimeout(r, ms));
  const clone = v => JSON.parse(JSON.stringify(v));
  const rowKey = r => (r.business_id ? r.business_id + '|' : '') + (r.id ?? r.user_id);
  const listeners = new Set(), chans = new Set();
  const uidNow = () => load().session?.user?.id;

  function fire(table, eventType, row, old) {
    setTimeout(() => chans.forEach(c => c.h.forEach(h => {
      if (h.o.table !== table) return;
      const [col, val] = (h.o.filter || '').split('=eq.');
      const r = row || old; if (col && String(r[col]) !== val) return;
      h.cb({ eventType, new: row ? clone(row) : {}, old: old ? clone(old) : {} });
    })), 10);
  }
  const MONEY = ['orders', 'purchases', 'expenses'];   // çalışan ekler, okuyamaz (gerçek şemadaki RLS ile aynı)
  const memberOf = bid => T('members').some(m => m.business_id === bid && m.user_id === uidNow());

  function from(table) {
    const st = { f: [], op: 'select' };
    const isOwnerOf = bid => T('members').some(m => m.business_id === bid && m.user_id === uidNow() && m.role === 'owner');
    const allowed = r => MONEY.includes(table) ? isOwnerOf(r.business_id) : table === 'businesses' ? memberOf(r.id) : table === 'members' ? r.user_id === uidNow() || isOwnerOf(r.business_id) : table === 'invites' ? isOwnerOf(r.business_id) : !r.business_id || memberOf(r.business_id);
    const b = {
      select() { return b; },
      eq(c, v) { st.f.push(r => r[c] === v); return b; }, in(c, v) { st.f.push(r => v.includes(r[c])); return b; },
      gte(c, v) { st.f.push(r => r[c] >= v); return b; }, lt(c, v) { st.f.push(r => r[c] < v); return b; },
      gt(c, v) { st.f.push(r => r[c] > v); return b; }, lte(c, v) { st.f.push(r => r[c] <= v); return b; },
      order() { return b; }, range(a, z) { st.range = [a, z]; return b; }, limit(n) { st.range = [0, n - 1]; return b; },
      maybeSingle() { st.single = true; return b; },
      upsert(row) { st.op = 'upsert'; st.row = row; return b; },
      update(patch) { st.op = 'update'; st.patch = patch; return b; },
      insert(row) { st.op = 'insert'; st.row = row; return b; },
      delete() { st.op = 'delete'; return b; },
      then(res, rej) {
        return wait(40).then(() => {
          if (!uidNow()) return { data: null, error: { message: 'JWT expired', code: '401' } };
          const rows = T(table);
          if (st.op === 'insert') {
            const row = { ...clone(st.row), updated_at: new Date().toISOString(), updated_by: uidNow() };
            if (row.business_id && !memberOf(row.business_id)) return { data: null, error: { message: 'new row violates row-level security policy', code: '42501' } };
            if (rows.some(r => rowKey(r) === rowKey(row))) return { data: null, error: { message: 'duplicate key value violates unique constraint', code: '23505' } };
            rows.push(row); persist(); fire(table, 'INSERT', row); return { data: null, error: null };
          }
          if (st.op === 'upsert') {
            if (MONEY.includes(table) && !isOwnerOf(st.row.business_id)) return { data: null, error: { message: 'new row violates row-level security policy', code: '42501' } };
            const row = { ...clone(st.row), updated_at: new Date().toISOString(), updated_by: uidNow() };
            if (row.business_id && !memberOf(row.business_id)) return { data: null, error: { message: 'new row violates row-level security policy', code: '42501' } };
            const i = rows.findIndex(r => rowKey(r) === rowKey(row));
            if (i >= 0) rows[i] = row; else rows.push(row);
            persist(); fire(table, i >= 0 ? 'UPDATE' : 'INSERT', row); return { data: null, error: null };
          }
          let hit = rows.filter(r => allowed(r) && st.f.every(f => f(r)));
          if (st.op === 'update') {
            if (table === 'businesses' && hit.some(r => !T('members').some(m => m.business_id === r.id && m.user_id === uidNow() && m.role === 'owner'))) return { data: null, error: { message: 'permission denied', code: '42501' } };
            hit.forEach(r => Object.assign(r, clone(st.patch))); persist(); return { data: null, error: null };
          }
          if (st.op === 'delete') {
            if (table === 'registers') hit = hit.filter(r => isOwnerOf(r.business_id) || r.id === 'current');
            hit.forEach(r => { rows.splice(rows.indexOf(r), 1); fire(table, 'DELETE', null, r); });
            persist(); return { data: null, error: null };
          }
          hit = hit.map(clone);
          if (st.single) return { data: hit[0] || null, error: null };
          if (st.range) hit = hit.slice(st.range[0], st.range[1] + 1);
          return { data: hit, error: null };
        }).then(res, rej);
      },
    };
    return b;
  }

  const emitAuth = (ev, s) => setTimeout(() => listeners.forEach(cb => cb(ev, s)), 0);
  const auth = {
    onAuthStateChange(cb) { listeners.add(cb); setTimeout(() => cb('INITIAL_SESSION', load().session), 0); return { data: { subscription: { unsubscribe: () => listeners.delete(cb) } } }; },
    async signUp({ email, password, options = {} }) {
      await wait(300);
      email = String(email).toLowerCase();
      if (load().users.some(u => u.email === email)) return { data: {}, error: { message: 'User already registered' } };
      if (String(password).length < 8) return { data: {}, error: { message: 'Password should be at least 8 characters' } };
      const user = { id: uuid(), email, created_at: new Date().toISOString(), user_metadata: options.data || {} };
      load().users.push({ ...user, pw: await hash(email + ':' + password) });
      mem.session = { user }; persist(); emitAuth('SIGNED_IN', mem.session);
      return { data: { user, session: mem.session }, error: null };
    },
    async signInWithPassword({ email, password }) {
      await wait(300);
      email = String(email).toLowerCase();
      const u = load().users.find(u => u.email === email);
      if (!u || u.pw !== await hash(email + ':' + password)) return { error: { message: 'Invalid login credentials' } };
      mem.session = { user: { id: u.id, email: u.email, user_metadata: u.user_metadata || {} } }; persist(); emitAuth('SIGNED_IN', mem.session);
      return { error: null };
    },
    async signOut() { load().session = null; persist(); emitAuth('SIGNED_OUT', null); return { error: null }; },
    async resetPasswordForEmail() { await wait(); return { error: { message: 'Prototip modunda e-posta gönderilmez.' } }; },
    async updateUser(attrs = {}) {
      const s = load().session; if (!s) return { error: { message: 'Auth session missing!' } };
      const u = mem.users.find(x => x.id === s.user.id);
      if (attrs.password) { if (attrs.password.length < 8) return { error: { message: 'Password should be at least 8 characters' } }; u.pw = await hash(u.email + ':' + attrs.password); }
      if (attrs.data) { u.user_metadata = { ...(u.user_metadata || {}), ...attrs.data }; s.user.user_metadata = u.user_metadata; }
      persist(); return { data: { user: s.user }, error: null };
    },
    async getUser() { return { data: { user: load().session?.user || null } }; },
  };

  async function rpc(name, args) {
    await wait(250);
    /* QR menü: giriş gerektirmez (gerçek şemadaki public_menu / qr_order ile aynı kurallar) */
    if (name === 'loyalty_card') {
      const s = T('settings').find(r => r.business_id === args.p_business && r.id === 'main')?.data || {};
      const c = T('customers').find(r => r.business_id === args.p_business && r.data.key && r.data.key === args.p_key)?.data;
      if (!c || !s.loyalty?.enabled || String(args.p_key || '').length < 16) return { data: null, error: null };
      const b = T('businesses').find(x => x.id === args.p_business);
      return { data: { biz: b?.name || '', logo: s.brand?.logo || null, mkt: !!c.mkt && !c.mktOff, kvkk: { owner: s.kvkk?.owner || '', address: s.kvkk?.address || '', contact: s.kvkk?.contact || '' }, name: String(c.name || '').split(' ')[0], stamps: +c.stamps || 0, need: s.loyalty.need || 9, rewards: +c.rewards || 0, visits: +c.visits || 0,
        cats: s.loyalty.cats || [], refs: T('customers').filter(r => r.data.referredBy === c.id && r.data.refDone).length,
        ref: s.loyalty.ref?.enabled ? c.ref : null, inviter: s.loyalty.ref?.inviter ?? 2, invitee: s.loyalty.ref?.invitee ?? 1 }, error: null };
    }
    if (name === 'public_page') {
      const s = T('settings').find(r => r.business_id === args.p_business && r.id === 'main')?.data || {}, pg = s.page;
      if (!pg?.on) return { data: null, error: null };
      const b = T('businesses').find(x => x.id === args.p_business);
      const picks = T('products').filter(r => r.business_id === args.p_business && !r.data.qrHidden && r.data.img).slice(0, 8).map(r => ({ name: r.data.name, price: +r.data.price || 0, img: r.data.img, cat: r.data.cat || 'Diğer' }));
      return { data: { name: b?.name || '', about: pg.about || '', address: pg.address || '', maps: pg.maps || null, phone: pg.phone || '', instagram: pg.instagram || '', hours: pg.hours || {},
        logo: s.brand?.logo || null, cover: s.brand?.cover || null, happy: s.happy || [], review: s.review?.url || null, menu: !!s.qr?.menu,
        loyalty: s.loyalty?.enabled ? { need: s.loyalty.need || 9, cats: s.loyalty.cats || [] } : null, picks }, error: null };
    }
    if (name === 'loyalty_pref' || name === 'loyalty_forget') {
      if (String(args.p_key || '').length < 16) return { data: false, error: null };
      const rows = T('customers'), i = rows.findIndex(r => r.business_id === args.p_business && r.data.key === args.p_key);
      if (i < 0) return { data: false, error: null };
      if (name === 'loyalty_forget') rows.splice(i, 1);
      else { const d = { ...rows[i].data }; if (args.p_mkt) { delete d.mktOff; d.mkt = { at: Date.now(), ch: 'whatsapp', src: 'kart' }; } else d.mktOff = Date.now(); rows[i] = { ...rows[i], data: d, ts: Date.now() }; }
      persist(); return { data: true, error: null };
    }
    if (name === 'public_menu' || name === 'qr_order') {
      const s = T('settings').find(r => r.business_id === args.p_business && r.id === 'main')?.data || {};
      const prods = T('products').filter(r => r.business_id === args.p_business && !r.data.qrHidden).map(r => r.data);
      const ings = T('ingredients').filter(r => r.business_id === args.p_business).map(r => r.data);
      const out = p => !!p.soldOut || (!!s.autoSoldOut && (p.recipe || []).some(x => { const i = ings.find(y => y.id === x.ing); return i && (+i.stock || 0) <= 0; }));
      const tm = v => { const [h, m] = String(v || '0:0').split(':').map(Number); return (h || 0) * 60 + (m || 0); };
      const hpct = cat => { const at = new Date(), d = (at.getDay() + 6) % 7 + 1, n = at.getHours() * 60 + at.getMinutes();
        const r = (s.happy || []).find(r => r.on !== false && +r.pct > 0 && (!r.days?.length || r.days.includes(d)) && (tm(r.from) <= tm(r.to) ? n >= tm(r.from) && n < tm(r.to) : n >= tm(r.from) || n < tm(r.to)) && (!r.cats?.length || r.cats.includes(cat)));
        return r ? +r.pct : 0; };
      if (name === 'public_menu') {
        if (!s.qr?.menu) return { data: null, error: null };
        const b = T('businesses').find(x => x.id === args.p_business);
        return { data: { name: b?.name || '', order: !!s.qr.order, tables: s.tableCount || 0, welcome: s.qr.welcome || '', happy: s.happy || [], review: s.review?.menu !== false && s.review?.url ? s.review.url : null, logo: s.brand?.logo || null, cover: s.brand?.cover || null,
          products: prods.map(p => ({ id: p.id, name: p.name, cat: p.cat || 'Diğer', price: +p.price || 0, desc: p.desc || '', img: p.img || null, allergens: p.allergens || [], diet: p.diet || [], out: out(p), variants: (p.variants || []).map(v => ({ name: v.name, priceDelta: +v.priceDelta || 0 })) }))
            .sort((a, b) => a.cat.localeCompare(b.cat, 'tr') || a.name.localeCompare(b.name, 'tr')) }, error: null };
      }
      if (!s.qr?.order) return { data: null, error: { message: 'QR sipariş kapalı', code: '42501' } };
      const tno = args.p_table | 0; if (tno < 1 || tno > (s.tableCount || 0)) return { data: null, error: { message: 'Geçersiz masa' } };
      const now = Date.now();
      if (T('online_orders').filter(r => r.business_id === args.p_business && r.data.platform === 'qr' && r.data.table === tno && r.ts > now - 120000).length >= 3)
        return { data: null, error: { message: 'Çok sık sipariş gönderildi; lütfen garsona seslenin' } };
      const items = (args.p_items || []).slice(0, 30).map(it => { const p = prods.find(x => x.id === it.pid); if (!p || out(p)) return null;
        const v = (p.variants || []).find(x => x.name === it.variant); return { pid: p.id, name: p.name, variant: v?.name || '', qty: Math.min(20, Math.max(1, it.qty | 0)), price: Math.round(((+p.price || 0) + (+v?.priceDelta || 0)) * (100 - hpct(p.cat || 'Diğer'))) / 100, note: String(it.note || '').slice(0, 80) }; }).filter(Boolean);
      if (!items.length) return { data: null, error: { message: 'Ürün bulunamadı' } };
      const id = 'qr_' + Math.random().toString(36).slice(2, 12), code = String(Math.floor(Math.random() * 1e4)).padStart(4, '0');
      const total = items.reduce((a, l) => a + l.price * l.qty, 0);
      const row = { business_id: args.p_business, id, data: { id, ts: now, platform: 'qr', table: tno, extId: id, code, status: 'new', items, total, payment: 'masada', delivery: 'masa', customer: { note: String(args.p_note || '').slice(0, 160) } }, ts: now };
      T('online_orders').push(row); persist(); fire('online_orders', 'INSERT', row);
      return { data: { id, code, total }, error: null };
    }
    const uid = uidNow(); if (!uid) return { data: null, error: { message: 'Giriş gerekli' } };
    const own = bid => T('members').some(m => m.business_id === bid && m.user_id === uid && m.role === 'owner');
    const wipe = bid => { for (const t of Object.keys(load().t)) mem.t[t] = mem.t[t].filter(r => r.business_id !== bid && r.id !== bid); };
    if (name === 'delete_business') {
      const b = T('businesses').find(x => x.id === args.p_business);
      if (!b || !own(b.id)) return { data: null, error: { message: 'Bu işletmeyi yalnızca sahibi silebilir' } };
      if (String(args.p_confirm || '').trim() !== b.name) return { data: null, error: { message: 'Onay için işletme adını aynen yazın' } };
      wipe(b.id); persist(); return { data: null, error: null };
    }
    if (name === 'delete_account') {
      if (!['SİL', 'SIL'].includes(String(args.p_confirm || '').trim().toLocaleUpperCase('tr-TR'))) return { data: null, error: { message: 'Onay için SİL yazın' } };
      T('members').filter(m => m.user_id === uid && m.role === 'owner').map(m => m.business_id).forEach(wipe);
      mem.users = mem.users.filter(u => u.id !== uid); mem.session = null; persist(); return { data: null, error: null };
    }
    const ABC = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
    if (name === 'create_invite') {
      if (!own(args.p_business)) return { data: null, error: { message: 'Davet kodunu yalnızca işletme sahibi üretebilir' } };
      if (!String(args.p_label || '').trim()) return { data: null, error: { message: 'Çalışanın adını girin' } };
      let c; do { c = Array.from(crypto.getRandomValues(new Uint8Array(10)), b => ABC[b % 32]).join(''); } while (T('invites').some(i => i.code === c));
      T('invites').push({ code: c, business_id: args.p_business, label: String(args.p_label).trim(), created_by: uid, created_at: new Date().toISOString(), used_by: null, used_email: null, used_at: null, revoked_at: null });
      persist(); return { data: c, error: null };
    }
    if (name === 'revoke_invite') {
      const i = T('invites').find(x => x.code === args.p_code);
      if (!i || !own(i.business_id)) return { data: null, error: { message: 'Davet bulunamadı' } };
      if (!i.used_at && !i.revoked_at) i.revoked_at = new Date().toISOString();
      persist(); return { data: null, error: null };
    }
    if (name === 'redeem_invite') {
      const tries = (mem.tries ||= {}); const now = Date.now(); tries[uid] = (tries[uid] || []).filter(t => now - t < 3600e3);
      if (tries[uid].length >= 10) return { data: null, error: { message: 'Çok fazla hatalı deneme. Bir saat sonra tekrar deneyin' } };
      const c = String(args.p_code || '').replace(/[^0-9a-z]/gi, '').toUpperCase();
      const i = T('invites').find(x => x.code === c);
      if (!i || i.used_at || i.revoked_at) { tries[uid].push(now); persist(); return { data: null, error: null }; }
      if (T('members').some(m => m.business_id === i.business_id && m.user_id === uid)) return { data: null, error: { message: 'Bu işletmeye zaten katıldınız' } };
      T('members').push({ business_id: i.business_id, user_id: uid, role: 'staff' });
      Object.assign(i, { used_by: uid, used_email: load().session.user.email, used_at: new Date().toISOString() });
      persist(); return { data: i.business_id, error: null };
    }
    if (name === 'adjust_stock') {
      if (!memberOf(args.p_business)) return { data: null, error: { message: 'yetki yok', code: '42501' } };
      const ops = (mem.stockOps ||= {});
      if (args.p_op) { if (ops[args.p_op]) return { data: null, error: null }; ops[args.p_op] = Date.now(); }
      const r = T('ingredients').find(x => x.business_id === args.p_business && x.id === args.p_id);
      if (!r) { persist(); return { data: null, error: null }; }
      const old = clone(r);
      r.data = { ...r.data, stock: Math.round(((+r.data.stock || 0) + (+args.p_delta || 0)) * 100) / 100 };
      persist(); fire('ingredients', 'UPDATE', r, old);
      return { data: r.data.stock, error: null };
    }
    if (name !== 'create_business') return { data: null, error: { message: 'bilinmeyen fonksiyon' } };
    const nm = String(args.p_name || '').trim(); if (!nm) return { data: null, error: { message: 'İşletme adı gerekli' } };
    const total = (args.p_areas || []).reduce((a, x) => a + Math.max(0, Math.min(200, x.count | 0)), 0);
    if (total < 1) return { data: null, error: { message: 'En az 1 masa gerekli' } };
    const id = uuid();
    T('businesses').push({ id, name: nm, type: args.p_type || null, city: args.p_city || null, district: args.p_district || null, created_by: uid, created_at: new Date().toISOString() });
    T('members').push({ business_id: id, user_id: uid, role: 'owner' });
    T('settings').push({ business_id: id, id: 'main', data: { id: 'main', tableCount: total, areas: args.p_areas, businessName: nm }, ts: null });
    persist();
    return { data: id, error: null };
  }

  return {
    demo: true, auth, from, rpc,
    channel() { const c = { h: [], on(_t, o, cb) { c.h.push({ o, cb }); return c; }, subscribe(s) { chans.add(c); setTimeout(() => s?.('SUBSCRIBED'), 0); return c; } }; return c; },
    removeChannel(c) { chans.delete(c); },
    /* fotoğraflar: prototipte tarayıcıda data: adresi olarak tutulur */
    storage: { from: () => ({
      async upload(key, blob) {
        const url = await new Promise(r => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsDataURL(blob); });
        (load().files ||= {})[key] = url; persist(); return { data: { path: key }, error: null };
      },
      getPublicUrl(key) { return { data: { publicUrl: (load().files || {})[key] || '' } }; },
      async remove() { return { data: [], error: null }; },
    }) },
    functions: { async invoke() { return { data: null, error: Object.assign(new Error('Prototip modunda fiş okuma yok'), { context: { status: 404 } }) }; } },
    reset() { mem = { users: [], session: null, t: {} }; persist(); location.reload(); },
  };
};
