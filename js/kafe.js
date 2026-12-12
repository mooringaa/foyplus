/* FöyPlus — Kafe sayfası (herkese açık): kafe.html?b=<işletme kimliği>
   Kapak, logo, şu an açık mı, yol tarifi, arama, Instagram, menü, o anki happy hour,
   sadakat kartı daveti, öne çıkan ürünler, hakkımızda, çalışma saatleri. Veriyi public_page() ile okur. */
(() => {
  const cfg = window.FOY_CONFIG || {}, bid = new URLSearchParams(location.search).get('b') || '';
  const sb = cfg.url && cfg.key && window.supabase?.createClient
    ? window.supabase.createClient(cfg.url, cfg.key, { auth: { persistSession: false, autoRefreshToken: false } })
    : window.DemoSupabase?.();
  const $ = s => document.querySelector(s);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const nf = new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 2 });
  const tl = n => '₺' + nf.format(Math.round((+n || 0) * 100) / 100);
  const okUrl = u => /^(https:|data:image\/)/.test(String(u || ''));
  const DAYS = ['Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi', 'Pazar'];
  const tm = v => { const m = /^(\d{1,2}):(\d{2})$/.exec(String(v || '')); return m ? +m[1] * 60 + +m[2] : null; };

  /* İstanbul saatiyle şimdi: gün (1=Pzt … 7=Paz) ve dakika */
  function nowTR() {
    const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Istanbul', weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date()).map(x => [x.type, x.value]));
    return { d: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].indexOf(p.weekday) + 1, m: +p.hour * 60 + +p.minute };
  }
  const span = (h, d) => { const x = h?.[d]; if (!x || !x.open) return null; const a = tm(x.from), b = tm(x.to); return a == null || b == null ? null : { a, b: b <= a ? b + 1440 : b, from: x.from, to: x.to }; };
  /* açık mı? Gece yarısını geçen saatler (ör. 10:00–02:00) dünkü aralıktan sayılır */
  function status(h) {
    const { d, m } = nowTR(), today = span(h, d), yd = span(h, d === 1 ? 7 : d - 1);
    if (yd && yd.b > 1440 && m < yd.b - 1440) return { open: true, text: `Şu an açık · kapanış ${yd.to}` };
    if (today && m >= today.a && m < today.b) return { open: true, text: `Şu an açık · kapanış ${today.to}` };
    if (today && m < today.a) return { open: false, text: `Kapalı · bugün açılış ${today.from}` };
    for (let i = 1; i <= 7; i++) { const dd = ((d - 1 + i) % 7) + 1, s = span(h, dd); if (s) return { open: false, text: `Kapalı · ${i === 1 ? 'yarın' : DAYS[dd - 1]} açılış ${s.from}` }; }
    return null;
  }
  function happyNow(rules) {
    const { d, m } = nowTR();
    const list = (rules || []).filter(r => r && r.on !== false && (!r.days?.length || r.days.includes(d)));
    const live = list.find(r => { const a = tm(r.from), b = tm(r.to); return a != null && b != null && m >= a && m < b; });
    if (live) return { r: live, live: true };
    const later = list.filter(r => (tm(r.from) ?? -1) > m).sort((a, b) => tm(a.from) - tm(b.from))[0];
    return later ? { r: later, live: false } : null;
  }
  const ic = (k, label) => window.Art ? Art.icon(k, 'k-ic') : '';
  const SVG = {
    map: '<svg class="k-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.5"/></svg>',
    tel: '<svg class="k-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5 4h3.5l1.6 4.2-2.2 1.4a11 11 0 0 0 6.5 6.5l1.4-2.2L20 15.5V19a1 1 0 0 1-1.1 1A16 16 0 0 1 4 5.1 1 1 0 0 1 5 4z"/></svg>',
    ig: '<svg class="k-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="3.5" width="17" height="17" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.2" cy="6.8" r=".9" fill="currentColor"/></svg>',
    menu: '<svg class="k-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="3" width="14" height="18" rx="2"/><path d="M8.5 8h7M8.5 12h7M8.5 16h4"/></svg>',
    star: '<svg class="k-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="m12 3.5 2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8L3.5 9.7l5.9-.9z"/></svg>',
  };

  async function load() {
    if (!bid || !sb) return fail('Sayfa bulunamadı', 'Bağlantı eksik görünüyor.');
    let r;
    try { r = await sb.rpc('public_page', { p_business: bid }); } catch (e) { return fail('Bağlanılamadı', 'İnternet bağlantınızı kontrol edip sayfayı yenileyin.'); }
    if (r.error || !r.data) return fail('Sayfa kapalı', 'Bu kafenin sayfası şu an yayında değil.');
    render(r.data);
  }
  function fail(h, p) { $('#k-main').innerHTML = `<div class="k-empty"><h1>${esc(h)}</h1><p>${esc(p)}</p></div>`; }

  function render(k) {
    document.title = k.name;
    const st = status(k.hours || {}), hh = happyNow(k.happy), d0 = nowTR().d;
    const maps = okUrl(k.maps) ? k.maps : k.address ? 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(k.name + ' ' + k.address) : '';
    const menuUrl = 'qr.html?b=' + encodeURIComponent(bid);
    const acts = [
      maps && `<a class="k-act" href="${esc(maps)}" target="_blank" rel="noopener">${SVG.map}<span>Yol tarifi</span></a>`,
      k.phone && `<a class="k-act" href="tel:${esc(k.phone)}">${SVG.tel}<span>Ara</span></a>`,
      k.instagram && `<a class="k-act" href="https://instagram.com/${esc(k.instagram)}" target="_blank" rel="noopener">${SVG.ig}<span>Instagram</span></a>`,
      k.menu && `<a class="k-act" href="${menuUrl}">${SVG.menu}<span>Menü</span></a>`,
    ].filter(Boolean).join('');
    const DN = ['Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi', 'Pazar'];
    const hoursRows = [1, 2, 3, 4, 5, 6, 7].map(i => { const x = k.hours?.[i]; return `<tr class="${i === d0 ? 'today' : ''}"><td>${DN[i - 1]}</td><td>${x?.open && x.from && x.to ? `${esc(x.from)} – ${esc(x.to)}` : '<span class="k-muted">Kapalı</span>'}</td></tr>`; }).join('');
    const hasHours = [1, 2, 3, 4, 5, 6, 7].some(i => k.hours?.[i]?.open);
    $('#k-main').innerHTML = `
      <header class="k-hero ${okUrl(k.cover) ? 'has-cover' : ''}">
        ${okUrl(k.cover) ? `<img class="k-cover" src="${esc(k.cover)}" alt="">` : ''}
        <div class="k-id">
          ${okUrl(k.logo) ? `<img class="k-logo" src="${esc(k.logo)}" alt="">` : `<span class="k-logo k-logo-ic">${ic('kahve')}</span>`}
          <div><h1>${esc(k.name)}</h1>${st ? `<p class="k-status ${st.open ? 'open' : ''}"><i></i>${esc(st.text)}</p>` : ''}</div>
        </div>
      </header>
      ${acts ? `<nav class="k-acts">${acts}</nav>` : ''}
      ${hh ? `<section class="k-card k-happy ${hh.live ? 'live' : ''}"><b class="k-pct">%${esc(hh.r.pct)}</b><div><small>${hh.live ? 'Şu an geçerli' : 'Bugün'}</small><h2>${esc(hh.r.name || 'Happy hour')}</h2>
        <p>${esc(hh.r.from)}–${esc(hh.r.to)} arası${hh.r.cats?.length ? ' · ' + esc(hh.r.cats.join(', ')) : ' · tüm menüde'}</p></div></section>` : ''}
      ${k.loyalty ? `<section class="k-card k-loy"><div class="k-stamps">${Array.from({ length: Math.min(k.loyalty.need, 10) }, (_, i) => `<i class="${i === Math.min(k.loyalty.need, 10) - 1 ? 'gift' : ''}"></i>`).join('')}</div>
        <h2>Her ${esc(k.loyalty.need)} ${k.loyalty.cats?.length && !k.loyalty.cats.every(c => /kahve|latte|espresso/i.test(c)) ? 'üründen' : 'kahveden'} 1'i bizden</h2>
        <p>Sadakat kartı için kasada telefon numaranı söyle; kartın hemen açılır, uygulama indirmen gerekmez.</p></section>` : ''}
      ${k.picks?.length ? `<section class="k-sec"><div class="k-sec-h"><h2>Öne çıkanlar</h2>${k.menu ? `<a href="${menuUrl}">Tüm menü</a>` : ''}</div>
        <div class="k-picks">${k.picks.map(p => `<figure>${okUrl(p.img) ? `<img src="${esc(p.img)}" alt="${esc(p.name)}" loading="lazy">` : ''}<figcaption><b>${esc(p.name)}</b><span>${tl(p.price)}</span></figcaption></figure>`).join('')}</div></section>` : ''}
      ${k.about ? `<section class="k-sec"><h2>Hakkımızda</h2><p class="k-about">${esc(k.about)}</p></section>` : ''}
      ${hasHours || k.address ? `<section class="k-sec k-info">
        ${hasHours ? `<div><h2>Çalışma saatleri</h2><table class="k-hours">${hoursRows}</table></div>` : ''}
        ${k.address ? `<div><h2>Adres</h2><p>${esc(k.address)}</p>${maps ? `<a class="k-link" href="${esc(maps)}" target="_blank" rel="noopener">Haritada aç</a>` : ''}</div>` : ''}
      </section>` : ''}
      ${k.review ? `<a class="k-card k-review" href="${esc(k.review)}" target="_blank" rel="noopener">${SVG.star}<span><b>Bizi beğendiniz mi?</b><small>Google'da değerlendirin</small></span></a>` : ''}
      <footer class="k-foot">FöyPlus ile hazırlandı</footer>`;
  }
  load();
  setInterval(() => { if (document.visibilityState === 'visible' && document.querySelector('.k-status')) load(); }, 5 * 60e3);
})();
