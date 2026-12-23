// Потвърждение за получен отказ от договор (чл. 52а ЗЗП) — Умаревска Ябълка.
//
// Базата вика тази функция при всеки нов отказ, подаден от формата на страницата с общите условия.
// Функцията НЕ вярва на заявката: сама чете от базата кои скорошни откази още нямат изпратено
// потвърждение, маркира ги и праща писмото през Resend. Затова е безопасно адресът ѝ да е публичен.
//
// Тайни на функцията: RESEND_API_KEY (задължителен), MAIL_FROM и MAIL_REPLY_TO (по желание) —
// същите като при supabase/functions/order-email.
import { createClient } from "npm:@supabase/supabase-js@2";
import { renderWithdrawal } from "../_shared/t-withdrawal.ts";
import { deliver, mailOn, okEmail } from "../_shared/outbox.ts";

const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const API_KEY = Deno.env.get("RESEND_API_KEY") ?? "";
const WINDOW_MIN = 120;
const HOURLY_CAP = 20;       // предпазител срещу злоупотреба с формата

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

const send = (m: Record<string, any>) =>
  deliver(sb, { kind: "withdrawal", to: m.email, name: m.customer_name, message_id: m.id, key: "withdrawal-" + m.id, ...renderWithdrawal(m) });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok");
  try {
    if (!API_KEY) return json({ ok: true, skipped: "no-key" });
    if (!(await mailOn(sb, "withdrawal"))) return json({ ok: true, skipped: "off" });   // спряно от панела → „Имейли“
    const since = new Date(Date.now() - WINDOW_MIN * 60000).toISOString();
    const hourAgo = new Date(Date.now() - 3600000).toISOString();
    const { count } = await sb.from("messages").select("id", { count: "exact", head: true }).gte("emailed_at", hourAgo);
    const room = HOURLY_CAP - (count ?? 0);
    if (room <= 0) return json({ ok: true, skipped: "cap" });

    const { data: pending } = await sb.from("messages").select("id")
      .eq("kind", "withdrawal").not("email", "is", null).is("emailed_at", null).gte("created_at", since)
      .order("created_at").limit(Math.min(room, 10));
    if (!pending?.length) return json({ ok: true, sent: 0 });
    const { data: mine } = await sb.from("messages").update({ emailed_at: new Date().toISOString() })
      .in("id", pending.map((r) => r.id)).is("emailed_at", null)
      .select("id, created_at, customer_name, email, message");

    let sent = 0, failed = 0;
    for (const m of mine ?? []) {
      if (!okEmail(m.email)) continue;
      let ok = false;
      try { ok = await send(m); } catch (_e) { ok = false; }
      if (ok) sent++;
      else { failed++; await sb.from("messages").update({ emailed_at: null }).eq("id", m.id); }
    }
    return json({ ok: true, sent, failed });
  } catch (_e) {
    return json({ ok: false }, 500);
  }
});
