/* FöyPlus — KVKK yardımcıları (uygulamada ve müşteri kart sayfasında ortak)
   1) Kart kodu: müşterinin kart sayfasında her dakika değişen 4 haneli kod.
      Kod, kartın gizli anahtarından (yalnızca kart bağlantısında ve işletmede bulunur) HMAC ile üretilir.
      KVKK İlke Kararı 2026/266: kasada yalnızca telefon numarası söylenerek damga/ödül işlemi yapılmamalı.
   2) Aydınlatma metni: Ayarlar → Sadakat'teki veri sorumlusu bilgileriyle oluşturulan şablon.
      Şablondur; işletmenin kendi avukatı ya da danışmanıyla gözden geçirilmelidir. */
window.Kvkk = (() => {
  const WIN = 60e3;                 // kod 60 saniyede bir değişir
  const TEXT_V = '2026-12';         // aydınlatma metni sürümü (kart açılırken kaydedilir)

  async function codeAt(key, win) {
    const enc = new TextEncoder();
    const k = await crypto.subtle.importKey('raw', enc.encode(String(key)), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    const sig = new Uint8Array(await crypto.subtle.sign('HMAC', k, enc.encode('foyplus-kart:' + win)));
    const n = ((sig[0] << 24) | (sig[1] << 16) | (sig[2] << 8) | sig[3]) >>> 0;
    return String(n % 10000).padStart(4, '0');
  }
  const now = () => Math.floor(Date.now() / WIN);
  const current = key => codeAt(key, now());
  /* saat farkına tolerans: bir önceki ve bir sonraki dakikanın kodu da kabul */
  async function verify(key, input) {
    const v = String(input || '').replace(/\D/g, ''); if (!key || v.length !== 4) return false;
    const w = now();
    for (const d of [0, -1, 1, -2]) if (await codeAt(key, w + d) === v) return true;
    return false;
  }
  const secondsLeft = () => Math.ceil((WIN - (Date.now() % WIN)) / 1000);

  /* aydınlatma metni (HTML). info: { owner, address, contact }, biz: işletme adı */
  function text(info = {}, biz = '') {
    const e = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const owner = info.owner || biz || '[İşletme unvanı / sahibinin adı]', addr = info.address || '[İşletme adresi]', contact = info.contact || '[e-posta ya da telefon]';
    return `<h3>Sadakat kartı aydınlatma metni</h3>
      <p><b>Veri sorumlusu:</b> ${e(owner)}${biz && biz !== owner ? ` (${e(biz)})` : ''}, ${e(addr)}.</p>
      <p><b>Hangi verileriniz işlenir:</b> Telefon numaranız, isteğe bağlı olarak adınız; kartınızdaki damga, ödül, ziyaret ve harcama bilgileriniz.</p>
      <p><b>Ne amaçla:</b> Sadakat kartınızı oluşturmak ve yürütmek; damga ve ödüllerinizi takip etmek; kartınızın bağlantısını size iletmek; kart işlemlerinde kimliğinizi doğrulamak.</p>
      <p><b>Hukuki sebep:</b> Sadakat programı üyeliğinize ilişkin sözleşmenin kurulması ve ifası (6698 sayılı KVKK m.5/2-c). Kampanya ve fırsat mesajları yalnızca ayrıca vereceğiniz onaya dayanır; onay vermeseniz de karttan aynen yararlanırsınız.</p>
      <p><b>Kimlere aktarılır:</b> Verileriniz üçüncü kişilerle paylaşılmaz; yalnızca işletmenin kullandığı kasa yazılımının bulut sunucularında saklanır.</p>
      <p><b>Ne kadar saklanır:</b> Kartınız kullanıldığı sürece; kartınızı sildiğinizde ya da 2 yıl hiç kullanılmadığında silinir.</p>
      <p><b>Haklarınız (KVKK m.11):</b> Verilerinizin işlenip işlenmediğini öğrenme, bilgi isteme, düzeltilmesini ya da silinmesini isteme, itiraz etme ve zararınızın giderilmesini isteme haklarınız vardır. Kartınızı ve verilerinizi kart sayfanızdan kendiniz silebilir ya da ${e(contact)} üzerinden başvurabilirsiniz.</p>`;
  }
  const filled = info => !!(info?.owner && info?.address && info?.contact);
  return { current, verify, secondsLeft, text, filled, TEXT_V };
})();
