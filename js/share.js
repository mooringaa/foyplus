/* FöyPlus — paylaşım kartları: Instagram hikâyesi (1080×1920) ya da gönderi (1080×1350) görseli.
   Şablonlar: ürün tanıtımı, happy hour, sadakat kartı, menü, serbest metin.
   Kart tarayıcıda çizilir; logo, kafe adı ve menüye giden QR kod her kartta bulunur.
   Telefonda paylaşım penceresi (Instagram, WhatsApp…) açılır; açılamazsa PNG indirilir. */
window.Share = (() => {
  const { S, esc, tl, toast, products } = Store;
  const W = 1080, M = 90;
  const SIZES = { story: { h: 1920, label: 'Hikâye (9:16)' }, post: { h: 1350, label: 'Gönderi (4:5)' } };
  const PAL = {
    light: { bg1: '#fbf7f2', bg2: '#f1e3d1', ink: '#3b2618', muted: '#7d6656', acc: '#e0a458', accInk: '#3b2618', tile: '#fffdf9', line: '#e6d8c6' },
    dark:  { bg1: '#3b2618', bg2: '#5b3a26', ink: '#fff8ef', muted: '#e9d6c2', acc: '#e0a458', accInk: '#3b2618', tile: '#4a3020', line: '#6b4a34' },
  };
  const DAYS = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'];
  const TAGS = ['Yeni', 'Günün önerisi', 'Favori', 'Mevsimlik', ''];
  const D = '"Bricolage Grotesque", "Figtree", system-ui, sans-serif', T = '"Figtree", system-ui, sans-serif';
  const F = (w, s, fam = D) => `${w} ${s}px ${fam}`;

  /* ---------- yardımcılar ---------- */
  const menuUrl = () => location.origin + location.pathname.replace(/[^/]*$/, '') + 'qr.html?b=' + encodeURIComponent(Auth.business?.id || '');
  const imgCache = new Map();
  function loadImg(src) {
    if (!src) return Promise.resolve(null);
    if (!imgCache.has(src)) imgCache.set(src, new Promise(res => {
      const im = new Image(); if (!src.startsWith('data:')) im.crossOrigin = 'anonymous';
      im.onload = () => res(im); im.onerror = () => res(null); im.src = src; setTimeout(() => res(null), 8000);
    }));
    return imgCache.get(src);
  }
  /* kategori simgesini (SVG) resme çevir */
  const iconImg = (cat, color) => loadImg('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(
    Art.catIcon(cat).replace('<svg ', `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240" `).replace(/currentColor/g, color)));
  async function qrLib() {
    if (!window.qrcode) await new Promise((res, rej) => { const s = document.createElement('script'); s.src = 'js/vendor/qrcode.js'; s.onload = res; s.onerror = rej; document.head.append(s); }).catch(() => null);
    return window.qrcode;
  }
  function rr(x, X, Y, w, h, r) { x.beginPath(); x.moveTo(X + r, Y); x.arcTo(X + w, Y, X + w, Y + h, r); x.arcTo(X + w, Y + h, X, Y + h, r); x.arcTo(X, Y + h, X, Y, r); x.arcTo(X, Y, X + w, Y, r); x.closePath(); }
  function cover(x, im, X, Y, w, h, r) {   // resmi kutuya ortadan kırparak, köşeleri yuvarlak çiz
    x.save(); rr(x, X, Y, w, h, r); x.clip();
    const s = Math.max(w / im.width, h / im.height), iw = im.width * s, ih = im.height * s;
    x.drawImage(im, X + (w - iw) / 2, Y + (h - ih) / 2, iw, ih); x.restore();
  }
  function wrap(x, text, maxW, maxLines) {
    const words = String(text || '').split(/\s+/).filter(Boolean), lines = [];
    let cur = '';
    for (const w of words) {
      const t = cur ? cur + ' ' + w : w;
      if (x.measureText(t).width <= maxW || !cur) cur = t; else { lines.push(cur); cur = w; }
    }
    if (cur) lines.push(cur);
    if (lines.length > maxLines) { lines.length = maxLines; let l = lines[maxLines - 1]; while (l && x.measureText(l + '…').width > maxW) l = l.slice(0, -1); lines[maxLines - 1] = l.trimEnd() + '…'; }
    return lines;
  }
  /* metni sığdır: büyük puntodan başla, maxLines satıra sığana kadar küçült */
  function fit(x, text, weight, size, min, maxW, maxLines, fam = D) {
    for (let s = size; s >= min; s -= 4) { x.font = F(weight, s, fam); const l = wrap(x, text, maxW, 99); if (l.length <= maxLines) return { s, lines: l }; }
    x.font = F(weight, min, fam); return { s: min, lines: wrap(x, text, maxW, maxLines) };
  }
  function lines(x, ls, X, Y, lh) { ls.forEach((l, i) => x.fillText(l, X, Y + i * lh)); return Y + (ls.length - 1) * lh; }
  function pill(x, text, X, Y, p, align = 'left') {
    x.font = F(700, 38); const w = x.measureText(text).width + 56, h = 70, x0 = align === 'center' ? X - w / 2 : X;
    x.fillStyle = p.acc; rr(x, x0, Y, w, h, 35); x.fill();
    x.fillStyle = p.accInk; x.textAlign = 'center'; x.fillText(text, x0 + w / 2, Y + 48); x.textAlign = align;
    return h;
  }
  const daysText = d => !d?.length || d.length === 7 ? 'Her gün' : d.join() === '1,2,3,4,5' ? 'Hafta içi' : d.join() === '6,7' ? 'Hafta sonu' : d.map(i => DAYS[i - 1]).join(', ');
  const place = () => [Auth.business?.district, Auth.business?.city].filter(Boolean).join(', ');

  /* ---------- çizim ---------- */
  async function draw(o) {
    try { await Promise.all([document.fonts.load(F(800, 80)), document.fonts.load(F(600, 40, T))]); } catch (e) { }
    const H = SIZES[o.size].h, p = PAL[o.tone], story = o.size === 'story';
    const c = Object.assign(document.createElement('canvas'), { width: W, height: H }), x = c.getContext('2d');
    x.textBaseline = 'alphabetic';
    // zemin: yumuşak geçiş + iki büyük yuvarlak leke
    const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, p.bg1); g.addColorStop(1, p.bg2);
    x.fillStyle = g; x.fillRect(0, 0, W, H);
    x.globalAlpha = o.tone === 'dark' ? .12 : .18; x.fillStyle = p.acc;
    x.beginPath(); x.arc(W + 60, story ? 520 : 380, 360, 0, 7); x.fill(); x.beginPath(); x.arc(-120, H - (story ? 640 : 460), 300, 0, 7); x.fill(); x.globalAlpha = 1;

    // üst: logo + kafe adı
    const logo = await loadImg(S.settings.brand?.logo), biz = Auth.business?.name || 'Kafe';
    const L = 120;
    x.fillStyle = '#fff'; rr(x, M, M, L, L, 30); x.fill();
    if (logo) { const s = Math.min((L - 20) / logo.width, (L - 20) / logo.height); x.drawImage(logo, M + (L - logo.width * s) / 2, M + (L - logo.height * s) / 2, logo.width * s, logo.height * s); }
    else { const ic = await iconImg('kahve', '#5b3a26'); ic && x.drawImage(ic, M + 18, M + 18, L - 36, L - 36); }
    x.fillStyle = p.ink; x.textAlign = 'left';
    const bn = fit(x, biz, 800, 58, 40, W - M * 2 - L - 30, 1); x.font = F(800, bn.s); x.fillText(bn.lines[0], M + L + 30, M + 62);
    x.font = F(500, 32, T); x.fillStyle = p.muted; x.fillText(place() || 'Kafe', M + L + 30, M + 106);

    // alt: QR + çağrı
    const Q = story ? 250 : 200, qx = W - M - Q, qy = H - M - Q;
    x.fillStyle = '#fff'; rr(x, qx - 18, qy - 18, Q + 36, Q + 36, 28); x.fill();
    const lib = await qrLib();
    if (lib) {
      const q = lib(0, 'M'); q.addData(o.qrUrl || menuUrl()); q.make();
      const n = q.getModuleCount(), cs = Q / n; x.fillStyle = '#2b1b14';
      for (let r = 0; r < n; r++) for (let k = 0; k < n; k++) if (q.isDark(r, k)) x.fillRect(qx + k * cs, qy + r * cs, Math.ceil(cs), Math.ceil(cs));
    }
    x.fillStyle = p.ink; x.font = F(800, story ? 52 : 46); x.fillText(o.cta || 'Menüyü gör', M, qy + Q * 0.42);
    x.font = F(500, story ? 34 : 30, T); x.fillStyle = p.muted;
    lines(x, wrap(x, 'Kameranla QR kodu okut', qx - M - 60, 2), M, qy + Q * 0.42 + 56, 44);

    // orta: şablon içeriği
    const box = { x: M, y: M + L + (story ? 90 : 50), w: W - M * 2, h: qy - 18 - (story ? 90 : 50) - (M + L + (story ? 90 : 50)) };
    await TPL[o.tpl].draw(x, box, o, p, story);
    return c;
  }

  const TPL = {
    urun: {
      label: 'Ürün',
      async draw(x, b, o, p, story) {
        const pr = S.prod.get(o.pid) || products()[0]; if (!pr) return;
        const im = await loadImg(pr.img);
        const ph = Math.min(b.w, b.h * (story ? .56 : .5)), px = b.x + (b.w - ph) / 2;
        if (im) cover(x, im, px, b.y, ph, ph, 56);
        else { x.fillStyle = p.tile; rr(x, px, b.y, ph, ph, 56); x.fill(); const ic = await iconImg(pr.cat, p.acc); ic && x.drawImage(ic, px + ph * .25, b.y + ph * .25, ph * .5, ph * .5); }
        let y = b.y + ph + 44;
        x.textAlign = 'center';
        if (o.tag) { pill(x, o.tag, W / 2, y, p, 'center'); y += 70 + 34; }
        const nm = fit(x, pr.name, 800, story ? 104 : 88, 60, b.w, 2); x.font = F(800, nm.s); x.fillStyle = p.ink;
        y = lines(x, nm.lines, W / 2, y + nm.s * .82, nm.s * 1.02) + 18;
        if (pr.desc && b.y + b.h - y > 170) { x.font = F(500, 38, T); x.fillStyle = p.muted; y = lines(x, wrap(x, pr.desc, b.w - 60, 2), W / 2, y + 48, 50); }
        const sp = Store.salePrice(pr, '');
        x.font = F(800, story ? 96 : 80); x.fillStyle = o.tone === 'dark' ? p.acc : '#b5763a';
        x.fillText(tl(sp.price), W / 2, Math.min(b.y + b.h - 10, y + (story ? 130 : 110)));
        x.textAlign = 'left';
      },
    },
    happy: {
      label: 'Happy hour',
      async draw(x, b, o, p, story) {
        const r = (S.settings.happy || [])[o.rule || 0]; if (!r) return;
        const R = Math.min(b.w * .36, b.h * (story ? .25 : .27)), cx = W / 2, cy = b.y + R + 10;
        x.fillStyle = p.acc; x.beginPath(); x.arc(cx, cy, R, 0, 7); x.fill();
        x.fillStyle = p.accInk; x.textAlign = 'center';
        x.font = F(800, R * .78); x.fillText('%' + r.pct, cx, cy + R * .2);
        x.font = F(700, R * .2); x.fillText('indirim', cx, cy + R * .5);
        let y = cy + R + (story ? 140 : 100);
        x.fillStyle = p.ink; const nm = fit(x, r.name || 'Happy hour', 800, story ? 110 : 92, 64, b.w, 2); x.font = F(800, nm.s);
        y = lines(x, nm.lines, cx, y, nm.s * 1.02) + (story ? 100 : 76);
        x.font = F(800, story ? 84 : 68); x.fillText(`${r.from}–${r.to}`, cx, y);
        x.font = F(600, story ? 44 : 38, T); x.fillStyle = p.muted;
        y += story ? 70 : 56; x.fillText(daysText(r.days), cx, y);
        if (r.cats?.length) { y += story ? 58 : 50; lines(x, wrap(x, 'Geçerli: ' + r.cats.join(', '), b.w, 2), cx, y, 52); }
        x.textAlign = 'left';
      },
    },
    sadakat: {
      label: 'Sadakat kartı',
      async draw(x, b, o, p, story) {
        const c = { need: 9, cats: [], ...(S.settings.loyalty || {}) }, need = Math.max(2, Math.min(15, +c.need || 9));
        // kategoriler kahveyse "kahve", değilse "ürün" (ek uyumu için sabit iki kelime)
        const coffee = !c.cats?.length || c.cats.every(k => ['kahve', 'soguk'].includes(Art.kindOf(k)) && /kahve|latte|espresso|coffee/i.test(k));
        x.textAlign = 'center'; x.fillStyle = p.ink;
        const hl = fit(x, `Her ${need} ${coffee ? 'kahveden' : 'üründen'} 1'i bizden`, 800, story ? 112 : 92, 60, b.w, 3); x.font = F(800, hl.s);
        let y = lines(x, hl.lines, W / 2, b.y + hl.s * .85, hl.s * 1.02) + (story ? 90 : 60);
        // damga ızgarası
        const per = need <= 10 ? 5 : 6, rows = Math.ceil(need / per), gap = 26, S0 = Math.min(150, (b.w - gap * (per - 1)) / per);
        const cup = await iconImg('kahve', p.accInk), cup2 = await iconImg('kahve', p.muted);
        for (let i = 0; i < need; i++) {
          const row = Math.floor(i / per), inRow = Math.min(per, need - row * per), col = i % per;
          const x0 = W / 2 - (inRow * S0 + (inRow - 1) * gap) / 2 + col * (S0 + gap), y0 = y + row * (S0 + gap), last = i === need - 1;
          x.beginPath(); x.arc(x0 + S0 / 2, y0 + S0 / 2, S0 / 2, 0, 7);
          if (last) { x.fillStyle = p.acc; x.fill(); x.fillStyle = p.accInk; x.font = F(800, S0 * .3); x.fillText('Bedava', x0 + S0 / 2, y0 + S0 / 2 + S0 * .1); }
          else { x.fillStyle = p.tile; x.fill(); x.strokeStyle = p.line; x.lineWidth = 4; x.stroke(); const ic = i < 3 ? cup : cup2; ic && (x.globalAlpha = i < 3 ? 1 : .45, x.drawImage(ic, x0 + S0 * .22, y0 + S0 * .2, S0 * .56, S0 * .56), x.globalAlpha = 1); }
        }
        y += rows * (S0 + gap) + (story ? 70 : 40);
        x.font = F(600, story ? 42 : 36, T); x.fillStyle = p.muted;
        if (y < b.y + b.h - 40) lines(x, wrap(x, 'Kasada telefon numaranı söyle, kartın hemen açılsın. Uygulama indirmen gerekmez.', b.w - 40, 3), W / 2, y + 20, 54);
        if (c.ref?.enabled && y + 200 < b.y + b.h) { x.fillStyle = p.ink; x.font = F(700, 40); x.fillText(`Arkadaşını getir, ikiniz de +${c.ref.inviter ?? 2} damga kazanın`, W / 2, Math.min(b.y + b.h - 10, y + 220)); }
        x.textAlign = 'left';
      },
    },
    menu: {
      label: 'Menü',
      async draw(x, b, o, p, story) {
        const list = products().filter(q => !q.qrHidden), withImg = list.filter(q => q.img).slice(0, 4);
        const pick = (withImg.length >= 2 ? withImg : list.slice(0, 4));
        const n = pick.length >= 4 ? 4 : pick.length >= 2 ? 2 : pick.length, gap = 28;
        const gh = b.h * (story ? .55 : .5), cols = n === 1 ? 1 : 2, rows = n > 2 ? 2 : 1;
        const cw = (b.w - gap * (cols - 1)) / cols, ch = Math.min(cw, (gh - gap * (rows - 1)) / rows);
        for (let i = 0; i < n; i++) {
          const q = pick[i], X = b.x + (i % cols) * (cw + gap), Y = b.y + Math.floor(i / cols) * (ch + gap), im = await loadImg(q.img);
          if (im) cover(x, im, X, Y, cw, ch, 40);
          else { x.fillStyle = p.tile; rr(x, X, Y, cw, ch, 40); x.fill(); const ic = await iconImg(q.cat, p.acc); const s = Math.min(cw, ch) * .4; ic && x.drawImage(ic, X + (cw - s) / 2, Y + (ch - s) / 2 - 20, s, s); }
          // ürün adı şeridi
          x.fillStyle = 'rgba(30,18,10,.55)'; x.save(); rr(x, X, Y, cw, ch, 40); x.clip(); x.fillRect(X, Y + ch - 84, cw, 84); x.restore();
          x.fillStyle = '#fff'; x.font = F(700, 36); x.fillText(wrap(x, q.name, cw - 48, 1)[0], X + 24, Y + ch - 30);
        }
        let y = b.y + rows * (ch + gap) + (story ? 80 : 50);
        x.textAlign = 'center'; x.fillStyle = p.ink;
        const hl = fit(x, o.title || 'Menümüze göz at', 800, story ? 104 : 84, 56, b.w, 2); x.font = F(800, hl.s);
        y = lines(x, hl.lines, W / 2, y + hl.s * .8, hl.s * 1.02);
        if (o.text && y + 120 < b.y + b.h) { x.font = F(500, 40, T); x.fillStyle = p.muted; lines(x, wrap(x, o.text, b.w - 40, 2), W / 2, y + 80, 52); }
        x.textAlign = 'left';
      },
    },
    serbest: {
      label: 'Serbest',
      async draw(x, b, o, p, story) {
        let y = b.y;
        const pr = o.pid ? S.prod.get(o.pid) : null, im = await loadImg(pr?.img);
        if (im) { const ph = b.h * (story ? .42 : .38); cover(x, im, b.x, y, b.w, ph, 48); y += ph + 60; }
        else y += story ? 120 : 40;
        x.fillStyle = p.ink;
        if (o.tag) { pill(x, o.tag, b.x, y, p); y += 70 + 40; }
        const hl = fit(x, o.title || 'Başlığınızı yazın', 800, story ? 120 : 100, 60, b.w, 3); x.font = F(800, hl.s); x.fillStyle = p.ink;
        y = lines(x, hl.lines, b.x, y + hl.s * .82, hl.s * 1.04);
        if (o.text) { x.font = F(500, story ? 46 : 42, T); x.fillStyle = p.muted; lines(x, wrap(x, o.text, b.w, story ? 6 : 4), b.x, y + 90, story ? 62 : 56); }
      },
    },
  };

  /* ---------- pencere ---------- */
  const KEY = 'foyplus-share';
  function open(preset = {}) {
    let saved = {}; try { saved = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { }
    const list = products(), rules = S.settings.happy || [];
    const o = { tpl: 'urun', size: 'story', tone: 'light', tag: 'Yeni', pid: (list.find(q => q.img) || list[0])?.id || '', rule: 0, title: '', text: '', cta: 'Menüyü gör', qr: window.CafePage?.on() ? 'page' : 'menu', ...saved, ...preset };
    if (o.qr === 'page' && !window.CafePage?.on()) o.qr = 'menu';
    if (o.tpl === 'happy' && !rules.length) o.tpl = 'urun';
    const b = App.sheet('Paylaşım kartı', '', { wide: true });
    let seq = 0, last = null;
    const seg = (name, opts) => `<div class="seg" role="group">${opts.map(([v, l]) => `<button type="button" aria-pressed="${o[name] === v}" data-o="${name}" data-v="${v}">${esc(l)}</button>`).join('')}</div>`;
    const prodSel = (empty) => `<select data-f="pid">${empty ? `<option value="">${empty}</option>` : ''}${list.map(q => `<option value="${esc(q.id)}" ${o.pid === q.id ? 'selected' : ''}>${esc(q.name)}${q.img ? '' : ' (fotoğrafsız)'}</option>`).join('')}</select>`;
    const tagChips = () => `<div class="pchips">${TAGS.map(t => `<button type="button" class="btn sm ${o.tag === t ? 'primary' : ''}" data-o="tag" data-v="${esc(t)}">${t || 'Etiketsiz'}</button>`).join('')}</div>`;
    function fields() {
      if (o.tpl === 'urun') return `<label class="f"><span>Ürün</span>${prodSel()}</label><div class="f"><span>Etiket</span>${tagChips()}</div>
        ${list.length && !list.some(q => q.img) ? '<p class="small muted" style="margin:0">Ürün fotoğrafı eklerseniz kart çok daha iyi görünür: Menü → ürün → Ürün fotoğrafı.</p>' : ''}`;
      if (o.tpl === 'happy') return rules.length ? `<label class="f"><span>Kural</span><select data-f="rule">${rules.map((r, i) => `<option value="${i}" ${+o.rule === i ? 'selected' : ''}>${esc(r.name || 'Happy hour')} · %${esc(r.pct)} · ${esc(r.from)}–${esc(r.to)}</option>`).join('')}</select></label>`
        : '<p class="small muted">Önce Ayarlar → Happy hour bölümünden bir kural ekleyin.</p>';
      if (o.tpl === 'sadakat') return S.settings.loyalty?.enabled ? '<p class="small muted" style="margin:0">Sadakat kartı ayarlarınızdan (kaç damgada ödül, hangi ürünler) otomatik hazırlanır.</p>'
        : '<p class="small muted" style="margin:0">Sadakat kartı şu an kapalı. Kart yine de hazırlanır; paylaşmadan önce Ayarlar → Sadakat\'ten açın.</p>';
      if (o.tpl === 'menu') return `<label class="f"><span>Başlık</span><input data-f="title" maxlength="60" value="${esc(o.title)}" placeholder="Menümüze göz at"></label>
        <label class="f"><span>Alt yazı <small class="muted">(isteğe bağlı)</small></span><input data-f="text" maxlength="90" value="${esc(o.text)}" placeholder="ör. Yeni tatlılarımız geldi"></label>`;
      return `<label class="f"><span>Başlık</span><input data-f="title" maxlength="70" value="${esc(o.title)}" placeholder="ör. Cuma akşamı akustik gece"></label>
        <label class="f"><span>Metin</span><textarea data-f="text" rows="3" maxlength="220" placeholder="ör. 20:00'de başlıyoruz, masanızı ayırtın.">${esc(o.text)}</textarea></label>
        <label class="f"><span>Fotoğraf <small class="muted">(isteğe bağlı)</small></span>${prodSel('Fotoğrafsız')}</label><div class="f"><span>Etiket</span>${tagChips()}</div>`;
    }
    function ui() {
      b.innerHTML = `<div class="sh-wrap">
        <div class="sh-opts">
          <div class="f"><span>Şablon</span>${seg('tpl', Object.entries(TPL).filter(([k]) => k !== 'happy' || rules.length).map(([k, t]) => [k, t.label]))}</div>
          ${fields()}
          ${window.CafePage?.on() ? `<div class="f"><span>QR kod nereye götürsün?</span>${seg('qr', [['menu', 'Menü'], ['page', 'Kafe sayfası']])}</div>` : ''}
          <label class="f"><span>QR altındaki çağrı</span><input data-f="cta" maxlength="28" value="${esc(o.cta)}" placeholder="Menüyü gör"></label>
          <div class="sh-row"><div class="f"><span>Boyut</span>${seg('size', Object.entries(SIZES).map(([k, s]) => [k, s.label]))}</div>
            <div class="f"><span>Renk</span>${seg('tone', [['light', 'Açık'], ['dark', 'Koyu']])}</div></div>
        </div>
        <div class="sh-prev"><div class="sh-canvas" data-size="${o.size}"><div class="spin"></div></div>
          <div class="sh-acts"><button type="button" class="btn" data-dl>İndir</button><button type="button" class="btn primary" data-share>Paylaş</button></div>
          <p class="small muted" style="margin:0;text-align:center">QR kod müşteriyi menünüze götürür.</p></div>
      </div>`;
      b.querySelectorAll('[data-o]').forEach(el => el.onclick = () => { o[el.dataset.o] = el.dataset.v; ui(); });
      b.querySelectorAll('[data-f]').forEach(el => el.oninput = el.onchange = () => { o[el.dataset.f] = el.value; render(); });
      b.querySelector('[data-dl]').onclick = () => out(false);
      b.querySelector('[data-share]').onclick = () => out(true);
      render();
    }
    let t;
    function render() {
      clearTimeout(t); t = setTimeout(async () => {
        const my = ++seq;
        try { localStorage.setItem(KEY, JSON.stringify({ tpl: o.tpl, size: o.size, tone: o.tone, cta: o.cta, qr: o.qr })); } catch (e) { }
        const c = await draw({ ...o, qrUrl: o.qr === 'page' && window.CafePage?.on() ? CafePage.url() : null }); if (my !== seq) return;
        last = c; const box = b.querySelector('.sh-canvas'); if (!box) return;
        box.dataset.size = o.size; box.innerHTML = ''; c.className = 'sh-c'; box.append(c);
      }, 120);
    }
    async function out(share) {
      if (!last) return;
      const blob = await new Promise(r => last.toBlob(r, 'image/png'));
      if (!blob) return toast('Görsel hazırlanamadı (fotoğraf izinleri). Tekrar deneyin.');
      const name = `${(Auth.business?.name || 'kafe').replace(/[^\p{L}\p{N}]+/gu, '-').toLocaleLowerCase('tr')}-${o.tpl}.png`;
      const file = new File([blob], name, { type: 'image/png' });
      if (share && navigator.canShare?.({ files: [file] })) {
        try { await navigator.share({ files: [file] }); return; } catch (e) { if (e.name === 'AbortError') return; }
      }
      const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: name });
      document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      toast(share ? 'Bu cihaz doğrudan paylaşamıyor; görsel indirildi' : 'Görsel indirildi');
    }
    ui();
  }
  return { open, draw };
})();
