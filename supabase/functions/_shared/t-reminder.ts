// Писмо „Подсещане“: маркетинг имейл до клиенти, които отдавна не са поръчвали. Текстът се редактира от панела.
// Ползва се от emails (изпращане веднъж на ден и преглед в панела).
import { codePanel, codeSteps, shopLink } from "./t-reviews.ts";
import { button, colors as K, esc, fonts as F, h1, h2, layout, link, p, SITE, small, steps, textFooter, voucher } from "./mail.ts";

/* началният текст; {име} се сменя с малкото име на клиента */
export const REMINDER = {
  days: 50, percent: 0, products: true,
  subject: "Свършиха ли ябълките?",
  title: "Свършиха ли ябълките?",
  text: "Здравейте, {име}!\n\nМина време от последната ви поръчка и решихме да ви пишем.\n\nАко ви се приискат пак ябълки или натурален сок, поръчвате направо от сайта: избирате продуктите и оставяте телефон и адрес или офис на куриер. Обаждаме ви се за потвърждение, а плащате при получаване.",
  button: "Към магазина",
};
export type ReminderOptions = typeof REMINDER;

export const whole = (v: unknown, min: number, max: number, def: number) => {
  const n = v === null || v === undefined || v === "" ? NaN : Math.round(Number(v));
  return n >= min && n <= max ? n : def;
};
export const line = (v: unknown, max: number, def: string) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max) || def;
export function reminderOptions(o: Record<string, any> = {}): ReminderOptions {
  return {
    days: whole(o.days, 7, 365, REMINDER.days), percent: whole(o.percent, 0, 90, REMINDER.percent), products: o.products !== false,
    subject: line(o.subject, 150, REMINDER.subject), title: line(o.title, 150, REMINDER.title), button: line(o.button, 40, REMINDER.button),
    text: String(o.text ?? "").replace(/\r\n?/g, "\n").trim().slice(0, 3000) || REMINDER.text,
  };
}
/* „Здравейте, {име}!“ → „Здравейте, Мария!“; без име → „Здравейте!“, а „{име}, …“ започва с главна буква */
export function withName(s: string, first: string) {
  if (first) return s.replace(/\{име\}/gi, () => first);
  return s.replace(/,?[ \t]*\{име\}/gi, "").replace(/^[\s,]+(\S)/gm, (_m, c) => c.toUpperCase());
}

export type ShopProduct = { name: string; url: string; img: string };
export const productCard = (x: ShopProduct) => `
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 12px"><tr>
      <td bgcolor="${K.soft}" style="background:${K.soft};border:1px solid ${K.line};border-radius:14px;padding:12px">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
          <td width="76" valign="middle"><a href="${esc(x.url)}"><img src="${esc(x.img)}" width="64" height="64" alt=""
            style="display:block;width:64px;height:64px;border-radius:10px;object-fit:cover;border:0"></a></td>
          <td valign="middle"><a href="${esc(x.url)}" style="font-family:${F.SERIF};font-size:17px;font-weight:bold;color:${K.deep};text-decoration:none">${esc(x.name)}</a></td>
          <td align="right" valign="middle" style="padding-left:8px">${link(x.url, "Вижте")}</td>
        </tr></table></td></tr></table>`;

export function renderReminder(
  c: { customer_name?: string | null }, o: ReminderOptions, vc: { code: string; percent: number } | null,
  products: ShopProduct[], unsubUrl: string,
) {
  const first = String(c.customer_name ?? "").trim().split(/\s+/)[0] || "";
  const subject = withName(o.subject, first), title = withName(o.title, first), text = withName(o.text, first);
  const paras = text.split(/\n\s*\n/).map((x) => x.trim()).filter(Boolean);
  const shop = vc ? shopLink(vc.code) : SITE + "/#shop";
  const WHY = "Това е рекламно писмо. Получавате го, защото сте поръчвали от umarevska-yabalka.com.";
  const body = h1(esc(title))
    + paras.map((x) => p(esc(x).replace(/\n/g, "<br>"))).join("")
    + (vc ? voucher(vc.code, vc.percent, shop, esc(o.button)) : button(shop, esc(o.button)))
    + (products.length ? h2("От нашата градина") + products.map(productCard).join("") : "")
    + (vc ? h2("Как да използвате кода") + steps(codeSteps.map((x) => x.replace("Пазарувайте с отстъпката", esc(o.button)))) + codePanel : "")
    + small("Не искате такива писма? " + link(unsubUrl, "Отпишете се") + " и няма да ви пращаме повече реклами, отстъпки и покани за отзив.");
  const html = layout({ title: subject, preheader: (vc ? "Код " + vc.code + " за " + vc.percent + "% отстъпка. " : "") + paras.slice(/^здравейте/i.test(paras[0] ?? "") ? 1 : 0).join(" ").slice(0, 140), body, why: esc(WHY) });
  const plain = [
    title, "", text, "",
    ...(vc ? ["Вашият код за " + vc.percent + "% отстъпка: " + vc.code, "Важи за една поръчка, отстъпката е от цената на продуктите (без доставката).", ""] : []),
    o.button + ": " + shop, "",
    ...products.map((x) => x.name + ": " + x.url), "",
    "Не искате такива писма? Отпишете се: " + unsubUrl,
  ].join("\n") + textFooter(WHY);
  return { subject, html, text: plain };
}
