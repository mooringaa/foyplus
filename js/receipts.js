/* FöyPlus — Fişler: eski fişleri fotoğraftan okuyup geçmiş sipariş olarak kaydetme */
(() => {
  const { S, tl, esc, uid, dayKey, parseDay, products, costOf, toast } = Store;
  const jobs = [];               // {id, url, blob, status:'wait'|'reading'|'ready'|'error'|'saved', msg, d:{date,time,payment,printed,lines:[{pid,name,qty,price}]}}
  let sample = null, canImages = false, busy = false, savedCount = 0;
  const n = v => { const x = parseFloat(String(v ?? '').replace(',', '.')); return isFinite(x) ? x : 0; };

  function initSample() {
    sample = window.FoyAI || null;            // js/ai.js — Supabase Edge Function üzerinden Claude
    canImages = !!sample;
    if (App.current === 'fisoku') App.render(true);
  }

  /* fotoğrafı küçült: uzun kenar 1600px, JPEG */
  async function shrink(file) {
    try {
      const bmp = await createImageBitmap(file);
      const k = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
      const c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
      c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
      return await new Promise(r => c.toBlob(b => r(b || file), 'image/jpeg', 0.85));
    } catch { return file; }
  }

  function prompt() {
    const menu = products().map(p => ({ id: p.id, name: p.name, price: p.price }));
    return `Bu fotoğraf bir Türk kafesinin eski satış fişi / adisyonu. Fişi oku ve YALNIZCA aşağıdaki şemaya uyan JSON döndür, başka metin yazma.

Kafenin menüsü (eşleştirme için): ${JSON.stringify(menu)}

Şema:
{"readable": true|false, "date": "YYYY-MM-DD" | null, "time": "HH:MM" | null, "payment": "nakit" | "kart" | null, "total": sayı | null,
 "items": [{"text": "fişte yazan ürün adı", "productId": "menüden en iyi eşleşen id" | null, "qty": sayı, "unitPrice": sayı}]}

Kurallar:
- Fiyatlar Türk lirası, ondalık ayırıcı olarak nokta kullan (ör. 87.50).
- unitPrice birim fiyattır; fişte yalnız satır toplamı varsa adede böl.
- KDV, ara toplam, toplam, indirim, nakit/kredi kartı satırlarını ürün olarak yazma.
- productId yalnızca menüdeki ürünle açıkça aynıysa doldur (ör. "LATTE" → Latte, "T.KAHVE" → Türk kahvesi); emin değilsen null.
- Tarih gün/ay/yıl sırasıyla basılmış olabilir (ör. 05.11.2026 → 2026-11-05).
- Fiş okunamıyorsa {"readable": false, "items": []} döndür.`;
  }

  async function processQueue() {
    if (busy) return; busy = true;
    try {
      for (const j of jobs) {
        if (j.status !== 'wait') continue;
        j.status = 'reading'; redraw();
        try {
          const r = await sample.json(prompt(), { images: [j.blob], modelTier: 'default' });
          if (!r || r.readable === false || !(r.items || []).length) { j.status = 'error'; j.msg = 'Fiş okunamadı. Daha net bir fotoğraf deneyin ya da elle girin.'; j.d = blank(); }
          else {
            const byId = id => id && S.prod.get(id);
            j.d = {
              date: /^\d{4}-\d{2}-\d{2}$/.test(r.date || '') ? r.date : '', time: /^\d{1,2}:\d{2}$/.test(r.time || '') ? r.time.padStart(5, '0') : '',
              payment: r.payment === 'kart' ? 'kart' : r.payment === 'nakit' ? 'nakit' : '', printed: n(r.total) || null,
              lines: r.items.map(it => { const p = byId(it.productId); return { pid: p ? p.id : '', name: p ? p.name : String(it.text || '').slice(0, 60), qty: n(it.qty) || 1, price: n(it.unitPrice) || (p ? p.price : 0) }; }),
            };
            j.status = 'ready';
          }
        } catch (e) {
          console.error(e);
          j.status = 'error'; j.d = blank();
          j.msg = e?.code === 'no_consent' ? 'Fiş okuma için Ayarlar → Hesap bölümünden açık rıza vermeniz gerekiyor. Fişi elle de girebilirsiniz.' : e?.code === 'not_granted' ? 'Fiş okuma servisine erişilemedi. Fişi elle girebilirsiniz.' : e?.code === 'rate_limited' ? 'Çok fazla istek; biraz bekleyip "Tekrar oku"ya basın.' : 'Okuma sırasında hata oluştu.';
          if (e?.code === 'rate_limited' || e?.code === 'not_granted' || e?.code === 'no_consent') { redraw(); break; }
        }
        redraw();
      }
    } finally { busy = false; }
  }
  const blank = () => ({ date: dayKey(new Date()), time: '', payment: '', printed: null, lines: [{ pid: '', name: '', qty: 1, price: 0 }] });

  /* ---------- form verisini topla (yeniden çizmeden önce) ---------- */
  function collect() {
    document.querySelectorAll('#v-fisoku [data-job]').forEach(card => {
      const j = jobs.find(x => x.id === card.dataset.job); if (!j?.d) return;
      const q = s => card.querySelector(s);
      if (!q('.j-date')) return;
      j.d.date = q('.j-date').value; j.d.time = q('.j-time').value; j.d.payment = q('.j-pay').value;
      card.querySelectorAll('[data-l]').forEach(row => {
        const l = j.d.lines[+row.dataset.l]; if (!l) return;
        l.pid = row.querySelector('select').value; l.name = row.querySelector('.l-name').value; l.qty = row.querySelector('.l-qty').value; l.price = row.querySelector('.l-price').value;
      });
    });
  }
  function redraw() { if (App.current !== 'fisoku') return; collect(); App.render(true); }
  const sumOf = d => (d.lines || []).reduce((a, l) => a + n(l.qty) * n(l.price), 0);

  function render(el) {
    const list = products();
    const prodOpts = sel => `<option value="">— menüde yok —</option>` + list.map(p => `<option value="${esc(p.id)}" ${p.id === sel ? 'selected' : ''}>${esc(p.name)}</option>`).join('');
    const ai = sample && canImages;
    el.innerHTML = `
      <div class="view-head">
        <a class="icon-btn" href="#fisler" aria-label="Fişlere dön">←</a><div class="grow"><h1>Fotoğraftan fiş oku</h1><p>Uygulamadan önceki satışları ekleyin; analizlere girer, stoğu etkilemez.</p></div>
        <button class="btn" data-act="manual">Elle gir</button>
      </div>
      <label class="drop ${ai ? '' : 'off'}">
        <input type="file" accept="image/*" multiple id="r-file" ${ai ? '' : 'disabled'}>
        <svg viewBox="0 0 48 48" aria-hidden="true"><path d="M14 6h20v36l-5-3-5 3-5-3-5 3z" /><path d="M19 16h10M19 22h10M19 28h6"/></svg>
        <b>${ai ? 'Fiş fotoğrafı çek ya da seç' : 'Fotoğraftan okuma şu an kullanılamıyor'}</b>
        <span class="muted small">${ai ? 'Birden fazla fiş seçebilirsiniz. Claude okur, siz kontrol edip kaydedersiniz.' : 'Fiş okuma servisi kurulmamış (supabase/README.md). Fişleri "Elle gir" ile ekleyebilirsiniz.'}</span>
      </label>
      ${savedCount ? `<p class="small" style="margin:10px 0 0"><span class="badge ok">${savedCount} fiş kaydedildi</span> <a href="#analiz">Analizde gör →</a></p>` : ''}
      <div class="jobs">${jobs.filter(j => j.status !== 'saved').map(j => {
        if (j.status === 'wait' || j.status === 'reading') return `<div class="job card" data-job="${j.id}">${j.url ? `<img src="${j.url}" alt="Fiş fotoğrafı">` : ''}<div class="job-wait"><div class="spin"></div><p>${j.status === 'reading' ? 'Claude fişi okuyor…' : 'Sırada bekliyor'}</p></div></div>`;
        const d = j.d, sum = sumOf(d), diff = d.printed != null && Math.abs(sum - d.printed) > 0.5;
        return `<div class="job card" data-job="${j.id}">
          ${j.url ? `<img src="${j.url}" alt="Fiş fotoğrafı">` : ''}
          <div class="job-form">
            ${j.status === 'error' ? `<div class="note warn"><span class="grow">${esc(j.msg)}</span>${j.blob && ai ? '<button class="btn sm" data-act="retry">Tekrar oku</button>' : ''}</div>` : ''}
            <div class="row">
              <label class="f"><span>Tarih</span><input class="j-date" type="date" value="${esc(d.date)}" max="${dayKey(new Date())}"></label>
              <label class="f"><span>Saat</span><input class="j-time" type="time" value="${esc(d.time)}"></label>
              <label class="f"><span>Ödeme</span><select class="j-pay"><option value="">Bilinmiyor</option><option value="nakit" ${d.payment === 'nakit' ? 'selected' : ''}>Nakit</option><option value="kart" ${d.payment === 'kart' ? 'selected' : ''}>Kart</option></select></label>
            </div>
            <div class="llist">${d.lines.map((l, i) => `<div class="lrow ${l.pid ? '' : 'nomatch'}" data-l="${i}">
                <select aria-label="Menü ürünü">${prodOpts(l.pid)}</select>
                <input class="l-name" value="${esc(l.name)}" placeholder="Ürün adı" aria-label="Ürün adı">
                <input class="l-qty" type="number" inputmode="decimal" min="0" step="any" value="${esc(l.qty)}" aria-label="Adet">
                <input class="l-price" type="number" inputmode="decimal" min="0" step="any" value="${esc(l.price)}" aria-label="Birim fiyat">
                <button class="icon-btn" data-dl="${i}" aria-label="Satırı sil">✕</button></div>`).join('')}</div>
            <div class="lhead small muted"><span>Menü ürünü · ad · adet · birim fiyat</span><button class="btn sm" data-act="addl">+ Satır</button></div>
            <div class="bill-total"><span>Toplam${d.printed != null ? ` <span class="small ${diff ? 'neg' : 'muted'}">(fişte ${tl(d.printed)}${diff ? ' — farklı, kontrol edin' : ''})</span>` : ''}</span><b class="money j-sum">${tl(sum)}</b></div>
            <p class="small muted" style="margin:0">Menüde eşleşmeyen satırlar (sarı) analizde kendi adıyla görünür, maliyeti 0 sayılır.</p>
            <div class="sheet-foot"><button class="btn ghost" data-act="skip">Atla</button><button class="btn primary" data-act="save">Kaydet</button></div>
          </div></div>`;
      }).join('')}</div>`;

    el.querySelector('#r-file')?.addEventListener('change', async e => {
      const files = [...e.target.files]; e.target.value = '';
      for (const f of files) jobs.unshift({ id: uid('j'), url: URL.createObjectURL(f), blob: await shrink(f), status: 'wait' });
      redraw(); processQueue();
    });
    el.oninput = e => {
      const card = e.target.closest('[data-job]'); if (!card) return;
      collect();
      const j = jobs.find(x => x.id === card.dataset.job);
      if (e.target.tagName === 'SELECT' && e.target.closest('[data-l]')) {
        const l = j.d.lines[+e.target.closest('[data-l]').dataset.l], p = S.prod.get(l.pid);
        if (p) { l.name = p.name; if (!n(l.price)) l.price = p.price; redraw(); return; }
      }
      card.querySelector('.j-sum').textContent = tl(sumOf(j.d));
    };
    el.onclick = async e => {
      const t = e.target.closest('button'); if (!t) return;
      if (t.dataset.act === 'manual') { collect(); jobs.unshift({ id: uid('j'), status: 'ready', d: blank() }); return redraw(); }
      const card = t.closest('[data-job]'); if (!card) return;
      const j = jobs.find(x => x.id === card.dataset.job); collect();
      if (t.dataset.dl) { j.d.lines.splice(+t.dataset.dl, 1); if (!j.d.lines.length) j.d.lines.push({ pid: '', name: '', qty: 1, price: 0 }); return redraw(); }
      switch (t.dataset.act) {
        case 'addl': j.d.lines.push({ pid: '', name: '', qty: 1, price: 0 }); redraw(); break;
        case 'skip': jobs.splice(jobs.indexOf(j), 1); if (j.url) URL.revokeObjectURL(j.url); redraw(); break;
        case 'retry': j.status = 'wait'; redraw(); processQueue(); break;
        case 'save': await saveJob(j, t); break;
      }
    };
  }

  async function saveJob(j, btn) {
    const d = j.d;
    const lines = d.lines.filter(l => (l.pid || String(l.name).trim()) && n(l.qty) > 0);
    if (!d.date) return toast('Fişin tarihini girin');
    if (!lines.length) return toast('En az bir ürün satırı girin');
    const items = lines.map(l => { const p = S.prod.get(l.pid); return { pid: p ? p.id : '', name: p ? p.name : String(l.name).trim(), variant: '', price: n(l.price), cost: p ? Math.round(costOf(p) * 100) / 100 : 0, qty: n(l.qty) }; });
    const total = items.reduce((a, l) => a + l.price * l.qty, 0);
    btn.disabled = true;
    try {
      await Store.addDoc('orders', { ts: parseDay(d.date, d.time || '12:00'), table: null, source: 'fis', historical: true, items, subtotal: total, discount: 0, total, cost: items.reduce((a, l) => a + l.cost * l.qty, 0), payment: d.payment || null });
    } catch (e) { console.error(e); btn.disabled = false; return toast('Kaydedilemedi'); }
    j.status = 'saved'; savedCount++; if (j.url) URL.revokeObjectURL(j.url);
    toast(`${new Date(parseDay(d.date)).toLocaleDateString('tr-TR')} tarihli fiş kaydedildi · ${tl(total)}`);
    redraw();
  }

  App.register('fisoku', { live: false, enter() { if (!sample) initSample(); }, render });
})();
