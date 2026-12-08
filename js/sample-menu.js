/* FöyPlus — örnek kafe menüsü
 * Kurulum sihirbazında "Örnek menüyle başla" seçilirse yeni işletmeye yazılır.
 * Fiyatlar ve maliyetler tahminidir (Aralık 2026); stoklar 0 başlar. Kullanıcı Menü ve Stok'tan düzenler.
 */
window.SAMPLE_MENU = {
 "ingredients": [
  {
   "cost": 3,
   "id": "i_bardak",
   "lastPackPrice": 300,
   "min": 100,
   "name": "Karton bardak",
   "pack": {
    "name": "koli",
    "size": 100
   },
   "stock": 0,
   "unit": "adet"
  },
  {
   "cost": 0.45,
   "id": "i_cay",
   "lastPackPrice": 450,
   "min": 500,
   "name": "Dökme çay",
   "pack": {
    "name": "paket",
    "size": 1000
   },
   "stock": 0,
   "unit": "g"
  },
  {
   "cost": 0.4,
   "id": "i_cik",
   "lastPackPrice": 400,
   "min": 500,
   "name": "Çikolata sosu",
   "pack": {
    "name": "kutu",
    "size": 1000
   },
   "stock": 0,
   "unit": "g"
  },
  {
   "cost": 1.4,
   "id": "i_esp",
   "lastPackPrice": 1400,
   "min": 1000,
   "name": "Espresso çekirdeği",
   "pack": {
    "name": "paket",
    "size": 1000
   },
   "stock": 0,
   "unit": "g"
  },
  {
   "cost": 0.643,
   "id": "i_kar",
   "lastPackPrice": 450,
   "min": 700,
   "name": "Karamel şurubu",
   "pack": {
    "name": "şişe",
    "size": 700
   },
   "stock": 0,
   "unit": "ml"
  },
  {
   "cost": 0.075,
   "id": "i_lsut",
   "lastPackPrice": 75,
   "min": 2000,
   "name": "Laktozsuz süt",
   "pack": {
    "name": "kutu",
    "size": 1000
   },
   "stock": 0,
   "unit": "ml"
  },
  {
   "cost": 0.055,
   "id": "i_sut",
   "lastPackPrice": 55,
   "min": 3000,
   "name": "Normal süt",
   "pack": {
    "name": "kutu",
    "size": 1000
   },
   "stock": 0,
   "unit": "ml"
  },
  {
   "cost": 1,
   "id": "i_turk",
   "lastPackPrice": 250,
   "min": 250,
   "name": "Türk kahvesi",
   "pack": {
    "name": "paket",
    "size": 250
   },
   "stock": 0,
   "unit": "g"
  },
  {
   "cost": 0.643,
   "id": "i_van",
   "lastPackPrice": 450,
   "min": 700,
   "name": "Vanilya şurubu",
   "pack": {
    "name": "şişe",
    "size": 700
   },
   "stock": 0,
   "unit": "ml"
  }
 ],
 "products": [
  {
   "cat": "Sıcak kahveler",
   "id": "p_amer",
   "name": "Americano",
   "price": 110,
   "recipe": [
    {
     "ing": "i_esp",
     "qty": 18
    }
   ],
   "sort": 1,
   "variants": [
    {
     "changes": [
      {
       "ing": "i_esp",
       "qty": 9,
       "type": "add"
      }
     ],
     "name": "Ekstra shot",
     "priceDelta": 25
    }
   ]
  },
  {
   "cat": "Sıcak kahveler",
   "id": "p_capp",
   "name": "Cappuccino",
   "price": 135,
   "recipe": [
    {
     "ing": "i_sut",
     "qty": 150
    },
    {
     "ing": "i_esp",
     "qty": 18
    }
   ],
   "sort": 3,
   "variants": [
    {
     "changes": [
      {
       "from": "i_sut",
       "to": "i_lsut",
       "type": "swap"
      }
     ],
     "name": "Laktozsuz",
     "priceDelta": 10
    }
   ]
  },
  {
   "cat": "Çay",
   "id": "p_cay",
   "name": "Çay",
   "price": 40,
   "recipe": [
    {
     "ing": "i_cay",
     "qty": 3
    }
   ],
   "sort": 0,
   "variants": []
  },
  {
   "cat": "Sıcak kahveler",
   "id": "p_esp",
   "name": "Espresso",
   "price": 90,
   "recipe": [
    {
     "ing": "i_esp",
     "qty": 18
    }
   ],
   "sort": 0,
   "variants": [
    {
     "changes": [
      {
       "ing": "i_esp",
       "qty": 9,
       "type": "add"
      }
     ],
     "name": "Ekstra shot",
     "priceDelta": 25
    }
   ]
  },
  {
   "cat": "Sıcak kahveler",
   "id": "p_flat",
   "name": "Flat White",
   "price": 145,
   "recipe": [
    {
     "ing": "i_sut",
     "qty": 130
    },
    {
     "ing": "i_esp",
     "qty": 18
    }
   ],
   "sort": 4,
   "variants": [
    {
     "changes": [
      {
       "from": "i_sut",
       "to": "i_lsut",
       "type": "swap"
      }
     ],
     "name": "Laktozsuz",
     "priceDelta": 10
    }
   ]
  },
  {
   "cat": "Soğuk kahveler",
   "id": "p_iamer",
   "name": "Ice Americano",
   "price": 120,
   "recipe": [
    {
     "ing": "i_esp",
     "qty": 18
    },
    {
     "ing": "i_bardak",
     "qty": 1
    }
   ],
   "sort": 1,
   "variants": []
  },
  {
   "cat": "Soğuk kahveler",
   "id": "p_ilatte",
   "name": "Ice Latte",
   "price": 150,
   "recipe": [
    {
     "ing": "i_sut",
     "qty": 200
    },
    {
     "ing": "i_esp",
     "qty": 18
    },
    {
     "ing": "i_bardak",
     "qty": 1
    }
   ],
   "sort": 0,
   "variants": [
    {
     "changes": [
      {
       "from": "i_sut",
       "to": "i_lsut",
       "type": "swap"
      }
     ],
     "name": "Laktozsuz",
     "priceDelta": 10
    },
    {
     "changes": [
      {
       "ing": "i_van",
       "qty": 20,
       "type": "add"
      }
     ],
     "name": "Vanilyalı",
     "priceDelta": 15
    },
    {
     "changes": [
      {
       "ing": "i_kar",
       "qty": 20,
       "type": "add"
      }
     ],
     "name": "Karamelli",
     "priceDelta": 15
    }
   ]
  },
  {
   "cat": "Sıcak kahveler",
   "id": "p_latte",
   "name": "Latte",
   "price": 140,
   "recipe": [
    {
     "ing": "i_sut",
     "qty": 200
    },
    {
     "ing": "i_esp",
     "qty": 18
    }
   ],
   "sort": 2,
   "variants": [
    {
     "changes": [
      {
       "from": "i_sut",
       "to": "i_lsut",
       "type": "swap"
      }
     ],
     "name": "Laktozsuz",
     "priceDelta": 10
    },
    {
     "changes": [
      {
       "ing": "i_van",
       "qty": 20,
       "type": "add"
      }
     ],
     "name": "Vanilyalı",
     "priceDelta": 15
    },
    {
     "changes": [
      {
       "ing": "i_kar",
       "qty": 20,
       "type": "add"
      }
     ],
     "name": "Karamelli",
     "priceDelta": 15
    }
   ]
  },
  {
   "cat": "Sıcak kahveler",
   "id": "p_mocha",
   "name": "Mocha",
   "price": 155,
   "recipe": [
    {
     "ing": "i_sut",
     "qty": 180
    },
    {
     "ing": "i_esp",
     "qty": 18
    },
    {
     "ing": "i_cik",
     "qty": 30
    }
   ],
   "sort": 5,
   "variants": [
    {
     "changes": [
      {
       "from": "i_sut",
       "to": "i_lsut",
       "type": "swap"
      }
     ],
     "name": "Laktozsuz",
     "priceDelta": 10
    }
   ]
  },
  {
   "cat": "Sıcak kahveler",
   "id": "p_turk",
   "name": "Türk kahvesi",
   "price": 85,
   "recipe": [
    {
     "ing": "i_turk",
     "qty": 7
    }
   ],
   "sort": 6,
   "variants": []
  }
 ]
};
