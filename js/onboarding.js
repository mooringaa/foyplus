/* FöyPlus — kurulum sihirbazı (kayıttan sonra, işletmesi olmayan kullanıcıya)
 * 1) İşletme adı  2) İşletme bilgileri (tür, şehir, ilçe, oturma alanı)  3) Masa sayısı
 * 4) Menü: örnek menüyle başla ya da kendi menünü gir  → create_business() (+ örnek menü yazılır)
 * Kişisel bilgi istenmez. Yarım kalan taslak bu tarayıcıda saklanır; sayfa yenilense de kaldığı yerden devam eder.
 */
window.Onboarding = (() => {
  const TYPES = ['Kafe', 'Kahve dükkânı', 'Pastane', 'Restoran', 'Bar / pub', 'Çay bahçesi', 'Diğer'];
  const AREAS = [{ k: 'ic', name: 'İç mekân', def: 8 }, { k: 'dis', name: 'Bahçe / teras', def: 6 }];
  const CITIES = 'Adana,Adıyaman,Afyonkarahisar,Ağrı,Aksaray,Amasya,Ankara,Antalya,Ardahan,Artvin,Aydın,Balıkesir,Bartın,Batman,Bayburt,Bilecik,Bingöl,Bitlis,Bolu,Burdur,Bursa,Çanakkale,Çankırı,Çorum,Denizli,Diyarbakır,Düzce,Edirne,Elazığ,Erzincan,Erzurum,Eskişehir,Gaziantep,Giresun,Gümüşhane,Hakkari,Hatay,Iğdır,Isparta,İstanbul,İzmir,Kahramanmaraş,Karabük,Karaman,Kars,Kastamonu,Kayseri,Kilis,Kırıkkale,Kırklareli,Kırşehir,Kocaeli,Konya,Kütahya,Malatya,Manisa,Mardin,Mersin,Muğla,Muş,Nevşehir,Niğde,Ordu,Osmaniye,Rize,Sakarya,Samsun,Şanlıurfa,Siirt,Sinop,Sivas,Şırnak,Tekirdağ,Tokat,Trabzon,Tunceli,Uşak,Van,Yalova,Yozgat,Zonguldak'.split(',');
  const STEPS = ['İşletme', 'Bilgiler', 'Masalar', 'Menü'];
  /* Türkçe büyük/küçük harf (i→İ, ı→I) ile ad düzeltme
   * il / ilçe: her kelimenin ilk harfi büyük, kalanı küçük (ör. "kahramankazan" → "Kahramankazan", "ÇANKAYA" → "Çankaya")
   * işletme adı: yalnızca ilk harf büyütülür, kalanına dokunulmaz (ör. "kaave" → "Kaave", "föyPlus" → "FöyPlus") */
  const up = s => s.toLocaleUpperCase('tr-TR'), low = s => s.toLocaleLowerCase('tr-TR');
  const tidy = s => String(s ?? '').trim().replace(/\s+/g, ' ');
  const placeName = s => tidy(s).split(' ').map(w => w.split('-').map(p => p && up(p[0]) + low(p.slice(1))).join('-')).join(' ');
  const firstUpper = s => { const t = tidy(s); return t && up(t[0]) + t.slice(1); };
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function start({ sb, user, screen, done }) {
    const KEY = 'foyplus-onb-' + user.id;
    let d; try { d = JSON.parse(localStorage.getItem(KEY)); } catch { d = null; }
    d ||= { step: -1, name: '', type: '', city: '', district: '', areas: { ic: true, dis: false }, counts: { ic: 8, dis: 6 }, menu: '' };
    const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(d)); } catch { } };
    const drop = () => { try { localStorage.removeItem(KEY); } catch { } };
    const chosen = () => AREAS.filter(a => d.areas[a.k]);
    const total = () => chosen().reduce((s, a) => s + (d.counts[a.k] || 0), 0);

    function frame(inner, { back = true, next = 'Devam', nextId = 'o-next' } = {}) {
      return screen(`
        ${d.step < 0 ? '' : `<div class="steps" aria-label="Kurulum adımları">`}${d.step < 0 ? '' : STEPS.map((s, i) => `<span class="${i < d.step ? 'done' : i === d.step ? 'on' : ''}"><i>${i < d.step ? '✓' : i + 1}</i>${s}</span>`).join('') + '</div>'}
        <form class="auth-form" id="o-form" novalidate>
          ${inner}
          <p class="auth-err" id="o-err" role="alert"></p>
          <div class="o-nav">${back ? '<button type="button" class="btn" id="o-back">Geri</button>' : '<span></span>'}<button class="btn primary big" type="submit" id="${nextId}">${next}</button></div>
        </form>`, { wide: true });
    }
    const go = n => { d.step = n; keep(); render(); };

    function render() {
      /* giriş: işletme sahibi mi, davet kodu olan çalışan mı? */
      if (d.step === -1) {
        const c = screen(`
          <h1>Hoş geldiniz!</h1>
          <p class="muted">FöyPlus'u nasıl kullanacaksınız?</p>
          <div class="mchoice">
            <button type="button" class="mopt" data-path="owner">
              <span class="mo-ic" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M3 10l9-6 9 6v10H3z M9 20v-6h6v6"/></svg></span>
              <b>İşletmemi kuracağım</b><span>Kafenizi, masalarınızı ve menünüzü birkaç adımda kurun.</span>
            </button>
            <button type="button" class="mopt" data-path="staff">
              <span class="mo-ic" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M15 7a3 3 0 1 1-6 0 3 3 0 0 1 6 0z M5 20a7 7 0 0 1 14 0 M19 4l2 2-2 2"/></svg></span>
              <b>Davet kodum var</b><span>Bir işletmede çalışıyorsanız, işletme sahibinden aldığınız 10 haneli kodla katılın.</span>
            </button>
          </div>`, { wide: true });
        c.querySelectorAll('[data-path]').forEach(b => b.onclick = () => go(b.dataset.path === 'owner' ? 0 : -2));
        return;
      }

      /* çalışan: davet kodunu gir */
      if (d.step === -2) {
        const c = frame(`
          <h1>Davet kodunuzu girin</h1>
          <p class="muted">İşletme sahibinin Ayarlar → Çalışanlar bölümünden sizin için oluşturduğu kod. Tire ve büyük/küçük harf fark etmez.</p>
          <label class="f"><span>Davet kodu</span><input id="o-code" class="code-in" maxlength="13" autocomplete="one-time-code" autocapitalize="characters" spellcheck="false" placeholder="XXXXX-XXXXX"></label>`, { next: 'İşletmeye katıl', nextId: 'o-join' });
        const inp = c.querySelector('#o-code'), err = c.querySelector('#o-err');
        inp.focus();
        inp.oninput = () => {
          const raw = inp.value.toUpperCase().replace(/[^0-9A-Z]/g, '').slice(0, 10);
          inp.value = raw.length > 5 ? raw.slice(0, 5) + '-' + raw.slice(5) : raw; err.textContent = '';
        };
        c.querySelector('#o-back').onclick = () => go(-1);
        c.querySelector('#o-form').onsubmit = async e => {
          e.preventDefault();
          const code = inp.value.replace(/[^0-9A-Z]/g, '');
          if (code.length !== 10) return err.textContent = 'Kod 10 karakter olmalı.';
          const btn = c.querySelector('#o-join'); btn.disabled = true; btn.textContent = 'Kontrol ediliyor…';
          const { data: bid, error } = await sb.rpc('redeem_invite', { p_code: code });
          btn.disabled = false; btn.textContent = 'İşletmeye katıl';
          if (error) return err.textContent = error.message || 'Katılınamadı.';
          if (!bid) return err.textContent = 'Kod geçersiz, iptal edilmiş ya da daha önce kullanılmış. Kodu kontrol edin ya da işletme sahibinden yeni kod isteyin.';
          drop();
          const { data: b } = await sb.from('businesses').select('name').eq('id', bid).maybeSingle();
          const s2 = screen(`
            <div class="done-ic" aria-hidden="true">✓</div>
            <h1>${esc(b?.name || 'İşletmeye')} katıldınız</h1>
            <p class="muted">Artık bu işletmenin masalarına sipariş girebilir ve hesap alabilirsiniz.</p>
            <button class="btn primary big" id="o-go">Masalara git</button>`, { wide: true });
          s2.querySelector('#o-go').onclick = () => { location.hash = '#masalar'; done(bid, false, 'staff'); };
          s2.querySelector('#o-go').focus();
        };
        return;
      }

      if (d.step === 0) {
        const c = frame(`
          <h1>Hoş geldiniz! İşletmenizin adı ne?</h1>
          <p class="muted">Adisyonlarda, raporlarda ve uygulamanın üst kısmında bu ad görünür. Sonradan değiştirebilirsiniz.</p>
          <label class="f"><span>İşletme adı</span><input id="o-name" maxlength="80" autocomplete="organization" value="${esc(d.name)}" placeholder="ör. Föy Kahve"></label>`);
        const inp = c.querySelector('#o-name'); inp.focus();
        c.querySelector('#o-back').onclick = () => go(-1);
        inp.oninput = () => { d.name = inp.value; keep(); c.querySelector('#o-err').textContent = ''; };
        c.querySelector('#o-form').onsubmit = e => { e.preventDefault(); if (!d.name.trim()) return c.querySelector('#o-err').textContent = 'İşletme adını girin.'; d.name = firstUpper(d.name); go(1); };
      }

      if (d.step === 1) {
        const c = frame(`
          <h1>Biraz da işletmenizi tanıyalım</h1>
          <p class="muted">Kişisel bilgi istemiyoruz; bunlar menü ve raporları işletmenize göre hazırlamamıza yarar.</p>
          <fieldset class="f"><legend>İşletme türü</legend><div class="chips wrap">${TYPES.map(t => `<button type="button" data-type="${esc(t)}" aria-pressed="${d.type === t}">${esc(t)}</button>`).join('')}</div></fieldset>
          <div class="row">
            <label class="f"><span>Şehir</span><input id="o-city" list="o-cities" value="${esc(d.city)}" placeholder="ör. Ankara" autocomplete="address-level1"><datalist id="o-cities">${CITIES.map(c => `<option value="${c}">`).join('')}</datalist></label>
            <label class="f"><span>İlçe <small class="muted">(isteğe bağlı)</small></span><input id="o-district" maxlength="40" value="${esc(d.district)}" placeholder="ör. Çankaya" autocomplete="address-level2"></label>
          </div>
          <fieldset class="f"><legend>Oturma alanı <small class="muted">(birden fazla seçebilirsiniz)</small></legend><div class="chips wrap">${AREAS.map(a => `<button type="button" data-area="${a.k}" aria-pressed="${!!d.areas[a.k]}">${a.name}</button>`).join('')}</div></fieldset>`);
        const q = s => c.querySelector(s), err = q('#o-err');
        c.querySelectorAll('[data-type]').forEach(b => b.onclick = () => { d.type = b.dataset.type; keep(); err.textContent = ''; c.querySelectorAll('[data-type]').forEach(x => x.setAttribute('aria-pressed', x === b)); });
        c.querySelectorAll('[data-area]').forEach(b => b.onclick = () => { d.areas[b.dataset.area] = !d.areas[b.dataset.area]; keep(); err.textContent = ''; b.setAttribute('aria-pressed', !!d.areas[b.dataset.area]); });
        q('#o-city').oninput = e => { d.city = e.target.value; keep(); err.textContent = ''; };
        q('#o-district').oninput = e => { d.district = e.target.value; keep(); };
        q('#o-back').onclick = () => go(0);
        q('#o-form').onsubmit = e => {
          e.preventDefault();
          if (!d.type) return err.textContent = 'İşletme türünü seçin.';
          if (!d.city.trim()) return err.textContent = 'Şehri girin.';
          if (!chosen().length) return err.textContent = 'En az bir oturma alanı seçin.';
          d.city = placeName(d.city); d.district = placeName(d.district); go(2);
        };
      }

      if (d.step === 2) {
        const c = frame(`
          <h1>Kaç masanız var?</h1>
          <p class="muted">Masalar ekranı bu sayıya göre hazırlanır. Masa eklemek ya da çıkarmak her zaman mümkün.</p>
          <div class="steppers">${chosen().map(a => `
            <div class="stepper" data-k="${a.k}">
              <span class="st-l">${a.name}</span>
              <div class="st-c"><button type="button" class="st-b" data-d="-1" aria-label="${a.name} masa azalt">−</button>
                <input type="number" inputmode="numeric" min="0" max="200" value="${d.counts[a.k] ?? a.def}" aria-label="${a.name} masa sayısı">
                <button type="button" class="st-b" data-d="1" aria-label="${a.name} masa artır">+</button></div>
            </div>`).join('')}</div>
          <div class="tpreview" id="o-prev" aria-hidden="true"></div>
          <p class="o-total">Toplam <b id="o-total">${total()}</b> masa</p>`);
        const q = s => c.querySelector(s), err = q('#o-err');
        const paint = () => {
          q('#o-total').textContent = total();
          q('#o-prev').innerHTML = chosen().map(a => `<div><small>${a.name}</small><div class="dots">${Array.from({ length: Math.min(d.counts[a.k] || 0, 60) }, () => '<i></i>').join('')}${(d.counts[a.k] || 0) > 60 ? '<b>…</b>' : ''}</div></div>`).join('');
        };
        c.querySelectorAll('.stepper').forEach(s => {
          const k = s.dataset.k, inp = s.querySelector('input');
          const set = v => { d.counts[k] = Math.max(0, Math.min(200, Math.round(+v || 0))); inp.value = d.counts[k]; keep(); paint(); err.textContent = ''; };
          s.querySelectorAll('.st-b').forEach(b => b.onclick = () => set((d.counts[k] || 0) + +b.dataset.d));
          inp.oninput = () => { d.counts[k] = Math.max(0, Math.min(200, Math.round(+inp.value || 0))); keep(); paint(); };
          inp.onblur = () => set(inp.value);
        });
        paint();
        q('#o-back').onclick = () => go(1);
        q('#o-form').onsubmit = e => { e.preventDefault(); if (total() < 1) return err.textContent = 'En az 1 masa girin.'; go(3); };
      }

      if (d.step === 3) {
        const M = window.SAMPLE_MENU || { products: [], ingredients: [] };
        const groups = {}; [...M.products].sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0)).forEach(p => (groups[p.cat] ||= []).push(p));
        const c = frame(`
          <h1>Menünüzle nasıl başlayalım?</h1>
          <p class="muted">Seçiminizi sonradan değiştirmek kolay: örnek ürünleri düzenleyebilir ya da silebilirsiniz.</p>
          <div class="mchoice" role="radiogroup" aria-label="Menü seçimi">
            <button type="button" role="radio" class="mopt" data-menu="sample" aria-checked="${d.menu === 'sample'}">
              <span class="mo-ic" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M4 9h12v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5z M16 11h1.5a2.5 2.5 0 0 1 0 5H16 M8 3.5c-1 1.5 1 2 0 3.5M12 3.5c-1 1.5 1 2 0 3.5"/></svg></span>
              <b>Örnek menüyle başla</b>
              <span>${M.products.length} hazır ürün, reçeteleri ve ${M.ingredients.length} malzemesiyle. Fiyatları kendinize göre düzeltirsiniz.</span>
            </button>
            <button type="button" role="radio" class="mopt" data-menu="own" aria-checked="${d.menu === 'own'}">
              <span class="mo-ic" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M4 20h4L19 9l-4-4L4 16z M13.5 6.5l4 4"/></svg></span>
              <b>Kendi menümü gireceğim</b>
              <span>Boş bir menüyle başlarsınız; kurulumdan sonra ürünlerinizi tek tek eklersiniz.</span>
            </button>
          </div>
          <div class="mpreview" id="o-mprev" ${d.menu === 'sample' ? '' : 'hidden'}>
            ${Object.entries(groups).map(([g, ps]) => `<div><small>${esc(g)}</small><ul>${ps.map(p => `<li><span>${esc(p.name)}</span><span class="money">₺${p.price}</span></li>`).join('')}</ul></div>`).join('')}
            <p class="small muted">Örnek fiyatlar ve maliyetler tahminidir. Stoklar sıfırdan başlar.</p>
          </div>`, { next: 'Kurulumu tamamla', nextId: 'o-finish' });
        const q = s => c.querySelector(s), err = q('#o-err');
        c.querySelectorAll('[data-menu]').forEach(b => b.onclick = () => {
          d.menu = b.dataset.menu; keep(); err.textContent = '';
          c.querySelectorAll('[data-menu]').forEach(x => x.setAttribute('aria-checked', x === b));
          q('#o-mprev').hidden = d.menu !== 'sample';
        });
        q('#o-back').onclick = () => go(2);
        q('#o-form').onsubmit = async e => {
          e.preventDefault();
          if (!d.menu) return err.textContent = 'Bir seçenek belirleyin.';
          const btn = q('#o-finish'); btn.disabled = true; btn.textContent = 'Kuruluyor…'; err.textContent = '';
          const areas = chosen().map(a => ({ name: a.name, count: d.counts[a.k] || 0 })).filter(a => a.count > 0);
          const { data: bid, error } = await sb.rpc('create_business', { p_name: d.name, p_type: d.type, p_city: d.city, p_district: d.district, p_areas: areas });
          if (error) { btn.disabled = false; btn.textContent = 'Kurulumu tamamla'; return err.textContent = error.message || 'Kurulum tamamlanamadı.'; }
          let menuNote = 'Kendi menünüz';
          if (d.menu === 'sample') {
            btn.textContent = 'Örnek menü yükleniyor…';
            try {
              const db = SupaDB(sb, bid);
              await Promise.all([...M.ingredients.map(i => db.doc('ingredients/' + i.id).set(i)), ...M.products.map(p => db.doc('products/' + p.id).set(p))]);
              const st = await db.doc('settings/main').get();
              await db.doc('settings/main').set({ ...(st.data() || { id: 'main' }), sampleNote: true });
              menuNote = `Örnek menü (${M.products.length} ürün)`;
            } catch (x) { console.error(x); menuNote = 'Örnek menü yüklenemedi; Menü bölümünden ekleyebilirsiniz'; }
          }
          drop(); finished(bid, areas, menuNote);
        };
      }
    }

    function finished(bid, areas, menuNote) {
      const c = screen(`
        <div class="done-ic" aria-hidden="true">✓</div>
        <h1>${esc(d.name)} hazır!</h1>
        <dl class="o-sum">
          <div><dt>Tür</dt><dd>${esc(d.type)}</dd></div>
          <div><dt>Konum</dt><dd>${esc([d.district, d.city].filter(Boolean).join(', '))}</dd></div>
          ${areas.map(a => `<div><dt>${esc(a.name)}</dt><dd>${a.count} masa</dd></div>`).join('')}
          <div><dt>Menü</dt><dd>${esc(menuNote)}</dd></div>
        </dl>
        <p class="muted">${d.menu === 'sample' ? 'Sıradaki adım: Menü bölümünde fiyatları, Stok bölümünde elinizdeki miktarları düzeltin.' : 'Sıradaki adım: önce Stok bölümünden malzemelerinizi, sonra Menü bölümünden ürünlerinizi ekleyin.'}</p>
        <button class="btn primary big" id="o-go">${d.menu === 'sample' ? 'Masalara git' : 'Menümü girmeye başla'}</button>`, { wide: true });
      const own = d.menu !== 'sample';
      c.querySelector('#o-go').onclick = () => { location.hash = own ? '#menu' : '#masalar'; done(bid, own); };
      c.querySelector('#o-go').focus();
    }

    render();
  }
  return { start, placeName, firstUpper };
})();
