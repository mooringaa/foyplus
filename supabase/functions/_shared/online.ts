// FöyPlus — online sipariş ortak yardımcıları (delivery-webhook ve delivery-trendyol kullanır)
// Siparişler online_orders tablosuna service_role ile yazılır; uygulama bu tabloyu canlı dinler.

export type Item = { name: string; qty: number; price: number; note?: string };
export type OnlineOrder = {
  id: string; ts: number; platform: string; extId: string; code: string;
  status: "new" | "accepted" | "ready" | "done" | "rejected" | "cancelled";
  items: Item[]; total: number; payment: "online" | "nakit" | "kart";
  delivery: "platform" | "restoran" | "gelal";
  customer: { name?: string; phone?: string; address?: string; note?: string };
};

const URL_ = Deno.env.get("SUPABASE_URL")!;
const SRK = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
export const BID = Deno.env.get("DELIVERY_BUSINESS_ID") ?? "";
const rest = (path: string, init: RequestInit = {}) =>
  fetch(`${URL_}/rest/v1/${path}`, { ...init, headers: { apikey: SRK, Authorization: `Bearer ${SRK}`, "Content-Type": "application/json", ...(init.headers ?? {}) } });

export const num = (v: unknown) => { const x = typeof v === "string" ? parseFloat(v.replace(",", ".")) : Number(v); return isFinite(x) ? Math.round(x * 100) / 100 : 0; };
export const str = (...v: unknown[]) => { for (const x of v) { if (x == null) continue; if (typeof x === "object") { const o = x as Record<string, unknown>; const t = o.tr ?? o.TR ?? o.en ?? Object.values(o)[0]; if (t) return String(t).trim(); continue; } const s = String(x).trim(); if (s) return s; } return ""; };
export const idOf = (platform: string, extId: string) => `${platform}_${extId}`.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 80);

export async function getOrder(id: string): Promise<OnlineOrder | null> {
  const r = await rest(`online_orders?business_id=eq.${BID}&id=eq.${encodeURIComponent(id)}&select=data`);
  if (!r.ok) throw new Error(`okuma ${r.status}: ${await r.text()}`);
  const rows = await r.json();
  return rows[0]?.data ?? null;
}

/* yeni siparişi yaz; zaten varsa (platform tekrar gönderdiyse) dokunma */
export async function upsertNew(o: OnlineOrder) {
  if (await getOrder(o.id)) return "exists";
  const r = await rest("online_orders", { method: "POST", headers: { Prefer: "resolution=ignore-duplicates" }, body: JSON.stringify({ business_id: BID, id: o.id, data: o, ts: o.ts }) });
  if (!r.ok) throw new Error(`yazma ${r.status}: ${await r.text()}`);
  return "created";
}

/* platform iptal ettiyse kaydı işaretle (kabul edildiyse uygulama stoğu iade etmeyi önerir) */
export async function markCancelled(id: string) {
  const o = await getOrder(id); if (!o) return "missing";
  if (o.status === "cancelled" || o.status === "rejected") return "same";
  const data = { ...o, status: "cancelled", platformCancelled: true, doneAt: Date.now() };
  const r = await rest(`online_orders?business_id=eq.${BID}&id=eq.${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify({ data }) });
  if (!r.ok) throw new Error(`güncelleme ${r.status}: ${await r.text()}`);
  return "cancelled";
}

/* anahtar karşılaştırması (sabit süreli) */
export function keyOk(given: string | null) {
  const want = Deno.env.get("DELIVERY_WEBHOOK_KEY") ?? "";
  if (!want || !given || given.length !== want.length) return false;
  let d = 0; for (let i = 0; i < want.length; i++) d |= want.charCodeAt(i) ^ given.charCodeAt(i);
  return d === 0;
}

export const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
