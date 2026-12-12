/* FöyPlus — klavye kısayolları (bilgisayardaki kasa için)
   /        ürün ara (adisyon ekranında)
   3 Enter  Masa 3'ü aç (Masalar ekranında numarayı yazıp Enter)
   H        hesap al (adisyon ekranında)
   D        duraklat / devam et
   Esc      pencereyi kapat; adisyondan masalara dön
   ?        kısayol listesi */
window.Keys = (() => {
  const LIST = [
    ['/', 'Ürün aramaya git (adisyon ekranında)'],
    ['Masa no + Enter', 'Masalar ekranında numarayı yazıp Enter: o masayı açar (ör. 1 2 Enter → Masa 12)'],
    ['Enter', 'Aramada tek ürün kaldıysa onu ekler'],
    ['H', 'Hesap al (adisyon ekranında)'],
    ['D', 'Duraklat / devam et'],
    ['Esc', 'Pencereyi kapatır; adisyon ekranından masalara döner'],
    ['Ok tuşları', 'Kat planı düzenlenirken seçili masayı ya da etiketi bir kare taşır'],
    ['?', 'Bu listeyi açar'],
  ];
  let buf = '', bufT, hint;
  const typing = e => e.target.closest?.('input, textarea, select, [contenteditable]');
  const sheetOpen = () => !document.getElementById('sheet')?.hidden;
  const tableView = () => /^#masalar-\d+$/.test(location.hash);

  function show() {
    if (!hint) { hint = document.createElement('div'); hint.className = 'key-hint'; document.body.append(hint); }
    hint.textContent = buf ? `Masa ${buf} · Enter ile aç` : ''; hint.classList.toggle('show', !!buf);
  }
  function sheet() {
    App.sheet('Klavye kısayolları', `<table class="keys-t"><tbody>${LIST.map(([k, d]) => `<tr><td><kbd>${Store.esc(k)}</kbd></td><td>${Store.esc(d)}</td></tr>`).join('')}</tbody></table>
      <div class="sheet-foot"><button class="btn primary" data-close>Tamam</button></div>`);
  }
  function click(sel) { const b = document.querySelector(`#v-masalar ${sel}`); if (b && !b.disabled) { b.click(); return true; } return false; }

  document.addEventListener('keydown', e => {
    if (e.metaKey || e.ctrlKey || e.altKey || typing(e)) return;
    if (e.key === '?') { e.preventDefault(); return sheet(); }
    if (sheetOpen()) return;
    const onTables = App.current === 'masalar';
    if (e.key === 'Escape' && tableView()) { location.hash = '#masalar'; return; }
    if (!onTables) return;
    if (tableView()) {
      if (e.key === '/') { e.preventDefault(); Tables.focusSearch(); return; }
      const k = e.key.toLocaleLowerCase('tr');
      if (k === 'h') { if (click('.tk-acts [data-act=pay]')) e.preventDefault(); return; }
      if (k === 'd') { if (click('.tk-acts [data-act=pause]') || click('.tk-acts [data-act=resume]')) e.preventDefault(); return; }
      return;
    }
    // Masalar ekranı: numara yaz, Enter ile aç
    if (/^\d$/.test(e.key)) {
      buf = (buf + e.key).slice(-3); clearTimeout(bufT); bufT = setTimeout(() => { buf = ''; show(); }, 2500); show(); return;
    }
    if (e.key === 'Backspace' && buf) { buf = buf.slice(0, -1); show(); return; }
    if (e.key === 'Enter' && buf) {
      const no = +buf; buf = ''; show();
      if (no >= 1 && no <= (Store.S.settings.tableCount || 10)) location.hash = '#masalar-' + no;
      else Store.toast(`Masa ${no} yok`);
    }
    if (e.key === 'Escape' && buf) { buf = ''; show(); }
  }, true);   // yakalama aşaması: pencere kapatan Esc'ten önce çalışır, açık pencereyi görür
  return { sheet, LIST };
})();
