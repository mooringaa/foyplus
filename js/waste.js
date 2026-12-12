/* FöyPlus — fire kaydı: dökülen, bozulan, son kullanma tarihi geçen, personelin tükettiği.
   Malzeme ya da ürün seçilir; stoktan düşer ve maliyeti "Fire" gideri olarak kaydedilir
   (giderler net kârdan düştüğü için kâr hesabı doğru kalır). */
window.Waste = (() => {
  const { S, esc, tl, toast, qtyFmt, unitLabel } = Store;
  const REASONS = ['Döküldü / kırıldı', 'Bozuldu', 'Son kullanma tarihi geçti', 'Personel tüketimi', 'Deneme / tadım', 'Diğer'];
  const r2 = x => Math.round(x * 100) / 100;

  function open(preset = {}) {
    const ings = Store.ingredients(), prods = Store.products();
    const o = { type: preset.type || (ings.length ? 'ing' : 'prod'), id: preset.id || '', qty: '', reason: REASONS[0], note: '' };
    const b = App.sheet('Fire kaydı', '', { wide: false });
    function cost() {
      const q = +String(o.qty).replace(',', '.') || 0;
      if (o.type === 'ing') { const i = S.ing.get(o.id); return i ? r2((+i.cost || 0) * q) : 0; }
      const p = S.prod.get(o.id); return p ? r2(Store.costOf(p, '') * q) : 0;
    }
    function draw() {
      const i = o.type === 'ing' ? S.ing.get(o.id) : null;
      b.innerHTML = `
        <div class="seg" role="group" aria-label="Ne fire oldu"><button type="button" data-t="ing" aria-pressed="${o.type === 'ing'}">Malzeme</button><button type="button" data-t="prod" aria-pressed="${o.type === 'prod'}">Ürün</button></div>
        <p class="small muted" style="margin:6px 0 0">${o.type === 'ing' ? 'Ör. dökülen süt, bozulan krema.' : 'Ör. bozulan tatlı, yere düşen kahve: ürünün reçetesindeki malzemeler stoktan düşer.'}</p>
        <div class="row">
          <label class="f" style="flex:2 1 200px"><span>${o.type === 'ing' ? 'Malzeme' : 'Ürün'}</span><select id="w-id"><option value="">Seçin…</option>${(o.type === 'ing' ? ings : prods).map(x => `<option value="${esc(x.id)}" ${x.id === o.id ? 'selected' : ''}>${esc(x.name)}${o.type === 'ing' ? ` (${unitLabel(x.unit)})` : ''}</option>`).join('')}</select></label>
          <label class="f" style="flex:1 1 110px"><span>Miktar ${i ? `(${unitLabel(i.unit)})` : o.type === 'prod' ? '(adet)' : ''}</span><input id="w-q" inputmode="decimal" value="${esc(o.qty)}" placeholder="${o.type === 'ing' && i ? (i.unit === 'adet' ? '1' : '250') : '1'}"></label>
        </div>
        <div class="f"><span>Neden</span><div class="pchips">${REASONS.map(r => `<button type="button" class="btn sm ${o.reason === r ? 'primary' : ''}" data-r="${esc(r)}">${esc(r)}</button>`).join('')}</div></div>
        <label class="f"><span>Not <small class="muted">(isteğe bağlı)</small></span><input id="w-note" maxlength="100" value="${esc(o.note)}" placeholder="ör. akşam kapanışta"></label>
        <p class="waste-cost">Maliyet: <b class="money" id="w-cost">${tl(cost())}</b>${i && o.qty ? ` <span class="muted small">· stokta kalacak: ${qtyFmt(Math.max(0, (+i.stock || 0) - (+String(o.qty).replace(',', '.') || 0)), i.unit)}</span>` : ''}</p>
        <div class="sheet-foot"><button class="btn" data-close>Vazgeç</button><button class="btn primary" id="w-ok">Fireyi kaydet</button></div>`;
      b.querySelectorAll('[data-t]').forEach(x => x.onclick = () => { o.type = x.dataset.t; o.id = ''; draw(); });
      b.querySelectorAll('[data-r]').forEach(x => x.onclick = () => { o.reason = x.dataset.r; draw(); });
      b.querySelector('#w-id').onchange = e => { o.id = e.target.value; draw(); };
      const q = b.querySelector('#w-q'); q.oninput = () => { o.qty = q.value; b.querySelector('#w-cost').textContent = tl(cost()); };
      q.onchange = () => draw();
      b.querySelector('#w-note').oninput = e => { o.note = e.target.value; };
      b.querySelector('#w-ok').onclick = save;
    }
    async function save() {
      const q = +String(o.qty).replace(',', '.') || 0;
      if (!o.id) return toast(o.type === 'ing' ? 'Malzeme seçin' : 'Ürün seçin');
      if (q <= 0) return toast('Miktar girin');
      let name, unit, recipe;
      if (o.type === 'ing') { const i = S.ing.get(o.id); name = i.name; unit = i.unit; recipe = [{ ing: i.id, qty: 1 }]; }
      else { const p = S.prod.get(o.id); name = p.name; unit = 'adet'; recipe = Store.recipeOf(p, ''); }
      const amount = cost();
      try {
        await Store.addDoc('expenses', { ts: Date.now(), cat: 'Fire', amount, kind: 'fire', reason: o.reason,
          note: `${qtyFmt(q, unit)} ${name} · ${o.reason}${o.note.trim() ? ' · ' + o.note.trim() : ''}`,
          item: { type: o.type, id: o.id, name, qty: q, unit }, by: Auth.user?.email || '' });
      } catch (e) { return toast('Kaydedilemedi; bağlantıyı kontrol edin'); }
      if (recipe.length) Store.moveStock(recipe, q, -1);
      App.closeSheet(); toast(`Fire kaydedildi · ${tl(amount)}`);
    }
    draw();
  }
  return { open, REASONS };
})();
