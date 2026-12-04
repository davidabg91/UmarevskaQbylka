// Потвърждение за получен отказ от договор (чл. 52а ЗЗП) — Умаревска Ябълка.
//
// Базата вика тази функция при всеки нов отказ, подаден от формата на страницата с общите условия.
// Функцията НЕ вярва на заявката: сама чете от базата кои скорошни откази още нямат изпратено
// потвърждение, маркира ги и праща писмото през Resend. Затова е безопасно адресът ѝ да е публичен.
//
// Тайни на функцията: RESEND_API_KEY (задължителен), MAIL_FROM и MAIL_REPLY_TO (по желание) —
// същите като при supabase/functions/order-email.
import { createClient } from "npm:@supabase/supabase-js@2";
import { esc, h1, h2, kicker, layout, link, p, panel, PHONE, PHONE_TEL, SITE, small, steps, textFooter, button, fonts as F, colors as K } from "../_shared/mail.ts";

const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const API_KEY = Deno.env.get("RESEND_API_KEY") ?? "";
const FROM = Deno.env.get("MAIL_FROM") || "Умаревска Ябълка <porachki@umarevska-yabalka.com>";
const REPLY_TO = Deno.env.get("MAIL_REPLY_TO") || "";
const WINDOW_MIN = 120;
const HOURLY_CAP = 20;       // предпазител срещу злоупотреба с формата

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
const okEmail = (e: unknown) => /^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]{2,}$/.test(String(e ?? ""));
const when = (iso: string) =>
  new Intl.DateTimeFormat("bg-BG", { timeZone: "Europe/Sofia", dateStyle: "long", timeStyle: "short" }).format(new Date(iso));

type Row = Record<string, any>;
const WHY = "Получавате това писмо, защото подадохте отказ от договор на umarevska-yabalka.com. Запазете го — то е потвърждение, че отказът е получен.";

function render(m: Row) {
  const at = when(m.created_at);
  const body = kicker("Отказ от договор")
    + h1("Получихме вашия отказ от договора")
    + p(`Това писмо потвърждава, че заявлението ви за отказ от договора е получено на <strong style="color:${K.ink}">${esc(at)}</strong>.`)
    + `<p style="margin:0 0 8px;font-family:${F.SANS};font-size:12px;font-weight:bold;letter-spacing:1px;text-transform:uppercase;color:${K.muted}">Съдържание на заявлението</p>`
    + panel(`<div style="white-space:pre-line">${esc(m.message)}</div>`)
    + h2("Какво следва")
    + steps([
      "Свързваме се с вас, за да уговорим връщането на стоката.",
      "Връщате стоката до 14 дни от отказа. Разходите за връщането са за ваша сметка.",
      "Възстановяваме платената сума, включително стандартната доставка до вас, до 14 дни от получаването на отказа. Можем да задържим плащането, докато получим стоката обратно.",
    ])
    + small("Правото на отказ не се прилага за пресните ябълки и за разпечатани сок и оцет. Подробностите са в " + link(SITE + "/obshti-usloviya.html#otkaz", "Общите условия") + ".")
    + p("Въпроси? Обадете се — ще помогнем.", "margin-top:10px")
    + button("tel:" + PHONE_TEL, "Обадете се: " + PHONE, "light");
  const html = layout({ title: "Получихме вашия отказ от договора", preheader: "Потвърждение: отказът ви е получен на " + at + ".", body, why: WHY });
  const text = [
    "Получихме вашия отказ от договора.",
    "Заявлението е получено на " + at + ".", "",
    "Съдържание на заявлението:", String(m.message ?? ""), "",
    "Какво следва:",
    "1. Свързваме се с вас, за да уговорим връщането на стоката.",
    "2. Връщате стоката до 14 дни от отказа. Разходите за връщането са за ваша сметка.",
    "3. Възстановяваме платената сума, включително стандартната доставка до вас, до 14 дни от получаването на отказа. Можем да задържим плащането, докато получим стоката обратно.", "",
    "Правото на отказ не се прилага за пресните ябълки и за разпечатани сок и оцет.",
    "Общи условия: " + SITE + "/obshti-usloviya.html#otkaz",
    "Телефон: " + PHONE,
  ].join("\n") + textFooter(WHY);
  return { html, text };
}

async function send(m: Row) {
  const { html, text } = render(m);
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { "Authorization": "Bearer " + API_KEY, "Content-Type": "application/json", "Idempotency-Key": "withdrawal-" + m.id },
    body: JSON.stringify({
      from: FROM, to: [m.email], subject: "Получихме вашия отказ от договора",
      html, text, ...(REPLY_TO ? { reply_to: REPLY_TO } : {}),
    }),
  });
  if (!res.ok) await res.body?.cancel();
  return res.ok;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok");
  try {
    if (!API_KEY) return json({ ok: true, skipped: "no-key" });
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
      .select("id, created_at, email, message");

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
