/* FöyPlus — otomatik gün sonu raporu (Telegram) — Ayarlar bölümü
 * Bot anahtarı tarayıcıda yalnızca sahibin girdiği anda kullanılır (sohbeti bulmak için) ve sunucuya kaydedilir;
 * sonra kimse okuyamaz. Kasa kapanınca rapor veritabanından gönderilir (bkz. schema.sql → "Otomatik gün sonu raporu").
 */
window.DayReport = (() => {
  const { esc, toast } = Store;
  let status = null, loading = false, chats = [];
  const sb = () => Auth.client, bid = () => Auth.business?.id;
  const owner = () => Auth.role !== 'staff';
  const errText = e => Auth.client?.demo ? 'Prototip modunda kullanılamaz; Supabase bağlıyken çalışır.' : /function .* does not exist|PGRST202|Could not find the function/i.test(e?.message || '') ? 'Sunucu tarafı henüz kurulmamış (schema.sql).' : e?.message || 'Hata';

  async function load() {
    if (loading || !owner()) return; loading = true;
    const { data, error } = await sb().rpc('report_channel_status', { p_business: bid() });
    loading = false; status = error ? { error: errText(error) } : data || { configured: false };
    if (App.current === 'ayarlar') App.render(true);
  }

  function settingsHtml() {
    if (!owner()) return '';
    if (!status && !loading) setTimeout(load, 0);
    const st = status || {};
    return `<section class="set" id="s-rapor">
      <div class="set-h"><h2>Otomatik gün sonu raporu</h2><p>Kasa kapanınca gün sonu raporu (ciro, nakit/kart, kasa farkı, en çok satanlar, azalan stok) Telegram'dan size gelir. Kasayı çalışan kapatsa da gelir.</p></div>
      ${!status ? '<p class="muted small" style="margin:0">Yükleniyor…</p>'
        : st.error ? `<p class="note warn" style="margin:0">${esc(st.error)}</p>`
        : st.configured ? `
        <div class="set-list"><div><span>Durum</span><b>${st.enabled ? '✓ Açık' : 'Kapalı'}</b></div><div><span>Sohbet</span><b>${esc(st.chat_title || st.chat_id)}</b></div>${st.last ? `<div><span>Son gönderim</span><b>${new Date(st.last).toLocaleString('tr-TR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</b></div>` : ''}</div>
        <div class="set-actions"><button class="btn primary" data-dr="test">Deneme raporu gönder</button><button class="btn" data-dr="toggle">${st.enabled ? 'Duraklat' : 'Aç'}</button><button class="btn" data-dr="edit">Sohbeti değiştir</button><button class="btn ghost danger" data-dr="del">Kaldır</button></div>
        <p class="small muted" id="dr-msg" style="margin:0"></p>`
        : setupHtml()}
    </section>`;
  }
  function setupHtml() {
    return `<ol class="dr-steps small">
        <li>Telegram'da <b>@BotFather</b>'ı açın, <code>/newbot</code> yazın, bota bir ad verin. Size bir <b>bot anahtarı</b> (token) verir.</li>
        <li>Oluşan botu açıp <b>Başlat</b>'a basın ve bir mesaj yazın (ör. "merhaba"). Raporu bir gruba istiyorsanız botu gruba ekleyip grupta bir mesaj yazın.</li>
        <li>Anahtarı aşağıya yapıştırıp <b>Sohbeti bul</b>'a basın, sohbeti seçip kaydedin.</li>
      </ol>
      <form class="set-form" id="f-dr" novalidate autocomplete="off">
        <label class="f"><span>Bot anahtarı</span><input id="dr-token" type="password" autocomplete="off" spellcheck="false" placeholder="123456789:AA…"></label>
        <div class="set-actions"><button type="button" class="btn" data-dr="find">Sohbeti bul</button></div>
        <label class="f"><span>Sohbet</span><select id="dr-chat">${chats.length ? chats.map(c => `<option value="${esc(c.id)}">${esc(c.title)}</option>`).join('') : '<option value="">Önce "Sohbeti bul"a basın</option>'}</select></label>
        <details class="small"><summary>Sohbet kimliğini elle gir</summary><input id="dr-chat-manual" inputmode="numeric" placeholder="ör. 123456789 ya da -100…" style="margin-top:6px"></details>
        <p class="auth-err" id="dr-err" role="alert"></p>
        <div class="set-actions"><button class="btn primary" type="submit">Kaydet</button>${status?.configured ? '<button type="button" class="btn" data-dr="cancel">Vazgeç</button>' : ''}</div>
      </form>`;
  }

  async function findChats(el) {
    const token = el.querySelector('#dr-token').value.trim(), err = el.querySelector('#dr-err');
    err.textContent = '';
    if (!/^\d{5,}:[\w-]{30,}$/.test(token)) return err.textContent = 'Bot anahtarı biçimi hatalı (ör. 123456789:AA…).';
    try {
      const r = await fetch(`https://api.telegram.org/bot${token}/getUpdates`).then(x => x.json());
      if (!r.ok) return err.textContent = 'Telegram anahtarı kabul etmedi. Anahtarı kontrol edin.';
      const m = new Map();
      for (const u of r.result || []) { const c = (u.message || u.channel_post || u.my_chat_member)?.chat; if (c) m.set(String(c.id), { id: String(c.id), title: c.title || [c.first_name, c.last_name].filter(Boolean).join(' ') || c.username || String(c.id) }); }
      chats = [...m.values()];
      if (!chats.length) return err.textContent = 'Sohbet bulunamadı. Bota bir mesaj yazıp tekrar deneyin.';
      const sel = el.querySelector('#dr-chat'); sel.innerHTML = chats.map(c => `<option value="${esc(c.id)}">${esc(c.title)}</option>`).join('');
      toast(`${chats.length} sohbet bulundu`);
    } catch { err.textContent = 'Telegram\'a ulaşılamadı. Sohbet kimliğini elle girebilirsiniz.'; }
  }

  async function saveCh(el) {
    const token = el.querySelector('#dr-token').value.trim(), err = el.querySelector('#dr-err');
    const manual = el.querySelector('#dr-chat-manual').value.trim(), chat = manual || el.querySelector('#dr-chat').value;
    const title = manual ? manual : chats.find(c => c.id === chat)?.title || null;
    if (!chat) return err.textContent = 'Sohbet seçin.';
    const { error } = await sb().rpc('set_report_channel', { p_business: bid(), p_token: token, p_chat: chat, p_title: title, p_enabled: true });
    if (error) return err.textContent = errText(error);
    status = null; chats = []; toast('Gün sonu raporu bağlandı'); load();
  }

  async function test(el) {
    const msg = el.querySelector('#dr-msg'); msg.textContent = 'Gönderiliyor…';
    const { data: id, error } = await sb().rpc('report_test', { p_business: bid() });
    if (error || !id) return msg.textContent = error ? errText(error) : 'Gönderilemedi (kanal kapalı olabilir).';
    for (let i = 0; i < 6; i++) {
      await new Promise(r => setTimeout(r, 1500));
      const { data } = await sb().rpc('report_test_result', { p_business: bid(), p_id: id });
      if (data && !data.pending) {
        msg.textContent = data.status === 200 ? '✓ Telegram\'a gönderildi.' : `Telegram hatası (${data.status || data.error || '?'}): ${/chat not found/i.test(data.content || '') ? 'sohbet bulunamadı; bota mesaj yazdığınızdan emin olun.' : (data.content || '').slice(0, 120)}`;
        return;
      }
    }
    msg.textContent = 'Gönderildi; birkaç saniye içinde gelmezse sohbeti kontrol edin.';
  }

  function bindSettings(el) {
    const f = el.querySelector('#f-dr'); if (f) f.onsubmit = e => { e.preventDefault(); saveCh(el); };
    el.querySelector('#s-rapor')?.addEventListener('click', async e => {
      const a = e.target.closest('[data-dr]')?.dataset.dr; if (!a) return;
      if (a === 'find') return findChats(el);
      if (a === 'test') return test(el);
      if (a === 'edit') { status = { ...status, configured: false, editing: true }; return App.render(true); }
      if (a === 'cancel') { status = null; return load(); }
      if (a === 'toggle') {
        const { error } = await sb().rpc('set_report_channel', { p_business: bid(), p_token: '', p_chat: status.chat_id, p_title: status.chat_title, p_enabled: !status.enabled });
        if (error) return toast(errText(error)); status = null; return load();
      }
      if (a === 'del') {
        if (!await App.ask('Gün sonu raporu kaldırılsın mı?', 'Bot anahtarı sunucudan silinir; raporlar artık gönderilmez.', 'Kaldır', true)) return;
        const { error } = await sb().rpc('delete_report_channel', { p_business: bid() });
        if (error) return toast(errText(error)); status = null; load();
      }
    });
  }
  return { settingsHtml, bindSettings };
})();
