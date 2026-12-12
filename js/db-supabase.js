/* FöyPlus — Supabase veri adaptörü (çok işletmeli)
 * Uygulamanın belge arayüzünü (doc / collection / where / get / set / delete / onSnapshot)
 * Supabase tabloları üzerinde sağlar. Her okuma ve yazma tek bir işletmeye (business_id) bağlıdır;
 * veritabanındaki RLS kuralları da başka işletmenin satırlarına erişimi engeller.
 * Yol biçimi: "koleksiyon/id" → tablo = koleksiyon, satır = (business_id, id), belge = data sütunu.
 */
window.SupaDB = (sb, bid) => {
  const split = path => { const i = path.indexOf('/'); return [path.slice(0, i), path.slice(i + 1)]; };
  const freeze = v => v == null ? v : Object.freeze(JSON.parse(JSON.stringify(v)));
  const snapDoc = (id, data) => ({ id, exists: data != null, data: () => freeze(data), metadata: { fromCache: false } });
  const fail = (error, what) => { const e = new Error(`${what}: ${error.message}`); e.code = error.code; throw e; };
  const mine = p => (p.new?.business_id || p.old?.business_id) === bid;
  const chan = name => sb.channel(`${name}:${bid}:${Math.random().toString(36).slice(2)}`);

  function doc(path) {
    const [table, id] = split(path);
    return {
      async set(data) {
        const { error } = await sb.from(table).upsert({ business_id: bid, id, data, ts: typeof data?.ts === 'number' ? Math.round(data.ts) : null });
        if (error) fail(error, 'yazma');
      },
      /* yalnızca yeni kayıt (fiş, alım, gider): çalışan bu tabloları okuyamadığı için upsert değil düz insert */
      async create(data) {
        const { error } = await sb.from(table).insert({ business_id: bid, id, data, ts: typeof data?.ts === 'number' ? Math.round(data.ts) : null });
        if (error) fail(error, 'yazma');
      },
      async delete() {
        const { error } = await sb.from(table).delete().eq('business_id', bid).eq('id', id);
        if (error) fail(error, 'silme');
      },
      async get() {
        const { data, error } = await sb.from(table).select('id,data').eq('business_id', bid).eq('id', id).maybeSingle();
        if (error) fail(error, 'okuma');
        return snapDoc(id, data?.data ?? null);
      },
      onSnapshot(cb, onErr) {
        let alive = true;
        const ch = chan('doc:' + path)
          .on('postgres_changes', { event: '*', schema: 'public', table, filter: `business_id=eq.${bid}` }, p => {
            if (!alive || !mine(p) || (p.new?.id || p.old?.id) !== id) return;
            cb(snapDoc(id, p.eventType === 'DELETE' ? null : p.new.data));
          })
          .subscribe(st => { if (st === 'CHANNEL_ERROR' || st === 'TIMED_OUT') onErr?.(new Error('canlı bağlantı: ' + st)); });
        this.get().then(s => alive && cb(s), e => onErr?.(e));
        return () => { alive = false; sb.removeChannel(ch); };
      },
    };
  }

  function query(table, filters = []) {
    const apply = q => {
      q = q.eq('business_id', bid);
      for (const [f, op, v] of filters) {
        if (f !== 'ts') throw new Error('yalnızca ts alanına göre filtrelenebilir');
        q = op === '>=' ? q.gte('ts', v) : op === '<' ? q.lt('ts', v) : op === '>' ? q.gt('ts', v) : op === '<=' ? q.lte('ts', v) : q.eq('ts', v);
      }
      return q;
    };
    async function all() {
      const out = [], page = 1000;
      for (let from = 0; ; from += page) {
        const { data, error } = await apply(sb.from(table).select('id,data')).order('id').range(from, from + page - 1);
        if (error) fail(error, 'okuma');
        out.push(...data);
        if (data.length < page) return out;
      }
    }
    return {
      where: (f, op, v) => query(table, [...filters, [f, op, v]]),
      async get() { return { docs: (await all()).map(r => snapDoc(r.id, r.data)) }; },
      onSnapshot(cb, onErr) {
        const rows = new Map(); let alive = true, ready = false;
        const emit = () => alive && ready && cb({ docs: [...rows].map(([id, d]) => snapDoc(id, d)), metadata: { fromCache: false } });
        const ch = chan('col:' + table)
          .on('postgres_changes', { event: '*', schema: 'public', table, filter: `business_id=eq.${bid}` }, p => {
            if (!mine(p)) return;
            if (p.eventType === 'DELETE') rows.delete(p.old.id); else rows.set(p.new.id, p.new.data);
            emit();
          })
          .subscribe(st => {
            if (st === 'SUBSCRIBED') load();
            if (st === 'CHANNEL_ERROR' || st === 'TIMED_OUT') onErr?.(new Error('canlı bağlantı: ' + st));
          });
        async function load() {
          try { const list = await all(); rows.clear(); list.forEach(r => rows.set(r.id, r.data)); ready = true; emit(); }
          catch (e) { onErr?.(e); }
        }
        return () => { alive = false; sb.removeChannel(ch); };
      },
    };
  }

  /* sunucu fonksiyonu (ör. adjust_stock): işletme kimliği otomatik eklenir */
  async function rpc(name, args = {}) {
    const { data, error } = await sb.rpc(name, { p_business: bid, ...args });
    if (error) fail(error, name);
    return data;
  }

  /* fotoğraf yükle: media/<işletme>/<yol>; herkese açık adresi döner */
  async function upload(path, blob) {
    const key = `${bid}/${path}`;
    const { error } = await sb.storage.from('media').upload(key, blob, { contentType: blob.type, cacheControl: '31536000', upsert: false });
    if (error) fail(error, 'upload');
    return sb.storage.from('media').getPublicUrl(key).data.publicUrl;
  }
  async function removeFile(url) {
    const m = String(url || '').match(/\/media\/(.+)$/); if (!m || !m[1].startsWith(bid + '/')) return;
    try { await sb.storage.from('media').remove([decodeURIComponent(m[1])]); } catch (e) { console.warn(e); }
  }

  return { doc, collection: t => query(t), rpc, upload, removeFile, businessId: bid };
};
