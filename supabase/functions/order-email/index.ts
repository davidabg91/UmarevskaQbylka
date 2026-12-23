// Имейл за потвърждение на поръчката до клиента — Умаревска Ябълка.
//
// Базата вика тази функция при всяка нова поръчка. Функцията НЕ вярва на заявката:
// сама чете от базата кои скорошни поръчки имат имейл и още нямат изпратено потвърждение,
// маркира ги и праща писмото през Resend. Затова е безопасно адресът ѝ да е публичен.
//
// Тайни на функцията (Supabase → Edge Functions → Secrets):
//   RESEND_API_KEY  — ключ за изпращане от Resend (задължителен; без него функцията не прави нищо)
//   MAIL_FROM       — подател, напр. „Умаревска Ябълка <porachki@umarevska-yabalka.com>“ (по желание)
//   MAIL_REPLY_TO   — адрес, на който да отиват отговорите на клиентите (по желание)
import { createClient } from "npm:@supabase/supabase-js@2";
import { renderOrder } from "../_shared/t-order.ts";
import { deliver, mailOn, okEmail } from "../_shared/outbox.ts";

const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const API_KEY = Deno.env.get("RESEND_API_KEY") ?? "";
const WINDOW_MIN = 120;      // потвърждение се праща само за поръчки от последните 2 часа
const HOURLY_CAP = 40;       // предпазител срещу злоупотреба с формата

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

const send = (o: Record<string, any>) =>
  deliver(sb, { kind: "order", to: o.email, name: o.customer_name, order_id: o.id, key: "order-" + o.id, ...renderOrder(o) });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok");
  try {
    if (!API_KEY) return json({ ok: true, skipped: "no-key" });
    if (!(await mailOn(sb, "order"))) return json({ ok: true, skipped: "off" });   // спряно от панела → „Имейли“
    const since = new Date(Date.now() - WINDOW_MIN * 60000).toISOString();
    const hourAgo = new Date(Date.now() - 3600000).toISOString();
    const { count } = await sb.from("orders").select("id", { count: "exact", head: true }).gte("emailed_at", hourAgo);
    const room = HOURLY_CAP - (count ?? 0);
    if (room <= 0) return json({ ok: true, skipped: "cap" });

    const { data: pending } = await sb.from("orders").select("id")
      .not("email", "is", null).is("emailed_at", null).gte("created_at", since).order("created_at").limit(Math.min(room, 10));
    if (!pending?.length) return json({ ok: true, sent: 0 });
    // маркира ги; връща само тези, които е маркирал сам (ако две извиквания се засекат)
    const { data: mine } = await sb.from("orders").update({ emailed_at: new Date().toISOString() })
      .in("id", pending.map((r) => r.id)).is("emailed_at", null)
      .select("id, code, created_at, customer_name, email, delivery, courier, city, office_name, address, pickup_place, items, total, subtotal, discount_code, discount_percent, discount_amount");

    let sent = 0, failed = 0;
    for (const o of mine ?? []) {
      if (!okEmail(o.email)) continue;                 // невалиден адрес — остава маркиран, не се опитва пак
      let ok = false;
      try { ok = await send(o); } catch (_e) { ok = false; }
      if (ok) sent++;
      else { failed++; await sb.from("orders").update({ emailed_at: null }).eq("id", o.id); }   // ще се опита при следващата поръчка
    }
    return json({ ok: true, sent, failed });
  } catch (_e) {
    return json({ ok: false }, 500);
  }
});
