/* FöyPlus — Ayarlar (#ayarlar)
 * Görünüm (4 tema) · İşletme bilgileri · Masalar · Hesap · Verilerim (indirme) · Tehlikeli alan (silme)
 * İşletme bilgisi düzenleme ve silme yalnızca sahibe (owner) açıktır.
 */
(() => {
  const { S, esc, tl, toast, pad } = Store;
  const TYPES = ['Kafe', 'Kahve dükkânı', 'Pastane', 'Restoran', 'Bar / pub', 'Çay bahçesi', 'Diğer'];
  const COLS = ['ingredients', 'products', 'tables', 'settings', 'orders', 'purchases', 'expenses', 'customers', 'online_orders'];
  const sb = () => Auth.client;
  const isOwner = () => Auth.role === 'owner';
  const err = e => e?.message || 'İşlem tamamlanamadı';

  function render(el) {
    const b = Auth.business || {}, u = Auth.user || {}, T = Theme.THEMES, cur = Theme.current;
    const areas = (S.settings.areas || []).filter(a => a.count > 0);
    el.innerHTML = `
      <div class="view-head"><div class="grow"><h1>Ayarlar</h1><p>${esc(u.email || '')} · ${esc(b.name || '')} · ${isOwner() ? 'Sahip' : 'Çalışan'}</p></div></div>
      <nav class="chips set-nav" aria-label="Ayar bölümleri">
        <input type="search" id="set-q" placeholder="Ayarlarda ara" aria-label="Ayarlarda ara">
        <a href="#s-gorunum">Görünüm</a><a href="#s-uygulama">Uygulama</a><a href="#s-isletme">İşletme</a>${isOwner() ? '<a href="#s-sayfa">Kafe sayfası</a>' : ''}<a href="#s-masalar">Masalar</a><a href="#s-kural">Happy hour</a><a href="#s-sadakat">Sadakat</a><a href="#s-rapor">Gün sonu raporu</a><a href="#s-yorum">Google yorumları</a><a href="#s-qr">QR menü</a><a href="#s-online">Online sipariş</a>${isOwner() ? '<a href="#s-calisan">Çalışanlar</a>' : ''}<a href="#s-hesap">Hesap</a>${isOwner() ? '<a href="#s-veri">Verilerim</a>' : ''}${isOwner() ? '<a href="#s-tehlike">Tehlikeli alan</a>' : ''}
      </nav>

      <section class="set" id="s-gorunum">
        <div class="set-h"><h2>Görünüm</h2><p>Tema bu hesapla açtığınız tüm cihazlarda geçerli olur.</p></div>
        <div class="themes" role="radiogroup" aria-label="Tema">
          ${Object.entries(T).map(([k, t]) => `
          <button type="button" class="theme" role="radio" aria-checked="${cur === k}" data-theme-k="${k}">
            <span class="th-prev" style="background:${t.bg};border-color:${t.dark ? '#ffffff22' : '#00000014'}" aria-hidden="true">
              <i class="th-band" style="background:${t.band}"><b style="background:${t.accent}"></b></i>
              <i class="th-row"><i style="background:${t.panel}"></i><i style="background:${t.panel}"></i><i style="background:${t.accent}"></i></i>
              <i class="th-line" style="background:${t.ink}"></i><i class="th-line s" style="background:${t.ink}"></i>
            </span>
            <b>${esc(t.label)}</b><small>${esc(t.desc)}</small>
          </button>`).join('')}
        </div>
        <p class="small muted" style="margin:10px 0 0">${cur !== 'auto' ? `<button class="linkish" data-act="theme-auto">Cihazın açık/koyu ayarını izle</button>` : 'Şu an cihazınızın açık/koyu ayarı izleniyor.'}</p>
      </section>

      <section class="set" id="s-uygulama">
        <div class="set-h"><h2>Uygulamayı yükle</h2><p>FöyPlus'ı bu cihaza uygulama olarak kurun; kendi simgesiyle, tam ekran açılır.</p></div>
        ${window.Install?.settings() || ''}
        <div class="set-actions"><button class="btn" type="button" data-act="whatsnew">Yenilikler</button><button class="btn" type="button" data-act="keys">Klavye kısayolları</button></div>
      </section>

      <section class="set" id="s-isletme">
        <div class="set-h"><h2>İşletme bilgileri</h2><p>${isOwner() ? 'Adisyonlarda ve raporlarda görünen bilgiler.' : 'Bu bilgileri yalnızca işletme sahibi değiştirebilir.'}</p></div>
        <form class="set-form" id="f-biz" novalidate>
          <div class="row">
            <label class="f" style="flex:2 1 220px"><span>İşletme adı</span><input id="b-name" maxlength="80" value="${esc(b.name || '')}" ${isOwner() ? '' : 'disabled'}></label>
            <label class="f"><span>Tür</span><select id="b-type" ${isOwner() ? '' : 'disabled'}>${TYPES.map(t => `<option ${b.type === t ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
          </div>
          <div class="row">
            <label class="f"><span>Şehir</span><input id="b-city" maxlength="40" value="${esc(b.city || '')}" ${isOwner() ? '' : 'disabled'}></label>
            <label class="f"><span>İlçe</span><input id="b-district" maxlength="40" value="${esc(b.district || '')}" ${isOwner() ? '' : 'disabled'}></label>
          </div>
          ${isOwner() ? '<div class="set-actions"><button class="btn primary" type="submit">Kaydet</button></div>' : ''}
        </form>
        ${isOwner() && window.Media ? `<div class="brand-media">
          ${Media.field('b-logo', S.settings.brand?.logo, { label: 'Logo', hint: 'Üst bantta, QR menüde, müşteri kartında ve gün sonu raporunda görünür. Şeffaf PNG en iyisi.', kind: 'logo' })}
          ${Media.field('b-cover', S.settings.brand?.cover, { label: 'Kapak fotoğrafı', hint: 'QR menünün en üstünde görünür. Kafenin içinden ya da vitrinden yatay bir fotoğraf seçin.', kind: 'kapak' })}
        </div>` : ''}
      </section>

      <section class="set" id="s-masalar">
        <div class="set-h"><h2>Masalar</h2><p>Toplam ${S.settings.tableCount || 0} masa.</p></div>
        <div class="set-list">${(areas.length ? areas : [{ name: 'Masalar', count: S.settings.tableCount || 0 }]).map(a => `<div><span>${esc(a.name)}</span><b>${a.count} masa</b></div>`).join('')}</div>
        <div class="set-actions"><button class="btn" data-act="areas">Masaları düzenle</button></div>
      </section>

      ${window.Rules?.settingsHtml() || ''}
      ${window.CafePage?.settingsHtml() || ''}
      ${window.Loyalty?.settingsHtml() || ''}
      ${window.WaReport?.settingsHtml() || ''}
      ${window.Review?.settingsHtml() || ''}
      ${window.Online?.qrSettingsHtml() || ''}
      ${window.Online?.settingsHtml() || ''}

      ${isOwner() ? `
      <section class="set" id="s-calisan">
        <div class="set-h"><h2>Çalışanlar</h2><p>Her çalışan için ayrı bir davet kodu oluşturun. Kod tek kullanımlıktır ve yalnızca o çalışana aittir; çalışan kayıt olurken bu kodu girer.</p></div>
        <div id="inv-list" class="inv-list"><p class="muted small">Yükleniyor…</p></div>
        <div class="set-actions"><button class="btn primary" data-act="invite">Davet kodu oluştur</button></div>
      </section>` : ''}

      <section class="set" id="s-hesap">
        <div class="set-h"><h2>Hesap</h2><p>Giriş e-postası: <b>${esc(u.email || '')}</b></p></div>
        <form class="set-form" id="f-pass" novalidate>
          <div class="row">
            <label class="f"><span>Yeni şifre</span><input id="p1" type="password" autocomplete="new-password" minlength="8" placeholder="En az 8 karakter"></label>
            <label class="f"><span>Yeni şifre (tekrar)</span><input id="p2" type="password" autocomplete="new-password"></label>
          </div>
          <p class="auth-err" id="p-err" role="alert"></p>
          <div class="set-actions"><button class="btn primary" type="submit">Şifreyi değiştir</button><button class="btn" type="button" data-act="logout">Çıkış yap</button></div>
        </form>
        ${window.Legal ? `<div class="set-legal">
          <p class="small" style="margin:0"><b>Kişisel veriler:</b> <button type="button" class="linkish" data-legal="aydinlatma">KVKK Aydınlatma Metni</button> · <button type="button" class="linkish" data-legal="riza">Açık Rıza Metni</button></p>
          <label class="chk"><input type="checkbox" id="s-riza" ${Legal.hasReceiptConsent(u) ? 'checked' : ''}> <span>Fiş fotoğraflarımın okunması için yurt dışına aktarılmasına açık rıza veriyorum (isteğe bağlı, istediğiniz zaman geri alabilirsiniz).</span></label>
        </div>` : ''}
      </section>

      <section class="set owner-only" id="s-veri">
        <div class="set-h"><h2>Verilerim</h2><p>Verileriniz size aittir; istediğiniz zaman indirebilirsiniz.</p></div>
        <ul class="facts">
          <li>Veriler Supabase'in Frankfurt (AB) sunucusunda saklanır, trafik HTTPS ile şifrelenir.</li>
          <li>Şifreniz düz metin olarak değil, geri çözülemeyen bir hash olarak tutulur; kimse göremez.</li>
          <li>İşletmenizin verisini yalnızca siz ve eklediğiniz çalışanlar görebilir.</li>
        </ul>
        <div class="set-actions">
          <button class="btn" data-act="export-json">Tüm verileri indir (JSON)</button>
          <button class="btn" data-act="export-csv">Fişleri indir (Excel / CSV)</button>
        </div>
      </section>

      ${isOwner() ? `
      <section class="set danger" id="s-tehlike">
        <div class="set-h"><h2>Tehlikeli alan</h2><p>Bu işlemler geri alınamaz. Önce verilerinizi indirmeniz önerilir.</p></div>
        <div class="dz"><div><b>İşletmeyi sil</b><p class="small muted">${esc(b.name || '')} ve tüm masaları, menüsü, stoğu, fişleri silinir. Hesabınız kalır.</p></div><button class="btn danger" data-act="del-biz">İşletmeyi sil</button></div>
        <div class="dz"><div><b>Hesabı sil</b><p class="small muted">Hesabınız ve sahibi olduğunuz tüm işletmeler kalıcı olarak silinir.</p></div><button class="btn danger" data-act="del-acc">Hesabı sil</button></div>
      </section>` : ''}`;
    bind(el);
    if (isOwner()) loadInvites();
  }

  /* ---------- çalışan davet kodları ---------- */
  const fmt = c => c.slice(0, 5) + '-' + c.slice(5);
  const when = t => t ? new Date(t).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
  async function loadInvites() {
    const box = document.getElementById('inv-list'); if (!box) return;
    const { data, error } = await sb().from('invites').select('code,label,created_at,used_email,used_at,revoked_at').eq('business_id', Auth.business.id).order('created_at', { ascending: false });
    if (error) { box.innerHTML = `<p class="auth-err">Davetler okunamadı: ${esc(err(error))}</p>`; return; }
    const list = (data || []).sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
    box.innerHTML = list.length ? list.map(i => {
      const st = i.used_at ? 'used' : i.revoked_at ? 'revoked' : 'wait';
      return `<div class="inv ${st}">
        <div class="inv-who"><b>${esc(i.label)}</b><small>${st === 'used' ? `${esc(i.used_email || '')} · ${when(i.used_at)} katıldı` : st === 'revoked' ? `${when(i.revoked_at)} iptal edildi` : `${when(i.created_at)} oluşturuldu`}</small></div>
        <code class="inv-code">${esc(fmt(i.code))}</code>
        <span class="badge ${st === 'used' ? 'ok' : st === 'wait' ? 'wait' : ''}">${st === 'used' ? 'Katıldı' : st === 'wait' ? 'Bekliyor' : 'İptal'}</span>
        <span class="inv-acts">${st === 'wait' ? `<button class="btn sm" data-copy="${esc(i.code)}">Kopyala</button><button class="btn sm ghost danger" data-revoke="${esc(i.code)}" data-label="${esc(i.label)}">İptal et</button>` : ''}</span>
      </div>`;
    }).join('') : '<div class="empty small">Henüz davet yok.</div>';
  }

  function newInvite() {
    const b = App.sheet('Davet kodu oluştur', `
      <label class="f"><span>Çalışanın adı</span><input id="inv-name" maxlength="60" placeholder="ör. Ahmet" autocomplete="off"></label>
      <p class="small muted" style="margin:0">Ad, kodu kimin kullandığını takip etmeniz içindir. Kod yalnızca bir kez kullanılabilir.</p>
      <p class="auth-err" id="inv-err" role="alert"></p>
      <div class="sheet-foot"><button class="btn" data-close>Vazgeç</button><button class="btn primary" id="inv-go">Kodu oluştur</button></div>`);
    const go = b.querySelector('#inv-go'), inp = b.querySelector('#inv-name');
    inp.onkeydown = e => { if (e.key === 'Enter') go.click(); };
    go.onclick = async () => {
      const label = Onboarding.firstUpper(inp.value);
      if (!label) return b.querySelector('#inv-err').textContent = 'Çalışanın adını girin.';
      go.disabled = true; go.textContent = 'Oluşturuluyor…';
      const { data: code, error } = await sb().rpc('create_invite', { p_business: Auth.business.id, p_label: label });
      if (error || !code) { go.disabled = false; go.textContent = 'Kodu oluştur'; return b.querySelector('#inv-err').textContent = err(error); }
      b.innerHTML = `
        <p style="margin:0"><b>${esc(label)}</b> için davet kodu:</p>
        <div class="inv-big" aria-label="Davet kodu">${esc(fmt(code))}</div>
        <p class="small muted" style="margin:0">Bu kodu yalnızca bu çalışana verin. Çalışan FöyPlus'ta kayıt olduktan sonra "Davet kodum var" seçeneğine bu kodu girerek işletmenize katılır. Kod tek kullanımlıktır.</p>
        <div class="sheet-foot"><button class="btn" id="inv-copy">Kodu kopyala</button><button class="btn primary" data-close>Tamam</button></div>`;
      b.querySelector('#inv-copy').onclick = () => copy(code);
      loadInvites();
    };
  }
  async function copy(code) {
    try { await navigator.clipboard.writeText(fmt(code)); toast('Kod kopyalandı: ' + fmt(code)); }
    catch { toast('Kopyalanamadı; kodu elle yazın: ' + fmt(code)); }
  }
  async function revoke(code, label) {
    if (!await App.ask('Davet iptal edilsin mi?', `${label} için oluşturulan ${fmt(code)} kodu bir daha kullanılamaz.`, 'İptal et', true)) return;
    const { error } = await sb().rpc('revoke_invite', { p_code: code });
    if (error) return toast('İptal edilemedi: ' + err(error));
    toast('Davet iptal edildi'); loadInvites();
  }

  function bind(el) {
    el.querySelectorAll('[data-theme-k]').forEach(btn => btn.onclick = async () => {
      await Theme.set(btn.dataset.themeK); App.render(true); toast(`${Theme.THEMES[btn.dataset.themeK].label} teması`);
    });
    /* ayarlarda ara: eşleşmeyen bölümleri gizle */
    const sq = el.querySelector('#set-q');
    if (sq) sq.oninput = () => {
      const v = sq.value.trim().toLocaleLowerCase('tr'); let any = false;
      el.querySelectorAll('section.set').forEach(sec => { const hit = !v || sec.textContent.toLocaleLowerCase('tr').includes(v); sec.hidden = !hit; any ||= hit; });
      el.querySelectorAll('.set-nav a').forEach(a => { const sec = el.querySelector(a.getAttribute('href')); a.hidden = !!sec?.hidden; });
      let nf = el.querySelector('.set-none'); if (!nf) { nf = Object.assign(document.createElement('p'), { className: 'set-none empty' }); el.append(nf); }
      nf.hidden = any; nf.textContent = `"${sq.value}" ile eşleşen ayar yok.`;
    };
    el.querySelectorAll('.set-nav a').forEach(a => a.onclick = e => { e.preventDefault(); document.querySelector(a.getAttribute('href'))?.scrollIntoView({ behavior: 'smooth', block: 'start' }); });

    window.Rules?.bindSettings(el);
    const setBrand = (k, url) => {
      const old = S.settings.brand?.[k];
      Store.save('settings', { ...S.settings, id: 'main', brand: { ...(S.settings.brand || {}), [k]: url || null } });
      if (old && old !== url) window.Media?.forget(old);
      if (!url) toast(k === 'logo' ? 'Logo kaldırıldı' : 'Kapak fotoğrafı kaldırıldı');
      App.render(true);
    };
    window.Media?.bindField(el, 'b-logo', 'logo', url => setBrand('logo', url));
    window.Media?.bindField(el, 'b-cover', 'kapak', url => setBrand('cover', url));
    window.WaReport?.bindSettings(el);
    window.Review?.bindSettings(el);
    window.Loyalty?.bindSettings(el);
    window.CafePage?.bindSettings(el);
    window.Online?.bindSettings(el);
    window.Online?.bindQrSettings(el);

    el.querySelector('#f-biz').onsubmit = async e => {
      e.preventDefault(); if (!isOwner()) return;
      const q = s => el.querySelector(s);
      const name = Onboarding.firstUpper(q('#b-name').value), city = Onboarding.placeName(q('#b-city').value), district = Onboarding.placeName(q('#b-district').value);
      if (!name) return toast('İşletme adı boş olamaz');
      const btn = e.submitter; btn.disabled = true;
      const { error } = await sb().from('businesses').update({ name, type: q('#b-type').value, city: city || null, district: district || null }).eq('id', Auth.business.id);
      btn.disabled = false;
      if (error) return toast('Kaydedilemedi: ' + err(error));
      Auth.setBusiness({ ...Auth.business, name, type: q('#b-type').value, city, district });
      if (S.settings.businessName !== name) Store.save('settings', { ...S.settings, id: 'main', businessName: name });
      toast('İşletme bilgileri kaydedildi'); App.render(true);
    };

    el.querySelector('#f-pass').onsubmit = async e => {
      e.preventDefault();
      const p1 = el.querySelector('#p1').value, p2 = el.querySelector('#p2').value, out = el.querySelector('#p-err');
      out.textContent = '';
      if (p1.length < 8) return out.textContent = 'Şifre en az 8 karakter olmalı.';
      if (p1 !== p2) return out.textContent = 'Şifreler aynı değil.';
      const btn = e.submitter; btn.disabled = true;
      const { error } = await sb().auth.updateUser({ password: p1 });
      btn.disabled = false;
      if (error) return out.textContent = /reauth|recent/i.test(error.message) ? 'Güvenlik için çıkış yapıp tekrar giriş yaptıktan sonra deneyin.' : err(error);
      el.querySelector('#p1').value = el.querySelector('#p2').value = '';
      toast('Şifre değiştirildi');
    };

    const rz = el.querySelector('#s-riza');
    if (rz) rz.onchange = async () => {
      rz.disabled = true;
      const val = rz.checked ? { version: Legal.VERSION, at: new Date().toISOString(), given: true } : { given: false, withdrawnAt: new Date().toISOString() };
      const { data, error } = await sb().auth.updateUser({ data: { acik_riza_fis: val } });
      rz.disabled = false;
      if (error) { rz.checked = !rz.checked; return toast('Kaydedilemedi'); }
      if (Auth.user) Auth.user.user_metadata = data?.user?.user_metadata || { ...(Auth.user.user_metadata || {}), acik_riza_fis: val };
      toast(rz.checked ? 'Açık rıza kaydedildi' : 'Açık rıza geri alındı');
    };

    el.onclick = e => {
      const lg = e.target.closest('[data-legal]'); if (lg) return Legal.show(lg.dataset.legal);
      const cp = e.target.closest('[data-copy]'); if (cp) return copy(cp.dataset.copy);
      const rv = e.target.closest('[data-revoke]'); if (rv) return revoke(rv.dataset.revoke, rv.dataset.label);
      const a = e.target.closest('[data-act]'); if (!a) return;
      ({ 'theme-auto': async () => { await Theme.set(null); App.render(true); toast('Cihaz ayarı izleniyor'); },
        areas: () => Tables.editAreas(),
        'loy-list': () => { location.hash = '#musteriler'; },
        whatsnew: () => WhatsNew.open(),
        keys: () => Keys.sheet(),
        'loy-miss': () => { location.hash = '#musteriler'; setTimeout(() => document.querySelector('#v-musteriler [data-tab=miss]')?.click(), 400); },
        'qr-print': () => Online.printQr(),
        'rep-test': () => WaReport.testLast(),
        'rev-print': () => Review.printCard(),
        invite: () => newInvite(),
        logout: () => Auth.logout(),
        'export-json': () => exportJson(a),
        'export-csv': () => exportCsv(a),
        'del-biz': () => deleteBusiness(),
        'del-acc': () => deleteAccount(),
      })[a.dataset.act]?.();
    };
  }

  /* ---------- verileri indir ---------- */
  function download(name, text, type) {
    const url = URL.createObjectURL(new Blob([text], { type }));
    const a = Object.assign(document.createElement('a'), { href: url, download: name });
    document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 2000);
  }
  const stamp = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
  const slug = s => String(s || 'isletme').toLocaleLowerCase('tr-TR').replace(/[çğıöşü]/g, c => ({ ç: 'c', ğ: 'g', ı: 'i', ö: 'o', ş: 's', ü: 'u' }[c])).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

  async function exportJson(btn) {
    btn.disabled = true; btn.textContent = 'Hazırlanıyor…';
    try {
      const data = {};
      for (const c of COLS) data[c] = (await S.db.collection(c).get()).docs.map(d => d.data());
      const out = { uygulama: 'FöyPlus', indirildi: new Date().toISOString(), isletme: Auth.business, hesap: Auth.user?.email, veriler: data };
      download(`foyplus-${slug(Auth.business?.name)}-${stamp()}.json`, JSON.stringify(out, null, 2), 'application/json');
      toast('Veriler indirildi');
    } catch (e) { console.error(e); toast('İndirilemedi: ' + err(e)); }
    btn.disabled = false; btn.textContent = 'Tüm verileri indir (JSON)';
  }

  async function exportCsv(btn) {
    btn.disabled = true; btn.textContent = 'Hazırlanıyor…';
    try {
      const orders = (await S.db.collection('orders').get()).docs.map(d => d.data()).sort((a, b) => a.ts - b.ts);
      const cell = v => { const s = String(v ?? ''); return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
      const num = n => (Math.round((+n || 0) * 100) / 100).toString().replace('.', ',');
      const rows = [['Tarih', 'Saat', 'Masa', 'Ürünler', 'Ara toplam', 'İndirim', 'Toplam', 'Maliyet', 'Ödeme', 'Kaynak', 'Sadakat']];
      for (const o of orders) {
        const d = new Date(o.ts);
        rows.push([`${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()}`, `${pad(d.getHours())}:${pad(d.getMinutes())}`, o.table ? 'Masa ' + o.table : '',
          (o.items || []).map(l => `${l.qty}x ${l.name}${l.variant ? ' (' + l.variant + ')' : ''}`).join(', '),
          num(o.subtotal ?? o.total), num(o.discount), num(o.total), num(o.cost), Store.payLabel(o), o.historical ? 'Eski fiş' : o.online ? 'Online: ' + (o.source || '') : 'Masa', o.loyalty ? (o.loyalty.redeemed ? 'Ödül kullandı' : '+' + o.loyalty.earned + ' damga') : '']);
      }
      download(`foyplus-fisler-${slug(Auth.business?.name)}-${stamp()}.csv`, '﻿' + rows.map(r => r.map(cell).join(';')).join('\r\n'), 'text/csv;charset=utf-8');
      toast(`${orders.length} fiş indirildi`);
    } catch (e) { console.error(e); toast('İndirilemedi: ' + err(e)); }
    btn.disabled = false; btn.textContent = 'Fişleri indir (Excel / CSV)';
  }

  /* ---------- silme (yazarak onay) ---------- */
  function confirmTyped(title, text, word, okLabel) {
    return new Promise(res => {
      const b = App.sheet(title, `
        <p style="margin:0">${text}</p>
        <label class="f"><span>Onaylamak için <b>${esc(word)}</b> yazın</span><input id="cf" autocomplete="off" spellcheck="false"></label>
        <p class="auth-err" id="cf-err" role="alert"></p>
        <div class="sheet-foot"><button class="btn" data-close>Vazgeç</button><button class="btn danger" id="cf-ok" disabled>${esc(okLabel)}</button></div>`,
        { onClose: () => res(null) });
      const inp = b.querySelector('#cf'), ok = b.querySelector('#cf-ok');
      inp.oninput = () => ok.disabled = inp.value.trim() !== word;
      ok.onclick = () => res({ value: inp.value.trim(), sheet: b, done: () => { App.closeSheet(); } });
    });
  }

  async function deleteBusiness() {
    const b = Auth.business;
    const r = await confirmTyped('İşletmeyi sil', `<b>${esc(b.name)}</b> işletmesinin tüm masaları, menüsü, stoğu, fişleri ve giderleri kalıcı olarak silinecek. Bu işlem geri alınamaz.`, b.name, 'Kalıcı olarak sil');
    if (!r) return;
    r.sheet.querySelector('#cf-ok').disabled = true;
    const { error } = await sb().rpc('delete_business', { p_business: b.id, p_confirm: r.value });
    if (error) { r.sheet.querySelector('#cf-err').textContent = err(error); r.sheet.querySelector('#cf-ok').disabled = false; return; }
    r.done(); toast('İşletme silindi'); setTimeout(() => location.replace(location.pathname), 700);
  }

  async function deleteAccount() {
    const r = await confirmTyped('Hesabı sil', `Hesabınız (<b>${esc(Auth.user?.email || '')}</b>) ve sahibi olduğunuz tüm işletmeler ile verileri kalıcı olarak silinecek. Bu işlem geri alınamaz.`, 'SİL', 'Hesabımı kalıcı olarak sil');
    if (!r) return;
    r.sheet.querySelector('#cf-ok').disabled = true;
    const { error } = await sb().rpc('delete_account', { p_confirm: r.value });
    if (error) { r.sheet.querySelector('#cf-err').textContent = err(error); r.sheet.querySelector('#cf-ok').disabled = false; return; }
    r.done(); toast('Hesabınız silindi');
    try { await sb().auth.signOut(); } catch { }
    setTimeout(() => location.replace(location.pathname), 700);
  }

  App.register('ayarlar', { live: false, render });
  /* masa alanları başka yerden (Masaları düzenle penceresi, başka cihaz) değişirse özeti tazele;
     form doldurulurken yazılanlar kaybolmasın diye odak bir alandayken yeniden çizme */
  let sig = '';
  Store.on(() => {
    const now = JSON.stringify([S.settings.tableCount, S.settings.areas]);
    if (now === sig) return; const first = !sig; sig = now;
    if (first || App.current !== 'ayarlar' || document.querySelector('#v-ayarlar input:focus, #v-ayarlar select:focus')) return;
    App.render(true);
  });
})();
