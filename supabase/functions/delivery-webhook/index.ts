// FöyPlus — online sipariş alıcısı (Getir, Yemeksepeti, entegratörler)
// Platform yeni siparişi bu adrese POST eder, sipariş online_orders tablosuna "new" olarak düşer.
//
//   https://<proje>.supabase.co/functions/v1/delivery-webhook?p=<platform>&k=<DELIVERY_WEBHOOK_KEY>[&e=cancel]
//   p = generic | getir | yemeksepeti        e = cancel → iptal bildirimi
//
// Kurulum (bkz. supabase/README.md → "Online sipariş"):
//   supabase secrets set DELIVERY_WEBHOOK_KEY=<uzun rastgele anahtar> DELIVERY_BUSINESS_ID=<işletme uuid>
//   supabase functions deploy delivery-webhook --no-verify-jwt     (platformlar Supabase girişi göndermez; anahtar k ile doğrulanır)
//
// ÖNEMLİ: Getir ve Yemeksepeti alan adları herkese açık dokümanlara göre yazıldı ve gerçek bir hesapla DENENMEDİ.
// Erişim açılınca ilk gerçek siparişi Supabase → Edge Functions → Logs'tan kontrol edip gerekirse eşlemeyi düzeltin.
// "generic" biçim kesin ve denenmiştir (FöyPlus'ın kendi biçimi).

import { type Item, type OnlineOrder, BID, idOf, json, keyOk, markCancelled, num, str, upsertNew } from "../_shared/online.ts";

type Any = Record<string, any>;

/* ---------- generic: FöyPlus biçimi ----------
 * { extId, code?, ts?, items:[{name, qty, price, note?}], total?, payment?: online|nakit|kart,
 *   delivery?: platform|restoran|gelal, customer?: {name, phone, address, note}, platform? } */
function fromGeneric(b: Any): OnlineOrder {
  const items: Item[] = (b.items ?? []).map((l: Any) => ({ name: str(l.name), qty: Math.max(1, Math.round(num(l.qty) || 1)), price: num(l.price), note: str(l.note) }));
  const plat = ["yemeksepeti", "getir", "trendyol"].includes(b.platform) ? b.platform : "generic";
  const extId = str(b.extId, b.id);
  return {
    id: idOf(plat, extId), ts: num(b.ts) || Date.now(), platform: plat, extId, code: str(b.code, extId.slice(-5)), status: "new",
    items, total: num(b.total) || items.reduce((a, l) => a + l.price * l.qty, 0),
    payment: ["online", "nakit", "kart"].includes(b.payment) ? b.payment : "online",
    delivery: ["platform", "restoran", "gelal"].includes(b.delivery) ? b.delivery : "platform",
    customer: { name: str(b.customer?.name), phone: str(b.customer?.phone), address: str(b.customer?.address), note: str(b.customer?.note) },
  };
}

/* ---------- Getir (GetirYemek partner API, yeni sipariş webhook'u) — DOĞRULANMADI ---------- */
function fromGetir(b: Any): OnlineOrder {
  const o = b.foodOrder ?? b.order ?? b;
  const extId = str(o.id, o._id, o.foodOrderId);
  const items: Item[] = (o.products ?? o.items ?? []).map((p: Any) => {
    const qty = Math.max(1, Math.round(num(p.count ?? p.quantity) || 1));
    const line = num(p.totalPriceWithOption ?? p.totalPrice ?? p.price * qty);
    const opts = (p.optionCategories ?? []).flatMap((c: Any) => (c.options ?? []).map((x: Any) => str(x.name))).filter(Boolean);
    return { name: str(p.name, p.productName), qty, price: num(line / qty), note: [opts.join(", "), str(p.note)].filter(Boolean).join(" · ") };
  });
  const cl = o.client ?? o.customer ?? {};
  const ad = cl.deliveryAddress ?? o.deliveryAddress ?? {};
  const pay = str(o.paymentMethodText, o.paymentMethod).toLocaleLowerCase("tr");
  return {
    id: idOf("getir", extId), ts: Date.parse(o.checkoutDate ?? o.createdAt ?? "") || Date.now(), platform: "getir", extId,
    code: str(o.confirmationId, o.orderNumber, extId.slice(-5)), status: "new", items,
    total: num(o.totalDiscountedPrice ?? o.totalPrice) || items.reduce((a, l) => a + l.price * l.qty, 0),
    payment: /kapıda|kapida|nakit|cash/.test(pay) ? (/kart|card/.test(pay) ? "kart" : "nakit") : "online",
    delivery: o.deliveryType === 2 ? "restoran" : o.isQueued === false && o.deliveryType === 3 ? "gelal" : "platform",
    customer: { name: str(cl.name), phone: str(cl.clientPhoneNumber, cl.contactPhoneNumber), address: [str(ad.address), str(ad.district), str(ad.city)].filter(Boolean).join(", "), note: str(o.clientNote, o.note) },
  };
}

