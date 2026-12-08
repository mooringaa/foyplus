/* FöyPlus — giriş sistemi (Supabase Auth)
 * E-posta + şifre. Şifreler Supabase'de bcrypt ile hash'lenerek saklanır, trafik HTTPS ile şifrelenir.
 * Oturum bu tarayıcıda hatırlanır; "Çıkış" ile kapanır. Yeni kullanıcıları yalnızca sahibi
 * Supabase panelinden ekler (kayıt olma kapalı).
 */
window.Auth = (() => {
  const cfg = window.FOY_CONFIG || {};
  const el = () => document.getElementById('auth');
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  let sb = null, started = false;

  const MSG = {
    'Invalid login credentials': 'E-posta ya da şifre hatalı.',
    'Email not confirmed': 'E-posta adresi henüz doğrulanmamış.',
    'Too many requests': 'Çok fazla deneme. Biraz bekleyip tekrar deneyin.',
  };
  const tr = e => MSG[e?.message] || (/rate limit/i.test(e?.message || '') ? MSG['Too many requests'] : /fetch|network/i.test(e?.message || '') ? 'Sunucuya ulaşılamadı. İnternet bağlantınızı kontrol edin.' : (e?.message || 'Bilinmeyen hata'));

  function screen(html) {
    const a = el(); a.hidden = false; a.innerHTML = `<div class="auth-card">
      <div class="auth-brand"><svg class="cup" viewBox="0 0 40 40" aria-hidden="true"><path d="M8 15h20v9a9 9 0 0 1-9 9h-2a9 9 0 0 1-9-9z" fill="currentColor"/><path d="M28 18h3a4 4 0 0 1 0 8h-3" fill="none" stroke="currentColor" stroke-width="3"/><path d="M14 5c-2 3 2 4 0 7M20 5c-2 3 2 4 0 7" fill="none" stroke="var(--crema)" stroke-width="2.4" stroke-linecap="round"/></svg><b>FöyPlus</b></div>
      ${html}</div>`;
    document.getElementById('boot').hidden = true;
    return a;
  }
  const hide = () => { el().hidden = true; el().innerHTML = ''; };

  function loginForm(note = '') {
    const a = screen(`
      <h1>Giriş yap</h1>
      ${note ? `<p class="auth-note">${esc(note)}</p>` : ''}
      <form id="f-login" class="auth-form" novalidate>
        <label class="f"><span>E-posta</span><input id="a-email" type="email" autocomplete="username" inputmode="email" required></label>
        <label class="f"><span>Şifre</span><input id="a-pass" type="password" autocomplete="current-password" required></label>
        <p class="auth-err" id="a-err" role="alert"></p>
        <button class="btn primary big" type="submit">Giriş yap</button>
        <button class="btn ghost sm" type="button" id="a-forgot">Şifremi unuttum</button>
      </form>`);
    const err = a.querySelector('#a-err');
    a.querySelector('#a-email').focus();
    a.querySelector('#f-login').onsubmit = async e => {
      e.preventDefault();
      const email = a.querySelector('#a-email').value.trim(), password = a.querySelector('#a-pass').value;
      if (!email || !password) { err.textContent = 'E-posta ve şifre girin.'; return; }
      const btn = e.submitter || a.querySelector('[type=submit]'); btn.disabled = true; err.textContent = '';
      const { error } = await sb.auth.signInWithPassword({ email, password });
      btn.disabled = false;
      if (error) { err.textContent = tr(error); a.querySelector('#a-pass').select(); }
      // başarılıysa onAuthStateChange devralır
    };
    a.querySelector('#a-forgot').onclick = () => forgotForm(a.querySelector('#a-email').value.trim());
  }

  function forgotForm(email = '') {
    const a = screen(`
      <h1>Şifre sıfırlama</h1>
      <p class="muted">E-posta adresinize bir sıfırlama bağlantısı göndereceğiz.</p>
      <form id="f-forgot" class="auth-form" novalidate>
        <label class="f"><span>E-posta</span><input id="a-email" type="email" autocomplete="username" value="${esc(email)}" required></label>
        <p class="auth-err" id="a-err" role="alert"></p>
        <button class="btn primary big" type="submit">Bağlantı gönder</button>
        <button class="btn ghost sm" type="button" id="a-back">Girişe dön</button>
      </form>`);
    a.querySelector('#a-back').onclick = () => loginForm();
    a.querySelector('#f-forgot').onsubmit = async e => {
      e.preventDefault();
      const em = a.querySelector('#a-email').value.trim(); if (!em) return;
      const { error } = await sb.auth.resetPasswordForEmail(em, { redirectTo: location.origin + location.pathname });
      if (error) a.querySelector('#a-err').textContent = tr(error);
      else loginForm('Bağlantı gönderildi (adres kayıtlıysa). E-postanızı kontrol edin.');
    };
  }

  function newPasswordForm() {
    const a = screen(`
      <h1>Yeni şifre</h1>
      <form id="f-new" class="auth-form" novalidate>
        <label class="f"><span>Yeni şifre (en az 8 karakter)</span><input id="a-p1" type="password" autocomplete="new-password" minlength="8" required></label>
        <label class="f"><span>Yeni şifre (tekrar)</span><input id="a-p2" type="password" autocomplete="new-password" required></label>
        <p class="auth-err" id="a-err" role="alert"></p>
        <button class="btn primary big" type="submit">Şifreyi kaydet</button>
      </form>`);
    a.querySelector('#f-new').onsubmit = async e => {
      e.preventDefault();
      const p1 = a.querySelector('#a-p1').value, p2 = a.querySelector('#a-p2').value, err = a.querySelector('#a-err');
      if (p1.length < 8) return err.textContent = 'Şifre en az 8 karakter olmalı.';
      if (p1 !== p2) return err.textContent = 'Şifreler aynı değil.';
      const { error } = await sb.auth.updateUser({ password: p1 });
      if (error) return err.textContent = tr(error);
      history.replaceState(null, '', location.pathname + '#masalar');
      Store.toast('Şifre güncellendi'); enter();
    };
  }

  function enter() {
    hide();
    if (started) return; started = true;
    Store.init(SupaDB(sb));
  }

  async function start() {
    if (!cfg.url || !cfg.key || !window.supabase?.createClient) {
      screen(`<h1>Kurulum gerekli</h1><p class="muted">${!window.supabase?.createClient ? 'Supabase kütüphanesi yüklenemedi; internet bağlantısını kontrol edin.' : '<code>js/config.js</code> dosyasına Supabase <b>Project URL</b> ve <b>anon key</b> değerlerini girin.'}</p>`);
      return;
    }
    sb = window.supabase.createClient(cfg.url, cfg.key, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });
    window.FOY_SB = sb;
    sb.auth.onAuthStateChange((event, session) => {
      if (event === 'PASSWORD_RECOVERY') return newPasswordForm();
      if (event === 'SIGNED_OUT') return location.reload();
      // Supabase: bu geri çağırmanın içinde başka istek atılmamalı → setTimeout ile ertele
      if (session && (event === 'SIGNED_IN' || event === 'INITIAL_SESSION')) { setUser(session.user); setTimeout(() => { if (!el().querySelector('#f-new')) enter(); }, 0); }
      if (!session && event === 'INITIAL_SESSION') setTimeout(() => loginForm(), 0);
    });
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

  return { start, get client() { return sb; } };
})();
