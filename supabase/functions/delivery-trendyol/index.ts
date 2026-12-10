// FöyPlus — Trendyol Yemek sipariş çekici
// Trendyol Yemek yemek siparişleri için webhook göndermez; bu fonksiyon dakikada bir çağrılır (pg_cron),
// son siparişleri (paketleri) okur ve yenilerini online_orders tablosuna "new" olarak yazar. İptal edilenleri işaretler.
//
// Kurulum (bkz. supabase/README.md → "Online sipariş"):
//   supabase secrets set TRENDYOL_SELLER_ID=... TRENDYOL_API_KEY=... TRENDYOL_API_SECRET=... TRENDYOL_EXECUTOR_EMAIL=<panel e-postanız>
//   supabase functions deploy delivery-trendyol --no-verify-jwt
//   Çağrı: POST https://<proje>.supabase.co/functions/v1/delivery-trendyol?k=<DELIVERY_WEBHOOK_KEY>
//
// ÖNEMLİ: Trendyol Go Yemek API'sinin tam yolu ve alan adları developers.tgoapps.com'daki dokümana göre
// DOĞRULANMALI; gerçek bir hesapla denenmedi. Yol TRENDYOL_PACKAGES_URL ile değiştirilebilir.
// İlk çalıştırmada Edge Functions → Logs'ta gelen paket örneğini kontrol edin.

import { BID, idOf, json, keyOk, markCancelled, num, str, upsertNew, type Item } from "../_shared/online.ts";

type Any = Record<string, any>;
const SELLER = Deno.env.get("TRENDYOL_SELLER_ID") ?? "";
const KEY = Deno.env.get("TRENDYOL_API_KEY") ?? "";
const SECRET = Deno.env.get("TRENDYOL_API_SECRET") ?? "";
const EXEC = Deno.env.get("TRENDYOL_EXECUTOR_EMAIL") ?? "";
const PACKAGES = Deno.env.get("TRENDYOL_PACKAGES_URL") ?? `https://api.tgoapps.com/integrator/order/meal/suppliers/${SELLER}/packages`;
const CANCELLED = ["Cancelled", "UnSupplied", "Unsupplied", "CANCELLED"];

function toOrder(p: Any) {
  const extId = str(p.id, p.packageId, p.orderId);
  const items: Item[] = (p.lines ?? p.items ?? []).flatMap((l: Any) => {
    const subs = l.items ?? [];
    const qty = Math.max(1, Math.round(num(l.quantity ?? (subs.length || 1))));
    const unit = num(l.price ?? l.unitPrice ?? l.amount ?? (num(l.totalPrice) / qty));
    const mods = (l.modifierProducts ?? subs[0]?.modifierProducts ?? []).map((m: Any) => str(m.name)).filter(Boolean);
    return [{ name: str(l.name, l.productName), qty, price: unit, note: [mods.join(", "), str(l.note)].filter(Boolean).join(" · ") }];
  });
  const c = p.customer ?? {}, ad = p.address ?? {};
  const pay = str(p.payment?.paymentType, p.paymentType).toLocaleLowerCase();
  return {
    id: idOf("trendyol", extId), ts: num(p.packageCreationDate ?? p.orderDate) || Date.now(), platform: "trendyol", extId,
    code: str(p.orderNumber, p.orderCode, extId.slice(-5)), status: "new" as const, items,
    total: num(p.totalPrice ?? p.packageTotalPrice) || items.reduce((a, l) => a + l.price * l.qty, 0),
    payment: (/cash|nakit/.test(pay) ? "nakit" : /card|kart/.test(pay) && /door|kapı/.test(pay) ? "kart" : "online") as "online" | "nakit" | "kart",
    delivery: (p.deliveryModel === "STORE" || p.isRestaurantDelivery ? "restoran" : "platform") as "platform" | "restoran",
    customer: { name: [str(c.firstName), str(c.lastName)].filter(Boolean).join(" "), phone: str(p.callCenterPhone), address: [str(ad.address1), str(ad.district), str(ad.city)].filter(Boolean).join(", "), note: str(p.customerNote, p.note) },
    _status: str(p.packageStatus, p.status),
  };
}

Deno.serve(async (req) => {
  const u = new URL(req.url);
  if (!keyOk(u.searchParams.get("k") ?? req.headers.get("x-api-key"))) return json({ error: "yetkisiz" }, 401);
  if (!BID || !SELLER || !KEY || !SECRET) return json({ error: "Trendyol veya işletme ayarları eksik" }, 500);

  const since = Date.now() - 60 * 60 * 1000;                        // son 1 saat; tekrarlar kimlikle ayıklanır
  const q = new URL(PACKAGES); q.searchParams.set("packageModificationStartDate", String(since)); q.searchParams.set("size", "50");
  const r = await fetch(q, { headers: {
    Authorization: "Basic " + btoa(`${KEY}:${SECRET}`), "User-Agent": `${SELLER} - SelfIntegration`, "x-agentname": `${SELLER} - SelfIntegration`,
    ...(EXEC ? { "x-executor-user": EXEC } : {}),
  } });
  const text = await r.text();
  if (!r.ok) { console.error("trendyol", r.status, text.slice(0, 1000)); return json({ error: `Trendyol ${r.status}`, detail: text.slice(0, 500) }, 502); }

  let body: Any; try { body = JSON.parse(text); } catch { return json({ error: "Trendyol yanıtı JSON değil" }, 502); }
  const list: Any[] = body.content ?? body.packages ?? body.data ?? (Array.isArray(body) ? body : []);
  if (list.length) console.log("trendyol örnek paket", JSON.stringify(list[0]).slice(0, 3000));

  let created = 0, cancelled = 0;
  for (const p of list) {
    const { _status, ...o } = toOrder(p);
    if (!o.extId) continue;
    try {
      if (CANCELLED.includes(_status)) { if (await markCancelled(o.id) === "cancelled") cancelled++; continue; }
      if (o.items.length && await upsertNew(o) === "created") created++;
    } catch (e) { console.error(o.id, e); }
  }
  return json({ ok: true, read: list.length, created, cancelled });
});
