/* FöyPlus — giriş ve kayıt (Supabase Auth)
 * Açılışta giriş ekranı: "Giriş yap" ve "Kayıt ol" sekmeleri.
 * Şifreler Supabase'de bcrypt ile hash'lenir (prototip modunda SHA-256), trafik HTTPS.
 * Kayıttan sonra kullanıcının işletmesi yoksa kurulum sihirbazı (onboarding.js) açılır.
 */
window.Auth = (() => {
  const cfg = window.FOY_CONFIG || {};
  const el = () => document.getElementById('auth');
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  let sb = null, started = false, user = null, business = null, role = null, busy = false;

  const MSG = {
    'Invalid login credentials': 'E-posta ya da şifre hatalı.',
    'Email not confirmed': 'E-posta adresiniz henüz doğrulanmadı. Gelen kutunuzdaki bağlantıya tıklayın.',
    'User already registered': 'Bu e-posta ile zaten bir hesap var. Giriş yapmayı deneyin.',
    'Password should be at least 8 characters': 'Şifre en az 8 karakter olmalı.',
    'Signups not allowed for this instance': 'Şu anda yeni kayıt alınmıyor.',
  };
  const tr = e => {
    const m = e?.message || '';
    return MSG[m] || (/rate limit|too many/i.test(m) ? 'Çok fazla deneme. Biraz bekleyip tekrar deneyin.'
      : /fetch|network/i.test(m) ? 'Sunucuya ulaşılamadı. İnternet bağlantınızı kontrol edin.'
      : /weak|pwned|leaked/i.test(m) ? 'Bu şifre çok zayıf ya da sızdırılmış bir şifre. Başka bir şifre seçin.'
      : m || 'Bilinmeyen hata');
  };
  const cup = '<svg class="cup" viewBox="0 0 40 40" aria-hidden="true"><path d="M8 15h20v9a9 9 0 0 1-9 9h-2a9 9 0 0 1-9-9z" fill="currentColor"/><path d="M28 18h3a4 4 0 0 1 0 8h-3" fill="none" stroke="currentColor" stroke-width="3"/><path d="M14 5c-2 3 2 4 0 7M20 5c-2 3 2 4 0 7" fill="none" stroke="var(--crema)" stroke-width="2.4" stroke-linecap="round"/></svg>';

  /* ortak ekran kabuğu: solda tanıtım bandı, sağda kart */
  function screen(html, { wide = false } = {}) {
    const a = el(); a.hidden = false;
    a.innerHTML = `
      <div class="auth-side">
        <div class="auth-brand light">${cup}<b>FöyPlus</b></div>
        <p class="auth-pitch">Kafeniz için adisyon, stok ve kârlılık — telefonda ve bilgisayarda aynı anda.</p>
        <ul class="auth-points"><li>Masaya +1 ile sipariş</li><li>Reçeteden otomatik stok düşümü</li><li>Hangi ürün ne kazandırdı, tek ekranda</li></ul>
      </div>
      <div class="auth-main"><div class="auth-card ${wide ? 'wide' : ''}">
        <div class="auth-brand mobile-only">${cup}<b>FöyPlus</b></div>
        ${sb?.demo ? '<p class="demo-flag">Prototip modu — veriler yalnızca bu tarayıcıda saklanır.</p>' : ''}
        ${html}
        ${user ? `<p class="auth-out small muted">${esc(user.email)} olarak giriş yapıldı · <button type="button" class="linkish" id="a-signout">Çıkış yap</button></p>` : ''}</div></div>`;
    document.getElementById('boot').hidden = true;
    a.querySelector('#a-signout')?.addEventListener('click', () => sb.auth.signOut());
    return a.querySelector('.auth-card');
  }
  const hide = () => { el().hidden = true; el().innerHTML = ''; };

  /* ---------- giriş / kayıt ---------- */
  function entry(mode = 'login', note = '') {
    const c = screen(`
      <div class="auth-tabs" role="tablist">
        <button role="tab" aria-selected="${mode === 'login'}" data-mode="login">Giriş yap</button>
        <button role="tab" aria-selected="${mode === 'signup'}" data-mode="signup">Kayıt ol</button>
      </div>
      ${note ? `<p class="auth-note">${esc(note)}</p>` : ''}
      ${mode === 'login' ? `
      <form id="f-auth" class="auth-form" novalidate>
        <label class="f"><span>E-posta</span><input id="a-email" type="email" autocomplete="username" inputmode="email" required></label>
        <label class="f"><span>Şifre</span><div class="pw"><input id="a-pass" type="password" autocomplete="current-password" required><button type="button" class="pw-eye" aria-label="Şifreyi göster">Göster</button></div></label>
        <p class="auth-err" id="a-err" role="alert"></p>
        <button class="btn primary big" type="submit">Giriş yap</button>
        <button class="btn ghost sm" type="button" id="a-forgot">Şifremi unuttum</button>
      </form>` : `
      <form id="f-auth" class="auth-form" novalidate>
        <label class="f"><span>E-posta</span><input id="a-email" type="email" autocomplete="email" inputmode="email" required></label>
        <label class="f"><span>Şifre</span><div class="pw"><input id="a-pass" type="password" autocomplete="new-password" minlength="8" required><button type="button" class="pw-eye" aria-label="Şifreyi göster">Göster</button></div></label>
        <div class="meter" aria-hidden="true"><i id="a-meter"></i></div>
        <p class="small muted" id="a-hint" style="margin:-6px 0 0">En az 8 karakter; harf ve rakam karışık olsun.</p>
        <label class="f"><span>Şifre (tekrar)</span><input id="a-pass2" type="password" autocomplete="new-password" required></label>
        ${window.Legal?.signupBoxes() || ''}
        <p class="auth-err" id="a-err" role="alert"></p>
        <button class="btn primary big" type="submit">Hesap oluştur</button>
        <p class="small muted" style="margin:0;text-align:center">Kayıttan sonra işletmenizi birkaç adımda kuracağız.</p>
      </form>`}`);
    const q = s => c.querySelector(s), err = q('#a-err');
    c.querySelectorAll('[data-mode]').forEach(b => b.onclick = () => entry(b.dataset.mode));
    c.querySelectorAll('[data-legal]').forEach(b => b.onclick = e => { e.preventDefault(); Legal.show(b.dataset.legal); });
    c.querySelectorAll('.pw-eye').forEach(b => b.onclick = () => { const i = b.previousElementSibling; const show = i.type === 'password'; i.type = show ? 'text' : 'password'; b.textContent = show ? 'Gizle' : 'Göster'; b.setAttribute('aria-label', show ? 'Şifreyi gizle' : 'Şifreyi göster'); });
    q('#a-email').focus();
    if (mode === 'signup') q('#a-pass').oninput = () => {
      const p = q('#a-pass').value; let s = 0;
      if (p.length >= 8) s++; if (p.length >= 12) s++; if (/[a-zçğıöşü]/i.test(p) && /\d/.test(p)) s++; if (/[^a-z0-9çğıöşü]/i.test(p)) s++;
      const m = q('#a-meter'); m.style.width = (p ? Math.max(12, s * 25) : 0) + '%'; m.dataset.s = s;
      q('#a-hint').textContent = !p ? 'En az 8 karakter; harf ve rakam karışık olsun.' : p.length < 8 ? `${8 - p.length} karakter daha` : ['Zayıf', 'Zayıf', 'İdare eder', 'İyi', 'Güçlü'][s];
    };
    if (mode === 'login') q('#a-forgot').onclick = () => forgot(q('#a-email').value.trim());
    q('#f-auth').onsubmit = async e => {
      e.preventDefault(); if (busy) return;
      const email = q('#a-email').value.trim(), password = q('#a-pass').value;
      err.textContent = '';
      if (!/^\S+@\S+\.\S+$/.test(email)) return err.textContent = 'Geçerli bir e-posta adresi girin.';
      if (!password) return err.textContent = 'Şifrenizi girin.';
      if (mode === 'signup') {
        if (password.length < 8) return err.textContent = 'Şifre en az 8 karakter olmalı.';
        if (password !== q('#a-pass2').value) return err.textContent = 'Şifreler aynı değil.';
        if (window.Legal && !q('#a-kvkk').checked) return err.textContent = 'Devam etmek için KVKK Aydınlatma Metni\'ni okuyup kutuyu işaretleyin.';
      }
      const btn = q('[type=submit]'); btn.disabled = true; busy = true;
      const { data, error } = mode === 'login'
        ? await sb.auth.signInWithPassword({ email, password })
        : await sb.auth.signUp({ email, password, options: { emailRedirectTo: location.origin + location.pathname, data: window.Legal ? Legal.consentMeta(q('#a-riza').checked) : {} } });
      btn.disabled = false; busy = false;
      if (error) { err.textContent = tr(error); return; }
      if (mode === 'signup' && !data?.session) verifySent(email);   // e-posta doğrulaması açıksa
      // oturum açıldıysa onAuthStateChange devralır
    };
  }

  function verifySent(email) {
    const c = screen(`
      <div class="done-ic" aria-hidden="true">✉</div>
      <h1>E-postanızı doğrulayın</h1>
      <p class="muted"><b>${esc(email)}</b> adresine bir doğrulama bağlantısı gönderdik. Bağlantıya tıklayınca buraya döner ve işletmenizi kurmaya başlarsınız.</p>
      <button class="btn ghost" id="a-back">Giriş ekranına dön</button>`);
    c.querySelector('#a-back').onclick = () => entry('login');
  }

  function forgot(email = '') {
    const c = screen(`
      <h1>Şifre sıfırlama</h1>
      <p class="muted">E-posta adresinize bir sıfırlama bağlantısı göndereceğiz.</p>
      <form id="f-forgot" class="auth-form" novalidate>
        <label class="f"><span>E-posta</span><input id="a-email" type="email" autocomplete="username" value="${esc(email)}" required></label>
        <p class="auth-err" id="a-err" role="alert"></p>
        <button class="btn primary big" type="submit">Bağlantı gönder</button>
        <button class="btn ghost sm" type="button" id="a-back">Girişe dön</button>
      </form>`);
    c.querySelector('#a-back').onclick = () => entry('login');
    c.querySelector('#f-forgot').onsubmit = async e => {
      e.preventDefault();
      const em = c.querySelector('#a-email').value.trim(); if (!em) return;
      const { error } = await sb.auth.resetPasswordForEmail(em, { redirectTo: location.origin + location.pathname });
      if (error) c.querySelector('#a-err').textContent = tr(error);
      else entry('login', 'Adres kayıtlıysa sıfırlama bağlantısı gönderildi. E-postanızı kontrol edin.');
    };
  }

  function newPassword() {
    const c = screen(`
      <h1>Yeni şifre</h1>
      <form id="f-new" class="auth-form" novalidate>
        <label class="f"><span>Yeni şifre (en az 8 karakter)</span><input id="a-p1" type="password" autocomplete="new-password" minlength="8" required></label>
        <label class="f"><span>Yeni şifre (tekrar)</span><input id="a-p2" type="password" autocomplete="new-password" required></label>
        <p class="auth-err" id="a-err" role="alert"></p>
        <button class="btn primary big" type="submit">Şifreyi kaydet</button>
      </form>`);
    c.querySelector('#f-new').onsubmit = async e => {
      e.preventDefault();
      const p1 = c.querySelector('#a-p1').value, p2 = c.querySelector('#a-p2').value, err = c.querySelector('#a-err');
      if (p1.length < 8) return err.textContent = 'Şifre en az 8 karakter olmalı.';
      if (p1 !== p2) return err.textContent = 'Şifreler aynı değil.';
      const { error } = await sb.auth.updateUser({ password: p1 });
      if (error) return err.textContent = tr(error);
      history.replaceState(null, '', location.pathname + '#masalar');
      Store.toast('Şifre güncellendi'); afterLogin(user);
    };
  }

  /* ---------- oturum açıldıktan sonra: işletmesi var mı? ---------- */
  async function afterLogin(u) {
    user = u; setUser(u); window.Theme?.fromUser(u);
    screen('<div class="boot" style="padding:30px 0"><div class="spin"></div><p>Hesabınız hazırlanıyor…</p></div>');
    const { data: mem, error } = await sb.from('members').select('business_id,role').eq('user_id', u.id);
    if (error) return screen(`<h1>Bağlantı sorunu</h1><p class="muted">${esc(tr(error))}</p><button class="btn primary" onclick="location.reload()">Tekrar dene</button>`);
    if (!mem?.length) return Onboarding.start({ sb, user: u, screen, done: (bid, own, r = 'owner') => { role = r; openBusiness(bid, r === 'staff' ? false : own ? 'own' : 'sample'); } });
    role = mem[0].role;
    openBusiness(mem[0].business_id, false);
  }

  async function openBusiness(bid, fresh) {
    const { data: b } = await sb.from('businesses').select('id,name,type,city,district').eq('id', bid).maybeSingle();
    setBusiness(b || { id: bid, name: 'İşletmem' });
    document.body.classList.toggle('is-staff', role === 'staff');
    hide();
    App.route();                                   // çalışan yetkisiz bir sayfadaysa Masalar'a döner
    if (!started) { started = true; Store.init(SupaDB(sb, bid)); }
    if (fresh) setTimeout(() => Store.toast(fresh === 'own' ? 'Menünüz boş: "+ Yeni ürün" ile ilk ürününüzü ekleyin.' : `${business.name} hazır. Örnek fiyatları Menü'den düzeltebilirsiniz.`), 400);
  }

  async function start() {
    const real = cfg.url && cfg.key && window.supabase?.createClient;
    sb = real ? window.supabase.createClient(cfg.url, cfg.key, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } }) : window.DemoSupabase();
    window.FOY_SB = sb;
    if (sb.demo) document.body.classList.add('is-demo');
    sb.auth.onAuthStateChange((event, session) => {
      // Supabase: bu geri çağırmanın içinde başka istek atılmamalı → setTimeout ile ertele
      if (event === 'PASSWORD_RECOVERY') return setTimeout(newPassword, 0);
      if (event === 'SIGNED_OUT') return location.reload();
      if (session && (event === 'SIGNED_IN' || event === 'INITIAL_SESSION')) {
        if (user?.id === session.user.id) return;               // token yenilemesi vb.
        user = session.user;
        setTimeout(() => afterLogin(session.user), 0);
      }
      if (!session && event === 'INITIAL_SESSION') setTimeout(() => entry(location.hash === '#kayit' ? 'signup' : 'login'), 0);
    });
  }

  function setBusiness(b) {
    business = b;
    const sub = document.getElementById('today');
    if (sub) sub.textContent = b.name;
    document.title = `${b.name} · FöyPlus`;
  }

  function setUser(u) {
    const b = document.getElementById('logout'); if (!b) return;
    b.hidden = false; b.title = `${u.email} — çıkış yap`;
  }
  async function logout() {
    if (!await App.ask('Çıkış yapılsın mı?', 'Bu cihazda tekrar giriş yapmanız gerekecek.', 'Çıkış yap')) return;
    await sb.auth.signOut();
  }
  document.addEventListener('click', e => { if (e.target.closest('#logout')) logout(); });
  window.addEventListener('foy:user', e => { user = e.detail; });

  return { start, logout, setBusiness, get client() { return sb; }, get business() { return business; }, get user() { return user; }, get role() { return role; } };
})();
