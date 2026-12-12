/* FöyPlus — çizimler: kategori simgeleri ve boş ekran çizimleri.
   Hepsi satır içi SVG; renkleri temadan alır (currentColor ve CSS değişkenleri), koyu temada da uyumludur. */
window.Art = (() => {
  const S = 'fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"';
  const ICONS = {
    kahve: `<path d="M5 10h11v4a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5z"/><path d="M16 11.5h1.5a2.5 2.5 0 0 1 0 5H16"/><path d="M9 3.5c-.8 1.2.8 1.8 0 3M12.5 3.5c-.8 1.2.8 1.8 0 3"/><path d="M4 21h14"/>`,
    cay: `<path d="M8.5 5h7l-1 4.5c-.4 1.6.6 3.2.6 4.8 0 3-1.8 4.7-3.1 4.7s-3.1-1.7-3.1-4.7c0-1.6 1-3.2.6-4.8z"/><path d="M6 21h12"/><path d="M9.2 9h5.6"/>`,
    soguk: `<path d="M6.5 7h11l-1.4 13a1 1 0 0 1-1 .9H8.9a1 1 0 0 1-1-.9z"/><path d="M13 7l2.5-4.5h2.5"/><rect x="9.2" y="10" width="2.6" height="2.6" rx=".5"/><rect x="12.4" y="12.6" width="2.6" height="2.6" rx=".5"/>`,
    tatli: `<path d="M3.5 13.5 18.5 7l2 6.5z"/><path d="M3.5 13.5V19h17v-5.5"/><path d="M3.5 16.2h17"/><circle cx="16.8" cy="4.8" r="1.3"/>`,
    kahvalti: `<path d="M12 4.5c3.9 0 6.5 2.3 7.4 5.3.8 2.9-.5 4.7.4 6.9.7 1.8-.9 3.3-3 3.3H6.8C4 20 3 17.7 3.8 15.6c.9-2.5-.5-3.9.6-6.3C5.7 6.5 8.4 4.5 12 4.5z"/><circle cx="11.5" cy="12.5" r="3.2"/>`,
    tost: `<path d="M3.5 15.5 12 5l8.5 10.5z"/><path d="M3.5 15.5v2.5h17v-2.5"/><path d="M6.5 13.5c1.5.9 3 .9 4.5 0s3-.9 4.5 0 2 .6 2.5.3"/>`,
    sise: `<path d="M10 2.5h4v3l1.5 2.5v12a1.5 1.5 0 0 1-1.5 1.5h-4A1.5 1.5 0 0 1 8.5 20V8L10 5.5z"/><path d="M8.5 11h7M8.5 16h7"/>`,
    salata: `<path d="M3.5 11.5h17a8.5 8.5 0 0 1-17 0z"/><path d="M7 11.5c0-3 2-5.5 4.5-5.5M12 11.5c.2-2.8 2.2-5 4.8-5.2M15.5 11.5c.6-1.6 2-2.6 3.5-2.8"/>`,
    diger: `<path d="M7 3v8M4.5 3v4.5A2.5 2.5 0 0 0 7 10a2.5 2.5 0 0 0 2.5-2.5V3"/><path d="M7 11v10"/><path d="M17 21V3c-2.2 1.2-3.5 3.8-3.5 7.5V13H17"/>`,
    foto: `<path d="M4 8h3l1.6-2.5h6.8L17 8h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13.2" r="3.5"/>`,
  };
  /* kategori adından simge: önce özel durumlar ("Soğuk kahveler" soğuk içecek sayılır) */
  const RULES = [
    ['soguk', /soğuk|ice|buzlu|frape|frappe|limonata|smoothie|milkshake|cold/],
    ['cay', /çay|chai|bitki|matcha|sahlep|ıhlamur/],
    ['kahve', /kahve|espresso|latte|americano|filtre|mocha|cappuccino|coffee|türk/],
    ['tatli', /tatlı|pasta|kek|cheesecake|brownie|kurabiye|cookie|sebastian|dondurma|waffle|kruvasan|croissant|fırın/],
    ['kahvalti', /kahvaltı|omlet|yumurta|menemen|brunch/],
    ['salata', /salata|bowl|vegan/],
    ['tost', /tost|sandviç|sandvic|wrap|börek|simit|poğaça|atıştırma|yiyecek|yemek|burger|pizza|makarna/],
    ['sise', /su\b|soda|meşrubat|kola|içecek|gazoz|şişe|ayran/],
  ];
  const kindOf = name => { const n = String(name || '').toLocaleLowerCase('tr'); return (RULES.find(([, re]) => re.test(n)) || ['diger'])[0]; };
  const icon = (k, cls = 'ic') => `<svg class="${cls}" viewBox="0 0 24 24" ${S} aria-hidden="true">${ICONS[k] || ICONS.diger}</svg>`;
  const catIcon = (name, cls) => icon(kindOf(name), cls);

  /* boş ekran çizimleri (160×110). Renkler: --crema (vurgu), --panel2 (zemin), --espresso (koyu), --line */
  const D = {
    masalar: `<ellipse cx="80" cy="96" rx="58" ry="7" fill="var(--panel2)"/>
      <rect x="52" y="22" width="22" height="9" rx="4.5" fill="var(--line)"/><rect x="86" y="22" width="22" height="9" rx="4.5" fill="var(--line)"/>
      <rect x="52" y="82" width="22" height="9" rx="4.5" fill="var(--line)"/><rect x="86" y="82" width="22" height="9" rx="4.5" fill="var(--line)"/>
      <rect x="34" y="34" width="92" height="44" rx="12" fill="var(--paper)" stroke="var(--espresso)" stroke-width="2.5"/>
      <path d="M71 49h16v7a8 8 0 0 1-8 8 8 8 0 0 1-8-8z" fill="var(--crema)"/><path d="M87 52h3a3.5 3.5 0 0 1 0 7h-3" fill="none" stroke="var(--crema)" stroke-width="2.4"/>
      <path d="M76 40c-1.4 2 1.4 3 0 5M82 40c-1.4 2 1.4 3 0 5" fill="none" stroke="var(--espresso)" stroke-width="2" stroke-linecap="round" opacity=".5"/>`,
    fis: `<ellipse cx="80" cy="100" rx="44" ry="6" fill="var(--panel2)"/>
      <path d="M50 10h60v84l-7.5-5-7.5 5-7.5-5-7.5 5-7.5-5-7.5 5-7.5-5-7.5 5z" fill="var(--paper)" stroke="var(--espresso)" stroke-width="2.5" stroke-linejoin="round"/>
      <path d="M62 30h36M62 42h24M62 54h30" stroke="var(--line)" stroke-width="4" stroke-linecap="round"/>
      <path d="M62 70h36" stroke="var(--crema)" stroke-width="5" stroke-linecap="round"/>`,
    paket: `<ellipse cx="80" cy="100" rx="50" ry="6" fill="var(--panel2)"/>
      <path d="M44 36h72l-6 60H50z" fill="var(--crema)" stroke="var(--espresso)" stroke-width="2.5" stroke-linejoin="round"/>
      <path d="M64 36v-6a16 16 0 0 1 32 0v6" fill="none" stroke="var(--espresso)" stroke-width="2.5"/>
      <path d="M72 62h16v6a8 8 0 0 1-16 0z" fill="var(--paper)"/><path d="M88 64h2.5a3 3 0 0 1 0 6H88" fill="none" stroke="var(--paper)" stroke-width="2.2"/>`,
    stok: `<ellipse cx="80" cy="100" rx="60" ry="6" fill="var(--panel2)"/>
      <rect x="26" y="40" width="34" height="56" rx="8" fill="var(--paper)" stroke="var(--espresso)" stroke-width="2.5"/><rect x="24" y="32" width="38" height="10" rx="3" fill="var(--espresso)"/>
      <rect x="31" y="62" width="24" height="30" rx="5" fill="var(--crema)"/>
      <rect x="68" y="28" width="34" height="68" rx="8" fill="var(--paper)" stroke="var(--espresso)" stroke-width="2.5"/><rect x="66" y="20" width="38" height="10" rx="3" fill="var(--espresso)"/>
      <rect x="73" y="70" width="24" height="22" rx="5" fill="var(--line)"/>
      <rect x="110" y="52" width="28" height="44" rx="7" fill="var(--paper)" stroke="var(--espresso)" stroke-width="2.5"/><rect x="108" y="45" width="32" height="9" rx="3" fill="var(--espresso)"/>
      <circle cx="119" cy="80" r="3" fill="var(--crema)"/><circle cx="127" cy="86" r="3" fill="var(--crema)"/><circle cx="121" cy="89" r="3" fill="var(--crema)"/>`,
    kasa: `<ellipse cx="80" cy="100" rx="58" ry="6" fill="var(--panel2)"/>
      <rect x="30" y="52" width="100" height="42" rx="8" fill="var(--paper)" stroke="var(--espresso)" stroke-width="2.5"/>
      <rect x="30" y="52" width="100" height="12" rx="6" fill="var(--espresso)"/><rect x="68" y="76" width="24" height="5" rx="2.5" fill="var(--line)"/>
      <circle cx="58" cy="34" r="14" fill="var(--crema)" stroke="var(--espresso)" stroke-width="2.5"/><path d="M54 29h8M54 34h7M58 28v12" stroke="var(--espresso)" stroke-width="2.2" stroke-linecap="round"/>
      <circle cx="98" cy="38" r="10" fill="var(--crema)" stroke="var(--espresso)" stroke-width="2.5"/>`,
    analiz: `<ellipse cx="80" cy="100" rx="58" ry="6" fill="var(--panel2)"/>
      <path d="M28 94V20M28 94h106" stroke="var(--espresso)" stroke-width="2.5" stroke-linecap="round"/>
      <rect x="40" y="66" width="16" height="26" rx="4" fill="var(--line)"/><rect x="64" y="50" width="16" height="42" rx="4" fill="var(--line)"/>
      <rect x="88" y="58" width="16" height="34" rx="4" fill="var(--line)"/><rect x="112" y="34" width="16" height="58" rx="4" fill="var(--crema)"/>
      <path d="M48 56l24-16 24 8 24-22" fill="none" stroke="var(--espresso)" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="1 7"/>`,
    menu: `<ellipse cx="80" cy="100" rx="50" ry="6" fill="var(--panel2)"/>
      <rect x="46" y="10" width="68" height="86" rx="8" fill="var(--paper)" stroke="var(--espresso)" stroke-width="2.5"/>
      <path d="M58 26h44" stroke="var(--crema)" stroke-width="5" stroke-linecap="round"/>
      <path d="M58 42h28M58 54h24M58 66h30M58 78h20" stroke="var(--line)" stroke-width="4" stroke-linecap="round"/>
      <path d="M96 42h6M96 54h6M96 66h6M96 78h6" stroke="var(--espresso)" stroke-width="4" stroke-linecap="round" opacity=".55"/>`,
  };
  D.fisler = D.fis; D.ayarlar = D.masalar;
  const empty = kind => `<svg class="art" viewBox="0 0 160 110" aria-hidden="true">${D[kind] || D.masalar}</svg>`;

  /* ekrandaki boş durum kutularına çizim ekle (App her çizimden sonra çağırır) */
  function decorate(root, view) {
    root.querySelectorAll('.empty:not(.has-art)').forEach(e => { e.classList.add('has-art'); e.insertAdjacentHTML('afterbegin', empty(view)); });
  }
  return { icon, catIcon, kindOf, empty, decorate };
})();
