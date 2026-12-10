/* FöyPlus — satış kuralları: happy hour ve otomatik tükendi (Ayarlar bölümü)
 *   settings/main.happy        [{name, on, days:[1..7] (Pzt=1, boş = her gün), from:'14:00', to:'17:00', pct, cats:[] (boş = tüm menü)}]
 *   settings/main.autoSoldOut  true → reçetesindeki bir malzemenin stoğu biten ürün tükendi sayılır
 * Fiyat hesabı Store.salePrice'ta; QR menüde aynı kural sunucuda (qr_order) uygulanır.
 */
window.Rules = (() => {
  const { S, esc, toast, save } = Store;
  const DAYS = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'];
  let draft = null;
  const blank = () => ({ name: 'Happy hour', on: true, days: [1, 2, 3, 4, 5], from: '14:00', to: '17:00', pct: 20, cats: [] });
  const owner = () => Auth.role !== 'staff';
  const cats = () => [...new Set(Store.products().map(p => p.cat || 'Diğer'))];
  const summary = r => `${r.days?.length && r.days.length < 7 ? r.days.map(d => DAYS[d - 1]).join(', ') : 'Her gün'} ${r.from}–${r.to} · %${r.pct}${r.cats?.length ? ' · ' + r.cats.join(', ') : ' · tüm menü'}`;

  function ruleHtml(r, i) {
    return `<div class="hh-rule card" data-r="${i}">
      <div class="row">
        <label class="f" style="flex:2 1 160px"><span>Ad</span><input class="h-name" maxlength="30" value="${esc(r.name)}"></label>
        <label class="f"><span>İndirim %</span><input class="h-pct" type="number" min="1" max="90" inputmode="numeric" value="${esc(r.pct)}"></label>
        <label class="chk" style="align-self:end;padding-bottom:10px"><input type="checkbox" class="h-on" ${r.on !== false ? 'checked' : ''}> <span>Açık</span></label>
        <button type="button" class="icon-btn" data-del-r="${i}" aria-label="Kuralı sil" style="align-self:end">✕</button>
      </div>
      <div class="chips h-days">${DAYS.map((d, k) => `<label class="chip-chk"><input type="checkbox" value="${k + 1}" ${(r.days || []).includes(k + 1) ? 'checked' : ''}><span>${d}</span></label>`).join('')}</div>
      <div class="row">
        <label class="f"><span>Başlangıç</span><input class="h-from" type="time" value="${esc(r.from)}"></label>
        <label class="f"><span>Bitiş</span><input class="h-to" type="time" value="${esc(r.to)}"></label>
      </div>
      <div class="f"><span>Kategoriler <small class="muted">(hiçbiri seçili değilse tüm menü)</small></span>
        <div class="chips h-cats">${cats().map(c => `<label class="chip-chk"><input type="checkbox" value="${esc(c)}" ${(r.cats || []).includes(c) ? 'checked' : ''}><span>${esc(c)}</span></label>`).join('')}</div></div>
    </div>`;
  }

  function settingsHtml() {
    const list = S.settings.happy || [];
    if (!owner()) return `<section class="set" id="s-kural"><div class="set-h"><h2>Happy hour</h2></div>
      <p class="muted small" style="margin:0">${list.filter(r => r.on !== false).map(r => esc(r.name) + ': ' + esc(summary(r))).join('<br>') || 'Tanımlı indirim saati yok.'}</p></section>`;
    draft = draft || JSON.parse(JSON.stringify(list));
    const now = Store.products().map(p => Store.happyRule(p)).find(Boolean);
    return `<section class="set" id="s-kural">
      <div class="set-h"><h2>Happy hour ve tükendi</h2><p>Belirli gün ve saatlerde seçtiğiniz kategorilerde otomatik indirim. Masaya eklenen ürün o anki fiyatla girer; QR menüde de indirimli fiyat görünür.</p></div>
      ${now ? `<p class="note" style="margin:0">Şu an geçerli: <b>${esc(now.name)}</b> · ${esc(summary(now))}</p>` : ''}
      <form class="set-form" id="f-hh" novalidate>
        <div id="hh-list" class="hh-list">${draft.map(ruleHtml).join('') || '<p class="muted small" style="margin:0">Henüz kural yok.</p>'}</div>
        <div><button type="button" class="btn sm" data-add-r>+ Happy hour ekle</button></div>
        <label class="chk"><input type="checkbox" id="auto-out" ${S.settings.autoSoldOut ? 'checked' : ''}> <span>Reçetesindeki bir malzemenin stoğu biten ürünü otomatik "tükendi" say</span></label>
        <p class="small muted" style="margin:0">Stok sayımlarınız düzenliyse açın; değilse ürünleri Masalar → "Tükendi işaretle" ya da Menü'den elle işaretleyin.</p>
        <div class="set-actions"><button class="btn primary" type="submit">Kaydet</button></div>
      </form>
    </section>`;
  }

  function collect(f) {
    f.querySelectorAll('[data-r]').forEach(row => {
      const r = draft[+row.dataset.r], g = s => row.querySelector(s);
      r.name = g('.h-name').value.trim() || 'Happy hour'; r.pct = Math.max(1, Math.min(90, Math.round(+g('.h-pct').value || 0))); r.on = g('.h-on').checked;
      r.from = g('.h-from').value || '00:00'; r.to = g('.h-to').value || '23:59';
      r.days = [...row.querySelectorAll('.h-days input:checked')].map(i => +i.value);
      r.cats = [...row.querySelectorAll('.h-cats input:checked')].map(i => i.value);
    });
  }
  function bindSettings(el) {
    const f = el.querySelector('#f-hh'); if (!f) return;
    const redraw = () => { f.querySelector('#hh-list').innerHTML = draft.map(ruleHtml).join('') || '<p class="muted small" style="margin:0">Henüz kural yok.</p>'; };
    f.onclick = e => {
      if (e.target.closest('[data-add-r]')) { collect(f); draft.push(blank()); return redraw(); }
      const d = e.target.closest('[data-del-r]'); if (d) { collect(f); draft.splice(+d.dataset.delR, 1); return redraw(); }
    };
    f.onsubmit = e => {
      e.preventDefault(); collect(f);
      if (draft.some(r => r.from === r.to)) return toast('Başlangıç ve bitiş saati aynı olamaz');
      save('settings', { ...S.settings, id: 'main', happy: draft.map(r => ({ ...r })), autoSoldOut: f.querySelector('#auto-out').checked });
      draft = null; toast('Kaydedildi'); App.render(true);
    };
  }
  return { settingsHtml, bindSettings };
})();
