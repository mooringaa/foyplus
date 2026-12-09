/* FöyPlus — fiş okuma istemcisi
 * Fotoğrafı giriş yapmış kullanıcının oturumuyla Supabase Edge Function "read-receipt"e gönderir;
 * fonksiyon Claude API'yi sunucuda çağırır. API anahtarı tarayıcıya hiç gelmez.
 * config.js'de ai:false ise bu modül kapalıdır ve fişler elle girilir.
 */
window.FoyAI = (() => {
  if (!window.FOY_CONFIG?.ai) return null;
  const toB64 = blob => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1]); r.onerror = rej; r.readAsDataURL(blob); });
  async function json(prompt, { images = [] } = {}) {
    const sb = window.FOY_SB;
    if (!sb) throw Object.assign(new Error('oturum yok'), { code: 'not_granted' });
    if (window.Legal && !Legal.hasReceiptConsent(Auth.user)) throw Object.assign(new Error('açık rıza yok'), { code: 'no_consent' });
    const imgs = await Promise.all(images.map(async b => ({ type: b.type || 'image/jpeg', data: await toB64(b) })));
    const { data, error } = await sb.functions.invoke('read-receipt', { body: { prompt, images: imgs } });
    if (error) {
      const status = error.context?.status;
      throw Object.assign(new Error(error.message), { code: status === 429 ? 'rate_limited' : status === 401 || status === 403 || status === 404 ? 'not_granted' : 'error' });
    }
    if (data?.error) throw Object.assign(new Error(data.error), { code: data.code || 'error' });
    return data.result;
  }
  return { json, limits: async () => ({ images: true }) };
})();
