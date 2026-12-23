// Общ вид на имейлите до клиентите — Умаревска Ябълка.
// Ползва се от order-email, withdrawal-email и reviews. Пише се за пощенски програми:
// таблици и стилове на самите елементи (Gmail и Outlook не четат <style> надеждно), без шрифтове от интернет.
// Логото е PNG (img/email/logo.png) — WebP и SVG не се показват в Outlook и някои телефони.

export const SITE = "https://umarevska-yabalka.com";
export const PHONE = "089 679 9117";
export const PHONE_TEL = "+359896799117";
export const COMPANY = "УМАРЕВСКА ЯБЪЛКА ООД · ЕИК 208882203 · гр. Ловеч, ул. „Любен Каравелов“ № 16";

const C = { cream: "#f3eadb", card: "#ffffff", line: "#eee3d1", ink: "#1a1512", text: "#3b342d", muted: "#6c6259", green: "#2d6a4f", deep: "#0f2a1d", red: "#c1272d", gold: "#e9b949", soft: "#faf6ef" };
const SERIF = "Georgia,'Times New Roman',serif";
const SANS = "Arial,Helvetica,sans-serif";

export const esc = (s: unknown) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));

/* малък надпис над заглавието, като на сайта */
export const kicker = (t: string) =>
  `<p style="margin:0 0 10px;font-family:${SANS};font-size:12px;font-weight:bold;letter-spacing:2px;text-transform:uppercase;color:${C.red}">${esc(t)}</p>`;
export const h1 = (t: string) =>
  `<h1 style="margin:0 0 14px;font-family:${SERIF};font-size:28px;line-height:1.2;font-weight:bold;color:${C.deep}">${t}</h1>`;
export const h2 = (t: string) =>
  `<h2 style="margin:26px 0 10px;font-family:${SERIF};font-size:19px;line-height:1.3;font-weight:bold;color:${C.deep}">${t}</h2>`;
export const p = (html: string, extra = "") =>
  `<p style="margin:0 0 16px;font-family:${SANS};font-size:15px;line-height:1.6;color:${C.text};${extra}">${html}</p>`;
export const small = (html: string) =>
  `<p style="margin:0 0 12px;font-family:${SANS};font-size:13px;line-height:1.55;color:${C.muted}">${html}</p>`;
export const link = (href: string, label: string) =>
  `<a href="${esc(href)}" style="color:${C.green};font-weight:bold;text-decoration:underline">${label}</a>`;
/* светла кутия за важна информация */
export const panel = (html: string) =>
  `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 18px"><tr><td bgcolor="${C.soft}" style="background:${C.soft};border:1px solid ${C.line};border-radius:12px;padding:16px 18px;font-family:${SANS};font-size:15px;line-height:1.6;color:${C.text}">${html}</td></tr></table>`;
