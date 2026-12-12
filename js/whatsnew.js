/* FöyPlus — Yenilikler: güncellemeden sonra bir kez gösterilen kısa liste.
   Yeni sürümde SURUM'u değiştirip LISTE'yi güncelleyin. Ayarlar → Uygulama'dan her zaman açılabilir. */
window.WhatsNew = (() => {
  const SURUM = '2026-12-12', KEY = 'foyplus-yenilik';
  const LISTE = [
    { t: 'Kat planı ve alanlar', d: 'Masaları kafedeki yerlerine dizin; iç salon, bahçe gibi alanlar sekme olarak görünür.', go: '#masalar', btn: 'Masalar' },
    { t: 'Fişler ve Müşteriler', d: 'Her satış fişini görün, paylaşın ya da stoğu geri ekleyerek iptal edin. Sadakat müşterileri kendi sayfasında.', go: '#fisler', btn: 'Fişler', owner: true },
    { t: 'Ürün fotoğrafları, logo, kapak', d: 'Menü\'de ürüne fotoğraf ekleyin; logo ve kapak Ayarlar → İşletme\'de. QR menü fotoğraflı görünür.', go: '#menu', btn: 'Menü' },
    { t: 'Alerjenler', d: '14 alerjen ve vegan/vejetaryen işaretleri; reçeteden öneri yapılır, QR menüde görünür.', go: '#menu', btn: 'Menü' },
    { t: 'Paylaşım kartları', d: 'Instagram hikâyesi ya da gönderi görseli: ürün, happy hour, sadakat, menü, etkinlik.', go: '#menu', btn: 'Menü', owner: true },
    { t: 'Ürün arama ve kısayollar', d: 'Adisyon ekranında ürün arayın. Bilgisayarda: / arama, masa no + Enter, H hesap al. ? tuşu tüm kısayolları gösterir.', keys: true },
    { t: 'Bağlantı durumu', d: 'İnternet giderse sağ üstte "Çevrimdışı · N bekliyor" yazar; dokununca ne olduğunu anlatır.' },
  ];
  function open() {
    const owner = Auth.role !== 'staff', items = LISTE.filter(x => owner || !x.owner);
    const b = App.sheet('Yenilikler', `<p class="muted" style="margin:0 0 12px">FöyPlus'a son eklenenler.</p>
      <ol class="wn">${items.map((x, i) => `<li><div class="grow"><b>${Store.esc(x.t)}</b><span>${Store.esc(x.d)}</span></div>
        ${x.go ? `<button class="btn sm" data-wn="${i}">${Store.esc(x.btn)}</button>` : x.keys ? `<button class="btn sm" data-wn-keys>Kısayollar</button>` : ''}</li>`).join('')}</ol>
      <div class="sheet-foot"><button class="btn primary" data-close>Tamam</button></div>`, { onClose: seen });
    b.querySelectorAll('[data-wn]').forEach(x => x.onclick = () => { seen(); App.closeSheet(); location.hash = items[+x.dataset.wn].go; });
    b.querySelector('[data-wn-keys]')?.addEventListener('click', () => { seen(); Keys.sheet(); });
  }
  const seen = () => { try { localStorage.setItem(KEY, SURUM); } catch (e) { } };
  /* girişten sonra bir kez: daha önce hiç açılmamış (yeni kurulum) cihazda gösterme, sadece işaretle */
  function maybe() {
    let v = null; try { v = localStorage.getItem(KEY); } catch (e) { }
    if (v === SURUM) return;
    if (v == null && !localStorage.getItem('foyplus-theme') && !localStorage.getItem('foyplus-tview')) return seen();
    setTimeout(() => { if (document.getElementById('sheet')?.hidden !== false) open(); }, 1200);
  }
  return { open, maybe };
})();
