/* FöyPlus — fotoğraflar: ürün fotoğrafı, kafe logosu, kapak fotoğrafı.
   Fotoğraf telefonda/bilgisayarda küçültülür (ürün 600×600 kare, logo ≤400, kapak 1600×800),
   WebP olarak (desteklenmiyorsa JPEG/PNG) Supabase deposuna <işletme>/<tür>/… yoluna yüklenir. */
window.Media = (() => {
  const KINDS = {
    urun:  { w: 600, h: 600, crop: true, q: 0.82 },
    logo:  { w: 400, h: 400, crop: false, q: 0.9, alpha: true },
    kapak: { w: 1600, h: 800, crop: true, q: 0.8 },
  };

  function pickFile() {
    return new Promise(res => {
      const i = Object.assign(document.createElement('input'), { type: 'file', accept: 'image/*' });
      i.onchange = () => res(i.files?.[0] || null);
      i.click();
    });
  }

  async function decode(file) {
    try { return await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch (e) { }
    return await new Promise((res, rej) => {
      const u = URL.createObjectURL(file), im = new Image();
      im.onload = () => { URL.revokeObjectURL(u); res(im); };
      im.onerror = () => { URL.revokeObjectURL(u); rej(new Error('decode')); };
      im.src = u;
    });
  }

  /* küçült + gerekirse ortadan kırp */
  async function shrink(file, kind) {
    const k = KINDS[kind], img = await decode(file);
    const iw = img.width, ih = img.height;
    let sx = 0, sy = 0, sw = iw, sh = ih, w, h;
    if (k.crop) {
      const r = k.w / k.h;
      if (iw / ih > r) { sw = ih * r; sx = (iw - sw) / 2; } else { sh = iw / r; sy = (ih - sh) / 2; }
      const s = Math.min(1, k.w / sw); w = Math.round(sw * s); h = Math.round(sh * s);
    } else {
      const s = Math.min(1, k.w / iw, k.h / ih); w = Math.round(iw * s); h = Math.round(ih * s);
    }
    const c = Object.assign(document.createElement('canvas'), { width: w, height: h }), x = c.getContext('2d');
    x.imageSmoothingQuality = 'high';
    if (!k.alpha) { x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); }
    x.drawImage(img, sx, sy, sw, sh, 0, 0, w, h);
    img.close?.();
    const blob = t => new Promise(r => c.toBlob(r, t, k.q));
    let b = await blob('image/webp');
    if (!b || b.type !== 'image/webp') b = await blob(k.alpha ? 'image/png' : 'image/jpeg');
    return b;
  }

  /* seç → küçült → yükle; adresi döner (vazgeçilirse null) */
  async function choose(kind) {
    const f = await pickFile(); if (!f) return null;
    if (!/^image\//.test(f.type) && !/\.(heic|heif|jpe?g|png|webp)$/i.test(f.name)) { Store.toast('Lütfen bir fotoğraf seçin'); return null; }
    if (!Store.S.db?.upload) { Store.toast('Veritabanına bağlı değil'); return null; }
    Store.toast('Fotoğraf yükleniyor…');
    let blob;
    try { blob = await shrink(f, kind); } catch (e) { Store.toast('Bu fotoğraf açılamadı; JPEG ya da PNG deneyin'); return null; }
    const ext = { 'image/webp': 'webp', 'image/png': 'png' }[blob.type] || 'jpg';
    const name = `${kind}/${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}.${ext}`;
    try {
      const url = await Store.S.db.upload(name, blob);
      Store.toast('Fotoğraf eklendi'); return url;
    } catch (e) {
      console.warn(e);
      Store.toast(navigator.onLine ? 'Fotoğraf yüklenemedi; tekrar deneyin' : 'İnternet yok; fotoğraf bağlantı gelince eklenebilir');
      return null;
    }
  }

  /* form alanı: önizleme + seç/değiştir + kaldır */
  const esc = s => Store.esc(s);
  function field(name, url, { label = 'Fotoğraf', hint = '', kind = 'urun' } = {}) {
    return `<div class="ph-field ph-${kind}" data-ph="${name}">
      <div class="ph-prev">${url ? `<img src="${esc(url)}" alt="">` : `<span class="ph-empty" aria-hidden="true">${window.Art?.icon('foto') || ''}</span>`}</div>
      <div class="ph-txt"><b>${esc(label)}</b>${hint ? `<small>${esc(hint)}</small>` : ''}
        <div class="ph-acts"><button type="button" class="btn sm" data-ph-pick>${url ? 'Değiştir' : 'Fotoğraf seç'}</button>${url ? '<button type="button" class="btn sm ghost" data-ph-rm>Kaldır</button>' : ''}</div></div>
    </div>`;
  }
  function bindField(root, name, kind, onChange) {
    const f = root.querySelector(`[data-ph="${name}"]`); if (!f) return;
    f.querySelector('[data-ph-pick]').onclick = async e => {
      e.preventDefault(); const btn = e.currentTarget; btn.disabled = true;
      const url = await choose(kind); btn.disabled = false;
      if (url) onChange(url);
    };
    f.querySelector('[data-ph-rm]')?.addEventListener('click', e => { e.preventDefault(); onChange(null); });
  }
  const forget = url => { if (url) Store.S.db?.removeFile?.(url); };

  /* üst bantta kafe logosu (varsa fincan çiziminin yerine) */
  let shown;
  function applyBrand() {
    const logo = Store.S.settings?.brand?.logo || '';
    if (logo === shown) return; shown = logo;
    const brand = document.querySelector('.top .brand'); if (!brand) return;
    brand.querySelector('.brand-logo')?.remove();
    brand.classList.toggle('has-logo', !!logo);
    if (logo) brand.insertAdjacentHTML('afterbegin', `<img class="brand-logo" src="${esc(logo)}" alt="">`);
  }

  return { choose, shrink, field, bindField, forget, applyBrand };
})();
