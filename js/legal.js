/* FöyPlus — KVKK metinleri
 * Kişisel Verileri Koruma Kurulu'nun 2026/347 sayılı İlke Kararı gereği aydınlatma metni ile açık rıza metni
 * AYRI metinlerdir ve ayrı beyanla alınır: aydınlatma için "okudum ve anladım" (zorunlu, bilgilendirme teyidi),
 * açık rıza için ayrı ve isteğe bağlı onay kutusu. Açık rıza vermemek kaydı engellemez.
 * Metin değişirse VERSION'ı artırın; kayıtta hangi sürümün gösterildiği kullanıcının hesabına yazılır.
 */
window.Legal = (() => {
  const VERSION = '2026-12-09';
  const CONTROLLER = 'Onur Kaya (FöyPlus)';
  const CONTACT = 'onurky2003@gmail.com';

  const AYDINLATMA = `
<p class="small muted">Sürüm: ${VERSION}</p>
<p>Bu metin, 6698 sayılı Kişisel Verilerin Korunması Kanunu'nun ("KVKK") 10. maddesi uyarınca, FöyPlus uygulamasını kullanırken kişisel verilerinizin nasıl işlendiği hakkında sizi bilgilendirmek için hazırlanmıştır.</p>

<h3>1. Veri sorumlusu</h3>
<p>${CONTROLLER}. İletişim: <a href="mailto:${CONTACT}">${CONTACT}</a></p>

<h3>2. Hangi verileri işliyoruz?</h3>
<ul>
  <li><b>Hesap bilgileri:</b> e-posta adresiniz ve şifreniz. Şifreniz geri çözülemeyecek şekilde (tek yönlü özet olarak) saklanır; biz dahil kimse göremez.</li>
  <li><b>İşletme bilgileri:</b> işletme adı, işletme türü, il ve ilçe, masa sayısı.</li>
  <li><b>Kullanım kayıtları:</b> menü, stok, sipariş, satış, kasa açılış/kapanış ve para hareketleri; bu kayıtlarda işlemi yapan kullanıcının e-posta adresi yer alır.</li>
  <li><b>Çalışan bilgileri:</b> işletme sahibinin davet kodu oluştururken yazdığı çalışan adı ve çalışanın kayıt olduğu e-posta adresi.</li>
  <li><b>İşlem güvenliği bilgileri:</b> giriş zamanları, IP adresi ve tarayıcı bilgisi gibi sunucu kayıtları.</li>
</ul>
<p>Uygulama reklam ya da takip çerezi kullanmaz. Tema ve "uygulamayı yükle" tercihi gibi ayarlar yalnızca kendi cihazınızın tarayıcı hafızasında tutulur.</p>

<h3>3. Hangi amaçla ve hangi hukuki sebeple?</h3>
<ul>
  <li><b>Hesabınızı oluşturmak, giriş yapmanızı sağlamak ve uygulamanın hizmetlerini sunmak</b> (masa, stok, kasa, raporlar): bir sözleşmenin kurulması veya ifasıyla doğrudan ilgili olması (KVKK m.5/2-c).</li>
  <li><b>Çalışan hesaplarını işletmeye bağlamak ve yetkileri ayırmak</b> (çalışanın ciro ve maliyeti görmemesi gibi): sözleşmenin ifası (m.5/2-c) ve işletme sahibinin meşru menfaati (m.5/2-f).</li>
  <li><b>Hesap güvenliğini sağlamak, kötüye kullanımı ve yetkisiz erişimi önlemek</b> (örneğin davet kodu deneme sınırı): meşru menfaat (m.5/2-f).</li>
  <li><b>Yasal yükümlülükleri yerine getirmek ve yetkili kurumların talebini karşılamak:</b> kanunlarda açıkça öngörülmesi ve hukuki yükümlülük (m.5/2-a, m.5/2-ç).</li>
  <li><b>Doğabilecek uyuşmazlıklarda hakların korunması:</b> bir hakkın tesisi, kullanılması veya korunması (m.5/2-e).</li>
</ul>
<p>Bu amaçlar için açık rızanız istenmez. Açık rızaya dayanan tek işlem, isteğe bağlı fiş fotoğrafı okuma özelliğidir; ayrı bir metinle sorulur.</p>

<h3>4. Verileri nasıl topluyoruz?</h3>
<p>Kayıt formu, işletme kurulum adımları ve uygulama içinde girdiğiniz bilgilerden, elektronik ortamda ve otomatik yollarla.</p>

<h3>5. Verileriniz kimlere aktarılır?</h3>
<ul>
  <li><b>Barındırma ve veritabanı:</b> Supabase, Inc. Verileriniz bu hizmetin Almanya'daki (Frankfurt) sunucularında saklanır. Bu bir yurt dışına aktarımdır ve KVKK m.9 kapsamında standart sözleşme güvencesine dayanır.</li>
  <li><b>Uygulama dosyalarının sunulması:</b> GitHub, Inc. (ABD). Uygulama sayfası buradan yüklenir; bu sırada IP adresiniz ve tarayıcı bilginiz GitHub'ın sunucu kayıtlarına düşer. Hesap ve işletme verileriniz GitHub'a gönderilmez.</li>
  <li><b>Aynı işletmedeki kullanıcılar:</b> işletme sahibi, kendi işletmesindeki çalışanların e-posta adreslerini ve yaptıkları işlemleri görebilir.</li>
  <li><b>Yetkili kamu kurum ve kuruluşları:</b> yalnızca kanuni bir talep olduğunda.</li>
</ul>
<p>Verileriniz satılmaz, reklam veya pazarlama amacıyla kimseyle paylaşılmaz.</p>

<h3>6. Ne kadar süre saklıyoruz?</h3>
<p>Hesabınız açık olduğu sürece. Ayarlar → Tehlikeli alan bölümünden hesabınızı veya işletmenizi sildiğinizde ilgili kayıtlar veritabanından silinir. Sunucu güvenlik kayıtları barındırma sağlayıcısının saklama süresince tutulur. Kanunen saklanması gereken bir kayıt varsa, yalnızca o süre boyunca saklanır.</p>

<h3>7. Haklarınız (KVKK m.11)</h3>
<p>Kişisel verilerinizin işlenip işlenmediğini öğrenme; işlenmişse bilgi talep etme; işlenme amacını ve amaca uygun kullanılıp kullanılmadığını öğrenme; yurt içinde veya yurt dışında aktarıldığı üçüncü kişileri bilme; eksik veya yanlış işlenmişse düzeltilmesini isteme; KVKK m.7 şartları çerçevesinde silinmesini veya yok edilmesini isteme; düzeltme ve silme işlemlerinin aktarıldığı üçüncü kişilere bildirilmesini isteme; münhasıran otomatik sistemlerle analiz edilmesi sonucu aleyhinize bir sonuç çıkmasına itiraz etme; kanuna aykırı işleme sebebiyle zarara uğramanız halinde zararın giderilmesini talep etme haklarına sahipsiniz.</p>

<h3>8. Başvuru</h3>
<p>Taleplerinizi, FöyPlus'a kayıtlı e-posta adresinizden <a href="mailto:${CONTACT}">${CONTACT}</a> adresine, konu satırına "KVKK Başvurusu" yazarak iletebilirsiniz. Başvurunuz en geç 30 gün içinde ücretsiz olarak sonuçlandırılır. Verilerinizin bir kopyasını Ayarlar → Verilerim bölümünden kendiniz de indirebilirsiniz.</p>`;

  const ACIK_RIZA = `
<p class="small muted">Sürüm: ${VERSION} · İsteğe bağlıdır. Vermemeniz uygulamayı kullanmanıza engel değildir.</p>
<p><b>Konu:</b> Fiş fotoğraflarının yapay zekâ ile okunması ve bu amaçla ABD'ye aktarılması.</p>
<p>FöyPlus'ta eski fişlerinizin fotoğrafını yükleyerek satış kayıtlarını otomatik oluşturabilirsiniz. Bu özellik kullanıldığında yüklediğiniz fotoğraf, fişin okunması için Anthropic PBC (ABD) tarafından sunulan yapay zekâ servisine gönderilir. Fotoğrafta işletme bilgilerinin yanında fişi düzenleyen kişinin adı gibi kişisel veriler yer alabilir.</p>
<ul>
  <li><b>İşlenen veri:</b> yüklediğiniz fiş fotoğrafı ve fotoğraftaki bilgiler.</li>
  <li><b>Amaç:</b> fişteki tarih, ürün, tutar ve ödeme türünü okuyup satış kaydı önerisi oluşturmak.</li>
  <li><b>Alıcı:</b> Anthropic PBC, ABD (KVKK m.9 kapsamında yurt dışına aktarım).</li>
  <li><b>Süre:</b> fotoğraf yalnızca okuma işlemi için gönderilir. FöyPlus fotoğrafın kendisini saklamaz; yalnızca sizin onayladığınız satış kaydı saklanır.</li>
</ul>
<p>Rızanızı istediğiniz zaman Ayarlar → Hesap bölümünden geri alabilirsiniz. Geri aldığınızda fiş okuma kapanır ve fişleri elle girmeye devam edebilirsiniz.</p>`;

  /* kayıt formuna eklenecek iki ayrı beyan */
  function signupBoxes() {
    return `
      <div class="legal-boxes">
        <label class="chk"><input type="checkbox" id="a-kvkk"> <span><button type="button" class="linkish" data-legal="aydinlatma">KVKK Aydınlatma Metni</button>'ni okudum ve anladım.</span></label>
        <label class="chk"><input type="checkbox" id="a-riza"> <span>İsteğe bağlı: Fiş fotoğraflarımın okunması için yurt dışına aktarılmasına ilişkin <button type="button" class="linkish" data-legal="riza">Açık Rıza Metni</button> kapsamında açık rıza veriyorum.</span></label>
      </div>`;
  }
  function show(kind) {
    const riza = kind === 'riza';
    App.sheet(riza ? 'Açık Rıza Metni' : 'KVKK Aydınlatma Metni', `<div class="legal-text">${riza ? ACIK_RIZA : AYDINLATMA}</div>
      <div class="sheet-foot"><button class="btn primary" data-close>Kapat</button></div>`, { wide: true });
  }
  /* kayıtta kullanıcının hesabına yazılan ispat bilgisi */
  const consentMeta = riza => {
    const at = new Date().toISOString();
    return { kvkk_aydinlatma: { version: VERSION, at }, acik_riza_fis: riza ? { version: VERSION, at, given: true } : { given: false } };
  };
  const hasReceiptConsent = user => !!user?.user_metadata?.acik_riza_fis?.given;

  return { VERSION, show, signupBoxes, consentMeta, hasReceiptConsent };
})();