/* бутон, който работи и в Outlook (цветът е на клетката, не само на връзката) */
export function button(href: string, label: string, kind: "red" | "light" = "red") {
  const bg = kind === "red" ? C.red : "#ffffff", fg = kind === "red" ? "#ffffff" : C.green, bd = kind === "red" ? C.red : C.green;
  return `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:4px 0 18px"><tr><td bgcolor="${bg}" style="background:${bg};border:2px solid ${bd};border-radius:999px">
    <a href="${esc(href)}" style="display:inline-block;padding:12px 26px;font-family:${SANS};font-size:15px;font-weight:bold;color:${fg};text-decoration:none;border-radius:999px">${label}</a></td></tr></table>`;
}
/* номерирани стъпки „Какво следва“ */
export function steps(list: string[]) {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 8px">${list.map((s, i) => `
    <tr><td width="34" valign="top" style="padding:0 0 12px">
      <div style="width:26px;height:26px;line-height:26px;border-radius:13px;background:${C.green};color:#ffffff;text-align:center;font-family:${SANS};font-size:13px;font-weight:bold">${i + 1}</div></td>
      <td valign="top" style="padding:3px 0 12px;font-family:${SANS};font-size:15px;line-height:1.55;color:${C.text}">${s}</td></tr>`).join("")}</table>`;
}
/* ваучер с код за отстъпка: голям процент, кодът в рамка (лесен за маркиране) и бутон към магазина */
export function voucher(code: string, percent: number, href: string, label = "Пазарувайте с отстъпката") {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:6px 0 22px"><tr>
    <td align="center" bgcolor="#fbf4e4" style="background:#fbf4e4;border:2px dashed ${C.red};border-radius:18px;padding:24px 18px 22px">
      <p style="margin:0 0 6px;font-family:${SANS};font-size:12px;font-weight:bold;letter-spacing:2px;text-transform:uppercase;color:${C.red}">Вашият ваучер</p>
      <p style="margin:0;font-family:${SERIF};font-size:46px;line-height:1.05;font-weight:bold;color:${C.deep}">&minus;${esc(percent)}%</p>
      <p style="margin:4px 0 16px;font-family:${SANS};font-size:14px;color:${C.muted}">отстъпка за следващата ви поръчка</p>
      <table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 auto"><tr><td bgcolor="#ffffff" style="background:#ffffff;border:1px solid ${C.line};border-radius:12px;padding:12px 22px">
        <span style="font-family:'Courier New',Courier,monospace;font-size:26px;font-weight:bold;letter-spacing:3px;color:${C.ink};-webkit-user-select:all;user-select:all">${esc(code)}</span>
      </td></tr></table>
      <p style="margin:10px 0 16px;font-family:${SANS};font-size:12px;line-height:1.5;color:${C.muted}">Задръжте пръст върху кода (на телефон) или го маркирайте, за да го копирате.</p>
      <table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 auto"><tr><td bgcolor="${C.red}" style="background:${C.red};border-radius:999px">
        <a href="${esc(href)}" style="display:inline-block;padding:12px 26px;font-family:${SANS};font-size:15px;font-weight:bold;color:#ffffff;text-decoration:none;border-radius:999px">${label}</a></td></tr></table>
    </td></tr></table>`;
}
export const stars = (n = 5) => `<span style="color:${C.gold};font-size:16px;letter-spacing:1px">${"★".repeat(n)}</span>`;
export const colors = C;
export const fonts = { SERIF, SANS };

/* рамката: лого, бяла карта, долна част с контакти; deco = празнична украса (друго лого, картини в горния и долния край на картата) */
type Deco = { logo: { src: string; w: number; h: number }; top: string; bottom: string };
export function layout(o: { title: string; preheader: string; body: string; why: string; deco?: Deco }) {
  const logo = o.deco?.logo ?? { src: SITE + "/img/email/logo.png", w: 150, h: 109 };
  const pre = esc(o.preheader) + "&#8199;&#847;".repeat(60);
  return `<!doctype html>
<html lang="bg" xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="x-apple-disable-message-reformatting">
<meta name="color-scheme" content="light">
<meta name="supported-color-schemes" content="light">
<title>${esc(o.title)}</title>
</head>
<body style="margin:0;padding:0;background:${C.cream};-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%">
<div style="display:none;max-height:0;max-width:0;overflow:hidden;opacity:0;mso-hide:all;font-size:1px;line-height:1px;color:${C.cream}">${pre}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="${C.cream}" style="background:${C.cream}">
  <tr><td align="center" style="padding:26px 12px 30px">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:580px">
      <tr><td align="center" style="padding:0 0 18px">
        <a href="${SITE}" style="text-decoration:none"><img src="${logo.src}" width="${logo.w}" height="${logo.h}" alt="Умаревска Ябълка"
          style="display:block;width:${logo.w}px;max-width:${logo.w}px;height:auto;border:0;outline:none;font-family:${SERIF};font-size:24px;font-weight:bold;color:${C.green}"></a>
      </td></tr>
      <tr><td bgcolor="${C.card}" style="background:${C.card};border:1px solid ${C.line};border-radius:18px;overflow:hidden">
        ${o.deco ? o.deco.top : `<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
          <td height="5" bgcolor="${C.green}" style="background:${C.green};font-size:0;line-height:0;height:5px">&nbsp;</td>
          <td height="5" width="33%" bgcolor="${C.red}" style="background:${C.red};font-size:0;line-height:0;height:5px">&nbsp;</td>
        </tr></table>`}
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td style="padding:30px 32px 26px">
${o.body}
        </td></tr></table>${o.deco ? o.deco.bottom : ""}
      </td></tr>
      <tr><td align="center" style="padding:22px 18px 0;font-family:${SANS};font-size:13px;line-height:1.7;color:${C.muted}">
        <a href="${SITE}" style="font-family:${SERIF};font-size:16px;font-weight:bold;color:${C.deep};text-decoration:none">Умаревска Ябълка</a><br>
        Ябълки и натурален ябълков сок · доставка в цяла България<br>
        <a href="tel:${PHONE_TEL}" style="color:${C.green};font-weight:bold;text-decoration:none">${PHONE}</a> &nbsp;·&nbsp;
        <a href="${SITE}" style="color:${C.green};font-weight:bold;text-decoration:none">umarevska-yabalka.com</a>
      </td></tr>
      <tr><td align="center" style="padding:14px 18px 0;font-family:${SANS};font-size:11px;line-height:1.6;color:#8a8077">
        ${o.why}<br>${esc(COMPANY)}
      </td></tr>
    </table>
  </td></tr>
</table>
</body>
</html>`;
}

/* текстовата версия (за програми без HTML) — обща долна част */
export const textFooter = (why: string) =>
  ["", "—", "Умаревска Ябълка · " + PHONE + " · " + SITE, why, COMPANY].join("\n");
