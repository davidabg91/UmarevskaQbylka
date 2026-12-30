// Писмо: пратката е предадена на куриера, с номера на товарителницата и бутон за проследяване.
// Праща се от emails (действие shipped); оттам идва и прегледът в панела.
import { trackingUrl } from "../courier/couriers.ts";
import { button, colors as K, esc, fonts as F, h1, h2, kicker, layout, p, panel, PHONE, PHONE_TEL, small, textFooter } from "./mail.ts";

const money = (n: unknown) => (Math.round(Number(n || 0) * 100) / 100).toFixed(2).replace(".", ",").replace(/,00$/, "") + " €";
const COURIERS: Record<string, string> = { econt: "Еконт", speedy: "Спиди", pigeon: "Pigeon Express" };
const dayOf = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Sofia" }).format(d);
const WHY = "Получавате това писмо, защото направихте поръчка на umarevska-yabalka.com.";

type Shipment = Record<string, any>;

/* Очакваната дата: Спиди я уточнява в събитията, другите я дават към пратката. Минала дата не се показва. */
export function expectedDay(s: Shipment, now = new Date()): string {
  let day = "";
  for (const e of Array.isArray(s.events) ? s.events : []) {
    const m = String(e?.text ?? "").match(/Очаквана дата за доставка: (\d{2})\.(\d{2})\.(\d{4})/);
    if (m) day = `${m[3]}-${m[2]}-${m[1]}`;
  }
  if (!day && s.expected_at) day = dayOf(new Date(s.expected_at));
  if (!day || day < dayOf(now)) return "";
  return new Intl.DateTimeFormat("bg-BG", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long" }).format(new Date(day + "T12:00:00Z"));
}

export function renderShipped(s: Shipment) {
  const first = String(s.customer_name ?? "").trim().split(/\s+/)[0] || "";
  const courier = COURIERS[s.courier] ?? "куриер";
  const url = trackingUrl(s.courier, s.number);
  const items: Shipment[] = Array.isArray(s.items) ? s.items : [];
  const goods = items.map((i) => `${i.qty} × ${i.name}${i.meta ? " (" + String(i.meta).split(" · ")[0] + ")" : ""}`);
  const to = String(s.receiver ?? "").match(/^(Офис|Адрес): (.+)$/);
  const day = expectedDay(s);
  const cod = Number(s.cod_amount) || 0;
  const ship = (s.currency ?? "EUR") === "EUR" ? Number(s.price) || 0 : 0;
  const facts: [string, string][] = [
    ["Куриер", courier + (s.packs > 1 ? ", " + s.packs + " пакета" : "")],
    ...(s.receiver ? [[to ? (to[1] === "Офис" ? "До офис" : "До адрес") : "До", to ? to[2] : String(s.receiver)] as [string, string]] : []),
    ...(day ? [["Очаквана доставка", day] as [string, string]] : []),
    ["Поръчка", s.order_code],
  ];
  const pay: [string, string][] = [
    ...(cod ? [["Продукти (наложен платеж)", money(cod)] as [string, string]] : []),
    ...(ship ? [["Доставка", money(ship)] as [string, string]] : []),
    ...(cod && ship ? [["Общо", money(cod + ship)] as [string, string]] : []),
  ];
  const payNote = ship ? "Доставката е изчислена от куриера по неговата тарифа." : "Доставката се заплаща на куриера, по неговата тарифа.";
  const check = "Прегледайте пратката при получаване. Ако опаковката е повредена, отбележете го пред куриера и ни се обадете веднага.";
  const cell = `font-family:${F.SANS};font-size:15px;line-height:1.5;border-bottom:1px solid ${K.line}`;
  const table = (rows: [string, string][]) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 16px">${rows.map(([a, b]) => `
    <tr><td valign="top" style="padding:10px 14px 10px 0;${cell};color:${K.muted}">${esc(a)}</td>
      <td valign="top" align="right" style="padding:10px 0;${cell};color:${K.ink};font-weight:bold">${esc(b)}</td></tr>`).join("")}</table>`;

  const body = kicker("Пратката е изпратена")
    + h1("Поръчката ви пътува" + (first ? ", " + esc(first) : "") + "!")
    + p(`Предадохме я на ${esc(courier)}. С номера на товарителницата можете да следите къде е по всяко време.`)
    + panel(`<span style="font-size:13px;color:${K.muted}">Товарителница №</span><br>
        <strong style="font-family:'Courier New',Courier,monospace;font-size:24px;letter-spacing:1px;color:${K.deep};-webkit-user-select:all;user-select:all">${esc(s.number)}</strong>`)
    + button(url, "Проследете пратката")
    + table(facts)
    + (goods.length ? h2("Какво пътува към вас") + p(goods.map(esc).join("<br>")) : "")
    + (pay.length ? h2("Плащане при получаване") + table(pay) + small(payNote) : "")
    + small(check)
    + p("Въпрос за пратката? Обадете се, с удоволствие ще помогнем.", "margin-top:18px")
    + button("tel:" + PHONE_TEL, "Обадете се: " + PHONE, "light");
  const html = layout({
    title: "Пратка " + s.number,
    preheader: `${courier}, товарителница № ${s.number}${day ? ". Очаквана доставка: " + day : ""}.`, body, why: WHY,
  });
  const text = [
    "Поръчката ви пътува" + (first ? ", " + first : "") + "!",
    `Предадохме я на ${courier}.`, "",
    "Товарителница №: " + s.number, "Проследяване: " + url, "",
    ...facts.map(([a, b]) => a + ": " + b),
    ...(goods.length ? ["", "Какво пътува към вас:", ...goods] : []),
    ...(pay.length ? ["", "Плащане при получаване:", ...pay.map(([a, b]) => a + ": " + b), payNote] : []),
    "", check, "Въпрос за пратката? Телефон: " + PHONE,
  ].join("\n") + textFooter(WHY);
  return { subject: `Поръчка ${s.order_code} е изпратена ${s.courier === "speedy" ? "със" : "с"} ${courier}`, html, text };
}
