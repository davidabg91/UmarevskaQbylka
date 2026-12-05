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
import { button, esc, h1, h2, kicker, layout, link, p, panel, PHONE, PHONE_TEL, SITE, small, steps, textFooter, colors as K, fonts as F } from "../_shared/mail.ts";

const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const API_KEY = Deno.env.get("RESEND_API_KEY") ?? "";
const FROM = Deno.env.get("MAIL_FROM") || "Умаревска Ябълка <porachki@umarevska-yabalka.com>";
const REPLY_TO = Deno.env.get("MAIL_REPLY_TO") || "";
const WINDOW_MIN = 120;      // потвърждение се праща само за поръчки от последните 2 часа
const HOURLY_CAP = 40;       // предпазител срещу злоупотреба с формата

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
const money = (n: unknown) => (Math.round(Number(n || 0) * 100) / 100).toFixed(2).replace(".", ",").replace(/,00$/, "") + " €";
const COURIERS: Record<string, string> = { econt: "Еконт", speedy: "Спиди", pigeon: "Pigeon Express" };
const okEmail = (e: unknown) => /^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]{2,}$/.test(String(e ?? ""));
const dateBg = (iso: string) =>
  new Intl.DateTimeFormat("bg-BG", { timeZone: "Europe/Sofia", day: "numeric", month: "long", year: "numeric" }).format(new Date(iso || Date.now()));

type Order = Record<string, any>;

function deliveryLines(o: Order): string[] {
  if (o.delivery === "pickup") return ["Вземане от наш обект", o.pickup_place];
  const c = COURIERS[o.courier] ? " с " + COURIERS[o.courier] : "";
  if (o.delivery === "office") return ["До офис на куриер" + c, o.city, o.office_name];
  return ["До адрес" + c, o.city, o.address];
}

const WHY = "Получавате това писмо, защото направихте поръчка на umarevska-yabalka.com.";

function render(o: Order) {
  const items: Order[] = Array.isArray(o.items) ? o.items : [];
  const first = String(o.customer_name ?? "").trim().split(/\s+/)[0] || "";
  const del = deliveryLines(o).filter(Boolean);
  const pickup = o.delivery === "pickup";
  const shipNote = pickup
    ? "Без разходи за доставка."
    : "Сумата е само за продуктите. Доставката се заплаща на куриера при получаване, по неговата тарифа.";
  const cell = `font-family:${F.SANS};font-size:15px;line-height:1.45;color:${K.text};border-bottom:1px solid ${K.line}`;
  const rows = items.map((i) => `
    <tr>
      <td style="padding:12px 0;${cell}"><strong style="color:${K.ink}">${esc(i.name)}</strong>
        <div style="font-size:13px;color:${K.muted};padding-top:2px">${esc(String(i.meta ?? "").split(" · ")[0])} &times; ${esc(i.qty)}</div></td>
      <td align="right" valign="top" style="padding:12px 0 12px 12px;${cell};white-space:nowrap">${money(Number(i.qty) * Number(i.price))}</td>
    </tr>`).join("");
  /* код за отстъпка: продуктите преди отстъпката и самата отстъпка (сметнати в базата) */
  const disc = o.discount_code && Number(o.discount_amount) > 0;
  const discRows = disc ? `
        <tr><td style="padding:12px 0 0;font-family:${F.SANS};font-size:15px;color:${K.text}">Продукти</td>
          <td align="right" style="padding:12px 0 0;font-family:${F.SANS};font-size:15px;color:${K.text};white-space:nowrap">${money(o.subtotal)}</td></tr>
        <tr><td style="padding:6px 0 0;font-family:${F.SANS};font-size:15px;color:${K.green}">Отстъпка −${esc(o.discount_percent)}% <span style="font-size:13px;color:${K.muted}">(код ${esc(o.discount_code)})</span></td>
          <td align="right" style="padding:6px 0 0;font-family:${F.SANS};font-size:15px;font-weight:bold;color:${K.green};white-space:nowrap">−${money(o.discount_amount)}</td></tr>` : "";
  const body = kicker("Потвърждение на поръчка")
    + h1("Благодарим за поръчката" + (first ? ", " + esc(first) : "") + "!")
    + p("Получихме заявката ви. Ще ви се обадим по телефона, за да я потвърдим и да уточним доставката.")
    + panel(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
        <td style="font-family:${F.SANS};font-size:13px;color:${K.muted}">Номер на поръчката<br><strong style="font-size:18px;color:${K.deep};letter-spacing:.5px">${esc(o.code)}</strong></td>
        <td align="right" style="font-family:${F.SANS};font-size:13px;color:${K.muted}">Дата<br><strong style="font-size:15px;color:${K.ink}">${esc(dateBg(o.created_at))}</strong></td></tr></table>`)
    + h2("Вашата поръчка")
    + `<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${rows}${discRows}
        <tr><td style="padding:14px 0 0;font-family:${F.SERIF};font-size:18px;font-weight:bold;color:${K.deep}">Общо</td>
          <td align="right" style="padding:14px 0 0;font-family:${F.SERIF};font-size:20px;font-weight:bold;color:${K.deep};white-space:nowrap">${money(o.total)}</td></tr></table>`
    + small(`<span style="display:block;padding-top:6px">${shipNote}</span>`)
    + h2("Получаване")
    + p(del.map((x, k) => k ? esc(x) : `<strong style="color:${K.ink}">${esc(x)}</strong>`).join("<br>"))
    + h2("Какво следва")
    + steps([
      "Обаждаме се, за да потвърдим поръчката.",
      pickup ? "Приготвяме поръчката и ви казваме кога да я вземете." : "Изпращаме пратката с избрания от вас куриер.",
      pickup ? "Плащате при вземане." : "Плащате при получаване — с наложен платеж.",
    ])
    + p("Въпрос или промяна по поръчката? Обадете се — с удоволствие ще помогнем.", "margin-top:6px")
    + button("tel:" + PHONE_TEL, "Обадете се: " + PHONE, "light")
    + small(link(SITE + "/obshti-usloviya.html", "Общи условия") + " &nbsp;·&nbsp; " + link(SITE + "/obshti-usloviya.html#otkaz", "Право на отказ и форма за отказ"));
  const html = layout({ title: "Поръчка " + o.code, preheader: "Получихме поръчка " + o.code + " — ще ви се обадим за потвърждение.", body, why: WHY });
  const text = [
    "Благодарим за поръчката" + (first ? ", " + first : "") + "!",
    "Получихме заявката ви. Ще ви се обадим по телефона, за да я потвърдим и да уточним доставката.",
    "", "Номер на поръчката: " + o.code, "",
    ...items.map((i) => `${i.name} (${String(i.meta ?? "").split(" · ")[0]}) × ${i.qty} — ${money(Number(i.qty) * Number(i.price))}`),
    ...(disc ? ["Продукти: " + money(o.subtotal), "Отстъпка −" + o.discount_percent + "% (код " + o.discount_code + "): −" + money(o.discount_amount)] : []),
    "Общо: " + money(o.total), shipNote, "",
    "Получаване: " + del.join(", "), "",
    "Въпрос или промяна по поръчката? Телефон: " + PHONE,
    "Общи условия и право на отказ: " + SITE + "/obshti-usloviya.html",
  ].join("\n") + textFooter(WHY);
  return { html, text };
}

async function send(o: Order) {
  const { html, text } = render(o);
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { "Authorization": "Bearer " + API_KEY, "Content-Type": "application/json", "Idempotency-Key": "order-" + o.id },
    body: JSON.stringify({
      from: FROM, to: [o.email], subject: "Поръчка " + o.code + " — получихме я",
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
