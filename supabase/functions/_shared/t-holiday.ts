// Празнично писмо: поздрав до всички клиенти за Коледа, Нова година или друг празник, по желание с код за отстъпка
// като подарък. Празникът, датата, текстът и отстъпката се редактират от панела. Ползва се от emails.
import { codePanel, codeSteps, shopLink } from "./t-reviews.ts";
import { line, productCard, type ShopProduct, whole, withName } from "./t-reminder.ts";
import { button, colors as K, esc, fonts as F, h1, h2, layout, link, p, SITE, small, steps, textFooter } from "./mail.ts";

const IMG = SITE + "/img/email/";
const img = (file: string, w: number, h: number, alt: string) =>
  `<img src="${IMG}${file}" width="${w}" height="${h}" alt="${esc(alt)}" style="display:block;width:100%;max-width:${w}px;height:auto;border:0;outline:none">`;
const WINTER = {
  logo: { src: IMG + "logo-xmas.png", w: 167, h: 138 },
  top: img("xmas-top.jpg", 580, 215, ""), bottom: img("xmas-bottom.jpg", 580, 95, ""),
};

/* началните текстове за всеки празник; {име} се сменя с малкото име на клиента */
export const HOLIDAYS = {
  xmas: {
    name: "Коледа", prefix: "KOLEDA-", winter: true, subject: "Весела Коледа от Умаревска Ябълка!", title: "Весела Коледа, {име}!",
    text: "Благодарим ви, че тази година избрахте нашите ябълки.\n\nПожелаваме на вас и на близките ви здраве, спокойни празници и пълна трапеза.",
  },
  newyear: {
    name: "Нова година", prefix: "NOVA-", winter: true, subject: "Честита Нова година от Умаревска Ябълка!", title: "Честита Нова година, {име}!",
    text: "Благодарим ви, че бяхте с нас през изминалата година.\n\nПожелаваме на вас и на близките ви здрава, спокойна и плодородна нова година.",
  },
  other: {
    name: "Друг празник", prefix: "PRAZNIK-", winter: false, subject: "Честит празник от Умаревска Ябълка!", title: "Честит празник, {име}!",
    text: "Благодарим ви, че избирате нашите ябълки.\n\nПожелаваме на вас и на близките ви здраве и весел празник.",
  },
};
export type Holiday = keyof typeof HOLIDAYS;
const BUTTON = "Към магазина";
export const holidayDefaults = Object.fromEntries(Object.entries(HOLIDAYS).map(([k, h]) => [k, { subject: h.subject, title: h.title, text: h.text, button: BUTTON }]));

const isDay = (s: unknown) => /^20\d\d-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(String(s ?? "")) && !isNaN(Date.parse(String(s)));
export function holidayOptions(o: Record<string, any> = {}) {
  const holiday: Holiday = Object.hasOwn(HOLIDAYS, String(o.holiday)) ? o.holiday : "xmas", d = HOLIDAYS[holiday];
  return {
    holiday, date: isDay(o.date) ? String(o.date) : "", until: isDay(o.until) ? String(o.until) : "",
    percent: whole(o.percent, 0, 90, 0), products: o.products === true,
    subject: line(o.subject, 150, d.subject), title: line(o.title, 150, d.title), button: line(o.button, 40, BUTTON),
    text: String(o.text ?? "").replace(/\r\n?/g, "\n").trim().slice(0, 3000) || d.text,
  };
}
export type HolidayOptions = ReturnType<typeof holidayOptions>;
/* едно и също празнуване: смяна на датата с ден-два не праща писмото втори път на същите хора */
export function holidayCampaign(o: HolidayOptions) {
  if (!o.date) return "";
  if (o.holiday === "other") return "other-" + o.date;
  const year = o.holiday === "newyear" ? new Date(Date.parse(o.date) + 14 * 86400000).getUTCFullYear() : o.date.slice(0, 4);
  return o.holiday + "-" + year;
}
export const dayBg = (d: string) => d.split("-").reverse().join(".") + " г.";

