/* FöyPlus — gün sonu raporu: PDF + WhatsApp ile tek dokunuşla gönderim
 *   settings/main.report  {phones:[{name, phone}] (en fazla 2), auto: kasa kapanınca gönderim ekranı açılsın, staff: çalışan kapatınca da}
 * PDF tarayıcıda çizilir (Türkçe harfler için tuval → JPEG sayfalar → küçük bir PDF yazıcısı; dış kütüphane yok).
 * Paylaşım: telefonda PDF dosyası WhatsApp'a gönderilir (Web Share). Desteklemeyen cihazda PDF indirilir ve
 * kişinin WhatsApp sohbeti numarasıyla, rapor özetiyle açılır.
 */
window.WaReport = (() => {
  const { S, esc, tl, toast, save } = Store;
  const cfg = () => ({ phones: [], auto: true, staff: false, ...(S.settings.report || {}) });
  const norm = v => { let d = String(v || '').replace(/\D/g, ''); if (d.startsWith('90') && d.length === 12) d = d.slice(2); if (d.startsWith('0')) d = d.slice(1); return d.length === 10 ? d : ''; };
  const show = p => p ? `0${p.slice(0, 3)} ${p.slice(3, 6)} ${p.slice(6, 8)} ${p.slice(8)}` : '';
  const people = () => cfg().phones.filter(p => norm(p.phone));
  const day = ts => new Date(ts).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric', weekday: 'long' });
  const hm = ts => new Date(ts).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
  const sign = d => (d > 0 ? '+' : d < 0 ? '−' : '') + tl(Math.abs(d));
  const fileName = rec => { const d = new Date(rec.openedAt), p = n => String(n).padStart(2, '0'); return `gun-sonu-${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}.pdf`; };

  /* ---------- PDF ---------- */
  const W = 1240, H = 1754, M = 80;                                   // A4 @150 dpi
  const C = { esp: '#5b3a26', crema: '#e0a458', ink: '#3b2618', muted: '#7d6656', line: '#e6d8c6', panel: '#f3e9dd', ok: '#5e8c4a', bad: '#c2484e', blue: '#6f8fa6' };
  const F = (w, s) => `${w} ${s}px ${w >= 600 ? '"Bricolage Grotesque", ' : ''}"Figtree", system-ui, -apple-system, "Segoe UI", sans-serif`;

  /* logo (izin verilmeyen ya da açılmayan adreste raporu bozmamak için null döner) */
  const loadImg = url => !url ? Promise.resolve(null) : new Promise(res => {
    const im = new Image(); im.crossOrigin = 'anonymous';
    im.onload = () => res(im); im.onerror = () => res(null); im.src = url; setTimeout(() => res(null), 5000);
  });
  async function draw(rec, sm) {
    try { await document.fonts?.ready; } catch { }
    const pages = []; let cv, x, y;
    const biz = Auth.business?.name || 'FöyPlus';
    const logo = await loadImg(Store.S.settings.brand?.logo);
    const page = () => {
      cv = document.createElement('canvas'); cv.width = W; cv.height = H; x = cv.getContext('2d'); pages.push(cv);
      x.fillStyle = '#fff'; x.fillRect(0, 0, W, H); x.textBaseline = 'alphabetic';
      if (pages.length === 1) {
        x.fillStyle = C.esp; x.fillRect(0, 0, W, 210);
        x.fillStyle = C.crema; x.fillRect(0, 210, W, 8);
        let tx = M;
        if (logo) {   // beyaz zemin üstünde logo, oranı korunarak
          const s = 120, r = Math.min((s - 16) / logo.width, (s - 16) / logo.height), w = logo.width * r, h = logo.height * r;
          x.fillStyle = '#fff'; roundRect(x, M, 45, s, s, 22); x.fill();
          x.drawImage(logo, M + (s - w) / 2, 45 + (s - h) / 2, w, h); tx = M + s + 32;
        }
        x.fillStyle = '#fff'; x.font = F(600, 50); x.fillText(biz, tx, 100);
        x.font = F(400, 30); x.fillStyle = '#e9ddd2'; x.fillText('Gün sonu raporu', tx, 150);
        x.textAlign = 'right'; x.font = F(500, 28); x.fillStyle = '#fff';
        x.fillText(day(rec.openedAt), W - M, 100);
        x.font = F(400, 26); x.fillStyle = '#e9ddd2';
        x.fillText(`${hm(rec.openedAt)} – ${hm(rec.closedAt)} · kapatan ${String(rec.closedBy || '').split('@')[0]}`, W - M, 150);
        x.textAlign = 'left'; y = 280;
      } else {
        x.fillStyle = C.muted; x.font = F(500, 24); x.fillText(`${biz} · Gün sonu raporu · ${day(rec.openedAt)}`, M, 70);
        x.fillStyle = C.line; x.fillRect(M, 90, W - 2 * M, 2); y = 140;
      }
    };
    const need = h => { if (y + h > H - 110) page(); };
    const h2 = t => { need(90); x.fillStyle = C.ink; x.font = F(600, 34); x.fillText(t, M, y + 34); y += 62; };
    const row = (k, v, { bold = false, color = C.ink, size = 28 } = {}) => {
      need(48); x.font = F(bold ? 600 : 400, size); x.fillStyle = bold ? C.ink : C.muted; x.fillText(k, M, y + size);
      x.textAlign = 'right'; x.fillStyle = color; x.font = F(bold ? 600 : 500, size); x.fillText(v, W - M, y + size); x.textAlign = 'left';
      y += size + 18; x.fillStyle = C.line; x.fillRect(M, y - 8, W - 2 * M, 1);
    };
    const clip = (t, max) => { if (x.measureText(t).width <= max) return t; while (t.length > 1 && x.measureText(t + '…').width > max) t = t.slice(0, -1); return t + '…'; };

    page();
    /* KPI kutuları */
    const kpis = [['Ciro', tl(sm.revenue)], ['Fiş', String(sm.count)], ['Ortalama fiş', tl(sm.avg)], ['Nakit', tl(sm.cash)], ['Kart', tl(sm.card)], [sm.other ? 'Online / diğer' : 'İndirim', sm.other ? tl(sm.other) : tl(sm.discount)]];
    const bw = (W - 2 * M - 2 * 24) / 3, bh = 130;
    kpis.forEach(([k, v], i) => {
      const bx = M + (i % 3) * (bw + 24), by = y + Math.floor(i / 3) * (bh + 24);
      x.fillStyle = i === 0 ? C.crema : C.panel; roundRect(x, bx, by, bw, bh, 18); x.fill();
      x.fillStyle = i === 0 ? C.esp : C.muted; x.font = F(500, 24); x.fillText(k, bx + 26, by + 46);
      x.fillStyle = C.ink; x.font = F(600, i === 0 ? 46 : 40); x.fillText(v, bx + 26, by + 104);
    });
    y += 2 * bh + 24 + 56;

    /* kasa */
    h2('Kasa');
    row('Açılış nakdi', tl(rec.openingCash));
    row('Nakit satış', tl(sm.cash));
    row('Para girişi', '+' + tl(sm.inn));
    row('Para çıkışı', '−' + tl(sm.out));
    row('Beklenen nakit', tl(sm.expected), { bold: true });
    row('Sayılan nakit', tl(rec.countedCash), { bold: true });
    const df = sm.diff ?? 0;
    row('Fark', Math.abs(df) < 0.01 ? 'Yok ✓' : sign(df), { bold: true, color: Math.abs(df) < 0.01 ? C.ok : df < 0 ? C.bad : C.blue });
    row('Kasadan alınan · yarına bırakılan', `${tl(rec.takenOut)} · ${tl(rec.leftInDrawer)}`);
    if (rec.closeNote) { need(60); x.fillStyle = C.ink; x.font = F(400, 26); x.fillText(clip('Not: ' + rec.closeNote, W - 2 * M), M, y + 30); y += 56; }
    y += 30;

    /* ürün satışları */
    if (sm.products.length) {
      h2('Ürün satışları');
      const maxQ = Math.max(...sm.products.map(p => p.qty));
      for (const p of sm.products) {
        need(50);
        const name = p.name + (p.variant ? ` (${p.variant})` : '');
        x.fillStyle = C.panel; roundRect(x, M + 470, y + 8, 260, 22, 6); x.fill();
        x.fillStyle = C.crema; roundRect(x, M + 470, y + 8, Math.max(6, 260 * p.qty / maxQ), 22, 6); x.fill();
        x.fillStyle = C.ink; x.font = F(400, 27); x.fillText(clip(name, 450), M, y + 30);
        x.textAlign = 'right'; x.font = F(500, 27); x.fillText(`${Math.round(p.qty * 100) / 100} adet`, W - M - 200, y + 30); x.fillText(tl(p.rev), W - M, y + 30); x.textAlign = 'left';
        y += 48;
      }
      y += 30;
    }

    /* saatlik satış */
    if (sm.hourly.length > 1) {
      h2('Saatlik satış');
      const ch = 220, maxR = Math.max(1, ...sm.hourly.map(h => h.rev)), gap = 10, bwh = Math.min(70, (W - 2 * M - gap * (sm.hourly.length - 1)) / sm.hourly.length);
      need(ch + 60);
      sm.hourly.forEach((h, i) => {
        const bx = M + i * (bwh + gap), bhh = Math.max(3, ch * h.rev / maxR);
        x.fillStyle = C.esp; roundRect(x, bx, y + ch - bhh, bwh, bhh, 6); x.fill();
        x.fillStyle = C.muted; x.font = F(400, 20); x.textAlign = 'center'; x.fillText(String(h.h).padStart(2, '0'), bx + bwh / 2, y + ch + 30); x.textAlign = 'left';
      });
      y += ch + 80;
    }

    /* para hareketleri, azalan stok, açık masalar */
    const mv = (rec.movements || []).filter(m => !m.deletedAt).sort((a, b) => a.ts - b.ts);
    if (mv.length) { h2('Para girişi / çıkışı'); mv.forEach(m => row(`${hm(m.ts)} · ${m.note}`, (m.type === 'in' ? '+' : '−') + tl(m.amount), { color: m.type === 'in' ? C.ok : C.bad, size: 26 })); y += 20; }
    if (rec.lowStock?.length) { h2('Azalan stok'); rec.lowStock.forEach(i => row(i.name, String(i.left), { color: C.bad, size: 26 })); y += 20; }
    if (rec.openTables?.length) { h2('Açık kalan masalar'); rec.openTables.forEach(t => row(`Masa ${t.no}`, tl(t.total), { size: 26 })); }

    /* alt bilgi */
    pages.forEach((p, i) => { const c = p.getContext('2d'); c.fillStyle = C.muted; c.font = F(400, 20); c.fillText(`FöyPlus · ${new Date().toLocaleString('tr-TR')}`, M, H - 50); c.textAlign = 'right'; c.fillText(`${i + 1} / ${pages.length}`, W - M, H - 50); c.textAlign = 'left'; });
    return pages;
  }
  function roundRect(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }

  /* JPEG sayfalardan en küçük geçerli PDF */
  async function toPdf(canvases) {
    const imgs = await Promise.all(canvases.map(c => new Promise(r => c.toBlob(b => b.arrayBuffer().then(a => r(new Uint8Array(a))), 'image/jpeg', 0.86))));
    const enc = new TextEncoder(), parts = [], offs = []; let len = 0;
    const push = d => { const b = typeof d === 'string' ? enc.encode(d) : d; parts.push(b); len += b.length; };
    const obj = (n, body) => { offs[n] = len; push(`${n} 0 obj\n`); body(); push('\nendobj\n'); };
    const n = imgs.length, pw = 595.28, ph = 841.89;
    push('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
    obj(1, () => push('<< /Type /Catalog /Pages 2 0 R >>'));
    obj(2, () => push(`<< /Type /Pages /Count ${n} /Kids [${imgs.map((_, i) => `${3 + i * 3} 0 R`).join(' ')}] >>`));
    imgs.forEach((im, i) => {
      const p = 3 + i * 3, content = `q ${pw} 0 0 ${ph} 0 0 cm /Im${i} Do Q`;
      obj(p, () => push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pw} ${ph}] /Resources << /XObject << /Im${i} ${p + 2} 0 R >> >> /Contents ${p + 1} 0 R >>`));
      obj(p + 1, () => push(`<< /Length ${content.length} >>\nstream\n${content}\nendstream`));
      obj(p + 2, () => { push(`<< /Type /XObject /Subtype /Image /Width ${W} /Height ${H} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${im.length} >>\nstream\n`); push(im); push('\nendstream'); });
    });
    const xref = len, total = 3 + n * 3;
    push(`xref\n0 ${total}\n0000000000 65535 f \n`);
    for (let i = 1; i < total; i++) push(String(offs[i]).padStart(10, '0') + ' 00000 n \n');
    push(`trailer\n<< /Size ${total} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`);
    return new Blob(parts, { type: 'application/pdf' });
  }

  async function pdf(rec, orders) { return toPdf(await draw(rec, Register.summary(rec, orders))); }

  /* ---------- paylaşım ---------- */
  const cache = new Map();                                            // rec.id → Blob
  async function blobFor(rec, orders) { if (!cache.has(rec.id)) cache.set(rec.id, await pdf(rec, orders)); return cache.get(rec.id); }
  function download(blob, name) { const u = URL.createObjectURL(blob); const a = Object.assign(document.createElement('a'), { href: u, download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 3000); }
  const shortText = (rec, sm) => `*${Auth.business?.name || 'FöyPlus'} · Gün sonu raporu*\n${day(rec.openedAt)} · ${hm(rec.openedAt)}–${hm(rec.closedAt)}\nCiro ${tl(sm.revenue)} · ${sm.count} fiş · Nakit ${tl(sm.cash)} · Kart ${tl(sm.card)}${sm.comp?.n ? `\nİkram: ${sm.comp.n} ürün (menü fiyatıyla ${tl(sm.comp.val)})` : ''}\nKasa farkı: ${sm.diff == null || Math.abs(sm.diff) < 0.01 ? 'yok' : sign(sm.diff)}`;

  async function send(rec, orders, person, btn) {
    btn && (btn.disabled = true);
    try {
      const blob = await blobFor(rec, orders), name = fileName(rec), sm = Register.summary(rec, orders);
      const file = new File([blob], name, { type: 'application/pdf' });
      if (navigator.canShare?.({ files: [file] })) {
        try { await navigator.share({ files: [file], title: 'Gün sonu raporu', text: person ? `${person.name || ''} · gün sonu raporu` : 'Gün sonu raporu' }); if (person) toast(`WhatsApp'ta ${person.name || show(norm(person.phone))} kişisini seçin`); }
        catch (e) { if (e?.name !== 'AbortError') throw e; }
      } else {
        download(blob, name);
        if (person) window.open(`https://wa.me/90${norm(person.phone)}?text=${encodeURIComponent(shortText(rec, sm) + '\n\n(PDF rapor ekte)')}`, '_blank', 'noopener');
        toast(person ? 'PDF indirildi · açılan WhatsApp sohbetine ekleyip gönderin' : 'PDF indirildi');
      }
    } catch (e) { console.error(e); toast('PDF hazırlanamadı'); }
    btn && (btn.disabled = false);
  }

  /* kasa kapanınca ya da raporda "Paylaş" ile açılan pencere */
  async function open(rec, orders, { title = 'Gün sonu raporu', intro = '' } = {}) {
    const sm = Register.summary(rec, orders), ps = people();
    const b = App.sheet(title, `
      ${intro}
      <div class="wa-figs"><div><small>Ciro</small><b class="money">${tl(sm.revenue)}</b></div><div><small>Fiş</small><b>${sm.count}</b></div>
        <div><small>Kasa farkı</small><b class="money ${sm.diff != null && Math.abs(sm.diff) >= 0.01 ? (sm.diff < 0 ? 'diff-short' : 'diff-over') : 'diff-ok'}">${sm.diff == null || Math.abs(sm.diff) < 0.01 ? 'Yok ✓' : sign(sm.diff)}</b></div></div>
      ${ps.length ? `<div class="wa-list">${ps.map((p, i) => `<button class="btn wa big" data-wa="${i}"><span class="wa-ico" aria-hidden="true">${WA_ICON}</span><span class="grow">${esc(p.name || 'Kişi ' + (i + 1))}<small>${esc(show(norm(p.phone)))}</small></span><span>PDF gönder</span></button>`).join('')}</div>
        <p class="small muted" style="margin:0">${navigator.canShare ? 'WhatsApp açılınca kişiyi seçip gönderin.' : 'PDF iner ve kişinin WhatsApp sohbeti açılır; PDF\'i sohbete ekleyin.'}</p>`
        : `<p class="note" style="margin:0">Rapor alacak kişiler kayıtlı değil. <a href="#ayarlar" data-close>Ayarlar → Gün sonu raporu</a> bölümünden 1–2 numara ekleyin.</p>`}
      <div class="sheet-foot"><button class="btn" data-pdf>PDF'i indir</button><button class="btn ghost" data-any>Başka uygulamayla paylaş</button><button class="btn primary" data-close>Tamam</button></div>`);
    blobFor(rec, orders).catch(() => { });                             // arka planda hazırla: dokununca beklemesin
    b.onclick = e => {
      const w = e.target.closest('[data-wa]'); if (w) return send(rec, orders, ps[+w.dataset.wa], w);
      if (e.target.closest('[data-pdf]')) return blobFor(rec, orders).then(bl => download(bl, fileName(rec)));
      if (e.target.closest('[data-any]')) return send(rec, orders, null, e.target.closest('button'));
    };
  }

  /* kasa kapanışından sonra: sahip → siparişleri okur; çalışan → (izin varsa) sunucudan o günün fişlerini alır */
  async function afterClose(rec, { owner }) {
    const c = cfg();
    if (!c.auto || !people().length) return false;
    let orders = null;
    try {
      if (owner) orders = await Store.range('orders', rec.openedAt, rec.closedAt + 1);
      else if (c.staff) { const { data, error } = await Auth.client.rpc('register_orders', { p_business: Auth.business.id, p_open: rec.openedAt, p_close: rec.closedAt }); if (error) throw error; orders = data || []; }
      else return false;
    } catch (e) { console.warn(e); toast('Rapor için satışlar okunamadı; sahip Kasa → Geçmiş kapanışlar\'dan gönderebilir'); return false; }
    open(rec, orders, { title: 'Kasa kapatıldı · rapor', intro: '<p class="small muted" style="margin:0">Gün sonu raporu PDF olarak hazır.</p>' });
    return true;
  }

  /* ---------- Ayarlar ---------- */
  function settingsHtml() {
    if (Auth.role === 'staff') return '';
    const c = cfg(), ps = [0, 1].map(i => c.phones[i] || { name: '', phone: '' });
    return `<section class="set" id="s-rapor">
      <div class="set-h"><h2>Gün sonu raporu (WhatsApp)</h2><p>Kasa kapanınca gün sonu raporu PDF olarak hazırlanır; her kişi için bir WhatsApp düğmesi çıkar, tek dokunuşla gönderilir.</p></div>
      <form class="set-form" id="f-rep" novalidate>
        ${ps.map((p, i) => `<div class="row">
          <label class="f" style="flex:1 1 140px"><span>${i ? '2. kişi (isteğe bağlı)' : '1. kişi'} · ad</span><input class="r-name" maxlength="30" value="${esc(p.name)}" placeholder="${i ? 'ör. Ortak' : 'ör. Onur'}"></label>
          <label class="f" style="flex:1 1 180px"><span>WhatsApp numarası</span><input class="r-phone" type="tel" inputmode="tel" value="${esc(p.phone ? show(norm(p.phone)) : '')}" placeholder="05xx xxx xx xx"></label></div>`).join('')}
        <label class="chk"><input type="checkbox" id="r-auto" ${c.auto ? 'checked' : ''}> <span>Kasa kapanınca rapor gönderme ekranı otomatik açılsın</span></label>
        <label class="chk"><input type="checkbox" id="r-staff" ${c.staff ? 'checked' : ''}> <span>Kasayı çalışan kapatınca da rapor gönderilebilsin <small class="muted">(rapor günün cirosunu içerir; çalışan da görür)</small></span></label>
        <p class="auth-err" id="r-err" role="alert"></p>
        <div class="set-actions"><button class="btn primary" type="submit">Kaydet</button><button class="btn" type="button" data-act="rep-test">Son kapanışla dene</button></div>
      </form>
    </section>`;
  }
  function bindSettings(el) {
    const f = el.querySelector('#f-rep'); if (!f) return;
    f.onsubmit = e => {
      e.preventDefault();
      const names = [...f.querySelectorAll('.r-name')].map(i => i.value.trim()), phones = [...f.querySelectorAll('.r-phone')].map(i => i.value.trim());
      const err = f.querySelector('#r-err'); err.textContent = '';
      const list = [];
      for (let i = 0; i < 2; i++) {
        if (!phones[i]) { if (i === 0) return err.textContent = '1. kişinin numarasını girin.'; continue; }
        const p = norm(phones[i]); if (!p) return err.textContent = `${i + 1}. kişinin numarası 10 haneli olmalı (ör. 0532 123 45 67).`;
        list.push({ name: names[i], phone: p });
      }
      save('settings', { ...S.settings, id: 'main', report: { ...cfg(), phones: list, auto: f.querySelector('#r-auto').checked, staff: f.querySelector('#r-staff').checked } });
      toast('Gün sonu raporu ayarları kaydedildi');
    };
  }
  /* Ayarlar'dan deneme: son kapanmış kasayla pencereyi aç */
  async function testLast() {
    try {
      const list = (await Store.range('registers', Date.now() - 90 * 864e5, Date.now() + 864e5)).filter(r => r.id !== 'current' && r.closedAt).sort((a, b) => b.closedAt - a.closedAt);
      if (!list.length) return toast('Henüz kapanmış kasa yok; kasayı bir kez kapatınca deneyebilirsiniz');
      const rec = list[0], orders = await Store.range('orders', rec.openedAt, rec.closedAt + 1);
      open(rec, orders, { title: 'Deneme · son kapanış' });
    } catch (e) { console.warn(e); toast('Kapanışlar okunamadı'); }
  }

  const WA_ICON = '<svg viewBox="0 0 24 24" width="22" height="22"><path fill="currentColor" d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm0 18.2c-1.5 0-3-.4-4.3-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8s-.4-.1-.6.1-.7.8-.8 1-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.3-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.7 11.8 11.8 0 0 0 4.5 4c1.7.7 2.3.8 3.2.6a2.7 2.7 0 0 0 1.8-1.2 2.2 2.2 0 0 0 .1-1.2c0-.1-.2-.2-.4-.3z"/></svg>';

  return { open, afterClose, pdf, settingsHtml, bindSettings, testLast };
})();
