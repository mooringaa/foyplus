/* FöyPlus — Sadakat programı (damga kartı)
 * Müşteri telefon numarasıyla tanınır. Seçili kategorilerdeki her ürün 1 damga kazandırır;
 * damga sayısı hedefe ulaşınca bir sonraki hesapta bir ürün bedava olur.
 *   settings/main.loyalty  {enabled, need, cats:[kategori adları] (boşsa tüm menü), cap (ödül üst sınırı ₺, 0 = sınırsız)}
 *   customers/{telefon}    {id, phone, name, stamps, earnedTotal, rewards, visits, spent, firstAt, lastAt, consentAt}
 */
window.Loyalty = (() => {
  const { S, esc, tl, toast, save } = Store;
  const cache = new Map();
  const r2 = x => Math.round(x * 100) / 100;

  const cfg = () => { const c = { enabled: false, need: 9, cats: [], cap: 0, missDays: 30, missOffer: '', ...(S.settings.loyalty || {}) }; c.ref = { enabled: false, inviter: 2, invitee: 1, ...(c.ref || {}) }; return c; };
  /* kişisel kart bağlantısı: tahmin edilemez anahtar; davet kodu: kısa, okunaklı */
  const rnd = (n, abc) => Array.from(crypto.getRandomValues(new Uint8Array(n)), b => abc[b % abc.length]).join('');
  const withKeys = c => c.key && c.ref ? c : { ...c, key: c.key || rnd(20, 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789'), ref: c.ref || rnd(6, '23456789ABCDEFGHJKLMNPQRSTUVWXYZ') };
  const cardUrl = c => location.origin + location.pathname.replace(/[^/]*$/, '') + 'qr.html?b=' + encodeURIComponent(Auth.business?.id || '') + '&k=' + c.key;
  const first = n => String(n || '').trim().split(/\s+/)[0] || '';
  const daysSince = ts => ts ? Math.floor((Date.now() - ts) / 864e5) : 999;
  const on = () => cfg().enabled;
  /* 0532 123 45 67, +90 532…, 532-123… → 5321234567 */
  const normPhone = v => { let d = String(v || '').replace(/\D/g, ''); if (d.startsWith('90') && d.length === 12) d = d.slice(2); if (d.startsWith('0')) d = d.slice(1); return d.length === 10 ? d : ''; };
  const showPhone = p => p ? `0${p.slice(0, 3)} ${p.slice(3, 6)} ${p.slice(6, 8)} ${p.slice(8)}` : '';
  const eligible = l => { const c = cfg(); if (!c.cats.length) return true; const p = S.prod.get(l.pid); return c.cats.includes(p?.cat || 'Diğer'); };
  const ready = cust => cust && (+cust.stamps || 0) >= cfg().need;

  async function find(phone) {
    if (cache.has(phone)) return cache.get(phone);
    const s = await S.db.doc('customers/' + phone).get();
    const c = s.exists ? { ...s.data(), id: phone } : null;
    if (c) cache.set(phone, c);
    return c;
  }

  /* bu ödemede kazanılan damga ve kullanılabilecek ödül */
  function calc(st, lines) {
    const c = cfg(), units = [];
    for (const l of lines) if (eligible(l)) for (let i = 0; i < l.pay; i++) units.push(l);
    const can = ready(st.cust) && units.length > 0;
    const redeem = can && st.redeem;
    let reward = 0, rewardName = '';
    if (can) { const top = units.reduce((a, l) => l.price > a.price ? l : a, units[0]); reward = c.cap > 0 ? Math.min(c.cap, top.price) : top.price; rewardName = top.name; }
    return { earned: Math.max(0, units.length - (redeem ? 1 : 0)), can, redeem, reward: redeem ? r2(reward) : 0, offer: r2(reward), rewardName };
  }

  /* hesap ekranındaki blok */
  function html(st, lines) {
    if (!on()) return '';
    const c = cfg();
    if (!st.cust) {
      return `<div class="loy">
        <div class="loy-h"><b>Sadakat kartı</b><span class="muted small">${c.need + 1}. ürün bedava</span></div>
        <div class="row loy-find"><input id="loy-phone" type="tel" inputmode="tel" placeholder="Müşteri telefonu (05xx…)" value="${esc(st.phone || '')}" autocomplete="off"><button class="btn sm" data-loy="find">Bul</button></div>
        ${st.notFound ? `<div class="loy-new"><p class="small" style="margin:0">${esc(showPhone(st.notFound))} kayıtlı değil. Yeni kart açılsın mı?</p>
          <input id="loy-name" maxlength="40" placeholder="Ad (isteğe bağlı)">
          ${c.ref.enabled ? '<input id="loy-ref" maxlength="8" placeholder="Davet kodu (arkadaşı getirdiyse)" autocapitalize="characters" style="text-transform:uppercase">' : ''}
          <label class="chk small"><input type="checkbox" id="loy-ok"> <span>Müşteri, telefon numarasının sadakat kartı için kaydedilmesini kabul etti.</span></label>
          <button class="btn sm primary" data-loy="create">Kart aç</button></div>` : ''}
        ${st.err ? `<p class="auth-err" style="margin:0">${esc(st.err)}</p>` : ''}
      </div>`;
    }
    const k0 = calc(st, lines), have = +st.cust.stamps || 0;
    const bonus = c.ref.enabled && st.cust.referredBy && !st.cust.refDone ? +c.ref.invitee || 0 : 0;
    const k = { ...k0, earned: k0.earned + bonus };
    const dots = Array.from({ length: c.need }, (_, i) => `<i class="${i < Math.min(have, c.need) ? 'on' : ''}"></i>`).join('');
    return `<div class="loy on">
      <div class="loy-h"><b>${esc(st.cust.name || showPhone(st.cust.phone))}</b><span><button class="linkish small" data-loy="send" title="Müşterinin kendi kartını WhatsApp'tan gönder">Kartı gönder</button> · <button class="linkish small" data-loy="clear">Değiştir</button></span></div>
      ${st.cust.referredBy && !st.cust.refDone && c.ref.enabled ? `<p class="small" style="margin:0">🎁 Davetle geldi: bu alışverişte <b>+${c.ref.invitee}</b> damga hediye, davet eden <b>+${c.ref.inviter}</b>.</p>` : ''}
      <div class="loy-dots" aria-label="${have} / ${c.need} damga">${dots}<span class="small">${have >= c.need ? 'Ödül hazır' : `${have}/${c.need}`}</span></div>
      ${k.can ? `<button class="btn ${k.redeem ? 'ok' : 'crema'} sm loy-gift" data-loy="redeem" aria-pressed="${k.redeem}">${k.redeem ? '✓ Ödül uygulandı' : 'Ödülü kullan'}: 1 ${esc(k.rewardName)} bedava (−${tl(k.offer)})</button>`
        : ready(st.cust) ? '<p class="small muted" style="margin:0">Ödül hazır; bu hesapta kampanyaya dahil ürün yok.</p>' : ''}
      <p class="small muted" style="margin:0">Bu hesapla <b>+${k.earned}</b> damga${k.redeem ? `, ödül sonrası ${have - c.need + k.earned}/${c.need}` : ` → ${Math.min(have + k.earned, 999)}/${c.need}`}</p>
    </div>`;
  }

  async function click(x, st, box, redraw) {
    const a = x.dataset.loy;
    if (a === 'clear') { Object.assign(st, { cust: null, redeem: false, notFound: null, err: '' }); return redraw(); }
    if (a === 'redeem') { st.redeem = !st.redeem; return redraw(); }
    if (a === 'send') return sendCard(cache.get(st.cust.id) || st.cust, 'card');
    if (a === 'find') {
      const raw = box.querySelector('#loy-phone').value, p = normPhone(raw);
      st.phone = raw; st.err = ''; st.notFound = null;
      if (!p) { st.err = 'Telefonu 10 haneli girin (ör. 0532 123 45 67).'; return redraw(); }
      x.disabled = true;
      try { const c = await find(p); if (c) st.cust = c; else st.notFound = p; }
      catch (e) { console.warn(e); st.err = 'Kart sorgulanamadı — internet bağlantısını kontrol edin.'; }
      return redraw();
    }
    if (a === 'create') {
      if (!box.querySelector('#loy-ok').checked) { st.err = 'Kart açmak için müşterinin onayını işaretleyin.'; return redraw(); }
      const now = Date.now(), code = (box.querySelector('#loy-ref')?.value || '').trim().toUpperCase();
      let referredBy = null;
      if (code) {
        x.disabled = true;
        try { const all = await allCustomers(); referredBy = all.find(k => k.ref === code)?.id || null; } catch { }
        if (!referredBy) { st.err = 'Davet kodu bulunamadı. Kontrol edin ya da boş bırakın.'; return redraw(); }
      }
      const c = withKeys({ id: st.notFound, phone: st.notFound, name: box.querySelector('#loy-name').value.trim(), stamps: 0, earnedTotal: 0, rewards: 0, visits: 0, spent: 0, firstAt: now, lastAt: now, consentAt: now, ...(referredBy ? { referredBy } : {}) });
      save('customers', c); cache.set(c.id, c);
      Object.assign(st, { cust: c, notFound: null, err: '' }); toast(referredBy ? `Kart açıldı · ilk alışverişte +${cfg().ref.invitee} damga hediye` : 'Sadakat kartı açıldı');
      return redraw();
    }
  }

  /* hesap alındıktan sonra karta işle */
  function commit(st, k, total) {
    if (!st.cust) return null;
    const c = cfg(), cur = cache.get(st.cust.id) || st.cust;
    const bonus = c.ref.enabled && cur.referredBy && !cur.refDone ? +c.ref.invitee || 0 : 0;
    const next = withKeys({ ...cur, stamps: (+cur.stamps || 0) - (k.redeem ? c.need : 0) + k.earned + bonus, earnedTotal: (+cur.earnedTotal || 0) + k.earned + bonus,
      rewards: (+cur.rewards || 0) + (k.redeem ? 1 : 0), visits: (+cur.visits || 0) + 1, spent: r2((+cur.spent || 0) + total), lastAt: Date.now(),
      ...(cur.referredBy && !cur.refDone && c.ref.enabled ? { refDone: Date.now() } : {}) });
    save('customers', next); cache.set(next.id, next);
    if (bonus) rewardInviter(cur.referredBy, next);
    return { cid: next.id, name: next.name || '', earned: k.earned, redeemed: k.redeem, reward: k.reward, stampsAfter: next.stamps };
  }

  /* davet edene bonus (davet edilenin ilk alışverişinde, bir kez) */
  async function rewardInviter(id, invitee) {
    try {
      const inv = cache.get(id) || await find(id); if (!inv) return;
      const n = { ...inv, stamps: (+inv.stamps || 0) + (+cfg().ref.inviter || 0), earnedTotal: (+inv.earnedTotal || 0) + (+cfg().ref.inviter || 0), referrals: (+inv.referrals || 0) + 1 };
      save('customers', n); cache.set(n.id, n);
      toast(`${inv.name || showPhone(inv.phone)} davet bonusu kazandı: +${cfg().ref.inviter} damga`);
    } catch (e) { console.warn(e); }
  }
  async function allCustomers() { const l = (await S.db.collection('customers').get()).docs.map(d => ({ ...d.data(), id: d.id })); l.forEach(c => cache.set(c.id, c)); return l; }

  /* WhatsApp mesajları: kişisel kart bağlantısı ya da "seni özledik" */
  function message(c, kind) {
    const k = cfg(), biz = Auth.business?.name || 'kafemiz', have = +c.stamps || 0, left = Math.max(0, k.need - have);
    const status = have >= k.need ? 'ödülün hazır, bir sonraki gelişinde 1 ürün bizden!' : `${have}/${k.need} damgan var, ${left} ürün sonra 1'i bedava.`;
    const refLine = k.ref.enabled ? `\nArkadaşını getir: kasada davet kodun *${c.ref}*'i söylesin, ilk alışverişinde o +${k.ref.invitee}, sen +${k.ref.inviter} damga kazanın.` : '';
    if (kind === 'miss') return `Merhaba${first(c.name) ? ' ' + first(c.name) : ''}, seni özledik! ☕${k.missOffer ? '\n' + k.missOffer : ''}\n${biz} sadakat kartında ${status}\nKartın: ${cardUrl(c)}`;
    return `Merhaba${first(c.name) ? ' ' + first(c.name) : ''}! ${biz} sadakat kartın hazır: ${status}\nKartını buradan görebilirsin: ${cardUrl(c)}${refLine}`;
  }
  function sendCard(c, kind = 'card') {
    if (!c) return;
    const n = withKeys(c), stamp = kind === 'miss' ? { missedAt: Date.now() } : { cardSentAt: Date.now() };
    const upd = { ...n, ...stamp };
    save('customers', upd); cache.set(upd.id, upd);
    window.open(`https://wa.me/90${c.phone}?text=${encodeURIComponent(message(n, kind))}`, '_blank', 'noopener');
    return upd;
  }

  /* ---------- Ayarlar bölümü ---------- */
  function settingsHtml() {
    const c = cfg(), cats = [...new Set(Store.products().map(p => p.cat || 'Diğer'))];
    const owner = Auth.role !== 'staff';
    return `<section class="set" id="s-sadakat">
      <div class="set-h"><h2>Sadakat programı</h2><p>Damga kartı: müşteri telefon numarasıyla tanınır, seçtiğiniz ürünlerin her biri 1 damga kazandırır. Hedefe ulaşınca bir ürün bedava.</p></div>
      ${owner ? `<form class="set-form" id="f-loy" novalidate>
        <label class="chk"><input type="checkbox" id="l-on" ${c.enabled ? 'checked' : ''}> <span>Sadakat programı açık</span></label>
        <div class="row">
          <label class="f"><span>Kaç damgada ödül?</span><input id="l-need" type="number" min="2" max="50" inputmode="numeric" value="${c.need}"></label>
          <label class="f"><span>Ödül üst sınırı (₺, 0 = sınırsız)</span><input id="l-cap" type="number" min="0" step="any" inputmode="decimal" value="${c.cap || 0}"></label>
        </div>
        <div class="f"><span>Damga kazandıran kategoriler <small class="muted">(hiçbiri seçili değilse tüm menü)</small></span>
          <div class="chips loy-cats">${cats.map(k => `<label class="chip-chk"><input type="checkbox" value="${esc(k)}" ${c.cats.includes(k) ? 'checked' : ''}><span>${esc(k)}</span></label>`).join('') || '<span class="muted small">Menüde ürün yok.</span>'}</div></div>
        <p class="small muted" style="margin:0">Örnek: 9 damgada ödül → 9 kahve alan müşterinin 10. kahvesi bedava. Ödül, hesaptaki en pahalı kampanya ürünü kadar indirimdir (üst sınırla).</p>
        <div class="sub"><h3>Arkadaşını getir</h3></div>
        <label class="chk"><input type="checkbox" id="l-ref" ${c.ref.enabled ? 'checked' : ''}> <span>Davet kodu açık: yeni müşteri kart açarken arkadaşının kodunu söyler</span></label>
        <div class="row">
          <label class="f"><span>Davet edene bonus damga</span><input id="l-ref-a" type="number" min="0" max="10" inputmode="numeric" value="${c.ref.inviter}"></label>
          <label class="f"><span>Yeni gelene bonus damga</span><input id="l-ref-b" type="number" min="0" max="10" inputmode="numeric" value="${c.ref.invitee}"></label>
        </div>
        <p class="small muted" style="margin:0">Bonuslar yeni müşterinin ilk alışverişi tamamlanınca verilir (sahte kart açılıp bonus toplanamaz).</p>
        <div class="sub"><h3>Seni özledik</h3></div>
        <div class="row">
          <label class="f"><span>Kaç gündür gelmeyenler?</span><input id="l-miss" type="number" min="7" max="365" inputmode="numeric" value="${c.missDays}"></label>
          <label class="f" style="flex:2 1 260px"><span>Mesaja eklenecek teklif (isteğe bağlı)</span><input id="l-offer" maxlength="120" value="${esc(c.missOffer)}" placeholder="ör. Bu hafta kahven %20 indirimli, kasada bu mesajı göster."></label>
        </div>
        <div class="set-actions"><button class="btn primary" type="submit">Kaydet</button><button class="btn" type="button" data-act="loy-list">Müşteri kartları</button><button class="btn" type="button" data-act="loy-miss">Seni özledik listesi</button></div>
      </form>` : `<p class="muted small" style="margin:0">${c.enabled ? `Açık · ${c.need} damgada 1 ürün bedava.` : 'Kapalı.'} Ayarları işletme sahibi değiştirir.</p>`}
    </section>`;
  }
  function bindSettings(el) {
    const f = el.querySelector('#f-loy'); if (!f) return;
    f.onsubmit = e => {
      e.preventDefault();
      const need = Math.round(+f.querySelector('#l-need').value || 0);
      if (need < 2 || need > 50) return toast('Damga sayısı 2 ile 50 arasında olmalı');
      const loyalty = { enabled: f.querySelector('#l-on').checked, need, cap: Math.max(0, +f.querySelector('#l-cap').value || 0),
        cats: [...f.querySelectorAll('.loy-cats input:checked')].map(i => i.value),
        ref: { enabled: f.querySelector('#l-ref').checked, inviter: Math.max(0, Math.min(10, Math.round(+f.querySelector('#l-ref-a').value || 0))), invitee: Math.max(0, Math.min(10, Math.round(+f.querySelector('#l-ref-b').value || 0))) },
        missDays: Math.max(7, Math.min(365, Math.round(+f.querySelector('#l-miss').value || 30))), missOffer: f.querySelector('#l-offer').value.trim() };
      save('settings', { ...S.settings, id: 'main', loyalty });
      toast(loyalty.enabled ? `Sadakat programı açık · ${need} damgada ödül` : 'Sadakat programı kapalı');
    };
  }

  /* sahip: müşteri kartları listesi */
  let listTab = 'all';
  async function listSheet(tab) {
    const b = App.sheet('Müşteri kartları', '<p class="muted">Yükleniyor…</p>', { wide: true });
    return listInto(b, tab);
  }
  /* müşteri listesi: Ayarlar'daki pencerede ya da Müşteriler sayfasında (page=true) */
  async function listInto(b, tab, page = false) {
    if (tab) listTab = tab;
    if (!b.innerHTML.trim()) b.innerHTML = '<p class="muted">Yükleniyor…</p>';
    let list = [];
    try { list = await allCustomers(); }
    catch (e) { b.innerHTML = '<div class="empty">Kartlar okunamadı. Bağlantıyı kontrol edin.</div>'; return; }
    const k = cfg(), need = k.need, refs = id => list.filter(x => x.referredBy === id).length;
    const miss = list.filter(c => daysSince(c.lastAt) >= k.missDays && (+c.visits || 0) > 0), rdy = list.filter(ready);
    const shown = (listTab === 'miss' ? miss : listTab === 'ready' ? rdy : list).slice().sort((a, b) => listTab === 'miss' ? (b.visits || 0) - (a.visits || 0) : (b.lastAt || 0) - (a.lastAt || 0));
    const when = t => t ? new Date(t).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' }) : '';
    b.innerHTML = list.length ? `
      <div class="cu-bar"><div class="seg" role="group" aria-label="Liste"><button data-tab="all" aria-pressed="${listTab === 'all'}">Tümü (${list.length})</button><button data-tab="ready" aria-pressed="${listTab === 'ready'}">Ödülü hazır (${rdy.length})</button><button data-tab="miss" aria-pressed="${listTab === 'miss'}">${k.missDays}+ gündür gelmeyen (${miss.length})</button></div>
        <input type="search" class="cu-q" placeholder="İsim ya da telefon ara" aria-label="Müşteri ara"></div>
      <p class="small muted" style="margin:0">${listTab === 'miss'
        ? `En sadıkları üstte. "Hatırlat" müşterinin WhatsApp sohbetini hazır mesajla açar${k.missOffer ? ` (teklif: ${esc(k.missOffer)})` : ''}; teklifi Ayarlar → Sadakat'ten değiştirebilirsiniz.`
        : `${list.filter(ready).length} müşterinin ödülü hazır · ${list.reduce((a, c) => a + (+c.rewards || 0), 0)} ödül verildi${k.ref.enabled ? ` · davetle gelen ${list.filter(c => c.referredBy).length} müşteri` : ''}`}</p>
      ${shown.length ? `<table class="stack"><thead><tr><th>Müşteri</th><th class="r">Damga</th><th class="r">Ziyaret</th><th class="r">Harcama</th><th>Son gelişi</th><th></th></tr></thead><tbody>
      ${shown.map(c => `<tr data-s="${esc(((c.name || '') + ' ' + (c.phone || '') + ' ' + showPhone(c.phone)).toLocaleLowerCase('tr'))}"><td><b>${esc(c.name || '—')}</b><div class="small muted num">${esc(showPhone(c.phone))}${c.ref && k.ref.enabled ? ` · kod ${esc(c.ref)}` : ''}${refs(c.id) ? ` · <b>${refs(c.id)} kişi getirdi</b>` : ''}</div></td>
        <td class="r num">${+c.stamps || 0}/${need}${ready(c) ? ' <span class="badge ok">Ödül</span>' : ''}</td>
        <td class="r num">${+c.visits || 0}</td><td class="r money">${tl(c.spent)}</td>
        <td class="small">${c.lastAt ? `${when(c.lastAt)}<div class="muted">${daysSince(c.lastAt)} gün önce</div>` : ''}</td>
        <td class="r nowrap">${listTab === 'miss'
          ? `<button class="btn sm ${c.missedAt && daysSince(c.missedAt) < k.missDays ? '' : 'primary'}" data-miss="${esc(c.id)}">${c.missedAt && daysSince(c.missedAt) < k.missDays ? `✓ ${when(c.missedAt)}` : 'Hatırlat'}</button>`
          : `<button class="btn sm" data-card="${esc(c.id)}" title="Kartını WhatsApp'tan gönder">${c.cardSentAt ? '✓ Kart' : 'Kartı gönder'}</button> ${window.Review?.url() ? `<button class="btn sm" data-rev="${esc(c.id)}" title="WhatsApp'tan Google yorumu rica et">${c.reviewAskedAt ? '✓ Yorum' : 'Yorum iste'}</button> ` : ''}<button class="btn sm ghost danger" data-del="${esc(c.id)}" aria-label="Kartı sil">Sil</button>`}</td></tr>`).join('')}
      </tbody></table>` : `<div class="empty small">${listTab === 'miss' ? `${k.missDays} gündür gelmeyen müşteri yok 🎉` : 'Kart yok.'}</div>`}
      <p class="small muted" style="margin:0">Müşteri kartının silinmesini isterse (KVKK) buradan silebilirsiniz.</p>` : '<div class="empty">Henüz kart yok. Hesap alırken müşterinin telefonunu girerek kart açabilirsiniz.</div>';
    const q = b.querySelector('.cu-q');
    if (q) q.oninput = () => { const v = q.value.trim().toLocaleLowerCase('tr').replace(/\s+/g, ''); b.querySelectorAll('tr[data-s]').forEach(r => r.hidden = !!v && !r.dataset.s.replace(/\s+/g, '').includes(v)); };
    b.onclick = async e => {
      const t = e.target.closest('[data-tab]'); if (t) return listInto(b, t.dataset.tab, page);
      const cd = e.target.closest('[data-card]'); if (cd) { sendCard(cache.get(cd.dataset.card), 'card'); cd.textContent = '✓ Kart'; return; }
      const ms = e.target.closest('[data-miss]'); if (ms) { sendCard(cache.get(ms.dataset.miss), 'miss'); ms.textContent = '✓ Bugün'; ms.classList.remove('primary'); return; }
      const rv = e.target.closest('[data-rev]');
      if (rv) { const c = cache.get(rv.dataset.rev); if (c && Review.ask(c)) { cache.set(c.id, { ...c, reviewAskedAt: Date.now() }); rv.textContent = '✓ Yorum'; } return; }
      const d = e.target.closest('[data-del]'); if (!d) return;
      const c = cache.get(d.dataset.del);
      if (!await App.ask('Kart silinsin mi?', `${c?.name || showPhone(c?.phone)} kartı ve damgaları silinecek.`, 'Sil', true)) return;
      Store.remove('customers', d.dataset.del); cache.delete(d.dataset.del); toast('Kart silindi'); listInto(b, null, page);
    };
  }
  /* Masalar/Ayarlar için: hatırlatılacak müşteri sayısı (yalnızca önbellekteki kartlardan) */
  const missCount = () => { const k = cfg(); return [...cache.values()].filter(c => daysSince(c.lastAt) >= k.missDays && (+c.visits || 0) > 0 && !(c.missedAt && daysSince(c.missedAt) < k.missDays)).length; };

  /* iptal edilen fişin damgalarını geri al (ödül kullanıldıysa geri ver) */
  async function reverse(o) {
    const L = o?.loyalty; if (!L?.cid) return false;
    try {
      const c = cache.get(L.cid) || await find(L.cid); if (!c) return false;
      const n = { ...c, stamps: Math.max(0, (+c.stamps || 0) - (+L.earned || 0) + (L.redeemed ? cfg().need : 0)), rewards: Math.max(0, (+c.rewards || 0) - (L.redeemed ? 1 : 0)),
        visits: Math.max(0, (+c.visits || 0) - 1), spent: Math.max(0, r2((+c.spent || 0) - (+o.total || 0))), earnedTotal: Math.max(0, (+c.earnedTotal || 0) - (+L.earned || 0)) };
      save('customers', n); cache.set(n.id, n); return true;
    } catch (e) { console.warn(e); return false; }
  }

  return { on, cfg, html, click, calc, commit, settingsHtml, bindSettings, listSheet, listInto, reverse, normPhone, showPhone, sendCard, missCount };
})();
