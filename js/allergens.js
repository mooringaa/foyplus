/* FöyPlus — alerjenler (Türk Gıda Kodeksi / AB 1169/2011 Ek II'deki 14 alerjen) ve beslenme işaretleri.
   Uygulamada (ürün düzenleme, Menü) ve QR menüde ortak kullanılır. */
window.Allergens = (() => {
  const LIST = [
    { k: 'gluten', name: 'Gluten', hint: 'buğday, arpa, çavdar, yulaf', re: /\bun\b|ekmek|buğday|arpa|çavdar|yulaf|bisküvi|kurabiye|galeta|simit|kruvasan|croissant|lavaş|tortilla|makarna|irmik|bulgur|malt|pasta tabanı|waffle|kek/ },
    { k: 'sut', name: 'Süt', hint: 'laktoz dahil', re: /süt|krema|kaymak|peynir|tereyağ|yoğurt|labne|mascarpone|cheddar|kaşar|lor|dondurma|whey|milk/ },
    { k: 'yumurta', name: 'Yumurta', re: /yumurta|mayonez|beze|egg/ },
    { k: 'yemis', name: 'Sert kabuklu yemiş', hint: 'fındık, ceviz, badem, antep fıstığı…', re: /fındık|ceviz|badem|antep|fıstık(?! ezmesi)|kaju|pekan|makadamya|nutella|pralin|hazelnut|almond/ },
    { k: 'yerfistigi', name: 'Yer fıstığı', re: /yer ?fıstığı|fıstık ezmesi|peanut/ },
    { k: 'soya', name: 'Soya', re: /soya|soy\b|tofu|edamame/ },
    { k: 'susam', name: 'Susam', re: /susam|tahin|sesame/ },
    { k: 'kabuklu', name: 'Kabuklular', hint: 'karides, yengeç, ıstakoz', re: /karides|yengeç|ıstakoz|kerevit/ },
    { k: 'yumusakca', name: 'Yumuşakçalar', hint: 'midye, kalamar, ahtapot', re: /midye|kalamar|ahtapot|istiridye/ },
    { k: 'balik', name: 'Balık', re: /balık|ton balığı|somon|hamsi|ançüez|levrek/ },
    { k: 'kereviz', name: 'Kereviz', re: /kereviz/ },
    { k: 'hardal', name: 'Hardal', re: /hardal|mustard/ },
    { k: 'sulfit', name: 'Sülfit', hint: 'kuru meyve, şarap, sirke', re: /sülfit|kuru (üzüm|kayısı|incir)|şarap|sirke/ },
    { k: 'aci_bakla', name: 'Acı bakla', hint: 'lupin', re: /acı bakla|lupin/ },
  ];
  const DIET = [
    { k: 'vegan', name: 'Vegan' },
    { k: 'vejetaryen', name: 'Vejetaryen' },
  ];
  const byK = Object.fromEntries([...LIST, ...DIET].map(a => [a.k, a]));
  const name = k => byK[k]?.name || '';
  const clean = arr => (Array.isArray(arr) ? arr : []).filter(k => byK[k]);

  /* reçetedeki malzeme adlarından öneri (yalnızca öneri; işaretlemeyi kullanıcı yapar) */
  function suggest(ingredientNames) {
    const text = ingredientNames.map(n => String(n || '').toLocaleLowerCase('tr')).join(' | ');
    return LIST.filter(a => a.re.test(text)).map(a => a.k);
  }

  /* kısa gösterim: "İçerir: Süt, Gluten" + beslenme rozetleri */
  function badges(p, esc) {
    const al = clean(p.allergens).filter(k => LIST.some(a => a.k === k)), dt = clean(p.diet).filter(k => DIET.some(a => a.k === k));
    if (!al.length && !dt.length) return '';
    return `<span class="alg">${dt.map(k => `<i class="alg-diet">${esc(name(k))}</i>`).join('')}${al.length ? `<i class="alg-list">İçerir: ${al.map(k => esc(name(k))).join(', ')}</i>` : ''}</span>`;
  }
  return { LIST, DIET, name, clean, suggest, badges };
})();