/* кодът, опакован като подарък: червена кутия със златна панделка */
function gift(code: string, percent: number, until: string, winter: boolean, href: string, label: string) {
  const red = "#a3161b", gold = "#ffe2a0";
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:8px 0 24px"><tr>
    <td align="center" bgcolor="${red}" style="background:${red};border-radius:18px;overflow:hidden;padding:0">
      ${img(winter ? "xmas-bow.jpg" : "gift-bow.jpg", 516, 95, "")}
      <div style="padding:14px 18px 26px">
      <p style="margin:0 0 6px;font-family:${F.SANS};font-size:13px;font-weight:bold;letter-spacing:2px;text-transform:uppercase;color:${gold}">Подарък за празника</p>
      <p style="margin:0;font-family:${F.SERIF};font-size:50px;line-height:1.05;font-weight:bold;color:#ffffff">&minus;${esc(percent)}%</p>
      <p style="margin:4px 0 16px;font-family:${F.SANS};font-size:15px;color:#ffffff">отстъпка за следващата ви поръчка</p>
      <table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 auto"><tr><td bgcolor="#ffffff" style="background:#ffffff;border:2px solid #e9b949;border-radius:12px;padding:12px 20px">
        <span style="font-family:'Courier New',Courier,monospace;font-size:24px;font-weight:bold;letter-spacing:2px;color:${K.ink};-webkit-user-select:all;user-select:all">${esc(code)}</span>
      </td></tr></table>
      ${until ? `<p style="margin:12px 0 0;font-family:${F.SANS};font-size:14px;font-weight:bold;color:${gold}">Важи до ${esc(dayBg(until))}</p>` : ""}
      <table role="presentation" cellpadding="0" cellspacing="0" style="margin:18px auto 0"><tr><td bgcolor="#e9b949" style="background:#e9b949;border-radius:999px">
        <a href="${esc(href)}" style="display:inline-block;padding:14px 28px;font-family:${F.SANS};font-size:15px;font-weight:bold;color:#3a0a0c;text-decoration:none;border-radius:999px">${label}</a></td></tr></table>
      </div>
    </td></tr></table>`;
}

export function renderHoliday(
  c: { customer_name?: string | null }, o: HolidayOptions, vc: { code: string; percent: number } | null, products: ShopProduct[], unsubUrl: string,
) {
  const first = String(c.customer_name ?? "").trim().split(/\s+/)[0] || "";
  const winter = HOLIDAYS[o.holiday].winter;
  const subject = withName(o.subject, first), title = withName(o.title, first), text = withName(o.text, first);
  const paras = text.split(/\n\s*\n/).map((x) => x.trim()).filter(Boolean);
  const shop = vc ? shopLink(vc.code) : SITE + "/#shop";
  const WHY = "Това е рекламно писмо. Получавате го, защото сте поръчвали от umarevska-yabalka.com.";
  const body = h1(esc(title))
    + paras.map((x) => p(esc(x).replace(/\n/g, "<br>"))).join("")
    + (vc ? gift(vc.code, vc.percent, o.until, winter, shop, esc(o.button)) : button(shop, esc(o.button)))
    + (products.length ? h2("От нашата градина") + products.map(productCard).join("") : "")
    + (vc ? h2("Как да използвате подаръка") + steps(codeSteps.map((x) => x.replace("Пазарувайте с отстъпката", esc(o.button)))) + codePanel : "")
    + small("Не искате такива писма? " + link(unsubUrl, "Отпишете се") + " и няма да ви пращаме повече реклами, отстъпки и покани за отзив.");
  const html = layout({
    title: subject, body, why: esc(WHY), deco: winter ? WINTER : undefined,
    preheader: vc ? "Подарък за празника: " + vc.percent + "% отстъпка за следващата ви поръчка." : paras.join(" ").slice(0, 140),
  });
  const plain = [
    title, "", text, "",
    ...(vc ? ["Подарък за празника: " + vc.percent + "% отстъпка за следващата ви поръчка", "Код: " + vc.code + (o.until ? " (важи до " + dayBg(o.until) + ")" : ""), "Важи за една поръчка, отстъпката е от цената на продуктите (без доставката).", ""] : []),
    o.button + ": " + shop, "",
    ...products.map((x) => x.name + ": " + x.url), ...(products.length ? [""] : []),
    "Не искате такива писма? Отпишете се: " + unsubUrl,
  ].join("\n") + textFooter(WHY);
  return { subject, html, text: plain };
}
