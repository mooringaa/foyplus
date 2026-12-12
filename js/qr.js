/* FöyPlus — QR menü (müşteri sayfası, giriş gerektirmez)
 * Adres: qr.html?b=<işletme kimliği>&m=<masa no>
 * Menüyü public_menu() ile okur; QR sipariş açıksa sepeti qr_order() ile gönderir.
 * Sipariş kafedeki FöyPlus'ta Paket ekranına düşer, personel onaylayınca masanın adisyonuna eklenir.
 */
(() => {
  const cfg = window.FOY_CONFIG || {}, q = new URLSearchParams(location.search);
  const bid = q.get('b') || '', table = parseInt(q.get('m'), 10) || null, key = q.get('k') || '';
  let card = null;
  const sb = cfg.url && cfg.key && window.supabase?.createClient
    ? window.supabase.createClient(cfg.url, cfg.key, { auth: { persistSession: false, autoRefreshToken: false } })
    : window.DemoSupabase?.();
  const $ = s => document.querySelector(s);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const nf = new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 2 });
  const tl = n => '₺' + nf.format(Math.round((+n || 0) * 100) / 100);
  let menu = null, cat = '';
  const cart = new Map();                     // pid|variant → {pid,name,variant,price,qty,note}
  const canOrder = () => menu?.order && table && table <= (menu.tables || 0);
  const cartCount = () => [...cart.values()].reduce((a, l) => a + l.qty, 0);
  const cartTotal = () => [...cart.values()].reduce((a, l) => a + l.price * l.qty, 0);

  let toastT;
  function toast(m) { const t = $('#q-toast'); t.textContent = m; t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 2400); }

  async function load() {
    if (!bid || !sb) return fail('Bu QR kod geçersiz.', 'Lütfen garsona sorun.');
    if (key) { try { const r = await sb.rpc('loyalty_card', { p_business: bid, p_key: key }); card = r.data || null; } catch { } }
    const { data, error } = await sb.rpc('public_menu', { p_business: bid });
    if ((error || !data) && card) { brand(card.logo); menu = { name: card.biz, products: [], tables: 0 }; $('#q-name').textContent = card.biz; document.title = `${card.biz} · Kartım`; $('#q-main').innerHTML = cardHtml(); afterCard(); return; }
    if (error) return fail('Menü şu an açılamadı.', 'İnternet bağlantınızı kontrol edip sayfayı yenileyin.');
    if (!data) return fail('Menü kapalı.', 'Lütfen garsondan menü isteyin.');
    menu = data;
    brand(menu.logo);
    document.title = `${menu.name} · Menü`;
    $('#q-name').textContent = menu.name;
    $('#q-table').textContent = table ? `Masa ${table}` : '';
    render();
  }
  /* logo üst bantta (yalnızca https adresleri; demo modunda data: da olur) */
  const okUrl = u => /^(https:|data:image\/)/.test(String(u || ''));
  function brand(logo) {
    if (!okUrl(logo) || document.querySelector('.q-logo')) return;
    document.querySelector('.q-brand')?.insertAdjacentHTML('afterbegin', `<img class="q-logo" src="${esc(logo)}" alt="">`);
  }
  const ic = c => window.Art ? window.Art.catIcon(c) : '';
  function fail(h, p) { $('#q-main').innerHTML = `<div class="q-empty"><h2>${esc(h)}</h2><p>${esc(p)}</p></div>`; }

  const listOf = (p, v) => (+p.price || 0) + (+(p.variants || []).find(x => x.name === v)?.priceDelta || 0);
  /* happy hour (sunucu da aynı kuralla hesaplar; burada yalnızca gösterim) */
  const toMin = s => { const [h, m] = String(s || '0:0').split(':').map(Number); return (h || 0) * 60 + (m || 0); };
  function happy(p) {
    const at = new Date(), dow = (at.getDay() + 6) % 7 + 1, now = at.getHours() * 60 + at.getMinutes();
    return (menu.happy || []).find(r => r.on !== false && +r.pct > 0 && (!r.days?.length || r.days.includes(dow))
      && (() => { const a = toMin(r.from), b = toMin(r.to); return a <= b ? now >= a && now < b : now >= a || now < b; })()
      && (!r.cats?.length || r.cats.includes(p.cat))) || null;
  }
  const priceOf = (p, v) => { const l = listOf(p, v), r = happy(p); return r ? Math.round(l * (100 - +r.pct)) / 100 : l; };
  const qtyOf = pid => [...cart.values()].filter(l => l.pid === pid).reduce((a, l) => a + l.qty, 0);

  function render() {
    const cats = [...new Set(menu.products.map(p => p.cat))];
    const groups = cats.filter(c => !cat || c === cat).map(c => ({ c, ps: menu.products.filter(p => p.cat === c) }));
    $('#q-main').innerHTML = `
      ${okUrl(menu.cover) ? `<div class="q-cover"><img src="${esc(menu.cover)}" alt="${esc(menu.name)}"></div>` : ''}
      ${cardHtml()}
      ${menu.welcome ? `<p class="q-welcome">${esc(menu.welcome)}</p>` : ''}
      ${(() => { const r = menu.products.map(happy).find(Boolean); return r ? `<p class="q-happy"><b>${esc(r.name || 'Happy hour')}</b> · ${r.cats?.length ? esc(r.cats.join(', ')) : 'tüm menüde'} %${esc(r.pct)} indirim · ${esc(r.to)}'a kadar</p>` : ''; })()}
      ${!canOrder() && menu.order && !table ? '<p class="q-info">Sipariş vermek için masanızdaki QR kodu okutun.</p>' : ''}
      ${cats.length > 1 ? `<nav class="q-cats"><button aria-pressed="${!cat}" data-cat="">Tümü</button>${cats.map(c => `<button aria-pressed="${cat === c}" data-cat="${esc(c)}">${ic(c)}${esc(c)}</button>`).join('')}</nav>` : ''}
      ${groups.map(g => `<section class="q-grp"><h2><span class="q-gic">${ic(g.c)}</span>${esc(g.c)}</h2>
        ${g.ps.map(p => { const hp = happy(p); return `<article class="q-item ${p.out ? 'out' : ''} ${okUrl(p.img) ? 'has-img' : ''}">
          ${okUrl(p.img) ? `<img class="q-img" src="${esc(p.img)}" alt="" loading="lazy">` : ''}
          <div class="q-info-col"><b>${esc(p.name)}</b>${p.desc ? `<small>${esc(p.desc)}</small>` : ''}${window.Allergens ? Allergens.badges(p, esc) : ''}
            ${p.variants.length ? `<div class="q-vars">${p.variants.map(v => `<span>${esc(v.name)}${v.priceDelta ? ` ${v.priceDelta > 0 ? '+' : ''}${tl(v.priceDelta)}` : ''}</span>`).join('')}</div>` : ''}</div>
          <div class="q-right">${p.out ? '<span class="q-out">Tükendi</span>' : `<span class="q-price">${hp ? `<s>${tl(p.price)}</s> ` : ''}${tl(priceOf(p, ''))}</span>`}
            ${canOrder() && !p.out ? `<button class="q-add" data-add="${esc(p.id)}" aria-label="${esc(p.name)} ekle">${qtyOf(p.id) ? `<i>${qtyOf(p.id)}</i>` : '+'}</button>` : ''}</div>
        </article>`; }).join('')}</section>`).join('') || '<div class="q-empty"><p>Menüde ürün yok.</p></div>'}
      ${reviewCard()}
      <p class="q-foot">Fiyatlara KDV dahildir.${menu.products.some(p => (p.allergens || []).length) ? '<br>Alerjen bilgisi işletme tarafından verilir. Alerjiniz ya da gıda intoleransınız varsa sipariş vermeden önce lütfen personele danışın.' : ''}</p>`;
    bar(); afterCard();
  }

  /* müşterinin kendi sadakat kartı (kişisel bağlantı ?k=) */
  function cardHtml() {
    if (!card) return key ? '<p class="q-info">Kart bulunamadı ya da sadakat programı kapalı.</p>' : '';
    const have = card.stamps, need = card.need, ready = have >= need, left = Math.max(0, need - have);
    const dots = Array.from({ length: need }, (_, i) => `<i class="${i < Math.min(have, need) ? 'on' : ''}">${i === need - 1 ? '🎁' : ''}</i>`).join('');
    return `<section class="q-card">
      ${okUrl(card.logo) ? `<img class="q-card-logo" src="${esc(card.logo)}" alt="">` : ''}
      <div class="q-card-h"><span>Sadakat kartı</span><b>${esc(card.name ? 'Merhaba ' + card.name : card.biz)}</b></div>
      <div class="q-dots">${dots}</div>
      <div class="q-code" aria-live="polite"><small>Kasada bu kodu söyle</small><b id="q-code">····</b><span class="q-code-bar"><i id="q-code-t"></i></span></div>
      <p class="q-card-msg">${ready ? '🎉 <b>Ödülün hazır!</b> Kasada kodunu söyle, 1 ürün bizden.' : `<b>${have}/${need}</b> damga · ${left} ${card.cats?.length ? card.cats.join('/').toLocaleLowerCase('tr') : 'ürün'} sonra 1'i bedava`}</p>
      <p class="q-small" style="margin:0">${card.visits} ziyaret${card.rewards ? ` · ${card.rewards} ödül kazandın` : ''}</p>
      ${card.ref ? `<div class="q-ref"><div><small>Arkadaşını getir</small><b>${esc(card.ref)}</b><span class="q-small">Arkadaşın kasada bu kodu söylesin: ilk alışverişinde o <b>+${card.invitee}</b>, sen <b>+${card.inviter}</b> damga kazanın.${card.refs ? ` Şimdiye kadar ${card.refs} arkadaşını getirdin!` : ''}</span></div>
        <button class="q-btn primary q-share" data-share>Davet et</button></div>` : ''}
      <details class="q-priv"><summary>Kişisel verilerim</summary>
        <label class="q-mkt"><input type="checkbox" id="q-mkt" ${card.mkt ? 'checked' : ''}> <span>Kampanya ve fırsat mesajları (WhatsApp) almak istiyorum</span></label>
        <p class="q-small">İstediğin zaman buradan kapatabilirsin. Onay vermesen de kartını aynen kullanırsın.</p>
        <div class="q-kvkk">${window.Kvkk ? Kvkk.text(card.kvkk || {}, card.biz) : ''}</div>
        <button class="q-btn q-forget" data-forget>Kartımı ve verilerimi sil</button>
      </details>
    </section>`;
  }
  /* kart kodu: her dakika değişir (KVKK İlke Kararı 2026/266, kasada doğrulama) */
  let codeT;
  async function tickCode() {
    const el = document.getElementById('q-code'); if (!el || !window.Kvkk || !key) return;
    try { el.textContent = await Kvkk.current(key); } catch (e) { el.textContent = '—'; }
    const t = document.getElementById('q-code-t'); if (t) t.style.width = (Kvkk.secondsLeft() / 60 * 100) + '%';
    clearTimeout(codeT); codeT = setTimeout(tickCode, 1000);
  }
  function afterCard() {
    if (!card) return;
    tickCode();
    const m = document.getElementById('q-mkt'); if (m) m.onchange = () => setMkt(m.checked);
  }
  async function setMkt(on) {
    const r = await sb.rpc('loyalty_pref', { p_business: bid, p_key: key, p_mkt: on });
    if (r.error || !r.data) { alert('Kaydedilemedi, tekrar deneyin.'); $('#q-mkt').checked = !on; return; }
    card.mkt = on; toast(on ? 'Kampanya mesajlarına onay verdin' : 'Kampanya mesajları kapatıldı');
  }
  async function forget() {
    if (!confirm('Sadakat kartın, damgaların ve telefon numaran silinecek. Bu geri alınamaz. Emin misin?')) return;
    const r = await sb.rpc('loyalty_forget', { p_business: bid, p_key: key });
    if (r.error || !r.data) return alert('Silinemedi, tekrar deneyin ya da işletmeye başvurun.');
    card = null; history.replaceState(null, '', location.pathname + '?b=' + encodeURIComponent(bid)); render(); toast('Kartın ve verilerin silindi');
  }
  async function shareInvite() {
    const menuUrl = location.origin + location.pathname + '?b=' + encodeURIComponent(bid);
    const text = `${card.biz}'e gel! Kasada davet kodum ${card.ref}'yi söyle, ilk alışverişinde +${card.invitee} damga kazan ☕\nMenü: ${menuUrl}`;
    if (navigator.share) { try { await navigator.share({ text }); return; } catch (e) { if (e?.name === 'AbortError') return; } }
    window.open('https://wa.me/?text=' + encodeURIComponent(text), '_blank', 'noopener');
  }

  const STAR = '<span class="q-stars" aria-hidden="true">★★★★★</span>';
  function reviewCard() {
    if (!menu.review) return '';
    return `<a class="q-review" href="${esc(menu.review)}" target="_blank" rel="noopener">${STAR}<span><b>Bizi beğendiniz mi?</b><small>Google'da birkaç kelimeyle değerlendirin</small></span><span class="q-go">›</span></a>`;
  }

  function bar() {
    const b = $('#q-bar'), n = cartCount();
    b.hidden = !canOrder() || !n;
    if (!b.hidden) b.innerHTML = `<button class="q-bar-btn" data-cart><span>Sepet · ${n} ürün</span><b>${tl(cartTotal())}</b></button>`;
  }

  /* ---------- alt pencere ---------- */
  function sheet(html) { $('#q-sheet-body').innerHTML = html; $('#q-sheet').hidden = false; document.body.style.overflow = 'hidden'; return $('#q-sheet-body'); }
  function close() { $('#q-sheet').hidden = true; document.body.style.overflow = ''; }

  function add(pid) {
    const p = menu.products.find(x => x.id === pid); if (!p || p.out) return;
    if (!p.variants.length) return put(p, '');
    const b = sheet(`<h3>${esc(p.name)}</h3><div class="q-pick">${[{ name: '' }, ...p.variants].map(v => `<button data-v="${esc(v.name)}"><span>${esc(v.name || 'Standart')}</span><b>${tl(priceOf(p, v.name))}</b></button>`).join('')}</div>
      <button class="q-btn ghost" data-close>Vazgeç</button>`);
    b.onclick = e => { const x = e.target.closest('[data-v]'); if (x) { put(p, x.dataset.v); close(); } };
  }
  function put(p, v) {
    const k = p.id + '|' + v, l = cart.get(k) || { pid: p.id, name: p.name, variant: v, price: priceOf(p, v), qty: 0, note: '' };
    if (l.qty >= 20) return; l.qty++; cart.set(k, l);
    toast(`${p.name}${v ? ' · ' + v : ''} sepete eklendi`); render();
  }

  function cartSheet() {
    const lines = [...cart.entries()];
    if (!lines.length) return close();
    const b = sheet(`<h3>Masa ${table} · Sepet</h3>
      <div class="q-lines">${lines.map(([k, l]) => `<div class="q-line">
        <div class="q-l-top"><span><b>${esc(l.name)}</b>${l.variant ? ` <small>${esc(l.variant)}</small>` : ''}</span>
          <div class="q-qty"><button data-q="-1" data-k="${esc(k)}" aria-label="Azalt">−</button><span>${l.qty}</span><button data-q="1" data-k="${esc(k)}" aria-label="Artır">+</button></div>
          <b class="q-sum">${tl(l.price * l.qty)}</b></div>
        <input class="q-note" data-k="${esc(k)}" maxlength="80" placeholder="Not (ör. şekersiz)" value="${esc(l.note)}"></div>`).join('')}</div>
      <label class="q-f"><span>Siparişe not</span><input id="q-gnote" maxlength="160" placeholder="ör. hepsi birlikte gelsin"></label>
      <div class="q-total"><span>Toplam</span><b>${tl(cartTotal())}</b></div>
      <p class="q-small">Siparişiniz garsonun onayından sonra hazırlanır. Ödemeyi masada yaparsınız.</p>
      <button class="q-btn primary" id="q-send">Siparişi gönder</button>
      <button class="q-btn ghost" data-close>Menüye dön</button>`);
    b.oninput = e => { const k = e.target.dataset.k; if (k && cart.has(k)) cart.get(k).note = e.target.value; };
    b.onclick = async e => {
      const x = e.target.closest('button'); if (!x) return;
      if (x.dataset.q) { const l = cart.get(x.dataset.k); l.qty = Math.min(20, l.qty + +x.dataset.q); if (l.qty <= 0) cart.delete(x.dataset.k); render(); return cartSheet(); }
      if (x.id === 'q-send') send(x, b.querySelector('#q-gnote').value.trim());
    };
  }

  async function send(btn, note) {
    btn.disabled = true; btn.textContent = 'Gönderiliyor…';
    const items = [...cart.values()].map(l => ({ pid: l.pid, variant: l.variant, qty: l.qty, note: l.note.trim() }));
    const { data, error } = await sb.rpc('qr_order', { p_business: bid, p_table: table, p_items: items, p_note: note || null });
    if (error) {
      btn.disabled = false; btn.textContent = 'Siparişi gönder';
      return toast(/sık/.test(error.message) ? 'Çok sık sipariş gönderildi; lütfen garsona seslenin.' : /kapalı/.test(error.message) ? 'Masadan sipariş şu an kapalı; lütfen garsona seslenin.' : 'Sipariş gönderilemedi. Tekrar deneyin.');
    }
    cart.clear(); render();
    sheet(`<div class="q-done"><div class="q-check">✓</div><h3>Siparişiniz alındı</h3>
      <p>Masa ${table} · Sipariş no <b>${esc(data?.code || '')}</b></p><p class="q-small">Garsonumuz onaylayınca hazırlanacak. Afiyet olsun!</p>${reviewCard()}
      <button class="q-btn primary" data-close>Tamam</button></div>`);
  }

  document.addEventListener('click', e => {
    if (e.target.closest('[data-close]')) return close();
    const c = e.target.closest('[data-cat]'); if (c && !c.closest('.q-sheet')) { cat = c.dataset.cat; render(); window.scrollTo({ top: 0 }); return; }
    const a = e.target.closest('[data-add]'); if (a) return add(a.dataset.add);
    if (e.target.closest('[data-cart]')) return cartSheet();
    if (e.target.closest('[data-share]')) return shareInvite();
    if (e.target.closest('[data-forget]')) return forget();
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
  load();
})();
