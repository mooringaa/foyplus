// FöyPlus — fiş okuma Edge Function'ı
// Uygulamadan gelen fiş fotoğrafını Claude API'ye gönderir, JSON sonucu döndürür.
// Yalnızca giriş yapmış kullanıcılar çağırabilir (Supabase JWT doğrulaması varsayılan olarak açık).
// Gerekli gizli değişken:  supabase secrets set ANTHROPIC_API_KEY=sk-ant-...
// Kurulum:                 supabase functions deploy read-receipt

const MODEL = Deno.env.get("RECEIPT_MODEL") ?? "claude-sonnet-5-5";
const MAX_IMAGES = 4;
const MAX_B64 = 6_000_000; // ~4.5 MB görsel

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return reply({ error: "POST bekleniyor" }, 405);

  const key = Deno.env.get("ANTHROPIC_API_KEY");
  if (!key) return reply({ error: "ANTHROPIC_API_KEY tanımlı değil", code: "not_granted" }, 500);

  let body: { prompt?: string; images?: { type: string; data: string }[] };
  try { body = await req.json(); } catch { return reply({ error: "Geçersiz istek" }, 400); }
  const prompt = String(body.prompt ?? "").slice(0, 20_000);
  const images = (body.images ?? []).slice(0, MAX_IMAGES)
    .filter((i) => /^image\/(jpeg|png|webp|gif)$/.test(i.type) && typeof i.data === "string" && i.data.length < MAX_B64);
  if (!prompt || !images.length) return reply({ error: "Fotoğraf ya da istem eksik" }, 400);

  const r = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({
      model: MODEL,
      max_tokens: 2000,
      messages: [{
        role: "user",
        content: [
          ...images.map((i) => ({ type: "image", source: { type: "base64", media_type: i.type, data: i.data } })),
          { type: "text", text: prompt },
        ],
      }],
    }),
  });
  if (r.status === 429) return reply({ error: "İstek sınırı", code: "rate_limited" }, 429);
  if (!r.ok) return reply({ error: `Claude API hatası (${r.status})`, detail: (await r.text()).slice(0, 500) }, 502);

  const out = await r.json();
  const text: string = (out.content ?? []).filter((c: { type: string }) => c.type === "text").map((c: { text: string }) => c.text).join("");
  const m = text.match(/\{[\s\S]*\}/);
  if (!m) return reply({ error: "Yanıtta JSON bulunamadı" }, 502);
  try { return reply({ result: JSON.parse(m[0]) }); }
  catch { return reply({ error: "Yanıt JSON olarak okunamadı" }, 502); }
});