/* ---------- Yemeksepeti (Delivery Hero POS plugin API: POST order) — DOĞRULANMADI ---------- */
function fromYemeksepeti(b: Any): OnlineOrder {
  const extId = str(b.token, b.code, b.id);
  const items: Item[] = (b.products ?? []).map((p: Any) => {
    const qty = Math.max(1, Math.round(num(p.quantity) || 1));
    const tops = (p.selectedToppings ?? []).map((t: Any) => str(t.name)).filter(Boolean);
    return { name: str(p.name), qty, price: num(p.unitPrice ?? (num(p.paidPrice) / qty)), note: [tops.join(", "), str(p.comment)].filter(Boolean).join(" · ") };
  });
  const c = b.customer ?? {}, ad = b.delivery?.address ?? {};
  const payType = str(b.payment?.type, b.payment?.status).toLocaleLowerCase();
  return {
    id: idOf("yemeksepeti", extId), ts: Date.parse(b.createdAt ?? "") || Date.now(), platform: "yemeksepeti", extId,
    code: str(b.shortCode, b.code, extId.slice(-5)), status: "new", items,
    total: num(b.price?.grandTotal ?? b.price?.totalNet) || items.reduce((a, l) => a + l.price * l.qty, 0),
    payment: /paid|online|card_online/.test(payType) ? "online" : /card/.test(payType) ? "kart" : /cash/.test(payType) ? "nakit" : "online",
    delivery: b.expeditionType === "pickup" ? "gelal" : "platform",
    customer: { name: [str(c.firstName), str(c.lastName)].filter(Boolean).join(" "), phone: str(c.mobilePhone), address: [str(ad.street), str(ad.number), str(ad.city)].filter(Boolean).join(" "), note: str(b.comments?.customerComment) },
  };
}

const PARSE: Record<string, (b: Any) => OnlineOrder> = { generic: fromGeneric, getir: fromGetir, yemeksepeti: fromYemeksepeti };

Deno.serve(async (req) => {
  const u = new URL(req.url), p = u.searchParams.get("p") ?? "generic";
  if (req.method !== "POST" && req.method !== "PUT") return json({ error: "POST bekleniyor" }, 405);
  if (!keyOk(u.searchParams.get("k") ?? req.headers.get("x-api-key"))) return json({ error: "yetkisiz" }, 401);
  if (!BID) return json({ error: "DELIVERY_BUSINESS_ID tanımlı değil" }, 500);
  const parse = PARSE[p]; if (!parse) return json({ error: "bilinmeyen platform" }, 400);

  let body: Any; try { body = await req.json(); } catch { return json({ error: "geçersiz JSON" }, 400); }
  console.log("delivery-webhook", p, u.searchParams.get("e") ?? "new", JSON.stringify(body).slice(0, 4000));

  try {
    if (u.searchParams.get("e") === "cancel" || body.status === "cancelled" || body.status === "ORDER_CANCELLED") {
      const ext = str(body.extId, body.foodOrderId, body.id, body.token, body.orderId);
      const res = await markCancelled(idOf(p === "generic" ? str(body.platform) || "generic" : p, ext));
      return json({ ok: true, result: res });
    }
    const o = parse(body);
    if (!o.extId || !o.items.length) return json({ error: "sipariş kimliği ya da ürün yok" }, 422);
    const res = await upsertNew(o);
    // Delivery Hero cevabında POS tarafındaki sipariş kimliğini bekler
    if (p === "yemeksepeti") return json({ remoteResponse: { remoteOrderId: o.id } });
    return json({ ok: true, id: o.id, result: res });
  } catch (e) {
    console.error(e);
    return json({ error: String(e) }, 500);
  }
});
